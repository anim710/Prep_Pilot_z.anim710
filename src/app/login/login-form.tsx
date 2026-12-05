"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { T } from "@/app/_components/t";
import { authenticate, type AuthFormState } from "./actions";

const initialState: AuthFormState = {};

export function LoginForm() {
  const next = useSearchParams().get("next") ?? "";
  const [state, formAction, pending] = useActionState(authenticate, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1 text-sm">
        <T en="Email" bn="ইমেইল" />
        <input name="email" type="email" required autoComplete="email" className="rounded border px-3 py-2" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <T en="Password" bn="পাসওয়ার্ড" />
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={72}
          autoComplete="current-password"
          className="rounded border px-3 py-2"
        />
      </label>

      {state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-green-700 dark:text-green-400">{state.message}</p>}

      <div className="flex gap-3">
        <button name="intent" value="signin" disabled={pending} className="flex-1 rounded bg-zinc-900 px-4 py-2 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-50">
          <T en="Sign in" bn="সাইন ইন" />
        </button>
        <button name="intent" value="signup" disabled={pending} className="flex-1 rounded border px-4 py-2 disabled:opacity-50">
          <T en="Create account" bn="অ্যাকাউন্ট খুলুন" />
        </button>
      </div>
    </form>
  );
}
