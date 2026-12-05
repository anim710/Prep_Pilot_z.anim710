import { Suspense } from "react";
import { LanguageToggle, ThemeToggle } from "../_components/site-prefs";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div className="absolute top-4 right-6 flex gap-2">
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <h1 className="text-2xl font-semibold">Sign in to Prep Pilot</h1>
      {/* LoginForm reads ?next= from the URL, which is request-time data. */}
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
