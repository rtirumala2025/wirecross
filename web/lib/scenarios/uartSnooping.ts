import { createFrame } from "@/lib/frames";
import type {
  FrameDirection,
  FrameSeverity,
  PatchResult,
  ScenarioApi,
  ScenarioContext,
  ScenarioDefinition,
} from "@/lib/types";

export const ADMIN_PIN = "4829";
const WRONG_GUESS = "1234";
const LINE_DELAY_MS = 350;

type Line = [FrameDirection, string, FrameSeverity?];

/** Writes lines to the log one at a time, like a live serial capture. */
function stream(api: ScenarioApi, lines: Line[]) {
  lines.forEach(([direction, ascii, severity], index) => {
    api.schedule(
      () => api.appendLog(createFrame(direction, ascii, severity)),
      index * LINE_DELAY_MS,
    );
  });
}

const bootLines = (isPatched: boolean): Line[] => [
  isPatched
    ? ["TX", "[BOOT] keypad ready", "secure"]
    : ["TX", `[BOOT] admin pin = ${ADMIN_PIN}`, "alert"],
];

function sniff(api: ScenarioApi, { isPatched }: ScenarioContext) {
  stream(api, [
    ["SYS", "Logic sniffer attached to TX/RX"],
    ["RX", WRONG_GUESS],
    isPatched
      ? ["TX", "DENIED", "secure"]
      : ["TX", `[DEBUG] comparing ${WRONG_GUESS} with ${ADMIN_PIN}`, "alert"],
  ]);
}

function resetBoard(api: ScenarioApi, { isPatched }: ScenarioContext) {
  stream(api, [["SYS", "Board reset", "warn"], ...bootLines(isPatched)]);
}

/**
 * A static check of the sketch, not a compiler: no serial output may mention the
 * PIN, and the board must still compare input against it.
 */
export function verifyUartPatch(code: string): PatchResult {
  const source = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");
  const secret = new RegExp(`\\bADMIN_PIN\\b|${ADMIN_PIN}`);
  const outputs = source.matchAll(/Serial\s*\.\s*(?:print|println|printf|write)\s*\(([^;]*)\)/g);
  if (Array.from(outputs).some(([, args]) => secret.test(args))) {
    return { passed: false, message: "The PIN is still written to the serial port." };
  }
  if (!/==\s*ADMIN_PIN\b|\bADMIN_PIN\s*==|strcmp\s*\([^)]*ADMIN_PIN/.test(source)) {
    return { passed: false, message: "The keypad no longer checks the PIN. Keep the comparison." };
  }
  return { passed: true, message: "Patched. The PIN no longer leaves the board." };
}

export const uartSnoopingBehaviour = {
  actions: [
    { id: "sniff", label: "Attach Logic Sniffer", run: sniff },
    { id: "reset-board", label: "Reset Board", run: resetBoard },
  ],
  verifyPatch: verifyUartPatch,
  hardening: { nodeIds: ["uno"], edgeIds: ["uart-link"] },
  challenge: {
    label: "Recovered admin PIN",
    placeholder: "4 digits",
    verify: (input) =>
      input.trim() === ADMIN_PIN
        ? { passed: true, message: "Correct. You recovered the admin PIN." }
        : { passed: false, message: "That is not the PIN. Check what the board prints." },
  },
} satisfies Partial<ScenarioDefinition>;
