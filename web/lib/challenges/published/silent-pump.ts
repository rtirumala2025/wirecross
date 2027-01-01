import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "fix",
  title: "The pump that ignores silence",
  level: 1,
  author: "WireCross",
  about:
    "A heater pump runs while a controller on the serial port says ON. The controller is a small board on the wall, and it sometimes crashes.\n\nWhen the controller goes quiet, the pump keeps running, and nobody notices for hours. The controller sends something at least once a second while it works. Make the pump stop within five seconds of the last message.",
  parts: [{ kind: "led", pin: 9, label: "Pump" }],
  code: `const int PUMP = 9;
bool running = false;

void setup() {
  Serial.begin(9600);
  pinMode(PUMP, OUTPUT);
  Serial.println("Pump controller ready");
}

void loop() {
  if (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    line.trim();
    if (line == "ON") running = true;
    else if (line == "OFF") running = false;
  }
  digitalWrite(PUMP, running);
}
`,
  tests: `# The pump runs while the controller keeps talking
send ON
wait 1000
send PING
wait 1000
on 9

# The pump stops once the controller goes quiet
send ON
wait 5000
off 9`,
  solution: `const int PUMP = 9;
const unsigned long TIMEOUT_MS = 2000;
bool running = false;
unsigned long lastWord = 0;

void setup() {
  Serial.begin(9600);
  pinMode(PUMP, OUTPUT);
  Serial.println("Pump controller ready");
}

void loop() {
  if (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    line.trim();
    lastWord = millis();
    if (line == "ON") running = true;
    else if (line == "OFF") running = false;
  }
  if (millis() - lastWord > TIMEOUT_MS) running = false;
  digitalWrite(PUMP, running);
}
`,
  hints: [
    "Read the loop(). What runs when the controller sends nothing at all?",
    "The pump needs a reason to keep running. Each message from the controller could be that reason.",
    "Remember the time of the last message with millis(). Stop the pump when too long has passed since then.",
  ],
  explanation:
    "The pump only changes state when a message arrives, so silence leaves it running. The fix remembers when the last message came in, and switches the pump off when more than two seconds have passed. This is a timeout. Heaters and pumps need one, so that a fault on the controller side never leaves them running unattended.",
};
export default challenge;
