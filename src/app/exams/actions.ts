"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { ExamError, saveAnswer, startAttempt, submitAttempt } from "@/server/exams/service";

export type ActionResult = { error?: string };

const uuid = z.uuid();

function toActionError(error: unknown): ActionResult {
  if (error instanceof ExamError) return { error: error.message };
  throw error;
}

export async function startExamAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const examId = uuid.safeParse(formData.get("examId"));
  if (!examId.success) return { error: "Invalid exam." };

  const user = await getCurrentUser();
  let attemptId: string;
  try {
    attemptId = await startAttempt(user.id, examId.data);
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/attempts/${attemptId}`);
}

const saveSchema = z.object({ attemptId: uuid, questionId: uuid, optionId: uuid.nullable() });

export async function saveAnswerAction(input: z.input<typeof saveSchema>): Promise<ActionResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid answer." };

  const user = await getCurrentUser();
  try {
    await saveAnswer(user.id, parsed.data.attemptId, parsed.data.questionId, parsed.data.optionId);
    return {};
  } catch (error) {
    return toActionError(error);
  }
}

export async function submitAttemptAction(attemptId: string): Promise<ActionResult> {
  const parsed = uuid.safeParse(attemptId);
  if (!parsed.success) return { error: "Invalid attempt." };

  const user = await getCurrentUser();
  try {
    await submitAttempt(user.id, parsed.data);
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/attempts/${parsed.data}/result`);
}
