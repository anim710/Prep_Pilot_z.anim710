import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getAttemptForTaking, saveAnswer, startAttempt, submitAttempt } from "@/server/exams/service";
import { getProgress } from "@/server/progress/service";

const owner = randomUUID();
const stranger = randomUUID();
let examId: string;

beforeAll(async () => {
  const exam = await prisma.exam.findFirstOrThrow({ where: { track: { slug: "it-software-jobs" } }, select: { id: true } });
  examId = exam.id;
});

afterEach(() => prisma.examAttempt.deleteMany({ where: { userId: { in: [owner, stranger] } } }));
afterAll(() => prisma.$disconnect());

const option = (questionId: string, isCorrect: boolean) =>
  prisma.questionOption.findFirstOrThrow({ where: { questionId, isCorrect } }).then((o) => o.id);

describe("getProgress", () => {
  it("tallies the owner's submitted answers by topic and ignores open attempts and other users", async () => {
    const attemptId = await startAttempt(owner, examId);
    const [first, second, ...rest] = (await getAttemptForTaking(owner, attemptId)).questions;
    await saveAnswer(owner, attemptId, first.questionId, await option(first.questionId, true));
    await saveAnswer(owner, attemptId, second.questionId, await option(second.questionId, false));

    expect((await getProgress(owner)).overall.seen).toBe(0); // still in progress

    await submitAttempt(owner, attemptId);
    await startAttempt(stranger, examId);

    const progress = await getProgress(owner);
    expect(progress.overall).toEqual({ seen: 2 + rest.length, answered: 2, correct: 1, accuracy: 50 });
    expect(progress.topics.reduce((n, t) => n + t.skipped, 0)).toBe(rest.length);

    expect((await getProgress(stranger)).topics).toEqual([]);
  });
});
