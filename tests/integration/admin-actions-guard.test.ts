import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Server actions are public endpoints. Every exported action under src/app/admin must check the
// caller's role before doing anything, so a missing check fails here rather than in production.
function actionFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return actionFiles(path);
    return entry.name === "actions.ts" ? [path] : [];
  });
}

describe("admin server actions", () => {
  const files = actionFiles(join(process.cwd(), "src/app/admin"));

  it("exist", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("each call requireRole first", () => {
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const bodies = source.split(/^export async function /m).slice(1);
      expect(bodies.length, file).toBeGreaterThan(0);
      for (const body of bodies) {
        const name = body.slice(0, body.indexOf("("));
        const firstStatements = body.slice(body.indexOf("{"), body.indexOf("{") + 200);
        expect(firstStatements, `${file}: ${name}`).toMatch(/requireRole\(/);
      }
    }
  });
});
