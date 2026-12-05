import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { RESOURCES_BUCKET, getSupabaseAdmin } from "@/lib/supabase/admin";
import { DomainError } from "@/server/errors";

export type ResourceErrorCode = "NOT_FOUND" | "INVALID_INPUT";
export class ResourceError extends DomainError<ResourceErrorCode> {}

export const MAX_PDF_BYTES = 20 * 1024 * 1024;
const SIGNED_URL_TTL_SECONDS = 60;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

const titleSchema = z.string().trim().min(1, "Title is required.").max(200, "Title is too long.");
// http(s) only: a javascript: or data: URL rendered as a link would run script on click.
const urlSchema = z.url({ protocol: /^https?$/, error: "Enter a full http(s) link." }).max(2000);
const topicIdSchema = z.uuid().optional();

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ResourceError("INVALID_INPUT", result.error.issues[0]?.message ?? "Invalid input.");
  return result.data;
}

async function assertTopicExists(topicId: string | undefined): Promise<void> {
  if (topicId && (await prisma.topic.count({ where: { id: topicId } })) === 0) {
    throw new ResourceError("INVALID_INPUT", "Unknown topic.");
  }
}

export async function listResources(ownerId: string) {
  return prisma.resource.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      kind: true,
      url: true,
      sizeBytes: true,
      createdAt: true,
      indexStatus: true,
      indexNote: true,
      topic: { select: { name: true, subject: { select: { name: true } } } },
    },
  });
}

export async function addLinkResource(ownerId: string, input: { title: unknown; url: unknown; topicId?: unknown }) {
  const title = parse(titleSchema, input.title);
  const url = parse(urlSchema, input.url);
  const topicId = parse(topicIdSchema, input.topicId || undefined);
  await assertTopicExists(topicId);
  return prisma.resource.create({ data: { ownerId, title, kind: "LINK", url, topicId }, select: { id: true } });
}

const sizeSchema = z
  .number({ error: "Choose a PDF file." })
  .int()
  .min(1, "Choose a PDF file.")
  .max(MAX_PDF_BYTES, "PDF must be 20 MB or smaller.");

// PDFs go from the browser straight to Storage: serverless hosts cap request bodies (~4.5 MB on
// Vercel), so the file never passes through a server function.
// Step 1: hand out a one-time signed upload URL for a server-chosen path in the owner's folder.
// shortcut: an upload that is started but never finished leaves an orphaned file; add a cleanup job
// for files with no resources row if storage use matters.
export async function startPdfUpload(ownerId: string, input: { title: unknown; topicId?: unknown; sizeBytes: unknown }) {
  parse(titleSchema, input.title);
  parse(sizeSchema, input.sizeBytes);
  await assertTopicExists(parse(topicIdSchema, input.topicId || undefined));

  const { data, error } = await getSupabaseAdmin()
    .storage.from(RESOURCES_BUCKET)
    .createSignedUploadUrl(`${ownerId}/${randomUUID()}.pdf`);
  if (error || !data) throw new Error(`Could not create an upload URL for ${ownerId}: ${error?.message}`);
  return { storagePath: data.path, token: data.token };
}

// Only paths startPdfUpload could have issued to this owner: "<ownerId>/<uuid>.pdf".
function isOwnUploadPath(ownerId: string, storagePath: unknown): storagePath is string {
  if (typeof storagePath !== "string") return false;
  const [folder, file, ...rest] = storagePath.split("/");
  return folder === ownerId && rest.length === 0 && file.endsWith(".pdf") && z.uuid().safeParse(file.slice(0, -4)).success;
}

// Step 2: check what actually landed in Storage, then record it.
export async function finishPdfUpload(ownerId: string, input: { title: unknown; topicId?: unknown; storagePath: unknown }) {
  const title = parse(titleSchema, input.title);
  const topicId = parse(topicIdSchema, input.topicId || undefined);
  if (!isOwnUploadPath(ownerId, input.storagePath)) throw new ResourceError("INVALID_INPUT", "Upload not found. Please try again.");
  const storagePath = input.storagePath;
  await assertTopicExists(topicId);

  const storage = getSupabaseAdmin().storage.from(RESOURCES_BUCKET);
  const { data: file } = await storage.download(storagePath);
  if (!file) throw new ResourceError("INVALID_INPUT", "Upload not found. Please try again.");

  // Check the stored bytes, not the browser's declared type, name or size.
  const head = new Uint8Array(await file.slice(0, PDF_MAGIC.length).arrayBuffer());
  const problem =
    file.size > MAX_PDF_BYTES ? "PDF must be 20 MB or smaller." : !PDF_MAGIC.every((b, i) => head[i] === b) ? "That file is not a PDF." : null;
  if (problem) {
    await storage.remove([storagePath]);
    throw new ResourceError("INVALID_INPUT", problem);
  }

  try {
    return await prisma.resource.create({
      data: { ownerId, title, kind: "PDF", storagePath, sizeBytes: file.size, topicId, indexStatus: "PENDING" },
      select: { id: true },
    });
  } catch (error) {
    // Finished twice (double click): the first row owns the file, so keep it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ResourceError("INVALID_INPUT", "This file is already in your library.");
    }
    // Don't leave an orphaned file if the row could not be written.
    await storage.remove([storagePath]);
    throw error;
  }
}

export async function getPdfDownloadUrl(ownerId: string, resourceId: string): Promise<string> {
  const resource = await prisma.resource.findFirst({
    where: { id: resourceId, ownerId, kind: "PDF" },
    select: { storagePath: true },
  });
  if (!resource?.storagePath) throw new ResourceError("NOT_FOUND", "Resource not found.");

  const { data, error } = await getSupabaseAdmin()
    .storage.from(RESOURCES_BUCKET)
    .createSignedUrl(resource.storagePath, SIGNED_URL_TTL_SECONDS);
  if (error || !data) throw new Error(`Could not sign URL for resource ${resourceId}: ${error?.message}`);
  return data.signedUrl;
}

export async function deleteResource(ownerId: string, resourceId: string): Promise<void> {
  const resource = await prisma.resource.findFirst({
    where: { id: resourceId, ownerId },
    select: { id: true, storagePath: true },
  });
  if (!resource) throw new ResourceError("NOT_FOUND", "Resource not found.");

  // File first: if this fails the row stays, so the user can retry instead of orphaning the file.
  if (resource.storagePath) {
    const { error } = await getSupabaseAdmin().storage.from(RESOURCES_BUCKET).remove([resource.storagePath]);
    if (error) throw new Error(`Storage delete failed for resource ${resourceId}: ${error.message}`);
  }
  await prisma.resource.delete({ where: { id: resource.id } });
}
