import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  ExamError,
  getAttemptForTaking,
  getResult,
  saveAnswer,
  startAttempt,
  submitAttempt,
} from "@/server/exams/service";

const owner = randomUUID();
const stranger = randomUUID();
let examId: string;
let paperSize: number;

beforeAll(async () => {
  const exam = await prisma.exam.findFirstOrThrow({
    where: { track: { slug: "bangladesh-bank-ad" } },
    select: { id: true, sections: { select: { questionCount: true } } },
  });
  examId = exam.id;
  paperSize = exam.sections.reduce((sum, s) => sum + s.questionCount, 0);
});

afterEach(() => prisma.examAttempt.deleteMany({ where: { userId: { in: [owner, stranger] } } }));
afterAll(() => prisma.$disconnect());

async function correctOptionFor(questionId: string): Promise<string> {
  const option = await prisma.questionOption.findFirstOrThrow({ where: { questionId, isCorrect: true } });
  return option.id;
}

async function wrongOptionFor(questionId: string): Promise<string> {
  const option = await prisma.questionOption.findFirstOrThrow({ where: { questionId, isCorrect: false } });
  return option.id;
}

const expectCode = (code: string) => expect.objectContaining({ name: "ExamError", code });

describe("exam service", () => {
  it("draws a paper of distinct approved questions and resumes it on a second start", async () => {
    const first = await startAttempt(owner, examId);
    const again = await startAttempt(owner, examId);
    expect(again).toBe(first);

    const paper = await getAttemptForTaking(owner, first);
    expect(paper.questions).toHaveLength(paperSize);
    expect(new Set(paper.questions.map((q) => q.questionId)).size).toBe(paperSize);
  });

  it("never sends answer keys with the paper being taken", async () => {
    const attemptId = await startAttempt(owner, examId);
    const paper = await getAttemptForTaking(owner, attemptId);
    expect(JSON.stringify(paper)).not.toContain("isCorrect");
  });

  it("hides one user's attempt from another user", async () => {
    const attemptId = await startAttempt(owner, examId);
    const { questions } = await getAttemptForTaking(owner, attemptId);
    const q = questions[0];

    await expect(getAttemptForTaking(stranger, attemptId)).rejects.toEqual(expectCode("NOT_FOUND"));
    await expect(saveAnswer(stranger, attemptId, q.questionId, q.options[0].id)).rejects.toEqual(expectCode("NOT_FOUND"));
    await expect(submitAttempt(stranger, attemptId)).rejects.toEqual(expectCode("NOT_FOUND"));
    await submitAttempt(owner, attemptId);
    await expect(getResult(stranger, attemptId)).rejects.toEqual(expectCode("NOT_FOUND"));
  });

  it("rejects an option that belongs to a different question", async () => {
    const attemptId = await startAttempt(owner, examId);
    const [q1, q2] = (await getAttemptForTaking(owner, attemptId)).questions;
    await expect(saveAnswer(owner, attemptId, q1.questionId, q2.options[0].id)).rejects.toBeInstanceOf(ExamError);
    await expect(saveAnswer(owner, attemptId, q1.questionId, q2.options[0].id)).rejects.toEqual(expectCode("INVALID_ANSWER"));
  });

  it("scores with negative marking, is idempotent, and then closes the paper", async () => {
    const attemptId = await startAttempt(owner, examId);
    const [first, second, ...rest] = (await getAttemptForTaking(owner, attemptId)).questions;

    await saveAnswer(owner, attemptId, first.questionId, await correctOptionFor(first.questionId));
    await saveAnswer(owner, attemptId, second.questionId, await wrongOptionFor(second.questionId));

    await submitAttempt(owner, attemptId);
    await submitAttempt(owner, attemptId);

    const result = await getResult(owner, attemptId);
    // 1 correct (+1.00), 1 wrong (-0.25), the rest skipped.
    expect(result.score).toBe("0.75");
    const totals = result.bySubject.reduce(
      (acc, s) => ({ correct: acc.correct + s.correct, wrong: acc.wrong + s.wrong, skipped: acc.skipped + s.skipped }),
      { correct: 0, wrong: 0, skipped: 0 },
    );
    expect(totals).toEqual({ correct: 1, wrong: 1, skipped: rest.length });

    await expect(saveAnswer(owner, attemptId, first.questionId, null)).rejects.toEqual(expectCode("CLOSED"));
  });

  it("auto-submits when the server-side deadline has passed and refuses late answers", async () => {
    const attemptId = await startAttempt(owner, examId);
    const { questions } = await getAttemptForTaking(owner, attemptId);
    await prisma.examAttempt.update({
      where: { id: attemptId },
      data: { startedAt: new Date(Date.now() - 120_000), deadlineAt: new Date(Date.now() - 60_000) },
    });

    await expect(saveAnswer(owner, attemptId, questions[0].questionId, questions[0].options[0].id)).rejects.toEqual(
      expectCode("CLOSED"),
    );
    const paper = await getAttemptForTaking(owner, attemptId);
    expect(paper.status).toBe("SUBMITTED");
    expect((await getResult(owner, attemptId)).score).toBe("0.00");
  });
});
