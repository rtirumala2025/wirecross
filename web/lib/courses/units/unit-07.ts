/** Unit 7: Supply Chain & Hardware Forensics. Reading chapters by lab. Plain data; see docs/COURSE_AUTHORING_GUIDE.md. */
import type { LabChapter } from "../types";

export const chapters: Record<string, LabChapter> = {
  "debug-pin-enumeration": {
    how: [
      "Debug ports are test interfaces built into most processors. They let an engineer pause the chip, read and write its memory, and load new code. Two common ones are JTAG (a standard with four or five signal pins, defined by the Joint Test Action Group) and a UART serial console (a two-wire link that prints text and accepts commands). Makers route these signals to unlabeled pads so a test fixture can reach them on the production line.",
      "The port answers in a simple way. If the debug setting is on, the debug logic keeps listening on its pins after boot. A tester drives small groups of pads and watches the others. When the groups match the port, a data pad answers with the chip's identification number. A console is easier: it prints text at every boot. Once the pads are matched, the tester can talk to the debug logic. That logic sits below the firmware's own checks, so it can read any memory the chip holds.",
      "The weakness is the setting. The port is built for engineers, and factories often leave it on in shipped units. Unlabeled pads slow the search but do not stop it. Matching the pads is a short, repeatable process that a small tool can run in minutes. The protection therefore lasts only as long as that search takes.",
    ],
    attack: [
      "The attacker starts with the board on a bench and a cheap logic analyzer or probe. A meter finds ground and power. Then they try small groups of pads, watching for an identification number or a console banner. Each pad that answers gets a role until the set is complete. No secret is needed, only the board.",
      "Cost and time are low. The work takes minutes on a board whose debug port is still enabled, and a resold or stolen unit gives unlimited attempts. Success shows as a prompt or a valid identifier reply, and nothing alarms. From inside the debug port, the attacker can dump firmware, read keys from memory or change running code.",
    ],
    sample: {
      caption: "Probe log from a pool pump controller: one pad pair returns a prompt.",
      code: "# probe session, pool pump controller\npad 1 to GND   : no activity\npad 2 + 3 + 4  : id 0x4BA00477          # debug port\npad 5 to GND   : bursts at boot\npad 5 + pad 6  : \"boot: console ready\"  # serial pair\npad 5 + pad 6  : \"pump> \"   # shell prompt, no login",
    },
    fix: [
      "Disable the debug interface in the chip's own protection settings before shipping, so it stays off after every reset.",
      "Make that setting permanent in one-time-programmable memory, so no firmware update or reset can switch debug back on.",
      "Strip test consoles and factory test modes from release firmware, so nothing answers even when a pad is found.",
      "Check the shipped configuration of every unit at the end of the line, so a development build never leaves the factory.",
    ],
    myth: {
      claim: "Hiding the test pads under epoxy or removing their labels secures the port.",
      truth: "Hidden pads only slow the search. Pin roles can still be found by testing, and epoxy can be cut or drilled away. Until the debug interface is disabled in protected configuration memory, any pad that answers is an entry point.",
    },
    terms: [
      {
        term: "JTAG",
        meaning: "A standard test interface with a few signal pins for reading and writing a chip's internal state.",
      },
      {
        term: "UART",
        meaning: "A two-wire serial link that sends bytes and text between two devices, often used as a console.",
      },
      {
        term: "Test pad",
        meaning: "An exposed copper spot on a circuit board that connects to a signal inside the chip.",
      },
    ],
  },
  "bootloader-downgrade": {
    how: [
      "A bootloader is the first program that runs after reset. Secure boot uses it to check each new firmware image before installing it. The check compares the image's signature with the vendor's public key. The vendor signs with a private key it keeps secret, so anyone holding the public key can confirm that the image came from the vendor and was not changed.",
      "Each image also carries a version number, and the device records the version it runs. A complete update rule has two parts. The signature must verify, and the new version must not be lower than a stored minimum. That minimum works like a ratchet. It moves up when a fixed release is installed and never moves down.",
      "The weakness sits in the gap between those parts. A signature proves that the vendor made an image. It says nothing about whether the image is current. Every release the vendor ever signed keeps a valid signature, including old releases with flaws that were fixed later. A bootloader that checks only the signature treats the oldest genuine image as acceptable as the newest.",
    ],
    attack: [
      "The attacker needs an older genuine image from the same vendor. Old firmware turns up in public archives, in resold units, and in changelogs that name the version where a flaw was fixed. The attacker sends the old image through the device's normal update path, over the network or a local port. The bootloader sees a valid signature and installs it.",
      "Cost is low. The attacker needs no vendor key and no break of the cryptography. They need the old file, knowledge of the flaw it still contains, and a way to deliver it. Success shows as a routine update log. Afterward the device runs the old code, and the flaw that the vendor already fixed is open again.",
    ],
    sample: {
      caption: "Update log from a smart thermostat that accepts an older release.",
      code: "# update log, smart thermostat\nfetch  image  v1.4.2  (update path)\ncheck  signature ........ OK  (vendor key)\ncheck  installed version ... 2.6.0 stored\ncheck  version rule ...... not configured\nwrite  image  v1.4.2 ..... done\nboot   v1.4.2 ............ running",
    },
    fix: [
      "Store a minimum version in protected memory and refuse any image below it, even when its signature is valid.",
      "Keep that minimum where only the bootloader can change it, such as one-time-programmable memory or a monotonic counter.",
      "Raise the minimum when a fixed release is installed, so every older release with that flaw stops installing for good.",
      "Keep checking the signature as well, because a version number on an unsigned image is easy to forge.",
    ],
    myth: {
      claim: "Signing every update with the vendor key makes older updates safe to install.",
      truth: "A signature shows that the vendor made an image, and an old release keeps that proof forever. Only a version check stops a device from going back to a release with a known flaw. Signatures and version rules cover different attacks, so each one is needed.",
    },
    terms: [
      {
        term: "Signature",
        meaning: "A value made with a private key that anyone can verify with the matching public key.",
      },
      {
        term: "Bootloader",
        meaning: "The small program that runs before the main firmware, which it loads and should check.",
      },
      {
        term: "Downgrade",
        meaning: "Installing an older firmware version over a newer one, which can reopen fixed flaws.",
      },
    ],
  },
  "flash-dump-secrets": {
    how: [
      "Many devices store settings and tokens in external flash memory. Flash keeps its data with the power off, and it sits on a separate chip from the processor. The processor reads it over a serial bus, usually SPI (Serial Peripheral Interface), and the firmware treats the contents as trusted. Designers often store a Wi-Fi password or a cloud token there as plain text, because the firmware reads it directly.",
      "A reader that connects to the chip's pins can copy its entire contents into a file. Secrets written as plain text show up in a simple text search, so an attacker finds them in minutes. Encryption helps only when its key is kept out of the chip. If the key sits beside the data, the dump holds both, and the encryption protects nothing.",
      "The weakness is where the key lives and whether the data is readable. A sound design encrypts sensitive fields before writing them, and keeps the key in the processor's protected key storage, out of reach of anyone reading the external chip. Download and programming modes that read memory over a serial link must also be closed in release builds. Otherwise they give the same access without any clip.",
    ],
    attack: [
      "The attacker needs the device in hand, which is the normal case for a secondhand unit. They clip a reader onto the flash chip, or lift the chip from the board, and read the full image. A cheap programmer and free software do the work, and reading a small flash chip takes seconds to minutes.",
      "Next the attacker searches the copy. They look for readable key names, token patterns and Wi-Fi fields, and they check for blocks of random-looking bytes, which suggest encryption. Where data is encrypted, they hunt for the key material nearby. Cost is low and the device keeps working, so the owner has no reason to suspect anything.",
    ],
    sample: {
      caption: "Search of a smart scale's flash dump for stored credentials.",
      code: "$ strings scale_flash.bin | grep -i -E \"psk|token|key\"\n0x01f400  wifi_psk=KitchenNet-2.4   # plain text\n0x01f430  cloud_token=a91c0e5f7d2b4e60  # plain text\n0x01f460  cfg_enc=1          # flag claims encryption\n0x01f470  cfg_key=3b8f9a21c47e0d55  # key beside data",
    },
    fix: [
      "Encrypt Wi-Fi passwords, tokens and other secrets before they are written to external flash, so the chip holds only ciphertext.",
      "Keep the decryption key in the processor's protected key storage, never in the flash image, so a chip reader cannot get it.",
      "Close ROM download and programming modes in release builds, so nobody can read flash through a serial port on the board.",
      "Give every unit its own key, so one dumped device reveals nothing about the rest of the fleet.",
    ],
    myth: {
      claim: "Encoding the settings in base64 or XOR hides them from anyone who dumps the chip.",
      truth: "Base64 and XOR are reversible encodings, not secrets. A reader decodes them with a standard tool or a guessed constant in seconds. Real protection needs strong encryption with a key that the flash image does not contain.",
    },
    terms: [
      {
        term: "Ciphertext",
        meaning: "Data scrambled by encryption, which cannot be read without the matching key.",
      },
      {
        term: "Encryption key",
        meaning: "The secret value that turns readable data into ciphertext and back again.",
      },
      {
        term: "Download mode",
        meaning: "A boot mode that accepts code or memory reads over a serial link, used by factories and repair tools.",
      },
    ],
  },
  "tamper-switch-bypass": {
    how: [
      "A tamper switch reports that a case was opened. A common design is a tamper loop, a wire that runs around the enclosure and ends at an input pin on the processor. While the loop is intact, it holds the pin at one level. Opening the case breaks the loop, and a pull resistor moves the pin to the other level, which the firmware reads as an alarm.",
      "The firmware checks that pin at boot and sometimes on a timer. Two weaknesses matter. First, if a cut loop settles at the same level as an intact one, the firmware sees nothing. Second, if the verdict lives only in RAM (random-access memory, which loses its contents at power off), a reboot erases it. The device can then run normally after an attack and never report what happened.",
      "A sound design treats any reading that is not clearly intact as tampering. It stores the verdict in non-volatile memory, checks it at every boot, and blocks service until an authorized process clears it. The alarm must survive power loss, because a careful attacker reboots the device to erase the evidence.",
    ],
    attack: [
      "The attacker opens the machine, which often needs only a common screwdriver. They cut or bridge the loop wire so the pin reads as intact, then power the machine. If it runs normally, the loop logic was weak. If it refuses service, the attacker may cycle power and check whether the verdict clears on reboot.",
      "Cost is modest: basic tools and some time. No cryptography is broken. Success leaves no log entry, and the machine looks normal to an operator reading its screen. The attacker can then use the unit while the firmware still believes the case is closed.",
    ],
    sample: {
      caption: "Serial log of a vending machine after its cash door loop was cut.",
      code: "# vending controller, serial log\nboot: tamper pin D4 = LOW\nboot: loop state = intact       # cut loop also reads LOW\nboot: tamper verdict = clear\n(cash door opened, loop cut, power cycled)\nboot: tamper pin D4 = LOW\nboot: loop state = intact\nboot: tamper verdict = clear    # RAM only, reboot erases it",
    },
    fix: [
      "Treat an open, shorted or unreadable loop as tampering, so only a clearly intact loop lets the device run.",
      "Store the tamper verdict in non-volatile memory, so a reboot or power loss cannot erase it.",
      "Check the stored verdict at every boot and block service until it is cleared through an authorized process.",
      "Destroy or lock the keys when tampering is detected, so a cut loop cannot leave secrets readable.",
    ],
    myth: {
      claim: "A second tamper switch wired to the same loop doubles the protection.",
      truth: "Both switches feed the same pin check. Shorting or bridging the loop defeats every switch on it at once. Extra sensors help only when each one reports on its own, and a break in any one of them raises the alarm.",
    },
    terms: [
      {
        term: "Tamper loop",
        meaning: "A wire run around an enclosure whose break or short signals that the enclosure was opened.",
      },
      {
        term: "Pull resistor",
        meaning: "A resistor that holds an input pin at a known level when nothing else drives it.",
      },
      {
        term: "Non-volatile memory",
        meaning: "Memory that keeps its contents with the power off, such as flash or EEPROM.",
      },
    ],
  },
  "signed-boot-chain": {
    how: [
      "Secure boot builds a chain of checks. The first code and key, the root of trust, sit in read-only memory inside the processor and cannot be changed. That code verifies the signature of the next stage, such as a bootloader or kernel, and jumps to it only when the check passes. The stage verifies the one after it, and so on down to the application.",
      "The verification key must be anchored in memory that cannot be rewritten, usually one-time-programmable (OTP) memory, which is written once at the factory. Each stage checks a hash of the next image with a signature. A hash is a fixed-length fingerprint of a file's bytes, so any change to the file produces a different fingerprint. Each stage should run only the bytes it checked.",
      "The weakness is any link that skips its check. A chain is only as strong as its weakest stage. A common failure is a recovery or fallback path that loads an unsigned image when verification fails. Another is an application that trusts the kernel's report instead of checking its own image. A key stored in rewritable flash is worse still, because an attacker can replace it along with the image it was meant to check.",
    ],
    attack: [
      "The attacker looks for a stage that runs without a check. They study the boot logs, the firmware layout, and any recovery mode the device offers. If the root key sits in writable flash, they may replace it and sign their own image. If a fallback path skips verification, they place an unsigned image where that path loads from.",
      "Tools are a flash programmer, a way to reach the boot process, and patience to map the stages. Cost is moderate: hardware access and time, with no break of the signature algorithm. Success shows as attacker code running on the device, while the boot log marks the checked stages as verified and stays silent about the one that was not.",
    ],
    sample: {
      caption: "Boot log from a sprinkler controller that loads its app without a check.",
      code: "# boot log, sprinkler controller\nrom: root key read from flash slot 2    # writable\nstage1: key OK, loader signature OK\nloader: kernel signature OK\nloader: recovery flag set, verify skipped\nkernel: app.bin loaded (no signature line)\napp: running",
    },
    fix: [
      "Put the root verification key in one-time-programmable memory, so no update or attacker can change what the first stage trusts.",
      "Verify each stage, including the application, before control passes to it, so no stage runs on the word of the one before.",
      "Remove unsigned fallbacks and recovery paths from release firmware, or apply the same signature check to them.",
      "Load each image into memory once, verify that copy and run it, rather than reading the file from flash a second time.",
    ],
    myth: {
      claim: "Checking only the application's signature is enough to secure boot.",
      truth: "The application's check runs only after earlier code has run. If an attacker replaces an early stage, that stage can skip or fake the application check. Every stage needs a check anchored in something the attacker cannot change.",
    },
    terms: [
      {
        term: "Root of trust",
        meaning: "The first code and key in a device, which everything after it relies on and which must not change.",
      },
      {
        term: "Hash",
        meaning: "A fixed-length fingerprint of a file, which changes whenever any byte of the file changes.",
      },
      {
        term: "Public key",
        meaning: "The shareable half of a key pair, used to verify signatures made with the matching private key.",
      },
    ],
  },
};
