"use client";

import Link from "next/link";
import { ArrowRight, Check, Circle, ExternalLink } from "lucide-react";
import { useLab } from "@/context/LabContext";
import { focusWhenShown } from "@/components/lab/focus";
import { ShareCard } from "@/components/ShareCard";
import { CATALOG } from "@/lib/curriculum/catalog";
import { milestoneFor } from "@/lib/curriculum/discover";
import { rankFor } from "@/lib/curriculum/progression";
import { UNITS } from "@/lib/curriculum/units";
import { KIND } from "@/components/path/kinds";
import { nextStep } from "@/lib/path/steps";
import { useProgress } from "@/lib/storage/progress-store";

const DIFFICULTY = { intro: "Intro", core: "Core", boss: "Boss" };

function Objective({ done, label }: { done: boolean; label: string }) {
  const Icon = done ? Check : Circle;
  return (
    <li className={`flex items-center gap-2 text-[13px] ${done ? "text-hardened" : "text-muted"}`}>
      <Icon className="size-3.5" aria-hidden />
      {label}
      <span className="sr-only">{done ? "done" : "not done"}</span>
    </li>
  );
}

function Debrief() {
  const { lab, record } = useLab();
  const { progress, totalXp } = useProgress();
  const { summary, realWorld, cwe } = lab.debrief;
  const milestone = milestoneFor(CATALOG, UNITS, progress, lab.slug);
  const next = nextStep(progress, false);

  return (
    <section aria-labelledby="debrief-title" className="rounded-lg border border-hardened p-4">
      <h3 id="debrief-title" tabIndex={-1} className="flex items-center gap-2 text-[15px] font-semibold text-hardened">
        <Check className="size-4" aria-hidden />
        <span className="tabular-nums">Debrief · {record?.xpEarned ?? 0} XP earned</span>
      </h3>
      <p className="mt-2 text-[15px] leading-[22px]">{summary}</p>
      <p className="mt-3 text-[13px] leading-5 text-muted">{realWorld}</p>
      <a
        href={`https://cwe.mitre.org/data/definitions/${cwe.id.replace("CWE-", "")}.html`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 flex items-start gap-1.5 text-[13px] text-muted underline hover:text-fg"
      >
        <span>
          <span className="font-mono text-xs">{cwe.id}</span> {cwe.name}
        </span>
        <ExternalLink className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      {milestone && (
        <div className="mt-4">
          <ShareCard {...milestone} footer={`${rankFor(totalXp).current.name} · ${totalXp} XP`} />
        </div>
      )}
      <Link
        href={next?.href ?? "/path"}
        className="mt-4 flex h-9 items-center justify-center gap-1.5 rounded-lg bg-copper text-[13px] font-semibold text-canvas hover:bg-copper-hover"
      >
        {next ? `Next ${KIND[next.kind].label.toLowerCase()}: ${next.title}` : "Back to your path"}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

export function MissionBriefTab() {
  const { lab, record, completed, dispatch } = useLab();
  const { context, attack, defense, start } = lab.brief;
  const sections = [
    { title: "System context", body: context },
    { title: "Attack objective", body: attack },
    { title: "Defense objective", body: defense },
  ];

  return (
    <article className="flex flex-col gap-6 px-5 pt-2 pb-5">
      <div className="flex flex-col gap-3">
        <h2 className="text-[22px] leading-7 font-semibold tracking-[-0.02em]">{lab.title}</h2>
        <p className="text-xs font-medium text-muted tabular-nums">
          {DIFFICULTY[lab.difficulty]} · {lab.xp} XP
        </p>
        <button
          type="button"
          onClick={() => {
            dispatch({ type: "SELECT", element: { kind: "node", id: start.nodeId } });
            focusWhenShown("selection-title");
          }}
          className={`h-9 w-full rounded-lg text-[13px] font-semibold ${
            completed ? "border border-line-hover hover:border-muted" : "bg-copper text-canvas hover:bg-copper-hover"
          }`}
        >
          {start.label}
        </button>
        <ul aria-label="Progress" className="flex flex-col gap-1">
          <Objective done={record?.flagCaptured ?? false} label="Attack: capture the secret" />
          <Objective done={completed} label="Defense: deploy a verified patch" />
        </ul>
        {completed && !record?.flagCaptured && (
          <p className="text-[13px] text-muted">The patch closed the hole. Reset the lab to try the attack on the unpatched device.</p>
        )}
      </div>

      {completed && <Debrief />}

      {sections.map((section) => (
        <section key={section.title}>
          <h3 className="text-[13px] font-semibold text-muted">{section.title}</h3>
          <p className="mt-1 text-[15px] leading-[22px]">{section.body}</p>
        </section>
      ))}

      <button
        type="button"
        onClick={() => dispatch({ type: "COACH", open: true })}
        className="h-9 rounded-lg border border-line-hover text-[13px] font-medium hover:border-muted"
      >
        Stuck? Ask the coach
      </button>
    </article>
  );
}
