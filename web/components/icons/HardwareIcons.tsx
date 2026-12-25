import type { ReactNode } from "react";
import type { SecurityStatus } from "@/lib/types";

/*
 * Hand-drawn hardware glyphs for the topology canvas. Each sits on a 48-unit
 * grid with one 1.5-unit, round-capped stroke, so it stays crisp at 40px on
 * Retina. Lines use currentColor: the parent's text colour sets the board
 * colour, and the status accent is a token class on the LED or shield, so
 * dark and light themes both work without theme-specific code.
 */

export interface HardwareIconProps {
  /** Tints the status LED or shield. Omit it for a neutral glyph. */
  status?: SecurityStatus;
  className?: string;
}

const ACCENT: Record<SecurityStatus, string> = {
  vulnerable: "text-vulnerable",
  hardened: "text-hardened",
  inspecting: "text-warning",
};

function accentOf(status: SecurityStatus | undefined): string | undefined {
  return status ? ACCENT[status] : undefined;
}

function Frame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {children}
    </svg>
  );
}

/** Microcontroller board: PCB outline, USB socket, MCU package, header pins. */
export function ArduinoIcon({ status, className }: HardwareIconProps) {
  return (
    <Frame className={className}>
      <rect x="6" y="10" width="36" height="28" rx="3" />
      <rect x="2.5" y="17" width="5" height="10" rx="1" />
      <rect x="17" y="17" width="14" height="14" rx="1.5" />
      <path d="M14 21h3M14 27h3M31 21h3M31 27h3M21 14v3M27 14v3M21 31v3M27 31v3" />
      <path d="M12 35v2M16 35v2M20 35v2M24 35v2M28 35v2M32 35v2M36 35v2" />
      <circle cx="11" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="36" cy="14" r="1.6" fill="currentColor" stroke="none" className={accentOf(status)} />
    </Frame>
  );
}

// Twelve pin ticks along the 40-pin header strip.
const PIN_TICKS = Array.from({ length: 12 }, (_, i) => 13 + i * 2);
const GATEWAY_PORTS = [12, 18, 24, 30];

/** Single-board computer. The gateway variant swaps the GPIO strip for four network ports. */
export function RaspberryPiIcon({
  status,
  className,
  variant = "board",
}: HardwareIconProps & { variant?: "board" | "gateway" }) {
  return (
    <Frame className={className}>
      <rect x="6" y="8" width="36" height="32" rx="3" />
      {variant === "board" ? (
        <>
          <rect x="11" y="10" width="26" height="4" rx="0.8" />
          {PIN_TICKS.map((x) => (
            <path key={x} d={`M${x} 10v4`} />
          ))}
        </>
      ) : (
        GATEWAY_PORTS.map((x) => <rect key={x} x={x} y="10" width="4.5" height="4" rx="0.5" />)
      )}
      <rect x="17" y="18" width="12" height="12" rx="1.5" />
      <circle cx="19.5" cy="20.5" r="0.8" fill="currentColor" stroke="none" />
      <rect x="10" y="32" width="7" height="6" rx="0.6" />
      <rect x="31" y="29" width="9" height="8" rx="0.8" />
      <rect x="33.5" y="32" width="4" height="3" rx="0.4" />
      <circle cx="39" cy="17" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="39" cy="21" r="1.1" fill="currentColor" stroke="none" className={accentOf(status)} />
    </Frame>
  );
}

/** Gateway: the Raspberry Pi board with network ports in place of the GPIO strip. */
export function GatewayIcon(props: HardwareIconProps) {
  return <RaspberryPiIcon {...props} variant="gateway" />;
}

/** Logic analyzer or UART probe: housing, three test-clip leads, and a square-wave trace. */
export function LogicProbeIcon({ status, className }: HardwareIconProps) {
  return (
    <Frame className={className}>
      <rect x="13" y="6" width="22" height="13" rx="2.5" />
      <path d="M17 12.5h8" />
      <circle cx="31" cy="12.5" r="1.4" fill="currentColor" stroke="none" className={accentOf(status)} />
      <path d="M18 19v11M24 19v11M30 19v11" />
      <circle cx="18" cy="32" r="1.8" />
      <circle cx="24" cy="32" r="1.8" />
      <circle cx="30" cy="32" r="1.8" />
      <path d="M6 41h6v-4h6v4h6v-4h6v4h6v-4h6v4" />
    </Frame>
  );
}

/** Attacker workstation: monitor with a `>_` prompt. Neutral, so it takes no status. */
export function HostTerminalIcon({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <rect x="6" y="8" width="36" height="25" rx="3" />
      <path d="M14 17l5 4-5 4" />
      <path d="M23 25h9" />
      <path d="M24 33v5M16 39h16" />
    </Frame>
  );
}

/**
 * Mac mini, seen from above: rounded-square enclosure, rear port row along the top edge,
 * two vent slots, and a single front LED at the bottom corner that takes the status accent.
 * Not used by a scenario yet; exported so a future scenario can place a Mac mini host.
 */
export function MacMiniIcon({ status, className }: HardwareIconProps) {
  return (
    <Frame className={className}>
      <rect x="8" y="8" width="32" height="32" rx="6" />
      <rect x="13" y="12" width="4" height="2.5" rx="0.6" />
      <rect x="20" y="12" width="4" height="2.5" rx="0.6" />
      <rect x="27" y="12" width="6" height="2.5" rx="0.6" />
      <path d="M15 23h18M15 27h18" />
      <circle cx="36" cy="36" r="1.3" fill="currentColor" stroke="none" className={accentOf(status)} />
    </Frame>
  );
}

/** Network service: shield badge. Locked when hardened, open otherwise; the shield takes the status accent. */
export function SshServiceIcon({ status, className }: HardwareIconProps) {
  const locked = status === "hardened";
  return (
    <Frame className={className}>
      <path
        d="M24 5 38 10v11c0 9-6 15.5-14 19.5C16 36.5 10 30 10 21V10z"
        className={accentOf(status)}
      />
      <rect x="19" y="23" width="10" height="8" rx="1.5" />
      <path d={locked ? "M21 23v-3.5a3 3 0 0 1 6 0V23" : "M21 23v-3.5a3 3 0 0 1 6 0"} />
      <circle cx="24" cy="27" r="1" fill="currentColor" stroke="none" />
    </Frame>
  );
}
