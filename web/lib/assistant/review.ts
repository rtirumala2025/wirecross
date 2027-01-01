/** Reads a sketch and points out common slips. Rules, not guesses: each one names the line it saw. */
import { parseSketch, SketchError } from "@/lib/sim/parse";

export interface Tip {
  line: number;
  title: string;
  why: string;
  /** A reference card that says more. */
  card?: string;
}

/** Blanks out comments, and text if asked, so positions stay the same. */
function plain(source: string, keepText: boolean): string {
  return source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (match) =>
    match[0] === "/" || !keepText ? match.replace(/[^\n"']/g, " ") : match,
  );
}

/** Cards about weaknesses rather than mistakes in the code. */
export const WEAKNESSES = ["hide-secret", "limit-guesses", "random"];

const SECRET_NAME = /(pass|secret|key|code|pin|token|credential)/i;

export function reviewSketch(source: string): Tip[] {
  try {
    parseSketch(source);
  } catch (error) {
    if (!(error instanceof SketchError)) throw error;
    return [{ line: error.line, title: error.message, why: "The board cannot start until this is fixed. Look at the end of the line above it too.", card: "missing-semicolon" }];
  }

  const bare = plain(source, false);
  const withText = plain(source, true);
  const lineAt = (index: number) => source.slice(0, index).split("\n").length;
  const tips: Tip[] = [];
  const add = (index: number, title: string, why: string, card?: string) => tips.push({ line: lineAt(index), title, why, card });

  for (const match of bare.matchAll(/\b(?:if|while)\s*\(\s*\w+\s*=(?!=)/g)) {
    add(match.index, "This stores a value instead of comparing", "One = sets the variable, so the condition no longer depends on what it was. Use == to compare.", "equals");
  }

  const serial = /\bSerial\.(?!begin)\w+/.exec(bare);
  if (serial && !/\bSerial\.begin\s*\(/.test(bare)) add(serial.index, "Serial is used but never started", "Add Serial.begin(9600) to setup().", "nothing-prints");

  const modes = new Map([...bare.matchAll(/\bpinMode\s*\(\s*(\w+)\s*,\s*(\w+)/g)].map(([, pin, mode]) => [pin, mode]));
  // A pin set in a loop or through a parameter cannot be followed by name.
  const named = (pin: string) => /^\d+$|^A\d$/.test(pin) || new RegExp(`\\b(?:const|#define|byte|int)\\b[^;(\\n]*\\b${pin}\\b`).test(bare);
  const told = new Set<string>();
  for (const match of bare.matchAll(/\bdigital(Write|Read)\s*\(\s*(\w+)\s*[,)]/g)) {
    const [, action, pin] = match;
    if (told.has(pin) || !named(pin)) continue;
    const mode = modes.get(pin);
    if (action === "Write" && mode !== "OUTPUT" && !modes.has("i")) {
      told.add(pin);
      add(match.index, `Pin ${pin} is written but not set as an output`, `Add pinMode(${pin}, OUTPUT) to setup(). Without it a real pin barely lights an LED.`, "outputs");
    }
    if (action === "Read" && mode === "INPUT") {
      told.add(pin);
      add(match.index, `Pin ${pin} may float`, `With INPUT, the pin reads at random when nothing drives it. For a button to ground, use INPUT_PULLUP.`, "button");
    }
  }

  const readLine = /\.readString(?:Until)?\s*\(/.exec(bare);
  if (readLine && !/\.trim\s*\(/.test(bare)) add(readLine.index, "The typed line is not trimmed", "Many terminals add a hidden return character, and then the text never matches. Call trim() on it.", "read-line");

  for (const match of bare.matchAll(/\b(?:int|byte|unsigned int)\s+\w+\s*=\s*(?:millis|micros)\s*\(/g)) {
    add(match.index, "This type is too small for a time", "An int overflows after about 32 seconds of millis(). Use unsigned long.", "millis");
  }

  const draws = /\brandom\s*\(/.exec(bare);
  if (draws && !/\brandomSeed\s*\(/.test(bare)) add(draws.index, "random() repeats after every restart", "An attacker who restarts the board sees the same numbers again. Seed it, and do not count on it for real security.", "random");

  const secrets = [...withText.matchAll(/\b(?:String|char)\s*\*?\s*(\w+)\s*(?:\[\w*\])?\s*=\s*"[^"]+"/g)].map(([, name]) => name).filter((name) => SECRET_NAME.test(name));
  for (const name of secrets) {
    for (const printed of bare.matchAll(new RegExp(`\\bSerial\\.print(?:ln|f)?\\s*\\([^;]*\\b${name}\\b(?!\\.length)`, "g"))) add(printed.index, `${name} is sent out of the serial port`, "Anyone who can reach the port can read it. Say only whether it worked.", "hide-secret");
    const compared = new RegExp(`(?:==|!=)\\s*${name}\\b|\\b${name}\\s*(?:==|!=)|\\b(?:strcmp|equals)\\s*\\([^;]*\\b${name}\\b`).exec(bare);
    if (!compared) continue;
    if (!/(tries|try|attempt|fail|lock(?:ed|out)|wrong|miss|strike)\w*\s*(?:\+\+|\+=|=)|\+\+\s*\w*(tries|attempt|fail|wrong|miss|strike)/i.test(bare)) {
      add(compared.index, "Nothing slows down guessing", "A computer can try thousands of codes. Count the wrong ones and pause after a few.", "limit-guesses");
    }
  }

  return tips.sort((a, b) => a.line - b.line);
}
