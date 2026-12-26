import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { ShareCard } from "@/components/ShareCard";
import type { PadInfo } from "@/lib/curriculum/progression";
import { labsInUnit } from "@/lib/curriculum/catalog";
import { TRACKS } from "@/lib/curriculum/units";
import type { LabSummary, UnitDef, UserProgress } from "@/lib/engine/types";
import { LabNodePad } from "./LabNodePad";

const ROW = 120;
const FIRST_Y = 56;

/** Pad centre on a 320px-wide board: labs zigzag, bosses sit in the middle. */
function centre(lab: LabSummary, index: number) {
  return { x: lab.difficulty === "boss" ? 160 : index % 2 === 0 ? 48 : 272, y: FIRST_Y + index * ROW };
}

/** A 45-degree routed trace between two pad centres, plus its two via points. */
function route(a: { x: number; y: number }, b: { x: number; y: number }) {
  if (a.x === b.x) return { d: `M${a.x} ${a.y}V${b.y}`, vias: [] };
  const step = b.x > a.x ? 24 : -24;
  const mid = (a.y + b.y) / 2;
  return {
    d: `M${a.x} ${a.y}V${mid - 24}L${a.x + step} ${mid}H${b.x - step}L${b.x} ${mid + 24}V${b.y}`,
    vias: [
      [a.x + step, mid],
      [b.x - step, mid],
    ],
  };
}

export function UnitRail({
  unit,
  pads,
  progress,
  open,
  onToggle,
  footer,
}: {
  unit: UnitDef;
  pads: Map<string, PadInfo>;
  progress: UserProgress;
  open: boolean;
  onToggle: () => void;
  /** Rank and XP line for the share card. */
  footer: string;
}) {
  const [sharing, setSharing] = useState(false);
  const labs = labsInUnit(unit.id);
  const focused = progress.profile?.focusTrack === unit.track;
  const completed = labs.map((lab) => pads.get(lab.slug)!.state === "completed");
  const done = completed.filter(Boolean).length;
  const points = labs.map(centre);
  const traces = points.slice(1).map((point, index) => route(points[index], point));
  const height = (points.at(-1)?.y ?? FIRST_Y) + 128;
  const pad = (lab: LabSummary, label: "right" | "left" | "below") => (
    <LabNodePad lab={lab} info={pads.get(lab.slug)!} xpEarned={progress.labs[lab.slug]?.xpEarned ?? 0} label={label} />
  );

  return (
    <section aria-labelledby={`unit-${unit.id}`} className="border-t border-line-hover">
      <h2 id={`unit-${unit.id}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`unit-body-${unit.id}`}
          onClick={onToggle}
          className="flex w-full items-center gap-3 py-3 text-left hover:bg-panel"
        >
          <span className="font-mono text-xs text-muted tabular-nums">{String(unit.order).padStart(2, "0")}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] leading-5 font-semibold">{unit.title}</span>
            <span className="block text-xs text-muted">
              {TRACKS.find((t) => t.id === unit.track)?.label}
              {focused && <span className="text-copper"> · Your focus</span>}
            </span>
          </span>
          <span className={`shrink-0 text-xs tabular-nums ${done === labs.length ? "text-hardened" : "text-muted"}`}>
            {done} of {labs.length}
          </span>
          <ChevronDown className={`size-4 shrink-0 text-muted ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      <div id={`unit-body-${unit.id}`} hidden={!open} className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
          <p>{unit.description}</p>
          {done === labs.length && (
            <button
              type="button"
              aria-expanded={sharing}
              onClick={() => setSharing(!sharing)}
              className="min-h-8 max-sm:min-h-11 rounded-md border border-line-hover px-3 text-[13px] font-medium text-fg hover:border-muted"
            >
              Share
            </button>
          )}
        </div>
        {sharing && (
          <div className="mt-3">
            <ShareCard title={`Unit ${unit.order} cleared`} detail={`${unit.title} · ${done} of ${labs.length} labs`} footer={footer} />
          </div>
        )}

      <div className="relative left-1/2 mt-4 w-[320px] -translate-x-1/2" style={{ height }}>
        <svg viewBox={`0 0 320 ${height}`} className="pointer-events-none absolute inset-0 size-full" fill="none" aria-hidden>
          {traces.map((trace, index) => (
            <path
              key={trace.d}
              d={trace.d}
              strokeWidth="2"
              strokeLinejoin="round"
              stroke={completed[index] ? "var(--color-copper)" : "var(--color-line-hover)"}
            />
          ))}
          {traces
            .flatMap((trace) => trace.vias)
            .map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="3" fill="var(--color-canvas)" stroke="var(--color-gold)" strokeWidth="1.5" />
            ))}
        </svg>
        <ol className="contents">
          {labs.map((lab, index) => {
            const { x, y } = points[index];
            const boss = lab.difficulty === "boss";
            return (
              <li
                key={lab.slug}
                className={`absolute ${boss ? "inset-x-0 flex justify-center" : x < 160 ? "right-0 left-4" : "right-4 left-0"}`}
                style={{ top: y - (boss ? 40 : 32) }}
              >
                {pad(lab, boss ? "below" : x < 160 ? "right" : "left")}
              </li>
            );
          })}
        </ol>
      </div>
      </div>
    </section>
  );
}
