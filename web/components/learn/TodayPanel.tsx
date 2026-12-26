"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { CATALOG } from "@/lib/curriculum/catalog";
import { activity, labOfTheDay } from "@/lib/curriculum/discover";
import type { PadInfo } from "@/lib/curriculum/progression";
import type { UserProgress } from "@/lib/engine/types";

const RANGES = [7, 30] as const;

/** Continue where you left off, today's pick, and a short activity strip. Client-only. */
export function TodayPanel({ progress, pads }: { progress: UserProgress; pads: Map<string, PadInfo> }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const [now] = useState(() => new Date());
  const strip = activity(progress, days, now);
  const total = strip.reduce((sum, entry) => sum + entry.count, 0);
  const next = CATALOG.find((lab) => pads.get(lab.slug)!.state === "next");
  const today = labOfTheDay(CATALOG, activity(progress, 1, now)[0].day, (slug) => pads.get(slug)!.state !== "locked");

  return (
    <div className="divide-y divide-line rounded-lg border border-line-hover bg-panel">
      {next && (
        <Link href={`/lab/${next.slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-elevated">
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-copper">Continue next lab</span>
            <span className="block text-[15px] leading-5 font-semibold">{next.title}</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-copper" aria-hidden />
        </Link>
      )}
      {today && today.slug !== next?.slug && (
        <Link href={`/lab/${today.slug}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-elevated">
          <span className="shrink-0 text-xs font-medium text-muted">Lab of the day</span>
          <span className="min-w-0 flex-1 truncate text-right text-[13px]">{today.title}</span>
        </Link>
      )}
      <div className="flex items-center gap-3 px-4 py-2.5">
        <div
          role="img"
          aria-label={`${total} ${total === 1 ? "lab" : "labs"} completed in the last ${days} days`}
          className="flex h-6 min-w-0 flex-1 items-end gap-0.5"
        >
          {strip.map((entry) => (
            <span
              key={entry.day}
              title={`${entry.day}: ${entry.count}`}
              className={`max-w-6 flex-1 rounded-sm ${entry.count ? "bg-copper" : "bg-line-hover"}`}
              style={{ height: entry.count ? `${Math.min(100, 40 + entry.count * 20)}%` : "25%" }}
            />
          ))}
        </div>
        <span className="shrink-0 text-xs text-muted tabular-nums">{total} done</span>
        <div role="group" aria-label="Activity range" className="flex shrink-0 rounded-md bg-elevated p-0.5">
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              aria-pressed={days === range}
              onClick={() => setDays(range)}
              className="min-h-7 max-sm:min-h-11 rounded px-2 text-xs font-medium text-muted tabular-nums aria-pressed:bg-segment aria-pressed:text-fg"
            >
              {range}d
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
