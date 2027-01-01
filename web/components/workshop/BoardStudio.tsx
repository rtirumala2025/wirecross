"use client";

import { useEffect, useState } from "react";
import { BoardControls } from "@/components/board/BoardControls";
import { Parts, restingInputs } from "@/components/board/Parts";
import { SerialMonitor } from "@/components/board/SerialMonitor";
import { useBoard } from "@/components/board/useBoard";
import { CodeEditor } from "@/components/CodeEditor";
import { Problem } from "@/components/project/Results";
import type { SharedBoard } from "@/lib/workshop/types";
import { Wiring } from "./Wiring";

const VIEWS = ["Code", "Board"] as const;

/** An editor beside a running board. */
export function BoardStudio({ board, onChange }: { board: SharedBoard; onChange: (change: Partial<SharedBoard>) => void }) {
  const { code, parts } = board;
  const { runner, state } = useBoard();
  const [ran, setRan] = useState("");
  const [view, setView] = useState<(typeof VIEWS)[number]>("Code");
  const fault = ran === code ? state.fault : null;
  const pane = (name: (typeof VIEWS)[number]) => (view === name ? "flex" : "hidden md:flex");

  // Only a change of wiring moves the dials back, not a change of name.
  const wiring = parts.map(({ kind, pin }) => `${kind}${pin}`).join();
  useEffect(() => {
    for (let pin = 0; pin < 20; pin++) runner.setInput(pin, null);
    restingInputs(parts).forEach(([pin, value]) => runner.setInput(pin, value));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `wiring` stands for the parts that matter here
  }, [wiring, runner]);

  return (
    <>
      <div role="group" aria-label="View" className="grid shrink-0 grid-cols-2 border-b border-line bg-panel md:hidden">
        {VIEWS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={view === name}
            onClick={() => setView(name)}
            className={`h-11 border-b-2 text-[13px] font-medium ${view === name ? "border-copper" : "border-transparent text-muted"}`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 md:grid md:grid-cols-[minmax(0,1fr)_minmax(19rem,24rem)]">
        <section aria-label="Code" className={`${pane("Code")} min-w-0 flex-1 flex-col`}>
          <CodeEditor file="sketch.ino" code={code} onChange={(next) => onChange({ code: next })} errorLine={fault?.line} />
        </section>
        <section aria-label="Board" className={`${pane("Board")} min-w-0 flex-1 flex-col border-line md:border-l`}>
          <Wiring parts={parts} onChange={(next) => onChange({ parts: next })} />
          <div className="flex flex-col gap-3 border-b border-line bg-panel p-3">
            <BoardControls
              state={state}
              onRun={() => {
                setRan(code);
                runner.run(code);
              }}
              onStop={() => runner.stop()}
              onPower={() => runner.powerCycle()}
              onErase={() => runner.eraseMemory()}
            />
            <Parts key={wiring} parts={parts} state={state} onInput={runner.setInput} />
            {fault && <Problem {...fault} />}
          </div>
          <SerialMonitor state={state} onSend={(line) => runner.send(line)} />
        </section>
      </div>
    </>
  );
}
