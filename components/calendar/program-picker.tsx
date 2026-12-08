"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  createProgram,
  deleteProgram,
  duplicateProgram,
  renameProgram,
  setActiveProgram,
} from "@/app/(app)/calendar/actions";
import { Sheet } from "@/components/workouts/sheet";

import { useAction } from "./use-action";

type Program = { id: string; name: string; isActive: boolean };
type Mode = "new" | "rename" | "duplicate" | null;

const SHEET_TITLES = {
  new: "New program",
  rename: "Rename program",
  duplicate: "Duplicate program",
} as const;

/** Choose which program to edit, and create, rename, copy, delete or activate one. */
export function ProgramPicker({
  programs,
  selected,
}: {
  programs: Program[];
  selected: Program;
}) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const [mode, setMode] = useState<Mode>(null);
  const [name, setName] = useState("");

  const open = (next: Exclude<Mode, null>) => {
    setName(
      next === "rename"
        ? selected.name
        : next === "duplicate"
          ? `${selected.name} copy`
          : "",
    );
    setMode(next);
  };
  const submit = () => {
    if (mode === "new") run(() => createProgram(name));
    if (mode === "rename")
      run(
        () => renameProgram(selected.id, name),
        () => setMode(null),
      );
    if (mode === "duplicate") run(() => duplicateProgram(selected.id, name));
  };
  const button =
    "h-11 rounded-full border border-track px-3.5 text-[13px] font-semibold disabled:opacity-50";

  return (
    <section
      aria-label="Program"
      className="flex flex-col gap-2.5 rounded-[18px] bg-surface p-3.5"
    >
      <label className="flex flex-col gap-1.5">
        <span className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
          PROGRAM
        </span>
        <select
          value={selected.id}
          onChange={(e) =>
            router.push(`/calendar/template?program=${e.target.value}`)
          }
          className="h-11 rounded-xl border border-track bg-background px-3 text-base font-semibold"
        >
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.isActive ? " (active)" : ""}
            </option>
          ))}
        </select>
      </label>
      {selected.isActive ? (
        <p className="text-xs text-muted-foreground">
          Active: the plan follows this program.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {!selected.isActive ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => setActiveProgram(selected.id))}
            className="h-11 rounded-full bg-primary px-3.5 text-[13px] font-bold text-primary-foreground disabled:opacity-50"
          >
            Set active
          </button>
        ) : null}
        <button type="button" className={button} onClick={() => open("new")}>
          New
        </button>
        <button type="button" className={button} onClick={() => open("rename")}>
          Rename
        </button>
        <button
          type="button"
          className={button}
          onClick={() => open("duplicate")}
        >
          Duplicate
        </button>
        {!selected.isActive ? (
          <button
            type="button"
            disabled={pending}
            className={`${button} text-destructive`}
            onClick={() => {
              if (
                window.confirm(
                  `Delete "${selected.name}"? Its template and targets go with it.`,
                )
              ) {
                run(() => deleteProgram(selected.id));
              }
            }}
          >
            Delete
          </button>
        ) : null}
      </div>
      {error && mode === null ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Sheet
        open={mode !== null}
        onClose={() => setMode(null)}
        title={mode ? SHEET_TITLES[mode] : ""}
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
              placeholder="Push/Pull 4×"
              className="h-12 rounded-xl border border-track bg-background px-3 text-base font-normal"
            />
          </label>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="h-13 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </form>
      </Sheet>
    </section>
  );
}
