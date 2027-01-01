import { CircleHelp, Cpu, ListChecks, RotateCcw, type LucideIcon } from "lucide-react";
import type { StepKind } from "@/lib/path/steps";

export const KIND: Record<StepKind, { label: string; about: string; Icon: LucideIcon }> = {
  drill: { label: "Drill", about: "The idea in a minute, then a few quick questions.", Icon: CircleHelp },
  lab: { label: "Lab", about: "Break a simulated device, then patch it.", Icon: Cpu },
  review: { label: "Review", about: "Questions from the last two labs, mixed together.", Icon: RotateCcw },
  check: { label: "Unit check", about: "Questions from the whole unit. 80% on the first try passes.", Icon: ListChecks },
};
