/*
 * Scenario 01: UART snooping on a door keypad (Arduino Uno).
 *
 * What this firmware does
 *   - Reads one PIN attempt per line from the serial port (115200 baud).
 *   - Compares it with the admin PIN and lights the built-in LED on a match.
 *
 * The bug
 *   - The admin PIN is printed at boot, and every attempt is echoed next to the
 *     real PIN in the debug output. Anyone who can read the serial line can
 *     learn the PIN without ever guessing it.
 *
 * Wiring
 *   - The Uno connects to the Raspberry Pi 3B+ over USB, not GPIO.
 *     The Pi sees it as /dev/ttyACM0 (or /dev/ttyUSB0 with some clones).
 *   - Use USB serial at 115200 baud. Do not wire the Pi's 3.3V GPIO UART directly
 *     to the Uno's 5V UART. That needs a level shifter.
 *
 * The PIN "4829" matches web/lib/scenarios/uartSnooping.ts. It is a lab value,
 * so do not reuse it for a real device.
 *
 * Behaviour is identical to the web app's starter code. Only comments were added.
 */

// Scenario 01: the firmware leaks its secret over UART.
const char* ADMIN_PIN = "4829";

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
  // VULNERABLE: debug output. The boot banner prints the secret PIN to the serial line.
  Serial.print("[BOOT] admin pin = ");
  Serial.println(ADMIN_PIN);
}

void loop() {
  if (Serial.available()) {
    String attempt = Serial.readStringUntil('\n');
    attempt.trim();
    // VULNERABLE: debug output. Every attempt is echoed beside the real PIN.
    Serial.print("[DEBUG] comparing " + attempt + " with ");
    Serial.println(ADMIN_PIN);
    digitalWrite(LED_BUILTIN, attempt == ADMIN_PIN ? HIGH : LOW);
  }
}

/*
 * HARDENING (for the learner; this comment block is not code)
 *
 * Patch the two VULNERABLE sections above:
 *   1. Remove the boot print of ADMIN_PIN. The secret should never leave the device.
 *   2. Mask or hash the attempt in the debug line, for example "[DEBUG] attempt
 *      received (len=4)". Never print the stored PIN or a value that reveals it.
 *   3. Keep the comparison. The check itself is fine. Only the output leaked.
 *
 * A fixed sketch should pass two checks: the boot output never contains the PIN,
 * and a correct attempt still lights the LED.
 */
