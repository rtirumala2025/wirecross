/** Checks a board that came from a link, a file or storage. Nothing in it is trusted. */
import { MAX_CODE_CHARS } from "@/lib/engine/verifier";
import { MAX_LABEL, PART_KINDS, type Part, type PartKind } from "@/lib/sim/parts";
import { MAX_PARTS, MAX_TITLE, type Creation, type SharedBoard } from "./types";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

export function cleanParts(value: unknown): Part[] {
  const parts: Part[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    if (!isRecord(item) || typeof item.label !== "string" || !Object.hasOwn(PART_KINDS, String(item.kind))) continue;
    const kind = item.kind as PartKind;
    const pin = Number(item.pin);
    if (!PART_KINDS[kind].pins.includes(pin) || parts.some((part) => part.pin === pin)) continue;
    parts.push({ kind, pin, label: item.label.slice(0, MAX_LABEL) || PART_KINDS[kind].label });
  }
  return parts.slice(0, MAX_PARTS);
}

export function cleanBoard(value: unknown): SharedBoard | null {
  if (!isRecord(value) || typeof value.code !== "string" || !value.code.trim() || value.code.length > MAX_CODE_CHARS) return null;
  const title = typeof value.title === "string" ? value.title.trim().slice(0, MAX_TITLE) : "";
  return { title: title || "Untitled board", code: value.code, parts: cleanParts(value.parts) };
}

/** A list of saved boards. Damaged and repeated ones are left out. */
export function cleanCreations(saved: unknown): Creation[] {
  const byId = new Map<string, Creation>();
  for (const item of Array.isArray(saved) ? saved : []) {
    const board = cleanBoard(item);
    if (!board || typeof item.id !== "string" || byId.has(item.id)) continue;
    byId.set(item.id, { ...board, id: item.id, from: typeof item.from === "string" ? item.from : null, updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : "" });
  }
  return [...byId.values()];
}
