/** Unit 5: RF, BLE & Wireless. Reading chapters by lab. Plain data; see docs/COURSE_AUTHORING_GUIDE.md. */
import type { LabChapter } from "../types";

export const chapters: Record<string, LabChapter> = {
  "ble-open-gatt": {
    how: [
      "A BLE device publishes a GATT server, which is a table of attributes. Each attribute has a handle, a type, a value and permission bits. A characteristic groups the attributes for one value. The permission bits say whether a client may read or write, and whether the link must be encrypted or authenticated first.",
      "When a phone connects, it can list the table, because discovery is open by design. For a characteristic with no security requirement, the device answers a read or write at once. Pairing and bonding are optional steps that create keys. If the device never asks for them, no key is ever made.",
      "The weakness is that security is set per attribute and defaults to open. A developer who skips one attribute leaves it readable and writable by any phone in range. A secret stored in such a characteristic is handed to any phone that asks for it.",
    ],
    attack: [
      "The attacker uses a general-purpose BLE tool on a phone or laptop. It scans for the device, connects without pairing, and lists the table. It then reads each attribute with open permissions and records the values. Writes are tested the same way, on a unit the attacker owns, to learn which values the device accepts.",
      "The cost is close to nothing: a phone and a few meters of radio range. The attacker needs no key and sees no pairing prompt, so the owner has no sign of the visit. One finding often applies to every unit of the same model, because the table is identical on each one.",
    ],
    sample: {
      caption: "GATT table from a pet feeder. One secret is readable with no security.",
      code: "Service 0x180A  Device information   (standard, public)\nService 0xFE10  Feeder control\n  0xFE11  Feed now      Write       security: none\n  0xFE12  Device token  Read        security: none  <- secret\n  0xFE13  Schedule      Read/Write  security: encrypted",
    },
    fix: [
      "Require an encrypted, authenticated link for every sensitive characteristic, so clients without a bonded key get refused.",
      "Deny by default: give each characteristic only the permissions the app needs, and leave everything else closed.",
      "Keep long-lived secrets off readable attributes, and let the device prove it knows a key through a challenge instead of sending the secret.",
      "Require an owner-confirmed bonding step, so only the owner's phone receives a key, and store that key in protected storage on the device.",
    ],
    myth: {
      claim: "Hiding the characteristic IDs keeps the device private.",
      truth: "Service and characteristic IDs are sent to any client during discovery, so they cannot be secret. Unusual IDs only slow down a generic tool. Real protection comes from permission rules that demand an encrypted, authenticated link before any read or write.",
    },
    terms: [
      {
        term: "GATT",
        meaning: "Generic Attribute Profile, the structure BLE devices use to share named values as a table of attributes.",
      },
      {
        term: "Characteristic",
        meaning: "One value in a GATT table, with its own permissions that control who may read or write it.",
      },
      {
        term: "Bonding",
        meaning: "Saving the keys from a pairing so both devices can encrypt later connections without pairing again.",
      },
    ],
  },
  "wifi-default-ap": {
    how: [
      "In WPA2 personal mode, both sides derive a pairwise key from the passphrase and the network name. They use PBKDF2 (Password-Based Key Derivation Function 2), a deliberately slow function, run for 4,096 rounds. A four-message handshake then proves both sides know the key, without sending the passphrase, and produces fresh session keys.",
      "Every unit built with the same passphrase and network name derives the same key. Anyone who learns that passphrase can join any of them. The handshake also leaves a recording an attacker can test offline, so a weak passphrase can be guessed without help from the network.",
      "WPS adds a second way in. Its PIN is eight digits, but the last is a checksum, leaving about ten million combinations. Some implementations also reveal whether half the PIN is right, which cuts the work far below that. Management frames that set up and tear down links are also unprotected, so forged ones are accepted. Each path avoids the printed passphrase entirely.",
    ],
    attack: [
      "The attacker records the handshake when a phone joins, which needs only a radio in range. Offline, they test passphrase guesses against that recording on their own computer. A printed or common passphrase is the first guess. If the passphrase is stronger, the WPS path may still admit them without any guessing.",
      "The cost is a capture and some spare computing time. With a printed passphrase, the attacker simply joins. The owner sees a device that works, along with a setup network they may never have turned off. Nothing alerts them to a guest on the network.",
    ],
    sample: {
      caption: "Setup network config with WPS on and management frames unprotected.",
      code: "# hostapd-style config: speaker setup network\n# passphrase is printed in the quick-start guide\nssid=SpeakerSetup-3C\nwpa=2\nwpa_key_mgmt=WPA-PSK\nwpa_passphrase=welcome2speak\n# WPS enabled and configured\nwps_state=2\n# 0 means management frames are not protected\nieee80211w=0",
    },
    fix: [
      "Give each unit its own random passphrase, printed only on that unit, so one leaked value does not open every device.",
      "Turn WPS off, since its short PIN offers a route that skips the passphrase entirely.",
      "Choose a long passphrase with random characters, so offline guessing of a captured handshake takes too long to be practical.",
      "Shut the setup network after onboarding, or open it only during a short window the owner starts, so it is not always waiting for a join.",
    ],
    myth: {
      claim: "Hiding the network name keeps a setup network private.",
      truth: "A hidden name still appears in the frames when clients probe for it and when they connect, so listeners learn it. The handshake does not depend on a secret name. Only the passphrase, the WPS settings and protected management frames protect the network.",
    },
    terms: [
      {
        term: "PBKDF2",
        meaning: "Password-Based Key Derivation Function 2, a deliberately slow function that turns a passphrase into a key.",
      },
      {
        term: "Four-way handshake",
        meaning: "The four messages in which two Wi-Fi devices prove they hold the same key and agree on fresh session keys.",
      },
      {
        term: "Offline guessing",
        meaning: "Testing candidate secrets against captured data on your own machine, without asking the network to confirm each guess.",
      },
    ],
  },
  "ble-just-works": {
    how: [
      "Two BLE devices pair by running an elliptic-curve Diffie-Hellman exchange (ECDH). Each side sends a public value, and both compute the same shared secret from the pair without sending that secret over the air. The link key comes from it. A passive listener who captured the public values still cannot compute the secret.",
      "The exchange does not prove who sent each public value. An active attacker can run one exchange with the phone and another with the lock, relaying values between them. Each side then shares a key with the attacker. The attacker decrypts, reads and re-encrypts the traffic, and neither side sees a mismatch.",
      "Numeric comparison and passkey entry add the missing proof. Both sides show or type a six-digit value derived from both public keys. A relay that substitutes its own keys produces two different values, so a person comparing them rejects the link. The weakness is that a device can choose Just Works even when its hardware could support a confirmation step.",
    ],
    attack: [
      "The attacker sits in radio range of both devices during pairing. They capture the exchange and relay each message, substituting their own public values on both sides. The phone accepts the link because it asks the user for nothing. Once the link is up, anything the phone writes to the lock passes through the attacker.",
      "The cost is modest: two radios and a relay setup, with timing to catch the pairing window. The owner sees a normal connection, and the device behaves as usual. Any secret written during that session is exposed to the relay.",
    ],
    sample: {
      caption: "Pairing settings for an illustrative device with a display.",
      code: "# trailmeter.conf: pairing settings\ndevice_name     = TrailMeter-2\ndisplay         = lcd_4line\n# but the pairing profile below declares no output\nio_capability   = NoInputNoOutput\npairing_method  = JustWorks\nle_secure_conn  = yes\nmitm_protection = no",
    },
    fix: [
      "Declare the device's real input and output, such as a display that can show a six-digit code, and pick the pairing method that uses it.",
      "Require authenticated pairing, so the link is refused unless both sides confirm a value derived from their keys.",
      "Use LE Secure Connections, which runs ECDH, and refuse LE legacy pairing, which a captured exchange can be attacked offline.",
      "Require an authenticated, encrypted link for the unlock characteristic, so an unauthenticated pairing cannot reach it at all.",
    ],
    myth: {
      claim: "An encrypted pairing means nobody can listen in.",
      truth: "Encryption is only as trustworthy as the key exchange behind it. Just Works stops a passive listener, but an active relay can hold separate encrypted links to both sides. Only a confirmation step proves who is at the other end of the link.",
    },
    terms: [
      {
        term: "ECDH",
        meaning: "Elliptic-curve Diffie-Hellman, a method that lets two devices agree on a shared secret from public values sent over an open link.",
      },
      {
        term: "IO capability",
        meaning: "The input and output hardware a device declares during pairing, such as a display, a keypad or yes and no buttons.",
      },
      {
        term: "Passive listener",
        meaning: "Someone who captures radio traffic without transmitting, so the devices never learn that the traffic was seen.",
      },
    ],
  },
  "wifi-deauth": {
    how: [
      "Each Wi-Fi client stays joined through management frames, which handle joining, leaving and disconnecting. When the access point sends a deauthentication frame, the client drops its link. In WPA2 without protection, that frame has no signature. The client obeys any frame whose address fields match the access point, and any radio can write those fields.",
      "After a drop, the camera joins again and repeats the four-way handshake. That second join is the attacker's moment, because the camera sends the handshake again on cue. The attacker can then test guesses offline, with no further contact with the network.",
      "The weakness has two parts. Unprotected management frames let a forger disconnect a client at will. The passphrase handshake also gives a guessing target. Protected management frames, defined in IEEE 802.11w, add an integrity code made with session keys, so a forged frame fails. WPA3's SAE replaces the passphrase exchange with one that resists offline guessing.",
    ],
    attack: [
      "The attacker sits in radio range and sends a steady stream of forged disconnect frames, addressed to the cameras and claiming to come from the access point. Each camera drops, then tries to rejoin. During a rejoin, the attacker records the handshake. Guessing then happens on the attacker's own machine.",
      "The cost is one radio and no credentials. The owner sees cameras that keep dropping off, which looks like a flaky network rather than an attack. The attacker gains a recording and spare time, while the cameras lose their feeds during each burst of forged frames.",
    ],
    sample: {
      caption: "Access point config with management frame protection off.",
      code: "# workshop_ap.conf: WPA2-only camera network\nssid=WorkshopCams\nwpa=2\nwpa_key_mgmt=WPA-PSK\nrsn_pairwise=CCMP\n# 0 means protected management frames are off\nieee80211w=0",
    },
    fix: [
      "Require protected management frames on the access point, so forged disconnect frames fail their integrity check and are dropped.",
      "Move to WPA3 with SAE, whose key exchange does not give an attacker a passphrase-guessing target from a capture.",
      "Turn off WPA2 transition mode once every client supports WPA3, because the fallback gives an attacker a weaker path to force.",
      "Keep a long passphrase too, since SAE still depends on the strength of the secret behind it.",
    ],
    myth: {
      claim: "A long passphrase stops forged disconnect frames.",
      truth: "Forged disconnects depend on unprotected management frames. A strong passphrase leaves that door open. Protected management frames stop forged disconnects, and a longer passphrase only makes offline guessing harder.",
    },
    terms: [
      {
        term: "Deauthentication frame",
        meaning: "A Wi-Fi management message that tells a client it is disconnected, which the client obeys unless the frame is protected.",
      },
      {
        term: "Protected management frames",
        meaning: "Management frames that carry an integrity code from session keys, so a forged frame fails the check and is dropped.",
      },
      {
        term: "Transition mode",
        meaning: "A setting that lets a WPA3 network also accept WPA2 clients, which gives an attacker a weaker path to force.",
      },
    ],
  },
  "mac-allowlist-bypass": {
    how: [
      "A wireless access point with an allowlist reads the source MAC address, the hardware address of the sender, from each frame and compares it with a stored list. Frames from unknown addresses are dropped. The check looks only at a header field, and the sender writes that field, so the list checks only a label.",
      "On an open network, nothing is encrypted. Every frame can be received by any radio in range, and the header fields are plain. Every address in use is visible to any listener, even though the list itself stays on the access point.",
      "The weakness is that the identity being checked is only a label. No key exchange links an address to a device that holds a secret. Copying a label is easy, and the access point has no way to notice the copy.",
    ],
    attack: [
      "The attacker listens and notes which addresses are active on the network. They choose one the access point accepts, set their own adapter to use that address, and associate. If the real device is away or offline, the access point cannot tell the two apart. Traffic from the attacker is then treated as the device's traffic.",
      "The cost is a cheap adapter and a few minutes of listening. The owner sees a normal client and no failed login. On an open network, the attacker can also read everything the greenhouse hub sends, because nothing is encrypted.",
    ],
    sample: {
      caption: "Access point config: open network, with a MAC list as the only check.",
      code: "# greenhouse_ap.conf\nssid=GreenhouseNet\n# no WPA, so frames are sent unencrypted\nwpa=0\n# 1 means only addresses in the accept file may join\nmacaddr_acl=1\naccept_mac_file=/etc/allowed_macs",
    },
    fix: [
      "Encrypt the network with WPA3 SAE, or use 802.1X, so each client proves it holds a secret that a copied address cannot supply.",
      "Give each device its own credential, such as a certificate or an account through 802.1X, so one device can be revoked without changing the others.",
      "Turn on protected management frames, so forged deauthentication frames cannot push a real client off and leave its address free.",
      "Isolate clients from each other on the access point, so a device that does get in cannot reach the hub or its neighbors.",
    ],
    myth: {
      claim: "A MAC allowlist is safe as long as the list stays private.",
      truth: "The list is not what an attacker needs. Every active address is visible in the frames, so the addresses in use leak even when the list is hidden. Authentication needs a key the attacker does not have, and an address is only a label anyone can copy.",
    },
    terms: [
      {
        term: "802.1X",
        meaning: "A standard for port-based access control, where a device must authenticate through a server before the network passes its traffic.",
      },
      {
        term: "Client isolation",
        meaning: "An access point setting that stops wireless clients on the same network from sending traffic directly to one another.",
      },
      {
        term: "MAC spoofing",
        meaning: "Setting a network adapter's hardware address to a value chosen in software, so it looks like another device.",
      },
    ],
  },
};
