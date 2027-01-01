import type { Challenge } from "../types";

const challenge: Challenge = {
  "kind": "hardware",
  "title": "Pressed means zero",
  "level": 1,
  "author": "WireCross",
  "about": "Door buttons are often wired the other way round from what people expect. See why on a real Arduino.",
  "needs": [
    "An Arduino Uno or a compatible 5 V board",
    "Its USB cable",
    "One jumper wire"
  ],
  "steps": [
    "Upload a sketch with Serial.begin(9600) and pinMode(4, INPUT_PULLUP) in setup(), and Serial.println(digitalRead(4)); delay(200); in loop().",
    "Open the serial monitor at 9600 baud with nothing connected, and read the number.",
    "Touch one end of the wire to pin 4 and the other end to a pin marked GND. This is what a pressed button does."
  ],
  "question": "What number does the board print while pin 4 is joined to GND?",
  "answer": "0",
  "hints": [
    "The pull-up holds the pin high until something connects it to ground."
  ],
  "explanation": "With INPUT_PULLUP the pin reads 1 on its own and 0 when joined to ground. A broken wire therefore reads as “not pressed”. Think about which way a lock or an alarm should read when its wire is cut."
};
export default challenge;
