"use client";

import { ChevronRight, MousePointerClick } from "lucide-react";
import { useLab } from "@/context/LabContext";

export function MissionBriefTab() {
  const { scenario } = useLab();
  const { systemContext, attackObjective, defenseObjective, hints } = scenario.brief;
  const cards = [
    { title: "System Context", body: systemContext },
    { title: "Attack Objective", body: attackObjective },
    { title: "Defense Objective", body: defenseObjective },
  ];

  return (
    <div className="flex flex-col gap-3 p-3">
      <p className="flex items-center gap-2 rounded-md border border-line bg-elevated px-3 py-2 text-[13px]">
        <MousePointerClick className="size-4 shrink-0 text-muted" aria-hidden />
        Start by clicking a device or wire on the diagram to inspect it.
      </p>
      {cards.map((card) => (
        <section key={card.title} className="rounded-md border border-line p-3">
          <h2 className="text-xs font-semibold text-muted uppercase">{card.title}</h2>
          <p className="mt-1.5 text-[13px] leading-5">{card.body}</p>
        </section>
      ))}
      <details className="group rounded-md border border-line">
        <summary className="flex list-none items-center gap-1.5 p-3 text-xs font-semibold text-muted uppercase [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 group-open:rotate-90" aria-hidden />
          Hints ({hints.length})
        </summary>
        <ol className="border-t border-line">
          {hints.map((hint, index) => (
            <li key={hint} className="border-b border-line last:border-b-0">
              <details>
                <summary className="px-3 py-2 text-xs tabular-nums hover:bg-elevated">
                  Hint {index + 1}
                </summary>
                <p className="px-3 pb-2 text-[13px] leading-5 text-muted">{hint}</p>
              </details>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
