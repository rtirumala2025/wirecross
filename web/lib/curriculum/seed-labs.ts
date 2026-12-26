/**
 * The curriculum: 18 labs as plain data. Nothing here may be a function, so a lab can be
 * stored as JSON. To add one, read docs/LAB_AUTHORING_GUIDE.md.
 */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

const baud = [{ label: "Framing", value: "8N1" }];

export const LABS: LabSpec[] = [
  /* ============ Unit 1: Serial & Physical Basics ============ */
  {
    slug: "uart-snooping",
    unitId: "u1",
    order: 1,
    title: "UART Snooping",
    shortTitle: "UART",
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
const char* ADMIN_PIN = SECRET_PIN;  // defined in secrets.h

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
const char* SERVICE_KEY = SECRET_KEY;  // injected at build time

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
    slug: "exposed-jtag-pads",
    unitId: "u1",
    order: 3,
    title: "Exposed JTAG Pads",
    shortTitle: "JTAG",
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
      starter: `# Fuse map flashed at the factory. Still on development settings.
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

  /* ============ Unit 2: Networked IoT & Linux ============ */
  {
    slug: "ssh-default-creds",
    unitId: "u2",
    order: 1,
    title: "Open SSH / Hardcoded Creds",
    shortTitle: "SSH",
    difficulty: "intro",
    xp: 100,
    brief: {
      context:
        "A Raspberry Pi hub on the workshop network accepts SSH logins and still uses credentials that shipped with its setup script.",
      attack: "Scan for the open service, log in with the default credentials and submit the flag you find.",
      defense: "Harden sshd_config so a guessed password gets nobody in, least of all as root, then deploy.",
      start: { nodeId: "pi", label: "Inspect the Raspberry Pi" },
    },
    nodes: [
      {
        id: "router",
        kind: "router",
        title: "Local Router",
        role: "Workshop LAN gateway",
        x: 0,
        y: 0,
        interfaces: ["LAN · DHCP"],
        details: [{ label: "Subnet", value: "192.168.1.0/24" }],
      },
      {
        id: "pi",
        kind: "raspberry-pi",
        title: "Raspberry Pi 3B+",
        role: "IoT hub with remote login",
        x: 420,
        y: 0,
        status: "vulnerable",
        interfaces: ["ETH0 · Port 22"],
        details: [
          { label: "Login", value: "Password enabled" },
          { label: "Config", value: "/etc/ssh/sshd_config" },
        ],
      },
    ],
    edges: [
      {
        id: "lan-link",
        from: "router",
        to: "pi",
        protocol: "LAN / Port 22",
        label: "SSH",
        status: "vulnerable",
        active: true,
        details: [
          { label: "Transport", value: "Ethernet / TCP" },
          { label: "Service", value: "OpenSSH" },
        ],
      },
    ],
    hardening: { nodeIds: ["pi"], edgeIds: ["lan-link"] },
    actions: [
      {
        id: "port-scan",
        label: "Run Port Scan",
        lines: [
          ["TX", "$ nmap -sV -p22 --script ssh-auth-methods 192.168.1.42"],
          ["RX", "22/tcp open  ssh     OpenSSH 9.2p1 Debian", "warn"],
          ["RX", "| ssh-auth-methods:"],
          ["RX", "|   publickey"],
          ["RX", "|_  password", "alert"],
          ["SYS", "Exposed: password auth and root login", "alert"],
        ],
        patchedLines: [
          ["TX", "$ nmap -sV -p22 --script ssh-auth-methods 192.168.1.42"],
          ["RX", "22/tcp open  ssh     OpenSSH 9.2p1 Debian", "secure"],
          ["RX", "| ssh-auth-methods:"],
          ["RX", "|_  publickey", "secure"],
          ["SYS", "Publickey only: no password logins, root included", "secure"],
        ],
      },
      {
        id: "test-credentials",
        label: "Test Default Credentials",
        lines: [
          ["TX", "$ ssh pi@192.168.1.42"],
          ["SYS", "Trying the setup script's password", "warn"],
          ["RX", "Linux gateway 6.1.0-rpi7 aarch64", "warn"],
          ["TX", "pi@gateway:~$ sudo whoami"],
          ["RX", "root", "alert"],
          ["TX", "pi@gateway:~$ cat flag.txt"],
          ["RX", "FLAG{ssh_default_creds_pwned}", "alert"],
        ],
        patchedLines: [
          ["TX", "$ ssh pi@192.168.1.42"],
          ["RX", "pi@192.168.1.42: Permission denied (publickey).", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Recovered flag",
      format: "flag",
      answer: "FLAG{ssh_default_creds_pwned}",
      success: "Correct. The default account gave you the whole board.",
    },
    patch: {
      file: "/etc/ssh/sshd_config",
      language: "conf",
      starter: `# Remote login is wide open.
# The setup script's default account is still active.
Port 22
PermitRootLogin yes
PasswordAuthentication yes
PermitEmptyPasswords no
MaxAuthTries 20
`,
      success: "Patched. Password guessing and root password logins are blocked.",
      rules: [
        { id: "no-passwords", label: "Password logins are refused", kind: "directive", key: "PasswordAuthentication", allowed: ["no"], blockKeyword: "Match", fail: "Anyone can still guess a password." },
        { id: "no-root", label: "Root cannot log in with a password", kind: "directive", key: "PermitRootLogin", allowed: ["no", "prohibit-password", "without-password"], blockKeyword: "Match", absentOk: true, fail: "Root password logins are still possible." },
        {
          id: "no-side-door",
          label: "No other password prompt is left open",
          kind: "forbid",
          scope: "text",
          flags: "im",
          patterns: [r`^[ \t]*(?:KbdInteractiveAuthentication|ChallengeResponseAuthentication|PermitEmptyPasswords)(?:[ \t]*=[ \t]*|[ \t]+)"?yes\b`],
          fail: "Another setting still lets a password, or none, get through.",
        },
        {
          id: "keys-work",
          label: "Key logins still work",
          kind: "forbid",
          scope: "text",
          flags: "im",
          patterns: [r`^[ \t]*PubkeyAuthentication(?:[ \t]*=[ \t]*|[ \t]+)no\b`],
          fail: "Nobody could log in at all.",
        },
      ],
    },
    coach: [
      "If every unit leaves the factory with the same key under the mat, locking the door achieves little. What could a login require that cannot be printed in a manual?",
      "Read the port scan's list of authentication methods, then find the settings in the server config that control who may log in and how.",
      "Remove the guessable method entirely and leave only key-based login, with the most powerful account held to the same rule or stricter. Then check that no other line in the file still says otherwise.",
    ],
    debrief: {
      summary: "A default account is public knowledge. Key-only authentication removes the thing that can be guessed.",
      realWorld:
        "The Mirai botnet (2016) took over hundreds of thousands of IoT devices by trying a short list of factory usernames and passwords.",
      cwe: { id: "CWE-1392", name: "Use of Default Credentials" },
    },
  },
  {
    slug: "open-telnet-daemon",
    unitId: "u2",
    order: 2,
    title: "Open Telnet Daemon",
    shortTitle: "Telnet",
    difficulty: "core",
    xp: 150,
    brief: {
      context:
        "An IP camera still runs a Telnet daemon for factory maintenance. The installer logs in over it, and everything crosses the network unencrypted.",
      attack: "Capture the admin's Telnet session and read what they see.",
      defense: "Turn Telnet off without losing remote management.",
      start: { nodeId: "camera", label: "Inspect the camera" },
    },
    nodes: [
      {
        id: "router",
        kind: "router",
        title: "Office switch",
        role: "Mirrors traffic to you",
        x: 0,
        y: 0,
        interfaces: ["SPAN port"],
        details: [{ label: "Subnet", value: "10.0.8.0/24" }],
      },
      {
        id: "camera",
        kind: "raspberry-pi",
        title: "IP camera",
        role: "Embedded Linux",
        x: 420,
        y: 0,
        status: "vulnerable",
        interfaces: ["ETH0 · 23", "ETH0 · 554"],
        details: [{ label: "Config", value: "/etc/iot/services.conf" }],
      },
    ],
    edges: [
      {
        id: "lan-link",
        from: "router",
        to: "camera",
        protocol: "Telnet / TCP 23",
        label: "TELNET",
        status: "vulnerable",
        active: true,
      },
    ],
    hardening: { nodeIds: ["camera"], edgeIds: ["lan-link"] },
    actions: [
      {
        id: "scan",
        label: "Scan the Camera",
        lines: [
          ["TX", "$ nmap -p22,23,554 10.0.8.20"],
          ["RX", "22/tcp  closed ssh"],
          ["RX", "23/tcp  open   telnet", "alert"],
          ["RX", "554/tcp open   rtsp"],
        ],
        patchedLines: [
          ["TX", "$ nmap -p22,23,554 10.0.8.20"],
          ["RX", "22/tcp  open   ssh", "secure"],
          ["RX", "23/tcp  closed telnet", "secure"],
          ["RX", "554/tcp open   rtsp"],
        ],
      },
      {
        id: "capture",
        label: "Capture Admin Session",
        lines: [
          ["SYS", "Capturing TCP 23 from the mirror port"],
          ["RX", "camera login: admin", "warn"],
          ["RX", "Password: Winter2024!", "alert"],
          ["RX", "# cat /etc/flag"],
          ["RX", "FLAG{telnet_sends_it_all}", "alert"],
        ],
        patchedLines: [
          ["SYS", "Capturing from the mirror port"],
          ["RX", "SSH-2.0 encrypted payload, 1448 bytes", "secure"],
          ["SYS", "Nothing readable on the wire", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Flag from the session",
      format: "flag",
      answer: "FLAG{telnet_sends_it_all}",
      success: "Correct. Telnet sends the password and everything after it in the clear.",
    },
    patch: {
      file: "/etc/iot/services.conf",
      language: "conf",
      starter: `# Services started at boot.
telnet.enable = yes
telnet.port = 23
ssh.enable = no
ssh.password_auth = yes
firewall.allow = 23,80,554
`,
      success: "Patched. Management is encrypted and the Telnet port is shut.",
      rules: [
        { id: "no-telnet", label: "The Telnet daemon is off", kind: "directive", key: "telnet.enable", allowed: ["no", "false", "0", "off", "disabled"], fail: "Telnet still starts at boot." },
        { id: "ssh-on", label: "Encrypted management is available", kind: "directive", key: "ssh.enable", allowed: ["yes", "true", "1", "on", "enabled"], fail: "There is no encrypted way to manage the camera." },
        { id: "keys-only", label: "Remote login does not accept passwords", kind: "directive", key: "ssh.password_auth", allowed: ["no", "false", "0", "off", "disabled"], fail: "The new service would accept guessable passwords." },
        {
          id: "firewall",
          label: "The firewall blocks the Telnet port",
          kind: "require",
          scope: "text",
          patterns: [r`^(?=(?:[\s\S]*\n)?[ \t]*firewall\.allow[ \t]*=)(?![\s\S]*firewall\.allow[ \t]*=(?![ \t]*\d+(?:[ \t]*,[ \t]*\d+)*[ \t]*(?:\n|$)))(?![\s\S]*firewall\.allow[ \t]*=[^\n]*\b23\b)`],
          fail: "The firewall rule is missing, not a list of single ports, or still passes the Telnet port.",
        },
      ],
    },
    coach: [
      "Telnet is like reading your password aloud across an open office. What property must a remote-management channel have so that a listener learns nothing?",
      "Compare the port scan with the captured session. The same config file decides which services start and which ports the firewall lets through.",
      "Bring up an encrypted replacement, then switch the plaintext service off, require a credential that cannot be guessed, and close the old port at the firewall as a second barrier.",
    ],
    debrief: {
      summary: "Turning a daemon off is only half the job: the replacement must be encrypted and the old port blocked.",
      realWorld:
        "Telnet with factory passwords was the main way Mirai and its successors recruited cameras and routers.",
      cwe: { id: "CWE-319", name: "Cleartext Transmission of Sensitive Information" },
    },
  },
  {
    slug: "unauth-mqtt-broker",
    unitId: "u2",
    order: 3,
    title: "Unauthenticated MQTT Broker",
    shortTitle: "MQTT",
    difficulty: "boss",
    xp: 250,
    brief: {
      context:
        "A building's door locks and sensors talk through one MQTT broker. It listens on the whole network and lets anyone subscribe or publish.",
      attack: "Subscribe to every topic, then publish a command that opens the front door.",
      defense: "Require identity, limit what each identity may do, and encrypt the connection.",
      start: { nodeId: "broker", label: "Inspect the broker" },
    },
    nodes: [
      {
        id: "router",
        kind: "router",
        title: "Building LAN",
        role: "Guest devices join here",
        x: 0,
        y: 0,
        interfaces: ["Wi-Fi", "LAN"],
        details: [{ label: "Subnet", value: "10.0.0.0/24" }],
      },
      {
        id: "broker",
        kind: "raspberry-pi",
        title: "MQTT broker",
        role: "Mosquitto on a Pi",
        x: 420,
        y: 0,
        status: "vulnerable",
        interfaces: ["TCP 1883"],
        details: [{ label: "Config", value: "mosquitto.conf" }],
      },
      {
        id: "door",
        kind: "arduino",
        title: "Door node",
        role: "Obeys door/front/set",
        x: 420,
        y: 300,
        interfaces: ["Wi-Fi client"],
        details: [{ label: "Actuator", value: "Electric strike" }],
      },
    ],
    edges: [
      { id: "lan-link", from: "router", to: "broker", protocol: "MQTT / TCP 1883", label: "MQTT", status: "vulnerable", active: true },
      { id: "door-link", from: "broker", to: "door", protocol: "MQTT subscription", label: "SUB", status: "vulnerable", active: false },
    ],
    hardening: { nodeIds: ["broker"], edgeIds: ["lan-link", "door-link"] },
    actions: [
      {
        id: "subscribe",
        label: "Subscribe to Everything",
        lines: [
          ["TX", "$ mosquitto_sub -h 10.0.0.5 -t '#' -v"],
          ["RX", "building/door/front locked"],
          ["RX", "building/hvac/setpoint 21"],
          ["RX", "building/admin/notes FLAG{anonymous_mqtt_broker}", "alert"],
        ],
        patchedLines: [
          ["TX", "$ mosquitto_sub -h 10.0.0.5 -t '#' -v"],
          ["RX", "Connection error: Connection Refused: not authorised.", "secure"],
        ],
      },
      {
        id: "publish",
        label: "Publish Unlock",
        traffic: ["door-link"],
        lines: [
          ["TX", "$ mosquitto_pub -t building/door/front/set -m UNLOCK"],
          ["RX", "building/door/front unlocked", "alert"],
        ],
        patchedLines: [
          ["TX", "$ mosquitto_pub -t building/door/front/set -m UNLOCK"],
          ["RX", "Connection Refused: not authorised.", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Flag from the topics",
      format: "flag",
      answer: "FLAG{anonymous_mqtt_broker}",
      success: "Correct. One wildcard subscription showed you the whole building.",
    },
    patch: {
      file: "mosquitto.conf",
      language: "conf",
      starter: `# Broker for door locks and sensors.
listener 1883 0.0.0.0
allow_anonymous true
# Nobody is asked who they are, and every client may publish anywhere.
`,
      success: "Patched. Clients must prove who they are, stay in their lane and use TLS.",
      rules: [
        { id: "no-anon", label: "Anonymous clients are refused", kind: "directive", key: "allow_anonymous", allowed: ["false"], fail: "Strangers can still connect." },
        { id: "passwords", label: "Clients have credentials to check", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*password_file[ \t]+\S+`, r`^[ \t]*require_certificate[ \t]+true`], fail: "There is no credential to check clients against." },
        { id: "acl", label: "Each client is limited to its own topics", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*acl_file[ \t]+\S+`], fail: "Any valid client could still publish to the door." },
        {
          id: "no-plaintext",
          label: "No plaintext listener faces the network",
          kind: "forbid",
          scope: "text",
          flags: "m",
          patterns: [
            r`^[ \t]*listener[ \t]+1883(?![ \t]+(?:127\.0\.0\.1|localhost|::1))`,
            r`^[ \t]*port[ \t]+1883\b`,
            // A network listener whose own section names no certificate.
            r`^[ \t]*listener[ \t]+\d+(?![ \t]+(?:127\.0\.0\.1|localhost|::1))[^\n]*(?:\n(?![ \t]*(?:listener|certfile)[ \t])[^\n]*)*(?:\n[ \t]*listener[ \t]|(?![\s\S]))`,
          ],
          fail: "An unencrypted port is still reachable from the LAN.",
        },
        { id: "tls", label: "The network listener uses TLS", kind: "require", scope: "text", flags: "m", patterns: [r`(?<![\s\S])(?=[\s\S]*^[ \t]*certfile[ \t]+\S)(?=[\s\S]*^[ \t]*keyfile[ \t]+\S)`], fail: "Credentials and commands cross the network unencrypted." },
      ],
    },
    coach: [
      "A broker is a noticeboard. Who should be allowed to pin a note that says 'unlock the door', and who should only read the temperature?",
      "Look at what the wildcard subscription returned and what the publish achieved. Then read which lines of the broker config are active and which are only comments.",
      "Three separate questions: who are you (credentials), what may you touch (per-topic rules), and can anyone listen in (transport encryption). Answer all three, and make sure the old open listener is gone.",
    ],
    debrief: {
      summary: "Authentication without authorisation still lets one compromised sensor open every door.",
      realWorld:
        "Internet-wide scans have repeatedly found tens of thousands of MQTT brokers that accept anonymous connections and expose home and industrial telemetry.",
      cwe: { id: "CWE-306", name: "Missing Authentication for Critical Function" },
    },
  },

  /* ============ Unit 3: Protocol & Signal Attacks ============ */
  {
    slug: "signal-replay",
    unitId: "u3",
    order: 1,
    title: "Smart Lock Replay",
    shortTitle: "Replay",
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
        { id: "still-unlocks", label: "A legitimate frame can still unlock", kind: "require", patterns: [r`digitalWrite\s*\(\s*LED_BUILTIN\s*,\s*HIGH\s*\)`], fail: "The unlock output is gone." },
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
      summary: "You did not need to understand the message to reuse it. Freshness, checked on the device, is what defeats replay.",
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
            { id: "clamp", label: "Speed is clamped", kind: "require", flags: "i", patterns: [r`(?:\bspeed\s*=\s*|analogWrite\s*\(\s*MOTOR_PIN\s*,\s*)constrain\s*\(\s*(?:speed|[^;]*toInt\s*\(\s*\))\s*,\s*0\s*,\s*(?:120|1[01]\d|\d{1,2}|\w*(?:max|limit)\w*)\s*\)`], fail: "The clamped value is not the one used." },
          ],
        },
        { id: "drives", label: "Valid commands still drive the motor", kind: "require", patterns: [r`analogWrite\s*\(\s*MOTOR_PIN`], fail: "The motor is no longer driven." },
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
    slug: "rolling-code-desync",
    unitId: "u3",
    order: 3,
    title: "Rolling Code Desync",
    shortTitle: "Rolling",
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
// Provided by the lab: hmacTag(counter) returns the keyed MAC for a counter.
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
  if (counter == lastCounter) return;  // ignores an immediate repeat
  lastCounter = counter;
  openDoor();
}
`,
      success: "Patched. Old, far-future and forged codes are all refused.",
      rules: [
        {
          id: "forward",
          label: "Older counters are refused",
          kind: "gate",
          action: { call: "openDoor" },
          fresh: "counter",
          fail: "A code from the past is still accepted.",
        },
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
      ],
    },
    coach: [
      "Tickets numbered in order are useful only if the usher refuses numbers already passed, and is suspicious of one from next year. What must the usher remember, and for how long?",
      "Note the counters in the log: which one was recorded, which one the door last saw. Then read what the receiver's single condition actually rejects, and look at the size of the window constant.",
      "Verify the keyed tag first, require the counter to be strictly newer yet only a little ahead, then store it somewhere that survives power loss before acting. A time limit or challenge-response closes the remaining jam-and-hold gap.",
    ],
    debrief: {
      summary: "Rolling codes work only when the receiver moves forward, checks authenticity and keeps its place.",
      realWorld: "Samy Kamkar's RollJam (2015) showed that jamming and recording can bank a valid unused code against many car and garage remotes. A forward-only counter still honours a newer code an attacker banked, until the owner gets one through.",
      cwe: { id: "CWE-294", name: "Authentication Bypass by Capture-replay" },
    },
  },

  /* ============ Unit 4: Firmware & Memory ============ */
  {
    slug: "secrets-in-rodata",
    unitId: "u4",
    order: 1,
    title: "Secrets in Flash",
    shortTitle: "Rodata",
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
          patterns: [r`EEPROM\s*\.\s*(?:get|read)\s*\(`, r`\bprefs\s*\.\s*get\w*\s*\(`, r`\bsecureElement\s*\.\s*\w+\s*\(`, r`\b(?:load|read)\w*key\w*\s*\(`],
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
                r`^len<\(?(?:sizeof\(?cmd\)?|CMD_\w+)-1\)?$`,
                r`^len<(?:[1-9]|1[0-5])$`,
                r`^len<=(?:\d|1[0-4])$`,
                r`^len<=(?:sizeof\(?cmd\)?|CMD_\w+)-2$`,
                r`^len\+1<(?:sizeof\(?cmd\)?|CMD_\w+)$`,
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
            r`^len<\(?(?:sizeof\(?cmd\)?|CMD_\w+)-1\)?$`,
            r`^len<(?:[1-9]|1[0-5])$`,
            r`^len<=(?:\d|1[0-4])$`,
            r`^len<=(?:sizeof\(?cmd\)?|CMD_\w+)-2$`,
            r`^len\+1<(?:sizeof\(?cmd\)?|CMD_\w+)$`,
          ],
          vacuous: true,
          fail: "The index still advances without a limit, so the terminator lands outside the buffer.",
        },
        { id: "terminator-room", label: "Room is kept for the terminator", kind: "forbid", patterns: [r`<=\s*sizeof\s*\(\s*cmd\s*\)(?!\s*-)`, r`<\s*sizeof\s*\(\s*cmd\s*\)(?!\s*-)`, r`<\s*16\b`, r`<=\s*1[5-9]\b`], fail: "Off by one: the terminator would land outside the buffer." },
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
    slug: "unsigned-ota-update",
    unitId: "u4",
    order: 3,
    title: "Unsigned OTA Update",
    shortTitle: "OTA",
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
      { id: "ota-link", from: "server", to: "hub", protocol: "HTTP download", label: "HTTP", status: "vulnerable", active: true },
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
        { id: "verified", label: "The image is verified before it is flashed", kind: "require", patterns: [r`def\s+apply_update\b[^\n]*\n(?:[ \t]*\n|[ \t]+[^\n]*\n)*?[ \t]+[^\n]*?\bverify\w*\s*\([^\n]*(?:\n(?:[ \t]+[^\n]*)?)*?\n[ \t]+[^\n]*?\bflash\s*\(\s*\w+`], fail: "Nothing in the update path checks a signature before flashing." },
        { id: "vendor-key", label: "The check uses the vendor's public key", kind: "require", patterns: [r`\bverify\w*\s*\([^\n]*(?:public_key|pubkey|PUBLIC_KEY)|(?:public_key|pubkey|PUBLIC_KEY)\w*\s*\.\s*verify\s*\(`], fail: "Without the vendor's key, whoever serves the file can also vouch for it." },
        { id: "no-swallow", label: "Failures are not swallowed", kind: "forbid", patterns: [r`except[^\n]*:[ \t]*\n(?:[ \t]*(?:pass|(?:print|log[\w.]*)\([^\n]*\))[ \t]*(?:\n|$))+(?![ \t]*(?:raise|return|sys\.exit|pass|print|log))`], fail: "An exception handler lets a failed check carry on to the flash." },
        {
          id: "fail-closed",
          label: "A bad signature stops the update",
          kind: "require",
          patterns: [
            r`def\s+apply_update\b[^\n]*\n(?:[ \t]*\n|[ \t]+[^\n]*\n)*?[ \t]+[^\n]*?if\s+not\s+[\w.]*verify\w*\s*\(.*\)\s*:(?:\s*(?:print|log[\w.]*)\([^\n]*\))*\s*(?:raise|return|sys\.exit)\b`,
            r`def\s+apply_update\b[^\n]*\n(?:[ \t]*\n|[ \t]+[^\n]*\n)*?[ \t]+[^\n]*?if\s+[\w.]*verify\w*\s*\(.*\)\s*:\s*flash\s*\(`,
            r`def\s+apply_update\b[^\n]*\n(?:[ \t]*\n|[ \t]+[^\n]*\n)*?[ \t]+[^\n]*?\b(\w+)\s*=\s*[\w.]*verify\w*\s*\([^\n]*\n\s*if\s+not\s+\1\s*:(?:\s*(?:print|log[\w.]*)\([^\n]*\))*\s*(?:raise|return|sys\.exit)\b`,
            r`def\s+apply_update\b[^\n]*\n(?:[ \t]*\n|[ \t]+[^\n]*\n)*?[ \t]+[^\n]*?\b\w*(?:public_key|pubkey|PUBLIC_KEY)\w*\s*\.\s*verify\s*\(`,
          ],
          fail: "A failed check does not clearly prevent flashing.",
        },
        {
          id: "no-downgrade",
          label: "Older versions are refused",
          kind: "require",
          scope: "text",
          patterns: [
            r`if[^\n]*(?:version\w*["'\])]*\s*<=\s*CURRENT_VERSION|CURRENT_VERSION\s*>=\s*[\w\[\]"'.()]*version)[^\n]*:(?:\s*(?:print|log[\w.]*)\([^\n]*\))*\s*(?:raise|return|sys\.exit)\b`,
            r`if[^\n]*(?:version\w*["'\])]*\s*>\s*CURRENT_VERSION|CURRENT_VERSION\s*<\s*[\w\[\]"'.()]*version)[^\n]*:(?:\n[ \t]+[^\n]*){0,6}?\bflash\s*\(`,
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
      realWorld: "Signed firmware with rollback protection is a baseline requirement in IoT security standards such as ETSI EN 303 645.",
      cwe: { id: "CWE-494", name: "Download of Code Without Integrity Check" },
    },
  },

  /* ============ Unit 5: RF, BLE & Wireless ============ */
  {
    slug: "ble-open-gatt",
    unitId: "u5",
    order: 1,
    title: "Open BLE GATT",
    shortTitle: "BLE",
    difficulty: "intro",
    xp: 100,
    brief: {
      context: "A Bluetooth bike lock exposes its unlock and owner-secret characteristics to any phone in range.",
      attack: "Connect without pairing, read the owner secret and write the unlock value.",
      defense: "Require authenticated, encrypted access to every sensitive characteristic.",
      start: { nodeId: "lock", label: "Inspect the lock" },
    },
    nodes: [
      { id: "phone", kind: "host", title: "Your BLE adapter", role: "Within radio range", x: 0, y: 0, interfaces: ["hci0"], details: [{ label: "Tool", value: "gatttool" }] },
      { id: "lock", kind: "arduino", title: "Bike lock", role: "BLE peripheral", x: 420, y: 0, status: "vulnerable", interfaces: ["BLE 4.2"], details: [{ label: "GATT table", value: "gatt.conf" }] },
    ],
    edges: [{ id: "ble-link", from: "phone", to: "lock", protocol: "Bluetooth Low Energy", label: "BLE", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["lock"], edgeIds: ["ble-link"] },
    actions: [
      {
        id: "scan",
        label: "Scan Advertisements",
        lines: [["RX", "ADV AA:4F:9C:12:7D:01 SmartBikeLock", "warn"]],
        patchedLines: [["RX", "ADV AA:4F:9C:12:7D:01 SmartBikeLock"]],
      },
      {
        id: "read",
        label: "Read Characteristics",
        lines: [
          ["TX", "char-read-uuid owner_secret"],
          ["RX", "FLAG{gatt_open_to_all}", "alert"],
        ],
        patchedLines: [
          ["TX", "char-read-uuid owner_secret"],
          ["RX", "ATT error 0x05: insufficient authentication", "secure"],
        ],
      },
      {
        id: "write",
        label: "Write Unlock",
        lines: [
          ["TX", "char-write-req unlock 01"],
          ["RX", "LOCK: open", "alert"],
        ],
        patchedLines: [
          ["TX", "char-write-req unlock 01"],
          ["RX", "ATT error 0x05: insufficient authentication", "secure"],
        ],
      },
    ],
    challenge: { label: "Owner secret", format: "flag", answer: "FLAG{gatt_open_to_all}", success: "Correct. No pairing, no questions asked." },
    patch: {
      file: "gatt.conf",
      language: "conf",
      starter: `# Pairing and attribute permissions for the bike lock.
pairing = just_works
bonding = false
char.unlock.permissions = write
char.owner_secret.permissions = read
`,
      success: "Patched. Only a bonded, authenticated owner can read or unlock.",
      rules: [
        { id: "pairing", label: "Pairing resists a man in the middle", kind: "directive", key: "pairing", allowed: ["passkey", "numeric_comparison", "oob"], fail: "This pairing method cannot tell the owner from anyone else." },
        { id: "bonding", label: "The owner is remembered", kind: "directive", key: "bonding", allowed: ["true", "yes"], fail: "Keys are not stored between connections." },
        { id: "unlock", label: "Unlock requires authentication", kind: "directive", key: "char.unlock.permissions", allowed: ["write_authenticated", "write_encrypted_mitm"], fail: "Any connected device can write the unlock value." },
        { id: "secret", label: "The owner secret is not openly readable", kind: "directive", key: "char.owner_secret.permissions", allowed: ["none", "read_authenticated", "read_encrypted_mitm"], fail: "Secret still readable over the air." },
      ],
    },
    coach: [
      "A radio reaches through walls. If anyone can walk up and talk to the lock, what must the lock ask before it listens?",
      "Compare what each action needed from you, which was nothing. The config has one setting for how devices pair and one permission per characteristic.",
      "Choose a pairing method where the person confirms something out of band, remember the bond, and put authenticated access on each sensitive attribute. Pairing alone protects nothing if permissions stay open.",
    ],
    debrief: {
      summary: "BLE security is opt-in per attribute. Defaults and 'Just Works' pairing leave a device open.",
      realWorld: "Several consumer smart locks, including an early Tapplock model, were shown to unlock for nearby attackers over weak BLE designs.",
      cwe: { id: "CWE-306", name: "Missing Authentication for Critical Function" },
    },
  },
  {
    slug: "wifi-default-ap",
    unitId: "u5",
    order: 2,
    title: "Default Wi-Fi Access Point",
    shortTitle: "Wi-Fi",
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A smart hub runs its own setup network with the passphrase printed in the public manual, WPS on and management frames unprotected.",
      attack: "Join with the factory passphrase, then knock the owner's phone off the network.",
      defense: "Set a strong unique passphrase, disable WPS and protect management frames.",
      start: { nodeId: "hub", label: "Inspect the hub" },
    },
    nodes: [
      { id: "attacker", kind: "host", title: "Your laptop", role: "In the car park", x: 0, y: 0, interfaces: ["wlan0 monitor"], details: [{ label: "Tools", value: "aircrack-ng" }] },
      { id: "hub", kind: "router", title: "Smart hub AP", role: "SmartHub-Setup", x: 420, y: 0, status: "vulnerable", interfaces: ["2.4 GHz"], details: [{ label: "Config", value: "hostapd.conf" }] },
    ],
    edges: [{ id: "air", from: "attacker", to: "hub", protocol: "802.11 / WPA2-PSK", label: "WIFI", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["hub"], edgeIds: ["air"] },
    actions: [
      {
        id: "join",
        label: "Try the Factory Passphrase",
        lines: [
          ["TX", "join SmartHub-Setup psk=12345678"],
          ["RX", "CTRL-EVENT-CONNECTED", "warn"],
          ["RX", "GET http://192.168.4.1/ -> FLAG{default_psk_joined}", "alert"],
        ],
        patchedLines: [
          ["TX", "join SmartHub-Setup psk=12345678"],
          ["RX", "4-way handshake failed: wrong key", "secure"],
        ],
      },
      {
        id: "deauth",
        label: "Send Deauth Frames",
        lines: [
          ["TX", "deauth broadcast x64", "warn"],
          ["RX", "owner-phone disconnected", "alert"],
        ],
        patchedLines: [
          ["TX", "deauth broadcast x64", "warn"],
          ["RX", "Unprotected management frame ignored", "secure"],
        ],
      },
    ],
    challenge: { label: "Flag from the hub page", format: "flag", answer: "FLAG{default_psk_joined}", success: "Correct. A passphrase in the manual is not a secret." },
    patch: {
      file: "hostapd.conf",
      language: "conf",
      starter: `interface=wlan0
ssid=SmartHub-Setup
wpa=2
wpa_key_mgmt=WPA-PSK
wpa_passphrase=12345678
wps_state=2
ieee80211w=0
`,
      success: "Patched. The network has its own strong key and resists kicks.",
      rules: [
        { id: "wpa", label: "Traffic is encrypted with WPA2 or newer", kind: "directive", key: "wpa", allowed: ["2"], fail: "Legacy or no encryption." },
        {
          id: "passphrase",
          label: "The passphrase is long and not a factory default",
          kind: "require",
          scope: "text",
          flags: "i",
          patterns: [r`^(?![\s\S]*(?:wpa_passphrase|sae_password)=(?:[^\n]{0,11}(?:\n|$)|\d+(?:\n|$)|(?:password|smarthub|admin|qwerty|1234)))(?=[\s\S]*(?:wpa_passphrase|sae_password)=\S)`],
          fail: "The passphrase is short, common or missing.",
        },
        { id: "wps", label: "WPS is disabled", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*wps_state=[12]`], fail: "WPS offers a second, weaker way in." },
        { id: "pmf", label: "Management frames are protected", kind: "directive", key: "ieee80211w", allowed: ["2"], fail: "Anyone can forge a disconnect." },
      ],
    },
    coach: [
      "The Wi-Fi passphrase is the front door key. If every house has the same one and it is printed on the box, what is it protecting?",
      "Watch both actions: one gets you in, the other throws someone out without any key at all. Each corresponds to a different setting in the access point config.",
      "Use a long per-device secret, remove side doors that bypass it, and require the access point and clients to authenticate management messages.",
    ],
    debrief: {
      summary: "A strong protocol with a public passphrase is no protection, and WPS or unprotected frames undo the rest.",
      realWorld: "Setup access points with shared default passphrases are a recurring finding in consumer IoT, and the WPS PIN method has been brute-forceable since 2011.",
      cwe: { id: "CWE-1393", name: "Use of Default Password" },
    },
  },
  {
    slug: "mac-allowlist-bypass",
    unitId: "u5",
    order: 3,
    title: "MAC Allowlist Bypass",
    shortTitle: "MAC",
    difficulty: "boss",
    xp: 250,
    brief: {
      context: "A workshop machine network is open, with no encryption. Its only protection is a list of allowed MAC addresses.",
      attack: "Watch the air for an allowed address, clone it and walk in.",
      defense: "Replace the address check with cryptographic authentication and isolate clients.",
      start: { nodeId: "ap", label: "Inspect the access point" },
    },
    nodes: [
      { id: "cnc", kind: "arduino", title: "CNC controller", role: "Allowed client", x: 0, y: 0, interfaces: ["Wi-Fi"], details: [{ label: "MAC", value: "Broadcast in every frame" }] },
      { id: "ap", kind: "router", title: "Machine AP", role: "Workshop-Machines", x: 420, y: 0, status: "vulnerable", interfaces: ["2.4 GHz"], details: [{ label: "Config", value: "hostapd.conf" }] },
      { id: "attacker", kind: "host", title: "Your laptop", role: "Monitor mode", x: 420, y: 300, interfaces: ["wlan0"], details: [{ label: "Tools", value: "airodump-ng, ip" }] },
    ],
    edges: [
      { id: "client-link", from: "cnc", to: "ap", protocol: "Open Wi-Fi", label: "OPEN", status: "vulnerable", active: true },
      { id: "intruder-link", from: "ap", to: "attacker", protocol: "Spoofed association", label: "SPOOF", active: false },
    ],
    hardening: { nodeIds: ["ap"], edgeIds: ["client-link"] },
    actions: [
      {
        id: "listen",
        label: "Listen in Monitor Mode",
        capture: { key: "mac", value: "3C:71:BF:22:9A:10", patchedValue: "3C:71:BF:22:9A:10" },
        lines: [
          ["RX", "DATA 3C:71:BF:22:9A:10 -> AP  G0 X10 Y40", "warn"],
          ["SYS", "An allowed address, in the clear", "warn"],
        ],
        patchedLines: [
          ["RX", "DATA 3C:71:BF:22:9A:10 -> AP  [encrypted]", "secure"],
          ["SYS", "The address is visible, but it no longer grants anything", "secure"],
        ],
      },
      {
        id: "clone",
        label: "Clone the Address",
        needs: { key: "mac", message: "No address seen yet. Listen first." },
        traffic: ["intruder-link"],
        lines: [
          ["TX", "ip link set wlan0 address {mac}"],
          ["RX", "AP: station associated", "warn"],
          ["RX", "GET /machines -> FLAG{mac_is_just_a_label}", "alert"],
        ],
        patchedLines: [
          ["TX", "ip link set wlan0 address {mac}"],
          ["RX", "AP: SAE authentication failed", "secure"],
        ],
      },
    ],
    challenge: { label: "Flag from the machine panel", format: "flag", answer: "FLAG{mac_is_just_a_label}", success: "Correct. An address is a name tag anyone can print." },
    patch: {
      file: "hostapd.conf",
      language: "conf",
      starter: `interface=wlan0
ssid=Workshop-Machines
wpa=0
macaddr_acl=1
accept_mac_file=/etc/hostapd/allowed.macs
ap_isolate=0
ieee80211w=0
`,
      success: "Patched. Joining now takes a secret, not a copied address.",
      rules: [
        { id: "encrypted", label: "The network is encrypted", kind: "directive", key: "wpa", allowed: ["2"], fail: "Everything is still sent in the open." },
        { id: "auth-method", label: "Clients authenticate cryptographically", kind: "directive", key: "wpa_key_mgmt", allowed: ["sae", "wpa-eap", "wpa-eap-sha256"], fail: "Joining does not require a strong handshake." },
        {
          id: "credential",
          label: "A real credential or auth server is configured",
          kind: "require",
          scope: "text",
          flags: "im",
          patterns: [
            r`(?<![\s\S])(?=[\s\S]*^[ \t]*wpa_key_mgmt[ \t]*=[ \t]*SAE\b)(?=[\s\S]*^[ \t]*(?:sae_password|wpa_passphrase)=(?!password|smarthub|admin|qwerty|1234)(?!\d+[ \t]*$)\S{12,})`,
            r`(?<![\s\S])(?=[\s\S]*^[ \t]*wpa_key_mgmt[ \t]*=[ \t]*WPA-EAP)(?=[\s\S]*^[ \t]*auth_server_addr=\S+)`,
          ],
          fail: "There is nothing strong to check clients against.",
        },
        { id: "pmf", label: "Management frames are required to be protected", kind: "directive", key: "ieee80211w", allowed: ["2"], fail: "Clients can be impersonated or kicked with forged frames." },
        { id: "isolate", label: "Clients cannot reach each other", kind: "directive", key: "ap_isolate", allowed: ["1"], fail: "One intruder can attack every machine." },
      ],
    },
    coach: [
      "A guest list checked by name tag only: what stops someone reading a tag and making their own? What could a guest prove without ever saying it aloud?",
      "See what was visible from outside the network before you joined it. Then check which settings decide encryption and how a station proves itself.",
      "Make joining depend on a secret that never crosses the air, require protected management frames, and separate clients so one foothold does not reach everything. The address list may stay as inventory, never as proof.",
    ],
    debrief: {
      summary: "MAC addresses are public identifiers that software can change. They cannot authenticate anything.",
      realWorld: "Address filtering is defeated with a single interface command, which is why enterprise networks use 802.1X or per-device keys.",
      cwe: { id: "CWE-290", name: "Authentication Bypass by Spoofing" },
    },
  },

  /* ============ Unit 6: Automotive & Industrial ============ */
  {
    slug: "can-bus-spoofing",
    unitId: "u6",
    order: 1,
    title: "CAN Bus Spoofing",
    shortTitle: "CAN",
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
      starter: r`// Unlocks the doors on CAN ID 0x244.
// Provided by the lab: cmac(cmd, counter) returns the keyed MAC for a frame.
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
        { id: "bind", label: "The service listens on the control network only", kind: "require", scope: "text", patterns: [r`^(?![\s\S]*listen[ \t]*=[ \t]*(?:0\.0\.0\.0|\*|::))(?=(?:[\s\S]*\n)?[ \t]*listen[ \t]*=[ \t]*\d{1,3}(?:\.\d{1,3}){3}:\d+)`], fail: "The gateway still listens on every interface." },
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
    slug: "smart-relay-lockout",
    unitId: "u6",
    order: 3,
    title: "Smart Relay Lockout",
    shortTitle: "Relay",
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
        {
          id: "lockout",
          label: "Repeated failures are locked out",
          kind: "gate",
          action: { write: "RELAY_PIN" },
          facts: [r`^(?=\w*?(?:fail|attempt|strike|tries|retry|retries|bad|wrong|miss|error))\w+<=?(?:\d+|(?=\w*?(?:max|limit))\w+)$`],
          fail: "An attacker can guess forever: the relay still answers after many failures.",
        },
        { id: "counted", label: "Failures are counted", kind: "require", flags: "i", patterns: [r`\b(?=\w*?(?:fail|attempt|strike|tries|retry|retries|bad|wrong|miss|error))\w+\s*(?:\+\+|\+=)|\+\+\s*(?=\w*?(?:fail|attempt|strike|tries|retry|retries|bad|wrong|miss|error))\w+`], fail: "Nothing adds up the failed attempts." },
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

export const LAB_SLUGS = LABS.map((lab) => lab.slug);

export const findLab = (slug: string): LabSpec | undefined => LABS.find((lab) => lab.slug === slug);

export const labsInUnit = (unitId: string): LabSpec[] => LABS.filter((lab) => lab.unitId === unitId);
