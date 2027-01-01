/** The sketch simulator: language, board and clock. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { Machine } = await import("@/lib/sim/machine");
const { parseSketch, SketchError } = await import("@/lib/sim/parse");

const SECOND = 1_000_000;

/** Runs a sketch and returns everything it printed. */
function run(source, { seconds = 1, send = "" } = {}) {
  let out = "";
  const machine = new Machine(source, { onEvent: (e) => e.kind === "tx" && (out += e.text) });
  machine.advance(1000);
  if (send) machine.send(send);
  machine.advance(seconds * SECOND);
  return { out: out.replaceAll("\r\n", "\n"), machine };
}

const once = (body, globals = "") => `${globals}\nvoid setup(){ Serial.begin(115200);\n${body}\n}\nvoid loop(){}`;
const prints = (body, expected, globals) => {
  const { out, machine } = run(once(body, globals));
  assert.equal(machine.fault, null, machine.fault?.message);
  assert.equal(out, expected);
};
const faults = (body, pattern, globals) => assert.match(run(once(body, globals)).machine.fault?.message ?? "no fault", pattern);

test("numbers wrap and divide as on an Uno", () => {
  prints("int x = 32767; x++; Serial.print(x);", "-32768");
  prints("byte b = 250; b += 10; Serial.print(b);", "4");
  prints("long ms = 60 * 1000; Serial.print(ms);", "-5536");
  prints("long ms = 60L * 1000; Serial.print(ms);", "60000");
  prints("Serial.print(7 / 2); Serial.print(7 / 2.0);", "33.50");
  prints("unsigned long a = 5; unsigned long b = 10; Serial.print(a - b);", "4294967291");
  prints("Serial.print(255, HEX); Serial.print(' '); Serial.print(5, BIN); Serial.print(0xFF & 0x0F);", "FF 10115");
  prints("Serial.print(-7 % 3); Serial.print(-8 >> 1);", "-1-4");
});

test("control flow, functions, statics and references", () => {
  prints("for (int i = 0, j = 9; i < 3; i++, j--) Serial.print(i * j);", "0814");
  prints("int n = 3; while (n) { n--; if (n == 1) continue; Serial.print(n); } do { Serial.print('x'); } while (false);", "20x");
  prints("for (int i = 0; i < 5; i++) { switch (i) { case 1: Serial.print('a'); case 2: Serial.print('b'); break; default: Serial.print('-'); } }", "-abb--");
  prints("tick(); tick(); tick();", "123", "void tick() { static int n = 0; n++; Serial.print(n); }");
  prints("int v = 1; bump(v); Serial.print(v);", "2", "void bump(int &x) { x++; }");
  prints("Serial.print(fact(5));", "120", "long fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }");
  prints("State s = OPEN; Serial.print(s);", "1", "enum State { SHUT, OPEN };");
  prints("Serial.print(SIZE + 1);", "9", "#define SIZE 8 // bytes");
});

test("arrays, pointers and text", () => {
  prints('char a[8] = "abc"; a[1] = \'X\'; Serial.print(a); Serial.print(strlen(a)); Serial.print(sizeof(a));', "aXc38");
  prints("int v[] = {1, 2, 3}; int* p = v; p++; *p = 9; Serial.print(v[1]); Serial.print(sizeof(v) / sizeof(v[0]));", "93");
  prints('String s = "pin:"; s += 42; s.toUpperCase(); Serial.print(s); Serial.print(s.substring(4).toInt() + 1); Serial.print(s[0]);', "PIN:4243P");
  prints("byte m[2][3] = {{1,2,3},{4,5,6}}; Serial.print(m[1][2]); m[0][1] = 7; Serial.print(m[0][1]);", "67");
  prints('const char* names[] = {"a", "bc"}; Serial.print(names[1]);', "bc");
  prints('char b[4]; strlcpy(b, "abcdef", sizeof(b)); Serial.print(b); Serial.print(strcmp("a", "b"));', "abc-1");
});

test("memory mistakes stop the sketch and say why", () => {
  faults("int a[3]; for (int i = 0; i <= 3; i++) a[i] = i;", /past the end of a: place 3, but it only has 3/);
  faults('char b[4]; strcpy(b, "abcd");', /past the end of b/);
  faults('char a[4] = "abc"; if (a == "abc") Serial.print(1);', /strcmp/);
  faults("Serial.print(1 / (2 - 2));", /Divided by zero/);
  faults("loopy();", /keeps calling itself/, "void loopy() { loopy(); }");
  faults("PIN = 3;", /const/, "const int PIN = 2;");
  faults("digitalWrite(13, HIGH);", /pinMode\(13, OUTPUT\)/);
  faults("serial.print(1);", /Did you mean Serial/);
  const silent = new Machine("void setup(){ Serial.print(1); } void loop(){}");
  silent.advance(1000);
  assert.match(silent.fault.message, /Serial\.begin/);
});

test("syntax errors name the line to fix", () => {
  const error = (source) => {
    try {
      parseSketch(source);
    } catch (e) {
      assert.ok(e instanceof SketchError);
      return e;
    }
    assert.fail("parsed");
  };
  assert.equal(error("void setup(){\n  int a = 1\n  a++;\n}\nvoid loop(){}").line, 2);
  assert.match(error("void setup(){}").message, /loop/);
  assert.match(error("struct A { int b; };").message, /not supported/);
  assert.match(error("void setup(){ /* open").message, /never closed/);
  assert.match(error(`void setup(){ int a = ${"(".repeat(5000)}1; } void loop(){}`).message, /nested too deeply/);
});

test("the clock follows delay, and a reset keeps only EEPROM", () => {
  const blink = "void setup(){ pinMode(13, OUTPUT); } void loop(){ digitalWrite(13, HIGH); delay(500); digitalWrite(13, LOW); delay(500); }";
  const edges = [];
  const machine = new Machine(blink, { onEvent: (e) => e.kind === "pin" && edges.push(Math.round(e.at / 1000)) });
  machine.advance(1.9 * SECOND);
  assert.deepEqual(edges, [0, 500, 1000, 1500]);
  assert.equal(machine.pins[13], 0);

  let out = "";
  const counter = new Machine(
    "#include <EEPROM.h>\nint ram = 0; void setup(){ Serial.begin(9600); byte n = EEPROM.read(0); if (n == 255) n = 0; EEPROM.write(0, n + 1); ram++; Serial.print(n + 1); Serial.print(ram); } void loop(){}",
    { onEvent: (e) => e.kind === "tx" && (out += e.text) },
  );
  counter.advance(SECOND);
  counter.reset();
  counter.advance(SECOND);
  assert.equal(out, "1121");
});

test("serial input arrives while the sketch runs or waits", () => {
  const echo = "void setup(){ Serial.begin(9600); } void loop(){ if (Serial.available()) { String s = Serial.readStringUntil('\\n'); s.trim(); Serial.println(s + \"!\"); } }";
  assert.equal(run(echo, { send: "hi\nyo\n" }).out, "hi!\nyo!\n");
  const blocking = "void setup(){ Serial.begin(9600); while (!Serial.available()) {} Serial.print((char)Serial.read()); } void loop(){}";
  assert.equal(run(blocking, { send: "z" }).out, "z");
  assert.equal(run("void setup(){ Serial.begin(9600); } void loop(){ if (Serial.available()) Serial.print(Serial.parseInt()); }", { send: "42\n", seconds: 3 }).out, "420");
});

test("an endless loop never hangs the page", () => {
  const started = Date.now();
  const machine = new Machine("void setup(){} void loop(){ while (true) {} }");
  machine.advance(SECOND);
  assert.ok(Date.now() - started < 2000);
  assert.ok(machine.now >= SECOND);
});

test("comparing text early-exits, so timing leaks as on real hardware", () => {
  const time = (guess) => {
    const machine = new Machine('void setup(){ Serial.begin(9600); } void loop(){ if (Serial.available()) { String s = Serial.readStringUntil(\'\\n\'); if (s == "4829") Serial.print(1); else Serial.print(0); } }', {
      onEvent: (e) => e.kind === "tx" && (at = e.at),
    });
    let at = 0;
    machine.settle();
    const from = machine.now;
    machine.send(`${guess}\n`);
    machine.advance(SECOND / 10);
    return at - from;
  };
  assert.ok(time("4800") > time("4000"));
  assert.ok(time("4000") > time("0000"));
  assert.equal(time("1111"), time("9999"));
});
