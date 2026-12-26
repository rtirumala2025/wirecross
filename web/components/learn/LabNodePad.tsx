import Link from "next/link";
import { Check, Lock } from "lucide-react";
import type { PadInfo } from "@/lib/curriculum/progression";
import type { LabSummary } from "@/lib/engine/types";

/** An octagonal IC package for boss labs, pins on every straight side. */
function ChipOutline({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 88 88" className={`absolute inset-0 size-full ${className}`} aria-hidden>
      <path
        d="M30 2v8M44 2v8M58 2v8M30 78v8M44 78v8M58 78v8M2 30h8M2 44h8M2 58h8M78 30h8M78 44h8M78 58h8"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
      />
      <polygon points="27,9 61,9 79,27 79,61 61,79 27,79 9,61 9,27" fill="var(--color-panel)" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export interface LabNodePadProps {
  lab: LabSummary;
  info: PadInfo;
  xpEarned: number;
  /** Which side of the pad its label sits on; "below" centres the node. */
  label: "right" | "left" | "below";
}

export function LabNodePad({ lab, info, xpEarned, label }: LabNodePadProps) {
  const boss = lab.difficulty === "boss";
  const { state } = info;
  const locked = state === "locked";
  const tone =
    state === "completed" ? "text-hardened" : state === "locked" ? "text-line-hover" : "text-copper";
  const shape = boss ? "size-[88px]" : "size-16 rounded-xl border-2 border-current bg-panel";

  const pad = (
    <span className={`relative grid shrink-0 place-items-center ${shape} ${tone}`}>
      {state === "next" && (
        <span aria-hidden className={`pad-pulse absolute border-2 border-copper ${boss ? "inset-1 rounded-2xl" : "-inset-1.5 rounded-2xl"}`} />
      )}
      {boss && <ChipOutline className={tone} />}
      <span className="relative">
        {state === "completed" ? (
          <Check className="size-6" aria-hidden />
        ) : locked ? (
          <Lock className="size-5 text-subtle" aria-hidden />
        ) : (
          <span className="font-mono text-[15px] font-semibold tabular-nums">{boss ? "IC" : String(lab.order).padStart(2, "0")}</span>
        )}
      </span>
    </span>
  );

  const status =
    state === "completed" ? `Completed · +${xpEarned} XP` : locked ? info.reason : `${boss ? "Boss · " : ""}${lab.xp} XP`;

  const text = (
    <span className={`min-w-0 ${label === "below" ? "text-center" : label === "left" ? "flex-1 text-right" : "flex-1"}`}>
      <span className={`block text-[13px] leading-5 font-semibold ${locked ? "text-muted" : "text-fg"}`}>{lab.title}</span>
      <span className={`block text-xs tabular-nums ${state === "completed" ? "text-hardened" : "text-muted"}`}>{status}</span>
    </span>
  );

  const layout = `flex items-center gap-3 rounded-lg ${
    label === "below" ? "flex-col gap-1" : label === "left" ? "flex-row-reverse" : ""
  }`;

  if (!locked) {
    return (
      <Link href={`/lab/${lab.slug}`} className={`${layout} hover:opacity-85`}>
        {pad}
        {text}
      </Link>
    );
  }
  if (info.needsSignIn) {
    return (
      <Link href="/login" title={info.reason} className={layout}>
        {pad}
        {text}
      </Link>
    );
  }
  return (
    <button type="button" aria-disabled="true" title={info.reason} className={`${layout} w-full cursor-not-allowed text-left`}>
      {pad}
      {text}
    </button>
  );
}
