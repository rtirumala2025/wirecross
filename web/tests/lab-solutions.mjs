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
      [`  // ignores an immediate repeat
  if (counter == lastCounter) return;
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
  "i2c-bus-sniffing": [
    edit(
      [r`void sendUnlock() {
  Wire.beginTransmission(LOCK_ADDRESS);
  Wire.write(UNLOCK_CODE);
  Wire.endTransmission();
}`, r`void sendUnlock() {
  byte challenge[8];
  Wire.requestFrom(LOCK_ADDRESS, (byte)8);
  Wire.readBytes(challenge, 8);
  byte response[32];
  hmacSha256(response, UNLOCK_CODE, challenge);
  Wire.beginTransmission(LOCK_ADDRESS);
  Wire.write(response, 32);
  Wire.endTransmission();
}`],
    ),
  ],
  "spi-bus-eavesdrop": [
    edit([r`  SPI.transfer(CMD_LOAD_KEY);
  SPI.transfer(RADIO_KEY, sizeof(RADIO_KEY));
`, ""]),
  ],
  "uboot-console": [
    edit(["bootdelay=3", "bootdelay=-2"], ["recovery=setenv bootargs \${bootargs} init=/bin/sh; boot\n", ""]),
  ],
  "http-cleartext-login": [
    whole(`server {
    listen 80;
    server_name camera.local;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name camera.local;
    ssl_certificate /etc/nginx/tls/camera.crt;
    ssl_certificate_key /etc/nginx/tls/camera.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    location /admin {
        auth_basic "Camera";
        auth_basic_user_file /etc/nginx/htpasswd;
        proxy_pass http://127.0.0.1:8080;
    }
}
`),
  ],
  "web-command-injection": [
    whole(r`import ipaddress
import subprocess


def ping(host):
    """Called with the text from the diagnostics form."""
    address = ipaddress.ip_address(host)
    subprocess.run(["ping", "-c", "1", str(address)], check=False)
`),
  ],
  "snmp-default-community": [
    edit([r`rocommunity public
rwcommunity private
`, `createUser monitor SHA-256 "use-a-long-random-phrase" AES "another-long-random-phrase"
rouser monitor priv
`]),
  ],
  "timing-side-channel": [
    edit(
      [r`bool checkPin(const char* guess) {
  for (int i = 0; i < 4; i++) {
    if (guess[i] != PIN[i]) return false;
    delay(1);   // debounce the relay driver
  }
  return true;
}`, r`int failedAttempts = 0;

bool checkPin(const char* guess) {
  uint8_t difference = 0;
  for (int i = 0; i < 4; i++) {
    difference |= guess[i] ^ PIN[i];
    delay(1);
  }
  return difference == 0;
}`],
      [r`    if (checkPin(guess)) openSafe();`, r`    if (failedAttempts >= 5) return;
    if (checkPin(guess)) openSafe();
    else failedAttempts++;`],
    ),
  ],
  "static-nonce": [
    edit(
      [r`NONCE = bytes(12)
`, ""],
      [r`    return AESGCM(KEY).encrypt(NONCE, reading, None)`, r`    nonce = os.urandom(12)
    return nonce + AESGCM(KEY).encrypt(nonce, reading, None)`],
    ),
  ],
  "format-string-console": [
    edit([r`Serial.printf(line);`, r`Serial.print(line);`]),
    edit([r`Serial.printf(line);`, r`Serial.printf("%s", line);`]),
  ],
  "length-wraparound": [
    edit([r`  uint8_t total = len + HEADER;
  if (total <= sizeof(buf)) {`, r`  if (len <= sizeof(buf) - HEADER) {`]),
    edit([r`uint8_t total = len + HEADER;`, r`uint16_t total = len + HEADER;`]),
  ],
  "ble-just-works": [
    edit(
      ["NoInputNoOutput", "KeyboardDisplay"],
      ["mitm_protection = false", "mitm_protection = true"],
      ["secure_connections = false", "secure_connections = true"],
      ["unlock.permission = encrypted", "unlock.permission = authenticated"],
    ),
  ],
  "wifi-deauth": [
    edit(["wpa_key_mgmt=WPA-PSK", "wpa_key_mgmt=SAE"], ["ieee80211w=0", "ieee80211w=2"]),
  ],
  "uds-seed-key": [
    edit(
      [r`uint32_t seed = 0x12345678;
`, r`uint32_t seed;
int failedAttempts = 0;
`],
      [r`  sendSeed(seed);`, r`  seed = hwRandom32();
  sendSeed(seed);`],
      [r`  if (key == (seed ^ 0x5A5A5A5A)) {
    unlockEcu();`, r`  if (failedAttempts >= 3) return;
  if (key == cmac32(DEVICE_KEY, seed)) {
    unlockEcu();`],
      [r`    sendNegative(0x35);`, r`    failedAttempts++;
    sendNegative(0x35);`],
    ),
  ],
  "fail-safe-heater": [
    edit(
      [r`  canBegin(250000);
}`, r`  canBegin(250000);
  wdt_enable(WDTO_1S);
}

unsigned long lastCommand = 0;`],
      [r`  Command command;
  if (canRead(command)) {
    digitalWrite(HEATER_PIN, command.heaterOn ? HIGH : LOW);
  }`, r`  wdt_reset();
  Command command;
  if (canRead(command)) {
    lastCommand = millis();
    digitalWrite(HEATER_PIN, command.heaterOn ? HIGH : LOW);
  }
  if (millis() - lastCommand > TIMEOUT_MS) {
    digitalWrite(HEATER_PIN, LOW);
  }`],
    ),
  ],
  "debug-pin-enumeration": [
    edit(
      ["debug.jtag = enabled", "debug.jtag = disabled"],
      ["debug.swd = enabled", "debug.swd = disabled"],
      ["debug.uart_shell = enabled", "debug.uart_shell = disabled"],
      ["fuses.locked = false", "fuses.locked = true"],
    ),
  ],
  "bootloader-downgrade": [
    edit([r`  if (!verifySignature(img)) return;
`, r`  if (!verifySignature(img)) return;
  if (img.version < installedVersion) return;
`]),
    edit([r`  flashImage(img);
  EEPROM.put(0, img.version);`, r`  if (img.version >= installedVersion) {
    flashImage(img);
    EEPROM.put(0, img.version);
  }`]),
  ],
  "flash-dump-secrets": [
    whole(`CONFIG_SECURE_FLASH_ENC_ENABLED=y
CONFIG_SECURE_FLASH_ENCRYPTION_MODE_RELEASE=y
CONFIG_NVS_ENCRYPTION=y
CONFIG_SECURE_DISABLE_ROM_DL_MODE=y
`),
  ],
  "tamper-switch-bypass": [
    edit(
      [r`void loop() {
  // The old switch pulled this LOW when the lid opened.
  if (digitalRead(TAMPER_PIN) == LOW) {
    wipeKeys();
    return;
  }
  serveRequests();
}`, r`void loop() {
  if (EEPROM.read(0) == 1) return;
  if (digitalRead(TAMPER_PIN) == HIGH) {
    EEPROM.write(0, 1);
    wipeKeys();
    return;
  }
  serveRequests();
}`],
    ),
  ],
  "signed-boot-chain": [
    whole(r`void boot() {
  Key key = readOtpKey();
  Image kernel = load(KERNEL_SLOT);
  if (verifyImage(kernel, key) != VERIFIED) {
    halt();
    return;
  }
  bootKernel(kernel);

  Image app = load(APP_SLOT);
  if (verifyImage(app, key) != VERIFIED) {
    halt();
    return;
  }
  startApp(app);
}
`),
  ],
  "device-shadow-injection": [
    whole(`connect = client/\${iot:Connection.Thing.ThingName}
publish = $aws/things/\${iot:Connection.Thing.ThingName}/shadow/update
subscribe = $aws/things/\${iot:Connection.Thing.ThingName}/shadow/update/delta
`),
  ],
  "hardcoded-mqtt-certs": [
    edit(
      [r`FLEET_KEY = """-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49
-----END PRIVATE KEY-----"""


`, ""],
      [r`    load_key_from_string(context, FLEET_KEY)
    client = mqtt.Client(client_id="sensor")`, r`    context.load_cert_chain("/var/lib/agent/device.pem", "/var/lib/agent/device.key")
    client = mqtt.Client(client_id=device_id)`],
    ),
  ],
  "ota-mitm-downgrade": [
    edit([r`    manifest = requests.get(BASE + "/manifest.json", verify=False).json()
    image = requests.get(manifest["url"], verify=False).content
    flash(image)`, r`    manifest = requests.get(BASE + "/manifest.json", timeout=10).json()
    if manifest["version"] <= INSTALLED:
        return
    image = requests.get(manifest["url"], timeout=60).content
    if not verify_signature(image, manifest["signature"], PUBLIC_KEY):
        raise ValueError("bad signature")
    flash(image)`]),
  ],
  "edge-api-idor": [
    edit([r`    device.unlock()`, r`    if device.owner_id != user.id:
        return "forbidden", 403

    device.unlock()`]),
    edit([r`db.get_device(device_id)`, r`db.get_device(device_id, owner=user.id)`]),
  ],
  "zero-trust-fleet": [
    whole(`listener 8883
cafile /etc/gateway/ca.pem
certfile /etc/gateway/server.pem
keyfile /etc/gateway/server.key
crlfile /etc/gateway/revoked.pem
allow_anonymous false
require_certificate true
use_identity_as_username true
pattern readwrite site/%u/#
commands.require_signature = true
`),
  ],
};
