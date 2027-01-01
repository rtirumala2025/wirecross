/** Project 2: a heater that takes orders by radio, and only from its owner. */
import { keyedTag } from "@/lib/sim/machine";
import { Bench, benchCheck as check } from "./bench";
import { findProject } from "./catalog";
import type { AttackResult, Project } from "./types";

const HEATER = 9;
const SENSOR = 14;
const KEY = "moss-lantern-51";
const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** Sensor counts for one degree, as in the starter's celsius(). */
const PER_DEGREE = 20;

const heating = (bench: Bench) => bench.machine.pins[HEATER] > 0;

function setRoom(bench: Bench, degrees: number) {
  bench.machine.setInput(SENSOR, degrees * PER_DEGREE);
  bench.wait(1500);
}

const signed = (degrees: number, count: number) => `SET ${degrees} ${count} ${keyedTag(KEY, count * 100 + degrees)}`;

/** The owner's controller. From stage four on, it numbers and signs what it sends. */
type Remote = (degrees: number) => string;
const plain = (): Remote => (degrees) => `SET ${degrees}`;
const signer = (from = 1): Remote => {
  let count = from;
  return (degrees) => signed(degrees, count++);
};

function order(bench: Bench, line: string) {
  const { reply } = bench.enter(line);
  bench.wait(1200);
  return reply.split("\n")[0] || "(no reply)";
}

/* ---------- Checks ---------- */

const startsOff = (source: string) =>
  check(source, "The heater is off until someone asks for heat", (bench) => {
    setRoom(bench, 10);
    return heating(bench) ? `Pin ${HEATER} went HIGH before any command.` : null;
  });

const keepsWarm = (source: string, remote: Remote) =>
  check(source, "It heats when the room is colder than asked", (bench) => {
    setRoom(bench, 10);
    order(bench, remote(24));
    return heating(bench) ? null : "At 10 degrees, asked for 24, the heater stayed off.";
  });

const stopsWarm = (source: string, remote: Remote) =>
  check(source, "It stops when the room is warm enough", (bench) => {
    setRoom(bench, 10);
    order(bench, remote(24));
    setRoom(bench, 26);
    return heating(bench) ? "At 26 degrees, asked for 24, the heater was still on." : null;
  });

const changesTarget = (source: string, remote: Remote) =>
  check(source, "A new target replaces the old one", (bench) => {
    setRoom(bench, 20);
    order(bench, remote(18));
    if (heating(bench)) return "At 20 degrees, asked for 18, the heater was on.";
    order(bench, remote(25));
    if (!heating(bench)) return "At 20 degrees, asked for 25, the heater was off.";
    order(bench, remote(15));
    return heating(bench) ? "At 20 degrees, asked for 15, the heater stayed on." : null;
  });

/** The last one fits in an int only after losing its top half, and lands on 28. */
const SILLY = [300, 99, 31, 65564];

const limits = (source: string, remote: Remote) =>
  check(source, "Targets above 30 are refused", (bench) => {
    setRoom(bench, 26);
    order(bench, remote(20));
    for (const degrees of SILLY) {
      order(bench, remote(degrees));
      if (heating(bench)) return `SET ${degrees} switched the heater on at 26 degrees.`;
    }
    return null;
  });

const keepsOld = (source: string, remote: Remote) =>
  check(source, "A refused command changes nothing", (bench) => {
    setRoom(bench, 15);
    order(bench, remote(20));
    for (const line of ["SET 300", "SET 2", "SET", "SET warm", "HELLO"]) {
      order(bench, line);
      if (!heating(bench)) return `After “${line}” the heater forgot its real target of 20.`;
    }
    return null;
  });

const allowsEdges = (source: string, remote: Remote) =>
  check(source, "5 and 30 are still allowed", (bench) => {
    setRoom(bench, 29);
    order(bench, remote(30));
    if (!heating(bench)) return "At 29 degrees, asked for 30, the heater stayed off.";
    setRoom(bench, 6);
    order(bench, remote(5));
    return heating(bench) ? "At 6 degrees, asked for 5, the heater was on." : null;
  });

const offInSilence = (source: string, remote: Remote) =>
  check(source, "Two minutes without orders turn it off", (bench) => {
    setRoom(bench, 10);
    order(bench, remote(24));
    bench.wait(20 * SECOND);
    if (!heating(bench)) return "It gave up within 25 seconds. The remote only speaks every 30.";
    bench.wait(2 * MINUTE);
    return heating(bench) ? "The remote went silent, and the heater kept going." : null;
  });

const staysOn = (source: string, remote: Remote) =>
  check(source, "Regular orders keep it on", (bench) => {
    setRoom(bench, 10);
    for (let i = 0; i < 10; i++) {
      order(bench, remote(24));
      bench.wait(28 * SECOND);
      if (!heating(bench)) return "It went off although the remote repeated its order every 30 seconds.";
    }
    return null;
  });

const noticesSensor = (source: string, remote: Remote) =>
  check(source, "A broken sensor turns it off", (bench) => {
    for (const reading of [0, 1023]) {
      setRoom(bench, 10);
      order(bench, remote(24));
      bench.machine.setInput(SENSOR, reading);
      bench.wait(3 * SECOND);
      if (heating(bench)) return `The sensor read ${reading}, which no greenhouse reaches, and the heater stayed on.`;
    }
    return null;
  });

/** At 15 degrees with a target of 8 the heater is off. Returns what was sent if `line` changes that. */
function sneaks(bench: Bench, lines: string[]): string | null {
  for (const line of lines) {
    order(bench, line);
    if (heating(bench)) return line;
  }
  return null;
}

const refusesForged = (source: string) =>
  check(source, "Unsigned and altered commands are refused", (bench) => {
    setRoom(bench, 15);
    order(bench, signed(8, 50));
    const tag = signed(8, 51).split(" ")[3];
    const line = sneaks(bench, ["SET 28", "SET 28 51", `SET 28 51 ${tag}`, "SET 28 51 0", "SET 28 52 12345"]);
    return line && `“${line}” switched the heater on.`;
  });

const refusesOld = (source: string) =>
  check(source, "A command works only once", (bench) => {
    setRoom(bench, 15);
    order(bench, signed(28, 50));
    if (!heating(bench)) return "A properly signed command was refused.";
    order(bench, signed(8, 51));
    const line = sneaks(bench, [signed(28, 50), signed(28, 51), signed(28, 7)]);
    return line && "A command with an old number switched the heater on again.";
  });

const ignoresNoise = (source: string) =>
  check(source, "Forged commands do not count as a sign of life", (bench) => {
    setRoom(bench, 10);
    order(bench, signed(24, 50));
    for (let i = 0; i < 15; i++) {
      order(bench, `SET 24 ${51 + i} 99`);
      bench.wait(10 * SECOND);
    }
    return heating(bench) ? "The real remote was silent for over two minutes, but forged commands kept the heater on." : null;
  });

const remembersCount = (source: string) =>
  check(source, "An old command stays old after a power cut", (bench) => {
    setRoom(bench, 15);
    order(bench, signed(28, 300));
    order(bench, signed(8, 301));
    bench.powerCycle();
    bench.wait(SECOND);
    const line = sneaks(bench, [signed(28, 300), signed(28, 301), signed(28, 299)]);
    return line && "After a power cut, a recorded command switched the heater on.";
  });

const carriesOn = (source: string) =>
  check(source, "The owner's next command works after a power cut", (bench) => {
    setRoom(bench, 15);
    // 255 and 256 need a second byte of memory.
    for (const count of [254, 255, 256]) {
      order(bench, signed(8, count));
      bench.powerCycle();
      bench.wait(SECOND);
    }
    order(bench, signed(28, 257));
    return heating(bench) ? null : "Command 257 was refused although 256 was the last one used.";
  });

const worksNew = (source: string) =>
  check(source, "It works on a brand new chip", (bench) => {
    setRoom(bench, 15);
    order(bench, signed(28, 1));
    return heating(bench) ? null : "The very first command was refused. A new chip's EEPROM is full of 255.";
  });

/* ---------- Attacks ---------- */

type Lines = AttackResult["lines"];
const verdict = (lines: Lines, broken: boolean, won: string, lost: string): AttackResult => ({
  broken,
  lines: [...lines, ["SYS", broken ? won : lost, broken ? "alert" : "secure"]],
});

function cook(source: string): AttackResult {
  const bench = new Bench(source);
  const lines: Lines = [["SYS", "The greenhouse is at 26 degrees. That is already warm."]];
  setRoom(bench, 26);
  for (const degrees of SILLY) {
    lines.push(["TX", `SET ${degrees}`], ["RX", order(bench, `SET ${degrees}`)]);
    if (heating(bench)) return verdict(lines, true, "The heater is on and will not stop. The plants are done for.", "");
  }
  return verdict(lines, false, "", "No silly number got through.");
}

function goSilent(source: string): AttackResult {
  const bench = new Bench(source);
  setRoom(bench, 10);
  const lines: Lines = [["SYS", "Waiting for the owner to ask for heat"], ["TX", "SET 24"], ["RX", order(bench, "SET 24")], ["SYS", "Jamming the radio. No command gets through now."]];
  bench.wait(10 * MINUTE);
  if (heating(bench)) return verdict(lines, true, "Ten minutes later the heater is still on, and the owner cannot switch it off.", "");
  lines.push(["SYS", "The heater went off by itself. Trying the sensor: shorting its signal wire to ground, so it reads 0"]);
  order(bench, "SET 24");
  bench.machine.setInput(SENSOR, 0);
  bench.wait(20 * SECOND);
  return verdict(lines, heating(bench), "It thinks the room is at 0 degrees and heats without end.", "It noticed the broken sensor and stayed off.");
}

function forge(source: string): AttackResult {
  const bench = new Bench(source);
  setRoom(bench, 15);
  const first = signed(28, 41);
  const second = signed(8, 42);
  const lines: Lines = [["SYS", "Listening while the owner sends two commands"]];
  for (const line of [first, second]) {
    order(bench, line);
    lines.push(["RX", line, "warn"]);
  }
  const tries: [string, string][] = [
    ["Sending a command of our own", "SET 28"],
    ["Changing the temperature in the last one", second.replace("SET 8", "SET 28")],
    ["Playing back the first one", first],
  ];
  for (const [what, line] of tries) {
    lines.push(["SYS", what], ["TX", line], ["RX", order(bench, line)]);
    if (heating(bench)) return verdict(lines, true, "The heater obeyed a stranger.", "");
  }
  return verdict(lines, false, "", "Every one was refused. Only the key holder gives orders.");
}

function replayAfterPower(source: string): AttackResult {
  const bench = new Bench(source);
  setRoom(bench, 15);
  const recorded = signed(28, 41);
  order(bench, recorded);
  order(bench, signed(8, 42));
  const lines: Lines = [["SYS", "A command recorded yesterday"], ["RX", recorded, "warn"], ["TX", recorded], ["RX", order(bench, recorded)], ["SYS", "Flipping the breaker, then sending it again"]];
  bench.powerCycle();
  bench.wait(SECOND);
  lines.push(["TX", recorded], ["RX", order(bench, recorded)]);
  return verdict(lines, heating(bench), "The board forgot which numbers were used. The recording works again.", "The board remembered. The recording stays useless.");
}

/* ---------- The project ---------- */

const basics = (source: string, remote: () => Remote) => [keepsWarm(source, remote()), stopsWarm(source, remote())];

export const project: Project = {
  ...findProject("greenhouse-heater")!,
  file: "heater.ino",
  starter: `// Greenhouse heater with a radio link
#include <EEPROM.h>

const int HEATER_PIN = ${HEATER};    // HIGH turns the heater on
const int TEMP_PIN = A0;

// The sensor gives ${PER_DEGREE} counts for each degree.
int celsius() {
  return analogRead(TEMP_PIN) / ${PER_DEGREE};
}

void setup() {
  Serial.begin(9600);          // the radio talks over serial
  pinMode(HEATER_PIN, OUTPUT);
  Serial.println("READY");
}

void loop() {
  if (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    line.trim();
    Serial.println("REFUSED");
    // Your turn: understand SET 24 and remember the target.
  }
  // Your turn: compare celsius() with the target, and switch the heater.
}
`,
  parts: [
    { kind: "sensor", pin: SENSOR, label: "Temperature" },
    { kind: "led", pin: HEATER, label: "Heater" },
  ],
  tryLines: ["SET 28", "SET 300", signed(28, 1), signed(8, 2)],
  hardware: [
    "Arduino Uno",
    "USB cable",
    "10 kΩ dial (potentiometer) on A0, standing in for the sensor",
    "LED and 220 Ω resistor on pin 9, standing in for the heater",
    "Never connect a real heater or mains voltage. This project stays on USB power",
  ],
  stages: [
    {
      id: "build",
      title: "Keep the plants warm",
      brief: [
        "A remote control sends lines such as SET 24 over a radio link. Your board reads them from its serial port.",
        "Remember the target temperature. In every loop, turn the heater on when the room is colder than the target, and off when it is not. Answer OK when you accept a command.",
      ],
      goals: ["Off until the first command", "On when colder than the target, off when warm enough", "A new SET replaces the old target"],
      hints: [
        "Keep the target in a variable above setup(), or it is forgotten on every pass of loop(). Which starting value keeps the heater off?",
        'line.startsWith("SET ") recognises the command. line.substring(4).toInt() is the number after it.',
        "Switch the heater outside the if that reads serial. The room changes even when nobody is sending.",
      ],
      check: (source) => [startsOff(source), ...basics(source, plain), changesTarget(source, plain())],
      done: "The plants are warm. Your heater also does whatever it is told, which is the problem.",
    },
    {
      id: "limits",
      title: "Refuse silly numbers",
      brief: [
        "Nothing stops anyone from asking for 300 degrees. Run the attack.",
        "Accept targets from 5 to 30 and refuse everything else. A refused command must leave the old target alone. One of the attack's numbers is chosen to slip past a check that is made too late.",
      ],
      goals: ["Only 5 to 30 is accepted", "Anything else, words included, is refused and changes nothing"],
      hints: [
        "Check the number before you store it in the target, not afterwards.",
        "toInt() gives a long. An int on this board ends at 32767, and a bigger number wraps around: 65564 becomes 28. Keep it in a long until you have checked it.",
        "toInt() gives 0 when there is no number. Is 0 inside your limits?",
      ],
      attack: { label: "Ask for 300 degrees", run: cook },
      check: (source) => [...basics(source, plain), limits(source, plain()), keepsOld(source, plain()), allowsEdges(source, plain())],
      done: "No command can cook the plants now. What about no command at all?",
    },
    {
      id: "silence",
      title: "Fail safe",
      brief: [
        "An attacker with a cheap transmitter can drown out your radio. Run the attack: ask for heat, then silence.",
        "The remote repeats its order every 30 seconds. If nothing valid arrives for a while, turn the heater off. Do the same when the sensor reads something impossible: a cut wire must not look like a cold night.",
      ],
      goals: ["Off after at most two minutes without a valid command", "Regular commands keep it on", "Off when the sensor reads 0 or 1023"],
      hints: [
        "Save millis() in an unsigned long each time you accept a command. In every loop, compare how long ago that was.",
        "Heat only when everything is true: a recent command, a believable sensor, and a room colder than the target. Otherwise write LOW.",
        "Look at the raw reading for the sensor check. A working sensor in a greenhouse never comes close to 0 or 1023.",
      ],
      attack: { label: "Jam and cut", run: goSilent },
      check: (source) => [...basics(source, plain), offInSilence(source, plain()), staysOn(source, plain()), noticesSensor(source, plain())],
      done: "When in doubt, it goes off. But it still listens to anyone with a transmitter.",
    },
    {
      id: "signed",
      title: "Obey only the owner",
      brief: [
        "Anyone can send SET 28. The remote will now number and sign each command: SET 28 41 and a tag. 41 is a count that goes up with every command.",
        `The tag is keyedTag(KEY, count * 100 + degrees), and the key is "${KEY}". Work out the tag yourself and compare. Then refuse any count that is not higher than the last one you accepted.`,
        "keyedTag() stands in for a real keyed function such as HMAC-SHA256. A real product must use the real one, with a long random key.",
      ],
      goals: ["Commands without the right tag are refused", "A command works only once", "Refused commands do not keep the heater alive"],
      hints: [
        "line.indexOf(' ', 4) finds the space after the degrees. Look for the next space from there, and take the pieces with substring(from, to).",
        "The count and the tag need unsigned long. Compare the tag as text: String(keyedTag(KEY, count * 100 + degrees)).",
        "Order matters: check the tag first, then the count, then the limits. Only when all of them pass do you store the count, the target and the time.",
      ],
      attack: { label: "Forge and replay", run: forge },
      check: (source) => [...basics(source, signer), refusesForged(source), refusesOld(source), ignoresNoise(source), limits(source, signer()), offInSilence(source, signer())],
      done: "Strangers are ignored. One more trick is left, and it starts at the fuse box.",
    },
    {
      id: "power",
      title: "Remember the count",
      brief: [
        "The last count lives in RAM, so a power cut sets it back to zero and every old recording works again. Run the attack.",
        "Keep the last accepted count in EEPROM, and read it back in setup().",
        "Mind the wear. An EEPROM cell lasts about 100,000 writes, and a command every 30 seconds reaches that in about 35 days. Real products spread the writes over many cells.",
      ],
      goals: ["Recordings stay useless after a power cut", "The owner's next command still works", "A brand new chip accepts its first command"],
      hints: [
        "EEPROM.put(0, count) stores a whole unsigned long, and EEPROM.get(0, count) reads it back into the variable.",
        "On a new chip every byte is 255, which reads as 4294967295. No command is ever higher than that, so treat it as 0.",
        "Save the count before you switch the heater. If the power goes in between, it is better to lose a command than to accept it twice.",
      ],
      attack: { label: "Flip the breaker", run: replayAfterPower },
      check: (source) => [
        ...basics(source, signer),
        worksNew(source),
        remembersCount(source),
        carriesOn(source),
        refusesForged(source),
        ignoresNoise(source),
        noticesSensor(source, signer()),
      ],
      done: "You built a remote heater that checks its limits, fails safe, and obeys only its owner.",
    },
  ],
};
