"use client";

import { ChevronRight } from "lucide-react";
import { useLab } from "@/context/LabContext";

export function MissionBriefTab() {
  const { scenario, dispatch } = useLab();
  const { systemContext, attackObjective, defenseObjective, hints, start } = scenario.brief;
  const sections = [
    { title: "System context", body: systemContext },
    { title: "Attack objective", body: attackObjective },
    { title: "Defense objective", body: defenseObjective },
  ];

  return (
    <article className="flex flex-col gap-6 px-5 pt-2 pb-5">
      <div className="flex flex-col gap-4">
        <h2 className="text-[22px] leading-7 font-semibold tracking-[-0.02em]">{scenario.title}</h2>
        {scenario.comingSoon && (
          <p className="rounded-md border border-line bg-elevated px-3 py-2 text-[13px] text-muted">
            Coming soon. The topology and brief are a preview. Actions and patch checks arrive in a later update.
          </p>
        )}
        <button
          type="button"
          onClick={() =>
            dispatch({ type: "SELECT", element: { kind: "node", id: start.nodeId } })
          }
          className="h-9 w-full rounded-lg bg-copper text-[13px] font-semibold text-canvas hover:opacity-90"
        >
          {start.label}
        </button>
      </div>

      {sections.map((section) => (
        <section key={section.title}>
          <h3 className="text-[13px] font-semibold text-muted">{section.title}</h3>
          <p className="mt-1 text-[15px] leading-[22px]">{section.body}</p>
        </section>
      ))}

      <details className="group">
        <summary className="flex list-none items-center gap-1.5 text-[13px] font-semibold text-muted [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 group-open:rotate-90" aria-hidden />
          Hints ({hints.length})
        </summary>
        <ol className="mt-2 border-t border-line">
          {hints.map((hint, index) => (
            <li key={hint} className="border-b border-line">
              <details>
                <summary className="py-2 text-[13px] tabular-nums">Hint {index + 1}</summary>
                <p className="pb-3 text-[15px] leading-[22px] text-muted">{hint}</p>
              </details>
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}
