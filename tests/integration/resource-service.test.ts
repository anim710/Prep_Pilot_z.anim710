import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { RESOURCES_BUCKET, getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  addLinkResource,
  deleteResource,
  finishPdfUpload,
  getPdfDownloadUrl,
  listResources,
  MAX_PDF_BYTES,
  startPdfUpload,
} from "@/server/resources/service";
import { makePdf } from "../fixtures/pdf";
import { putWithToken, uploadPdf } from "../fixtures/upload";

const owner = randomUUID();
const stranger = randomUUID();
const code = (c: string) => expect.objectContaining({ name: "ResourceError", code: c });
const objectExists = async (storagePath: string) => {
  const [folder, name] = storagePath.split("/");
  const { data } = await getSupabaseAdmin().storage.from(RESOURCES_BUCKET).list(folder, { search: name });
  return (data ?? []).some((f) => f.name === name);
};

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

  it("rejects and deletes an upload whose bytes are not a PDF, whatever its declared type", async () => {
    const { storagePath, token } = await startPdfUpload(owner, { title: "Fake", sizeBytes: 22 });
    await putWithToken(storagePath, token, new TextEncoder().encode("<html>not a pdf</html>"));

    await expect(finishPdfUpload(owner, { title: "Fake", storagePath })).rejects.toEqual(code("INVALID_INPUT"));
    expect(await objectExists(storagePath)).toBe(false);
    expect(await listResources(owner)).toEqual([]);
  });

  it("only lets a user finish uploads in their own server-issued folder", async () => {
    const { storagePath, token } = await startPdfUpload(owner, { title: "Mine", sizeBytes: 500 });
    await putWithToken(storagePath, token, makePdf(["hello"]));

    for (const forged of [storagePath, `${stranger}/../${storagePath}`, `${stranger}/x.pdf`, "../etc/passwd"]) {
      await expect(finishPdfUpload(stranger, { title: "Stolen", storagePath: forged })).rejects.toEqual(code("INVALID_INPUT"));
    }
    expect(await listResources(stranger)).toEqual([]);
    expect(await objectExists(storagePath)).toBe(true); // the owner's file is untouched
    await getSupabaseAdmin().storage.from(RESOURCES_BUCKET).remove([storagePath]);
  });

  it("refuses to start an upload that is empty or over the size limit", async () => {
    await expect(startPdfUpload(owner, { title: "Big", sizeBytes: MAX_PDF_BYTES + 1 })).rejects.toEqual(code("INVALID_INPUT"));
    await expect(startPdfUpload(owner, { title: "Empty", sizeBytes: 0 })).rejects.toEqual(code("INVALID_INPUT"));
  });

  it("uploads a PDF, serves it only to its owner, and deletes the stored file", async () => {
    const { id } = await uploadPdf(owner, "Math notes", makePdf(["Percentages"]));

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
