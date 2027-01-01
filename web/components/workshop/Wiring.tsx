"use client";

import { Plus, X } from "lucide-react";
import { MAX_LABEL, PART_KINDS, pinName, type Part, type PartKind } from "@/lib/sim/parts";
import { MAX_PARTS } from "@/lib/workshop/types";

/** Adds, names, moves and removes what is wired to the board. */
export function Wiring({ parts, onChange }: { parts: Part[]; onChange: (parts: Part[]) => void }) {
  const taken = new Set(parts.map(({ pin }) => pin));
  const set = (index: number, change: Partial<Part>) => onChange(parts.map((part, at) => (at === index ? { ...part, ...change } : part)));

  return (
    <details className="group border-b border-line bg-panel" open={parts.length === 0 || undefined}>
      <summary className="flex min-h-11 cursor-pointer items-center justify-between px-3 text-[13px] font-medium">
        Wiring
        <span className="text-xs font-normal text-muted tabular-nums">
          {parts.length} {parts.length === 1 ? "part" : "parts"}
        </span>
      </summary>
      <ul className="flex flex-col gap-2 px-3 pb-2">
        {parts.map((part, index) => (
          <li key={index} className="flex items-center gap-2">
            <span className="w-14 shrink-0 text-xs text-muted">{PART_KINDS[part.kind].label}</span>
            <input
              value={part.label}
              maxLength={MAX_LABEL}
              aria-label={`Name of ${PART_KINDS[part.kind].label} on pin ${pinName(part.pin)}`}
              onChange={(event) => set(index, { label: event.target.value })}
              className="h-9 min-w-0 flex-1 rounded-md border border-input bg-terminal px-2 text-[13px]"
            />
            <select
              value={part.pin}
              aria-label={`Pin for ${part.label}`}
              onChange={(event) => set(index, { pin: Number(event.target.value) })}
              className="h-9 rounded-md border border-input bg-terminal px-1 font-mono text-[13px]"
            >
              {PART_KINDS[part.kind].pins
                .filter((pin) => pin === part.pin || !taken.has(pin))
                .map((pin) => (
                  <option key={pin} value={pin}>
                    {pinName(pin)}
                  </option>
                ))}
            </select>
            <button type="button" aria-label={`Remove ${part.label}`} onClick={() => onChange(parts.filter((_, at) => at !== index))} className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:text-fg">
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {parts.length < MAX_PARTS && (
        <div className="flex flex-wrap gap-1.5 px-3 pb-3">
          {(Object.keys(PART_KINDS) as PartKind[]).map((kind) => {
            const { label, about, pins } = PART_KINDS[kind];
            const pin = pins.findLast((item) => !taken.has(item) && item < 20);
            return (
              <button
                key={kind}
                type="button"
                title={about}
                disabled={pin === undefined}
                onClick={() => pin !== undefined && onChange([...parts, { kind, pin, label }])}
                className="flex min-h-8 items-center gap-1 rounded-md border border-line-hover px-2.5 text-xs hover:border-muted"
              >
                <Plus className="size-3.5" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>
      )}
    </details>
  );
}
