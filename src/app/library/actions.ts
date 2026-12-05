"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { toActionError, type ActionResult } from "@/server/action-result";
import { getAiProvider } from "@/server/ai";
import { createRateLimiter } from "@/server/rate-limit";
import { indexResource, requestReindex } from "@/server/library-search/service";
import { addLinkResource, deleteResource, finishPdfUpload, startPdfUpload } from "@/server/resources/service";

// Indexing (text extraction + embeddings) takes seconds, so it runs after the response is sent;
// the library page shows its status. shortcut: after() is best-effort and is lost if the server
// stops mid-run (the PDF stays "Indexing…" and can be re-indexed); use a job queue if that matters.
// Each indexing run spends embedding quota (up to 4 API calls), so uploads and re-indexes share a cap.
const indexingLimiter = createRateLimiter("pdf-index", 10, 10 * 60_000);

function indexInBackground(ownerId: string, resourceId: string): void {
  after(() => indexResource(getAiProvider, ownerId, resourceId));
}

export async function addLinkAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  try {
    await addLinkResource(user.id, { title: formData.get("title"), url: formData.get("url"), topicId: formData.get("topicId") });
  } catch (error) {
    return toActionError(error);
  }
  refresh();
  return {};
}

type PdfUploadInput = { title: string; topicId: string };

export async function startPdfUploadAction(
  input: PdfUploadInput & { sizeBytes: number },
): Promise<ActionResult & { storagePath?: string; token?: string }> {
  const user = await getCurrentUser();
  try {
    await indexingLimiter.check(user.id);
    return await startPdfUpload(user.id, input);
  } catch (error) {
    return toActionError(error);
  }
}

export async function finishPdfUploadAction(input: PdfUploadInput & { storagePath: string }): Promise<ActionResult> {
  const user = await getCurrentUser();
  try {
    const { id } = await finishPdfUpload(user.id, input);
    indexInBackground(user.id, id);
  } catch (error) {
    return toActionError(error);
  }
  refresh();
  return {};
}

export async function reindexResourceAction(formData: FormData): Promise<void> {
  const resourceId = z.uuid().safeParse(formData.get("resourceId"));
  if (!resourceId.success) return;
  const user = await getCurrentUser();
  try {
    await indexingLimiter.check(user.id);
    await requestReindex(user.id, resourceId.data);
    indexInBackground(user.id, resourceId.data);
  } catch (error) {
    // Deleted meanwhile is fine; anything unexpected is re-thrown.
    toActionError(error);
  }
  refresh();
}

export async function deleteResourceAction(formData: FormData): Promise<void> {
  const resourceId = z.uuid().safeParse(formData.get("resourceId"));
  if (!resourceId.success) return;
  const user = await getCurrentUser();
  try {
    await deleteResource(user.id, resourceId.data);
  } catch (error) {
    // Already deleted (e.g. a double click) is fine; anything unexpected is re-thrown.
    toActionError(error);
  }
  refresh();
}
