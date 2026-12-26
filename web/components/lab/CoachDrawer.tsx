"use client";

import { Lock, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { focusCoachOpener, focusWhenShown } from "./focus";
import { useLab } from "@/context/LabContext";
import { COACH_TIERS, xpFor } from "@/lib/engine/coach";

/** Three tiers of guidance, revealed in order. None of them prints a flag or editor code. */
export function CoachDrawer() {
  const { lab, state, record, completed, dispatch, revealTier } = useLab();
  const heading = useRef<HTMLHeadingElement>(null);
  const open = state.coachOpen;
  const spent = record?.coachTier ?? 0;

  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);

  if (!open) return null;

  function close() {
    dispatch({ type: "COACH", open: false });
    focusCoachOpener(state.activeTab);
  }

  return (
    <aside
      id="coach-drawer"
      aria-labelledby="coach-title"
      className="panel-enter z-30 flex flex-col border-line-hover bg-elevated max-lg:absolute max-lg:inset-0 lg:fixed lg:bottom-24 lg:left-4 lg:max-h-[70dvh] lg:w-[380px] lg:rounded-lg lg:border"
    >
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line-hover p-4">
        <div>
          <h2 id="coach-title" ref={heading} tabIndex={-1} className="text-[15px] font-semibold">
            Socratic coach
          </h2>
          <p className="text-[13px] text-muted tabular-nums">
            {completed ? "Lab complete: every tier is free now." : `This lab is worth ${xpFor(lab.xp, spent)} XP now.`}
          </p>
        </div>
        <button type="button" onClick={close} aria-label="Close coach" className="grid size-8 place-items-center rounded-md text-muted hover:text-fg">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <ol className="min-h-0 divide-y divide-line overflow-y-auto bg-panel lg:rounded-b-lg">
        {COACH_TIERS.map(({ tier, title, summary, penalty }, index) => {
          const revealed = state.coachRevealed >= tier;
          const available = state.coachRevealed >= tier - 1;
          const cost = completed || penalty === 0 ? "Free" : `-${penalty * 100}% XP`;
          return (
            <li key={tier} className="px-4 py-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[13px] font-semibold">
                  Tier {tier} · {title}
                </h3>
                <span className="text-xs whitespace-nowrap text-muted tabular-nums">{cost}</span>
              </div>
              {revealed ? (
                <p id={`coach-tier-${tier}`} tabIndex={-1} className="mt-2 text-[15px] leading-[22px]">
                  {lab.coach[index]}
                </p>
              ) : (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[13px] text-muted">{summary}</p>
                  <button
                    type="button"
                    disabled={!available}
                    onClick={() => {
                      revealTier(tier);
                      focusWhenShown(`coach-tier-${tier}`);
                    }}
                    className="flex h-8 items-center gap-1.5 rounded-md border border-line-hover px-3 text-[13px] font-medium enabled:hover:border-muted disabled:opacity-50"
                  >
                    {!available && <Lock className="size-3.5" aria-hidden />}
                    Reveal<span className="sr-only"> tier {tier}</span>
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
