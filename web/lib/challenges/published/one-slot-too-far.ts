import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "break",
  title: "One slot too far",
  level: 3,
  author: "WireCross",
  about:
    "A staff room locker board lets anyone leave small numbers in memory: SAVE, a slot and a number. There are 8 slots, numbered from 0. SHOW reads a slot back. OPEN works for an admin only.\n\nYou are not an admin. Open it anyway.",
  parts: [{ kind: "led", pin: 8, label: "Locker" }],
  code: `#include <EEPROM.h>

const int LOCKER = 8;
const int SLOTS = 8;
const int ADMIN_AT = 8;   // the byte after the last slot

void setup() {
  Serial.begin(9600);
  pinMode(LOCKER, OUTPUT);
  EEPROM.update(ADMIN_AT, 0);
  Serial.println("SAVE <slot> <number>, SHOW <slot>, OPEN");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line.startsWith("SAVE ")) {
    int space = line.indexOf(' ', 5);
    if (space < 0) return;
    int slot = line.substring(5, space).toInt();
    if (slot < 0 || slot > SLOTS) { Serial.println("No such slot"); return; }
    EEPROM.update(slot, line.substring(space + 1).toInt());
    Serial.println("Saved");
  } else if (line.startsWith("SHOW ")) {
    int slot = line.substring(5).toInt();
    if (slot < 0 || slot > SLOTS) { Serial.println("No such slot"); return; }
    Serial.println(EEPROM.read(slot));
  } else if (line == "OPEN") {
    if (EEPROM.read(ADMIN_AT) == 1) {
      digitalWrite(LOCKER, HIGH);
      Serial.println("Welcome, admin");
    } else {
      Serial.println("Admins only");
    }
  }
}
`,
  hidden: true,
  win: { on: 8 },
  solution: `send SAVE 8 1
send OPEN`,
  hints: [
    "With 8 slots starting at 0, what is the number of the last one? Try the numbers around it.",
    "The board accepts one slot more than it says it has. Something else lives in that byte.",
    "Admin is a flag with the value 1, stored right after the last slot.",
  ],
  explanation:
    "The check said slot > SLOTS where it needed slot >= SLOTS, so slot 8 was accepted. That byte held the admin flag. An off-by-one mistake like this lets input spill into whatever sits next to it. Check limits against the last valid index, and keep rights apart from anything a user can write.",
};
export default challenge;
