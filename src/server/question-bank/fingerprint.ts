import { createHash } from "node:crypto";

const BANGLA_DIGITS = /[০-৯]/g;
// Zero-width joiners vary between Bangla keyboards without changing the text a reader sees.
const ZERO_WIDTH = /[​-‍﻿]/g;
// Sentence punctuation (incl. the Bangla danda), and dots that are not decimal points.
const PUNCTUATION = /[,;:!?'"‘’“”()[\]{}।॥…]|(?<!\d)\.|\.(?!\d)/g;

// Canonical form for duplicate detection: the same question typed differently compares equal.
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFC")
    .replace(ZERO_WIDTH, "")
    .replace(BANGLA_DIGITS, (d) => String(d.charCodeAt(0) - 0x09e6))
    .toLowerCase()
    .replace(PUNCTUATION, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Same stem, type and option set (in any order) give the same hash.
export function questionFingerprint(q: { type: string; stem: string; options: readonly string[] }): string {
  const options = q.options.map(normalizeForMatch).sort();
  return createHash("sha256")
    .update(JSON.stringify([q.type, normalizeForMatch(q.stem), options]))
    .digest("hex");
}
