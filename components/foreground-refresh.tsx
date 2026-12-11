"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { refreshOnReturn } from "@/lib/pwa/refresh-throttle";
import { dayOf } from "@/lib/rules/dates/day-boundary";

/**
 * A workout screen (/train/<id>, or a draft at /train/new/<type> that may now be
 * running): its own state is current, so returning never refreshes.
 */
const ACTIVE_SESSION = /^\/train\/(new\/)?[^/]+$/;

/**
 * The Home Screen app has no pull-to-refresh: reload server data when it comes back to
 * the foreground after at least a minute away (e.g. after logging on the other phone),
 * and whenever the user's day has moved on since the screen was rendered (Today, Focus
 * and Money Home all show "today" from the server). A quick switch to another app on the
 * same day doesn't refresh.
 */
export function ForegroundRefresh({
  today,
  timezone,
  dayStartHour,
}: {
  /** the day the server rendered for */
  today: string;
  timezone: string;
  dayStartHour: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const skip = ACTIVE_SESSION.test(pathname);
  const renderedDay = useRef(today);

  useEffect(() => {
    renderedDay.current = today;
  }, [today]);

  useEffect(() => {
    if (skip) return;
    let hiddenAt: number | null = null;
    const onReturn = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      const currentDay = dayOf(new Date(), timezone, dayStartHour);
      const refresh = refreshOnReturn({
        renderedDay: renderedDay.current,
        currentDay,
        hiddenAtMs: hiddenAt,
        nowMs: Date.now(),
        online: navigator.onLine,
      });
      hiddenAt = null;
      if (!refresh) return;
      // Until the refreshed layout brings the new day, don't refresh again for it.
      renderedDay.current = currentDay;
      router.refresh();
    };
    document.addEventListener("visibilitychange", onReturn);
    // iOS may resume the Home Screen app without a visibility change.
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onReturn);
    };
  }, [router, skip, timezone, dayStartHour]);
  return null;
}
