"use client";

import { useProgress } from "@/lib/storage/progress-store";

/** How many words were known the last time they were asked. */
export function WordsProgress({ ids }: { ids: string[] }) {
  const { progress } = useProgress();
  const known = ids.filter((id) => (progress.path.cards[id]?.box ?? 0) > 0).length;
  return (
    <span className={`shrink-0 text-xs tabular-nums ${known === ids.length ? "text-hardened" : "text-muted"}`}>
      {known === 0 ? `${ids.length} words` : `${known} of ${ids.length} known`}
    </span>
  );
}
