/** Challenges that have been reviewed. `npm run review:challenge` adds to this list. */
import type { Challenge } from "../types";
import arcadeTokens from "./arcade-tokens";
import floatingPin from "./floating-pin";
import forgetfulAlarm from "./forgetful-alarm";
import gossipingDoor from "./gossiping-door";
import helpfulIntercom from "./helpful-intercom";
import vendingMachine from "./vending-machine";
import warmHandLatch from "./warm-hand-latch";
import prefixKeypad from "./prefix-keypad";
import triesResetOnCut from "./tries-reset-on-cut";
import predictableGate from "./predictable-gate";
import silentPump from "./silent-pump";
import fanSpeedLimit from "./fan-speed-limit";
import numberedUnlock from "./numbered-unlock";
import pinWithLockout from "./pin-with-lockout";
import oneSlotTooFar from "./one-slot-too-far";
import anyoneCanChangeIt from "./anyone-can-change-it";
import overTheTop from "./over-the-top";
import nothingIsZero from "./nothing-is-zero";
import trustingTheBadge from "./trusting-the-badge";
import leftOpen from "./left-open";
import closeEnough from "./close-enough";
import pressedReadsLow from "./pressed-reads-low";
import stillThere from "./still-there";

/** Keyed by slug, in the order they are listed. */
export const PUBLISHED: Record<string, Challenge> = {
  "vending-machine": vendingMachine,
  "gossiping-door": gossipingDoor,
  "floating-pin": floatingPin,
  "arcade-tokens": arcadeTokens,
  "helpful-intercom": helpfulIntercom,
  "forgetful-alarm": forgetfulAlarm,
  "warm-hand-latch": warmHandLatch,
  "prefix-keypad": prefixKeypad,
  "tries-reset-on-cut": triesResetOnCut,
  "predictable-gate": predictableGate,
  "silent-pump": silentPump,
  "fan-speed-limit": fanSpeedLimit,
  "numbered-unlock": numberedUnlock,
  "pin-with-lockout": pinWithLockout,
  "one-slot-too-far": oneSlotTooFar,
  "anyone-can-change-it": anyoneCanChangeIt,
  "over-the-top": overTheTop,
  "nothing-is-zero": nothingIsZero,
  "trusting-the-badge": trustingTheBadge,
  "left-open": leftOpen,
  "close-enough": closeEnough,
  "pressed-reads-low": pressedReadsLow,
  "still-there": stillThere,
};
