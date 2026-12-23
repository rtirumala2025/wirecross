"use client";

import { Cable, MousePointerClick } from "lucide-react";
import { DEVICE_ICONS } from "@/components/canvas/HardwareNode";
import { STATUS_STYLES } from "@/components/canvas/status";
import { useLab } from "@/context/LabContext";
import { SCENARIO_LIST } from "@/lib/scenarios/registry";
import type { DetailRow, FrameSeverity, ScenarioAction, SecurityStatus } from "@/lib/types";

const SEVERITY_TEXT: Record<FrameSeverity, string> = {
  info: "text-muted",
  warn: "text-warning",
  alert: "text-vulnerable",
  secure: "text-hardened",
};

const LOG_GRID = "grid grid-cols-[6.25rem_2rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 px-2";

/** Every action any scenario declares, so the toolbar keeps a stable shape. */
const TOOLBAR: ScenarioAction[] = [
  ...new Map(SCENARIO_LIST.flatMap((s) => s.actions).map((a) => [a.id, a])).values(),
];

const BUTTON =
  "rounded-md border border-line px-2.5 py-1 text-xs font-medium enabled:hover:border-line-hover disabled:text-subtle";

interface Selection {
  icon: typeof Cable;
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
      <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-line px-4 py-6 text-center">
        <MousePointerClick className="size-5 text-subtle" aria-hidden />
        <p className="text-[13px] text-muted">Click a hardware node or signal wire to inspect it.</p>
      </div>
    );
  }

  const { icon: Icon, title, subtitle, status, details } = selection;
  return (
    <section aria-label="Selection details" className="rounded-md border border-line p-3">
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-[13px] font-semibold">{title}</h2>
          <p className="text-xs text-muted">{subtitle}</p>
        </div>
        <span className={`font-mono text-[10px] uppercase ${STATUS_STYLES[status].text}`}>
          {STATUS_STYLES[status].label}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line pt-2 text-xs">
        {details.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-muted">{row.label}</dt>
            <dd className="font-mono break-words tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function InspectorTab() {
  const { state, scenario, dispatch, runScenarioAction } = useLab();

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <SelectionSummary />

      <div role="toolbar" aria-label="Scenario actions" className="flex flex-wrap gap-2">
        {TOOLBAR.map(({ id, label }) => {
          const available = scenario.actions.some((a) => a.id === id && a.run);
          return (
            <button
              key={id}
              type="button"
              disabled={!available}
              title={available ? undefined : "Not available yet"}
              onClick={() => runScenarioAction(id)}
              className={BUTTON}
            >
              {label}
            </button>
          );
        })}
        <button
          type="button"
          disabled={state.snifferLogs.length === 0}
          onClick={() => dispatch({ type: "CLEAR_LOGS" })}
          className={`${BUTTON} ml-auto`}
        >
          Clear Log
        </button>
      </div>

      <div className="flex min-h-48 flex-1 flex-col rounded-md border border-line bg-terminal font-mono text-[11px] tabular-nums">
        <div aria-hidden className={`${LOG_GRID} border-b border-line py-1 text-subtle`}>
          <span>TIMESTAMP</span>
          <span>DIR</span>
          <span>HEX</span>
          <span>ASCII</span>
        </div>
        <div role="log" aria-label="Serial and network log" className="min-h-0 flex-1 overflow-y-auto py-1">
          {state.snifferLogs.length === 0 ? (
            <p className="px-2 text-subtle">No frames captured.</p>
          ) : (
            state.snifferLogs.map((entry) => (
              <div key={entry.id} className={`${LOG_GRID} py-0.5 ${SEVERITY_TEXT[entry.severity]}`}>
                <span>{entry.timestamp.slice(11, 23)}</span>
                <span>{entry.direction}</span>
                <span className="break-words">{entry.hex}</span>
                <span className="break-words whitespace-pre-wrap">{entry.ascii}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
