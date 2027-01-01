import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "fix",
  title: "The unlock that forgets its count",
  level: 2,
  author: "WireCross",
  about:
    "A warehouse lock takes OPEN commands. Each command carries a number, and the controller counts on the numbers going up.\n\nAnyone who records an OPEN command can send it again later. Make the lock open only for a number higher than the last one it accepted.",
  parts: [{ kind: "led", pin: 8, label: "Lock" }],
  code: `const int LOCK = 8;

void setup() {
  Serial.begin(9600);
  pinMode(LOCK, OUTPUT);
  Serial.println("Warehouse lock. Type OPEN and a number");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("OPEN ")) {
    Serial.println("Type OPEN and a number");
    return;
  }
  long number = line.substring(5).toInt();
  Serial.println("Opening");
  digitalWrite(LOCK, HIGH);
  delay(2000);
  digitalWrite(LOCK, LOW);
}
`,
  tests: `# The first number opens the lock
send OPEN 5
on 8
wait 3000
off 8

# A repeated number is refused
send OPEN 5
wait 3000
send OPEN 5
says Refused
off 8

# An older number is refused
send OPEN 5
wait 3000
send OPEN 4
says Refused
off 8

# A higher number opens it again
send OPEN 5
wait 3000
send OPEN 6
on 8`,
  solution: `const int LOCK = 8;
long lastNumber = 0;

void setup() {
  Serial.begin(9600);
  pinMode(LOCK, OUTPUT);
  Serial.println("Warehouse lock. Type OPEN and a number");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("OPEN ")) {
    Serial.println("Type OPEN and a number");
    return;
  }
  long number = line.substring(5).toInt();
  if (number <= lastNumber) {
    Serial.println("Refused. The number must be higher than last time");
    return;
  }
  lastNumber = number;
  Serial.println("Opening");
  digitalWrite(LOCK, HIGH);
  delay(2000);
  digitalWrite(LOCK, LOW);
}
`,
  hints: [
    "Send the same OPEN command twice. Does the lock care?",
    "The lock needs to remember one number between commands, the highest one it accepted.",
    "Compare each new number with that remembered number, and only open when the new one is higher.",
  ],
  explanation:
    "A number in a command only helps if the lock remembers the highest number it has accepted. Without that memory, a recorded command can be replayed at any time. Keep the counter, accept only higher numbers, and keep it in EEPROM or other non-volatile memory, so that a power cut does not reset it to zero.",
};
export default challenge;
