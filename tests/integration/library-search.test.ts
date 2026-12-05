import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { RESOURCES_BUCKET, getSupabaseAdmin } from "@/lib/supabase/admin";
import { AiError, type AiProvider, type EmbedRequest } from "@/server/ai/provider";
import { indexResource, PDF_LIMITS, requestReindex, searchLibrary } from "@/server/library-search/service";
import { addLinkResource } from "@/server/resources/service";
import { makePdf } from "../fixtures/pdf";
import { uploadPdf } from "../fixtures/upload";

const owner = randomUUID();
const stranger = randomUUID();

// Deterministic bag-of-words embedder: texts sharing words get similar vectors, no network needed.
function fakeProvider(options: { failEmbed?: boolean } = {}) {
  const embedCalls: EmbedRequest[] = [];
  const provider: AiProvider = {
    async generateText() {
      return "unused";
    },
    async searchWeb() {
      throw new Error("not used");
    },
    async embed(request) {
      embedCalls.push(request);
      if (options.failEmbed) throw new AiError("UNAVAILABLE", "The AI service is unavailable right now.");
      return request.texts.map((text) => {
        const v = new Array<number>(request.dimensions).fill(0);
        for (const word of text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []) {
          let h = 0;
          for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) % request.dimensions;
          v[h] += 1;
        }
        v[0] += 0.01; // never an all-zero vector
        return v;
      });
    },
  };
  return { provider, embedCalls };
}

const upload = (title: string, pages: string[], who = owner) =>
  uploadPdf(who, title, makePdf(pages));

const statusOf = (id: string) =>
  prisma.resource.findUniqueOrThrow({ where: { id }, select: { indexStatus: true, indexNote: true } });

afterEach(async () => {
  const rows = await prisma.resource.findMany({ where: { ownerId: { in: [owner, stranger] } }, select: { storagePath: true } });
  const paths = rows.map((r) => r.storagePath).filter((p): p is string => p !== null);
  if (paths.length) await getSupabaseAdmin().storage.from(RESOURCES_BUCKET).remove(paths);
  await prisma.resource.deleteMany({ where: { ownerId: { in: [owner, stranger] } } });
});
afterAll(() => prisma.$disconnect());

describe("library search", () => {
  it("indexes an uploaded PDF by page and finds the relevant passage for its owner only", async () => {
    const { provider, embedCalls } = fakeProvider();
    const { id } = await upload("History notes", [
      "Photosynthesis converts light into chemical energy in green plants.",
      "The Liberation War of Bangladesh was fought in 1971 and ended in victory.",
    ]);
    expect((await statusOf(id)).indexStatus).toBe("PENDING");

    await indexResource(() => provider, owner, id);

    expect(await statusOf(id)).toEqual({ indexStatus: "READY", indexNote: null });
    expect(embedCalls[0]).toMatchObject({ purpose: "document", dimensions: 768 });

    const [top] = await searchLibrary(provider, owner, "When was the Liberation War fought?");
    expect(top).toMatchObject({ resourceId: id, title: "History notes", page: 2 });
    expect(top.content).toContain("1971");

    const callsBefore = embedCalls.length;
    expect(await searchLibrary(provider, stranger, "Liberation War")).toEqual([]);
    expect(embedCalls).toHaveLength(callsBefore); // nothing to search: no paid embedding call
  });

  it("re-indexing replaces the passages instead of duplicating them", async () => {
    const { provider } = fakeProvider();
    const { id } = await upload("Notes", ["First page text here.", "Second page text here."]);
    await indexResource(() => provider, owner, id);
    await requestReindex(owner, id);
    expect((await statusOf(id)).indexStatus).toBe("PENDING");
    await indexResource(() => provider, owner, id);

    expect(await prisma.resourceChunk.count({ where: { resourceId: id } })).toBe(2);
    expect((await statusOf(id)).indexStatus).toBe("READY");
  });

  it("marks the PDF as failed, with a reason, when it has no text or the AI is down", async () => {
    const scanned = await upload("Scanned", [""]);
    await indexResource(() => fakeProvider().provider, owner, scanned.id);
    expect(await statusOf(scanned.id)).toEqual({ indexStatus: "FAILED", indexNote: expect.stringMatching(/no selectable text/i) });

    const notes = await upload("Notes", ["Some readable text."]);
    await indexResource(() => fakeProvider({ failEmbed: true }).provider, owner, notes.id);
    expect(await statusOf(notes.id)).toEqual({ indexStatus: "FAILED", indexNote: expect.stringMatching(/unavailable/i) });
    expect(await prisma.resourceChunk.count({ where: { resourceId: notes.id } })).toBe(0);
  });

  it("refuses to extract a PDF with more pages than the limit, before parsing them", async () => {
    const { provider, embedCalls } = fakeProvider();
    const pages = Array.from({ length: PDF_LIMITS.maxPages + 1 }, (_, i) => `Page ${i}`);
    const { id } = await upload("Huge", pages);
    await indexResource(() => provider, owner, id);
    expect(await statusOf(id)).toEqual({ indexStatus: "FAILED", indexNote: expect.stringMatching(/pages/i) });
    expect(embedCalls).toHaveLength(0);
  });

  it("ignores other users' PDFs and links, and refuses to re-index them", async () => {
    const { provider, embedCalls } = fakeProvider();
    const { id } = await upload("Mine", ["Private notes."]);
    const link = await addLinkResource(owner, { title: "Site", url: "https://example.com" });

    await indexResource(() => provider, stranger, id);
    await indexResource(() => provider, owner, link.id);
    expect(embedCalls).toHaveLength(0);
    expect((await statusOf(id)).indexStatus).toBe("PENDING");

    await expect(requestReindex(stranger, id)).rejects.toEqual(expect.objectContaining({ code: "NOT_FOUND" }));
    await expect(requestReindex(owner, link.id)).rejects.toEqual(expect.objectContaining({ code: "NOT_FOUND" }));
  });
});
