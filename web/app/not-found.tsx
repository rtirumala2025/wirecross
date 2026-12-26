import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { RestoreTheme } from "@/components/RestoreTheme";

export const metadata: Metadata = { title: "Page not found · WireCross" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-fg">
      <RestoreTheme />
      <SiteHeader />
      <main id="main" className="grid flex-1 place-items-center p-4">
        <div className="w-full max-w-sm rounded-lg border border-line bg-panel p-6">
          <p className="font-mono text-xs text-copper tabular-nums">ERR 404 · NO CARRIER</p>
          <h1 className="mt-2 text-[22px] font-semibold tracking-tight">This trace goes nowhere</h1>
          <p className="mt-2 text-[15px] leading-[22px] text-muted">
            There is no page at this address. It may have moved, or the link has a typo.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              href="/learn"
              className="flex h-10 items-center justify-center rounded-lg bg-copper text-[13px] font-semibold text-canvas hover:bg-copper-hover"
            >
              Open the Skill Map
            </Link>
            <Link
              href="/"
              className="flex h-10 items-center justify-center rounded-lg border border-line-hover text-[13px] font-medium hover:border-muted"
            >
              Back to the home page
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
