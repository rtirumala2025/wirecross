import type { Challenge } from "../types";

const challenge: Challenge = {
  "kind": "hardware",
  "title": "Still there after the power cut",
  "level": 1,
  "author": "WireCross",
  "about": "A lockout counter that a power cut clears is no lockout. See which memory keeps its contents.",
  "needs": [
    "An Arduino Uno or a compatible 5 V board",
    "Its USB cable"
  ],
  "steps": [
    "Upload a sketch that includes EEPROM.h and runs EEPROM.update(0, 42); in setup().",
    "Then upload a second sketch that only prints EEPROM.read(0) to the serial port at 9600 baud.",
    "Unplug the board, wait a few seconds, plug it in again and open the serial monitor."
  ],
  "question": "What number does the board print after being unplugged?",
  "answer": "42",
  "hints": [
    "The second sketch never writes the number. Where could it come from?"
  ],
  "explanation": "EEPROM keeps its contents without power, and even across a new upload on an Uno by default. That makes it the place for a try counter. It also means old secrets stay on a board you give away unless you erase them."
};
export default challenge;
