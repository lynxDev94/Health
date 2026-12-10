"use client";

import { Images, LoaderCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { CameraIcon } from "@/components/icons";
import { inputClass } from "@/components/ui/field";
import type { MealType } from "@/lib/food/constants";
import {
  HINT_MAX,
  scanImage,
  scanText,
  type ScanOutcome,
  warmUpScanner,
} from "@/lib/food/scan/client";
import {
  clearScanDraft,
  readScanDraft,
  saveScanDraft,
  scanDraftSnapshot,
  type ScanDraft,
} from "@/lib/food/scan/draft";
import { takeScanText } from "@/lib/food/scan/handoff";
import { resizeToJpeg } from "@/lib/food/scan/resize";
import {
  type ScanKind,
  type ScanResponse,
  toDraftItems,
} from "@/lib/food/scan/schema";

import type { FormItem } from "./item-form";
import { MealEditor } from "./meal-editor";

type ScanFlowProps = {
  /** the signed-in user: the draft is kept for them only */
  userId: string;
  kind: ScanKind;
  date: string;
  mealType: MealType;
  kcalLeft: number | null;
  proteinLeft: number | null;
  /** "Resume last scan" on Add food: open the stored draft instead of a new scan */
  resume?: boolean;
};

/** A scan result on screen: from the scan just made, or a resumed draft (no photo then). */
type Result = Pick<ScanDraft, "scanId" | "note" | "items"> & {
  resumed: boolean;
};

type Step =
  | { step: "capture" }
  | { step: "sending" }
  | {
      step: "error";
      message: string;
      /** resends the same photo or text; null when retrying can't help */
      retry: ScanRequest | null;
    }
  | { step: "done"; result: Result };

type ScanRequest = (signal: AbortSignal) => Promise<ScanOutcome>;

const TEXT_MAX = 500;

const NOTES: Record<ScanKind, string> = {
  photo:
    "Estimate from the photo. Fix the grams if a portion looks off, the numbers update.",
  label:
    "Read from the label, per 100 g. Set the grams you ate; the numbers update.",
  text: "Estimate from your description. Fix the grams if a portion looks off, the numbers update.",
};

// Retrying these can't help: the user needs to change the input or wait.
const FINAL_CODES = new Set(["daily_limit", "ai_billing", "not_allowed"]);

function resultOf(response: ScanResponse): Result {
  return {
    scanId: response.scan_id,
    note: response.note,
    items: toDraftItems(response),
    resumed: false,
  };
}

/**
 * Photo, label or text → AI estimate → the usual confirm editor. The photo lives only in
 * memory (a Blob and an object URL for the preview) and is released when the screen closes.
 * The result and its edits are kept as a draft (items only) for "Resume last scan".
 */
export function ScanFlow(props: ScanFlowProps) {
  const [state, setState] = useState<Step>({ step: "capture" });
  const [preview, setPreview] = usePreviewUrl();
  const [text, setText] = useState("");
  const inFlight = useRef<AbortController | null>(null);
  const photo = useRef<Blob | null>(null);
  const router = useRouter();

  // Wake the Python function and fetch the token while the user takes the photo.
  // Leaving the screen (Next keeps it mounted but hidden for Back) abandons a running scan
  // and starts over next time: a result is resumed from Add food, never by itself.
  useEffect(() => {
    warmUpScanner();
    return () => {
      inFlight.current?.abort();
      photo.current = null;
      setPreview(null);
      setState({ step: "capture" });
    };
  }, [setPreview]);

  // "Resume last scan": the stored draft, each time the screen is shown.
  const { resume, userId } = props;
  useEffect(() => {
    if (!resume) return;
    const draft = readScanDraft(scanDraftSnapshot(), userId);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is read after mount
    setState(
      draft
        ? {
            step: "done",
            result: {
              scanId: draft.scanId,
              note: draft.note,
              items: draft.items,
              resumed: true,
            },
          }
        : {
            step: "error",
            message:
              "That scan is gone (discarded, logged or over 12 hours old).",
            retry: null,
          },
    );
  }, [resume, userId]);

  const send = async (request: ScanRequest) => {
    setState({ step: "sending" });
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    const result = await request(controller.signal);
    if (controller.signal.aborted) return;
    setState(
      result.ok
        ? { step: "done", result: resultOf(result.response) }
        : {
            step: "error",
            message: result.message,
            retry: FINAL_CODES.has(result.code) ? null : request,
          },
    );
  };

  const onPhoto = async (file: File) => {
    // Show progress right away: decoding and re-encoding a big photo takes a moment on a phone.
    setState({ step: "sending" });
    let image: Blob;
    try {
      image = await resizeToJpeg(file);
    } catch {
      setState({
        step: "error",
        message: "Couldn't open that photo. Try another one.",
        retry: null,
      });
      return;
    }
    setPreview(image);
    photo.current = image;
    const kind = props.kind === "label" ? "label" : "photo";
    await send((signal) => scanImage(image, kind, signal));
  };

  const onText = (value: string) => {
    const trimmed = value.trim();
    if (trimmed) void send((signal) => scanText(trimmed, signal));
  };

  // Text typed on Add food starts the estimate straight away.
  const handedOff = useRef(false);
  useEffect(() => {
    if (props.kind !== "text" || handedOff.current) return;
    handedOff.current = true;
    const value = takeScanText();
    if (!value) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of sessionStorage on mount
    setText(value);
    onText(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on mount
  }, []);

  if (state.step === "done")
    return (
      <ScanResult
        {...props}
        result={state.result}
        preview={preview}
        getPhoto={() => photo.current}
        text={text}
        onResult={(result) => setState({ step: "done", result })}
        onDiscard={() => {
          clearScanDraft();
          router.push(`/food/new?date=${props.date}&meal=${props.mealType}`);
        }}
      />
    );

  const manualHref = `/food/new/confirm?source=manual&date=${props.date}&meal=${props.mealType}`;
  const busy = state.step === "sending";

  return (
    <div className="flex flex-col gap-3.5">
      {preview ? <PhotoPreview src={preview} /> : null}

      {props.kind === "text" ? (
        <TextCapture
          text={text}
          onChange={setText}
          onSubmit={() => onText(text)}
          busy={busy}
        />
      ) : (
        <PhotoCapture kind={props.kind} onPhoto={onPhoto} busy={busy} />
      )}

      <ScanStatus
        state={state}
        manualHref={manualHref}
        onRetry={(retry) => void send(retry)}
      />
    </div>
  );
}

/** Item names and grams as text, for a hint on a resumed draft (the photo is gone). */
export function itemsAsText(
  items: readonly Pick<FormItem, "name" | "grams">[],
) {
  const all = items.map((item) => `${item.name}, ${Math.round(item.grams)} g`);
  let text = "";
  for (const line of all) {
    const next = text ? `${text}; ${line}` : line;
    if (next.length > 500) break;
    text = next;
  }
  return text;
}

/**
 * The result: Discard, the confirm editor (each item can be renamed and re-estimated),
 * and "Fix with a hint" for the whole scan. Every change is kept as the draft.
 */
function ScanResult({
  result,
  preview,
  getPhoto,
  text,
  onResult,
  onDiscard,
  ...props
}: ScanFlowProps & {
  result: Result;
  preview: string | null;
  /** the photo while it's still in memory (this visit) */
  getPhoto: () => Blob | null;
  text: string;
  onResult: (result: Result) => void;
  onDiscard: () => void;
}) {
  const latest = useRef(result.items);
  // Each hint result starts the editor over, even if it came back under the same scan id.
  const [round, setRound] = useState(0);
  const { kind, date, userId } = props;
  const keepDraft = useCallback(
    (items: FormItem[], mealType: MealType) => {
      latest.current = items;
      if (items.length === 0) {
        clearScanDraft();
        return;
      }
      saveScanDraft({
        userId,
        kind,
        date,
        mealType,
        scanId: result.scanId,
        note: result.note,
        items,
      });
    },
    [userId, kind, date, result.scanId, result.note],
  );

  // A new photo or label scan with the hint while the photo is still here; otherwise the
  // text scan, with the typed text or (resumed) the current items.
  const reEstimate = (hint: string, signal: AbortSignal) => {
    const photo = getPhoto();
    if (photo && kind !== "text") return scanImage(photo, kind, signal, hint);
    const source =
      kind === "text" && text.trim() && !result.resumed
        ? text.trim()
        : itemsAsText(latest.current);
    return scanText(source, signal, hint);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-3">
        {preview ? <PhotoPreview src={preview} /> : null}
        <button
          type="button"
          onClick={onDiscard}
          className="ml-auto flex h-11 items-center gap-1.5 rounded-full border border-track px-4 text-sm font-semibold"
        >
          <Trash2 size={16} aria-hidden="true" />
          Discard
        </button>
      </div>
      <HintFix
        resumedPhoto={result.resumed && kind !== "text"}
        retakeHref={`/food/new/scan?kind=${kind}&date=${props.date}&meal=${props.mealType}`}
        run={reEstimate}
        // A resumed draft still has no photo after a hint: keep saying so.
        onResult={(response) => {
          setRound((current) => current + 1);
          onResult({ ...resultOf(response), resumed: result.resumed });
        }}
      />
      <MealEditor
        // A new estimate (hint) starts the editor over with its items.
        key={`${result.scanId}-${round}`}
        date={props.date}
        mealType={props.mealType}
        source={kind}
        items={result.items}
        startEditing={false}
        note={[NOTES[kind], result.note].filter(Boolean).join(" ")}
        savedName={null}
        foodScanId={result.scanId}
        kcalLeft={props.kcalLeft}
        proteinLeft={props.proteinLeft}
        allowRename
        onChange={keepDraft}
        onSubmit={clearScanDraft}
      />
    </div>
  );
}

/** "Fix with a hint": the whole scan again, with the user's correction. Counts as a scan. */
function HintFix({
  resumedPhoto,
  retakeHref,
  run,
  onResult,
}: {
  resumedPhoto: boolean;
  retakeHref: string;
  run: (hint: string, signal: AbortSignal) => Promise<ScanOutcome>;
  onResult: (response: ScanResponse) => void;
}) {
  const id = useId();
  const [hint, setHint] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const submit = async () => {
    const value = hint.trim();
    if (!value || pending) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setPending(true);
    setError(null);
    const outcome = await run(value, current.signal);
    if (current.signal.aborted) return;
    setPending(false);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    setHint("");
    onResult(outcome.response);
  };

  return (
    <form
      className="flex flex-col gap-1.5 rounded-xl bg-surface p-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`${id}-hint`}
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          FIX WITH A HINT
        </label>
        {resumedPhoto ? (
          <Link
            href={retakeHref}
            className="inline-flex min-h-11 items-center text-xs font-semibold text-primary-text"
          >
            Retake photo
          </Link>
        ) : null}
      </div>
      <div className="flex gap-2">
        <input
          id={`${id}-hint`}
          value={hint}
          maxLength={HINT_MAX}
          placeholder="e.g. it's chicken, about 200 g"
          autoComplete="off"
          disabled={pending}
          onChange={(event) => {
            setError(null);
            setHint(event.target.value);
          }}
          className={`${inputClass} min-w-0 flex-1`}
        />
        <button
          type="submit"
          disabled={pending || !hint.trim()}
          className="h-12 shrink-0 rounded-xl bg-inverse px-4 text-sm font-bold text-inverse-foreground disabled:opacity-50"
        >
          Re-estimate
        </button>
      </div>
      <p aria-live="polite" className="min-h-4 text-xs">
        {pending ? (
          <span className="flex items-center gap-1.5 text-foreground-soft">
            <LoaderCircle
              size={14}
              aria-hidden="true"
              className="animate-spin"
            />
            Estimating again…
          </span>
        ) : error ? (
          <span role="alert" className="text-destructive">
            {error}
          </span>
        ) : resumedPhoto ? (
          <span className="text-muted-foreground">
            The photo isn&apos;t kept, so this re-estimates from the items
            listed.
          </span>
        ) : null}
      </p>
    </form>
  );
}

function ScanStatus({
  state,
  manualHref,
  onRetry,
}: {
  state: Step;
  manualHref: string;
  onRetry: (retry: ScanRequest) => void;
}) {
  return (
    <div aria-live="polite" className="min-h-6">
      {state.step === "sending" ? (
        <p className="flex items-center gap-2 text-sm text-foreground-soft">
          <LoaderCircle size={18} aria-hidden="true" className="animate-spin" />
          Estimating…
        </p>
      ) : state.step === "error" ? (
        <div className="flex flex-col gap-2.5">
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
          <div className="flex gap-2">
            {state.retry ? (
              <button
                type="button"
                onClick={() => state.retry && onRetry(state.retry)}
                className="h-11 flex-1 rounded-xl bg-inverse text-sm font-bold text-inverse-foreground"
              >
                Try again
              </button>
            ) : null}
            <Link
              href={manualHref}
              className="flex h-11 flex-1 items-center justify-center rounded-xl border border-track text-sm font-semibold"
            >
              Enter it manually
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** An object URL for the in-memory photo, revoked when replaced or on unmount. */
function usePreviewUrl() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const set = useCallback(
    (image: Blob | null) => setUrl(image ? URL.createObjectURL(image) : null),
    [],
  );
  return [url, set] as const;
}

function PhotoPreview({ src }: { src: string }) {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, never uploaded */}
      <img
        src={src}
        alt="Your photo"
        className="size-16 rounded-xl object-cover"
      />
      <span className="text-sm text-muted-foreground">Your photo</span>
    </div>
  );
}

function PhotoCapture({
  kind,
  onPhoto,
  busy,
}: {
  kind: "photo" | "label";
  onPhoto: (file: File) => void;
  busy: boolean;
}) {
  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onPhoto(file);
  };
  const buttonClass =
    "relative flex h-14 items-center justify-center gap-2.5 rounded-[18px] text-[15px] font-bold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60 has-[:disabled]:opacity-50";

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-sm text-foreground-soft">
        {kind === "label"
          ? "Photograph the nutrition table so the per-100 g column is sharp and readable."
          : "Photograph the whole plate from above, in good light."}
      </p>
      <label className={`${buttonClass} bg-primary text-primary-foreground`}>
        <CameraIcon size={22} />
        Take photo
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          onChange={pick}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <label
        className={`${buttonClass} border border-track bg-surface text-foreground`}
      >
        <Images size={20} aria-hidden="true" />
        Choose from library
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={pick}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

function TextCapture({
  text,
  onChange,
  onSubmit,
  busy,
}: {
  text: string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  busy: boolean;
}) {
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label
        htmlFor="scan-text"
        className="text-xs font-semibold tracking-[0.08em] text-muted-foreground"
      >
        WHAT DID YOU EAT?
      </label>
      <textarea
        id="scan-text"
        value={text}
        maxLength={TEXT_MAX}
        rows={3}
        placeholder="2 eggs, rye bread, coffee with milk"
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} h-auto py-3`}
      />
      <button
        type="submit"
        disabled={busy || !text.trim()}
        className="h-12 rounded-[14px] bg-primary text-[15px] font-bold text-primary-foreground disabled:opacity-50"
      >
        Estimate
      </button>
    </form>
  );
}
