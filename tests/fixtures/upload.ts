import { createClient } from "@supabase/supabase-js";
import { RESOURCES_BUCKET } from "@/lib/supabase/admin";
import { finishPdfUpload, startPdfUpload } from "@/server/resources/service";

// Uploads the way the browser does: the server hands out a one-time signed URL, the bytes go
// straight to Storage with only the public key, then the server verifies and records the file.
export async function uploadPdf(ownerId: string, title: string, bytes: Uint8Array<ArrayBuffer>, topicId?: string) {
  const { storagePath, token } = await startPdfUpload(ownerId, { title, topicId, sizeBytes: bytes.byteLength });
  await putWithToken(storagePath, token, bytes);
  return finishPdfUpload(ownerId, { title, topicId, storagePath });
}

export async function putWithToken(storagePath: string, token: string, bytes: Uint8Array<ArrayBuffer>) {
  const browser = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
  const { error } = await browser.storage
    .from(RESOURCES_BUCKET)
    .uploadToSignedUrl(storagePath, token, new Blob([bytes], { type: "application/pdf" }));
  if (error) throw new Error(`Test upload failed: ${error.message}`);
}
