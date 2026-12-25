"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type Dispatch,
  type ReactNode,
} from "react";
import { createFrame } from "@/lib/frames";
import { SCENARIOS } from "@/lib/scenarios/registry";
import {
  readCompletedScenarios,
  readStoredCode,
  writeCompletedScenarios,
  writeStoredCode,
} from "@/lib/storage";
import {
  SCENARIO_IDS,
  type ElementRef,
  type LabAction,
  type LabState,
  type PatchFeedback,
  type ScenarioApi,
  type ScenarioContext,
  type ScenarioDefinition,
  type ScenarioId,
} from "@/lib/types";

const DEFAULT_WS_URL = "ws://raspberrypi.local:8000/ws/hardware";
const MAX_LOG_ENTRIES = 500;

/** Everything that resets when a scenario is loaded. Copies keep the registry immutable. */
function scenarioSlice(id: ScenarioId) {
  const scenario = SCENARIOS[id];
  return {
    activeScenarioId: id,
    selectedElement: null,
    nodes: scenario.nodes.map((node) => ({ ...node })),
    edges: scenario.edges.map((edge) => ({ ...edge })),
    snifferLogs: scenario.initialLogs.map((frame, index) => ({ ...frame, id: index })),
    nextLogId: scenario.initialLogs.length,
    patchCode: scenario.defaultPatchCode,
    patchFeedback: null,
  };
}

/** Applies, or undoes, a passing patch on the active scenario's graph. */
function boardState(
  nodes: LabState["nodes"],
  edges: LabState["edges"],
  scenario: ScenarioDefinition,
  patched: boolean,
): Pick<LabState, "nodes" | "edges"> {
  const { nodeIds = [], edgeIds = [] } = scenario.hardening ?? {};
  return {
    nodes: nodes.map((node) => {
      const initial = scenario.nodes.find((n) => n.id === node.id);
      if (!initial || !nodeIds.includes(node.id)) return node;
      const status = patched ? "hardened" : initial.data.status;
      return { ...node, data: { ...node.data, status } };
    }),
    edges: edges.map((edge) => {
      const initial = scenario.edges.find((e) => e.id === edge.id)?.data;
      if (!initial || !edge.data || !edgeIds.includes(edge.id)) return edge;
      const next = patched
        ? { status: "hardened" as const, active: false }
        : { status: initial.status, active: initial.active };
      return { ...edge, data: { ...edge.data, ...next } };
    }),
  };
}

function createInitialState(id: ScenarioId): LabState {
  return {
    ...scenarioSlice(id),
    revision: 0,
    patchDrafts: {},
    deployedCode: {},
    challengeFeedback: null,
    mode: "simulation",
    wsUrl: DEFAULT_WS_URL,
    wsStatus: "disconnected",
    activeTab: "brief",
    completedScenarios: [],
    storageHydrated: false,
  };
}

const sameElement = (a: ElementRef | null, b: ElementRef) => a?.kind === b.kind && a.id === b.id;

function patchData<T extends { id: string; data?: object }>(
  items: T[],
  id: string,
  patch: object,
): T[] {
  return items.map((item) => (item.id === id ? { ...item, data: { ...item.data, ...patch } } : item));
}

function reducer(state: LabState, action: LabAction): LabState {
  switch (action.type) {
    case "LOAD_SCENARIO": {
      // Loading the current scenario is a reset; loading another keeps each one's code.
      const reset = action.id === state.activeScenarioId;
      const slice = scenarioSlice(action.id);
      const deployedCode = { ...state.deployedCode };
      const patchDrafts = { ...state.patchDrafts };
      // A reset forgets this scenario's code. Leaving it keeps the editor text for later.
      if (reset) {
        delete deployedCode[action.id];
        delete patchDrafts[action.id];
      } else {
        patchDrafts[state.activeScenarioId] = state.patchCode;
      }
      return {
        ...state,
        ...slice,
        ...boardState(
          slice.nodes,
          slice.edges,
          SCENARIOS[action.id],
          deployedCode[action.id] !== undefined,
        ),
        deployedCode,
        challengeFeedback: null,
        // A reset takes the scenario back to Vulnerable, so it no longer counts as patched.
        completedScenarios: reset
          ? state.completedScenarios.filter((id) => id !== action.id)
          : state.completedScenarios,
        patchCode: reset ? slice.patchCode : (patchDrafts[action.id] ?? slice.patchCode),
        patchDrafts,
        // A new scenario opens on its brief; resetting the current one keeps the tab.
        activeTab: reset ? state.activeTab : "brief",
        revision: state.revision + 1,
      };
    }
    case "SET_MODE":
      // Feedback about the old engine (e.g. "needs the bridge") must not outlive the switch.
      return { ...state, mode: action.mode, patchFeedback: null };
    case "SET_WS_URL":
      return { ...state, wsUrl: action.url, wsStatus: "disconnected" };
    case "SET_WS_STATUS":
      return { ...state, wsStatus: action.status };
    case "SELECT":
      return {
        ...state,
        selectedElement: action.element,
        activeTab: action.element ? "inspector" : state.activeTab,
      };
    case "DESELECT":
      // Only clears if that element is still the selection, so event order does not matter.
      return sameElement(state.selectedElement, action.element)
        ? { ...state, selectedElement: null }
        : state;
    case "SET_TAB":
      return { ...state, activeTab: action.tab };
    case "NODES_CHANGE":
      return { ...state, nodes: action.changes.applyTo(state.nodes) };
    case "EDGES_CHANGE":
      return { ...state, edges: action.changes.applyTo(state.edges) };
    case "SET_NODE_STATUS":
      return { ...state, nodes: patchData(state.nodes, action.id, { status: action.status }) };
    case "SET_EDGE_STATUS":
      return { ...state, edges: patchData(state.edges, action.id, { status: action.status }) };
    case "SET_EDGE_TRAFFIC":
      return { ...state, edges: patchData(state.edges, action.id, { active: action.active }) };
    case "APPEND_LOG":
      return {
        ...state,
        snifferLogs: [...state.snifferLogs, { ...action.frame, id: state.nextLogId }].slice(
          -MAX_LOG_ENTRIES,
        ),
        nextLogId: state.nextLogId + 1,
      };
    case "CLEAR_LOGS":
      return { ...state, snifferLogs: [] };
    case "SET_PATCH_CODE":
      return { ...state, patchCode: action.code, patchFeedback: null };
    case "RESET_PATCH_CODE":
      return {
        ...state,
        patchCode: SCENARIOS[state.activeScenarioId].defaultPatchCode,
        patchFeedback: null,
      };
    case "SET_PATCH_FEEDBACK":
      return { ...state, patchFeedback: action.feedback };
    case "DEPLOY": {
      const deployedCode = { ...state.deployedCode };
      if (action.code === null) delete deployedCode[action.id];
      else deployedCode[action.id] = action.code;
      return {
        ...state,
        ...boardState(state.nodes, state.edges, SCENARIOS[action.id], action.code !== null),
        deployedCode,
        // A rejected redeploy sends the board back to Vulnerable, so the footer count must drop too.
        completedScenarios:
          action.code === null
            ? state.completedScenarios.filter((id) => id !== action.id)
            : state.completedScenarios,
      };
    }
    case "SET_CHALLENGE_FEEDBACK":
      return { ...state, challengeFeedback: action.feedback };
    case "COMPLETE_SCENARIO":
      return state.completedScenarios.includes(action.id)
        ? state
        : { ...state, completedScenarios: [...state.completedScenarios, action.id] };
    case "HYDRATE": {
      const deployedCode = { ...state.deployedCode };
      const patchDrafts = { ...state.patchDrafts };
      // Progress saved before code was stored keeps its board hardened, with no code behind it.
      for (const id of action.ids) deployedCode[id] ??= "";
      for (const id of SCENARIO_IDS) {
        const stored = action.code[id];
        if (!stored) continue;
        if (stored.draft !== null) patchDrafts[id] = stored.draft;
        // Re-verify saved code, so a hardened board always has code that still passes.
        if (stored.deployed !== null && SCENARIOS[id].verifyPatch?.(stored.deployed)?.passed) {
          deployedCode[id] = stored.deployed;
        }
      }
      const id = state.activeScenarioId;
      return {
        ...state,
        ...boardState(state.nodes, state.edges, SCENARIOS[id], deployedCode[id] !== undefined),
        deployedCode,
        patchDrafts,
        patchCode: patchDrafts[id] ?? state.patchCode,
        completedScenarios: [...new Set([...state.completedScenarios, ...action.ids])],
        storageHydrated: true,
      };
    }
  }
}

interface LabContextValue {
  state: LabState;
  dispatch: Dispatch<LabAction>;
  scenario: ScenarioDefinition;
  /** Live Hardware mode with no bridge: nothing simulated may be shown as traffic. */
  isOffline: boolean;
  runScenarioAction: (actionId: string) => void;
  deployPatch: () => void;
  submitChallenge: (input: string) => void;
}

const LabContext = createContext<LabContextValue | null>(null);

function createApi(dispatch: Dispatch<LabAction>, signal: AbortSignal): ScenarioApi {
  const send = (action: LabAction) => {
    if (!signal.aborted) dispatch(action);
  };
  return {
    signal,
    schedule: (task, delayMs) => {
      if (signal.aborted) return;
      const timer = setTimeout(task, delayMs);
      signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    },
    appendLog: (frame) => send({ type: "APPEND_LOG", frame }),
    setNodeStatus: (id, status) => send({ type: "SET_NODE_STATUS", id, status }),
    setEdgeStatus: (id, status) => send({ type: "SET_EDGE_STATUS", id, status }),
    setEdgeTraffic: (id, active) => send({ type: "SET_EDGE_TRAFFIC", id, active }),
  };
}

export function LabProvider({
  children,
  initialScenario = "uart-snooping",
}: {
  children: ReactNode;
  /** The scenario the lab opens on, such as from /lab?scenario=ssh. */
  initialScenario?: ScenarioId;
}) {
  const [state, dispatch] = useReducer(reducer, initialScenario, createInitialState);

  useEffect(() => {
    dispatch({ type: "HYDRATE", ids: readCompletedScenarios(), code: readStoredCode() });
  }, []);

  useEffect(() => {
    if (state.storageHydrated) writeCompletedScenarios(state.completedScenarios);
  }, [state.storageHydrated, state.completedScenarios]);

  // Writes only after hydration, so starter code never overwrites saved code.
  useEffect(() => {
    if (!state.storageHydrated) return;
    for (const id of SCENARIO_IDS) {
      const text = id === state.activeScenarioId ? state.patchCode : state.patchDrafts[id];
      writeStoredCode(id, {
        draft: text === undefined || text === SCENARIOS[id].defaultPatchCode ? null : text,
        deployed: state.deployedCode[id] || null,
      });
    }
  }, [
    state.storageHydrated,
    state.activeScenarioId,
    state.patchCode,
    state.patchDrafts,
    state.deployedCode,
  ]);

  // One controller per run: aborting it silences that run's pending output.
  const run = useRef<AbortController | null>(null);
  const cancelRun = useCallback(() => {
    run.current?.abort();
    run.current = null;
  }, []);
  useEffect(() => cancelRun, [cancelRun, state.revision, state.mode]);

  const scenario = SCENARIOS[state.activeScenarioId];
  const deployed = state.deployedCode[state.activeScenarioId] ?? null;
  const context = useMemo<ScenarioContext>(() => {
    // Derived from the sniffer log, so it is cleared with the log on scenario load or reset.
    let capturedFrame: string | null = null;
    for (let i = state.snifferLogs.length - 1; i >= 0; i--) {
      const { direction, ascii } = state.snifferLogs[i];
      if (direction === "RX" && ascii.startsWith("CMD:UNLOCK")) {
        capturedFrame = ascii;
        break;
      }
    }
    return { isPatched: deployed !== null, deployedCode: deployed, mode: state.mode, capturedFrame };
  }, [deployed, state.mode, state.snifferLogs]);

  const runScenarioAction = useCallback(
    (actionId: string) => {
      const action = scenario.actions.find((a) => a.id === actionId);
      // Simulated output must never stand in for real hardware.
      if (!action?.run || context.mode === "hardware") return;
      cancelRun();
      const controller = new AbortController();
      run.current = controller;
      action.run(createApi(dispatch, controller.signal), context);
    },
    [scenario, context, cancelRun],
  );

  const deployPatch = useCallback(() => {
    const feedback = (tone: PatchFeedback["tone"], message: string) =>
      dispatch({ type: "SET_PATCH_FEEDBACK", feedback: { tone, message } });
    if (state.mode === "hardware") {
      return feedback("info", "Deploying to real hardware needs the bridge, which is not wired yet.");
    }
    const result = scenario.verifyPatch?.(state.patchCode);
    if (!result) return feedback("info", "Patch verification for this scenario is not implemented yet.");
    cancelRun();
    feedback(result.passed ? "success" : "failure", result.message);
    dispatch({ type: "DEPLOY", id: scenario.id, code: result.passed ? state.patchCode : null });
    dispatch({
      type: "APPEND_LOG",
      frame: createFrame(
        "SYS",
        result.passed ? "Firmware deployed: patch verified" : "Firmware deployed: still vulnerable",
        result.passed ? "secure" : "warn",
      ),
    });
    if (result.passed) dispatch({ type: "COMPLETE_SCENARIO", id: scenario.id });
  }, [scenario, state.mode, state.patchCode, cancelRun]);

  const submitChallenge = useCallback(
    (input: string) => {
      const result = scenario.challenge?.verify(input, context);
      if (!result) return;
      dispatch({
        type: "SET_CHALLENGE_FEEDBACK",
        feedback: { tone: result.passed ? "success" : "failure", message: result.message },
      });
    },
    [scenario, context],
  );

  const value = useMemo<LabContextValue>(
    () => ({
      state,
      dispatch,
      scenario,
      isOffline: state.mode === "hardware" && state.wsStatus === "disconnected",
      runScenarioAction,
      deployPatch,
      submitChallenge,
    }),
    [state, scenario, runScenarioAction, deployPatch, submitChallenge],
  );

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
}

export function useLab(): LabContextValue {
  const context = useContext(LabContext);
  if (!context) throw new Error("useLab must be used inside <LabProvider>");
  return context;
}
