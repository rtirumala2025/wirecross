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
}

const MAX_CALL_DEPTH = 3;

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

const tidy = (term: string) => term.replace(/\s+/g, "");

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
function facts(condition: string, truth: boolean, definitions: Definitions, depth = 0): string[] {
  const text = unwrap(condition);
  if (!text || depth > 6) return [];
  const next = (part: string, value: boolean) => facts(part, value, definitions, depth + 1);

  const either = split(text, "||");
  if (either.length > 1) return truth ? [] : either.flatMap((part) => next(part, false));
  const both = split(text, "&&");
  if (both.length > 1) return truth ? both.flatMap((part) => next(part, true)) : [];
  if (text.startsWith("!") && !text.startsWith("!=")) return next(text.slice(1), !truth);

  const pair = (left: string, op: string, right: string) => {
    const expand = (term: string) => {
      const found = definitions.get(unwrap(term));
      return found && /^\w+\s*\(/.test(found) ? [tidy(unwrap(term)), tidy(found)] : [tidy(unwrap(term))];
    };
    return expand(left).flatMap((l) =>
      expand(right).flatMap((r) => [`${l}${op}${r}`, `${r}${MIRRORED[op]}${l}`]),
    );
  };

  const found = comparison(text);
  if (found) {
    const op = truth ? found.op : NEGATED[found.op];
    const strings = tidy(found.right) === "0" ? compared(found.left) : null;
    return strings ? pair(strings[0], op, strings[1]) : pair(found.left, op, found.right);
  }
  const equal = equality(text);
  if (equal) return pair(equal[0], truth ? "==" : "!=", equal[1]);
  const strings = compared(text);
  if (strings) return pair(strings[0], truth ? "!=" : "==", strings[1]);

  const meaning = definitions.get(text.replace(/\s*\(.*\)$/, ""));
  if (meaning && (comparison(meaning) || equality(meaning) || compared(meaning) || /&&|\|\|/.test(meaning))) {
    return next(meaning, truth);
  }
  return [];
}

/* ---------- Walking the sketch ---------- */

const isFunction = (s: Statement): s is Extract<Statement, { type: "block" }> =>
  s.type === "block" && /\b[A-Za-z_]\w*\s*\([^]*\)\s*(?:const)?$/.test(s.header) && !/^(?:for|while|switch)\(/.test(s.header);
const nameOf = (header: string) => /\b([A-Za-z_]\w*)\s*\(/.exec(header)?.[1] ?? "";

/** Whether control always leaves the enclosing function or loop here. */
function exits(statement: Statement): boolean {
  if (statement.type === "simple") return /^(?:return|continue|break)\b/.test(statement.text);
  if (statement.type === "block") return statement.header === "" && statement.body.some(exits);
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

/** For every place the action can happen, the facts that guard it. */
export function guardsOf(code: string, action: GateAction): string[][] {
  const program = parse(code.replace(/^[ \t]*#.*$/gm, ""));
  const functions = new Map(program.filter(isFunction).map((f) => [nameOf(f.header), f]));

  const definitions: Definitions = new Map();
  for (const [, name, value] of code.matchAll(/\b([A-Za-z_]\w*)\s*=(?!=)\s*([^;{}]+);/g)) definitions.set(name, value.trim());
  for (const [name, fn] of functions) {
    const [only] = fn.body;
    if (fn.body.length === 1 && only.type === "simple" && only.text.startsWith("return ")) {
      definitions.set(name, only.text.slice(7));
    }
  }

  const found: string[][] = [];
  let budget = 4000;

  function look(text: string, held: string[], depth: number) {
    if (action.write) {
      const write = new RegExp(`\\bdigitalWrite\\s*\\(\\s*${action.write}\\s*,`).exec(text);
      if (write) {
        const open = text.indexOf("(", write.index);
        const value = split(text.slice(open + 1, matching(text, open)), ",")[1] ?? "";
        const extra = writeFacts(value, definitions);
        if (extra) found.push([...held, ...extra]);
      }
    }
    if (action.call && new RegExp(`\\b${action.call}\\s*\\(`).test(text)) found.push(held);
    if (action.store && new RegExp(`\\b${action.store}\\s*\\[.*\\]\\s*=(?!=)(?!\\s*(?:§|0\\b))`).test(text)) {
      found.push(held);
    }
    if (depth >= MAX_CALL_DEPTH) return;
    for (const [, name] of text.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) {
      const callee = functions.get(name);
      if (callee) walk(callee.body, held, depth + 1);
    }
  }

  function walk(statements: Statement[], inherited: string[], depth: number) {
    let held = inherited;
    for (const statement of statements) {
      if (--budget < 0) return;
      if (statement.type === "simple") look(statement.text, held, depth);
      else if (statement.type === "block") walk(statement.body, held, depth);
      else {
        const yes = facts(statement.condition, true, definitions);
        const no = facts(statement.condition, false, definitions);
        look(statement.condition, held, depth);
        walk([statement.then], [...held, ...yes], depth);
        if (statement.otherwise) walk([statement.otherwise], [...held, ...no], depth);
        if (exits(statement.then)) held = [...held, ...no];
        if (statement.otherwise && exits(statement.otherwise)) held = [...held, ...yes];
      }
    }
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
      if (!called.has(nameOf(statement.header))) walk(statement.body, [], 0);
    } else walk([statement], [], 0);
  }
  return found;
}

/**
 * Whether a fact proves the value is new: newer than a stored one that is then saved, or
 * equal to an expected value that changes after use.
 */
export function provesFresh(fact: string, names: RegExp, code: string): boolean {
  const newer = /^([A-Za-z_][\w.]*)>([A-Za-z_]\w*)$/.exec(fact);
  if (newer) {
    const [, value, stored] = newer;
    return names.test(stored) && new RegExp(`\\b${stored}\\s*=\\s*${value.replace(/\./g, "\\.")}\\b`).test(code);
  }
  const expected = /^([A-Za-z_][\w.]*(?:\(\))?)==([A-Za-z_]\w*)(\+1)?$/.exec(fact);
  if (!expected) return false;
  const [, value, stored, successor] = expected;
  if (!names.test(stored)) return false;
  const advances = new RegExp(`\\b${stored}\\s*(?:\\+\\+|\\+=)|\\+\\+\\s*${stored}\\b|\\b${stored}\\s*=\\s*[A-Za-z_]\\w*\\s*\\(`);
  return advances.test(code) || (successor !== undefined && new RegExp(`\\b${stored}\\s*=\\s*${value}\\b`).test(code));
}
