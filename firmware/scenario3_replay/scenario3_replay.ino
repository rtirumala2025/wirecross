/*
 * Scenario 03: replay attack on a smart lock (Arduino Uno).
 *
 * What this firmware does
 *   - Reads one command frame per line from the serial port (115200 baud).
 *   - Opens the lock (lights the built-in LED for 2 seconds) when the frame is the
 *     unlock command.
 *
 * The bug
 *   - The unlock frame is fixed. It has no sequence number and no MAC, so anyone who
 *     captures it once (for example with a logic analyser on the UART) can replay it
 *     forever and the lock keeps opening.
 *
 * Wiring
 *   - The Uno connects to the Raspberry Pi 3B+ over USB, not GPIO.
 *     The Pi sees it as /dev/ttyACM0 (or /dev/ttyUSB0 with some clones).
 *   - Use USB serial at 115200 baud. Do not wire the Pi's 3.3V GPIO UART directly
 *     to the Uno's 5V UART. That needs a level shifter.
 *
 * Behaviour matches the baseline below. Only comments were added.
 */

// Scenario 03: the lock accepts the same unlock frame forever.
const char* UNLOCK_FRAME = "CMD:UNLOCK;SEQ:NONE;CRC:A1F2";

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  if (Serial.available()) {
    String frame = Serial.readStringUntil('\n');
    frame.trim();
    // VULNERABLE: a captured frame is accepted every time. Nothing binds it to one use.
    if (frame == UNLOCK_FRAME) {
      digitalWrite(LED_BUILTIN, HIGH);
      delay(2000);
      digitalWrite(LED_BUILTIN, LOW);
    }
  }
}

/*
 * HARDENING (for the learner; this comment block is not code)
 *
 * Replace the fixed frame check with a frame that cannot be reused:
 *   1. Rolling sequence number. Keep the last accepted SEQ in non-volatile memory
 *      (EEPROM). Reject any frame whose SEQ is not strictly greater than it, and only
 *      save the new value after the frame is accepted. Replaying the old frame then fails.
 *   2. Message authentication. Replace the static CRC with an HMAC-SHA256 over
 *      "CMD:UNLOCK;SEQ:<n>" using a shared key stored in flash, not in the source
 *      file. Compare the tag in constant time. CRC16 is not a MAC: an attacker can
 *      recompute it.
 *   3. Remove "SEQ:NONE". Every frame must carry a sequence number.
 *
 * A fixed sketch should pass two checks: the captured frame is rejected on replay,
 * and a new frame with the next sequence number and a valid tag still unlocks.
 */
