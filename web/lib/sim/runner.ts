/** Runs a sketch against the real clock, for a board on screen. A small external store. */
import { Machine, type BoardEvent, type Fault } from "./machine";
import { SketchError } from "./parse";

export interface SerialLine {
  id: number;
  kind: "out" | "in" | "note";
  text: string;
}

export interface BoardState {
  status: "off" | "running" | "stopped";
  lines: SerialLine[];
  pins: number[];
  /** Pins that have gone high since the sketch was started. */
  rose: ReadonlySet<number>;
  /** Frequency now sounding on each pin. */
  tones: Record<number, number>;
  fault: Fault | null;
  /** The EEPROM holds something. */
  saved: boolean;
}

const MAX_LINES = 200;
const MAX_LINE = 400;
/** The most simulated time one tick may cover, so a slow or hidden page catches up calmly. */
const MAX_STEP_MS = 100;
const TICK_MS = 33;

const OFF: BoardState = { status: "off", lines: [], pins: new Array<number>(20).fill(0), rose: new Set(), tones: {}, fault: null, saved: false };

export class BoardRunner {
  private state = OFF;
  private listeners = new Set<() => void>();
  private machine: Machine | null = null;
  private eeprom = new Uint8Array(1024).fill(255);
  private inputs = new Map<number, number | null>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private last = 0;
  private nextId = 0;
  private openLine = false;
  private dirty = false;
  /** When each timed tone ends, in simulated microseconds. */
  private toneEnds = new Map<number, number>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getState = () => this.state;
  static off = () => OFF;

  /** Uploads and starts. EEPROM keeps its contents, as it does on the bench. */
  run(source: string) {
    this.halt();
    this.openLine = false;
    this.toneEnds.clear();
    this.state = { ...OFF, lines: [], status: "running", saved: this.state.saved };
    try {
      this.machine = new Machine(source, { eeprom: this.eeprom, seed: Math.floor(performance.now()) + 1, onEvent: this.onEvent });
    } catch (error) {
      if (!(error instanceof SketchError)) throw error;
      this.machine = null;
      this.state = { ...this.state, status: "stopped", fault: { message: error.message, line: error.line } };
      this.publish();
      return;
    }
    this.inputs.forEach((value, pin) => this.machine!.setInput(pin, value));
    this.start();
  }

  stop() {
    this.halt();
    this.machine = null;
    this.state = { ...this.state, status: "off", pins: OFF.pins, tones: {} };
    this.publish();
  }

  powerCycle() {
    if (!this.machine) return;
    this.halt();
    this.add("note", "Power off, power on");
    this.state = { ...this.state, tones: {}, fault: null, status: "running" };
    this.toneEnds.clear();
    this.machine.reset();
    this.start();
  }

  eraseMemory() {
    this.eeprom.fill(255);
    this.state = { ...this.state, saved: false };
    this.add("note", "EEPROM erased");
    this.publish();
  }

  send(line: string) {
    if (!this.machine || this.state.status !== "running") return;
    this.add("in", line);
    this.machine.send(`${line}\n`);
    this.tick();
  }

  /** An arrow, so parts can be handed it directly. */
  setInput = (pin: number, value: number | null) => {
    this.inputs.set(pin, value);
    this.machine?.setInput(pin, value);
  };

  /** Stops the clock. Call when the board leaves the page. */
  halt = () => clearInterval(this.timer);

  private start() {
    this.last = performance.now();
    this.timer = setInterval(this.tick, TICK_MS);
    this.tick();
  }

  private tick = () => {
    const { machine } = this;
    if (!machine) return;
    const now = performance.now();
    machine.advance(Math.min(MAX_STEP_MS, Math.max(1, now - this.last)) * 1000);
    this.last = now;
    for (const [pin, end] of this.toneEnds) {
      if (end > machine.now) continue;
      this.toneEnds.delete(pin);
      const tones = { ...this.state.tones };
      delete tones[pin];
      this.state = { ...this.state, tones };
      this.dirty = true;
    }
    if (machine.fault) {
      this.halt();
      this.state = { ...this.state, status: "stopped", fault: machine.fault };
      this.dirty = true;
    }
    if (this.dirty || this.state.pins === OFF.pins) this.publish();
  };

  private onEvent = (event: BoardEvent) => {
    this.dirty = true;
    if (event.kind === "tx") this.print(event.text);
    else if (event.kind === "pin") {
      if (event.value > 0 && !this.state.rose.has(event.pin)) this.state = { ...this.state, rose: new Set(this.state.rose).add(event.pin) };
    } else if (event.kind === "eeprom") this.state = { ...this.state, saved: true };
    else if (event.kind === "tone") {
      const tones = { ...this.state.tones };
      this.toneEnds.delete(event.pin);
      if (event.hz > 0) {
        tones[event.pin] = event.hz;
        if (event.ms > 0) this.toneEnds.set(event.pin, event.at + event.ms * 1000);
      }
      else delete tones[event.pin];
      this.state = { ...this.state, tones };
    }
  };

  private print(text: string) {
    for (const part of text.replaceAll("\r", "").split(/(\n)/)) {
      if (part === "\n") {
        if (!this.openLine) this.add("out", "");
        this.openLine = false;
      } else if (part) {
        const { lines } = this.state;
        const tail = lines.at(-1);
        if (this.openLine && tail?.kind === "out") {
          const next = { ...tail, text: (tail.text + part).slice(0, MAX_LINE) };
          this.state = { ...this.state, lines: [...lines.slice(0, -1), next] };
        } else {
          this.add("out", part.slice(0, MAX_LINE));
          this.openLine = true;
        }
      }
    }
  }

  private add(kind: SerialLine["kind"], text: string) {
    if (kind !== "out") this.openLine = false;
    this.state = { ...this.state, lines: [...this.state.lines, { id: this.nextId++, kind, text }].slice(-MAX_LINES) };
    this.dirty = true;
  }

  private publish() {
    this.dirty = false;
    this.state = { ...this.state, pins: this.machine ? [...this.machine.pins] : OFF.pins };
    this.listeners.forEach((listener) => listener());
  }
}
