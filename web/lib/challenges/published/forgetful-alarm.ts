import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "fix",
  title: "The forgetful alarm",
  level: 2,
  author: "WireCross",
  about:
    "This alarm sounds when the door sensor opens, and only the code stops it. Burglars have found another way: they pull the plug and push it back in.\n\nMake the alarm remember. Once it has gone off, it must still be going after a power cut, until someone enters the code.",
  parts: [
    { kind: "button", pin: 4, label: "Door sensor" },
    { kind: "led", pin: 12, label: "Siren" },
  ],
  code: `#include <EEPROM.h>

const int DOOR = 4;
const int SIREN = 12;
const String CODE = "2580";

bool alarm = false;

void setup() {
  Serial.begin(9600);
  pinMode(DOOR, INPUT_PULLUP);
  pinMode(SIREN, OUTPUT);
  Serial.println("Alarm armed");
}

void loop() {
  if (digitalRead(DOOR) == LOW) {
    alarm = true;
  }
  if (Serial.available()) {
    String typed = Serial.readStringUntil('\\n');
    typed.trim();
    if (typed == CODE) {
      alarm = false;
      Serial.println("Alarm off");
    } else {
      Serial.println("Wrong code");
    }
  }
  digitalWrite(SIREN, alarm);
}
`,
  tests: `# The siren is quiet at first
wait 1000
off 12

# Opening the door sets it off
hold 4 300
on 12

# The code stops it
hold 4 300
send 2580
wait 500
off 12

# A power cut does not stop it
hold 4 300
power
wait 200
on 12

# Once stopped, it stays quiet after a power cut
hold 4 300
send 2580
power
wait 500
off 12`,
  solution: `#include <EEPROM.h>

const int DOOR = 4;
const int SIREN = 12;
const String CODE = "2580";

bool alarm = false;

void setup() {
  Serial.begin(9600);
  pinMode(DOOR, INPUT_PULLUP);
  pinMode(SIREN, OUTPUT);
  alarm = EEPROM.read(0) == 1;
  Serial.println("Alarm armed");
}

void loop() {
  if (digitalRead(DOOR) == LOW) {
    alarm = true;
    EEPROM.update(0, 1);
  }
  if (Serial.available()) {
    String typed = Serial.readStringUntil('\\n');
    typed.trim();
    if (typed == CODE) {
      alarm = false;
      EEPROM.update(0, 0);
      Serial.println("Alarm off");
    } else {
      Serial.println("Wrong code");
    }
  }
  digitalWrite(SIREN, alarm);
}
`,
  hints: [
    "An ordinary variable is empty again after every restart. What on the board keeps its contents?",
    "EEPROM.read(0) gives back what EEPROM.update(0, value) stored. Every cell of a new chip reads 255.",
    "Save when the alarm starts and when it stops, and read the saved value in setup().",
  ],
  explanation:
    "Variables live in RAM, which is wiped when the power goes. EEPROM keeps its contents, so the alarm can look up in setup() whether it was sounding. A new chip reads 255 in every cell, which is why the sketch checks for exactly 1. EEPROM.update() writes only when the value changes, which matters because each cell wears out after about 100,000 writes.",
};
export default challenge;
