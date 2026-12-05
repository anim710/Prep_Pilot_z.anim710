import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it("keeps same-site absolute paths", () => {
    expect(safeRedirectPath("/exams/abc?x=1")).toBe("/exams/abc?x=1");
  });

  it.each([
    ["protocol-relative URL", "//evil.example"],
    ["backslash trick", "/\\evil.example"],
    ["full URL", "https://evil.example"],
    ["relative path", "dashboard"],
    ["empty string", ""],
    ["non-string", null],
    ["tab hidden protocol-relative URL", "/\t/evil.example"],
    ["newline hidden protocol-relative URL", "/\n/evil.example"],
    ["encoded-less backslash after slash", "/\\/evil.example"],
    ["dot segment collapsing to //", "/.//evil.example"],
    ["dot-dot segment collapsing to //", "/a/..//evil.example"],
  ])("falls back for %s", (_label, input) => {
    expect(safeRedirectPath(input)).toBe("/dashboard");
  });
});
