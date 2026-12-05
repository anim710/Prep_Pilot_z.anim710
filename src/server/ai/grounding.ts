import "server-only";
import type { WebLink } from "./provider";

// Gemini cites search results through this Google redirect host; its links expire, so we store the
// page each one leads to instead.
const REDIRECT_HOST = "vertexaisearch.cloud.google.com";
const RESOLVE_TIMEOUT_MS = 5_000;
export const MAX_WEB_LINKS = 8;

type GroundingChunk = { web?: { uri?: string; title?: string } };

function httpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

async function resolve(uri: string, fetchImpl: typeof fetch): Promise<string | null> {
  const url = httpUrl(uri);
  if (!url || new URL(url).hostname !== REDIRECT_HOST) return url;
  try {
    // Only the Location header is needed; Node's fetch exposes it with redirect: "manual".
    const response = await fetchImpl(url, { redirect: "manual", signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS) });
    await response.body?.cancel();
    return httpUrl(response.headers.get("location"));
  } catch (error) {
    // One unreachable source shouldn't fail the search; the rest are still useful.
    console.warn(JSON.stringify({ event: "ai.grounding.resolve_failed", error: String(error) }));
    return null;
  }
}

export async function resolveGroundingLinks(chunks: GroundingChunk[], fetchImpl: typeof fetch = fetch): Promise<WebLink[]> {
  const resolved = await Promise.all(
    chunks.map(async (c) => {
      const url = c.web?.uri ? await resolve(c.web.uri, fetchImpl) : null;
      return url ? { title: c.web?.title?.trim() || new URL(url).hostname, url } : null;
    }),
  );
  const seen = new Set<string>();
  return resolved
    .filter((link): link is WebLink => link !== null && !seen.has(link.url) && Boolean(seen.add(link.url)))
    .slice(0, MAX_WEB_LINKS);
}
