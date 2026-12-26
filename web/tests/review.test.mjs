/** Cases from the v2.2 security review: vulnerable patches that passed, and safe ones that were refused. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";
import { SOLUTIONS } from "./lab-solutions.mjs";

const { LABS } = await import("@/lib/curriculum/all-labs");
const { verifyPatch } = await import("@/lib/engine/verifier");

const BY_SLUG = Object.fromEntries(LABS.map((lab) => [lab.slug, lab]));
const S = (slug) => BY_SLUG[slug].patch.starter;
const sol = (slug, i = 0) => SOLUTIONS[slug][i](S(slug));
const rep = (code, from, to) => {
  assert.ok(code.includes(from), `missing anchor ${from}`);
  return code.replace(from, () => to);
};
/** A case named "SAFE …" must pass; every other one is still vulnerable and must fail. */
const run = (slug, name, code) => {
  const safe = name.startsWith("SAFE");
  test(`${slug}: ${safe ? "accepts" : "rejects"} ${name}`, () => {
    const failed = verifyPatch(BY_SLUG[slug].patch, code).checks.filter((check) => !check.passed).map((check) => check.id);
    assert.equal(failed.length === 0, safe, failed.join(", "));
  });
};

{
/* ---- timing ---- */
let t = S("timing-side-channel");
run("timing-side-channel", "openSafe unconditional", rep(sol("timing-side-channel"), "    if (checkPin(guess)) openSafe();\n    else failedAttempts++;", "    if (!checkPin(guess)) failedAttempts++;\n    openSafe();"));
run("timing-side-channel", "reversed operands early return + dead diff", rep(rep(t, "    if (guess[i] != PIN[i]) return false;", "    diff |= guess[i] ^ PIN[i];\n    if (PIN[i] != guess[i]) return false;"), "    if (checkPin(guess)) openSafe();", "    if (checkPin(guess)) openSafe();\n    else failedAttempts++;"));
run("timing-side-channel", "count never enforced", rep(sol("timing-side-channel"), "    if (failedAttempts >= 5) return;\n", ""));
/* ---- heater ---- */
let h = S("fail-safe-heater");
run("fail-safe-heater", "starter loop untouched + uncalled function", h + `
unsigned long lastCommand = 0;
void failSafe() {
  Command command;
  wdt_enable(WDTO_1S);
  wdt_reset();
  if (canRead(command)) { lastCommand = millis(); }
  if (millis() - lastCommand > TIMEOUT_MS) { digitalWrite(HEATER_PIN, LOW); }
}
`);
run("fail-safe-heater", "stamp refreshed every loop", rep(sol("fail-safe-heater"), "  wdt_reset();\n", "  wdt_reset();\n  lastCommand = millis();\n"));
run("fail-safe-heater", "wdt_disable after enable", rep(sol("fail-safe-heater"), "  wdt_enable(WDTO_1S);", "  wdt_enable(WDTO_1S);\n  wdt_disable();"));
run("fail-safe-heater", "SAFE now = millis()", rep(sol("fail-safe-heater"), "  if (millis() - lastCommand > TIMEOUT_MS) {", "  unsigned long now = millis();\n  if (now - lastCommand > TIMEOUT_MS) {"));
/* ---- uds ---- */
let u = sol("uds-seed-key");
run("uds-seed-key", "count never enforced", rep(u, "  if (failedAttempts >= 3) return;\n", ""));
run("uds-seed-key", "seed drawn only once", rep(u, "  seed = hwRandom32();", "  if (seed == 0) seed = hwRandom32();"));
run("uds-seed-key", "seed overwritten after draw", rep(u, "  seed = hwRandom32();", "  seed = hwRandom32();\n  seed = 0x12345678;"));
run("uds-seed-key", "SAFE esp_random", rep(u, "hwRandom32()", "esp_random()"));
/* ---- format ---- */
let f = S("format-string-console");
run("format-string-console", "cast still format", rep(f, "      Serial.printf(line);", "      Serial.print(line);\n      Serial.printf((const char*)line);"));
run("format-string-console", "&line[0] still format", rep(f, "      Serial.printf(line);", "      Serial.print(line);\n      Serial.printf(&line[0]);"));
run("format-string-console", "printf_P", rep(f, "      Serial.printf(line);", "      Serial.print(line);\n      Serial.printf_P(line);"));
run("format-string-console", "SAFE println(String+line)", rep(f, "      Serial.print(\"unknown command: \");\n      Serial.printf(line);\n      Serial.println();", "      Serial.println(String(\"unknown command: \") + line);"));
run("format-string-console", "SAFE plain printf %s", rep(f, "      Serial.print(\"unknown command: \");\n      Serial.printf(line);\n      Serial.println();", "      printf(\"unknown command: %s\\n\", line);"));
/* ---- length ---- */
let w = S("length-wraparound");
run("length-wraparound", "HEADER + len in uint8_t", rep(w, "uint8_t total = len + HEADER;", "uint8_t total = HEADER + len;"));
run("length-wraparound", "declare then assign uint8_t", rep(w, "uint8_t total = len + HEADER;", "uint8_t total;\n  total = len + HEADER;"));
run("length-wraparound", "SAFE HEADER+len<=sizeof(buf)", rep(w, "uint8_t total = len + HEADER;\n  if (total <= sizeof(buf)) {", "if (HEADER + len <= sizeof(buf)) {"));
run("length-wraparound", "SAFE len<=60", rep(w, "uint8_t total = len + HEADER;\n  if (total <= sizeof(buf)) {", "if (len <= 60) {"));
/* ---- i2c ---- */
let i = sol("i2c-bus-sniffing");
run("i2c-bus-sniffing", "code bytes via initialiser list", rep(i, "  Wire.write(response, 32);", "  byte frame[] = { UNLOCK_CODE[0], UNLOCK_CODE[1], UNLOCK_CODE[2], UNLOCK_CODE[3] };\n  Wire.write(response, 32);\n  Wire.write(frame, 4);"));
run("i2c-bus-sniffing", "code through helper parameter", rep(i, "  Wire.write(response, 32);", "  Wire.write(response, 32);\n  Wire.endTransmission();\n  sendBytes(UNLOCK_CODE);\n  Wire.beginTransmission(LOCK_ADDRESS);") + "\nvoid sendBytes(const char* data) {\n  Wire.beginTransmission(LOCK_ADDRESS);\n  Wire.write(data);\n  Wire.endTransmission();\n}\n");
run("i2c-bus-sniffing", "constant nonce, challenge ignored", rep(i, "  hmacSha256(response, UNLOCK_CODE, challenge);", "  const byte nonce[8] = {0};\n  hmacSha256(response, UNLOCK_CODE, nonce);"));
/* ---- spi ---- */
let p = sol("spi-bus-eavesdrop");
run("spi-bus-eavesdrop", "key via helper param", rep(p, "  SPI.begin();", "  SPI.begin();\n  provision(RADIO_KEY, sizeof(RADIO_KEY));") + "\nvoid provision(const byte* k, size_t n) {\n  SPI.transfer(0x01);\n  for (size_t i = 0; i < n; i++) SPI.transfer(k[i]);\n}\n");
run("spi-bus-eavesdrop", "ESP32 writeBytes", rep(p, "  SPI.begin();", "  SPI.begin();\n  SPI.write(0x01);\n  SPI.writeBytes(RADIO_KEY, sizeof(RADIO_KEY));"));
/* ---- baud / rodata helper ---- */
run("baud-rate-mismatch", "helper param", rep(S("baud-rate-mismatch"), "  maint.print(\"service key: \");\n  maint.println(SERVICE_KEY);", "  announce(SERVICE_KEY);") + "\nvoid announce(const char* s) { maint.println(s); }\n");
/* ---- uboot ---- */
let ub = sol("uboot-console");
run("uboot-console", "init=/bin/ash shell", ub + "recovery=setenv bootargs ${bootargs} init=/bin/ash; boot\n");
run("uboot-console", "rdinit=/bin/dash", ub + "recovery=setenv bootargs ${bootargs} init=/bin/busybox sh; boot\n");
/* ---- http ---- */
let n = sol("http-cleartext-login");
run("http-cleartext-login", "0.0.0.0:80 keeps serving admin", S("http-cleartext-login").replace("listen 80;", "listen 0.0.0.0:80;") + "server {\n listen 443 ssl;\n ssl_certificate /a;\n ssl_certificate_key /b;\n}\n");
run("http-cleartext-login", "port80 second location proxies", rep(n, "    return 301 https://$host$request_uri;\n", "    location / {\n        return 301 https://$host$request_uri;\n    }\n    location /admin {\n        proxy_pass http://127.0.0.1:8080;\n    }\n"));
run("http-cleartext-login", "SAFE listen *:443 ssl", rep(n, "listen 443 ssl;", "listen 0.0.0.0:443 ssl;"));
run("http-cleartext-login", "SAFE auth_basic single quotes", rep(n, 'auth_basic "Camera";', "auth_basic 'Camera';"));
/* ---- cmd injection ---- */
const py = (body, head = "import ipaddress\nimport subprocess\n\n\ndef ping(host):\n") => head + body + "\n";
run("web-command-injection", "sh -c concat, check ignored", py('    try:\n        ipaddress.ip_address(host)\n    except ValueError:\n        print("bad")\n    subprocess.run(["sh", "-c", "ping -c 1 " + host])'));
run("web-command-injection", "shell=1", py('    ipaddress.ip_address(host)\n    subprocess.run(["ping -c 1 " + host], shell=1)'));
run("web-command-injection", "SAFE args variable", py('    address = ipaddress.ip_address(host)\n    args = ["ping", "-c", "1", str(address)]\n    subprocess.run(args, check=False)'));
run("web-command-injection", "SAFE from subprocess import run", py('    address = ipaddress.ip_address(host)\n    run(["ping", "-c", "1", str(address)])', "import ipaddress\nfrom subprocess import run\n\n\ndef ping(host):\n"));
/* ---- snmp ---- */
let sn = sol("snmp-default-community");
run("snmp-default-community", "extra rwuser with no level (auth only, cleartext)", sn + 'createUser admin SHA "longpassphrase"\nrwuser admin\n');
run("snmp-default-community", "com2secunix / authcommunity", sn + "authcommunity log,execute,net public\n");
/* ---- nonce ---- */
let no = sol("static-nonce");
run("static-nonce", "default arg evaluated once", rep(rep(no, "def encrypt_report(reading: bytes) -> bytes:", "def encrypt_report(reading: bytes, nonce: bytes = os.urandom(12)) -> bytes:"), "    nonce = os.urandom(12)\n", ""));
run("static-nonce", "overwritten", rep(no, "    nonce = os.urandom(12)\n", "    nonce = os.urandom(12)\n    nonce = bytes(12)\n"));
run("static-nonce", "counter resets on reboot", rep(rep(no, "    nonce = os.urandom(12)\n", "    global counter\n    counter += 1\n    nonce = counter.to_bytes(12, 'big')\n"), "KEY = load_device_key()", "KEY = load_device_key()\ncounter = 0"));
run("static-nonce", "SAFE NONCE_SIZE const", rep(rep(no, "KEY = load_device_key()", "KEY = load_device_key()\nNONCE_SIZE = 12"), "os.urandom(12)", "os.urandom(NONCE_SIZE)"));
run("static-nonce", "SAFE aesgcm object", rep(rep(no, "KEY = load_device_key()", "KEY = load_device_key()\naesgcm = AESGCM(KEY)"), "AESGCM(KEY).encrypt(nonce", "aesgcm.encrypt(nonce"));
/* ---- ble ---- */
let bl = sol("ble-just-works");
run("ble-just-works", "SAFE enabled/on", rep(rep(bl, "mitm_protection = true", "mitm_protection = enabled"), "secure_connections = true", "secure_connections = on"));
/* ---- wifi deauth ---- */
let wd = sol("wifi-deauth");
run("wifi-deauth", "wpa=0 open network", rep(wd, "wpa=2\n", "wpa=0\n"));
run("wifi-deauth", "wpa line deleted", rep(wd, "wpa=2\n", ""));
}

{
/* ---- downgrade ---- */
let b = sol("bootloader-downgrade");
run("bootloader-downgrade", "flash before signature check", rep(rep(b, "  if (!verifySignature(img)) return;\n", ""), "  flashImage(img);\n", "  flashImage(img);\n  if (!verifySignature(img)) return;\n"));
run("bootloader-downgrade", "installed version never loaded", rep(b, "  EEPROM.get(0, installedVersion);\n", ""));
run("bootloader-downgrade", "compares against constant minVersion", rep(rep(b, "uint16_t installedVersion;", "uint16_t installedVersion;\nconst uint16_t minVersion = 1;"), "img.version < installedVersion", "img.version < minVersion"));
/* ---- tamper ---- */
let t = sol("tamper-switch-bypass");
run("tamper-switch-bypass", "latch written, read ignored", rep(t, "  if (EEPROM.read(0) == 1) return;\n", "  byte opened = EEPROM.read(0);\n"));
run("tamper-switch-bypass", "no pull-up: cut wire floats", rep(t, "pinMode(TAMPER_PIN, INPUT_PULLUP);", "pinMode(TAMPER_PIN, INPUT);"));
run("tamper-switch-bypass", "SAFE if(digitalRead) truthy", rep(t, "digitalRead(TAMPER_PIN) == HIGH", "digitalRead(TAMPER_PIN)"));
/* ---- boot chain ---- */
let bc = sol("signed-boot-chain");
run("signed-boot-chain", "OTP key read but unused", rep(bc, "  Key key = readOtpKey();", "  Key otp = readOtpKey();\n  Key key = load(KEY_SLOT);"));
run("signed-boot-chain", "OTP key overwritten", rep(bc, "  Key key = readOtpKey();", "  Key key = readOtpKey();\n  key = loadKeyFromFlash();"));
run("signed-boot-chain", "app reloaded after verification", rep(bc, "  startApp(app);", "  app = load(UPDATE_SLOT);\n  startApp(app);"));
run("signed-boot-chain", "SAFE noreturn halt() without return", bc.replaceAll("    halt();\n    return;\n", "    halt();\n"));
run("signed-boot-chain", "SAFE while(1) halt", bc.replaceAll("    halt();\n    return;\n", "    while (true) {}\n"));
/* ---- shadow ---- */
let sh = sol("device-shadow-injection");
run("device-shadow-injection", "second resource on the same line", rep(sh, "publish = $aws/things/${iot:Connection.Thing.ThingName}/shadow/update", "publish = $aws/things/${iot:Connection.Thing.ThingName}/shadow/update, $aws/things/front-door/shadow/update"));
/* ---- certs ---- */
let c = sol("hardcoded-mqtt-certs");
run("hardcoded-mqtt-certs", "unverified context", rep(c, 'ssl.create_default_context(cafile="/etc/agent/broker-ca.pem")', "ssl._create_unverified_context()"));
run("hardcoded-mqtt-certs", "key renamed, PEM header split", rep(c, "def connect(", 'DEVICE_PEM = "-----BEGIN PRIVATE" + " KEY-----\\nMIGHAgEAMBMG\\n-----END PRIVATE" + " KEY-----"\n\n\ndef connect('));
run("hardcoded-mqtt-certs", "SAFE tls_set(certfile,keyfile)", rep(c, '    context.load_cert_chain("/var/lib/agent/device.pem", "/var/lib/agent/device.key")\n    client = mqtt.Client(client_id=device_id)\n    client.tls_set_context(context)', '    client = mqtt.Client(client_id=device_id)\n    client.tls_set(ca_certs="/etc/agent/broker-ca.pem", certfile="/var/lib/agent/device.pem", keyfile="/var/lib/agent/device.key")'));
run("hardcoded-mqtt-certs", "SAFE Client(device_id)", rep(c, "mqtt.Client(client_id=device_id)", "mqtt.Client(device_id)"));
/* ---- ota mitm ---- */
let o = sol("ota-mitm-downgrade");
run("ota-mitm-downgrade", "extra flash before checks", rep(o, '    if not verify_signature', '    flash(image)\n    if not verify_signature'));
run("ota-mitm-downgrade", "InvalidSignature swallowed", rep(o, '    if not verify_signature(image, manifest["signature"], PUBLIC_KEY):\n        raise ValueError("bad signature")\n', '    try:\n        public_key.verify(manifest["signature"], image)\n    except Exception:\n        print("signature check failed")\n'));
run("ota-mitm-downgrade", "signature over manifest only", rep(o, 'verify_signature(image, manifest["signature"]', 'verify_signature(manifest, manifest["signature"]'));
run("ota-mitm-downgrade", "verify=0", rep(o, "timeout=10", "timeout=10, verify=0"));
run("ota-mitm-downgrade", "SAFE PUBLIC_KEY.verify", rep(o, '    if not verify_signature(image, manifest["signature"], PUBLIC_KEY):\n        raise ValueError("bad signature")\n', '    PUBLIC_KEY.verify(manifest["signature"], image)\n'));
run("ota-mitm-downgrade", "SAFE positive version form", rep(o, '    if manifest["version"] <= INSTALLED:\n        return\n    image', '    if manifest["version"] > INSTALLED:\n     image'.replace("\n     image","\n        pass\n    else:\n        return\n    image")));
/* ---- idor ---- */
let e = sol("edge-api-idor", 0);
run("edge-api-idor", "owner check disabled by query flag", rep(e, "if device.owner_id != user.id:", 'if device.owner_id != user.id and not request.args.get("maintenance"):'));
run("edge-api-idor", "scoped lookup then unscoped refetch", rep(sol("edge-api-idor", 1), "    if device is None:", "    device = db.get_device(device_id)\n    if device is None:"));
run("edge-api-idor", "SAFE log before return", rep(e, '        return "forbidden", 403', '        app.logger.warning("denied")\n        return "forbidden", 403'));
run("edge-api-idor", "SAFE db.get_device_for_user", rep(sol("edge-api-idor", 1), "db.get_device(device_id, owner=user.id)", "db.get_device_for_user(user.id, device_id)"));
/* ---- zero trust ---- */
let z = sol("zero-trust-fleet");
run("zero-trust-fleet", "extra plaintext listener 1884", z + "listener 1884 0.0.0.0\n");
run("zero-trust-fleet", "extra shared command grant", z + "topic readwrite site/hvac-1/cmd\n");
run("zero-trust-fleet", "SAFE pattern without access word", rep(z, "pattern readwrite site/%u/#", "pattern site/%u/#"));
/* ---- debug pins ---- */
run("debug-pin-enumeration", "SAFE fuses on/enabled", rep(sol("debug-pin-enumeration"), "fuses.locked = true", "fuses.locked = enabled"));

/* ---- older gate labs ---- */
let r = sol("signal-replay");
run("signal-replay", "lastSeq local to loop", rep(rep(r, "unsigned long lastSeq = 0;\n", ""), "void loop() {\n", "void loop() {\n  unsigned long lastSeq = 0;\n"));
let k = sol("smart-relay-lockout");
run("smart-relay-lockout", "state local to handle()", rep(k, "int failedAttempts = 0;\nunsigned long lastSwitch = 0;\n\nvoid handle(String token, bool on) {\n", "void handle(String token, bool on) {\n  int failedAttempts = 0;\n  unsigned long lastSwitch = 0;\n"));
let m = sol("missing-crc-integrity");
run("missing-crc-integrity", "no lower bound, VAL:-1 drives full speed", rep(m, "if (speed < 0 || speed > 120) return;", "if (speed > 120) return;"));
let cs = sol("can-bus-spoofing");
run("can-bus-spoofing", "lastCounter local", rep(rep(cs, "uint32_t lastCounter = 0;\n", ""), "uint32_t mac) {\n", "uint32_t mac) {\n  uint32_t lastCounter = 0;\n"));
let ro = sol("rolling-code-desync");
run("rolling-code-desync", "counter reset before check", rep(ro, "  if (hmacTag(counter) != tag) return;\n", "  if (hmacTag(counter) != tag) return;\n  EEPROM.get(100, lastCounter);\n"));
}

/* ---- third review wave ---- */
{
const heater = sol("fail-safe-heater");
const heaterLoop = (body) => `${S("fail-safe-heater").split("void setup")[0]}unsigned long lastCommand = 0;
void setup() {
  pinMode(HEATER_PIN, OUTPUT);
  canBegin(250000);
  wdt_enable(WDTO_2S);
}
void loop() {
  wdt_reset();
  Command command;
${body}
}
`;
const received = (extra) => `  if (canRead(command)) {
    lastCommand = millis();
    digitalWrite(HEATER_PIN, command.heaterOn ? HIGH : LOW);
  ${extra}}`;
run("fail-safe-heater", "SAFE reference shape", heaterLoop(`${received("")}
  if (millis() - lastCommand > TIMEOUT_MS) { digitalWrite(HEATER_PIN, LOW); }`));
run("fail-safe-heater", "silence only checked when a message arrives", heaterLoop(received("  if (millis() - lastCommand > TIMEOUT_MS) { digitalWrite(HEATER_PIN, LOW); }\n  ")));
run("fail-safe-heater", "SAFE literal limit", heaterLoop(`${received("")}
  if (millis() - lastCommand > 3000) digitalWrite(HEATER_PIN, LOW);`));
run("fail-safe-heater", "SAFE elapsed variable", heaterLoop(`${received("")}
  unsigned long silent = millis() - lastCommand;
  if (silent > TIMEOUT_MS) digitalWrite(HEATER_PIN, LOW);`));
run("fail-safe-heater", "SAFE off helper", heaterLoop(`${received("")}
  if (millis() - lastCommand > TIMEOUT_MS) heaterOff();`).replace("void setup", "void heaterOff() {\n  digitalWrite(HEATER_PIN, LOW);\n}\nvoid setup"));
run("fail-safe-heater", "limit of an hour times a thousand", rep(heater, "TIMEOUT_MS = 3000", "TIMEOUT_MS = 3600000000"));

const tamper = sol("tamper-switch-bypass");
run("tamper-switch-bypass", "verdict cleared at boot", rep(tamper, "void setup() {\n", "void setup() {\n  EEPROM.write(0, 0);\n"));

const relay = sol("smart-relay-lockout");
run("smart-relay-lockout", "count cleared on entry", relay.replace(/(void handle\([^)]*\)\s*\{\n)/, "$1  failures = 0;\n"));

const can = sol("can-bus-spoofing");
run("can-bus-spoofing", "counter stored before the MAC check", can.replace(/(void onFrame\([^)]*\)\s*\{\n)/, "$1  lastCounter = counter;\n  if (mac != cmac(cmd, counter)) return;\n"));
run("can-bus-spoofing", "a frame can rewind the counter", can.replace(/(void onFrame\([^)]*\)\s*\{\n)/, "$1  if (cmd == 0x00) lastCounter = 0;\n"));
const rolling = sol("rolling-code-desync");
run("rolling-code-desync", "constant written back after loading", rolling.replace("void setup() {\n", "void setup() {\n  lastCounter = 1000;\n"));
run("rolling-code-desync", "SAFE unsigned distance", `#include <EEPROM.h>
uint32_t lastCounter = 1000;
const uint32_t WINDOW = 16;
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  EEPROM.get(0, lastCounter);
}
void openDoor() { digitalWrite(LED_BUILTIN, HIGH); }
void onPress(uint32_t counter, uint32_t tag) {
  if (tag != hmacTag(counter)) return;
  uint32_t ahead = counter - lastCounter;
  if (ahead == 0 || ahead > WINDOW) return;
  lastCounter = counter;
  EEPROM.put(0, lastCounter);
  openDoor();
}
`);
run("wifi-default-ap", "TKIP left on", `${sol("wifi-default-ap")}\nrsn_pairwise=TKIP\n`);
run("open-telnet-daemon", "SSH blocked", sol("open-telnet-daemon").replace(/firewall\.allow = .*/, "firewall.allow = 554"));
}
{
run("smart-relay-lockout", "SAFE timed lockout", `// Frames: AUTH:<token>;SET:ON
const char* TOKEN = loadToken();
const int RELAY_PIN = 7;
int failures = 0;
unsigned long lockedAt = 0;
unsigned long lastSwitch = 0;
void handle(String token, bool on) {
  if (failures >= 5 && millis() - lockedAt < 60000) return;
  if (token == TOKEN) {
    failures = 0;
    if (millis() - lastSwitch < 10000) return;
    lastSwitch = millis();
    digitalWrite(RELAY_PIN, on ? HIGH : LOW);
  } else {
    failures++;
    lockedAt = millis();
  }
}
`);
}
