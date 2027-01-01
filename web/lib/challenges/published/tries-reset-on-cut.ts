import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "The keypad that forgets",
  level: 2,
  author: "WireCross",
  about:
    "A garden gate keypad takes a one-digit code. After three wrong codes it locks for ten minutes.\n\nYou can read the sketch. Open the gate without waiting out the lock.",
  hidden: false,
  parts: [{ kind: "led", pin: 8, label: "Gate" }],
  win: { on: 8 },
  code: `// Garden gate keypad. One digit, three tries, then a ten-minute lock.
const int GATE = 8;
const int TRIES = 3;
const unsigned long LOCKOUT_MS = 600000;

int wrong = 0;
unsigned long lockedUntil = 0;

// The factory works the digit out from the gate's number.
int code = keyedTag("garden gate", 88) % 10;

void setup() {
  Serial.begin(9600);
  pinMode(GATE, OUTPUT);
  Serial.println("Gate keypad. Type CODE and a digit");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("CODE ")) {
    Serial.println("Type CODE and a digit");
    return;
  }
  if (millis() < lockedUntil) {
    Serial.println("Locked. Wait");
    return;
  }
  if (line.substring(5) == String(code)) {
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
    Serial.println("Too many tries. Locked for ten minutes");
  }
}
`,
  solution: "send CODE 0\nsend CODE 1\nsend CODE 2\npower\nsend CODE 3\nsend CODE 4\nsend CODE 5\npower\nsend CODE 6\nsend CODE 7\nsend CODE 8\npower\nsend CODE 9",
  hints: [
    "Read what the lock keeps count with. Where is that count stored?",
    "Three wrong codes trigger the lock. What happens to the count when the power goes off?",
    "Try three wrong codes, then cut the power and try again.",
  ],
  explanation:
    "The count of wrong tries lives in RAM, and RAM is wiped when the power goes. A power cut sets the count back to zero, so an attacker gets three new tries each time. The lock timer is lost the same way. Real keypads keep the count in EEPROM or another non-volatile memory, and write it before they answer each try.",
};
export default challenge;
