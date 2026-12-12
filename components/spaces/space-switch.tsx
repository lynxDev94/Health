"use client";

import Link from "next/link";
import {
  type ComponentType,
  type FocusEvent,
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
import { CalendarDays, Wallet } from "lucide-react";

import { SPACES, type SpaceId } from "@/lib/spaces/spaces";
import { loadSpaceSummaries } from "@/lib/spaces/summary-actions";
import { cn } from "@/lib/utils";

import { writeSpaceCookie } from "./remember-space";
import { useEnabledSpaces } from "./spaces-context";

const SPACE_ICONS: Record<SpaceId, ComponentType<{ size?: number }>> = {
  health: HeartIcon,
  life: CheckSquareIcon,
  money: Wallet,
  plan: CalendarDays,
};

type Summaries = Record<SpaceId, string | null>;

/**
 * The space title ("HEALTH ▾"): a disclosure that shows the spaces as links. A list of
 * links (not an ARIA menu), so Tab, links and screen readers work as everywhere else.
 */
export function SpaceSwitch({ current }: { current: SpaceId }) {
  const [open, setOpen] = useState(false);
  // Loaded when the menu is first touched, so pages never pay for them.
  const [summaries, setSummaries] = useState<Summaries | null>(null);
  const loading = useRef(false);
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const label = SPACES.find((space) => space.id === current)?.label ?? "";
  const enabled = useEnabledSpaces();

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function loadSummaries() {
    if (summaries || loading.current) return;
    loading.current = true;
    loadSpaceSummaries()
      .then(setSummaries)
      .catch(() => undefined)
      .finally(() => {
        loading.current = false;
      });
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    // Tabbing out of the list closes it (the page behind is covered).
    if (open && !root.current?.contains(event.relatedTarget)) setOpen(false);
  }

  return (
    <div ref={root} className="relative" onBlur={onBlur}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Switch space, current: ${label}`}
        onPointerDown={loadSummaries}
        onClick={() => {
          loadSummaries();
          setOpen((value) => !value);
        }}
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
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close the space list"
          onClick={close}
          className="fixed inset-0 z-30 cursor-default bg-black/70"
        />
      ) : null}
      <div
        id={listId}
        hidden={!open}
        className="absolute top-full left-0 z-40 mt-2.5 w-[min(350px,calc(100vw-2.5rem))]"
      >
        <ul
          aria-label="Spaces"
          className="flex flex-col gap-1 rounded-[20px] border border-track bg-muted p-2"
        >
          {SPACES.filter((space) => enabled.includes(space.id)).map((space) => (
            <SpaceLink
              key={space.id}
              id={space.id}
              href={space.root}
              label={space.label}
              summary={summaries?.[space.id] ?? null}
              summaryLoading={summaries === null}
              active={space.id === current}
              onSelect={() => setOpen(false)}
            />
          ))}
        </ul>
        <p className="mx-1 mt-3 text-[13px] text-muted-foreground">
          Tap the title to switch. Pick your spaces in Settings.
        </p>
      </div>
    </div>
  );
}

function SpaceLink({
  id,
  href,
  label,
  summary,
  summaryLoading,
  active,
  onSelect,
}: {
  id: SpaceId;
  href: string;
  label: string;
  /** "5 in focus · 4 in inbox" */
  summary: string | null;
  summaryLoading: boolean;
  active: boolean;
  onSelect: () => void;
}) {
  const Icon = SPACE_ICONS[id];
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        onClick={() => {
          // Before navigating: a full page load of "/" must already see the new space.
          writeSpaceCookie(id);
          onSelect();
        }}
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
          {summary ? (
            <span className="block truncate text-[13px] text-muted-foreground">
              {summary}
            </span>
          ) : summaryLoading ? (
            <span
              aria-hidden="true"
              className="mt-1 block h-3.5 w-36 rounded-cell bg-track"
            />
          ) : null}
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
    </li>
  );
}
