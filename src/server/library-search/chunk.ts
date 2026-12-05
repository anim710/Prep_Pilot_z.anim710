// ~1200 chars is a few paragraphs: enough context to answer from, small enough to stay on one idea.
// The overlap keeps a sentence that straddles a boundary findable from either side.
// maxChunks bounds embedding cost per document (about 480k characters, a large textbook).
export const CHUNKING = { size: 1200, overlap: 200, maxChunks: 400 };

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
