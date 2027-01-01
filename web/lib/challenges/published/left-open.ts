import type { Challenge } from "../types";

const code = (loop: string) => `const int GATE = 8;
const String PIN = "2580";

void setup() {
  Serial.begin(9600);
  pinMode(GATE, OUTPUT);
  Serial.println("Yard gate. PIN, or CLOSE");
}
${loop}`;

const challenge: Challenge = {
  kind: "fix",
  title: "The gate that stays open",
  level: 2,
  author: "WireCross",
  about:
    "A yard gate opens for the right PIN and closes when someone types CLOSE. Drivers forget.\n\nMake the gate close by itself 5 seconds after it opens. CLOSE must still close it at once, and it must answer while it is open.",
  parts: [{ kind: "led", pin: 8, label: "Gate" }],
  code: code(`
void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line == PIN) { digitalWrite(GATE, HIGH); Serial.println("Open"); }
  else if (line == "CLOSE") { digitalWrite(GATE, LOW); Serial.println("Closed"); }
  else Serial.println("No");
}
`),
  tests: `# It opens for the right PIN
send 2580
on 8

# It is closed again after 5 seconds
send 2580
wait 6000
off 8

# CLOSE works at once, while it is open
send 2580
send CLOSE
says Closed
off 8

# Closing early does not cut the next opening short
send 2580
wait 3000
send CLOSE
send 2580
wait 3000
on 8
wait 3000
off 8`,
  solution: code(`
const unsigned long OPEN_MS = 5000;
unsigned long openedAt = 0;
bool open = false;

void shut() {
  digitalWrite(GATE, LOW);
  open = false;
  Serial.println("Closed");
}

void loop() {
  if (open && millis() - openedAt >= OPEN_MS) shut();
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line == PIN) {
    digitalWrite(GATE, HIGH);
    open = true;
    openedAt = millis();
    Serial.println("Open");
  } else if (line == "CLOSE") shut();
  else Serial.println("No");
}
`),
  hints: ["What closes the gate now? Only a person.", "A delay(5000) would stop the gate from hearing CLOSE. Note the time it opened instead.", "In loop(), before reading anything, close the gate if millis() minus the opening time has reached 5000."],
  explanation:
    "A lock that relies on people to close it will be left open. Closing on a timer is the safe default. Noting the time with millis(), instead of waiting inside delay(), lets the board keep listening while it counts.",
};
export default challenge;
