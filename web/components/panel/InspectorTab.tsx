"use client";

import { Cable, MousePointerClick } from "lucide-react";
import { useEffect, useRef, type ComponentType, type FormEvent, useState } from "react";
import { DEVICE_ICONS } from "@/components/canvas/HardwareNode";
import { StatusBadge } from "@/components/canvas/StatusBadge";
import type { HardwareIconProps } from "@/components/icons/HardwareIcons";
import { useLab } from "@/context/LabContext";
import { answerPlaceholder } from "@/lib/engine/coach";
import type { DetailRow, FrameSeverity, SecurityStatus } from "@/lib/types";

const SEVERITY: Record<FrameSeverity, { text: string; tag?: string }> = {
  info: { text: "text-muted" },
  warn: { text: "text-warning", tag: "WARN" },
  alert: { text: "text-vulnerable", tag: "ALERT" },
  secure: { text: "text-hardened", tag: "SECURE" },
};

/** The decoded text gets the full width; its bytes sit underneath. */
const LOG_GRID = "grid grid-cols-[5.75rem_2rem_minmax(0,1fr)] gap-x-2 px-3";

interface Selection {
  icon: ComponentType<HardwareIconProps>;
  title: string;
  subtitle: string;
  status: SecurityStatus;
  details: DetailRow[];
}

function useSelection(): Selection | null {
  const { state } = useLab();
  const ref = state.selectedElement;
  if (!ref) return null;

  if (ref.kind === "node") {
    const node = state.nodes.find((n) => n.id === ref.id);
    if (!node) return null;
    const { kind, title, role, status, interfaces, details } = node.data;
    return {
      icon: DEVICE_ICONS[kind],
      title,
      subtitle: role,
      status,
      details: [...details, { label: "Interfaces", value: interfaces.join(", ") }],
    };
  }

  const edge = state.edges.find((e) => e.id === ref.id);
  if (!edge?.data) return null;
  const titleOf = (id: string) => state.nodes.find((n) => n.id === id)?.data.title ?? id;
  return {
    icon: Cable,
    title: edge.data.protocol,
    subtitle: `${titleOf(edge.source)} → ${titleOf(edge.target)}`,
    status: edge.data.status,
    details: edge.data.details,
  };
}

function SelectionSummary() {
  const selection = useSelection();

  if (!selection) {
    return (
      <p className="flex items-center gap-2 border-y border-line py-2 text-[13px] text-muted">
        <MousePointerClick className="size-4 shrink-0" aria-hidden />
        <span>
          Click a device or wire<span className="lg:hidden"> in Topology</span> to inspect it.
        </span>
      </p>
    );
  }

  const { icon: Icon, title, subtitle, status, details } = selection;
  return (
    <section aria-label="Selection details" className="rounded-lg border border-line p-4">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="selection-title" tabIndex={-1} className="text-[15px] font-semibold">
            {title}
          </h2>
          <p className="text-[13px] text-muted">{subtitle}</p>
        </div>
        <StatusBadge status={status} />
      </div>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[13px]">
        {details.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-muted">{row.label}</dt>
            <dd className="font-mono text-xs leading-5 break-words tabular-nums">{(status === "hardened" && row.patched) || row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ChallengeForm() {
  const { lab, state, submitAnswer } = useLab();
  const { challenge } = lab;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTries((count) => count + 1);
    submitAnswer(String(new FormData(event.currentTarget).get("answer")));
  }

  const [tries, setTries] = useState(0);
  const feedback = state.answer;
  const tone =
    feedback?.status === "correct" ? "text-hardened" : feedback?.status === "incorrect" ? "text-vulnerable" : "text-warning";

  return (
    <form onSubmit={submit} className="shrink-0">
      <label htmlFor="challenge-answer" className="text-[13px] font-medium text-muted">
        {challenge.label}
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="challenge-answer"
          name="answer"
          placeholder={answerPlaceholder(lab)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-terminal px-2 font-mono text-[13px]"
        />
        <button
          type="submit"
          className="h-9 rounded-md border border-line-hover px-3 text-[13px] font-semibold hover:border-muted"
        >
          Submit
        </button>
      </div>
      <p aria-live="polite" className={`mt-1 min-h-5 text-[13px] ${tone}`}>
        <span key={tries}>{feedback?.message}</span>
      </p>
    </form>
  );
}

export function InspectorTab() {
  const { lab, state, isOffline, dispatch, runScenarioAction } = useLab();
  const logs = isOffline ? [] : state.logs;
  const logRef = useRef<HTMLDivElement>(null);
  const lastId = logs.at(-1)?.id;

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lastId]);

  return (
    <div className="flex min-h-full flex-col gap-3 px-3 pb-3">
      <div className="flex shrink-0 flex-wrap gap-2">
        {lab.actions.map(({ id, label }, index) => (
          <button
            key={id}
            type="button"
            disabled={state.mode === "hardware"}
            onClick={() => runScenarioAction(id)}
            className={`min-h-9 max-sm:min-h-11 rounded-lg px-3 py-1.5 text-[13px] font-semibold disabled:border-transparent disabled:bg-elevated disabled:text-muted ${
              index === 0 ? "grow-[3] bg-copper text-canvas enabled:hover:bg-copper-hover" : "grow border border-line-hover enabled:hover:border-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <ChallengeForm />

      <SelectionSummary />

      <div className="flex min-h-56 flex-1 flex-col rounded-lg border border-line bg-terminal">
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-line px-3">
          <h2 className="text-[13px] font-semibold">Log</h2>
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={() => dispatch({ type: "CLEAR_LOGS" })}
            className="rounded px-1.5 py-1 text-[13px] font-medium text-muted enabled:hover:text-fg disabled:opacity-50"
          >
            Clear
          </button>
        </div>
        <div
          ref={logRef}
          role="log"
          aria-label="Serial and network log"
          className="flex min-h-0 flex-1 basis-0 flex-col overflow-y-auto"
        >
          {logs.length === 0 ? (
            <p className="m-auto p-3 text-[13px] text-muted">
              {isOffline ? "No hardware connected" : "Nothing captured yet"}
            </p>
          ) : (
            <div className="py-1 font-mono text-xs tabular-nums">
              <div aria-hidden className={`${LOG_GRID} py-1 text-muted`}>
                <span>TIME</span>
                <span>DIR</span>
                <span>{logs.some((entry) => entry.hex !== "--") ? "ASCII / HEX" : "DATA"}</span>
              </div>
              {logs.map((entry) => (
                <div key={entry.id} className={`${LOG_GRID} border-t border-line py-1 first-of-type:border-t-0 ${SEVERITY[entry.severity].text}`}>
                  <span>{entry.timestamp.slice(11, 23)}</span>
                  <span>{entry.direction}</span>
                  <span className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {SEVERITY[entry.severity].tag && `[${SEVERITY[entry.severity].tag}] `}
                    {entry.ascii}
                  </span>
                  {entry.hex !== "--" && <span className="col-start-3 break-words text-muted">{entry.hex}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
