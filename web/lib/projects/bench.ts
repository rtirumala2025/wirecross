/** A test bench around one sketch: types on its serial port, watches its pins, pulls its plug. */
import { Machine, type BoardEvent } from "@/lib/sim/machine";
import type { CheckResult } from "./types";
import { SketchError } from "@/lib/sim/parse";

const MS = 1000;

export class Bench {
  readonly machine: Machine;
  private events: BoardEvent[] = [];

  constructor(source: string, eeprom?: Uint8Array) {
    this.machine = new Machine(source, { eeprom, onEvent: (event) => this.events.push(event) });
    this.machine.settle();
  }

  /** What happened while the sketch started. Ask before doing anything else. */
  started() {
    return this.seen();
  }

  /** Sends one line and waits. `micros` is the time from the line to the first byte of the reply. */
  enter(line: string, waitMs = 300) {
    this.machine.settle();
    const from = this.machine.now;
    this.events = [];
    this.machine.send(`${line}\n`);
    this.machine.advance(waitMs * MS);
    return { ...this.seen(), micros: (this.events.find((event) => event.kind === "tx")?.at ?? this.machine.now) - from };
  }

  wait(ms: number) {
    this.events = [];
    this.machine.advance(ms * MS);
    return this.seen();
  }

  powerCycle() {
    this.events = [];
    this.machine.reset();
    this.machine.settle();
    return this.seen();
  }

  /** Runs until the sketch has written this many EEPROM bytes, then cuts the power. False if it never does. */
  cutPowerAfter(writes: number, limitMs = 10_000): boolean {
    this.events = [];
    for (let ms = 0; ms < limitMs; ms++) {
      if (this.events.filter(({ kind }) => kind === "eeprom").length >= writes) {
        this.powerCycle();
        return true;
      }
      this.machine.advance(MS);
    }
    return false;
  }

  private seen() {
    const text = this.events.flatMap((event) => (event.kind === "tx" ? event.text : [])).join("");
    return { reply: text.replaceAll("\r", "").trim(), raised: (pin: number) => this.events.some((event) => event.kind === "pin" && event.pin === pin && event.value > 0) };
  }

  get fault() {
    return this.machine.fault;
  }
}

/** One named test. A crash during it is the finding. */
export function benchCheck(source: string, label: string, test: (bench: Bench) => string | null, eeprom?: Uint8Array): CheckResult {
  const bench = new Bench(source, eeprom);
  const detail = test(bench);
  const { fault } = bench;
  if (fault) return { label, passed: false, detail: `The sketch stopped on line ${fault.line}: ${fault.message}` };
  return { label, passed: detail === null, detail: detail ?? "" };
}

/** Why a sketch cannot be tested at all, or null. */
export function problemWith(source: string): { message: string; line: number } | null {
  try {
    const bench = new Bench(source);
    bench.wait(50);
    return bench.fault;
  } catch (error) {
    if (error instanceof SketchError) return { message: error.message, line: error.line };
    throw error;
  }
}
