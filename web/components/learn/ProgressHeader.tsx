import { Flame, Zap } from "lucide-react";
import { MAX_XP, rankFor } from "@/lib/curriculum/progression";
import { TRACKS } from "@/lib/curriculum/units";
import type { FocusTrack } from "@/lib/engine/types";

const FILTERS: { id: FocusTrack; label: string }[] = [{ id: "all", label: "All tracks" }, ...TRACKS];

export function ProgressHeader({
  totalXp,
  streak,
  filter,
  onFilter,
}: {
  totalXp: number;
  streak: number;
  filter: FocusTrack;
  onFilter: (filter: FocusTrack) => void;
}) {
  const { current, next } = rankFor(totalXp);
  const floor = current.xp;
  const ceiling = next?.xp ?? MAX_XP;
  const percent = Math.min(100, Math.round(((totalXp - floor) / (ceiling - floor)) * 100));

  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] tabular-nums">
          <span className="font-semibold text-copper">{current.name}</span>
          <span className="flex items-center gap-4 text-muted">
            <span className="flex items-center gap-1.5">
              <Zap className="size-3.5 text-gold" aria-hidden />
              {totalXp} XP
            </span>
            <span className="flex items-center gap-1.5">
              <Flame className="size-3.5 text-copper" aria-hidden />
              {streak} day streak
            </span>
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="XP to next rank"
          aria-valuemin={floor}
          aria-valuemax={ceiling}
          aria-valuenow={Math.min(totalXp, ceiling)}
          className="mt-1.5 h-1 overflow-hidden rounded-full bg-elevated"
        >
          <div className="h-full bg-copper" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1 text-xs text-muted tabular-nums">
          {next ? `${next.xp - totalXp} XP to ${next.name}` : "Top rank reached"}
        </p>
      </div>

      <div role="group" aria-label="Filter by track" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => onFilter(item.id)}
            className="shrink-0 rounded-md border border-line px-3 py-1 text-[13px] whitespace-nowrap text-muted hover:text-fg aria-pressed:border-copper aria-pressed:text-copper"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
