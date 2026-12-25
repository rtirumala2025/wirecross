import Link from "next/link";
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
      <div className="rounded-lg border border-line bg-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-md border border-copper px-2 py-1 text-[13px] font-semibold text-copper">{current.name}</span>
          <div className="flex items-center gap-4 text-[13px] tabular-nums">
            <span className="flex items-center gap-1.5">
              <Zap className="size-4 text-gold" aria-hidden />
              {totalXp} XP
            </span>
            <span className="flex items-center gap-1.5">
              <Flame className="size-4 text-copper" aria-hidden />
              {streak} day streak
            </span>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="XP to next rank"
          aria-valuemin={floor}
          aria-valuemax={ceiling}
          aria-valuenow={Math.min(totalXp, ceiling)}
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-elevated"
        >
          <div className="h-full bg-copper" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-muted tabular-nums">
          {next ? `${next.xp - totalXp} XP to ${next.name}` : "Top rank reached"}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Filter by track" className="flex flex-wrap gap-1.5">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => onFilter(item.id)}
              className="rounded-full border border-line-hover px-3 py-1 text-[13px] text-muted hover:text-fg aria-pressed:border-copper aria-pressed:text-copper"
            >
              {item.label}
            </button>
          ))}
        </div>
        <Link href="/onboarding" className="py-1 text-[13px] text-muted underline hover:text-fg">
          Redo onboarding
        </Link>
      </div>
    </div>
  );
}
