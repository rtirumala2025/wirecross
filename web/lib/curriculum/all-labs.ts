/**
 * Every lab spec at once, for tests and the export script. App code must not import this: pages
 * load one unit through `load-lab.ts` and list labs from `catalog.generated.ts`.
 */
import type { LabSpec } from "@/lib/engine/types";
import { labs as u1 } from "./units/unit-01";
import { labs as u2 } from "./units/unit-02";
import { labs as u3 } from "./units/unit-03";
import { labs as u4 } from "./units/unit-04";
import { labs as u5 } from "./units/unit-05";
import { labs as u6 } from "./units/unit-06";
import { labs as u7 } from "./units/unit-07";
import { labs as u8 } from "./units/unit-08";

export const LABS: LabSpec[] = [...u1, ...u2, ...u3, ...u4, ...u5, ...u6, ...u7, ...u8];
