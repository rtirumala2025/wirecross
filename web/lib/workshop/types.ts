import type { Part } from "@/lib/sim/parts";

/** Something a learner made: a sketch and what is wired to it. */
export interface Creation {
  id: string;
  title: string;
  code: string;
  parts: Part[];
  /** Where a copy came from: a template or someone's link. */
  from: string | null;
  updatedAt: string;
}

/** What travels in a link. */
export type SharedBoard = Pick<Creation, "title" | "code" | "parts">;

export const MAX_TITLE = 60;
export const MAX_PARTS = 8;
export const MAX_CREATIONS = 50;
