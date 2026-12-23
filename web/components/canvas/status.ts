import type { SecurityStatus } from "@/lib/types";

export const STATUS_STYLES: Record<SecurityStatus, { label: string; dot: string; text: string; stroke: string }> = {
  vulnerable: {
    label: "Vulnerable",
    dot: "bg-vulnerable",
    text: "text-vulnerable",
    stroke: "var(--color-vulnerable)",
  },
  hardened: {
    label: "Hardened",
    dot: "bg-hardened",
    text: "text-hardened",
    stroke: "var(--color-hardened)",
  },
  inspecting: {
    label: "Inspecting",
    dot: "bg-warning",
    text: "text-warning",
    stroke: "var(--color-warning)",
  },
};
