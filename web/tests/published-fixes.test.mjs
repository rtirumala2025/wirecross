/** Tests in published repairs must reject a repair that only goes half way. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { PUBLISHED } = await import("@/lib/challenges/published/index");
const { runTests } = await import("@/lib/challenges/script");

const HALF_FIXES = {
  "fan-speed-limit": [["next < 0 || next > 100", "next < 0 || next > 255"], ["next < 0 || next > 100", "next > 100"]],
  "numbered-unlock": [["number <= lastNumber", "number == lastNumber"], ["number <= lastNumber", "number < lastNumber"]],
  "silent-pump": [["  if (millis() - lastWord > TIMEOUT_MS) running = false;\n", ""]],
  "pin-with-lockout": [["wrong = EEPROM.read(0);", "wrong = 0;"], ["if (millis() < lockedUntil)", "if (wrong > 99)"]],
  "anyone-can-change-it": [[" || !rest.startsWith(pin + \" \")", ""], ["rest.length() != 9 || ", ""]],
  "trusting-the-badge": [["number == 2041 || number == 7718", "(number == 2041 || number == 7718) && level >= 3"], ["number == 2041 || number == 7718", "number > 2000"]],
  "left-open": [["  if (open && millis() - openedAt >= OPEN_MS) shut();\n", ""], ["    openedAt = millis();\n", ""]],
  "close-enough": [["name == \"sam\"", "name.startsWith(\"sam\")"]],
  "forgetful-alarm": [["      EEPROM.update(0, 0);\n", ""], ["alarm = EEPROM.read(0) == 1;", "alarm = EEPROM.read(0);"]],
};

for (const [slug, cuts] of Object.entries(HALF_FIXES)) {
  test(`${slug}: half fixes fail`, () => {
    const { solution, tests } = PUBLISHED[slug];
    for (const [from, to] of cuts) {
      assert.ok(solution.includes(from), `${slug}: ${from}`);
      assert.ok(runTests(solution.replace(from, to), tests).some(({ passed }) => !passed), `${slug} accepts: ${to || "nothing"}`);
    }
  });
}
