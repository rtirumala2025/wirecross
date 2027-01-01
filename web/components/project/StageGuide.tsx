"use client";

import Link from "next/link";
import { ArrowRight, Check, Crosshair, Lightbulb, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { ShareCard } from "@/components/ShareCard";
import type { Project } from "@/lib/projects/types";
import { AttackLog, CheckList, Problem } from "./Results";
import type { Outcome } from "./useJob";

/** One stage of a project: what to do, the attack, the hints and the verdict. */
export function StageGuide({
  project,
  at,
  reached,
  busy,
  outcome,
  onAttack,
  onCheck,
  onPick,
}: {
  project: Project;
  at: number;
  /** Stages passed so far. */
  reached: number;
  busy: "check" | "attack" | null;
  outcome: Outcome | null;
  onAttack: () => void;
  onCheck: () => void;
  onPick: (stage: number) => void;
}) {
  const [hints, setHints] = useState(0);
  const stage = project.stages[at];
  const passed = reached > at;
  const last = at === project.stages.length - 1;
  const shown = outcome?.stage === at ? outcome : null;

  return (
    <div className="flex flex-col gap-4 p-4">
      <nav aria-label="Stages" className="flex gap-1.5">
        {project.stages.map(({ id, title }, index) => (
          <button
            key={id}
            type="button"
            disabled={index > reached}
            aria-current={index === at ? "step" : undefined}
            aria-label={`Stage ${index + 1}: ${title}${index < reached ? ", done" : ""}`}
            title={title}
            onClick={() => onPick(index)}
            className={`grid h-8 flex-1 place-items-center rounded-md border text-xs font-medium tabular-nums ${
              index === at ? "border-copper" : "border-line-hover"
            } ${index < reached ? "text-hardened" : index > reached ? "text-subtle" : ""} enabled:hover:border-muted`}
          >
            {index < reached ? <Check className="size-4" aria-hidden /> : index + 1}
          </button>
        ))}
      </nav>

      <div>
        <p className="text-xs font-medium text-copper">
          Stage {at + 1} of {project.stages.length}
        </p>
        <h2 className="mt-0.5 text-[22px] leading-7 font-semibold tracking-tight">{stage.title}</h2>
        {stage.brief.map((paragraph) => (
          <p key={paragraph} className="mt-2 text-[15px] leading-[22px]">
            {paragraph}
          </p>
        ))}
      </div>

      <div>
        <h3 className="text-[13px] font-semibold text-muted">Done when</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-5 marker:text-muted">
          {stage.goals.map((goal) => (
            <li key={goal}>{goal}</li>
          ))}
        </ul>
      </div>

      {hints > 0 && (
        <ol aria-label="Hints" className="space-y-2 border-l-2 border-gold pl-3 text-[13px] leading-5">
          {stage.hints.slice(0, hints).map((hint) => (
            <li key={hint}>{hint}</li>
          ))}
        </ol>
      )}

      <div className="flex flex-wrap gap-2">
        {stage.attack && (
          <button type="button" disabled={busy !== null} onClick={onAttack} className="flex min-h-9 items-center gap-1.5 rounded-md border border-line-hover px-3 text-[13px] font-medium hover:border-muted disabled:text-subtle">
            {busy === "attack" ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden /> : <Crosshair className="size-4" aria-hidden />}
            {stage.attack.label}
          </button>
        )}
        {hints < stage.hints.length && !passed && (
          <button type="button" onClick={() => setHints(hints + 1)} className="flex min-h-9 items-center gap-1.5 rounded-md border border-line-hover px-3 text-[13px] font-medium hover:border-muted">
            <Lightbulb className="size-4" aria-hidden />
            {hints === 0 ? "Hint" : "Another hint"}
          </button>
        )}
      </div>

      {!passed && (
        <button type="button" disabled={busy !== null} onClick={onCheck} className="flex h-11 items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas enabled:hover:bg-copper-hover disabled:opacity-60">
          {busy === "check" && <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />}
          {busy === "check" ? "Testing…" : "Test my sketch"}
        </button>
      )}

      <div aria-live="polite" className="flex flex-col gap-4">
        {shown?.kind === "problem" && <Problem {...shown.problem} />}
        {shown?.kind === "failed" && <Problem message={shown.message} />}
        {shown?.kind === "attack" && <AttackLog attack={shown.attack} />}
        {shown?.kind === "check" && <CheckList checks={shown.checks} />}
        {passed && <p className="text-[15px] leading-[22px] font-medium">{stage.done}</p>}
      </div>

      {passed && !last && (
        <button type="button" onClick={() => onPick(at + 1)} className="flex h-11 items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
          Next: {project.stages[at + 1].title}
          <ArrowRight className="size-4" aria-hidden />
        </button>
      )}
      {passed && last && (
        <>
          <ShareCard title={`I built a ${project.title.toLowerCase()}`} detail={project.stages.at(-1)!.done} footer={project.skills.join(" · ")} />
          <Link href="/path" className="flex h-11 items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            Back to your path
          </Link>
        </>
      )}

      <details className="rounded-lg border border-line text-[13px] leading-5">
        <summary className="cursor-pointer px-3 py-2.5 font-medium">Build it for real (optional)</summary>
        <ul className="list-disc space-y-1 px-3 pb-3 pl-8 text-muted">
          {project.hardware.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
