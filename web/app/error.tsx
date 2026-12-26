"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Most often a page that could not be fetched: the network dropped, or a new release replaced it. */
export default function RouteError({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm rounded-lg border border-line bg-panel p-6">
        <h1 className="text-[22px] font-semibold tracking-tight">This page did not load</h1>
        <p className="mt-2 text-[15px] leading-[22px] text-muted">
          Check your connection and try again. Progress and code saved in this browser are safe.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button type="button" onClick={() => retry()} className="h-10 rounded-lg bg-copper text-[13px] font-semibold text-canvas hover:bg-copper-hover">
            Try again
          </button>
          <Link href="/learn" className="flex h-10 items-center justify-center rounded-lg border border-line-hover text-[13px] font-medium hover:border-muted">
            Open the Skill Map
          </Link>
        </div>
      </div>
    </main>
  );
}
