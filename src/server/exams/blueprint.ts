import { z } from "zod";
import { formatHundredths, toHundredths } from "./scoring";

// Pure blueprint rules. The database stores `rules` as JSON; this schema is its contract.
export const blueprintRulesSchema = z
  .object({
    allowSkip: z.boolean(),
    allowReviewFlag: z.boolean(),
    allowBackNavigation: z.boolean(),
    sectionLocked: z.boolean(),
    autoSubmit: z.boolean(),
    allowDifficultyFallback: z.boolean(),
  })
  .strict();

export type BlueprintRules = z.output<typeof blueprintRulesSchema>;

export const DEFAULT_RULES: BlueprintRules = {
  allowSkip: true,
  allowReviewFlag: true,
  allowBackNavigation: true,
  sectionLocked: false,
  autoSubmit: true,
  allowDifficultyFallback: false,
};

export const markString = z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/, "must be a mark like 1 or 0.25");

export type SectionMarks = { questionCount: number; marksPerQuestion: string | null };

// Total marks of a paper: each section at its own rate, or the blueprint's when it has none.
export function totalMarks(marksPerQuestion: string, sections: readonly SectionMarks[]): string {
  const total = sections.reduce(
    (sum, s) => sum + s.questionCount * toHundredths(s.marksPerQuestion ?? marksPerQuestion),
    0,
  );
  return formatHundredths(total);
}

export type PublishCheckSection = {
  position: number;
  questionTypes: readonly string[];
  hasDifficultyMix: boolean;
  hasMarkOverride: boolean;
  hasTimeLimit: boolean;
};

// shortcut: the Phase 1 paper builder and exam screen handle whole-paper MCQ exams only. These rules
// lift as Phase 2 adds difficulty mixes, other question types, section marks and section timers.
export function unsupportedBeforePhase2(sections: readonly PublishCheckSection[]): string[] {
  return sections.flatMap((s) => {
    const label = `Section ${s.position + 1}`;
    return [
      ...(s.questionTypes.some((t) => t !== "MCQ") ? [`${label}: only MCQ sections can be published yet.`] : []),
      ...(s.hasDifficultyMix ? [`${label}: difficulty mixes can't be published yet.`] : []),
      ...(s.hasMarkOverride ? [`${label}: per-section marks can't be published yet.`] : []),
      ...(s.hasTimeLimit ? [`${label}: section time limits can't be published yet.`] : []),
    ];
  });
}
