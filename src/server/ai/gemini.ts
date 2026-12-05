import "server-only";
import { ApiError, GoogleGenAI } from "@google/genai";
import { resolveGroundingLinks } from "./grounding";
import {
  AiError,
  type AiProvider,
  type EmbedRequest,
  type GenerateRequest,
  type WebSearchRequest,
  type WebSearchResult,
} from "./provider";

const REQUEST_TIMEOUT_MS = 30_000;
// A grounded answer runs Google searches before writing, so it needs longer than a plain one.
const SEARCH_TIMEOUT_MS = 60_000;
// The Gemini API embeds at most 100 texts per request, and the free tier allows 30k input tokens per
// minute. A request over that can never succeed, so each one stays well under it (40k chars is ~10k
// English tokens; Bangla packs fewer chars per token); the retry below waits out the minute between them.
export const EMBED_BATCH = { maxTexts: 100, maxChars: 40_000 };

export function embedBatches(texts: string[]): string[][] {
  const batches: string[][] = [];
  let chars = Infinity;
  for (const text of texts) {
    const last = batches.at(-1);
    if (!last || last.length === EMBED_BATCH.maxTexts || chars + text.length > EMBED_BATCH.maxChars) {
      batches.push([text]);
      chars = text.length;
    } else {
      last.push(text);
      chars += text.length;
    }
  }
  return batches;
}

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
    for (const batch of embedBatches(texts)) {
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

  async searchWeb({ system, query }: WebSearchRequest): Promise<WebSearchResult> {
    let response;
    try {
      response = await this.client.models.generateContent({
        model: this.model,
        contents: [{ role: "user", parts: [{ text: query }] }],
        config: {
          systemInstruction: system,
          tools: [{ googleSearch: {} }],
          maxOutputTokens: 1024,
          temperature: 0.2,
          httpOptions: { timeout: SEARCH_TIMEOUT_MS },
        },
      });
    } catch (error) {
      console.error(JSON.stringify({ event: "ai.gemini.search_error", model: this.model, error: String(error) }));
      // Usually the free tier's grounding quota (429); the topic page still offers official links and the library.
      throw new AiError("UNAVAILABLE", "Web search is temporarily unavailable.");
    }
    const grounding = response.candidates?.[0]?.groundingMetadata;
    const links = await resolveGroundingLinks(grounding?.groundingChunks ?? []);
    const summary = response.text?.trim();
    if (!summary || links.length === 0) {
      console.error(JSON.stringify({ event: "ai.gemini.search_empty", model: this.model, hasSummary: Boolean(summary) }));
      throw new AiError("UNAVAILABLE", "No web resources were found for this topic right now. Please try again later.");
    }
    return { summary, links, suggestionsHtml: grounding?.searchEntryPoint?.renderedContent ?? null };
  }
}
