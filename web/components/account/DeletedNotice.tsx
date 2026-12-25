"use client";

import { CircleCheck, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { takeDeletedNotice } from "@/lib/auth/deleted-notice";

const subscribe = () => () => {};

export function DeletedNotice() {
  const deleted = useSyncExternalStore(subscribe, takeDeletedNotice, () => false);
  const [dismissed, setDismissed] = useState(false);
  if (!deleted || dismissed) return null;

  return (
    <div role="status" className="border-b border-line bg-panel">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-2 text-[13px]">
        <CircleCheck className="size-4 shrink-0 text-copper" aria-hidden />
        <p className="flex-1">Your account and cloud progress have been deleted.</p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
          className="grid size-8 place-items-center rounded-md text-muted hover:text-fg"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
