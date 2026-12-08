"use client";

import { Images, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { CameraIcon } from "@/components/icons";
import { inputClass } from "@/components/ui/field";
import type { MealType } from "@/lib/food/constants";
import {
  scanImage,
  scanText,
  type ScanOutcome,
  warmUpScanner,
} from "@/lib/food/scan/client";
import { takeScanText } from "@/lib/food/scan/handoff";
import { resizeToJpeg } from "@/lib/food/scan/resize";
import {
  type ScanKind,
  type ScanResponse,
  toDraftItems,
} from "@/lib/food/scan/schema";

import { MealEditor } from "./meal-editor";

type ScanFlowProps = {
  kind: ScanKind;
  date: string;
  mealType: MealType;
  kcalLeft: number | null;
  proteinLeft: number | null;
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
  | { step: "done"; response: ScanResponse };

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

/**
 * Photo, label or text → AI estimate → the usual confirm editor. The photo lives only in
 * memory (a Blob and an object URL for the preview) and is released when the screen closes.
 */
export function ScanFlow(props: ScanFlowProps) {
  const [state, setState] = useState<Step>({ step: "capture" });
  const [preview, setPreview] = usePreviewUrl();
  const [text, setText] = useState("");
  const inFlight = useRef<AbortController | null>(null);

  // Wake the Python function and fetch the token while the user takes the photo;
  // abandon a running scan if the user leaves the screen.
  useEffect(() => {
    warmUpScanner();
    return () => inFlight.current?.abort();
  }, []);

  const send = async (request: ScanRequest) => {
    setState({ step: "sending" });
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    const result = await request(controller.signal);
    if (controller.signal.aborted) return;
    setState(
      result.ok
        ? { step: "done", response: result.response }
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
      <>
        {preview ? <PhotoPreview src={preview} /> : null}
        <MealEditor
          date={props.date}
          mealType={props.mealType}
          source={props.kind}
          items={toDraftItems(state.response)}
          startEditing={false}
          note={[NOTES[props.kind], state.response.note]
            .filter(Boolean)
            .join(" ")}
          savedName={null}
          foodScanId={state.response.scan_id}
          kcalLeft={props.kcalLeft}
          proteinLeft={props.proteinLeft}
        />
      </>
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
  return [url, (image: Blob) => setUrl(URL.createObjectURL(image))] as const;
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
