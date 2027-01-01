/**
 * The declarative lab format. A LabSpec is plain JSON (no functions), so new labs are
 * data. See docs/LAB_AUTHORING_GUIDE.md before adding one.
 */
import type { GateAction } from "./guards";
import type { PathProgress } from "@/lib/path/types";
import type { DetailRow, DeviceKind, FrameDirection, FrameSeverity, SecurityStatus } from "@/lib/types";

export type TrackId = "embedded" | "iot" | "firmware-rf";
export type Difficulty = "intro" | "core" | "boss";

export interface UnitDef {
  id: string;
  order: number;
  slug: string;
  title: string;
  description: string;
  track: TrackId;
}

export interface LabNodeSpec {
  id: string;
  kind: DeviceKind;
  title: string;
  role: string;
  x: number;
  y: number;
  interfaces: string[];
  details: DetailRow[];
  /** Defaults to "inspecting". */
  status?: SecurityStatus;
}

export interface LabEdgeSpec {
  id: string;
  from: string;
  to: string;
  protocol: string;
  /** Replaces `protocol` in the inspector once the wire is hardened. */
  patchedProtocol?: string;
  /** Shown on the wire. */
  label: string;
  status?: SecurityStatus;
  /** Draws the travelling packet dot. */
  active?: boolean;
  details?: DetailRow[];
}

/** One log line: direction, text and an optional severity. */
export type Line = [FrameDirection, string, FrameSeverity?];

export interface LabActionSpec {
  id: string;
  label: string;
  /** Output while the board is vulnerable. `{key}` inserts a captured value. */
  lines: Line[];
  /** Output once a patch has passed. */
  patchedLines: Line[];
  /** Keeps a value, such as a recorded frame, for a later action. */
  capture?: { key: string; value: string; patchedValue: string };
  /** Refuses to run until a value was captured. */
  needs?: { key: string; message: string };
  /** Wires that carry traffic while the action runs. */
  traffic?: string[];
}

interface RuleBase {
  id: string;
  /** The security property, phrased so PASS reads as good news. */
  label: string;
  /** Shown on FAIL. Describe what is wrong, not the line to type. */
  fail: string;
}

export type VerifierRule =
  /** `code` scope blanks string literals; `text` keeps them. Comments are always removed. */
  | (RuleBase & { kind: "require" | "forbid"; patterns: string[]; flags?: string; scope?: "code" | "text"; roots?: string[] })
  /** A secret never reaches output. `strict` also refuses any other untransformed variable. */
  | (RuleBase & { kind: "no-leak"; secrets: string[]; literals?: string[]; ports: string[]; strict?: boolean })
  /** Every active `key value` line uses an allowed value, and at least one exists. */
  /** `absentOk` when the program's default is already safe. */
  | (RuleBase & { kind: "directive"; key: string; allowed: string[]; blockKeyword?: string; absentOk?: boolean })
  /** A counter or similar value is stored and compared. */
  | (RuleBase & { kind: "fresh-value"; names: string })
  /** Every time the action can happen, a condition matching `facts` or proving `fresh` controls it. */
  /** `vacuous` passes a sketch that never performs the action at all. */
  | (RuleBase & { kind: "gate"; action: GateAction; facts?: string[]; fresh?: string; vacuous?: boolean })
  | (RuleBase & { kind: "any"; rules: VerifierRule[] });

export type PatchLanguage = "c" | "python" | "conf";

export interface PatchSpec {
  file: string;
  language: PatchLanguage;
  starter: string;
  rules: VerifierRule[];
  success: string;
}

export interface ChallengeSpec {
  label: string;
  format: "flag" | "pin";
  answer: string;
  success: string;
}

/** Mental model, observation nudge, structural pattern. */
export type CoachTiers = [string, string, string];
export type CoachTier = 0 | 1 | 2 | 3;

export interface Debrief {
  summary: string;
  realWorld: string;
  cwe: { id: string; name: string };
}

/** The listing fields of a lab, generated into `lib/curriculum/catalog.generated.ts`. */
export interface LabSummary {
  slug: string;
  unitId: string;
  order: number;
  title: string;
  shortTitle: string;
  difficulty: Difficulty;
  tags: string[];
  xp: number;
  answerHash: string;
}

export interface LabSpec {
  slug: string;
  unitId: string;
  order: number;
  title: string;
  shortTitle: string;
  /** Protocols and hardware the lab is about, for search and filters. */
  tags: string[];
  difficulty: Difficulty;
  xp: number;
  brief: {
    context: string;
    attack: string;
    defense: string;
    start: { nodeId: string; label: string };
  };
  nodes: LabNodeSpec[];
  edges: LabEdgeSpec[];
  /** What turns hardened when a patch passes. */
  hardening: { nodeIds: string[]; edgeIds: string[] };
  actions: LabActionSpec[];
  challenge: ChallengeSpec;
  patch: PatchSpec;
  coach: CoachTiers;
  debrief: Debrief;
}

export interface RuleCheck {
  id: string;
  label: string;
  passed: boolean;
  /** Empty when the check passed. */
  detail: string;
}

export interface VerifyResult {
  passed: boolean;
  checks: RuleCheck[];
  message: string;
}

/* ---------- Learner progress ---------- */

export interface LabProgress {
  status: "in_progress" | "completed";
  attempts: number;
  /** Highest coach tier revealed before completion. */
  coachTier: CoachTier;
  xpEarned: number;
  /** The last code that passed verification. */
  bestPatchCode: string | null;
  /** Editor text, or null when it is the starter code. */
  draft: string | null;
  /** Code on the simulated board, or null while it is vulnerable. */
  deployedCode: string | null;
  flagCaptured: boolean;
  completedAt: string | null;
  updatedAt: string;
}

export type SkillLevel = "beginner" | "basics" | "vet";
export type FocusTrack = TrackId | "all";
export type HardwareSetup = "browser" | "arduino" | "raspberry-pi" | "mac-mini";

export interface Profile {
  skillLevel: SkillLevel;
  focusTrack: FocusTrack;
  hardwareSetup: HardwareSetup;
}

export interface UserProgress {
  version: 2;
  /** Cognito sub this data was last synced with, so accounts never mix. */
  ownerSub: string | null;
  profile: Profile | null;
  labs: Record<string, LabProgress>;
  streakDays: number;
  /** Local calendar day, YYYY-MM-DD. */
  lastActiveOn: string | null;
  /** Drills, reviews and checks. Kept in this browser only. */
  path: PathProgress;
}
