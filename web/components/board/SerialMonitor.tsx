"use client";

import { SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BoardState } from "@/lib/sim/runner";

/** What the sketch prints, and a line to type back to it. */
export function SerialMonitor({
  state,
  onSend,
  tryLines = [],
}: {
  state: BoardState;
  onSend: (line: string) => void;
  tryLines?: string[];
}) {
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const running = state.status === "running";

  useEffect(() => {
    const box = log.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [state.lines]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={log} role="log" aria-label="Serial monitor" tabIndex={0} className="min-h-32 flex-1 overflow-y-auto bg-terminal px-3 py-2 font-mono text-[13px] leading-5">
        {state.lines.length === 0 && <p className="text-muted">{running ? "Nothing printed yet." : "Run the sketch to see what it prints."}</p>}
        {state.lines.map(({ id, kind, text }) => (
          <p key={id} className={`break-all whitespace-pre-wrap ${kind === "in" ? "text-copper" : kind === "note" ? "text-muted" : ""}`}>
            {kind === "in" && <span className="sr-only">You sent </span>}
            {kind === "in" && <span aria-hidden>&gt; </span>}
            {text || "\u00a0"}
          </p>
        ))}
      </div>
      {tryLines.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-3 py-2">
          <span className="text-xs text-muted">Send</span>
          {tryLines.map((line) => (
            <button
              key={line}
              type="button"
              disabled={!running}
              onClick={() => onSend(line)}
              className="min-h-8 rounded-md border border-line-hover px-2.5 font-mono text-xs hover:border-muted disabled:text-subtle disabled:hover:border-line-hover"
            >
              {line}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex gap-2 border-t border-line p-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!running) return;
          onSend(draft);
          setDraft("");
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="Line to send"
          placeholder="Type a line"
          maxLength={60}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-terminal px-3 font-mono text-[13px] placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={!running}
          aria-label="Send"
          className="grid size-9 place-items-center rounded-md border border-line-hover hover:border-muted disabled:text-subtle disabled:hover:border-line-hover"
        >
          <SendHorizontal className="size-4" aria-hidden />
        </button>
      </form>
    </div>
  );
}
