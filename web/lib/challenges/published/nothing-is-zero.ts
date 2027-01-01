import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "When nothing means zero",
  level: 2,
  author: "WireCross",
  about:
    "A new mailroom lock has arrived. It takes OPEN and a number. Its owner has not chosen a number yet, and believes that until then nothing can open it.\n\nOpen it.",
  parts: [{ kind: "led", pin: 8, label: "Lock" }],
  code: `const int LOCK = 8;
long secret = 0;   // set later with a special card

void setup() {
  Serial.begin(9600);
  pinMode(LOCK, OUTPUT);
  Serial.println("Mailroom lock. No number set. OPEN <number>");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("OPEN ")) { Serial.println("OPEN <number>"); return; }
  long number = line.substring(5).toInt();
  if (number == secret) {
    digitalWrite(LOCK, HIGH);
    Serial.println("Open");
  } else {
    Serial.println("Wrong");
  }
}
`,
  hidden: true,
  win: { on: 8 },
  solution: `send OPEN 0`,
  hints: [
    "Read what it says when it starts. What might a number hold before anyone chooses one?",
    "In C++ a number that was never given a secret is often just 0. So is text that cannot be read as a number.",
  ],
  explanation:
    "The secret started at 0, so OPEN 0 matched it. Even OPEN hello works, because toInt() gives 0 for text it cannot read. A lock with no secret set must stay shut: keep a separate “is it set” flag, and reject input that is not a number.",
};
export default challenge;
