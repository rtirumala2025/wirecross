"use client";

import { Check, Cpu, RotateCcw } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useLab } from "@/context/LabContext";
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
        className="flex h-8 items-center gap-2 rounded-md border border-line-hover px-2.5 font-mono text-xs text-muted hover:border-muted"
      >
        <span className={`size-2 rounded-full ${connected ? "bg-gold" : "bg-subtle"}`} />
        {connected ? "Connected" : "Disconnected"}
      </button>
      <div
        id={POPOVER_ID}
        popover="auto"
        className="fixed inset-auto top-[60px] right-3 m-0 w-80 rounded-md border border-line-hover bg-elevated p-3 text-fg"
      >
        <form onSubmit={save} className="flex flex-col gap-2" noValidate>
          <label htmlFor="ws-url" className="text-xs font-medium text-muted">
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
          {error && <p className="text-xs text-warning">{error}</p>}
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted">Live connection is not wired yet.</p>
            <button
              type="submit"
              className="rounded-md border border-line-hover px-3 py-1.5 text-xs font-medium hover:border-muted"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

export function TopBar() {
  const { state, dispatch } = useLab();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-panel px-4">
      <div className="flex items-center gap-2">
        <Cpu className="size-5 text-copper" aria-hidden />
        <h1 className="text-[15px] font-semibold tracking-tight">PinBreach</h1>
        <span className="rounded-md border border-line px-1.5 font-mono text-[11px] text-muted">
          v0.1
        </span>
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
              className={`flex items-center gap-1.5 border-b-2 px-2.5 text-[13px] whitespace-nowrap ${
                active ? "border-copper text-fg" : "border-transparent text-muted hover:text-fg"
              }`}
            >
              <span className="font-mono tabular-nums">{scenario.index}</span>
              <span aria-hidden>·</span>
              <span className="xl:hidden">{scenario.shortTitle}</span>
              <span className="hidden xl:inline">{scenario.title}</span>
              {completed && <Check className="size-3.5 text-hardened" aria-label="Completed" />}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-2">
        {state.mode === "hardware" && <ConnectionPill />}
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
              className="rounded px-2.5 text-xs font-medium whitespace-nowrap text-muted hover:text-fg aria-pressed:bg-elevated aria-pressed:text-fg"
            >
              {mode.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => dispatch({ type: "LOAD_SCENARIO", id: state.activeScenarioId })}
          aria-label="Reset scenario"
          title="Reset scenario"
          className="grid size-9 place-items-center rounded-md border border-line-hover text-muted hover:border-muted hover:text-fg"
        >
          <RotateCcw className="size-4" aria-hidden />
        </button>
      </div>
    </header>
  );
}
