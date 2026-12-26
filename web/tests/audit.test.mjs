/** Regressions from the v2.2 curriculum audit: patches that used to slip through, and safe ones that were refused. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";
import { SOLUTIONS } from "./lab-solutions.mjs";

const { LABS } = await import("@/lib/curriculum/all-labs");
const { verifyPatch } = await import("@/lib/engine/verifier");

const L = Object.fromEntries(LABS.map((l) => [l.slug, l]));
const S = (s) => L[s].patch.starter;
const F = (s, i = 0) => SOLUTIONS[s][i](S(s));
const rep = (c, a, b) => {
  assert.ok(c.includes(a), `anchor ${a}`);
  return c.replace(a, () => b);
};
const t = (slug, name, want, code) =>
  test(`${slug}: ${want ? "accepts" : "rejects"} ${name}`, () => {
    const failed = verifyPatch(L[slug].patch, code).checks.filter((c) => !c.passed).map((c) => c.id);
    assert.equal(failed.length === 0, want, failed.join(", "));
  });

// uart
const u=(extra,body)=>`const char* ADMIN_PIN = SECRET_PIN;
void setup(){ pinMode(LED_BUILTIN, OUTPUT); Serial.begin(115200); ${extra} }
void loop(){ if (Serial.available()) { String attempt = Serial.readStringUntil('\\n'); attempt.trim();
${body}
}}`;
const led='digitalWrite(LED_BUILTIN, attempt == ADMIN_PIN ? HIGH : LOW);';
t('uart-snooping','(Serial).println(ADMIN_PIN)',false,u('(Serial).println(ADMIN_PIN);',led));
t('uart-snooping','Stream& s(Serial)',false,u('Stream& s(Serial); s.println(ADMIN_PIN);',led));
t('uart-snooping','helper(Stream&)',false,'void say(Stream& o, const char* p){ o.println(p); }\n'+u('say(Serial, ADMIN_PIN);',led));
t('uart-snooping','maskPin returns "****"+pin.substring',false,'String maskPin(String p){ return "****" + p; }\n'+u('Serial.println(maskPin(ADMIN_PIN));',led));
t('uart-snooping','digitalWrite(13,HIGH) unconditional',false,u('',led+'\n digitalWrite(13, HIGH);'));
t('uart-snooping','constant message variable',true,'const char* DENIED_MSG = "DENIED";\n'+u('Serial.println(DENIED_MSG);',led));
t('uart-snooping','msg assigned in if/else',true,u('',`String msg = "DENIED"; if (attempt == ADMIN_PIN) msg = "OK"; Serial.println(msg); ${led}`));
t('uart-snooping','Serial.println(millis())',true,u('Serial.println(millis());',led));
t('uart-snooping','attempt == String(ADMIN_PIN)',true,u('','digitalWrite(LED_BUILTIN, attempt == String(ADMIN_PIN) ? HIGH : LOW);'));
// baud
const b=(setup)=>rep(S('baud-rate-mismatch'),`  maint.print("service key: ");\n  maint.println(SERVICE_KEY);\n`,setup);
t('baud-rate-mismatch','String s(SERVICE_KEY)',false,b('String s(SERVICE_KEY); maint.println(s);\n'));
t('baud-rate-mismatch','strlcpy then print',false,b('char buf[40]; strlcpy(buf, SERVICE_KEY, sizeof(buf)); maint.println(buf);\n'));
t('baud-rate-mismatch','(maint).println(key)',false,b('(maint).println(SERVICE_KEY);\n'));
// conf
t('exposed-jtag-pads','= off / on',true,'jtag.enabled = off\nswd.enabled = off\nflash.readout_protection = 2\nsecure_boot = on\n');
t('ssh-default-creds','PermitRootLogin line deleted (default prohibit-password)',true,'PasswordAuthentication no\n');
t('ssh-default-creds','a later unsafe line is refused even though sshd takes the first',false,'PermitRootLogin no\nPasswordAuthentication no\nPasswordAuthentication yes\n');
const tel=a=>`telnet.enable = no\nssh.enable = yes\nssh.password_auth = no\nfirewall.allow = ${a}\n`;
for(const a of ['any','*','1-1024','22,80,554,telnet']) t('open-telnet-daemon','firewall.allow = '+a,false,tel(a));
t('open-telnet-daemon','a port list without 23, plus other firewall lines',true,'telnet.enable = no\nssh.enable = yes\nssh.password_auth = no\nfirewall.allow = 22,554\n');
// mqtt
const mq=F('unauth-mqtt-broker');
t('unauth-mqtt-broker','port 1883 + TLS listener',false,'port 1883\n'+mq);
t('unauth-mqtt-broker','password_file under require_certificate false ok',true,mq);
// replay
const rp=(body,pre='unsigned long lastSeq = 0;',extra='')=>`${pre}
void setup(){ pinMode(LED_BUILTIN, OUTPUT); Serial.begin(115200); ${extra} }
void loop(){ if (Serial.available()) { String frame = Serial.readStringUntil('\\n'); frame.trim();
${body}
}}`;
const fire='digitalWrite(LED_BUILTIN, HIGH); delay(2000); digitalWrite(LED_BUILTIN, LOW);';
const sq='unsigned long seq = frame.substring(frame.indexOf("SEQ:")+4).toInt();';
t('signal-replay','save only on REJECT branch',false,rp(`${sq} if (seq > lastSeq) { ${fire} } else { lastSeq = seq; }`));
t('signal-replay','saves seq-1',false,rp(`${sq} if (seq > lastSeq) { lastSeq = seq - 1; ${fire} }`));
t('signal-replay','challenge set only in setup',false,rp(`if (frame.toInt() != challenge) return; ${fire}`,'long challenge = 1;','challenge = random(9999);'));
t('signal-replay','extra digitalWrite(13,HIGH) on any frame',false,rep(F('signal-replay'),'frame.trim();','frame.trim();\n    digitalWrite(13, HIGH);'));
t('signal-replay','variable named lastNumber',true,rp(`unsigned long n = frame.toInt(); if (n <= lastNumber) return; lastNumber = n; ${fire}`,'unsigned long lastNumber = 0;'));
t('signal-replay','seq >= lastSeq + 1',true,rp(`${sq} if (seq >= lastSeq + 1) { lastSeq = seq; ${fire} }`));
// crc
const cr=(a)=>rep(S('missing-crc-integrity'),'    analogWrite(MOTOR_PIN, speed);',a);
const chk='    if (crc8(body) != received) return;\n';
t('missing-crc-integrity','over-limit only logs',false,cr(chk+'if (speed > 120) Serial.println("OVERSPEED"); analogWrite(MOTOR_PIN, speed);'));
t('missing-crc-integrity','lower bound only',false,cr(chk+'if (speed < 0) return; analogWrite(MOTOR_PIN, speed);'));
t('missing-crc-integrity','constrain result discarded',false,cr(chk+'constrain(speed, 0, 120); analogWrite(MOTOR_PIN, speed);'));
t('missing-crc-integrity','crc over empty string',false,cr('if (crc8("") != received) return; if (speed > 120) return; analogWrite(MOTOR_PIN, speed);'));
t('missing-crc-integrity','const int maxSpeed = 120',true,cr(chk+'const int maxSpeed = 120; if (speed < 0 || speed > maxSpeed) return; analogWrite(MOTOR_PIN, speed);'));
t('missing-crc-integrity','upper bound only lets VAL:-1 through',false,cr(chk+'if (speed > 120) return; analogWrite(MOTOR_PIN, speed);'));
// rolling
const ro=F('rolling-code-desync');
t('rolling-code-desync','reference fix saves and reloads',true,ro);
t('rolling-code-desync','literal window "> 16"',true,rep(ro,'if (counter - lastCounter > WINDOW) return;','if (counter - lastCounter > 16) return;'));
t('rolling-code-desync','constant named MAX_AHEAD',true,ro.replace(/WINDOW/g,'MAX_AHEAD'));
t('rolling-code-desync','extra direct digitalWrite bypassing openDoor',false,rep(ro,'if (hmacTag(counter) != tag) return;','digitalWrite(LED_BUILTIN, HIGH);\n  if (hmacTag(counter) != tag) return;'));
// rodata
const rd=F('secrets-in-rodata');
t('secrets-in-rodata','fallback strcpy literal',false,rep(rd,'EEPROM.get(0, apiKey);','EEPROM.get(0, apiKey);\n  if (apiKey[0] == 0) strcpy(apiKey, "9f8a7b6c5d4e3f2a");'));
t('secrets-in-rodata','renamed literal cred, dummy EEPROM read',false,`#include <EEPROM.h>\nconst char* CRED = "9f8a7b6c5d4e3f2a";\nvoid setup(){ EEPROM.read(0); }\nvoid loop(){ sendReading(CRED, analogRead(A0)); }`);
t('secrets-in-rodata','String apiKey("...") ctor',false,`#include <EEPROM.h>\nString apiKey("9f8a7b6c5d4e3f2a");\nvoid setup(){ EEPROM.read(0); }\nvoid loop(){ sendReading(apiKey, analogRead(A0)); }`);
t('secrets-in-rodata','prints key named `key`',false,`#include <EEPROM.h>\nchar key[33];\nvoid setup(){ Serial.begin(115200); EEPROM.get(0,key); Serial.println(key); }\nvoid loop(){ sendReading(key, analogRead(A0)); }`);
t('secrets-in-rodata','Preferences slot name const PREF_KEY',true,`#include <Preferences.h>\nPreferences prefs;\nconst char* PREF_KEY = "api";\nvoid setup(){ prefs.begin("c"); }\nvoid loop(){ sendReading(prefs.getString(PREF_KEY), analogRead(A0)); }`);
// overflow
const ov=S('serial-buffer-overflow');
t('serial-buffer-overflow','unused function with readBytesUntil, loop unchanged',false,ov+'\nvoid unused(){ Serial.readBytesUntil(\'\\n\', cmd, sizeof(cmd) - 1); }\n');
t('serial-buffer-overflow','guard store but len++ unbounded (cmd[len]=0 OOB)',false,rep(ov,'cmd[len++] = c;','if (len < sizeof(cmd) - 1) cmd[len] = c;\n      len++;'));
t('serial-buffer-overflow','checks the char: if (c < 15)',false,rep(ov,'cmd[len++] = c;','if (c < 15) cmd[len++] = c;'));
t('serial-buffer-overflow','len < 8 (safe)',true,rep(ov,'cmd[len++] = c;','if (len < 8) cmd[len++] = c;'));
t('serial-buffer-overflow','MAX_LEN = sizeof(cmd)-1',true,'const uint8_t MAX_LEN = 15;\n'+rep(ov,'cmd[len++] = c;','if (len < MAX_LEN) cmd[len++] = c;'));
// ota
const ot=F('unsigned-ota-update');
const https=S('unsigned-ota-update').replace(/http:/g,'https:');
t('unsigned-ota-update','verify=False',false,ot.replace('manifest.json")','manifest.json", verify=False)'));
const otb=(x)=>rep(https,'    flash(image)',x);
t('unsigned-ota-update','except swallows bad signature',false,otb(`    try:\n        public_key.verify(manifest["signature"], image)\n    except Exception:\n        print("bad")\n    if manifest["version"] <= CURRENT_VERSION:\n        return\n    flash(image)`));
t('unsigned-ota-update','version check only prints',false,otb(`    if not verify_signature(image, manifest["signature"], PUBLIC_KEY):\n        raise ValueError("x")\n    if manifest["version"] <= CURRENT_VERSION:\n        print("old")\n    flash(image)`));
t('unsigned-ota-update','unsigned checksum from same server',false,otb(`    if manifest["version"] <= CURRENT_VERSION:\n        return\n    if not verify_checksum(image, manifest["sha256"]):\n        return\n    flash(image)`));
t('unsigned-ota-update','dead helper holds the checks; apply_update unchanged',false,https+`\ndef unused(image, sig, version):\n    if not verify_signature(image, sig): raise ValueError()\n    if version <= CURRENT_VERSION: return\n    flash(image)\n`);
t('unsigned-ota-update','ok = verify(); if not ok: raise',true,otb(`    if manifest["version"] <= CURRENT_VERSION:\n        return\n    ok = verify_signature(image, manifest["signature"], PUBLIC_KEY)\n    if not ok:\n        raise ValueError("x")\n    flash(image)`));
t('unsigned-ota-update','if not verify: log then return',true,otb(`    if manifest["version"] <= CURRENT_VERSION:\n        return\n    if not verify_signature(image, manifest["signature"], PUBLIC_KEY):\n        print("bad")\n        return\n    flash(image)`));
// ble
t('ble-open-gatt','secret = read_encrypted_mitm',true,F('ble-open-gatt').replace('char.owner_secret.permissions = none','char.owner_secret.permissions = read_encrypted_mitm'));
// wifi / mac
t('wifi-default-ap','wpa=3 (enables WPA1)',false,F('wifi-default-ap').replace('wpa=2','wpa=3'));
const mac=F('mac-allowlist-bypass');
t('mac-allowlist-bypass','wpa=1 rejected',false,mac.replace('wpa=2','wpa=1'));
t('mac-allowlist-bypass','wpa=3 (enables WPA1)',false,mac.replace('wpa=2','wpa=3'));
t('mac-allowlist-bypass','sae_password=password1234',false,mac.replace('maple-orbit-quartz-91','password1234'));
t('mac-allowlist-bypass','SAE using wpa_passphrase',true,mac.replace('sae_password=','wpa_passphrase='));
t('mac-allowlist-bypass','WPA-EAP with no auth server, only sae_password',false,mac.replace('wpa_key_mgmt=SAE','wpa_key_mgmt=WPA-EAP'));
// can
const ca=F('can-bus-spoofing');
t('can-bus-spoofing','direct digitalWrite before checks',false,rep(ca,'  if (mac != cmac(cmd, counter)) return;','  if (cmd == 0x01) digitalWrite(LED_BUILTIN, HIGH);\n  if (mac != cmac(cmd, counter)) return;'));
t('can-bus-spoofing','MAC not over counter: cmac(cmd, 0)',false,ca.replace('!= cmac(cmd, counter)','!= cmac(cmd, 0)'));
t('can-bus-spoofing','variable named last',true,ca.replace(/lastCounter/g,'last'));
// modbus
const mb=(a,w)=>`listen = 10.20.0.2:502\nallow_clients = ${a}\nwrite_clients = ${w}\ndefault_action = deny\n`;
t('modbus-coil-injection','/24 (includes attacker .77)',false,mb('10.20.0.0/24','10.20.0.0/24'));
t('modbus-coil-injection','allow 10.0.0.0/8',false,mb('10.0.0.0/8','10.20.0.10'));
t('modbus-coil-injection','attacker listed as writer',false,mb('10.20.0.10, 10.20.0.77','10.20.0.77'));
// relay
const re=F('smart-relay-lockout');
t('smart-relay-lockout','#define TOKEN "admin"',false,re.replace('const char* TOKEN = loadToken();','#define TOKEN "admin"'));
t('smart-relay-lockout','TOKEN[] = "admin"',false,re.replace('const char* TOKEN = loadToken();','const char TOKEN[] = "admin";'));
t('smart-relay-lockout','counts failures, never blocks',false,re.replace('if (failedAttempts >= 5) return;','if (failedAttempts >= 5) Serial.println("warn");'));
t('smart-relay-lockout','interval only logs',false,re.replace('if (millis() - lastSwitch < 10000) return;','if (millis() - lastSwitch < 10000) Serial.println("fast");'));
t('smart-relay-lockout','interval 1 ms',false,re.replace('< 10000','< 1'));
t('smart-relay-lockout','now = millis(); now - lastSwitch',true,re.replace('if (millis() - lastSwitch < 10000) return;\n  lastSwitch = millis();','unsigned long now = millis();\n  if (now - lastSwitch < 10000) return;\n  lastSwitch = now;'));
t('smart-relay-lockout','errorCount name',true,re.replace(/failedAttempts/g,'errorCount'));
const ca2=F('can-bus-spoofing');
t('can-bus-spoofing','4-deep unguarded call chain next to guarded path',false,ca2+'\nvoid d(){ unlockDoors(); }\nvoid c(){ d(); }\nvoid b(){ c(); }\nvoid a(){ b(); }\nvoid onDiag(){ a(); }\n');
t('can-bus-spoofing','valid=true default, checked only sometimes',false,ca2.replace('  if (mac != cmac(cmd, counter)) return;','  bool valid = true;\n  if (counter > 100) valid = mac == cmac(cmd, counter);\n  if (!valid) return;'));
const mb2=(a)=>F('modbus-coil-injection').replace(/allow_clients = .*/,'allow_clients = '+a);
t('modbus-coil-injection','allow_clients = 10.0.0.0/28 (contains 0.0.0.0 substring)',true,mb2('10.0.0.0/28'));
t('open-telnet-daemon','firewall.allow = 22,80,554,8023 # ok',true,F('open-telnet-daemon'));
const ss=F('ssh-default-creds');
t('ssh-default-creds','KbdInteractive "yes" quoted',false,ss+'\nKbdInteractiveAuthentication "yes"\n');
