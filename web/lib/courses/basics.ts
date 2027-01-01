/** The course for someone who has never touched a microcontroller. Every sketch runs on the page. */
import type { Chapter } from "./types";

export const BASICS: Chapter[] = [
  {
    slug: "boards-and-pins",
    title: "A board and its pins",
    minutes: 5,
    blocks: [
      { k: "p", text: "A microcontroller is a whole small computer on one chip: a processor, some memory, and pins that reach the outside world. It sits inside door locks, toys, thermostats and car keys. This course uses the Arduino Uno, because it is cheap, common and easy to read." },
      { k: "p", text: "A digital pin has two states. HIGH means the pin is at the board's supply voltage, which is 5 volts on an Uno. LOW means 0 volts, also called ground. Everything a chip says or hears is built from those two states changing over time." },
      { k: "h", text: "Every sketch has two parts" },
      { k: "p", text: "An Arduino program is called a sketch. `setup()` runs once when the power comes on. Then `loop()` runs again and again until the power goes off. A chip in a lock is never finished: it is always going round `loop()`, checking whether anyone typed something." },
      {
        k: "sketch",
        task: "Press Run and watch the light. Then change both 500s to 100 and run it again.",
        code: `void setup() {
  pinMode(13, OUTPUT);      // this pin will drive something
}

void loop() {
  digitalWrite(13, HIGH);   // 5 volts: light on
  delay(500);               // wait 500 milliseconds
  digitalWrite(13, LOW);    // 0 volts: light off
  delay(500);
}`,
        parts: [{ kind: "led", pin: 13, label: "Light" }],
      },
      { k: "h", text: "Why this matters for security" },
      { k: "p", text: "Pins are physical. Anyone holding the board can touch a wire to one, measure it, or connect it to something else. If a lock opens when pin 8 goes HIGH, then 5 volts on the wire it drives opens it too, and no password was involved." },
      {
        k: "terms",
        terms: [
          { term: "Microcontroller", meaning: "A whole small computer on one chip, with a processor, memory and pins." },
          { term: "Digital pin", meaning: "A contact on the chip that is either HIGH or LOW." },
          { term: "Ground", meaning: "The 0 volt reference that every other voltage is measured against." },
        ],
      },
      { k: "remember", text: "A pin is a door to the chip. Ask who can touch it." },
      {
        k: "ask",
        q: "A lock opens when its motor pin goes HIGH. What could someone with the case open do?",
        options: ["Nothing, because the sketch decides when it opens", "Put 5 volts on the motor wire and skip the sketch", "Change the sketch by touching the pin"],
        answer: 1,
        why: "The motor only sees a voltage. It cannot tell whether the chip or a wire put it there. That is why the lock's electronics belong on the inside of the door.",
      },
    ],
  },
  {
    slug: "bits-and-bytes",
    title: "Bits, bytes and hex",
    minutes: 5,
    blocks: [
      { k: "p", text: "One HIGH or LOW is one bit: 1 or 0. Eight bits make a byte, which can hold 256 different values, 0 to 255. Every password, sensor reading and firmware file is a row of bytes." },
      { k: "p", text: "Long rows of ones and zeros are hard to read, so people write bytes in hexadecimal, or hex. Hex counts with sixteen digits: 0 to 9, then A to F. One hex digit is exactly four bits, so every byte is exactly two hex digits. The `0x` in front only means \"this is hex\"." },
      { k: "table", head: ["Decimal", "Binary", "Hex", "As text"], rows: [["48", "00110000", "0x30", "0"], ["65", "01000001", "0x41", "A"], ["97", "01100001", "0x61", "a"], ["255", "11111111", "0xFF", "(none)"]] },
      { k: "h", text: "Text is bytes too" },
      { k: "p", text: "ASCII is the table that gives each character a number. The digit `0` is byte 48, and `7` is byte 55. So the PIN 7316 crosses a wire as four bytes: `37 33 31 36` in hex. If you can read hex, you can read the PIN." },
      {
        k: "sketch",
        task: "Run it, then send your own name. Each character comes back as decimal and hex.",
        code: `void setup() {
  Serial.begin(9600);
  Serial.println("Send me some text");
}

void loop() {
  if (Serial.available()) {
    char c = Serial.read();
    if (c == '\\n') return;
    Serial.print(c);
    Serial.print("  ");
    Serial.print((int)c);
    Serial.print("  0x");
    Serial.println((int)c, HEX);
  }
}`,
        tryLines: ["7316", "Hi"],
      },
      { k: "h", text: "Encoding is not encryption" },
      { k: "p", text: "Hex, ASCII and Base64 are encodings: different ways to write the same bytes. Anyone can turn them back, because there is no key. Encryption needs a key, and without the key the bytes stay meaningless." },
      {
        k: "terms",
        terms: [
          { term: "Byte", meaning: "Eight bits, which can hold a value from 0 to 255." },
          { term: "Hexadecimal", meaning: "Counting with sixteen digits, 0 to 9 and A to F, so that two digits make one byte." },
          { term: "ASCII", meaning: "A table that gives each letter, digit and sign a number." },
          { term: "Encoding", meaning: "A different way to write the same data, which anyone can undo without a key." },
        ],
      },
      { k: "remember", text: "If you can undo it without a key, it hides nothing." },
      {
        k: "ask",
        q: "A device stores its password as `61 62 63`. What is the password?",
        options: ["Nobody can tell without the key", "abc", "616263"],
        answer: 1,
        why: "0x61 is a, 0x62 is b and 0x63 is c. This is plain text written in hex, with no protection at all.",
      },
    ],
  },
  {
    slug: "reading-a-sketch",
    title: "Reading a sketch",
    minutes: 6,
    blocks: [
      { k: "p", text: "You don't need to be a programmer to find a flaw. You need to be able to follow what the code does, line by line. Five ideas cover most sketches." },
      {
        k: "table",
        head: ["You see", "It means"],
        rows: [
          ["int tries = 0;", "Keep a number called tries. It starts at 0"],
          ["const int LED = 8;", "A name for a value that never changes"],
          ["if (a == b) { … }", "Do this only when a and b are the same"],
          ["for (int i = 0; i < 4; i++)", "Do this 4 times, with i as 0, 1, 2, 3"],
          ["void open() { … }", "A named set of steps. open(); runs them"],
        ],
      },
      { k: "p", text: "One equals sign stores a value: `tries = 3`. Two compare: `tries == 3`. Mixing them up is a real bug. `if (tries = 3)` stores 3 and then always counts as true." },
      {
        k: "sketch",
        task: "This guard should let in only 42. Send 7 and see what happens. Then find the one-character bug and fix it.",
        code: `const int SECRET = 42;

void setup() {
  Serial.begin(9600);
  Serial.println("Number?");
}

void loop() {
  if (Serial.available()) {
    int guess = Serial.parseInt();
    Serial.readStringUntil('\\n');
    if (guess = SECRET) {
      Serial.println("Welcome");
    } else {
      Serial.println("Go away");
    }
  }
}`,
        tryLines: ["7", "42"],
      },
      { k: "h", text: "How to read code for flaws" },
      { k: "list", items: ["Find where input comes in: serial, radio, buttons, files.", "Find what is precious: the code, the key, the pin that opens the door.", "Follow the input to the precious thing, and ask at each step: what if this is wrong, too long, or repeated?"] },
      {
        k: "terms",
        terms: [
          { term: "Sketch", meaning: "The Arduino name for a program." },
          { term: "Variable", meaning: "A named place in memory that holds a value and can change while the program runs." },
          { term: "Condition", meaning: "A test that is true or false and decides which code runs next." },
        ],
      },
      { k: "remember", text: "Start where the input comes in, and follow it." },
      {
        k: "ask",
        q: "What does `if (isOwner = true)` do?",
        options: ["Checks whether isOwner is true", "Always runs, because it stores true", "Stops with an error every time"],
        answer: 1,
        why: "A single = stores true in isOwner, and the result of storing true is true. Everyone becomes the owner.",
      },
    ],
  },
  {
    slug: "talking-over-serial",
    title: "Talking over a wire",
    minutes: 5,
    blocks: [
      { k: "p", text: "Serial means one bit after another on a wire. The most common kind is UART. Two wires carry the talk: TX sends and RX receives. Each side's TX goes to the other side's RX. A third wire joins their grounds, so both sides agree on what 0 volts is." },
      { k: "p", text: "There is no wire for a clock, so both sides must agree on a speed in advance. That speed is the baud rate. At 9600 baud, each bit lasts about 104 microseconds. Listen at the wrong speed and you get garbage, because you cut the bits in the wrong places." },
      { k: "h", text: "What a frame looks like" },
      { k: "p", text: "The wire rests HIGH. A LOW start bit says a byte is coming. Then come eight data bits, lowest first, and a HIGH stop bit. That common setting is written 8N1: eight bits, no parity check, one stop bit." },
      { k: "code", caption: "The letter A, 0x41, on the wire", code: "rest  start  1 0 0 0 0 0 1 0  stop  rest\nHIGH  LOW    lowest bit first HIGH  HIGH" },
      {
        k: "sketch",
        task: "A thermostat that answers questions. Send TEMP, then HELP, then try DEBUG.",
        code: `void setup() {
  Serial.begin(9600);
  Serial.println("Thermostat ready");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line == "TEMP") Serial.println("21.5 C");
  else if (line == "HELP") Serial.println("Commands: TEMP, HELP");
  else if (line == "DEBUG") Serial.println("wifi=attic pass=sunflower9");
  else Serial.println("Unknown command");
}`,
        tryLines: ["TEMP", "HELP", "DEBUG"],
      },
      { k: "p", text: "DEBUG was not in the help text, but it was in the firmware, and the firmware answers whoever asks. UART has no login of its own and no encryption. Whoever reaches the pins is in the conversation." },
      {
        k: "terms",
        terms: [
          { term: "TX", meaning: "The pin a device sends its serial data from." },
          { term: "RX", meaning: "The pin a device receives serial data on." },
        ],
      },
      { k: "remember", text: "A wire does not know who is listening." },
      {
        k: "ask",
        q: "You clip onto a serial line and see only nonsense characters. What is the likely reason?",
        options: ["The data is encrypted, so stop here", "You are listening at the wrong baud rate", "UART hides data from a third listener"],
        answer: 1,
        why: "The wrong speed is the usual cause, and there are only a handful of common speeds to try. UART itself never encrypts anything.",
      },
    ],
  },
  {
    slug: "buttons-and-sensors",
    title: "Buttons, sensors and trust",
    minutes: 5,
    blocks: [
      { k: "p", text: "A pin can listen as well as speak. `pinMode(4, INPUT)` lets go of the pin, and `digitalRead(4)` says whether it is HIGH or LOW. But a pin connected to nothing floats: it picks up noise and reads either one at random." },
      { k: "p", text: "A pull-up fixes that. It is a weak link to 5 volts that holds the pin HIGH until something stronger pulls it LOW. `INPUT_PULLUP` turns on the one inside the chip. With a button wired to ground, held reads LOW and released reads HIGH. Yes, that feels backwards." },
      { k: "h", text: "Analog: more than two answers" },
      { k: "p", text: "`analogRead(A0)` measures a voltage and gives a number from 0, at 0 volts, to 1023, at 5 volts. Light, temperature and water sensors often report this way." },
      {
        k: "sketch",
        task: "A greenhouse alarm. Hold the button, and move the dial past 800. Then change INPUT_PULLUP to INPUT and watch the button go wild.",
        code: `void setup() {
  Serial.begin(9600);
  pinMode(4, INPUT_PULLUP);
  pinMode(13, OUTPUT);
}

void loop() {
  int heat = analogRead(A0);
  bool held = digitalRead(4) == LOW;
  digitalWrite(13, heat > 800 || held);
  Serial.print("heat ");
  Serial.print(heat);
  Serial.println(held ? "  button held" : "");
  delay(500);
}`,
        parts: [
          { kind: "led", pin: 13, label: "Alarm" },
          { kind: "button", pin: 4, label: "Test" },
          { kind: "sensor", pin: 14, label: "Heat" },
        ],
      },
      { k: "h", text: "A sensor can lie" },
      { k: "p", text: "You just set the temperature with your finger. So can anyone who reaches the sensor's wire, or warms the sensor with a hair dryer. The chip has no way to know. Good designs check a second sensor, reject impossible jumps, and choose what happens when the wire is cut." },
      {
        k: "terms",
        terms: [
          { term: "Floating pin", meaning: "An input connected to nothing, which picks up noise and reads HIGH or LOW at random." },
          { term: "Pull-up", meaning: "A weak link to the supply voltage that holds an input HIGH until something pulls it LOW." },
          { term: "Analog input", meaning: "A pin that measures how high a voltage is, instead of only HIGH or LOW." },
        ],
      },
      { k: "remember", text: "Input is a claim, not a fact." },
      {
        k: "ask",
        q: "A window alarm reads LOW while the window is shut and uses a pull-up. A burglar cuts the wire. What does the pin read?",
        options: ["LOW, as if the window were still shut", "HIGH, as if the window had opened", "Random values that change all the time"],
        answer: 1,
        why: "With the wire cut, the pull-up holds the pin HIGH, which means open, so the alarm sounds. Wiring it so that a cut wire looks like trouble is called failing safe.",
      },
    ],
  },
  {
    slug: "what-a-chip-remembers",
    title: "What a chip remembers",
    minutes: 5,
    blocks: [
      { k: "p", text: "The chip on an Uno has three memories. Knowing which is which tells you what survives a power cut and what an attacker can take home." },
      {
        k: "table",
        head: ["Memory", "Holds", "Size on an Uno", "Without power"],
        rows: [
          ["RAM", "Variables while running", "2 KB", "Forgotten"],
          ["Flash", "The sketch itself", "32 KB", "Kept"],
          ["EEPROM", "Small settings", "1 KB", "Kept"],
        ],
      },
      {
        k: "sketch",
        task: "Press Cut power a few times. One counter restarts and the other doesn't.",
        code: `#include <EEPROM.h>

int inRam = 0;

void setup() {
  Serial.begin(9600);
  inRam = inRam + 1;
  byte saved = EEPROM.read(0);
  if (saved == 255) saved = 0;   // a new chip reads 255
  saved = saved + 1;
  EEPROM.update(0, saved);
  Serial.print("RAM says start number ");
  Serial.println(inRam);
  Serial.print("EEPROM says start number ");
  Serial.println(saved);
}

void loop() {
}`,
      },
      { k: "h", text: "Two lessons for security" },
      { k: "list", items: ["Anything kept only in RAM can be reset by pulling the plug. That includes a count of wrong passwords.", "Anything in flash or EEPROM can often be read by someone holding the chip, unless the chip is locked. That includes a password typed into the sketch."] },
      {
        k: "terms",
        terms: [
          { term: "Flash", meaning: "Memory that holds the program and keeps it with the power off." },
          { term: "SRAM", meaning: "Fast working memory for variables, which is lost when the power goes off." },
          { term: "EEPROM", meaning: "Small memory for settings that a sketch can change and that survives a power cut." },
        ],
      },
      { k: "remember", text: "Power cuts erase RAM. Thieves read flash." },
      {
        k: "ask",
        q: "A lock counts wrong codes in a normal variable and locks after 5. How does an attacker get more tries?",
        options: ["Cut the power after 4 tries", "Wait until the variable gets too big", "Type the codes faster"],
        answer: 0,
        why: "The variable lives in RAM, so a power cut sets it back to 0. Keep the count in EEPROM instead. You will build exactly that in the door lock project.",
      },
    ],
  },
  {
    slug: "think-like-an-attacker",
    title: "Think like an attacker",
    minutes: 5,
    blocks: [
      { k: "p", text: "Defenders who only ask \"does it work?\" miss what attackers ask: \"what else does it do?\" Before you touch a device, answer three questions. Together they are a small threat model." },
      { k: "list", items: ["What is worth taking or breaking? A key, a recording, a door, the electricity supply.", "Who would try, and what can they reach? The network, the case, the radio range, the supply chain.", "What does each way in trust? A wire, a password, a message, an update."] },
      { k: "h", text: "The ways in" },
      {
        k: "table",
        head: ["Way in", "Example", "Where you will practice"],
        rows: [
          ["Wires and pads", "A debug port left on", "Units 1 and 7"],
          ["The network", "A default password", "Units 2 and 8"],
          ["Messages", "Recorded and played again", "Units 3 and 5"],
          ["Firmware", "An update nobody checked", "Units 4 and 7"],
          ["Other machines", "A forged message on a car's bus", "Unit 6"],
        ],
      },
      { k: "h", text: "The rules that keep this legal and kind" },
      { k: "list", items: ["Only test what you own, or what the owner has allowed in writing.", "Stop if you meet other people's data.", "Found a flaw in a real product? Tell the maker privately and give them time to fix it. This is called responsible disclosure.", "Never test on something that keeps people safe or alive."] },
      { k: "p", text: "Everything on WireCross is simulated, so you can break anything here. The habits carry over." },
      {
        k: "terms",
        terms: [
          { term: "Threat model", meaning: "A short answer to who might attack a device, how they would get in and what they want." },
          { term: "Attack surface", meaning: "Every place where someone outside can reach a device: pins, radio, network and updates." },
        ],
      },
      { k: "remember", text: "Ask what it trusts, then ask whether it should." },
      {
        k: "ask",
        q: "You notice your neighbor's smart lock has a known flaw. What is the right move?",
        options: ["Open it once to prove the point", "Tell them, and point to the maker's update", "Post the address so the maker hurries up"],
        answer: 1,
        why: "It isn't your lock, so testing it is off limits. Telling the owner helps the one person who can fix it.",
      },
    ],
  },
];
