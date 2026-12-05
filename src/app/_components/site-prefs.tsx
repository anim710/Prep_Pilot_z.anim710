"use client";

// The current theme and language live on <html> (class "dark", data-lang), set before paint by
// the script in layout.tsx; these buttons flip them and remember the choice. The icons and labels
// follow the same CSS, so there is no React state to get out of sync.

export function ThemeToggle() {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("theme", dark ? "dark" : "light");
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle dark mode / ডার্ক মোড"
      className="grid size-9 place-items-center rounded-full border border-zinc-200 bg-white/60 text-zinc-700 backdrop-blur transition hover:scale-105 hover:border-zinc-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:border-zinc-700"
    >
      {/* Moon in light mode, sun in dark mode */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="size-4 dark:hidden"
        aria-hidden
      >
        <path
          d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"
          strokeLinejoin="round"
        />
      </svg>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="hidden size-4 dark:block"
        aria-hidden
      >
        <circle cx="12" cy="12" r="4" />
        <path
          d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

export function LanguageToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const next = root.dataset.lang === "bn" ? "en" : "bn";
    root.dataset.lang = next;
    localStorage.setItem("lang", next);
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Change language / ভাষা পরিবর্তন করুন"
      className="h-9 rounded-full border border-zinc-200 bg-white/60 px-3 text-sm font-medium text-zinc-700 backdrop-blur transition hover:scale-105 hover:border-zinc-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:border-zinc-700"
    >
      {/* Shows the language you can switch to */}
      <span data-lang="en" lang="bn">
        বাংলা
      </span>
      <span data-lang="bn" lang="en">
        English
      </span>
    </button>
  );
}
