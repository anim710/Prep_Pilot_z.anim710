import "server-only";
import { redirect } from "next/navigation";
import type { AppRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DomainError } from "@/server/errors";

export type CurrentUser = { id: string; email: string | null };

// Data Access Layer entry point: every page and action that touches user data calls this.
// getClaims() verifies the JWT signature, unlike getSession() which trusts the cookie.
export async function getCurrentUser(): Promise<CurrentUser> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/login");
  return { id: data.claims.sub, email: typeof data.claims.email === "string" ? data.claims.email : null };
}

export type Role = AppRole;
export class AuthorizationError extends DomainError<"FORBIDDEN"> {}

export async function getUserRoles(userId: string): Promise<Role[]> {
  const rows = await prisma.userRole.findMany({ where: { userId }, select: { role: true } });
  return rows.map((r) => r.role);
}

// Throws unless the user holds one of `allowed`. Every admin page and action goes through requireRole.
export async function assertRole(userId: string, allowed: readonly Role[]): Promise<void> {
  const held = await prisma.userRole.count({ where: { userId, role: { in: [...allowed] } } });
  if (held === 0) throw new AuthorizationError("FORBIDDEN", "You do not have access to this.");
}

export async function requireRole(...allowed: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  await assertRole(user.id, allowed);
  return user;
}
