"use client";

import Link from "next/link";
import { record, weakTopics } from "@/lib/path/record";
import { useProgress } from "@/lib/storage/progress-store";

export function Record() {
  const { hydrated, progress } = useProgress();
  if (!hydrated) return null;
  const weak = weakTopics(progress);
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
      {weak.length > 0 && (
        <>
          <h3 className="mt-5 text-[13px] font-semibold text-muted">Worth another look</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {weak.map((step) => (
              <li key={step.id}>
                <Link href={step.href} className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-line-hover px-4 py-2 text-[13px] font-medium hover:border-muted">
                  {step.title}
                  <span className="text-xs font-normal text-muted">Drill again</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
