"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { toActionError, type ActionResult } from "@/server/action-result";
import { IMPORT_LIMITS } from "@/server/question-bank/import-format";
import { importQuestions, reviewQuestion, type ImportReport } from "@/server/question-bank/service";

// Every action here starts with requireRole (tests/integration/admin-actions-guard.test.ts checks it).

export async function reviewQuestionAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireRole("REVIEWER", "ADMIN");
    const license = formData.get("license");
    await reviewQuestion(user.id, {
      questionId: formData.get("questionId"),
      decision: formData.get("decision"),
      note: formData.get("note") || undefined,
      license: license || undefined,
    });
  } catch (error) {
    return toActionError(error);
  }
  refresh();
  return {};
}

export type ImportState = ActionResult & { report?: ImportReport };

export async function importQuestionsAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  try {
    await requireRole("ADMIN");
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a .json or .csv file." };
    // Checked before reading so a huge upload is never buffered as text.
    if (file.size > IMPORT_LIMITS.maxBytes) return { error: "The file is larger than 900 KB. Split it into smaller files." };
    const report = await importQuestions({ name: file.name, text: await file.text() });
    refresh();
    return { report };
  } catch (error) {
    return toActionError(error);
  }
}
