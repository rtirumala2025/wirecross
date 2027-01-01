import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "The keypad that agrees too fast",
  level: 2,
  author: "WireCross",
  about:
    "A storeroom keypad checks what you type against its code. You are a visitor, and you do not have the code.\n\nThe sketch is open for you to read. Open the door anyway.",
  hidden: false,
  parts: [{ kind: "led", pin: 8, label: "Door" }],
  win: { on: 8 },
  code: `// Storeroom keypad. Type the code to open the door.
const int DOOR = 8;
char CODE[6];  // a new one every morning

void setup() {
  Serial.begin(9600);
  pinMode(DOOR, OUTPUT);
  randomSeed(analogRead(A5));
  itoa(random(1000, 10000), CODE, 10);
  Serial.println("Storeroom keypad. Type the code");
}

void loop() {
  if (!Serial.available()) return;
  String typed = Serial.readStringUntil('\\n');
  typed.trim();
  if (strncmp(typed.c_str(), CODE, typed.length()) == 0) {
    Serial.println("Open");
    digitalWrite(DOOR, HIGH);
    delay(3000);
    digitalWrite(DOOR, LOW);
  } else {
    Serial.println("Wrong code");
  }
}
`,
  solution: "send",
  hints: [
    "Read the line that compares the typed text with CODE. Which part of CODE does it look at?",
    "strncmp() compares only as many characters as the number it is given. How many does the door give it?",
    "Send a line with nothing on it.",
  ],
  explanation:
    "The door compares only as many characters as you typed. Type nothing and it compares zero characters, which always matches, so the door opens whatever the code is. The right first digit alone also passes, so ten tries would do. The fix is to compare the whole code, for example with strcmp(), and to refuse anything whose length is not the code's length before comparing.",
};
export default challenge;
