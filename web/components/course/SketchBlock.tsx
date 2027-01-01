"use client";

import { useEffect, useState } from "react";
import { BoardControls } from "@/components/board/BoardControls";
import { Parts, restingInputs } from "@/components/board/Parts";
import { SerialMonitor } from "@/components/board/SerialMonitor";
import { useBoard } from "@/components/board/useBoard";
import { CodeEditor } from "@/components/CodeEditor";
import { Problem } from "@/components/project/Results";
import type { Part } from "@/lib/sim/parts";

const NO_PARTS: Part[] = [];

/** A small board inside a chapter. Changes are not saved. */
export function SketchBlock({ task, code: original, parts = NO_PARTS, tryLines }: { task: string; code: string; parts?: Part[]; tryLines?: string[] }) {
  const [code, setCode] = useState(original);
  const [ran, setRan] = useState("");
  const { runner, state } = useBoard();
  const fault = ran === code ? state.fault : null;

  useEffect(() => restingInputs(parts).forEach(([pin, value]) => runner.setInput(pin, value)), [parts, runner]);

  return (
    <section aria-label="Try it" className="my-6 overflow-hidden rounded-lg border border-line-hover bg-panel">
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <p className="text-[15px] leading-[22px]">
          <span className="font-semibold text-copper">Try it. </span>
          {task}
        </p>
        {code !== original && (
          <button type="button" onClick={() => setCode(original)} className="min-h-8 shrink-0 rounded-md px-2 text-[13px] text-muted hover:text-fg">
            Undo changes
          </button>
        )}
      </div>
      <div className="flex max-h-96 flex-col">
        <CodeEditor file="sketch.ino" code={code} onChange={setCode} errorLine={fault?.line} />
      </div>
      <div className="flex flex-col gap-2 border-y border-line px-3 py-3">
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
        <Parts parts={parts} state={state} onInput={runner.setInput} />
        {fault && <Problem {...fault} />}
      </div>
      {code.includes("Serial") && (
        <div className="flex h-56 flex-col">
          <SerialMonitor state={state} onSend={(line) => runner.send(line)} tryLines={tryLines} />
        </div>
      )}
    </section>
  );
}
