/** Unit 4: Firmware & Memory. Plain data; see docs/LAB_AUTHORING_GUIDE.md. */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

export const labs: LabSpec[] = [
  {
    slug: "secrets-in-rodata",
    unitId: "u4",
    order: 1,
    title: "Secrets in Flash",
    shortTitle: "Rodata",
    tags: ["Firmware"],
    difficulty: "intro",
    xp: 100,
    brief: {
      context: "A connected thermostat posts readings to its vendor cloud with an API key that is compiled into every unit's firmware.",
      attack: "Dump the flash and pull the key out of the binary.",
      defense: "Keep the key out of the firmware image and load a per-device one at run time.",
      start: { nodeId: "stat", label: "Inspect the thermostat" },
    },
    nodes: [
      { id: "stat", kind: "arduino", title: "Thermostat", role: "Posts readings", x: 0, y: 0, status: "vulnerable", interfaces: ["ICSP header"], details: [{ label: "Firmware", value: "thermostat.ino" }] },
      { id: "laptop", kind: "host", title: "Your laptop", role: "Flash programmer", x: 420, y: 0, interfaces: ["USB ISP"], details: [{ label: "Tools", value: "avrdude, strings" }] },
    ],
    edges: [{ id: "isp-link", from: "stat", to: "laptop", protocol: "In-system programming", label: "ISP", status: "vulnerable", active: false }],
    hardening: { nodeIds: ["stat"], edgeIds: ["isp-link"] },
    actions: [
      {
        id: "dump",
        label: "Dump the Flash",
        traffic: ["isp-link"],
        capture: { key: "dump", value: "dump.bin", patchedValue: "dump.bin" },
        lines: [
          ["TX", "$ avrdude -c usbasp -p m328p -U flash:r:dump.bin:r"],
          ["RX", "avrdude: 32256 bytes of flash read", "warn"],
        ],
        patchedLines: [
          ["TX", "$ avrdude -c usbasp -p m328p -U flash:r:dump.bin:r"],
          ["RX", "avrdude: 32256 bytes of flash read"],
        ],
      },
      {
        id: "strings",
        label: "Run strings on the Dump",
        needs: { key: "dump", message: "No image yet. Dump the flash first." },
        lines: [
          ["TX", "$ strings dump.bin"],
          ["RX", "https://cloud.thermo.test/v1/readings"],
          ["RX", "API key: FLAG{strings_never_lie}", "alert"],
        ],
        patchedLines: [
          ["TX", "$ strings dump.bin"],
          ["RX", "https://cloud.thermo.test/v1/readings"],
          ["SYS", "No credential in the image", "secure"],
        ],
      },
    ],
    challenge: { label: "Key recovered from the dump", format: "flag", answer: "FLAG{strings_never_lie}", success: "Correct. Compiled is not the same as hidden." },
    patch: {
      file: "thermostat.ino",
      language: "c",
      starter: r`// Posts a reading to the vendor cloud every minute.
#include <EEPROM.h>

const char* API_KEY = "sk_live_same_on_every_unit";

void setup() {
  Serial.begin(115200);
}

void loop() {
  sendReading(API_KEY, analogRead(A0));
  delay(60000);
}
`,
      success: "Patched. The image holds no credential.",
      rules: [
        {
          id: "no-literal",
          label: "No credential is compiled into the image",
          kind: "forbid",
          scope: "text",
          flags: "i",
          patterns: [
            r`\b(?=\w*?(?:key|secret|token|passw))\w+\s*(?:\[[^\]]*\])?\s*=\s*\{?\s*["'][^"'\n]{6,}["']`,
            r`#\s*define\s+(?=\w*?(?:key|secret|token|passw))\w+\s+["']`,
            r`"(?:sk|live|pk)_\w+`,
            r`"(?=[\w-]*\d)[\w-]{12,}"`,
            r`\bsendReading\s*\(\s*(?:String\s*\(\s*)?"`,
          ],
          fail: "A credential is still written into the source.",
        },
        {
          id: "provisioned",
          label: "The key is loaded from per-device storage",
          kind: "require",
          flags: "i",
          patterns: [r`EEPROM\s*\.\s*(?:get|read)\s*\(`, r`\bprefs\s*\.\s*get\w*\s*\(`, r`\bsecureElement\s*\.\s*\w+\s*\(`, r`\b(?:load|read)\w*key\w*\s*\(`, r`\beeprom_read_\w+\s*\(`],
          fail: "Nothing reads a provisioned key at run time.",
        },
        { id: "no-leak", label: "The key is never printed", kind: "no-leak", secrets: ["API_KEY", "apiKey", "deviceKey", "key"], ports: ["Serial"], fail: "Secret still reachable on serial output." },
        { id: "sends", label: "Readings are still sent", kind: "require", patterns: [r`sendReading\s*\(`], fail: "The thermostat stopped reporting." },
      ],
    },
    coach: [
      "Writing the safe combination inside every safe of the same model means opening one opens all. Where could each unit keep something only it knows?",
      "Look at what the dump yields, then at where that value is defined in the sketch. Would deleting the printout change what is inside the binary?",
      "Ship identical firmware with no secrets, give each device its own credential during provisioning, read it at run time from storage kept out of the shared image, with the chip's read-out lock set, and be able to revoke one device without touching the rest.",
    ],
    debrief: {
      summary: "Anything compiled in can be extracted. One shared key turns one stolen unit into a fleet-wide breach.",
      realWorld: "Firmware audits frequently find cloud keys, private certificates and passwords with nothing more than the strings utility.",
      cwe: { id: "CWE-798", name: "Use of Hard-coded Credentials" },
    },
  },
  {
    slug: "serial-buffer-overflow",
    unitId: "u4",
    order: 2,
    title: "Serial Buffer Overflow",
    shortTitle: "Overflow",
    tags: ["UART", "Firmware"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A door controller console copies incoming bytes into a 16-byte buffer and never checks how many have arrived. An admin flag sits right after it in memory.",
      attack: "Send a line long enough to overwrite the flag.",
      defense: "Never write past the buffer, and keep room for the string terminator.",
      start: { nodeId: "door", label: "Inspect the controller" },
    },
    nodes: [
      { id: "laptop", kind: "host", title: "Your terminal", role: "Sends console lines", x: 0, y: 0, interfaces: ["USB · 115200"], details: [{ label: "Access", value: "Console only" }] },
      { id: "door", kind: "arduino", title: "Door controller", role: "Serial command console", x: 420, y: 0, status: "vulnerable", interfaces: ["RX 115200"], details: [{ label: "Buffer", value: "char cmd[16]" }] },
    ],
    edges: [{ id: "console", from: "laptop", to: "door", protocol: "UART console", label: "UART", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["door"], edgeIds: ["console"] },
    actions: [
      {
        id: "normal",
        label: "Send a Normal Command",
        lines: [
          ["TX", "STATUS"],
          ["RX", "OK locked admin=0"],
        ],
        patchedLines: [
          ["TX", "STATUS"],
          ["RX", "OK locked admin=0", "secure"],
        ],
      },
      {
        id: "overflow",
        label: "Send 17 Bytes",
        lines: [
          ["TX", "AAAAAAAAAAAAAAAAA", "warn"],
          ["RX", "OK locked admin=65", "alert"],
          ["RX", "ADMIN MODE FLAG{one_byte_too_far}", "alert"],
        ],
        patchedLines: [
          ["TX", "AAAAAAAAAAAAAAAAA", "warn"],
          ["RX", "OK locked admin=0 (line truncated)", "secure"],
        ],
      },
    ],
    challenge: { label: "Admin mode flag", format: "flag", answer: "FLAG{one_byte_too_far}", success: "Correct. The seventeenth byte landed in the admin flag." },
    patch: {
      file: "console.ino",
      language: "c",
      starter: r`char cmd[16];
bool isAdmin = false;  // sits right after cmd in memory
uint8_t len = 0;

void setup() {
  Serial.begin(115200);
}

void loop() {
  if (Serial.available()) {
    char c = Serial.read();
    if (c == '\n') {
      cmd[len] = '\0';
      handleCommand(cmd);
      len = 0;
    } else {
      cmd[len++] = c;
    }
  }
}
`,
      success: "Patched. Long lines can no longer reach neighbouring memory.",
      rules: [
        {
          id: "bounded",
          label: "Every write is bounds-checked",
          kind: "any",
          rules: [
            {
              id: "index",
              label: "Index is checked",
              kind: "gate",
              action: { store: "cmd" },
              facts: [
                r`^len<\(?(?:sizeof\(?cmd\)?|(?:CMD|BUF|BUFFER|MAX|LINE)_?\w*)-1\)?$`,
                r`^len<(?:[1-9]|1[0-5])$`,
                r`^len<=(?:\d|1[0-4])$`,
                r`^len<=(?:sizeof\(?cmd\)?|(?:CMD|BUF|BUFFER|MAX|LINE)_?\w*)-2$`,
                r`^len\+1<(?:sizeof\(?cmd\)?|(?:CMD|BUF|BUFFER|MAX|LINE)_?\w*)$`,
              ],
              fail: "A byte can be stored without checking the index.",
            },
            { id: "helper", label: "Bounded read", kind: "require", patterns: [r`^(?![\s\S]*\bcmd\s*\[[^\]]*\]\s*=(?!=)(?!\s*(?:§\d+§|0\s*;)))[\s\S]*readBytesUntil\s*\([^;]*\bcmd\b[^;]*sizeof\s*\(?\s*cmd\s*\)?\s*-\s*1`], fail: "No bounded read is used." },
          ],
          fail: "The buffer index can still grow past the end.",
        },
        {
          id: "index-bounded",
          label: "The index never runs past the buffer",
          kind: "gate",
          action: { increment: "len" },
          facts: [
            r`^len<\(?(?:sizeof\(?cmd\)?|(?:CMD|BUF|BUFFER|MAX|LINE)_?\w*)-1\)?$`,
            r`^len<(?:[1-9]|1[0-5])$`,
            r`^len<=(?:\d|1[0-4])$`,
            r`^len<=(?:sizeof\(?cmd\)?|(?:CMD|BUF|BUFFER|MAX|LINE)_?\w*)-2$`,
            r`^len\+1<(?:sizeof\(?cmd\)?|(?:CMD|BUF|BUFFER|MAX|LINE)_?\w*)$`,
          ],
          vacuous: true,
          fail: "The index still advances without a limit, so the terminator lands outside the buffer.",
        },
        { id: "terminator-room", label: "Room is kept for the terminator", kind: "forbid", patterns: [r`<=\s*sizeof\s*\(\s*cmd\s*\)(?!\s*-)`, r`(?<!\+\s*1\s*)<\s*sizeof\s*\(\s*cmd\s*\)(?!\s*-)`, r`(?<!\+\s*1\s*)<\s*16\b`, r`<=\s*1[5-9]\b`], fail: "Off by one: the terminator would land outside the buffer." },
        { id: "terminated", label: "The command is still a terminated string", kind: "require", scope: "text", patterns: [r`cmd\s*\[[^\]]+\]\s*=\s*(?:'\\0'|0)\s*;`], fail: "The buffer is no longer terminated." },
        { id: "handles", label: "Commands are still handled", kind: "require", patterns: [r`handleCommand\s*\(\s*cmd`], fail: "The console no longer runs commands." },
      ],
    },
    coach: [
      "A 16-seat row with no usher: the seventeenth guest sits in whatever is next. Who in this program is counting seats?",
      "Note the response after the long line: which variable changed although you never sent a command for it? Then look at the statement that stores each incoming byte.",
      "Before storing, ask whether there is space for this byte and the terminator that follows. If not, drop the byte or the whole line. The limit should come from the buffer's own size so they cannot drift apart.",
    ],
    debrief: {
      summary: "Memory has no walls. An unchecked index turns input into writes over whatever is adjacent.",
      realWorld: "Buffer overflows in network and serial parsers remain a common source of remote code execution in embedded devices.",
      cwe: { id: "CWE-120", name: "Buffer Copy without Checking Size of Input" },
    },
  },
  {
    slug: "format-string-console",
    unitId: "u4",
    order: 3,
    title: "Format String Leak",
    shortTitle: "Format",
    tags: ["UART"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A meter's service console echoes each command back with printf, using the typed text as the format.",
      attack: "Send format specifiers instead of a command and make the meter read its own memory.",
      defense: "Change the firmware so typed text is printed as data, never as a format.",
      start: { nodeId: "meter", label: "Inspect the meter" },
    },
    nodes: [
      { id: "laptop", kind: "host", title: "Your terminal", role: "Sends console lines", x: 0, y: 0, interfaces: ["USB · 115200"], details: [{ label: "Access", value: "Console only" }] },
      { id: "meter", kind: "arduino", title: "Energy meter", role: "Service console", x: 420, y: 0, status: "vulnerable", interfaces: ["RX 115200"], details: [{ label: "Board", value: "32-bit MCU" }] },
    ],
    edges: [{ id: "serial", from: "laptop", to: "meter", protocol: "UART · 115200", label: "UART", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["meter"], edgeIds: ["serial"] },
    actions: [
      {
        id: "probe",
        label: "Send %x %x %x %s",
        traffic: ["serial"],
        lines: [
          ["TX", "%x %x %x %s"],
          ["RX", "20001f4c 8 0 FLAG{printf_reads_the_stack}", "alert"],
          ["SYS", "printf pulled values from the stack to satisfy your specifiers", "alert"],
        ],
        patchedLines: [
          ["TX", "%x %x %x %s"],
          ["RX", "unknown command: %x %x %x %s", "secure"],
        ],
      },
    ],
    challenge: { label: "Leaked string", format: "flag", answer: "FLAG{printf_reads_the_stack}", success: "Correct. Your input was running as a format." },
    patch: {
      file: "console.ino",
      language: "c",
      starter: r`char line[64];

void loop() {
  if (readLine(line, sizeof(line))) {
    if (!runCommand(line)) {
      Serial.print("unknown command: ");
      Serial.printf(line);
      Serial.println();
    }
  }
}
`,
      success: "Patched. Percent signs are just characters again.",
      rules: [
        { id: "literal-format", label: "Every format string is fixed", kind: "forbid", patterns: [r`\b(?:Serial\s*\.\s*)?printf\s*\(\s*(?!(?:F|PSTR)\s*\()[A-Za-z_]`, r`\bs?n?printf\s*\(\s*(?!(?:F|PSTR)\s*\()[A-Za-z_]\w*\s*,\s*[A-Za-z_(]\w*(?:\([^)]*\))?\s*\)`, r`\bsnprintf\s*\([^,;]*,[^,;]*,\s*[A-Za-z_]\w*\s*[,)]`], fail: "A variable is still used as a format string." },
        { id: "echo", label: "The console still echoes the command", kind: "require", patterns: [r`Serial\s*\.\s*(?:print|println|write)\s*\(\s*line\s*\)`, r`\bprintf\s*\(\s*§\d+§\s*,[^;]*\bline\b`, r`Serial\s*\.\s*print(?:ln)?\s*\([^;]*\+\s*line\s*\)`, r`Serial\s*\.\s*print(?:ln)?\s*\([^;]*\+\s*(?:String\s*\(\s*)?line\b`, r`\bsnprintf\s*\(\s*(\w+)\s*,[^;]*§\d+§\s*,[^;]*\bline\b[\s\S]*?\bprint(?:ln)?\s*\(\s*\1\b`, r`\bprintf\s*\(\s*F\s*\(\s*§\d+§\s*\)\s*,[^;]*\bline\b`, r`Serial\s*\.\s*(?:print|write)\s*\(\s*line\s*\[`, r`\bvoid\s+(\w+)\s*\(\s*(?:const\s+)?char\s*\*\s*(\w+)\s*\)\s*\{[^}]*Serial\s*\.\s*print(?:ln)?\s*\(\s*\2\s*\)`], fail: "Technicians no longer see what was rejected." },
        { id: "runs", label: "Commands still run", kind: "require", patterns: [r`runCommand\s*\(\s*line\s*\)`], fail: "The console no longer runs commands." },
        { id: "literal-only", label: "The format string is fixed text", kind: "forbid", patterns: [r`\b(?:Serial\s*\.\s*)?printf(?:_P)?\s*\(\s*(?!§|(?:F|PSTR)\s*\(\s*§)[^\s)]`], fail: "A format string comes from a variable." },
      ],
    },
    coach: [
      "printf trusts its first argument to describe what else it was given. What if a stranger writes that description?",
      "Look at which argument position the typed line occupies when it is printed.",
      "Keep the format a constant written by you, and hand user text to it as a value, or use a function that has no format at all.",
    ],
    debrief: {
      summary: "A user-controlled format string can read, and in some libraries write, memory.",
      realWorld: "Format string bugs have been found in router, printer and industrial device consoles.",
      cwe: { id: "CWE-134", name: "Use of Externally-Controlled Format String" },
    },
  },
  {
    slug: "length-wraparound",
    unitId: "u4",
    order: 4,
    title: "Length Field Wraparound",
    shortTitle: "Wrap",
    tags: ["Wi-Fi", "Firmware"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A gateway parses packets whose first byte says how long the payload is. It adds the header size in an 8-bit variable before checking the result.",
      attack: "Send a length so large the addition wraps around, and overrun the buffer.",
      defense: "Check the length in a way that cannot overflow before copying.",
      start: { nodeId: "gateway", label: "Inspect the gateway" },
    },
    nodes: [
      { id: "laptop", kind: "host", title: "Your laptop", role: "Crafts packets", x: 0, y: 0, interfaces: ["UDP"], details: [{ label: "Access", value: "Same LAN" }] },
      { id: "gateway", kind: "arduino", title: "Sensor gateway", role: "Parses packets", x: 420, y: 0, status: "vulnerable", interfaces: ["UDP 9000"], details: [{ label: "Buffer", value: "uint8_t buf[64]" }] },
    ],
    edges: [{ id: "udp", from: "laptop", to: "gateway", protocol: "UDP · 9000", label: "UDP", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["gateway"], edgeIds: ["udp"] },
    actions: [
      {
        id: "overflow",
        label: "Send len = 252",
        traffic: ["udp"],
        lines: [
          ["TX", "len=252 payload=AAAA..."],
          ["SYS", "252 + 4 stored in a byte is 0, which passes the check", "warn"],
          ["RX", "memcpy 252 bytes into buf[64]", "alert"],
          ["RX", "FLAG{the_length_wrapped_to_zero}", "alert"],
        ],
        patchedLines: [
          ["TX", "len=252 payload=AAAA..."],
          ["RX", "drop: length out of range", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{the_length_wrapped_to_zero}", success: "Correct. The check saw zero and copied 252 bytes." },
    patch: {
      file: "gateway.ino",
      language: "c",
      starter: r`#define HEADER 4
uint8_t buf[64];

void handlePacket(const uint8_t* data, uint8_t len) {
  uint8_t total = len + HEADER;
  if (total <= sizeof(buf)) {
    memcpy(buf + HEADER, data, len);
    process(buf);
  }
}
`,
      success: "Patched. No length, however large, gets past the check.",
      rules: [
        { id: "no-narrow", label: "The sum cannot wrap", kind: "forbid", patterns: [r`\b(?:uint8_t|byte|char)\s+\w+\s*=\s*(?:len|HEADER)\s*\+`, r`\b(?:uint8_t|byte|char)\s+(\w+)\s*;[\s\S]*?\b\1\s*=\s*(?:len|HEADER)\s*\+`], fail: "The total is still stored in a type that wraps around at 256." },
        { id: "bounded", label: "Oversized packets never reach the copy", kind: "gate", action: { call: "memcpy" }, facts: [r`^len<=?\(?sizeof\(buf\)-HEADER\)?$`, r`^total<=?sizeof\(buf\)$`, r`^len\+HEADER<=?sizeof\(buf\)$`, r`^HEADER\+len<=?sizeof\(buf\)$`, r`^len<=?(?:[1-5]?\d|60)$`, r`^len<6[01]$`, r`^\(uint16_t\)len\+HEADER<=?sizeof\(buf\)$`], fail: "The copy can still run with more bytes than the buffer has room for." },
        { id: "works", label: "Valid packets are still processed", kind: "require", patterns: [r`process\s*\(\s*buf\s*\)`], fail: "Packets are no longer processed." },
        { id: "wide", label: "The sum has room", kind: "forbid", patterns: [r`\b(?:u?int8_t|byte|char)\s+\w+\s*=[^;]*\blen\s*\+`, r`\(\s*(?:u?int8_t|byte)\s*\)\s*\(\s*len\s*\+`], fail: "An 8-bit total wraps around before it is compared." },
        { id: "whole", label: "The header is counted", kind: "forbid", patterns: [r`\btotal\s*=\s*len\s*;`], fail: "The total leaves out the header, so the copy can still run past the end." },
      ],
    },
    coach: [
      "A car's mileage counter rolls from the highest number back to zero. What does a safety check think when that happens?",
      "Work out what the total is when the length byte is close to its maximum, and what type holds it.",
      "Compare the untrusted length against the room that remains, so no arithmetic on it can exceed the type, or do the addition in a type wide enough to hold every possible result.",
    ],
    debrief: {
      summary: "A bounds check built on overflowing arithmetic checks the wrong number.",
      realWorld: "Integer wraparound in length fields is behind many memory-corruption flaws in network stacks.",
      cwe: { id: "CWE-190", name: "Integer Overflow or Wraparound" },
    },
  },
  {
    slug: "unsigned-ota-update",
    unitId: "u4",
    order: 5,
    title: "Unsigned OTA Update",
    shortTitle: "OTA",
    tags: ["OTA"],
    difficulty: "boss",
    xp: 250,
    brief: {
      context: "A hub downloads lock firmware over plain HTTP and flashes whatever arrives. No signature, no version check.",
      attack: "Impersonate the update server and push your own firmware.",
      defense: "Authenticate the server and the image, refuse downgrades and fail closed.",
      start: { nodeId: "hub", label: "Inspect the hub" },
    },
    nodes: [
      { id: "server", kind: "host", title: "Fake update server", role: "Your laptop, spoofing DNS", x: 0, y: 0, interfaces: ["HTTP 80"], details: [{ label: "Serves", value: "evil.bin" }] },
      { id: "hub", kind: "raspberry-pi", title: "Home hub", role: "Runs ota_update.py", x: 420, y: 0, status: "vulnerable", interfaces: ["ETH0", "USB"], details: [{ label: "Installed", value: "version 7" }] },
      { id: "lock", kind: "arduino", title: "Door lock", role: "Receives firmware", x: 420, y: 300, interfaces: ["USB · bootloader"], details: [{ label: "Boot check", value: "None" }] },
    ],
    edges: [
      { id: "ota-link", from: "server", to: "hub", protocol: "HTTP download", patchedProtocol: "HTTPS download", label: "HTTP", status: "vulnerable", active: true },
      { id: "flash-link", from: "hub", to: "lock", protocol: "Serial bootloader", label: "FLASH", status: "vulnerable", active: false },
    ],
    hardening: { nodeIds: ["hub", "lock"], edgeIds: ["ota-link", "flash-link"] },
    actions: [
      {
        id: "spoof",
        label: "Poison the Update Server",
        capture: { key: "evil", value: "evil.bin", patchedValue: "evil.bin" },
        lines: [
          ["SYS", "DNS spoof: updates.vendor.test now points at you", "warn"],
          ["TX", "manifest.json version=99 image=evil.bin"],
        ],
        patchedLines: [
          ["SYS", "DNS spoof: updates.vendor.test now points at you", "warn"],
          ["RX", "TLS: certificate does not match, connection refused", "secure"],
        ],
      },
      {
        id: "update",
        label: "Trigger an Update",
        needs: { key: "evil", message: "Your server is not in the path yet. Poison it first." },
        traffic: ["flash-link"],
        lines: [
          ["RX", "hub: downloaded evil.bin"],
          ["RX", "lock: flashing 48 KB", "warn"],
          ["RX", "lock: booted FLAG{unsigned_means_untrusted}", "alert"],
        ],
        patchedLines: [
          ["RX", "hub: signature invalid, update refused", "secure"],
          ["RX", "lock: still running version 7", "secure"],
        ],
      },
    ],
    challenge: { label: "Flag from your firmware", format: "flag", answer: "FLAG{unsigned_means_untrusted}", success: "Correct. The lock now runs your code." },
    patch: {
      file: "ota_update.py",
      language: "python",
      starter: `# Pushes new firmware to the door lock.
# Provided: verify_signature(image, signature,
# PUBLIC_KEY) is True only for a vendor-signed
# image. The manifest has version, signature.
import requests

CURRENT_VERSION = 7

def apply_update():
    manifest = requests.get("http://updates.vendor.test/manifest.json").json()
    image = requests.get(manifest["url"]).content
    flash(image)
`,
      success: "Patched. Only a newer image signed by the vendor gets flashed.",
      rules: [
        { id: "tls", label: "Downloads use an authenticated channel", kind: "forbid", scope: "text", patterns: [r`http://`, r`verify\s*=\s*False`, r`CERT_NONE`], fail: "The download channel is not authenticated." },
        { id: "verified", label: "The image is verified before it is flashed", kind: "require", patterns: [r`def\s+apply_update\b[^\n]*\n(?:\n|[ \t][^\n]*\n)*?[ \t][^\n]*?\bverify\w*\s*\([^\n]*(?:\n(?:[ \t][^\n]*)?)*?\n[ \t][^\n]*?\bflash\s*\(\s*\w+`], fail: "Nothing in the update path checks a signature before flashing." },
        { id: "vendor-key", label: "The check uses the vendor's public key", kind: "require", patterns: [r`\bverify\w*\s*\([^\n]*(?:public_key|pubkey|PUBLIC_KEY)|(?:public_key|pubkey|PUBLIC_KEY)\w*\s*\.\s*verify\s*\(`], fail: "Without the vendor's key, whoever serves the file can also vouch for it." },
        { id: "no-swallow", label: "Failures are not swallowed", kind: "forbid", patterns: [r`except[^\n]*:[ \t]*\n(?:[ \t]*(?:pass|(?:print|log[\w.]*)\([^\n]*\))[ \t]*(?:\n|$))+(?![ \t]*(?:raise|return|sys\.exit|pass|print|log))`], fail: "An exception handler lets a failed check carry on to the flash." },
        {
          id: "fail-closed",
          label: "A bad signature stops the update",
          kind: "require",
          patterns: [
            r`def\s+apply_update\b[^\n]*\n(?:\n|[ \t][^\n]*\n)*?[ \t][^\n]*?if\s+not\s+[\w.]*verify\w*\s*\(.*\)\s*:(?:\s*(?:print|log[\w.]*)\([^\n()]*\))*\s*(?:raise|return|sys\.exit)\b`,
            r`def\s+apply_update\b[^\n]*\n(?:\n|[ \t][^\n]*\n)*?[ \t][^\n]*?if\s+[\w.]*verify\w*\s*\(.*\)\s*:\s*flash\s*\(`,
            r`def\s+apply_update\b[^\n]*\n(?:\n|[ \t][^\n]*\n)*?[ \t][^\n]*?\b(\w+)\s*=\s*[\w.]*verify\w*\s*\([^\n]*\n\s*if\s+not\s+\1\s*:(?:\s*(?:print|log[\w.]*)\([^\n()]*\))*\s*(?:raise|return|sys\.exit)\b`,
            r`def\s+apply_update\b[^\n]*\n(?:\n|[ \t][^\n]*\n)*?[ \t][^\n]*?\b\w*(?:public_key|pubkey|PUBLIC_KEY)\w*\s*\.\s*verify\s*\(`,
          ],
          fail: "A failed check does not clearly prevent flashing.",
        },
        {
          id: "no-downgrade",
          label: "Older versions are refused",
          kind: "require",
          scope: "text",
          patterns: [
            r`if[^\n]*(?:version\w*["'\])]*(?:\s*,\s*\d+\s*\))?\s*<=\s*CURRENT_VERSION|CURRENT_VERSION\s*>=\s*[\w\[\]"'.()]*version)[^\n]*:(?:\s*(?:print|log[\w.]*)\([^\n()]*\))*\s*(?:raise|return|sys\.exit)\b`,
            r`if[^\n]*(?:version\w*["'\])]*(?:\s*,\s*\d+\s*\))?\s*>\s*CURRENT_VERSION|CURRENT_VERSION\s*<\s*[\w\[\]"'.()]*version)[^\n]*:(?:\n[ \t][^\n]*){0,6}?\bflash\s*\(`,
          ],
          fail: "An old, vulnerable release could be reinstalled.",
        },
      ],
    },
    coach: [
      "Would you install a parcel's contents just because it arrived at your door? What would the vendor have to attach that nobody else can produce?",
      "Trace the update function from download to flash: what is checked between those two points, and over which protocol did the data arrive?",
      "Fetch over an authenticated channel, verify a signature made with the vendor's private key against a public key already on the device, require a strictly newer version, and only then flash. Every failure path should stop.",
    ],
    debrief: {
      summary: "An update channel without signatures is remote code execution by design.",
      realWorld: "Standards such as ETSI EN 303 645 require devices to verify the authenticity and integrity of software updates.",
      cwe: { id: "CWE-494", name: "Download of Code Without Integrity Check" },
    },
  },
];
