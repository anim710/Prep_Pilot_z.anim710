import { DomainError } from "@/server/errors";

// Provider-neutral contract. Features depend on this, never on a vendor SDK, so Gemini can be
// swapped for Groq, Ollama or another model by adding one implementation.
export type ChatTurn = { role: "user" | "model"; text: string };

export type GenerateRequest = {
  system: string;
  turns: ChatTurn[];
  maxOutputTokens?: number;
  temperature?: number;
};

// "document" embeds library passages; "query" embeds a question to search them with.
export type EmbedRequest = { texts: string[]; purpose: "document" | "query"; dimensions: number };

export type WebSearchRequest = { system: string; query: string };
export type WebLink = { title: string; url: string };
// suggestionsHtml is the search provider's own widget, which its terms may require showing.
export type WebSearchResult = { summary: string; links: WebLink[]; suggestionsHtml: string | null };

export interface AiProvider {
  generateText(request: GenerateRequest): Promise<string>;
  // One vector of `dimensions` numbers per text, in input order.
  embed(request: EmbedRequest): Promise<number[][]>;
  // An answer grounded in a live web search, with the pages it used.
  searchWeb(request: WebSearchRequest): Promise<WebSearchResult>;
}

export type AiErrorCode = "NOT_CONFIGURED" | "UNAVAILABLE" | "INVALID_INPUT";
export class AiError extends DomainError<AiErrorCode> {}
