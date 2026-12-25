import { ImageResponse } from "next/og";

// Social preview for wirecross.vercel.app (1200×630). Generated at build time with
// next/og, so it needs no font downloads, no env vars and no request-time APIs.
// Colours are the Copper PCB tokens from app/globals.css.

export const alt =
  "WireCross, TryHackMe for Hardware. Intercept UART · Exploit SSH · Patch Firmware";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CANVAS = "#0A0B0A";
const PANEL = "#121512";
const LINE = "#242B24";
const FG = "#E6EDF3";
const MUTED = "#8B949E";
const COPPER = "#E87A3E";
const TRACE_GRID = "rgba(232, 122, 62, 0.07)";

const COLUMNS = Array.from({ length: 21 }, (_, i) => i * 60);
const ROWS = Array.from({ length: 11 }, (_, i) => i * 60);

function BrandMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="7" fill={PANEL} />
      <rect
        x="9"
        y="9"
        width="14"
        height="14"
        rx="2"
        stroke={COPPER}
        strokeWidth="2"
      />
      <path
        d="M4 12h5M4 16h5M4 20h5M23 12h5M23 16h5M23 20h5M12 4v5M16 4v5M20 4v5M12 23v5M16 23v5M20 23v5"
        stroke={COPPER}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="2.2" fill={COPPER} />
    </svg>
  );
}

function DeviceCard({
  name,
  detail,
  top,
}: {
  name: string;
  detail: string;
  top: number;
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: 740,
        top,
        width: 360,
        height: 96,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 8,
        padding: "0 28px",
        background: PANEL,
        border: `1px solid ${LINE}`,
        borderRadius: 12,
      }}
    >
      <div style={{ display: "flex", fontSize: 26, fontWeight: 600, color: FG }}>
        {name}
      </div>
      <div style={{ display: "flex", fontSize: 18, color: MUTED }}>{detail}</div>
    </div>
  );
}

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          width: "100%",
          height: "100%",
          background: CANVAS,
          fontFamily: "sans-serif",
        }}
      >
        {/* Hairline trace grid */}
        {COLUMNS.map((x) => (
          <div
            key={`c${x}`}
            style={{
              position: "absolute",
              left: x,
              top: 0,
              width: 1,
              height: 630,
              background: TRACE_GRID,
            }}
          />
        ))}
        {ROWS.map((y) => (
          <div
            key={`r${y}`}
            style={{
              position: "absolute",
              left: 0,
              top: y,
              width: 1200,
              height: 1,
              background: TRACE_GRID,
            }}
          />
        ))}

        {/* Left column: brand, title, tagline, subtitle */}
        <div
          style={{
            position: "absolute",
            left: 80,
            top: 0,
            width: 560,
            height: 630,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          <BrandMark size={88} />
          <div
            style={{
              display: "flex",
              marginTop: 28,
              fontSize: 96,
              fontWeight: 700,
              letterSpacing: -2,
              color: FG,
              lineHeight: 1,
            }}
          >
            WireCross
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 28,
              width: 96,
              height: 4,
              background: COPPER,
              borderRadius: 2,
            }}
          />
          <div
            style={{
              display: "flex",
              marginTop: 28,
              fontSize: 40,
              fontWeight: 600,
              color: FG,
            }}
          >
            TryHackMe for Hardware
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 18,
              fontSize: 24,
              color: MUTED,
            }}
          >
            Intercept UART · Exploit SSH · Patch Firmware
          </div>
        </div>

        {/* Right: two devices joined by a copper UART trace */}
        <DeviceCard top={150} name="Raspberry Pi 3B+" detail="USB · /dev/ttyACM0" />
        <div
          style={{
            position: "absolute",
            left: 917,
            top: 246,
            width: 6,
            height: 158,
            background: COPPER,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 913,
            top: 239,
            width: 14,
            height: 14,
            borderRadius: 7,
            background: COPPER,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 913,
            top: 397,
            width: 14,
            height: 14,
            borderRadius: 7,
            background: COPPER,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 860,
            top: 307,
            width: 120,
            height: 36,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: CANVAS,
            border: `1px solid ${COPPER}`,
            borderRadius: 6,
            fontSize: 18,
            color: COPPER,
          }}
        >
          UART
        </div>
        <DeviceCard top={404} name="Arduino Uno" detail="TX/RX · 115200" />
      </div>
    ),
    { ...size }
  );
}
