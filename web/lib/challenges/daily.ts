/**
 * One small board a day, the same for everyone. Built from the date alone, so it needs no server.
 * Each maker below is one weakness. A test plays several hundred days and proves each can be solved.
 */
import type { BreakChallenge } from "./types";

/** Day 1. */
const FIRST_DAY = "2027-01-01";

const dayIndex = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${FIRST_DAY}T00:00:00Z`)) / 86_400_000);

export const dailyNumber = (day: string) => dayIndex(day) + 1;
export const dailySlug = (day: string) => `daily-${day}`;

type Dice = (from: number, to: number) => number;

/** A small repeatable generator (mulberry32). Both ends are included. */
function diceFor(seed: number): Dice {
  let state = Math.imul(seed + 1, 0x9e3779b1);
  return (from, to) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + (((t ^ (t >>> 14)) >>> 0) % (to - from + 1));
  };
}

const PLACES = ["boat shed", "clock tower", "bike store", "observatory", "ice cream van", "tool crate", "green room", "film archive", "tree house", "lighthouse", "bakery", "music hall", "ferry cabin", "model railway", "bee house"];

interface Puzzle {
  title: string;
  goal: string;
  /** Statements for setup(), then loop() with the typed text in `line`. */
  top: string;
  greet: string;
  loop: string;
  solution: string[];
  hints: string[];
  explanation: string;
}

const pick = <T>(dice: Dice, items: readonly T[]) => items[dice(0, items.length - 1)];

/** Names the digits that are right so far. */
function tellsTooMuch(dice: Dice): Puzzle {
  const code = Array.from({ length: 3 }, () => dice(0, 9)).join("");
  return {
    title: "The lock that gives hints",
    goal: "It wants three digits.",
    top: `const String CODE = "${code}";`,
    greet: `Serial.println("Three digits, please");`,
    loop: `  if (line.length() != 3) { Serial.println("Three digits, please"); return; }
  int right = 0;
  while (right < 3 && line.charAt(right) == CODE.charAt(right)) right++;
  if (right == 3) { unlock(); return; }
  Serial.print("Wrong. Correct so far: ");
  Serial.println(right);`,
    solution: [code],
    hints: ["Send any three digits and read the whole answer.", "Change only the first digit until the count goes up. Then move to the next one."],
    explanation: "Three digits have 1,000 combinations, but the lock says how many are right from the left, so 10 tries per digit are enough: 30 at most. A lock should answer every wrong code in the same way.",
  };
}

function tooHighTooLow(dice: Dice): Puzzle {
  const code = dice(100, 9899);
  return {
    title: "Warmer, colder",
    goal: "It wants a number from 1 to 9999.",
    top: `const long CODE = ${code};`,
    greet: `Serial.println("Number from 1 to 9999?");`,
    loop: `  long guess = line.toInt();
  if (guess < 1 || guess > 9999) { Serial.println("Number from 1 to 9999?"); return; }
  if (guess == CODE) unlock();
  else if (guess < CODE) Serial.println("Too low");
  else Serial.println("Too high");`,
    solution: [String(code)],
    hints: ["Send 1, then 9999. The two answers are not the same.", "Try the middle of what is left each time. Every answer halves it."],
    explanation: "The answer says whether the guess was too low or too high. Halving the range each time finds one number among 9,999 in 14 tries. Detailed answers help an attacker, so show only “Denied” outside.",
  };
}

function simpleSum(dice: Dice): Puzzle {
  const times = dice(2, 9);
  const plus = dice(3, 60);
  const first = dice(10, 30);
  const seen = [first, first + dice(2, 4), first + dice(5, 9)];
  const next = dice(41, 90);
  return {
    title: "A secret formula",
    goal: "It asks a question and wants the right answer. It also keeps a log.",
    top: `int challenge = ${next};\nlong answer(long c) { return c * ${times} + ${plus}; }`,
    greet: `${seen.map((c) => `Serial.println("log: asked ${c}, answered ${c * times + plus}, ok");`).join("\n  ")}
  Serial.print("Question: ");
  Serial.println(challenge);`,
    loop: `  if (line.toInt() == answer(challenge)) { unlock(); return; }
  Serial.println("Denied");
  challenge++;
  Serial.print("Question: ");
  Serial.println(challenge);`,
    solution: [String(next * times + plus)],
    hints: ["Compare two log lines. How much did the question grow, and how much did the answer?", "Divide the two differences. Multiply a question by that number and see what is still missing."],
    explanation: `The answer is always the question times ${times}, plus ${plus}. Two old pairs are enough to work that out. A real device answers with a keyed function such as HMAC, where old pairs tell you nothing about the next one.`,
  };
}

const SCRAMBLED = ["OPEN WITH", "DOOR CODE", "TODAY USE", "NIGHT PIN"];

function shifted(dice: Dice): Puzzle {
  const by = dice(2, 8);
  const code = String(dice(1000, 9999));
  const clear = `${pick(dice, SCRAMBLED)} ${code}`;
  const scrambled = [...clear]
    .map((char) => (/\d/.test(char) ? String((Number(char) + by) % 10) : char === " " ? " " : String.fromCharCode(((char.charCodeAt(0) - 65 + by) % 26) + 65)))
    .join("");
  return {
    title: "Scrambled note",
    goal: "The caretaker left a scrambled note in its memory.",
    top: `const String CODE = "${code}";`,
    greet: `Serial.println("Type NOTE or a code");`,
    loop: `  if (line == "NOTE") { Serial.println("${scrambled}"); return; }
  if (line == CODE) unlock();
  else Serial.println("Denied");`,
    solution: ["NOTE", code],
    hints: ["Every letter was moved by the same number of places in the alphabet. Digits were moved by that number too.", `The first word is ${clear.split(" ")[0]}. How far did its first letter move?`, "After 9 comes 0 again, so move the digits back the same way."],
    explanation: `Every letter and digit was moved ${by} places. That is encoding, not encryption: there is no secret worth the name, and only a handful of moves to try. Real encryption stays safe even when everybody knows the method, because the key is long and random.`,
  };
}

function checkDigit(dice: Dice): Puzzle {
  const door = dice(20, 89);
  const others = [dice(10, 19), dice(90, 95), dice(96, 99)];
  const sum = (n: number, action: number) => (Math.floor(n / 10) + (n % 10) + action) % 10;
  return {
    title: "The check digit",
    goal: `It obeys frames of three numbers: door, action, check. Yours is door ${door}, and action 1 opens.`,
    top: `const int DOOR = ${door};`,
    greet: `Serial.println("On the wire earlier:");
  ${others.map((n, i) => `Serial.println("${n} ${i % 2} ${sum(n, i % 2)}");`).join("\n  ")}
  Serial.println("Waiting for a frame");`,
    loop: `  int a = line.indexOf(' ');
  int b = line.indexOf(' ', a + 1);
  if (a < 0 || b < 0) { Serial.println("Frame: door action check"); return; }
  int door = line.substring(0, a).toInt();
  int action = line.substring(a + 1, b).toInt();
  int check = line.substring(b + 1).toInt();
  if (check != (door / 10 + door % 10 + action) % 10) { Serial.println("Bad check digit"); return; }
  if (door == DOOR && action == 1) unlock();
  else Serial.println("Ok, not my door");`,
    solution: [`${door} 1 ${sum(door, 1)}`],
    hints: ["The last number depends on the other two. Look for a rule that fits all three old frames.", "Add up all the single digits. What is left when the sum passes 9?", "There are only ten possible check digits."],
    explanation: "The check is the two digits of the door plus the action, keeping only the last digit of the total. It catches a typing mistake, but anyone can work it out, so it does not show who sent the frame. Only a tag made with a secret key does that.",
  };
}

function wrapAround(dice: Dice): Puzzle {
  const price = pick(dice, [23, 27, 29, 31, 33, 37, 41, 43]);
  const coins = dice(12, price - 5);
  const wins = Array.from({ length: 31 }, (_, i) => i + 10).filter((n) => (n * price) % 256 <= coins);
  if (wins.length === 0) return wrapAround(dice);
  return {
    title: "Cheap in bulk",
    goal: `It sells keys at ${price} coins. You have ${coins}. Buy at least 10.`,
    top: `byte coins = ${coins};`,
    greet: `Serial.println("How many keys? 1 to 40");`,
    loop: `  int count = line.toInt();
  if (count < 1 || count > 40) { Serial.println("1 to 40"); return; }
  byte cost = count * ${price};
  Serial.print("That costs ");
  Serial.println(cost);
  if (cost > coins) { Serial.println("You cannot pay that"); return; }
  if (count >= 10) unlock();
  else Serial.println("Here you go");`,
    solution: [String(wins[0])],
    hints: ["Ask for 9, 10 and 11, and compare the prices.", "The total is kept in a byte, which goes back to 0 after 255.", `You need a count of 10 or more where ${price} times the count is just above a multiple of 256.`],
    explanation: `The total is stored in a byte, which only holds 0 to 255. ${wins[0]} keys cost ${wins[0] * price}, and after dropping full rounds of 256 that leaves ${(wins[0] * price) % 256}. Do sums in a type that is large enough, and limit the count before you multiply.`,
  };
}

function openCounter(dice: Dice): Puzzle {
  const last = dice(1200, 8800);
  return {
    title: "Fresh numbers only",
    goal: "It opens for OPEN and a number, and refuses numbers it has seen.",
    top: `long last = ${last};`,
    greet: `Serial.println("Remote heard: OPEN ${last - 1}, OPEN ${last}");`,
    loop: `  if (!line.startsWith("OPEN ")) { Serial.println("Waiting for the remote"); return; }
  long number = line.substring(5).toInt();
  if (number <= last) { Serial.println("Refused: old number"); return; }
  if (number > last + 20) { Serial.println("Refused: too far ahead"); return; }
  last = number;
  unlock();`,
    solution: [`OPEN ${last + 1}`],
    hints: ["Replay what the remote sent, and read why it is refused.", "What would the remote send next?"],
    explanation: "A rising number stops simple replays. But nothing proves who picked the number, so anyone can send the next one. The remote has to add a tag, made from the number and a secret key.",
  };
}

const MENUS = ["FACTORY", "BENCH", "SELFTEST", "WORKSHOP"];

function leftInside(dice: Dice): Puzzle {
  const menu = pick(dice, MENUS);
  const code = dice(10000, 99999);
  return {
    title: "Left in by mistake",
    goal: "It wants a five-digit code. Its firmware was finished in a hurry.",
    top: `const long CODE = ${code};`,
    greet: `Serial.println("Type HELP");`,
    loop: `  if (line == "HELP") Serial.println("HELP, VERSION, CODE <digits>");
  else if (line == "VERSION") Serial.println("v${dice(1, 4)}.${dice(0, 9)} built at night. TODO: remove ${menu} command");
  else if (line == "${menu}") { Serial.print("motor ok, lamp ok, code "); Serial.println(CODE); }
  else if (line.startsWith("CODE ") && line.substring(5).toInt() == CODE) unlock();
  else Serial.println("Denied");`,
    solution: ["HELP", "VERSION", menu, `CODE ${code}`],
    hints: ["Try every command that HELP lists.", "A note to the developer names one more command."],
    explanation: `A test command was still in the finished firmware, and the version text pointed to it. Attackers read every string in a firmware image, so a command left out of HELP is not hidden. Build releases without test code, and check that it is gone.`,
  };
}

const NAMES = ["Ada", "Bo", "Cleo", "Dev", "Eli", "Fay", "Gus", "Hana", "Ivo", "Jun", "Kit", "Lou"];

function countingBadges(dice: Dice): Puzzle {
  const keeper = dice(4, 12);
  const you = pick(dice, [1, 2, 3]);
  const from = dice(0, NAMES.length - 1);
  const names = [...NAMES.slice(from), ...NAMES.slice(0, from)];
  return {
    title: "Badge numbers",
    goal: `It opens for the caretaker's badge. You are a visitor with badge ${you}.`,
    top: `const int KEEPER = ${keeper};\nconst char* NAMES[] = {${names.map((name) => `"${name}"`).join(", ")}};`,
    greet: `Serial.println("WHO <badge> or ENTER <badge>");`,
    loop: `  int badge = line.substring(line.indexOf(' ') + 1).toInt();
  if (badge < 1 || badge > 12) { Serial.println("No such badge"); return; }
  if (line.startsWith("WHO ")) {
    Serial.print(NAMES[badge - 1]);
    Serial.println(badge == KEEPER ? ", caretaker" : ", visitor");
  } else if (line.startsWith("ENTER ")) {
    if (badge == KEEPER) unlock();
    else Serial.println("Visitors wait outside");
  } else Serial.println("WHO <badge> or ENTER <badge>");`,
    solution: [`WHO ${keeper}`, `ENTER ${keeper}`],
    hints: ["Ask about your own badge first. Then ask about somebody else's.", "Nothing checks that the badge you type is yours."],
    explanation: "Badges are numbered in order, anyone can look them up, and the door believes whatever number it is told. A number that says who you are is not proof. The badge must also prove that it holds a secret, and the door should not tell strangers who is who.",
  };
}

function clockCode(dice: Dice): Puzzle {
  const plus = dice(120, 890);
  const logs = [dice(1000, 2000), dice(3000, 5000)];
  return {
    title: "It knows what time it is",
    goal: "Its code changes all the time.",
    top: `const long PLUS = ${plus};\nlong seconds() { return millis() / 1000; }`,
    greet: `${logs.map((t) => `Serial.println("log: at ${t} s, code ${t + plus} ok");`).join("\n  ")}
  Serial.println("TIME or CODE <number>");`,
    loop: `  if (line == "TIME") { Serial.print(seconds()); Serial.println(" s since start"); return; }
  if (!line.startsWith("CODE ")) { Serial.println("TIME or CODE <number>"); return; }
  long off = line.substring(5).toInt() - PLUS - seconds();
  if (off > -45 && off < 45) unlock();
  else Serial.println("Denied");`,
    solution: ["TIME", `CODE ${plus + 5}`],
    hints: ["Compare the time and the code in each log line.", "Ask for the TIME, then add the same difference. You have about 45 seconds."],
    explanation: `The code is the clock plus ${plus}, so one old log line gives away every future code. Codes that change are only safe when a secret key goes into them, as in the apps that show six digits for a login.`,
  };
}

function factoryPassword(dice: Dice): Puzzle {
  const model = `k${dice(2, 9)}${dice(0, 9)}`;
  const password = `${model}admin`;
  return {
    title: "Nobody changed it",
    goal: "It wants LOGIN and a password. It was installed last week, straight out of the box.",
    top: `const String PASSWORD = "${password}";`,
    greet: `Serial.println("HELP for help");`,
    loop: `  if (line == "HELP") Serial.println("LOGIN <password>, INFO, MANUAL");
  else if (line == "INFO") Serial.println("Model ${model.toUpperCase()}, setup not finished");
  else if (line == "MANUAL") Serial.println("New locks: password is the model in small letters, then admin");
  else if (line == "LOGIN " + PASSWORD) unlock();
  else Serial.println("Denied");`,
    solution: ["INFO", "MANUAL", `LOGIN ${password}`],
    hints: ["Read everything HELP offers.", "The manual says how the password is built, and INFO gives you the missing part."],
    explanation: "A password built from the model number is public knowledge, because manuals are online. Devices should force a new password at first start, or ship with a different random one on each unit.",
  };
}

function backwardsPurse(dice: Dice): Puzzle {
  const price = dice(40, 90);
  const balance = dice(3, 20);
  return {
    title: "Pay what you like",
    goal: `It opens for a payment of ${price} coins. Your card holds ${balance}.`,
    top: `long balance = ${balance};\nconst long PRICE = ${price};`,
    greet: `Serial.println("BALANCE, SEND <coins> to a friend, or OPEN");`,
    loop: `  if (line == "BALANCE") Serial.println(balance);
  else if (line.startsWith("SEND ")) {
    long coins = line.substring(5).toInt();
    if (coins > balance) { Serial.println("Not enough coins"); return; }
    balance = balance - coins;
    Serial.print("Sent. Balance ");
    Serial.println(balance);
  } else if (line == "OPEN") {
    if (balance >= PRICE) unlock();
    else Serial.println("Not enough coins");
  } else Serial.println("BALANCE, SEND <coins>, OPEN");`,
    solution: [`SEND -${price}`, "OPEN"],
    hints: ["What does the card check before it sends coins?", "It only checks that you do not send too many. Is there a number that is too small?"],
    explanation: "Sending a negative amount makes the balance grow, so coins appear from nothing. The check only had an upper limit. Every amount from outside needs a lower limit too, here more than zero.",
  };
}

function climbingPath(dice: Dice): Puzzle {
  const code = dice(1000, 9999);
  return {
    title: "Only the public shelf",
    goal: "It hands out files from one folder, and wants CODE and a number to open.",
    top: `const String CODE = "${code}";`,
    greet: `Serial.println("LIST, GET <file>, or CODE <number>");`,
    loop: `  if (line == "LIST") Serial.println("public/hours.txt public/map.txt private/code.txt");
  else if (line.startsWith("GET ")) {
    String file = line.substring(4);
    if (!file.startsWith("public/")) { Serial.println("Public files only"); return; }
    if (file.endsWith("private/code.txt")) Serial.println(CODE);
    else Serial.println("Open 9 to 5");
  } else if (line == "CODE " + CODE) unlock();
  else Serial.println("Denied");`,
    solution: ["LIST", "GET public/../private/code.txt", `CODE ${code}`],
    hints: ["The file check only looks at how the name starts.", "In a file path, two dots mean the folder above."],
    explanation: "The name starts with public/ and then climbs back out with two dots. This is path traversal. Work out which file a path really points to before deciding whether it is allowed, or accept only names from a fixed list.",
  };
}

function wideNet(dice: Dice): Puzzle {
  const code = dice(1000, 9999);
  const room = pick(dice, ["hall", "cellar", "attic", "porch"]);
  return {
    title: "Listening to everything",
    goal: "A message hub runs the house. It wants CODE and a number to open.",
    top: `const long CODE = ${code};`,
    greet: `Serial.println("SUB <topic>. Try SUB home/${room}/temp");`,
    loop: `  if (line == "SUB home/${room}/temp") Serial.println("home/${room}/temp 19");
  else if (line == "SUB home/#" || line == "SUB #") {
    Serial.println("home/${room}/temp 19");
    Serial.print("home/door/code ");
    Serial.println(CODE);
  } else if (line == "CODE " + String(CODE)) unlock();
  else Serial.println("Nothing on that topic");`,
    solution: ["SUB #", `CODE ${code}`],
    hints: ["Message hubs of this kind, called MQTT brokers, allow a wildcard in place of part of a topic.", "The wildcard # stands for everything below."],
    explanation: "One wildcard subscription returned every message, the door code included. A broker needs a login and an access list saying who may read which topic, and secrets do not belong in messages at all.",
  };
}

function extraField(dice: Dice): Puzzle {
  const floor = dice(2, 9);
  return {
    title: "Fill in the form",
    goal: `The lift on floor ${floor} writes down visitors, and opens for admins.`,
    top: `String record = "";\nconst int DESK = ${dice(100, 999)};`,
    greet: `Serial.println("NAME <your name>, then ENTER. SHOW prints the record");`,
    loop: `  if (line.startsWith("NAME ")) {
    record = "desk=" + String(DESK) + ";role=guest;name=" + line.substring(5);
    Serial.println("Saved");
  } else if (line == "SHOW") Serial.println(record);
  else if (line == "ENTER") {
    if (record.indexOf("role=admin") >= 0) unlock();
    else Serial.println("Guests wait here");
  } else Serial.println("NAME, SHOW or ENTER");`,
    solution: ["NAME x;role=admin", "ENTER"],
    hints: ["Give a name, then SHOW the record. What separates the fields?", "Your name is pasted into the record as it is. It may contain the same signs."],
    explanation: "The name was glued into the record, so a semicolon in it started a new field, and the door found the word admin there. This is injection. Refuse the separator signs in input, or store each value on its own so that text can never become a field.",
  };
}

function maskedCode(dice: Dice): Puzzle {
  const mask = dice(17, 99);
  const code = dice(100, 999);
  return {
    title: "Hidden with XOR",
    goal: "It wants CODE and a number. A memory dump command was left in.",
    top: `const long CODE = ${code};`,
    greet: `Serial.println("DUMP or CODE <number>");`,
    loop: `  if (line == "DUMP") {
    Serial.println("mask ${mask}");
    Serial.println("stored ${code ^ mask}");
    Serial.println("rule: stored = code XOR mask");
  } else if (line == "CODE " + String(CODE)) unlock();
  else Serial.println("Denied");`,
    solution: ["DUMP", `CODE ${code}`],
    hints: ["XOR with the same number twice gives you back what you started with.", "Work out stored XOR mask. Write both in binary: a bit is 1 where the two differ."],
    explanation: "XOR with a mask that sits next to the data hides nothing, since applying it again undoes it. Keep secrets in protected memory, or store only something that cannot be turned back, such as a salted slow hash.",
  };
}

function emptyKey(dice: Dice): Puzzle {
  const secret = String(dice(10000, 99999));
  return {
    title: "The shortest key",
    goal: "It wants KEY and then its digits, such as KEY12345.",
    top: `const String SECRET = "${secret}";`,
    greet: `Serial.println("KEY<digits>");`,
    loop: `  if (!line.startsWith("KEY")) { Serial.println("KEY<digits>"); return; }
  String typed = line.substring(3);
  if (SECRET.startsWith(typed)) unlock();
  else Serial.println("Wrong key");`,
    solution: ["KEY"],
    hints: ["Try fewer than five digits and see what happens.", "What is the shortest thing every secret starts with?"],
    explanation: "The door asked whether the secret starts with what you typed, and every text starts with nothing. Compare the whole value, and check its length first.",
  };
}

function freeSettings(dice: Dice): Puzzle {
  const unit = dice(100, 999);
  return {
    title: "Change any setting",
    goal: "Visitors may change the screen settings. Only staff open the door.",
    top: `const int UNIT = ${unit};\nint staff = 0;\nint light = 5;`,
    greet: `Serial.print("Unit ");
  Serial.println(UNIT);
  Serial.println("SHOW, SET <name> <number>, OPEN");`,
    loop: `  if (line == "SHOW") {
    Serial.print("light="); Serial.println(light);
    Serial.print("staff="); Serial.println(staff);
  } else if (line.startsWith("SET light ")) { light = line.substring(10).toInt(); Serial.println("Saved"); }
  else if (line.startsWith("SET staff ")) { staff = line.substring(10).toInt(); Serial.println("Saved"); }
  else if (line == "OPEN") {
    if (staff == 1) unlock();
    else Serial.println("Staff only");
  } else Serial.println("SHOW, SET <name> <number>, OPEN");`,
    solution: ["SET staff 1", "OPEN"],
    hints: ["SHOW lists more than the screen settings.", "Does SET care which name you give it?"],
    explanation: "The command that was meant for screen settings could also write the rights flag. Let each command change only a fixed list of harmless values.",
  };
}

function restartForgets(dice: Dice): Puzzle {
  const code = dice(3, 9);
  const solution: string[] = [];
  for (let guess = 0; guess <= code; guess++) {
    if (guess > 0 && guess % 3 === 0) solution.push("RESTART");
    solution.push(`PIN ${guess}`);
  }
  return {
    title: "Three tries, sort of",
    goal: "One digit opens it, sent as PIN <digit>. Three wrong tries lock it.",
    top: `const int CODE = ${code};\nint wrong = 0;`,
    greet: `Serial.println("PIN <digit>. Service: RESTART");`,
    loop: `  if (line == "RESTART") { wrong = 0; Serial.println("Restarted"); return; }
  if (!line.startsWith("PIN ")) { Serial.println("PIN <digit>"); return; }
  if (wrong >= 3) { Serial.println("Locked"); return; }
  if (line.substring(4).toInt() == CODE) unlock();
  else { wrong++; Serial.println("Wrong"); }`,
    solution,
    hints: ["Use up your tries, then look at what else the board offers.", "Where is the count kept, and what happens to it after a restart?"],
    explanation: "The count of wrong tries lived only in memory that a restart clears, and anyone could restart the board. Keep such counts where they survive, and do not offer a restart to strangers.",
  };
}

function backwardsReset(dice: Dice): Puzzle {
  const serial = String(dice(10000, 99999));
  const reset = [...serial].reverse().join("");
  return {
    title: "Forgot the code?",
    goal: "The owner forgot the code. There is a way to reset it.",
    top: `const String SERIAL_NO = "${serial}";\nconst String RESET = "${reset}";`,
    greet: `Serial.println("HELP for help");`,
    loop: `  if (line == "HELP") Serial.println("INFO, FORGOT, RESET <number>");
  else if (line == "INFO") Serial.println("Serial number " + SERIAL_NO);
  else if (line == "FORGOT") Serial.println("Reset number: your serial number, backwards, all five digits");
  else if (line == "RESET " + RESET) unlock();
  else Serial.println("Denied");`,
    solution: ["INFO", `RESET ${reset}`],
    hints: ["Read what each command says.", "Everything you need is something the board tells any visitor."],
    explanation: "A recovery method is a second key. This one was worked out from public information. Recovery needs a secret that differs on every unit and cannot be calculated.",
  };
}

function usedVoucher(dice: Dice): Puzzle {
  const voucher = dice(1000, 9999);
  return {
    title: "Spend it twice",
    goal: "It opens at 20 credits. Your voucher is worth 10.",
    top: `const long VOUCHER = ${voucher};\nString used = "";\nint credit = 0;`,
    greet: `Serial.println("Your voucher: ${voucher}. REDEEM <number>, then OPEN");`,
    loop: `  if (line.startsWith("REDEEM ")) {
    String typed = line.substring(7);
    if (typed == used) { Serial.println("Already used"); return; }
    if (typed.toInt() != VOUCHER) { Serial.println("No such voucher"); return; }
    used = typed;
    credit += 10;
    Serial.println("Added 10");
  } else if (line == "OPEN") {
    if (credit >= 20) unlock();
    else Serial.println("Not enough credit");
  } else Serial.println("REDEEM <number>, then OPEN");`,
    solution: [`REDEEM ${voucher}`, `REDEEM 0${voucher}`, "OPEN"],
    hints: ["The second time, it says the voucher is used. How does it know?", "Can you write the same number so that it looks different?"],
    explanation: "One check compared the text and the other compared the number, so 01234 looked new but was worth the same. Turn input into one standard form first, then use that form for every check.",
  };
}

function failsOpen(dice: Dice): Puzzle {
  const card = dice(1000, 9999);
  return {
    title: "When the server is away",
    goal: "A card reader asks a server who may enter. You have no valid card.",
    top: `const long STAFF_CARD = ${card};\nbool online = true;`,
    greet: `Serial.println("CARD <number>. Maintenance: LINK UP, LINK DOWN");`,
    loop: `  if (line == "LINK DOWN") { online = false; Serial.println("Server link down"); }
  else if (line == "LINK UP") { online = true; Serial.println("Server link up"); }
  else if (line.startsWith("CARD ")) {
    if (!online || line.substring(5).toInt() == STAFF_CARD) unlock();
    else Serial.println("Card refused");
  } else Serial.println("CARD <number>");`,
    solution: ["LINK DOWN", "CARD 1"],
    hints: ["What might a door do when it cannot ask anyone?", "Take the server away, then show any card."],
    explanation: "The door let everyone in when it could not check. This is failing open, and the LINK DOWN command needed no login, so any visitor could take the server away. Decide what happens without a connection, and for a locked room that should normally be: stay locked, or accept only cards stored on the door.",
  };
}

function skippedStep(dice: Dice): Puzzle {
  const pin = dice(1000, 9999);
  return {
    title: "Step two",
    goal: "Opening takes two steps: LOGIN with a PIN, then CONFIRM.",
    top: `const long PIN = ${pin};\nbool loggedIn = false;`,
    greet: `Serial.println("1: LOGIN <pin>   2: CONFIRM");`,
    loop: `  if (line.startsWith("LOGIN ")) {
    loggedIn = line.substring(6).toInt() == PIN;
    Serial.println(loggedIn ? "Now CONFIRM" : "Wrong PIN");
  } else if (line == "CONFIRM") unlock();
  else Serial.println("LOGIN <pin>, then CONFIRM");`,
    solution: ["CONFIRM"],
    hints: ["You do not have the PIN. Do you have to start at step one?", "Send the second step on its own."],
    explanation: "The second step never checked that the first had succeeded. Every step that does something must check for itself that the caller is allowed.",
  };
}

function addedNumber(dice: Dice): Puzzle {
  const secret = dice(11, 89);
  const heard = dice(100, 400);
  const now = dice(500, 900);
  return {
    title: "Question and answer",
    goal: "It asks a number, and opens for ANSWER with the right reply.",
    top: `const long SECRET = ${secret};\nconst long ASKED = ${now};`,
    greet: `Serial.println("Heard earlier: CHALLENGE ${heard}, ANSWER ${heard + secret}");
  Serial.println("CHALLENGE ${now}");`,
    loop: `  if (line == "ANSWER " + String(ASKED + SECRET)) unlock();
  else Serial.println("Wrong answer");`,
    solution: [`ANSWER ${now + secret}`],
    hints: ["Compare the old question with the old answer.", "What was added? Add the same to the new question."],
    explanation: "One overheard pair gave the whole secret away, because the answer was just the question plus a fixed number. Use a tested keyed function such as HMAC with a long random key.",
  };
}

const MAKERS = [tellsTooMuch, simpleSum, leftInside, wrapAround, countingBadges, shifted, tooHighTooLow, openCounter, checkDigit, clockCode, factoryPassword, backwardsPurse, climbingPath, wideNet, extraField, maskedCode, emptyKey, freeSettings, restartForgets, backwardsReset, usedVoucher, failsOpen, skippedStep, addedNumber];

/** The board for a local day, YYYY-MM-DD. */
export function dailyBoard(day: string): BreakChallenge {
  const index = dayIndex(day);
  const dice = diceFor(index);
  const make = MAKERS[((index % MAKERS.length) + MAKERS.length) % MAKERS.length];
  const { title, goal, top, greet, loop, solution, hints, explanation } = make(dice);
  const place = pick(dice, PLACES);
  return {
    kind: "break",
    title,
    level: 1,
    author: "",
    about: `Today's lock is on the ${place}. ${goal}\n\nRun the board, talk to it, and get the door open.`,
    hidden: true,
    parts: [{ kind: "led", pin: 8, label: "Door" }],
    win: { on: 8 },
    code: `${top}

void unlock() {
  Serial.println("Open");
  digitalWrite(8, HIGH);
  delay(3000);
  digitalWrite(8, LOW);
}

void setup() {
  Serial.begin(9600);
  pinMode(8, OUTPUT);
  ${greet}
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
${loop}
}
`,
    solution: solution.map((line) => `send ${line}`).join("\n"),
    hints,
    explanation,
  };
}
