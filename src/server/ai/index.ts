import "server-only";
import { GeminiProvider } from "./gemini";
import { AiError, type AiProvider } from "./provider";

// A "lite" model: answers in ~2s. The full flash models think first and measured 30-60s per answer
// (past the 30s request timeout). Override with GEMINI_MODEL when Google retires this one.
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
// Gemini API embeddings model (ai.google.dev/api/embeddings); override with GEMINI_EMBEDDING_MODEL.
// Changing it later means re-indexing every PDF: vectors from different models don't compare.
const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";

let provider: AiProvider | undefined;

export function getAiProvider(): AiProvider {
  if (provider) return provider;
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiError("NOT_CONFIGURED", "AI is not set up yet: add GEMINI_API_KEY to .env.local and restart the app.");
  }
  provider = new GeminiProvider(
    apiKey,
    process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL,
  );
  return provider;
}
