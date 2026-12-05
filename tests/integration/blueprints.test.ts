import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createBlueprintDraft, publishBlueprint } from "@/server/exams/blueprint-service";
import { getExamOverview, startAttempt } from "@/server/exams/service";

const user = randomUUID();
let examId: string;
let subjectId: string;

beforeAll(async () => {
  const subject = await prisma.subject.findFirstOrThrow({
    where: { track: { slug: "bangladesh-bank-ad" } },
    orderBy: { position: "asc" },
    select: { id: true, trackId: true },
  });
  subjectId = subject.id;
});

afterEach(async () => {
  await prisma.examAttempt.deleteMany({ where: { userId: user } });
  // Deleting the exam cascades to its blueprints, published ones included.
  await prisma.exam.deleteMany({ where: { id: examId } });
});
afterAll(() => prisma.$disconnect());

async function newExam(): Promise<string> {
  const { trackId } = await prisma.subject.findUniqueOrThrow({ where: { id: subjectId }, select: { trackId: true } });
  const exam = await prisma.exam.create({
    data: { trackId, slug: `bp-test-${randomUUID()}`, title: "Blueprint test", durationMinutes: 99 },
  });
  examId = exam.id;
  return exam.id;
}

const draft = (overrides: Record<string, unknown> = {}) => ({
  examId,
  durationMinutes: 15,
  marksPerQuestion: "1",
  negativeMarkPerWrong: "0.25",
  sections: [{ subjectId, questionCount: 2 }],
  ...overrides,
});
const expectCode = (code: string) => expect.objectContaining({ code });

describe("exam blueprints", () => {
  it("numbers versions, computes total marks, and publishing retires the previous version", async () => {
    await newExam();
    const v1 = await createBlueprintDraft(draft());
    const v2 = await createBlueprintDraft(draft({ durationMinutes: 20 }));
    expect([v1.version, v2.version]).toEqual([1, 2]);

    await publishBlueprint(v1.id);
    await publishBlueprint(v2.id);
    const rows = await prisma.examBlueprint.findMany({ where: { examId }, orderBy: { version: "asc" } });
    expect(rows.map((r) => r.status)).toEqual(["RETIRED", "PUBLISHED"]);
    expect(rows[1].totalMarks.toString()).toBe("2");
    expect((await getExamOverview(examId))?.durationMinutes).toBe(20);
  });

  it("freezes a published version and its sections in the database", async () => {
    await newExam();
    const { id } = await createBlueprintDraft(draft());
    await publishBlueprint(id);

    await expect(prisma.examBlueprint.update({ where: { id }, data: { durationMinutes: 1 } })).rejects.toThrow(/cannot be changed/);
    await expect(prisma.blueprintSection.updateMany({ where: { blueprintId: id }, data: { questionCount: 1 } })).rejects.toThrow(/cannot be changed/);
    await expect(
      prisma.blueprintSection.create({ data: { blueprintId: id, subjectId, position: 5, questionCount: 1 } }),
    ).rejects.toThrow(/cannot be changed/);
    await expect(publishBlueprint(id)).rejects.toEqual(expectCode("INVALID_BLUEPRINT"));
  });

  it("refuses to publish what the approved pool or the Phase 1 exam screen can't serve", async () => {
    await newExam();
    const tooBig = await createBlueprintDraft(draft({ sections: [{ subjectId, questionCount: 500 }] }));
    await expect(publishBlueprint(tooBig.id)).rejects.toEqual(expectCode("INVALID_BLUEPRINT"));

    const mixed = await createBlueprintDraft(draft({ sections: [{ subjectId, questionCount: 1, difficultyMix: { easy: 50, medium: 50, hard: 0 } }] }));
    await expect(publishBlueprint(mixed.id)).rejects.toThrow(/difficulty mixes/);
  });

  it("rejects a bad difficulty mix and a subject from another track", async () => {
    await newExam();
    await expect(
      createBlueprintDraft(draft({ sections: [{ subjectId, questionCount: 1, difficultyMix: { easy: 50, medium: 20, hard: 0 } }] })),
    ).rejects.toEqual(expectCode("INVALID_BLUEPRINT"));
    const other = await prisma.subject.findFirstOrThrow({ where: { track: { slug: { not: "bangladesh-bank-ad" } } } });
    await expect(createBlueprintDraft(draft({ sections: [{ subjectId: other.id, questionCount: 1 }] }))).rejects.toThrow(/track/);
  });

  it("starts attempts from the published version only, and records which one", async () => {
    await newExam();
    await expect(startAttempt(user, examId)).rejects.toEqual(expectCode("NOT_PUBLISHED"));

    const { id } = await createBlueprintDraft(draft());
    await publishBlueprint(id);
    const attemptId = await startAttempt(user, examId);
    const attempt = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: { questions: true } });
    expect(attempt).toMatchObject({ blueprintId: id, mode: "FULL" });
    expect(attempt.questions).toHaveLength(2);
    expect(attempt.deadlineAt.getTime() - attempt.startedAt.getTime()).toBe(15 * 60_000);
  });

  it("gave every existing exam a published version 1 and every attempt a blueprint", async () => {
    const withoutPublished = await prisma.exam.count({
      where: { sections: { some: {} }, blueprints: { none: { status: "PUBLISHED" } } },
    });
    expect(withoutPublished).toBe(0);
    expect(await prisma.examAttempt.count({ where: { blueprintId: null } })).toBe(0);
  });
});
