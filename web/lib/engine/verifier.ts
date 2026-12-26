/**
 * Declarative patch verifier. This is a static check of the text, not a compiler: it
 * accepts any fix that satisfies each security property, and reports them one by one.
 */
import { forgotten, guardsOf, provesFresh, reachable } from "./guards";
import type { PatchLanguage, PatchSpec, RuleCheck, VerifierRule, VerifyResult } from "./types";

/** Longer input is refused, so the checks stay fast. */
export const MAX_CODE_CHARS = 20_000;

export interface Source {
  /** Comments removed, string literals replaced with `§n§`. */
  code: string;
  /** Comments removed, strings kept. */
  text: string;
  literals: string[];
  raw: string;
}

const TOKENS: Record<Exclude<PatchLanguage, "conf">, RegExp> = {
  c: /\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
  python: /#.*|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
};

/** Removes line breaks inside brackets. */
function joinBrackets(code: string) {
  let depth = 0;
  let out = "";
  for (let i = 0; i < code.length; i++) {
    const char = code[i];
    if (char === "(" || char === "[" || char === "{") depth++;
    else if (char === ")" || char === "]" || char === "}") depth = Math.max(0, depth - 1);
    if (char !== "\n" || depth === 0) out += char;
    else {
      while (/[ \t]/.test(code[i + 1] ?? "")) i++;
      if (!/[([{]$/.test(out) && !/^[)\]}]/.test(code.slice(i + 1, i + 2))) out += " ";
    }
  }
  return out;
}

/** Drops comments and hides literals, so their text cannot confuse parsing. */
export function lex(raw: string, language: PatchLanguage): Source {
  if (language === "conf") {
    const text = raw
      .replace(/(^|\s)#.*/g, "$1")
      .split("\n")
      .map((line) => line.trimEnd())
      .join("\n");
    return { code: text, text, literals: [], raw };
  }
  const literals: string[] = [];
  const quoted: string[] = [];
  const code = raw.replace(TOKENS[language], (token) => {
    if (token.startsWith("/") || token.startsWith("#")) return " ";
    literals.push(token.replace(/^("""|'''|"|')|("""|'''|"|')$/g, ""));
    return `§${quoted.push(token) - 1}§`;
  });
  const joined = language === "python" ? joinBrackets(code) : code;
  // `#if 0` blocks are never compiled.
  const live = language === "c" ? joined.replace(/^[ \t]*#[ \t]*if[ \t]+0\b[\s\S]*?^[ \t]*#[ \t]*(?:endif|else)\b.*/gm, " ") : joined;
  return { code: live, text: live.replace(/§(\d+)§/g, (_, i: string) => quoted[Number(i)]), literals, raw };
}

/* ---------- Secret-leak analysis ---------- */

/** Library hashes a sketch may call without defining them. */
const PRIMITIVE = /^(?:(?:hmac_?)?(?:sha_?(?:1|224|256|384|512)?|md5|hmac)(?:_?hmac)?|(?:aes_?)?(?:hmac|cmac)_?\d*)$/i;
/** Helper names that claim to transform; the sketch must define them. */
const HELPER = /hash|hmac|sha\d|mask|redact|encrypt|cipher|xor/i;
const XOR = /\^(?!\s*(?:0x0+|0b0+|0+)(?![\dxb]))/;
/** Casts, wrappers and print formats that reveal nothing by themselves. */
const NEUTRAL = new Set(
  "F String char byte int long unsigned uint8_t uint16_t uint32_t const static HEX DEC BIN OCT millis micros".split(" "),
);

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

/** Every `name(args)` in `text`, outermost first. One pass pairs the brackets. */
function calls(text: string) {
  const ends = new Map<number, number>();
  const open: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") open.push(i);
    else if (text[i] === ")" && open.length) ends.set(open.pop()!, i + 1);
  }
  return Array.from(text.matchAll(/\b([A-Za-z_]\w*)\s*\(/g), (match) => {
    const at = match.index + match[0].length - 1;
    const end = ends.get(at) ?? text.length;
    return { name: match[1], start: match.index, end, args: text.slice(at + 1, end - 1) };
  });
}

/** Whether a `return` hands back one of the parameters, or a piece of it. */
function returnsInput(body: string, parameters: string) {
  const names = parameters.split(",").flatMap((part) => /([A-Za-z_]\w*)\s*(?:\[\s*\])?\s*$/.exec(part)?.[1] ?? []);
  return Array.from(body.matchAll(/\breturn\b([^;]*);/g)).some(([, value]) =>
    identifiers(value).some((name) => names.includes(name)),
  );
}

/** Functions defined in the sketch, with whether each one actually transforms its input. */
function helpers(source: string, literals: string[]) {
  const found = new Map<string, boolean>();
  for (const { name, end, args } of calls(source)) {
    const brace = /^\s*\{/.exec(source.slice(end));
    if (!brace || /^(?:if|for|while|switch)$/.test(name)) continue;
    const open = end + brace[0].length - 1;
    const body = source.slice(open, closing(source, open));
    const works =
      XOR.test(body) ||
      /<<|>>|%|\*\s*\d|\*=/.test(body) ||
      calls(body).some((call) => PRIMITIVE.test(call.name)) ||
      // Masking: the output is built from filler characters and returns none of the input.
      (Array.from(body.matchAll(/§(\d+)§/g)).some(([, i]) => /^[*#•]+$/.test(literals[Number(i)])) &&
        !returnsInput(body, args));
    found.set(name, works);
  }
  return found;
}

const identifiers = (expression: string) =>
  Array.from(
    expression
      // Lengths reveal nothing about a secret's characters.
      .replace(/§\w*§?|(?:sizeof|strlen)\s*\([^)]*\)|\[[^\]]*\]|\b[A-Za-z_]\w*\s*\.\s*length\s*\(\s*\)/g, " ")
      .matchAll(/(?<![\w.])[A-Za-z_]\w*/g),
    ([name]) => name,
  ).filter((name) => !NEUTRAL.has(name));

const LITERAL = String.raw`(?:F\s*\(\s*)?(?:§\d+§|\d+|true|false|HIGH|LOW)(?:\s*\))?`;
/** `condition ? "OK" : "DENIED"` sends one of two fixed values, whatever it compares. */
const FIXED_TERNARY = new RegExp(`^[^?,+]+\\?\\s*${LITERAL}\\s*:\\s*${LITERAL}$`);
/** A comparison sends only yes or no. */
const YES_OR_NO = /^[\w.\s()]+(?:==|!=)[\w.\s()§]+$|^[\w.]+\.equals\w*\([\w.\s§]*\)$/;

const fixed = (expression: string) => {
  const text = expression.trim().replace(/^\((.*)\)$/, "$1");
  return FIXED_TERNARY.test(text) || YES_OR_NO.test(text) ? " §T " : expression;
};

/** Why output could carry a secret, or "" when it cannot. */
function findLeak(source: Source, rule: Extract<VerifierRule, { kind: "no-leak" }>): string {
  const { code, literals } = source;
  const defined = helpers(code, literals);
  const isTransform = (name: string) =>
    defined.has(name) ? defined.get(name) === true && (HELPER.test(name) || PRIMITIVE.test(name)) : PRIMITIVE.test(name);
  // Serial objects declared in the sketch are ports too.
  const declared = Array.from(code.matchAll(/\b(?:SoftwareSerial|HardwareSerial|AltSoftSerial)\s*&?\s+(\w+)/g), ([, n]) => n);
  const ports = [...rule.ports.map((port) => `${port}\\d?`), ...declared].join("|");

  if (new RegExp(`#\\s*define\\b.*\\b(?:${ports})\\b|=\\s*&?\\s*(?:${ports})\\s*[;,)]`).test(code)) {
    return "An alias or macro for the output port hides what is sent. Call it directly.";
  }

  // A port handed to other code can be written to from where these checks do not look.
  const tests = new RegExp(`\\b(?:if|while)\\s*\\(\\s*!?\\s*(?:${ports})\\s*\\)`, "g");
  if (new RegExp(`[(,]\\s*&?\\s*\\b(?:${ports})\\b\\s*[),]`).test(code.replace(tests, " "))) {
    return "The output port is passed to other code, which hides what is sent. Print to it directly.";
  }

  const sink = new RegExp(`\\b(?:${ports})\\s*\\.\\s*(?:print|println|printf|write|writeBytes|transfer|transfer16)\\s*(?=\\()`, "g");
  // A print inside another print's brackets is already part of the outer one.
  const prints: string[] = [];
  let covered = 0;
  for (const match of code.matchAll(sink)) {
    if (match.index < covered) continue;
    const open = match.index + match[0].length;
    covered = closing(code, open);
    prints.push(code.slice(open + 1, covered - 1));
  }

  // Joined so that splitting a secret across several prints is still caught.
  const printed = prints.join(" ");
  const text = Array.from(printed.matchAll(/§(\d+)§/g), ([, i]) => literals[Number(i)]).join("");
  if ((rule.literals ?? []).some((value) => text.includes(value) || new RegExp(`\\b${value}\\b`).test(printed))) {
    return "The secret value is typed straight into your output.";
  }

  /** Removes transform results, leaving whatever would be sent as it is. */
  const strip = (expression: string) => {
    let rest = expression.replace(/\(([^()]*\?[^()]*)\)/g, (all, inner: string) => (FIXED_TERNARY.test(inner.trim()) ? " §T " : all));
    rest = fixed(rest);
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

  const assignments = Array.from(
    code.matchAll(/\b([A-Za-z_]\w*)\s*(?:\[[^\]]*\]\s*)?(?:\+=|=(?!=))\s*([^;{}]+)/g),
    ([, name, value]) => ({ name, value }),
  ).concat(
    Array.from(code.matchAll(/\b([A-Za-z_]\w*)\s*\.\s*concat\s*\(([^;]*)\)/g), ([, name, value]) => ({ name, value })),
    Array.from(
      code.matchAll(/\b(?:str[nl]?cpy|str[nl]?cat|str[nl]?cpy_P|memcpy|memmove|sn?printf)\s*\(\s*([A-Za-z_]\w*)\s*,([^;]*)\)/g),
      ([, name, value]) => ({ name, value }),
    ),
    Array.from(
      code.matchAll(/\b([A-Za-z_]\w*)\s*\.\s*(?:toCharArray|getBytes)\s*\(\s*([A-Za-z_]\w*)/g),
      ([, value, name]) => ({ name, value }),
    ),
    Array.from(
      code.matchAll(/\b(?:String|std::string)\s+([A-Za-z_]\w*)\s*[({]([^;]*)[)}]\s*;/g),
      ([, name, value]) => ({ name, value }),
    ),
    Array.from(
      code.matchAll(/\b([A-Za-z_]\w*)\s*\[[^\]]*\]\s*=\s*\{([^{};]*)\}/g),
      ([, name, value]) => ({ name, value }),
    ),
    // `for (byte b : KEY)` hands out the key a piece at a time.
    Array.from(
      code.matchAll(/\bfor\s*\(\s*(?:const\s+)?[\w:]+\s*&?\s*\b([A-Za-z_]\w*)\s*:\s*([A-Za-z_][\w.]*)\s*\)/g),
      ([, name, value]) => ({ name, value }),
    ),
    // Whatever a read call fills is outside input.
    Array.from(code.matchAll(/\b(?:readBytes|readBytesUntil|fgets|getline)\s*\(([^;]*)\)/g), ([, args]) =>
      identifiers(args).map((name) => ({ name, value: "input" })),
    ).flat(),
  );

  // Taint: the secrets, plus anything built from them without a transform.
  const tainted = new Set(rule.secrets);
  const spells = (value: string) =>
    Array.from(value.matchAll(/§(\d+)§/g)).some(([, i]) => (rule.literals ?? []).some((l) => literals[Number(i)]?.includes(l)));
  for (const { name, value } of assignments) if (spells(value)) tainted.add(name);
  // Helpers that print: whatever they are handed can reach the port through their parameters.
  const printers = new Map<string, string[]>();
  const invocations: { name: string; args: string }[] = [];
  for (const { name, end, args } of calls(code)) {
    const brace = /^\s*\{/.exec(code.slice(end));
    if (!brace) invocations.push({ name, args });
    else if (new RegExp(sink.source).test(code.slice(end, closing(code, end + brace[0].length - 1)))) {
      printers.set(name, args.split(",").map((p) => /([A-Za-z_]\w*)\s*(?:\[\s*\])?\s*$/.exec(p)?.[1] ?? ""));
    }
  }
  for (let grew = true; grew; ) {
    grew = false;
    for (const { name, args } of invocations) {
      const parameters = printers.get(name);
      if (!parameters) continue;
      args.split(",").forEach((arg, i) => {
        const parameter = parameters[i];
        if (parameter && !tainted.has(parameter) && identifiers(strip(arg)).some((n) => tainted.has(n))) {
          tainted.add(parameter);
          grew = true;
        }
      });
    }
    for (const { name, value } of assignments) {
      if (!tainted.has(name) && identifiers(strip(value)).some((n) => tainted.has(n))) {
        tainted.add(name);
        grew = true;
      }
    }
  }

  // Strict mode: a variable is safe only if everything stored in it was transformed.
  const transformed = new Set<string>();
  const exposed = new Set<string>(tainted);
  for (const { name, value } of assignments) {
    const rest = strip(value);
    // A value built only from fixed text and numbers carries nothing from outside.
    if (identifiers(rest.replace(/§T|\b(?:true|false|HIGH|LOW|input)\b/g, (word) => (word === "input" ? word : " "))).length > 0) {
      exposed.add(name);
    } else transformed.add(name);
  }
  // Library style: sha256(input, digest) writes the result into its last argument.
  for (const { name, args } of calls(code)) {
    const output = /,\s*([A-Za-z_]\w*)\s*$/.exec(args)?.[1];
    if (output && PRIMITIVE.test(name) && !defined.has(name)) transformed.add(output);
  }

  // A printing helper that is only ever handed fixed text is safe to print from.
  for (const [name, parameters] of printers) {
    const sites = invocations.filter((call) => call.name === name);
    parameters.forEach((parameter, i) => {
      const fixedText = (call: { args: string }) => identifiers(call.args.split(",")[i] ?? "").length === 0;
      if (parameter && !tainted.has(parameter) && sites.length > 0 && sites.every(fixedText)) transformed.add(parameter);
    });
  }

  for (const args of prints) {
    const fake = calls(args).find((c) => HELPER.test(c.name) && !isTransform(c.name));
    if (fake) {
      return defined.has(fake.name)
        ? `${fake.name}() returns its input unchanged, so it protects nothing.`
        : `${fake.name}() is never defined in this file.`;
    }
    for (const name of identifiers(strip(args))) {
      if (rule.secrets.includes(name)) return `${name} is still sent in plain text.`;
      if (rule.strict ? !transformed.has(name) || exposed.has(name) : tainted.has(name)) {
        return `"${name}" is sent without protection. Copies and echoed input leak too.`;
      }
    }
  }
  return "";
}

/* ---------- Config directives ---------- */

interface Setting {
  line: number;
  key: string;
  value: string;
  conditional: boolean;
}

function parseDirectives(text: string, blockKeyword?: string): Setting[] {
  let conditional = false;
  return text.split("\n").flatMap((line, index) => {
    const match = /^([\w.-]+)(?:\s*[=:]\s*|\s+|$)(.*)$/.exec(line.trim());
    if (!match) return [];
    const key = match[1].toLowerCase();
    const value = match[2].replace(/["';]/g, "").trim().toLowerCase();
    if (blockKeyword && key === blockKeyword.toLowerCase()) {
      conditional = value !== "all";
      return [];
    }
    return [{ line: index + 1, key, value, conditional }];
  });
}

function checkDirective(source: Source, rule: Extract<VerifierRule, { kind: "directive" }>): string {
  const found = parseDirectives(source.text, rule.blockKeyword).filter((s) => s.key === rule.key.toLowerCase());
  const insecure = found.find((s) => !rule.allowed.includes(s.value));
  if (insecure) {
    const extra = found.length > 1 ? " Another line in the file does not cancel it out." : "";
    return `${rule.fail} Line ${insecure.line} still sets ${rule.key} to an unsafe value.${extra}`;
  }
  if (found.some((s) => !s.conditional)) return "";
  if (found.length === 0 && rule.absentOk) return "";
  if (found.length > 0) return `${rule.key} is only set inside a ${rule.blockKeyword} block, so most connections skip it.`;
  const commented = source.raw
    .split("\n")
    .findIndex((line) => new RegExp(`^\\s*#+\\s*${rule.key.replace(/\./g, "\\.")}\\b`, "i").test(line));
  return commented === -1
    ? `${rule.fail} ${rule.key} is missing, so the insecure default applies.`
    : `${rule.key} is commented out on line ${commented + 1}, so the default applies.`;
}

/* ---------- Freshness ---------- */

function hasFreshValue({ code }: Source, rule: Extract<VerifierRule, { kind: "fresh-value" }>): boolean {
  const pattern = new RegExp(rule.names, "i");
  const names = new Set(Array.from(code.matchAll(/\b[A-Za-z_]\w*\b/g), ([n]) => n).filter((n) => pattern.test(n)));
  const lost = forgotten(code);
  return Array.from(names).some((name) => {
    if (lost.includes(name)) return false;
    const stored = new RegExp(
      `\\b${name}\\s*(?:\\[[^\\]]*\\]\\s*)?(?:=(?!=)|\\+=|-=|\\+\\+|--)|(?:\\+\\+|--)\\s*${name}\\b`,
    ).test(code);
    const compared = new RegExp(`(?:<=?|>=?|[=!]=)\\s*${name}\\b|\\b${name}\\s*(?:<=?|>=?|[=!]=)`).test(code);
    return stored && compared;
  });
}

/* ---------- Guarded actions ---------- */

/** "" when guarded; otherwise whether there is any condition around the action at all. */
function isGated({ code }: Source, rule: Extract<VerifierRule, { kind: "gate" }>): "" | "bare" | "unread" {
  const names = rule.fresh ? new RegExp(rule.fresh, "i") : null;
  const wanted = (rule.facts ?? []).map((pattern) => new RegExp(pattern, "i"));
  const places = guardsOf(code, rule.action);
  if (places.length === 0) return rule.vacuous === true ? "" : "bare";
  const lost = forgotten(code).map((name) => new RegExp(`\\b${name}\\b`));
  const lasting = (fact: string) => !lost.some((name) => name.test(fact));
  const open = places.filter(
    ({ facts, path }) =>
      !facts.some((fact) => lasting(fact) && (wanted.some((w) => w.test(fact)) || (names !== null && provesFresh(fact, names, path)))),
  );
  if (open.length === 0) return "";
  return open.every((place) => place.facts.length > 0) ? "unread" : "bare";
}

/* ---------- Rules ---------- */

/** The failure detail, or "" when the property holds. */
function failure(source: Source, rule: VerifierRule): string {
  switch (rule.kind) {
    case "require":
    case "forbid": {
      const all = rule.scope === "text" ? source.text : source.code;
      const target = rule.roots ? reachable(all, rule.roots) : all;
      const matched = rule.patterns.some((pattern) => new RegExp(pattern, rule.flags).test(target));
      return matched === (rule.kind === "require") ? "" : rule.fail;
    }
    case "no-leak":
      return findLeak(source, rule);
    case "directive":
      return checkDirective(source, rule);
    case "fresh-value":
      return hasFreshValue(source, rule) ? "" : rule.fail;
    case "gate": {
      const state = isGated(source, rule);
      if (!state) return "";
      return state === "bare" ? rule.fail : `${rule.fail} The condition there does not guarantee it, or is written in a way this static check cannot read.`;
    }
    case "any":
      return rule.rules.some((child) => failure(source, child) === "") ? "" : rule.fail;
  }
}

export function verifyPatch(patch: PatchSpec, code: string): VerifyResult {
  if (code.length > MAX_CODE_CHARS) {
    const detail = `Keep the file under ${MAX_CODE_CHARS} characters.`;
    return { passed: false, checks: patch.rules.map((r) => ({ id: r.id, label: r.label, passed: false, detail })), message: detail };
  }
  const source = lex(code, patch.language);
  const checks: RuleCheck[] = patch.rules.map((rule) => {
    const detail = failure(source, rule);
    return { id: rule.id, label: rule.label, passed: detail === "", detail };
  });
  const failed = checks.filter((check) => !check.passed).length;
  return {
    passed: failed === 0,
    checks,
    message:
      failed === 0
        ? patch.success
        : `${failed} of ${checks.length} security ${checks.length === 1 ? "property" : "properties"} still failing.`,
  };
}
