import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Yesterday } from "@/components/challenge/Yesterday";
import { DailyLink } from "@/components/challenge/DailyLink";
import { ChallengeList } from "@/components/challenge/ChallengeList";
import { SiteHeader } from "@/components/SiteHeader";
import { PUBLISHED } from "@/lib/challenges/published";

export const metadata: Metadata = {
  title: "Challenges · WireCross",
  description: "Hardware security puzzles to break, fix or build, and a tool to make your own.",
  alternates: { canonical: "/challenges" },
};

export default function ChallengesPage() {
  const rows = Object.entries(PUBLISHED).map(([slug, { title, kind, level, author }]) => ({ slug, title, kind, level, author }));
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="text-[22px] font-semibold tracking-tight">Challenges</h1>
        <p className="mt-1 text-[15px] leading-[22px] text-muted">Short puzzles with no walkthrough. Play one, or make one for others.</p>
        <DailyLink className="mt-5 rounded-lg border border-line-hover bg-panel" />
        <Yesterday />
        <Link href="/challenges/make" className="mt-3 flex h-11 items-center justify-center gap-2 rounded-lg border border-line-hover text-[15px] font-semibold hover:border-muted">
          <Plus className="size-4" aria-hidden />
          Make a challenge
        </Link>
        <ChallengeList rows={rows} />
      </main>
    </div>
  );
}
