"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";

import type { ColorMode } from "@/lib/theme/accents";

/**
 * Applies the colour mode saved in the user's profile when it changes
 * (first visit on a device, or a change saved elsewhere). It does not fight
 * in-app theme changes made after that.
 */
export function ColorModeSync({ mode }: { mode: ColorMode }) {
  const { setTheme } = useTheme();
  const applied = useRef<ColorMode | null>(null);

  useEffect(() => {
    if (applied.current === mode) return;
    applied.current = mode;
    setTheme(mode);
  }, [mode, setTheme]);

  return null;
}
