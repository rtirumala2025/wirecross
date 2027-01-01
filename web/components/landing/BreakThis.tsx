"use client";

import Link from "next/link";
import { ArrowRight, Check, DoorClosed, DoorOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useBoard } from "@/components/board/useBoard";
import { highlightLine } from "@/lib/highlight";
import { recordActivity } from "@/lib/storage/progress-store";

const DOOR = 8;
const CODE = "3907";

/** A real sketch: the board on the page runs these lines. */
const SKETCH = `const String CODE = "${CODE}";

void setup() {
  Serial.begin(9600);
  pinMode(${DOOR}, OUTPUT);
}

void loop() {
  if (!Serial.available()) return;
  String typed = Serial.readStringUntil('\\n');
  typed.trim();
  Serial.println("[debug] " + typed + " vs " + CODE);
  if (typed == CODE) {
    Serial.println("OPEN");
    digitalWrite(${DOOR}, HIGH);
  } else {
    Serial.println("WRONG CODE");
  }
}`.split("\n");

/** Lines shown when fixing. The rest of the sketch adds nothing to the question. */
const FIRST_SHOWN = 7;
const LEAK = SKETCH.findIndex((line) => line.includes("[debug]"));

type Step = "listen" | "open" | "fix" | "done";

const TITLE: Record<Step, string> = {
  listen: "Break into this safe",
  open: "You read the wire",
  fix: "You’re in. Now stop the next thief",
  done: "Fixed. The wire says nothing",
};

const TEXT: Record<Step, string> = {
  listen: "You don’t know the code, but you clipped onto the wire inside the lock. Try any four digits and read what it says.",
  open: "The lock’s own debug message gave something away. Use it.",
  fix: "This is the code on the chip. Tap the line that gave the secret away.",
  done: "Same attack, no secret. You just found, used and fixed a real class of flaw: a debug message left on a serial port.",
};

export function BreakThis() {
  const { runner, state } = useBoard();
  const [step, setStep] = useState<Step>("listen");
  const [draft, setDraft] = useState("");
  const [wrong, setWrong] = useState<number | null>(null);
  const moved = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const open = state.pins[DOOR] > 0;

  // These steps replace the form that had focus, so move it to their heading.
  useEffect(() => {
    if (moved.current && step !== "open") title.current?.focus({ preventScroll: true });
  }, [step]);

  function go(next: Step) {
    moved.current = true;
    setStep(next);
  }

  function tryCode() {
    const code = draft.trim();
    if (!code) return;
    if (state.status !== "running") runner.run(SKETCH.join("\n"));
    runner.send(code);
    setDraft("");
    if (code === CODE) go("fix");
    else if (step === "listen") go("open");
  }

  function remove(index: number) {
    if (index !== LEAK) {
      setWrong(index);
      return;
    }
    runner.run(SKETCH.filter((_, line) => line !== LEAK).join("\n"));
    runner.send("1234");
    recordActivity();
    go("done");
  }

  const Door = open || step === "fix" ? DoorOpen : DoorClosed;
  const opened = step === "fix" || open;

  return (
    <section aria-labelledby="break-title" className="overflow-hidden rounded-lg border border-line-hover bg-panel">
      <div className="flex items-start gap-3 p-4">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl border-2 ${step === "done" ? "border-hardened text-hardened" : opened ? "border-vulnerable text-vulnerable" : "border-line-hover text-muted"}`}>
          {step === "done" ? <Check className="size-5" aria-hidden /> : <Door className="size-5" aria-hidden />}
        </span>
        <div className="min-w-0">
          <h2 id="break-title" ref={title} tabIndex={-1} className="text-[18px] leading-6 font-semibold outline-none">
            {TITLE[step]}
          </h2>
          <p className="mt-1 text-[15px] leading-[22px] text-muted">{TEXT[step]}</p>
        </div>
      </div>

      {step !== "fix" && (
        <div role="log" aria-label="What the wire says" className="h-32 overflow-y-auto border-t border-line bg-terminal px-4 py-3 font-mono text-[13px] leading-5">
          {state.lines.length === 0 && <p className="text-muted">Listening at 9600 baud…</p>}
          {state.lines.slice(-5).map(({ id, kind, text }) => (
            <p key={id} className={kind === "in" ? "text-muted" : text.startsWith("[debug]") ? "text-vulnerable" : ""}>
              {kind === "in" ? `you typed ${text}` : text}
            </p>
          ))}
        </div>
      )}

      {(step === "listen" || step === "open") && (
        <form
          className="flex gap-2 border-t border-line p-3"
          onSubmit={(event) => {
            event.preventDefault();
            tryCode();
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))}
            aria-label="Four-digit code"
            placeholder="1234"
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-terminal px-3 font-mono text-[18px] tracking-[0.3em] tabular-nums placeholder:text-subtle"
          />
          <button type="submit" className="h-11 rounded-lg bg-copper px-5 text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            Try it
          </button>
        </form>
      )}

      {step === "fix" && (
        <div className="border-t border-line bg-terminal py-2">
          <ol>
            {SKETCH.slice(FIRST_SHOWN).map((line, offset) => {
              const index = offset + FIRST_SHOWN;
              return (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    className={`block min-h-8 w-full overflow-x-auto px-4 text-left font-mono text-[13px] whitespace-pre hover:bg-elevated ${wrong === index ? "text-muted" : ""}`}
                  >
                    {highlightLine(line, "safe.ino").map((token, i) => (
                      <span key={i} className={token.kind === "string" ? "text-gold" : token.kind === "keyword" ? "font-semibold" : undefined}>
                        {token.text}
                      </span>
                    ))}
                  </button>
                </li>
              );
            })}
          </ol>
          <p aria-live="polite" className="min-h-8 px-4 pt-2 text-[13px] text-warning">
            {wrong !== null && "Not that one. Which line prints the code itself?"}
          </p>
        </div>
      )}

      {step === "done" && (
        <div className="border-t border-line p-3">
          <Link href="/path" className="flex h-11 items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            Start day 1 of your path
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      )}
    </section>
  );
}
