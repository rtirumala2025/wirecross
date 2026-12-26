import type { TrackId, UnitDef } from "@/lib/engine/types";

export const TRACKS: { id: TrackId; label: string }[] = [
  { id: "embedded", label: "Embedded & Serial" },
  { id: "iot", label: "IoT Networks" },
  { id: "firmware-rf", label: "Firmware & RF" },
];

export const UNITS: UnitDef[] = [
  {
    id: "u1",
    order: 1,
    slug: "serial-physical",
    title: "Serial & Physical Basics",
    description: "What leaks out of the pins, pads and wires you can touch.",
    track: "embedded",
  },
  {
    id: "u2",
    order: 2,
    slug: "networked-iot",
    title: "Networked IoT & Linux",
    description: "Logins, daemons and brokers that answer anyone on the network.",
    track: "iot",
  },
  {
    id: "u3",
    order: 3,
    slug: "protocol-signal",
    title: "Protocol & Signal Attacks",
    description: "Replay, tamper with and desynchronise messages in flight.",
    track: "embedded",
  },
  {
    id: "u4",
    order: 4,
    slug: "firmware-memory",
    title: "Firmware & Memory",
    description: "Secrets in flash, unchecked buffers and unsigned updates.",
    track: "firmware-rf",
  },
  {
    id: "u5",
    order: 5,
    slug: "rf-wireless",
    title: "RF, BLE & Wireless",
    description: "Radios broadcast to everyone, so the link must prove who is talking.",
    track: "firmware-rf",
  },
  {
    id: "u6",
    order: 6,
    slug: "automotive-industrial",
    title: "Automotive & Industrial",
    description: "Buses and controllers where a forged message moves something real.",
    track: "iot",
  },
  {
    id: "u7",
    order: 7,
    slug: "supply-chain-forensics",
    title: "Supply Chain & Hardware Forensics",
    description: "What a board gives away once someone holds it.",
    track: "firmware-rf",
  },
  {
    id: "u8",
    order: 8,
    slug: "cloud-to-edge",
    title: "Cloud-to-Edge IoT Security",
    description: "Device identity, policies and updates across a whole fleet.",
    track: "iot",
  },
];
