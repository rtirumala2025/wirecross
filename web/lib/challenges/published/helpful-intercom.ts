import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "The helpful intercom",
  level: 2,
  author: "WireCross",
  about:
    "This intercom opens the front door of a block of flats. You cannot see its code this time, only its serial port and a door light.\n\nAsk it questions, read its answers closely, and open the door.",
  hidden: true,
  parts: [{ kind: "led", pin: 6, label: "Front door" }],
  win: { on: 6 },
  code: `const int DOOR = 6;
const String CODE = "5938";

void setup() {
  Serial.begin(9600);
  pinMode(DOOR, OUTPUT);
  Serial.println("Intercom ready. Type HELP");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line == "HELP") {
    Serial.println("RING <flat>, CODE <digits>");
    return;
  }
  if (line.startsWith("RING ")) {
    Serial.println("Nobody is home");
    return;
  }
  if (!line.startsWith("CODE ")) {
    Serial.println("Type HELP");
    return;
  }
  String typed = line.substring(5);
  if (typed.length() != CODE.length()) {
    Serial.println("The code has 4 digits");
    return;
  }
  for (int i = 0; i < CODE.length(); i++) {
    if (typed.charAt(i) != CODE.charAt(i)) {
      Serial.print("Digit ");
      Serial.print(i + 1);
      Serial.println(" is wrong");
      return;
    }
  }
  Serial.println("Come in");
  digitalWrite(DOOR, HIGH);
  delay(3000);
  digitalWrite(DOOR, LOW);
}
`,
  solution: "send CODE 0000\nsend CODE 5000\nsend CODE 5900\nsend CODE 5930\nsend CODE 5938",
  hints: ["Start with HELP, then send a code you know is wrong.", "The error tells you which digit failed first. What does that say about the digits before it?"],
  explanation:
    "A four-digit code has 10,000 possibilities, but the intercom says which digit is wrong, so each digit can be found on its own in at most 10 tries. That is 40 guesses at most. A lock should give the same answer to every wrong code, and limit how often anyone can try.",
};
export default challenge;
