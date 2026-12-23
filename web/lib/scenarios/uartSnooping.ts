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

/* ---------- Patch check ---------- */

/*
 * A static check of the sketch, not a compiler. It allows serial output only for
 * string literals and for values that went through a hash, mask or cipher.
 */

/** Library hashes a sketch may call without defining them. */
const PRIMITIVE = /^(?:hmac_?)?(?:sha_?(?:1|224|256|384|512)?|md5|hmac)(?:_?hmac)?$/i;
/** Helper names that claim to transform; the sketch must define them. */
const HELPER = /hash|hmac|sha\d|mask|redact|encrypt|cipher|xor/i;
const PRINT = /\bSerial\d?\s*\.\s*(?:print|println|printf|write)\s*(?=\()/g;
const XOR = /\^(?!\s*(?:0x0+|0b0+|0+)(?![\dxb]))/;
/** Casts, wrappers and print formats that reveal nothing by themselves. */
const NEUTRAL = new Set(
  "F String char byte int long unsigned uint8_t uint16_t uint32_t const static HEX DEC BIN OCT".split(" "),
);

const fail = (message: string): PatchResult => ({ passed: false, message });

/** Drops comments and swaps each literal for `§n§`, so its text cannot confuse parsing. */
function lex(code: string) {
  const literals: string[] = [];
  const source = code.replace(
    /\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
    (token) => (token.startsWith("/") ? " " : `§${literals.push(token.slice(1, -1)) - 1}§`),
  );
  return { source, literals };
}

/** Index just past the bracket that closes the one at `open`. */
function closing(source: string, open: number) {
  const [start, end] = source[open] === "{" ? ["{", "}"] : ["(", ")"];
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === start) depth++;
    if (source[i] === end && --depth === 0) return i + 1;
  }
  return source.length;
}

/** Every `name(args)` in `text`, outermost first. */
function calls(text: string) {
  return Array.from(text.matchAll(/\b([A-Za-z_]\w*)\s*\(/g), (match) => {
    const open = match.index + match[0].length - 1;
    const end = closing(text, open);
    return { name: match[1], start: match.index, end, args: text.slice(open + 1, end - 1) };
  });
}

/** Functions defined in the sketch, with whether each one actually transforms its input. */
function helpers(source: string, literals: string[]) {
  const found = new Map<string, boolean>();
  for (const { name, end } of calls(source)) {
    const brace = /^\s*\{/.exec(source.slice(end));
    if (!brace || /^(?:if|for|while|switch)$/.test(name)) continue;
    const open = end + brace[0].length - 1;
    const body = source.slice(open, closing(source, open));
    const works =
      XOR.test(body) ||
      /<<|>>|%|\*\s*\d|\*=/.test(body) ||
      calls(body).some((call) => PRIMITIVE.test(call.name)) ||
      // Masking: the output is built from filler characters.
      Array.from(body.matchAll(/§(\d+)§/g)).some(([, i]) => /^[*#•]+$/.test(literals[Number(i)]));
    found.set(name, works);
  }
  return found;
}

export function verifyUartPatch(code: string): PatchResult {
  const { source, literals } = lex(code);
  const defined = helpers(source, literals);
  const isTransform = (name: string) =>
    defined.has(name) ? defined.get(name) === true && (HELPER.test(name) || PRIMITIVE.test(name)) : PRIMITIVE.test(name);

  if (/#\s*define\b.*\bSerial|=\s*&?\s*Serial\d?\s*[;,)]/.test(source)) {
    return fail("Call Serial.print directly. An alias or macro for Serial hides what is sent.");
  }

  const prints = Array.from(source.matchAll(PRINT), (match) => {
    const open = match.index + match[0].length;
    return source.slice(open + 1, closing(source, open) - 1);
  });
  if (prints.length === 0) {
    return fail(
      "All serial output is gone. Deleting logs hides the symptom: keep a log line and print a hashed or masked value.",
    );
  }

  // Joined so that splitting the PIN across several prints is still caught.
  const printed = prints.join(" ");
  const text = Array.from(printed.matchAll(/§(\d+)§/g), ([, i]) => literals[Number(i)]).join("");
  if (text.includes(ADMIN_PIN) || new RegExp(`\\b${ADMIN_PIN}\\b`).test(printed)) {
    return fail(`The PIN ${ADMIN_PIN} is typed straight into your serial output. Remove the literal.`);
  }

  /** Removes transform results, leaving whatever would be sent as it is. */
  const strip = (expression: string) => {
    let rest = expression;
    for (;;) {
      const call = calls(rest).find((c) => isTransform(c.name));
      if (!call) break;
      rest = `${rest.slice(0, call.start)} §T ${rest.slice(call.end)}`;
    }
    // XOR with a non-zero key counts as a cipher.
    return rest
      .split(/[,+]/)
      .map((part) => (XOR.test(part) ? " §T " : part))
      .join(",");
  };
  const names = (expression: string) =>
    Array.from(
      expression
        .replace(/§\w*§?|sizeof\s*\([^)]*\)|\[[^\]]*\]/g, " ")
        .matchAll(/(?<![\w.])[A-Za-z_]\w*/g),
      ([name]) => name,
    ).filter((name) => !NEUTRAL.has(name));

  // A variable is safe only if everything ever stored in it was transformed.
  const transformed = new Set<string>();
  const exposed = new Set<string>();
  for (const [, name, value] of source.matchAll(
    /\b([A-Za-z_]\w*)\s*(?:\[[^\]]*\]\s*)?(?:\+=|=(?!=))\s*([^;{}]+)/g,
  )) {
    const rest = strip(value);
    if (names(rest).length > 0) exposed.add(name);
    else if (rest.includes("§T")) transformed.add(name);
  }
  // Library style: sha256(input, digest) writes the result into its last argument.
  for (const { name, args } of calls(source)) {
    const output = /,\s*([A-Za-z_]\w*)\s*$/.exec(args)?.[1];
    if (output && PRIMITIVE.test(name) && !defined.has(name)) transformed.add(output);
  }
  for (const [, target] of source.matchAll(
    /\b(?:strn?cpy|strn?cat|memcpy|sn?printf)\s*\(\s*([A-Za-z_]\w*)|\.\s*(?:toCharArray|getBytes)\s*\(\s*([A-Za-z_]\w*)/g,
  )) {
    if (target) exposed.add(target);
  }
  for (const [, name, value] of source.matchAll(/\b([A-Za-z_]\w*)\s*\.\s*concat\s*\(([^;]*)\)/g)) {
    if (names(strip(value)).length > 0) exposed.add(name);
  }

  let sendsTransform = false;
  for (const args of prints) {
    const fake = calls(args).find((c) => HELPER.test(c.name) && !isTransform(c.name));
    if (fake) {
      return fail(
        defined.has(fake.name)
          ? `${fake.name}() returns its input unchanged. Hash, XOR or mask the characters inside it.`
          : `${fake.name}() is never defined in the sketch. Write the helper, or call sha256().`,
      );
    }
    const rest = strip(args);
    if (rest.includes("§T")) sendsTransform = true;
    for (const name of names(rest)) {
      if (transformed.has(name) && !exposed.has(name)) {
        sendsTransform = true;
      } else {
        return fail(
          name === "ADMIN_PIN"
            ? "ADMIN_PIN is still printed in plain text. Hash or mask it, or leave it out."
            : `"${name}" is printed without a hash, mask or cipher. Copying the PIN or echoing input still leaks it.`,
        );
      }
    }
  }
  if (!sendsTransform) {
    return fail(
      "Only fixed text is printed now. Log something useful safely, for example a SHA-256 or masked form of the attempt.",
    );
  }

  const compares =
    /==\s*ADMIN_PIN\b|\bADMIN_PIN\s*==|(?:strcmp|memcmp)\s*\([^;]*ADMIN_PIN/.test(source) ||
    calls(source).some(
      (c) =>
        isTransform(c.name) &&
        (/^\s*[=!]=/.test(source.slice(c.end)) || /[=!]=\s*$/.test(source.slice(0, c.start))),
    ) ||
    Array.from(transformed).some((name) =>
      new RegExp(`(?:[=!]=\\s*${name}\\b|\\b${name}\\s*[=!]=|(?:strcmp|memcmp)\\s*\\([^;]*\\b${name}\\b)`).test(source),
    );
  if (!compares) return fail("The keypad no longer checks the PIN. Keep the comparison.");

  return { passed: true, message: "Patched. Only protected values leave the board." };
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
