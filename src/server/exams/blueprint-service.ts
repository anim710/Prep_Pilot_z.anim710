import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { DEFAULT_RULES, blueprintRulesSchema, markString, totalMarks, unsupportedBeforePhase2 } from "./blueprint";
import { ExamError } from "./service";

const percent = z.number().int().min(0).max(100);

const sectionSchema = z
  .object({
    subjectId: z.uuid(),
    questionCount: z.number().int().min(1).max(500),
    questionTypes: z.array(z.enum(["MCQ", "NUMERICAL", "WRITTEN", "CODING"])).min(1).default(["MCQ"]),
    difficultyMix: z
      .object({ easy: percent, medium: percent, hard: percent })
      .strict()
      .refine((m) => m.easy + m.medium + m.hard === 100, "difficulty percentages must add up to 100")
      .optional(),
    marksPerQuestion: markString.optional(),
    negativeMarkPerWrong: markString.optional(),
    timeLimitMinutes: z.number().int().min(1).max(600).optional(),
  })
  .strict();

const draftSchema = z
  .object({
    examId: z.uuid(),
    durationMinutes: z.number().int().min(1).max(600),
    marksPerQuestion: markString,
    negativeMarkPerWrong: markString,
    rules: blueprintRulesSchema.partial().default({}),
    sourceRefs: z
      .array(z.object({ title: z.string().trim().min(1).max(300), url: z.url({ protocol: /^https?$/ }).optional(), year: z.number().int().min(1950).max(2100).optional() }).strict())
      .max(10)
      .default([]),
    sections: z.array(sectionSchema).min(1).max(20),
  })
  .strict();

export type BlueprintDraftInput = z.input<typeof draftSchema>;

// A new DRAFT version (highest version + 1). Totals are computed, never typed in, so they always match.
export async function createBlueprintDraft(input: unknown): Promise<{ id: string; version: number }> {
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) throw new ExamError("INVALID_BLUEPRINT", parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;

  return prisma.$transaction(async (tx) => {
    // Serialize version numbering per exam.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`blueprint:${d.examId}`}))`;
    const exam = await tx.exam.findUnique({ where: { id: d.examId }, select: { trackId: true } });
    if (!exam) throw new ExamError("NOT_FOUND", "Exam not found.");

    const subjectIds = [...new Set(d.sections.map((s) => s.subjectId))];
    const inTrack = await tx.subject.count({ where: { id: { in: subjectIds }, trackId: exam.trackId } });
    if (inTrack !== subjectIds.length) throw new ExamError("INVALID_BLUEPRINT", "Every section's subject must belong to the exam's track.");

    const latest = await tx.examBlueprint.aggregate({ where: { examId: d.examId }, _max: { version: true } });
    const version = (latest._max.version ?? 0) + 1;
    const created = await tx.examBlueprint.create({
      data: {
        examId: d.examId,
        version,
        durationMinutes: d.durationMinutes,
        marksPerQuestion: d.marksPerQuestion,
        negativeMarkPerWrong: d.negativeMarkPerWrong,
        totalMarks: totalMarks(d.marksPerQuestion, d.sections.map((s) => ({ questionCount: s.questionCount, marksPerQuestion: s.marksPerQuestion ?? null }))),
        rules: { ...DEFAULT_RULES, ...d.rules },
        sourceRefs: d.sourceRefs,
        sections: {
          create: d.sections.map((s, position) => ({
            position,
            subjectId: s.subjectId,
            questionCount: s.questionCount,
            questionTypes: s.questionTypes,
            easyPercent: s.difficultyMix?.easy,
            mediumPercent: s.difficultyMix?.medium,
            hardPercent: s.difficultyMix?.hard,
            marksPerQuestion: s.marksPerQuestion,
            negativeMarkPerWrong: s.negativeMarkPerWrong,
            timeLimitMinutes: s.timeLimitMinutes,
          })),
        },
      },
      select: { id: true, version: true },
    });
    return created;
  });
}

// Publishes a draft and retires the version it replaces. Refused when the approved question pool can't
// fill a section, so a published exam can always be started.
export async function publishBlueprint(blueprintId: string, now = new Date()): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const draft = await tx.examBlueprint.findUnique({
      where: { id: blueprintId },
      select: {
        examId: true,
        status: true,
        sections: {
          orderBy: { position: "asc" },
          select: {
            position: true, subjectId: true, questionCount: true, questionTypes: true, easyPercent: true,
            marksPerQuestion: true, negativeMarkPerWrong: true, timeLimitMinutes: true,
          },
        },
      },
    });
    if (!draft) throw new ExamError("NOT_FOUND", "Blueprint not found.");
    if (draft.status !== "DRAFT") throw new ExamError("INVALID_BLUEPRINT", "Only a draft can be published.");
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`blueprint:${draft.examId}`}))`;

    const problems = unsupportedBeforePhase2(
      draft.sections.map((s) => ({
        position: s.position,
        questionTypes: s.questionTypes,
        hasDifficultyMix: s.easyPercent !== null,
        hasMarkOverride: s.marksPerQuestion !== null || s.negativeMarkPerWrong !== null,
        hasTimeLimit: s.timeLimitMinutes !== null,
      })),
    );
    // The paper never repeats a question, so sections sharing a subject share its pool.
    const needBySubject = new Map<string, { count: number; types: Set<string> }>();
    for (const s of draft.sections) {
      const need = needBySubject.get(s.subjectId) ?? { count: 0, types: new Set<string>() };
      need.count += s.questionCount;
      s.questionTypes.forEach((t) => need.types.add(t));
      needBySubject.set(s.subjectId, need);
    }
    for (const [subjectId, need] of needBySubject) {
      const available = await tx.question.count({
        where: { status: "APPROVED", type: { in: [...need.types] as ("MCQ" | "NUMERICAL" | "WRITTEN" | "CODING")[] }, topic: { subjectId } },
      });
      if (available < need.count) problems.push(`A subject needs ${need.count} approved questions but has ${available}.`);
    }
    if (problems.length) throw new ExamError("INVALID_BLUEPRINT", problems.join(" "));

    await tx.examBlueprint.updateMany({ where: { examId: draft.examId, status: "PUBLISHED" }, data: { status: "RETIRED" } });
    await tx.examBlueprint.update({ where: { id: blueprintId }, data: { status: "PUBLISHED", publishedAt: now } });
  });
}
