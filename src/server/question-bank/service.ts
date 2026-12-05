import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { DomainError } from "@/server/errors";
import { questionFingerprint } from "./fingerprint";
import {
  IMPORT_LIMITS,
  ImportFormatError,
  isPermittedLicense,
  parseCsvImport,
  parseJsonImport,
  type ParsedImport,
  type QuestionRow,
} from "./import-format";

export type QuestionBankErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "LICENSE_REQUIRED" | "CONFLICT";
export class QuestionBankError extends DomainError<QuestionBankErrorCode> {}

const PAGE_SIZE = 50;

const listSchema = z
  .object({
    status: z.enum(["DRAFT", "APPROVED", "REJECTED"]).optional(),
    origin: z.enum(["PREVIOUS_PAPER", "ADMIN", "AI_GENERATED", "IMPORT"]).optional(),
    type: z.enum(["MCQ", "NUMERICAL", "WRITTEN", "CODING"]).optional(),
    cursor: z.uuid().optional(),
  })
  .strict();

// Newest first, cursor-paginated. Admin-only: includes answer keys.
export async function listQuestions(input: unknown) {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) throw new QuestionBankError("INVALID_INPUT", "Invalid filters.");
  const { cursor, ...where } = parsed.data;

  const rows = await prisma.question.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true, stem: true, type: true, status: true, origin: true, difficulty: true, examYear: true, license: true,
      source: true, sourceUrl: true, explanation: true, numericAnswer: true, numericTolerance: true, modelAnswer: true,
      keyPoints: true, reviewNote: true, createdAt: true,
      topic: { select: { name: true, subject: { select: { name: true, track: { select: { name: true } } } } } },
      options: { orderBy: { position: "asc" }, select: { id: true, text: true, isCorrect: true } },
    },
  });
  const page = rows.slice(0, PAGE_SIZE);
  return {
    questions: page.map((q) => ({
      ...q,
      numericAnswer: q.numericAnswer?.toString() ?? null,
      numericTolerance: q.numericTolerance?.toString() ?? null,
    })),
    nextCursor: rows.length > PAGE_SIZE ? page[page.length - 1].id : null,
  };
}

const reviewSchema = z
  .object({
    questionId: z.uuid(),
    decision: z.enum(["APPROVE", "REJECT"]),
    note: z.string().trim().max(1000).optional(),
    license: z.enum(["UNKNOWN", "PUBLIC_DOMAIN", "GOVT_OPEN", "CC_BY", "CC_BY_SA", "PERMISSION_GRANTED", "LINK_ONLY", "ALL_RIGHTS_RESERVED"]).optional(),
  })
  .strict();

// The caller must already hold REVIEWER or ADMIN (checked by the action via requireRole).
export async function reviewQuestion(reviewerId: string, input: unknown, now = new Date()): Promise<void> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) throw new QuestionBankError("INVALID_INPUT", "Invalid review.");
  const { questionId, decision, note, license } = parsed.data;

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: { origin: true, license: true, type: true, options: { select: { isCorrect: true } } },
  });
  if (!question) throw new QuestionBankError("NOT_FOUND", "Question not found.");

  if (decision === "APPROVE") {
    const effectiveLicense = license ?? question.license;
    if (question.origin === "PREVIOUS_PAPER" && !isPermittedLicense(effectiveLicense)) {
      throw new QuestionBankError(
        "LICENSE_REQUIRED",
        "A copied exam question can be published only with permission or an open license. Set the license first.",
      );
    }
    if (question.type === "MCQ" && question.options.filter((o) => o.isCorrect).length !== 1) {
      throw new QuestionBankError("INVALID_INPUT", "An MCQ needs exactly one correct option before approval.");
    }
  }

  try {
    await prisma.question.update({
      where: { id: questionId },
      data: {
        status: decision === "APPROVE" ? "APPROVED" : "REJECTED",
        reviewedBy: reviewerId,
        reviewedAt: now,
        reviewNote: note || null,
        ...(license ? { license } : {}),
      },
    });
  } catch (error) {
    // Re-approving a question whose copy was approved meanwhile hits the live-duplicate index.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new QuestionBankError("CONFLICT", "An identical question is already in the bank.");
    }
    throw error;
  }
}

export type ImportReport = {
  created: number;
  duplicates: { row: number; existingId: string }[];
  invalid: { row: number; reason: string }[];
  paperId: string | null;
};

function parseImport(fileName: string, source: string): ParsedImport {
  try {
    if (/\.json$/i.test(fileName)) return parseJsonImport(source);
    if (/\.csv$/i.test(fileName)) return parseCsvImport(source);
  } catch (error) {
    if (error instanceof ImportFormatError) throw new QuestionBankError("INVALID_INPUT", error.message);
    throw error;
  }
  throw new QuestionBankError("INVALID_INPUT", "Upload a .json or .csv file.");
}

// "track/subject/topic" slug paths to topic ids, in one query.
async function resolveTopics(paths: string[]): Promise<Map<string, string>> {
  const parts = paths.map((p) => p.split("/"));
  const topics = await prisma.topic.findMany({
    where: {
      slug: { in: parts.map((p) => p[2]) },
      subject: { slug: { in: parts.map((p) => p[1]) }, track: { slug: { in: parts.map((p) => p[0]) } } },
    },
    select: { id: true, slug: true, subject: { select: { slug: true, track: { select: { slug: true } } } } },
  });
  return new Map(topics.map((t) => [`${t.subject.track.slug}/${t.subject.slug}/${t.slug}`, t.id]));
}

const fingerprintOf = (q: QuestionRow) =>
  questionFingerprint({ type: q.type, stem: q.stem, options: (q.options ?? []).map((o) => o.text) });

// Valid rows become DRAFT questions; exact duplicates (of the bank or of an earlier row) are skipped
// and reported. A file with a paper is all-or-nothing, so a paper is never stored with gaps.
export async function importQuestions(file: { name: string; text: string }): Promise<ImportReport> {
  if (Buffer.byteLength(file.text) > IMPORT_LIMITS.maxBytes) {
    throw new QuestionBankError("INVALID_INPUT", "The file is larger than 900 KB. Split it into smaller files.");
  }
  const { paper, rows } = parseImport(file.name, file.text);

  const valid = rows.flatMap((r) => ("data" in r ? [{ row: r.row, data: r.data, hash: fingerprintOf(r.data) }] : []));
  const invalid = rows.flatMap((r) => ("error" in r ? [{ row: r.row, reason: r.error }] : []));

  const topicIds = await resolveTopics([...new Set(valid.map((v) => v.data.topic))]);
  for (const v of valid) {
    if (!topicIds.has(v.data.topic)) invalid.push({ row: v.row, reason: `Unknown topic "${v.data.topic}".` });
  }
  if (paper) {
    for (const v of valid) {
      if (v.data.origin !== "PREVIOUS_PAPER") invalid.push({ row: v.row, reason: "Questions in a paper must have origin PREVIOUS_PAPER." });
    }
    if (invalid.length) {
      return { created: 0, duplicates: [], invalid: invalid.sort((a, b) => a.row - b.row), paperId: null };
    }
  }
  const invalidRows = new Set(invalid.map((i) => i.row));
  const candidates = valid.filter((v) => !invalidRows.has(v.row));

  const existing = await prisma.question.findMany({
    where: { contentHash: { in: candidates.map((c) => c.hash) }, status: { not: "REJECTED" } },
    select: { id: true, contentHash: true },
  });
  const idByHash = new Map(existing.map((e) => [e.contentHash as string, e.id]));

  try {
    return await prisma.$transaction(
      async (tx) => {
        const duplicates: ImportReport["duplicates"] = [];
        const paperQuestionIds: string[] = [];
        let created = 0;
        for (const { row, data: q, hash } of candidates) {
          const known = idByHash.get(hash);
          if (known) {
            duplicates.push({ row, existingId: known });
            paperQuestionIds.push(known);
            continue;
          }
          const { id } = await tx.question.create({
            data: {
              topicId: topicIds.get(q.topic) as string,
              type: q.type,
              stem: q.stem,
              explanation: q.explanation,
              difficulty: q.difficulty,
              status: "DRAFT",
              origin: q.origin,
              examYear: q.examYear,
              source: q.source,
              sourceUrl: q.sourceUrl,
              license: q.license,
              contentHash: hash,
              numericAnswer: q.numericAnswer,
              numericTolerance: q.numericTolerance,
              modelAnswer: q.modelAnswer,
              keyPoints: q.keyPoints ?? [],
              options: { create: (q.options ?? []).map((o, position) => ({ text: o.text, isCorrect: o.correct, position })) },
            },
            select: { id: true },
          });
          idByHash.set(hash, id);
          paperQuestionIds.push(id);
          created += 1;
        }

        let paperId: string | null = null;
        if (paper) {
          const { id } = await tx.questionPaper.create({ data: paper, select: { id: true } });
          paperId = id;
          // A question repeated within the paper keeps its first position.
          const unique = [...new Set(paperQuestionIds)];
          await tx.questionPaperItem.createMany({ data: unique.map((questionId, position) => ({ paperId: id, questionId, position })) });
        }
        return { created, duplicates, invalid: invalid.sort((a, b) => a.row - b.row), paperId };
      },
      { timeout: 60_000 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new QuestionBankError("CONFLICT", "A paper with this title and year already exists, or the same questions were imported at the same time.");
    }
    throw error;
  }
}
