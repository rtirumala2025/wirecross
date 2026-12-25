"use client";

import Link from "next/link";
import { Check, Cpu } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useLab } from "@/context/LabContext";
import { useAuth } from "@/lib/auth/useAuth";
import { SCENARIO_LIST } from "@/lib/scenarios/registry";
import type { LabMode } from "@/lib/types";

const MODES: { id: LabMode; label: string }[] = [
  { id: "simulation", label: "Browser Sim" },
  { id: "hardware", label: "Live Hardware" },
];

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
        className="flex h-8 items-center gap-2 rounded-md border border-line-hover px-2.5 text-[13px] text-muted hover:border-muted"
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
            className="rounded-md border border-line bg-terminal px-2 py-1.5 font-mono text-xs"
          />
          {error && <p className="text-[13px] text-warning">{error}</p>}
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

/** Guests see a quiet "Sign in" link. Signed-in users see their handle and Sign out. */
function AccountControl() {
  const { state, signOut } = useAuth();

  if (state.status === "loading") return null;

  if (state.status === "signed-out") {
    return (
      <Link
        href="/login"
        className="flex h-8 items-center rounded-md px-2.5 text-[13px] text-muted hover:text-fg"
      >
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span
        className="max-w-[9rem] truncate text-[13px] text-muted"
        title={state.session.handle}
      >
        {state.session.handle}
      </span>
      <button
        type="button"
        onClick={signOut}
        className="h-8 rounded-md border border-line-hover px-2.5 text-[13px] text-muted hover:border-muted hover:text-fg"
      >
        Sign out
      </button>
    </div>
  );
}

export function TopBar() {
  const { state, dispatch } = useLab();

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-line bg-panel px-4">
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href="/"
          aria-label="WireCross home"
          className="flex shrink-0 items-center gap-2 rounded-md hover:opacity-90"
        >
          <Cpu className="size-5 shrink-0 text-copper" aria-hidden />
          <span className="text-[15px] font-semibold tracking-tight">WireCross</span>
        </Link>
        <p className="hidden min-w-0 truncate border-l border-line pl-3 text-[13px] text-muted xl:block">
          The hands-on hardware &amp; IoT security lab
        </p>
      </div>

      <nav aria-label="Scenarios" className="flex h-full min-w-0 items-stretch gap-1">
        {SCENARIO_LIST.map((scenario) => {
          const active = scenario.id === state.activeScenarioId;
          const completed = state.completedScenarios.includes(scenario.id);
          return (
            <button
              key={scenario.id}
              type="button"
              aria-current={active ? "true" : undefined}
              onClick={() => {
                if (!active) dispatch({ type: "LOAD_SCENARIO", id: scenario.id });
              }}
              className={`flex items-center gap-2 border-b-2 px-2.5 text-[13px] whitespace-nowrap ${
                active ? "border-copper text-fg" : "border-transparent text-muted hover:text-fg"
              }`}
            >
              <span
                className={`grid size-[18px] place-items-center rounded-full border text-xs tabular-nums ${
                  completed ? "border-hardened text-hardened" : "border-line-hover"
                }`}
              >
                {completed ? (
                  <Check className="size-3" aria-label="Completed" />
                ) : (
                  Number(scenario.index)
                )}
              </span>
              <span className="xl:hidden">{scenario.shortTitle}</span>
              <span className="hidden xl:inline">{scenario.title}</span>
              {scenario.comingSoon && (
                <span className="rounded border border-line-hover px-1.5 py-px text-xs text-muted">
                  Soon
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-2">
        {state.mode === "hardware" && <ConnectionPill />}
        <AccountControl />
        <div
          role="group"
          aria-label="Engine mode"
          className="flex h-9 rounded-md border border-line-hover bg-canvas p-0.5"
        >
          {MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              aria-pressed={state.mode === mode.id}
              onClick={() => dispatch({ type: "SET_MODE", mode: mode.id })}
              className="rounded px-2.5 text-[13px] font-medium whitespace-nowrap text-muted hover:text-fg aria-pressed:bg-elevated aria-pressed:text-fg"
            >
              {mode.label}
            </button>
          ))}
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}
