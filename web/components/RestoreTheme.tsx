"use client";

import { useEffect } from "react";
import { restoreTheme } from "@/lib/theme";

export function RestoreTheme() {
  useEffect(restoreTheme, []);
  return null;
}
