// Pure exam logic: no database, no framework. Marks are handled as integer hundredths
// because negative marking (e.g. 0.25) in binary floating point drifts.

export type MarkingRules = { marksPerQuestion: string; negativeMarkPerWrong: string };
export type GradedAnswer = { selectedOptionId: string | null; correctOptionId: string };
export type ScoreSummary = { correct: number; wrong: number; skipped: number; score: string };

export function toHundredths(decimal: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(decimal);
  if (!match) throw new RangeError(`Invalid mark value: ${decimal}`);
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export function formatHundredths(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function scoreAnswers(answers: GradedAnswer[], rules: MarkingRules): ScoreSummary {
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  for (const a of answers) {
    if (a.selectedOptionId === null) skipped += 1;
    else if (a.selectedOptionId === a.correctOptionId) correct += 1;
    else wrong += 1;
  }
  const score = correct * toHundredths(rules.marksPerQuestion) - wrong * toHundredths(rules.negativeMarkPerWrong);
  return { correct, wrong, skipped, score: formatHundredths(score) };
}

// Partial Fisher-Yates shuffle on a copy; `random` is injectable for deterministic tests.
export function pickRandom<T>(pool: readonly T[], count: number, random: () => number = Math.random): T[] {
  if (count > pool.length) throw new RangeError(`Need ${count} items but the pool has ${pool.length}`);
  const items = [...pool];
  for (let i = 0; i < count; i += 1) {
    const j = i + Math.floor(random() * (items.length - i));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.slice(0, count);
}
