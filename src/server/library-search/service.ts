import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { RESOURCES_BUCKET, getSupabaseAdmin } from "@/lib/supabase/admin";
import { AiError, type AiProvider } from "@/server/ai/provider";
import { DomainError } from "@/server/errors";
import { ResourceError } from "@/server/resources/service";
import { CHUNKING, chunkPages } from "./chunk";

// Must match vector(768) in the resource_chunks migration.
export const EMBEDDING_DIMENSIONS = 768;
const SEARCH_RESULTS = 5;

export type Passage = { resourceId: string; title: string; page: number; content: string };

// Resource limits for parsing untrusted PDFs (unpdf's "Process Untrusted PDFs" guidance).
// shortcut: parsing runs in the server process; a crafted PDF can still burn CPU until the timeout
// fires. Move extraction to a worker/child process with memory limits before opening to the public.
export const PDF_LIMITS = { maxPages: 500, maxImagePixels: 16_777_216, extractTimeoutMs: 60_000 };

class IndexingError extends DomainError<"NO_TEXT" | "UNREADABLE" | "TOO_LARGE"> {}

async function withTimeout<T>(work: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(onTimeout()), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Embeddings come from an external API: check the shape before it reaches SQL.
function toVectorLiteral(values: number[] | undefined): string {
  if (values?.length !== EMBEDDING_DIMENSIONS || !values.every(Number.isFinite)) {
    throw new AiError("UNAVAILABLE", "The AI returned an unexpected answer. Please try again.");
  }
  return `[${values.join(",")}]`;
}

async function readPdfPages(storagePath: string): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin().storage.from(RESOURCES_BUCKET).download(storagePath);
  if (error || !data) throw new Error(`Storage download failed for ${storagePath}: ${error?.message}`);
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(await data.arrayBuffer()), { maxImageSize: PDF_LIMITS.maxImagePixels });
  } catch (error) {
    console.error(JSON.stringify({ event: "library.pdf_unreadable", storagePath, error: String(error) }));
    throw new IndexingError("UNREADABLE", "This PDF could not be read. It may be damaged or password-protected.");
  }
  try {
    // Check before extracting: extractText walks every page in one call.
    if (pdf.numPages > PDF_LIMITS.maxPages) {
      throw new IndexingError("TOO_LARGE", `This PDF has ${pdf.numPages} pages; search supports up to ${PDF_LIMITS.maxPages}.`);
    }
    const { text } = await withTimeout(
      extractText(pdf),
      PDF_LIMITS.extractTimeoutMs,
      () => new IndexingError("TOO_LARGE", "Reading this PDF took too long. Try a smaller file."),
    );
    return text;
  } catch (error) {
    if (error instanceof IndexingError) throw error;
    console.error(JSON.stringify({ event: "library.pdf_unreadable", storagePath, error: String(error) }));
    throw new IndexingError("UNREADABLE", "This PDF could not be read. It may be damaged or password-protected.");
  } finally {
    await pdf.loadingTask.destroy(); // frees the parsed document
  }
}

// Runs after the upload response (best-effort), so it never throws: the outcome is recorded on the
// resource for the library page. Takes a provider factory so "AI not set up" is recorded the same way.
export async function indexResource(getProvider: () => AiProvider, ownerId: string, resourceId: string): Promise<void> {
  const resource = await prisma.resource.findFirst({
    where: { id: resourceId, ownerId, kind: "PDF" },
    select: { storagePath: true },
  });
  if (!resource?.storagePath) return; // deleted meanwhile, someone else's, or a link

  try {
    const { chunks, truncated } = chunkPages(await readPdfPages(resource.storagePath));
    if (chunks.length === 0) {
      throw new IndexingError("NO_TEXT", "No selectable text found. Scanned PDFs need OCR, which isn't supported yet.");
    }
    const vectors = await getProvider().embed({
      texts: chunks.map((c) => c.content),
      purpose: "document",
      dimensions: EMBEDDING_DIMENSIONS,
    });
    const rows = chunks.map(
      (c, i) =>
        Prisma.sql`(gen_random_uuid(), ${resourceId}::uuid, ${ownerId}::uuid, ${i}, ${c.page}, ${c.content}, ${toVectorLiteral(vectors[i])}::vector)`,
    );

    await prisma.$transaction(async (tx) => {
      // Row lock: two runs for the same PDF (double re-index click) replace chunks one after the other.
      const locked = await tx.$queryRaw<unknown[]>`
        SELECT 1 FROM resources WHERE id = ${resourceId}::uuid AND "ownerId" = ${ownerId}::uuid FOR UPDATE`;
      if (locked.length === 0) return;
      await tx.resourceChunk.deleteMany({ where: { resourceId } });
      await tx.$executeRaw`
        INSERT INTO resource_chunks (id, "resourceId", "ownerId", position, page, content, embedding)
        VALUES ${Prisma.join(rows)}`;
      await tx.resource.update({
        where: { id: resourceId },
        data: {
          indexStatus: "READY",
          indexNote: truncated ? `Only the first ${CHUNKING.maxChunks} passages of this long PDF are searchable.` : null,
        },
      });
    });
  } catch (error) {
    if (!(error instanceof DomainError)) {
      console.error(JSON.stringify({ event: "library.index_error", resourceId, error: String(error) }));
    }
    const note = error instanceof DomainError ? error.message : "Indexing failed unexpectedly. Try re-indexing.";
    await prisma.resource.updateMany({ where: { id: resourceId, ownerId }, data: { indexStatus: "FAILED", indexNote: note } });
  }
}

export async function requestReindex(ownerId: string, resourceId: string): Promise<void> {
  const { count } = await prisma.resource.updateMany({
    where: { id: resourceId, ownerId, kind: "PDF" },
    data: { indexStatus: "PENDING", indexNote: null },
  });
  if (count === 0) throw new ResourceError("NOT_FOUND", "Resource not found.");
}

// Exact cosine-distance search over the owner's passages (see the migration for why there is no ANN index).
export async function searchLibrary(provider: AiProvider, ownerId: string, query: string): Promise<Passage[]> {
  const hasPassages = await prisma.resourceChunk.findFirst({ where: { ownerId }, select: { id: true } });
  if (!hasPassages) return []; // skip the paid embedding call

  const [vector] = await provider.embed({ texts: [query], purpose: "query", dimensions: EMBEDDING_DIMENSIONS });
  const literal = toVectorLiteral(vector);
  return prisma.$queryRaw<Passage[]>`
    SELECT c."resourceId", r.title, c.page, c.content
    FROM resource_chunks c
    JOIN resources r ON r.id = c."resourceId"
    WHERE c."ownerId" = ${ownerId}::uuid
    ORDER BY c.embedding <=> ${literal}::vector
    LIMIT ${SEARCH_RESULTS}`;
}
