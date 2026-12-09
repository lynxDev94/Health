"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
};

/** Bottom sheet on the native <dialog>: focus trap, Escape and inert background for free. */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    // Leaving the page (unmounted, or hidden but kept for Back) must not leave a modal open.
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      // A close queued before a reopen (StrictMode runs the effect twice) arrives late: ignore it.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === ref.current) onClose();
      }}
      // Phones: a bottom sheet. md up: a centred modal.
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-md rounded-t-[26px] bg-surface p-0 text-foreground backdrop:bg-black/55 md:my-auto md:max-h-[85dvh] md:max-w-lg md:rounded-[26px]"
    >
      <div className="flex flex-col gap-3.5 px-5 pt-2.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-6 md:pt-6 md:pb-6">
        <span
          aria-hidden="true"
          className="h-1.25 w-10 self-center rounded-full bg-track md:hidden"
        />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[30px] leading-tight font-extrabold break-words uppercase">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 text-[13px] text-muted-foreground">
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
          >
            <X size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
        {open ? children : null}
      </div>
    </dialog>
  );
}
