import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "The keypad that forgets",
  level: 2,
  author: "WireCross",
  about:
    "A garden gate keypad takes a two-digit code. After three wrong codes it locks for a minute.\n\nYou can read the sketch. Open the gate without waiting out the lock.",
  hidden: false,
  parts: [{ kind: "led", pin: 8, label: "Gate" }],
  win: { on: 8 },
  code: `// Garden gate keypad. Two-digit code, three tries, then a minute's lock.
const int GATE = 8;
const int TRIES = 3;
const unsigned long LOCKOUT_MS = 60000;

int wrong = 0;
unsigned long lockedUntil = 0;

// Several codes pass this check. The code is not written out here.
bool checkPasses(int code) {
  return code % 13 == 7;
}

void setup() {
  Serial.begin(9600);
  pinMode(GATE, OUTPUT);
  Serial.println("Gate keypad. Type CODE and a number");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("CODE ")) {
    Serial.println("Type CODE and a number");
    return;
  }
  if (millis() < lockedUntil) {
    Serial.println("Locked. Wait");
    return;
  }
  int code = line.substring(5).toInt();
  if (checkPasses(code)) {
    wrong = 0;
    Serial.println("Gate open");
    digitalWrite(GATE, HIGH);
    delay(3000);
    digitalWrite(GATE, LOW);
    return;
  }
  wrong++;
  Serial.println("Wrong code");
  if (wrong >= TRIES) {
    wrong = 0;
    lockedUntil = millis() + LOCKOUT_MS;
    Serial.println("Too many tries. Locked for a minute");
  }
}
`,
  solution: "send CODE 1\nsend CODE 2\nsend CODE 3\npower\nsend CODE 7",
  hints: [
    "Read what the lock keeps count with. Where is that count stored?",
    "Three wrong codes trigger the lock. What happens to the count when the power goes off?",
    "Try three wrong codes, then cut the power and try again.",
  ],
  explanation:
    "The count of wrong tries lives in RAM, and RAM is wiped when the power goes. A power cut sets the count back to zero, so an attacker gets three new tries each time. Real keypads keep the count in EEPROM or another non-volatile memory, and write it before they answer each try.",
};
export default challenge;
