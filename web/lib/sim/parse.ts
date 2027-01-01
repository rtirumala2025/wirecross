/**
 * Reads the part of Arduino C++ that beginners write into a syntax tree. It covers numbers,
 * `String`, arrays, pointers into arrays, functions and every statement; not classes or templates.
 * Code is never turned into JavaScript, so a shared sketch cannot touch the page.
 */

/** A problem in the sketch, with the line to look at. */
export class SketchError extends Error {
  readonly line: number;
  constructor(message: string, line: number) {
    super(message);
    this.line = line;
  }
}

export type NumType = "bool" | "char" | "byte" | "int" | "uint" | "long" | "ulong" | "float";
export type BaseType = NumType | "String" | "void";

export interface TypeRef {
  base: BaseType;
  pointer: boolean;
  /** Passed as `String &name`. */
  reference: boolean;
  constant: boolean;
}

export type Expr = { line: number } & (
  | { k: "num"; type: NumType; value: number }
  | { k: "text"; value: string }
  | { k: "name"; name: string }
  | { k: "unary"; op: string; arg: Expr }
  | { k: "step"; op: "++" | "--"; prefix: boolean; arg: Expr }
  | { k: "binary"; op: string; left: Expr; right: Expr }
  | { k: "assign"; op: string; target: Expr; value: Expr }
  | { k: "cond"; test: Expr; then: Expr; otherwise: Expr }
  | { k: "index"; of: Expr; at: Expr }
  | { k: "call"; name: string; args: Expr[] }
  | { k: "method"; of: Expr; name: string; args: Expr[] }
  | { k: "cast"; type: TypeRef; arg: Expr }
  | { k: "sizeof"; arg: Expr | TypeRef }
  | { k: "list"; items: Expr[] }
);

export interface Declarator {
  name: string;
  type: TypeRef;
  /** One entry per `[]`; null when the size comes from the initialiser. */
  dims: (Expr | null)[];
  init: Expr | null;
  isStatic: boolean;
  line: number;
}

export type Stmt = { line: number } & (
  | { k: "expr"; expr: Expr }
  | { k: "declare"; items: Declarator[] }
  | { k: "if"; test: Expr; then: Stmt; otherwise: Stmt | null }
  | { k: "while"; test: Expr; body: Stmt; first: boolean }
  | { k: "for"; init: Stmt | null; test: Expr | null; step: Expr | null; body: Stmt }
  | { k: "switch"; on: Expr; cases: { test: Expr | null; body: Stmt[] }[] }
  | { k: "return"; value: Expr | null }
  | { k: "break" }
  | { k: "continue" }
  | { k: "block"; body: Stmt[] }
);

export interface Param {
  name: string;
  type: TypeRef;
}

export interface Func {
  name: string;
  returns: TypeRef;
  params: Param[];
  body: Stmt[];
  line: number;
}

export interface Program {
  globals: Declarator[];
  functions: Map<string, Func>;
}

/* ---------- Tokens ---------- */

interface Token {
  kind: "name" | "num" | "text" | "char" | "op" | "end";
  text: string;
  line: number;
}

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", "0": "\0", "\\": "\\", "'": "'", '"': '"', a: "\x07", b: "\b" };
const OPERATORS = /^(?:<<=|>>=|\+\+|--|->|&&|\|\||<<|>>|<=|>=|==|!=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|::|[-+*/%=<>!&|^~?:;,.(){}[\]])/;

function unescape(body: string, line: number): string {
  return body.replace(/\\(x[0-9a-fA-F]{1,2}|[0-7]{1,3}|.)/g, (_, code: string) => {
    if (/^x[0-9a-fA-F]/.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (/^[0-7]+$/.test(code)) return String.fromCharCode(parseInt(code, 8) & 255);
    if (!(code in ESCAPES)) throw new SketchError(`\\${code} is not a character code C knows.`, line);
    return ESCAPES[code];
  });
}

function tokenize(source: string): Token[] {
  const macros = new Map<string, Token[]>();

  function scan(text: string, firstLine: number): Token[] {
    const tokens: Token[] = [];
    let line = firstLine;
    let at = 0;
    while (at < text.length) {
      const rest = text.slice(at, at + 400);
      const char = text[at];
      if (char === "\n") {
        line++;
        at++;
        continue;
      }
      if (/\s/.test(char)) {
        at++;
        continue;
      }
      if (rest.startsWith("//")) {
        const end = text.indexOf("\n", at);
        at = end < 0 ? text.length : end;
        continue;
      }
      if (rest.startsWith("/*")) {
        const end = text.indexOf("*/", at + 2);
        if (end < 0) throw new SketchError("This comment is never closed with */.", line);
        line += text.slice(at, end).split("\n").length - 1;
        at = end + 2;
        continue;
      }
      if (char === "#") {
        const end = text.indexOf("\n", at);
        const directive = text.slice(at, end < 0 ? text.length : end);
        at = end < 0 ? text.length : end;
        const define = /^#\s*define\s+(\w+)(\()?\s*(.*)$/.exec(directive.replace(/\/\/.*$/, ""));
        if (define?.[2]) throw new SketchError("Macros with arguments are not supported here. Write a function instead.", line);
        if (define) macros.set(define[1], scan(define[3], line));
        else if (!/^#\s*(include|pragma)\b/.test(directive)) throw new SketchError(`${directive.split(/\s/)[0]} is not supported here.`, line);
        continue;
      }
      const name = /^[A-Za-z_]\w*/.exec(rest);
      if (name) {
        const macro = macros.get(name[0]);
        if (macro) tokens.push(...macro.map((token) => ({ ...token, line })));
        else tokens.push({ kind: "name", text: name[0], line });
        at += name[0].length;
        continue;
      }
      const number = /^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)[uUlLfF]*/.exec(rest);
      if (number) {
        tokens.push({ kind: "num", text: number[0], line });
        at += number[0].length;
        continue;
      }
      if (char === '"' || char === "'") {
        let end = at + 1;
        while (end < text.length && text[end] !== char && text[end] !== "\n") end += text[end] === "\\" ? 2 : 1;
        if (text[end] !== char) throw new SketchError(`This ${char === '"' ? "text" : "character"} is missing its closing ${char}.`, line);
        const value = unescape(text.slice(at + 1, end), line);
        if (char === "'" && value.length !== 1) throw new SketchError("Single quotes hold exactly one character. Use double quotes for text.", line);
        tokens.push({ kind: char === '"' ? "text" : "char", text: value, line });
        at = end + 1;
        continue;
      }
      const op = OPERATORS.exec(rest);
      if (!op) throw new SketchError(`Unexpected character ${char}`, line);
      tokens.push({ kind: "op", text: op[0], line });
      at += op[0].length;
    }
    return tokens;
  }

  const tokens = scan(source, 1);
  tokens.push({ kind: "end", text: "", line: source.split("\n").length });
  return tokens;
}

/* ---------- Parser ---------- */

const TYPES: Record<string, BaseType> = {
  void: "void",
  bool: "bool",
  boolean: "bool",
  char: "char",
  int8_t: "char",
  byte: "byte",
  uint8_t: "byte",
  int: "int",
  short: "int",
  int16_t: "int",
  word: "uint",
  uint16_t: "uint",
  size_t: "uint",
  long: "long",
  int32_t: "long",
  uint32_t: "ulong",
  float: "float",
  double: "float",
  String: "String",
};
const UNSIGNED: Partial<Record<BaseType, BaseType>> = { int: "uint", long: "ulong", char: "byte" };
const QUALIFIERS = new Set(["const", "static", "volatile", "unsigned", "signed", "constexpr", "PROGMEM"]);
const UNSUPPORTED = new Set(["class", "struct", "template", "namespace", "typedef", "union", "new", "delete", "goto", "using", "try", "throw"]);

const LEVELS = [["||"], ["&&"], ["|"], ["^"], ["&"], ["==", "!="], ["<", ">", "<=", ">="], ["<<", ">>"], ["+", "-"], ["*", "/", "%"]];
const ASSIGN = new Set(["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>="]);
const MAX_DEPTH = 200;

export function parseSketch(source: string): Program {
  const tokens = tokenize(source);
  let at = 0;
  let depth = 0;
  const enums = new Set<string>();
  const globals: Declarator[] = [];
  const functions = new Map<string, Func>();

  const peek = (ahead = 0) => tokens[Math.min(at + ahead, tokens.length - 1)];
  const isOp = (text: string, ahead = 0) => peek(ahead).kind === "op" && peek(ahead).text === text;
  const isWord = (text: string) => peek().kind === "name" && peek().text === text;
  const shown = (token: Token) => (token.kind === "end" ? "the end of the sketch" : token.text);
  const accept = (text: string) => (isOp(text) ? (at++, true) : false);

  function expect(text: string) {
    if (accept(text)) return;
    // A forgotten semicolon is noticed on the next line but belongs to the one before.
    const line = at > 0 ? tokens[at - 1].line : peek().line;
    throw new SketchError(`Expected ${text} before ${shown(peek())}.`, text === ";" || text === ")" ? line : peek().line);
  }

  function nested<T>(read: () => T): T {
    if (++depth > MAX_DEPTH) throw new SketchError("This is nested too deeply.", peek().line);
    try {
      return read();
    } finally {
      depth--;
    }
  }

  const startsType = (ahead = 0) => {
    const token = peek(ahead);
    return token.kind === "name" && (Object.hasOwn(TYPES, token.text) || QUALIFIERS.has(token.text) || enums.has(token.text));
  };

  function typeRef(): { type: TypeRef; isStatic: boolean } {
    let base: BaseType | null = null;
    let unsigned = false;
    let constant = false;
    let isStatic = false;
    const from = peek();
    for (; startsType(); at++) {
      const { text } = peek();
      if (text === "unsigned") unsigned = true;
      else if (text === "const" || text === "constexpr") constant = true;
      else if (text === "static") isStatic = true;
      else if (enums.has(text)) base = "int";
      else if (Object.hasOwn(TYPES, text)) {
        // `long long` and `unsigned long int` read as one type.
        if (base === null || (base === "long" && (text === "int" || text === "long"))) base = base ?? TYPES[text];
        else break;
      }
    }
    if (base === null && !unsigned && from.text !== "signed") throw new SketchError("A type such as int is missing here.", from.line);
    base ??= "int";
    if (unsigned) base = UNSIGNED[base] ?? base;
    return { type: { base, pointer: false, reference: false, constant }, isStatic };
  }

  function pointerTo(type: TypeRef): TypeRef {
    if (accept("*")) {
      while (isWord("const")) at++;
      if (isOp("*")) throw new SketchError("Pointers to pointers are not supported here.", peek().line);
      return { ...type, pointer: true };
    }
    if (accept("&")) return { ...type, reference: true };
    return type;
  }

  function identifier(): Token {
    const token = peek();
    if (token.kind !== "name") throw new SketchError(`Expected a name before ${shown(token)}.`, token.line);
    at++;
    return token;
  }

  function initializer(): Expr {
    const { line } = peek();
    if (!accept("{")) return assignment();
    const items: Expr[] = [];
    while (!isOp("}")) {
      items.push(nested(initializer));
      if (!accept(",")) break;
    }
    expect("}");
    return { k: "list", items, line };
  }

  function declarators(base: TypeRef, isStatic: boolean, first?: { name: Token; type: TypeRef }): Declarator[] {
    const items: Declarator[] = [];
    for (;;) {
      const type = first ? first.type : pointerTo(base);
      const name = first ? first.name : identifier();
      first = undefined;
      const dims: (Expr | null)[] = [];
      while (accept("[")) {
        dims.push(isOp("]") ? null : expression());
        expect("]");
      }
      while (isWord("PROGMEM")) at++;
      let init: Expr | null = null;
      if (accept("=")) init = initializer();
      else if (isOp("{")) init = initializer();
      else if (isOp("(")) {
        // `String name("text");`
        at++;
        init = expression();
        expect(")");
      }
      items.push({ name: name.text, type, dims, init, isStatic, line: name.line });
      if (!accept(",")) break;
    }
    expect(";");
    return items;
  }

  /* Expressions, loosest first. */

  const expression = (): Expr => nested(assignment);

  function assignment(): Expr {
    const left = conditional();
    const { text, line, kind } = peek();
    if (kind !== "op" || !ASSIGN.has(text)) return left;
    at++;
    return { k: "assign", op: text.slice(0, -1), target: left, value: nested(assignment), line };
  }

  function conditional(): Expr {
    const test = binary(0);
    const { line } = peek();
    if (!accept("?")) return test;
    const then = expression();
    expect(":");
    return { k: "cond", test, then, otherwise: nested(assignment), line };
  }

  function binary(level: number): Expr {
    if (level === LEVELS.length) return unary();
    let left = binary(level + 1);
    while (peek().kind === "op" && LEVELS[level].includes(peek().text)) {
      const { text, line } = peek();
      at++;
      left = { k: "binary", op: text, left, right: binary(level + 1), line };
    }
    return left;
  }

  function unary(): Expr {
    const { line, text, kind } = peek();
    if (kind === "op" && ["!", "~", "-", "+", "*", "&"].includes(text)) {
      at++;
      return { k: "unary", op: text, arg: nested(unary), line };
    }
    if (kind === "op" && (text === "++" || text === "--")) {
      at++;
      return { k: "step", op: text, prefix: true, arg: nested(unary), line };
    }
    if (kind === "name" && text === "sizeof") {
      at++;
      const parens = accept("(");
      const arg = parens && startsType() ? pointerTo(typeRef().type) : nested(unary);
      if (parens) expect(")");
      return { k: "sizeof", arg, line };
    }
    if (isOp("(") && startsType(1)) {
      at++;
      const type = pointerTo(typeRef().type);
      expect(")");
      return { k: "cast", type, arg: nested(unary), line };
    }
    return postfix();
  }

  function argumentsOf(): Expr[] {
    expect("(");
    const args: Expr[] = [];
    while (!isOp(")")) {
      args.push(expression());
      if (!accept(",")) break;
    }
    expect(")");
    return args;
  }

  function postfix(): Expr {
    let value = primary();
    for (;;) {
      const { line } = peek();
      if (accept("[")) {
        const index = expression();
        expect("]");
        value = { k: "index", of: value, at: index, line };
      } else if (accept(".")) {
        const name = identifier().text;
        value = { k: "method", of: value, name, args: argumentsOf(), line };
      } else if (isOp("++") || isOp("--")) {
        value = { k: "step", op: peek().text as "++" | "--", prefix: false, arg: value, line };
        at++;
      } else if (isOp("->") || isOp("::")) {
        throw new SketchError(`${peek().text} is not supported here.`, line);
      } else return value;
    }
  }

  function numberLiteral(token: Token): Expr {
    const suffix = /[uUlLfF]*$/.exec(/^0[xX]/.test(token.text) ? token.text.replace(/[fF]/g, "0") : token.text)![0].toLowerCase();
    const digits = token.text.slice(0, token.text.length - suffix.length);
    if (!/^0[xXbB]/.test(digits) && (/[.eE]/.test(digits) || suffix.includes("f"))) return { k: "num", type: "float", value: Math.fround(Number(digits)), line: token.line };
    const octal = /^0\d+$/.test(digits);
    const value = octal ? parseInt(digits, 8) : Number(digits);
    if (!Number.isFinite(value) || value > 0xffffffff) throw new SketchError(`${token.text} is too big for this board.`, token.line);
    const based = octal || /^0[xXbB]/.test(digits);
    const big = suffix.includes("l") || value > (based ? 0xffff : 0x7fff);
    const unsigned = suffix.includes("u") || value > 0x7fffffff || (based && !big && value > 0x7fff);
    return { k: "num", type: big ? (unsigned ? "ulong" : "long") : unsigned ? "uint" : "int", value, line: token.line };
  }

  function primary(): Expr {
    const token = peek();
    const { line, text } = token;
    if (accept("(")) {
      const inner = expression();
      expect(")");
      return inner;
    }
    at++;
    if (token.kind === "num") return numberLiteral(token);
    if (token.kind === "char") return { k: "num", type: "char", value: (text.charCodeAt(0) << 24) >> 24, line };
    if (token.kind === "text") {
      let value = text;
      while (peek().kind === "text") value += tokens[at++].text;
      return { k: "text", value, line };
    }
    if (token.kind === "name") {
      if (UNSUPPORTED.has(text)) throw new SketchError(`${text} is not supported here.`, line);
      if (text === "true" || text === "false") return { k: "num", type: "bool", value: text === "true" ? 1 : 0, line };
      if (Object.hasOwn(TYPES, text) || QUALIFIERS.has(text)) {
        // `int(x)` and `String(x)`.
        at--;
        const { type } = typeRef();
        const args = argumentsOf();
        if (type.base === "String") return { k: "call", name: "String", args, line };
        if (args.length !== 1) throw new SketchError(`${text}() converts exactly one value.`, line);
        return { k: "cast", type, arg: args[0], line };
      }
      if (isOp("(")) return { k: "call", name: text, args: argumentsOf(), line };
      return { k: "name", name: text, line };
    }
    at--;
    throw new SketchError(`Unexpected ${shown(token)}.`, line);
  }

  /* Statements. */

  function block(): Stmt[] {
    const { line } = peek();
    expect("{");
    const body: Stmt[] = [];
    while (!isOp("}")) {
      if (peek().kind === "end") throw new SketchError("This { is never closed with }.", line);
      body.push(statement());
    }
    at++;
    return body;
  }

  const condition = (): Expr => {
    expect("(");
    const test = expression();
    expect(")");
    return test;
  };

  const statement = (): Stmt => nested(readStatement);

  function readStatement(): Stmt {
    const { line, text, kind } = peek();
    if (isOp("{")) return { k: "block", body: block(), line };
    if (accept(";")) return { k: "block", body: [], line };
    if (kind === "name") {
      if (text === "if") {
        at++;
        const test = condition();
        const then = statement();
        const otherwise = isWord("else") ? (at++, statement()) : null;
        return { k: "if", test, then, otherwise, line };
      }
      if (text === "while") {
        at++;
        return { k: "while", test: condition(), body: statement(), first: false, line };
      }
      if (text === "do") {
        at++;
        const body = statement();
        if (!isWord("while")) throw new SketchError("A do block needs while (…) after it.", peek().line);
        at++;
        const test = condition();
        expect(";");
        return { k: "while", test, body, first: true, line };
      }
      if (text === "for") {
        at++;
        expect("(");
        const init = isOp(";") ? (at++, null) : startsType() ? declaration() : expressionStatement();
        const test = isOp(";") ? null : expression();
        expect(";");
        let step: Expr | null = null;
        if (!isOp(")")) {
          step = expression();
          // `i++, j--`
          while (accept(",")) step = { k: "binary", op: ",", left: step, right: expression(), line };
        }
        expect(")");
        return { k: "for", init, test, step, body: statement(), line };
      }
      if (text === "switch") {
        at++;
        const on = condition();
        expect("{");
        const cases: { test: Expr | null; body: Stmt[] }[] = [];
        while (!accept("}")) {
          if (isWord("case")) {
            at++;
            const test = conditional();
            expect(":");
            cases.push({ test, body: [] });
          } else if (isWord("default")) {
            at++;
            expect(":");
            cases.push({ test: null, body: [] });
          } else {
            if (!cases.length) throw new SketchError("A switch starts with case or default.", peek().line);
            cases[cases.length - 1].body.push(statement());
          }
        }
        return { k: "switch", on, cases, line };
      }
      if (text === "return") {
        at++;
        const value = isOp(";") ? null : expression();
        expect(";");
        return { k: "return", value, line };
      }
      if (text === "break" || text === "continue") {
        at++;
        expect(";");
        return { k: text, line };
      }
      if (text === "else") throw new SketchError("This else has no if before it.", line);
      if (startsType() && !isOp("(", 1)) return declaration();
    }
    return expressionStatement();
  }

  function declaration(): Stmt {
    const { line } = peek();
    const { type, isStatic } = typeRef();
    return { k: "declare", items: declarators(type, isStatic), line };
  }

  function expressionStatement(): Stmt {
    const { line } = peek();
    const expr = expression();
    expect(";");
    return { k: "expr", expr, line };
  }

  function parameters(): Param[] {
    expect("(");
    const params: Param[] = [];
    while (!isOp(")")) {
      if (isWord("void") && isOp(")", 1)) {
        at++;
        break;
      }
      let type = pointerTo(typeRef().type);
      const name = peek().kind === "name" ? identifier().text : "";
      while (accept("[")) {
        if (!isOp("]")) expression();
        expect("]");
        type = { ...type, pointer: true };
      }
      params.push({ name, type });
      if (!accept(",")) break;
    }
    expect(")");
    return params;
  }

  function enumeration() {
    at++;
    while (isWord("class")) at++;
    if (peek().kind === "name") enums.add(identifier().text);
    if (accept(":")) typeRef();
    expect("{");
    let previous: Expr | null = null;
    while (!isOp("}")) {
      const name = identifier();
      const { line } = name;
      const one: Expr = { k: "num", type: "int", value: 1, line };
      const value: Expr = accept("=")
        ? conditional()
        : previous
          ? { k: "binary", op: "+", left: previous, right: one, line }
          : { k: "num", type: "int", value: 0, line };
      globals.push({ name: name.text, type: { base: "int", pointer: false, reference: false, constant: true }, dims: [], init: value, isStatic: false, line });
      previous = { k: "name", name: name.text, line };
      if (!accept(",")) break;
    }
    expect("}");
    expect(";");
  }

  while (peek().kind !== "end") {
    if (accept(";")) continue;
    const { line, text } = peek();
    if (isWord("enum")) {
      enumeration();
      continue;
    }
    if (!startsType()) {
      const known = UNSUPPORTED.has(text);
      throw new SketchError(
        known ? `${text} is not supported here.` : `Unexpected ${shown(peek())}. Code that runs belongs inside setup() or loop().`,
        line,
      );
    }
    const { type: base, isStatic } = typeRef();
    const type = pointerTo(base);
    const name = identifier();
    if (isOp("(") && (startsType(1) || isOp(")", 1))) {
      const params = parameters();
      if (accept(";")) continue; // a prototype
      if (functions.has(name.text)) throw new SketchError(`${name.text}() is written twice.`, line);
      functions.set(name.text, { name: name.text, returns: type, params, body: block(), line });
    } else {
      globals.push(...declarators(base, isStatic, { name, type }));
    }
  }
  for (const needed of ["setup", "loop"]) {
    if (!functions.has(needed)) throw new SketchError(`The sketch needs a void ${needed}() function.`, 1);
  }
  return { globals, functions };
}
