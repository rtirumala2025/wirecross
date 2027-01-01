import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "fix",
  title: "The PIN that can be guessed forever",
  level: 3,
  author: "WireCross",
  about:
    "A cabinet lock takes a four-digit PIN over serial. Anyone can type guesses as fast as the port allows, and the lock never says no for long.\n\nMake the lock stop after three wrong PINs for 30 seconds. The right PIN must still open it after the wait. A power cut must not reset the count.",
  parts: [{ kind: "led", pin: 8, label: "Lock" }],
  code: `const int LOCK = 8;
const String PIN = "4821";

void setup() {
  Serial.begin(9600);
  pinMode(LOCK, OUTPUT);
  Serial.println("Cabinet lock. PIN?");
}

void loop() {
  if (!Serial.available()) return;
  String typed = Serial.readStringUntil('\\n');
  typed.trim();
  if (typed == PIN) {
    Serial.println("Open");
    digitalWrite(LOCK, HIGH);
    delay(2000);
    digitalWrite(LOCK, LOW);
  } else {
    Serial.println("Wrong PIN");
  }
}
`,
  tests: `# The right PIN opens the lock
send 4821
on 8
wait 3000
off 8

# Two wrong tries do not lock it
send 1111
send 2222
send 4821
on 8
wait 3000
off 8

# Three wrong tries lock it, even for the right PIN
send 1111
send 2222
send 3333
send 4821
says Locked
off 8

# A power cut does not clear the lockout
send 1111
send 2222
send 3333
power
send 4821
says Locked
off 8

# After the wait, the right PIN opens it
send 1111
send 2222
send 3333
wait 31000
send 4821
on 8`,
  solution: `#include <EEPROM.h>

const int LOCK = 8;
const String PIN = "4821";
const int MAX_WRONG = 3;
const unsigned long WAIT_MS = 30000;

int wrong = 0;
unsigned long lockedUntil = 0;

void setup() {
  Serial.begin(9600);
  pinMode(LOCK, OUTPUT);
  wrong = EEPROM.read(0);
  if (wrong > MAX_WRONG) wrong = 0;
  if (wrong >= MAX_WRONG) lockedUntil = millis() + WAIT_MS;
  Serial.println("Cabinet lock. PIN?");
}

void loop() {
  if (!Serial.available()) return;
  String typed = Serial.readStringUntil('\\n');
  typed.trim();
  if (wrong >= MAX_WRONG && millis() >= lockedUntil) {
    wrong = 0;
    EEPROM.update(0, 0);
  }
  if (millis() < lockedUntil) {
    Serial.println("Locked. Try again later");
    return;
  }
  if (typed == PIN) {
    wrong = 0;
    EEPROM.update(0, 0);
    Serial.println("Open");
    digitalWrite(LOCK, HIGH);
    delay(2000);
    digitalWrite(LOCK, LOW);
    return;
  }
  wrong++;
  EEPROM.update(0, wrong);
  Serial.println("Wrong PIN");
  if (wrong >= MAX_WRONG) lockedUntil = millis() + WAIT_MS;
}
`,
  hints: [
    "Try a few wrong PINs in a row. Does anything stop the guessing?",
    "The lock needs to count wrong tries, and to remember the count when the power goes off. A new chip reads 255 in every EEPROM cell.",
    "Store the count in EEPROM each time it changes. On startup, read it back and restart the wait if the limit was already reached.",
  ],
  explanation:
    "A lock that accepts unlimited guesses can be broken by guessing. Counting wrong tries in a variable is not enough, because RAM is wiped by a power cut, so the count lives in EEPROM, which keeps its contents. The lock refuses everything during the wait, then accepts the right PIN again. A fresh chip reads 255, so the sketch treats any value above the limit as zero. Real keypads also limit how fast guesses can arrive.",
};
export default challenge;
