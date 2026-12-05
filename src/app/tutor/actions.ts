"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toActionError } from "@/server/action-result";
import { getAiProvider } from "@/server/ai";
import { askTutor, explainAnswer, TUTOR_LIMITS } from "@/server/ai/tutor";
import { createRateLimiter } from "@/server/rate-limit";
import { searchLibrary } from "@/server/library-search/service";

export type Source = { resourceId: string; title: string; page: number };
export type AiActionResult = { reply?: string; error?: string; sources?: Source[] };

// Protects the free Gemini quota: 20 AI calls per user per 10 minutes.
const limiter = createRateLimiter("ai", 20, 10 * 60_000);

const askSchema = z.object({
  trackId: z.uuid().optional(),
  message: z.string().max(TUTOR_LIMITS.maxMessageChars),
  useLibrary: z.boolean().optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(TUTOR_LIMITS.maxHistoryChars) }))
    .max(TUTOR_LIMITS.maxHistoryTurns),
});

export async function askTutorAction(input: z.input<typeof askSchema>): Promise<AiActionResult> {
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return { error: "That message could not be sent. Try a shorter question." };

  const user = await getCurrentUser();
  try {
    await limiter.check(user.id);
    const track = parsed.data.trackId
      ? await prisma.track.findUnique({ where: { id: parsed.data.trackId }, select: { name: true } })
      : null;
    const provider = getAiProvider();
    const question = parsed.data.message.trim();
    const passages = parsed.data.useLibrary && question ? await searchLibrary(provider, user.id, question) : undefined;
    const reply = await askTutor(provider, {
      trackName: track?.name,
      history: parsed.data.history,
      message: parsed.data.message,
      passages,
    });
    return { reply, sources: passages?.map(({ resourceId, title, page }) => ({ resourceId, title, page })) };
  } catch (error) {
    return toActionError(error);
  }
}

const explainSchema = z.object({ attemptId: z.uuid(), questionIndex: z.number().int().min(0).max(500) });

export async function explainAnswerAction(input: z.input<typeof explainSchema>): Promise<AiActionResult> {
  const parsed = explainSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request." };

  const user = await getCurrentUser();
  try {
    await limiter.check(user.id);
    const reply = await explainAnswer(getAiProvider(), user.id, parsed.data.attemptId, parsed.data.questionIndex);
    return { reply };
  } catch (error) {
    return toActionError(error);
  }
}
