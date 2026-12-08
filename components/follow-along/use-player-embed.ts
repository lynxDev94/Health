"use client";

import { useEffect, useRef, useState } from "react";

import {
  EMBED_ORIGIN,
  LISTENING,
  playerCommand,
  readPlayerMessage,
} from "@/lib/follow-along/youtube-embed";

/** Asking the embed to report its state, until it answers or this runs out. */
const LISTEN_EVERY_MS = 250;
const LISTEN_FOR_MS = 10_000;

type Handlers = {
  /** a YouTube player state (1 is playing) */
  onState: (state: number) => void;
  /** the video's length in seconds */
  onDuration: (seconds: number) => void;
};

/**
 * Talks to the YouTube embed in `frame` by postMessage (no YouTube script in the app).
 * `tracking` is "off" when the embed never answers (blocked, offline): time can't be
 * counted then.
 */
export function usePlayerEmbed(enabled: boolean, handlers: Handlers) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [tracking, setTracking] = useState<"waiting" | "on" | "off">(
    enabled ? "waiting" : "off",
  );
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    if (!enabled) return;
    let answered = false;
    const onMessage = (event: MessageEvent) => {
      const update = readPlayerMessage(event.origin, event.data);
      if (!update) return;
      answered = true;
      setTracking("on");
      if (update.duration !== null) latest.current.onDuration(update.duration);
      if (update.state !== null) latest.current.onState(update.state);
    };
    window.addEventListener("message", onMessage);
    const started = Date.now();
    const listen = window.setInterval(() => {
      if (answered) return window.clearInterval(listen);
      if (Date.now() - started > LISTEN_FOR_MS) {
        window.clearInterval(listen);
        setTracking("off");
        return;
      }
      frame.current?.contentWindow?.postMessage(LISTENING, EMBED_ORIGIN);
    }, LISTEN_EVERY_MS);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(listen);
    };
  }, [enabled]);

  function pause() {
    frame.current?.contentWindow?.postMessage(
      playerCommand("pauseVideo"),
      EMBED_ORIGIN,
    );
  }

  return { frame, tracking, pause };
}
