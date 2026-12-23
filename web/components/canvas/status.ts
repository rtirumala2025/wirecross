import { Check, Eye, TriangleAlert, type LucideIcon } from "lucide-react";
import type { SecurityStatus } from "@/lib/types";

/** Each status has its own icon shape, so it never depends on color alone. */
export const STATUS_STYLES: Record<
  SecurityStatus,
  { label: string; icon: LucideIcon; text: string; stroke: string }
> = {
  vulnerable: {
    label: "Vulnerable",
    icon: TriangleAlert,
    text: "text-vulnerable",
    stroke: "var(--color-vulnerable)",
  },
  hardened: {
    label: "Hardened",
    icon: Check,
    text: "text-hardened",
    stroke: "var(--color-hardened)",
  },
  inspecting: {
    label: "Inspecting",
    icon: Eye,
    text: "text-warning",
    stroke: "var(--color-warning)",
  },
};
