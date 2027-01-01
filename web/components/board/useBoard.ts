"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BoardRunner } from "@/lib/sim/runner";

/** One simulated board, stopped when its page goes away. */
export function useBoard() {
  const [runner] = useState(() => new BoardRunner());
  const state = useSyncExternalStore(runner.subscribe, runner.getState, BoardRunner.off);
  useEffect(() => runner.halt, [runner]);
  return { runner, state };
}
