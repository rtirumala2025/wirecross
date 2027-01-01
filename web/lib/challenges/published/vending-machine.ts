import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "The chatty vending machine",
  level: 1,
  author: "WireCross",
  about:
    "A vending machine at a climbing gym has a serial port behind its front panel. Staff use it to open the coin box.\n\nYou have the sketch and the port. Open the coin box.",
  hidden: false,
  parts: [
    { kind: "led", pin: 7, label: "Coin box" },
    { kind: "buzzer", pin: 9, label: "Beeper" },
  ],
  win: { on: 7 },
  code: `const int BOX = 7;
const int BEEPER = 9;
long serviceCode;

void setup() {
  Serial.begin(9600);
  pinMode(BOX, OUTPUT);
  pinMode(BEEPER, OUTPUT);
  serviceCode = 731L * 16 + 9;
  Serial.println("SnackBox 2. Type HELP");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();

  if (line == "HELP") {
    Serial.println("PRICE, VEND, SERVICE <code>");
  } else if (line == "PRICE") {
    Serial.println("Everything is 2 coins");
  } else if (line == "VEND") {
    Serial.println("Insert 2 coins first");
  } else if (line == "STAT") {
    // for the factory only
    Serial.print("coins=0 svc=");
    Serial.println(serviceCode);
  } else if (line.startsWith("SERVICE ")) {
    if (line.substring(8).toInt() == serviceCode) {
      Serial.println("Coin box open");
      digitalWrite(BOX, HIGH);
    } else {
      Serial.println("Wrong code");
      tone(BEEPER, 200, 300);
    }
  } else {
    Serial.println("Unknown command");
  }
}
`,
  solution: "send STAT\nsend SERVICE 11705",
  hints: ["HELP does not have to list everything the machine understands.", "Read each branch of the sketch. Which one prints something that customers should never see?"],
  explanation:
    "The factory command STAT was left in, and it prints the service code. Leaving a command out of HELP hides it only from people who cannot read the firmware. Test commands belong in test builds, and a secret should never be printed.",
};
export default challenge;
