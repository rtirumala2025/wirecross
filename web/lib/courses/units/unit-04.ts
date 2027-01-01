/** Unit 4: Firmware & Memory. Reading chapters by lab. Plain data; see docs/COURSE_AUTHORING_GUIDE.md. */
import type { LabChapter } from "../types";

export const chapters: Record<string, LabChapter> = {
  "secrets-in-rodata": {
    how: [
      "A compiler turns each string constant in the source into plain bytes in a read-only section of the firmware image, often called .rodata. Flashing the device copies that image into flash, and the code reads the bytes back whenever it needs them. Nothing in that path encrypts the string, so the stored bytes match the text the developer typed.",
      "A cloud client attaches the key to each upload, so the key is used on every request. The device keeps one copy of it for as long as it runs. That copy lives in the same image every unit receives, so the key is fixed at build time and not chosen per device.",
      "The weakness comes from three facts together. The key is identical on every unit, so it is one secret for the whole product line. It sits where any reader of the image can find it. Changing it means shipping new firmware to every unit, so the old key stays valid until each unit takes the update.",
    ],
    attack: [
      "The attacker needs one unit, or one firmware file from a public update. They read the image out of flash through a debug interface, or open the update file directly. Then they search the binary for text with the shape of a key, such as a short prefix followed by a long run of letters and digits. A tool like strings finds such text in seconds.",
      "The cost is small: a board, a reader and an afternoon. The payoff is large, because the same key works on every unit in the fleet. The owner sees normal uploads, since the server accepts the key as valid. Only a server-side check for unusual key use would reveal the copy, and many products do not run one.",
    ],
    sample: {
      caption: "Build config for a garden sensor. The same key ships in every unit.",
      code: "// config.c: identical in every unit built from this tree\nstatic const char hub_url[] = \"https://hub.gardenlink.example\";\nstatic const char api_key[] = \"GL-4d81-29fa-77c3-0e5b\";\n// one key for the whole product line, fixed at build time\nvoid config_apply(device_cfg_t *cfg) {\n    cfg->endpoint = hub_url;\n    cfg->key = api_key;   // in flash, readable by anyone\n}",
    },
    fix: [
      "Give each device its own credential at manufacture or first boot, so one stolen unit exposes only that unit.",
      "Keep the credential in protected storage, such as a secure element, which can use a key without handing its bytes to the program or a debug port.",
      "Prove device identity with a private key that never leaves the hardware, so no shared secret travels over the network or sits in a file.",
      "Revoke a device's credential on the server when a unit is lost or reported, so a key taken from one unit stops working.",
    ],
    myth: {
      claim: "Encrypting the key inside the firmware keeps it safe.",
      truth: "The device must hold the decryption key to use the secret. That key sits in the same image or nearby, so an attacker who dumps flash gets both and recovers the secret. Encryption helps only when the key is kept in separate protected hardware.",
    },
    terms: [
      {
        term: "rodata",
        meaning: "The part of a compiled program that holds constants, such as strings, and is not meant to be written at run time.",
      },
      {
        term: "Secure element",
        meaning: "A small tamper-resistant chip that performs cryptography with stored keys without revealing the key bytes.",
      },
      {
        term: "Revoke",
        meaning: "Cancel a credential on the server so it no longer grants access, even if the device still holds a copy.",
      },
    ],
  },
  "serial-buffer-overflow": {
    how: [
      "C stores a local or global array as a run of bytes at one address in RAM, the working memory of the device. Writing element n means writing at the array's start plus n. C does not check n against the array length, so index 32 in a 32-byte array lands on the first byte after it, whatever variable lives there.",
      "The line reader stores each byte as it arrives, counting with n, and keeps going until it sees a newline. The newline is the only thing that ends the loop. Nothing compares n with the array size, so a 40-character line writes eight bytes into the neighbor. The string's terminating zero also needs a slot, so a full line needs one more byte.",
      "The weakness is the missing check. The program sets how far it writes from how much input arrives, and ignores how much room it has. Input therefore controls where writes land, and each write changes memory.",
    ],
    attack: [
      "The attacker needs a way to send bytes to the console, such as a serial cable or a network bridge that carries the console. They send one line longer than the buffer, with the extra bytes chosen so they land on the neighboring variable. They learn the memory layout from a firmware image or a test on an identical unit, and they confirm the change from the console's reply.",
      "The cost is low: a terminal program and a few tries. The device may show no crash, only changed behavior, so a quiet overwrite can go unnoticed. Overflows can also overwrite return addresses on the stack and run attacker code, which makes this class of bug matter well beyond one variable.",
    ],
    sample: {
      caption: "Line reader with no bounds check. A long line writes past cmd.",
      code: "char cmd[32];                 // command buffer\nuint8_t pump_unlocked;        // sits next to cmd in RAM\nvoid read_line(void) {\n    int n = 0, c;\n    while ((c = uart_getc()) != '\\n')\n        cmd[n++] = (char)c;   // no bounds check on n\n    cmd[n] = '\\0';\n}",
    },
    fix: [
      "Check the index against the buffer size before every write, so no byte can land past the end of the array.",
      "Reserve one byte of the array for the string terminator, so a full line still ends where the parser expects it.",
      "Read with a size limit and treat a longer line as an error, so extra input is dropped instead of stored.",
      "Keep access-control variables apart from input buffers where the memory layout allows, so a bug has less nearby to reach.",
    ],
    myth: {
      claim: "A bigger buffer fixes the overflow.",
      truth: "A larger array only moves the limit. Any input longer than the new size still overflows, and an attacker can always send a longer line. The check has to compare the input length with the room left, on every write, whatever the size.",
    },
    terms: [
      {
        term: "Bounds check",
        meaning: "A test that confirms an index or length falls inside the valid range before the program uses it.",
      },
      {
        term: "Null terminator",
        meaning: "The zero byte that marks the end of a C string, and which needs its own slot in the array.",
      },
      {
        term: "RAM",
        meaning: "Random-access memory, the working memory where a running program keeps variables, buffers and its stack.",
      },
    ],
  },
  "format-string-console": {
    how: [
      "printf reads its first argument as a template. Plain characters print as they are, and each percent code pulls one value from the argument list. If the program passes no extra values, the codes still ask for them. The function reads those values from the slots where arguments normally sit, and those slots can hold any data that was nearby.",
      "A console that runs printf(input) treats the typed text as the template. When a user types a run of %x codes, each one prints a value from memory in hexadecimal. The console shows the result as an ordinary reply, so the user reads memory without any special tool. A code such as %s follows a pointer and prints the text it finds.",
      "The weakness is that input chooses the format. Input should be data that a fixed template places into the output. When it becomes the template itself, every character can act as an instruction to the formatter, including %n, which writes a count into memory.",
    ],
    attack: [
      "The attacker opens the console and sends a string of format codes where a normal command would go. The reply shows numbers read from memory. By sending different codes and comparing replies, the attacker maps which values sit near one another. Guesses can be checked on a second unit or against a public firmware image, since the layout is the same.",
      "The cost is a few minutes and a serial terminal. No special hardware or exploit is needed. The leaked values can include settings or pointers the device meant to keep private, and a write code raises the stakes beyond a leak. The owner sees only a reply that looks a little odd.",
    ],
    sample: {
      caption: "Echo handler that prints the typed text as a format string.",
      code: "// rain_gauge_console.c\nvoid handle(const char *line) {\n    // user types: %x.%x.%x.%x\n    printf(line);              // the typed text is the format\n    putchar('\\n');\n    dispatch(line);            // the command still runs\n}",
    },
    fix: [
      "Pass user input to a fixed format, such as a template with %s, so every typed character prints as plain data.",
      "Enable compiler warnings for format mistakes, such as -Wformat-security in GCC and Clang, so a non-fixed format is flagged at build time.",
      "Route every message that quotes user input, including error replies, through a fixed template, since any path that formats input has the same bug.",
      "Reject characters a command never needs, such as percent signs, before input reaches an output function, as a second layer behind the fixed format.",
    ],
    myth: {
      claim: "Blocking percent signs stops the attack.",
      truth: "Filtering the percent sign blocks the usual trigger, but the guard is fragile. Alternate encodings or unusual codes can slip through, and a later print call may bring the pattern back. Keeping input out of the format position is the fix that holds.",
    },
    terms: [
      {
        term: "Format string",
        meaning: "The template passed to printf, with codes such as %d or %s that mark where each value goes.",
      },
      {
        term: "Stack",
        meaning: "The region of RAM where a running program keeps function arguments, return addresses and local variables.",
      },
      {
        term: "Compiler warning",
        meaning: "A message from the compiler about code that may be wrong, which a build can be set to treat as an error.",
      },
    ],
  },
  "length-wraparound": {
    how: [
      "The gateway reads the first byte of each packet as the payload length, a value from 0 to 255. It needs room for the header and the payload together, so it adds the header size to the length. Firmware often keeps that sum in an 8-bit variable because the numbers look small. An 8-bit variable can only hold 0 to 255.",
      "When the sum passes 255, the stored value wraps to the bottom of the range. The stored result is the true sum minus 256. A length of 252 plus a 6-byte header gives 258, which stores as 2. The check then sees a tiny total and passes, but the copy still uses the original length of 252.",
      "The weakness is the order of operations. The check runs on a value that has already lost its top bits, while the copy uses the untouched length. The two steps disagree about the size, and the copy is the step that writes into memory.",
    ],
    attack: [
      "The attacker sends a packet to the gateway, from any radio or network link it reaches. The length byte is chosen so the stored sum wraps to a small number. The gateway accepts the packet and copies the full payload into a smaller buffer. The attacker can test the limit on a spare unit, watching for resets and changed behavior.",
      "The cost is one radio and a handful of packets. The owner sees nothing unusual at first, since the bytes are accepted without complaint. A crash or reset is often the first sign, and it is easy to blame on a weak signal. Because the bug is in the shared parser, one crafted packet can affect every gateway running that code.",
    ],
    sample: {
      caption: "Packet handler: the length sum is stored in an 8-bit variable.",
      code: "// gateway_rx.c: one frame from the sprinkler radio link\n#define HDR_LEN 6\nuint8_t out[48];\nint rx_frame(const uint8_t *pkt) {\n    uint8_t len = pkt[0];\n    uint8_t total = len + HDR_LEN;   // wraps past 255\n    if (total > sizeof out) return -1;\n    memcpy(out, pkt + HDR_LEN, len); // copies the full len\n    return len;\n}",
    },
    fix: [
      "Compare the length with the room left after the header, so no intermediate sum exists that can wrap.",
      "Use a wider integer for any sum of lengths, and check it before narrowing it back to a small type.",
      "Reject any frame whose declared length is larger than the buffer allows, before any copy begins.",
      "Copy only the length that was checked, so the test and the write always agree on the size.",
    ],
    myth: {
      claim: "Using a bigger integer type makes overflow impossible.",
      truth: "A wider type only moves the wrap point. Every fixed width has a largest value, and an unchecked sum can still wrap. Checks must compare values in a safe order, and copies must use the checked length. The limit has to be enforced, not just made larger.",
    },
    terms: [
      {
        term: "Header",
        meaning: "Fixed bytes at the start of a packet that describe what follows, such as its length or type.",
      },
      {
        term: "Wraparound",
        meaning: "What an unsigned integer does past its maximum, continuing from the bottom: 255 plus 1 stores 0 in 8 bits.",
      },
      {
        term: "Packet",
        meaning: "A block of bytes sent as one unit over a link, made of a header and a payload.",
      },
    ],
  },
  "unsigned-ota-update": {
    how: [
      "An update client downloads a new image, checks it, and writes it to flash, the memory the device boots from. Vendors sign each image with a private key kept away from the devices. The device stores only the matching public key. It checks the signature against a hash of the whole image, so any changed byte fails the check.",
      "Two more checks matter. The signed header holds a version number, and the device compares it with its own. It refuses any image older than the one it runs, which blocks a return to a release with known bugs. The device also acts on the check result before it writes. A failed check that is logged and then ignored protects nothing.",
      "The weakness sits in the download channel and the control flow. Plain HTTP lets anyone on the path change the bytes. A missing or skipped signature check then lets those bytes through, and a missing version check lets an older, validly signed image return.",
    ],
    attack: [
      "Anyone on the same network path can sit between the controller and its update server. Plain HTTP carries the image unprotected, so the attacker can answer the download with a file they built. If the client skips the signature check, the device writes that file and reboots into the attacker's code. Nothing in this path needs cryptography to break.",
      "The cost is low on a home network: a shared link and an image the attacker builds. Without a signature, the image can do anything the device can do. One successful update can control every unit that accepts it. The owner may see only a normal update notice and a reboot.",
    ],
    sample: {
      caption: "Update client that logs a failed signature check and flashes anyway.",
      code: "// ota_client.c: sprinkler controller update\nint ota_update(const char *url) {\n    img_t img;\n    http_get_plain(url, &img);     // no TLS, no auth\n    int rc = verify_signature(&img);\n    if (rc != 0)\n        log_warn(\"signature failed\");  // logged only\n    flash_write(&img);             // written regardless\n    return 0;\n}",
    },
    fix: [
      "Verify a vendor signature over the whole image with a public key stored on the device, since a plain hash can be recomputed by anyone who edits the image.",
      "Download updates over TLS so the channel is authenticated and private, while the signature still checks the image itself.",
      "Keep a version counter in tamper-resistant storage and refuse any image with a lower version, so old signed images cannot roll the device back.",
      "Stop on any failed check before the running image is touched, and keep the last good image so an interrupted write can recover.",
    ],
    myth: {
      claim: "A checksum on the download proves the firmware is genuine.",
      truth: "A checksum, such as a CRC (cyclic redundancy check), catches accidental damage only. Someone who edits the image can publish a matching checksum, so it says nothing about who made the file. Authenticity needs a signature from a key the attacker lacks.",
    },
    terms: [
      {
        term: "Digital signature",
        meaning: "A value made with a private key that anyone can check with the matching public key, confirming the signer and the content.",
      },
      {
        term: "Rollback",
        meaning: "Installing an older version of software, often to bring back a flaw that the newer version already fixed.",
      },
      {
        term: "Flash slot",
        meaning: "A separate flash area that holds one complete firmware image, so a new image can be written without touching the running one.",
      },
    ],
  },
};
