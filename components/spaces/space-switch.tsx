"use client";

import Link from "next/link";
import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import {
  CheckSquareIcon,
  ChevronDownIcon,
  HeartIcon,
} from "@/components/icons";
import { SPACES, type SpaceId } from "@/lib/spaces/spaces";
import { cn } from "@/lib/utils";

const SPACE_ICONS: Record<SpaceId, ComponentType<{ size?: number }>> = {
  health: HeartIcon,
  life: CheckSquareIcon,
};

type SpaceSwitchProps = {
  current: SpaceId;
  /** one line per space ("1,139 kcal left · gym today"), streamed in */
  summaries: Record<SpaceId, ReactNode>;
};

/** The space title ("HEALTH ▾"): tap it for a menu of spaces. */
export function SpaceSwitch({ current, summaries }: SpaceSwitchProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const label = SPACES.find((space) => space.id === current)?.label ?? "";

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("[aria-checked='true']")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-haspopup="menu"
        aria-label={`Switch space, current: ${label}`}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "relative flex h-11 items-center gap-1.5 pr-3 font-display text-[30px] font-extrabold tracking-[0.02em] uppercase",
          open && "z-40",
        )}
      >
        {label}
        <ChevronDownIcon
          size={22}
          strokeWidth={2.6}
          className={cn("transition-transform", open && "rotate-180")}
        />
      </button>
      {open ? (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close the space menu"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 cursor-default bg-black/70"
          />
          <div className="absolute top-full left-0 z-40 mt-2.5 w-[min(350px,calc(100vw-2.5rem))]">
            <div
              ref={menu}
              id={menuId}
              role="menu"
              aria-label="Spaces"
              className="flex flex-col gap-1 rounded-[20px] border border-track bg-muted p-2"
            >
              {SPACES.map((space) => (
                <SpaceItem
                  key={space.id}
                  href={space.root}
                  label={space.label}
                  Icon={SPACE_ICONS[space.id]}
                  summary={summaries[space.id]}
                  active={space.id === current}
                  onSelect={() => setOpen(false)}
                />
              ))}
            </div>
            <p className="mx-1 mt-3 text-[13px] text-muted-foreground">
              Tap the title to switch. The app reopens where you left off.
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}

function SpaceItem({
  href,
  label,
  Icon,
  summary,
  active,
  onSelect,
}: {
  href: string;
  label: string;
  Icon: ComponentType<{ size?: number }>;
  summary: ReactNode;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <Link
      href={href}
      role="menuitemradio"
      aria-checked={active}
      onClick={onSelect}
      className={cn(
        "flex min-h-18 items-center gap-3.5 rounded-[14px] px-3.5 text-left",
        active && "bg-border",
      )}
    >
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-xl",
          active
            ? "bg-primary text-primary-foreground"
            : "bg-inverse text-inverse-foreground",
        )}
      >
        <Icon size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-bold">{label}</span>
        <span className="block truncate text-[13px] text-muted-foreground">
          {summary}
        </span>
      </span>
      {active ? (
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0 text-primary-text"
        >
          <path d="M5 12l5 5 9-10" />
        </svg>
      ) : null}
    </Link>
  );
}
