"use client";

import { Check, Copy } from "lucide-react";
import { useId, useState, useTransition } from "react";

import {
  createCaptureToken,
  revokeCaptureToken,
} from "@/app/(app)/settings/capture/actions";
import { inputClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** Make a token: name it, then copy it once (it is never shown again). */
export function CreateCaptureToken() {
  const id = useId();
  const [name, setName] = useState("iPhone");
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setCopied(false);
    startTransition(async () => {
      const result = await createCaptureToken(name);
      if (result.ok) setToken(result.token);
      else setError(result.error);
    });
  }

  async function copy() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
    } catch {
      setError("Couldn't copy. Select the token and copy it by hand.");
    }
  }

  if (token)
    return (
      <div className="flex flex-col gap-2 rounded-[18px] bg-surface p-4">
        <label
          htmlFor={`${id}-token`}
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          YOUR NEW TOKEN
        </label>
        <div className="flex gap-2">
          <input
            id={`${id}-token`}
            readOnly
            value={token}
            onFocus={(event) => event.currentTarget.select()}
            className={cn(inputClass, "font-mono text-sm")}
          />
          <button
            type="button"
            onClick={copy}
            aria-label="Copy token"
            className="flex size-12.5 shrink-0 items-center justify-center rounded-[14px] bg-primary text-primary-foreground"
          >
            {copied ? (
              <Check size={20} aria-hidden="true" />
            ) : (
              <Copy size={20} aria-hidden="true" />
            )}
          </button>
        </div>
        <p role="status" className="text-[13px] text-muted-foreground">
          {copied
            ? "Copied. Paste it into the Shortcut now."
            : "Shown only once. Copy it into the Shortcut now; if you lose it, make a new one."}
        </p>
        {error ? (
          <p role="alert" className="text-[13px] text-destructive">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => setToken(null)}
          className="h-11 self-start text-sm font-semibold text-muted-foreground"
        >
          Done
        </button>
      </div>
    );

  return (
    <form onSubmit={create} className="flex flex-col gap-2">
      <label
        htmlFor={`${id}-name`}
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
      >
        DEVICE NAME
      </label>
      <div className="flex gap-2">
        <input
          id={`${id}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
          autoComplete="off"
          className={inputClass}
        />
        <button
          type="submit"
          disabled={pending}
          className="h-12.5 shrink-0 rounded-[14px] bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-60"
        >
          Make token
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-[13px] text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Revoke after a second tap. */
export function RevokeCaptureToken({
  tokenId,
  name,
}: {
  tokenId: string;
  name: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function revoke() {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await revokeCaptureToken(tokenId);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="flex items-center gap-2">
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
      {confirming ? (
        <>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="h-11 px-2 text-sm text-muted-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={revoke}
            disabled={pending}
            // The first button is gone: keep focus here, under a name that says what's next.
            autoFocus
            aria-label={`Confirm revoke ${name}`}
            className="h-11 px-2 text-sm font-semibold text-destructive disabled:opacity-60"
          >
            Revoke {name}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`Revoke ${name}`}
          className="h-11 px-2 text-sm font-semibold text-muted-foreground"
        >
          Revoke
        </button>
      )}
    </div>
  );
}
