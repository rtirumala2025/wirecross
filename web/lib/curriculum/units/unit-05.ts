/** Unit 5: RF, BLE & Wireless. Plain data; see docs/LAB_AUTHORING_GUIDE.md. */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

export const labs: LabSpec[] = [
  {
    slug: "ble-open-gatt",
    unitId: "u5",
    order: 1,
    title: "Open BLE GATT",
    shortTitle: "BLE",
    tags: ["BLE"],
    difficulty: "intro",
    xp: 100,
    brief: {
      context: "A Bluetooth bike lock exposes its unlock and owner-secret characteristics to any phone in range.",
      attack: "Connect without pairing, read the owner secret and write the unlock value.",
      defense: "Require authenticated, encrypted access to every sensitive characteristic.",
      start: { nodeId: "lock", label: "Inspect the lock" },
    },
    nodes: [
      { id: "phone", kind: "host", title: "Your BLE adapter", role: "Within radio range", x: 0, y: 0, interfaces: ["hci0"], details: [{ label: "Tool", value: "gatttool" }] },
      { id: "lock", kind: "arduino", title: "Bike lock", role: "BLE peripheral", x: 420, y: 0, status: "vulnerable", interfaces: ["BLE 4.2"], details: [{ label: "GATT table", value: "gatt.conf" }] },
    ],
    edges: [{ id: "ble-link", from: "phone", to: "lock", protocol: "Bluetooth Low Energy", label: "BLE", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["lock"], edgeIds: ["ble-link"] },
    actions: [
      {
        id: "scan",
        label: "Scan Advertisements",
        lines: [["RX", "ADV AA:4F:9C:12:7D:01 SmartBikeLock", "warn"]],
        patchedLines: [["RX", "ADV AA:4F:9C:12:7D:01 SmartBikeLock"]],
      },
      {
        id: "read",
        label: "Read Characteristics",
        lines: [
          ["TX", "char-read-uuid owner_secret"],
          ["RX", "FLAG{gatt_open_to_all}", "alert"],
        ],
        patchedLines: [
          ["TX", "char-read-uuid owner_secret"],
          ["RX", "ATT error 0x05: insufficient authentication", "secure"],
        ],
      },
      {
        id: "write",
        label: "Write Unlock",
        lines: [
          ["TX", "char-write-req unlock 01"],
          ["RX", "LOCK: open", "alert"],
        ],
        patchedLines: [
          ["TX", "char-write-req unlock 01"],
          ["RX", "ATT error 0x05: insufficient authentication", "secure"],
        ],
      },
    ],
    challenge: { label: "Owner secret", format: "flag", answer: "FLAG{gatt_open_to_all}", success: "Correct. No pairing, no questions asked." },
    patch: {
      file: "gatt.conf",
      language: "conf",
      starter: `# Pairing and attribute permissions.
# pairing: just_works, passkey,
#   numeric_comparison
# permissions: none, read, write,
#   read_authenticated, write_authenticated
pairing = just_works
bonding = false
char.unlock.permissions = write
char.owner_secret.permissions = read
`,
      success: "Patched. Only a bonded, authenticated owner can read or unlock.",
      rules: [
        { id: "pairing", label: "Pairing resists a man in the middle", kind: "directive", key: "pairing", allowed: ["passkey", "numeric_comparison", "oob"], fail: "This pairing method cannot tell the owner from anyone else." },
        { id: "bonding", label: "The owner is remembered", kind: "directive", key: "bonding", allowed: ["true", "yes", r`1`], fail: "Keys are not stored between connections." },
        { id: "unlock", label: "Unlock requires authentication", kind: "directive", key: "char.unlock.permissions", allowed: ["write_authenticated", "write_encrypted_mitm"], fail: "Any connected device can write the unlock value." },
        { id: "secret", label: "The owner secret is not openly readable", kind: "directive", key: "char.owner_secret.permissions", allowed: ["none", "read_authenticated", "read_encrypted_mitm"], fail: "Secret still readable over the air." },
      ],
    },
    coach: [
      "A radio reaches through walls. If anyone can walk up and talk to the lock, what must the lock ask before it listens?",
      "Compare what each action needed from you, which was nothing. The config has one setting for how devices pair and one permission per characteristic.",
      "Choose a pairing method where the person confirms something out of band, remember the bond, and put authenticated access on each sensitive attribute. Pairing alone protects nothing if permissions stay open.",
    ],
    debrief: {
      summary: "BLE security is opt-in per attribute. Defaults and 'Just Works' pairing leave a device open.",
      realWorld: "Several consumer smart locks, including an early Tapplock model, were shown to unlock for nearby attackers over weak BLE designs.",
      cwe: { id: "CWE-306", name: "Missing Authentication for Critical Function" },
    },
  },
  {
    slug: "wifi-default-ap",
    unitId: "u5",
    order: 2,
    title: "Default Wi-Fi Access Point",
    shortTitle: "Wi-Fi",
    tags: ["Wi-Fi"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A smart hub runs its own setup network with the passphrase printed in the public manual, WPS on and management frames unprotected.",
      attack: "Join with the factory passphrase, then knock the owner's phone off the network.",
      defense: "Set a strong unique passphrase, disable WPS and protect management frames.",
      start: { nodeId: "hub", label: "Inspect the hub" },
    },
    nodes: [
      { id: "attacker", kind: "host", title: "Your laptop", role: "In the car park", x: 0, y: 0, interfaces: ["wlan0 monitor"], details: [{ label: "Tools", value: "aircrack-ng" }] },
      { id: "hub", kind: "router", title: "Smart hub AP", role: "SmartHub-Setup", x: 420, y: 0, status: "vulnerable", interfaces: ["2.4 GHz"], details: [{ label: "Config", value: "hostapd.conf" }] },
    ],
    edges: [{ id: "air", from: "attacker", to: "hub", protocol: "802.11 / WPA2-PSK", label: "WIFI", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["hub"], edgeIds: ["air"] },
    actions: [
      {
        id: "join",
        label: "Try the Factory Passphrase",
        lines: [
          ["TX", "join SmartHub-Setup psk=12345678"],
          ["RX", "CTRL-EVENT-CONNECTED", "warn"],
          ["RX", "GET http://192.168.4.1/ -> FLAG{default_psk_joined}", "alert"],
        ],
        patchedLines: [
          ["TX", "join SmartHub-Setup psk=12345678"],
          ["RX", "4-way handshake failed: wrong key", "secure"],
        ],
      },
      {
        id: "deauth",
        label: "Send Deauth Frames",
        lines: [
          ["TX", "deauth broadcast x64", "warn"],
          ["RX", "owner-phone disconnected", "alert"],
        ],
        patchedLines: [
          ["TX", "deauth broadcast x64", "warn"],
          ["RX", "Unprotected management frame ignored", "secure"],
        ],
      },
    ],
    challenge: { label: "Flag from the hub page", format: "flag", answer: "FLAG{default_psk_joined}", success: "Correct. A passphrase in the manual is not a secret." },
    patch: {
      file: "hostapd.conf",
      language: "conf",
      starter: `# wps_state: 0 turns WPS off.
# ieee80211w: 0 off, 1 optional, 2 required.
interface=wlan0
ssid=SmartHub-Setup
wpa=2
wpa_key_mgmt=WPA-PSK
wpa_passphrase=12345678
wps_state=2
ieee80211w=0
`,
      success: "Patched. The network has its own strong key and resists kicks.",
      rules: [
        { id: "wpa", label: "Traffic is encrypted with WPA2 or newer", kind: "directive", key: "wpa", allowed: ["2"], fail: "Legacy or no encryption." },
        {
          id: "passphrase",
          label: "The passphrase is long and not a factory default",
          kind: "require",
          scope: "text",
          flags: "i",
          patterns: [r`^(?![\s\S]*(?:wpa_passphrase|sae_password)=(?:[^\n]{0,11}(?:\n|$)|\d+(?:\n|$)|(?:password|smarthub|admin|qwerty|1234)))(?=[\s\S]*(?:wpa_passphrase|sae_password)=\S)`],
          fail: "The passphrase is short, common or missing.",
        },
        { id: "wps", label: "WPS is disabled", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*wps_state=[12]`], fail: "WPS offers a second, weaker way in." },
        { id: "pmf", label: "Management frames are protected", kind: "directive", key: "ieee80211w", allowed: ["2"], fail: "Anyone can forge a disconnect." },
        { id: "no-weak", label: "No weak ciphers or open access", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*(?:rsn|wpa)_pairwise=[^\n]*TKIP`, r`^[ \t]*wpa_key_mgmt=[^\n]*\bNONE\b`, r`^[ \t]*(?:wpa_passphrase|sae_password)=(.)\1{7,}[ \t]*$`], fail: "TKIP, open key management or a one-character passphrase can all be broken." },
      ],
    },
    coach: [
      "The Wi-Fi passphrase is the front door key. If every house has the same one and it is printed on the box, what is it protecting?",
      "Watch both actions: one gets you in, the other throws someone out without any key at all. Each corresponds to a different setting in the access point config.",
      "Use a long per-device secret, remove side doors that bypass it, and require the access point and clients to authenticate management messages.",
    ],
    debrief: {
      summary: "A strong protocol with a public passphrase is no protection, and WPS or unprotected frames undo the rest.",
      realWorld: "Setup access points with shared default passphrases are a recurring finding in consumer IoT, and the WPS PIN method has been brute-forceable since 2011.",
      cwe: { id: "CWE-1393", name: "Use of Default Password" },
    },
  },
  {
    slug: "ble-just-works",
    unitId: "u5",
    order: 3,
    title: "BLE Just Works Pairing",
    shortTitle: "Pairing",
    tags: ["BLE"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A smart padlock encrypts its Bluetooth link, but pairs with the Just Works method because it claims to have no screen or buttons. It does have a keypad.",
      attack: "Sit between the phone and the padlock during pairing and read the unlock secret.",
      defense: "Configure pairing so a person has to confirm it, and require that of the unlock characteristic.",
      start: { nodeId: "lock", label: "Inspect the padlock" },
    },
    nodes: [
      { id: "phone", kind: "host", title: "Owner's phone", role: "Pairs with the lock", x: 0, y: 0, interfaces: ["BLE central"], details: [{ label: "App", value: "Vendor app" }] },
      { id: "lock", kind: "arduino", title: "Smart padlock", role: "BLE peripheral with keypad", x: 420, y: 0, status: "vulnerable", interfaces: ["BLE 5", "Keypad"], details: [{ label: "Config", value: "ble.conf" }] },
      { id: "relay", kind: "logic-probe", title: "Relay radio", role: "Man in the middle", x: 0, y: 300, interfaces: ["2.4 GHz"], details: [{ label: "Access", value: "Active" }] },
    ],
    edges: [
      { id: "ble", from: "phone", to: "lock", protocol: "BLE · LE pairing", label: "BLE", status: "vulnerable", active: true },
      { id: "mitm", from: "phone", to: "relay", protocol: "Spoofed peripheral", label: "Relay" },
    ],
    hardening: { nodeIds: ["lock"], edgeIds: ["ble"] },
    actions: [
      {
        id: "mitm",
        label: "Relay the Pairing",
        traffic: ["ble"],
        lines: [
          ["SYS", "Advertising as the padlock"],
          ["RX", "Pairing Request io=NoInputNoOutput mitm=0", "warn"],
          ["RX", "Just Works: no value to compare, key accepted", "warn"],
          ["RX", "write unlock: FLAG{just_works_for_anyone}", "alert"],
        ],
        patchedLines: [
          ["SYS", "Advertising as the padlock"],
          ["RX", "Pairing requires a passkey typed on the keypad"],
          ["RX", "Passkey check failed, pairing aborted", "secure"],
        ],
      },
    ],
    challenge: { label: "Captured secret", format: "flag", answer: "FLAG{just_works_for_anyone}", success: "Correct. Encryption without authentication protected nothing from you." },
    patch: {
      file: "ble.conf",
      language: "conf",
      starter: `# Pairing settings. Just Works is frictionless.
# Other io_capability values: DisplayOnly,
# DisplayYesNo, KeyboardOnly, KeyboardDisplay.
# unlock.permission: also open, authenticated.
io_capability = NoInputNoOutput
mitm_protection = false
secure_connections = false
bonding = true
unlock.permission = encrypted
`,
      success: "Patched. A relay cannot complete pairing without the person at the lock.",
      rules: [
        { id: "io", label: "The lock declares its real input", kind: "directive", key: "io_capability", allowed: ["keyboardonly", "keyboarddisplay", r`keyboard_display`, r`keyboard_only`], fail: "Claiming no input or output forces the unauthenticated method." },
        { id: "mitm", label: "Man-in-the-middle protection is required", kind: "directive", key: "mitm_protection", allowed: ["true", "yes", "required", "1", "enabled", "on"], fail: "Pairing still accepts an unauthenticated key." },
        { id: "lesc", label: "LE Secure Connections is used", kind: "directive", key: "secure_connections", allowed: ["true", "yes", "only", "required", "1", "enabled", "on"], fail: "Legacy pairing keys can be cracked from a capture." },
        { id: "perm", label: "Unlocking needs an authenticated link", kind: "directive", key: "unlock.permission", allowed: ["authenticated", "encrypted-authenticated", "lesc-authenticated", "encrypted_authenticated", "lesc_authenticated"], fail: "Any encrypted link, even an unauthenticated one, may still unlock." },
      ],
    },
    coach: [
      "Encryption says nobody else can listen. Does it say anything about who is on the other end?",
      "Check what the padlock claims about its own buttons and screen, and what that claim forces pairing to do.",
      "Tell the stack what input really exists, insist on protection against interception with modern pairing, and have the sensitive characteristic refuse links that were never authenticated.",
    ],
    debrief: {
      summary: "Just Works pairing encrypts to whoever answers first.",
      realWorld: "Researchers have opened commercial BLE locks by relaying or downgrading their pairing.",
      cwe: { id: "CWE-300", name: "Channel Accessible by Non-Endpoint" },
    },
  },
  {
    slug: "wifi-deauth",
    unitId: "u5",
    order: 4,
    title: "Deauthentication Flood",
    shortTitle: "Deauth",
    tags: ["Wi-Fi"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A workshop's wireless cameras drop off the network whenever an attacker sends forged disconnect frames. The access point runs WPA2 without protected management frames.",
      attack: "Forge a deauthentication frame and capture the handshake when the camera reconnects.",
      defense: "Require protected management frames and move to WPA3 authentication.",
      start: { nodeId: "ap", label: "Inspect the access point" },
    },
    nodes: [
      { id: "ap", kind: "router", title: "Access point", role: "hostapd", x: 0, y: 0, status: "vulnerable", interfaces: ["2.4 GHz"], details: [{ label: "Config", value: "hostapd.conf" }] },
      { id: "cam", kind: "raspberry-pi", title: "Wireless camera", role: "Station", x: 420, y: 0, interfaces: ["WLAN0"], details: [{ label: "Stream", value: "RTSP" }] },
      { id: "attacker", kind: "host", title: "Your adapter", role: "Frame injection", x: 0, y: 300, interfaces: ["Monitor mode"], details: [{ label: "Access", value: "No password" }] },
    ],
    edges: [
      { id: "wlan", from: "ap", to: "cam", protocol: "802.11 · WPA2-PSK", patchedProtocol: "802.11 · WPA3-SAE", label: "Wi-Fi", status: "vulnerable", active: true },
      { id: "inject", from: "ap", to: "attacker", protocol: "Injected frames", label: "Deauth" },
    ],
    hardening: { nodeIds: ["ap"], edgeIds: ["wlan"] },
    actions: [
      {
        id: "deauth",
        label: "Send Deauth Frames",
        traffic: ["wlan"],
        lines: [
          ["TX", "deauth src=AP dst=camera reason=7"],
          ["RX", "camera disconnected", "alert"],
          ["RX", "EAPOL handshake captured on reconnect", "alert"],
          ["SYS", "Offline guess succeeded: FLAG{management_frames_unsigned}", "alert"],
        ],
        patchedLines: [
          ["TX", "deauth src=AP dst=camera reason=7"],
          ["RX", "camera: MIC invalid, frame discarded", "secure"],
          ["SYS", "SAE leaves nothing to guess offline", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{management_frames_unsigned}", success: "Correct. One unsigned frame started the whole chain." },
    patch: {
      file: "/etc/hostapd/hostapd.conf",
      language: "conf",
      starter: `ssid=workshop-cameras
wpa=2
wpa_key_mgmt=WPA-PSK
rsn_pairwise=CCMP
wpa_passphrase=\${WIFI_PASSPHRASE}
ieee80211w=0
`,
      success: "Patched. Forged disconnects are discarded and captures can't be brute-forced offline.",
      rules: [
        { id: "pmf", label: "Management frames are protected", kind: "directive", key: "ieee80211w", allowed: ["2"], fail: "Stations still obey unsigned disconnect frames. Optional protection is not enough." },
        { id: "sae", label: "Only WPA3 authentication is offered", kind: "directive", key: "wpa_key_mgmt", allowed: ["sae", "sae ft-sae", "ft-sae sae"], fail: "A pre-shared key handshake can be guessed offline. WPA3-Personal is wpa_key_mgmt=SAE." },
        { id: "rsn", label: "Traffic stays encrypted with AES", kind: "directive", key: "rsn_pairwise", allowed: ["ccmp", "gcmp", "ccmp gcmp", "gcmp-256", "ccmp-256"], fail: "A weak or missing cipher is configured." },
        { id: "secret", label: "The network still has a password", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*(?:sae_password|wpa_passphrase)=\S+`], fail: "No password is configured." },
        { id: "encrypted", label: "The network stays encrypted", kind: "directive", key: "wpa", allowed: ["2"], fail: "Keep wpa=2. wpa=3 turns the old WPA1 back on; WPA3 is chosen with wpa_key_mgmt." },
      ],
    },
    coach: [
      "If anyone can shout 'class dismissed' in the teacher's voice, what happens to the class?",
      "Look at whether the disconnect message itself is checked, and at which handshake is replayed when the camera returns.",
      "Make protected management frames mandatory rather than optional, and use an authentication method where a captured exchange cannot be tested against a word list.",
    ],
    debrief: {
      summary: "Without management frame protection, anyone in range can disconnect clients at will.",
      realWorld: "Deauthentication floods are used to knock wireless security cameras offline; WPA3 makes protected management frames mandatory.",
      cwe: { id: "CWE-306", name: "Missing Authentication for Critical Function" },
    },
  },
  {
    slug: "mac-allowlist-bypass",
    unitId: "u5",
    order: 5,
    title: "MAC Allowlist Bypass",
    shortTitle: "MAC",
    tags: ["Wi-Fi"],
    difficulty: "boss",
    xp: 250,
    brief: {
      context: "A workshop machine network is open, with no encryption. Its only protection is a list of allowed MAC addresses.",
      attack: "Watch the air for an allowed address, clone it and walk in.",
      defense: "Require WPA3 (SAE) or 802.1X with protected management frames, and isolate clients.",
      start: { nodeId: "ap", label: "Inspect the access point" },
    },
    nodes: [
      { id: "cnc", kind: "arduino", title: "CNC controller", role: "Allowed client", x: 0, y: 0, interfaces: ["Wi-Fi"], details: [{ label: "MAC", value: "Broadcast in every frame" }] },
      { id: "ap", kind: "router", title: "Machine AP", role: "Workshop-Machines", x: 420, y: 0, status: "vulnerable", interfaces: ["2.4 GHz"], details: [{ label: "Config", value: "hostapd.conf" }] },
      { id: "attacker", kind: "host", title: "Your laptop", role: "Monitor mode", x: 420, y: 300, interfaces: ["wlan0"], details: [{ label: "Tools", value: "airodump-ng, ip" }] },
    ],
    edges: [
      { id: "client-link", from: "cnc", to: "ap", protocol: "Open Wi-Fi", patchedProtocol: "Authenticated Wi-Fi", label: "OPEN", status: "vulnerable", active: true },
      { id: "intruder-link", from: "ap", to: "attacker", protocol: "Spoofed association", label: "SPOOF", active: false },
    ],
    hardening: { nodeIds: ["ap"], edgeIds: ["client-link"] },
    actions: [
      {
        id: "listen",
        label: "Listen in Monitor Mode",
        capture: { key: "mac", value: "3C:71:BF:22:9A:10", patchedValue: "3C:71:BF:22:9A:10" },
        lines: [
          ["RX", "DATA 3C:71:BF:22:9A:10 -> AP  G0 X10 Y40", "warn"],
          ["SYS", "An allowed address, in the clear", "warn"],
        ],
        patchedLines: [
          ["RX", "DATA 3C:71:BF:22:9A:10 -> AP  [encrypted]", "secure"],
          ["SYS", "The address is visible, but it no longer grants anything", "secure"],
        ],
      },
      {
        id: "clone",
        label: "Clone the Address",
        needs: { key: "mac", message: "No address seen yet. Listen first." },
        traffic: ["intruder-link"],
        lines: [
          ["TX", "ip link set wlan0 address {mac}"],
          ["RX", "AP: station associated", "warn"],
          ["RX", "GET /machines -> FLAG{mac_is_just_a_label}", "alert"],
        ],
        patchedLines: [
          ["TX", "ip link set wlan0 address {mac}"],
          ["RX", "AP: SAE authentication failed", "secure"],
        ],
      },
    ],
    challenge: { label: "Flag from the machine panel", format: "flag", answer: "FLAG{mac_is_just_a_label}", success: "Correct. An address is a name tag anyone can print." },
    patch: {
      file: "hostapd.conf",
      language: "conf",
      starter: `interface=wlan0
ssid=Workshop-Machines
wpa=0
macaddr_acl=1
accept_mac_file=/etc/hostapd/allowed.macs
ap_isolate=0
ieee80211w=0
`,
      success: "Patched. Joining now takes a secret, not a copied address.",
      rules: [
        { id: "encrypted", label: "The network is encrypted", kind: "directive", key: "wpa", allowed: ["2"], fail: "Everything is still sent in the open." },
        { id: "auth-method", label: "Clients authenticate cryptographically", kind: "directive", key: "wpa_key_mgmt", allowed: ["sae", "wpa-eap", "wpa-eap-sha256"], fail: "A WPA2-PSK handshake can be captured and guessed offline. Use SAE (WPA3) or WPA-EAP." },
        {
          id: "credential",
          label: "A real credential or auth server is configured",
          kind: "require",
          scope: "text",
          flags: "im",
          patterns: [
            r`(?<![\s\S])(?=[\s\S]*^[ \t]*wpa_key_mgmt[ \t]*=[ \t]*SAE\b)(?=[\s\S]*^[ \t]*(?:sae_password|wpa_passphrase)=(?!password|smarthub|admin|qwerty|1234)(?!\d+[ \t]*$)[^\n]{12,})`,
            r`(?<![\s\S])(?=[\s\S]*^[ \t]*wpa_key_mgmt[ \t]*=[ \t]*WPA-EAP)(?=[\s\S]*^[ \t]*auth_server_addr=\S+)`,
          ],
          fail: "There is nothing strong to check clients against.",
        },
        { id: "pmf", label: "Management frames are required to be protected", kind: "directive", key: "ieee80211w", allowed: ["2"], fail: "Clients can be impersonated or kicked with forged frames." },
        { id: "isolate", label: "Clients cannot reach each other", kind: "directive", key: "ap_isolate", allowed: ["1"], fail: "One intruder can attack every machine." },
      ],
    },
    coach: [
      "A guest list checked by name tag only: what stops someone reading a tag and making their own? What could a guest prove without ever saying it aloud?",
      "See what was visible from outside the network before you joined it. Then check which settings decide encryption and how a station proves itself.",
      "Make joining depend on a secret that never crosses the air, require protected management frames, and separate clients so one foothold does not reach everything. The address list may stay as inventory, never as proof.",
    ],
    debrief: {
      summary: "MAC addresses are public identifiers that software can change. They cannot authenticate anything.",
      realWorld: "Address filtering is defeated with a single interface command, which is why enterprise networks use 802.1X or per-device keys.",
      cwe: { id: "CWE-290", name: "Authentication Bypass by Spoofing" },
    },
  },
];
