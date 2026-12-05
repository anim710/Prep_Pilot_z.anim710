import "server-only";
import { GoogleGenAI } from "@google/genai";
import { AiError, type AiProvider, type GenerateRequest } from "./provider";

const REQUEST_TIMEOUT_MS = 30_000;

export class GeminiProvider implements AiProvider {
  private readonly client: GoogleGenAI;

  constructor(apiKey: string, private readonly model: string) {
    this.client = new GoogleGenAI({ apiKey });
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
