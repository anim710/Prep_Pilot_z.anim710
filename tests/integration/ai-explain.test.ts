import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import type { AiProvider, GenerateRequest } from "@/server/ai/provider";
import { explainAnswer } from "@/server/ai/tutor";
import { getAttemptForTaking, saveAnswer, startAttempt, submitAttempt } from "@/server/exams/service";

const owner = randomUUID();
const stranger = randomUUID();
const calls: GenerateRequest[] = [];
const provider: AiProvider = {
  async generateText(request) {
    calls.push(request);
    return "explanation";
  },
  async embed() {
    throw new Error("not used");
  },
  async searchWeb() {
    throw new Error("not used");
  },
};

afterEach(async () => {
  calls.length = 0;
  await prisma.examAttempt.deleteMany({ where: { userId: { in: [owner, stranger] } } });
});
afterAll(() => prisma.$disconnect());

async function itExamId(): Promise<string> {
  const exam = await prisma.exam.findFirstOrThrow({ where: { track: { slug: "it-software-jobs" } }, select: { id: true } });
  return exam.id;
}

describe("explainAnswer", () => {
  it("grounds the prompt in the verified answer key and the learner's wrong choice", async () => {
    const attemptId = await startAttempt(owner, await itExamId());
    const [first] = (await getAttemptForTaking(owner, attemptId)).questions;
    const wrong = await prisma.questionOption.findFirstOrThrow({ where: { questionId: first.questionId, isCorrect: false } });
    const right = await prisma.questionOption.findFirstOrThrow({ where: { questionId: first.questionId, isCorrect: true } });
    await saveAnswer(owner, attemptId, first.questionId, wrong.id);
    await submitAttempt(owner, attemptId);

    await explainAnswer(provider, owner, attemptId, 0);

    const prompt = calls[0].turns[0].text;
    expect(prompt).toContain(`Correct answer (verified answer key): ${right.text}`);
    expect(prompt).toContain(`Learner's answer: ${wrong.text}`);
    expect(prompt).toContain("why the learner's answer is wrong");
  });

  it("refuses other users and papers that are still in progress", async () => {
    const attemptId = await startAttempt(owner, await itExamId());

    await expect(explainAnswer(provider, owner, attemptId, 0)).rejects.toEqual(expect.objectContaining({ code: "NOT_FOUND" }));
    await submitAttempt(owner, attemptId);
    await expect(explainAnswer(provider, stranger, attemptId, 0)).rejects.toEqual(expect.objectContaining({ code: "NOT_FOUND" }));
    expect(calls).toHaveLength(0);
  });
});
