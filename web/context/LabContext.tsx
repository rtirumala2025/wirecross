"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { CATALOG } from "@/lib/curriculum/catalog";
import { checkAnswer, xpFor, type AnswerResult } from "@/lib/engine/coach";
import { buildEdges, buildNodes, runAction, type SimulatorApi } from "@/lib/engine/simulator";
import type { CoachTier, LabProgress, LabSpec, VerifyResult } from "@/lib/engine/types";
import { verifyPatch } from "@/lib/engine/verifier";
import { createFrame } from "@/lib/frames";
import { hydrateProgress, recordActivity, updateLab, useProgress, useProgressSync } from "@/lib/storage/progress-store";
import type {
  ElementRef,
  HardwareNodeType,
  LabMode,
  LogEntry,
  PacketFrame,
  PanelTab,
  PatchFeedback,
  SignalEdgeType,
  WsStatus,
} from "@/lib/types";
import type { EdgeChangeset, NodeChangeset } from "@xyflow/react";

const DEFAULT_WS_URL = "ws://raspberrypi.local:8000/ws/hardware";
const MAX_LOG_ENTRIES = 500;

export interface LabState {
  /** Bumped on reset so the canvas remounts and refits. */
  revision: number;
  mode: LabMode;
  wsUrl: string;
  wsStatus: WsStatus;
  selectedElement: ElementRef | null;
  activeTab: PanelTab;
  nodes: HardwareNodeType[];
  edges: SignalEdgeType[];
  logs: LogEntry[];
  nextLogId: number;
  captures: Record<string, string>;
  patchCode: string;
  /** Code on the simulated board, or null while it is vulnerable. */
  deployedCode: string | null;
  verification: VerifyResult | null;
  notice: PatchFeedback | null;
  answer: AnswerResult | null;
  coachOpen: boolean;
  /** Deepest coach tier shown. */
  coachRevealed: CoachTier;
}

type Action =
  | { type: "SET_MODE"; mode: LabMode }
  | { type: "SET_WS_URL"; url: string }
  | { type: "SELECT"; element: ElementRef | null }
  | { type: "DESELECT"; element: ElementRef }
  | { type: "SET_TAB"; tab: PanelTab }
  | { type: "NODES_CHANGE"; changes: NodeChangeset<HardwareNodeType> }
  | { type: "EDGES_CHANGE"; changes: EdgeChangeset<SignalEdgeType> }
  | { type: "SET_EDGE_TRAFFIC"; id: string; active: boolean }
  | { type: "APPEND_LOG"; frame: PacketFrame }
  | { type: "CLEAR_LOGS" }
  | { type: "CAPTURE"; key: string; value: string }
  | { type: "SET_CODE"; code: string }
  | { type: "DEPLOYED"; lab: LabSpec; result: VerifyResult; code: string }
  | { type: "NOTICE"; notice: PatchFeedback }
  | { type: "ANSWER"; answer: AnswerResult }
  | { type: "COACH"; open: boolean }
  | { type: "REVEAL"; tier: CoachTier }
  | { type: "RESTORE"; lab: LabSpec; saved: LabProgress | undefined }
  | { type: "RESET"; lab: LabSpec };

function board(lab: LabSpec, patched: boolean) {
  return { nodes: buildNodes(lab, patched), edges: buildEdges(lab, patched) };
}

function initialState(lab: LabSpec): LabState {
  return {
    ...board(lab, false),
    revision: 0,
    mode: "simulation",
    wsUrl: DEFAULT_WS_URL,
    wsStatus: "disconnected",
    selectedElement: null,
    activeTab: "brief",
    logs: [],
    nextLogId: 0,
    captures: {},
    patchCode: lab.patch.starter,
    deployedCode: null,
    verification: null,
    notice: null,
    answer: null,
    coachOpen: false,
    coachRevealed: 0,
  };
}

const sameElement = (a: ElementRef | null, b: ElementRef) => a?.kind === b.kind && a.id === b.id;

function reducer(state: LabState, action: Action): LabState {
  switch (action.type) {
    case "SET_MODE":
      // Feedback about the old engine must not outlive the switch.
      return { ...state, mode: action.mode, notice: null };
    case "SET_WS_URL":
      return { ...state, wsUrl: action.url, wsStatus: "disconnected" };
    case "SELECT":
      return { ...state, selectedElement: action.element, activeTab: action.element ? "inspector" : state.activeTab };
    case "DESELECT":
      // Only clears if that element is still the selection, so event order does not matter.
      return sameElement(state.selectedElement, action.element) ? { ...state, selectedElement: null } : state;
    case "SET_TAB":
      return { ...state, activeTab: action.tab };
    case "NODES_CHANGE":
      return { ...state, nodes: action.changes.applyTo(state.nodes) };
    case "EDGES_CHANGE":
      return { ...state, edges: action.changes.applyTo(state.edges) };
    case "SET_EDGE_TRAFFIC":
      return {
        ...state,
        edges: state.edges.map((edge) =>
          edge.id === action.id && edge.data ? { ...edge, data: { ...edge.data, active: action.active } } : edge,
        ),
      };
    case "APPEND_LOG":
      return {
        ...state,
        logs: [...state.logs, { ...action.frame, id: state.nextLogId }].slice(-MAX_LOG_ENTRIES),
        nextLogId: state.nextLogId + 1,
      };
    case "CLEAR_LOGS":
      return { ...state, logs: [], captures: {} };
    case "CAPTURE":
      return { ...state, captures: { ...state.captures, [action.key]: action.value } };
    case "SET_CODE":
      return { ...state, patchCode: action.code, notice: null, verification: null };
    case "DEPLOYED":
      return {
        ...state,
        ...board(action.lab, action.result.passed),
        deployedCode: action.result.passed ? action.code : null,
        verification: action.result,
        notice: null,
      };
    case "NOTICE":
      return { ...state, notice: action.notice, verification: null };
    case "ANSWER":
      return { ...state, answer: action.answer };
    case "COACH":
      return { ...state, coachOpen: action.open };
    case "REVEAL":
      return { ...state, coachRevealed: Math.max(state.coachRevealed, action.tier) as CoachTier };
    case "RESTORE": {
      const { lab, saved } = action;
      if (!saved) return state;
      // Re-verify saved code, so a hardened board always has code that still passes.
      const deployed =
        saved.deployedCode !== null && verifyPatch(lab.patch, saved.deployedCode).passed ? saved.deployedCode : null;
      return {
        ...state,
        ...board(lab, deployed !== null),
        patchCode: saved.draft ?? state.patchCode,
        deployedCode: deployed,
        coachRevealed: saved.coachTier,
      };
    }
    case "RESET":
      return {
        ...initialState(action.lab),
        mode: state.mode,
        wsUrl: state.wsUrl,
        activeTab: state.activeTab,
        coachRevealed: state.coachRevealed,
        revision: state.revision + 1,
      };
  }
}

interface LabContextValue {
  lab: LabSpec;
  state: LabState;
  /** Saved progress for this lab, if any. */
  record: LabProgress | undefined;
  completed: boolean;
  /** Live Hardware mode with no bridge: nothing simulated may be shown as traffic. */
  isOffline: boolean;
  dispatch: (action: Action) => void;
  runScenarioAction: (actionId: string) => void;
  setCode: (code: string) => void;
  deployPatch: () => void;
  submitAnswer: (input: string) => void;
  revealTier: (tier: CoachTier) => void;
  resetLab: () => void;
}

const LabContext = createContext<LabContextValue | null>(null);

export function LabProvider({ lab, children }: { lab: LabSpec; children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, lab, initialState);
  const { progress } = useProgress();
  const { syncLab } = useProgressSync();
  const record = progress.labs[lab.slug];
  const completed = record?.status === "completed";

  useEffect(() => {
    dispatch({ type: "RESTORE", lab, saved: hydrateProgress().labs[lab.slug] });
  }, [lab]);

  // One controller per run: aborting it silences that run's pending output.
  const run = useRef<AbortController | null>(null);
  const cancelRun = useCallback(() => {
    run.current?.abort();
    run.current = null;
  }, []);
  useEffect(() => cancelRun, [cancelRun, state.revision, state.mode]);

  const runScenarioAction = useCallback(
    (actionId: string) => {
      const action = lab.actions.find((a) => a.id === actionId);
      // Simulated output must never stand in for real hardware.
      if (!action || state.mode === "hardware") return;
      cancelRun();
      // Settle any wire a cancelled run left animating.
      for (const edge of buildEdges(lab, state.deployedCode !== null)) {
        dispatch({ type: "SET_EDGE_TRAFFIC", id: edge.id, active: edge.data?.active ?? false });
      }
      const controller = new AbortController();
      run.current = controller;
      const { signal } = controller;
      const send = (next: Action) => {
        if (!signal.aborted) dispatch(next);
      };
      const api: SimulatorApi = {
        schedule: (task, delayMs) => {
          const timer = setTimeout(task, delayMs);
          signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
        },
        appendLog: (frame) => send({ type: "APPEND_LOG", frame }),
        setEdgeTraffic: (id, active) => send({ type: "SET_EDGE_TRAFFIC", id, active }),
        capture: (key, value) => send({ type: "CAPTURE", key, value }),
      };
      runAction(lab, action, { patched: state.deployedCode !== null, captures: state.captures }, api);
    },
    [lab, state.mode, state.deployedCode, state.captures, cancelRun],
  );

  const setCode = useCallback(
    (code: string) => {
      dispatch({ type: "SET_CODE", code });
      updateLab(lab.slug, () => ({ draft: code === lab.patch.starter ? null : code }));
    },
    [lab],
  );

  const deployPatch = useCallback(() => {
    if (state.mode === "hardware") {
      dispatch({
        type: "NOTICE",
        notice: { tone: "info", message: "Deploying to real hardware needs the bridge, which is not wired yet." },
      });
      return;
    }
    cancelRun();
    const code = state.patchCode;
    const result = verifyPatch(lab.patch, code);
    dispatch({ type: "DEPLOYED", lab, result, code });
    dispatch({
      type: "APPEND_LOG",
      frame: createFrame(
        "SYS",
        result.passed ? "Patch deployed: verified" : "Patch deployed: still vulnerable",
        result.passed ? "secure" : "warn",
      ),
    });
    updateLab(lab.slug, (current) => {
      const attempts = current.attempts + 1;
      if (!result.passed) return { attempts, deployedCode: null };
      const first = current.status !== "completed";
      return {
        attempts,
        deployedCode: code,
        bestPatchCode: code,
        status: "completed",
        // XP is earned once, at the coach tier used by then.
        xpEarned: first ? xpFor(lab.xp, current.coachTier) : current.xpEarned,
        completedAt: current.completedAt ?? new Date().toISOString(),
      };
    });
    recordActivity();
    syncLab(lab.slug);
  }, [lab, state.mode, state.patchCode, cancelRun, syncLab]);

  const submitAnswer = useCallback(
    (input: string) => {
      const answer = checkAnswer(lab, input, CATALOG);
      dispatch({ type: "ANSWER", answer });
      if (answer.status !== "correct") return;
      updateLab(lab.slug, () => ({ flagCaptured: true }));
      recordActivity();
    },
    [lab],
  );

  const revealTier = useCallback(
    (tier: CoachTier) => {
      dispatch({ type: "REVEAL", tier });
      // Reading the coach after finishing costs nothing.
      updateLab(lab.slug, (current) =>
        current.status === "completed" ? {} : { coachTier: Math.max(current.coachTier, tier) as CoachTier },
      );
      syncLab(lab.slug);
    },
    [lab, syncLab],
  );

  const resetLab = useCallback(() => {
    cancelRun();
    dispatch({ type: "RESET", lab });
    // Completion and XP stay; only the board and editor go back to the start.
    updateLab(lab.slug, () => ({ draft: null, deployedCode: null }));
  }, [lab, cancelRun]);

  const value = useMemo<LabContextValue>(
    () => ({
      lab,
      state,
      record,
      completed,
      isOffline: state.mode === "hardware" && state.wsStatus === "disconnected",
      dispatch,
      runScenarioAction,
      setCode,
      deployPatch,
      submitAnswer,
      revealTier,
      resetLab,
    }),
    [lab, state, record, completed, runScenarioAction, setCode, deployPatch, submitAnswer, revealTier, resetLab],
  );

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
}

export function useLab(): LabContextValue {
  const context = useContext(LabContext);
  if (!context) throw new Error("useLab must be used inside <LabProvider>");
  return context;
}
