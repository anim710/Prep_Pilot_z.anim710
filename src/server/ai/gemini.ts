import "server-only";
import { GoogleGenAI } from "@google/genai";
import { AiError, type AiProvider, type EmbedRequest, type GenerateRequest } from "./provider";

const REQUEST_TIMEOUT_MS = 30_000;
// The Gemini API embeds at most 100 texts per request.
const EMBED_BATCH_SIZE = 100;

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
    for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
      const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
      let embeddings;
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
      } catch (error) {
        console.error(JSON.stringify({ event: "ai.gemini.embed_error", model: this.embeddingModel, error: String(error) }));
        throw new AiError("UNAVAILABLE", "The AI service is unavailable right now. Please try again shortly.");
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
