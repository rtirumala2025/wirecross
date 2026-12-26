/** Unit 1: Serial & Physical Basics. Plain data; see docs/LAB_AUTHORING_GUIDE.md. */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

const baud = [{ label: "Framing", value: "8N1" }];

export const labs: LabSpec[] = [
  {
    slug: "uart-snooping",
    unitId: "u1",
    order: 1,
    title: "UART Snooping",
    shortTitle: "UART",
    tags: ["UART"],
    difficulty: "intro",
    xp: 100,
    brief: {
      context:
        "An Arduino Uno runs a door keypad and reports to a Raspberry Pi over a serial link. A developer left debug output enabled in the firmware.",
      attack: "Capture the serial traffic and recover the administrator PIN.",
      defense: "Change the firmware so no secret is ever written to the serial port.",
      start: { nodeId: "uno", label: "Inspect the Arduino" },
    },
    nodes: [
      {
        id: "uno",
        kind: "arduino",
        title: "Arduino Uno",
        role: "Door keypad controller",
        x: 0,
        y: 0,
        status: "vulnerable",
        interfaces: ["TX/RX · 115200", "LED_BUILTIN"],
        details: [
          { label: "Logic level", value: "5V" },
          { label: "Firmware", value: "scenario1_serial.ino" },
        ],
      },
      {
        id: "pi",
        kind: "raspberry-pi",
        title: "Raspberry Pi 3B+",
        role: "Serial monitor host",
        x: 420,
        y: 0,
        interfaces: ["USB · /dev/ttyACM0"],
        details: [{ label: "Access", value: "Read-only tap" }],
      },
    ],
    edges: [
      {
        id: "uart-link",
        from: "uno",
        to: "pi",
        protocol: "UART / Serial (TX/RX)",
        label: "UART",
        status: "vulnerable",
        active: true,
        details: [
          { label: "Transport", value: "UART via USB serial bridge" },
          { label: "Baud", value: "115200 8N1" },
        ],
      },
    ],
    hardening: { nodeIds: ["uno"], edgeIds: ["uart-link"] },
    actions: [
      {
        id: "sniff",
        label: "Attach Logic Sniffer",
        lines: [
          ["SYS", "Logic sniffer attached to TX/RX"],
          ["RX", "1234"],
          ["TX", "[DEBUG] comparing 1234 with 4829", "alert"],
        ],
        patchedLines: [
          ["SYS", "Logic sniffer attached to TX/RX"],
          ["RX", "1234"],
          ["TX", "DENIED", "secure"],
        ],
      },
      {
        id: "reset-board",
        label: "Reset Board",
        lines: [
          ["SYS", "Board reset", "warn"],
          ["TX", "[BOOT] admin pin = 4829", "alert"],
        ],
        patchedLines: [
          ["SYS", "Board reset", "warn"],
          ["TX", "[BOOT] keypad ready", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Recovered admin PIN",
      format: "pin",
      answer: "4829",
      success: "Correct. You recovered the admin PIN.",
    },
    patch: {
      file: "scenario1_serial.ino",
      language: "c",
      starter: r`// The firmware leaks its secret over UART.
// defined in secrets.h
const char* ADMIN_PIN = SECRET_PIN;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
  Serial.print("[BOOT] admin pin = ");
  Serial.println(ADMIN_PIN);
}

void loop() {
  if (Serial.available()) {
    String attempt = Serial.readStringUntil('\n');
    attempt.trim();
    Serial.print("[DEBUG] comparing " + attempt + " with ");
    Serial.println(ADMIN_PIN);
    digitalWrite(LED_BUILTIN, attempt == ADMIN_PIN ? HIGH : LOW);
  }
}
`,
      success: "Patched. Only protected values leave the board.",
      rules: [
        {
          id: "no-leak",
          label: "No secret or echoed input reaches serial output",
          kind: "no-leak",
          secrets: ["ADMIN_PIN", "SECRET_PIN"],
          literals: ["4829"],
          ports: ["Serial"],
          strict: true,
          fail: "Secret still reachable on serial output.",
        },
        {
          id: "check-kept",
          label: "Only the correct PIN lights the LED",
          kind: "gate",
          action: { write: "(?:LED_BUILTIN|13)" },
          facts: [r`==(?:ADMIN_PIN|SECRET_PIN)$`, r`==\w*(?:sha|hash|hmac|digest)\w*(?:\(.*\))?$`],
          fail: "The LED is not controlled by a correct comparison with the PIN.",
        },
      ],
    },
    coach: [
      "A serial wire is a postcard, not a sealed letter: anyone who can touch it can read every byte. What should a door controller ever need to say out loud?",
      "Watch the log twice: once right after a board reset, and once while a keypad attempt is being checked. Then find which statements in the sketch produce those two lines.",
      "Keep the comparison inside the chip and make output carry no information about the secret. Fixed status messages are safe; anything derived directly from the PIN or from the user's input is not. Check every path that writes to the port, not only the first one.",
    ],
    debrief: {
      summary: "Debug prints are a data channel. The board told anyone on the wire both the secret and every guess.",
      realWorld:
        "Exposed UART headers on routers and cameras routinely print boot logs, credentials or a root shell, and are a standard first step in hardware assessments.",
      cwe: { id: "CWE-1295", name: "Debug Messages Revealing Unnecessary Information" },
    },
  },
  {
    slug: "baud-rate-mismatch",
    unitId: "u1",
    order: 2,
    title: "Baud Rate Mismatch",
    shortTitle: "Baud",
    tags: ["UART"],
    difficulty: "core",
    xp: 150,
    brief: {
      context:
        "An environment sensor sends telemetry at 115200 baud. A second header carries a service console that the vendor assumes nobody can read, because it uses a different speed.",
      attack: "Probe the service header, find the right speed and read what it prints.",
      defense: "Remove the secret from the console. Changing the baud rate again is not a fix.",
      start: { nodeId: "sensor", label: "Inspect the sensor" },
    },
    nodes: [
      {
        id: "sensor",
        kind: "arduino",
        title: "Sensor node",
        role: "Temperature telemetry",
        x: 0,
        y: 0,
        status: "vulnerable",
        interfaces: ["USB · 115200", "Service header"],
        details: [{ label: "Service pins", value: "D10 / D11" }],
      },
      {
        id: "probe",
        kind: "logic-probe",
        title: "Serial probe",
        role: "Clipped to the service header",
        x: 420,
        y: 0,
        interfaces: ["RX clip"],
        details: [{ label: "Access", value: "Passive" }],
      },
    ],
    edges: [
      {
        id: "service-link",
        from: "sensor",
        to: "probe",
        protocol: "UART service console",
        label: "SVC",
        status: "vulnerable",
        active: true,
        details: baud,
      },
    ],
    hardening: { nodeIds: ["sensor"], edgeIds: ["service-link"] },
    actions: [
      {
        id: "sniff-fast",
        label: "Sniff at 115200",
        lines: [
          ["SYS", "Probe set to 115200 8N1"],
          ["RX", "~x?p?? ??~?x??", "warn"],
          ["SYS", "Unreadable. Something is there, at another speed.", "warn"],
        ],
        patchedLines: [
          ["SYS", "Probe set to 115200 8N1"],
          ["SYS", "The service header is silent", "secure"],
        ],
      },
      {
        id: "sniff-slow",
        label: "Sniff at 9600",
        lines: [
          ["SYS", "Probe set to 9600 8N1"],
          ["RX", "service key: FLAG{baud_is_not_a_secret}", "alert"],
        ],
        patchedLines: [
          ["SYS", "Probe set to 9600 8N1"],
          ["SYS", "No service key at any speed", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Recovered service key",
      format: "flag",
      answer: "FLAG{baud_is_not_a_secret}",
      success: "Correct. A baud rate is a setting, not a password.",
    },
    patch: {
      file: "sensor_node.ino",
      language: "c",
      starter: r`// Telemetry on USB, plus a "hidden" service console.
#include <SoftwareSerial.h>
SoftwareSerial maint(10, 11);          // service header
// injected at build time
const char* SERVICE_KEY = SECRET_KEY;

void setup() {
  Serial.begin(115200);
  maint.begin(9600);
  maint.print("service key: ");
  maint.println(SERVICE_KEY);
}

void loop() {
  Serial.print("temp=");
  Serial.println(analogRead(A0));
  delay(1000);
}
`,
      success: "Patched. No speed setting reveals the key, because it is never sent.",
      rules: [
        {
          id: "no-leak",
          label: "The service key is never sent on any port",
          kind: "no-leak",
          secrets: ["SERVICE_KEY", "SECRET_KEY"],
          literals: ["FLAG{baud_is_not_a_secret}"],
          ports: ["Serial", "maint"],
          fail: "Secret still reachable on a serial port.",
        },
        {
          id: "telemetry",
          label: "Temperature telemetry still reports",
          kind: "require",
          patterns: [r`^(?=[\s\S]*analogRead\s*\()(?=[\s\S]*\bSerial\s*\.\s*print)`],
          fail: "The sensor stopped reporting its reading.",
        },
      ],
    },
    coach: [
      "Imagine whispering a secret very slowly. Is it secret, or only hard to follow until someone slows down too? Which settings of a serial link can an attacker simply try in turn?",
      "Compare the two sniffs. Then look at which object in the sketch is configured with the second speed, and what it writes during startup.",
      "Treat every port the chip drives as public. The secret may exist in the program, but no output statement on any port should be able to carry it, and the normal telemetry path should keep working.",
    ],
    debrief: {
      summary: "There are only a handful of common baud rates, so an unusual one delays an attacker by seconds.",
      realWorld:
        "Hardware testers routinely cycle baud rates, or measure the shortest pulse with a logic analyser, to recover an unknown UART configuration.",
      cwe: { id: "CWE-656", name: "Reliance on Security Through Obscurity" },
    },
  },
  {
    slug: "i2c-bus-sniffing",
    unitId: "u1",
    order: 3,
    title: "I2C Bus Sniffing",
    shortTitle: "I2C",
    tags: ["I2C"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A keypad module tells a lock controller which code to open with, over two I2C wires that run along the door frame.",
      attack: "Clip a logic analyzer onto SDA and SCL and recover the unlock code.",
      defense: "Change the keypad sketch so the code itself never crosses the bus. The controller can send a fresh challenge to answer.",
      start: { nodeId: "keypad", label: "Inspect the keypad" },
    },
    nodes: [
      { id: "keypad", kind: "arduino", title: "Keypad module", role: "I2C controller", x: 0, y: 0, status: "vulnerable", interfaces: ["SDA A4", "SCL A5"], details: [{ label: "Firmware", value: "keypad.ino" }] },
      { id: "lock", kind: "arduino", title: "Lock controller", role: "I2C target at 0x42", x: 420, y: 0, interfaces: ["SDA A4", "SCL A5"], details: [{ label: "Address", value: "0x42" }] },
      { id: "probe", kind: "logic-probe", title: "Logic analyzer", role: "Clipped to the door frame", x: 0, y: 300, interfaces: ["2 channels"], details: [{ label: "Access", value: "Passive" }] },
    ],
    edges: [
      { id: "i2c", from: "keypad", to: "lock", protocol: "I2C · 100 kHz", label: "I2C", status: "vulnerable", active: true },
      { id: "clip", from: "keypad", to: "probe", protocol: "Passive probe", label: "Probe" },
    ],
    hardening: { nodeIds: ["keypad"], edgeIds: ["i2c"] },
    actions: [
      {
        id: "capture",
        label: "Capture a Transaction",
        traffic: ["i2c"],
        lines: [
          ["SYS", "Analyzer armed on SDA/SCL, 100 kHz"],
          ["RX", "START 0x42 W ACK"],
          ["RX", "DATA 37 33 35 31 ACK  ascii 7351", "alert"],
          ["RX", "STOP"],
          ["SYS", "The unlock code is readable byte for byte", "alert"],
        ],
        patchedLines: [
          ["SYS", "Analyzer armed on SDA/SCL, 100 kHz"],
          ["RX", "START 0x42 R ACK"],
          ["RX", "CHALLENGE 9f 1c 77 e0 ACK"],
          ["RX", "START 0x42 W ACK"],
          ["RX", "RESPONSE 5b d2 08 aa 41 c3 ... ACK", "secure"],
          ["SYS", "A new response every time, and no code on the wire", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered unlock code", format: "pin", answer: "7351", success: "Correct. Two clips and you had the code." },
    patch: {
      file: "keypad.ino",
      language: "c",
      starter: r`// Provided by the lab: hmacSHA256(key, challenge,
// reply) writes a keyed digest into reply.
// The lock hands out a fresh 4-byte challenge: ask for
// it with Wire.requestFrom, then read it before
// answering.
#include <Wire.h>
// UNLOCK_CODE, shared with the lock
#include "secrets.h"

const byte LOCK_ADDRESS = 0x42;

void setup() {
  Wire.begin();
}

void sendUnlock() {
  Wire.beginTransmission(LOCK_ADDRESS);
  Wire.write(UNLOCK_CODE);
  Wire.endTransmission();
}

void loop() {
  if (correctCodeTyped()) {
    sendUnlock();
  }
}
`,
      success: "Patched. The bus now carries a one-time response, not the code.",
      rules: [
        { id: "no-leak", label: "The code never crosses the bus", kind: "no-leak", secrets: ["UNLOCK_CODE"], literals: ["7351"], ports: ["Wire"], fail: "The code is still written to the bus." },
        { id: "challenge", label: "The lock can ask for a fresh value", kind: "require", patterns: [r`Wire\s*\.\s*requestFrom\s*\(`], fail: "Nothing is read from the lock, so every transmission looks the same and can be replayed." },
        
        { id: "replies", label: "The keypad still answers the lock", kind: "require", patterns: [r`Wire\s*\.\s*(?:write|print)\s*\(`], fail: "The keypad no longer sends anything." },
        { id: "from-lock", label: "The answer uses the lock's challenge", kind: "require", patterns: [r`Wire\s*\.\s*readBytes\s*\(\s*(?:\([^()]*\)\s*)?&?\s*(\w+)[^;]*;[\s\S]*?(?:[,(^]\s*\1\b|\b\1\s*\[)`, r`\b(\w+)\s*\[[^\]]*\]\s*=\s*Wire\s*\.\s*read\s*\([^;]*;[\s\S]*?(?:[,(^]\s*\1\b|=\s*\1\s*\[)`, r`\b(\w+)\s*(?:=|\|=)[^;]*Wire\s*\.\s*read\s*\([^;]*;[\s\S]*?(?:[Hh]mac|[Cc]mac|HMAC|CMAC)\w*\s*\([^;]*\b\1\b`], fail: "The value that is signed was not read from the lock." },
      ],
    },
    coach: [
      "Anyone holding a probe hears everything said on a shared wire. What could you say that proves you know a secret without saying it?",
      "Look at what the keypad puts on the bus, and ask whether it would differ between two unlocks.",
      "Have the lock send an unpredictable number first. The keypad replies with a keyed digest of that number, and the lock computes the same digest to compare.",
    ],
    debrief: {
      summary: "I2C has no confidentiality or authentication: every byte is visible to anything wired to the two lines.",
      realWorld: "A cheap logic analyzer and two clips are enough to read I2C traffic, including keypad codes and EEPROM contents, without disturbing the bus. A four-digit code is also too short to key an HMAC: real devices use a long random key, separate from anything people type.",
      cwe: { id: "CWE-319", name: "Cleartext Transmission of Sensitive Information" },
    },
  },
  {
    slug: "spi-bus-eavesdrop",
    unitId: "u1",
    order: 4,
    title: "SPI Key Eavesdrop",
    shortTitle: "SPI",
    tags: ["SPI"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A sensor's microcontroller keeps its radio key and loads it into the radio chip over SPI at every boot, because the radio forgets it without power. The radio can encrypt by itself once it holds a key.",
      attack: "Probe the SPI traces during boot and recover what the firmware pushes across.",
      defense: "Provision the key into the radio once, in the factory, and stop sending it at runtime. Readings must still go out.",
      start: { nodeId: "mcu", label: "Inspect the microcontroller" },
    },
    nodes: [
      { id: "mcu", kind: "arduino", title: "Sensor MCU", role: "SPI controller", x: 0, y: 0, status: "vulnerable", interfaces: ["SCK", "MOSI", "MISO", "CS"], details: [{ label: "Firmware", value: "sensor.ino" }] },
      { id: "radio", kind: "service", title: "Radio chip", role: "Encrypts and transmits", x: 420, y: 0, interfaces: ["SPI"], details: [{ label: "Key store", value: "Write-only register" }] },
      { id: "probe", kind: "logic-probe", title: "Logic analyzer", role: "On the PCB traces", x: 0, y: 300, interfaces: ["4 channels"], details: [{ label: "Access", value: "Passive" }] },
    ],
    edges: [
      { id: "spi", from: "mcu", to: "radio", protocol: "SPI · 4 MHz", label: "SPI", status: "vulnerable", active: true },
      { id: "clip", from: "mcu", to: "probe", protocol: "Passive probe", label: "Probe" },
    ],
    hardening: { nodeIds: ["mcu"], edgeIds: ["spi"] },
    actions: [
      {
        id: "boot-capture",
        label: "Capture Boot Traffic",
        traffic: ["spi"],
        lines: [
          ["SYS", "Power cycled, capturing CS frames"],
          ["TX", "MOSI 01 (LOAD_KEY)"],
          ["TX", "MOSI FLAG{spi_traces_tell_all}", "alert"],
          ["TX", "MOSI 02 (SEND) temp=21.4"],
          ["SYS", "The radio key crossed the board in the clear", "alert"],
        ],
        patchedLines: [
          ["SYS", "Power cycled, capturing CS frames"],
          ["TX", "MOSI 02 (SEND) temp=21.4", "secure"],
          ["SYS", "No key material on the bus", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered radio key", format: "flag", answer: "FLAG{spi_traces_tell_all}", success: "Correct. The key was on the traces at every boot." },
    patch: {
      file: "sensor.ino",
      language: "c",
      starter: r`#include <SPI.h>
#include "secrets.h"   // RADIO_KEY

const byte CMD_LOAD_KEY = 0x01;
const byte CMD_SEND = 0x02;

void setup() {
  SPI.begin();
  SPI.transfer(CMD_LOAD_KEY);
  SPI.transfer(RADIO_KEY, sizeof(RADIO_KEY));
}

void loop() {
  byte reading = readTemperature();
  SPI.transfer(CMD_SEND);
  SPI.transfer(reading);
  delay(60000);
}
`,
      success: "Patched. The radio keeps its own key and the bus carries only readings.",
      rules: [
        { id: "no-leak", label: "The key never crosses the board", kind: "no-leak", secrets: ["RADIO_KEY"], ports: ["SPI"], fail: "The key is still clocked out over SPI." },
        { id: "no-load", label: "Runtime code cannot load keys", kind: "forbid", patterns: [r`transfer\s*\(\s*CMD_LOAD_KEY`], fail: "The firmware still issues the key-load command at boot." },
        { id: "sends", label: "Readings are still sent", kind: "require", patterns: [r`SPI\s*\.\s*transfer\s*\(\s*CMD_SEND`, r`\{\s*CMD_SEND\b[\s\S]*?SPI\s*\.\s*transfer`], fail: "The sensor stopped reporting." },
      ],
    },
    coach: [
      "A secret that travels on every boot can be caught on any boot. Does this one need to travel at all?",
      "Read what happens in setup and compare it with what the radio already knows how to remember.",
      "Separate provisioning from operation: the key is written once on a trusted bench, and the shipped firmware only ever asks the radio to use it.",
    ],
    debrief: {
      summary: "Board traces are as readable as a cable. Keys belong inside the part that uses them.",
      realWorld: "Hardware teardowns routinely recover radio network keys by probing SPI between a microcontroller and its radio.",
      cwe: { id: "CWE-319", name: "Cleartext Transmission of Sensitive Information" },
    },
  },
  {
    slug: "uboot-console",
    unitId: "u1",
    order: 5,
    title: "Bootloader Console",
    shortTitle: "U-Boot",
    tags: ["UART"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A network camera runs U-Boot. Its serial pads are on the board, and the bootloader waits a few seconds for a keypress before starting Linux.",
      attack: "Interrupt the boot countdown and use the bootloader prompt to get a root shell.",
      defense: "Harden the boot environment so nobody at the serial port can stop the boot or be handed a shell.",
      start: { nodeId: "camera", label: "Inspect the camera" },
    },
    nodes: [
      { id: "camera", kind: "raspberry-pi", title: "IP camera", role: "Linux board", x: 0, y: 0, status: "vulnerable", interfaces: ["UART pads"], details: [{ label: "Bootloader", value: "U-Boot" }] },
      { id: "laptop", kind: "host", title: "Your laptop", role: "USB-serial adapter", x: 420, y: 0, interfaces: ["115200 8N1"], details: [{ label: "Access", value: "Physical" }] },
    ],
    edges: [{ id: "serial", from: "camera", to: "laptop", protocol: "UART · 115200", label: "UART", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["camera"], edgeIds: ["serial"] },
    actions: [
      {
        id: "interrupt",
        label: "Interrupt Autoboot",
        traffic: ["serial"],
        lines: [
          ["RX", "U-Boot 2023.04"],
          ["RX", "Hit any key to stop autoboot:  3", "warn"],
          ["TX", "(space)"],
          ["TX", "=> setenv bootargs ${bootargs} init=/bin/sh; boot"],
          ["RX", "# cat /etc/flag", "warn"],
          ["RX", "FLAG{autoboot_gave_me_root}", "alert"],
        ],
        patchedLines: [
          ["RX", "U-Boot 2023.04"],
          ["TX", "(space)"],
          ["RX", "Starting kernel ...", "secure"],
          ["SYS", "Keypresses are ignored", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{autoboot_gave_me_root}", success: "Correct. Three seconds was all you needed." },
    patch: {
      file: "uboot.env",
      language: "conf",
      starter: `# bootdelay is how long U-Boot waits for a key. 0 can
# still be interrupted; one negative value skips the
# check.
# Boot environment. The delay helps during development.
bootdelay=3
bootargs=console=ttyS0,115200 root=/dev/mmcblk0p2
bootcmd=run load_kernel; bootm
recovery=setenv bootargs \${bootargs} init=/bin/sh; boot
`,
      success: "Patched. The countdown can't be interrupted and no shortcut to a shell remains.",
      rules: [
        {
          id: "no-interrupt",
          label: "A keypress cannot stop the boot",
          kind: "any",
          fail: "Anyone on the serial pads can still reach the bootloader prompt.",
          rules: [
            { id: "disabled", label: "Autoboot abort disabled", kind: "directive", key: "bootdelay", allowed: ["-2"], fail: "The countdown can be interrupted." },
            { id: "keyed", label: "Stop sequence is secret", kind: "require", scope: "text", flags: "m", patterns: [r`^bootstopkeysha256=[0-9a-fA-F]{64}\s*$`], fail: "No secret stop sequence." },
          ],
        },
        { id: "no-shell", label: "No script hands out a shell", kind: "forbid", scope: "text", patterns: [r`\b(?:rd)?init=\S*(?:sh|busybox)\b`], fail: "An environment script still boots straight into a root shell." },
        { id: "boots", label: "The camera still boots", kind: "require", scope: "text", flags: "m", patterns: [r`^bootcmd=.*boot`], fail: "Without a boot command the camera never starts." },
        { id: "no-single", label: "No single-user mode", kind: "forbid", scope: "text", patterns: [r`bootargs[^\n]*[ \t]single\b`], fail: "Single-user mode gives a root shell without a password." },
      ],
    },
    coach: [
      "A bootloader prompt runs before any login exists. Who is supposed to be able to reach it on a camera bolted to a wall?",
      "Look at how long the board waits for a human, and at what the leftover scripts would do for whoever got there.",
      "Production boards skip the abort check entirely, or require a secret stop sequence, and carry no script that replaces the init process with a shell.",
    ],
    debrief: {
      summary: "Whoever controls the bootloader controls what the operating system becomes.",
      realWorld: "Interrupting U-Boot over UART is one of the most common ways researchers gain root on routers and cameras.",
      cwe: { id: "CWE-306", name: "Missing Authentication for Critical Function" },
    },
  },
  {
    slug: "exposed-jtag-pads",
    unitId: "u1",
    order: 6,
    title: "Exposed JTAG Pads",
    shortTitle: "JTAG",
    tags: ["JTAG"],
    difficulty: "boss",
    xp: 250,
    brief: {
      context:
        "A smart plug shipped with its factory debug pads still live. The fuse map that configures the chip was never changed from development settings.",
      attack: "Find the debug port on the pads, then read the flash out of the chip.",
      defense: "Lock the debug interfaces and protect the flash in the production fuse map.",
      start: { nodeId: "board", label: "Inspect the board" },
    },
    nodes: [
      {
        id: "board",
        kind: "arduino",
        title: "Smart plug board",
        role: "MCU with test pads",
        x: 0,
        y: 0,
        status: "vulnerable",
        interfaces: ["JTAG pads", "SWD pads"],
        details: [{ label: "Fuse map", value: "board_fuses.cfg" }],
      },
      {
        id: "adapter",
        kind: "logic-probe",
        title: "Debug adapter",
        role: "Pogo pins on the pads",
        x: 420,
        y: 0,
        interfaces: ["TCK TMS TDI TDO"],
        details: [{ label: "Tool", value: "OpenOCD" }],
      },
    ],
    edges: [
      {
        id: "jtag-link",
        from: "board",
        to: "adapter",
        protocol: "JTAG",
        label: "JTAG",
        status: "vulnerable",
        active: false,
      },
    ],
    hardening: { nodeIds: ["board"], edgeIds: ["jtag-link"] },
    actions: [
      {
        id: "probe",
        label: "Probe the Pads",
        traffic: ["jtag-link"],
        capture: { key: "tap", value: "0x4BA00477", patchedValue: "none" },
        lines: [
          ["TX", "scan_chain"],
          ["RX", "TAP found: IDCODE 0x4BA00477", "warn"],
        ],
        patchedLines: [
          ["TX", "scan_chain"],
          ["RX", "No TAP responds: debug port disabled", "secure"],
        ],
      },
      {
        id: "dump",
        label: "Halt Core & Dump Flash",
        needs: { key: "tap", message: "No debug target yet. Probe the pads first." },
        traffic: ["jtag-link"],
        lines: [
          ["TX", "halt; flash read_bank 0 dump.bin"],
          ["RX", "wrote 262144 bytes to dump.bin", "warn"],
          ["TX", "strings dump.bin | grep FLAG"],
          ["RX", "FLAG{jtag_left_the_door_open}", "alert"],
        ],
        patchedLines: [
          ["TX", "halt; flash read_bank 0 dump.bin"],
          ["RX", "Error: target not accessible, flash read protected", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Flag from the flash dump",
      format: "flag",
      answer: "FLAG{jtag_left_the_door_open}",
      success: "Correct. With a live debug port, the chip hands over everything.",
    },
    patch: {
      file: "board_fuses.cfg",
      language: "conf",
      starter: `# readout_protection: 0 = off, 1 = protected, 2 =
# permanent.
# Fuse map flashed at the factory. Still on development
# settings.
jtag.enabled = true
swd.enabled = true
flash.readout_protection = 0
secure_boot = false
`,
      success: "Patched. The pads are dead and the flash cannot be read back.",
      rules: [
        { id: "jtag", label: "JTAG is disabled", kind: "directive", key: "jtag.enabled", allowed: ["false", "no", "0", "off", "disabled"], fail: "The JTAG port still answers." },
        { id: "swd", label: "The second debug port is closed", kind: "directive", key: "swd.enabled", allowed: ["false", "no", "0", "off", "disabled"], fail: "A second debug interface is still open." },
        { id: "rdp", label: "Flash cannot be read back", kind: "directive", key: "flash.readout_protection", allowed: ["1", "2"], fail: "Flash readout protection is off." },
        { id: "boot", label: "Only signed firmware boots", kind: "directive", key: "secure_boot", allowed: ["true", "yes", "1", "on", "enabled"], fail: "The chip boots any image written to it." },
      ],
    },
    coach: [
      "A debug port is a master key the factory uses to open the device from inside. What happens to a master key after the building is handed to the customer?",
      "Read the probe result, then the fuse map. There is more than one way into this chip, and one setting decides whether memory can be copied out even by someone who gets in.",
      "Think in layers: close every debug interface, forbid reading memory back, and make the chip refuse code it cannot authenticate. Each layer should hold if another fails.",
    ],
    debrief: {
      summary: "Test pads are not secret. A debug port with no lock gives full control of the processor and its memory.",
      realWorld:
        "Researchers regularly extract firmware and keys from consumer and industrial devices through unlabelled JTAG or SWD pads found with a multimeter or a JTAGulator.",
      cwe: { id: "CWE-1191", name: "On-Chip Debug and Test Interface With Improper Access Control" },
    },
  },
];
