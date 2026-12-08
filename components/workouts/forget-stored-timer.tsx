"use client";

import { useEffect } from "react";

import { clearStoredTimer } from "@/lib/workouts/use-stored-timer";

/** Rendered on the login screen: a signed-out browser keeps no workout timer. */
export function ForgetStoredTimer() {
  useEffect(() => clearStoredTimer(), []);
  return null;
}
