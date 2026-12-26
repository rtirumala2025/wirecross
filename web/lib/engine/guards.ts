/**
 * Which conditions control an action in a C sketch. This is a small structural reading of
 * the code, not a compiler: it follows if / else, early returns and calls to functions in
 * the same file, and reports the comparisons that must hold when the action runs.
 *
 * A fact is a comparison with the spaces removed, such as `counter>lastCounter` or
 * `mac==cmac(cmd,counter)`, listed in both directions.
 */

type Statement =
  | { type: "simple"; text: string }
  | { type: "block"; header: string; body: Statement[] }
  | { type: "if"; condition: string; then: Statement; otherwise: Statement | null };

export interface GateAction {
  /** `digitalWrite(<pin>, value)` with a value that can be HIGH. */
  write?: string;
  /** A call to this function. */
  call?: string;
  /** An assignment into this buffer, other than a terminator. */
  store?: string;
  /** An increase of this variable. */
  increment?: string;
}

/** One place the action can happen: what must hold there, and the statements on the way. */
export interface Place {
  facts: string[];
  path: string[];
}

/** Index of the bracket closing the one at `open`, or the end of the text. */
function matching(source: string, open: number) {
  const start = source[open];
  const end = start === "(" ? ")" : start === "[" ? "]" : "}";
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === start) depth++;
    else if (source[i] === end && --depth === 0) return i;
  }
  return source.length;
}

/** Splits on `separator` outside any brackets. */
function split(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if ("([{".includes(text[i])) depth++;
    else if (")]}".includes(text[i])) depth--;
    else if (depth === 0 && text.startsWith(separator, i)) {
      parts.push(text.slice(from, i));
      from = i + separator.length;
      i = from - 1;
    }
  }
  parts.push(text.slice(from));
  return parts;
}

function parse(source: string): Statement[] {
  let at = 0;
  const space = () => {
    while (at < source.length && /\s/.test(source[at])) at++;
  };
  const word = (name: string) => source.startsWith(name, at) && !/\w/.test(source[at + name.length] ?? "");
  const parens = () => {
    space();
    if (source[at] !== "(") return "";
    const close = matching(source, at);
    const inside = source.slice(at + 1, close);
    at = close + 1;
    return inside;
  };

  function statement(depth: number): Statement {
    space();
    if (depth > 60) {
      at = source.length;
      return { type: "simple", text: "" };
    }
    if (source[at] === "{") return block("", depth);
    if (word("if")) {
      at += 2;
      const condition = parens();
      const then = statement(depth + 1);
      space();
      if (!word("else")) return { type: "if", condition, then, otherwise: null };
      at += 4;
      return { type: "if", condition, then, otherwise: statement(depth + 1) };
    }
    for (const loop of ["for", "while", "switch"]) {
      if (!word(loop)) continue;
      at += loop.length;
      const header = `${loop}(${parens()})`;
      return { type: "block", header, body: [statement(depth + 1)] };
    }
    const from = at;
    let level = 0;
    for (; at < source.length; at++) {
      const char = source[at];
      if (char === "(" || char === "[") level++;
      else if (char === ")" || char === "]") level--;
      else if (level > 0) continue;
      else if (char === ";") {
        return { type: "simple", text: source.slice(from, at++).trim() };
      } else if (char === "}") break;
      else if (char === "{") {
        // An initialiser list belongs to its statement; anything else opens a body.
        if (/=\s*$/.test(source.slice(from, at))) at = matching(source, at);
        else return block(source.slice(from, at).trim(), depth);
      }
    }
    return { type: "simple", text: source.slice(from, at).trim() };
  }

  function block(header: string, depth: number): Statement {
    at++; // the opening brace
    const body: Statement[] = [];
    for (space(); at < source.length && source[at] !== "}"; space()) body.push(statement(depth + 1));
    at++;
    return { type: "block", header, body };
  }

  const statements: Statement[] = [];
  for (space(); at < source.length; space()) {
    if (source[at] === "}") at++;
    else statements.push(statement(0));
  }
  return statements;
}

/* ---------- Conditions ---------- */

const NEGATED: Record<string, string> = { "==": "!=", "!=": "==", "<": ">=", ">=": "<", ">": "<=", "<=": ">" };
const MIRRORED: Record<string, string> = { "==": "==", "!=": "!=", "<": ">", ">": "<", "<=": ">=", ">=": "<=" };

/** Variables and one-line functions that stand for an expression. */
type Definitions = Map<string, string>;

const tidy = (term: string) => term.replace(/\s+/g, "").replace(/\bString\(([^()]*)\)/g, "$1");

function unwrap(text: string): string {
  let out = text.trim();
  while (out.startsWith("(") && matching(out, 0) === out.length - 1) out = out.slice(1, -1).trim();
  return out;
}

/** The first comparison outside brackets, ignoring shifts and `->`. */
function comparison(text: string) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if ("([".includes(text[i])) depth++;
    else if (")]".includes(text[i])) depth--;
    if (depth > 0) continue;
    const two = text.slice(i, i + 2);
    if (two === "->" || two === "<<" || two === ">>") i++;
    else if (two in NEGATED) return { left: text.slice(0, i), op: two, right: text.slice(i + 2) };
    else if (text[i] === "<" || text[i] === ">") return { left: text.slice(0, i), op: text[i], right: text.slice(i + 1) };
  }
  return null;
}

/** `a.equals(b)`, `constantTimeEquals(a, b)` and friends. */
function equality(text: string): [string, string] | null {
  const method = /^([\w.()]+?)\s*\.\s*equals\w*\s*\((.*)\)$/.exec(text);
  if (method) return [method[1], method[2]];
  const call = /^\w*(?:equals|constant_?time|secure_?compare|timing_?safe)\w*\s*\((.*)\)$/i.exec(text);
  const args = call ? split(call[1], ",") : [];
  return args.length >= 2 ? [args[0], args[1]] : null;
}

function compared(text: string): [string, string] | null {
  const call = /^(?:strn?cmp|memcmp)\s*\((.*)\)$/.exec(unwrap(text));
  const args = call ? split(call[1], ",") : [];
  return args.length >= 2 ? [args[0], args[1]] : null;
}

/** Comparisons known to hold when `condition` evaluates to `truth`. */
function facts(
  condition: string,
  truth: boolean,
  definitions: Definitions,
  depth = 0,
  expanded = new Set<string>(),
): string[] {
  const text = unwrap(condition);
  if (!text || depth > 6) return [];
  const next = (part: string, value: boolean) => facts(part, value, definitions, depth + 1, expanded);

  const either = split(text, "||");
  if (either.length > 1) return truth ? [] : either.flatMap((part) => next(part, false));
  const both = split(text, "&&");
  if (both.length > 1) return truth ? both.flatMap((part) => next(part, true)) : [];
  if (text.startsWith("!") && !text.startsWith("!=")) return next(text.slice(1), !truth);

  const pair = (left: string, op: string, right: string) => {
    const expand = (term: string) => {
      const found = definitions.get(unwrap(term));
      return found && /^(?:\w+\s*\(|\d+$|\w+\s*-\s*\w+$)/.test(found) ? [tidy(unwrap(term)), tidy(found)] : [tidy(unwrap(term))];
    };
    return expand(left).flatMap((l) =>
      expand(right).flatMap((r) => [`${l}${op}${r}`, `${r}${MIRRORED[op]}${l}`]),
    );
  };

  const found = comparison(text);
  if (found) {
    const op = truth ? found.op : NEGATED[found.op];
    // `int result = strcmp(a, b); if (result == 0)` still compares a with b.
    const strings = tidy(found.right) === "0" ? compared(definitions.get(unwrap(found.left)) ?? found.left) : null;
    return strings ? pair(strings[0], op, strings[1]) : pair(found.left, op, found.right);
  }
  const equal = equality(text);
  if (equal) return pair(equal[0], truth ? "==" : "!=", equal[1]);
  const strings = compared(text);
  if (strings) return pair(strings[0], truth ? "!=" : "==", strings[1]);

  const name = text.replace(/\s*\(.*\)$/, "");
  const meaning = unwrap(definitions.get(name) ?? "");
  const isCall = /^[\w.]+\s*\([^]*\)$/;
  // Each name is expanded once per condition, so definitions that mention each other cannot multiply.
  const key = `${name} ${truth}`;
  if (meaning && !expanded.has(key) && (comparison(meaning) || equality(meaning) || compared(meaning) || /&&|\|\|/.test(meaning))) {
    expanded.add(key);
    return next(meaning, truth);
  }
  // `bool ok = verify(x); if (ok)` asks the same question as `if (verify(x))`.
  if (meaning && isCall.test(meaning) && !expanded.has(key)) {
    expanded.add(key);
    return next(meaning, truth);
  }
  // A yes/no call is a fact of its own: `verify(image):true`.
  return isCall.test(text) ? [`${tidy(text)}:${truth}`] : [];
}

/* ---------- Walking the sketch ---------- */

const isFunction = (s: Statement): s is Extract<Statement, { type: "block" }> =>
  s.type === "block" && /\b[A-Za-z_]\w*\s*\([^]*\)\s*(?:const)?$/.test(s.header) && !/^(?:for|while|switch)\(/.test(s.header);
const nameOf = (header: string) => /\b([A-Za-z_]\w*)\s*\(/.exec(header)?.[1] ?? "";

/** Whether control always leaves the enclosing function or loop here. */
function exits(statement: Statement): boolean {
  if (statement.type === "simple") {
    return /^(?:return|continue|break)\b|^(?:halt|abort|panic|esp_restart|ESP\s*\.\s*restart)\s*\(/.test(statement.text);
  }
  if (statement.type === "block") {
    // A loop with no way out stops the program here, like a return.
    if (/^(?:while\((?:true|1)\)|for\(\s*;\s*;\s*\))$/.test(statement.header)) return !JSON.stringify(statement.body).includes("break");
    return statement.header === "" && statement.body.some(exits);
  }
  return statement.otherwise !== null && exits(statement.then) && exits(statement.otherwise);
}

/** Facts that hold at the action when it runs from one call of `digitalWrite`, or null if it cannot turn on. */
function writeFacts(value: string, definitions: Definitions): string[] | null {
  const text = unwrap(value);
  if (/^(?:LOW|0|false)$/.test(text)) return null;
  if (/^(?:HIGH|1|true)$/.test(text)) return [];
  const [condition, branches, extra] = split(text, "?");
  if (branches !== undefined && extra === undefined) {
    const [yes, no] = split(branches, ":").map((b) => unwrap(b));
    if (no === "LOW") return facts(condition, true, definitions);
    if (yes === "LOW") return facts(condition, false, definitions);
    return [];
  }
  return facts(text, true, definitions);
}

/** For every place the action can happen, the facts that guard it. Empty when the sketch is too large to follow. */
export function guardsOf(source: string, action: GateAction): Place[] {
  // `const int LED = LED_BUILTIN;` is another name for the same pin.
  // `bool ok = false; if (c) ok = true;` says the same as `bool ok = (c);`.
  let code = source.replace(
    /\bbool\s+(\w+)\s*=\s*false\s*;\s*if\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)\s*\{?\s*\1\s*=\s*true\s*;\s*\}?(?!\s*else)/g,
    (whole, name: string, condition: string) =>
      source.match(new RegExp(`\\b${name}\\s*=(?!=)`, "g"))?.length === 2 ? `bool ${name} = (${condition});` : whole,
  );
  if (action.write) {
    const alias = new RegExp(`\\bconst\\s+\\w+\\s+([A-Za-z_]\\w*)\\s*=\\s*(${action.write})\\s*;`);
    const match = alias.exec(code);
    if (match) code = code.replace(match[0], "").replace(new RegExp(`\\b${match[1]}\\b`, "g"), () => match[2]);
  }
  const program = parse(code.replace(/^[ \t]*#.*$/gm, ""));
  const functions = new Map(program.filter(isFunction).map((f) => [nameOf(f.header), f]));

  // A name stands for an expression only while it is assigned exactly once.
  const definitions: Definitions = new Map();
  const assigned = new Set<string>();
  for (const [, name, value] of code.matchAll(/\b([A-Za-z_]\w*)\s*=(?!=)\s*([^;{}]+);/g)) {
    if (assigned.has(name)) definitions.delete(name);
    else definitions.set(name, value.trim());
    assigned.add(name);
  }
  for (const [name, fn] of functions) {
    const [only] = fn.body;
    if (fn.body.length === 1 && only.type === "simple" && only.text.startsWith("return ")) {
      definitions.set(name, only.text.slice(7));
    }
  }

  const found: Place[] = [];
  let budget = 4000;

  const callees = (text: string) =>
    Array.from(text.matchAll(/\b([A-Za-z_]\w*)\s*\(/g), ([, name]) => name).filter((name) => functions.has(name));

  /** The plain statements run alongside `statements`, including those of the functions they call. */
  function ran(statements: Statement[], seen: string[]): string[] {
    return statements.flatMap((s) => {
      if (s.type !== "simple" || --budget < 0) return [];
      const inner = callees(s.text)
        .filter((name) => !seen.includes(name))
        .flatMap((name) => ran(functions.get(name)!.body, [...seen, name]));
      return [s.text, ...inner];
    });
  }

  function look(text: string, held: string[], path: string[], stack: string[]) {
    const add = (facts: string[]) => found.push({ facts, path });
    if (action.write) {
      const write = new RegExp(`\\bdigitalWrite\\s*\\(\\s*${action.write}\\s*,`).exec(text);
      if (write) {
        const open = text.indexOf("(", write.index);
        const value = split(text.slice(open + 1, matching(text, open)), ",")[1] ?? "";
        const extra = writeFacts(value, definitions);
        if (extra) add([...held, ...extra]);
      }
    }
    if (action.call && new RegExp(`\\b${action.call}\\s*\\(`).test(text)) {
      // Writing zero switches an output off, which is always safe.
      const off = action.call === "analogWrite" && !/\banalogWrite\s*\((?![^,()]*,\s*0\s*\))/.test(text);
      if (!off) add(held);
    }
    if (action.store && new RegExp(`\\b${action.store}\\s*\\[.*\\]\\s*=(?!=)(?!\\s*(?:§|0\\b))`).test(text)) {
      add(held);
    }
    if (action.increment) {
      const name = action.increment;
      if (new RegExp(`\\b${name}\\s*(?:\\+\\+|\\+=)|\\+\\+\\s*${name}\\b`).test(text)) add(held);
    }
    for (const name of callees(text)) {
      // Recursion is followed once; any depth of ordinary calls is followed fully.
      if (!stack.includes(name)) walk(functions.get(name)!.body, held, path, [...stack, name]);
    }
  }

  function walk(statements: Statement[], inherited: string[], before: string[], stack: string[]) {
    let held = inherited;
    const path = [...before, ...ran(statements, stack)];
    for (const statement of statements) {
      if (--budget < 0) return;
      if (statement.type === "simple") look(statement.text, held, path, stack);
      else if (statement.type === "block") walk(statement.body, held, path, stack);
      else {
        const yes = facts(statement.condition, true, definitions);
        const no = facts(statement.condition, false, definitions);
        look(statement.condition, held, path, stack);
        walk([statement.then], [...held, ...yes], path, stack);
        if (statement.otherwise) walk([statement.otherwise], [...held, ...no], path, stack);
        if (exits(statement.then)) held = [...held, ...no];
        if (statement.otherwise && exits(statement.otherwise)) held = [...held, ...yes];
      }
    }
  }

  /** What must hold wherever a `bool` function returns something other than false. */
  function successes(statements: Statement[], inherited: string[], out: string[][]) {
    let held = inherited;
    for (const statement of statements) {
      if (--budget < 0) return;
      if (statement.type === "simple") {
        const value = unwrap(/^return\b([^]*)$/.exec(statement.text)?.[1] ?? "false");
        if (/^(?:false|0)$/.test(value)) continue;
        out.push(/^(?:true|1)$/.test(value) ? held : [...held, ...facts(value, true, definitions)]);
      } else if (statement.type === "block") successes(statement.body, held, out);
      else {
        const yes = facts(statement.condition, true, definitions);
        const no = facts(statement.condition, false, definitions);
        successes([statement.then], [...held, ...yes], out);
        if (statement.otherwise) successes([statement.otherwise], [...held, ...no], out);
        if (exits(statement.then)) held = [...held, ...no];
        if (statement.otherwise && exits(statement.otherwise)) held = [...held, ...yes];
      }
    }
  }
  const helpers = new Map<string, Place>();
  for (const [name, fn] of functions) {
    if (!/\bbool\b[^(]*\(/.test(fn.header)) continue;
    const out: string[][] = [];
    successes(fn.body, [], out);
    if (out.length === 0) continue;
    const shared = out[0].filter((fact) => out.every((other) => other.includes(fact)));
    if (shared.length > 0) helpers.set(name, { facts: shared, path: ran(fn.body, [name]) });
  }

  // Start from functions nothing else calls; helpers are read where they are called.
  const called = new Set<string>();
  for (const [name, fn] of functions) {
    for (const other of functions.keys()) {
      if (other !== name && new RegExp(`\\b${other}\\s*\\(`).test(JSON.stringify(fn.body))) called.add(other);
    }
  }
  for (const statement of program) {
    if (isFunction(statement)) {
      const name = nameOf(statement.header);
      if (!called.has(name)) walk(statement.body, [], [], [name]);
    } else walk([statement], [], [], []);
  }
  // Fail closed: a sketch too tangled to follow proves nothing.
  if (budget < 0) return [];
  // `if (isFresh(frame))` holds whatever the helper guarantees, including what it saved.
  return found.map((place) => {
    const used = place.facts.flatMap((fact) => helpers.get(/^([\w.]+)\(.*:true$/.exec(fact)?.[1] ?? "") ?? []);
    if (used.length === 0) return place;
    return { facts: [...place.facts, ...used.flatMap((h) => h.facts)], path: [...place.path, ...used.flatMap((h) => h.path)] };
  });
}

const REMEMBERS = /fail|attempt|strike|tries|retr|wrong|last|prev|stored|expected|toggle|switched|stamp|seen/i;
const LOCAL =
  /^(?:(?:const|volatile)\s+)?(?:unsigned\s+|signed\s+)?(?:long\s+long|long|int|short|char|bool|byte|size_t|u?int\d+_t)\s+([A-Za-z_]\w*)\s*(?:=\s*(?:\d\w*|true|false))?$/;

/**
 * Names meant to remember something, declared inside a function without `static`. They
 * start over on every call, so a check against one protects nothing.
 */
export function forgotten(code: string): string[] {
  const found = new Set<string>();
  const visit = (statement: Statement, inside: boolean) => {
    if (statement.type === "simple") {
      const name = inside ? LOCAL.exec(statement.text)?.[1] : undefined;
      if (name && REMEMBERS.test(name)) found.add(name);
    } else if (statement.type === "block") {
      statement.body.forEach((s) => visit(s, inside || isFunction(statement)));
    } else {
      visit(statement.then, inside);
      if (statement.otherwise) visit(statement.otherwise, inside);
    }
  };
  parse(code.replace(/^[ \t]*#.*$/gm, "")).forEach((s) => visit(s, false));
  // A local filled from a call, such as one read from EEPROM, is loaded rather than forgotten.
  return Array.from(found).filter(
    (name) => !new RegExp(`\\b${name}\\s*=\\s*(?!millis\\b|micros\\b)[A-Za-z_][\\w.]*\\s*\\(|&\\s*${name}\\b|,\\s*${name}\\s*\\)`).test(code),
  );
}

/** The code without functions that nothing reachable from `roots` ever mentions. */
export function reachable(code: string, roots: string[]): string {
  const header = /\b([A-Za-z_]\w*)\s*\([^;{}]{0,200}\)\s*(?:const\s*)?\{/g;
  const functions: { name: string; start: number; end: number }[] = [];
  for (let match = header.exec(code); match; match = header.exec(code)) {
    if (/^(?:if|for|while|switch)$/.test(match[1])) continue;
    const end = matching(code, header.lastIndex - 1) + 1;
    functions.push({ name: match[1], start: match.index, end });
    header.lastIndex = end;
  }
  const live = new Set(functions.filter((f) => roots.includes(f.name)));
  if (live.size === 0) return code;
  for (const from of live) {
    const body = code.slice(from.start, from.end);
    for (const f of functions) if (new RegExp(`\\b${f.name}\\b`).test(body)) live.add(f);
  }
  return functions.reduceRight((out, f) => (live.has(f) ? out : out.slice(0, f.start) + out.slice(f.end)), code);
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Whether a fact proves the value is new: newer than a stored one that is then saved, or
 * equal to an expected value that changes after use. The save must be on the same path as
 * the action, so saving only on rejection does not count.
 */
export function provesFresh(fact: string, names: RegExp, path: string[]): boolean {
  const ran = path.join(";\n") + ";";
  const saves = (stored: string, value: string) =>
    new RegExp(`\\b${escaped(stored)}\\s*=\\s*${escaped(value)}\\s*;`).test(ran);
  const newer = /^([A-Za-z_][\w.]*)(?:>([A-Za-z_]\w*)|>=([A-Za-z_]\w*)\+1)$/.exec(fact);
  if (newer) {
    const value = newer[1];
    const stored = newer[2] ?? newer[3];
    return names.test(stored) && saves(stored, value);
  }
  const expected = /^([A-Za-z_][\w.]*(?:\(\))?)==([A-Za-z_]\w*)(\+1)?$/.exec(fact);
  if (!expected) return false;
  const [, value, stored, successor] = expected;
  if (!names.test(stored)) return false;
  const advances = new RegExp(`\\b${stored}\\s*(?:\\+\\+|\\+=)|\\+\\+\\s*${stored}\\b|\\b${stored}\\s*=\\s*[A-Za-z_]\\w*\\s*\\(`);
  return advances.test(ran) || (successor !== undefined && saves(stored, value));
}
