/** Unit 3: Protocol & Signal Attacks. Plain data; see docs/LAB_AUTHORING_GUIDE.md. */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

export const labs: LabSpec[] = [
  {
    slug: "signal-replay",
    unitId: "u3",
    order: 1,
    title: "Smart Lock Replay",
    shortTitle: "Replay",
    tags: ["UART"],
    difficulty: "intro",
    xp: 100,
    brief: {
      context: "A smart lock opens when it receives an unlock frame from its gateway. The frame is identical every time.",
      attack: "Capture one legitimate unlock frame and send it again to open the lock.",
      defense: "Make every unlock frame single-use so a recording is worthless.",
      start: { nodeId: "uno", label: "Inspect the smart lock" },
    },
    nodes: [
      { id: "router", kind: "router", title: "Local Router", role: "Carries unlock requests", x: 0, y: 0, interfaces: ["LAN · TCP 8080"], details: [{ label: "Encryption", value: "None" }] },
      { id: "pi", kind: "raspberry-pi", title: "Raspberry Pi 3B+", role: "Lock gateway", x: 420, y: 0, interfaces: ["ETH0 · TCP 8080", "USB · 115200"], details: [{ label: "Forwards", value: "Network to serial" }] },
      {
        id: "uno",
        kind: "arduino",
        title: "Arduino Uno",
        role: "Smart lock actuator",
        x: 420,
        y: 300,
        status: "vulnerable",
        interfaces: ["TX/RX · 115200", "LED_BUILTIN"],
        details: [
          { label: "Unlock signal", value: "LED_BUILTIN high" },
          { label: "Firmware", value: "scenario3_replay.ino" },
        ],
      },
      { id: "probe", kind: "logic-probe", title: "Logic sniffer", role: "Clipped to actuator TX/RX", x: 0, y: 300, interfaces: ["TX/RX clip"], details: [{ label: "Access", value: "Passive clip, read-only" }] },
    ],
    edges: [
      { id: "lan-link", from: "router", to: "pi", protocol: "LAN / TCP 8080", label: "TCP", status: "vulnerable", active: true, details: [{ label: "Transport", value: "Plaintext TCP" }] },
      { id: "uart-link", from: "pi", to: "uno", protocol: "UART / Serial (TX/RX)", label: "UART", status: "vulnerable", active: false, details: [{ label: "Baud", value: "115200 8N1" }] },
      { id: "tap-link", from: "probe", to: "uno", protocol: "Logic probe / TX RX clip", label: "TAP", active: false, details: [{ label: "Access", value: "Passive clip on TX/RX" }] },
    ],
    hardening: { nodeIds: ["uno"], edgeIds: ["uart-link"] },
    actions: [
      {
        id: "sniff",
        label: "Attach Logic Sniffer",
        traffic: ["tap-link"],
        capture: { key: "frame", value: "CMD:UNLOCK;SEQ:NONE;CRC:A1F2", patchedValue: "CMD:UNLOCK;SEQ:0042" },
        lines: [
          ["SYS", "Logic sniffer attached to the TCP link and the actuator TX/RX"],
          ["RX", "CMD:UNLOCK;SEQ:NONE;CRC:A1F2", "warn"],
        ],
        patchedLines: [
          ["SYS", "Logic sniffer attached to the TCP link and the actuator TX/RX"],
          ["RX", "CMD:UNLOCK;SEQ:0042", "secure"],
        ],
      },
      {
        id: "replay",
        label: "Replay Captured Frame",
        needs: { key: "frame", message: "Nothing captured yet. Attach the logic sniffer first." },
        traffic: ["uart-link"],
        lines: [
          ["TX", "{frame}"],
          ["RX", "LOCK: unlocked", "alert"],
          ["RX", "FLAG{replay_static_frame}", "alert"],
        ],
        patchedLines: [
          ["TX", "{frame}"],
          ["RX", "REJECTED: sequence already used", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{replay_static_frame}", success: "Correct. A static frame is a replayable frame." },
    patch: {
      file: "scenario3_replay.ino",
      language: "c",
      starter: r`// The lock accepts the same unlock frame forever.
const char* UNLOCK_FRAME = "CMD:UNLOCK;SEQ:NONE;CRC:A1F2";

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  if (Serial.available()) {
    String frame = Serial.readStringUntil('\n');
    frame.trim();
    if (frame == UNLOCK_FRAME) {
      digitalWrite(LED_BUILTIN, HIGH);
      delay(2000);
      digitalWrite(LED_BUILTIN, LOW);
    }
  }
}
`,
      success: "Patched. Each unlock frame is accepted once.",
      rules: [
        { id: "still-unlocks", label: "A legitimate frame can still unlock", kind: "require", patterns: [r`digitalWrite\s*\(\s*(?:LED_BUILTIN|13)\s*,\s*HIGH\s*\)`], fail: "The unlock output is gone." },
        {
          id: "no-static",
          label: "The static frame is rejected",
          kind: "forbid",
          scope: "text",
          patterns: [
            r`[=!]=\s*UNLOCK_FRAME\b`,
            r`\bUNLOCK_FRAME\s*[=!]=`,
            r`\bUNLOCK_FRAME\s*\.\s*equals\s*\(`,
            r`\b(?:strcmp|memcmp|equals)\s*\([^;]*\bUNLOCK_FRAME\b`,
            r`(?:[=!]=\s*|\b(?:strcmp|memcmp|equals)\s*\([^;]*)"[^"\n]*CMD:UNLOCK;SEQ:NONE`,
            r`"[^"\n]*CMD:UNLOCK;SEQ:NONE[^"\n]*"\s*[=!]=`,
            r`\b(?:startsWith|endsWith|indexOf|strstr|strncmp)\s*\([^;]*(?:SEQ:NONE|\bUNLOCK_FRAME\b)`,
          ],
          fail: "The lock still accepts one fixed frame.",
        },
        {
          id: "fresh",
          label: "Every frame must be new",
          kind: "gate",
          action: { write: "(?:LED_BUILTIN|13)" },
          fresh: "seq|nonce|counter|challenge|number|last",
          fail: "The lock can open without proof that the frame is new, so a recording stays valid.",
        },
      ],
    },
    coach: [
      "A recorded 'open sesame' works as well as the real one. What could make yesterday's sentence useless today?",
      "Compare two captures of the unlock frame. Then find the condition in the sketch that decides whether to open, and ask what it remembers from last time.",
      "Each frame carries a value that only moves forward, the device remembers the last one accepted and refuses anything not newer, and a keyed code stops an attacker inventing the next value.",
    ],
    debrief: {
      summary: "You did not need to understand the message to reuse it. Freshness, checked on the device, is what defeats replay. A counter alone does not stop forgery, so real devices also sign it with a shared key and keep it across reboots.",
      realWorld: "Fixed-code garage and gate remotes can be cloned with a cheap radio that records and retransmits one button press.",
      cwe: { id: "CWE-294", name: "Authentication Bypass by Capture-replay" },
    },
  },
  {
    slug: "missing-crc-integrity",
    unitId: "u3",
    order: 2,
    title: "Missing Integrity Check",
    shortTitle: "CRC",
    tags: ["UART"],
    difficulty: "core",
    xp: 150,
    brief: {
      context:
        "A conveyor motor takes speed commands over serial. Each frame carries a checksum that the firmware reads and then ignores.",
      attack: "Alter a speed frame in flight and drive the motor past its safe limit.",
      defense: "Reject damaged or altered frames, and refuse speeds outside the safe range.",
      start: { nodeId: "motor", label: "Inspect the motor controller" },
    },
    nodes: [
      { id: "server", kind: "raspberry-pi", title: "Setpoint server", role: "Sends speed commands", x: 0, y: 0, interfaces: ["USB · 115200"], details: [{ label: "Normal range", value: "0 to 120" }] },
      { id: "motor", kind: "arduino", title: "Motor controller", role: "Drives the conveyor", x: 420, y: 0, status: "vulnerable", interfaces: ["PWM D9", "RX 115200"], details: [{ label: "Firmware", value: "conveyor.ino" }] },
      { id: "tap", kind: "host", title: "Inline tap", role: "Your laptop on the wire", x: 420, y: 300, interfaces: ["USB-serial"], details: [{ label: "Access", value: "Read and write" }] },
    ],
    edges: [
      { id: "cmd-link", from: "server", to: "motor", protocol: "UART speed frames", label: "UART", status: "vulnerable", active: true },
      { id: "tap-link", from: "motor", to: "tap", protocol: "Injected frames", label: "TAP", active: false },
    ],
    hardening: { nodeIds: ["motor"], edgeIds: ["cmd-link"] },
    actions: [
      {
        id: "tap",
        label: "Tap the Link",
        lines: [
          ["RX", "CMD:SPEED;VAL:40;CRC:69"],
          ["RX", "MOTOR: speed=40"],
        ],
        patchedLines: [
          ["RX", "CMD:SPEED;VAL:40;CRC:69"],
          ["RX", "MOTOR: speed=40", "secure"],
        ],
      },
      {
        id: "inject",
        label: "Inject Tampered Frame",
        traffic: ["tap-link"],
        lines: [
          ["TX", "CMD:SPEED;VAL:999;CRC:69", "warn"],
          ["RX", "MOTOR: speed=999 OVERSPEED", "alert"],
          ["RX", "DIAG: FLAG{crc_is_not_checked}", "alert"],
        ],
        patchedLines: [
          ["TX", "CMD:SPEED;VAL:999;CRC:69", "warn"],
          ["RX", "REJECTED: checksum mismatch", "secure"],
        ],
      },
    ],
    challenge: { label: "Diagnostic flag", format: "flag", answer: "FLAG{crc_is_not_checked}", success: "Correct. The checksum was decoration." },
    patch: {
      file: "conveyor.ino",
      language: "c",
      starter: r`// Frames look like CMD:SPEED;VAL:40;CRC:69
const int MOTOR_PIN = 9;

uint8_t crc8(const String& s) {
  uint8_t c = 0;
  for (unsigned i = 0; i < s.length(); i++) {
    c ^= s[i];
    for (int b = 0; b < 8; b++) c = c & 0x80 ? (c << 1) ^ 0x07 : c << 1;
  }
  return c;
}

void setup() {
  Serial.begin(115200);
}

void loop() {
  if (Serial.available()) {
    String frame = Serial.readStringUntil('\n');
    frame.trim();
    int val = frame.indexOf("VAL:");
    int mark = frame.indexOf(";CRC:");
    if (val < 0 || mark < 0) return;
    String body = frame.substring(0, mark);
    long received = strtol(frame.substring(mark + 5).c_str(), nullptr, 16);
    int speed = body.substring(val + 4).toInt();
    analogWrite(MOTOR_PIN, speed);
  }
}
`,
      success: "Patched. Altered frames are dropped and the motor stays in range.",
      rules: [
        {
          id: "integrity",
          label: "Altered frames are detected",
          kind: "gate",
          action: { call: "analogWrite" },
          facts: [r`==(?:crc|checksum|hmac)\w*\((?:body|frame\.substring\(0,mark\))[,)]`],
          fail: "The motor can run without the check value matching one computed from the frame.",
        },
        {
          id: "range",
          label: "Unsafe speeds are refused",
          kind: "any",
          fail: "A well-formed frame can still command any speed.",
          rules: [
            {
              id: "guard",
              label: "Speed is checked against its limit",
              kind: "gate",
              action: { call: "analogWrite" },
              facts: [r`^speed<=?(?:120|1[01]\d|\d{1,2}|(?=\w*?(?:max|limit))\w+)$`, r`^speed<121$`],
              fail: "The motor can run with a speed above its limit.",
            },
            { id: "clamp", label: "Speed is clamped", kind: "require", flags: "i", patterns: [r`(?:\bspeed\s*=\s*|analogWrite\s*\(\s*MOTOR_PIN\s*,\s*)constrain\s*\(\s*(?:speed|[^;]*toInt\s*\(\s*\))\s*,\s*0\s*,\s*(?:120|1[01]\d|\d{1,2}|\w*(?:max|limit)\w*)\s*\)`, r`\bif\s*\(\s*speed\s*>=?\s*(?:12[01]|\w*(?:MAX|max|limit|LIMIT)\w*)\s*\)\s*(?:\{\s*)?speed\s*=\s*(?:120|\w*(?:MAX|max|limit|LIMIT)\w*)\b`, r`\bspeed\s*=\s*min\s*\(\s*(?:max\s*\(\s*speed\s*,\s*0\s*\)|speed)\s*,\s*(?:120|1[01]\d|\d{1,2}|\w*(?:MAX|max|limit|LIMIT)\w*)\s*\)`, r`\b(\w+)\s*=\s*constrain\s*\(\s*speed\s*,\s*0\s*,\s*(?:120|1[01]\d|\d{1,2}|\w*(?:MAX|max|limit|LIMIT)\w*)\s*\)[\s\S]*?analogWrite\s*\(\s*MOTOR_PIN\s*,\s*\1\b`], fail: "The clamped value is not the one used." },
          ],
        },
        { id: "drives", label: "Valid commands still drive the motor", kind: "require", patterns: [r`analogWrite\s*\(\s*MOTOR_PIN`], fail: "The motor is no longer driven." },
        { id: "floor", label: "Speed cannot be negative", kind: "any", rules: [{ id: "low", label: "Speed is checked against zero", kind: "gate", action: { call: "analogWrite" }, facts: [r`^speed>=?(?:0|1)$`, r`^speed>-1$`], fail: "A negative speed reaches the motor." }, { id: "clamped", label: "Speed is clamped", kind: "require", patterns: [r`(?:\bspeed\s*=\s*|analogWrite\s*\(\s*MOTOR_PIN\s*,\s*)constrain\s*\([^;]*,\s*0\s*,`, r`\bif\s*\(\s*speed\s*<\s*0\s*\)\s*(?:\{\s*)?speed\s*=\s*0\b`, r`\bspeed\s*=\s*(?:min\s*\(\s*)?max\s*\(\s*(?:speed|0)\s*,`, r`\b(\w+)\s*=\s*constrain\s*\(\s*speed\s*,\s*0\s*,\s*(?:120|1[01]\d|\d{1,2}|\w*(?:MAX|max|limit|LIMIT)\w*)\s*\)[\s\S]*?analogWrite\s*\(\s*MOTOR_PIN\s*,\s*\1\b`], fail: "The value used is not clamped at zero." }], fail: "A negative speed such as -1 drives the motor at full power." },
      ],
    },
    coach: [
      "A tamper seal only helps if someone looks at it before opening the box. What should a controller confirm about a message before it moves anything?",
      "Follow the variable that holds the frame's check value: where is it read, and where is it used? Then look at what limits the number passed to the motor.",
      "Recompute the check over the same bytes the sender covered, drop the frame on any mismatch, then validate the meaning of the value against physical limits. A checksum catches noise; only a keyed code stops a deliberate forger.",
    ],
    debrief: {
      summary: "Integrity checks must be enforced, and even a correct frame needs a range check.",
      realWorld:
        "A CRC is designed for line noise and anyone can recompute it. Safety-relevant protocols add a keyed authentication code and independent limits.",
      cwe: { id: "CWE-354", name: "Improper Validation of Integrity Check Value" },
    },
  },
  {
    slug: "timing-side-channel",
    unitId: "u3",
    order: 3,
    title: "Timing Side Channel",
    shortTitle: "Timing",
    tags: ["UART"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A safe controller checks a PIN one digit at a time and gives up at the first wrong one. It accepts unlimited attempts.",
      attack: "Time the replies and recover the PIN digit by digit.",
      defense: "Make the check take the same time for every guess, and count failures.",
      start: { nodeId: "safe", label: "Inspect the safe controller" },
    },
    nodes: [
      { id: "laptop", kind: "host", title: "Your laptop", role: "Sends guesses", x: 0, y: 0, interfaces: ["USB · 115200"], details: [{ label: "Timer", value: "Microsecond" }] },
      { id: "safe", kind: "arduino", title: "Safe controller", role: "Checks the PIN", x: 420, y: 0, status: "vulnerable", interfaces: ["RX 115200"], details: [{ label: "Firmware", value: "safe.ino" }] },
    ],
    edges: [{ id: "serial", from: "laptop", to: "safe", protocol: "UART · 115200", label: "UART", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["safe"], edgeIds: ["serial"] },
    actions: [
      {
        id: "time-guesses",
        label: "Time the Guesses",
        traffic: ["serial"],
        lines: [
          ["TX", "TRY 0000"],
          ["RX", "DENIED after 104 us"],
          ["TX", "TRY 9000"],
          ["RX", "DENIED after 2108 us", "warn"],
          ["TX", "TRY 9060"],
          ["RX", "DENIED after 3112 us", "warn"],
          ["SYS", "Each correct digit adds 1 ms. Timing gives three digits; at most ten guesses give the last.", "warn"],
          ["TX", "TRY 9062"],
          ["RX", "OPEN after 4116 us", "alert"],
        ],
        patchedLines: [
          ["TX", "TRY 0000"],
          ["RX", "DENIED after 4108 us", "secure"],
          ["TX", "TRY 9000"],
          ["RX", "DENIED after 4108 us", "secure"],
          ["SYS", "Every guess costs the same, and failures are counted", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered PIN", format: "pin", answer: "9062", success: "Correct. The clock told you which digits were right." },
    patch: {
      file: "safe.ino",
      language: "c",
      starter: r`#include "secrets.h"   // PIN, four digits

bool checkPin(const char* guess) {
  for (int i = 0; i < 4; i++) {
    if (guess[i] != PIN[i]) return false;
    delay(1);   // debounce the relay driver
  }
  return true;
}

void loop() {
  char guess[5];
  if (readGuess(guess)) {
    if (checkPin(guess)) openSafe();
  }
}
`,
      success: "Patched. Right and wrong guesses now look identical from outside.",
      rules: [
        { id: "no-early", label: "The check never stops early", kind: "forbid", patterns: [r`(?:guess|PIN)\s*\[[^\]]*\]\s*(?:!=|==)[^;{]*\)\s*(?:\{\s*)?(?:return|break)`, r`(?:!=|==)\s*(?:guess|PIN)\s*\[[^\]]*\][^;{]*\)\s*(?:\{\s*)?(?:return|break)`, r`\b(?:strn?cmp|memcmp)\s*\(`, r`\bfor\s*\([^()]*\)\s*\{[^{}]*\b(?:return|break)\b`], fail: "The comparison still returns sooner when an early digit is wrong." },
        {
          id: "accumulate",
          label: "Every digit is always compared",
          kind: "any",
          fail: "Nothing combines the four comparisons into one result examined at the end.",
          rules: [
            { id: "xor", label: "Accumulated difference", kind: "require", patterns: [r`\b\w+\s*\|=\s*[^;]*\^`, r`\b\w+\s*&=\s*[^;]*(?:guess|PIN)\s*\[`, r`\b\w+\s*\+=\s*[^;]*(?:guess|PIN)\s*\[[^;]*[!=]=`, r`\b(\w+)\s*=\s*\1\s*\|\s*[^;]*\^`], fail: "No accumulated difference." },
            { id: "library", label: "Constant-time helper", kind: "require", patterns: [r`\b(?:timingsafe_bcmp|timingsafe_memcmp|crypto_verify_\d+|CRYPTO_memcmp|consttime_memequal)\s*\(`], fail: "No constant-time comparison." },
          ],
        },
        { id: "limited", label: "Failed attempts are counted", kind: "require", patterns: [r`\b(?=\w*?(?:fail|attempt|tries|wrong))\w+\s*(?:\+\+|\+=)|\+\+\s*(?=\w*?(?:fail|attempt|tries|wrong))\w+`, r`\b((?=\w*?(?:fail|attempt|strike|tries|retry|bad|wrong|miss|error))\w+)\s*=\s*\1\s*\+`], flags: "i", fail: "An attacker can still try forever." },
        { id: "opens", label: "The right PIN still opens the safe", kind: "require", patterns: [r`openSafe\s*\(\s*\)\s*;`], fail: "Nothing opens the safe any more." },
        { id: "checked", label: "The safe opens only on a match", kind: "gate", action: { call: "openSafe" }, facts: [r`^\w*(?:check|verify|match|equal|valid|compare|pin|correct|right|auth)\w*\(.*\)(?::true|==true|!=false)$`, r`^\w+==0$`, r`^(?:timingsafe_bcmp|timingsafe_memcmp|crypto_verify_\d+|CRYPTO_memcmp|consttime_memequal)\(.*\)(?::false|==0)$`], fail: "openSafe() can run whether or not the PIN matched." },
        { id: "enforced", label: "Too many failures stop further tries", kind: "gate", action: { call: "openSafe" }, facts: [r`^(?=\w*?(?:fail|attempt|strike|tries|retry|retries|bad|wrong|miss|error))\w+<=?(?:\d+|(?=\w*?(?:max|limit))\w+)$`, r`^(?:millis\(\)|now)>=?\w*(?:lock|until|backoff|next)\w*$`, r`^(?:millis\(\)|now)-\w+>=?\w+$`], fail: "Failures are counted, but nothing stops the next guess." },
        { id: "judged", label: "The accumulated result is used", kind: "forbid", patterns: [r`(?:\|=|&=|\+=)[^;]*;\s*(?:delay\s*\([^)]*\)\s*;\s*)?\}\s*return\s+true\s*;`], fail: "The differences are collected and then ignored: every guess is accepted." },
      ],
    },
    coach: [
      "If a guard stops reading your password at the first wrong letter, what can you learn from how long they looked?",
      "Count how much work the loop does for a guess whose first digit is right compared with one whose first digit is wrong.",
      "Always look at all four positions, fold each difference into a single value and judge it once at the end. Separately, keep a tally of failures and slow or stop after a few.",
    ],
    debrief: {
      summary: "Behaviour is output too. Time, power and errors can leak what the code never prints.",
      realWorld: "Early-exit comparisons have leaked message authentication codes and device passwords in shipping products.",
      cwe: { id: "CWE-208", name: "Observable Timing Discrepancy" },
    },
  },
  {
    slug: "static-nonce",
    unitId: "u3",
    order: 4,
    title: "Reused Nonce",
    shortTitle: "Nonce",
    tags: ["RF"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A medical fridge encrypts every temperature report with AES-GCM, using one nonce it was given at build time.",
      attack: "Collect two reports and use the repeated nonce to read one of them.",
      defense: "Give every message its own nonce and send it along with the ciphertext.",
      start: { nodeId: "fridge", label: "Inspect the sensor" },
    },
    nodes: [
      { id: "fridge", kind: "raspberry-pi", title: "Fridge sensor", role: "Encrypts reports", x: 0, y: 0, status: "vulnerable", interfaces: ["LoRa"], details: [{ label: "Code", value: "report.py" }] },
      { id: "gateway", kind: "service", title: "Gateway", role: "Decrypts reports", x: 420, y: 0, interfaces: ["LoRa"], details: [{ label: "Cipher", value: "AES-128-GCM" }] },
      { id: "sdr", kind: "logic-probe", title: "Radio receiver", role: "Records every frame", x: 0, y: 300, interfaces: ["868 MHz"], details: [{ label: "Access", value: "Receive only" }] },
    ],
    edges: [
      { id: "radio", from: "fridge", to: "gateway", protocol: "LoRa · encrypted", label: "LoRa", status: "vulnerable", active: true },
      { id: "listen", from: "fridge", to: "sdr", protocol: "Radio broadcast", label: "Overheard" },
    ],
    hardening: { nodeIds: ["fridge"], edgeIds: ["radio"] },
    actions: [
      {
        id: "collect",
        label: "Collect Two Reports",
        traffic: ["radio"],
        lines: [
          ["RX", "nonce=000000000000000000000000 ct=8a41f2..."],
          ["RX", "nonce=000000000000000000000000 ct=8a41f7...", "warn"],
          ["SYS", "Same nonce, same keystream: XOR of the two ciphertexts equals XOR of the plaintexts"],
          ["SYS", "Known header recovers the rest: FLAG{one_nonce_one_message}", "alert"],
        ],
        patchedLines: [
          ["RX", "nonce=c41f09aa7be2503d8e16f4a9 ct=19d0ab..."],
          ["RX", "nonce=02e7b19c44d8a6370bc5d19e ct=f37a5c...", "secure"],
          ["SYS", "Two unrelated keystreams, nothing to combine", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered text", format: "flag", answer: "FLAG{one_nonce_one_message}", success: "Correct. Reusing the nonce reused the keystream." },
    patch: {
      file: "report.py",
      language: "python",
      starter: r`import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

KEY = load_device_key()
NONCE = bytes(12)


def encrypt_report(reading: bytes) -> bytes:
    return AESGCM(KEY).encrypt(NONCE, reading, None)
`,
      success: "Patched. Each report gets a fresh nonce that travels with it.",
      rules: [
        { id: "no-fixed", label: "No constant nonce is used", kind: "forbid", scope: "text", flags: "m", patterns: [r`^(?!NONCE_(?:SIZE|LEN|LENGTH|BYTES)\b)\w*NONCE\w*\s*=`, r`\.encrypt\s*\(\s*(?:bytes\s*\(|b[\"'])`], fail: "A nonce fixed at load time is shared by every message." },
        {
          id: "fresh",
          label: "Each message gets a new nonce",
          kind: "any",
          fail: "No accepted nonce source. Use os.urandom(12) or secrets.token_bytes(12), or a counter that is loaded at start, increased and saved.",
          rules: [
            { id: "random", label: "Random nonce", kind: "require", patterns: [r`def\s+encrypt_report[\s\S]*\b(?:(?:os\s*\.\s*)?\burandom|secrets\s*\.\s*token_bytes)\s*\(\s*(?:12|NONCE_(?:SIZE|LEN|LENGTH|BYTES))\s*\)`, r`def\s+(\w+)\s*\(\s*\)[^:\n]*:\s*return\s+(?:os\s*\.\s*urandom|secrets\s*\.\s*token_bytes)\s*\(\s*12\s*\)[\s\S]*?def\s+encrypt_report[\s\S]*?=\s*\1\s*\(`], fail: "No random nonce." },
            { id: "counter", label: "Counter nonce", kind: "require", patterns: [r`^(?=[\s\S]*?counter\w*\s*=\s*\w*(?:load|read|restore)\w*\s*\()(?=[\s\S]*?(?:save|store|write|persist)\w*\s*\([^)\n]*counter)[\s\S]*?def\s+encrypt_report[\s\S]*?(?:counter\w*\s*\+=\s*1|\b(\w*counter\w*)\s*=\s*\1\s*\+\s*1)[\s\S]*?\.to_bytes\s*\(\s*12\b`], fail: "A counter must be loaded at start and saved, or it repeats after a reboot." },
          ],
        },
        { id: "sent", label: "The receiver learns the nonce", kind: "require", flags: "i", patterns: [r`return\s+[^\n]*\b(?:\w*nonce\w*|iv)\b[^\n]*\+`, r`\b(\w+)\s*\+?=\s*(?:\w*nonce\w*|iv)\s*\+[\s\S]*?\breturn\s+\1\b`, r`return\s+b?§\d+§\s*\.\s*join\s*\(\s*[\[(]\s*(?:\w*nonce\w*|iv)\b`, r`return\s*\(\s*(?:\w*nonce\w*|iv)\s*\+`, r`\b(\w+)\s*=\s*(?:\w*nonce\w*|iv)[ \t]*\n[\s\S]*?\b\1\s*\+=[\s\S]*?\breturn\s+\1\b`, r`return\s*\(?\s*(?:\w*nonce\w*|iv)\s*,`], fail: "The gateway cannot decrypt without the nonce that was used." },
        { id: "encrypts", label: "Reports are still encrypted", kind: "require", patterns: [r`AESGCM\s*\(\s*KEY\s*\)\s*\.\s*encrypt\s*\(`, r`\b(\w+)\s*=\s*AESGCM\s*\(\s*KEY\s*\)[\s\S]*?\b\1\s*\.\s*encrypt\s*\(`], fail: "The report is no longer encrypted." },
        { id: "once", label: "Each message draws its own nonce", kind: "forbid", flags: "m", patterns: [r`def\s+encrypt_report\s*\([^\n]*\bnonce\b[^\n]*=`, r`^[ \t]+nonce\s*(?::[^=\n]*)?=(?!=)[\s\S]*?^[ \t]+nonce\s*(?::[^=\n]*)?=(?!=)`], fail: "The nonce is fixed when the function is defined, or replaced afterwards." },
        { id: "used", label: "The fresh nonce is the one used", kind: "require", patterns: [r`\b(\w+)\s*(?::\s*bytes\s*)?=\s*(?:(?:os\s*\.\s*)?urandom\s*\(|secrets\s*\.\s*token_bytes\s*\(|\w*nonce\w*\s*\(|[\w()]*counter[\w()]*\s*\.\s*to_bytes\s*\()[\s\S]*?\.encrypt\s*\(\s*\1\b`], fail: "The value passed to encrypt() is not the one generated for this message." },
      ],
    },
    coach: [
      "A one-time pad is called one-time for a reason. What is shared between two messages encrypted with the same key and nonce?",
      "Find where the nonce comes from and how often that line runs.",
      "Create the nonce at the moment of encryption from a secure random source or an ever-increasing counter, and ship it in front of the ciphertext. It does not need to be secret.",
    ],
    debrief: {
      summary: "In counter-mode ciphers, a repeated nonce destroys confidentiality and, in GCM, forgery protection too.",
      realWorld: "The KRACK attack on WPA2 worked by forcing a device to reuse a nonce.",
      cwe: { id: "CWE-323", name: "Reusing a Nonce, Key Pair in Encryption" },
    },
  },
  {
    slug: "rolling-code-desync",
    unitId: "u3",
    order: 5,
    title: "Rolling Code Desync",
    shortTitle: "Rolling",
    tags: ["RF"],
    difficulty: "boss",
    xp: 250,
    brief: {
      context:
        "A garage receiver claims to use rolling codes. It only ignores an immediate repeat, so a code recorded while jamming the receiver stays useful.",
      attack: "Jam and record a button press, let the owner press again, then use the older code.",
      defense: "Accept only newer, authentic codes within a narrow window, and remember that across reboots.",
      start: { nodeId: "receiver", label: "Inspect the receiver" },
    },
    nodes: [
      { id: "fob", kind: "arduino", title: "Key fob", role: "Sends counter and tag", x: 0, y: 0, interfaces: ["433 MHz TX"], details: [{ label: "Counter", value: "Increments per press" }] },
      { id: "receiver", kind: "arduino", title: "Garage receiver", role: "Opens the door", x: 420, y: 0, status: "vulnerable", interfaces: ["433 MHz RX"], details: [{ label: "Firmware", value: "receiver.ino" }] },
      { id: "radio", kind: "logic-probe", title: "Jam-and-record radio", role: "Between fob and door", x: 0, y: 300, interfaces: ["433 MHz"], details: [{ label: "Access", value: "Transmit and receive" }] },
    ],
    edges: [
      { id: "rf-link", from: "fob", to: "receiver", protocol: "433 MHz rolling code", label: "RF", status: "vulnerable", active: true },
      { id: "jam-link", from: "fob", to: "radio", protocol: "Intercepted transmission", label: "JAM", active: false },
    ],
    hardening: { nodeIds: ["receiver"], edgeIds: ["rf-link"] },
    actions: [
      {
        id: "jam",
        label: "Jam and Record a Press",
        traffic: ["jam-link"],
        capture: { key: "code", value: "PRESS ctr=1001 tag=5E2A11C0", patchedValue: "PRESS ctr=1001 tag=5E2A11C0" },
        lines: [
          ["SYS", "Jamming the receiver while recording the fob", "warn"],
          ["RX", "PRESS ctr=1001 tag=5E2A11C0", "warn"],
          ["SYS", "Owner presses again; the door opens on ctr=1002"],
        ],
        patchedLines: [
          ["SYS", "Jamming the receiver while recording the fob", "warn"],
          ["RX", "PRESS ctr=1001 tag=5E2A11C0"],
          ["SYS", "Owner presses again; the door opens on ctr=1002"],
        ],
      },
      {
        id: "late-replay",
        label: "Send the Older Code",
        needs: { key: "code", message: "No code recorded yet. Jam and record a press first." },
        traffic: ["rf-link"],
        lines: [
          ["TX", "{code}"],
          ["RX", "DOOR: open", "alert"],
          ["RX", "FLAG{rolljam_window_too_wide}", "alert"],
        ],
        patchedLines: [
          ["TX", "{code}"],
          ["RX", "REJECTED: counter is behind", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{rolljam_window_too_wide}", success: "Correct. A counter that can go backwards is not rolling." },
    patch: {
      file: "receiver.ino",
      language: "c",
      starter: r`// Each press sends a counter and a tag.
// Provided by the lab: hmacTag(counter) returns the
// keyed MAC for a counter.
#include <EEPROM.h>

uint32_t lastCounter = 1000;
const uint32_t WINDOW = 65535;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  EEPROM.get(0, lastCounter);
}

void openDoor() {
  digitalWrite(LED_BUILTIN, HIGH);
}

void onPress(uint32_t counter, uint32_t tag) {
  // ignores an immediate repeat
  if (counter == lastCounter) return;
  lastCounter = counter;
  openDoor();
}
`,
      success: "Patched. Old, far-future and forged codes are all refused.",
      rules: [
        { id: "forward", label: "Older counters are refused", kind: "any", rules: [{
          id: "gated",
          label: "Older counters are refused",
          kind: "gate",
          action: { call: "openDoor" },
          fresh: "counter",
          fail: "A code from the past is still accepted.",
        }, { id: "unsigned", label: "Unsigned distance ahead", kind: "require", patterns: [r`\buint32_t\s+(\w+)\s*=\s*counter\s*-\s*lastCounter\s*;[\s\S]*?\bif\s*\(\s*\1\s*==\s*0\s*\|\|\s*\1\s*>\s*(?:WINDOW|\d{1,3})\s*\)\s*(?:\{\s*)?return\b`], fail: "A code from the past is still accepted." }], fail: "A code from the past is still accepted." },
        {
          id: "bounded",
          label: "Look-ahead is bounded",
          kind: "gate",
          action: { call: "openDoor" },
          facts: [r`^counter-lastCounter<=?(?:\d{1,3}|(?=\w*?(?:window|ahead|skip))\w+)$`, r`^counter<=?lastCounter\+(?:\d{1,3}|(?=\w*?(?:window|ahead|skip))\w+)$`],
          fail: "A code from far in the future is accepted without question.",
        },
        {
          id: "narrow",
          label: "The resync window is small",
          kind: "require",
          flags: "i",
          patterns: [
            r`(?:\b(?=\w*?(?:window|ahead|skip))\w+\s*=\s*|#\s*define\s+(?=\w*?(?:window|ahead|skip))\w+\s+|counter\s*-\s*lastCounter\s*>=?\s*|lastCounter\s*\+\s*)(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-6])\b`,
          ],
          fail: "The window is so wide that almost any counter fits.",
        },
        {
          id: "authentic",
          label: "Forged codes are refused",
          kind: "gate",
          action: { call: "openDoor" },
          facts: [r`^tag==hmacTag\(`],
          fail: "The door can open without a matching tag, so anyone can invent a counter.",
        },
        { id: "persist", label: "The last counter is saved", kind: "require", patterns: [r`EEPROM\s*\.\s*(?:put|write|update)\s*\(`], fail: "After a reboot, old codes become valid again." },
        { id: "restore", label: "The saved counter is read back at start", kind: "require", patterns: [r`EEPROM\s*\.\s*(?:get|read)\s*\(`], fail: "The counter is never reloaded, so a reboot forgets it." },
        {
          id: "no-bypass",
          label: "Nothing else drives the door output",
          kind: "gate",
          action: { write: "(?:LED_BUILTIN|13)" },
          facts: [r`^tag==hmacTag\(`],
          vacuous: true,
          fail: "Another line can open the door without the checks.",
        },
        { id: "opens", label: "A genuine press still opens the door", kind: "require", patterns: [r`openDoor\s*\(\s*\)\s*;`], fail: "Nothing opens the door any more." },
        { id: "one-copy", label: "The counter is stored in one place", kind: "forbid", patterns: [r`EEPROM\s*\.\s*get\s*\(\s*(\w+)\s*,\s*lastCounter\b[\s\S]*?EEPROM\s*\.\s*get\s*\(\s*(?!\1\b)\w+\s*,\s*lastCounter\b`], fail: "The counter is loaded from a second address, replacing the saved one." },
        { id: "proven-first", label: "Nothing is remembered before the sender is proven", kind: "forbid", patterns: [r`\blastCounter\s*=\s*counter\s*;[^}]*?(?:\btag\s*[!=]=|[!=]=\s*hmacTag\s*\()`], fail: "The counter is stored before the code is verified, so one forged press locks out the real remote." },
        { id: "no-rewind", label: "The counter never goes back", kind: "forbid", patterns: [r`(?<!0x[Ff]{8}\s*\)\s*\{?\s*)(?:[;{}]|\belse\b|\))\s*lastCounter\s*=\s*\d+\s*;`, r`\bsetup\s*\(\s*\)\s*\{(?:(?!EEPROM\s*\.\s*get)[^}])*?EEPROM\s*\.\s*put`], fail: "Setting the counter back after a reboot or a press makes old codes valid again." },
      ],
    },
    coach: [
      "Tickets numbered in order are useful only if the usher refuses numbers already passed, and is suspicious of one from next year. What must the usher remember, and for how long?",
      "Note the counters in the log: which one was recorded, which one the door last saw. Then read what the receiver's single condition actually rejects, and look at the size of the window constant. The sketch defines WINDOW and never uses it.",
      "Verify the keyed tag first, require the counter to be strictly newer yet only a little ahead, then store it somewhere that survives power loss before acting. A time limit or challenge-response closes the remaining jam-and-hold gap.",
    ],
    debrief: {
      summary: "Rolling codes work only when the receiver moves forward, checks authenticity and keeps its place.",
      realWorld: "Samy Kamkar's RollJam (2015) showed that jamming and recording can bank a valid unused code against many car and garage remotes. A forward-only counter still honours a newer code an attacker banked, until the owner gets one through.",
      cwe: { id: "CWE-294", name: "Authentication Bypass by Capture-replay" },
    },
  },
];
