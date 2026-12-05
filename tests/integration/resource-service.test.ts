import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { RESOURCES_BUCKET, getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  addLinkResource,
  addPdfResource,
  deleteResource,
  getPdfDownloadUrl,
  listResources,
} from "@/server/resources/service";

const owner = randomUUID();
const stranger = randomUUID();
const pdf = (name = "notes.pdf") => new File([new TextEncoder().encode("%PDF-1.4\n% sample\n%%EOF\n")], name, { type: "application/pdf" });
const code = (c: string) => expect.objectContaining({ name: "ResourceError", code: c });

afterEach(async () => {
  const rows = await prisma.resource.findMany({ where: { ownerId: { in: [owner, stranger] } }, select: { storagePath: true } });
  const paths = rows.map((r) => r.storagePath).filter((p): p is string => p !== null);
  if (paths.length) await getSupabaseAdmin().storage.from(RESOURCES_BUCKET).remove(paths);
  await prisma.resource.deleteMany({ where: { ownerId: { in: [owner, stranger] } } });
});
afterAll(() => prisma.$disconnect());

describe("resource service", () => {
  it("stores http(s) links and rejects script or data URLs", async () => {
    await addLinkResource(owner, { title: "BB circular", url: "https://www.bb.org.bd/" });
    await expect(addLinkResource(owner, { title: "x", url: "javascript:alert(1)" })).rejects.toEqual(code("INVALID_INPUT"));
    await expect(addLinkResource(owner, { title: "x", url: "data:text/html,<script>1</script>" })).rejects.toEqual(code("INVALID_INPUT"));
    await expect(addLinkResource(owner, { title: "   ", url: "https://example.com" })).rejects.toEqual(code("INVALID_INPUT"));
    expect((await listResources(owner)).map((r) => r.title)).toEqual(["BB circular"]);
  });

  it("rejects files whose bytes are not a PDF, whatever their name or type", async () => {
    const fake = new File(["<html>not a pdf</html>"], "evil.pdf", { type: "application/pdf" });
    await expect(addPdfResource(owner, { title: "Fake", file: fake })).rejects.toEqual(code("INVALID_INPUT"));
  });

  it("uploads a PDF, serves it only to its owner, and deletes the stored file", async () => {
    const { id } = await addPdfResource(owner, { title: "Math notes", file: pdf() });

    const url = await getPdfDownloadUrl(owner, id);
    const body = await (await fetch(url)).text();
    expect(body.startsWith("%PDF-")).toBe(true);

    expect(await listResources(stranger)).toEqual([]);
    await expect(getPdfDownloadUrl(stranger, id)).rejects.toEqual(code("NOT_FOUND"));
    await expect(deleteResource(stranger, id)).rejects.toEqual(code("NOT_FOUND"));

    const { storagePath } = await prisma.resource.findUniqueOrThrow({ where: { id }, select: { storagePath: true } });
    await deleteResource(owner, id);
    expect(await prisma.resource.count({ where: { id } })).toBe(0);
    const { data } = await getSupabaseAdmin().storage.from(RESOURCES_BUCKET).list(owner);
    expect(data?.some((f) => storagePath?.endsWith(f.name))).toBe(false);
  });

  it("rejects an unknown topic", async () => {
    await expect(
      addLinkResource(owner, { title: "x", url: "https://example.com", topicId: randomUUID() }),
    ).rejects.toEqual(code("INVALID_INPUT"));
  });
});
