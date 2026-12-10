"use client";

import { useEffect } from "react";

import { clearScanDraft } from "@/lib/food/scan/draft";
import { clearStoredTimer } from "@/lib/workouts/use-stored-timer";

/**
 * Rendered on the login screen: a signed-out browser keeps no workout timer and no
 * unlogged food scan.
 */
export function ForgetStoredTimer() {
  useEffect(() => {
    clearStoredTimer();
    clearScanDraft();
  }, []);
  return null;
}
