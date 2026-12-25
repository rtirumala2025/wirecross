"use client";

import Link from "next/link";
import { resetProgress } from "@/lib/storage/progress-store";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-4 text-fg">
      <div className="w-full max-w-sm rounded-lg border border-line bg-panel p-6">
        <h1 className="text-[22px] font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-[15px] leading-[22px] text-muted">
          Try again. If it keeps happening, clearing the progress saved in this browser usually fixes it.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={retry}
            className="h-10 rounded-lg bg-copper text-[13px] font-semibold text-canvas hover:opacity-90"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => {
              resetProgress();
              retry();
            }}
            className="h-10 rounded-lg border border-line-hover text-[13px] font-medium hover:border-muted"
          >
            Clear saved progress
          </button>
          <Link href="/" className="flex h-10 items-center justify-center text-[13px] text-muted hover:text-fg">
            Back to the home page
          </Link>
        </div>
      </div>
    </main>
  );
}
