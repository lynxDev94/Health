import { getScanToken } from "@/app/(app)/food/new/scan/actions";

import {
  parseScanError,
  parseScanResponse,
  type ScanKind,
  type ScanResponse,
} from "./schema";

// Above the server's own 35 s scan deadline, so the server's answer (and its record) wins.
const TIMEOUT_MS = 50_000;
// A fetched token is reused for a few minutes; a 401 fetches a fresh one once.
const TOKEN_MAX_AGE_MS = 5 * 60_000;

export type ScanOutcome =
  | { ok: true; response: ScanResponse }
  | { ok: false; code: string; message: string };

const failure = (code: string, message: string): ScanOutcome => ({
  ok: false,
  code,
  message,
});

let token: { value: Promise<string | null>; at: number } | null = null;

function accessToken(fresh = false): Promise<string | null> {
  if (fresh || !token || Date.now() - token.at > TOKEN_MAX_AGE_MS) {
    token = { value: getScanToken().catch(() => null), at: Date.now() };
  }
  return token.value;
}

/**
 * Called when a scan screen opens: wakes the Python function (cold starts take a second or
 * two) and fetches the token while the user is still taking the photo.
 */
export function warmUpScanner(): void {
  void fetch("/api/py/health", { cache: "no-store" }).catch(() => undefined);
  void accessToken();
}

/** Longest "Fix with a hint" the API takes. */
export const HINT_MAX = 200;

/**
 * Sends a resized photo (JPEG body) to the Python API. A hint ("it's chicken") goes in a
 * percent-encoded header, never in the URL (URLs end up in request logs).
 */
export function scanImage(
  image: Blob,
  kind: Exclude<ScanKind, "text">,
  signal?: AbortSignal,
  hint?: string,
): Promise<ScanOutcome> {
  const url = `/api/py/food/scan/image?kind=${kind}`;
  const headers: Record<string, string> = hint
    ? { "X-Scan-Hint": encodeURIComponent(hint.toWellFormed()) }
    : {};
  return post(url, image, "image/jpeg", signal, headers);
}

export function scanText(
  text: string,
  signal?: AbortSignal,
  hint?: string,
): Promise<ScanOutcome> {
  const body = JSON.stringify(hint ? { text, hint } : { text });
  return post("/api/py/food/scan/text", body, "application/json", signal);
}

async function post(
  url: string,
  body: Blob | string,
  contentType: string,
  signal?: AbortSignal,
  headers: Record<string, string> = {},
): Promise<ScanOutcome> {
  let response = await send(
    url,
    body,
    contentType,
    await accessToken(),
    signal,
    headers,
  );
  if (response instanceof Response && response.status === 401) {
    response = await send(
      url,
      body,
      contentType,
      await accessToken(true),
      signal,
      headers,
    );
  }
  if (!(response instanceof Response)) return response;

  const json: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const parsed = parseScanResponse(json);
    return parsed
      ? { ok: true, response: parsed }
      : failure("invalid_output", "Couldn't read the estimate. Try again.");
  }
  const error = parseScanError(json);
  return error
    ? failure(error.code, error.message)
    : failure(
        "server_error",
        "The scanner isn't available right now. Try again or enter it manually.",
      );
}

async function send(
  url: string,
  body: Blob | string,
  contentType: string,
  bearer: string | null,
  signal?: AbortSignal,
  headers: Record<string, string> = {},
): Promise<Response | ScanOutcome> {
  if (!bearer)
    return failure(
      "unauthorized",
      "Your session has expired. Reload the page.",
    );
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    return await fetch(url, {
      method: "POST",
      body,
      headers: {
        ...headers,
        Authorization: `Bearer ${bearer}`,
        "Content-Type": contentType,
      },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    return failure(
      "network",
      "Couldn't reach the scanner. Check your connection and try again.",
    );
  }
}
