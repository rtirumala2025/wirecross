import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "fix",
  title: "The gossiping door",
  level: 1,
  author: "WireCross",
  about:
    "A bike shed door checks a PIN over its serial port. Its maker added a few prints while testing and forgot about them.\n\nMake the door keep its secret. The right PIN must still open it.",
  parts: [{ kind: "led", pin: 8, label: "Door" }],
  code: `const int DOOR = 8;
const String PIN = "6042";

void setup() {
  Serial.begin(9600);
  pinMode(DOOR, OUTPUT);
  Serial.println("Shed door. PIN?");
  Serial.println("debug: pin is " + PIN);
}

void loop() {
  if (!Serial.available()) return;
  String typed = Serial.readStringUntil('\\n');
  typed.trim();
  if (typed == PIN) {
    Serial.println("Open");
    digitalWrite(DOOR, HIGH);
    delay(2000);
    digitalWrite(DOOR, LOW);
  } else {
    Serial.println("No. Wanted " + PIN + " but got " + typed);
  }
}
`,
  tests: `# The right PIN opens the door
send 6042
on 8
says Open

# A wrong PIN does not
send 1111
off 8

# The PIN is never printed
wait 500
send 1111
send hello
never 6042

# The door closes again
send 6042
wait 3000
off 8`,
  solution: `const int DOOR = 8;
const String PIN = "6042";

void setup() {
  Serial.begin(9600);
  pinMode(DOOR, OUTPUT);
  Serial.println("Shed door. PIN?");
}

void loop() {
  if (!Serial.available()) return;
  String typed = Serial.readStringUntil('\\n');
  typed.trim();
  if (typed == PIN) {
    Serial.println("Open");
    digitalWrite(DOOR, HIGH);
    delay(2000);
    digitalWrite(DOOR, LOW);
  } else {
    Serial.println("No");
  }
}
`,
  hints: ["Run it and read everything it prints, including at startup.", "Two lines print more than a visitor should know."],
  explanation:
    "Anyone who can reach the serial port reads what the sketch prints. The door gave away its PIN at every start and after every mistake. Printing only “Open” or “No” tells an honest visitor all they need.",
};
export default challenge;
