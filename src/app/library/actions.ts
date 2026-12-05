"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { toActionError, type ActionResult } from "@/server/action-result";
import { addLinkResource, addPdfResource, deleteResource } from "@/server/resources/service";

export async function addResourceAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  const input = { title: formData.get("title"), topicId: formData.get("topicId") };
  try {
    if (formData.get("kind") === "LINK") {
      await addLinkResource(user.id, { ...input, url: formData.get("url") });
    } else {
      await addPdfResource(user.id, { ...input, file: formData.get("file") });
    }
  } catch (error) {
    return toActionError(error);
  }
  refresh();
  return {};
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
