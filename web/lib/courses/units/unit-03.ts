/** Unit 3: Protocol & Signal Attacks. Reading chapters by lab. Plain data; see docs/COURSE_AUTHORING_GUIDE.md. */
import type { LabChapter } from "../types";

export const chapters: Record<string, LabChapter> = {
  "signal-replay": {
    how: [
      "Replay works because the device decides from the frame alone. A frame carries an opcode, a payload and, in a weak design, nothing that ties it to a moment. The device checks that the frame parses and that the opcode is one it knows, then acts. A recording of a correct frame passes every test, because the device keeps no memory of having seen it before.",
      "Freshness needs state. The device stores a value that only grows, such as a counter, and accepts a frame only when its counter is higher than the stored one. A timestamp can do the same job, but it needs a clock the attacker cannot set, and a clock that resets at power-up offers no protection. The stored value must survive a reboot, or old frames become valid again.",
      "The weak point is the missing link between what a frame claims and what the device has already seen. A plain counter is readable, and an attacker can build a frame with any higher number. A message authentication code (MAC) computed over the counter and the command binds them together, so a new value cannot be produced without the key.",
    ],
    attack: [
      "An attacker records one valid frame from a pet door's remote, using a software-defined radio tuned to the same frequency, and keeps the recording. Later, the attacker transmits it near the door. The door accepts the frame and opens. The attacker needs no key and no understanding of the frame format, only a capture and a transmitter.",
      "The cost is modest radio hardware and the patience to wait for a capture. The door shows no sign of the replay, because each accepted frame looks exactly like a legitimate one.",
    ],
    sample: {
      caption: "Two frames from a pet door remote, captured on separate days",
      code: "# capture, button press 1, day 1\nframe: 7A 03 44 9C  len=4  opcode=OPEN\n# capture, button press 2, day 9\nframe: 7A 03 44 9C  len=4  opcode=OPEN  <- identical",
    },
    fix: [
      "Put a counter or timestamp window in every command, and have the device refuse any frame it has already accepted.",
      "Store the last accepted value in non-volatile memory, and update it before the action runs, so a power cut cannot reopen a replay window.",
      "Sign each frame with a key the attacker cannot read, covering the counter, so the device can reject forged new values.",
      "Use challenge-response where the link allows it: the device sends a fresh random value, and the remote answers with a MAC over it.",
    ],
    myth: {
      claim: "Encrypting the frame with a strong cipher stops replays.",
      truth: "Encryption hides the content, but the encrypted bytes still repeat. A recorded encrypted frame replays just as well, unless the plaintext holds a fresh value that the device checks.",
    },
    terms: [
      {
        term: "Replay attack",
        meaning: "Resending a captured valid message so the receiver acts on it again.",
      },
      {
        term: "Non-volatile memory",
        meaning: "Storage that keeps its contents with the power off, such as flash memory.",
      },
      {
        term: "Software-defined radio",
        meaning: "A radio whose signal processing runs in software, so it can record and transmit arbitrary frames.",
      },
      {
        term: "Challenge-response",
        meaning: "A protocol in which one side sends a fresh random value and the other proves knowledge of a key by answering it.",
      },
    ],
  },
  "missing-crc-integrity": {
    how: [
      "A CRC (cyclic redundancy check) is a remainder from polynomial division over the bytes of a frame. The sender appends the remainder, and the receiver repeats the division and compares the results. CRCs detect all short burst errors and nearly all other random errors caused by line noise. A CRC is unkeyed. Its result depends only on the data, so anyone who knows the algorithm can compute it.",
      "Firmware reads the trailing bytes, parses each field and applies the command. If the check is computed but never compared, the code path trusts every byte, including the bytes corrupted in transit. A setpoint with a wrong value goes straight to the driver for the pump, and nothing in the path stops it.",
      "The weak point is twofold. Ignoring the result removes protection against noise. Even a correct check only proves that the bytes match what the sender computed, so an attacker who edits a frame can recompute the CRC. Deliberate changes need a keyed code, and every value still needs its own range check.",
    ],
    attack: [
      "An attacker with access to the bus, through a tap on the cable or a compromised node on the same link, captures a valid frame. They change the setpoint field, recompute the CRC with the standard polynomial and send the modified frame. The pump accepts it, because the frame is internally consistent and the check passes.",
      "The cost is a tap and a small script. The edit leaves no error on the line, and the controller records nothing unusual, so the change looks like a normal command from the supervisor.",
    ],
    sample: {
      caption: "Setpoint frame in transit, before and after an edit",
      code: "# original, from the controller\nSP:120;CRC:5E2A\n# edited in transit, CRC recomputed by the attacker\nSP:900;CRC:F1B7\n# firmware checks CRC, prints OK, no range check",
    },
    fix: [
      "Compare the computed check with the received one on every frame, and drop any frame that fails before it reaches the actuator.",
      "Replace a plain CRC with a keyed message authentication code when an attacker can reach the bus, since a CRC only detects noise.",
      "Enforce minimum and maximum values in the firmware for every setpoint, and add a rate-of-change limit as well.",
      "Log rejected frames and raise a fault after repeated failures, so tampering and wiring faults are visible to the operator.",
    ],
    myth: {
      claim: "A longer or stronger CRC makes tampering impossible.",
      truth: "Anyone who knows the algorithm can recompute an unkeyed check, and CRC-32 is a published standard. Only a secret key makes a tag unforgeable. A better polynomial improves noise detection and nothing more.",
    },
    terms: [
      {
        term: "Setpoint",
        meaning: "The target value a controller tries to reach, such as a flow rate or a temperature.",
      },
      {
        term: "Actuator",
        meaning: "A part that turns a control signal into physical action, such as a valve, heater or motor.",
      },
      {
        term: "Keyed MAC",
        meaning: "A message authentication code computed with a secret key, so only holders of the key can produce a valid tag.",
      },
      {
        term: "Range check",
        meaning: "A test that confirms a value lies between a minimum and maximum before the system uses it.",
      },
    ],
  },
  "timing-side-channel": {
    how: [
      "A comparison loop does work for each byte it checks. If it returns at the first mismatch, the number of iterations depends on the guess, so the total time depends on how many leading bytes were right. A microcontroller runs such a loop at a steady rate, so a difference of a few microseconds can be measured over a wired link.",
      "Constant-time code avoids data-dependent branches and early exits. A common pattern XORs each pair of bytes, combines the differences with OR, and decides once at the end. The compiler must not rewrite that combination into an early exit, so careful implementations use library routines built for the purpose and check the compiled output.",
      "The weak point is the timing itself. A device that answers correctly, but with a small, guess-dependent delay, still tells the attacker which guesses made progress. Timing can leak through caches, power draw and error messages too, so every measurable difference counts.",
    ],
    attack: [
      "An attacker sends many guesses through the normal interface and records each reply time, averaging across many trials to cut network jitter. Guesses that extend the correct prefix add a measurable delay, so the attacker fixes one digit position at a time. Unlimited attempts make this practical.",
      "The cost is time and a stable connection. The device logs only ordinary requests, so the owner sees a normal stream of failed guesses and no alarm. A device on a busy network adds jitter, which the attacker handles by repeating each guess more often.",
    ],
    sample: {
      caption: "Reply timing from a ticket machine's admin PIN check, in microseconds",
      code: "guess 1?????  avg 412 us\nguess 2?????  avg 411 us\nguess 7?????  avg 418 us\nguess 73????  avg 425 us\nguess 739???  avg 432 us",
    },
    fix: [
      "Compare every byte on every attempt, combine the differences, and decide once, so the reply time does not depend on the guess.",
      "Count failed attempts per credential, and lock or slow down after a small number, so averaging over many tries becomes impractical.",
      "Verify constant-time behavior on the compiled image with timing tests, since optimizers can reintroduce early exits.",
      "Return one generic failure message with the same timing, so a reply reveals only success or failure.",
    ],
    myth: {
      claim: "Adding a random delay to every reply hides the timing.",
      truth: "Random jitter adds noise, and averaging removes noise given enough samples. Only equal work for every guess removes the signal. A delay added after failures only shifts the measurement.",
    },
    terms: [
      {
        term: "Side channel",
        meaning: "Information leaked through physical behavior such as timing, power use or emissions, rather than through the data itself.",
      },
      {
        term: "Constant-time",
        meaning: "Code whose running time does not change with secret values.",
      },
      {
        term: "Early exit",
        meaning: "A return or break that stops a loop as soon as the result is known, which can reveal how far it got.",
      },
      {
        term: "Jitter",
        meaning: "Random variation in the time a reply takes, caused by network traffic or processor scheduling.",
      },
    ],
  },
  "static-nonce": {
    how: [
      "AES-GCM (Advanced Encryption Standard in Galois/counter mode) produces a keystream by encrypting counter blocks built from the nonce, then XORs the keystream into the plaintext. A separate authentication tag is computed over the ciphertext and any associated data, using a hash in a finite field. The tag check fails for any change in transit. Each keystream depends on the key and the nonce together, so both must be unique for every message.",
      "Two messages with the same key and nonce produce the same keystream. An observer who has both ciphertexts can XOR them and cancel the stream, leaving the XOR of the two plaintexts. Reuse also lets an attacker recover the hash key behind the tag, which makes forging messages possible.",
      "The weak point is where the nonce comes from. A constant, a counter that resets or a clock that repeats all make the same value appear twice. A random 96-bit nonce is safe only up to a limit on message count, because collisions become likely at high volume. A counter saved in non-volatile memory, combined with a per-device key, avoids both problems.",
    ],
    attack: [
      "An attacker records the ciphertexts of two readings sent under the same key and nonce, which is easy when the traffic is broadcast over radio. XORing the two ciphertexts removes the keystream. If the attacker knows or can guess part of one reading, such as a fixed report format, they recover the corresponding part of the other. Forgery takes more messages and analysis.",
      "The cost is a receiver or a capture log and some knowledge of the message format. The meter keeps working normally, so nothing in its behavior reveals the problem.",
    ],
    sample: {
      caption: "Two encrypted meter reports sent under one key and a fixed nonce",
      code: "# two reports, one key, nonce 00 00 ... 00\nreport 1  ct = 3D 9A C1 07 55 EE\nreport 2  ct = 3C 9B C0 06 55 E0\n# XOR of the two ct: 01 01 01 01 00 0E",
    },
    fix: [
      "Generate a fresh nonce for every message, or derive it from a counter that is saved in non-volatile memory and never repeats.",
      "Use a separate key for each device, so that even a repeated nonce stays confined to one device.",
      "Have the receiver track the highest nonce it has accepted and reject repeats, so a reused value is caught on arrival.",
      "Set a message limit per key, and rotate keys before the count approaches the bound for random nonces.",
    ],
    myth: {
      claim: "Making the nonce secret, or hashing it, makes reuse safe.",
      truth: "A nonce never needed to be secret. Reuse breaks GCM whatever the nonce looks like, because the keystream depends only on the key and the nonce. Uniqueness is the requirement, and hashing a constant still produces the same value each time.",
    },
    terms: [
      {
        term: "Keystream",
        meaning: "A pseudorandom bit sequence generated from a key and nonce, then XORed with data to encrypt it.",
      },
      {
        term: "Authentication tag",
        meaning: "A short value computed over a ciphertext that proves the message was not changed and used the right key.",
      },
      {
        term: "XOR",
        meaning: "Exclusive-or, a bitwise operation in which matching bits cancel to zero, so applying it twice restores the original.",
      },
      {
        term: "Non-volatile memory",
        meaning: "Storage that keeps its contents with the power off, such as flash memory.",
      },
    ],
  },
  "rolling-code-desync": {
    how: [
      "A rolling-code fob holds a secret key and a counter. Each press increments the counter, computes a tag over it with a cipher or a message authentication code (MAC), and transmits the counter and tag. The receiver holds the same key and its own last-accepted counter. For each incoming code, it checks the counters in a small window ahead of its last value, and it accepts a match only if the tag verifies.",
      "The window exists because presses can happen out of range, where the receiver never hears them. Those presses advance the fob's counter while the receiver stays put. A window that is too small strands the owner, and one that is too large lets more unused codes be banked. Designs resolve this with a resync step, such as two consecutive valid codes, that moves the receiver forward.",
      "The weak point is the trust placed in the counter. A code is evidence only when its tag verifies, and a forged frame should never be able to change the receiver's state. The window and the resync rule set how much harm a recorded or forged code can do, so both must be narrow.",
    ],
    attack: [
      "An attacker jams the receiver while recording the fob. The owner's first press seems to fail, so they press again, and that press is jammed and recorded too. The attacker then plays back the first code, and the door opens as the owner expects. The second code is still unused, so the receiver will accept it later, when the owner is away. No key is needed.",
      "The cost is two radio devices and a spot close enough to the receiver. Jamming is illegal in most places, and the owner sees only a press that did not work the first time. The banked code stays useful for as long as the owner makes no press that the receiver accepts.",
    ],
    sample: {
      caption: "Receiver log for a boat winch controller, counter window of 16",
      code: "rx ctr=0x0041 tag=ok   accept  last=0x0041\nrx ctr=0x0043 tag=ok   accept  last=0x0043  (0x42 lost)\nrx ctr=0x0042 tag=ok   refuse  older than last\nrx ctr=0x0050 tag=bad  refuse  tag mismatch",
    },
    fix: [
      "Accept a code only when its counter sits inside a small window above the last accepted value and its tag verifies.",
      "Keep the window narrow, and add a resync procedure that needs several consecutive valid codes, so a few lost presses do not strand the owner.",
      "Write the counter to non-volatile memory after each accepted press, and read it back at startup, so a power cycle cannot reset it.",
      "Use a cipher or MAC with a per-device key, so a recorded code cannot be altered to target a different counter value.",
    ],
    myth: {
      claim: "A rolling code that changes on every press cannot be recorded and reused.",
      truth: "A recorded code can be used until the receiver accepts a newer one. The rolling pattern blocks reuse only after that point, so a code captured during a jam stays useful for a while.",
    },
    terms: [
      {
        term: "Counter window",
        meaning: "The range of counter values beyond the last accepted one that a receiver still considers valid.",
      },
      {
        term: "Resync",
        meaning: "A procedure that brings a receiver back in step with the fob after presses were missed.",
      },
      {
        term: "Jamming",
        meaning: "Blocking a radio signal with noise so the receiver never sees a transmission.",
      },
      {
        term: "Tag",
        meaning: "A short value computed with a secret key that proves a message came from someone holding that key.",
      },
    ],
  },
};
