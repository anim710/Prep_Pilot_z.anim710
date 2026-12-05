import { describe, expect, it } from "vitest";
import { ImportFormatError, parseCsv, parseCsvImport, parseJsonImport } from "./import-format";

const mcq = {
  topic: "bangladesh-bank-ad/math/percentages",
  stem: "What is 10% of 50?",
  options: [{ text: "5", correct: true }, { text: "10", correct: false }],
};

const errorOf = (rows: ReturnType<typeof parseJsonImport>["rows"], n = 0) => {
  const row = rows[n];
  return "error" in row ? row.error : null;
};

describe("parseCsv", () => {
  it("handles quotes, doubled quotes, commas and newlines inside fields, CRLF and a BOM", () => {
    expect(parseCsv('﻿a,b\r\n"x, ""y""","line1\nline2"\r\n')).toEqual([
      ["a", "b"],
      ['x, "y"', "line1\nline2"],
    ]);
  });

  it("skips blank lines and rejects an unclosed quote", () => {
    expect(parseCsv("a\n\n b \n")).toEqual([["a"], [" b "]]);
    expect(() => parseCsv('a,"b')).toThrow(ImportFormatError);
  });
});

describe("parseJsonImport", () => {
  it("accepts a valid MCQ and fills defaults", () => {
    const { rows, paper } = parseJsonImport(JSON.stringify({ questions: [mcq] }));
    expect(paper).toBeNull();
    expect(rows[0]).toMatchObject({ row: 1, data: { type: "MCQ", origin: "IMPORT", difficulty: "MEDIUM", license: "UNKNOWN" } });
  });

  it("rejects unknown fields, both at file and question level", () => {
    expect(() => parseJsonImport(JSON.stringify({ questions: [mcq], extra: 1 }))).toThrow(ImportFormatError);
    expect(errorOf(parseJsonImport(JSON.stringify({ questions: [{ ...mcq, answerKey: "a" }] })).rows)).toMatch(/answerKey/);
  });

  it("requires exactly one correct option on an MCQ", () => {
    const twoCorrect = { ...mcq, options: [{ text: "a", correct: true }, { text: "b", correct: true }] };
    expect(errorOf(parseJsonImport(JSON.stringify({ questions: [twoCorrect] })).rows)).toMatch(/exactly one correct/);
  });

  it("checks type-specific fields", () => {
    const numeric = { topic: mcq.topic, type: "NUMERICAL", stem: "2+2", numericAnswer: "4", numericTolerance: "0.01" };
    const written = { topic: mcq.topic, type: "WRITTEN", stem: "Explain inflation" };
    const { rows } = parseJsonImport(JSON.stringify({ questions: [numeric, written, { ...numeric, numericAnswer: "4.12345" }] }));
    expect("data" in rows[0]).toBe(true);
    expect(errorOf(rows, 1)).toMatch(/modelAnswer/);
    expect(errorOf(rows, 2)).toMatch(/4 decimals/);
  });

  it("allows an exam year only on previous-paper questions, so AI questions can't pose as past papers", () => {
    const ai = { ...mcq, origin: "AI_GENERATED", examYear: 2023 };
    expect(errorOf(parseJsonImport(JSON.stringify({ questions: [ai] })).rows)).toMatch(/PREVIOUS_PAPER/);
  });

  it("parses paper metadata and rejects bad files", () => {
    const { paper } = parseJsonImport(JSON.stringify({ paper: { title: "BB AD 2022", year: 2022 }, questions: [mcq] }));
    expect(paper).toMatchObject({ title: "BB AD 2022", year: 2022, license: "UNKNOWN" });
    expect(() => parseJsonImport("not json")).toThrow(ImportFormatError);
    expect(() => parseJsonImport(JSON.stringify({ questions: [] }))).toThrow(/no questions/);
  });
});

describe("parseCsvImport", () => {
  it("maps option columns and the correct option number", () => {
    const csv = "topic,stem,option_1,option_2,correct,origin,exam_year\n" +
      `${mcq.topic},"What is 10% of 50?",5,10,1,previous_paper,2022\n`;
    const { rows } = parseCsvImport(csv);
    expect(rows[0]).toMatchObject({
      row: 1,
      data: { origin: "PREVIOUS_PAPER", examYear: 2022, options: [{ text: "5", correct: true }, { text: "10", correct: false }] },
    });
  });

  it("rejects unknown columns and a missing stem column", () => {
    expect(() => parseCsvImport("topic,stem,answer\nx,y,z")).toThrow(/Unknown CSV columns: answer/);
    expect(() => parseCsvImport("topic\nx")).toThrow(/"stem"/);
  });
});
