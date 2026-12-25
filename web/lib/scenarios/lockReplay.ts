import type { PatchResult, ScenarioApi, ScenarioContext, ScenarioDefinition } from "@/lib/types";
import { stream, type Line } from "./stream";
import { lex } from "./uartSnooping";

export const STATIC_FRAME = "CMD:UNLOCK;SEQ:NONE;CRC:A1F2";
const SECURE_FRAME = "CMD:UNLOCK;SEQ:0042;MAC:9C1E7A";
export const LOCK_FLAG = "FLAG{replay_static_frame}";

function sniff(api: ScenarioApi, { isPatched }: ScenarioContext) {
  api.setEdgeTraffic("tap-link", true);
  const done = stream(api, [
    ["SYS", "Logic sniffer attached to the TCP link and the actuator TX/RX"],
    isPatched ? ["RX", SECURE_FRAME, "secure"] : ["RX", STATIC_FRAME, "warn"],
  ]);
  api.schedule(() => api.setEdgeTraffic("tap-link", false), done);
}

function replay(api: ScenarioApi, { isPatched, capturedFrame }: ScenarioContext) {
  if (capturedFrame === null) {
    stream(api, [["SYS", "Nothing captured yet. Attach the logic sniffer first.", "warn"]]);
    return;
  }
  const reply: Line[] = isPatched
    ? [["RX", "REJECTED: sequence already used", "secure"]]
    : [
        ["RX", "LOCK: unlocked", "alert"],
        ["RX", LOCK_FLAG, "alert"],
      ];
  // The uart-link is hardened once the patch passes, so only animate it while unpatched.
  if (!isPatched) api.setEdgeTraffic("uart-link", true);
  const done = stream(api, [["TX", capturedFrame], ...reply]);
  if (!isPatched) api.schedule(() => api.setEdgeTraffic("uart-link", false), done);
}

/* ---------- Patch check ---------- */

/*
 * A static check of the sketch, not a compiler. It rejects the static unlock frame,
 * and requires a replay guard: a sequence or nonce that is stored and compared, or a MAC check.
 */

const fail = (message: string): PatchResult => ({ passed: false, message });

/** Identifiers that suggest a freshness value: a counter, nonce or challenge. */
const FRESHNESS_NAME = /seq|nonce|counter|challenge/i;
/** Calls that verify a message authentication code over the frame. */
const MAC_CALL = /\b(?:hmac\w*|sha\d*\w*|md5\w*|verify\w*mac\w*|check_?mac)\s*\(([^;]*)/gi;

export function verifyReplayPatch(code: string): PatchResult {
  const { source, literals } = lex(code);
  // Same source with the literal text restored, for checks that need the frame string.
  const withText = source.replace(/§(\d+)§/g, (_, i: string) => `"${literals[Number(i)]}"`);

  if (!/digitalWrite\s*\(\s*LED_BUILTIN\s*,\s*HIGH\s*\)/.test(source)) {
    return fail("The unlock output is gone. Keep the unlock path and gate it on a fresh frame.");
  }

  const staticIdentifier =
    /[=!]=\s*UNLOCK_FRAME\b|\bUNLOCK_FRAME\s*[=!]=|\bUNLOCK_FRAME\s*\.\s*equals\s*\(|\b(?:strcmp|memcmp|equals)\s*\([^;]*\bUNLOCK_FRAME\b/.test(
      source,
    );
  const staticLiteral =
    /(?:[=!]=\s*|\b(?:strcmp|memcmp|equals)\s*\([^;]*)"[^"\n]*CMD:UNLOCK;SEQ:NONE|"[^"\n]*CMD:UNLOCK;SEQ:NONE[^"\n]*"\s*[=!]=/.test(
      withText,
    );
  if (staticIdentifier || staticLiteral) {
    return fail(
      "The lock still accepts the static frame CMD:UNLOCK;SEQ:NONE;CRC:A1F2. Stop comparing against it.",
    );
  }

  // A freshness value counts only if it is stored and also compared, so the lock can reject reuse.
  const names = new Set(
    Array.from(source.matchAll(/\b[A-Za-z_]\w*\b/g), ([name]) => name).filter((name) =>
      FRESHNESS_NAME.test(name),
    ),
  );
  const storedAndCompared = Array.from(names).some((name) => {
    const stored = new RegExp(
      `\\b${name}\\s*(?:\\[[^\\]]*\\]\\s*)?(?:=(?!=)|\\+=|-=|\\+\\+|--)|(?:\\+\\+|--)\\s*${name}\\b`,
    ).test(source);
    const compared = new RegExp(
      `(?:<=?|>=?|[=!]=)\\s*${name}\\b|\\b${name}\\s*(?:<=?|>=?|[=!]=)`,
    ).test(source);
    return stored && compared;
  });
  // A MAC check counts only when it is given an input, such as the received frame.
  const macChecked = Array.from(source.matchAll(MAC_CALL)).some(([, args]) =>
    /[A-Za-z_]\w*/.test(args.replace(/§\d+§/g, "")),
  );
  if (!storedAndCompared && !macChecked) {
    return fail(
      "No replay guard. Track a sequence number or nonce, reject values not greater than the last accepted one, and store the new value.",
    );
  }

  return { passed: true, message: "Patched. Each unlock frame is accepted once." };
}

export const lockReplayBehaviour = {
  actions: [
    { id: "sniff", label: "Attach Logic Sniffer", run: sniff },
    { id: "replay", label: "Replay Captured Frame", run: replay },
  ],
  verifyPatch: verifyReplayPatch,
  hardening: { nodeIds: ["uno"], edgeIds: ["uart-link"] },
  challenge: {
    label: "Recovered flag",
    placeholder: "FLAG{...}",
    verify: (input) =>
      input.trim() === LOCK_FLAG
        ? { passed: true, message: "Correct. A static frame is a replayable frame." }
        : { passed: false, message: "Not the flag. Replay the captured frame on the Replay action." },
  },
} satisfies Partial<ScenarioDefinition>;
