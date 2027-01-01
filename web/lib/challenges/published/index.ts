/** Challenges that have been reviewed. `npm run review:challenge` adds to this list. */
import type { Challenge } from "../types";
import arcadeTokens from "./arcade-tokens";
import floatingPin from "./floating-pin";
import forgetfulAlarm from "./forgetful-alarm";
import gossipingDoor from "./gossiping-door";
import helpfulIntercom from "./helpful-intercom";
import vendingMachine from "./vending-machine";

/** Keyed by slug, in the order they are listed. */
export const PUBLISHED: Record<string, Challenge> = {
  "vending-machine": vendingMachine,
  "gossiping-door": gossipingDoor,
  "floating-pin": floatingPin,
  "arcade-tokens": arcadeTokens,
  "helpful-intercom": helpfulIntercom,
  "forgetful-alarm": forgetfulAlarm,
};
