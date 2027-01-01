"use client";

import Link from "next/link";
import { ArrowRight, Check, CircuitBoard, Unlock, Wrench } from "lucide-react";
import { challengeStepId } from "@/lib/challenges/solved";
import { KINDS, LEVELS, type Challenge, type ChallengeKind } from "@/lib/challenges/types";
import { useProgress } from "@/lib/storage/progress-store";

const ICONS = { break: Unlock, fix: Wrench, hardware: CircuitBoard } as const;

export type ChallengeRow = { slug: string } & Pick<Challenge, "title" | "kind" | "level" | "author">;

export function ChallengeList({ rows }: { rows: ChallengeRow[] }) {
  const { progress } = useProgress();
  const done = (slug: string) => progress.path.steps[challengeStepId(slug)] !== undefined;
  // For someone who has solved some: the easiest one still open that needs no board.
  const next = rows.some((row) => done(row.slug))
    ? rows.filter((row) => row.kind !== "hardware" && !done(row.slug)).sort((a, b) => a.level - b.level)[0]
    : undefined;
  const groups = (Object.keys(KINDS) as ChallengeKind[]).map((kind) => {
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

  return (
    <>
      {next && (
        <Link href={`/challenges/${next.slug}`} className="mt-6 flex min-h-12 items-center gap-3 rounded-lg border border-line-hover bg-panel px-4 py-3 hover:border-muted">
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-copper">Try next · {LEVELS[next.level]}</span>
            <span className="block text-[15px] leading-5 font-semibold">{next.title}</span>
          </span>
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      )}
      {groups}
    </>
  );
}
