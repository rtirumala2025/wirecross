import type { PatchResult, ScenarioApi, ScenarioContext, ScenarioDefinition } from "@/lib/types";
import { stream, type Line } from "./stream";

export const SSH_FLAG = "FLAG{ssh_default_creds_pwned}";
const HOST = "192.168.1.42";

function portScan(api: ScenarioApi, { isPatched }: ScenarioContext) {
  const auth: Line[] = isPatched
    ? [
        ["RX", "|_  publickey", "secure"],
        ["SYS", "Publickey only: no password logins, root included", "secure"],
      ]
    : [
        ["RX", "|   publickey", "info"],
        ["RX", "|_  password", "alert"],
        ["SYS", "Exposed: password auth and root login", "alert"],
      ];
  stream(api, [
    ["TX", `$ nmap -sV -p22 --script ssh-auth-methods ${HOST}`],
    ["RX", "Nmap scan report for gateway.lan"],
    ["RX", "PORT   STATE SERVICE VERSION"],
    ["RX", "22/tcp open  ssh     OpenSSH 9.2p1 Debian", isPatched ? "secure" : "warn"],
    ["RX", "| ssh-auth-methods:"],
    ...auth,
  ]);
}

function testCredentials(api: ScenarioApi, { isPatched }: ScenarioContext) {
  const attempt: Line[] = isPatched
    ? [["RX", `pi@${HOST}: Permission denied (publickey).`, "secure"]]
    : [
        ["RX", `pi@${HOST}'s password:`],
        ["SYS", "Trying the default password: raspberry", "warn"],
        ["RX", "Linux gateway 6.1.0-rpi7 aarch64", "warn"],
        ["TX", "pi@gateway:~$ sudo whoami"],
        ["RX", "root", "alert"],
        ["TX", "pi@gateway:~$ cat flag.txt"],
        ["RX", SSH_FLAG, "alert"],
      ];
  stream(api, [["TX", `$ ssh pi@${HOST}`], ...attempt]);
}

/* ---------- Patch check ---------- */

const RULES = [
  { keyword: "PasswordAuthentication", allowed: ["no"], fix: "no" },
  {
    keyword: "PermitRootLogin",
    // "without-password" is the old spelling of "prohibit-password".
    allowed: ["no", "prohibit-password", "without-password"],
    fix: "no (or prohibit-password)",
  },
];

interface Setting {
  line: number;
  keyword: string;
  value: string;
  /** Inside a `Match` block, so it does not apply to every login. */
  conditional: boolean;
}

/** Active directives only: `#` starts a comment, and keywords ignore case. */
function parse(config: string): Setting[] {
  let conditional = false;
  return config.split("\n").flatMap((text, index) => {
    const match = /^([A-Za-z0-9]+)(?:\s*=\s*|\s+|$)(.*)$/.exec(text.replace(/#.*/, "").trim());
    if (!match) return [];
    const keyword = match[1].toLowerCase();
    const value = match[2].replace(/"/g, "").trim().toLowerCase();
    if (keyword === "match") {
      conditional = value !== "all";
      return [];
    }
    return [{ line: index + 1, keyword, value, conditional }];
  });
}

export function verifySshPatch(config: string): PatchResult {
  const settings = parse(config);
  const problems = RULES.flatMap(({ keyword, allowed, fix }) => {
    const found = settings.filter((s) => s.keyword === keyword.toLowerCase());
    const insecure = found.find((s) => !allowed.includes(s.value));
    if (insecure) {
      const why =
        insecure === found[0]
          ? "sshd uses the first value it reads, so a later line does not override it"
          : "leave no insecure copy of the directive in the file";
      return `Line ${insecure.line} still has "${`${keyword} ${insecure.value}`.trim()}". Set it to ${fix}: ${why}.`;
    }
    if (found.some((s) => !s.conditional)) return [];
    if (found.length > 0) {
      return `${keyword} is only set inside a Match block. Set it to ${fix} above the Match line.`;
    }
    const commented = config
      .split("\n")
      .findIndex((text) => new RegExp(`^\\s*#+\\s*${keyword}\\b`, "i").test(text));
    return commented === -1
      ? `${keyword} is missing, so the default applies. Add "${keyword} ${fix}".`
      : `${keyword} is commented out on line ${commented + 1}, so the default applies. Remove the # and set it to ${fix}.`;
  });

  return problems.length > 0
    ? { passed: false, message: problems.join(" ") }
    : { passed: true, message: "Patched. Password guessing and root password logins are blocked." };
}

export const sshCredentialsBehaviour = {
  actions: [
    { id: "port-scan", label: "Run Port Scan", run: portScan },
    { id: "test-credentials", label: "Test Default Credentials", run: testCredentials },
  ],
  verifyPatch: verifySshPatch,
  hardening: { nodeIds: ["pi"], edgeIds: ["lan-link"] },
  challenge: {
    label: "Recovered flag",
    placeholder: "FLAG{...}",
    verify: (input) =>
      input.trim() === SSH_FLAG
        ? { passed: true, message: "Correct. The default account gave you the whole board." }
        : { passed: false, message: "Not the flag. Log in with the default credentials and copy it exactly." },
  },
} satisfies Partial<ScenarioDefinition>;
