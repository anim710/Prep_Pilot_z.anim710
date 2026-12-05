import type { ReactNode } from "react";

// Bilingual text: both versions are rendered and CSS shows the one matching <html data-lang>
// (see globals.css). No client state, so pages stay static and never flash the wrong language.
export function T({ en, bn }: { en: ReactNode; bn: ReactNode }) {
  return (
    <>
      <span data-lang="en" lang="en">
        {en}
      </span>
      <span data-lang="bn" lang="bn">
        {bn}
      </span>
    </>
  );
}
