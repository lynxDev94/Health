"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { shouldRefresh } from "@/lib/pwa/refresh-throttle";

/**
 * A workout screen (/train/<id>, or a draft at /train/new/<type> that may now be
 * running): its own state is current, so returning never refreshes.
 */
const ACTIVE_SESSION = /^\/train\/(new\/)?[^/]+$/;

/**
 * The Home Screen app has no pull-to-refresh: reload server data when it comes back
 * to the foreground after at least a minute away (e.g. after logging on the other
 * phone). A quick switch to another app doesn't refresh.
 */
export function ForegroundRefresh() {
  const router = useRouter();
  const pathname = usePathname();
  const skip = ACTIVE_SESSION.test(pathname);

  useEffect(() => {
    if (skip) return;
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt === null || !navigator.onLine) return;
      const away = hiddenAt;
      hiddenAt = null;
      if (shouldRefresh(Date.now(), away)) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router, skip]);
  return null;
}
