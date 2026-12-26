"use client";

import Link from "next/link";
import { Check, Lock, Search } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { CATALOG } from "@/lib/curriculum/catalog";
import { EMPTY_QUERY, isSearching, type LabQuery } from "@/lib/curriculum/discover";
import type { PadInfo } from "@/lib/curriculum/progression";
import { UNITS } from "@/lib/curriculum/units";
import type { LabSummary } from "@/lib/engine/types";

const TAGS = [...new Set(CATALOG.flatMap((lab) => lab.tags))].sort((a, b) => a.localeCompare(b));

const SELECT = "h-9 min-w-0 rounded-md border border-input bg-panel px-2 text-[13px]";

/** Search and filters. `/` or Cmd/Ctrl+K jumps here, and Enter opens the first match. */
export function LabFinder({
  query,
  onChange,
  onOpenFirst,
}: {
  query: LabQuery;
  onChange: (query: LabQuery) => void;
  onOpenFirst: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      const palette = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      const typing = event.target instanceof HTMLElement && event.target.closest("input, select, textarea");
      if (!palette && !(event.key === "/" && !typing)) return;
      event.preventDefault();
      input.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") onChange(EMPTY_QUERY);
    if (event.key === "Enter" && isSearching(query)) onOpenFirst();
  }

  return (
    <div role="search" className="flex flex-col gap-2">
      <label className="relative block">
        <span className="sr-only">Search labs by title or protocol</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          ref={input}
          type="search"
          value={query.text}
          onChange={(event) => onChange({ ...query, text: event.target.value })}
          onKeyDown={onKeyDown}
          placeholder="Search labs or protocols  ( / )"
          autoComplete="off"
          spellCheck={false}
          className="h-10 w-full rounded-lg border border-input bg-panel pr-3 pl-9 text-[15px]"
        />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <select aria-label="Protocol" value={query.tag} onChange={(e) => onChange({ ...query, tag: e.target.value })} className={SELECT}>
          <option value="all">Protocol</option>
          {TAGS.map((tag) => (
            <option key={tag}>{tag}</option>
          ))}
        </select>
        <select
          aria-label="Difficulty"
          value={query.difficulty}
          onChange={(e) => onChange({ ...query, difficulty: e.target.value as LabQuery["difficulty"] })}
          className={SELECT}
        >
          <option value="all">Level</option>
          <option value="intro">Intro</option>
          <option value="core">Core</option>
          <option value="boss">Boss</option>
        </select>
        <select
          aria-label="Completion"
          value={query.status}
          onChange={(e) => onChange({ ...query, status: e.target.value as LabQuery["status"] })}
          className={SELECT}
        >
          <option value="all">Status</option>
          <option value="todo">Not done</option>
          <option value="completed">Completed</option>
        </select>
      </div>
    </div>
  );
}

export function LabResults({
  labs,
  pads,
  onClear,
}: {
  labs: LabSummary[];
  pads: Map<string, PadInfo>;
  onClear: () => void;
}) {
  return (
    <section aria-label="Search results">
      <div className="flex items-center justify-between gap-2">
        <p role="status" className="text-[13px] text-muted tabular-nums">
          {labs.length === 1 ? "1 lab" : `${labs.length} labs`}
        </p>
        <button type="button" onClick={onClear} className="min-h-8 rounded-md px-2 text-[13px] text-muted underline max-sm:min-h-11 hover:text-fg">
          Clear search
        </button>
      </div>
      {labs.length === 0 ? (
        <p className="border-y border-line py-8 text-center text-[13px] text-muted">
          No lab matches. Try a protocol such as UART or MQTT.
        </p>
      ) : (
        <ul className="border-t border-line-hover">
          {labs.map((lab) => (
            <li key={lab.slug} className="border-b border-line">
              <ResultRow lab={lab} info={pads.get(lab.slug)!} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ResultRow({ lab, info }: { lab: LabSummary; info: PadInfo }) {
  const unit = UNITS.find((u) => u.id === lab.unitId)!;
  const locked = info.state === "locked";
  const body = (
    <>
      <span className="grid w-5 shrink-0 place-items-center">
        {info.state === "completed" ? (
          <Check className="size-4 text-hardened" aria-label="Completed" />
        ) : locked ? (
          <Lock className="size-4 text-subtle" aria-label="Locked" />
        ) : (
          <span aria-hidden className="size-2 rounded-full bg-copper" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] leading-5 font-semibold ${locked ? "text-muted" : ""}`}>{lab.title}</span>
        <span className="block text-xs text-muted">
          {locked ? info.reason : `Unit ${unit.order} · ${lab.difficulty} · ${lab.xp} XP`}
        </span>
      </span>
      <span className="shrink-0 font-mono text-xs text-muted">{lab.tags.join(" ")}</span>
    </>
  );
  const row = "flex min-h-13 items-center gap-3 px-1 py-2";
  if (!locked) {
    return (
      <Link href={`/lab/${lab.slug}`} className={`${row} hover:bg-panel`}>
        {body}
      </Link>
    );
  }
  return info.needsSignIn ? (
    <Link href="/login" className={`${row} hover:bg-panel`}>
      {body}
    </Link>
  ) : (
    <div className={row}>{body}</div>
  );
}
