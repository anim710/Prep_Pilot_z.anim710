import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";

afterAll(() => prisma.$disconnect());

// Supabase's Data API serves the public schema to browser keys. Every app table must be
// unreachable through it, or answer keys and other users' attempts would leak.
describe("public schema lockdown", () => {
  it("enables RLS and denies anon/authenticated SELECT on every app table", async () => {
    const rows = await prisma.$queryRaw<
      { table: string; rls: boolean; anonSelect: boolean; authSelect: boolean }[]
    >`
      SELECT c.relname AS "table",
             c.relrowsecurity AS "rls",
             has_table_privilege('anon', c.oid, 'SELECT') AS "anonSelect",
             has_table_privilege('authenticated', c.oid, 'SELECT') AS "authSelect"
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'`;

    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r, r.table).toMatchObject({ rls: true, anonSelect: false, authSelect: false });
    }
  });
});
