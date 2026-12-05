"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthFormState = { error?: string; message?: string };

const credentialsSchema = z.object({
  intent: z.enum(["signin", "signup"]),
  email: z.email("Enter a valid email address."),
  // bcrypt (used by Supabase Auth) ignores bytes past 72.
  password: z.string().min(8, "Password must be at least 8 characters.").max(72),
  next: z.string().optional(),
});

export async function authenticate(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = credentialsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const { intent, email, password, next } = parsed.data;
  const supabase = await createSupabaseServerClient();

  if (intent === "signup") {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    // With email confirmation on (Supabase cloud default) there is no session until the link is clicked.
    if (!data.session) return { message: "Check your email to confirm your account, then sign in." };
  } else {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
  }

  redirect(safeRedirectPath(next));
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
