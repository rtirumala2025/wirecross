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
}: {
  unit: UnitDef;
  pads: Map<string, PadInfo>;
  progress: UserProgress;
}) {
  const labs = labsInUnit(unit.id);
  const focused = progress.profile?.focusTrack === unit.track;
  const completed = labs.map((lab) => pads.get(lab.slug)!.state === "completed");
  const points = labs.map(centre);
  const traces = points.slice(1).map((point, index) => route(points[index], point));
  const height = (points.at(-1)?.y ?? FIRST_Y) + 128;
  const pad = (lab: LabSummary, label: "right" | "left" | "below") => (
    <LabNodePad lab={lab} info={pads.get(lab.slug)!} xpEarned={progress.labs[lab.slug]?.xpEarned ?? 0} label={label} />
  );

  return (
    <section aria-labelledby={`unit-${unit.id}`} className="flex flex-col items-center gap-4">
      <div className="w-full max-w-md rounded-lg border border-line bg-panel p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="font-mono tabular-nums">UNIT {String(unit.order).padStart(2, "0")}</span>
          <span className="rounded border border-line-hover px-1.5 py-px">{TRACKS.find((t) => t.id === unit.track)?.label}</span>
          {focused && <span className="rounded border border-copper px-1.5 py-px text-copper">Your focus</span>}
          <span className="ml-auto tabular-nums">
            {completed.filter(Boolean).length} of {labs.length}
          </span>
        </div>
        <h2 id={`unit-${unit.id}`} className="mt-2 text-[18px] font-semibold">
          {unit.title}
        </h2>
        <p className="text-[13px] text-muted">{unit.description}</p>
      </div>

      <div className="relative w-[320px]" style={{ height }}>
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
    </section>
  );
}
