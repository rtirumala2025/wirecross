"use client";

import { useState } from "react";

/** A board-styled summary of a milestone, with text the learner can paste elsewhere. */
export function ShareCard({ title, detail, footer }: { title: string; detail: string; footer: string }) {
  const [copied, setCopied] = useState("");

  async function copy(kind: "markdown" | "link") {
    const link = `${window.location.origin}/learn`;
    const text = kind === "link" ? link : `**WireCross**: ${title}\n${detail}\n${footer}\n[Try it](${link})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind === "link" ? "Link copied" : "Markdown copied");
    } catch {
      setCopied(text);
    }
  }

  return (
    <figure className="m-0 overflow-hidden rounded-lg border border-line-hover bg-terminal">
      <div className="relative p-4">
        <svg viewBox="0 0 120 56" className="pointer-events-none absolute top-0 right-0 h-14 w-30" fill="none" aria-hidden>
          <path d="M0 12H52L68 28H120M24 0V4L36 16V44H80" stroke="var(--color-line-hover)" strokeWidth="1.5" />
          <path d="M40 0L56 16H92L104 28" stroke="var(--color-copper)" strokeWidth="1.5" />
          {[
            [0, 12],
            [104, 28],
            [80, 44],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="3" fill="var(--color-terminal)" stroke="var(--color-gold)" strokeWidth="1.5" />
          ))}
        </svg>
        <p className="font-mono text-xs text-muted">WIRECROSS</p>
        <p className="mt-4 text-[18px] leading-6 font-semibold">{title}</p>
        <p className="mt-1 text-[13px] text-muted">{detail}</p>
        <p className="mt-3 font-mono text-xs text-copper tabular-nums">{footer}</p>
      </div>
      <figcaption className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2">
        <button type="button" onClick={() => copy("markdown")} className="min-h-8 rounded-md border border-line-hover px-3 text-[13px] font-medium hover:border-muted">
          Copy markdown
        </button>
        <button type="button" onClick={() => copy("link")} className="min-h-8 rounded-md border border-line-hover px-3 text-[13px] font-medium hover:border-muted">
          Copy link
        </button>
        <span aria-live="polite" className="min-w-0 text-[13px] break-all whitespace-pre-wrap text-muted">
          {copied}
        </span>
      </figcaption>
    </figure>
  );
}
