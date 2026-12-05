import { DomainError } from "@/server/errors";

export type ActionResult = { error?: string };

// Expected domain failures become a message for the form; anything else is a bug and propagates.
export function toActionError(error: unknown): ActionResult {
  if (error instanceof DomainError) return { error: error.message };
  throw error;
}
