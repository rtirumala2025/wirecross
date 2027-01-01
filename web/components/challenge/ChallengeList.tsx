"use client";

import Link from "next/link";
import { Check, CircuitBoard, Unlock, Wrench } from "lucide-react";
import { challengeStepId } from "@/lib/challenges/solved";
import { KINDS, LEVELS, type Challenge, type ChallengeKind } from "@/lib/challenges/types";
import { useProgress } from "@/lib/storage/progress-store";

const ICONS = { break: Unlock, fix: Wrench, hardware: CircuitBoard } as const;

export type ChallengeRow = { slug: string } & Pick<Challenge, "title" | "kind" | "level" | "author">;

export function ChallengeList({ rows }: { rows: ChallengeRow[] }) {
  const { progress } = useProgress();
  return (Object.keys(KINDS) as ChallengeKind[]).map((kind) => {
    const Icon = ICONS[kind];
    return (
      <section key={kind} aria-labelledby={`kind-${kind}`} className="mt-8">
        <h2 id={`kind-${kind}`} className="flex items-center gap-2 text-[15px] font-semibold">
          <Icon className="size-4 text-copper" aria-hidden />
          {KINDS[kind].label}
        </h2>
        <p className="mt-0.5 text-[13px] text-muted tabular-nums">
          {KINDS[kind].about}
          {(() => {
            const mine = rows.filter((row) => row.kind === kind);
            const solved = mine.filter((row) => progress.path.steps[challengeStepId(row.slug)]).length;
            return solved > 0 ? ` · ${solved} of ${mine.length} solved` : "";
          })()}
        </p>
        <ul className="mt-2 border-t border-line-hover">
          {rows
            .filter((row) => row.kind === kind)
            .sort((a, b) => a.level - b.level)
            .map(({ slug, title, level, author }) => (
              <li key={slug} className="border-b border-line">
                <Link href={`/challenges/${slug}`} className="flex min-h-12 items-center gap-3 px-2 py-2.5 hover:bg-panel">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-5 font-medium">{title}</span>
                    <span className="text-xs text-muted">
                      {LEVELS[level]}
                      {author && ` · by ${author}`}
                    </span>
                  </span>
                  {progress.path.steps[challengeStepId(slug)] && <Check className="size-4 shrink-0 text-hardened" aria-label="Solved" />}
                </Link>
              </li>
            ))}
        </ul>
      </section>
    );
  });
}
