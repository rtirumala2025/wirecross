import { Eraser, Play, PlugZap, Square } from "lucide-react";
import type { BoardState } from "@/lib/sim/runner";

const BUTTON = "flex h-9 items-center gap-1.5 rounded-md border border-line-hover px-3 text-[13px] font-medium hover:border-muted disabled:text-subtle disabled:hover:border-line-hover";

/** Run, stop, cut the power, and wipe what the chip remembers. */
export function BoardControls({
  state,
  onRun,
  onStop,
  onPower,
  onErase,
}: {
  state: BoardState;
  onRun: () => void;
  onStop: () => void;
  onPower: () => void;
  /** Left out where wiping the memory would be a shortcut. */
  onErase?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={onRun} className={BUTTON}>
        <Play className="size-4 text-copper" aria-hidden />
        {state.status === "off" ? "Run" : "Run again"}
      </button>
      <button type="button" onClick={onStop} disabled={state.status === "off"} className={BUTTON}>
        <Square className="size-4" aria-hidden />
        Stop
      </button>
      <button type="button" onClick={onPower} disabled={state.status === "off"} className={BUTTON}>
        <PlugZap className="size-4" aria-hidden />
        Cut power
      </button>
      {state.saved && onErase && (
        <button type="button" onClick={onErase} className={BUTTON}>
          <Eraser className="size-4" aria-hidden />
          Erase EEPROM
        </button>
      )}
    </div>
  );
}
