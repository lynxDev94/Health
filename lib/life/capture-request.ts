import { z } from "zod";

import type { CaptureOutcome } from "./capture-rpc";
import { TASK_NOTES_MAX, TASK_TITLE_MAX } from "./constants";

/** Whole request body; anything bigger is refused before it is parsed. */
export const CAPTURE_BODY_MAX_BYTES = 6 * 1024;
const TITLE_MAX_BYTES = 1024;
const NOTES_MAX_BYTES = 4 * 1024;

const bytes = (text: string) => new TextEncoder().encode(text).length;

const captureBodySchema = z.object({
  // One line, like every other title (Siri dictation can carry line breaks).
  title: z
    .string()
    .transform((title) => title.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(1)
        .max(TASK_TITLE_MAX)
        .refine((title) => bytes(title) <= TITLE_MAX_BYTES),
    ),
  notes: z
    .string()
    .trim()
    .max(TASK_NOTES_MAX)
    .refine((notes) => bytes(notes) <= NOTES_MAX_BYTES)
    .nullish()
    .transform((notes) => (notes ? notes : null)),
});

export type CaptureRequest = {
  token: string;
  title: string;
  notes: string | null;
};

/** A capture request, or the status to answer with (401 without a usable token). */
export function parseCaptureRequest(input: {
  authorization: string | null;
  contentType: string | null;
  body: string;
}): { ok: true; request: CaptureRequest } | { ok: false; status: 400 | 401 } {
  const match = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(
    input.authorization?.trim() ?? "",
  );
  if (!match?.[1]) return { ok: false, status: 401 };

  const parsed = captureBodySchema.safeParse(
    readBody(input.contentType, input.body),
  );
  if (!parsed.success) return { ok: false, status: 400 };
  return { ok: true, request: { token: match[1], ...parsed.data } };
}

/** JSON `{ "title", "notes"? }`, or plain text (the whole body is the title). */
function readBody(contentType: string | null, body: string): unknown {
  if (contentType?.toLowerCase().startsWith("application/json")) {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  return { title: body };
}

/**
 * The answer for each outcome: generic on purpose. 401 doesn't say whether the token is
 * unknown, revoked or its owner no longer allowed.
 */
export function captureStatus(outcome: CaptureOutcome): {
  status: number;
  body: { ok: boolean; error?: string };
} {
  switch (outcome) {
    case "ok":
      return { status: 201, body: { ok: true } };
    case "unauthorized":
      return { status: 401, body: { ok: false, error: "Unauthorized" } };
    case "rate_limited":
      return { status: 429, body: { ok: false, error: "Too many requests" } };
    case "invalid":
      return { status: 400, body: { ok: false, error: "Bad request" } };
    case "error":
      return { status: 500, body: { ok: false, error: "Try again later" } };
  }
}
