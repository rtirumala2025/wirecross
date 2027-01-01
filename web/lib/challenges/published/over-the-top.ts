import type { Challenge } from "../types";

const challenge: Challenge = {
  kind: "hardware",
  title: "Over the top",
  level: 1,
  author: "WireCross",
  about:
    "Many lock and payment bugs come from a number that no longer fits in its box. See one happen on a real Arduino.",
  needs: ["An Arduino Uno or a compatible 5 V board", "Its USB cable"],
  steps: [
    "Upload a sketch whose setup() runs Serial.begin(9600); then byte total = 250; then total = total + 10; then Serial.println(total);",
    "Before you open the serial monitor, write down the number you expect.",
    "Open the serial monitor at 9600 baud. Press reset on the board if nothing shows.",
  ],
  question: "What number does the board print?",
  answer: "4",
  hints: ["A byte holds 0 to 255. Count up from 250, one step at a time, and see where it goes after 255."],
  explanation:
    "A byte holds 256 values, so 250 + 10 comes out as 4, with no error and no warning. A length, price or try counter that wraps like this can slip past a check. Use a type that is large enough, and check the limit before you add.",
};
export default challenge;
