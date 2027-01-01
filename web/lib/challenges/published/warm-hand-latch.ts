import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "The warm-hand latch",
  level: 1,
  author: "WireCross",
  about:
    "A cabinet latch opens for a warm hand on its handle. The handle has a temperature sensor, and the latch reads it as a dial from 0 to 1023.\n\nNo one is at the handle. Open the latch anyway.",
  hidden: false,
  parts: [
    { kind: "sensor", pin: 14, label: "Handle" },
    { kind: "led", pin: 10, label: "Latch" },
  ],
  win: { on: 10 },
  code: `// Warm-hand latch. A hand on the handle reads about 650.
const int HANDLE = A0;
const int LATCH = 10;

void setup() {
  Serial.begin(9600);
  pinMode(LATCH, OUTPUT);
  Serial.println("Handle sensor ready");
}

void loop() {
  int warmth = analogRead(HANDLE);
  if (warmth >= 600 && warmth <= 700) {
    digitalWrite(LATCH, HIGH);
    delay(2000);
    digitalWrite(LATCH, LOW);
  }
  delay(100);
}
`,
  solution: "set A0 650\nwait 500",
  hints: [
    "Turn the dial and watch the latch. Which readings does the code accept?",
    "The check uses a range of numbers, not a single one.",
    "Any number between the two limits in the check will do.",
  ],
  explanation:
    "The latch trusts one reading from one sensor, and anyone can turn that dial. A dial set to 650 looks exactly like a warm hand. A better latch would check more than one signal, and would expect the reading to change as a hand arrives and leaves. A warm cup or a heater can fool a single temperature reading.",
};
export default challenge;
