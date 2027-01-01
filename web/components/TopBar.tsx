"use client";

import Link from "next/link";
import { Check, ChevronLeft } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { AccountControl } from "@/components/AccountControl";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useLab } from "@/context/LabContext";
import { labsInUnit } from "@/lib/curriculum/catalog";
import { useProgress } from "@/lib/storage/progress-store";
import type { LabMode } from "@/lib/types";

const MODES: { id: LabMode; label: string }[] = [
  { id: "simulation", label: "Browser Sim" },
  { id: "hardware", label: "Live Hardware" },
];

/** Turn on once the web client can talk to the bridge (Task 6). Until then the toggle would do nothing. */
const LIVE_HARDWARE: boolean = false;

const POPOVER_ID = "ws-settings";

function ConnectionPill() {
  const { state, dispatch } = useLab();
  const [error, setError] = useState<string | null>(null);
  const connected = state.wsStatus === "connected";

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const url = String(new FormData(form).get("url")).trim();
    if (!/^wss?:\/\/\S+$/.test(url)) {
      setError("Use a ws:// or wss:// address.");
      return;
    }
    setError(null);
    dispatch({ type: "SET_WS_URL", url });
    form.closest<HTMLElement>("[popover]")?.hidePopover();
  }

  return (
    <>
      <button
        type="button"
        popoverTarget={POPOVER_ID}
        className="hidden h-9 items-center gap-2 rounded-md border border-line-hover px-2.5 text-[13px] text-muted hover:border-muted md:flex"
      >
        <span className={`size-2 rounded-full ${connected ? "bg-gold" : "bg-subtle"}`} />
        {connected ? "Connected" : "Disconnected"}
      </button>
      <div
        id={POPOVER_ID}
        popover="auto"
        className="fixed inset-auto top-14 right-3 m-0 w-80 rounded-md border border-line-hover bg-elevated p-3 text-fg"
      >
        <form onSubmit={save} className="flex flex-col gap-2" noValidate>
          <label htmlFor="ws-url" className="text-[13px] font-medium text-muted">
            WebSocket URL
          </label>
          <input
            key={state.wsUrl}
            id="ws-url"
            name="url"
            type="url"
            defaultValue={state.wsUrl}
            spellCheck={false}
            aria-invalid={error !== null}
            aria-describedby={error ? "bridge-url-error" : undefined}
            className="rounded-md border border-input bg-terminal px-2 py-1.5 font-mono text-xs"
          />
          {error && (
            <p id="bridge-url-error" role="alert" className="text-[13px] text-warning">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted">Live connection is not wired yet.</p>
            <button
              type="submit"
              className="rounded-md border border-line-hover px-3 py-1.5 text-[13px] font-medium hover:border-muted"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

/** The labs of the current unit, with the active one underlined. */
function UnitTabs() {
  const { lab } = useLab();
  const { progress } = useProgress();
  const nav = useRef<HTMLElement>(null);

  // A unit can hold more labs than fit across a phone: keep the open one in sight.
  useEffect(() => {
    const row = nav.current;
    const active = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && active) row.scrollLeft = active.offsetLeft - row.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [lab.slug]);

  return (
    <nav ref={nav} aria-label="Labs in this unit" className="[scrollbar-width:none] order-last flex h-11 w-full min-w-0 items-stretch justify-center-safe gap-1 overflow-x-auto lg:order-none lg:h-full lg:w-auto">
      {labsInUnit(lab.unitId).map((item) => {
        const active = item.slug === lab.slug;
        const done = progress.labs[item.slug]?.status === "completed";
        return (
          <Link
            key={item.slug}
            href={`/lab/${item.slug}`}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2 border-b-2 px-2.5 focus-visible:-outline-offset-2 text-[13px] whitespace-nowrap ${
              active ? "border-copper text-fg" : "border-transparent text-muted hover:text-fg"
            }`}
          >
            <span
              className={`grid size-[18px] place-items-center rounded-full border text-xs tabular-nums ${
                done ? "border-hardened text-hardened" : "border-line-hover"
              }`}
            >
              {done ? <Check className="size-3" aria-label="Completed" /> : item.order}
            </span>
            {item.shortTitle}
          </Link>
        );
      })}
    </nav>
  );
}

export function TopBar() {
  const { state, dispatch } = useLab();

  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 border-b border-line bg-panel px-3 lg:h-13 lg:flex-nowrap">
      <div className="flex shrink-0 items-center gap-3">
        <Link href="/path" className="flex h-12 items-center gap-1 rounded-md text-[13px] font-medium text-muted hover:text-fg">
          <ChevronLeft className="size-4" aria-hidden />
          Path
        </Link>
        <Link href="/learn" className="flex h-12 items-center rounded-md text-[13px] font-medium text-muted hover:text-fg">
          Skill map
        </Link>
      </div>

      <UnitTabs />

      <div className="flex min-w-0 items-center gap-2">
        {state.mode === "hardware" && <ConnectionPill />}
        <AccountControl />
        {LIVE_HARDWARE && <div role="group" aria-label="Engine mode" className="hidden h-9 rounded-md border border-line bg-canvas p-0.5 xl:flex">
          {MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              aria-pressed={state.mode === mode.id}
              onClick={() => dispatch({ type: "SET_MODE", mode: mode.id })}
              className="rounded border border-transparent px-2.5 text-[13px] font-medium whitespace-nowrap text-muted hover:text-fg aria-pressed:border-input aria-pressed:bg-elevated aria-pressed:text-fg"
            >
              {mode.label}
            </button>
          ))}
        </div>}
        <ThemeToggle />
      </div>
    </header>
  );
}
