import "server-only";
import { GeminiProvider } from "./gemini";
import { AiError, type AiProvider } from "./provider";

// Default model from the @google/genai README; override with GEMINI_MODEL when Google retires it
// or when the free tier moves to a different model.
const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

let provider: AiProvider | undefined;

export function getAiProvider(): AiProvider {
  if (provider) return provider;
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiError("NOT_CONFIGURED", "AI is not set up yet: add GEMINI_API_KEY to .env.local and restart the app.");
  }
  provider = new GeminiProvider(apiKey, process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL);
  return provider;
}
