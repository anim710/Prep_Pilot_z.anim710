import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import type { AiProvider } from "@/server/ai/provider";
import { DomainError } from "@/server/errors";
import { officialResources } from "./official-resources";
import { getProgress } from "@/server/progress/service";
import { buildPath } from "./path";

export class LearningError extends DomainError<"NOT_FOUND" | "INVALID_INPUT" | "EXAM_IN_PROGRESS"> {}

export const LEARNING = { practiceQuestions: 5, webSearchTtlMs: 7 * 24 * 60 * 60_000 };

const LESSON_SYSTEM = [
  "You are Prep Pilot, writing a short study lesson for a learner in Bangladesh preparing for job exams,",
  "interviews and IT careers. Write 400-700 words of plain text: why the topic matters, the key ideas",
  "with one worked example, common mistakes, then 3 quick self-check questions with their answers.",
  "Use short paragraphs and simple headings on their own lines; no Markdown tables.",
  "Never invent official facts such as exam dates, syllabuses, cut-off marks or circulars:",
  "tell the learner to check the official notice for those.",
].join(" ");

const WEB_SEARCH_SYSTEM = [
  "Search the web for free, reputable resources to learn the topic: tutorials, official documentation,",
  "video lessons and practice question sets. Prefer well-known educational sites and official sources.",
  "Reply in 3-5 plain-text sentences: what to study first, and which of the sources suit a beginner",
  "and which suit practice.",
].join(" ");

const notFound = () => new LearningError("NOT_FOUND", "That topic was not found.");

function topicIdOf(input: unknown): string {
  const parsed = z.uuid().safeParse(input);
  if (!parsed.success) throw notFound();
  return parsed.data;
}

async function topicContext(topicId: string) {
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { name: true, subject: { select: { name: true, track: { select: { name: true } } } } },
  });
  if (!topic) throw notFound();
  return topic;
}

const webLinksSchema = z.array(z.object({ title: z.string(), url: z.url({ protocol: /^https?$/ }) }));

// links is JSON we wrote ourselves, but parse it anyway so a bad row can't reach the page.
function toWebResult(row: { summary: string; links: unknown; suggestionsHtml: string | null; fetchedAt: Date }) {
  const links = webLinksSchema.safeParse(row.links);
  if (!links.success) {
    console.error(JSON.stringify({ event: "learning.web_search_bad_row", fetchedAt: row.fetchedAt }));
    return null;
  }
  return { summary: row.summary, links: links.data, suggestionsHtml: row.suggestionsHtml, fetchedAt: row.fetchedAt };
}

export async function getLearningPath(userId: string, trackSlug: string) {
  const track = await prisma.track.findUnique({
    where: { slug: trackSlug },
    select: {
      id: true,
      name: true,
      description: true,
      subjects: {
        orderBy: { position: "asc" },
        select: { id: true, name: true, topics: { orderBy: { position: "asc" }, select: { id: true, name: true } } },
      },
    },
  });
  if (!track) throw new LearningError("NOT_FOUND", "That learning path was not found.");

  const [done, progress] = await Promise.all([
    prisma.topicProgress.findMany({ where: { userId, topic: { subject: { trackId: track.id } } }, select: { topicId: true } }),
    getProgress(userId),
  ]);
  return {
    track: { name: track.name, description: track.description },
    ...buildPath(track.subjects, new Set(done.map((d) => d.topicId)), progress.weak),
  };
}

export async function getTopic(userId: string, topicIdInput: unknown) {
  const topic = await prisma.topic.findUnique({
    where: { id: topicIdOf(topicIdInput) },
    select: {
      id: true,
      name: true,
      subject: { select: { name: true, slug: true, track: { select: { name: true, slug: true } } } },
      lesson: { select: { content: true } },
      webSearch: { select: { summary: true, links: true, suggestionsHtml: true, fetchedAt: true } },
      progress: { where: { userId }, select: { completedAt: true } },
      resources: { where: { ownerId: userId }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, kind: true, url: true } },
      // shortcut: always the same first questions of the topic; randomise when the bank grows.
      questions: {
        where: { status: "APPROVED" },
        orderBy: { createdAt: "asc" },
        take: LEARNING.practiceQuestions,
        select: { id: true, stem: true, options: { orderBy: { position: "asc" }, select: { id: true, text: true } } },
      },
    },
  });
  if (!topic) throw notFound();

  return {
    id: topic.id,
    name: topic.name,
    subject: topic.subject.name,
    track: topic.subject.track,
    lesson: topic.lesson?.content ?? null,
    web: topic.webSearch ? toWebResult(topic.webSearch) : null,
    webStale: !topic.webSearch || Date.now() - topic.webSearch.fetchedAt.getTime() >= LEARNING.webSearchTtlMs,
    official: officialResources(topic.subject.track.slug, topic.subject.slug),
    done: topic.progress.length > 0,
    resources: topic.resources,
    questions: topic.questions,
  };
}

export async function setTopicDone(userId: string, topicIdInput: unknown, done: boolean): Promise<void> {
  const topicId = topicIdOf(topicIdInput);
  if (!done) {
    await prisma.topicProgress.deleteMany({ where: { userId, topicId } });
    return;
  }
  await topicContext(topicId);
  await prisma.topicProgress.upsert({ where: { userId_topicId: { userId, topicId } }, create: { userId, topicId }, update: {} });
}

// Practice checks one answer at a time on the server, so the page never holds the answer key.
// Mock exams draw from the same bank, so a question in the learner's running exam stays locked.
export async function checkPracticeAnswer(userId: string, questionIdInput: unknown, optionIdInput: unknown) {
  const ids = z.object({ questionId: z.uuid(), optionId: z.uuid() }).safeParse({ questionId: questionIdInput, optionId: optionIdInput });
  const invalid = () => new LearningError("INVALID_INPUT", "That answer could not be checked.");
  if (!ids.success) throw invalid();

  const inRunningExam = await prisma.attemptQuestion.count({
    where: { questionId: ids.data.questionId, attempt: { userId, status: "IN_PROGRESS", deadlineAt: { gt: new Date() } } },
  });
  if (inRunningExam > 0) {
    throw new LearningError("EXAM_IN_PROGRESS", "This question is in your running mock exam. Submit the exam first, then practise it.");
  }

  const question = await prisma.question.findFirst({
    where: { id: ids.data.questionId, status: "APPROVED" },
    select: { explanation: true, options: { select: { id: true, isCorrect: true } } },
  });
  if (!question?.options.some((o) => o.id === ids.data.optionId)) throw invalid();

  const correctOptionId = question.options.find((o) => o.isCorrect)?.id ?? null;
  return { correct: correctOptionId === ids.data.optionId, correctOptionId, explanation: question.explanation };
}

export async function getOrCreateLesson(provider: AiProvider, topicIdInput: unknown): Promise<string> {
  const topicId = topicIdOf(topicIdInput);
  const cached = await prisma.topicLesson.findUnique({ where: { topicId }, select: { content: true } });
  if (cached) return cached.content;

  const topic = await topicContext(topicId);
  const content = await provider.generateText({
    system: LESSON_SYSTEM,
    turns: [{ role: "user", text: `Topic: ${topic.name}\nSubject: ${topic.subject.name}\nPreparing for: ${topic.subject.track.name}` }],
    maxOutputTokens: 2048,
    temperature: 0.3,
  });
  // Two first views at once both generate; the first write wins and both get that lesson.
  const saved = await prisma.topicLesson.upsert({ where: { topicId }, create: { topicId, content }, update: {}, select: { content: true } });
  return saved.content;
}

export async function findWebResources(provider: AiProvider, topicIdInput: unknown, now: Date = new Date()) {
  const topicId = topicIdOf(topicIdInput);
  const cached = await prisma.topicWebSearch.findUnique({ where: { topicId } });
  const fresh = cached && now.getTime() - cached.fetchedAt.getTime() < LEARNING.webSearchTtlMs ? toWebResult(cached) : null;
  if (fresh) return fresh;

  const topic = await topicContext(topicId);
  const result = await provider.searchWeb({
    system: WEB_SEARCH_SYSTEM,
    query: `Free resources to learn "${topic.name}" (${topic.subject.name}) for: ${topic.subject.track.name}.`,
  });
  const data = { summary: result.summary, links: result.links, suggestionsHtml: result.suggestionsHtml, fetchedAt: now };
  await prisma.topicWebSearch.upsert({ where: { topicId }, create: { topicId, ...data }, update: data });
  return data;
}
