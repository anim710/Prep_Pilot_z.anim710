import { Suspense } from "react";
import { T } from "@/app/_components/t";
import { LanguageToggle, ThemeToggle } from "../_components/site-prefs";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div className="absolute top-4 right-6 flex gap-2">
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <h1 className="text-2xl font-semibold"><T en="Sign in to Prep Pilot" bn="প্রেপ পাইলটে সাইন ইন করুন" /></h1>
      {/* LoginForm reads ?next= from the URL, which is request-time data. */}
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading…" bn="লোড হচ্ছে…" /></p>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
