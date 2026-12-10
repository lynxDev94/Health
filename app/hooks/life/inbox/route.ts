import { NextResponse } from "next/server";

import {
  CAPTURE_BODY_MAX_BYTES,
  captureStatus,
  parseCaptureRequest,
} from "@/lib/life/capture-request";
import { captureWithToken } from "@/lib/life/capture-rpc";

// The iPhone Shortcut's way in: POST a title (and optional notes) with a personal
// capture token as "Authorization: Bearer …". Outside /api (see CLAUDE.md) and outside
// the proxy (no session here). Never log the Authorization header or the body: this
// handler logs nothing at all, and errors carry no request data.

const NO_STORE = { "Cache-Control": "no-store" };

function answer(status: number, body: { ok: boolean; error?: string }) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > CAPTURE_BODY_MAX_BYTES)
    return answer(413, { ok: false, error: "Too large" });
  const body = await readCapped(request, CAPTURE_BODY_MAX_BYTES);
  if (body === null) return answer(413, { ok: false, error: "Too large" });

  const parsed = parseCaptureRequest({
    authorization: request.headers.get("authorization"),
    contentType: request.headers.get("content-type"),
    body,
  });
  if (!parsed.ok)
    return answer(
      parsed.status,
      parsed.status === 401
        ? { ok: false, error: "Unauthorized" }
        : { ok: false, error: "Bad request" },
    );

  const { status, body: result } = captureStatus(
    await captureWithToken(parsed.request),
  );
  return answer(status, result);
}

/** The body as text, or null once it passes `max` bytes (a missing length can lie). */
async function readCapped(
  request: Request,
  max: number,
): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(all);
}
