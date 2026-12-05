import { describe, expect, it } from "vitest";
import { CHUNKING, chunkPages } from "./chunk";

const words = (count: number) => Array.from({ length: count }, (_, i) => `w${i}`).join(" ");

describe("chunkPages", () => {
  it("keeps a short page as one chunk with collapsed whitespace and its 1-based page number", () => {
    // NUL and other control characters (common in PDF text) would be rejected by Postgres text columns.
    const { chunks, truncated } = chunkPages(["  Compound \u0000 interest\n\ngrows\u0007 ", "", " \u0000 ", "Page four"]);
    expect(chunks).toEqual([
      { page: 1, content: "Compound interest grows" },
      { page: 4, content: "Page four" },
    ]);
    expect(truncated).toBe(false);
  });

  it("splits a long page into overlapping chunks without cutting words", () => {
    const { chunks } = chunkPages([words(1000)]);

    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.content.length).toBeLessThanOrEqual(CHUNKING.size);
      for (const token of c.content.split(" ")) expect(token).toMatch(/^w\d+$/);
    }
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].content.split(" ")).toContain(chunks[i - 1].content.split(" ").at(-1));
    }
    expect(chunks[0].content.startsWith("w0 ")).toBe(true);
    expect(chunks.at(-1)!.content.endsWith(" w999")).toBe(true);
  });

  it("hard-splits a single token longer than a chunk instead of looping", () => {
    const { chunks } = chunkPages(["x".repeat(CHUNKING.size * 2 + 10)]);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.every((c) => c.content.length <= CHUNKING.size)).toBe(true);
  });

  it("stops at the chunk cap and reports truncation", () => {
    const pages = Array.from({ length: CHUNKING.maxChunks + 5 }, (_, i) => `page ${i}`);
    const { chunks, truncated } = chunkPages(pages);
    expect(chunks).toHaveLength(CHUNKING.maxChunks);
    expect(truncated).toBe(true);
  });
});
