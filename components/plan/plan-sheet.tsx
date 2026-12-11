"use client";

import {
  type FormEvent,
  type ReactNode,
  useId,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import {
  createPlanItem,
  deletePlanItem,
  type PlanActionResult,
  restorePlanItem,
  setPlanDayState,
  updatePlanDay,
  updatePlanItem,
} from "@/app/(app)/plan/actions";
import { SwitchRow } from "@/components/money/switch-row";
import { showUndoToast } from "@/components/ui/undo-toast";
import { Sheet } from "@/components/workouts/sheet";
import { isoWeekday } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import { repeatLabel, weekdayLong, weekdayShort } from "@/lib/plan/format";
import {
  PLAN_NOTE_MAX,
  PLAN_TITLE_MAX,
  type PlanItemInput,
} from "@/lib/plan/schemas";
import {
  PLAN_COLOR_NAMES,
  PLAN_COLORS,
  type PlanColor,
  type PlanItem,
  type PlanRepeatKind,
} from "@/lib/rules/plan/types";
import { cn } from "@/lib/utils";
import { callAction } from "@/lib/workouts/call-action";

/** What opens the sheet: a new item (maybe at a date and hour), or one day of an item. */
export type PlanSheetRequest =
  | { mode: "new"; date?: IsoDate; hour?: number }
  | { mode: "edit"; item: PlanItem; day: IsoDate };

// One sheet for the app, opened from the nav's +, an empty hour or an item.
let request: PlanSheetRequest | null = null;
let openCount = 0;
const listeners = new Set<() => void>();

function setRequest(next: PlanSheetRequest | null) {
  request = next;
  if (next) openCount += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function openPlanSheet(next: PlanSheetRequest = { mode: "new" }) {
  setRequest(next);
}

/** Rendered once in the app layout while Plan is on. */
export function PlanSheetHost({ today }: { today: IsoDate }) {
  const current = useSyncExternalStore(
    subscribe,
    () => request,
    () => null,
  );
  const key = useSyncExternalStore(
    subscribe,
    () => openCount,
    () => 0,
  );
  const close = () => setRequest(null);
  return (
    <Sheet
      open={current !== null}
      onClose={close}
      title={current?.mode === "edit" ? "Edit" : "New"}
    >
      {current ? (
        <PlanForm key={key} request={current} today={today} onDone={close} />
      ) : null}
    </Sheet>
  );
}

type FormState = {
  title: string;
  note: string;
  date: IsoDate;
  allDay: boolean;
  startTime: string;
  endTime: string;
  repeatKind: PlanRepeatKind;
  weekdays: number[];
  repeatUntil: string;
  color: PlanColor;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** A new item starts at the hour tapped, else the next whole hour (09:00 at night). */
function startHour(hour: number | undefined): number {
  if (hour !== undefined) return Math.min(Math.max(hour, 0), 22);
  const next = new Date().getHours() + 1;
  return next > 22 ? 9 : next;
}

function initialState(request: PlanSheetRequest, today: IsoDate): FormState {
  if (request.mode === "edit") {
    const { item, day } = request;
    return {
      title: item.title,
      note: item.note ?? "",
      date: day,
      allDay: item.allDay,
      startTime: item.startTime ?? "09:00",
      endTime: item.endTime ?? "10:00",
      repeatKind: item.repeatKind,
      weekdays: item.repeatWeekdays ?? [isoWeekday(day)],
      repeatUntil: item.repeatUntil ?? "",
      color: item.color,
    };
  }
  const date = request.date ?? today;
  const hour = startHour(request.hour);
  return {
    title: "",
    note: "",
    date,
    allDay: false,
    startTime: `${pad(hour)}:00`,
    endTime: `${pad(hour + 1)}:00`,
    repeatKind: "none",
    weekdays: [isoWeekday(date)],
    repeatUntil: "",
    color: PLAN_COLORS[0],
  };
}

function toInput(state: FormState): PlanItemInput {
  return {
    title: state.title,
    note: state.note,
    color: state.color,
    date: state.date,
    allDay: state.allDay,
    startTime: state.allDay ? null : state.startTime,
    endTime: state.allDay ? null : state.endTime,
    repeatKind: state.repeatKind,
    repeatWeekdays: state.repeatKind === "weekly" ? state.weekdays : null,
    repeatUntil:
      state.repeatKind === "none" || state.repeatUntil === ""
        ? null
        : state.repeatUntil,
  };
}

/** Whether the repeat itself changed (then "Only this day" doesn't apply). */
function repeatChanged(item: PlanItem, state: FormState): boolean {
  if (item.repeatKind !== state.repeatKind) return true;
  if ((item.repeatUntil ?? "") !== state.repeatUntil) return true;
  return (
    item.repeatKind === "weekly" &&
    [...(item.repeatWeekdays ?? [])].sort().join() !==
      [...state.weekdays].sort().join()
  );
}

const REPEAT_CHOICES: PlanRepeatKind[] = ["none", "daily", "weekly", "monthly"];

/** Asking "Only this day / All days" before a save or a delete of a repeating item. */
type Pending = { kind: "save" | "delete" } | null;

function PlanForm({
  request,
  today,
  onDone,
}: {
  request: PlanSheetRequest;
  today: IsoDate;
  onDone: () => void;
}) {
  const ids = useId();
  const [state, setState] = useState(() => initialState(request, today));
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<Pending>(null);
  const [pending, startTransition] = useTransition();
  const edit = request.mode === "edit" ? request : null;
  const repeating = edit !== null && edit.item.repeatKind !== "none";

  const update = (change: Partial<FormState>) =>
    setState((current) => ({ ...current, ...change }));

  function run(action: () => Promise<PlanActionResult>, after?: () => void) {
    // Buttons stay focusable while saving (aria-disabled), so a second tap ends here.
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await callAction(action);
      if (!result.ok) {
        setError(result.error);
        setAsking(null);
        return;
      }
      onDone();
      after?.();
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.title.trim() === "") {
      setError("Give it a title.");
      return;
    }
    if (edit === null) {
      run(() => createPlanItem(toInput(state)));
      return;
    }
    if (repeating && !repeatChanged(edit.item, state)) {
      setAsking({ kind: "save" });
      return;
    }
    saveAllDays(edit);
  }

  function saveAllDays(target: { item: PlanItem; day: IsoDate }) {
    // Unless the date was changed, a repeating item keeps its first day.
    const date =
      target.item.repeatKind !== "none" && state.date === target.day
        ? target.item.date
        : state.date;
    run(() => updatePlanItem(target.item.id, { ...toInput(state), date }));
  }

  function saveOnlyThisDay(target: { item: PlanItem; day: IsoDate }) {
    run(() => updatePlanDay(target.item.id, target.day, toInput(state)));
  }

  function deleteAllDays(item: PlanItem) {
    run(
      () => deletePlanItem(item.id),
      () =>
        showUndoToast(`Deleted: ${item.title}`, () => restorePlanItem(item.id)),
    );
  }

  function deleteOnlyThisDay(target: { item: PlanItem; day: IsoDate }) {
    run(
      () => setPlanDayState(target.item.id, target.day, "skipped", true),
      () =>
        showUndoToast(`Deleted for this day: ${target.item.title}`, () =>
          setPlanDayState(target.item.id, target.day, "skipped", false),
        ),
    );
  }

  if (asking && edit) {
    const onlyThisDay =
      asking.kind === "save"
        ? () => saveOnlyThisDay(edit)
        : () => deleteOnlyThisDay(edit);
    const allDays =
      asking.kind === "save"
        ? () => saveAllDays(edit)
        : () => deleteAllDays(edit.item);
    return (
      <div
        className="flex flex-col gap-3"
        role="group"
        aria-labelledby={`${ids}-scope`}
      >
        <p id={`${ids}-scope`} className="text-[15px]">
          {asking.kind === "save" ? "Save the change for" : "Delete"}{" "}
          <span className="font-semibold">{edit.item.title}</span>
          {asking.kind === "save" ? "" : " on"}:
        </p>
        <button
          type="button"
          autoFocus
          onClick={onlyThisDay}
          aria-disabled={pending || undefined}
          className="h-13 rounded-button bg-inverse font-semibold text-inverse-foreground"
        >
          Only this day
        </button>
        <button
          type="button"
          onClick={allDays}
          aria-disabled={pending || undefined}
          className="h-13 rounded-button border border-track font-semibold"
        >
          All days
        </button>
        <button
          type="button"
          onClick={() => setAsking(null)}
          className="h-11 text-sm text-muted-foreground"
        >
          Cancel
        </button>
        <ErrorLine error={error} />
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1.5">
        <span className="sr-only">Title</span>
        <input
          autoFocus={edit === null}
          value={state.title}
          onChange={(event) => update({ title: event.target.value })}
          maxLength={PLAN_TITLE_MAX}
          placeholder="Title"
          autoComplete="off"
          enterKeyHint="done"
          className="h-13 rounded-button bg-muted px-4 text-lg font-semibold"
        />
      </label>

      <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
        <Field label="Date">
          <input
            type="date"
            required
            value={state.date}
            onChange={(event) => {
              const date = event.target.value;
              if (date) update({ date });
            }}
            className={INPUT_CLASS}
          />
        </Field>
        <Field label="From">
          <input
            type="time"
            step={300}
            disabled={state.allDay}
            value={state.allDay ? "" : state.startTime}
            onChange={(event) => {
              const startTime = event.target.value;
              if (!startTime) return;
              update(keepEndAfter(startTime, state.endTime));
            }}
            className={INPUT_CLASS}
          />
        </Field>
        <Field label="To">
          <input
            type="time"
            step={300}
            disabled={state.allDay}
            value={state.allDay ? "" : state.endTime}
            onChange={(event) => {
              if (event.target.value) update({ endTime: event.target.value });
            }}
            className={INPUT_CLASS}
          />
        </Field>
      </div>

      <SwitchRow
        label="All day"
        checked={state.allDay}
        onChange={(allDay) => update({ allDay })}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className={LEGEND_CLASS}>REPEAT</legend>
        <div className="flex flex-wrap gap-2">
          {REPEAT_CHOICES.map((kind) => (
            <ChoiceChip
              key={kind}
              name={`${ids}-repeat`}
              checked={state.repeatKind === kind}
              onChange={() => update({ repeatKind: kind })}
            >
              {kind === "weekly" && state.repeatKind === "weekly"
                ? repeatLabel("weekly", state.weekdays)
                : repeatLabel(kind, null)}
            </ChoiceChip>
          ))}
        </div>
        {state.repeatKind === "weekly" ? (
          <WeekdayPicker
            weekdays={state.weekdays}
            onChange={(weekdays) => update({ weekdays })}
          />
        ) : null}
        {state.repeatKind !== "none" ? (
          <Field label="Until (optional)">
            <input
              type="date"
              min={state.date}
              value={state.repeatUntil}
              onChange={(event) => update({ repeatUntil: event.target.value })}
              className={cn(INPUT_CLASS, "max-w-52")}
            />
          </Field>
        ) : null}
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className={LEGEND_CLASS}>COLOUR</legend>
        <div className="flex flex-wrap gap-0.5">
          {PLAN_COLORS.map((swatch) => (
            <label
              key={swatch}
              className="relative flex h-11 w-10 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60"
            >
              <input
                type="radio"
                name={`${ids}-color`}
                value={swatch}
                checked={state.color === swatch}
                onChange={() => update({ color: swatch })}
                aria-label={PLAN_COLOR_NAMES[swatch]}
                className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
              />
              <span
                aria-hidden="true"
                // The item's colour is data (one of eight), not a theme colour.
                style={{
                  backgroundColor: swatch,
                  boxShadow:
                    state.color === swatch
                      ? `0 0 0 3px var(--surface), 0 0 0 5px ${swatch}`
                      : undefined,
                }}
                className="pointer-events-none block size-7.5 rounded-full"
              />
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className={LEGEND_CLASS}>NOTE</span>
        <textarea
          value={state.note}
          onChange={(event) => update({ note: event.target.value })}
          maxLength={PLAN_NOTE_MAX}
          rows={2}
          className="rounded-button bg-muted px-4 py-3 text-base"
        />
      </label>

      <ErrorLine error={error} />

      <button
        type="submit"
        aria-disabled={pending || undefined}
        className="h-13.5 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase"
      >
        {pending ? "Saving…" : "Save"}
      </button>
      {edit ? (
        <button
          type="button"
          onClick={() =>
            repeating ? setAsking({ kind: "delete" }) : deleteAllDays(edit.item)
          }
          aria-disabled={pending || undefined}
          className="h-11 font-semibold text-destructive"
        >
          Delete
        </button>
      ) : null}
    </form>
  );
}

/** A new start keeps the item's length when that still ends the same day. */
function keepEndAfter(
  startTime: string,
  endTime: string,
): { startTime: string; endTime: string } {
  if (endTime > startTime) return { startTime, endTime };
  const [h, m] = startTime.split(":").map(Number) as [number, number];
  const end = Math.min(h * 60 + m + 60, 23 * 60 + 59);
  return {
    startTime,
    endTime: `${pad(Math.floor(end / 60))}:${pad(end % 60)}`,
  };
}

const INPUT_CLASS =
  "h-12 w-full min-w-0 rounded-button bg-muted px-3 text-base disabled:opacity-40";
const LEGEND_CLASS =
  "mb-1 text-[11px] font-bold tracking-[0.1em] text-muted-foreground";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
        {label}
      </span>
      {children}
    </label>
  );
}

function ChoiceChip({
  name,
  checked,
  onChange,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex h-11 cursor-pointer items-center rounded-full border px-3.5 text-[13px] has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
        checked
          ? "border-transparent bg-inverse font-bold text-inverse-foreground"
          : "border-track font-semibold text-foreground-soft",
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      {children}
    </label>
  );
}

function WeekdayPicker({
  weekdays,
  onChange,
}: {
  weekdays: number[];
  onChange: (weekdays: number[]) => void;
}) {
  return (
    <fieldset className="flex gap-1">
      <legend className="sr-only">Repeat on</legend>
      {[1, 2, 3, 4, 5, 6, 7].map((day) => {
        const on = weekdays.includes(day);
        return (
          <label
            key={day}
            className={cn(
              "flex h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-full text-[13px] font-semibold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
              on
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-foreground-soft",
            )}
          >
            <input
              type="checkbox"
              checked={on}
              aria-label={weekdayLong(day)}
              onChange={() =>
                onChange(
                  on ? weekdays.filter((d) => d !== day) : [...weekdays, day],
                )
              }
              className="sr-only"
            />
            {weekdayShort(day).slice(0, 2)}
          </label>
        );
      })}
    </fieldset>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className="min-h-0 text-sm text-destructive"
    >
      {error ?? ""}
    </p>
  );
}
