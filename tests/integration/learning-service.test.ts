import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { AiError, type AiProvider, type WebSearchRequest } from "@/server/ai/provider";
import {
  checkPracticeAnswer,
  findWebResources,
  getLearningPath,
  getOrCreateLesson,
  getTopic,
  LEARNING,
  setTopicDone,
} from "@/server/learning/service";
import { getAttemptForTaking, startAttempt, submitAttempt } from "@/server/exams/service";
import { addLinkResource } from "@/server/resources/service";

const owner = randomUUID();
const stranger = randomUUID();
const code = (c: string) => expect.objectContaining({ name: "LearningError", code: c });

let topicId: string;
let otherTopicId: string;

function fakeProvider() {
  const calls = { lesson: 0, search: [] as WebSearchRequest[] };
  const provider: AiProvider = {
    async generateText() {
      calls.lesson++;
      return `Lesson ${calls.lesson}`;
    },
    async embed() {
      throw new Error("not used");
    },
    async searchWeb(request) {
      calls.search.push(request);
      return {
        summary: `Summary ${calls.search.length}`,
        links: [{ title: "MDN", url: "https://developer.mozilla.org/" }],
        suggestionsHtml: "<div>chips</div>",
      };
    },
  };
  return { provider, calls };
}

beforeAll(async () => {
  const topics = await prisma.topic.findMany({
    where: { subject: { track: { slug: "it-software-jobs" } } },
    orderBy: [{ subject: { position: "asc" } }, { position: "asc" }],
    select: { id: true },
  });
  [topicId, otherTopicId] = topics.map((t) => t.id);
});

afterEach(async () => {
  await prisma.topicProgress.deleteMany({ where: { userId: { in: [owner, stranger] } } });
  await prisma.topicLesson.deleteMany({ where: { topicId } });
  await prisma.topicWebSearch.deleteMany({ where: { topicId } });
  await prisma.resource.deleteMany({ where: { ownerId: { in: [owner, stranger] } } });
  await prisma.examAttempt.deleteMany({ where: { userId: { in: [owner, stranger] } } });
});
afterAll(() => prisma.$disconnect());

describe("learning path", () => {
  it("lists the track's topics in order with only the owner's ticks", async () => {
    await setTopicDone(owner, topicId, true);
    await setTopicDone(owner, topicId, true); // idempotent
    await setTopicDone(stranger, otherTopicId, true);

    const path = await getLearningPath(owner, "it-software-jobs");
    const topics = path.subjects.flatMap((s) => s.topics);
    expect(topics[0]).toMatchObject({ id: topicId, done: true });
    expect(topics.filter((t) => t.done).map((t) => t.id)).toEqual([topicId]);
    expect(path.next?.id).toBe(otherTopicId);

    await setTopicDone(owner, topicId, false);
    expect((await getLearningPath(owner, "it-software-jobs")).completed.done).toBe(0);
  });

  it("rejects unknown tracks and topics", async () => {
    await expect(getLearningPath(owner, "no-such-track")).rejects.toEqual(code("NOT_FOUND"));
    await expect(setTopicDone(owner, randomUUID(), true)).rejects.toEqual(code("NOT_FOUND"));
    await expect(getTopic(owner, "not-a-uuid")).rejects.toEqual(code("NOT_FOUND"));
  });
});

describe("topic page", () => {
  it("shows the owner's resources only and practice options without the answer key", async () => {
    await addLinkResource(owner, { title: "Mine", url: "https://mine.example/", topicId });
    await addLinkResource(stranger, { title: "Theirs", url: "https://theirs.example/", topicId });

    const topic = await getTopic(owner, topicId);
    expect(topic.resources.map((r) => r.title)).toEqual(["Mine"]);
    expect(topic.questions.length).toBeGreaterThan(0);
    expect(topic.questions.length).toBeLessThanOrEqual(LEARNING.practiceQuestions);
    expect(JSON.stringify(topic.questions)).not.toContain("isCorrect");
    expect(topic).toMatchObject({ lesson: null, web: null, done: false });
  });

  it("checks a practice answer on the server and rejects options from another question", async () => {
    const [first, second] = (await getTopic(owner, topicId)).questions;
    const key = await prisma.questionOption.findFirstOrThrow({ where: { questionId: first.id, isCorrect: true } });
    const wrong = first.options.find((o) => o.id !== key.id)!;

    expect(await checkPracticeAnswer(owner, first.id, key.id)).toMatchObject({ correct: true, correctOptionId: key.id });
    expect(await checkPracticeAnswer(owner, first.id, wrong.id)).toMatchObject({ correct: false, correctOptionId: key.id });
    await expect(checkPracticeAnswer(owner, first.id, second?.options[0].id ?? randomUUID())).rejects.toEqual(code("INVALID_INPUT"));
  });

  it("won't check a question from the learner's running mock exam until it is submitted", async () => {
    const exam = await prisma.exam.findFirstOrThrow({ where: { track: { slug: "it-software-jobs" } }, select: { id: true } });
    const attemptId = await startAttempt(owner, exam.id);
    const [examQuestion] = (await getAttemptForTaking(owner, attemptId)).questions;
    const option = await prisma.questionOption.findFirstOrThrow({ where: { questionId: examQuestion.questionId } });

    await expect(checkPracticeAnswer(owner, examQuestion.questionId, option.id)).rejects.toEqual(code("EXAM_IN_PROGRESS"));
    await expect(checkPracticeAnswer(stranger, examQuestion.questionId, option.id)).resolves.toHaveProperty("correct");

    await submitAttempt(owner, attemptId);
    await expect(checkPracticeAnswer(owner, examQuestion.questionId, option.id)).resolves.toHaveProperty("correct");
  });
});

describe("AI content cache", () => {
  it("writes a topic's lesson once and serves it from the database afterwards", async () => {
    const { provider, calls } = fakeProvider();
    expect(await getOrCreateLesson(provider, topicId)).toBe("Lesson 1");
    expect(await getOrCreateLesson(provider, topicId)).toBe("Lesson 1");
    expect(calls.lesson).toBe(1);
    expect((await getTopic(stranger, topicId)).lesson).toBe("Lesson 1");
  });

  it("reuses a web search until it is older than the refresh window", async () => {
    const { provider, calls } = fakeProvider();
    const t0 = new Date("2026-12-01T00:00:00Z");
    await findWebResources(provider, topicId, t0);
    const cached = await findWebResources(provider, topicId, new Date(t0.getTime() + LEARNING.webSearchTtlMs - 1));
    expect(calls.search).toHaveLength(1);
    expect(cached).toMatchObject({ summary: "Summary 1", links: [{ title: "MDN", url: "https://developer.mozilla.org/" }] });

    const refreshed = await findWebResources(provider, topicId, new Date(t0.getTime() + LEARNING.webSearchTtlMs + 1));
    expect(calls.search).toHaveLength(2);
    expect(refreshed.summary).toBe("Summary 2");
    expect(calls.search[0].query).toContain((await getTopic(owner, topicId)).name);
  });

  it("keeps the topic usable when web search is out of quota", async () => {
    const { provider } = fakeProvider();
    provider.searchWeb = async () => {
      throw new AiError("UNAVAILABLE", "Web search is temporarily unavailable.");
    };

    await expect(findWebResources(provider, topicId)).rejects.toThrow("Web search is temporarily unavailable.");
    expect(await prisma.topicWebSearch.count({ where: { topicId } })).toBe(0); // nothing half-cached
    expect(await getOrCreateLesson(provider, topicId)).toBe("Lesson 1"); // other AI features unaffected
    const topic = await getTopic(owner, topicId);
    expect(topic.web).toBeNull();
    expect(topic.official.length).toBeGreaterThan(0);
  });
});
