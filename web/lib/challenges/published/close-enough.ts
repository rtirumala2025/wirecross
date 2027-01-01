import type { Challenge } from "../types";

const code = (check: string) => `const int DOOR = 8;

void setup() {
  Serial.begin(9600);
  pinMode(DOOR, OUTPUT);
  Serial.println("Staff door. NAME <badge name>");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("NAME ")) return;
  String name = line.substring(5);
${check}
    Serial.println("Welcome");
    digitalWrite(DOOR, HIGH);
    delay(2000);
    digitalWrite(DOOR, LOW);
  } else {
    Serial.println("Not on the list");
  }
}
`;

const challenge: Challenge = {
  kind: "fix",
  title: "Close enough is not enough",
  level: 1,
  author: "WireCross",
  about: "A staff door lets in two people, by the badge names sam and priya. It is letting in others too.\n\nMake it accept exactly those two names and nothing else.",
  parts: [{ kind: "led", pin: 8, label: "Door" }],
  code: code(`  if (name.startsWith("sam") || name.startsWith("priya")) {`),
  tests: `# Both staff get in
send NAME sam
on 8
wait 3000
off 8
send NAME priya
on 8

# A longer name is not the same name
send NAME samuel
off 8
send NAME priya2
off 8

# Nor is a shorter one, or none
send NAME sa
off 8
send NAME
off 8`,
  solution: code(`  if (name == "sam" || name == "priya") {`),
  hints: ["Try a name that only begins like a staff name.", "startsWith() asks about the beginning. What asks whether two texts are the same?"],
  explanation:
    "startsWith() accepts anything that begins the right way, so samuel passed as sam. Compare the whole value when deciding who someone is. A name typed over serial proves nothing by itself, so a real door also needs a secret.",
};
export default challenge;
