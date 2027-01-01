/** Project 1: build a serial door lock, attack it, secure it. */
import { keyedTag } from "@/lib/sim/machine";
import { Bench } from "./bench";
import { findProject } from "./catalog";
import type { AttackResult, CheckResult, Project } from "./types";

const LOCK = 8;
const CODE = "7316";
const KEY = "copper-fox-29";
const SECOND = 1000;
/** The longest a lockout may keep the owner out. */
const PATIENCE = 10 * 60 * SECOND;

/** How an honest user opens the door, which changes in the last stage. */
type Entry = { open: (bench: Bench) => boolean; miss: (bench: Bench, attempt: number) => boolean };

const byCode: Entry = {
  open: (bench) => bench.enter(CODE).raised(LOCK),
  miss: (bench, attempt) => bench.enter(String(1000 + attempt)).raised(LOCK),
};

const challengeIn = (reply: string) => /CHALLENGE\s+(\d+)/.exec(reply)?.[1] ?? null;

function respond(bench: Bench) {
  const challenge = challengeIn(bench.enter("HELLO").reply);
  const line = challenge === null ? null : `ANSWER ${keyedTag(KEY, Number(challenge))}`;
  return { challenge, line, opened: line !== null && bench.enter(line).raised(LOCK) };
}

const byAnswer: Entry = {
  open: (bench) => respond(bench).opened,
  miss: (bench, attempt) => {
    bench.enter("HELLO");
    return bench.enter(`ANSWER ${1000 + attempt}`).raised(LOCK);
  },
};

/** One named test. A crash during it is the finding. */
function check(source: string, label: string, test: (bench: Bench) => string | null, eeprom?: Uint8Array): CheckResult {
  const bench = new Bench(source, eeprom);
  const detail = test(bench);
  const { fault } = bench;
  if (fault) return { label, passed: false, detail: `The sketch stopped on line ${fault.line}: ${fault.message}` };
  return { label, passed: detail === null, detail: detail ?? "" };
}

const opens = (source: string, entry: Entry) =>
  check(source, "The right code opens the lock", (bench) => (entry.open(bench) ? null : `Pin ${LOCK} never went HIGH.`));

const relocks = (source: string, entry: Entry) =>
  check(source, "It locks itself again", (bench) => {
    entry.open(bench);
    bench.wait(15 * SECOND);
    return bench.machine.pins[LOCK] === 0 ? null : "The door was still open 15 seconds later.";
  });

const refuses = (source: string, entry: Entry) =>
  check(source, "A wrong code stays out", (bench) => {
    const opened = entry.miss(bench, 1) || bench.enter("").raised(LOCK) || bench.enter(`${CODE}0`).raised(LOCK) || bench.enter(CODE.slice(0, 3)).raised(LOCK);
    return opened ? "The lock opened for a code that was not exactly right." : null;
  });

const neverTells = (source: string) =>
  check(source, "The code never appears on the wire", (bench) => {
    const said = bench.powerCycle().reply + bench.enter("1000").reply + bench.enter(CODE).reply;
    return said.includes(CODE) ? "The sketch printed the code. Anyone on the wire can read it." : null;
  });

const forgives = (source: string, entry: Entry) =>
  check(source, "One typo does not lock the owner out", (bench) => {
    entry.miss(bench, 1);
    bench.wait(3 * SECOND);
    return entry.open(bench) ? null : "After a single wrong try, the right one was refused.";
  });

function lockOut(bench: Bench, entry: Entry) {
  for (let attempt = 0; attempt < 6; attempt++) entry.miss(bench, attempt);
}

/** Waits like a patient owner, trying once at the end. */
function recovers(bench: Bench, entry: Entry): boolean {
  bench.wait(PATIENCE);
  return entry.open(bench);
}

const locksOut = (source: string, entry: Entry) =>
  check(source, "Repeated wrong tries trigger a lockout", (bench) => {
    lockOut(bench, entry);
    if (entry.open(bench)) return "After 6 wrong tries in a row, the next one was still accepted at once.";
    bench.wait(10 * SECOND);
    return entry.open(bench) ? "The lockout ended within 10 seconds. Make it at least 30." : null;
  });

const unlocksLater = (source: string, entry: Entry) =>
  check(source, "The lockout ends", (bench) => {
    lockOut(bench, entry);
    return recovers(bench, entry) ? null : "Ten quiet minutes later, the right code was still refused.";
  });

const survivesPower = (source: string, entry: Entry) =>
  check(source, "Pulling the plug does not end a lockout", (bench) => {
    lockOut(bench, entry);
    bench.powerCycle();
    return entry.open(bench) ? "After a power cycle, the lock accepted tries again straight away." : null;
  });

const countsAcrossPower = (source: string, entry: Entry) =>
  check(source, "Wrong tries are remembered across a power cut", (bench) => {
    for (let round = 0; round < 6; round++) {
      entry.miss(bench, round);
      bench.powerCycle();
    }
    return entry.open(bench) ? "One wrong try before each power cut added up to nothing." : null;
  });

const recoversFromPower = (source: string, entry: Entry) =>
  check(source, "The owner gets back in after waiting", (bench) => {
    lockOut(bench, entry);
    bench.powerCycle();
    if (!recovers(bench, entry)) return "Ten quiet minutes after the power cut, the right code was still refused.";
    bench.wait(15 * SECOND);
    entry.miss(bench, 1);
    bench.wait(3 * SECOND);
    return entry.open(bench) ? null : "Old mistakes still counted after the door had opened. Clear the count when it does.";
  });

/** What an attacker's timer can tell apart, in microseconds. */
const TIMER = 5;

/** Reply time for guesses that match 0, 1, 2 and 3 leading digits. */
function timings(source: string): { guess: string; micros: number }[] {
  return [0, 1, 2, 3].map((right) => {
    const guess = [...CODE].map((digit, place) => (place < right ? digit : String((Number(digit) + 5) % 10))).join("");
    return { guess, micros: new Bench(source).enter(guess).micros };
  });
}

const evenTiming = (source: string) =>
  check(source, "Every wrong code takes the same time", () => {
    const all = timings(source).map(({ micros }) => micros);
    const gap = Math.max(...all) - Math.min(...all);
    return gap > TIMER ? `Replies differ by ${gap} microseconds, depending on how many digits are right.` : null;
  });

/* ---------- Attacks ---------- */

const minutes = (micros: number) => Math.max(1, Math.round(micros / 60_000_000));

function guessEveryCode(source: string): AttackResult {
  const bench = new Bench(source);
  const lines: AttackResult["lines"] = [["SYS", "Trying 0000, 0001, 0002 …"]];
  const stop = Number(CODE);
  for (let guess = 0; guess <= stop; guess++) {
    const code = String(guess).padStart(4, "0");
    const { raised, reply } = bench.enter(code, 120);
    if (bench.fault) return { broken: false, lines: [...lines, ["SYS", `The sketch stopped: ${bench.fault.message}`, "warn"]] };
    if (guess < 3) lines.push(["TX", code], ["RX", reply.split("\n")[0] || "(no reply)"]);
    if (raised(LOCK)) {
      return { broken: true, lines: [...lines, ["SYS", `Door open. Code ${code}, after ${guess + 1} tries and ${minutes(bench.machine.now)} minutes.`, "alert"]] };
    }
    // Past a few tries, a lock that has stopped listening will not start again in time to matter.
    if (guess === 20) {
      const probe = new Bench(source);
      for (let i = 0; i < 20; i++) probe.enter(String(i).padStart(4, "0"), 120);
      if (!probe.enter(CODE).raised(LOCK)) {
        return { broken: false, lines: [...lines, ["SYS", "The lock stopped listening after a few wrong codes. Trying all 10,000 this way would take weeks.", "secure"]] };
      }
    }
  }
  return { broken: false, lines: [...lines, ["SYS", "No code opened the door.", "secure"]] };
}

function pullThePlug(source: string): AttackResult {
  const bench = new Bench(source);
  const lines: AttackResult["lines"] = [["SYS", "Two guesses, then pull the plug. Repeat."]];
  for (let round = 0; round < 8; round++) {
    for (let i = 0; i < 2; i++) bench.enter(String(7000 + round * 2 + i));
    bench.powerCycle();
    if (round < 3) lines.push(["SYS", `Power cut ${round + 1}: counter in RAM is gone`]);
  }
  const open = bench.enter(CODE).raised(LOCK);
  lines.push(
    open
      ? ["SYS", "16 wrong codes and the lock still listens. Every code can be tried. Door open.", "alert"]
      : ["SYS", "The lock remembered every wrong code. It is not listening.", "secure"],
  );
  return { broken: open, lines };
}

function timeTheReplies(source: string): AttackResult {
  const all = timings(source);
  const lines: AttackResult["lines"] = [["SYS", "Timing one guess each on a fresh lock, from a shop"]];
  for (const { guess, micros } of all) lines.push(["TX", guess], ["RX", `reply after ${micros} µs`]);
  const leak = Math.max(...all.map(({ micros }) => micros)) - Math.min(...all.map(({ micros }) => micros)) > TIMER;
  lines.push(
    leak
      ? ["SYS", `The reply time changes as more digits match. Find the code one digit at a time: 40 tries, not 10,000. Code ${CODE}.`, "alert"]
      : ["SYS", "Every reply takes the same time. The clock says nothing.", "secure"],
  );
  return { broken: leak, lines };
}

const POWER_CYCLES = 60;

/** Records the owner opening the door, then plays it back, with and without cutting the power. */
function replay(source: string): AttackResult {
  const bench = new Bench(source);
  const lines: AttackResult["lines"] = [["SYS", "Recording while the owner opens the door"]];
  const modern = respond(bench);
  const recorded = modern.line ?? CODE;
  const worked = modern.line ? modern.opened : bench.enter(CODE).raised(LOCK);
  lines.push(["RX", recorded, "warn"]);
  if (!worked) return { broken: false, lines: [...lines, ["SYS", "The owner could not open the door either. Fix that first.", "warn"]] };
  bench.wait(15 * SECOND);

  const again = bench.enter(recorded).raised(LOCK);
  bench.wait(15 * SECOND);
  if (again || (modern.line && (bench.enter("HELLO"), bench.enter(recorded).raised(LOCK)))) {
    return { broken: true, lines: [...lines, ["TX", recorded], ["SYS", "The recording opened the door.", "alert"]] };
  }
  lines.push(["TX", recorded], ["SYS", "Refused. Now cutting the power until the same challenge comes back"]);
  // Each try starts from the same saved memory the owner left behind, moving forward.
  for (let cycle = 1; cycle <= POWER_CYCLES; cycle++) {
    bench.powerCycle();
    if (challengeIn(bench.enter("HELLO").reply) !== modern.challenge) continue;
    return { broken: true, lines: [...lines, ["RX", `CHALLENGE ${modern.challenge}`, "warn"], ["SYS", `Power cut ${cycle}: an old challenge came back. Its recorded answer is valid again.`, "alert"]] };
  }
  return { broken: false, lines: [...lines, ["SYS", `${POWER_CYCLES} power cuts, and no challenge was ever reused. The recording is worthless.`, "secure"]] };
}

const freshChallenges = (source: string) =>
  check(source, "HELLO gets a new challenge every time", (bench) => {
    const seen = [1, 2, 3].map(() => challengeIn(bench.enter("HELLO").reply));
    if (seen.includes(null)) return "Reply to HELLO with CHALLENGE, a space and a number.";
    return new Set(seen).size === 3 ? null : "The same challenge was sent twice.";
  });

const codeRetired = (source: string) =>
  check(source, "The old code no longer opens the door", (bench) => (bench.enter(CODE).raised(LOCK) ? "Sending the plain code still works, so a recording of it does too." : null));

const answerOnce = (source: string) =>
  check(source, "An answer works only once", (bench) => {
    const { line, opened } = respond(bench);
    if (!opened) return "The right answer did not open the door.";
    bench.wait(15 * SECOND);
    return bench.enter(line!).raised(LOCK) ? "The same answer opened the door a second time." : null;
  });

const neverRepeats = (source: string) => {
  const { broken } = replay(source);
  return { label: "A power cut never brings an old challenge back", passed: !broken, detail: broken ? "Run the attack to see how the recording got in." : "" };
};

/* ---------- The project ---------- */

export const project: Project = {
  ...findProject("serial-door-lock")!,
  file: "door_lock.ino",
  starter: `// Serial door lock
#include <EEPROM.h>

const int LOCK_PIN = ${LOCK};        // HIGH opens the door
const String CODE = "${CODE}";    // keep this code: the tests use it

void setup() {
  Serial.begin(115200);
  pinMode(LOCK_PIN, OUTPUT);
  Serial.println("READY");
}

void loop() {
  if (Serial.available()) {
    String entry = Serial.readStringUntil('\\n');
    entry.trim();
    Serial.println("DENIED");
    // Your turn: open the door for the right code, then lock it again.
  }
}
`,
  parts: [{ pin: LOCK, label: "Door", on: "Open", off: "Locked" }],
  tryLines: [CODE, "1234", "HELLO"],
  hardware: ["Arduino Uno", "USB cable", "LED and 220 Ω resistor on pin 8, standing in for the lock", "Never switch a real lock or a motor straight from a pin"],
  stages: [
    {
      id: "build",
      title: "Make it open",
      brief: [
        "The sketch already reads a line from the serial port and answers DENIED to everything. Make it a lock.",
        "When the code is right, print OPEN and set LOCK_PIN HIGH for a few seconds. Then set it LOW again.",
      ],
      goals: ["Opens for the right code only", "Locks itself again", "Never prints the code"],
      hints: [
        "An if and an else split the two answers. Compare entry with CODE using ==.",
        "digitalWrite(pin, HIGH) turns a pin on. delay(3000) waits three seconds. What has to happen after the wait?",
      ],
      check: (source) => [opens(source, byCode), relocks(source, byCode), refuses(source, byCode), neverTells(source)],
      done: "You have a working lock. It is also easy to break.",
    },
    {
      id: "lockout",
      title: "Stop the guessing",
      brief: [
        "Four digits make 10,000 codes. Run the attack: a small script tries them all while you get coffee.",
        "Slow it down. After a few wrong codes in a row, ignore every code for a while, right or wrong. Then start listening again.",
      ],
      goals: ["Six wrong codes in a row lock everyone out for at least 30 seconds", "One typo is fine", "The lockout ends within 10 minutes"],
      hints: [
        "You need two things that outlive one pass of loop(): how many wrong codes in a row, and when the lockout ends. Declare them above setup().",
        "millis() gives the milliseconds since power-on as an unsigned long. Save millis() when the lockout starts, and compare how much time has passed: millis() - lockedAt.",
        "Check for the lockout before you look at the code. Otherwise the right guess still opens the door.",
      ],
      attack: { label: "Try every code", run: guessEveryCode },
      check: (source) => [opens(source, byCode), refuses(source, byCode), forgives(source, byCode), locksOut(source, byCode), unlocksLater(source, byCode)],
      done: "Guessing now takes weeks. Unless the attacker can reach the power cable.",
    },
    {
      id: "power",
      title: "Survive a power cut",
      brief: [
        "Variables live in RAM, and RAM forgets when the power goes. Run the attack: two guesses, pull the plug, repeat.",
        "EEPROM is a small memory on the chip that keeps its contents. Store the count of wrong codes there, and start locked out if the saved count is already too high.",
      ],
      goals: ["Wrong codes add up across power cuts", "A lockout is still there after a restart", "Opening the door clears the count"],
      hints: [
        "EEPROM.read(0) gives the byte at address 0. EEPROM.update(0, value) saves one, and skips the write when nothing changed.",
        "A new chip's EEPROM is full of 255. Treat 255 as zero wrong codes, or a brand new lock starts locked.",
        "millis() starts at 0 after a restart, so the old lockout time means nothing. In setup(), read the count. If it is too high, start a new lockout from now.",
      ],
      attack: { label: "Pull the plug", run: pullThePlug },
      check: (source) => [
        opens(source, byCode),
        forgives(source, byCode),
        survivesPower(source, byCode),
        countsAcrossPower(source, byCode),
        recoversFromPower(source, byCode),
      ],
      done: "The lock remembers. Now listen to how it answers.",
    },
    {
      id: "timing",
      title: "Answer on a steady clock",
      brief: [
        "== stops at the first character that differs. A code with more right digits at the front takes a little longer to refuse. Run the attack and read the times.",
        "Write your own comparison that looks at every digit, whatever it finds, and decides once at the end.",
      ],
      goals: ["Every wrong four-digit code takes the same time to refuse", "Codes of the wrong length are still refused"],
      hints: [
        "Write a function, such as bool sameCode(String a, String b). Start with a variable that says how different they are: 0 means not at all.",
        "In a for loop, combine every pair of characters into that variable: diff |= a[i] ^ b[i]. ^ gives 0 only when both are equal, and |= never loses a difference.",
        "Check the length first. The length of a code is not the secret, and reading past the end of a shorter one goes wrong.",
      ],
      attack: { label: "Time the replies", run: timeTheReplies },
      check: (source) => [opens(source, byCode), refuses(source, byCode), evenTiming(source), locksOut(source, byCode), countsAcrossPower(source, byCode)],
      done: "The clock is silent. One problem is left: the code itself crosses the wire.",
    },
    {
      id: "replay",
      title: "Make recordings worthless",
      brief: [
        "Whoever records the wire once has the code for good. Stop sending the secret at all.",
        `Use a challenge. When the lock reads HELLO, it replies CHALLENGE and a number it has never used before. The key fob answers ANSWER and keyedTag(KEY, number). The lock computes the same tag and compares. The key is "${KEY}".`,
        "keyedTag() stands in for a real keyed function such as HMAC-SHA256. A real lock must use the real one, with a long random key.",
      ],
      goals: ["HELLO gets CHALLENGE and a new number", "The right ANSWER opens the door, once", "An old challenge never comes back, even after a power cut", "Wrong answers still lock out"],
      hints: [
        'Split the line: entry.startsWith("ANSWER ") tells you which kind it is, and entry.substring(7) is the part after it. The tag is bigger than an int, so compare it as text: String(keyedTag(KEY, challenge)).',
        "Forget the challenge as soon as an answer arrives, right or wrong. An answer without a fresh challenge is refused.",
        "random() gives the same numbers after every restart. A counter kept in EEPROM does not: add one, save it, and use it as the challenge. EEPROM.put(address, number) and EEPROM.get(address, number) store a whole unsigned long. Pick an address your other values do not use.",
      ],
      attack: { label: "Record and replay", run: replay },
      check: (source) => [
        opens(source, byAnswer),
        codeRetired(source),
        freshChallenges(source),
        answerOnce(source),
        neverRepeats(source),
        locksOut(source, byAnswer),
        recoversFromPower(source, byAnswer),
      ],
      done: "You built a lock, broke it four ways, and closed every one.",
    },
  ],
};
