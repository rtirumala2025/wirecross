import type { FrameDirection, FrameSeverity, PacketFrame } from "@/lib/types";

/** UTF-8 bytes as space-separated uppercase hex, e.g. "50 49 4E". */
export function toHex(text: string): string {
  return Array.from(new TextEncoder().encode(text), (byte) =>
    byte.toString(16).padStart(2, "0").toUpperCase(),
  ).join(" ");
}

/**
 * Builds a log frame stamped with the current time, so call it from event
 * handlers and timers only, never during render. Hex is shown only when the line
 * is literally what is on the wire (`raw`): SYS messages and decoded bus
 * traffic carry none.
 */
export function createFrame(
  direction: FrameDirection,
  ascii: string,
  severity: FrameSeverity = "info",
  raw = true,
): PacketFrame {
  const onWire = direction !== "SYS";
  return {
    timestamp: new Date().toISOString(),
    direction,
    hex: onWire && raw ? toHex(ascii) : "--",
    ascii,
    raw: onWire ? `${ascii}\n` : ascii,
    severity,
  };
}
