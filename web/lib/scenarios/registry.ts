import {
  SCENARIO_IDS,
  type DeviceKind,
  type HardwareNodeType,
  type ScenarioDefinition,
  type ScenarioId,
  type SignalEdgeType,
} from "@/lib/types";
import { lockReplayBehaviour } from "./lockReplay";
import { sshCredentialsBehaviour } from "./sshCredentials";
import { ADMIN_PIN, uartSnoopingBehaviour } from "./uartSnooping";

const DEVICES: Record<DeviceKind, string> = {
  arduino: "Arduino Uno",
  "raspberry-pi": "Raspberry Pi 3B+",
  router: "Local Router",
  "logic-probe": "Logic sniffer",
};

function node(
  id: string,
  kind: DeviceKind,
  position: { x: number; y: number },
  data: Pick<HardwareNodeType["data"], "role" | "status" | "interfaces" | "details">,
): HardwareNodeType {
  return { id, type: "hardwareNode", position, data: { kind, title: DEVICES[kind], ...data } };
}

function edge(
  id: string,
  source: string,
  target: string,
  data: SignalEdgeType["data"],
  handles: Pick<SignalEdgeType, "sourceHandle" | "targetHandle"> = {},
): SignalEdgeType {
  return { id, type: "signalEdge", source, target, data, ...handles };
}

const uartDetails = [
  { label: "Transport", value: "UART via USB serial bridge" },
  { label: "Baud", value: "115200 8N1" },
  { label: "Device", value: "/dev/ttyACM0" },
];

const sshDetails = [
  { label: "Transport", value: "Ethernet / TCP" },
  { label: "Port", value: "22" },
  { label: "Service", value: "OpenSSH" },
];

const uartSnooping: ScenarioDefinition = {
  id: "uart-snooping",
  index: "01",
  title: "UART Snooping",
  shortTitle: "UART",
  nodes: [
    node("uno", "arduino", { x: 0, y: 0 }, {
      role: "Door keypad controller",
      status: "vulnerable",
      interfaces: ["TX/RX · 115200", "LED_BUILTIN"],
      details: [
        { label: "Logic level", value: "5V" },
        { label: "Firmware", value: "scenario1_serial.ino" },
      ],
    }),
    node("pi", "raspberry-pi", { x: 420, y: 0 }, {
      role: "Serial monitor host",
      status: "inspecting",
      interfaces: ["USB · /dev/ttyACM0"],
      details: [
        { label: "Logic level", value: "3.3V" },
        { label: "Access", value: "Read-only tap" },
      ],
    }),
  ],
  edges: [
    edge("uart-link", "uno", "pi", {
      protocol: "UART / Serial (TX/RX)",
      shortLabel: "UART",
      status: "vulnerable",
      active: true,
      details: uartDetails,
    }),
  ],
  targetFile: "scenario1_serial.ino",
  defaultPatchCode: `// Scenario 01: the firmware leaks its secret over UART.
const char* ADMIN_PIN = "${ADMIN_PIN}";

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
  Serial.print("[BOOT] admin pin = ");
  Serial.println(ADMIN_PIN);
}

void loop() {
  if (Serial.available()) {
    String attempt = Serial.readStringUntil('\\n');
    attempt.trim();
    Serial.print("[DEBUG] comparing " + attempt + " with ");
    Serial.println(ADMIN_PIN);
    digitalWrite(LED_BUILTIN, attempt == ADMIN_PIN ? HIGH : LOW);
  }
}
`,
  brief: {
    systemContext:
      "An Arduino Uno runs a door keypad and reports to a Raspberry Pi over a serial link. A developer left debug output enabled in the firmware.",
    attackObjective: "Capture the serial traffic and recover the administrator PIN.",
    defenseObjective: "Change the firmware so no secret is ever written to the serial port.",
    start: { nodeId: "uno", label: "Inspect the Arduino" },
    hints: [
      "Anything printed with Serial can be read by whoever is on the wire.",
      "Read what the board says immediately after it resets.",
      "Removing the boot banner is not enough. Check the comparison path too.",
    ],
  },
  ...uartSnoopingBehaviour,
  initialLogs: [],
};

const sshCredentials: ScenarioDefinition = {
  id: "ssh-credentials",
  index: "02",
  title: "Open SSH / Hardcoded Creds",
  shortTitle: "SSH",
  nodes: [
    node("router", "router", { x: 0, y: 0 }, {
      role: "Workshop LAN gateway",
      status: "inspecting",
      interfaces: ["LAN · DHCP"],
      details: [{ label: "Subnet", value: "192.168.1.0/24" }],
    }),
    node("pi", "raspberry-pi", { x: 420, y: 0 }, {
      role: "IoT hub with remote login",
      status: "vulnerable",
      interfaces: ["ETH0 · Port 22"],
      details: [
        { label: "Login", value: "Password enabled" },
        { label: "Config", value: "/etc/ssh/sshd_config" },
      ],
    }),
  ],
  edges: [
    edge("lan-link", "router", "pi", {
      protocol: "LAN / Port 22",
      shortLabel: "SSH",
      status: "vulnerable",
      active: true,
      details: sshDetails,
    }),
  ],
  targetFile: "/etc/ssh/sshd_config",
  defaultPatchCode: `# Scenario 02: remote login is wide open.
# The setup script's default account, pi:raspberry, is still active.
Port 22
PermitRootLogin yes
PasswordAuthentication yes
PermitEmptyPasswords no
MaxAuthTries 20
`,
  brief: {
    systemContext:
      "A Raspberry Pi hub on the workshop network accepts SSH logins and still uses credentials that shipped with its setup script.",
    attackObjective:
      "Scan for the open service, log in with the default credentials and submit the flag you find.",
    defenseObjective:
      "Edit sshd_config so password logins and root password logins are refused, then deploy.",
    start: { nodeId: "pi", label: "Inspect the Raspberry Pi" },
    hints: [
      "Start on the Inspect tab: run a port scan to see which service answers and how it lets you in.",
      "Test the default credentials, then copy the FLAG{...} line from the log into the answer box.",
      "On the Patch tab, set PasswordAuthentication and PermitRootLogin to no, then run both actions again.",
    ],
  },
  ...sshCredentialsBehaviour,
  initialLogs: [],
};

const lockReplay: ScenarioDefinition = {
  id: "lock-replay",
  index: "03",
  title: "Smart Lock Replay",
  shortTitle: "Replay",
  nodes: [
    node("router", "router", { x: 0, y: 0 }, {
      role: "Carries unlock requests",
      status: "inspecting",
      interfaces: ["LAN · TCP 8080"],
      details: [{ label: "Encryption", value: "None" }],
    }),
    node("pi", "raspberry-pi", { x: 420, y: 0 }, {
      role: "Lock gateway",
      status: "inspecting",
      interfaces: ["ETH0 · TCP 8080", "USB · 115200"],
      details: [{ label: "Forwards", value: "Network to serial" }],
    }),
    node("uno", "arduino", { x: 420, y: 300 }, {
      role: "Smart lock actuator",
      status: "vulnerable",
      interfaces: ["TX/RX · 115200", "LED_BUILTIN"],
      details: [
        { label: "Unlock signal", value: "LED_BUILTIN high" },
        { label: "Firmware", value: "scenario3_replay.ino" },
      ],
    }),
    node("probe", "logic-probe", { x: 0, y: 300 }, {
      role: "Clipped to actuator TX/RX",
      status: "inspecting",
      interfaces: ["TX/RX clip"],
      details: [{ label: "Access", value: "Passive clip, read-only" }],
    }),
  ],
  edges: [
    edge("lan-link", "router", "pi", {
      protocol: "LAN / TCP 8080",
      shortLabel: "TCP",
      status: "vulnerable",
      active: true,
      details: [{ label: "Transport", value: "Plaintext TCP" }],
    }),
    edge(
      "uart-link",
      "pi",
      "uno",
      { protocol: "UART / Serial (TX/RX)", shortLabel: "UART", status: "vulnerable", active: false, details: uartDetails },
      { sourceHandle: "bottom", targetHandle: "top" },
    ),
    edge(
      "tap-link",
      "probe",
      "uno",
      {
        protocol: "Logic probe / TX RX clip",
        shortLabel: "TAP",
        status: "inspecting",
        active: false,
        details: [
          { label: "Access", value: "Passive clip on TX/RX" },
          { label: "Baud", value: "115200 8N1" },
        ],
      },
      { sourceHandle: "out", targetHandle: "in" },
    ),
  ],
  targetFile: "scenario3_replay.ino",
  defaultPatchCode: `// Scenario 03: the lock accepts the same unlock frame forever.
const char* UNLOCK_FRAME = "CMD:UNLOCK;SEQ:NONE;CRC:A1F2";

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  if (Serial.available()) {
    String frame = Serial.readStringUntil('\\n');
    frame.trim();
    if (frame == UNLOCK_FRAME) {
      digitalWrite(LED_BUILTIN, HIGH);
      delay(2000);
      digitalWrite(LED_BUILTIN, LOW);
    }
  }
}
`,
  brief: {
    systemContext:
      "A smart lock opens when it receives an unlock frame from its gateway. The frame is identical every time.",
    attackObjective: "Capture one legitimate unlock frame and send it again to open the lock.",
    defenseObjective: "Make every unlock frame single-use so a recording is worthless.",
    start: { nodeId: "uno", label: "Inspect the smart lock" },
    hints: [
      "You do not need to understand a message to replay it.",
      "The lock needs something that changes: a counter or a challenge.",
      "Reject any value the lock has already accepted.",
    ],
  },
  ...lockReplayBehaviour,
  initialLogs: [],
};

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  "uart-snooping": uartSnooping,
  "ssh-credentials": sshCredentials,
  "lock-replay": lockReplay,
};

export const SCENARIO_LIST: ScenarioDefinition[] = Object.values(SCENARIOS);

/** Short names used in links, such as /lab?scenario=uart. */
const SCENARIO_QUERY: Record<string, ScenarioId> = {
  uart: "uart-snooping",
  ssh: "ssh-credentials",
  replay: "lock-replay",
};

/** The scenario a `?scenario=` value opens, or the first one when it is missing or unknown. */
export function scenarioFromQuery(value: string | string[] | undefined): ScenarioId {
  const key = Array.isArray(value) ? value[0] : value;
  if (!key) return "uart-snooping";
  return SCENARIO_QUERY[key] ?? (SCENARIO_IDS.includes(key as ScenarioId) ? (key as ScenarioId) : "uart-snooping");
}
