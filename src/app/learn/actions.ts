"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { toActionError, type ActionResult } from "@/server/action-result";
import { getAiProvider } from "@/server/ai";
import type { WebLink } from "@/server/ai/provider";
import { checkPracticeAnswer, findWebResources, getOrCreateLesson, setTopicDone } from "@/server/learning/service";
import { createRateLimiter } from "@/server/rate-limit";
import { addLinkResource } from "@/server/resources/service";

// Lessons share the tutor's per-user AI budget. Grounded web searches have a much smaller daily
// quota, so they get their own tighter cap (results are cached per topic for everyone anyway).
const aiLimiter = createRateLimiter("ai", 20, 10 * 60_000);
const webSearchLimiter = createRateLimiter("web-search", 5, 60 * 60_000);

export async function generateLessonAction(topicId: string): Promise<ActionResult & { lesson?: string }> {
  const user = await getCurrentUser();
  try {
    await aiLimiter.check(user.id);
    return { lesson: await getOrCreateLesson(getAiProvider(), topicId) };
  } catch (error) {
    return toActionError(error);
  }
}

export async function findWebResourcesAction(topicId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  try {
    await webSearchLimiter.check(user.id);
    await findWebResources(getAiProvider(), topicId);
  } catch (error) {
    return toActionError(error);
  }
  refresh();
  return {};
}

export async function saveWebLinkAction(topicId: string, link: WebLink): Promise<ActionResult> {
  const user = await getCurrentUser();
  try {
    // addLinkResource validates both: this comes from the client.
    await addLinkResource(user.id, { title: link?.title, url: link?.url, topicId });
  } catch (error) {
    return toActionError(error);
  }
  refresh();
  return {};
}

export async function setTopicDoneAction(topicId: string, done: boolean): Promise<ActionResult> {
  const user = await getCurrentUser();
  try {
    await setTopicDone(user.id, topicId, done === true);
  } catch (error) {
    return toActionError(error);
  }
  refresh();
  return {};
}

export async function checkPracticeAnswerAction(questionId: string, optionId: string) {
  const user = await getCurrentUser();
  try {
    return await checkPracticeAnswer(user.id, questionId, optionId);
  } catch (error) {
    return toActionError(error);
  }
}
