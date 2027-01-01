"use client";

import Link from "next/link";
import { Check, ChevronDown, Lock } from "lucide-react";
import { useState } from "react";
import type { UnitDef, UserProgress } from "@/lib/engine/types";
import { CHECK_PASS, PATH, type PathStep, type StepInfo } from "@/lib/path/steps";
import { KIND } from "./kinds";

/** What the second line says about a step. */
function status(step: PathStep, info: StepInfo, progress: UserProgress): string {
  const { label } = KIND[step.kind];
  const best = progress.path.steps[step.id]?.best;
  if (info.state === "locked") return `${label} · ${info.reason}`;
  if (info.state === "done") {
    if (step.kind === "project") return `${label} · Built and secured`;
    return step.kind === "lab" ? `${label} · Patched · +${progress.labs[step.slugs[0]]?.xpEarned ?? 0} XP` : `${label} · Done · ${(best ?? 0) < 50 ? "worth another go" : `${best}% first try`}`;
  }
  if (step.kind === "check" && best !== undefined) return `${label} · Best ${best}%, ${CHECK_PASS}% passes`;
  if (step.kind === "project") return `${label} · ${step.minutes} min, in stages`;
  return `${label} · ${step.minutes} min`;
}

function Row({ step, info, progress, last }: { step: PathStep; info: StepInfo; progress: UserProgress; last: boolean }) {
  const { Icon } = KIND[step.kind];
  const { state } = info;
  const locked = state === "locked";
  // Labs are the square parts on the board; everything else is a round via.
  const big = step.kind === "lab" || step.kind === "check" || step.kind === "project";
  const tone = state === "done" ? "border-hardened text-hardened" : state === "next" ? "border-copper text-copper" : locked ? "border-line text-subtle" : "border-line-hover text-muted";
  const Mark = state === "done" ? Check : locked ? Lock : Icon;

  const body = (
    <>
      <span className="relative flex w-11 shrink-0 justify-center self-stretch">
        {!last && (
          <span aria-hidden className={`absolute top-1/2 h-full w-0.5 ${state === "done" ? "bg-copper" : "bg-line-hover"}`} />
        )}
        <span className={`relative grid place-items-center self-center border-2 bg-panel ${tone} ${big ? "size-11 rounded-xl" : "size-8 rounded-full"}`}>
          {state === "next" && <span aria-hidden className={`pad-pulse absolute -inset-1.5 border-2 border-copper ${big ? "rounded-2xl" : "rounded-full"}`} />}
          <Mark className={big ? "size-5" : "size-4"} aria-hidden />
        </span>
      </span>
      <span className="min-w-0 flex-1 py-2.5">
        <span className={`block text-[15px] leading-5 ${big ? "font-semibold" : "font-medium"} ${locked ? "text-muted" : ""}`}>{step.title}</span>
        <span className={`block text-xs tabular-nums ${state === "done" ? "text-hardened" : state === "next" ? "text-copper" : "text-muted"}`}>
          {status(step, info, progress)}
        </span>
      </span>
    </>
  );

  const layout = "flex min-h-15 items-center gap-3 rounded-lg pr-2";
  return (
    <li>
      {!locked || info.needsSignIn ? (
        <Link
          href={locked ? "/login" : step.href}
          aria-current={state === "next" ? "step" : undefined}
          className={`${layout} hover:bg-panel`}
        >
          {body}
        </Link>
      ) : (
        <div className={layout}>{body}</div>
      )}
    </li>
  );
}

export function UnitSteps({
  unit,
  states,
  progress,
  startOpen,
}: {
  unit: UnitDef;
  states: Map<string, StepInfo>;
  progress: UserProgress;
  startOpen: boolean;
}) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? startOpen;
  const steps = PATH.filter((step) => step.unitId === unit.id);
  const done = steps.filter((step) => states.get(step.id)!.state === "done").length;

  return (
    <section aria-labelledby={`path-${unit.id}`} className="border-t border-line-hover">
      <h2 id={`path-${unit.id}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`path-body-${unit.id}`}
          onClick={() => setToggled(!open)}
          className="flex w-full items-center gap-3 py-3 text-left hover:bg-panel"
        >
          <span className="w-11 text-center font-mono text-xs text-muted tabular-nums">{String(unit.order).padStart(2, "0")}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] leading-5 font-semibold">{unit.title}</span>
            <span className="block text-xs text-muted">{unit.description}</span>
          </span>
          <span className={`shrink-0 text-xs tabular-nums ${done === steps.length ? "text-hardened" : "text-muted"}`}>
            {done} of {steps.length}
          </span>
          <ChevronDown className={`size-4 shrink-0 text-muted ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      <ol id={`path-body-${unit.id}`} hidden={!open} className="pb-4">
        {steps.map((step, index) => (
          <Row key={step.id} step={step} info={states.get(step.id)!} progress={progress} last={index === steps.length - 1} />
        ))}
        <li>
          <Link href={`/path/sheet/${unit.slug}`} className="ml-14 inline-flex min-h-10 items-center text-[13px] text-muted underline underline-offset-2 hover:text-fg">
            Unit summary, to review or print
          </Link>
        </li>
      </ol>
    </section>
  );
}
