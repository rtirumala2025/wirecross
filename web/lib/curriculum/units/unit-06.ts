/** Unit 6: Automotive & Industrial. Plain data; see docs/LAB_AUTHORING_GUIDE.md. */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

export const labs: LabSpec[] = [
  {
    slug: "can-bus-spoofing",
    unitId: "u6",
    order: 1,
    title: "CAN Bus Spoofing",
    shortTitle: "CAN",
    tags: ["CAN"],
    difficulty: "intro",
    xp: 100,
    brief: {
      context: "A body controller unlocks the doors whenever it sees CAN ID 0x244. Any node on the bus can send that ID.",
      attack: "Watch the bus, then forge the unlock frame from the diagnostic port.",
      defense: "Accept only frames that are authentic and fresh.",
      start: { nodeId: "ecu", label: "Inspect the door controller" },
    },
    nodes: [
      { id: "head", kind: "raspberry-pi", title: "Infotainment", role: "Legitimate sender", x: 0, y: 0, interfaces: ["CAN · 500k"], details: [{ label: "Sends", value: "0x244" }] },
      { id: "ecu", kind: "arduino", title: "Door ECU", role: "Controls the locks", x: 420, y: 0, status: "vulnerable", interfaces: ["CAN · 500k"], details: [{ label: "Firmware", value: "body_ecu.ino" }] },
      { id: "obd", kind: "host", title: "OBD-II dongle", role: "Your diagnostic tap", x: 420, y: 300, interfaces: ["can0"], details: [{ label: "Tools", value: "candump, cansend" }] },
    ],
    edges: [
      { id: "can-link", from: "head", to: "ecu", protocol: "CAN 2.0A", label: "CAN", status: "vulnerable", active: true },
      { id: "obd-link", from: "ecu", to: "obd", protocol: "OBD-II on the same bus", label: "OBD", active: false },
    ],
    hardening: { nodeIds: ["ecu"], edgeIds: ["can-link"] },
    actions: [
      {
        id: "candump",
        label: "candump the Bus",
        traffic: ["obd-link"],
        lines: [
          ["TX", "$ candump can0"],
          ["RX", "can0  244  [1]  00", "warn"],
          ["RX", "can0  244  [1]  01", "warn"],
          ["RX", "can0  3E9  [2]  00 41"],
        ],
        patchedLines: [
          ["TX", "$ candump can0"],
          ["RX", "can0  244  [8]  00 00 00 2A 9F 11 C3 70", "secure"],
        ],
      },
      {
        id: "spoof",
        label: "Spoof the Unlock Frame",
        traffic: ["obd-link"],
        lines: [
          ["TX", "$ cansend can0 244#01"],
          ["RX", "ECU: doors unlocked", "alert"],
          ["RX", "FLAG{can_trusts_everyone}", "alert"],
        ],
        patchedLines: [
          ["TX", "$ cansend can0 244#01"],
          ["RX", "ECU: authentication failed, frame dropped", "secure"],
        ],
      },
    ],
    challenge: { label: "Flag from the ECU", format: "flag", answer: "FLAG{can_trusts_everyone}", success: "Correct. CAN has no idea who sent a frame." },
    patch: {
      file: "body_ecu.ino",
      language: "c",
      starter: r`// cmd, counter and mac travel in one CAN FD frame.
// Unlocks the doors on CAN ID 0x244.
// Provided by the lab: cmac(cmd, counter) returns the
// keyed MAC for a frame.
uint32_t lastCounter = 0;

void unlockDoors() {
  digitalWrite(LED_BUILTIN, HIGH);
}

void onFrame(uint32_t id, uint8_t cmd, uint32_t counter, uint32_t mac) {
  if (id == 0x244 && cmd == 0x01) {
    unlockDoors();
  }
}
`,
      success: "Patched. Forged and repeated frames are dropped.",
      rules: [
        {
          id: "authentic",
          label: "Forged frames are rejected",
          kind: "gate",
          action: { call: "unlockDoors" },
          facts: [r`^mac==cmac\(\w*cmd\w*,\w*(?:counter|ctr|seq|nonce|last)\w*\)$`],
          fail: "The doors can unlock without a matching authentication code.",
        },
        {
          id: "fresh",
          label: "Recorded frames cannot be replayed",
          kind: "gate",
          action: { call: "unlockDoors" },
          fresh: "counter|nonce|seq|last",
          fail: "A captured frame can still unlock the doors.",
        },
        {
          id: "no-bypass",
          label: "Nothing else drives the lock output",
          kind: "gate",
          action: { write: "(?:LED_BUILTIN|13)" },
          facts: [r`^mac==cmac\(`],
          vacuous: true,
          fail: "Another line can unlock the doors without the checks.",
        },
        { id: "unlocks", label: "Genuine requests still unlock", kind: "require", patterns: [r`unlockDoors\s*\(\s*\)\s*;`], fail: "Nothing unlocks the doors any more." },
        { id: "proven-first", label: "Nothing is remembered before the sender is proven", kind: "forbid", patterns: [r`\blastCounter\s*=\s*counter\s*;[^}]*?(?:\bmac\s*[!=]=|[!=]=\s*cmac\s*\()`], fail: "The counter is stored before the frame is verified, so one forged frame locks out the real sender." },
        { id: "no-rewind", label: "The counter never goes back", kind: "forbid", patterns: [r`(?<!0x[Ff]{8}\s*\)\s*\{?\s*)(?:[;{}]|\belse\b|\))\s*lastCounter\s*=\s*\d+\s*;`], fail: "Setting the counter back to a fixed value makes old frames valid again." },
      ],
    },
    coach: [
      "CAN is a room where everyone shouts and nobody signs their name. If you cannot control who speaks, what can a listener check about what was said?",
      "Look at what the forged frame contained compared with what the controller tests. Which of the handler's parameters does it never look at?",
      "Verify a keyed code over the command and a counter, require the counter to advance and remember it. Filtering at a gateway helps too, but the receiver should not trust the bus.",
    ],
    debrief: {
      summary: "A message ID is not an identity. Authentication has to be added on top of CAN.",
      realWorld: "In 2015 Miller and Valasek remotely reached a Jeep Cherokee's CAN bus and controlled vehicle functions, leading to a recall of 1.4 million vehicles.",
      cwe: { id: "CWE-345", name: "Insufficient Verification of Data Authenticity" },
    },
  },
  {
    slug: "modbus-coil-injection",
    unitId: "u6",
    order: 2,
    title: "Modbus Coil Injection",
    shortTitle: "Modbus",
    tags: ["Modbus"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A water pump PLC speaks Modbus TCP through a gateway that accepts writes from any address. Modbus itself has no login.",
      attack: "Read the coils, then force a pump on.",
      defense: "Restrict who can reach the gateway and who may write, denying everything else.",
      start: { nodeId: "gateway", label: "Inspect the gateway" },
    },
    nodes: [
      { id: "attacker", kind: "host", title: "Your laptop", role: "On the plant network", x: 0, y: 0, interfaces: ["TCP"], details: [{ label: "Address", value: "10.20.0.77" }] },
      { id: "gateway", kind: "router", title: "Modbus gateway", role: "TCP to PLC", x: 420, y: 0, status: "vulnerable", interfaces: ["TCP 502"], details: [{ label: "OT interface", value: "10.20.0.2" }] },
      { id: "plc", kind: "arduino", title: "Pump PLC", role: "Coils drive pumps", x: 420, y: 300, interfaces: ["RS-485"], details: [{ label: "HMI", value: "10.20.0.10" }] },
    ],
    edges: [
      { id: "tcp-link", from: "attacker", to: "gateway", protocol: "Modbus TCP 502", label: "MODBUS", status: "vulnerable", active: true },
      { id: "rtu-link", from: "gateway", to: "plc", protocol: "Modbus RTU", label: "RTU", status: "vulnerable", active: false },
    ],
    hardening: { nodeIds: ["gateway"], edgeIds: ["tcp-link", "rtu-link"] },
    actions: [
      {
        id: "read",
        label: "Read Coils",
        lines: [
          ["TX", "FC01 read coils 0-3"],
          ["RX", "coils: 1 0 0 0", "warn"],
        ],
        patchedLines: [
          ["TX", "FC01 read coils 0-3"],
          ["RX", "gateway: source not permitted, connection dropped", "secure"],
        ],
      },
      {
        id: "force",
        label: "Force Coil On",
        traffic: ["rtu-link"],
        lines: [
          ["TX", "FC05 write coil 1 = ON", "warn"],
          ["RX", "PUMP 2: running, no operator request", "alert"],
          ["RX", "HMI banner: FLAG{modbus_has_no_login}", "alert"],
        ],
        patchedLines: [
          ["TX", "FC05 write coil 1 = ON", "warn"],
          ["RX", "gateway: source not permitted, connection dropped", "secure"],
        ],
      },
    ],
    challenge: { label: "Flag from the HMI", format: "flag", answer: "FLAG{modbus_has_no_login}", success: "Correct. Any client that can reach port 502 can move equipment." },
    patch: {
      file: "modbus_gateway.conf",
      language: "conf",
      starter: `# Gateway in front of the pump PLC.
listen = 0.0.0.0:502
allow_clients = any
write_clients = any
default_action = allow
`,
      success: "Patched. Only the control room can reach or write to the PLC.",
      rules: [
        { id: "bind", label: "The service listens on the control network only", kind: "require", scope: "text", patterns: [r`^(?![\s\S]*listen[ \t]*=[ \t]*(?:0\.0\.0\.0|\*|::))(?=(?:[\s\S]*\n)?[ \t]*listen[ \t]*=[ \t]*\d{1,3}(?:\.\d{1,3}){3}:\d+)`], fail: "Give listen as one address and port, such as address:502." },
        { id: "clients", label: "Only known hosts may connect", kind: "require", scope: "text", patterns: [r`^(?![\s\S]*allow_clients[ \t]*=[^\n]*(?:any|\*|(?<![\d.])0\.0\.0\.0(?![\d.])|10\.20\.0\.77(?!\d)|/(?:\d|1\d|2[0-7])(?!\d)))(?=(?:[\s\S]*\n)?[ \t]*allow_clients[ \t]*=[ \t]*\d)`], fail: "The attacker's address, or a whole network containing it, can still connect." },
        { id: "writers", label: "Only named hosts may write", kind: "require", scope: "text", patterns: [r`^(?![\s\S]*write_clients[ \t]*=(?![ \t]*(?:none|10\.20\.0\.10(?:/32)?)[ \t]*(?:\n|$)))(?=(?:[\s\S]*\n)?[ \t]*write_clients[ \t]*=)`], fail: "Writes are open to more than the one operator station." },
        { id: "default-deny", label: "Everything else is denied", kind: "directive", key: "default_action", allowed: ["deny", "drop", "reject"], fail: "Unlisted traffic is still allowed." },
      ],
    },
    coach: [
      "Some protocols were designed for a locked room and simply trust whoever speaks. If the protocol cannot ask who you are, what around it can?",
      "Look at your own address in the topology and at which addresses the gateway accepts. Reading and writing are different risks and have separate settings.",
      "Bind to the control network, list the few hosts allowed to connect, narrow further the hosts allowed to change state, and make denial the default.",
    ],
    debrief: {
      summary: "When a protocol has no authentication, the network around it must enforce who may speak.",
      realWorld: "In January 2024 the FrostyGoop malware sent Modbus TCP commands that disrupted heating for hundreds of buildings in Lviv, Ukraine.",
      cwe: { id: "CWE-306", name: "Missing Authentication for Critical Function" },
    },
  },
  {
    slug: "uds-seed-key",
    unitId: "u6",
    order: 3,
    title: "Diagnostic Seed and Key",
    shortTitle: "UDS",
    tags: ["CAN"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "An engine controller unlocks reprogramming through UDS Security Access. It always sends the same seed, and the expected key is that seed XORed with a constant.",
      attack: "Watch one dealer session on the CAN bus and unlock the controller yourself.",
      defense: "Issue an unpredictable seed, verify a keyed MAC of it, and limit failures.",
      start: { nodeId: "ecu", label: "Inspect the controller" },
    },
    nodes: [
      { id: "tool", kind: "host", title: "Your CAN adapter", role: "Diagnostic client", x: 0, y: 0, interfaces: ["OBD-II"], details: [{ label: "Access", value: "Read and write" }] },
      { id: "ecu", kind: "arduino", title: "Engine controller", role: "UDS server", x: 420, y: 0, status: "vulnerable", interfaces: ["CAN 500k"], details: [{ label: "Firmware", value: "ecu.c" }] },
    ],
    edges: [{ id: "can", from: "tool", to: "ecu", protocol: "CAN · ISO-TP · UDS", label: "UDS", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["ecu"], edgeIds: ["can"] },
    actions: [
      {
        id: "unlock",
        label: "Request Security Access",
        traffic: ["can"],
        lines: [
          ["TX", "27 01  requestSeed"],
          ["RX", "67 01 12 34 56 78", "warn"],
          ["SYS", "Same seed as last week's dealer capture, key = seed XOR 5A5A5A5A"],
          ["TX", "27 02 48 6E 0C 22"],
          ["RX", "67 02  unlocked: FLAG{seed_key_was_just_xor}", "alert"],
        ],
        patchedLines: [
          ["TX", "27 01  requestSeed"],
          ["RX", "67 01 e9 04 b7 2c"],
          ["TX", "27 02 48 6E 0C 22"],
          ["RX", "7F 27 35  invalidKey", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{seed_key_was_just_xor}", success: "Correct. One recording was the whole secret." },
    patch: {
      file: "ecu.c",
      language: "c",
      starter: r`// Provided by the lab: hwRandom32() returns a
// hardware random number, and
// cmac32(DEVICE_KEY, value) returns a keyed MAC.
uint32_t seed = 0x12345678;

void onRequestSeed() {
  sendSeed(seed);
}

void onSendKey(uint32_t key) {
  if (key == (seed ^ 0x5A5A5A5A)) {
    unlockEcu();
  } else {
    sendNegative(0x35);
  }
}
`,
      success: "Patched. Each seed is new and only a holder of the device key can answer it.",
      rules: [
        { id: "random", label: "Every request gets a new seed", kind: "require", patterns: [r`\bonRequestSeed\s*\([^)]*\)\s*\{[^}]*\bseed\s*=\s*(?:trng|hwRandom|secureRandom|randomFromHardware|esp_random|\w*(?:Trng|TRNG|HwRandom)\w*)\w*\s*\(`, r`\bonRequestSeed\s*\([^)]*\)\s*\{[^}]*\b(\w+)\s*=\s*(?:trng|hwRandom|secureRandom|randomFromHardware|esp_random|\w*(?:Trng|TRNG|HwRandom)\w*)\w*\s*\([^}]*\bseed\s*=\s*\1\b`], fail: "The seed is not drawn from a hardware random source when it is requested." },
        { id: "mac", label: "Only a keyed MAC unlocks", kind: "gate", action: { call: "unlockEcu" }, facts: [r`^key==\w*(?:cmac|hmac)\w*\(.*\bseed\b.*\)$`], fail: "Unlocking is not tied to a keyed MAC of the seed." },
        { id: "limited", label: "Guessing is limited", kind: "require", patterns: [r`\b(?=\w*?(?:fail|attempt|tries|wrong))\w+\s*(?:\+\+|\+=)|\+\+\s*(?=\w*?(?:fail|attempt|tries|wrong))\w+`, r`\b((?=\w*?(?:fail|attempt|strike|tries|retry|bad|wrong|miss|error))\w+)\s*=\s*\1\s*\+`], flags: "i", fail: "Wrong keys are not counted." },
        { id: "every-time", label: "Every request draws a new seed", kind: "forbid", patterns: [r`\bif\s*\([^;{}]*\)\s*(?:\{\s*)?seed\s*=`, r`\bonRequestSeed\s*\([^)]*\)\s*\{[^}]*\bseed\s*=\s*(?:0x[0-9A-Fa-f]+|\d+)`], fail: "Some requests reuse a seed: draw one unconditionally and never overwrite it with a constant." },
        { id: "enforced", label: "Too many failures lock the service", kind: "gate", action: { call: "unlockEcu" }, facts: [r`^(?=\w*?(?:fail|attempt|strike|tries|retry|retries|bad|wrong|miss|error))\w+<=?(?:\d+|(?=\w*?(?:max|limit))\w+)$`, r`^(?:millis\(\)|now)>=?\w*(?:lock|until|backoff|next)\w*$`, r`^(?:millis\(\)|now)-\w+>=?\w+$`], fail: "Failures are counted, but nothing stops the next guess." },
      ],
    },
    coach: [
      "A lock that asks the same riddle every time only needs to be overheard once. What would make yesterday's answer useless?",
      "Look at when the seed gets its value, and whether knowing the arithmetic is the same as knowing a secret.",
      "Draw a fresh random seed for each request, accept only the output of a keyed message authentication function over it, and back off after repeated wrong answers.",
    ],
    debrief: {
      summary: "A fixed seed and reversible arithmetic give no real authentication.",
      realWorld: "Weak seed-key schemes in vehicle controllers have been reverse engineered to unlock reflashing.",
      cwe: { id: "CWE-1390", name: "Weak Authentication" },
    },
  },
  {
    slug: "fail-safe-heater",
    unitId: "u6",
    order: 4,
    title: "Fail-safe on Silence",
    shortTitle: "Failsafe",
    tags: ["CAN", "Firmware"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A kiln controller turns its heater on and off as the supervisor commands. If the commands stop arriving, it carries on doing the last thing it was told.",
      attack: "Send one 'heater on', then silence the bus and watch the temperature climb.",
      defense: "Switch the heater off when commands go quiet, and let a watchdog reset a hung controller.",
      start: { nodeId: "kiln", label: "Inspect the controller" },
    },
    nodes: [
      { id: "plc", kind: "raspberry-pi", title: "Supervisor", role: "Sends heater commands", x: 0, y: 0, interfaces: ["CAN"], details: [{ label: "Period", value: "1 second" }] },
      { id: "kiln", kind: "arduino", title: "Kiln controller", role: "Drives the heater relay", x: 420, y: 0, status: "vulnerable", interfaces: ["CAN", "D8 relay"], details: [{ label: "Firmware", value: "kiln.ino" }] },
    ],
    edges: [{ id: "can", from: "plc", to: "kiln", protocol: "CAN · 250k", label: "CAN", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["kiln"], edgeIds: ["can"] },
    actions: [
      {
        id: "silence",
        label: "Command On, Then Jam",
        traffic: ["can"],
        lines: [
          ["TX", "0x210 HEATER ON"],
          ["SYS", "Bus held dominant, supervisor cannot transmit", "warn"],
          ["RX", "temp 612 C, relay ON", "warn"],
          ["RX", "temp 1240 C, relay ON  FLAG{silence_kept_it_burning}", "alert"],
        ],
        patchedLines: [
          ["TX", "0x210 HEATER ON"],
          ["SYS", "Bus held dominant, supervisor cannot transmit", "warn"],
          ["RX", "no command for 3000 ms, relay OFF", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{silence_kept_it_burning}", success: "Correct. Losing the supervisor left the heat on." },
    patch: {
      file: "kiln.ino",
      language: "c",
      starter: r`#include <avr/wdt.h>

const int HEATER_PIN = 8;
const unsigned long TIMEOUT_MS = 3000;

void setup() {
  pinMode(HEATER_PIN, OUTPUT);
  canBegin(250000);
}

void loop() {
  Command command;
  if (canRead(command)) {
    digitalWrite(HEATER_PIN, command.heaterOn ? HIGH : LOW);
  }
}
`,
      success: "Patched. Silence now means off, and a hung loop reboots.",
      rules: [
        { id: "timeout", label: "Silence is noticed", kind: "require", roots: ["setup", "loop"], patterns: [r`(?:millis\s*\(\s*\)|\bnow)\s*-\s*\w+\s*\)?\s*>=?\s*TIMEOUT_MS`, r`(?:(?:millis\s*\(\s*\)|\bnow)\s*-\s*\w+\s*\)?\s*>=?\s*(?:TIMEOUT_MS|\d{3,5}\b)|\b(\w+)\s*=\s*(?:millis\s*\(\s*\)|now)\s*-\s*\w+\s*;[\s\S]*?\bif\s*\(\s*\1\s*>=?\s*(?:TIMEOUT_MS|\d{3,5}\b))`], fail: "Nothing measures how long it has been since the last command." },
        { id: "stamp", label: "Each command restarts the clock", kind: "require", roots: ["setup", "loop"], patterns: [r`canRead\s*\(\s*command\s*\)\s*\)\s*\{[^}]*\b\w+\s*=\s*(?:millis\s*\(\s*\)|now\b)`], fail: "The time of the last command is never recorded." },
        { id: "off", label: "A stale command turns the heater off", kind: "require", roots: ["setup", "loop"], patterns: [r`(?:millis\s*\(\s*\)|\bnow)\s*-\s*\w+\s*\)?\s*>=?\s*TIMEOUT_MS\s*\)\s*\{?[^}]*digitalWrite\s*\(\s*HEATER_PIN\s*,\s*LOW\s*\)`, r`(?:millis\s*\(\s*\)|\bnow)\s*-\s*\w+\s*\)?\s*>=?\s*TIMEOUT_MS\s*\)\s*(?:\{\s*)?(\w+)\s*=\s*false\b[\s\S]*?digitalWrite\s*\(\s*HEATER_PIN\s*,\s*\1\b`, r`\b(\w+)\s*=\s*\(?\s*(?:millis\s*\(\s*\)|\bnow)\s*-\s*\w+\s*\)?\s*>=?\s*TIMEOUT_MS[\s\S]*?\bif\s*\(\s*\1\s*\)\s*(?:\{\s*)?digitalWrite\s*\(\s*HEATER_PIN\s*,\s*LOW\b`, r`(?:(?:millis\s*\(\s*\)|\bnow)\s*-\s*\w+\s*\)?\s*>=?\s*(?:TIMEOUT_MS|\d{3,5}\b)|\b(\w+)\s*=\s*(?:millis\s*\(\s*\)|now)\s*-\s*\w+\s*;[\s\S]*?\bif\s*\(\s*\1\s*>=?\s*(?:TIMEOUT_MS|\d{3,5}\b))\s*\)\s*\{?[^}]*digitalWrite\s*\(\s*HEATER_PIN\s*,\s*LOW`, r`\bvoid\s+(\w+)\s*\(\s*\)\s*\{[^{}]*digitalWrite\s*\(\s*HEATER_PIN\s*,\s*LOW[^{}]*\}[\s\S]*?(?:millis\s*\(\s*\)|\bnow)\s*-\s*\w+\s*\)?\s*>=?\s*(?:TIMEOUT_MS|\d{3,5})\s*\)\s*(?:\{\s*)?\1\s*\(`], fail: "The timeout does not switch the heater off." },
        { id: "watchdog", label: "A hung controller restarts", kind: "require", roots: ["setup", "loop"], patterns: [r`wdt_enable\s*\([\s\S]*wdt_reset\s*\(|wdt_reset\s*\([\s\S]*wdt_enable\s*\(`], fail: "If the loop locks up, the relay stays where it was." },
        { id: "one-stamp", label: "Only a command restarts the clock", kind: "forbid", roots: ["loop"], patterns: [r`\b(\w+)\s*=\s*millis\s*\(\s*\)[\s\S]*?\b\1\s*=\s*millis\b`], fail: "The clock is also restarted without a new command, so silence is never noticed." },
        { id: "armed", label: "The watchdog stays on", kind: "forbid", patterns: [r`\bwdt_disable\s*\(`], fail: "wdt_disable() switches the watchdog off again." },
        { id: "always", label: "Silence is checked even with no messages", kind: "forbid", patterns: [r`canRead\s*\(\s*command\s*\)\s*\)\s*\{(?:[^{}]|\{[^{}]*\})*(?:TIMEOUT_MS|millis\s*\(\s*\)\s*-)`], fail: "The silence check only runs when a message arrives. Move it outside if (canRead(command))." },
        { id: "window", label: "The limit is a few seconds", kind: "forbid", patterns: [r`\bTIMEOUT_MS\s*=?\s*\d{6,}`], fail: "A limit that long never triggers in practice." },
      ],
    },
    coach: [
      "A train driver's handle stops the train if they let go. What should this controller do when its driver goes silent?",
      "Follow what the loop does on an iteration where no message arrives.",
      "Remember when the last good command came. If too long has passed, drive the output to its safe state regardless of history, and arm a hardware timer that resets the chip if the loop stops checking in.",
    ],
    debrief: {
      summary: "A safe system decides what happens when communication fails, instead of inheriting the last command.",
      realWorld: "Industrial safety standards require outputs to move to a defined safe state on loss of communication.",
      cwe: { id: "CWE-636", name: "Not Failing Securely" },
    },
  },
  {
    slug: "smart-relay-lockout",
    unitId: "u6",
    order: 5,
    title: "Smart Relay Lockout",
    shortTitle: "Relay",
    tags: ["GPIO", "HTTP"],
    difficulty: "boss",
    xp: 250,
    brief: {
      context: "A networked relay switches an industrial heater. It uses a factory token, allows unlimited guesses and switches as fast as it is told.",
      attack: "Guess the token, then chatter the relay until the contacts arc.",
      defense: "Use a real token, lock out repeated failures and enforce a minimum switching interval.",
      start: { nodeId: "relay", label: "Inspect the relay" },
    },
    nodes: [
      { id: "attacker", kind: "host", title: "Your laptop", role: "Sends control frames", x: 0, y: 0, interfaces: ["TCP"], details: [{ label: "Frame", value: "AUTH:<token>;SET:ON" }] },
      { id: "relay", kind: "arduino", title: "Relay controller", role: "Switches the load", x: 420, y: 0, status: "vulnerable", interfaces: ["D7 relay", "LAN"], details: [{ label: "Firmware", value: "relay.ino" }] },
      { id: "heater", kind: "raspberry-pi", title: "Heater monitor", role: "Reports contact wear", x: 420, y: 300, interfaces: ["GPIO sense"], details: [{ label: "Rated", value: "1 switch per 10 s" }] },
    ],
    edges: [
      { id: "ctl-link", from: "attacker", to: "relay", protocol: "TCP control", label: "CTRL", status: "vulnerable", active: true },
      { id: "load-link", from: "relay", to: "heater", protocol: "Switched load", label: "LOAD", status: "vulnerable", active: false },
    ],
    hardening: { nodeIds: ["relay"], edgeIds: ["ctl-link", "load-link"] },
    actions: [
      {
        id: "guess",
        label: "Guess the Token",
        lines: [
          ["TX", "AUTH:1234;SET:ON"],
          ["RX", "DENIED"],
          ["TX", "AUTH:admin;SET:ON"],
          ["RX", "OK relay=ON", "alert"],
          ["RX", "FLAG{relay_no_lockout}", "alert"],
        ],
        patchedLines: [
          ["TX", "AUTH:admin;SET:ON"],
          ["RX", "DENIED", "secure"],
          ["TX", "5 more guesses"],
          ["RX", "LOCKED: too many failures", "secure"],
        ],
      },
      {
        id: "chatter",
        label: "Chatter the Relay",
        traffic: ["load-link"],
        lines: [
          ["TX", "SET:ON / SET:OFF x50 in 1 s", "warn"],
          ["RX", "relay chattering, contacts arcing", "alert"],
        ],
        patchedLines: [
          ["TX", "SET:ON / SET:OFF x50 in 1 s", "warn"],
          ["RX", "ignored: minimum interval not elapsed", "secure"],
        ],
      },
    ],
    challenge: { label: "Flag from the relay", format: "flag", answer: "FLAG{relay_no_lockout}", success: "Correct. Unlimited guesses make any short token temporary." },
    patch: {
      file: "relay.ino",
      language: "c",
      starter: r`// Frames: AUTH:<token>;SET:ON
const char* TOKEN = "admin";
const int RELAY_PIN = 7;

void handle(String token, bool on) {
  if (token == TOKEN) {
    digitalWrite(RELAY_PIN, on ? HIGH : LOW);
  }
}
`,
      success: "Patched. Guessing stalls and the relay cannot be hammered.",
      rules: [
        { id: "no-default", label: "No default or short token", kind: "forbid", scope: "text", flags: "i", patterns: [r`(?:#\s*define\s+(?=\w*?(?:token|password|secret|key))\w+\s+|\b(?=\w*?(?:token|password|secret|key))\w+\s*(?:\[[^\]]*\]\s*)?[=(]\s*)"(?:admin|1234\d*|password\d*|relay\d*|default|[^"\n]{1,7})"`], fail: "The token is a default or far too short." },
        {
          id: "auth",
          label: "Commands still require the token",
          kind: "gate",
          action: { write: "RELAY_PIN" },
          facts: [r`==\w*token\w*(?:\(.*\))?$`, r`==hmac\w*\(`],
          fail: "The relay can switch without a matching token.",
        },
        { id: "lockout", label: "Repeated failures are locked out", kind: "any", rules: [{
          id: "gated",
          label: "Repeated failures are locked out",
          kind: "gate",
          action: { write: "RELAY_PIN" },
          facts: [r`^(?=\w*?(?:fail|attempt|strike|tries|retry|retries|bad|wrong|miss|error))\w+<=?(?:\d{1,2}|(?=\w*?(?:max|limit))\w+)$`, r`^(?:millis\(\)|now)>=?\w*(?:lock|until|backoff|next)\w*$`],
          fail: "An attacker can guess forever: the relay still answers after many failures.",
        }, { id: "timed", label: "Refuses for a while after repeated failures", kind: "require", flags: "i", patterns: [r`\bif\s*\(\s*\w*(?:fail|attempt|tries|wrong|bad)\w*\s*>=?\s*(?:\d{1,2}|\w*(?:MAX|max|limit|LIMIT)\w*)\s*&&\s*\(?\s*millis\s*\(\s*\)\s*-\s*\w+\s*\)?\s*<\s*\w+\s*\)\s*(?:\{[^{}]*)?\breturn\b[\s\S]*?digitalWrite\s*\(\s*RELAY_PIN`], fail: "Nothing refuses guesses for a while." }], fail: "An attacker can guess forever: the relay still answers after many failures." },
        { id: "counted", label: "Failures are counted", kind: "require", flags: "i", patterns: [r`\b(?=\w*?(?:fail|attempt|strike|tries|retry|retries|bad|wrong|miss|error))\w+\s*(?:\+\+|\+=)|\+\+\s*(?=\w*?(?:fail|attempt|strike|tries|retry|retries|bad|wrong|miss|error))\w+`, r`\b((?=\w*?(?:fail|attempt|strike|tries|retry|bad|wrong|miss|error))\w+)\s*=\s*\1\s*\+`], fail: "Nothing adds up the failed attempts." },
        {
          id: "interval",
          label: "The relay cannot be switched rapidly",
          kind: "gate",
          action: { write: "RELAY_PIN" },
          facts: [r`^(?:millis\(\)|now)-\w+>=?(?:\d{3,}(?:UL|L)?|(?=\w*?(?:interval|min|period|cooldown|gap|delay))\w+)$`],
          fail: "Commands switch the load as fast as they arrive.",
        },
        { id: "stamped", label: "Each switch restarts the clock", kind: "require", patterns: [r`=\s*(?:millis\s*\(\s*\)|now\b)\s*;`], fail: "The time of the last switch is never recorded." },
        { id: "switches", label: "Valid commands still switch the load", kind: "require", patterns: [r`digitalWrite\s*\(\s*RELAY_PIN`], fail: "The relay is never driven." },
        { id: "persists", label: "The count survives between calls", kind: "forbid", flags: "i", patterns: [r`\bhandle\s*\([^)]*\)\s*\{\s*\w*(?:fail|attempt|tries|wrong|bad)\w*\s*=\s*0\s*;`], fail: "The count is cleared on every call, so it never reaches the limit." },
      ],
    },
    coach: [
      "A cash machine keeps your card after a few wrong PINs, and a lift ignores you mashing its button. Which two different abuses do those defend against?",
      "Count how many tries the log allowed you, and how quickly the relay obeyed. Then ask what the handler remembers between one call and the next: currently nothing.",
      "Keep state: a failure count that leads to a timed or latched lockout and resets on success, and the time of the last switch so requests inside the minimum interval are ignored. Ship without a shared default credential.",
    ],
    debrief: {
      summary: "Actuators need protection against both impostors and rapid legitimate-looking commands.",
      realWorld: "Industrial safety designs put minimum on and off times and authentication limits close to the actuator, so a compromised network cannot wear out or destroy equipment.",
      cwe: { id: "CWE-307", name: "Improper Restriction of Excessive Authentication Attempts" },
    },
  },
];
