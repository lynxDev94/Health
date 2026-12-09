"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import {
  SPACE_COOKIE,
  SPACE_COOKIE_MAX_AGE,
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
