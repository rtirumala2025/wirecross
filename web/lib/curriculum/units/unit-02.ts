/** Unit 2: Networked IoT & Linux. Plain data; see docs/LAB_AUTHORING_GUIDE.md. */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

export const labs: LabSpec[] = [
  {
    slug: "ssh-default-creds",
    unitId: "u2",
    order: 1,
    title: "Open SSH / Hardcoded Creds",
    shortTitle: "SSH",
    tags: ["SSH"],
    difficulty: "intro",
    xp: 100,
    brief: {
      context:
        "A Raspberry Pi hub on the workshop network accepts SSH logins and still uses credentials that shipped with its setup script.",
      attack: "Scan for the open service, log in with the default credentials and submit the flag you find.",
      defense: "Harden sshd_config so a guessed password gets nobody in, least of all as root, then deploy.",
      start: { nodeId: "pi", label: "Inspect the Raspberry Pi" },
    },
    nodes: [
      {
        id: "router",
        kind: "router",
        title: "Local Router",
        role: "Workshop LAN gateway",
        x: 0,
        y: 0,
        interfaces: ["LAN · DHCP"],
        details: [{ label: "Subnet", value: "192.168.1.0/24" }],
      },
      {
        id: "pi",
        kind: "raspberry-pi",
        title: "Raspberry Pi 3B+",
        role: "IoT hub with remote login",
        x: 420,
        y: 0,
        status: "vulnerable",
        interfaces: ["ETH0 · Port 22"],
        details: [
          { label: "Login", value: "Password enabled", patched: "Keys only" },
          { label: "Config", value: "/etc/ssh/sshd_config" },
        ],
      },
    ],
    edges: [
      {
        id: "lan-link",
        from: "router",
        to: "pi",
        protocol: "LAN / Port 22",
        label: "SSH",
        status: "vulnerable",
        active: true,
        details: [
          { label: "Transport", value: "Ethernet / TCP" },
          { label: "Service", value: "OpenSSH" },
        ],
      },
    ],
    hardening: { nodeIds: ["pi"], edgeIds: ["lan-link"] },
    actions: [
      {
        id: "port-scan",
        label: "Run Port Scan",
        lines: [
          ["TX", "$ nmap -sV -p22 --script ssh-auth-methods 192.168.1.42"],
          ["RX", "22/tcp open  ssh     OpenSSH 9.2p1 Debian", "warn"],
          ["RX", "| ssh-auth-methods:"],
          ["RX", "|   publickey"],
          ["RX", "|_  password", "alert"],
          ["SYS", "Exposed: password auth and root login", "alert"],
        ],
        patchedLines: [
          ["TX", "$ nmap -sV -p22 --script ssh-auth-methods 192.168.1.42"],
          ["RX", "22/tcp open  ssh     OpenSSH 9.2p1 Debian", "secure"],
          ["RX", "| ssh-auth-methods:"],
          ["RX", "|_  publickey", "secure"],
          ["SYS", "Publickey only: no password logins, root included", "secure"],
        ],
      },
      {
        id: "test-credentials",
        label: "Test Default Credentials",
        lines: [
          ["TX", "$ ssh pi@192.168.1.42"],
          ["SYS", "Trying the setup script's password", "warn"],
          ["RX", "Linux gateway 6.1.0-rpi7 aarch64", "warn"],
          ["TX", "pi@gateway:~$ sudo whoami"],
          ["RX", "root", "alert"],
          ["TX", "pi@gateway:~$ cat flag.txt"],
          ["RX", "FLAG{ssh_default_creds_pwned}", "alert"],
        ],
        patchedLines: [
          ["TX", "$ ssh pi@192.168.1.42"],
          ["RX", "pi@192.168.1.42: Permission denied (publickey).", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Recovered flag",
      format: "flag",
      answer: "FLAG{ssh_default_creds_pwned}",
      success: "Correct. The default account gave you the whole board.",
    },
    patch: {
      file: "/etc/ssh/sshd_config",
      language: "conf",
      starter: `# Remote login is wide open.
# The setup script's default account is still active.
Port 22
PermitRootLogin yes
PasswordAuthentication yes
PermitEmptyPasswords no
MaxAuthTries 20
`,
      success: "Patched. Password guessing and root password logins are blocked.",
      rules: [
        { id: "no-passwords", label: "Password logins are refused", kind: "directive", key: "PasswordAuthentication", allowed: ["no"], blockKeyword: "Match", fail: "Anyone can still guess a password." },
        { id: "no-root", label: "Root cannot log in with a password", kind: "directive", key: "PermitRootLogin", allowed: ["no", "prohibit-password", "without-password", "forced-commands-only"], blockKeyword: "Match", absentOk: true, fail: "Root password logins are still possible." },
        {
          id: "no-side-door",
          label: "No other password prompt is left open",
          kind: "forbid",
          scope: "text",
          flags: "im",
          patterns: [r`^[ \t]*(?:KbdInteractiveAuthentication|ChallengeResponseAuthentication|PermitEmptyPasswords)(?:[ \t]*=[ \t]*|[ \t]+)"?yes\b`],
          fail: "Another setting still lets a password, or none, get through.",
        },
        {
          id: "keys-work",
          label: "Key logins still work",
          kind: "forbid",
          scope: "text",
          flags: "im",
          patterns: [r`^[ \t]*PubkeyAuthentication(?:[ \t]*=[ \t]*|[ \t]+)no\b`],
          fail: "Nobody could log in at all.",
        },
      ],
    },
    coach: [
      "If every unit leaves the factory with the same key under the mat, locking the door achieves little. What could a login require that cannot be printed in a manual?",
      "Read the port scan's list of authentication methods, then find the settings in the server config that control who may log in and how.",
      "Remove the guessable method entirely and leave only key-based login, with the most powerful account held to the same rule or stricter. Then check that no other line in the file still says otherwise.",
    ],
    debrief: {
      summary: "A default account is public knowledge. Key-only authentication removes the thing that can be guessed.",
      realWorld:
        "The Mirai botnet (2016) took over hundreds of thousands of IoT devices by trying a short list of factory usernames and passwords, mostly over Telnet.",
      cwe: { id: "CWE-1392", name: "Use of Default Credentials" },
    },
  },
  {
    slug: "open-telnet-daemon",
    unitId: "u2",
    order: 2,
    title: "Open Telnet Daemon",
    shortTitle: "Telnet",
    tags: ["Telnet"],
    difficulty: "core",
    xp: 150,
    brief: {
      context:
        "An IP camera still runs a Telnet daemon for factory maintenance. The installer logs in over it, and everything crosses the network unencrypted.",
      attack: "Capture the admin's Telnet session and read what they see.",
      defense: "Turn Telnet off without losing remote management.",
      start: { nodeId: "camera", label: "Inspect the camera" },
    },
    nodes: [
      {
        id: "router",
        kind: "router",
        title: "Office switch",
        role: "Mirrors traffic to you",
        x: 0,
        y: 0,
        interfaces: ["SPAN port"],
        details: [{ label: "Subnet", value: "10.0.8.0/24" }],
      },
      {
        id: "camera",
        kind: "raspberry-pi",
        title: "IP camera",
        role: "Embedded Linux",
        x: 420,
        y: 0,
        status: "vulnerable",
        interfaces: ["ETH0 · 23", "ETH0 · 554"],
        details: [{ label: "Config", value: "/etc/iot/services.conf" }],
      },
    ],
    edges: [
      {
        id: "lan-link",
        from: "router",
        to: "camera",
        protocol: "Telnet / TCP 23", patchedProtocol: "Telnet disabled",
        label: "TELNET",
        status: "vulnerable",
        active: true,
      },
    ],
    hardening: { nodeIds: ["camera"], edgeIds: ["lan-link"] },
    actions: [
      {
        id: "scan",
        label: "Scan the Camera",
        lines: [
          ["TX", "$ nmap -p22,23,554 10.0.8.20"],
          ["RX", "22/tcp  closed ssh"],
          ["RX", "23/tcp  open   telnet", "alert"],
          ["RX", "554/tcp open   rtsp"],
        ],
        patchedLines: [
          ["TX", "$ nmap -p22,23,554 10.0.8.20"],
          ["RX", "22/tcp  open   ssh", "secure"],
          ["RX", "23/tcp  closed telnet", "secure"],
          ["RX", "554/tcp open   rtsp"],
        ],
      },
      {
        id: "capture",
        label: "Capture Admin Session",
        lines: [
          ["SYS", "Capturing TCP 23 from the mirror port"],
          ["RX", "camera login: admin", "warn"],
          ["RX", "Password: Winter2024!", "alert"],
          ["RX", "# cat /etc/flag"],
          ["RX", "FLAG{telnet_sends_it_all}", "alert"],
        ],
        patchedLines: [
          ["SYS", "Capturing from the mirror port"],
          ["RX", "SSH-2.0 encrypted payload, 1448 bytes", "secure"],
          ["SYS", "Nothing readable on the wire", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Flag from the session",
      format: "flag",
      answer: "FLAG{telnet_sends_it_all}",
      success: "Correct. Telnet sends the password and everything after it in the clear.",
    },
    patch: {
      file: "/etc/iot/services.conf",
      language: "conf",
      starter: `# Services started at boot.
telnet.enable = yes
telnet.port = 23
ssh.enable = no
ssh.password_auth = yes
firewall.allow = 23,80,554
`,
      success: "Patched. Management is encrypted and the Telnet port is shut.",
      rules: [
        { id: "no-telnet", label: "The Telnet daemon is off", kind: "directive", key: "telnet.enable", allowed: ["no", "false", "0", "off", "disabled"], fail: "Telnet still starts at boot." },
        { id: "ssh-on", label: "Encrypted management is available", kind: "directive", key: "ssh.enable", allowed: ["yes", "true", "1", "on", "enabled"], fail: "There is no encrypted way to manage the camera." },
        { id: "keys-only", label: "Remote login does not accept passwords", kind: "directive", key: "ssh.password_auth", allowed: ["no", "false", "0", "off", "disabled"], fail: "The new service would accept guessable passwords." },
        {
          id: "firewall",
          label: "The firewall blocks the Telnet port",
          kind: "require",
          scope: "text",
          patterns: [r`^(?=(?:[\s\S]*\n)?[ \t]*firewall\.allow[ \t]*=)(?![\s\S]*firewall\.allow[ \t]*=(?![ \t]*\d+(?:[ \t]*,[ \t]*\d+)*[ \t]*(?:\n|$)))(?![\s\S]*firewall\.allow[ \t]*=[^\n]*\b23\b)`],
          fail: "The firewall rule is missing, not a list of single ports, or still passes the Telnet port.",
        },
        { id: "keeps-ssh", label: "Remote management still works", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*firewall\.allow[ \t]*=[^\n]*\b22\b`], fail: "Port 22 is blocked, so nobody can manage the camera." },
      ],
    },
    coach: [
      "Telnet is like reading your password aloud across an open office. What property must a remote-management channel have so that a listener learns nothing?",
      "Compare the port scan with the captured session. The same config file decides which services start and which ports the firewall lets through.",
      "Bring up an encrypted replacement, then switch the plaintext service off, require a credential that cannot be guessed, and close the old port at the firewall as a second barrier.",
    ],
    debrief: {
      summary: "Turning a daemon off is only half the job: the replacement must be encrypted and the old port blocked.",
      realWorld:
        "Telnet with factory passwords was the main way Mirai and its successors recruited cameras and routers.",
      cwe: { id: "CWE-319", name: "Cleartext Transmission of Sensitive Information" },
    },
  },
  {
    slug: "http-cleartext-login",
    unitId: "u2",
    order: 3,
    title: "Cleartext Web Login",
    shortTitle: "HTTP",
    tags: ["HTTP", "TLS"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A camera's admin page is served by nginx on port 80 and protected with HTTP Basic authentication.",
      attack: "Watch an administrator sign in from the same network and recover the password.",
      defense: "Serve the admin page over TLS only. Port 80 may redirect, and nothing else.",
      start: { nodeId: "camera", label: "Inspect the camera" },
    },
    nodes: [
      { id: "admin", kind: "host", title: "Admin laptop", role: "Signs in to the camera", x: 0, y: 0, interfaces: ["Wi-Fi"], details: [{ label: "Browser", value: "Basic auth" }] },
      { id: "camera", kind: "raspberry-pi", title: "IP camera", role: "nginx admin page", x: 420, y: 0, status: "vulnerable", interfaces: ["TCP 80"], details: [{ label: "Config", value: "/etc/nginx/conf.d/admin.conf" }] },
      { id: "sniffer", kind: "host", title: "Your laptop", role: "Passive capture", x: 420, y: 300, interfaces: ["Monitor mode"], details: [{ label: "Tool", value: "tcpdump" }] },
    ],
    edges: [
      { id: "http", from: "admin", to: "camera", protocol: "HTTP · TCP 80", patchedProtocol: "HTTPS · TCP 443", label: "HTTP", status: "vulnerable", active: true },
      { id: "tap", from: "camera", to: "sniffer", protocol: "Same broadcast domain", label: "Capture" },
    ],
    hardening: { nodeIds: ["camera"], edgeIds: ["http"] },
    actions: [
      {
        id: "sniff",
        label: "Capture the Sign-in",
        traffic: ["http"],
        lines: [
          ["SYS", "tcpdump -A port 80"],
          ["RX", "GET /admin HTTP/1.1"],
          ["RX", "Authorization: Basic YWRtaW46RkxBR3tiYXNlNjRfaXNfbm90X2VuY3J5cHRpb259", "alert"],
          ["SYS", "base64 -d  ->  admin:FLAG{base64_is_not_encryption}", "alert"],
        ],
        patchedLines: [
          ["SYS", "tcpdump -A port 443"],
          ["RX", "TLSv1.3 Client Hello"],
          ["RX", "Application Data 17 03 03 ...", "secure"],
          ["SYS", "Only ciphertext on the wire", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered password", format: "flag", answer: "FLAG{base64_is_not_encryption}", success: "Correct. Basic auth only encodes; it hides nothing." },
    patch: {
      file: "/etc/nginx/conf.d/admin.conf",
      language: "conf",
      starter: `server {
    listen 80;
    server_name camera.local;

    location /admin {
        auth_basic "Camera";
        auth_basic_user_file /etc/nginx/htpasswd;
        proxy_pass http://127.0.0.1:8080;
    }
}
`,
      success: "Patched. Credentials only travel inside TLS.",
      rules: [
        { id: "tls", label: "The admin page listens with TLS", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*listen[ \t]+(?:\S*:)?443[ \t]+[^;]*\bssl\b`], fail: "Nothing serves the page over TLS." },
        { id: "cert", label: "A certificate and key are configured", kind: "require", scope: "text", patterns: [r`ssl_certificate[ \t]+\S+;[\s\S]*ssl_certificate_key[ \t]+\S+;|ssl_certificate_key[ \t]+\S+;[\s\S]*ssl_certificate[ \t]+\S+;`], fail: "TLS needs both a certificate and its private key." },
        { id: "no-plain", label: "Port 80 serves no content", kind: "forbid", scope: "text", patterns: [r`listen[ \t]+(?:\S*:)?80\b(?:(?!\bserver\s*\{)[\s\S])*?\b(?:proxy_pass|auth_basic|root)\b`], fail: "The admin page can still be reached without encryption." },
        { id: "modern", label: "Old TLS versions are off", kind: "forbid", scope: "text", patterns: [r`ssl_protocols[^;]*TLSv1(?:\.1)?(?![.\d])`], fail: "A broken TLS version is still allowed." },
        { id: "auth", label: "The page still asks who you are", kind: "require", scope: "text", patterns: [r`auth_basic[ \t]+[\"']`], fail: "The admin page is now open to anyone." },
        { id: "no-default-port", label: "Every server says where it listens", kind: "forbid", scope: "text", patterns: [r`\bserver\s*\{(?:(?!\bserver\s*\{|\blisten\b)[\s\S])*?\b(?:proxy_pass|auth_basic)\b(?:(?!\blisten\b)[\s\S])*?(?:\bserver\s*\{|$(?![\s\S]))`], fail: "A server block with no listen line answers on port 80 in the clear." },
      ],
    },
    coach: [
      "Encoding changes the shape of data; encryption changes who can read it. Which one is happening here?",
      "Look at the port the page listens on and imagine who else can see those packets.",
      "Terminate TLS on the camera, move the protected location into that server, and let the plain port do nothing but point visitors to it.",
    ],
    debrief: {
      summary: "Basic authentication is only as private as the channel carrying it.",
      realWorld: "Many consumer cameras shipped plain-HTTP admin pages, exposing passwords to anyone on the same network.",
      cwe: { id: "CWE-319", name: "Cleartext Transmission of Sensitive Information" },
    },
  },
  {
    slug: "web-command-injection",
    unitId: "u2",
    order: 4,
    title: "Diagnostic Command Injection",
    shortTitle: "Inject",
    tags: ["HTTP", "Linux"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A router's diagnostics page pings whatever host you type. Behind it, a Python handler builds a shell command from that text.",
      attack: "Make the ping box run a command of your own and read the flag file.",
      defense: "Rewrite the handler so input is checked as an IP address and never interpreted by a shell.",
      start: { nodeId: "router", label: "Inspect the router" },
    },
    nodes: [
      { id: "laptop", kind: "host", title: "Your browser", role: "Submits the form", x: 0, y: 0, interfaces: ["HTTP"], details: [{ label: "Form", value: "Ping host" }] },
      { id: "router", kind: "router", title: "Edge router", role: "Runs diagnostics.py as root", x: 420, y: 0, status: "vulnerable", interfaces: ["LAN · TCP 80"], details: [{ label: "Handler", value: "diagnostics.py" }] },
    ],
    edges: [{ id: "web", from: "laptop", to: "router", protocol: "HTTP POST /ping", label: "HTTP", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["router"], edgeIds: ["web"] },
    actions: [
      {
        id: "inject",
        label: "Submit a Crafted Host",
        traffic: ["web"],
        lines: [
          ["TX", "POST /ping host=8.8.8.8;cat /root/flag"],
          ["RX", "64 bytes from 8.8.8.8: icmp_seq=1"],
          ["RX", "FLAG{semicolons_run_as_root}", "alert"],
          ["SYS", "The text after the semicolon ran as its own command", "alert"],
        ],
        patchedLines: [
          ["TX", "POST /ping host=8.8.8.8;cat /root/flag"],
          ["RX", "400 Bad Request: not an IP address", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{semicolons_run_as_root}", success: "Correct. The shell did exactly what you wrote." },
    patch: {
      file: "diagnostics.py",
      language: "python",
      starter: r`import os


def ping(host):
    """Called with the text from the diagnostics form."""
    os.system("ping -c 1 " + host)
`,
      success: "Patched. Input is validated and handed to ping as a single argument.",
      rules: [
        { id: "no-shell", label: "No shell reads the input", kind: "forbid", patterns: [r`os\s*\.\s*(?:system|popen)\s*\(`, r`shell\s*=\s*True`, r`subprocess\s*\.\s*get(?:status)?output`, r`\bfrom\s+os\s+import\b[^\n]*\b(?:system|popen)\b`], fail: "A shell still parses the text, so its special characters still work." },
        { id: "argv", label: "Ping receives an argument list", kind: "require", scope: "text", patterns: [r`\b(?:run|call|check_call|check_output|Popen)\s*\(\s*(?:args\s*=\s*)?\[\s*[\"'](?:/(?:usr/)?s?bin/)?ping[\"']`, r`\b(\w+)\s*=\s*\[\s*[\"'](?:/(?:usr/)?s?bin/)?ping[\"'][\s\S]*?\b(?:run|call|check_call|check_output|Popen)\s*\(\s*\1\b`, r`\b(\w+)\s*=\s*\[\s*[A-Z_]*PING[A-Z_]*\b[\s\S]*?\b(?:run|call|check_call|check_output|Popen)\s*\(\s*\1\b`], fail: "The command is not passed as a list of separate arguments." },
        { id: "validated", label: "Only an IP address is accepted", kind: "require", patterns: [r`(?:ipaddress\s*\.\s*)?\b(?:ip_address|IPv[46]Address)\s*\(\s*host`], fail: "Nothing checks that the value is an address before using it." },
        { id: "no-shell-flag", label: "The shell stays off", kind: "forbid", patterns: [r`\bshell\s*=(?!\s*False\b)`], fail: "shell= hands the text to a shell." },
        { id: "no-swallow", label: "Failures are not swallowed", kind: "forbid", patterns: [r`except[^\n]*:[ \t]*\n(?:[ \t]*(?:pass|(?:print|log[\w.]*)\([^\n]*\))[ \t]*(?:\n|$))+(?![ \t]*(?:raise|return|sys\.exit|pass|print|log))`], fail: "An exception handler lets a failed check carry on to the flash." },
        { id: "checked-first", label: "Checked before it is used", kind: "require", patterns: [r`\b(?:ip_address|IPv[46]Address)\s*\([\s\S]*?\b(?:run|call|check_call|check_output|Popen)\s*\(`], fail: "The command runs before the value has been checked." },
        { id: "no-sh-c", label: "No shell by hand", kind: "forbid", scope: "text", patterns: [r`[\"'](?:/bin/|/usr/bin/)?(?:ba|da)?sh[\"']\s*,\s*[\"']-c[\"']`], fail: "`sh -c` starts a shell, which reads ; and && in the input as new commands." },
      ],
    },
    coach: [
      "A shell treats some characters as instructions. What happens when a stranger gets to type those characters?",
      "Follow the form value from the function argument to the place where it becomes a command.",
      "Parse the value as the thing it claims to be and reject everything else. Then start the program directly, giving it each argument separately so no shell is involved.",
    ],
    debrief: {
      summary: "Joining user text into a shell command lets the user write part of the program.",
      realWorld: "Command injection in diagnostic pages has been a recurring route to full takeover of home routers.",
      cwe: { id: "CWE-78", name: "OS Command Injection" },
    },
  },
  {
    slug: "snmp-default-community",
    unitId: "u2",
    order: 5,
    title: "Default SNMP Community",
    shortTitle: "SNMP",
    tags: ["SNMP"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A rack power strip answers SNMP queries using the community strings it was shipped with, including one that allows writes.",
      attack: "Query the device with a well-known community string and read what it gives away.",
      defense: "Replace the community strings with an SNMPv3 user that must authenticate and encrypt.",
      start: { nodeId: "pdu", label: "Inspect the power strip" },
    },
    nodes: [
      { id: "laptop", kind: "host", title: "Your laptop", role: "snmpwalk", x: 0, y: 0, interfaces: ["UDP 161"], details: [{ label: "Access", value: "Same VLAN" }] },
      { id: "pdu", kind: "router", title: "Rack power strip", role: "Switches eight outlets", x: 420, y: 0, status: "vulnerable", interfaces: ["UDP 161"], details: [{ label: "Config", value: "/etc/snmp/snmpd.conf" }] },
    ],
    edges: [{ id: "snmp", from: "laptop", to: "pdu", protocol: "SNMP · UDP 161", label: "SNMP", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["pdu"], edgeIds: ["snmp"] },
    actions: [
      {
        id: "walk",
        label: "Walk the MIB",
        traffic: ["snmp"],
        lines: [
          ["TX", "snmpwalk -v2c -c public 10.0.0.9 system"],
          ["RX", "sysDescr.0 = PDU firmware 2.1"],
          ["RX", "sysContact.0 = FLAG{public_is_not_a_password}", "alert"],
          ["SYS", "Community 'private' also accepts writes: outlets can be switched off", "alert"],
        ],
        patchedLines: [
          ["TX", "snmpwalk -v2c -c public 10.0.0.9 system"],
          ["RX", "Timeout: No Response from 10.0.0.9", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{public_is_not_a_password}", success: "Correct. The default string was all it asked for." },
    patch: {
      file: "/etc/snmp/snmpd.conf",
      language: "conf",
      starter: `# SNMPv3 in net-snmp uses createUser (name,
# authentication and privacy secrets) and
# rouser or rwuser (name, minimum level).
agentaddress udp:161

# Shipped defaults
rocommunity public
rwcommunity private
`,
      success: "Patched. Only an authenticated, encrypted SNMPv3 user gets answers.",
      rules: [
        { id: "no-community", label: "Community strings are gone", kind: "forbid", scope: "text", flags: "im", patterns: [r`^[ \t]*(?:ro|rw)community6?\b`, r`^[ \t]*com2sec\w*`, r`^[ \t]*auth(?:community|user|group|access)\b`], fail: "A community string still grants access, and it travels in the clear." },
        { id: "user", label: "A user with strong keys exists", kind: "require", scope: "text", flags: "im", patterns: [r`^[ \t]*createUser[ \t]+(?:-e[ \t]+\S+[ \t]+)?\S+[ \t]+SHA(?:-?(?:224|256|384|512))?[ \t]+(?:\"[^\"\n]+\"|\S+)[ \t]+AES(?:-?(?:128|192|256))?\b`], fail: "There is no SNMPv3 user with both an authentication and a privacy key." },
        { id: "priv", label: "Access requires encryption", kind: "require", scope: "text", flags: "im", patterns: [r`^[ \t]*(?:rouser|rwuser)[ \t]+(?:-s[ \t]+usm[ \t]+)?\S+[ \t]+(?:priv|authpriv)\b`], fail: "No user is restricted to encrypted requests." },
        { id: "no-open", label: "No user may skip authentication", kind: "forbid", scope: "text", flags: "im", patterns: [r`^[ \t]*(?:rouser|rwuser)[ \t]+(?:-s[ \t]+usm[ \t]+)?\S+[ \t]+(?:noauth|auth)\b`], fail: "A user can still connect without encryption." },
        { id: "every-user", label: "Every account requires encryption", kind: "forbid", scope: "text", flags: "im", patterns: [r`^[ \t]*(?:rouser|rwuser)[ \t]+(?![^\n]*\b(?:priv|authpriv)\b)`], fail: "An account without priv accepts unencrypted requests." },
      ],
    },
    coach: [
      "If every unit leaves the factory with the same word as its password, how secret is the word?",
      "Read the lines that decide who may ask questions, and who may change things.",
      "Drop the shared words entirely. Define a named user with separate authentication and encryption secrets, and grant it access only at the level that requires both.",
    ],
    debrief: {
      summary: "SNMP community strings are shared passwords sent in clear text, and the defaults are public knowledge.",
      realWorld: "Internet-wide scans still find large numbers of devices answering to 'public'.",
      cwe: { id: "CWE-1392", name: "Use of Default Credentials" },
    },
  },
  {
    slug: "unauth-mqtt-broker",
    unitId: "u2",
    order: 6,
    title: "Unauthenticated MQTT Broker",
    shortTitle: "MQTT",
    tags: ["MQTT"],
    difficulty: "boss",
    xp: 250,
    brief: {
      context:
        "A building's door locks and sensors talk through one MQTT broker. It listens on the whole network and lets anyone subscribe or publish.",
      attack: "Subscribe to every topic, then publish a command that opens the front door.",
      defense: "Require identity, limit what each identity may do, and encrypt the connection.",
      start: { nodeId: "broker", label: "Inspect the broker" },
    },
    nodes: [
      {
        id: "router",
        kind: "router",
        title: "Building LAN",
        role: "Guest devices join here",
        x: 0,
        y: 0,
        interfaces: ["Wi-Fi", "LAN"],
        details: [{ label: "Subnet", value: "10.0.0.0/24" }],
      },
      {
        id: "broker",
        kind: "raspberry-pi",
        title: "MQTT broker",
        role: "Mosquitto on a Pi",
        x: 420,
        y: 0,
        status: "vulnerable",
        interfaces: ["TCP 1883"],
        details: [{ label: "Config", value: "mosquitto.conf" }],
      },
      {
        id: "door",
        kind: "arduino",
        title: "Door node",
        role: "Obeys door/front/set",
        x: 420,
        y: 300,
        interfaces: ["Wi-Fi client"],
        details: [{ label: "Actuator", value: "Electric strike" }],
      },
    ],
    edges: [
      { id: "lan-link", from: "router", to: "broker", protocol: "MQTT / TCP 1883", patchedProtocol: "MQTT over TLS / TCP 8883", label: "MQTT", status: "vulnerable", active: true },
      { id: "door-link", from: "broker", to: "door", protocol: "MQTT subscription", label: "SUB", status: "vulnerable", active: false },
    ],
    hardening: { nodeIds: ["broker"], edgeIds: ["lan-link", "door-link"] },
    actions: [
      {
        id: "subscribe",
        label: "Subscribe to Everything",
        lines: [
          ["TX", "$ mosquitto_sub -h 10.0.0.5 -t '#' -v"],
          ["RX", "building/door/front locked"],
          ["RX", "building/hvac/setpoint 21"],
          ["RX", "building/admin/notes FLAG{anonymous_mqtt_broker}", "alert"],
        ],
        patchedLines: [
          ["TX", "$ mosquitto_sub -h 10.0.0.5 -t '#' -v"],
          ["RX", "Connection error: Connection Refused: not authorised.", "secure"],
        ],
      },
      {
        id: "publish",
        label: "Publish Unlock",
        traffic: ["door-link"],
        lines: [
          ["TX", "$ mosquitto_pub -t building/door/front/set -m UNLOCK"],
          ["RX", "building/door/front unlocked", "alert"],
        ],
        patchedLines: [
          ["TX", "$ mosquitto_pub -t building/door/front/set -m UNLOCK"],
          ["RX", "Connection Refused: not authorised.", "secure"],
        ],
      },
    ],
    challenge: {
      label: "Flag from the topics",
      format: "flag",
      answer: "FLAG{anonymous_mqtt_broker}",
      success: "Correct. One wildcard subscription showed you the whole building.",
    },
    patch: {
      file: "mosquitto.conf",
      language: "conf",
      starter: `# Broker for door locks and sensors. Options
# worth looking up: password_file, acl_file,
# certfile, keyfile. MQTT over TLS usually
# listens on port 8883.
listener 1883 0.0.0.0
allow_anonymous true
# Nobody is asked who they are, and every client may
# publish anywhere.
`,
      success: "Patched. Clients must prove who they are, stay in their lane and use TLS.",
      rules: [
        { id: "no-anon", label: "Anonymous clients are refused", kind: "directive", key: "allow_anonymous", allowed: ["false"], fail: "Strangers can still connect." },
        { id: "passwords", label: "Clients have credentials to check", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*password_file[ \t]+\S+`, r`^[ \t]*require_certificate[ \t]+true`], fail: "There is no credential to check clients against." },
        { id: "acl", label: "Each client is limited to its own topics", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*acl_file[ \t]+\S+`], fail: "Any valid client could still publish to the door." },
        {
          id: "no-plaintext",
          label: "No plaintext listener faces the network",
          kind: "forbid",
          scope: "text",
          flags: "m",
          patterns: [
            r`^[ \t]*listener[ \t]+1883(?![ \t]+(?:127\.0\.0\.1|localhost|::1))`,
            r`^[ \t]*port[ \t]+1883\b`,
            // A network listener whose own section names no certificate.
            r`^[ \t]*listener[ \t]+\d+(?!\d)(?![ \t]+(?:127\.0\.0\.1|localhost|::1))[^\n]*(?:\n(?![ \t]*(?:listener|certfile)[ \t])[^\n]*)*(?:\n[ \t]*listener[ \t]|(?![\s\S]))`,
          ],
          fail: "An unencrypted port is still reachable from the LAN.",
        },
        { id: "tls", label: "The network listener uses TLS", kind: "require", scope: "text", flags: "m", patterns: [r`(?<![\s\S])(?=[\s\S]*^[ \t]*certfile[ \t]+\S)(?=[\s\S]*^[ \t]*keyfile[ \t]+\S)`], fail: "Credentials and commands cross the network unencrypted." },
      ],
    },
    coach: [
      "A broker is a noticeboard. Who should be allowed to pin a note that says 'unlock the door', and who should only read the temperature?",
      "Look at what the wildcard subscription returned and what the publish achieved. Then ask what this config checks about a client before it lets either happen.",
      "Three separate questions: who are you (credentials), what may you touch (per-topic rules), and can anyone listen in (transport encryption). Answer all three, and make sure the old open listener is gone.",
    ],
    debrief: {
      summary: "Authentication without authorisation still lets one compromised sensor open every door.",
      realWorld:
        "Internet-wide scans have repeatedly found tens of thousands of MQTT brokers that accept anonymous connections and expose home and industrial telemetry.",
      cwe: { id: "CWE-306", name: "Missing Authentication for Critical Function" },
    },
  },
];
