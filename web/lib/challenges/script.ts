/**
 * The small language challenge tests are written in. One step per line:
 *
 *   # Opens with the right PIN     starts a test on a freshly powered board
 *   send 4821                      types a line, then waits 300 ms
 *   hold 4 500                     holds the button on pin 4 for 500 ms
 *   set A0 900                     turns the sensor on A0 to 900
 *   wait 2000                      lets 2000 ms pass
 *   power                          cuts the power and restores it
 *   on 8 / off 8                   pin 8 went high, or stayed low, since the last step
 *   says Welcome                   it printed this since the last step
 *   never 4821                     it has not printed this at any point in the test
 */
import { Bench } from "@/lib/projects/bench";
import type { CheckResult } from "@/lib/projects/types";
import { pinName } from "@/lib/sim/parts";
import { LIMITS, type Win } from "./types";

type Step =
  | { do: "send" | "says" | "never"; text: string }
  | { do: "hold" | "set"; pin: number; value: number }
  | { do: "wait"; value: number }
  | { do: "power" }
  | { do: "on" | "off"; pin: number };

export interface ScriptTest {
  label: string;
  steps: Step[];
}

export class ScriptError extends Error {}

const MAX_TESTS = 12;
const MAX_STEPS = 80;
/** Simulated time for a whole script. */
const MAX_TOTAL_MS = 300_000;
const SEND_MS = 300;

function pinOf(text: string | undefined): number {
  const analog = /^A([0-5])$/i.exec(text ?? "");
  const pin = analog ? 14 + Number(analog[1]) : /^\d{1,2}$/.test(text ?? "") ? Number(text) : NaN;
  if (!(pin >= 2 && pin <= 19)) throw new ScriptError("needs a pin from 2 to 13, or A0 to A5");
  return pin;
}

function numberOf(text: string | undefined, max: number): number {
  if (!/^\d+$/.test(text ?? "") || Number(text) > max) throw new ScriptError(`needs a number from 0 to ${max}`);
  return Number(text);
}

function parseStep(line: string): Step {
  const word = line.split(/\s/, 1)[0].toLowerCase();
  const rest = line.slice(word.length).trim();
  const [first, second] = rest.split(/\s+/);
  switch (word) {
    case "send":
      return { do: "send", text: rest };
    case "says":
    case "never":
      if (!rest) throw new ScriptError("needs the text to look for");
      return { do: word, text: rest };
    case "hold":
      return { do: "hold", pin: pinOf(first), value: numberOf(second, 60_000) };
    case "set":
      return { do: "set", pin: pinOf(first), value: numberOf(second, 1023) };
    case "wait":
      return { do: "wait", value: numberOf(first, 120_000) };
    case "power":
      return { do: "power" };
    case "on":
    case "off":
      return { do: word, pin: pinOf(first) };
    default:
      throw new ScriptError(`“${word.slice(0, 20)}” is not a step. Use send, hold, set, wait, power, on, off, says or never`);
  }
}

/** Throws a ScriptError that names the line. */
export function parseScript(script: string): ScriptTest[] {
  const tests: ScriptTest[] = [];
  let steps = 0;
  let total = 0;
  script.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    if (line.startsWith("#")) {
      tests.push({ label: line.slice(1).trim().slice(0, LIMITS.says) || `Test ${tests.length + 1}`, steps: [] });
      return;
    }
    if (tests.length === 0) tests.push({ label: "Test 1", steps: [] });
    try {
      const step = parseStep(line);
      tests.at(-1)!.steps.push(step);
      total += step.do === "send" ? SEND_MS : step.do === "wait" || step.do === "hold" ? step.value : 0;
    } catch (error) {
      if (error instanceof ScriptError) throw new ScriptError(`Line ${index + 1}: ${error.message}.`);
      throw error;
    }
    steps++;
  });
  if (tests.length > MAX_TESTS || steps > MAX_STEPS) throw new ScriptError(`Keep it to ${MAX_TESTS} tests and ${MAX_STEPS} steps.`);
  if (total > MAX_TOTAL_MS) throw new ScriptError("Keep the waits under 5 minutes in all.");
  const empty = tests.find((test) => test.steps.length === 0);
  if (empty) throw new ScriptError(`“${empty.label}” has no steps.`);
  return tests;
}

export const isExpectation = (step: Step) => ["on", "off", "says", "never"].includes(step.do);

const quote = (text: string) => `“${text.length > 60 ? `${text.slice(0, 60)}…` : text}”`;

interface Played {
  failure: string | null;
  /** Everything printed. */
  text: string;
  /** Pins that went high at any point. */
  rose: Set<number>;
}

/** Plays one test on a fresh board. */
export function play(source: string, steps: Step[]): Played {
  const bench = new Bench(source);
  const rose = new Set<number>();
  let text = "";
  let last: { reply: string; raised: (pin: number) => boolean };
  const saw = (seen: typeof last) => {
    last = seen;
    text += `${seen.reply}\n`;
    for (let pin = 2; pin < 20; pin++) if (seen.raised(pin)) rose.add(pin);
  };
  const stop = (failure: string | null): Played => ({ failure, text, rose });
  const isHigh = (pin: number) => bench.machine.pins[pin] > 0;

  saw(bench.started());
  for (const step of steps) {
    if (step.do === "send") saw(bench.enter(step.text, SEND_MS));
    else if (step.do === "wait") saw(bench.wait(step.value));
    else if (step.do === "power") saw(bench.powerCycle());
    else if (step.do === "set") {
      bench.machine.setInput(step.pin, step.value);
      saw(bench.wait(100));
    } else if (step.do === "hold") {
      bench.machine.setInput(step.pin, 0);
      const during = bench.wait(step.value);
      bench.machine.setInput(step.pin, null);
      const after = bench.wait(50);
      saw({ reply: `${during.reply}\n${after.reply}`, raised: (pin) => during.raised(pin) || after.raised(pin) });
    }
    if (bench.fault) return stop(`The sketch stopped on line ${bench.fault.line}: ${bench.fault.message}`);

    if (step.do === "on" && !last!.raised(step.pin) && !isHigh(step.pin)) return stop(`Pin ${pinName(step.pin)} should have gone on.`);
    if (step.do === "off" && (last!.raised(step.pin) || isHigh(step.pin))) return stop(`Pin ${pinName(step.pin)} should have stayed off.`);
    if (step.do === "says" && !last!.reply.includes(step.text)) {
      return stop(`It should have printed ${quote(step.text)}. It printed ${last!.reply.trim() ? quote(last!.reply.trim()) : "nothing"}.`);
    }
    if (step.do === "never" && text.includes(step.text)) return stop(`It printed ${quote(step.text)}.`);
  }
  return stop(null);
}

export function runTests(source: string, script: string): CheckResult[] {
  return parseScript(script).map(({ label, steps }) => {
    const { failure } = play(source, steps);
    return { label, passed: failure === null, detail: failure ?? "" };
  });
}

/** Did this run beat the board? */
export const beats = (win: Win, rose: ReadonlySet<number>, text: string) => ("on" in win ? rose.has(win.on) : text.includes(win.says));
