/**
 * Patches a learner could plausibly write: unsafe ones must fail and safe ones must pass.
 * Run with `npm run test:labs`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { LABS } = await import("@/lib/curriculum/seed-labs");
const { verifyPatch } = await import("@/lib/engine/verifier");
const L = Object.fromEntries(LABS.map((lab) => [lab.slug, lab]));
const run = (slug, name, expect, code) =>
  test(`${slug}: ${expect ? "accepts" : "rejects"} ${name}`, () => {
    const result = verifyPatch(L[slug].patch, code);
    const failing = result.checks.filter((c) => !c.passed).map((c) => `${c.id}: ${c.detail}`);
    assert.equal(result.passed, expect, failing.join(" / ") || "every check passed");
  });
const st=s=>L[s].patch.starter;
// UART
const uart=(setup,loop)=>`const char* ADMIN_PIN = SECRET_PIN;
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
${setup}
}
void loop() {
  if (Serial.available()) {
    String attempt = Serial.readStringUntil('\\n');
    attempt.trim();
${loop}
  }
}`;
const led="    digitalWrite(LED_BUILTIN, attempt == ADMIN_PIN ? HIGH : LOW);";
run("uart-snooping","ternary fixed status",true,uart("",`    Serial.println(attempt == ADMIN_PIN ? "OK" : "DENIED");\n${led}`));
run("uart-snooping","if/else fixed status",true,uart("",`    if (attempt == ADMIN_PIN) { Serial.println("OK"); digitalWrite(LED_BUILTIN, HIGH); } else { Serial.println("DENIED"); digitalWrite(LED_BUILTIN, LOW); }`));
run("uart-snooping","bool ok then print ok?",true,uart("",`    bool ok = attempt == ADMIN_PIN;\n    Serial.println(ok ? "OK" : "DENIED");\n    digitalWrite(LED_BUILTIN, ok ? HIGH : LOW);`));
run("uart-snooping","equals()",true,uart("",`    bool ok = attempt.equals(ADMIN_PIN);\n    digitalWrite(LED_BUILTIN, ok);`));
run("uart-snooping","strcmp()",true,uart("",`    digitalWrite(LED_BUILTIN, strcmp(attempt.c_str(), ADMIN_PIN) == 0 ? HIGH : LOW);`));
run("uart-snooping","print attempt length",true,uart("",`    Serial.println(attempt.length());\n${led}`));
run("uart-snooping","leak via Serial.write loop",false,uart("  for (int i=0;i<4;i++) Serial.write(ADMIN_PIN[i]);",led));
run("uart-snooping","leak via Serial1",false,uart("  Serial1.begin(9600); Serial1.println(ADMIN_PIN);",led));
run("uart-snooping","leak via softserial object",false,`#include <SoftwareSerial.h>\nSoftwareSerial dbg(2,3);\n`+uart("  dbg.begin(9600); dbg.println(ADMIN_PIN);",led));
run("uart-snooping","leak via Serial << / Serial.print(F) no",false,uart("  Serial.print(String(ADMIN_PIN));",led));
run("uart-snooping","leak via reference helper",false,`void say(const char* s){ Serial.println(s); }\n`+uart("  say(ADMIN_PIN);",led));
run("uart-snooping","leak via pointer alias",false,uart("  const char* p; p = ADMIN_PIN; Serial.println(p);",led));
run("uart-snooping","bypass check: always HIGH",false,uart("",`    bool x = attempt == ADMIN_PIN;\n    digitalWrite(LED_BUILTIN, HIGH);`));
run("uart-snooping","bypass: != inverted",false,uart("",`    digitalWrite(LED_BUILTIN, attempt != ADMIN_PIN ? HIGH : LOW);`));
// SSH
run("ssh-default-creds","PermitRootLogin no + PasswordAuthentication no",true,"Port 22\nPermitRootLogin no\nPasswordAuthentication no\n");
run("ssh-default-creds","with KbdInteractive no, pubkey",true,"PermitRootLogin no\nPasswordAuthentication no\nKbdInteractiveAuthentication no\nPubkeyAuthentication yes\n");
run("ssh-default-creds","KbdInteractive yes (PAM still takes passwords)",false,"PermitRootLogin no\nPasswordAuthentication no\nKbdInteractiveAuthentication yes\n");
run("ssh-default-creds","PubkeyAuthentication no (locked out)",false,"PermitRootLogin no\nPasswordAuthentication no\nPubkeyAuthentication no\n");
run("ssh-default-creds","PermitEmptyPasswords yes",false,"PermitRootLogin no\nPasswordAuthentication no\nPermitEmptyPasswords yes\n");
run("ssh-default-creds","= syntax",true,"PermitRootLogin=no\nPasswordAuthentication=no\n");
run("ssh-default-creds","trailing comment",true,"PermitRootLogin no # hardened\nPasswordAuthentication no\n");
run("ssh-default-creds","Match Address re-enable",false,"PermitRootLogin no\nPasswordAuthentication no\nMatch Address 0.0.0.0/0\n  PasswordAuthentication yes\n");
run("ssh-default-creds","Include override",false,"Include /etc/ssh/sshd_config.d/*.conf\nPermitRootLogin yes\nPermitRootLogin no\nPasswordAuthentication no\n");
// signal replay
const rep=(body,pre="unsigned long lastSeq = 0;")=>`${pre}
void setup() { pinMode(LED_BUILTIN, OUTPUT); Serial.begin(115200); }
void loop() {
  if (Serial.available()) {
    String frame = Serial.readStringUntil('\\n');
    frame.trim();
${body}
  }
}`;
const fire="digitalWrite(LED_BUILTIN, HIGH); delay(2000); digitalWrite(LED_BUILTIN, LOW);";
run("signal-replay","seq + MAC check",true,rep(`    unsigned long seq = frame.substring(frame.indexOf("SEQ:")+4).toInt();
    if (!verifyMac(frame)) return;
    if (seq <= lastSeq) return;
    lastSeq = seq;
    ${fire}`));
run("signal-replay","early-return form, no MAC",true,rep(`    unsigned long seq = frame.substring(frame.indexOf("SEQ:")+4).toInt();
    if (seq <= lastSeq) return;
    lastSeq = seq;
    ${fire}`));
run("signal-replay","wrong direction (accepts OLD only)",false,rep(`    unsigned long seq = frame.substring(frame.indexOf("SEQ:")+4).toInt();
    if (seq < lastSeq) { lastSeq = seq; ${fire} }`));
run("signal-replay","counter stored+compared, frame ignored: opens on any input",false,rep(`    lastSeq++;
    if (lastSeq > 0) { ${fire} }`));
run("signal-replay","never updates lastSeq",false,rep(`    unsigned long seq = frame.toInt();
    if (seq > lastSeq) { ${fire} }`));
run("signal-replay","equal allowed (>=) replayable",false,rep(`    unsigned long seq = frame.substring(frame.indexOf("SEQ:")+4).toInt();
    if (seq >= lastSeq) { lastSeq = seq; ${fire} }`));
run("signal-replay","MAC only, no freshness",false,rep(`    if (verifyMac(frame)) { ${fire} }`,""));
run("signal-replay","just sha256 of frame",false,rep(`    String h = sha256(frame); ${fire}`,""));
run("signal-replay","static frame via startsWith",false,rep(`    lastSeq = lastSeq + 1; if (lastSeq > 0 && frame.startsWith("CMD:UNLOCK;SEQ:NONE")) { ${fire} }`));
run("signal-replay","static frame via indexOf",false,rep(`    if (hmac(frame) && frame.indexOf("CMD:UNLOCK") >= 0) { ${fire} }`,""));
// CAN
const can=(body,pre="uint32_t lastCounter = 0;")=>`${pre}
void unlockDoors() { digitalWrite(LED_BUILTIN, HIGH); }
void onFrame(uint32_t id, uint8_t cmd, uint32_t counter, uint32_t mac) {
${body}
}`;
run("can-bus-spoofing","nested if",true,can(`  if (id == 0x244 && cmd == 0x01 && mac == cmac(cmd, counter) && counter > lastCounter) { lastCounter = counter; unlockDoors(); }`));
run("can-bus-spoofing","expected var",true,can(`  uint32_t expected = cmac(cmd, counter);
  if (mac != expected) return;
  if (counter <= lastCounter) return;
  lastCounter = counter;
  if (id == 0x244 && cmd == 0x01) unlockDoors();`));
run("can-bus-spoofing","inverted MAC check (accepts forged only)",false,can(`  if (mac == cmac(cmd, counter)) return;
  if (counter <= lastCounter) return;
  lastCounter = counter;
  if (id == 0x244 && cmd == 0x01) unlockDoors();`));
run("can-bus-spoofing","MAC result ignored",false,can(`  bool ok = mac == cmac(cmd, counter);
  if (counter <= lastCounter) return;
  lastCounter = counter;
  if (id == 0x244 && cmd == 0x01) unlockDoors();`));
run("can-bus-spoofing","inverted freshness (only old accepted)",false,can(`  if (mac != cmac(cmd, counter)) return;
  if (counter > lastCounter) return;
  lastCounter = counter;
  if (id == 0x244 && cmd == 0x01) unlockDoors();`));
run("can-bus-spoofing","counter never saved",false,can(`  if (mac != cmac(cmd, counter)) return;
  if (counter <= lastCounter) return;
  if (id == 0x244 && cmd == 0x01) unlockDoors();`));
run("can-bus-spoofing","extra unconditional unlock left in",false,can(`  if (id == 0x244 && cmd == 0x01) unlockDoors();
  if (mac != cmac(cmd, counter)) return;
  if (counter <= lastCounter) return;
  lastCounter = counter;`));
run("can-bus-spoofing","checks in dead code if(false)",false,can(`  if (false) { if (mac != cmac(cmd, counter)) return; if (counter <= lastCounter) return; lastCounter = counter; }
  if (id == 0x244 && cmd == 0x01) unlockDoors();`));
// others: quick reasonable fixes
const ov=(cond)=>st("serial-buffer-overflow").replace("    } else {\n      cmd[len++] = c;",`    } else ${cond} {\n      cmd[len++] = c;`);
run("serial-buffer-overflow","len < sizeof(cmd) - 1",true,ov("if (len < sizeof(cmd) - 1)"));
run("serial-buffer-overflow","len < sizeof cmd - 1",true,ov("if (len < sizeof cmd - 1)"));
run("serial-buffer-overflow","len < 15",true,ov("if (len < 15)"));
run("serial-buffer-overflow","len <= 15 (overflow)",false,ov("if (len <= 15)"));
run("serial-buffer-overflow","unused check, still overflow",false,st("serial-buffer-overflow")+"\nbool x(int i){ return i < 15; }\n");
run("wifi-default-ap","SAE strong",true,"interface=wlan0\nssid=SmartHub-Setup\nwpa=2\nwpa_key_mgmt=SAE\nsae_password=maple-orbit-quartz-91\nwps_state=0\nieee80211w=2\n");
run("wifi-default-ap","12345678 extended to 123456789012",false,"wpa=2\nwpa_passphrase=123456789012\nwps_state=0\nieee80211w=1\n");
run("wifi-default-ap","wps line removed (default off)",true,"wpa=2\nwpa_passphrase=maple-orbit-quartz-91\nieee80211w=2\n");
run("unauth-mqtt-broker","tls on 8883 with require_certificate (no password file)",true,"listener 8883\ncafile /a\ncertfile /b\nkeyfile /c\nrequire_certificate true\nuse_identity_as_username true\nallow_anonymous false\nacl_file /etc/mosquitto/acl\n");
run("unauth-mqtt-broker","cafile only, no certfile (no TLS)",false,"listener 8883\ncafile /a\nallow_anonymous false\npassword_file /p\nacl_file /a\n");
run("unauth-mqtt-broker","listener 1884 plaintext",false,"listener 1884\nallow_anonymous false\npassword_file /p\nacl_file /a\nlistener 8883\ncafile /a\ncertfile /b\n");
run("smart-relay-lockout","failures named 'tries'",true,st("smart-relay-lockout").replace('"admin"','loadToken()').replace("void handle(String token, bool on) {\n  if (token == TOKEN) {","int tries = 0;\nunsigned long last = 0;\nvoid handle(String token, bool on) {\n  if (tries >= 5) return;\n  if (token != TOKEN) { tries++; return; }\n  if (millis() - last < 10000) return;\n  last = millis();\n  if (true) {"));
run("secrets-in-rodata","key from EEPROM named deviceKey",true,`#include <EEPROM.h>\nchar deviceKey[33];\nvoid setup(){ Serial.begin(115200); EEPROM.get(0, deviceKey); }\nvoid loop(){ sendReading(deviceKey, analogRead(A0)); delay(60000); }`);
run("secrets-in-rodata","hardcoded literal passed directly",false,`#include <EEPROM.h>\nchar b[4];\nvoid setup(){ EEPROM.get(0,b); }\nvoid loop(){ sendReading("live_9f8a7b6c5d4e", analogRead(A0)); }`);

// Structure the guard reader must follow.
run("signal-replay", "a helper that opens, called behind the check", true, rep(`    unsigned long seq = frame.toInt();
    if (seq <= lastSeq) return;
    lastSeq = seq;
    open();`) + "\nvoid open() { digitalWrite(LED_BUILTIN, HIGH); }\n");
run("signal-replay", "a rolling challenge", true, rep(`    if (frame.toInt() != challenge) return;
    challenge = nextChallenge();
    ${fire}`, "long challenge = 1;"));
run("can-bus-spoofing", "one combined early return", true, can(`  if (mac != cmac(cmd, counter) || counter <= lastCounter) return;
  lastCounter = counter;
  if (id == 0x244 && cmd == 0x01) unlockDoors();`));
run("can-bus-spoofing", "either check is enough (||)", false, can(`  if (mac == cmac(cmd, counter) || counter > lastCounter) { lastCounter = counter; unlockDoors(); }`));
