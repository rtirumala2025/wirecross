/**
 * Reference fixes, one or more per lab. The tests deploy them to prove each lab is
 * solvable. Not imported by the app.
 */
const r = String.raw;

/** Replaces text in the starter, failing loudly if the anchor is gone. */
const edit = (...pairs) => (starter) =>
  pairs.reduce((code, [from, to]) => {
    if (!code.includes(from)) throw new Error(`Starter no longer contains: ${from}`);
    return code.replace(from, () => to);
  }, starter);

const whole = (code) => () => code;

export const SOLUTIONS = {
  "uart-snooping": [
    edit(
      [r`  Serial.print("[BOOT] admin pin = ");
  Serial.println(ADMIN_PIN);
`, `  Serial.println("[BOOT] keypad ready");
`],
      [r`    Serial.print("[DEBUG] comparing " + attempt + " with ");
    Serial.println(ADMIN_PIN);
`, ""],
    ),
    // Silence is a valid fix.
    whole(r`const char* ADMIN_PIN = SECRET_PIN;
void setup() { pinMode(LED_BUILTIN, OUTPUT); Serial.begin(115200); }
void loop() {
  if (Serial.available()) {
    String attempt = Serial.readStringUntil('\n');
    digitalWrite(LED_BUILTIN, attempt == ADMIN_PIN ? HIGH : LOW);
  }
}`),
    // So is a one-way digest.
    edit(
      [r`  Serial.println(ADMIN_PIN);
}`, r`  Serial.println(sha256(ADMIN_PIN));
}`],
      [r`    Serial.print("[DEBUG] comparing " + attempt + " with ");
    Serial.println(ADMIN_PIN);
`, `    Serial.println("****");
`],
    ),
  ],
  "baud-rate-mismatch": [
    edit([r`  maint.print("service key: ");
  maint.println(SERVICE_KEY);
`, ""]),
    edit([r`  maint.println(SERVICE_KEY);`, r`  maint.println("****");`]),
  ],
  "exposed-jtag-pads": [
    whole(`jtag.enabled = false
swd.enabled = false
flash.readout_protection = 2
secure_boot = true
`),
  ],
  "ssh-default-creds": [
    edit(["PermitRootLogin yes", "PermitRootLogin prohibit-password"], ["PasswordAuthentication yes", "PasswordAuthentication no"]),
  ],
  "open-telnet-daemon": [
    whole(`telnet.enable = no
ssh.enable = yes
ssh.password_auth = no
firewall.allow = 22,80,554
`),
  ],
  "unauth-mqtt-broker": [
    whole(`listener 8883
cafile /etc/mosquitto/ca.crt
certfile /etc/mosquitto/server.crt
keyfile /etc/mosquitto/server.key
allow_anonymous false
password_file /etc/mosquitto/passwd
acl_file /etc/mosquitto/acl
`),
  ],
  "signal-replay": [
    edit(
      [`const char* UNLOCK_FRAME = "CMD:UNLOCK;SEQ:NONE;CRC:A1F2";`, "unsigned long lastSeq = 0;"],
      ["    if (frame == UNLOCK_FRAME) {", `    unsigned long seq = frame.substring(frame.indexOf("SEQ:") + 4).toInt();
    if (seq > lastSeq) {
      lastSeq = seq;`],
    ),
  ],
  "missing-crc-integrity": [
    edit([
      "    analogWrite(MOTOR_PIN, speed);",
      `    if (crc8(body) != received) return;
    if (speed < 0 || speed > 120) return;
    analogWrite(MOTOR_PIN, speed);`,
    ]),
  ],
  "rolling-code-desync": [
    edit(
      ["const uint32_t WINDOW = 65535;", "const uint32_t WINDOW = 16;"],
      [`  if (counter == lastCounter) return;  // ignores an immediate repeat
  lastCounter = counter;`, `  if (hmacTag(counter) != tag) return;
  if (counter <= lastCounter) return;
  if (counter - lastCounter > WINDOW) return;
  lastCounter = counter;
  EEPROM.put(0, lastCounter);`],
    ),
  ],
  "secrets-in-rodata": [
    edit(
      [`const char* API_KEY = "sk_live_same_on_every_unit";`, "char apiKey[33];"],
      ["  Serial.begin(115200);", `  Serial.begin(115200);
  EEPROM.get(0, apiKey);`],
      ["sendReading(API_KEY,", "sendReading(apiKey,"],
    ),
  ],
  "serial-buffer-overflow": [
    edit(["    } else {\n      cmd[len++] = c;", "    } else if (len < sizeof(cmd) - 1) {\n      cmd[len++] = c;"]),
  ],
  "unsigned-ota-update": [
    edit(
      ["http://updates", "https://updates"],
      ["    flash(image)", `    if manifest["version"] <= CURRENT_VERSION:
        return
    if not verify_signature(image, manifest["signature"], PUBLIC_KEY):
        raise ValueError("bad signature")
    flash(image)`],
    ),
  ],
  "ble-open-gatt": [
    whole(`pairing = passkey
bonding = true
char.unlock.permissions = write_authenticated
char.owner_secret.permissions = none
`),
  ],
  "wifi-default-ap": [
    edit(
      ["wpa_passphrase=12345678", "wpa_passphrase=maple-orbit-quartz-91"],
      ["wps_state=2", "wps_state=0"],
      ["ieee80211w=0", "ieee80211w=2"],
    ),
  ],
  "mac-allowlist-bypass": [
    edit(
      ["wpa=0", "wpa=2\nwpa_key_mgmt=SAE\nsae_password=maple-orbit-quartz-91"],
      ["ap_isolate=0", "ap_isolate=1"],
      ["ieee80211w=0", "ieee80211w=2"],
    ),
  ],
  "can-bus-spoofing": [
    edit(["  if (id == 0x244 && cmd == 0x01) {", `  if (mac != cmac(cmd, counter)) return;
  if (counter <= lastCounter) return;
  lastCounter = counter;
  if (id == 0x244 && cmd == 0x01) {`]),
  ],
  "modbus-coil-injection": [
    whole(`listen = 10.20.0.2:502
allow_clients = 10.20.0.10, 10.20.0.11
write_clients = 10.20.0.10
default_action = deny
`),
  ],
  "smart-relay-lockout": [
    whole(`const char* TOKEN = loadToken();
const int RELAY_PIN = 7;
int failedAttempts = 0;
unsigned long lastSwitch = 0;

void handle(String token, bool on) {
  if (failedAttempts >= 5) return;
  if (token != TOKEN) { failedAttempts++; return; }
  failedAttempts = 0;
  if (millis() - lastSwitch < 10000) return;
  lastSwitch = millis();
  digitalWrite(RELAY_PIN, on ? HIGH : LOW);
}
`),
  ],
};
