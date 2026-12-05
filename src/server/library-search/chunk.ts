// ~2000 chars (~500 tokens, well under the embedding model's 2048-token input) is a few paragraphs:
// enough context to answer from while keeping the number of embedding requests low, since the
// Gemini free tier allows 100 per minute. The overlap keeps a sentence that straddles a boundary
// findable from either side. maxChunks bounds cost and indexing time per document (~600k characters,
// a large textbook, about 3 minutes on the free tier).
export const CHUNKING = { size: 2000, overlap: 250, maxChunks: 300 };

export type TextChunk = { page: number; content: string };

export function chunkPages(pages: string[]): { chunks: TextChunk[]; truncated: boolean } {
  const chunks: TextChunk[] = [];
  for (const [index, raw] of pages.entries()) {
    // \p{Cc} = control characters such as NUL, which Postgres text columns reject.
    const text = raw.replace(/[\s\p{Cc}]+/gu, " ").trim();
    let start = 0;
    while (start < text.length) {
      if (chunks.length === CHUNKING.maxChunks) return { chunks, truncated: true };

      let end = Math.min(start + CHUNKING.size, text.length);
      if (end < text.length) {
        const space = text.lastIndexOf(" ", end);
        if (space > start) end = space; // else one huge token: hard split
      }
      chunks.push({ page: index + 1, content: text.slice(start, end).trim() });
      if (end >= text.length) break;

      // Step back by the overlap, then forward to the start of a word; always make progress.
      const wordBreak = text.lastIndexOf(" ", end - CHUNKING.overlap);
      start = wordBreak >= start ? wordBreak + 1 : end;
    }
  }
  return { chunks, truncated: false };
}
