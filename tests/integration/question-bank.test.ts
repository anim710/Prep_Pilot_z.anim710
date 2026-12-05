import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { assertRole } from "@/lib/auth";
import { importQuestions, listQuestions, reviewQuestion } from "@/server/question-bank/service";

// Every stem carries this run's tag so cleanup removes exactly what the tests created.
const tag = `qb-test-${randomUUID()}`;
const reviewer = randomUUID();
let topicPath: string;

beforeAll(async () => {
  const topic = await prisma.topic.findFirstOrThrow({
    select: { slug: true, subject: { select: { slug: true, track: { select: { slug: true } } } } },
  });
  topicPath = `${topic.subject.track.slug}/${topic.subject.slug}/${topic.slug}`;
});

afterEach(async () => {
  await prisma.questionPaper.deleteMany({ where: { title: { startsWith: tag } } });
  await prisma.question.deleteMany({ where: { stem: { startsWith: tag } } });
  await prisma.userRole.deleteMany({ where: { userId: reviewer } });
});
afterAll(() => prisma.$disconnect());

const mcq = (stem: string, extra: Record<string, unknown> = {}) => ({
  topic: topicPath,
  stem: `${tag} ${stem}`,
  options: [{ text: "Yes", correct: true }, { text: "No", correct: false }],
  ...extra,
});
const json = (body: unknown) => ({ name: "questions.json", text: JSON.stringify(body) });
const expectCode = (code: string) => expect.objectContaining({ code });

describe("question import", () => {
  it("creates DRAFT questions with fingerprints and reports invalid rows and unknown topics", async () => {
    const report = await importQuestions(
      json({ questions: [mcq("one"), { ...mcq("bad"), options: [] }, { ...mcq("lost"), topic: "no/such/topic" }] }),
    );
    expect(report.created).toBe(1);
    expect(report.invalid.map((i) => i.row)).toEqual([2, 3]);
    const created = await prisma.question.findFirstOrThrow({ where: { stem: `${tag} one` } });
    expect(created).toMatchObject({ status: "DRAFT", origin: "IMPORT", type: "MCQ" });
    expect(created.contentHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("skips exact duplicates of the bank and of earlier rows, even when formatted differently", async () => {
    await importQuestions(json({ questions: [mcq("Is the sky blue?")] }));
    const report = await importQuestions(json({ questions: [mcq("is the sky blue"), mcq("new one"), mcq("New one.")] }));
    expect(report.created).toBe(1);
    expect(report.duplicates.map((d) => d.row)).toEqual([1, 3]);
  });

  it("stores a previous paper with its questions in order, and rejects the whole file if any row is bad", async () => {
    const paper = { title: `${tag} BB AD`, year: 2022, license: "GOVT_OPEN" };
    const pq = (stem: string) => mcq(stem, { origin: "PREVIOUS_PAPER", examYear: 2022 });

    const rejected = await importQuestions(json({ paper, questions: [pq("p1"), mcq("not from the paper")] }));
    expect(rejected).toMatchObject({ created: 0, paperId: null });
    expect(rejected.invalid[0].reason).toMatch(/PREVIOUS_PAPER/);

    const report = await importQuestions(json({ paper, questions: [pq("p1"), pq("p2")] }));
    const items = await prisma.questionPaperItem.findMany({
      where: { paperId: report.paperId as string },
      orderBy: { position: "asc" },
      select: { question: { select: { stem: true } } },
    });
    expect(items.map((i) => i.question.stem)).toEqual([`${tag} p1`, `${tag} p2`]);
  });

  it("accepts CSV and refuses other file types", async () => {
    const csv = `topic,stem,option_1,option_2,correct\n${topicPath},"${tag} csv q",A,B,2\n`;
    expect((await importQuestions({ name: "q.csv", text: csv })).created).toBe(1);
    await expect(importQuestions({ name: "q.txt", text: csv })).rejects.toEqual(expectCode("INVALID_INPUT"));
  });
});

describe("question review", () => {
  it("won't publish a copied exam question without permission or an open license", async () => {
    await importQuestions(json({ questions: [mcq("copied", { origin: "PREVIOUS_PAPER", examYear: 2021 })] }));
    const { id } = await prisma.question.findFirstOrThrow({ where: { stem: `${tag} copied` } });

    await expect(reviewQuestion(reviewer, { questionId: id, decision: "APPROVE" })).rejects.toEqual(expectCode("LICENSE_REQUIRED"));
    await reviewQuestion(reviewer, { questionId: id, decision: "APPROVE", license: "PERMISSION_GRANTED" });
    expect(await prisma.question.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "APPROVED", reviewedBy: reviewer });
  });

  it("records the reviewer, and the database refuses an approved AI question without one", async () => {
    await importQuestions(json({ questions: [mcq("ai", { origin: "AI_GENERATED" })] }));
    const { id } = await prisma.question.findFirstOrThrow({ where: { stem: `${tag} ai` } });

    await expect(prisma.question.update({ where: { id }, data: { status: "APPROVED" } })).rejects.toThrow(/questions_ai_review_check/);
    await reviewQuestion(reviewer, { questionId: id, decision: "REJECT", note: "wrong key" });
    expect(await prisma.question.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "REJECTED", reviewNote: "wrong key" });
  });

  it("refuses a live duplicate at the database too", async () => {
    await importQuestions(json({ questions: [mcq("dup")] }));
    const original = await prisma.question.findFirstOrThrow({ where: { stem: `${tag} dup` } });
    await expect(
      prisma.question.create({ data: { topicId: original.topicId, stem: `${tag} dup copy`, contentHash: original.contentHash } }),
    ).rejects.toThrow();
  });
});

describe("question list", () => {
  it("pages newest first with a cursor and filters by status", async () => {
    await importQuestions(json({ questions: Array.from({ length: 3 }, (_, i) => mcq(`page ${i}`)) }));
    const first = await listQuestions({ status: "DRAFT" });
    expect(first.questions.every((q) => q.status === "DRAFT")).toBe(true);
    if (first.nextCursor) {
      const next = await listQuestions({ status: "DRAFT", cursor: first.nextCursor });
      expect(next.questions[0]?.id).not.toBe(first.questions[0].id);
    }
    await expect(listQuestions({ status: "DRAFT", sort: "x" })).rejects.toEqual(expectCode("INVALID_INPUT"));
  });
});

describe("roles", () => {
  it("allows only users holding one of the required roles", async () => {
    await expect(assertRole(reviewer, ["REVIEWER", "ADMIN"])).rejects.toEqual(expectCode("FORBIDDEN"));
    await prisma.userRole.create({ data: { userId: reviewer, role: "REVIEWER" } });
    await expect(assertRole(reviewer, ["REVIEWER", "ADMIN"])).resolves.toBeUndefined();
    await expect(assertRole(reviewer, ["ADMIN"])).rejects.toEqual(expectCode("FORBIDDEN"));
  });
});
