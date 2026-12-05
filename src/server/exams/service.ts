import "server-only";
import { prisma } from "@/lib/db";
import { DomainError } from "@/server/errors";
import { pickRandom, scoreAnswers } from "./scoring";

export type ExamErrorCode = "NOT_FOUND" | "CLOSED" | "INVALID_ANSWER" | "NOT_ENOUGH_QUESTIONS" | "NOT_PUBLISHED" | "INVALID_BLUEPRINT";

export class ExamError extends DomainError<ExamErrorCode> {}

// Allows an answer clicked in the final seconds to land despite network latency.
const SAVE_GRACE_MS = 5_000;

// The exam as currently published; null when it doesn't exist or has no published version.
export async function getExamOverview(examId: string) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: {
      id: true,
      title: true,
      track: { select: { name: true } },
      blueprints: {
        where: { status: "PUBLISHED" },
        select: {
          durationMinutes: true,
          marksPerQuestion: true,
          negativeMarkPerWrong: true,
          totalMarks: true,
          sections: { orderBy: { position: "asc" }, select: { questionCount: true, subject: { select: { name: true } } } },
        },
      },
    },
  });
  const published = exam?.blueprints[0];
  if (!exam || !published) return null;
  return { id: exam.id, title: exam.title, track: exam.track, ...published };
}

// Resumes the user's open attempt if one exists, otherwise draws a new paper.
export async function startAttempt(userId: string, examId: string, now = new Date()): Promise<string> {
  return prisma.$transaction(async (tx) => {
    // Serialize concurrent starts for the same user+exam so a double click can't open two papers.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userId}:${examId}`}))`;

    const open = await tx.examAttempt.findFirst({
      where: { userId, examId, status: "IN_PROGRESS", deadlineAt: { gt: now } },
      select: { id: true },
    });
    if (open) return open.id;

    const blueprint = await tx.examBlueprint.findFirst({
      where: { examId, status: "PUBLISHED" },
      select: {
        id: true,
        durationMinutes: true,
        sections: { orderBy: { position: "asc" }, select: { subjectId: true, questionCount: true, questionTypes: true } },
      },
    });
    if (!blueprint) {
      const exists = await tx.exam.count({ where: { id: examId } });
      throw exists ? new ExamError("NOT_PUBLISHED", "This exam is not open yet.") : new ExamError("NOT_FOUND", "Exam not found.");
    }

    const chosen: string[] = [];
    for (const section of blueprint.sections) {
      const pool = await tx.question.findMany({
        where: { status: "APPROVED", type: { in: section.questionTypes }, topic: { subjectId: section.subjectId }, id: { notIn: chosen } },
        select: { id: true },
      });
      if (pool.length < section.questionCount) {
        throw new ExamError("NOT_ENOUGH_QUESTIONS", "This exam does not have enough approved questions yet.");
      }
      chosen.push(...pickRandom(pool.map((q) => q.id), section.questionCount));
    }

    const attempt = await tx.examAttempt.create({
      data: {
        examId,
        userId,
        blueprintId: blueprint.id,
        mode: "FULL",
        startedAt: now,
        deadlineAt: new Date(now.getTime() + blueprint.durationMinutes * 60_000),
        questions: { create: chosen.map((questionId, position) => ({ questionId, position })) },
      },
      select: { id: true },
    });
    return attempt.id;
  });
}

export type AttemptForTaking = {
  id: string;
  examTitle: string;
  deadlineAt: Date;
  status: "IN_PROGRESS" | "SUBMITTED";
  questions: { questionId: string; stem: string; options: { id: string; text: string }[]; selectedOptionId: string | null }[];
};

// The paper as the candidate sees it. Never selects isCorrect: answer keys stay on the server.
export async function getAttemptForTaking(userId: string, attemptId: string, now = new Date()): Promise<AttemptForTaking> {
  const attempt = await prisma.examAttempt.findFirst({
    where: { id: attemptId, userId },
    select: {
      id: true,
      status: true,
      deadlineAt: true,
      exam: { select: { title: true } },
      questions: {
        orderBy: { position: "asc" },
        select: {
          questionId: true,
          selectedOptionId: true,
          question: { select: { stem: true, options: { orderBy: { position: "asc" }, select: { id: true, text: true } } } },
        },
      },
    },
  });
  if (!attempt) throw new ExamError("NOT_FOUND", "Attempt not found.");

  let status = attempt.status;
  if (status === "IN_PROGRESS" && attempt.deadlineAt <= now) {
    await submitAttempt(userId, attemptId, now);
    status = "SUBMITTED";
  }

  return {
    id: attempt.id,
    examTitle: attempt.exam.title,
    deadlineAt: attempt.deadlineAt,
    status,
    questions: attempt.questions.map((row) => ({
      questionId: row.questionId,
      stem: row.question.stem,
      options: row.question.options,
      selectedOptionId: row.selectedOptionId,
    })),
  };
}

export async function saveAnswer(
  userId: string,
  attemptId: string,
  questionId: string,
  optionId: string | null,
  now = new Date(),
): Promise<void> {
  const row = await prisma.attemptQuestion.findFirst({
    where: { attemptId, questionId, attempt: { userId } },
    select: { id: true, attempt: { select: { status: true, deadlineAt: true } } },
  });
  if (!row) throw new ExamError("NOT_FOUND", "Question not found in this attempt.");
  if (row.attempt.status !== "IN_PROGRESS" || now.getTime() > row.attempt.deadlineAt.getTime() + SAVE_GRACE_MS) {
    throw new ExamError("CLOSED", "This exam is closed.");
  }
  if (optionId !== null) {
    const belongs = await prisma.questionOption.count({ where: { id: optionId, questionId } });
    if (belongs === 0) throw new ExamError("INVALID_ANSWER", "That option does not belong to this question.");
  }

  // Conditional on IN_PROGRESS so a save racing a submit cannot change a graded paper.
  const { count } = await prisma.attemptQuestion.updateMany({
    where: { id: row.id, attempt: { status: "IN_PROGRESS" } },
    data: { selectedOptionId: optionId },
  });
  if (count === 0) throw new ExamError("CLOSED", "This exam is closed.");
}

// Idempotent: submitting an already submitted attempt is a no-op.
export async function submitAttempt(userId: string, attemptId: string, now = new Date()): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const attempt = await tx.examAttempt.findFirst({
      where: { id: attemptId, userId },
      select: {
        status: true,
        blueprint: { select: { marksPerQuestion: true, negativeMarkPerWrong: true } },
        questions: {
          select: {
            id: true,
            selectedOptionId: true,
            question: { select: { options: { where: { isCorrect: true }, select: { id: true } } } },
          },
        },
      },
    });
    if (!attempt) throw new ExamError("NOT_FOUND", "Attempt not found.");
    if (attempt.status === "SUBMITTED") return;
    // Migration add_blueprints gave every attempt a blueprint; new ones get it at start.
    if (!attempt.blueprint) throw new Error(`Attempt ${attemptId} has no blueprint`);

    const graded = attempt.questions.map((row) => {
      const correctOptionId = row.question.options[0]?.id;
      if (!correctOptionId) throw new Error(`Question in attempt ${attemptId} has no correct option`);
      return { rowId: row.id, selectedOptionId: row.selectedOptionId, correctOptionId };
    });
    const summary = scoreAnswers(graded, {
      marksPerQuestion: attempt.blueprint.marksPerQuestion.toString(),
      negativeMarkPerWrong: attempt.blueprint.negativeMarkPerWrong.toString(),
    });

    const claimed = await tx.examAttempt.updateMany({
      where: { id: attemptId, status: "IN_PROGRESS" },
      data: { status: "SUBMITTED", submittedAt: now, score: summary.score },
    });
    if (claimed.count === 0) return; // A concurrent submit won; its grading stands.

    const answered = graded.filter((g) => g.selectedOptionId !== null);
    await tx.attemptQuestion.updateMany({
      where: { id: { in: answered.filter((g) => g.selectedOptionId === g.correctOptionId).map((g) => g.rowId) } },
      data: { isCorrect: true },
    });
    await tx.attemptQuestion.updateMany({
      where: { id: { in: answered.filter((g) => g.selectedOptionId !== g.correctOptionId).map((g) => g.rowId) } },
      data: { isCorrect: false },
    });
  });
}

export type SubjectBreakdown = { subject: string; correct: number; wrong: number; skipped: number; total: number };

export async function getResult(userId: string, attemptId: string) {
  const attempt = await prisma.examAttempt.findFirst({
    where: { id: attemptId, userId, status: "SUBMITTED" },
    select: {
      score: true,
      submittedAt: true,
      exam: { select: { id: true, title: true } },
      blueprint: { select: { totalMarks: true } },
      questions: {
        orderBy: { position: "asc" },
        select: {
          selectedOptionId: true,
          isCorrect: true,
          question: {
            select: {
              stem: true,
              explanation: true,
              topic: { select: { subject: { select: { name: true } } } },
              options: { orderBy: { position: "asc" }, select: { id: true, text: true, isCorrect: true } },
            },
          },
        },
      },
    },
  });
  if (!attempt) throw new ExamError("NOT_FOUND", "Result not found.");

  const bySubject = new Map<string, SubjectBreakdown>();
  for (const row of attempt.questions) {
    const subject = row.question.topic.subject.name;
    const entry = bySubject.get(subject) ?? { subject, correct: 0, wrong: 0, skipped: 0, total: 0 };
    entry.total += 1;
    if (row.isCorrect === true) entry.correct += 1;
    else if (row.isCorrect === false) entry.wrong += 1;
    else entry.skipped += 1;
    bySubject.set(subject, entry);
  }

  return {
    examId: attempt.exam.id,
    examTitle: attempt.exam.title,
    score: attempt.score?.toFixed(2) ?? "0.00",
    maxScore: attempt.blueprint?.totalMarks.toFixed(2) ?? "0.00",
    submittedAt: attempt.submittedAt,
    bySubject: [...bySubject.values()],
    questions: attempt.questions.map((row) => ({
      stem: row.question.stem,
      explanation: row.question.explanation,
      subject: row.question.topic.subject.name,
      options: row.question.options,
      selectedOptionId: row.selectedOptionId,
      isCorrect: row.isCorrect,
    })),
  };
}
