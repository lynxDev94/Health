"use client";

import type { BarcodeDetector as DetectorClass } from "barcode-detector/ponyfill";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { inputClass } from "@/components/ui/field";

type Detector = InstanceType<typeof DetectorClass>;
type Status = "idle" | "starting" | "scanning" | "denied" | "unavailable";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"] as const;
const BARCODE = /^\d{8,14}$/;
const SCAN_INTERVAL_MS = 250;

/**
 * The native BarcodeDetector where the browser has one (Chrome on Android); otherwise the
 * zxing-wasm polyfill, loaded only now, with its wasm served from our own origin.
 */
async function createDetector(): Promise<Detector> {
  const native = (
    window as unknown as { BarcodeDetector?: typeof DetectorClass }
  ).BarcodeDetector;
  if (native) {
    const supported = await native.getSupportedFormats();
    if (FORMATS.every((format) => supported.includes(format)))
      return new native({ formats: [...FORMATS] });
  }
  const { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } =
    await import("barcode-detector/ponyfill");
  prepareZXingModule({
    // Start downloading the wasm now, not at the first scanned frame.
    fireImmediately: true,
    overrides: {
      locateFile: (file: string, prefix: string) =>
        file.endsWith(".wasm")
          ? `/zxing/zxing_reader-${ZXING_WASM_VERSION}.wasm`
          : prefix + file,
    },
  });
  return new BarcodeDetector({ formats: [...FORMATS] });
}

let detectorPromise: Promise<Detector> | null = null;

/** One detector per page load; started on mount so the wasm loads while the user reads. */
function getDetector(): Promise<Detector> {
  detectorPromise ??= createDetector().catch((error: unknown) => {
    detectorPromise = null;
    throw error;
  });
  return detectorPromise;
}

export function BarcodeScanner({ date, meal }: { date: string; meal: string }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [digits, setDigits] = useState("");
  const [digitsError, setDigitsError] = useState<string | null>(null);

  const stop = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    getDetector().catch(() => {
      // Retried when the camera starts; typing the digits always works.
    });
    return stop;
  }, []);

  const open = (code: string) => {
    stop();
    router.push(`/food/new/confirm?barcode=${code}&date=${date}&meal=${meal}`);
  };

  const start = async () => {
    setStatus("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return stop();
      video.srcObject = stream;
      await video.play();
      const detector = await getDetector();
      setStatus("scanning");

      const scan = async () => {
        if (!streamRef.current) return;
        try {
          const found = await detector.detect(video);
          const code = found
            .map((b) => b.rawValue)
            .find((value) => BARCODE.test(value));
          if (code) return open(code);
        } catch {
          // A frame that can't be read yet; try the next one.
        }
        timerRef.current = window.setTimeout(scan, SCAN_INTERVAL_MS);
      };
      void scan();
    } catch (error) {
      stop();
      setStatus(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "denied"
          : "unavailable",
      );
    }
  };

  const submitDigits = (event: React.FormEvent) => {
    event.preventDefault();
    const code = digits.replace(/\s/g, "");
    if (!BARCODE.test(code)) {
      setDigitsError("Enter the 8 to 14 digits under the barcode.");
      return;
    }
    open(code);
  };

  const scanning = status === "scanning" || status === "starting";

  return (
    <div className="flex flex-col gap-4">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] bg-surface">
        <video
          ref={videoRef}
          playsInline
          muted
          aria-label="Camera preview"
          className={scanning ? "size-full object-cover" : "hidden"}
        />
        {scanning ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-primary"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm text-foreground-soft">
              {status === "denied"
                ? "Camera access is blocked. Allow it in the browser settings, or type the digits below."
                : status === "unavailable"
                  ? "The camera couldn't start on this device. Type the digits below."
                  : "Point the camera at the barcode. It reads it by itself."}
            </p>
            <button
              type="button"
              onClick={start}
              className="h-12 rounded-button bg-primary px-6 font-semibold text-primary-foreground"
            >
              {status === "idle" ? "Start camera" : "Try again"}
            </button>
          </div>
        )}
        <p aria-live="polite" className="sr-only">
          {status === "scanning" ? "Scanning for a barcode." : ""}
        </p>
      </div>

      <form
        onSubmit={submitDigits}
        className="flex flex-col gap-1.5"
        noValidate
      >
        <label
          htmlFor="barcode-digits"
          className="text-xs font-semibold tracking-[0.08em] text-muted-foreground"
        >
          OR TYPE THE DIGITS
        </label>
        <div className="flex gap-2">
          <input
            id="barcode-digits"
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 4770175046139"
            value={digits}
            onChange={(event) => {
              setDigits(event.target.value);
              setDigitsError(null);
            }}
            aria-invalid={digitsError ? true : undefined}
            className={`${inputClass} min-w-0 flex-1`}
          />
          <button
            type="submit"
            className="h-12.5 rounded-[14px] bg-inverse px-4 text-sm font-bold text-inverse-foreground"
          >
            Look up
          </button>
        </div>
        {digitsError ? (
          <p className="text-xs text-destructive">{digitsError}</p>
        ) : null}
      </form>
    </div>
  );
}
