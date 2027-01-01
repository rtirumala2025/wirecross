import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "Twenty tokens, ten prizes",
  level: 2,
  author: "WireCross",
  about:
    "An arcade counter sells prizes at 25 tokens each. Your card holds 20, so you should not be able to buy any.\n\nWalk away with at least ten prizes. The prize door light shows when you have done it.",
  hidden: false,
  parts: [{ kind: "led", pin: 8, label: "Prize door" }],
  win: { on: 8 },
  code: `const int DOOR = 8;
byte tokens = 20;

void setup() {
  Serial.begin(9600);
  pinMode(DOOR, OUTPUT);
  Serial.println("Prizes are 25 tokens. You have 20.");
  Serial.println("Type BUY and a number, such as BUY 1");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("BUY ")) {
    Serial.println("Type BUY and a number");
    return;
  }
  int count = line.substring(4).toInt();
  if (count < 1 || count > 40) {
    Serial.println("Pick 1 to 40");
    return;
  }
  byte cost = count * 25;
  Serial.print("Cost: ");
  Serial.println(cost);
  if (cost > tokens) {
    Serial.println("Not enough tokens");
    return;
  }
  tokens -= cost;
  Serial.print("Enjoy your prizes: ");
  Serial.println(count);
  if (count >= 10) digitalWrite(DOOR, HIGH);
}
`,
  solution: "send BUY 11",
  hints: [
    "Try a few larger numbers and watch the cost the machine prints.",
    "Look at the type of the cost variable. What is the largest number it can hold?",
    "A byte counts from 0 to 255, then starts again at 0.",
  ],
  explanation:
    "The cost is kept in a byte, which holds 0 to 255. Eleven prizes cost 275, and 275 - 256 leaves 19, which you can afford. The fix is to work out the cost in a wider type, and to check the count against the tokens before multiplying.",
};
export default challenge;
