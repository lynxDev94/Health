"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const STANDALONE_QUERY = "(display-mode: standalone)";

function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean })
    .standalone;
  return iosStandalone === true || window.matchMedia(STANDALONE_QUERY).matches;
}

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(STANDALONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * In the Home Screen app, Google sign-in opens in a separate window. When the user
 * comes back, re-check the session (the login page forwards a signed-in user into the
 * app), and explain the fallback if that window kept the login to itself.
 */
export function HomeScreenSignIn({
  showHint = true,
}: {
  /** false when the page already shows the other-window error */
  showHint?: boolean;
}) {
  const router = useRouter();
  const standalone = useSyncExternalStore(subscribe, isStandalone, () => false);

  useEffect(() => {
    if (!standalone) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [standalone, router]);

  if (!standalone || !showHint) return null;
  return (
    <p className="text-center text-xs text-muted-foreground">
      Google opens in a separate window. If you&apos;re still signed out when
      you come back, sign in once in Safari, then add the app to your Home
      Screen again: it starts signed in.
    </p>
  );
}
