import type { Challenge } from "../types";

const code = (check: string) => `const int VAULT = 8;

void setup() {
  Serial.begin(9600);
  pinMode(VAULT, OUTPUT);
  Serial.println("Vault door. Waiting for a badge");
}

void loop() {
  if (!Serial.available()) return;
  // A badge sends: BADGE <number> <level>
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("BADGE ")) return;
  int space = line.indexOf(' ', 6);
  if (space < 0) return;
  long number = line.substring(6, space).toInt();
  int level = line.substring(space + 1).toInt();
${check}
    Serial.println("Welcome");
    digitalWrite(VAULT, HIGH);
    delay(2000);
    digitalWrite(VAULT, LOW);
  } else {
    Serial.println("No entry");
  }
}
`;

const challenge: Challenge = {
  kind: "fix",
  title: "The door that believes the badge",
  level: 2,
  author: "WireCross",
  about:
    "A vault door lets in level 3 staff. Each badge sends its own number and level, and the door believes the level it is told.\n\nOnly badges 2041 and 7718 belong to level 3 staff. Make the door decide for itself.",
  parts: [{ kind: "led", pin: 8, label: "Vault" }],
  code: code("  if (level >= 3) {"),
  tests: `# Level 3 staff get in
send BADGE 2041 3
on 8
wait 3000
off 8
send BADGE 7718 3
on 8

# A badge that claims level 3 is not enough
send BADGE 1000 3
off 8
send BADGE 5555 9
off 8

# The door looks up the badge, whatever level it claims
send BADGE 2041 1
on 8`,
  solution: code("  if (number == 2041 || number == 7718) {"),
  hints: ["Who wrote the level in that message? Could it be anyone?", "The door already knows who the level 3 staff are. Use the number to look them up, and ignore the claimed level."],
  explanation:
    "Anything a caller sends about their own rights is only a claim. Keep the list of who may do what on the side that decides. A badge number can be copied too, so a real door also needs the badge to prove itself with a secret key.",
};
export default challenge;
