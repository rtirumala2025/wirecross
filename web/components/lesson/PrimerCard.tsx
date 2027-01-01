import { ArrowRight } from "lucide-react";
import type { Primer } from "@/lib/path/types";

/** The idea behind a lab, before any question about it. */
export function PrimerCard({ primer, onStart }: { primer: Primer; onStart: () => void }) {
  return (
    <div className="panel-enter flex flex-1 flex-col">
      <p className="mt-3 text-[18px] leading-7">{primer.idea}</p>
      <p className="mt-4 border-l-2 border-line-hover pl-4 text-[15px] leading-[22px] text-muted">{primer.picture}</p>
      <div className="mt-6 rounded-lg border border-line-hover bg-panel p-4">
        <p className="text-xs font-medium text-copper">Remember</p>
        <p className="mt-1 text-[15px] leading-[22px] font-semibold">{primer.remember}</p>
      </div>
      <button
        type="button"
        onClick={onStart}
        className="mt-auto flex h-11 shrink-0 sm:mt-8 items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover"
      >
        Got it
        <ArrowRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}
