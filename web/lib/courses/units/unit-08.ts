/** Unit 8: Cloud-to-Edge IoT Security. Reading chapters by lab. Plain data; see docs/COURSE_AUTHORING_GUIDE.md. */
import type { LabChapter } from "../types";

export const chapters: Record<string, LabChapter> = {
  "device-shadow-injection": {
    how: [
      "A device shadow is a JSON record kept in the cloud for each device. It holds the device's reported state and a desired state that the cloud can set. The device connects to a message broker over TLS (Transport Layer Security, an encrypted link) using MQTT (Message Queuing Telemetry Transport, a lightweight publish and subscribe protocol). It reads desired-state changes from a topic, a named channel such as shadow/<device>/delta, and publishes its own reports back.",
      "Two checks run on every action. Authentication asks who is connecting, and the device's client certificate answers that. Authorization asks what that identity may do, and a policy attached to the certificate answers that. The policy lists actions such as connect, publish and subscribe, and names the resources each one covers. Resource names can include wildcards that match any value.",
      "The weakness is a policy that grants more than the device needs. If a publish rule uses a wildcard where the device's own name should be, one certificate can write to every device's shadow. The certificate is genuine, so authentication passes. The broker then trusts the topic the client chose, and the cloud applies a state change that the owner of another device never asked for.",
    ],
    attack: [
      "The attacker obtains one working certificate and its private key. A cheap sensor is a good source, because its storage can be read with a clip or its firmware downloaded from an update file. With the key, the attacker runs a standard MQTT client, connects as that sensor, and publishes to a topic that belongs to another device, with the desired state they want.",
      "Cost is low: one sensor, a laptop and an open-source client. No cryptography is broken. The broker accepts the connection, and the publish returns no error. Success shows when the target device acts on the new state. The attacker can repeat the step for every device the wildcard covers, and the owners see nothing wrong on their own hardware.",
    ],
    sample: {
      caption: "Policy for a greenhouse fan controller that grants every shadow.",
      code: "# policy attached to cert greenhouse-sensor-07\nallow  connect    *\nallow  publish    shadow/*/update   # * matches any device\nallow  subscribe  shadow/*/delta",
    },
    fix: [
      "Limit each certificate's connect, publish and subscribe rights to that device's own identifier, so its policy names no other device.",
      "Avoid wildcards that can match another device's name, and check every rule for the devices a wildcard would actually reach.",
      "Test each policy with attempts to publish to another device's topics, and require a refusal before any rollout.",
      "Revoke and replace a device's certificate as soon as the unit is lost or suspected compromised, so a copied key stops working.",
    ],
    myth: {
      claim: "Hiding each device's topic names keeps other devices' shadows private.",
      truth: "Topic names show up in traffic, in firmware and in any client that has seen them. Secret names are not a control. Only the broker's authorization check stops a publish to a topic that belongs to someone else.",
    },
    terms: [
      {
        term: "Topic",
        meaning: "A named channel that a client publishes messages to or subscribes to through a broker.",
      },
      {
        term: "Wildcard",
        meaning: "A symbol in a rule that matches any value in its place, such as every device name.",
      },
      {
        term: "Device shadow",
        meaning: "A cloud record holding a device's reported state and the state the cloud wants it to reach.",
      },
    ],
  },
  "hardcoded-mqtt-certs": {
    how: [
      "A device proves who it is to a cloud broker with a client certificate and a matching private key. The certificate is public and names the device. The private key stays secret, and the device proves possession of it during the TLS handshake, the opening exchange that sets up an encrypted link. The device also checks the broker's certificate against a trusted authority, so it knows it reached the right server.",
      "Each device should hold its own key pair. The broker can then accept one unit and revoke another, and a stolen key exposes only one unit. The key is generated on the device or loaded during provisioning, then stored in protected storage such as a secure element, a chip built to hold keys and never reveal them.",
      "The weakness is a secret copied into firmware. When the same key and certificate are compiled into every unit's image, the key is shared across the fleet. Firmware is often readable from flash or from the update file, so one extraction gives an attacker a working identity for every unit. Revoking the shared key means replacing credentials in every deployed device, which is slow and expensive.",
    ],
    attack: [
      "The attacker buys one unit, or uses one they own, and reads its firmware. The update file on the vendor's server may hold the same image. Searching the binary for text markers finds the header that introduces a private key. The attacker copies the key and certificate into a client of their own.",
      "Cost is low: one device, free tools and an afternoon. The broker sees a valid certificate and accepts the connection. The attacker can then read telemetry, send commands meant for the fleet and blend in with real units. Each new device built from the same firmware carries the same secret, so one extraction covers the whole batch.",
    ],
    sample: {
      caption: "Config file from a cold-room logger image, with the key in plain text.",
      code: "# cold_logger.py, copied to every unit\nBROKER    = \"telemetry.example.org\"\nCLIENT_ID = \"coldroom-logger\"   # same on all units\nKEY_PEM   = \"\"\"-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC...\n-----END PRIVATE KEY-----\"\"\"",
    },
    fix: [
      "Give each device its own private key, generated on the device or loaded at provisioning, so one extracted key identifies only one unit.",
      "Store keys in protected hardware, such as a secure element, where firmware and flash readers cannot copy them out.",
      "Keep private keys out of source code and firmware images, and scan every release build for key material before it ships.",
      "Keep verifying the broker's certificate on every connection, so a device never trusts data or commands from an impostor.",
    ],
    myth: {
      claim: "Encrypting the firmware image keeps the embedded key secret.",
      truth: "The device must decrypt its own image to run it, so the decryption key sits on the device too. Encrypting the file only moves the secret to the next place an attacker looks. Keys belong in protected hardware that refuses to export them.",
    },
    terms: [
      {
        term: "Client certificate",
        meaning: "A signed document that names a device and lets a server verify its identity.",
      },
      {
        term: "Private key",
        meaning: "The secret half of a key pair, used to prove that the holder owns the matching certificate.",
      },
      {
        term: "Secure element",
        meaning: "A tamper-resistant chip that stores keys and signs data without revealing the keys.",
      },
    ],
  },
  "ota-mitm-downgrade": {
    how: [
      "An over-the-air (OTA) update client downloads new firmware over HTTPS, which is HTTP carried inside TLS. The client should check three things, and each one covers a different attack. TLS certificate validation confirms that the server really is the vendor's server, so a man in the middle cannot serve a fake. The image signature proves that the vendor made the file. The version check refuses any release that is not newer than the installed one.",
      "The checks run in order. The client verifies the server certificate during the connection, downloads the image, checks its signature against the vendor's public key, and compares its version with the stored one. It writes to flash only after all three pass. Every failure should stop the update and log an error, so a bad image never reaches the flash.",
      "The weakness is a check that is turned off or never enforced. If certificate validation is disabled, an attacker on the network path can answer as the server. If the version check is missing, a valid signature on an old release is enough to reinstall a flaw that was already fixed. Turning off one check reopens its own attack, even when the other two still run.",
    ],
    attack: [
      "The attacker needs a position on the network path, such as a rogue access point or a compromised router on the same network. They intercept the device's update request and answer with their own server. Because the client does not validate certificates, it accepts the answer without complaint.",
      "The attacker then serves an older genuine release that the vendor signed and that has a known flaw. With no version check, the client installs it. Only a cheap network device and a redirect are needed, with no vendor key. The client reports success and the blind motor runs the old code until someone notices. The owner sees no error.",
    ],
    sample: {
      caption: "Updater settings for a window blind motor that skips two checks.",
      code: "# updater.conf, window blind motor\nupdate_url  = https://updates.example.net/blind\ntls_verify  = false      # server identity not checked\nsig_check   = true\nmin_version = none       # any release accepted\non_error    = continue   # failures ignored",
    },
    fix: [
      "Keep TLS certificate validation on and accept only the vendor's trusted authority, so the client talks only to the real update server.",
      "Verify the image signature with the vendor's public key before any byte is written to flash, and refuse images that fail.",
      "Compare each version with the installed one and refuse any release older than it, so a valid but old release never installs.",
      "Stop the update and report an error on any failed check, and never fall through to installing the image anyway.",
    ],
    myth: {
      claim: "If the firmware is signed, the identity of the update server does not matter.",
      truth: "A signature stops forged images but not an old genuine one, so it cannot replace the version check. Without server validation, an attacker can still block updates and watch traffic. Each check covers a different attack, so none of them can be skipped.",
    },
    terms: [
      {
        term: "Man in the middle",
        meaning: "An attacker who sits between two parties on the network and relays or alters their traffic.",
      },
      {
        term: "Public key",
        meaning: "A key that can be shared openly and used to verify signatures made with its private partner.",
      },
      {
        term: "Downgrade",
        meaning: "Installing an older version of software, which can bring back flaws that were already fixed.",
      },
    ],
  },
  "edge-api-idor": {
    how: [
      "An edge server sits inside a building and relays requests from phone apps to local devices. A request to unlock a locker names the device with an id, such as 3318. The server reads that id from the request, looks up the device and sends a command. Authentication comes first: the server checks the session token and confirms the caller is signed in.",
      "Authorization is a second question. After sign-in, the server must confirm that the caller owns the object named in the request. An IDOR (insecure direct object reference) occurs when the server uses the id without that check. The id came from the client, so any client can change it. Every lookup that uses an id from the request needs its own ownership check on the server.",
      "The weakness is the gap between sign-in and ownership. Signing in proves who you are, not which devices are yours. A hidden button in the app does nothing, because anyone can send a request by hand with a different id. A sound design derives the allowed device set from the signed-in account on the server, then checks every id against that set before any command is sent.",
    ],
    attack: [
      "The attacker signs in with their own account, which is usually allowed. They take a request their own app sends, change the device id to one that belongs to a neighbor, and replay it with a proxy tool or a short script. Because the check is missing, the server returns success and sends the command.",
      "Cost is very low: a free account, a request tool and a list of ids. Ids are often predictable, so a short list covers a building. Success shows as a normal response and an unlocked door. The owner may see a log entry, but nothing tells them that the server accepted an id that was never theirs.",
    ],
    sample: {
      caption: "Request log from a parcel locker bank that accepts a foreign id.",
      code: "POST /api/v1/unlock\nsession: user=flat-12 (signed in)\nbody:    {\"device_id\": \"3318\"}   # flat-09's locker\nserver:  session valid\nserver:  device 3318 found\nserver:  no owner check on this path\nresponse: 200 OK {\"status\": \"unlocked\"}",
    },
    fix: [
      "Check on the server that the signed-in user owns each device before any command, for every request that names one.",
      "Take the allowed device list from the user's account on the server, and never trust a device id that arrived in the request.",
      "Apply the same ownership check to every endpoint and background job that touches a device, not only to the main one.",
      "Return the same error for unknown and foreign ids, and log refused attempts, so probing shows up for review.",
    ],
    myth: {
      claim: "Hiding the unlock button for other apartments stops people from unlocking them.",
      truth: "The app is client code that anyone can replace, and a plain request skips it entirely. Buttons are a convenience for honest users. Only a server-side ownership check decides whether a command goes out to a device.",
    },
    terms: [
      {
        term: "Authentication",
        meaning: "Proof of who the caller is, such as a valid session token.",
      },
      {
        term: "Authorization",
        meaning: "The decision about what an already authenticated caller is allowed to do.",
      },
      {
        term: "Session token",
        meaning: "A secret value that proves to the server that a signed-in session is still active.",
      },
    ],
  },
  "zero-trust-fleet": {
    how: [
      "Zero trust is a design rule: being on a network grants nothing. In a building, a gateway connects sensors and controls to a cloud service. Flat designs treat the local network as friendly, so anything plugged into it is trusted. Zero trust requires each client to prove its identity, each connection to be encrypted, and each identity to be limited to its own scope.",
      "A device connects over TLS and presents a client certificate. The gateway verifies that certificate against its trusted authority, checks that it has not been revoked, and maps the identity to an allowed set of topics. Commands from a device carry a signature, and the gateway checks it before acting. Revocation lets an operator block a stolen certificate quickly, without waiting for a site visit.",
      "A flat network has one weakness: a single foothold reaches everything. A plaintext listener lets anyone read the traffic. Anonymous clients can subscribe to the whole topic tree. Unsigned commands can be forged by any device on the segment. Each missing control adds reach, so one compromised device can command the entire building.",
    ],
    attack: [
      "The attacker plugs a laptop into a spare wall port and gets an address on the building network. They connect to the gateway's plaintext port and subscribe to the full topic tree to see every device. Then they publish a command to an actuator, such as a conveyor stop, and the gateway relays it without question.",
      "Cost is a laptop, a cable and a few hours of watching traffic. No cryptography is broken, and no certificate is needed, because the gateway never asks for one. Success shows as acknowledged commands and device data on the attacker's screen. The logs show only traffic that looks like normal clients.",
    ],
    sample: {
      caption: "Gateway config for a conveyor controller with open listeners.",
      code: "# gateway.conf, warehouse conveyor controller\nlistener 1883  plaintext  allow_anonymous true\nlistener 8883  tls  require_client_cert false\ntopic_root     plant/#    # any client, all branches\ncommands       unsigned\nrevocation     none",
    },
    fix: [
      "Require a client certificate on every connection, so the certificate, not the network position, is the device's identity.",
      "Encrypt every listener and close the plaintext ports, so traffic cannot be read or forged on the wire.",
      "Limit each device to its own topic branch, and check that no grant reaches into another device's branch.",
      "Require signed commands and support certificate revocation, so a forged message or a stolen identity can be refused.",
    ],
    myth: {
      claim: "A separate network segment keeps the controllers safe from the building.",
      truth: "A segment limits reach only when its traffic is filtered and each connection is authenticated. Any device on it, or any bridged port, still reaches the gateway unless each client proves its identity. A segment draws a boundary but checks no identity.",
    },
    terms: [
      {
        term: "Zero trust",
        meaning: "A design in which network location never grants access by itself, and every request is checked.",
      },
      {
        term: "Revocation",
        meaning: "Withdrawing a certificate so that the server refuses it from then on.",
      },
      {
        term: "Topic tree",
        meaning: "The hierarchy of named channels that a broker uses to route messages to subscribers.",
      },
    ],
  },
};
