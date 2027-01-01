/** Unit 1: Serial & Physical Basics. Reading chapters by lab. Plain data; see docs/COURSE_AUTHORING_GUIDE.md. */
import type { LabChapter } from "../types";

export const chapters: Record<string, LabChapter> = {
  "uart-snooping": {
    how: [
      "A UART (universal asynchronous receiver/transmitter) sends one byte at a time. Each byte is framed by a start bit, eight data bits and a stop bit, and both ends agree on the bit rate first. The transmitter pulls the line low for the start bit, then shifts the data bits out, least significant bit first. The receiver samples at the agreed rate and rebuilds each byte. Nothing in the frame carries an address or a signature, so every device on the line receives the same bytes.",
      "Firmware uses a print call to report what the program is doing. The call pushes text into the transmit pin, and nothing in the output path checks what that text contains. On a bench, that is useful. When the same build ships, the print runs in the field, and the pin stays on the board.",
      "The weak point is the data path. The logic behind a check can be correct, and the secret can still be sent down a channel that anyone can clip onto. Security then rests on keeping the header out of reach, which is a physical control that a software change cannot supply.",
    ],
    attack: [
      "An attacker with access to the enclosure connects a USB-to-serial adapter to the exposed pins, matches the bit rate in a terminal program and logs everything the board prints. Unlabeled pins can be found with a meter, or by watching which pin sends a steady stream at boot. Because the firmware prints on every boot and on every input, a single capture often holds the secret and the checks made against it.",
      "The cost is a few dollars of hardware and a few minutes at the board. The attack needs no exploit and leaves no trace on the device, so the enclosure is often the only barrier between the pins and anyone who wants the output.",
    ],
    sample: {
      caption: "Greenhouse controller boot log, captured on a serial adapter at 115200 baud",
      code: "[boot] greenhouse-ctl fw 1.4.2\n[boot] wifi ssid=shed-net\n[boot] wifi psk=Sprout-Kiln-8841   <- plain text\n[cmd ] rx \"valve open zone 3\"\n[cmd ] ok",
    },
    fix: [
      "Remove every print that carries a secret, such as a key, passphrase or token, because a serial line cannot keep one private.",
      "Compile debug output out of release builds, so the shipped image cannot switch it back on.",
      "Log events as short codes, such as 'auth failed' or 'boot ok', so an operator sees what happened without the material that caused it.",
      "Treat every exposed pin as public, and design the output so that a reader learns nothing they could use.",
    ],
    myth: {
      claim: "Hex-encoding the debug output hides the secret from anyone reading the serial port.",
      truth: "Hex is a reversible encoding with no key. Anyone can decode the dump with a short script, so the secret still crosses the wire in usable form. Only removing the value from the output protects it.",
    },
    terms: [
      {
        term: "Baud rate",
        meaning: "The bit rate that two serial devices agree on, such as 115200 bits per second.",
      },
      {
        term: "Debug output",
        meaning: "Text a program prints while it runs, meant for developers and often left in shipped firmware.",
      },
      {
        term: "Serial header",
        meaning: "A row of exposed pins on a board that gives direct access to a serial link.",
      },
      {
        term: "Start bit",
        meaning: "The first bit of each UART byte, which pulls the line low to tell the receiver to begin sampling.",
      },
    ],
  },
  "baud-rate-mismatch": {
    how: [
      "A baud rate sets how long each bit lasts on a serial line. At 9600 baud a bit lasts about 104 microseconds, and at 115200 baud about 8.7 microseconds. The receiver watches for the falling edge of a start bit, then samples the middle of each bit period. If it expects a different period, its samples drift across bit boundaries and the bytes come out as noise.",
      "The speed is a configuration value, and it protects nothing. Common rates form a short list, and a measured bit period points at one of them within a few tries. A service console behind a header inherits this weakness. The data reaches the pin, and the pin is reachable, so the speed only sets how long a tester must search.",
      "The weak point is the secret itself. A console that prints a service key reveals it as soon as the speed matches, however unusual that speed is. An odd rate only adds a delay before the same text appears.",
    ],
    attack: [
      "An attacker connects a logic analyzer to the unused header and records the line while the board runs. The shortest pulses in normal traffic are usually one bit long, so their width gives the bit period. The attacker rounds that to the nearest standard rate, then opens a terminal at that speed and reads the output. The whole process takes minutes with basic equipment.",
      "The attacker needs no knowledge of the firmware, only physical access to the header. The cost is the analyzer and a short period of listening. The device shows nothing unusual to its owner, and a board on a bench is often left running for hours, which gives the attacker all the time they need.",
    ],
    sample: {
      caption: "Pool heater controller, telemetry on one port and a service console on another",
      code: "// main port, 9600 baud\ntemp=27.4 pump=on ok\ntemp=27.5 pump=on ok\n// side header, 38400 baud\nsvc> ready\nsvc> key=PoolHeat-7Q3X-88",
    },
    fix: [
      "Remove the secret from the console output entirely, since no speed setting can keep a value private once it is transmitted.",
      "Require a credential before the console reveals anything, so a reader who finds the speed still receives no secret.",
      "Compile the service console out of the release image, or enable it only from a maintenance build that cannot be shipped by mistake.",
      "Review every port a device exposes, including headers left for manufacturing, and assume that each one will eventually be found.",
    ],
    myth: {
      claim: "Choosing an unusual baud rate keeps a console private.",
      truth: "Testers try the common rates within seconds, and a logic analyzer measures bit timing directly. The unusual speed adds a short delay, and the full text arrives once the rate matches.",
    },
    terms: [
      {
        term: "Bit period",
        meaning: "The time one bit occupies on the line, which is the inverse of the baud rate.",
      },
      {
        term: "Logic analyzer",
        meaning: "A tool that records the state of digital pins over time so the waveform can be studied.",
      },
      {
        term: "Telemetry",
        meaning: "Measurements a device sends regularly to another system, such as temperature or pump status.",
      },
      {
        term: "Service console",
        meaning: "A text interface that technicians use to inspect or configure a device.",
      },
    ],
  },
  "i2c-bus-sniffing": {
    how: [
      "I2C (inter-integrated circuit) is a two-wire bus. Every device shares the data line (SDA) and the clock line (SCL), and each device has a seven-bit address. A controller begins a transfer with a start condition, sends an address byte, then reads or writes data bytes while it drives the clock. The receiving device answers each byte with an acknowledge bit. Every device on the bus sees every transfer, and the protocol has no field that hides the payload.",
      "In this design, a charger's display board asks its control board for an access token whenever the screen changes. The control board replies with the token in ordinary data bytes. The same bytes travel the cable run, and the token is identical on every request, so one recording is enough to reproduce it.",
      "The weak point is a reusable secret sent over a shared medium. A challenge-response exchange avoids that. The verifier sends a fresh random value, and the other side returns a message authentication code (MAC) computed with a key it stores, so the key itself never travels.",
    ],
    attack: [
      "A passive attacker clips a logic analyzer onto SDA and SCL, usually at a connector or a header, and records normal use. The analyzer's decoder splits each transfer into its address, direction and data bytes. The attacker only needs to trigger the ordinary screen change while recording. The board never notices, because the probe adds no traffic.",
      "The cost is a logic analyzer and access to the cable run. Because the token does not change, the recording stays valid for as long as the board accepts that token.",
    ],
    sample: {
      caption: "Decoded I2C transaction from a charger's display board",
      code: "S  addr 0x3C W  ack\n   cmd  0x07            ack\nS  addr 0x3C R  ack\n   data 9B 1E 40 7D ...  ack  <- token\n   P                     (stop)",
    },
    fix: [
      "Keep reusable secrets off the shared bus, and let the two boards prove they share a key without sending it.",
      "Use a fresh random challenge for every exchange, so a captured reply answers only the question it was built for.",
      "Authenticate the reply with a MAC over the challenge, so the answer cannot be forged or reused later.",
      "Store a long random key in protected memory rather than a short value a person types, because short values can be searched exhaustively.",
    ],
    myth: {
      claim: "Encrypting the bus traffic with a fixed key makes the bus safe to use.",
      truth: "A fixed key stored in both chips can be pulled from firmware, and identical requests produce identical encrypted bytes. A recording can then be replayed. Fresh challenges stop replay, and a protected key stops extraction.",
    },
    terms: [
      {
        term: "SDA and SCL",
        meaning: "The data and clock wires of an I2C bus, shared by every device connected to it.",
      },
      {
        term: "Acknowledge bit",
        meaning: "A bit that the receiving device sends after each byte to confirm that it arrived.",
      },
      {
        term: "Message authentication code",
        meaning: "A short tag computed from a message and a secret key, which proves the sender holds that key.",
      },
      {
        term: "Challenge-response",
        meaning: "A protocol in which one side sends a random value and the other proves knowledge of a key by answering it.",
      },
    ],
  },
  "spi-bus-eavesdrop": {
    how: [
      "SPI (serial peripheral interface) connects a microcontroller to a peripheral chip with four signal lines: a clock, data out, data in and a chip select. The controller drives the clock, and bits shift in and out on each clock edge. It holds the chip select low for the length of a transfer. SPI carries bytes exactly as they are written, with no framing that could hide them.",
      "Board traces are ordinary copper. Each one runs between two pins, and a probe can touch it at a via, a test point or the leg of a chip. A trace is a passive wire, so the probe sees whatever the controller sends, and the receiving chip cannot tell that anyone is listening.",
      "In this design, a wildlife camera's microcontroller holds a radio network key and writes it into the radio at every boot, because the radio forgets it without power. The radio could encrypt on its own once it held the key. Its key crosses the board each time the board powers up, where a probe can record it.",
    ],
    attack: [
      "An attacker with access to the board sets a logic analyzer to the SPI clock, uses the chip select as the trigger and power-cycles the device to record the boot. Decoding the capture gives the bytes written to the radio, one transfer at a time. The probe is placed on test points or clipped to pins, so the board needs no modification.",
      "The cost is an analyzer and time at the bench. A probe on a test point leaves the board in service, so the owner has no sign that the key has left the device. The same key can then be loaded into any other radio that accepts it, for as long as the network keeps using it.",
    ],
    sample: {
      caption: "Decoded SPI capture of a radio's boot-time key write",
      code: "CS low                        // select radio\nWR 0x20 0x0F                  // mode register\nWR 0x21 0x6A 0x11 0xE3 0x5C  // key block\nCS high",
    },
    fix: [
      "Provision the key into the radio once, during manufacturing, so no boot-time transfer ever carries it.",
      "Let the radio hold its key and encrypt on its own, so the microcontroller sends plain readings and never the key.",
      "Block runtime firmware from loading or reading keys, so a reflashed image cannot ask for them.",
      "Treat every board trace as a wire that anyone holding the board can measure, and design the threat model around that.",
    ],
    myth: {
      claim: "Masking the key with a constant before each transfer hides it on the bus.",
      truth: "Anyone who knows the constant undoes the mask, and the constant usually sits in the same firmware an attacker can read. The masked key still crosses the board at every boot.",
    },
    terms: [
      {
        term: "Chip select",
        meaning: "A control line that tells one peripheral on a shared bus that a transfer is meant for it.",
      },
      {
        term: "Test point",
        meaning: "A small exposed pad on a board, placed so a technician can measure a signal.",
      },
      {
        term: "Secure element",
        meaning: "A separate chip built to store keys and run cryptography without revealing the key.",
      },
      {
        term: "Runtime",
        meaning: "The period after boot and setup when the device runs its normal program.",
      },
    ],
  },
  "uboot-console": {
    how: [
      "Boot starts in a fixed order. A small read-only memory built into the processor runs first and loads a bootloader from flash. The bootloader sets up memory and reads an environment, a set of named values in flash that can include commands to run. When its countdown ends, it runs the boot command and hands control to the operating system kernel, which then starts its first process.",
      "The countdown is an open window. During it, the serial console accepts input, and a keypress stops the automatic boot and opens the bootloader prompt. That prompt accepts commands, including commands that change the environment and save it back to flash. Whoever controls those values decides what the next stage runs.",
      "The weak point is the layer beneath every operating system control. A login in the kernel never runs, because the kernel is not loaded yet. Access to the prompt and to the environment must be guarded at the bootloader, or the rest of the chain has nothing to protect it. Each stage must verify the next one before handing over control, or the gap between them becomes the entry point.",
    ],
    attack: [
      "An attacker with physical access opens the case, connects a USB serial adapter to the console pins and powers the device on. They watch the countdown and send a keypress inside it. From the prompt they can read memory, list the environment and change boot arguments, then continue into a shell. The board is not modified.",
      "The cost is a serial adapter and a few minutes at the bench. No knowledge of the operating system is needed, and the only record is the boot log. A device that reboots often offers the same window each time, so the attacker can return whenever the board is powered.",
    ],
    sample: {
      caption: "Boot log from a set-top box serial console, with the autoboot window",
      code: "U-Boot (set-top rev B)\nDRAM:  512 MiB\nHit any key to stop autoboot\nAutoboot in 2 seconds\nBooting kernel from flash ...",
    },
    fix: [
      "Require a password before the bootloader prompt accepts commands, and let a normal boot continue without one.",
      "Disable the interrupt window in production builds, so a keypress cannot stop the automatic boot.",
      "Sign the kernel and the boot environment, and have the bootloader refuse any value it cannot verify.",
      "Turn the serial console off in production, or tie it to a physical switch, so the pins do not offer a prompt by default.",
    ],
    myth: {
      claim: "A shorter boot countdown or hidden console pins keeps an attacker out of the prompt.",
      truth: "The countdown only sets how long a person has to act, and a serial connection can be made in seconds. Hidden pins remain wired, and a probe on them reads the same traffic. Access control has to sit at the prompt itself.",
    },
    terms: [
      {
        term: "ROM",
        meaning: "Read-only memory built into a chip, which holds the first code the chip runs at power-up.",
      },
      {
        term: "Environment",
        meaning: "Named settings stored in flash that a bootloader reads, and may run, during boot.",
      },
      {
        term: "Autoboot",
        meaning: "The default action of a bootloader, which starts the kernel when its countdown ends.",
      },
      {
        term: "Kernel",
        meaning: "The core of an operating system, loaded by the bootloader and responsible for running everything else.",
      },
    ],
  },
  "exposed-jtag-pads": {
    how: [
      "JTAG (joint test action group) is a standard debug interface defined by IEEE 1149.1. Four wires, the clock (TCK), mode select (TMS), data in (TDI) and data out (TDO), drive a state machine inside the chip. A tool shifts bits through that state machine to select a data register, which can belong to a boundary-scan chain or to an on-chip debug module. The debug module can halt the processor and access its buses, so the tool reads or writes memory as if it were the processor.",
      "Chips read fuses at reset. Fuses are one-time-programmable bits that set the debug configuration and the read protection for flash. A factory burns them once. If a board leaves the factory with development settings, the debug route stays open even when the application never uses it.",
      "In this design, a fitness scale's main chip keeps its debug modules enabled, and its test pads sit next to the package. The pads are found by checking which ones answer in a known pattern. After that, the debug module accepts requests without any credential, because the fuses that would require one were never set.",
    ],
    attack: [
      "An attacker finds candidate pads with a multimeter, checking for continuity to ground and to the supply. A JTAG finder then tries pin combinations and reports which ones respond in the expected pattern. Once the pins are mapped, a debug probe halts the chip and reads the flash through the debug interface. The resulting image can be searched for keys, certificates and passwords.",
      "The cost is a probe, a finder and a few hours. The attack leaves no trace on a board that was shipped with an open port, and it needs no knowledge of the firmware.",
    ],
    sample: {
      caption: "Fuse report from a fitness scale's production image",
      code: "# fuse report, production image\ndebug_swd      = open\njtag_enable    = yes\nreadout_level  = 0    # flash readable\nboot_verify    = on",
    },
    fix: [
      "Burn the protection into the chip before shipping, because a setting in application code runs after the debug port is already open.",
      "Block flash readback in the fuses, and confirm on a production unit that a stolen board cannot be dumped.",
      "Remove or bury test pads where the design allows it, which slows discovery but is never the only control.",
      "Check the locked state with the real tool on a sample unit, and confirm that a reset does not reopen the port.",
    ],
    myth: {
      claim: "Covering the pads with epoxy or conformal coating hides the debug port.",
      truth: "Coating slows casual access, but the traces under it still reach the chip's pins, and a careful tester can scrape it away. Only the fuses close the port, so they must be verified on production units.",
    },
    terms: [
      {
        term: "Debug module",
        meaning: "Hardware inside a chip that can halt the processor and access its memory for a connected tool.",
      },
      {
        term: "Fuse",
        meaning: "A one-time-programmable setting inside a chip that survives power loss and cannot be erased by software.",
      },
      {
        term: "Flash readback",
        meaning: "Reading the stored program back out of a chip's flash memory through some interface.",
      },
      {
        term: "Test pad",
        meaning: "An exposed copper point on a board, placed for manufacturing tests and often left unlabeled.",
      },
    ],
  },
};
