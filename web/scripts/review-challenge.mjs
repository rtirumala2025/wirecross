/**
 * Reviews a submitted challenge.
 *
 *   npm run review:challenge -- "<play link>"               prints it and runs its checks
 *   npm run review:challenge -- "<play link>" --publish my-slug   adds it to the site
 */
import { readFileSync, writeFileSync } from "node:fs";
import "../tests/loader.mjs";

const { unpack } = await import("@/lib/workshop/link");
const { cleanChallenge } = await import("@/lib/challenges/clean");
const { vet } = await import("@/lib/challenges/vet");

const [link, flag, slug] = process.argv.slice(2);
const challenge = cleanChallenge(await unpack((link ?? "").replace(/^.*#c=/, "")));
if (!challenge) {
  console.error("That is not a challenge link. Paste the whole link in quotes.");
  process.exit(1);
}

// Control characters could hide text from whoever reads this in a terminal.
const visible = (text) => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, (char) => `<U+${char.charCodeAt(0).toString(16)}>`);
for (const [key, value] of Object.entries(challenge)) console.log(`\n== ${key}\n${visible(typeof value === "string" ? value : JSON.stringify(value, null, 2))}`);

const checks = vet(challenge);
console.log("");
for (const { label, passed, detail } of checks) console.log(`${passed ? "PASS" : "FAIL"}  ${label}${detail && `: ${visible(detail)}`}`);
if (checks.some(({ passed }) => !passed)) process.exit(1);

if (flag === "--publish") {
  const folder = new URL("../lib/challenges/published/", import.meta.url);
  const index = readFileSync(new URL("index.ts", folder), "utf8");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? "") || ["make", "play"].includes(slug) || index.includes(`"${slug}"`)) {
    console.error("Pick a new slug such as noisy-doorbell.");
    process.exit(1);
  }
  const name = slug.replace(/-(.)/g, (_, char) => char.toUpperCase()).replace(/^(\d)/, "c$1");
  writeFileSync(new URL(`${slug}.ts`, folder), `import type { Challenge } from "../types";\n\nconst challenge: Challenge = ${JSON.stringify(challenge, null, 2)};\nexport default challenge;\n`);
  writeFileSync(
    new URL("index.ts", folder),
    index.replace("\n/** Keyed by slug", `import ${name} from "./${slug}";\n\n/** Keyed by slug`).replace(/\n};\n$/, `\n  "${slug}": ${name},\n};\n`),
  );
  console.log(`\nAdded ${slug}. Run npm run test:labs, play it at /challenges/${slug}, then commit.`);
}
