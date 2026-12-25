import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { findLab } from "@/lib/curriculum/seed-labs";

export const metadata: Metadata = { title: "Lab · WireCross", robots: { index: false } };

/** Links from the three-scenario release. */
const LEGACY: Record<string, string> = {
  uart: "uart-snooping",
  ssh: "ssh-default-creds",
  replay: "signal-replay",
  "ssh-credentials": "ssh-default-creds",
  "lock-replay": "signal-replay",
};

type LabSearchParams = Promise<{ scenario?: string | string[] }>;

async function LegacyRedirect({ searchParams }: { searchParams: LabSearchParams }): Promise<null> {
  const { scenario } = await searchParams;
  const value = (Array.isArray(scenario) ? scenario[0] : scenario) ?? "";
  const slug = Object.hasOwn(LEGACY, value) ? LEGACY[value] : value;
  redirect(findLab(slug) ? `/lab/${slug}` : "/learn");
}

export default function LabIndexPage({ searchParams }: { searchParams: LabSearchParams }) {
  return (
    <Suspense fallback={<p className="grid min-h-dvh place-items-center text-[13px] text-muted">Opening the lab…</p>}>
      <LegacyRedirect searchParams={searchParams} />
    </Suspense>
  );
}
