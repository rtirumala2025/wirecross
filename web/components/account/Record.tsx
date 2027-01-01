"use client";

import { record } from "@/lib/path/record";
import { useProgress } from "@/lib/storage/progress-store";

export function Record() {
  const { hydrated, progress } = useProgress();
  if (!hydrated) return null;
  return (
    <section id="record" aria-labelledby="record-title" className="mt-4 scroll-mt-20 rounded-lg border border-line bg-panel p-4">
      <h2 id="record-title" className="text-[15px] font-semibold">
        Your record
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {record(progress).map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-[22px] leading-7 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
