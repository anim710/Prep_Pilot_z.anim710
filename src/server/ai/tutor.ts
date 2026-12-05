import "server-only";
import { getResult } from "@/server/exams/service";
import type { Passage } from "@/server/library-search/service";
import { AiError, type AiProvider, type ChatTurn } from "./provider";

export const TUTOR_LIMITS = { maxMessageChars: 2000, maxHistoryTurns: 20, maxHistoryChars: 16_000 };

// History comes from the client, so bound what we forward: newest turns within the char budget,
// starting on a user turn as Gemini expects.
function recentHistory(history: ChatTurn[]): ChatTurn[] {
  const kept: ChatTurn[] = [];
  let chars = 0;
  for (const turn of history.slice(-TUTOR_LIMITS.maxHistoryTurns).reverse()) {
    chars += turn.text.length;
    if (chars > TUTOR_LIMITS.maxHistoryChars) break;
    kept.unshift(turn);
  }
  while (kept[0]?.role === "model") kept.shift();
  return kept;
}

const TUTOR_SYSTEM = [
  "You are Prep Pilot, a patient tutor helping a learner in Bangladesh prepare for job exams,",
  "interviews and IT careers. Teach step by step, use short paragraphs and worked examples,",
  "and end with one quick practice question when it helps.",
  "Never invent official facts such as exam dates, syllabuses, cut-off marks or circulars:",
  "if you are not sure, say so and suggest checking the official notice.",
  "Answer in plain text without Markdown tables.",
].join(" ");

// Passages are the learner's own PDFs; they only ever reach that learner's conversation.
function libraryContext(passages: Passage[]): string {
  if (passages.length === 0) {
    return " The learner asked you to use their library, but no passages were found: say so briefly, then answer from general knowledge.";
  }
  const numbered = passages.map((p, i) => `[${i + 1}] "${p.title}", page ${p.page}: ${p.content}`).join("\n");
  return [
    " Answer from the learner's library passages below and cite them like [1].",
    "If they don't contain the answer, say so, then answer from general knowledge and label it as such.",
    `Library passages:\n${numbered}`,
  ].join(" ");
}

export async function askTutor(
  provider: AiProvider,
  input: { trackName?: string; history: ChatTurn[]; message: string; passages?: Passage[] },
): Promise<string> {
  const message = input.message.trim();
  if (!message) throw new AiError("INVALID_INPUT", "Type a question first.");
  if (message.length > TUTOR_LIMITS.maxMessageChars) {
    throw new AiError("INVALID_INPUT", `Keep questions under ${TUTOR_LIMITS.maxMessageChars} characters.`);
  }

  const context =
    (input.trackName ? ` The learner is preparing for: ${input.trackName}.` : "") +
    (input.passages ? libraryContext(input.passages) : "");
  return provider.generateText({
    system: TUTOR_SYSTEM + context,
    turns: [...recentHistory(input.history), { role: "user", text: message }],
  });
}

// The answer key comes from the database; the model only explains it. getResult enforces that the
// attempt belongs to the user and is already submitted, so this cannot leak answers mid-exam.
export async function explainAnswer(
  provider: AiProvider,
  userId: string,
  attemptId: string,
  questionIndex: number,
): Promise<string> {
  const result = await getResult(userId, attemptId);
  const question = result.questions[questionIndex];
  if (!question) throw new AiError("INVALID_INPUT", "Question not found in this result.");

  const correct = question.options.find((o) => o.isCorrect);
  const chosen = question.options.find((o) => o.id === question.selectedOptionId);
  const prompt = [
    `Subject: ${question.subject}`,
    `Question: ${question.stem}`,
    `Options: ${question.options.map((o) => o.text).join(" | ")}`,
    `Correct answer (verified answer key): ${correct?.text ?? "unknown"}`,
    `Learner's answer: ${chosen ? chosen.text : "not answered"}`,
    question.explanation ? `Reference explanation: ${question.explanation}` : "",
    "",
    "Explain why the correct answer is right" + (chosen && !question.isCorrect ? " and why the learner's answer is wrong" : "") + ".",
    "Then give one similar practice question with its answer.",
  ]
    .filter(Boolean)
    .join("\n");

  return provider.generateText({
    system: `${TUTOR_SYSTEM} Treat the verified answer key as correct; do not contradict it.`,
    turns: [{ role: "user", text: prompt }],
    maxOutputTokens: 700,
  });
}

// shortcut: in-memory, per server instance; resets on restart and is not shared across serverless
// instances. Move to a DB or Redis counter before opening the app to the public.
export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return {
    check(key: string): void {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((ts) => t - ts < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        throw new AiError("RATE_LIMITED", "You're asking very quickly. Please wait a few minutes and try again.");
      }
      hits.set(key, [...recent, t]);
    },
  };
}
