import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "hardware",
  title: "A pin that reads thin air",
  level: 1,
  author: "WireCross",
  about:
    "An input pin that is connected to nothing still gives a reading. Alarms and locks have been fooled by pins their designers forgot about.\n\nSee it happen on a real Arduino, then calm the pin down.",
  needs: ["An Arduino Uno or a compatible 5 V board", "Its USB cable", "One jumper wire"],
  steps: [
    "Upload a sketch with Serial.begin(9600) in setup(), and Serial.println(analogRead(A0)); delay(200); in loop().",
    "Open the serial monitor at 9600 baud, with nothing connected to A0. Watch the numbers drift.",
    "Plug one end of the wire into A0 and hold the plastic part of it. Move your hand and watch again.",
    "Put the other end in GND. The reading should settle at 0.",
    "Move that end from GND to the pin marked 5V, and read the number.",
  ],
  question: "What number does the board print when A0 is wired to 5V?",
  answer: "1023",
  hints: ["The Uno turns a voltage into a 10-bit number. What is the largest one?"],
  explanation:
    "analogRead() gives 0 to 1023, so 5 V reads 1023. With nothing connected, the pin floats and picks up stray charge, including yours. That is why a button needs a pull-up or pull-down resistor: without one, the pin may report a press that nobody made, or miss one that happened.",
};
export default challenge;
