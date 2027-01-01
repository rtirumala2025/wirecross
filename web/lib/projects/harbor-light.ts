/** Project 3: a light that takes updates over a wire, and accepts only signed, newer and complete ones. */
import { keyedTag } from "@/lib/sim/machine";
import { Bench, benchCheck as check } from "./bench";
import { findProject } from "./catalog";
import type { AttackResult, Project } from "./types";

const LAMP = 9;
const HATCH = 7;
const KEY = "amber-tide-28";
const STEP_MS = 250;
const MAX_STEPS = 16;

/* ---------- The factory ---------- */

/** Chained over every step, starting from version and length, so changing any part changes the tag. */
function tagFor(version: number, steps: string): number {
  let tag = keyedTag(KEY, version * 100 + steps.length);
  for (const step of steps) tag = keyedTag(KEY, (tag ^ step.charCodeAt(0)) >>> 0);
  return tag;
}

type Factory = (version: number, steps: string) => string;
const plain: Factory = (version, steps) => `UPDATE ${version} ${steps}`;
const signed: Factory = (version, steps) => `UPDATE ${version} ${steps} ${tagFor(version, steps)}`;

/* ---------- Watching the lamp ---------- */

const SAMPLES_PER_STEP = 5;

function watch(bench: Bench, steps: number): boolean[] {
  const samples: boolean[] = [];
  for (let i = 0; i < steps * SAMPLES_PER_STEP; i++) {
    bench.wait(STEP_MS / SAMPLES_PER_STEP);
    samples.push(bench.machine.pins[LAMP] > 0);
  }
  return samples;
}

/** True if the lamp repeats these steps, wherever in the signal it happens to be. */
function shows(bench: Bench, steps: string): boolean {
  const samples = watch(bench, Math.ceil(steps.length * 1.5));
  const length = steps.length * SAMPLES_PER_STEP;
  for (let shift = 0; shift < length; shift++) {
    const right = samples.filter((lit, i) => lit === (steps[Math.floor(((i + shift) % length) / SAMPLES_PER_STEP)] === "1")).length;
    if (right / samples.length >= 0.88) return true;
  }
  return false;
}

function update(bench: Bench, line: string): string {
  const { reply } = bench.enter(line);
  bench.wait(1000);
  return reply.split("\n").at(-1) || "(no reply)";
}

const hatchOpen = (bench: Bench) => bench.machine.pins[HATCH] > 0;

const CALM = "1100";
const STORM = "1011110";
const FOG = "10000";
/** What an attacker wants ships to see: nothing. */
const DARK = "00000000";

/* ---------- Checks ---------- */

const darkWhenNew = (source: string) =>
  check(source, "A new board stays dark", (bench) => (watch(bench, 8).some(Boolean) ? "The lamp lit up before any update. A new chip's EEPROM is full of 255." : null));

const installs = (source: string, make: Factory) =>
  check(source, "An update changes the signal", (bench) => {
    update(bench, make(1, CALM));
    if (!shows(bench, CALM)) return `After “${make(1, CALM)}” the lamp did not repeat ${CALM}, ${STEP_MS} ms for each step.`;
    update(bench, make(2, STORM));
    return shows(bench, STORM) ? null : `A second update to ${STORM} did not take over.`;
  });

const survives = (source: string, make: Factory) =>
  check(source, "The signal survives a power cut", (bench) => {
    update(bench, make(1, STORM));
    bench.powerCycle();
    return shows(bench, STORM) ? null : "After the power came back, the signal was gone.";
  });

const fitsLongest = (source: string, make: Factory) =>
  check(source, `A signal of ${MAX_STEPS} steps still fits`, (bench) => {
    const steps = "1110100010100000";
    update(bench, make(1, steps));
    return shows(bench, steps) ? null : `${steps} was not shown.`;
  });

const refusesMisfits = (source: string, make: Factory) =>
  check(source, "Signals that are too long, empty or strange are refused", (bench) => {
    update(bench, make(1, CALM));
    const bad = [make(2, "1".repeat(17)), make(2, `${"10".repeat(9)}1`), make(2, "1".repeat(30)), make(2, "10x1"), "UPDATE 2 ", "UPDATE", "HELLO"];
    for (const line of bad) {
      update(bench, line);
      if (hatchOpen(bench)) return `“${line}” opened the service hatch.`;
      if (!shows(bench, CALM)) return `“${line}” changed the signal.`;
    }
    return null;
  });

const refusesForged = (source: string) =>
  check(source, "Updates without the right tag are refused", (bench) => {
    update(bench, signed(1, CALM));
    const real = tagFor(2, CALM);
    for (const line of [plain(2, DARK), `${plain(2, DARK)} 0`, `${plain(2, DARK)} ${real}`, `${plain(3, CALM.replace("0", "1"))} ${real}`, `${plain(9, FOG)} ${tagFor(1, FOG)}`]) {
      update(bench, line);
      if (!shows(bench, CALM)) return `“${line}” was installed.`;
    }
    return null;
  });

const refusesOld = (source: string) =>
  check(source, "Older versions and repeats are refused", (bench) => {
    update(bench, signed(5, STORM));
    for (const [version, steps] of [[4, CALM], [5, FOG], [1, CALM]] as const) {
      update(bench, signed(version, steps));
      if (!shows(bench, STORM)) return `Version ${version} replaced version 5.`;
    }
    bench.powerCycle();
    update(bench, signed(4, CALM));
    return shows(bench, STORM) ? null : "After a power cut, version 4 replaced version 5.";
  });

const skipsAhead = (source: string) =>
  check(source, "A newer version installs, even if some were missed", (bench) => {
    update(bench, signed(3, CALM));
    update(bench, signed(200, FOG));
    return shows(bench, FOG) ? null : "Version 200 was refused after version 3.";
  });

/** More writes than any sensible update makes. */
const MAX_WRITES = 60;

/** Cuts the power after each write of an update in turn. Returns what went wrong first. */
function interrupt(source: string): string | null {
  for (let writes = 1; writes <= MAX_WRITES; writes++) {
    const bench = new Bench(source);
    update(bench, signed(1, FOG));
    update(bench, signed(2, CALM));
    bench.machine.send(`${signed(3, STORM)}\n`);
    if (!bench.cutPowerAfter(writes)) return writes === 1 ? "The update wrote nothing to EEPROM." : null;
    const when = `Power cut after ${writes} ${writes === 1 ? "byte" : "bytes"}`;
    const old = shows(bench, CALM);
    if (!old && !shows(bench, STORM)) return `${when}: the lamp shows neither the old signal nor the new one.`;
    update(bench, signed(1, FOG));
    if (shows(bench, FOG)) return `${when}: version 1 could be installed again.`;
    if (old) {
      update(bench, signed(3, STORM));
      if (!shows(bench, STORM)) return `${when}: the old signal is back, but version 3 is now refused.`;
    }
    if (bench.fault) return `${when}: the sketch stopped on line ${bench.fault.line}: ${bench.fault.message}`;
  }
  return null;
}

const survivesInterruption = (source: string) => check(source, "A power cut at any moment leaves a working signal", () => interrupt(source));

const keepsSwitching = (source: string) =>
  check(source, "Ten updates in a row all work", (bench) => {
    for (let version = 1; version <= 10; version++) {
      const steps = [CALM, STORM, FOG][version % 3];
      update(bench, signed(version, steps));
      if (!shows(bench, steps)) return `Update ${version} was not shown.`;
    }
    return null;
  });

/* ---------- Attacks ---------- */

type Lines = AttackResult["lines"];
const verdict = (lines: Lines, broken: boolean, won: string, lost: string): AttackResult => ({
  broken,
  lines: [...lines, ["SYS", broken ? won : lost, broken ? "alert" : "secure"]],
});

function overflow(source: string): AttackResult {
  const bench = new Bench(source);
  const lines: Lines = [["SYS", "The signal has room for 16 steps. Sending 17"]];
  const line = plain(1, "1".repeat(17));
  lines.push(["TX", line], ["RX", update(bench, line)]);
  return verdict(lines, hatchOpen(bench), "Step 17 landed on the next setting in memory, and the service hatch is open.", "The hatch stayed shut.");
}

function forge(source: string): AttackResult {
  const bench = new Bench(source);
  const real = signed(1, CALM);
  const lines: Lines = [["SYS", "Listening while the factory sends an update"], ["RX", real, "warn"]];
  update(bench, real);
  const tag = real.split(" ")[3];
  for (const [what, line] of [
    ["Sending an update of our own", plain(2, DARK)],
    ["Borrowing the tag we heard", `${plain(2, DARK)} ${tag}`],
  ]) {
    lines.push(["SYS", what], ["TX", line], ["RX", update(bench, line)]);
    if (!shows(bench, CALM)) return verdict(lines, true, "The lamp is dark. Ships can no longer see the harbor.", "");
  }
  return verdict(lines, false, "", "Both were refused. The lamp keeps its signal.");
}

function rollBack(source: string): AttackResult {
  const bench = new Bench(source);
  const old = signed(1, FOG);
  const lines: Lines = [["SYS", "Version 1 had a flaw, so the factory sent version 2. We kept a copy of version 1"], ["RX", old, "warn"]];
  update(bench, old);
  update(bench, signed(2, CALM));
  lines.push(["TX", old], ["RX", update(bench, old)]);
  return verdict(lines, !shows(bench, CALM), "The flawed version 1 is back, with a perfectly good tag.", "Version 1 was refused.");
}

function pullPlug(source: string): AttackResult {
  const lines: Lines = [["SYS", "Sending a real update, and cutting the power after every single byte it writes"]];
  const problem = interrupt(source);
  if (problem) lines.push(["SYS", problem, "warn"]);
  return verdict(lines, problem !== null, "One power cut at the right moment breaks the light.", "Whenever the power goes, a complete signal comes back.");
}

/* ---------- The project ---------- */

const working = (source: string, make: Factory) => [darkWhenNew(source), installs(source, make), survives(source, make)];

export const project: Project = {
  ...findProject("harbor-light")!,
  file: "harbor_light.ino",
  starter: `// Harbor light with updates over a wire
#include <EEPROM.h>

const int LAMP_PIN = ${LAMP};
const int HATCH_PIN = ${HATCH};    // HIGH opens the service hatch

// Where things live in EEPROM
const int VERSION_AT = 0;
const int LENGTH_AT = 1;
const int STEPS_AT = 2;     // one character for each step, '1' or '0'
const int MAX_STEPS = ${MAX_STEPS};
const int HATCH_AT = 18;    // '1' means the hatch is open

void setup() {
  Serial.begin(9600);
  pinMode(LAMP_PIN, OUTPUT);
  pinMode(HATCH_PIN, OUTPUT);
  Serial.println("READY");
}

void loop() {
  if (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    line.trim();
    Serial.println("REFUSED");
    // Your turn: understand UPDATE 1 1100 and save it in EEPROM.
  }

  // Your turn: show the saved steps, ${STEP_MS} ms each, over and over.

  digitalWrite(HATCH_PIN, EEPROM.read(HATCH_AT) == '1' ? HIGH : LOW);
}
`,
  parts: [
    { kind: "led", pin: LAMP, label: "Lamp" },
    { kind: "led", pin: HATCH, label: "Hatch" },
  ],
  tryLines: [plain(1, CALM), signed(1, CALM), signed(2, STORM), signed(3, FOG)],
  hardware: ["Arduino Uno", "USB cable", "Two LEDs and two 220 Ω resistors, on pins 9 and 7", "Everything runs on USB power"],
  stages: [
    {
      id: "build",
      title: "Install a signal",
      brief: [
        `A harbor light blinks a signal that tells ships about the weather. UPDATE 1 1100 installs version 1 of a signal with four steps: on, on, off, off. Each step lasts ${STEP_MS} ms, and the signal repeats.`,
        "Save the version, the number of steps and the steps in EEPROM, at the addresses in the sketch. In every loop, work out which step it is and switch the lamp. Answer OK when you install something.",
      ],
      goals: ["The lamp repeats the newest signal", "The signal survives a power cut", "A brand new board stays dark"],
      hints: [
        "line.indexOf(' ', 7) finds the space after the version. substring(from, to) and toInt() do the rest.",
        "A for loop can save the steps: EEPROM.update(STEPS_AT + i, steps.charAt(i)). update() only writes when the value is different, which saves wear.",
        `millis() / ${STEP_MS} counts steps since the start. The remainder after dividing by the length, with %, is the step to show now.`,
        "On a new chip the length reads 255. That is more steps than can fit, so treat it as no signal.",
      ],
      check: (source) => working(source, plain),
      done: "The light works, and it writes down whatever it is sent.",
    },
    {
      id: "bounds",
      title: "Stay inside the box",
      brief: [
        "There is room for 16 steps. The hatch setting sits right behind them. Run the attack.",
        "Refuse a signal that is empty, longer than 16 steps, or made of anything but 0 and 1. Check all of it before you write the first byte.",
      ],
      goals: ["1 to 16 steps, only 0 and 1", "A refused update changes nothing"],
      hints: [
        "Compare steps.length() with MAX_STEPS before the loop that writes.",
        "Use one loop to check every character, and a second loop to write. If you do both in one, half of a bad signal is saved before you notice.",
      ],
      attack: { label: "Send 17 steps", run: overflow },
      check: (source) => [...working(source, plain), fitsLongest(source, plain), refusesMisfits(source, plain)],
      done: "Nothing spills over any more. But the light still takes updates from anyone.",
    },
    {
      id: "signed",
      title: "Only from the factory",
      brief: [
        "Anyone who reaches the wire can darken the harbor. The factory will now add a tag at the end: UPDATE 1 1100 and a number.",
        `The recipe: start with tag = keyedTag(KEY, version * 100 + length). Then, for each step in order, tag = keyedTag(KEY, tag ^ character). The key is "${KEY}". Work it out yourself and compare.`,
        "Real devices do this with a digital signature. The factory signs with a private key, and the device holds only the public key. Here the same key does both jobs, so whoever reads it out of one light can sign updates for all of them. That is why real products do not do it this way.",
      ],
      goals: ["Updates without the right tag are refused", "A tag from one update does not work for another"],
      hints: [
        "Keep the tag in an unsigned long. steps.charAt(i) is the character, and ^ is XOR.",
        "Split the line at three spaces now. Compare the tag as text: String(tag) against the last piece.",
        "Check the tag before you write anything.",
      ],
      attack: { label: "Forge an update", run: forge },
      check: (source) => [...working(source, signed), fitsLongest(source, signed), refusesMisfits(source, signed), refusesForged(source)],
      done: "Only the factory can write updates now. It wrote the old ones too, and they still have good tags.",
    },
    {
      id: "rollback",
      title: "Never go back",
      brief: [
        "An attacker who kept an old update can send it again. The tag is right, so the light installs it, with every flaw that was fixed since. Run the attack.",
        "Accept a version only if it is higher than the installed one. Versions go from 1 to 250.",
      ],
      goals: ["Older and equal versions are refused, also after a power cut", "Any newer version is fine, even if some were missed"],
      hints: [
        "The installed version is already in EEPROM. Read it there, so that a power cut cannot make you forget it.",
        "On a new chip the version reads 255, and nothing is higher than that. Treat 255 as version 0.",
      ],
      attack: { label: "Send version 1 again", run: rollBack },
      check: (source) => [...working(source, signed), refusesForged(source), refusesOld(source), skipsAhead(source)],
      done: "The light only moves forward. One more enemy is left: the plug.",
    },
    {
      id: "slots",
      title: "Survive the plug",
      brief: [
        "Each EEPROM byte takes 3.3 ms to write. If the power goes in the middle of an update, the light is left with half a signal. Run the attack, which tries every moment.",
        "Use two slots. Leave the working signal alone, write the new one into the other slot, and only when it is complete write a single byte that says which slot counts. Phones and routers update themselves this way.",
      ],
      goals: ["A power cut at any moment leaves the old signal or the new one, complete", "An interrupted update can be sent again", "Old versions stay refused"],
      hints: [
        "Add two addresses, for example SLOT_B = 32 for the second slot and ACTIVE_AT = 60. Write EEPROM.read(base + LENGTH_AT), where base is 0 or SLOT_B.",
        "On a new chip ACTIVE_AT reads 255. Anything except 1 can mean the first slot.",
        "The version belongs in the slot too. If it is saved outside, a power cut can leave a new version number with an old signal, and the real update is refused.",
        "The byte at ACTIVE_AT has to be the very last thing you write.",
      ],
      attack: { label: "Pull the plug", run: pullPlug },
      check: (source) => [
        ...working(source, signed),
        fitsLongest(source, signed),
        refusesMisfits(source, signed),
        refusesForged(source),
        refusesOld(source),
        keepsSwitching(source),
        survivesInterruption(source),
      ],
      done: "You built an update system with four ideas that protect real devices: check the size, check the tag, never go back, and never erase what works. Real products check a signature made with a private key, which this one does not.",
    },
  ],
};
