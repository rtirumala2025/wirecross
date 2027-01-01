/** Unit 6: Automotive & Industrial. Reading chapters by lab. Plain data; see docs/COURSE_AUTHORING_GUIDE.md. */
import type { LabChapter } from "../types";

export const chapters: Record<string, LabChapter> = {
  "can-bus-spoofing": {
    how: [
      "CAN (Controller Area Network) is a shared bus, and every node sees every frame. A frame carries an identifier, up to eight data bytes and a CRC (cyclic redundancy check), which catches bit errors from electrical noise. Receivers use acceptance filters to pass along only the IDs their program needs.",
      "When two nodes start sending at once, the bus settles the collision by ID, with the lower number winning. The receiving controller checks the CRC and the protocol bits, then hands the frame to its program. No step checks which node sent the frame, because the frame has no sender field.",
      "The weakness is that nothing ties a frame to a sender or to a moment. A CRC proves only that the bits arrived intact, and anyone can compute one for any bits. Classic CAN also has no sequence number, so a recorded frame works as well as a new one. The usual remedy is a message authentication code made with a shared key, plus a counter.",
    ],
    attack: [
      "The attacker gets onto the bus through a diagnostic port, a compromised node or an exposed sensor wire. They log frames to learn which ID carries the command they want. Then they transmit a copy from their own node. The genuine sender may stay silent, and the receiver accepts the frame because it is well formed.",
      "The cost is a CAN interface and a laptop, both inexpensive and widely sold. The attacker needs bus access, which a diagnostic port often provides. The owner sees the effect, such as a door that unlocks, and no error, since no frame fails a check.",
    ],
    sample: {
      caption: "Receiver code that trusts any frame with the right ID.",
      code: "// hitch_node.c: command handler\nvoid on_frame(uint32_t id, const uint8_t *d, uint8_t len) {\n    if (id != 0x3F0) return;          // only the ID is checked\n    if (len < 1) return;\n    if (d[0] == 0x01) hitch_lower();  // no sender check\n}",
    },
    fix: [
      "Authenticate each command with a message authentication code from a key that only legitimate nodes hold, and verify it before acting.",
      "Put a counter or timestamp inside the authenticated data, so a recorded command fails when it returns later.",
      "Store the counter in nonvolatile memory and never let it move backward, so a power cycle cannot reopen old commands.",
      "Filter the bus at a gateway, so only expected nodes can send the command ID at all, which limits what a compromised node reaches.",
    ],
    myth: {
      claim: "An unusual message ID keeps the command safe.",
      truth: "Every node on a CAN bus sees every ID, so any ID is public once someone logs traffic. Hiding the number is obscurity, not authentication. Real protection needs a key the attacker does not have, plus freshness from a counter inside the frame data.",
    },
    terms: [
      {
        term: "Arbitration",
        meaning: "The bus process where nodes that start sending together compete, and the frame with the lower ID wins the bus.",
      },
      {
        term: "Acceptance filter",
        meaning: "A setting in a CAN controller that passes only chosen IDs to the program, so other frames are dropped before use.",
      },
      {
        term: "Nonvolatile memory",
        meaning: "Memory that keeps its contents after power is removed, such as flash, so a stored value survives a reset.",
      },
    ],
  },
  "modbus-coil-injection": {
    how: [
      "Modbus TCP carries a short request inside a TCP connection, usually to port 502. The request holds a transaction number, a unit number, a function code, a starting address and a value. The device reads the function code first. Read codes return values, while write codes change a coil, which is a single on or off output, or a holding register, which is a stored number.",
      "A gateway often sits in front of the controller. It accepts connections, forwards requests and decides which sources may connect. If it forwards every request to the controller, the controller sees only the gateway and cannot tell which host started the request.",
      "The weakness is that the protocol carries no sender identity and no message protection. A host that reaches the gateway can send a write, and the controller obeys because the request is well formed. Protection has to come from the network: what can reach the port, and which hosts may write.",
    ],
    attack: [
      "The attacker gets onto a network that reaches the gateway, often a flat network shared with office traffic. They send read requests to learn the address map and the current state of the outputs. Then they send one write to a coil that drives a fan relay. The controller's reply confirms the change, and the fan starts.",
      "The cost is a laptop and a network connection. Modbus tools are free, and the protocol is documented openly. The attack needs no exploit, only reach. The change looks like a normal operator command in the gateway log, unless someone reviews the log for writes from unknown hosts.",
    ],
    sample: {
      caption: "Gateway that forwards writes from any host to the dryer controller.",
      code: "# gateway.conf: Modbus TCP forwarding\n# listens on every interface\nlisten      = 0.0.0.0:502\nupstream    = 10.20.0.15:502\n# dryer controller behind the gateway\nallow_from  = any\nwrite_from  = any\nlog_writes  = yes",
    },
    fix: [
      "Place the controller on a separate control network with no route from office or internet segments, so only the gateway can reach port 502.",
      "Allow writes only from named hosts, and deny writes from every other source, instead of accepting them and logging them.",
      "Separate read access from write access, so monitoring systems can view process values without the ability to change any output.",
      "Deny by default at the gateway and firewall, so a new host gets no access until someone grants it on purpose.",
    ],
    myth: {
      claim: "Logging every write is enough protection.",
      truth: "A log explains what happened after the fact, and it does not stop a write. Nobody may read the log in time, and the fan keeps running meanwhile. Allowlists block writes before they reach the controller. Use logs to detect and allowlists to prevent.",
    },
    terms: [
      {
        term: "Coil",
        meaning: "A single on or off output in a Modbus device, such as a relay that starts a motor.",
      },
      {
        term: "Function code",
        meaning: "The number in a Modbus request that says whether it reads or writes, and which kind of data it targets.",
      },
      {
        term: "Segmentation",
        meaning: "Splitting a network into zones with controlled routes between them, so one zone cannot freely reach another.",
      },
    ],
  },
  "uds-seed-key": {
    how: [
      "UDS Security Access is a challenge and response. The tool asks the module for a seed, the module returns a value, and the tool returns a key computed from that seed. The standard uses odd subfunction numbers to request a seed and even numbers to send a key, and the module unlocks only when the key is right.",
      "The module checks the key by running the same calculation on its side. If the seed never changes, the key never changes, so a recorded exchange unlocks the module again later. If the calculation is XOR with a constant, the constant equals the seed XOR the key, so one seen pair reveals it, and every later key follows.",
      "The weakness is the lack of a secret the attacker cannot compute. A seed should be fresh random data, and the key should come from a keyed MAC over that seed, using a secret only the module holds. Then each seed yields a key that an observer cannot derive from earlier traffic.",
    ],
    attack: [
      "The attacker records one diagnostic session, on a bench or from a shared bus, and keeps the seed and key the tool sent. If the seed repeats, the recording replays. If the arithmetic is reversible, one pair reveals the constant, and that constant can work for other modules of the same design. Testing happens on a bench unit the attacker owns.",
      "The cost is a bus logger and some arithmetic. Diagnostic tools are widely copied, and one design can repeat across many units. The reward is reprogramming, which can change how the controller behaves. The owner sees nothing unless they read diagnostic logs, and most owners never do.",
    ],
    sample: {
      caption: "Two security access sessions that return the same seed.",
      code: "UDS tx 0x7E0  27 01          # session 1: request seed\nUDS rx 0x7E8  67 01 4A 4A    # seed 4A 4A\nUDS tx 0x7E0  27 02 0E 08    # key sent, access granted\nUDS tx 0x7E0  27 01          # session 2: request seed again\nUDS rx 0x7E8  67 01 4A 4A    # same seed, so the same key works",
    },
    fix: [
      "Generate a fresh random seed for every request, so a recorded exchange cannot be replayed.",
      "Compute the key with a keyed MAC over the seed, using a secret held only inside the module, so one pair reveals nothing about the next.",
      "Count failed key attempts, add growing delays after each one, and lock the service after a set number, so guessing stops being practical.",
      "Keep the secret in protected storage, never in a tool or an image, because one copy of the secret defeats the whole scheme.",
    ],
    myth: {
      claim: "A longer XOR key or a more complex formula makes it secure.",
      truth: "XOR with a constant is reversible, so adding length or steps still gives a fixed function that can be studied. One known pair can reveal the constant. Strength comes from a secret key and a fresh seed.",
    },
    terms: [
      {
        term: "Seed",
        meaning: "A challenge value a module sends, which the tool must answer with a key that only the correct calculation produces.",
      },
      {
        term: "XOR",
        meaning: "Exclusive OR, a bit operation that outputs 1 where its two inputs differ, and restores the input when applied twice.",
      },
      {
        term: "Challenge-response",
        meaning: "A login method where the verifier sends a challenge and accepts only the correct answer to that one challenge.",
      },
    ],
  },
  "fail-safe-heater": {
    how: [
      "A controller loop runs many times a second. Each pass reads inputs, applies the last command to the outputs, and moves on. If the command lives in a variable that the loop reuses, the output stays where the last command left it. Nothing in the loop asks whether that command is still current, unless the code checks.",
      "A timeout fixes this by recording the time of each valid command. Every pass compares the current time with the recorded one. When the gap passes a limit chosen for the process, the loop moves the output to a safe value, such as off. The check must run even when no message arrives, because silence produces no event to react to.",
      "The weakness is that a program can act only on what it can see. A lost message produces no interrupt, and a frozen loop never reaches its timeout check. A watchdog timer, a separate hardware counter that resets the chip unless the program clears it in time, covers that gap.",
    ],
    attack: [
      "The attacker needs to get one valid command to the controller, then silence the supervisor or the bus. Jamming a radio link or disconnecting a node would both work. The controller keeps the last state, the heater stays on, and the temperature keeps rising until something else stops it.",
      "The cost is small: one valid command and a way to silence the link. The attacker needs no access to the controller's code. The result is an unsafe process, while the owner sees a normal device until the temperature alarms. Fail-safe design matters even when the network is trusted.",
    ],
    sample: {
      caption: "Control loop that holds its last heater command forever.",
      code: "// bed_heater.c: runs every 10 ms\nvoid control_tick(uint32_t now_ms) {\n    if (cmd_received) {\n        last_cmd = cmd_value;\n        last_cmd_ms = now_ms;   // stored, never compared\n        cmd_received = 0;\n    }\n    heater_set(last_cmd);   // holds the last command forever\n}",
    },
    fix: [
      "Compare the time of the last valid command with the clock on every pass, and switch outputs to a safe state when the gap passes the limit.",
      "Make off the default safe state, so a reset, a hang or an unknown value always leaves the heater off.",
      "Run the timeout check on every loop pass, including passes with no message, so silence is treated as a fault rather than ignored.",
      "Use a hardware watchdog that resets the chip unless the main loop clears it, so a frozen program cannot hold an output on.",
    ],
    myth: {
      claim: "A watchdog alone keeps the heater safe.",
      truth: "A watchdog resets a frozen chip, but a running chip that hears nothing keeps its last command. A reset can leave an output in its old state. The timeout handles silence, and the watchdog handles freezes. Hardware cutoffs guard against software faults.",
    },
    terms: [
      {
        term: "Watchdog timer",
        meaning: "A hardware counter that resets the processor unless software clears it before the count runs out.",
      },
      {
        term: "Timeout",
        meaning: "A time limit after which the program treats a missing input as a fault and takes a defined action.",
      },
      {
        term: "Safe state",
        meaning: "The output setting a process can hold without danger, such as heater off or valve closed.",
      },
    ],
  },
  "smart-relay-lockout": {
    how: [
      "A networked relay checks a token in each command and switches its contacts when the token matches. Firmware that compares the token without remembering earlier attempts gives every guess the same chance as the first. Nothing slows a run of wrong guesses, so the only limit on the search is the network.",
      "The size of the search depends on the token. A four-digit token has 10,000 values, so a relay with no limit can be tried through all of them quickly. A failure counter kept in nonvolatile memory, with a lockout that grows after each run of failures, makes the same search long and impractical.",
      "Switching speed is a separate problem. Each accepted command moves the contacts, and each move causes some arcing across them. With no minimum interval, a flood of valid commands causes repeated switching and wear. The relay has to remember when it last switched, and refuse another switch until a set interval has passed.",
    ],
    attack: [
      "The attacker reaches the relay's network port and sends commands with guessed tokens. With no failure limit, they keep trying until one is accepted, and the relay's reply tells them when. With the token found, they send on and off commands faster than the contacts can handle.",
      "The cost is a network connection and a script. The relay gives no sign of guessing, so the owner sees a normal device. The damage is physical and shows up later, as pitted contacts or a failed heater. Because it appears long after the attack, the cause is hard to trace.",
    ],
    sample: {
      caption: "Relay config with a short token and no limits on guessing or switching.",
      code: "# contactor.conf: networked pool pump relay\n# four digits, set at the factory\ntoken           = 1234\n# guesses are never limited\nlockout_after   = never\n# switches as often as it is told\nmin_switch_ms   = 0\n# failure count is forgotten on reboot\nfail_count_kept = no",
    },
    fix: [
      "Use a long random token generated per device, so the number of possible values is too large to try one by one.",
      "Count failed commands in nonvolatile memory, and lock out further attempts for a growing period after a set number, so a reboot cannot reset the count.",
      "Enforce a minimum time between contact changes inside the relay, measured from its last switch, so no command sequence can make it chatter.",
      "Keep these limits in the relay itself rather than in the controller, so a buggy or compromised controller cannot bypass them.",
    ],
    myth: {
      claim: "A long enough token means no lockout is needed.",
      truth: "A long token makes each guess less likely to succeed, but it does not stop a device that never limits attempts from being probed forever. A leaked, reused or default token still opens the relay, so each device needs its own secret token as well as a failure limit.",
    },
    terms: [
      {
        term: "Token",
        meaning: "A secret value sent with each command to show the sender is allowed to give it.",
      },
      {
        term: "Lockout",
        meaning: "A period during which a device refuses further attempts after too many recent failures.",
      },
      {
        term: "Contact arcing",
        meaning: "Sparks that jump across relay contacts as they open or close, which pit and wear the contacts over time.",
      },
    ],
  },
};
