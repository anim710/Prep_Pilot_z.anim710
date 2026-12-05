import { z } from "zod";

// Bulk question import: JSON ({ paper?, questions: [...] }) or CSV (one question per row).
// Pure parsing and validation; the service resolves topics and writes rows.

// Under the 1 MB default body limit of server actions, which carry the upload.
export const IMPORT_LIMITS = { maxBytes: 900 * 1024, maxRows: 1000, maxOptions: 6 };

const PERMITTED_LICENSES = ["PUBLIC_DOMAIN", "GOVT_OPEN", "CC_BY", "CC_BY_SA", "PERMISSION_GRANTED"] as const;
const LICENSES = [...PERMITTED_LICENSES, "UNKNOWN", "LINK_ONLY", "ALL_RIGHTS_RESERVED"] as const;
export const isPermittedLicense = (license: string): boolean => (PERMITTED_LICENSES as readonly string[]).includes(license);

const text = (max: number) => z.string().trim().min(1).max(max);
const httpUrl = z.url({ protocol: /^https?$/ }).max(2000);
// Exact decimal strings: Decimal columns, never floats.
const decimal = z.string().trim().regex(/^-?\d{1,10}(\.\d{1,4})?$/, "must be a number with at most 4 decimals");
const year = z.coerce.number().int().min(1950).max(2100);

export const questionRowSchema = z
  .object({
    // "track-slug/subject-slug/topic-slug"
    topic: z.string().trim().regex(/^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/, "must be track/subject/topic slugs"),
    type: z.enum(["MCQ", "NUMERICAL", "WRITTEN", "CODING"]).default("MCQ"),
    stem: text(4000),
    options: z.array(z.object({ text: text(1000), correct: z.boolean() }).strict()).max(IMPORT_LIMITS.maxOptions).optional(),
    numericAnswer: decimal.optional(),
    numericTolerance: decimal.optional(),
    modelAnswer: text(8000).optional(),
    keyPoints: z.array(text(500)).max(20).optional(),
    explanation: text(4000).optional(),
    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).default("MEDIUM"),
    origin: z.enum(["PREVIOUS_PAPER", "ADMIN", "AI_GENERATED", "IMPORT"]).default("IMPORT"),
    examYear: year.optional(),
    source: text(300).optional(),
    sourceUrl: httpUrl.optional(),
    license: z.enum(LICENSES).default("UNKNOWN"),
  })
  .strict()
  .superRefine((q, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const options = q.options ?? [];
    if (q.type === "MCQ") {
      if (options.length < 2) issue("MCQ needs at least 2 options");
      if (options.filter((o) => o.correct).length !== 1) issue("MCQ needs exactly one correct option");
    } else if (options.length > 0) issue(`${q.type} questions take no options`);
    if ((q.type === "NUMERICAL") !== (q.numericAnswer !== undefined)) issue("numericAnswer is required for NUMERICAL only");
    if (q.numericTolerance !== undefined && (q.type !== "NUMERICAL" || q.numericTolerance.startsWith("-"))) {
      issue("numericTolerance must be a non-negative number on a NUMERICAL question");
    }
    if ((q.type === "WRITTEN" || q.type === "CODING") && !q.modelAnswer) issue(`${q.type} questions need a modelAnswer`);
    if (q.examYear !== undefined && q.origin !== "PREVIOUS_PAPER") issue("examYear is only for PREVIOUS_PAPER questions");
  });

export type QuestionRow = z.output<typeof questionRowSchema>;

export const paperSchema = z
  .object({
    title: text(300),
    year,
    examId: z.uuid().optional(),
    sourceUrl: httpUrl.optional(),
    sourceNote: text(1000).optional(),
    license: z.enum(LICENSES).default("UNKNOWN"),
    durationMinutes: z.number().int().positive().max(600).optional(),
  })
  .strict();

export type PaperInput = z.output<typeof paperSchema>;

export type ParsedRow = { row: number; data: QuestionRow } | { row: number; error: string };
export type ParsedImport = { paper: PaperInput | null; rows: ParsedRow[] };

export class ImportFormatError extends Error {}

const describeIssues = (error: z.ZodError): string =>
  error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; ");

function validateRows(raw: unknown[]): ParsedRow[] {
  if (raw.length === 0) throw new ImportFormatError("The file has no questions.");
  if (raw.length > IMPORT_LIMITS.maxRows) throw new ImportFormatError(`At most ${IMPORT_LIMITS.maxRows} questions per file.`);
  return raw.map((value, i) => {
    const parsed = questionRowSchema.safeParse(value);
    return parsed.success ? { row: i + 1, data: parsed.data } : { row: i + 1, error: describeIssues(parsed.error) };
  });
}

const jsonFileSchema = z.object({ paper: z.unknown().optional(), questions: z.array(z.unknown()) }).strict();

export function parseJsonImport(source: string): ParsedImport {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new ImportFormatError("The file is not valid JSON.");
  }
  const file = jsonFileSchema.safeParse(value);
  if (!file.success) throw new ImportFormatError(`Expected { "paper"?, "questions": [...] }: ${describeIssues(file.error)}`);

  let paper: PaperInput | null = null;
  if (file.data.paper !== undefined) {
    const parsed = paperSchema.safeParse(file.data.paper);
    if (!parsed.success) throw new ImportFormatError(`paper: ${describeIssues(parsed.error)}`);
    paper = parsed.data;
  }
  return { paper, rows: validateRows(file.data.questions) };
}

// RFC 4180: quoted fields may hold commas, newlines and doubled quotes.
export function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = source.replace(/^﻿/, "");
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (quoted) throw new ImportFormatError("The CSV has an unclosed quote.");
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

const OPTION_COLUMNS = Array.from({ length: IMPORT_LIMITS.maxOptions }, (_, i) => `option_${i + 1}`);
export const CSV_COLUMNS = [
  "topic", "type", "stem", ...OPTION_COLUMNS, "correct", "numeric_answer", "numeric_tolerance", "model_answer",
  "key_points", "explanation", "difficulty", "origin", "exam_year", "source", "source_url", "license",
] as const;

// One CSV row in the JSON row shape; empty cells are omitted. key_points are separated by "|".
function csvRecordToRow(cells: Record<string, string>): Record<string, unknown> {
  const get = (name: string) => cells[name]?.trim() || undefined;
  const optionTexts = OPTION_COLUMNS.map(get).filter((t): t is string => t !== undefined);
  const correct = get("correct");
  return Object.fromEntries(
    Object.entries({
      topic: get("topic"),
      type: get("type")?.toUpperCase(),
      stem: get("stem"),
      options: optionTexts.length ? optionTexts.map((t, i) => ({ text: t, correct: String(i + 1) === correct })) : undefined,
      numericAnswer: get("numeric_answer"),
      numericTolerance: get("numeric_tolerance"),
      modelAnswer: get("model_answer"),
      keyPoints: get("key_points")?.split("|").map((p) => p.trim()).filter(Boolean),
      explanation: get("explanation"),
      difficulty: get("difficulty")?.toUpperCase(),
      origin: get("origin")?.toUpperCase(),
      examYear: get("exam_year"),
      source: get("source"),
      sourceUrl: get("source_url"),
      license: get("license")?.toUpperCase(),
    }).filter(([, v]) => v !== undefined),
  );
}

export function parseCsvImport(source: string): ParsedImport {
  const [header, ...records] = parseCsv(source);
  if (!header) throw new ImportFormatError("The CSV is empty.");
  const names = header.map((h) => h.trim().toLowerCase());
  const unknown = names.filter((n) => !(CSV_COLUMNS as readonly string[]).includes(n));
  if (unknown.length) throw new ImportFormatError(`Unknown CSV columns: ${unknown.join(", ")}`);
  for (const required of ["topic", "stem"]) {
    if (!names.includes(required)) throw new ImportFormatError(`The CSV needs a "${required}" column.`);
  }
  return {
    paper: null,
    rows: validateRows(records.map((cells) => csvRecordToRow(Object.fromEntries(names.map((n, i) => [n, cells[i] ?? ""]))))),
  };
}
