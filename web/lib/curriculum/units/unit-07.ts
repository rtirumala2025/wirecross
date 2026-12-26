/** Unit 7: Supply Chain & Hardware Forensics. Plain data; see docs/LAB_AUTHORING_GUIDE.md. */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

export const labs: LabSpec[] = [
  {
    slug: "debug-pin-enumeration",
    unitId: "u7",
    order: 1,
    title: "Debug Pin Enumeration",
    shortTitle: "Pinout",
    tags: ["JTAG", "UART"],
    difficulty: "intro",
    xp: 100,
    brief: {
      context: "A smart meter has a row of unlabeled test points. The factory left every debug interface on, trusting that nobody would know which pad is which.",
      attack: "Probe the pads until they identify themselves, then read what the debug port offers.",
      defense: "Change the factory provisioning so shipped units expose no debug interface and cannot be switched back.",
      start: { nodeId: "meter", label: "Inspect the meter" },
    },
    nodes: [
      { id: "meter", kind: "arduino", title: "Smart meter", role: "Unlabeled 10-pad header", x: 0, y: 0, status: "vulnerable", interfaces: ["JTAG", "SWD", "UART"], details: [{ label: "Config", value: "provisioning.conf" }] },
      { id: "scanner", kind: "logic-probe", title: "Pin enumerator", role: "Tries every pad combination", x: 420, y: 0, interfaces: ["24 channels"], details: [{ label: "Access", value: "Board in hand" }] },
    ],
    edges: [{ id: "header", from: "meter", to: "scanner", protocol: "JTAG enumeration", label: "JTAG", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["meter"], edgeIds: ["header"] },
    actions: [
      {
        id: "enumerate",
        label: "Enumerate the Header",
        traffic: ["header"],
        lines: [
          ["SYS", "Trying TCK/TMS/TDI/TDO permutations on 10 pads"],
          ["RX", "IDCODE 0x4BA00477 on pads 3,5,7,9", "warn"],
          ["SYS", "UART shell also answers on pads 2,4"],
          ["RX", "$ cat factory.txt  FLAG{unlabeled_is_not_hidden}", "alert"],
        ],
        patchedLines: [
          ["SYS", "Trying TCK/TMS/TDI/TDO permutations on 10 pads"],
          ["RX", "No IDCODE, no console on any pad", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{unlabeled_is_not_hidden}", success: "Correct. The missing labels cost you a few seconds." },
    patch: {
      file: "provisioning.conf",
      language: "conf",
      starter: `# Factory provisioning for production units.
# The header has no silkscreen labels, so nobody will
# find it.
debug.jtag = enabled
debug.swd = enabled
debug.uart_shell = enabled
fuses.locked = false
`,
      success: "Patched. The pads lead nowhere, and the fuses keep it that way.",
      rules: [
        { id: "jtag", label: "JTAG is off", kind: "directive", key: "debug.jtag", allowed: ["disabled", "off", "false", "no", "0"], fail: "The chip still answers an enumeration scan." },
        { id: "swd", label: "The two-wire debug port is off", kind: "directive", key: "debug.swd", allowed: ["disabled", "off", "false", "no", "0"], fail: "A second debug route is still open." },
        { id: "shell", label: "No console shell ships", kind: "directive", key: "debug.uart_shell", allowed: ["disabled", "off", "false", "no", "0"], fail: "The serial pads still hand out a shell." },
        { id: "fused", label: "The setting is burned into the chip", kind: "directive", key: "fuses.locked", allowed: ["true", "yes", "1", "enabled", "on"], fail: "Anyone with a programmer can switch debugging back on." },
      ],
    },
    coach: [
      "If you remove the names from the doors, are the doors locked?",
      "Read each interface the factory file leaves on, and ask whether the choice could be undone later with the right tool.",
      "Production units switch every debug path off and then make that decision irreversible in hardware, so the label on a pad no longer matters.",
    ],
    debrief: {
      summary: "Pinout discovery is cheap. Hiding it delays an attacker by minutes.",
      realWorld: "Tools such as the JTAGulator exist to find unlabeled debug pins automatically, and often do.",
      cwe: { id: "CWE-1191", name: "On-Chip Debug and Test Interface With Improper Access Control" },
    },
  },
  {
    slug: "bootloader-downgrade",
    unitId: "u7",
    order: 2,
    title: "Bootloader Downgrade",
    shortTitle: "Downgrade",
    tags: ["OTA", "Firmware"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A door controller's bootloader checks the vendor signature on new firmware. Last year's release was also signed, and it has a known debug backdoor.",
      attack: "Flash the old, genuine image and use the hole that was fixed since.",
      defense: "Refuse any image older than what is installed, and remember the installed version.",
      start: { nodeId: "door", label: "Inspect the controller" },
    },
    nodes: [
      { id: "laptop", kind: "host", title: "Your laptop", role: "Serves signed images", x: 0, y: 0, interfaces: ["USB"], details: [{ label: "Archive", value: "v1.0, v2.3" }] },
      { id: "door", kind: "arduino", title: "Door controller", role: "Secure bootloader", x: 420, y: 0, status: "vulnerable", interfaces: ["USB bootloader"], details: [{ label: "Installed", value: "v2" }, { label: "Firmware", value: "bootloader.c" }] },
    ],
    edges: [{ id: "flash", from: "laptop", to: "door", protocol: "Firmware upload", label: "Flash", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["door"], edgeIds: ["flash"] },
    actions: [
      {
        id: "downgrade",
        label: "Flash Version 1",
        traffic: ["flash"],
        lines: [
          ["TX", "upload image v1 sig=OK"],
          ["RX", "signature valid, writing flash", "warn"],
          ["RX", "v1 boot: debug menu enabled"],
          ["RX", "FLAG{old_signatures_still_open}", "alert"],
        ],
        patchedLines: [
          ["TX", "upload image v1 sig=OK"],
          ["RX", "rejected: version 1 < installed 2", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{old_signatures_still_open}", success: "Correct. The signature was real; the version was not checked." },
    patch: {
      file: "bootloader.c",
      language: "c",
      starter: r`// verifySignature() checks the vendor signature over
// the header and body.
uint16_t installedVersion;

void onImage(const Image& img) {
  EEPROM.get(0, installedVersion);
  if (!verifySignature(img)) return;
  flashImage(img);
  EEPROM.put(0, img.version);
}
`,
      success: "Patched. Genuine but outdated images are refused.",
      rules: [
        { id: "newer", label: "Older images are never flashed", kind: "gate", action: { call: "flashImage" }, facts: [r`^[\w.>-]*ver\w*>=?\w*(?:installed|current|min|stored|floor)\w*$`], fail: "An image with a lower version number can still reach flash." },
        { id: "signed", label: "The signature is still enforced", kind: "gate", action: { call: "flashImage" }, facts: [r`^verifySignature\(.*\)(?::true|==true|!=false)$`], fail: "An unsigned image could be flashed." },
        { id: "remembered", label: "The new version is recorded", kind: "require", patterns: [r`EEPROM\s*\.\s*(?:put|write|update)\s*\([^;]*\bversion\b`, r`\b(\w+)\s*=\s*\w*[Vv]ersion\w*(?:\.\w+)?\s*;[\s\S]*?EEPROM\s*\.\s*(?:put|write|update)\s*\([^;]*\b\1\b`], fail: "The device forgets what it has installed." },
        { id: "loaded", label: "The installed version is read back", kind: "require", patterns: [r`EEPROM\s*\.\s*get\s*\([^;,]*,\s*(\w+)\s*\)[\s\S]*?(?:[<>]=?\s*\1\b|\b\1\s*[<>]=?)`, r`\b(\w+)\s*=\s*EEPROM\s*\.\s*read\s*\([\s\S]*?(?:[<>]=?\s*\1\b|\b\1\s*[<>]=?)`, r`[<>]=?\s*(\w+)\s*;[\s\S]*?EEPROM\s*\.\s*get\s*\([^;,]*,\s*\1\s*\)`], fail: "The version being compared against is never loaded from storage." },
        { id: "proven-first", label: "Nothing is stored before the signature passes", kind: "forbid", patterns: [r`EEPROM\s*\.\s*(?:put|write|update)\s*\([^;]*;[^}]*?verifySignature\s*\(`], fail: "The version is stored before the signature is checked, so a forged image can block all updates." },
      ],
    },
    coach: [
      "A genuine ticket from last year still has a genuine stamp. What else should the usher read?",
      "Compare what the bootloader knows about itself with what it asks of an incoming image.",
      "Keep the highest version ever accepted in storage that survives resets, and require every new image to be at least that recent before writing anything.",
    ],
    debrief: {
      summary: "A signature proves who made an image, not that it is still safe to run.",
      realWorld: "Downgrade to a signed but vulnerable release is a standard jailbreak technique against consoles and phones.",
      cwe: { id: "CWE-1328", name: "Security Version Number Mutable to Older Versions" },
    },
  },
  {
    slug: "flash-dump-secrets",
    unitId: "u7",
    order: 3,
    title: "Flash Dump Forensics",
    shortTitle: "Dump",
    tags: ["SPI", "Firmware"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A camera keeps its Wi-Fi password and cloud token in external flash. A clip and a cheap programmer read the whole chip in under a minute.",
      attack: "Dump the flash and search the image for secrets.",
      defense: "Configure flash and storage encryption for release, and close the ROM download mode.",
      start: { nodeId: "camera", label: "Inspect the camera" },
    },
    nodes: [
      { id: "camera", kind: "raspberry-pi", title: "IP camera", role: "Microcontroller + SPI flash", x: 0, y: 0, status: "vulnerable", interfaces: ["SOIC-8 flash"], details: [{ label: "Config", value: "sdkconfig" }] },
      { id: "programmer", kind: "logic-probe", title: "Clip programmer", role: "Reads the chip", x: 420, y: 0, interfaces: ["SPI"], details: [{ label: "Access", value: "Board in hand" }] },
    ],
    edges: [{ id: "dump", from: "camera", to: "programmer", protocol: "SPI read 0x03", label: "Dump", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["camera"], edgeIds: ["dump"] },
    actions: [
      {
        id: "read-chip",
        label: "Dump and Search",
        traffic: ["dump"],
        lines: [
          ["TX", "03 00 00 00 (read 4 MB)"],
          ["RX", "ssid=office-cams"],
          ["RX", "psk=FLAG{flash_remembers_everything}", "alert"],
          ["SYS", "strings dump.bin finds every secret", "alert"],
        ],
        patchedLines: [
          ["TX", "03 00 00 00 (read 4 MB)"],
          ["RX", "9d 41 f0 7a c2 ... high entropy", "secure"],
          ["SYS", "No readable strings in the image", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered Wi-Fi key", format: "flag", answer: "FLAG{flash_remembers_everything}", success: "Correct. The chip gave up everything it had." },
    patch: {
      file: "sdkconfig",
      language: "conf",
      starter: `# Production build settings.
CONFIG_SECURE_FLASH_ENC_ENABLED=n
CONFIG_SECURE_FLASH_ENCRYPTION_MODE_RELEASE=n
CONFIG_NVS_ENCRYPTION=n
CONFIG_SECURE_DISABLE_ROM_DL_MODE=n
`,
      success: "Patched. A dump now yields ciphertext, and the chip won't decrypt it on request.",
      rules: [
        { id: "flash", label: "Flash contents are encrypted", kind: "directive", key: "CONFIG_SECURE_FLASH_ENC_ENABLED", allowed: ["y"], fail: "The chip still stores plain text." },
        { id: "release", label: "Encryption is in release mode", kind: "directive", key: "CONFIG_SECURE_FLASH_ENCRYPTION_MODE_RELEASE", allowed: ["y"], fail: "Development mode lets an attacker reflash plaintext and read it back." },
        { id: "nvs", label: "Stored settings are encrypted", kind: "directive", key: "CONFIG_NVS_ENCRYPTION", allowed: ["y"], fail: "Credentials saved at run time stay readable." },
        { id: "rom", label: "ROM download mode is closed", kind: "directive", key: "CONFIG_SECURE_DISABLE_ROM_DL_MODE", allowed: ["y"], fail: "The boot ROM still offers to read memory for you." },
      ],
    },
    coach: [
      "If someone can photocopy your whole notebook, where should the secrets be, and in what form?",
      "Look at which protections are switched off, including the one that only differs between a developer unit and a shipped one.",
      "Encrypt the image and the settings partition with a key that never leaves the chip, use the irreversible production mode, and remove the ROM service that would read on an attacker's behalf.",
    ],
    debrief: {
      summary: "External flash is public to anyone holding the board unless it is encrypted.",
      realWorld: "Secondhand IoT devices are routinely dumped to recover previous owners' Wi-Fi passwords.",
      cwe: { id: "CWE-312", name: "Cleartext Storage of Sensitive Information" },
    },
  },
  {
    slug: "tamper-switch-bypass",
    unitId: "u7",
    order: 4,
    title: "Tamper Switch Bypass",
    shortTitle: "Tamper",
    tags: ["GPIO"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A payment kiosk has a lid switch that connects the tamper pin to ground when the lid opens. Cut its wire and the pin reads 'all is well' forever.",
      attack: "Cut the switch wire, open the case and use the unit while it believes it is closed.",
      defense: "The switch has been rewired to hold D2 to ground while the lid is shut. Treat an open circuit as tampering, and keep that verdict across reboots.",
      start: { nodeId: "kiosk", label: "Inspect the kiosk" },
    },
    nodes: [
      { id: "switch", kind: "service", title: "Lid switch", role: "Grounds D2 when opened", x: 0, y: 0, interfaces: ["2 wires"], details: [{ label: "To", value: "Pin D2 and GND" }] },
      { id: "kiosk", kind: "arduino", title: "Kiosk controller", role: "Holds payment keys", x: 420, y: 0, status: "vulnerable", interfaces: ["D2 input"], details: [{ label: "Firmware", value: "kiosk.ino" }] },
    ],
    edges: [{ id: "loop", from: "switch", to: "kiosk", protocol: "GPIO with pull-up", label: "D2", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["kiosk"], edgeIds: ["loop"] },
    actions: [
      {
        id: "cut",
        label: "Cut the Wire, Open the Lid",
        traffic: ["loop"],
        lines: [
          ["SYS", "Switch wire cut, lid removed", "warn"],
          ["RX", "tamper pin HIGH: no action"],
          ["TX", "read key slot 0"],
          ["RX", "FLAG{a_cut_wire_reads_closed}", "alert"],
        ],
        patchedLines: [
          ["SYS", "Switch wire cut, lid removed", "warn"],
          ["RX", "open circuit: TAMPER, keys wiped", "secure"],
          ["TX", "read key slot 0"],
          ["RX", "empty", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered key", format: "flag", answer: "FLAG{a_cut_wire_reads_closed}", success: "Correct. Silence looked exactly like safety." },
    patch: {
      file: "kiosk.ino",
      language: "c",
      starter: r`#include <EEPROM.h>

const int TAMPER_PIN = 2;

void setup() {
  pinMode(TAMPER_PIN, INPUT_PULLUP);
}

void loop() {
  // The old switch pulled this LOW when the lid opened.
  if (digitalRead(TAMPER_PIN) == LOW) {
    wipeKeys();
    return;
  }
  serveRequests();
}
`,
      success: "Patched. A cut wire now looks like an open lid, and the kiosk remembers.",
      rules: [
        { id: "failsafe", label: "A broken loop counts as tampering", kind: "gate", action: { call: "serveRequests" }, facts: [r`^digitalRead\(TAMPER_PIN\)==LOW$`, r`^digitalRead\(TAMPER_PIN\)!=HIGH$`, r`^digitalRead\(TAMPER_PIN\):false$`], fail: "Requests are still served when the pin floats high, which is what a cut wire does." },
        { id: "latched", label: "The verdict is stored", kind: "require", patterns: [r`EEPROM\s*\.\s*(?:put|write|update)\s*\(`], fail: "Power-cycling the kiosk forgets that it was opened." },
        { id: "recalled", label: "The stored verdict is checked", kind: "require", patterns: [r`EEPROM\s*\.\s*(?:get|read)\s*\(`], fail: "Nothing reads the stored verdict back." },
        { id: "wipes", label: "Keys are destroyed", kind: "require", patterns: [r`wipeKeys\s*\(\s*\)\s*;`], fail: "The keys survive an intrusion." },
        { id: "obeyed", label: "A stored verdict stops service", kind: "require", patterns: [r`\bif\s*\(\s*!?\s*EEPROM\s*\.\s*read\s*\(`, r`\b(\w+)\s*=\s*EEPROM\s*\.\s*read\s*\([\s\S]*?\b(?:if|while)\s*\([^;{}]*\b\1\b`, r`EEPROM\s*\.\s*get\s*\([^;,]*,\s*(\w+)\s*\)[\s\S]*?\b(?:if|while)\s*\([^;{}]*\b\1\b`], fail: "The flag is read, but nothing acts on it." },
        { id: "pulled", label: "A cut wire reads as open", kind: "require", patterns: [r`pinMode\s*\(\s*TAMPER_PIN\s*,\s*INPUT_PULLUP\s*\)`], fail: "Without INPUT_PULLUP a cut wire leaves the pin floating." },
        { id: "kept", label: "Nothing clears the verdict", kind: "forbid", patterns: [r`EEPROM\s*\.\s*(?:write|update|put)\s*\([^;]*,\s*(?:0|0x00|0xFF|false)\s*\)`], fail: "This clears the tamper verdict, so the intrusion is forgotten." },
      ],
    },
    coach: [
      "A guard who reports only when something happens cannot report that they were removed. Which state should need proof?",
      "Work out what the pin reads with the lid shut, with the lid open, and with the wire cut, now that the switch is closed when the lid is.",
      "Let normal operation require the signal that only an intact, closed loop can produce. Anything else destroys the secrets and writes a mark that is read before serving again.",
    ],
    debrief: {
      summary: "Tamper loops must fail toward alarm, and the alarm must outlive a reboot.",
      realWorld: "Payment terminals use normally-closed meshes and latch tamper events so that cutting them erases keys.",
      cwe: { id: "CWE-1384", name: "Improper Handling of Physical or Environmental Conditions" },
    },
  },
  {
    slug: "signed-boot-chain",
    unitId: "u7",
    order: 5,
    title: "Signed Boot Chain",
    shortTitle: "Chain",
    tags: ["Firmware"],
    difficulty: "boss",
    xp: 250,
    brief: {
      context: "A gateway verifies its kernel, then loads the application on trust. The verification key sits in the same flash an attacker can rewrite, and a failed check falls back to an unsigned image.",
      attack: "Replace one link in the boot chain and run your own code.",
      defense: "Anchor the key in one-time-programmable memory, verify every stage before running it, and remove the unsigned fallback.",
      start: { nodeId: "gateway", label: "Inspect the gateway" },
    },
    nodes: [
      { id: "laptop", kind: "host", title: "Your programmer", role: "Rewrites flash", x: 0, y: 0, interfaces: ["SPI"], details: [{ label: "Access", value: "Board in hand" }] },
      { id: "gateway", kind: "raspberry-pi", title: "Gateway", role: "Boot ROM + external flash", x: 420, y: 0, status: "vulnerable", interfaces: ["SPI flash"], details: [{ label: "Code", value: "boot.c" }] },
    ],
    edges: [{ id: "write", from: "laptop", to: "gateway", protocol: "Flash rewrite", label: "Write", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["gateway"], edgeIds: ["write"] },
    actions: [
      {
        id: "swap-app",
        label: "Swap the Application",
        traffic: ["write"],
        lines: [
          ["TX", "write implant.bin over application slot"],
          ["RX", "kernel: signature OK"],
          ["RX", "starting application", "warn"],
          ["RX", "implant: FLAG{trust_needs_every_link}", "alert"],
        ],
        patchedLines: [
          ["TX", "write implant.bin over application slot"],
          ["RX", "kernel: signature OK"],
          ["RX", "application: signature BAD, halt", "secure"],
        ],
      },
    ],
    challenge: { label: "Implant output", format: "flag", answer: "FLAG{trust_needs_every_link}", success: "Correct. One unverified stage was enough." },
    patch: {
      file: "boot.c",
      language: "c",
      starter: r`// readOtpKey() returns the key held in
// one-time-programmable memory.
// verifyImage(image, key) returns VERIFIED or FAILED.
void boot() {
  Key key = readFlashKey();
  Image kernel = load(KERNEL_SLOT);
  if (verifyImage(kernel, key) != VERIFIED) {
    bootUnsigned(load(RECOVERY_SLOT));
    return;
  }
  bootKernel(kernel);

  Image app = load(APP_SLOT);
  startApp(app);
}
`,
      success: "Patched. Every stage is checked against a key the attacker cannot replace.",
      rules: [
        { id: "kernel", label: "The kernel is verified before it runs", kind: "gate", action: { call: "bootKernel" }, facts: [r`^verifyImage\(\w*[Kk]ernel\w*,\w+\)==VERIFIED$`], fail: "The kernel can run without passing verification." },
        { id: "app", label: "The application is verified before it runs", kind: "gate", action: { call: "startApp" }, facts: [r`^verifyImage\(\w*[Aa]pp\w*,\w+\)==VERIFIED$`], fail: "The application can run without passing verification." },
        { id: "anchor", label: "The key cannot be rewritten", kind: "require", patterns: [r`^(?![\s\S]*\breadFlashKey\b)[\s\S]*\breadO[Tt][Pp]Key\s*\(`], fail: "The verification key still comes from memory an attacker can replace." },
        { id: "no-fallback", label: "Nothing unsigned ever boots", kind: "forbid", patterns: [r`\bbootUnsigned\b`], fail: "A failed check still leads to running unverified code." },
        { id: "one-key", label: "Only the fused key is trusted", kind: "forbid", patterns: [r`\bKey\s+\w+\s*=(?!\s*readO[Tt][Pp]Key\b)`, r`\b(\w+)\s*=\s*readO[Tt][Pp]Key\s*\([\s\S]*?\b\1\s*=(?!=)`], fail: "A key from somewhere else can reach verification." },
        { id: "same-image", label: "What was verified is what runs", kind: "forbid", patterns: [r`\bverifyImage\s*\(\s*(\w+)\b[\s\S]*?\b\1\s*=(?!=)`], fail: "The image is replaced after it was verified." },
      ],
    },
    coach: [
      "A chain of messengers is only as honest as the first one, and only if each checks the next. Where does this chain start, and where does it stop checking?",
      "Trace every image from where it is loaded to where it runs, note which ones are checked, and ask where the checking key came from and what happens on failure.",
      "Start from a key held in memory that can be written only once. Before handing control to any stage, verify it with that key, and on failure stop instead of falling back to something weaker.",
    ],
    debrief: {
      summary: "Secure boot needs an immutable root, an unbroken chain and no escape hatch.",
      realWorld: "Many secure boot bypasses target a later stage or a recovery path that skipped verification.",
      cwe: { id: "CWE-1326", name: "Missing Immutable Root of Trust in Hardware" },
    },
  },
];
