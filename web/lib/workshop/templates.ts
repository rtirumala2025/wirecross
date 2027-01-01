/** Starting points for the workshop. Each runs as it is and leaves something to change. */
import type { SharedBoard } from "./types";

export interface Template extends SharedBoard {
  id: string;
  about: string;
}

export const BLANK: SharedBoard = {
  title: "Untitled board",
  parts: [{ kind: "led", pin: 13, label: "Light" }],
  code: `void setup() {
  Serial.begin(9600);
  pinMode(13, OUTPUT);
}

void loop() {

}
`,
};

export const TEMPLATES: Template[] = [
  {
    id: "secret-knock",
    title: "Secret knock lock",
    about: "Opens for a rhythm of button presses. Can you record and replay it?",
    parts: [
      { kind: "button", pin: 4, label: "Knock" },
      { kind: "led", pin: 8, label: "Door" },
    ],
    code: `// Knock short, short, long. Hold the button to knock.
const int KNOCK = 4;
const int DOOR = 8;
const String SECRET = "SSL";

String heard = "";
unsigned long lastKnock = 0;

void setup() {
  Serial.begin(9600);
  pinMode(KNOCK, INPUT_PULLUP);
  pinMode(DOOR, OUTPUT);
  Serial.println("Knock to enter");
}

void loop() {
  if (digitalRead(KNOCK) == LOW) {
    unsigned long start = millis();
    while (digitalRead(KNOCK) == LOW) delay(5);
    unsigned long held = millis() - start;
    if (held > 30) heard += held < 300 ? "S" : "L";
    lastKnock = millis();
  }
  if (heard.length() > 0 && millis() - lastKnock > 1200) {
    Serial.println("You knocked " + heard);
    if (heard == SECRET) {
      Serial.println("Welcome");
      digitalWrite(DOOR, HIGH);
      delay(3000);
      digitalWrite(DOOR, LOW);
    }
    heard = "";
  }
}
`,
  },
  {
    id: "tripwire",
    title: "Light tripwire",
    about: "An alarm that learns how bright the room is, then shouts when that changes.",
    parts: [
      { kind: "sensor", pin: 14, label: "Light" },
      { kind: "buzzer", pin: 9, label: "Siren" },
      { kind: "led", pin: 13, label: "Alarm" },
      { kind: "button", pin: 4, label: "Reset" },
    ],
    code: `// Move the dial to trip it. Hold Reset to calm it down.
const int SENSOR = A0;
const int SIREN = 9;
const int ALARM = 13;
const int RESET = 4;
const int JUMP = 120;   // smaller is more sensitive

int normal = 0;
bool tripped = false;

void setup() {
  Serial.begin(9600);
  pinMode(ALARM, OUTPUT);
  pinMode(SIREN, OUTPUT);
  pinMode(RESET, INPUT_PULLUP);
  normal = analogRead(SENSOR);
  Serial.print("Room is ");
  Serial.println(normal);
}

void loop() {
  int now = analogRead(SENSOR);
  if (!tripped && abs(now - normal) > JUMP) {
    tripped = true;
    Serial.println("TRIPPED");
  }
  if (digitalRead(RESET) == LOW) {
    tripped = false;
    normal = now;
  }
  digitalWrite(ALARM, tripped);
  if (tripped) tone(SIREN, 880);
  else noTone(SIREN);
  delay(50);
}
`,
  },
  {
    id: "morse",
    title: "Morse beacon",
    about: "Type a word and it blinks and beeps in Morse code. Add the missing letters.",
    parts: [
      { kind: "led", pin: 13, label: "Lamp" },
      { kind: "buzzer", pin: 9, label: "Beeper" },
    ],
    code: `// Send a word over serial. Only some letters are known so far.
const int LAMP = 13;
const int BEEP = 9;
const int DOT = 120;

String codeFor(char c) {
  switch (c) {
    case 'A': return ".-";
    case 'E': return ".";
    case 'H': return "....";
    case 'I': return "..";
    case 'L': return ".-..";
    case 'O': return "---";
    case 'S': return "...";
    case 'T': return "-";
  }
  return "";
}

void blink(int ms) {
  digitalWrite(LAMP, HIGH);
  tone(BEEP, 600);
  delay(ms);
  digitalWrite(LAMP, LOW);
  noTone(BEEP);
  delay(DOT);
}

void setup() {
  Serial.begin(9600);
  pinMode(LAMP, OUTPUT);
  pinMode(BEEP, OUTPUT);
  Serial.println("Type a word, like SOS");
}

void loop() {
  if (!Serial.available()) return;
  String text = Serial.readStringUntil('\\n');
  text.trim();
  text.toUpperCase();
  for (unsigned int i = 0; i < text.length(); i++) {
    String marks = codeFor(text[i]);
    Serial.print(text[i]);
    Serial.print("  ");
    Serial.println(marks);
    for (unsigned int j = 0; j < marks.length(); j++) {
      blink(marks[j] == '.' ? DOT : DOT * 3);
    }
    delay(DOT * 2);
  }
}
`,
  },
  {
    id: "signed-button",
    title: "Remote with a counter",
    about: "A car key that sends a number and a tag, so an old recording is useless.",
    parts: [
      { kind: "button", pin: 4, label: "Key fob" },
      { kind: "led", pin: 8, label: "Car" },
    ],
    code: `// The fob sends COUNT:TAG. Copy a line from the monitor and send it back:
// the car has already seen that count, so it refuses.
const char* KEY = "change-me";

unsigned long fobCount = 0;
unsigned long carCount = 0;

void setup() {
  Serial.begin(9600);
  pinMode(4, INPUT_PULLUP);
  pinMode(8, OUTPUT);
  Serial.println("Hold the key fob");
}

void car(String message) {
  int colon = message.indexOf(":");
  if (colon < 1) return;
  unsigned long count = message.substring(0, colon).toInt();
  String tag = message.substring(colon + 1);
  if (count <= carCount) {
    Serial.println("Car: seen that one before");
  } else if (tag != String(keyedTag(KEY, count))) {
    Serial.println("Car: bad tag");
  } else {
    carCount = count;
    Serial.println("Car: unlocked");
    digitalWrite(8, HIGH);
    delay(1500);
    digitalWrite(8, LOW);
  }
}

void loop() {
  if (digitalRead(4) == LOW) {
    while (digitalRead(4) == LOW) delay(5);
    fobCount++;
    String message = String(fobCount) + ":" + String(keyedTag(KEY, fobCount));
    Serial.println(message);
    car(message);
  }
  if (Serial.available()) {
    String heard = Serial.readStringUntil('\\n');
    heard.trim();
    car(heard);
  }
}
`,
  },
];
