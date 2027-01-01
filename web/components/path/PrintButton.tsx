"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="flex h-9 items-center gap-2 rounded-lg border border-line-hover px-3 text-[13px] font-medium hover:border-muted print:hidden">
      <Printer className="size-4" aria-hidden />
      Print
    </button>
  );
}
