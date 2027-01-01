import type { Challenge } from "../types";

const code = (change: string) => `#include <EEPROM.h>

const int LOCK = 8;
const String FIRST_PIN = "4821";

String pin = FIRST_PIN;

void save() {
  for (int i = 0; i < 4; i++) EEPROM.update(i, pin.charAt(i));
}

void setup() {
  Serial.begin(9600);
  pinMode(LOCK, OUTPUT);
  if (EEPROM.read(0) == 255) save();       // a new chip
  pin = "";
  for (int i = 0; i < 4; i++) pin += char(EEPROM.read(i));
  Serial.println("Send a PIN, or SETPIN");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
${change}
  if (line == pin) {
    Serial.println("Open");
    digitalWrite(LOCK, HIGH);
    delay(2000);
    digitalWrite(LOCK, LOW);
  } else {
    Serial.println("Wrong PIN");
  }
}
`;

const challenge: Challenge = {
  kind: "fix",
  title: "Anyone can change the PIN",
  level: 2,
  author: "WireCross",
  about:
    "A studio door has a four-digit PIN. The command SETPIN 1234 changes it, and the board never asks who is asking.\n\nChange the command to SETPIN old new. It must change the PIN only when the old one is right, and the new one has four characters.",
  parts: [{ kind: "led", pin: 8, label: "Lock" }],
  code: code(`  if (line.startsWith("SETPIN ")) {
    String fresh = line.substring(7);
    if (fresh.length() != 4) { Serial.println("Four digits"); return; }
    pin = fresh;
    save();
    Serial.println("Saved");
    return;
  }`),
  tests: `# The first PIN opens the door
send 4821
on 8
wait 3000
off 8

# A stranger cannot set a PIN
send SETPIN 9999
send 9999
off 8
send 4821
on 8

# A wrong old PIN changes nothing
send SETPIN 0000 9999
send 9999
off 8

# The owner can change it, and it stays after a power cut
send SETPIN 4821 7310
send 4821
off 8
power
send 7310
on 8

# A new PIN of the wrong length is refused
send SETPIN 4821 12345
send 4821
on 8`,
  solution: code(`  if (line.startsWith("SETPIN ")) {
    String rest = line.substring(7);
    if (rest.length() != 9 || !rest.startsWith(pin + " ")) { Serial.println("Refused"); return; }
    pin = rest.substring(5);
    save();
    Serial.println("Saved");
    return;
  }`),
  hints: [
    "Who can type SETPIN? What would the owner know that a stranger does not?",
    "The line now carries two values. Check the first against the saved PIN before using the second.",
    "SETPIN 4821 7310 has 9 characters after “SETPIN ”. Check the length and that the rest starts with the old PIN and a space.",
  ],
  explanation:
    "A command that changes a secret needs proof of the old one, or the lock belongs to whoever reaches the port first. A real lock should also limit wrong tries here, or SETPIN becomes a second place to guess the PIN.",
};
export default challenge;
