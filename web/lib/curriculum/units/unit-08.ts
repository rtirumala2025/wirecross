/** Unit 8: Cloud-to-Edge IoT Security. Plain data; see docs/LAB_AUTHORING_GUIDE.md. */
import type { LabSpec } from "@/lib/engine/types";

/** Keeps backslashes in code and regex strings literal. */
const r = String.raw;

export const labs: LabSpec[] = [
  {
    slug: "device-shadow-injection",
    unitId: "u8",
    order: 1,
    title: "Device Shadow Injection",
    shortTitle: "Shadow",
    tags: ["MQTT", "Cloud"],
    difficulty: "intro",
    xp: 100,
    brief: {
      context: "Door locks sync their desired state through a cloud device shadow. Every device certificate carries a policy that may publish to any lock's shadow.",
      attack: "Using the certificate from a cheap sensor, tell the front door to unlock.",
      defense: "Restrict each certificate to its own thing name for connecting, publishing and subscribing.",
      start: { nodeId: "cloud", label: "Inspect the broker" },
    },
    nodes: [
      { id: "sensor", kind: "arduino", title: "Window sensor", role: "Certificate you extracted", x: 0, y: 0, interfaces: ["MQTT TLS"], details: [{ label: "Thing", value: "window-07" }] },
      { id: "cloud", kind: "service", title: "IoT broker", role: "Device shadows", x: 420, y: 0, status: "vulnerable", interfaces: ["TCP 8883"], details: [{ label: "Policy", value: "device-policy" }] },
      { id: "lock", kind: "raspberry-pi", title: "Front door lock", role: "Obeys its shadow", x: 420, y: 300, interfaces: ["MQTT TLS"], details: [{ label: "Thing", value: "front-door" }] },
    ],
    edges: [
      { id: "publish", from: "sensor", to: "cloud", protocol: "MQTT over TLS", label: "MQTT", status: "vulnerable", active: true },
      { id: "desired", from: "cloud", to: "lock", protocol: "Shadow delta", label: "Shadow" },
    ],
    hardening: { nodeIds: ["cloud"], edgeIds: ["publish"] },
    actions: [
      {
        id: "inject",
        label: "Publish to the Door",
        traffic: ["publish", "desired"],
        lines: [
          ["TX", "PUB $aws/things/front-door/shadow/update"],
          ["TX", "{\"state\":{\"desired\":{\"lock\":\"open\"}}}"],
          ["RX", "PUBACK", "warn"],
          ["RX", "front-door: unlocked  FLAG{every_shadow_was_writable}", "alert"],
        ],
        patchedLines: [
          ["TX", "PUB $aws/things/front-door/shadow/update"],
          ["RX", "disconnected: not authorized", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{every_shadow_was_writable}", success: "Correct. A window sensor opened the front door." },
    patch: {
      file: "device-policy",
      language: "conf",
      starter: `# Attached to every device certificate.
# AWS IoT fills in the connected thing's name
# wherever a policy says
# \${iot:Connection.Thing.ThingName}
connect = client/*
publish = $aws/things/*/shadow/update
subscribe = $aws/things/*/shadow/update/delta
`,
      success: "Patched. A certificate now speaks only for its own device.",
      rules: [
        { id: "own-only", label: "Every grant names the caller's own thing", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*(?:connect|publish|subscribe|receive)[ \t]*=(?![^\n]*\$\{iot:Connection\.Thing\.ThingName\})`], fail: "At least one grant is not limited to the connecting device." },
        { id: "no-wild", label: "No other device's topics match", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*(?:connect|publish|subscribe|receive)[ \t]*=[^\n]*(?:things|client)/(?:\*|\+)`], fail: "A wildcard still covers other devices." },
        { id: "publishes", label: "Devices can still report state", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*publish[ \t]*=[ \t]*\$aws/things/\$\{iot:Connection\.Thing\.ThingName\}/shadow/`], fail: "A device can no longer update its own shadow." },
        { id: "connects", label: "Devices can still connect", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*connect[ \t]*=[ \t]*client/\$\{iot:Connection\.Thing\.ThingName\}[ \t]*$`], fail: "A device is not tied to its own client id." },
        { id: "every-item", label: "Every listed resource is the device's own", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*(?:connect|publish|subscribe|receive)[ \t]*=[^\n]*,(?![^,\n]*\$\{iot:Connection\.Thing\.ThingName\})`], fail: "One resource in a list belongs to another device." },
      ],
    },
    coach: [
      "A hotel key that opens every room is convenient until one guest is dishonest. What should this key open?",
      "Read each line of the policy and ask which devices' names would satisfy it.",
      "Build every resource name from a variable the service fills in with the authenticated device's identity, for connecting as well as for topics, with no wildcard where a name belongs.",
    ],
    debrief: {
      summary: "Authentication says which device is talking. Authorization must say what that device may touch.",
      realWorld: "Over-broad device policies have let one extracted certificate control entire fleets.",
      cwe: { id: "CWE-863", name: "Incorrect Authorization" },
    },
  },
  {
    slug: "hardcoded-mqtt-certs",
    unitId: "u8",
    order: 2,
    title: "Shared Fleet Certificate",
    shortTitle: "Certs",
    tags: ["MQTT", "TLS"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "Every unit of a soil sensor ships the same client certificate and private key inside its Python agent.",
      attack: "Pull the key out of one sensor and speak as any of them.",
      defense: "Load a key that is unique to the device from protected storage, and keep verifying the broker.",
      start: { nodeId: "sensor", label: "Inspect the sensor" },
    },
    nodes: [
      { id: "sensor", kind: "raspberry-pi", title: "Soil sensor", role: "Publishes readings", x: 0, y: 0, status: "vulnerable", interfaces: ["MQTT TLS"], details: [{ label: "Code", value: "agent.py" }] },
      { id: "broker", kind: "service", title: "Fleet broker", role: "Trusts the certificate", x: 420, y: 0, interfaces: ["TCP 8883"], details: [{ label: "Auth", value: "Mutual TLS" }] },
      { id: "laptop", kind: "host", title: "Your laptop", role: "Holds one bought unit", x: 0, y: 300, interfaces: ["SD card reader"], details: [{ label: "Access", value: "Own device only" }] },
    ],
    edges: [
      { id: "mqtt", from: "sensor", to: "broker", protocol: "MQTT over mutual TLS", label: "MQTT", status: "vulnerable", active: true },
      { id: "extract", from: "sensor", to: "laptop", protocol: "Filesystem image", label: "Extract" },
    ],
    hardening: { nodeIds: ["sensor"], edgeIds: ["mqtt"] },
    actions: [
      {
        id: "impersonate",
        label: "Reuse the Extracted Key",
        traffic: ["mqtt"],
        lines: [
          ["SYS", "grep 'PRIVATE KEY' agent.py  ->  found", "warn"],
          ["TX", "CONNECT client_id=sensor-field-12"],
          ["RX", "CONNACK accepted", "warn"],
          ["RX", "retained: FLAG{one_key_for_the_whole_fleet}", "alert"],
        ],
        patchedLines: [
          ["SYS", "grep 'PRIVATE KEY' agent.py  ->  no match", "secure"],
          ["TX", "CONNECT client_id=sensor-field-12"],
          ["RX", "TLS alert: certificate does not match identity", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{one_key_for_the_whole_fleet}", success: "Correct. One purchase bought you every identity." },
    patch: {
      file: "agent.py",
      language: "python",
      starter: r`# context.load_cert_chain(certfile, keyfile)
# reads this unit's own files.
import ssl
import paho.mqtt.client as mqtt

FLEET_KEY = """-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49
-----END PRIVATE KEY-----"""


def connect(device_id: str):
    context = ssl.create_default_context(cafile="/etc/agent/broker-ca.pem")
    load_key_from_string(context, FLEET_KEY)
    client = mqtt.Client(client_id="sensor")
    client.tls_set_context(context)
    client.connect("mqtt.farm.example", 8883)
    return client
`,
      success: "Patched. Each sensor now has its own identity and nothing to share.",
      rules: [
        { id: "no-key", label: "No private key is in the code", kind: "forbid", scope: "text", patterns: [r`PRIVATE KEY-----`, r`BEGIN (?:\w+ )?PRIVATE`, r`\bFLEET_KEY\b`], fail: "The shared key is still shipped with the program." },
        { id: "own-key", label: "The key is loaded from this device's storage", kind: "require", patterns: [r`load_cert_chain\s*\(|secure_element\s*\.\s*\w+\s*\(`, r`\btls_set\s*\([^)]*\bcertfile\s*=[^)]*\bkeyfile\s*=`, r`\btls_set\s*\(\s*[^,()=]+,\s*[^,()=]+,\s*[^,()=]+[,)]`], fail: "Nothing loads a key provisioned to this unit." },
        { id: "identity", label: "Each device connects as itself", kind: "require", scope: "text", patterns: [r`client_id\s*=\s*(?:device_id\b|f[\"'][^\"'\n]*\{device_id\})`, r`\bClient\s*\(\s*device_id\b`, r`client_id\s*=\s*[^,\n]*\bdevice_id\b`], fail: "Every unit still presents the same client id." },
        { id: "verify", label: "The broker is still verified", kind: "forbid", patterns: [r`CERT_NONE`, r`check_hostname\s*=\s*False`, r`tls_insecure_set\s*\(\s*True`, r`_create_unverified_context`], fail: "The sensor would now talk to an impostor." },
      ],
    },
    coach: [
      "If every employee carries the same badge, what happens when one badge is lost?",
      "Find what proves who this sensor is, and ask whether your unit and your neighbour's differ in any way.",
      "Give each unit a key pair at manufacture, keep the private half in storage that belongs to that unit alone, present an identity that matches it, and keep checking the server's certificate.",
    ],
    debrief: {
      summary: "A secret shared by every device is extracted once and revoked never.",
      realWorld: "Fleet-wide hardcoded keys have forced vendors to replace credentials in deployed products at once.",
      cwe: { id: "CWE-321", name: "Use of Hard-coded Cryptographic Key" },
    },
  },
  {
    slug: "ota-mitm-downgrade",
    unitId: "u8",
    order: 3,
    title: "OTA Interception",
    shortTitle: "MITM",
    tags: ["OTA", "TLS"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "A thermostat fetches updates over HTTPS with certificate checking turned off, and installs whatever version the server offers.",
      attack: "Intercept the update and serve last year's vulnerable release.",
      defense: "Verify the server, verify the image signature and refuse versions that are not newer.",
      start: { nodeId: "thermostat", label: "Inspect the thermostat" },
    },
    nodes: [
      { id: "mitm", kind: "host", title: "Your access point", role: "Rogue gateway", x: 0, y: 0, interfaces: ["TCP 443"], details: [{ label: "Certificate", value: "Self-signed" }] },
      { id: "thermostat", kind: "raspberry-pi", title: "Thermostat", role: "Self-updating", x: 420, y: 0, status: "vulnerable", interfaces: ["WLAN0"], details: [{ label: "Code", value: "update.py" }, { label: "Installed", value: "version 12" }] },
    ],
    edges: [{ id: "https", from: "mitm", to: "thermostat", protocol: "HTTPS, unverified", patchedProtocol: "HTTPS, verified", label: "OTA", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["thermostat"], edgeIds: ["https"] },
    actions: [
      {
        id: "serve-old",
        label: "Serve Version 9",
        traffic: ["https"],
        lines: [
          ["RX", "GET /manifest.json"],
          ["TX", "200 version=9 url=/v9.bin (self-signed TLS)"],
          ["RX", "flashing v9", "warn"],
          ["RX", "v9 debug service: FLAG{tls_was_switched_off}", "alert"],
        ],
        patchedLines: [
          ["RX", "TLS handshake"],
          ["TX", "self-signed certificate"],
          ["RX", "CERTIFICATE_VERIFY_FAILED, update aborted", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{tls_was_switched_off}", success: "Correct. Encryption to the wrong server is no protection." },
    patch: {
      file: "update.py",
      language: "python",
      starter: r`# Provided: verify_signature(image, signature)
# is True only for a vendor-signed image.
# The manifest has version and signature.
import requests

INSTALLED = 12
BASE = "https://updates.example.com"


def update():
    manifest = requests.get(BASE + "/manifest.json", verify=False).json()
    image = requests.get(manifest["url"], verify=False).content
    flash(image)
`,
      success: "Patched. Only a newer, vendor-signed image from the real server is flashed.",
      rules: [
        { id: "tls", label: "The server's certificate is checked", kind: "forbid", scope: "text", patterns: [r`verify\s*=\s*(?:False|0\b|None\b)`, r`_create_unverified_context`, r`CERT_NONE`, r`http://`], fail: "An impostor server is still accepted." },
        { id: "signed", label: "An unsigned image stops the update", kind: "require", patterns: [r`if\s+not\s+verify(?:_signature)?\s*\([^\n]*\bimage\b[^\n]*\)\s*:(?:\s*(?:print|log[\w.]*)\([^\n()]*\))*\s*(?:raise|return|sys\.exit)\b[\s\S]*\bflash\s*\(`, r`\b(?:public_key|PUBLIC_KEY)\s*\.\s*verify\s*\([^\n]*\bimage\b[\s\S]*\bflash\s*\(`, r`if(?![^\n]*\bor\b)[^\n]*>\s*INSTALLED\s+and\s+verify(?:_signature)?\s*\([^\n]*\bimage\b[^\n]*:(?:\n[ \t]{8}[^\n]*)*?\n[ \t]{8}flash\s*\(`, r`if(?![^\n]*\bor\b)[^\n]*>\s*INSTALLED\s*:\s*\n[ \t]+if\s+verify(?:_signature)?\s*\([^()\n]*\bimage\b[^()\n]*\)\s*:\s*\n[ \t]+flash\s*\(`, r`\bif\s+verify(?:_signature)?\s*\([^()\n]*\bimage\b[^()\n]*\)\s*:\s*\n[ \t]+flash\s*\(`], fail: "The image is flashed without a signature check that stops the update." },
        { id: "newer", label: "Only newer versions install", kind: "require", scope: "text", patterns: [r`if[^\n]*(?:version\w*["'\])]*\s*<=\s*INSTALLED|INSTALLED\s*>=[^\n]*version)[^\n]*:(?:\s*(?:print|log[\w.]*)\([^\n()]*\))*\s*(?:raise|return|sys\.exit)\b[\s\S]*\bflash\s*\(`, r`if[^\n]*(?:version\w*[\"'\])]*\s*>\s*INSTALLED|INSTALLED\s*<[^\n=]*version)[^\n]*:(?:\n[ \t]{8}[^\n]*)*?\n[ \t]+else\s*:\s*(?:raise|return|sys\.exit)\b[\s\S]*\bflash\s*\(`, r`if(?![^\n]*\bor\b)[^\n]*>\s*INSTALLED\s+and\s+verify(?:_signature)?\s*\([^\n]*\bimage\b[^\n]*:(?:\n[ \t]{8}[^\n]*)*?\n[ \t]{8}flash\s*\(`, r`if(?![^\n]*\bor\b)[^\n]*>\s*INSTALLED\s*:\s*\n[ \t]+if\s+verify(?:_signature)?\s*\([^()\n]*\bimage\b[^()\n]*\)\s*:\s*\n[ \t]+flash\s*\(`], fail: "An older release, or the same one, can still be installed." },
        { id: "updates", label: "Good updates still install", kind: "require", patterns: [r`\bflash\s*\(\s*image\s*\)`], fail: "Nothing is ever flashed." },
        { id: "order", label: "Nothing is flashed before it is checked", kind: "forbid", patterns: [r`(?<!def )\bflash\s*\([\s\S]*?\bverify\w*\s*\(`], fail: "flash() runs before the signature is verified." },
        { id: "no-swallow", label: "Failures are not swallowed", kind: "forbid", patterns: [r`except[^\n]*:[ \t]*\n(?:[ \t]*(?:pass|(?:print|log[\w.]*)\([^\n]*\))[ \t]*(?:\n|$))+(?![ \t]*(?:raise|return|sys\.exit|pass|print|log))`], fail: "An exception handler lets a failed check carry on to the flash." },
      ],
    },
    coach: [
      "A sealed envelope from a stranger is still from a stranger. Which three questions should the thermostat ask before installing?",
      "Look at the arguments passed to each request, and at what is compared before the last line runs.",
      "Let the library verify the server, check a vendor signature over the downloaded bytes and stop on failure, then compare the offered version with the installed one and stop unless it is strictly higher.",
    ],
    debrief: {
      summary: "Transport checks, image signatures and version checks each cover a different attack.",
      realWorld: "Disabled certificate verification is a frequent finding in IoT update clients.",
      cwe: { id: "CWE-295", name: "Improper Certificate Validation" },
    },
  },
  {
    slug: "edge-api-idor",
    unitId: "u8",
    order: 4,
    title: "Edge API IDOR",
    shortTitle: "IDOR",
    tags: ["HTTP", "Cloud"],
    difficulty: "core",
    xp: 150,
    brief: {
      context: "An apartment building's edge server unlocks doors through an API. It checks that you are logged in, not that the door is yours.",
      attack: "Change the door id in your own unlock request.",
      defense: "Unlock only devices that belong to the authenticated user.",
      start: { nodeId: "edge", label: "Inspect the edge server" },
    },
    nodes: [
      { id: "phone", kind: "host", title: "Your phone", role: "Tenant of flat 2", x: 0, y: 0, interfaces: ["HTTPS"], details: [{ label: "Your door", value: "d-102" }] },
      { id: "edge", kind: "raspberry-pi", title: "Edge server", role: "Door API", x: 420, y: 0, status: "vulnerable", interfaces: ["HTTPS 443"], details: [{ label: "Code", value: "api.py" }] },
    ],
    edges: [{ id: "api", from: "phone", to: "edge", protocol: "HTTPS REST", label: "API", status: "vulnerable", active: true }],
    hardening: { nodeIds: ["edge"], edgeIds: ["api"] },
    actions: [
      {
        id: "idor",
        label: "Unlock a Neighbour's Door",
        traffic: ["api"],
        lines: [
          ["TX", "POST /devices/d-101/unlock  Bearer <your token>"],
          ["RX", "200 OK door d-101 unlocked", "alert"],
          ["RX", "note: FLAG{your_token_their_door}", "alert"],
        ],
        patchedLines: [
          ["TX", "POST /devices/d-101/unlock  Bearer <your token>"],
          ["RX", "403 Forbidden", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{your_token_their_door}", success: "Correct. Being signed in was all it asked." },
    patch: {
      file: "api.py",
      language: "python",
      starter: r`# device.owner_id holds the id of the door's
# owner; user.id is the caller.
@app.post("/devices/<device_id>/unlock")
def unlock(device_id):
    user = authenticate(request)
    if user is None:
        return "unauthorized", 401

    device = db.get_device(device_id)
    if device is None:
        return "not found", 404

    device.unlock()
    return "ok"
`,
      success: "Patched. A valid token now opens only its owner's doors.",
      rules: [
        {
          id: "owner",
          label: "Only the owner can unlock",
          kind: "require",
          patterns: [
            r`^(?![\s\S]*\bdevice\.unlock\(\)[\s\S]*\.owner)[\s\S]*if(?![^\n]*\band\b)[^\n]*(?:device\.(?:owner\w*(?:\.id)?|user_id)\s*!=\s*user(?:\.id)?\b|user(?:\.id)?\s*!=\s*device\.(?:owner\w*(?:\.id)?|user_id))[^\n]*:(?:\n[ \t]*(?:print|log[\w.]*|(?:app\.)?logger\.\w+)\([^\n]*\)[ \t]*(?=\n))*\s*(?:return|abort|raise)\b[\s\S]*device\.unlock\s*\(`,
            r`if(?![^\n]*\bor\b)[^\n]*(?:device\.(?:owner\w*(?:\.id)?|user_id)\s*==\s*user(?:\.id)?\b|user(?:\.id)?\s*==\s*device\.(?:owner\w*(?:\.id)?|user_id))[^\n]*:\s*\n[ \t]+device\.unlock\s*\(`,
            r`db\.\w*device\w*\s*\([^)]*\buser(?:\.id)?\b`,
          r`if\s+not\s*\(\s*(?:device\.(?:owner\w*(?:\.id)?|user_id)\s*==\s*user(?:\.id)?\b|user(?:\.id)?\s*==\s*device\.(?:owner\w*(?:\.id)?|user_id))\s*\)\s*:\s*(?:return|abort|raise)\b[\s\S]*device\.unlock\s*\(`],
          fail: "A signed-in user can still unlock a device that belongs to someone else.",
        },
        { id: "no-client-owner", label: "Ownership never comes from the request", kind: "forbid", scope: "text", patterns: [r`request\.(?:args|json|form|headers)[^\n]*owner`], fail: "The caller is being asked who owns the door." },
        { id: "authn", label: "Callers must still sign in", kind: "require", patterns: [r`authenticate\s*\(\s*request\s*\)[\s\S]*if\s+(?:user\s+is\s+None|not\s+user)\s*:\s*(?:return|abort|raise)\b`], fail: "Anonymous requests are no longer refused." },
        { id: "unlocks", label: "Owners can still unlock", kind: "require", patterns: [r`device\.unlock\s*\(\s*\)`], fail: "Nobody can unlock anything." },
        { id: "scoped-only", label: "No second, unchecked lookup", kind: "forbid", patterns: [r`db\.\w*device\w*\s*\([^)]*\buser\b[^)]*\)[\s\S]*?db\.get_device\s*\(\s*device_id\s*\)`], fail: "A later lookup fetches the device without checking the owner." },
      ],
    },
    coach: [
      "Showing a valid train ticket proves you may board. Does it prove the seat you sit in is yours?",
      "Follow the id from the address bar to the unlock call, and list what is checked about it on the way.",
      "After identifying the caller, look the device up as theirs, or compare its owner with the caller and refuse before doing anything, using only facts the server holds.",
    ],
    debrief: {
      summary: "Object ids are input. Every one needs an ownership check on the server.",
      realWorld: "Insecure direct object references have exposed other people's cameras, locks and cars through vendor APIs.",
      cwe: { id: "CWE-639", name: "Authorization Bypass Through User-Controlled Key" },
    },
  },
  {
    slug: "zero-trust-fleet",
    unitId: "u8",
    order: 5,
    title: "Zero Trust Fleet",
    shortTitle: "Fleet",
    tags: ["MQTT", "TLS", "Cloud"],
    difficulty: "boss",
    xp: 250,
    brief: {
      context: "A building gateway trusts anything on the site network: no encryption, no identity, one shared topic tree and unsigned commands.",
      attack: "Plug into any wall port and command the whole building.",
      defense: "Require a certificate per device, scope each to its own topics, honour revocation and accept only signed commands.",
      start: { nodeId: "gateway", label: "Inspect the gateway" },
    },
    nodes: [
      { id: "intruder", kind: "host", title: "Your laptop", role: "In a wall port", x: 0, y: 0, interfaces: ["ETH"], details: [{ label: "Credentials", value: "None" }] },
      { id: "gateway", kind: "service", title: "Building gateway", role: "Message broker", x: 420, y: 0, status: "vulnerable", interfaces: ["MQTT"], details: [{ label: "Config", value: "gateway.conf" }] },
      { id: "hvac", kind: "arduino", title: "HVAC controller", role: "Takes commands", x: 420, y: 300, interfaces: ["MQTT"], details: [{ label: "Commands", value: "Unsigned" }] },
    ],
    edges: [
      { id: "lan", from: "intruder", to: "gateway", protocol: "MQTT · TCP 1883", patchedProtocol: "MQTT over TLS", label: "LAN", status: "vulnerable", active: true },
      { id: "cmd", from: "gateway", to: "hvac", protocol: "Command topic", label: "CMD", status: "vulnerable" },
    ],
    hardening: { nodeIds: ["gateway"], edgeIds: ["lan", "cmd"] },
    actions: [
      {
        id: "command",
        label: "Command the Building",
        traffic: ["lan", "cmd"],
        lines: [
          ["TX", "CONNECT (no credentials)"],
          ["RX", "CONNACK accepted", "warn"],
          ["TX", "PUB site/hvac-1/cmd setpoint=45"],
          ["RX", "hvac-1: applying  FLAG{the_lan_is_not_a_password}", "alert"],
        ],
        patchedLines: [
          ["TX", "CONNECT (no credentials)"],
          ["RX", "TLS alert: certificate required", "secure"],
        ],
      },
    ],
    challenge: { label: "Recovered flag", format: "flag", answer: "FLAG{the_lan_is_not_a_password}", success: "Correct. A network cable was your only credential." },
    patch: {
      file: "gateway.conf",
      language: "conf",
      starter: `# TLS needs cafile, certfile and keyfile.
# crlfile lists revoked certificates.
# In a pattern line, %u is the client's username.
# Everything on the site network is trusted.
listener 1883
allow_anonymous true
require_certificate false
use_identity_as_username false
pattern readwrite site/#
commands.require_signature = false
`,
      success: "Patched. Identity is proven, scoped, revocable and checked on every command.",
      rules: [
        { id: "anon", label: "Anonymous clients are refused", kind: "directive", key: "allow_anonymous", allowed: ["false"], fail: "Strangers can still connect." },
        { id: "mtls", label: "Every client presents a certificate", kind: "directive", key: "require_certificate", allowed: ["true"], fail: "Devices are not asked to prove who they are." },
        { id: "identity", label: "The certificate is the identity", kind: "directive", key: "use_identity_as_username", allowed: ["true"], fail: "A client can claim any name it likes." },
        { id: "tls", label: "The listener is encrypted", kind: "require", scope: "text", flags: "m", patterns: [r`(?<![\s\S])(?=[\s\S]*^[ \t]*cafile[ \t]+\S)(?=[\s\S]*^[ \t]*certfile[ \t]+\S)(?=[\s\S]*^[ \t]*keyfile[ \t]+\S)`], fail: "The listener lacks an authority, certificate or key." },
        { id: "plain", label: "The plaintext port is closed", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*(?:listener|port)[ \t]+1883\b`], fail: "The unencrypted port is still open." },
        { id: "revocation", label: "Stolen certificates can be revoked", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*crlfile[ \t]+\S+`], fail: "A compromised device stays trusted until its certificate expires." },
        { id: "scoped", label: "Each device is limited to its own branch", kind: "require", scope: "text", flags: "m", patterns: [r`^[ \t]*pattern[ \t]+(?:(?:read|write|readwrite)[ \t]+)?(?:[\w-]+/)*%u/`], fail: "Topics are not tied to the device's identity." },
        { id: "no-wide", label: "No grant spans other devices", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*(?:pattern|topic)[ \t]+(?:(?:read|write|readwrite)[ \t]+)?[^\n%]*[#+]`], fail: "A wildcard grant still reaches other devices." },
        { id: "signed", label: "Commands must be signed", kind: "directive", key: "commands.require_signature", allowed: ["true", "yes", "1"], fail: "Anyone who reaches the topic can issue commands." },
        { id: "one-door", label: "Only one network listener", kind: "forbid", scope: "text", flags: "m", patterns: [r`^[ \t]*listener\b[\s\S]*?^[ \t]*listener\b`, r`^[ \t]*topic[ \t]`], fail: "A second listener or a fixed topic grant gets around the rules above." },
      ],
    },
    coach: [
      "An office where anyone inside the building may use any desk has one lock: the front door. What if someone is already inside?",
      "For each line, ask what an unknown laptop on the wall port could still do with it.",
      "Assume the network is hostile. Make every client prove its identity cryptographically over an encrypted port, derive its permissions from that identity, keep a way to withdraw it and authenticate the commands themselves.",
    ],
    debrief: {
      summary: "Zero trust means location grants nothing: identity, scope and revocation are checked every time.",
      realWorld: "Flat building networks have let a single compromised device reach controls across a whole site.",
      cwe: { id: "CWE-284", name: "Improper Access Control" },
    },
  },
];
