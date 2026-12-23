"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type Dispatch,
  type ReactNode,
} from "react";
import { SCENARIOS } from "@/lib/scenarios/registry";
import { readCompletedScenarios, writeCompletedScenarios } from "@/lib/storage";
import type {
  ElementRef,
  LabAction,
  LabState,
  ScenarioApi,
  ScenarioDefinition,
  ScenarioId,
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

const initialState: LabState = {
  ...scenarioSlice("uart-snooping"),
  revision: 0,
  patchDrafts: {},
  mode: "simulation",
  wsUrl: DEFAULT_WS_URL,
  wsStatus: "disconnected",
  activeTab: "brief",
  completedScenarios: [],
  storageHydrated: false,
};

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
      return {
        ...state,
        ...slice,
        patchCode: reset ? slice.patchCode : (state.patchDrafts[action.id] ?? slice.patchCode),
        patchDrafts: { ...state.patchDrafts, [state.activeScenarioId]: state.patchCode },
        // A new scenario opens on its brief; resetting the current one keeps the tab.
        activeTab: reset ? state.activeTab : "brief",
        revision: state.revision + 1,
      };
    }
    case "SET_MODE":
      return { ...state, mode: action.mode };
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
    case "COMPLETE_SCENARIO":
      return state.completedScenarios.includes(action.id)
        ? state
        : { ...state, completedScenarios: [...state.completedScenarios, action.id] };
    case "HYDRATE_COMPLETED":
      return {
        ...state,
        completedScenarios: [...new Set([...state.completedScenarios, ...action.ids])],
        storageHydrated: true,
      };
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
}

const LabContext = createContext<LabContextValue | null>(null);

export function LabProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    dispatch({ type: "HYDRATE_COMPLETED", ids: readCompletedScenarios() });
  }, []);

  useEffect(() => {
    if (state.storageHydrated) writeCompletedScenarios(state.completedScenarios);
  }, [state.storageHydrated, state.completedScenarios]);

  const value = useMemo<LabContextValue>(() => {
    const scenario = SCENARIOS[state.activeScenarioId];
    const api: ScenarioApi = {
      appendLog: (frame) => dispatch({ type: "APPEND_LOG", frame }),
      setNodeStatus: (id, status) => dispatch({ type: "SET_NODE_STATUS", id, status }),
      setEdgeStatus: (id, status) => dispatch({ type: "SET_EDGE_STATUS", id, status }),
      setEdgeTraffic: (id, active) => dispatch({ type: "SET_EDGE_TRAFFIC", id, active }),
    };

    return {
      state,
      dispatch,
      scenario,
      isOffline: state.mode === "hardware" && state.wsStatus === "disconnected",
      runScenarioAction: (actionId) =>
        scenario.actions.find((action) => action.id === actionId)?.run?.(api),
      deployPatch: () => {
        const result = scenario.verifyPatch?.(state.patchCode);
        dispatch({
          type: "SET_PATCH_FEEDBACK",
          feedback: result
            ? { tone: result.passed ? "success" : "failure", message: result.message }
            : {
                tone: "info",
                message: "Patch verification for this scenario is not implemented yet.",
              },
        });
        if (result?.passed) dispatch({ type: "COMPLETE_SCENARIO", id: scenario.id });
      },
    };
  }, [state]);

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
}

export function useLab(): LabContextValue {
  const context = useContext(LabContext);
  if (!context) throw new Error("useLab must be used inside <LabProvider>");
  return context;
}
