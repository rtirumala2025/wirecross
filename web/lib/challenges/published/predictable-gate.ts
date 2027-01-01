import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "The gate that shows its past",
  level: 3,
  author: "WireCross",
  about:
    "A car park gate answers a challenge with a number. Its old sessions are printed when it starts, and you cannot see its code.\n\nWork out the answer to its next challenge from what it has shown you. Open the gate.",
  hidden: true,
  parts: [{ kind: "led", pin: 9, label: "Gate" }],
  win: { on: 9 },
  code: `// Car park gate. The answer is worked out from the challenge.
const int GATE = 9;
const int PAST[3][2] = {{10, 35}, {11, 38}, {12, 41}};
int challenge = 13;
bool waiting = false;

int answerFor(int c) {
  return c * 3 + 5;
}

void setup() {
  Serial.begin(9600);
  pinMode(GATE, OUTPUT);
  Serial.println("Gate v2. Last sessions:");
  for (int i = 0; i < 3; i++) {
    Serial.print("last session: challenge ");
    Serial.print(PAST[i][0]);
    Serial.print(" answer ");
    Serial.println(PAST[i][1]);
  }
  Serial.println("Type HELLO to start");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line == "HELLO") {
    waiting = true;
    Serial.print("CHALLENGE ");
    Serial.println(challenge);
  } else if (line.startsWith("RESPOND ") && waiting) {
    int reply = line.substring(8).toInt();
    if (reply == answerFor(challenge)) {
      Serial.println("Gate open");
      digitalWrite(GATE, HIGH);
      delay(3000);
      digitalWrite(GATE, LOW);
    } else {
      Serial.println("Denied");
    }
    waiting = false;
    challenge++;
  } else {
    Serial.println("Type HELLO, then RESPOND and the answer");
  }
}
`,
  solution: "send HELLO\nsend RESPOND 44",
  hints: [
    "Compare the challenge numbers in the old sessions with their answers. How much does each answer grow?",
    "Each challenge is one more than the last. Each answer grows by more than that.",
    "Work out the answer for challenge 12 from the number 12 alone, then check it against 11 and 10.",
  ],
  explanation:
    "The answer is a fixed multiply-and-add of the challenge, so two or three past pairs reveal the rule, and the rule gives the next answer. A real gate would compute the answer with a keyed hash such as HMAC, using a secret key, a fresh random challenge each time, and it would never print old answers. Printing past answers is the leak that makes this one easy.",
};
export default challenge;
