import "server-only";
import { ApiError, GoogleGenAI } from "@google/genai";
import { AiError, type AiProvider, type EmbedRequest, type GenerateRequest } from "./provider";

const REQUEST_TIMEOUT_MS = 30_000;
// The Gemini API embeds at most 100 texts per request; on the free tier each text counts toward a
// 100-per-minute quota, so a large PDF needs to wait between batches.
const EMBED_BATCH_SIZE = 100;

// Indexing runs in the background and can wait out a per-minute quota; a chat query cannot.
export const RETRY = { documentAttempts: 4, baseMs: 5_000, maxMs: 65_000, jitterMs: 1_000 };

// How long to wait before retrying a failed call, or null if retrying won't help.
// Only quota (429) and overload (503) errors are transient; embedding is idempotent, so retrying is safe.
export function retryDelayMs(error: unknown, attempt: number): number | null {
  if (!(error instanceof ApiError) || (error.status !== 429 && error.status !== 503)) return null;
  const hintSeconds = /retry in ([\d.]+)s/i.exec(error.message)?.[1];
  const wait = hintSeconds ? Number(hintSeconds) * 1000 : RETRY.baseMs * 2 ** (attempt - 1);
  return Math.min(wait, RETRY.maxMs) + Math.random() * RETRY.jitterMs;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class GeminiProvider implements AiProvider {
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly embeddingModel: string,
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async embed({ texts, purpose, dimensions }: EmbedRequest): Promise<number[][]> {
    const vectors: number[][] = [];
    const maxAttempts = purpose === "document" ? RETRY.documentAttempts : 1;
    for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
      const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
      let embeddings;
      for (let attempt = 1; ; attempt++) {
        try {
          const response = await this.client.models.embedContent({
            model: this.embeddingModel,
            contents: batch,
            config: {
              taskType: purpose === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
              outputDimensionality: dimensions,
              httpOptions: { timeout: REQUEST_TIMEOUT_MS },
            },
          });
          embeddings = response.embeddings;
          break;
        } catch (error) {
          const wait = attempt < maxAttempts ? retryDelayMs(error, attempt) : null;
          console.error(
            JSON.stringify({ event: "ai.gemini.embed_error", model: this.embeddingModel, attempt, retryInMs: wait, error: String(error) }),
          );
          if (wait === null) {
            throw new AiError("UNAVAILABLE", "The AI service is unavailable right now. Please try again shortly.");
          }
          await sleep(wait);
        }
      }
      const values = embeddings?.map((e) => e.values);
      if (values?.length !== batch.length || values.some((v) => v?.length !== dimensions)) {
        console.error(JSON.stringify({ event: "ai.gemini.embed_bad_shape", model: this.embeddingModel, expected: [batch.length, dimensions] }));
        throw new AiError("UNAVAILABLE", "The AI returned an unexpected answer. Please try again.");
      }
      vectors.push(...(values as number[][]));
    }
    return vectors;
  }

  async generateText(request: GenerateRequest): Promise<string> {
    let text: string | undefined;
    try {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents: request.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
        config: {
          systemInstruction: request.system,
          maxOutputTokens: request.maxOutputTokens ?? 1024,
          temperature: request.temperature ?? 0.4,
          httpOptions: { timeout: REQUEST_TIMEOUT_MS },
        },
      });
      text = response.text;
    } catch (error) {
      // Log the vendor error for whoever is on call; show the user a stable message.
      console.error(JSON.stringify({ event: "ai.gemini.error", model: this.model, error: String(error) }));
      throw new AiError("UNAVAILABLE", "The AI service is unavailable right now. Please try again shortly.");
    }
    if (!text?.trim()) throw new AiError("UNAVAILABLE", "The AI returned an empty answer. Please try again.");
    return text.trim();
  }
}
