import { T } from "./t";

const ROTATING_WORDS: { en: string; bn: string }[] = [
  { en: "bank exam", bn: "ব্যাংক পরীক্ষার" },
  { en: "IT interview", bn: "আইটি ইন্টারভিউয়ের" },
  { en: "job test", bn: "চাকরির পরীক্ষার" },
];

// On its own line so the slot sized to the longest word never leaves a gap mid-sentence.
// Three words stacked in one grid cell, taking turns via the `word` keyframes (9s cycle, 3s each).
// Screen readers get the first word only; with reduced motion only the first word shows, still.
export function RotatingWords({ lang }: { lang: "en" | "bn" }) {
  return (
    <span data-lang={lang} lang={lang} className="grid">
      {ROTATING_WORDS.map((w, i) => (
        <span
          key={w.en}
          aria-hidden={i > 0}
          style={{ animationDelay: `${i * 3}s` }}
          className={`col-start-1 row-start-1 animate-word bg-gradient-to-r from-indigo-600 via-fuchsia-600 to-sky-500 bg-clip-text whitespace-nowrap text-transparent dark:from-indigo-400 dark:via-fuchsia-400 dark:to-sky-400 ${
            i === 0 ? "motion-reduce:animate-none" : "motion-reduce:hidden"
          }`}
        >
          {w[lang]}
        </span>
      ))}
    </span>
  );
}

// Decorative preview of an exam screen; purely visual, hidden from assistive tech.
export function HeroCard() {
  return (
    <div
      aria-hidden
      className="relative mx-auto w-full max-w-md animate-fade-up [animation-delay:400ms]"
    >
      <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-indigo-500/20 to-fuchsia-500/20 blur-2xl" />
      <div className="rotate-1 rounded-3xl border border-zinc-200 bg-white/80 p-6 shadow-2xl backdrop-blur transition duration-500 hover:rotate-0 dark:border-zinc-800 dark:bg-zinc-900/80">
        <div className="mb-5 flex items-center justify-between text-sm">
          <span className="font-semibold">
            <T en="Bank AD · Mock 3" bn="ব্যাংক এডি · মডেল ৩" />
          </span>
          <span className="rounded-full bg-rose-50 px-2.5 py-1 font-mono text-xs text-rose-600 tabular-nums dark:bg-rose-500/10 dark:text-rose-300">
            ⏱ 42:18
          </span>
        </div>
        <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div className="h-full w-3/5 rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" />
        </div>
        <div className="mb-4 h-3 w-11/12 rounded bg-zinc-200 dark:bg-zinc-700" />
        <div className="mb-6 h-3 w-2/3 rounded bg-zinc-200 dark:bg-zinc-700" />
        {[false, true, false, false].map((correct, i) => (
          <div
            key={i}
            className={`mb-2.5 flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
              correct
                ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10"
                : "border-zinc-200 dark:border-zinc-700"
            }`}
          >
            <span
              className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${correct ? "bg-emerald-500 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}
            >
              {correct ? "✓" : "ABCD"[i]}
            </span>
            <span
              className={`h-2.5 rounded ${correct ? "w-1/2 bg-emerald-300 dark:bg-emerald-600" : "w-2/5 bg-zinc-200 dark:bg-zinc-700"}`}
            />
          </div>
        ))}
      </div>
      <div className="absolute -bottom-6 -left-6 animate-float rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-xl [animation-duration:9s] dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs text-zinc-500">
          <T en="Accuracy" bn="নির্ভুলতা" />
        </p>
        <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
          <T en="↑ 78%" bn="↑ ৭৮%" />
        </p>
      </div>
      <div className="absolute -top-5 -right-4 animate-float rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-xl [animation-delay:-4s] [animation-duration:11s] dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-sm font-medium">
          ✨ <T en="AI explains" bn="এআই ব্যাখ্যা" />
        </p>
      </div>
    </div>
  );
}
