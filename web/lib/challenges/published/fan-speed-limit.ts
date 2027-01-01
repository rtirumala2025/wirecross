import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "fix",
  title: "The fan with no upper limit",
  level: 2,
  author: "WireCross",
  about:
    "A fan controller takes SPEED commands over serial. Speeds go from 0 to 100 percent, and the motor driver is built for that range only.\n\nThe controller accepts any number it is given. Make it refuse speeds outside the range, and keep the fan at its old speed.",
  parts: [{ kind: "led", pin: 9, label: "Fan" }],
  code: `const int FAN = 9;
int speed = 0;

void setup() {
  Serial.begin(9600);
  pinMode(FAN, OUTPUT);
  Serial.println("Fan controller. Type SPEED and a number");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line.startsWith("SPEED ")) {
    speed = line.substring(6).toInt();
    digitalWrite(FAN, speed > 0 ? HIGH : LOW);
    Serial.print("Speed set to ");
    Serial.println(speed);
  } else {
    Serial.println("Type SPEED and a number");
  }
}
`,
  tests: `# A speed from 0 to 100 is set
send SPEED 50
says Speed set to 50
on 9

# 100 is still allowed
send SPEED 100
says Speed set to 100
on 9

# Zero turns the fan off
send SPEED 0
off 9

# Above 100 is refused
send SPEED 999
never Speed set to 999

# A stopped fan stays stopped
send SPEED 0
send SPEED 999
off 9

# 101 is refused too
send SPEED 101
never Speed set to 101

# A negative speed is refused
send SPEED -5
never Speed set to -5`,
  solution: `const int FAN = 9;
int speed = 0;

void setup() {
  Serial.begin(9600);
  pinMode(FAN, OUTPUT);
  Serial.println("Fan controller. Type SPEED and a number");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line.startsWith("SPEED ")) {
    int next = line.substring(6).toInt();
    if (next < 0 || next > 100) {
      Serial.println("Speed must be 0 to 100");
      return;
    }
    speed = next;
    digitalWrite(FAN, speed > 0 ? HIGH : LOW);
    Serial.print("Speed set to ");
    Serial.println(speed);
  } else {
    Serial.println("Type SPEED and a number");
  }
}
`,
  hints: [
    "Read the SPEED branch. Is the number checked before it is used?",
    "The controller needs a range check, and the check must run before the speed changes.",
    "Refuse the command when the number is below 0 or above 100, and return before changing speed.",
  ],
  explanation:
    "The controller stores whatever number it is sent, and the driver may be asked for a speed it was never built for. Every value from outside needs a range check, and the check should come before the new value is stored, so a refused command changes nothing. Refuse the value and say why. Clamping it silently hides the mistake from whoever sent it.",
};
export default challenge;
