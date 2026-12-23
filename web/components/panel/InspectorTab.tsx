"use client";

import { Cable, MousePointerClick } from "lucide-react";
import { DEVICE_ICONS } from "@/components/canvas/HardwareNode";
import { STATUS_STYLES } from "@/components/canvas/status";
import { useLab } from "@/context/LabContext";
import type { DetailRow, FrameSeverity, SecurityStatus } from "@/lib/types";

const SEVERITY: Record<FrameSeverity, { text: string; tag?: string }> = {
  info: { text: "text-muted" },
  warn: { text: "text-warning", tag: "WARN" },
  alert: { text: "text-vulnerable", tag: "ALERT" },
  secure: { text: "text-hardened", tag: "SECURE" },
};

const LOG_GRID = "grid grid-cols-[6.25rem_2rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 px-2";

const BUTTON =
  "rounded-md border border-line-hover px-2.5 py-1.5 text-xs font-medium enabled:hover:border-muted disabled:border-dashed disabled:text-muted";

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
        <MousePointerClick className="size-5 text-muted" aria-hidden />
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
        <span className={`font-mono text-[11px] uppercase ${STATUS_STYLES[status].text}`}>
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
  const { state, scenario, isOffline, dispatch, runScenarioAction } = useLab();
  const logs = isOffline ? [] : state.snifferLogs;
  const hasPendingAction = scenario.actions.some((action) => !action.run);

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <SelectionSummary />

      <div role="toolbar" aria-label="Scenario actions" className="flex flex-wrap gap-2">
        {scenario.actions.map(({ id, label, run }) => (
          <button
            key={id}
            type="button"
            disabled={!run}
            aria-describedby={run ? undefined : "pending-actions"}
            onClick={() => runScenarioAction(id)}
            className={BUTTON}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          disabled={logs.length === 0}
          onClick={() => dispatch({ type: "CLEAR_LOGS" })}
          className={`${BUTTON} ml-auto`}
        >
          Clear Log
        </button>
      </div>
      {hasPendingAction && (
        <p id="pending-actions" className="-mt-1 text-xs text-muted">
          Dashed actions are coming soon.
        </p>
      )}

      <div className="flex min-h-48 flex-1 flex-col rounded-md border border-line bg-terminal font-mono text-[11px] tabular-nums">
        <div aria-hidden className={`${LOG_GRID} border-b border-line py-1 text-muted`}>
          <span>TIMESTAMP</span>
          <span>DIR</span>
          <span>HEX</span>
          <span>ASCII</span>
        </div>
        <div role="log" aria-label="Serial and network log" className="min-h-0 flex-1 overflow-y-auto py-1">
          {logs.length === 0 ? (
            <p className="px-2 text-muted">
              {isOffline ? "No hardware connected." : "No frames captured."}
            </p>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className={`${LOG_GRID} py-0.5 ${SEVERITY[entry.severity].text}`}>
                <span>{entry.timestamp.slice(11, 23)}</span>
                <span>{entry.direction}</span>
                <span className="break-words">{entry.hex}</span>
                <span className="break-words whitespace-pre-wrap">
                  {SEVERITY[entry.severity].tag && `[${SEVERITY[entry.severity].tag}] `}
                  {entry.ascii}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
