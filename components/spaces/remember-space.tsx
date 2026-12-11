"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import {
  SPACE_COOKIE,
  SPACE_COOKIE_MAX_AGE,
  SPACE_PREFS_COOKIE,
  type SpaceId,
  spaceOfPath,
} from "@/lib/spaces/spaces";

/** Stores the last space used on this device (read by proxy.ts). */
export function writeSpaceCookie(space: SpaceId) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${SPACE_COOKIE}=${space}; path=/; max-age=${SPACE_COOKIE_MAX_AGE}; samesite=lax${secure}`;
}

/**
 * Notes the space of the page on screen in a cookie, so opening the app at "/" goes back
 * there (proxy.ts). Runs after render, so prefetched pages never count.
 */
export function RememberSpace() {
  const pathname = usePathname();
  useEffect(() => {
    const space = spaceOfPath(pathname);
    if (space !== null) writeSpaceCookie(space);
  }, [pathname]);
  return null;
}

/**
 * Keeps this device's copy of the user's spaces (read by proxy.ts when the app opens) in
 * step with the profile, e.g. after they were changed on another device.
 */
export function SpacePrefsCookie({ value }: { value: string }) {
  useEffect(() => {
    const current = document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${SPACE_PREFS_COOKIE}=`))
      ?.slice(SPACE_PREFS_COOKIE.length + 1);
    if (current === value) return;
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${SPACE_PREFS_COOKIE}=${value}; path=/; max-age=${SPACE_COOKIE_MAX_AGE}; samesite=lax${secure}`;
  }, [value]);
  return null;
}
