"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { RichText } from "./RichText";

/** One question in the middle of reading. Not graded. */
export function AskBlock({ q, options, answer, why }: { q: string; options: string[]; answer: number; why: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === answer;
  return (
    <section aria-label="Check yourself" className="my-6 rounded-lg border border-line-hover bg-panel p-4">
      <p className="text-[15px] leading-[22px] font-semibold">
        <RichText text={q} />
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {options.map((option, index) => {
          const chosen = picked === index;
          return (
            <li key={option}>
              <button
                type="button"
                aria-pressed={chosen}
                onClick={() => setPicked(index)}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-[15px] leading-5 ${
                  chosen ? (right ? "border-hardened" : "border-warning") : "border-line-hover hover:border-muted"
                }`}
              >
                <span><RichText text={option} /></span>
                {chosen && (right ? <Check className="size-4 shrink-0 text-hardened" aria-hidden /> : <X className="size-4 shrink-0 text-warning" aria-hidden />)}
              </button>
            </li>
          );
        })}
      </ul>
      <p aria-live="polite" className={`text-[15px] leading-[22px] ${picked === null ? "" : "mt-3"}`}>
        {picked !== null && (right ? <><span className="font-semibold text-hardened">Right. </span><RichText text={why} /></> : <span className="text-warning">Not that one. Try again.</span>)}
      </p>
    </section>
  );
}
