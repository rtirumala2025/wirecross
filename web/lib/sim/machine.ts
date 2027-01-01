/**
 * Runs a parsed sketch on a pretend Arduino Uno with its own clock. Time moves only when code
 * runs, so a sketch behaves the same on every computer. Work costs time here as it does on a
 * chip: a comparison that gives up early really does answer sooner.
 */
import { parseSketch, SketchError, type BaseType, type Declarator, type Expr, type Func, type NumType, type Program, type Stmt, type TypeRef } from "./parse";

/* ---------- Values ---------- */

/** A run of memory. A plain variable is an array of one. */
interface Mem {
  name: string;
  type: BaseType;
  /** Cells hold pointers instead of `type`. */
  pointers: boolean;
  constant: boolean;
  data: (number | string | Pointer | null)[];
}

interface Pointer {
  mem: Mem;
  at: number;
}

type Value =
  | { k: "num"; type: NumType; v: number }
  | { k: "str"; v: string }
  | { k: "ptr"; type: BaseType; v: Pointer | null }
  | { k: "void" };

interface Variable {
  mem: Mem;
  /** An array, rather than a single value. */
  isArray: boolean;
  /** Length of each row of a two-dimensional array. */
  row: number;
}

const SIZES: Record<BaseType, number> = { void: 1, bool: 1, char: 1, byte: 1, int: 2, uint: 2, long: 4, ulong: 4, float: 4, String: 6 };
const RANK: NumType[] = ["int", "uint", "long", "ulong", "float"];

/** Cuts a number to what fits in a type, as the chip does. */
function fit(type: NumType, v: number): number {
  switch (type) {
    case "bool":
      return v ? 1 : 0;
    case "char":
      return (v << 24) >> 24;
    case "byte":
      return v & 255;
    case "int":
      return (v << 16) >> 16;
    case "uint":
      return v & 0xffff;
    case "long":
      return v | 0;
    case "ulong":
      return v >>> 0;
    case "float":
      return Math.fround(v);
  }
}

const num = (type: NumType, v: number): Value => ({ k: "num", type, v: fit(type, v) });
const str = (v: string): Value => ({ k: "str", v });
const VOID: Value = { k: "void" };

const promote = (type: NumType): NumType => (type === "bool" || type === "char" || type === "byte" ? "int" : type);
const common = (a: NumType, b: NumType): NumType => RANK[Math.max(RANK.indexOf(promote(a)), RANK.indexOf(promote(b)))];

/* ---------- Machine ---------- */

export type BoardEvent =
  | { kind: "tx"; text: string; at: number }
  | { kind: "pin"; pin: number; value: number; at: number }
  | { kind: "tone"; pin: number; hz: number; /** 0 plays until noTone(). */ ms: number; at: number }
  | { kind: "eeprom"; address: number; value: number; at: number };

export interface Fault {
  message: string;
  line: number;
}

export interface MachineOptions {
  onEvent?: (event: BoardEvent) => void;
  /** Survives a reset, like the real part. 1024 bytes, erased to 255. */
  eeprom?: Uint8Array;
  /** Makes the noise on unconnected pins repeatable. */
  seed?: number;
}

type Run<T> = Generator<void, T, void>;
type Signal = "break" | "continue" | { value: Value } | null;

interface Frame {
  scopes: Map<string, Variable>[];
}

const CONSTANTS: Record<string, Value> = {
  HIGH: num("int", 1),
  LOW: num("int", 0),
  INPUT: num("int", 0),
  OUTPUT: num("int", 1),
  INPUT_PULLUP: num("int", 2),
  LED_BUILTIN: num("int", 13),
  A0: num("int", 14),
  A1: num("int", 15),
  A2: num("int", 16),
  A3: num("int", 17),
  A4: num("int", 18),
  A5: num("int", 19),
  DEC: num("int", 10),
  HEX: num("int", 16),
  OCT: num("int", 8),
  BIN: num("int", 2),
  PI: num("float", Math.PI),
  NULL: { k: "ptr", type: "void", v: null },
  nullptr: { k: "ptr", type: "void", v: null },
};

/** Names the board provides, for telling a typo from a missing feature. */
export const OBJECTS = ["Serial", "EEPROM"];

const MAX_CALLS = 60;
const MAX_MEMORY = 2048;
const MAX_TEXT = 2000;
/** What one idle pass of loop() costs, in microseconds. Keeps a quiet sketch cheap to simulate. */
const IDLE_PASS = 400;
const PINS = 20;

export class Machine {
  /** Microseconds since power-on. */
  now = 0;
  fault: Fault | null = null;
  readonly eeprom: Uint8Array;
  /** What each pin is driven to, 0 to 255. HIGH is 255. */
  readonly pins = new Array<number>(PINS).fill(0);

  private readonly program: Program;
  private readonly emit: (event: BoardEvent) => void;
  private readonly modes = new Array<number>(PINS).fill(0);
  /** What the outside world drives each pin to, or null for nothing connected. */
  private readonly inputs: (number | null)[] = new Array<number | null>(PINS).fill(null);
  private globals = new Map<string, Variable>();
  private statics = new Map<Declarator, Variable>();
  private frames: Frame[] = [];
  private rx: string[] = [];
  private serialOpen = false;
  private timeout = 1000;
  private memory = 0;
  private until = 0;
  private line = 1;
  /** Electrical noise on unconnected pins: different after every boot. */
  private noise: number;
  /** `random()` starts from the same place at every boot, exactly as on a real Uno. */
  private seed = 1;
  private process: Run<void>;
  private idle = false;

  constructor(source: string | Program, options: MachineOptions = {}) {
    this.program = typeof source === "string" ? parseSketch(source) : source;
    this.emit = options.onEvent ?? (() => {});
    this.eeprom = options.eeprom ?? new Uint8Array(1024).fill(255);
    this.noise = options.seed ?? 1;
    this.process = this.main();
  }

  /** Power off and on. Variables are lost; EEPROM and whatever is wired to the pins are not. */
  reset() {
    this.now = 0;
    this.until = 0;
    this.fault = null;
    this.globals = new Map();
    this.statics = new Map();
    this.frames = [];
    this.rx = [];
    this.serialOpen = false;
    this.timeout = 1000;
    this.memory = 0;
    this.seed = 1;
    this.modes.fill(0);
    this.pins.forEach((value, pin) => {
      if (value) this.emit({ kind: "pin", pin, value: 0, at: 0 });
    });
    this.pins.fill(0);
    this.process = this.main();
  }

  /** Runs for some simulated time, or until the sketch faults. */
  advance(micros: number) {
    if (this.fault) return;
    this.until = this.now + micros;
    try {
      this.process.next();
    } catch (error) {
      if (error instanceof SketchError) this.fault = { message: error.message, line: error.line };
      else if (error instanceof RangeError) this.fault = { message: "The sketch calls itself too deeply.", line: this.line };
      else throw error;
    }
  }

  /** Runs until the sketch is between two passes of loop(), so timings start from the same place. */
  settle(limitMicros = 5_000_000) {
    const end = this.now + limitMicros;
    do {
      this.idle = false;
      this.advance(1);
    } while (!this.idle && !this.fault && this.now < end);
  }

  /** Bytes arriving on the serial port. The real buffer holds 64; the rest are lost. */
  send(text: string) {
    for (const char of text) if (this.rx.length < 64) this.rx.push(char);
  }

  setInput(pin: number, value: number | null) {
    this.inputs[pin] = value;
  }

  /* ---------- Running ---------- */

  private *main(): Run<void> {
    this.frames = [{ scopes: [] }];
    for (const item of this.program.globals) yield* this.declare(item, this.globals);
    const { functions } = this.program;
    yield* this.invoke(functions.get("setup")!, [], 1);
    for (;;) {
      yield* this.invoke(functions.get("loop")!, [], 1);
      yield* this.spend(IDLE_PASS);
      this.idle = true;
    }
  }

  private fail(message: string, line = this.line): never {
    throw new SketchError(message, line);
  }

  /** Lets time pass, handing control back at each moment the caller asked to see. */
  private *spend(micros: number): Run<void> {
    const wake = this.now + micros;
    while (wake >= this.until) {
      this.now = Math.max(this.now, this.until);
      yield;
    }
    this.now = wake;
  }

  private lookup(name: string): Variable | undefined {
    const { scopes } = this.frames[this.frames.length - 1];
    for (let i = scopes.length - 1; i >= 0; i--) {
      const found = scopes[i].get(name);
      if (found) return found;
    }
    return this.globals.get(name);
  }

  private *invoke(func: Func, args: Value[], line: number, refs: (Mem | null)[] = []): Run<Value> {
    if (this.frames.length > MAX_CALLS) this.fail(`${func.name}() keeps calling itself until the board runs out of memory.`, line);
    if (args.length !== func.params.length) {
      this.fail(`${func.name}() takes ${func.params.length} ${func.params.length === 1 ? "value" : "values"}, not ${args.length}.`, line);
    }
    const scope = new Map<string, Variable>();
    func.params.forEach(({ name, type }, index) => {
      const shared = type.reference ? refs[index] : null;
      const mem: Mem = shared ?? { name, type: type.base, pointers: type.pointer, constant: false, data: [0] };
      if (!shared) mem.data[0] = this.convert(args[index], type, line);
      scope.set(name, { mem, isArray: false, row: 0 });
    });
    const saved = this.memory;
    this.frames.push({ scopes: [scope] });
    const result = yield* this.body(func.body);
    this.frames.pop();
    this.memory = saved;
    yield* this.spend(2);
    if (func.returns.base === "void" && !func.returns.pointer) return VOID;
    if (result === null || typeof result === "string") {
      return func.returns.base === "String" ? str("") : func.returns.pointer ? { k: "ptr", type: func.returns.base, v: null } : num(func.returns.base as NumType, 0);
    }
    return this.wrap(this.convert(result.value, func.returns, line), func.returns);
  }

  private *body(statements: Stmt[]): Run<Signal> {
    for (const statement of statements) {
      const signal = yield* this.exec(statement);
      if (signal) return signal;
    }
    return null;
  }

  private *scoped(statements: Stmt[]): Run<Signal> {
    const { scopes } = this.frames[this.frames.length - 1];
    scopes.push(new Map());
    const signal = yield* this.body(statements);
    scopes.pop();
    return signal;
  }

  private *exec(stmt: Stmt): Run<Signal> {
    this.line = stmt.line;
    yield* this.spend(1);
    switch (stmt.k) {
      case "expr":
        yield* this.eval(stmt.expr);
        return null;
      case "declare": {
        const { scopes } = this.frames[this.frames.length - 1];
        for (const item of stmt.items) yield* this.declare(item, scopes[scopes.length - 1]);
        return null;
      }
      case "block":
        return yield* this.scoped(stmt.body);
      case "if":
        if (yield* this.truth(stmt.test)) return yield* this.scoped([stmt.then]);
        return stmt.otherwise ? yield* this.scoped([stmt.otherwise]) : null;
      case "while": {
        let first = stmt.first;
        while (first || (yield* this.truth(stmt.test))) {
          first = false;
          const signal = yield* this.scoped([stmt.body]);
          if (signal === "break") break;
          if (signal && signal !== "continue") return signal;
          yield* this.spend(8);
        }
        return null;
      }
      case "for": {
        const { scopes } = this.frames[this.frames.length - 1];
        scopes.push(new Map());
        let result: Signal = null;
        if (stmt.init) yield* this.exec(stmt.init);
        while (!stmt.test || (yield* this.truth(stmt.test))) {
          const signal = yield* this.scoped([stmt.body]);
          if (signal === "break") break;
          if (signal && signal !== "continue") {
            result = signal;
            break;
          }
          if (stmt.step) yield* this.eval(stmt.step);
          yield* this.spend(1);
        }
        scopes.pop();
        return result;
      }
      case "switch": {
        const on = this.number(yield* this.eval(stmt.on), stmt.line).v;
        let from = -1;
        for (let i = 0; i < stmt.cases.length && from < 0; i++) {
          const { test } = stmt.cases[i];
          if (test && this.number(yield* this.eval(test), test.line).v === on) from = i;
        }
        if (from < 0) from = stmt.cases.findIndex((item) => item.test === null);
        if (from < 0) return null;
        const signal = yield* this.scoped(stmt.cases.slice(from).flatMap((item) => item.body));
        return signal === "break" ? null : signal;
      }
      case "return":
        return { value: stmt.value ? yield* this.eval(stmt.value) : VOID };
      default:
        return stmt.k;
    }
  }

  /* ---------- Memory ---------- */

  private blank(type: TypeRef): number | string | null {
    return type.pointer ? null : type.base === "String" ? "" : 0;
  }

  private *declare(item: Declarator, scope: Map<string, Variable>): Run<void> {
    const { type, line, init } = item;
    if (scope.has(item.name)) this.fail(`${item.name} is already declared.`, line);
    if (type.base === "void" && !type.pointer) this.fail(`${item.name} cannot have type void.`, line);
    const kept = this.statics.get(item);
    if (kept) {
      scope.set(item.name, kept);
      return;
    }
    const mem: Mem = { name: item.name, type: type.base, pointers: type.pointer, constant: false, data: [] };
    const variable: Variable = { mem, isArray: item.dims.length > 0, row: 0 };

    if (item.dims.length === 0) {
      const value = init && init.k === "list" ? init.items[0] : init;
      if (type.reference) {
        const target = value ? yield* this.place(value) : null;
        if (!target || target.at !== 0) this.fail(`${item.name} must refer to a variable.`, line);
        variable.mem = target.mem;
      } else mem.data = [value ? this.convert(yield* this.eval(value), type, line) : this.blank(type)];
    } else {
      const sizes: (number | null)[] = [];
      for (const dim of item.dims) sizes.push(dim ? this.number(yield* this.eval(dim), line).v : null);
      if (sizes.length > 2) this.fail("Arrays can have at most two dimensions here.", line);
      const row = sizes.length === 2 ? sizes[1] : 0;
      if (row === null) this.fail("The second [] needs a size.", line);
      variable.row = row;
      const cells: Mem["data"] = [];
      const textOf = (expr: Expr) => (expr.k === "text" && !type.pointer && type.base !== "String" ? [...expr.value, "\0"].map((c) => this.convert(num("int", c.charCodeAt(0)), type, line)) : null);
      if (init?.k === "list") {
        for (const entry of init.items) {
          const text = textOf(entry);
          if (row && (entry.k === "list" || text)) {
            const start = cells.length;
            if (text) cells.push(...(text.length === row + 1 ? text.slice(0, row) : text));
            else if (entry.k === "list") for (const cell of entry.items) cells.push(this.convert(yield* this.eval(cell), type, line));
            if (cells.length - start > row) this.fail(`A row of ${item.name} holds ${row}, and this has more.`, line);
            while (cells.length - start < row) cells.push(this.blank(type));
          } else if (text && init.items.length === 1) cells.push(...text);
          else cells.push(this.convert(yield* this.eval(entry), type, line));
        }
      } else if (init) {
        const text = textOf(init);
        if (!text) this.fail(`Use { } to fill the array ${item.name}.`, line);
        cells.push(...text);
      }
      const length = sizes[0] === null ? cells.length : sizes[0] * (row || 1);
      if (sizes[0] === null && !init) this.fail(`${item.name}[] needs a size.`, line);
      if (length < 0 || !Number.isInteger(length)) this.fail(`${item.name} cannot hold ${length} items.`, line);
      if (length * SIZES[type.base] > MAX_MEMORY) this.fail(`${item.name} needs more memory than the board has (2048 bytes).`, line);
      if (cells.length > length) this.fail(`${item.name} holds ${length}, and this has ${cells.length}. Text needs one extra place for its ending zero.`, line);
      while (cells.length < length) cells.push(this.blank(type));
      mem.data = cells;
    }
    mem.constant = type.constant && !type.pointer;
    this.memory += mem.data.length * (type.pointer ? 2 : SIZES[type.base]);
    if (this.memory > MAX_MEMORY && !type.constant) this.fail("The board is out of memory (2048 bytes).", line);
    if (item.isStatic) this.statics.set(item, variable);
    scope.set(item.name, variable);
  }

  private check({ mem, at }: Pointer, writing: boolean, line: number) {
    if (at >= 0 && at < mem.data.length) return;
    this.fail(
      writing
        ? `Wrote past the end of ${mem.name}: place ${at}, but it only has ${mem.data.length}. A real board would overwrite whatever sits next in memory.`
        : `Read past the end of ${mem.name}: place ${at}, but it only has ${mem.data.length}. A real board would hand back whatever sits next in memory.`,
      line,
    );
  }

  private load(pointer: Pointer, line: number): Value {
    this.check(pointer, false, line);
    const { mem, at } = pointer;
    const cell = mem.data[at];
    if (mem.pointers) return { k: "ptr", type: mem.type, v: cell as Pointer | null };
    return mem.type === "String" ? str(cell as string) : { k: "num", type: mem.type as NumType, v: cell as number };
  }

  private store(pointer: Pointer, value: Value, line: number): Value {
    const { mem, at } = pointer;
    if (mem.constant) this.fail(`${mem.name} is const, so it cannot change.`, line);
    this.check(pointer, true, line);
    mem.data[at] = this.convert(value, { base: mem.type, pointer: mem.pointers, reference: false, constant: false }, line);
    return this.load(pointer, line);
  }

  /** Where an expression lives, for assignment and `&`. */
  private *place(expr: Expr): Run<Pointer> {
    const { line } = expr;
    if (expr.k === "name") {
      const variable = this.lookup(expr.name);
      if (!variable) this.fail(this.unknown(expr.name), line);
      if (variable.isArray) this.fail(`${expr.name} is an array. Choose one item, such as ${expr.name}[0].`, line);
      return { mem: variable.mem, at: 0 };
    }
    if (expr.k === "index") {
      const index = this.number(yield* this.eval(expr.at), line).v;
      // A `String` character, or a row of a two-dimensional array.
      if (expr.of.k === "index") {
        const outer = expr.of.of.k === "name" ? this.lookup(expr.of.of.name) : undefined;
        if (outer?.row) {
          const row = this.number(yield* this.eval(expr.of.at), line).v;
          if (index < 0 || index >= outer.row) this.check({ mem: { ...outer.mem, data: outer.mem.data.slice(0, outer.row) }, at: index }, true, line);
          return { mem: outer.mem, at: row * outer.row + index };
        }
      }
      const base = yield* this.eval(expr.of);
      if (base.k !== "ptr") this.fail("Only arrays and text can use [ ].", line);
      if (!base.v) this.fail("This pointer does not point at anything.", line);
      return { mem: base.v.mem, at: base.v.at + index };
    }
    if (expr.k === "unary" && expr.op === "*") {
      const pointer = yield* this.eval(expr.arg);
      if (pointer.k !== "ptr" || !pointer.v) this.fail("This is not a pointer to anything.", line);
      return pointer.v;
    }
    this.fail("This cannot be assigned to.", line);
  }

  private unknown(name: string): string {
    if (this.program.functions.has(name)) return `${name} is a function. Call it with ${name}().`;
    const known = [...this.globals.keys(), ...Object.keys(CONSTANTS), ...OBJECTS];
    const close = known.find((other) => other.toLowerCase() === name.toLowerCase());
    return `${name} was never declared.${close ? ` Did you mean ${close}?` : ""}`;
  }

  /* ---------- Conversions ---------- */

  private textOf(value: Value, line: number): string {
    if (value.k === "str") return value.v;
    if (value.k === "num") return value.type === "char" ? String.fromCharCode(value.v & 255) : value.type === "float" ? value.v.toFixed(2) : String(value.v);
    if (value.k === "ptr" && value.v && (value.type === "char" || value.type === "byte")) {
      let text = "";
      for (let { at } = value.v; ; at++) {
        const cell = this.load({ mem: value.v.mem, at }, line) as { v: number };
        if (cell.v === 0) return text;
        text += String.fromCharCode(cell.v & 255);
      }
    }
    this.fail("This cannot be used as text.", line);
  }

  private number(value: Value, line: number): { type: NumType; v: number } {
    if (value.k === "num") return value;
    this.fail(
      value.k === "str" ? "This is a String, and a number is needed. Try .toInt()." : value.k === "void" ? "This function gives nothing back." : "An array cannot be used as a number.",
      line,
    );
  }

  private convert(value: Value, type: TypeRef, line: number): number | string | Pointer | null {
    if (type.pointer) {
      if (value.k === "ptr") return value.v;
      if (value.k === "num" && value.v === 0) return null;
      this.fail(value.k === "str" ? "A String is not a char array. Use .c_str()." : "A number is not a pointer.", line);
    }
    if (type.base === "String") return this.textOf(value, line);
    if (type.base === "void") return 0;
    if (value.k === "ptr" && type.base === "bool") return value.v ? 1 : 0;
    const { v, type: from } = this.number(value, line);
    return fit(type.base, from === "float" && type.base !== "float" && type.base !== "bool" ? Math.trunc(v) : v);
  }

  private wrap(cell: number | string | Pointer | null, type: TypeRef): Value {
    if (type.pointer) return { k: "ptr", type: type.base, v: cell as Pointer | null };
    return type.base === "String" ? str(cell as string) : { k: "num", type: type.base as NumType, v: cell as number };
  }

  private *truth(expr: Expr): Run<boolean> {
    const value = yield* this.eval(expr);
    return value.k === "ptr" ? value.v !== null : this.number(value, expr.line).v !== 0;
  }

  /* ---------- Expressions ---------- */

  private *eval(expr: Expr): Run<Value> {
    this.now += 1;
    const { line } = expr;
    switch (expr.k) {
      case "num":
        return { k: "num", type: expr.type, v: expr.value };
      case "text":
        return {
          k: "ptr",
          type: "char",
          v: { mem: { name: "this text", type: "char", pointers: false, constant: true, data: [...expr.value, "\0"].map((c) => fit("char", c.charCodeAt(0))) }, at: 0 },
        };
      case "name": {
        const variable = this.lookup(expr.name);
        if (variable) return variable.isArray ? { k: "ptr", type: variable.mem.type, v: { mem: variable.mem, at: 0 } } : this.load({ mem: variable.mem, at: 0 }, line);
        if (Object.hasOwn(CONSTANTS, expr.name)) return CONSTANTS[expr.name];
        if (expr.name === "Serial") return num("bool", 1);
        this.fail(this.unknown(expr.name), line);
      }
      case "list":
        this.fail("A { } list can only fill an array.", line);
      case "cond":
        return yield* this.eval((yield* this.truth(expr.test)) ? expr.then : expr.otherwise);
      case "cast":
        return this.wrap(this.convert(yield* this.eval(expr.arg), expr.type, line), expr.type);
      case "sizeof": {
        const { arg } = expr;
        if (!("k" in arg)) return num("uint", arg.pointer ? 2 : SIZES[arg.base]);
        const variable = arg.k === "name" ? this.lookup(arg.name) : undefined;
        if (variable) return num("uint", variable.mem.pointers ? 2 * variable.mem.data.length : SIZES[variable.mem.type] * variable.mem.data.length);
        const value = yield* this.eval(arg);
        return num("uint", value.k === "num" ? SIZES[value.type] : value.k === "str" ? SIZES.String : 2);
      }
      case "index": {
        const outer = expr.of.k === "name" ? this.lookup(expr.of.name) : undefined;
        if (outer?.row) {
          const row = this.number(yield* this.eval(expr.at), line).v;
          return { k: "ptr", type: outer.mem.type, v: { mem: outer.mem, at: row * outer.row } };
        }
        if (outer && !outer.isArray && !outer.mem.pointers && outer.mem.type === "String") {
          const index = this.number(yield* this.eval(expr.at), line).v;
          const text = outer.mem.data[0] as string;
          return num("char", index >= 0 && index < text.length ? text.charCodeAt(index) : 0);
        }
        return this.load(yield* this.place(expr), line);
      }
      case "unary":
        return yield* this.unary(expr);
      case "step": {
        const target = yield* this.place(expr.arg);
        const before = this.load(target, line);
        const after = this.store(target, this.operate(expr.op === "++" ? "+" : "-", before, num("int", 1), line), line);
        return expr.prefix ? after : before;
      }
      case "assign": {
        if (expr.target.k === "index" && expr.target.of.k === "name") {
          const text = this.lookup(expr.target.of.name);
          if (text && !text.isArray && !text.mem.pointers && text.mem.type === "String") this.fail("Use .setCharAt() to change one character of a String.", line);
        }
        const value = yield* this.eval(expr.value);
        const target = yield* this.place(expr.target);
        return this.store(target, expr.op ? this.operate(expr.op, this.load(target, line), value, line) : value, line);
      }
      case "binary": {
        if (expr.op === "&&") return num("bool", (yield* this.truth(expr.left)) && (yield* this.truth(expr.right)) ? 1 : 0);
        if (expr.op === "||") return num("bool", (yield* this.truth(expr.left)) || (yield* this.truth(expr.right)) ? 1 : 0);
        const left = yield* this.eval(expr.left);
        const right = yield* this.eval(expr.right);
        return expr.op === "," ? right : this.operate(expr.op, left, right, line);
      }
      case "call":
        return yield* this.call(expr.name, expr.args, line);
      case "method":
        return yield* this.method(expr, line);
    }
  }

  private *unary(expr: Expr & { k: "unary" }): Run<Value> {
    const { line, op } = expr;
    if (op === "&") {
      const variable = expr.arg.k === "name" ? this.lookup(expr.arg.name) : undefined;
      const at = variable?.isArray ? { mem: variable.mem, at: 0 } : yield* this.place(expr.arg);
      return { k: "ptr", type: at.mem.type, v: at };
    }
    if (op === "*") return this.load(yield* this.place(expr), line);
    if (op === "!") return num("bool", (yield* this.truth(expr.arg)) ? 0 : 1);
    const { type, v } = this.number(yield* this.eval(expr.arg), line);
    const wide = promote(type);
    if (op === "~" && type === "float") this.fail("~ works on whole numbers only.", line);
    return num(wide, op === "-" ? -v : op === "~" ? ~v : v);
  }

  /** Counts the characters two texts share at the start, which is how long a comparison takes. */
  private compareCost(a: string, b: string) {
    let same = 0;
    while (same < a.length && a[same] === b[same]) same++;
    this.now += 2 + same * 8;
  }

  private operate(op: string, left: Value, right: Value, line: number): Value {
    if (left.k === "void" || right.k === "void") this.fail("This function gives nothing back.", line);
    if (left.k === "str" || right.k === "str") {
      const a = this.textOf(left, line);
      const b = this.textOf(right, line);
      if (op === "+") {
        if (a.length + b.length > MAX_TEXT) this.fail("This String has grown too long for the board's memory.", line);
        return str(a + b);
      }
      this.compareCost(a, b);
      const order = { "==": a === b, "!=": a !== b, "<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b }[op];
      if (order === undefined) this.fail(`${op} does not work on text.`, line);
      return num("bool", order ? 1 : 0);
    }
    if (left.k === "ptr" || right.k === "ptr") return this.pointerMath(op, left, right, line);

    const type = op === "<<" || op === ">>" ? promote(left.type) : common(left.type, right.type);
    const a = fit(type, left.v);
    const b = op === "<<" || op === ">>" ? right.v : fit(type, right.v);
    switch (op) {
      case "+":
        return num(type, a + b);
      case "-":
        return num(type, a - b);
      case "*":
        return num(type, type === "long" || type === "ulong" ? Math.imul(a, b) : a * b);
      case "/":
        if (type === "float") return num(type, a / b);
        if (b === 0) this.fail("Divided by zero.", line);
        return num(type, Math.trunc(a / b));
      case "%":
        if (type === "float") this.fail("% works on whole numbers only.", line);
        if (b === 0) this.fail("Divided by zero.", line);
        return num(type, a % b);
      case "==":
        return num("bool", a === b ? 1 : 0);
      case "!=":
        return num("bool", a !== b ? 1 : 0);
      case "<":
        return num("bool", a < b ? 1 : 0);
      case ">":
        return num("bool", a > b ? 1 : 0);
      case "<=":
        return num("bool", a <= b ? 1 : 0);
      case ">=":
        return num("bool", a >= b ? 1 : 0);
    }
    if (type === "float") this.fail(`${op} works on whole numbers only.`, line);
    switch (op) {
      case "&":
        return num(type, a & b);
      case "|":
        return num(type, a | b);
      case "^":
        return num(type, a ^ b);
      case "<<":
        return num(type, b >= 32 ? 0 : a << b);
      default:
        return num(type, type === "ulong" || type === "uint" ? (b >= 32 ? 0 : a >>> b) : a >> Math.min(31, b));
    }
  }

  private pointerMath(op: string, left: Value, right: Value, line: number): Value {
    if (left.k === "ptr" && right.k === "num" && (op === "+" || op === "-")) {
      if (!left.v) this.fail("This pointer does not point at anything.", line);
      return { ...left, v: { mem: left.v.mem, at: left.v.at + (op === "+" ? right.v : -right.v) } };
    }
    if (left.k === "num" && right.k === "ptr" && op === "+") return this.pointerMath("+", right, left, line);
    if (op === "==" || op === "!=") {
      const a = left.k === "ptr" ? left.v : null;
      const b = right.k === "ptr" ? right.v : null;
      const text = (value: Value) => value.k === "ptr" && value.v !== null && value.type === "char";
      // The classic mistake: this asks "same place?", never "same letters?".
      if (text(left) && text(right)) this.fail("== on char arrays compares where they are stored, not the letters. Use strcmp(a, b) == 0, or String.", line);
      return num("bool", (a?.mem === b?.mem && a?.at === b?.at) === (op === "==") ? 1 : 0);
    }
    if (left.k === "ptr" && right.k === "ptr" && left.v && right.v && left.v.mem === right.v.mem) {
      const [a, b] = [left.v.at, right.v.at];
      if (op === "-") return num("int", a - b);
      if (op === "<") return num("bool", a < b ? 1 : 0);
      if (op === ">") return num("bool", a > b ? 1 : 0);
    }
    this.fail(`${op} does not work on these.`, line);
  }

  /* ---------- The Arduino library ---------- */

  private pin(value: Value, line: number): number {
    const { v } = this.number(value, line);
    if (v < 0 || v >= PINS) this.fail(`There is no pin ${v} on this board.`, line);
    return v;
  }

  private writePin(pin: number, value: number) {
    if (this.pins[pin] === value) return;
    this.pins[pin] = value;
    this.emit({ kind: "pin", pin, value, at: this.now });
  }

  private nextRandom(): number {
    this.seed = xorshift(this.seed);
    return this.seed;
  }

  private nextNoise(): number {
    this.noise = xorshift(this.noise);
    return this.noise;
  }

  private *call(name: string, args: Expr[], line: number): Run<Value> {
    const func = this.program.functions.get(name);
    const values: Value[] = [];
    const refs: (Mem | null)[] = [];
    for (const [index, arg] of args.entries()) {
      const shared = func?.params[index]?.type.reference && arg.k === "name" ? this.lookup(arg.name) : undefined;
      refs.push(shared && !shared.isArray ? shared.mem : null);
      values.push(yield* this.eval(arg));
    }
    if (func) return yield* this.invoke(func, values, line, refs);

    const takes = (...counts: number[]) => {
      if (!counts.includes(values.length)) this.fail(`${name}() takes ${counts.join(" or ")} ${counts.join() === "1" ? "value" : "values"}, not ${values.length}.`, line);
    };
    const n = (index: number) => this.number(values[index], line).v;
    const text = (index: number) => this.textOf(values[index], line);
    const buffer = (index: number): Pointer => {
      const value = values[index];
      if (value.k !== "ptr" || !value.v) this.fail(`${name}() needs an array here.`, line);
      return value.v;
    };

    switch (name) {
      case "pinMode": {
        takes(2);
        const pin = this.pin(values[0], line);
        this.modes[pin] = n(1);
        return VOID;
      }
      case "digitalWrite": {
        takes(2);
        const pin = this.pin(values[0], line);
        if (this.modes[pin] !== 1) this.fail(`Pin ${pin} is not an output. Call pinMode(${pin}, OUTPUT) in setup().`, line);
        this.writePin(pin, n(1) ? 255 : 0);
        return VOID;
      }
      case "analogWrite": {
        takes(2);
        this.writePin(this.pin(values[0], line), Math.max(0, Math.min(255, n(1))));
        return VOID;
      }
      case "digitalRead": {
        takes(1);
        const pin = this.pin(values[0], line);
        if (this.modes[pin] === 1) return num("int", this.pins[pin] ? 1 : 0);
        const wired = this.inputs[pin];
        // Nothing connected: pulled up, or floating.
        return num("int", wired !== null ? (wired ? 1 : 0) : this.modes[pin] === 2 ? 1 : this.nextNoise() & 1);
      }
      case "analogRead": {
        takes(1);
        const index = n(0);
        const pin = index < 6 ? index + 14 : index;
        if (pin < 14 || pin >= PINS) this.fail(`Pin ${index} cannot read analog values. Use A0 to A5.`, line);
        yield* this.spend(100);
        return num("int", this.inputs[pin] ?? 300 + (this.nextNoise() % 40));
      }
      case "tone":
        takes(2, 3);
        this.emit({ kind: "tone", pin: this.pin(values[0], line), hz: n(1), ms: values.length > 2 ? n(2) : 0, at: this.now });
        return VOID;
      case "noTone":
        takes(1);
        this.emit({ kind: "tone", pin: this.pin(values[0], line), hz: 0, ms: 0, at: this.now });
        return VOID;
      case "delay":
        takes(1);
        // A negative number becomes a wait of weeks on the real board.
        yield* this.spend(fit("ulong", n(0)) * 1000);
        return VOID;
      case "delayMicroseconds":
        takes(1);
        yield* this.spend(fit("uint", n(0)));
        return VOID;
      case "millis":
        takes(0);
        return num("ulong", Math.floor(this.now / 1000) % 2 ** 32);
      case "micros":
        takes(0);
        return num("ulong", this.now % 2 ** 32);
      case "random": {
        takes(1, 2);
        const [low, high] = values.length === 2 ? [n(0), n(1)] : [0, n(0)];
        return num("long", high <= low ? low : low + (this.nextRandom() % (high - low)));
      }
      case "randomSeed":
        takes(1);
        this.seed = (n(0) * 2654435761 + 1) >>> 0;
        return VOID;
      case "min":
      case "max": {
        takes(2);
        const [a, b] = [this.number(values[0], line), this.number(values[1], line)];
        return num(common(a.type, b.type), name === "min" ? Math.min(a.v, b.v) : Math.max(a.v, b.v));
      }
      case "abs": {
        takes(1);
        const { type, v } = this.number(values[0], line);
        return num(promote(type), Math.abs(v));
      }
      case "constrain":
        takes(3);
        return num(promote(this.number(values[0], line).type), Math.min(n(2), Math.max(n(1), n(0))));
      case "map": {
        takes(5);
        if (n(2) === n(1)) this.fail("map() needs two different input limits.", line);
        return num("long", Math.trunc(((n(0) - n(1)) * (n(4) - n(3))) / (n(2) - n(1))) + n(3));
      }
      case "sqrt":
      case "sin":
      case "cos":
      case "floor":
      case "round":
        takes(1);
        return name === "round" ? num("long", Math.round(n(0))) : num("float", Math[name](n(0)));
      case "pow":
        takes(2);
        return num("float", n(0) ** n(1));
      case "bitRead":
        takes(2);
        return num("int", (n(0) >> n(1)) & 1);
      case "lowByte":
        takes(1);
        return num("byte", n(0));
      case "highByte":
        takes(1);
        return num("byte", n(0) >> 8);
      case "isDigit":
      case "isdigit":
        takes(1);
        return num("bool", n(0) >= 48 && n(0) <= 57 ? 1 : 0);
      case "isAlpha":
      case "isalpha":
        takes(1);
        return num("bool", /^[A-Za-z]$/.test(String.fromCharCode(n(0))) ? 1 : 0);
      case "toupper":
      case "toUpperCase":
        takes(1);
        return num("char", String.fromCharCode(n(0)).toUpperCase().charCodeAt(0));
      case "F":
        takes(1);
        return values[0];
      case "String": {
        takes(0, 1, 2);
        if (!values.length) return str("");
        if (values.length === 2) return str(this.printed(values[0], n(1), line));
        return str(text(0));
      }
      case "strlen":
        takes(1);
        return num("uint", text(0).length);
      case "strcmp":
      case "strncmp": {
        takes(name === "strcmp" ? 2 : 3);
        const limit = name === "strcmp" ? Infinity : n(2);
        const [a, b] = [text(0).slice(0, limit), text(1).slice(0, limit)];
        this.compareCost(a, b);
        return num("int", a === b ? 0 : a < b ? -1 : 1);
      }
      case "memcmp": {
        takes(3);
        const [a, b] = [buffer(0), buffer(1)];
        for (let i = 0; i < n(2); i++) {
          this.now += 2;
          const x = this.number(this.load({ mem: a.mem, at: a.at + i }, line), line).v;
          const y = this.number(this.load({ mem: b.mem, at: b.at + i }, line), line).v;
          if (x !== y) return num("int", (x & 255) < (y & 255) ? -1 : 1);
        }
        return num("int", 0);
      }
      case "strcpy":
      case "strncpy":
      case "strlcpy": {
        takes(name === "strcpy" ? 2 : 3);
        const to = buffer(0);
        const source = text(1);
        const size = name === "strcpy" ? source.length + 1 : n(2);
        const copied = name === "strlcpy" ? source.slice(0, Math.max(0, size - 1)) + "\0" : source.slice(0, size).padEnd(name === "strncpy" ? size : source.length + 1, "\0");
        for (let i = 0; i < copied.length && size > 0; i++) this.store({ mem: to.mem, at: to.at + i }, num("char", copied.charCodeAt(i)), line);
        return values[0];
      }
      case "strcat": {
        takes(2);
        const to = buffer(0);
        const start = to.at + text(0).length;
        [...text(1), "\0"].forEach((char, i) => this.store({ mem: to.mem, at: start + i }, num("char", char.charCodeAt(0)), line));
        return values[0];
      }
      case "memcpy": {
        takes(3);
        const [to, from] = [buffer(0), buffer(1)];
        const cells = Array.from({ length: n(2) }, (_, i) => this.load({ mem: from.mem, at: from.at + i }, line));
        cells.forEach((cell, i) => this.store({ mem: to.mem, at: to.at + i }, cell, line));
        return values[0];
      }
      case "memset": {
        takes(3);
        const to = buffer(0);
        for (let i = 0; i < n(2); i++) this.store({ mem: to.mem, at: to.at + i }, num("int", n(1)), line);
        return values[0];
      }
      case "atoi":
      case "atol": {
        takes(1);
        return num(name === "atoi" ? "int" : "long", parseInt(text(0), 10) || 0);
      }
      case "itoa": {
        takes(3);
        const to = buffer(1);
        [...n(0).toString(n(2)), "\0"].forEach((char, i) => this.store({ mem: to.mem, at: to.at + i }, num("char", char.charCodeAt(0)), line));
        return values[1];
      }
      case "keyedTag": {
        // Not part of Arduino: a stand-in for a real MAC, so projects can show challenge and response.
        takes(2);
        this.now += 200;
        return num("ulong", keyedTag(text(0), n(1)));
      }
      case "attachInterrupt":
      case "noInterrupts":
      case "interrupts":
        this.fail("Interrupts are not simulated here.", line);
      case "printf":
        this.fail("The Uno has no screen for printf(). Use Serial.print().", line);
    }
    this.fail(Object.hasOwn(CONSTANTS, name) || this.lookup(name) ? `${name} is not a function.` : `${name}() does not exist here. Write it yourself, or check the spelling.`, line);
  }

  private printed(value: Value, format: number | null, line: number): string {
    if (value.k === "num" && value.type !== "char") {
      if (value.type === "float") return value.v.toFixed(Math.min(10, format ?? 2));
      const base = format ?? 10;
      if (base < 2 || base > 36) this.fail("Print numbers as DEC, HEX, OCT or BIN.", line);
      return (base === 10 ? value.v : value.v >>> 0).toString(base).toUpperCase();
    }
    if (value.k === "num" && format !== null) return (value.v & 255).toString(format).toUpperCase();
    return this.textOf(value, line);
  }

  private *method(expr: Expr & { k: "method" }, line: number): Run<Value> {
    const { of, name, args } = expr;
    if (of.k === "name" && !this.lookup(of.name) && OBJECTS.includes(of.name)) {
      const values: Value[] = [];
      for (const arg of args) values.push(yield* this.eval(arg));
      return of.name === "Serial" ? yield* this.serial(name, values, line) : this.eepromCall(name, values, args, line);
    }
    if (of.k === "name" && !this.lookup(of.name)) {
      this.fail(/^(Wire|SPI|Servo|Keypad|LiquidCrystal|SoftwareSerial)/.test(of.name) ? `${of.name} is not simulated here yet.` : this.unknown(of.name), line);
    }
    const values: Value[] = [];
    for (const arg of args) values.push(yield* this.eval(arg));
    const target = yield* this.eval(of);
    if (target.k !== "str") this.fail(`.${name}() works on a String, and this is not one.`, line);
    const n = (index: number) => this.number(values[index] ?? VOID, line).v;
    const text = (index: number) => this.textOf(values[index] ?? VOID, line);
    const change = function* (this: Machine, v: string): Run<Value> {
      this.store(yield* this.place(of), str(v), line);
      return VOID;
    }.bind(this);
    const s = target.v;
    switch (name) {
      case "length":
        return num("uint", s.length);
      case "charAt":
        return num("char", s.charCodeAt(n(0)) || 0);
      case "setCharAt":
        return yield* change(n(0) >= 0 && n(0) < s.length ? s.slice(0, n(0)) + String.fromCharCode(n(1) & 255) + s.slice(n(0) + 1) : s);
      case "substring":
        return str(values.length > 1 ? s.substring(n(0), n(1)) : s.substring(n(0)));
      case "indexOf":
        return num("int", s.indexOf(text(0), values.length > 1 ? n(1) : 0));
      case "startsWith":
        return num("bool", s.startsWith(text(0)) ? 1 : 0);
      case "endsWith":
        return num("bool", s.endsWith(text(0)) ? 1 : 0);
      case "equals":
        this.compareCost(s, text(0));
        return num("bool", s === text(0) ? 1 : 0);
      case "equalsIgnoreCase":
        return num("bool", s.toLowerCase() === text(0).toLowerCase() ? 1 : 0);
      case "toInt":
        return num("long", parseInt(s, 10) || 0);
      case "toFloat":
        return num("float", parseFloat(s) || 0);
      case "c_str":
        return { k: "ptr", type: "char", v: { mem: { name: "this text", type: "char", pointers: false, constant: true, data: [...s, "\0"].map((c) => fit("char", c.charCodeAt(0))) }, at: 0 } };
      case "trim":
        return yield* change(s.trim());
      case "toUpperCase":
        return yield* change(s.toUpperCase());
      case "toLowerCase":
        return yield* change(s.toLowerCase());
      case "replace":
        return yield* change(text(0) ? s.replaceAll(text(0), text(1)) : s);
      case "remove":
        return yield* change(s.slice(0, n(0)) + (values.length > 1 ? s.slice(n(0) + n(1)) : ""));
      case "concat":
        return yield* change(s + text(0));
    }
    this.fail(`String has no .${name}().`, line);
  }

  private *serial(name: string, values: Value[], line: number): Run<Value> {
    if (name === "begin") {
      if (!values.length) this.fail("Serial.begin() needs a speed, such as 115200.", line);
      this.serialOpen = true;
      return VOID;
    }
    if (name === "end" || name === "flush") return VOID;
    if (name === "setTimeout") {
      this.timeout = this.number(values[0], line).v;
      return VOID;
    }
    if (!this.serialOpen) this.fail("The serial port is not open. Call Serial.begin(115200) in setup().", line);

    const write = (text: string) => {
      this.now += 4 * text.length;
      if (text) this.emit({ kind: "tx", text, at: this.now });
      return num("uint", text.length);
    };
    switch (name) {
      case "print":
      case "println": {
        const text = values.length ? this.printed(values[0], values.length > 1 ? this.number(values[1], line).v : null, line) : "";
        return write(name === "println" ? `${text}\r\n` : text);
      }
      case "write":
        return write(values[0].k === "num" ? String.fromCharCode(values[0].v & 255) : this.textOf(values[0], line));
      case "available":
        return num("int", this.rx.length);
      case "peek":
        return num("int", this.rx.length ? this.rx[0].charCodeAt(0) & 255 : -1);
      case "read":
        return num("int", this.rx.length ? this.rx.shift()!.charCodeAt(0) & 255 : -1);
      case "readString":
      case "readStringUntil": {
        const stop = name === "readString" ? null : String.fromCharCode(this.number(values[0], line).v & 255);
        let text = "";
        for (let char = yield* this.wait(); char !== null && char !== stop; char = yield* this.wait()) text += char;
        return str(text);
      }
      case "readBytes":
      case "readBytesUntil": {
        const until = name === "readBytesUntil" ? String.fromCharCode(this.number(values.shift()!, line).v & 255) : null;
        const to = values[0];
        if (to?.k !== "ptr" || !to.v) this.fail(`Serial.${name}() needs an array to fill.`, line);
        const limit = this.number(values[1], line).v;
        let count = 0;
        while (count < limit) {
          const char = yield* this.wait();
          if (char === null || char === until) break;
          this.store({ mem: to.v.mem, at: to.v.at + count++ }, num("int", char.charCodeAt(0)), line);
        }
        return num("uint", count);
      }
      case "parseInt": {
        let text = "";
        for (;;) {
          const char = this.rx.length ? this.rx[0] : yield* this.peekWait();
          if (char === null) break;
          if (/\d/.test(char) || (char === "-" && !text)) text += char;
          else if (text) break;
          this.rx.shift();
        }
        return num("long", parseInt(text, 10) || 0);
      }
    }
    this.fail(`Serial has no .${name}().`, line);
  }

  /** The next byte without taking it, or null when none comes before the timeout. */
  private *peekWait(): Run<string | null> {
    const end = this.now + this.timeout * 1000;
    while (!this.rx.length) {
      if (this.now >= end) return null;
      yield* this.spend(50);
    }
    return this.rx[0];
  }

  private *wait(): Run<string | null> {
    const char = yield* this.peekWait();
    if (char !== null) this.rx.shift();
    this.now += 1;
    return char;
  }

  private eepromCall(name: string, values: Value[], args: Expr[], line: number): Value {
    if (name === "length") return num("uint", this.eeprom.length);
    if (name === "begin" || name === "commit") return VOID;
    if (!values.length) this.fail(`EEPROM.${name}() needs an address.`, line);
    const address = this.number(values[0], line).v;
    const spot = (offset: number) => {
      if (address < 0 || address + offset >= this.eeprom.length) this.fail(`EEPROM has addresses 0 to ${this.eeprom.length - 1}.`, line);
      return address + offset;
    };
    const save = (offset: number, value: number) => {
      const at = spot(offset);
      if (this.eeprom[at] === value) return;
      this.eeprom[at] = value;
      this.now += 3300; // a real write takes milliseconds
      this.emit({ kind: "eeprom", address: at, value, at: this.now });
    };
    switch (name) {
      case "read":
        return num("byte", this.eeprom[spot(0)]);
      case "write":
      case "update":
        if (values.length < 2) this.fail(`EEPROM.${name}() needs an address and a value.`, line);
        save(0, this.number(values[1], line).v & 255);
        return VOID;
      case "put": {
        const value = values[1];
        if (value?.k !== "num") this.fail("EEPROM.put() saves numbers here. Save text one character at a time.", line);
        this.bytes(value).forEach((byte, offset) => save(offset, byte));
        return value;
      }
      case "get": {
        const variable = args[1]?.k === "name" ? this.lookup(args[1].name) : undefined;
        if (!variable || variable.isArray || variable.mem.pointers || variable.mem.type === "String") this.fail("EEPROM.get() needs a number variable to fill.", line);
        const type = variable.mem.type as NumType;
        const view = new DataView(new ArrayBuffer(4));
        for (let i = 0; i < SIZES[type]; i++) view.setUint8(i, this.eeprom[spot(i)]);
        return this.store({ mem: variable.mem, at: 0 }, num(type, type === "float" ? view.getFloat32(0, true) : view.getUint32(0, true)), line);
      }
    }
    this.fail(`EEPROM has no .${name}().`, line);
  }

  private bytes({ type, v }: { type: NumType; v: number }): number[] {
    const view = new DataView(new ArrayBuffer(4));
    if (type === "float") view.setFloat32(0, v, true);
    else view.setInt32(0, v | 0, true);
    return Array.from({ length: SIZES[type] }, (_, i) => view.getUint8(i));
  }
}

function xorshift(state: number): number {
  let x = state || 0x9e3779b9;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

/** FNV-1a over key and number. Shows how a keyed answer works; it is not real cryptography. */
export function keyedTag(key: string, challenge: number): number {
  let hash = 0x811c9dc5;
  for (const char of `${key}|${challenge}|${key}`) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  hash ^= hash >>> 15;
  return Math.imul(hash, 0x2c1b3c6d) >>> 0;
}
