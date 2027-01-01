"use client";

import { useState } from "react";
import { Volume2 } from "lucide-react";
import { pinName, type Part } from "@/lib/sim/parts";
import type { BoardState } from "@/lib/sim/runner";

const SENSOR_START = 512;

function Sensor({ part, onInput }: { part: Part; onInput: (pin: number, value: number | null) => void }) {
  const [value, setValue] = useState(SENSOR_START);
  return (
    <>
      <input
        type="range"
        min={0}
        max={1023}
        value={value}
        aria-label={part.label}
        onChange={(event) => {
          setValue(Number(event.target.value));
          onInput(part.pin, Number(event.target.value));
        }}
        className="h-8 min-w-0 flex-1 accent-copper"
      />
      <span className="w-9 text-right font-mono text-xs text-muted tabular-nums">{value}</span>
    </>
  );
}

function PushButton({ part, onInput }: { part: Part; onInput: (pin: number, value: number | null) => void }) {
  const [held, setHeld] = useState(false);
  function hold(next: boolean) {
    if (next === held) return;
    setHeld(next);
    onInput(part.pin, next ? 0 : null);
  }
  return (
    <button
      type="button"
      aria-pressed={held}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        hold(true);
      }}
      onPointerUp={() => hold(false)}
      onPointerCancel={() => hold(false)}
      onKeyDown={(event) => {
        if (event.key === " " || event.key === "Enter") hold(true);
      }}
      onKeyUp={() => hold(false)}
      onBlur={() => hold(false)}
      className={`min-h-9 touch-none rounded-md border px-3 text-[13px] font-medium select-none ${held ? "border-copper bg-elevated" : "border-line-hover hover:border-muted"}`}
    >
      Hold
    </button>
  );
}

/** What is wired up: lights and sounds that follow the pins, buttons and dials that drive them. */
export function Parts({ parts, state, onInput }: { parts: Part[]; state: BoardState; onInput: (pin: number, value: number | null) => void }) {
  if (parts.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {parts.map((part) => {
        const level = state.pins[part.pin];
        const hz = state.tones[part.pin];
        return (
          <li key={part.pin} className="flex min-h-9 items-center gap-2 text-[13px]">
            {part.kind === "led" && (
              <span className={`relative size-4 shrink-0 overflow-hidden rounded-full border-2 ${level > 0 ? "border-gold" : "border-line-hover"}`}>
                <span className="absolute inset-0 bg-gold" style={{ opacity: level / 255 }} />
              </span>
            )}
            {part.kind === "buzzer" && <Volume2 className={`size-4 shrink-0 ${hz ? "text-gold" : "text-subtle"}`} aria-hidden />}
            <span className="truncate font-medium">{part.label}</span>
            {part.kind === "led" && <span className="text-muted">{level > 0 ? "On" : "Off"}</span>}
            {part.kind === "buzzer" && <span className="text-muted tabular-nums">{hz ? `${Math.round(hz)} Hz` : "Silent"}</span>}
            {part.kind === "button" && <PushButton part={part} onInput={onInput} />}
            {part.kind === "sensor" && <Sensor part={part} onInput={onInput} />}
            <span className="ml-auto shrink-0 font-mono text-xs text-muted">{part.pin >= 14 ? pinName(part.pin) : `pin ${part.pin}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** What the outside world does to the pins before anyone touches a part. */
export const restingInputs = (parts: Part[]): [number, number | null][] =>
  parts.flatMap((part): [number, number | null][] => (part.kind === "sensor" ? [[part.pin, SENSOR_START]] : part.kind === "button" ? [[part.pin, null]] : []));
