"use client";

import {
  CalendarClock,
  CircleArrowRight,
  CloudSun,
  Hourglass,
  type LucideIcon,
  StickyNote,
  Trash2,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition } from "react";

import {
  completeTask,
  deleteTask,
  restoreTask,
  updateTask,
} from "@/app/(app)/life/actions";
import { convertTaskToNote } from "@/app/(app)/life/notes/actions";
import { StarIcon } from "@/components/icons";
import { inputClass } from "@/components/ui/field";
import { showUndoToast } from "@/components/ui/undo-toast";
import { TASK_TITLE_MAX, WAITING_FOR_MAX } from "@/lib/life/constants";
import type { LifeProject, LifeTag, LifeTask } from "@/lib/life/queries";
import type { TaskEdit } from "@/lib/life/task-edit";
import { cn } from "@/lib/utils";

import { TagPicker } from "./tag-picker";

type Kind = "next" | "now" | "schedule" | "waiting" | "someday" | "note";

const KINDS: { kind: Kind; label: string; hint: string; Icon: LucideIcon }[] = [
  {
    kind: "next",
    label: "Next action",
    hint: "Do when there's time",
    Icon: CircleArrowRight,
  },
  { kind: "now", label: "Do it now", hint: "Under 2 minutes", Icon: Zap },
  {
    kind: "schedule",
    label: "Schedule",
    hint: "Show from a date",
    Icon: CalendarClock,
  },
  {
    kind: "waiting",
    label: "Waiting for",
    hint: "Someone else",
    Icon: Hourglass,
  },
  { kind: "someday", label: "Someday", hint: "Maybe later", Icon: CloudSun },
  { kind: "note", label: "Note", hint: "Not a task", Icon: StickyNote },
];

type ProcessorProps = {
  tasks: LifeTask[];
  projects: Pick<LifeProject, "id" | "name">[];
  tags: LifeTag[];
  /** "Captured Tue 22:14 · via Siri", by task id (formatted on the server) */
  captured: Record<string, string>;
};

/**
 * Inbox processing (19b): one item at a time. Rename it as an action, pick what it is,
 * optionally a project, tags and Focus, and the next item comes up.
 */
export function InboxProcessor({
  tasks,
  projects,
  tags,
  captured,
}: ProcessorProps) {
  const [done, setDone] = useState<string[]>([]);
  const [total] = useState(tasks.length);
  const current = tasks.find((task) => !done.includes(task.id));

  if (!current)
    return (
      <div className="flex flex-col items-start gap-3 rounded-[20px] bg-surface p-5">
        <p className="font-display text-3xl font-extrabold uppercase">
          Inbox zero
        </p>
        <p className="text-sm text-muted-foreground">
          Everything has a place. Nice.
        </p>
        <Link
          href="/life/lists"
          className="flex h-11 items-center rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground"
        >
          Back to Lists
        </Link>
      </div>
    );

  const position = Math.min(done.length + 1, Math.max(total, 1));
  return (
    <ItemForm
      // A fresh form for each item.
      key={current.id}
      task={current}
      position={position}
      total={Math.max(total, position)}
      projects={projects}
      tags={tags}
      captured={captured[current.id] ?? ""}
      onDone={() => setDone((list) => [...list, current.id])}
    />
  );
}

function ItemForm({
  task,
  position,
  total,
  projects,
  tags: initialTags,
  captured,
  onDone,
}: {
  task: LifeTask;
  position: number;
  total: number;
  projects: Pick<LifeProject, "id" | "name">[];
  tags: LifeTag[];
  captured: string;
  onDone: () => void;
}) {
  const ids = useId();
  const [title, setTitle] = useState(task.title);
  const [kind, setKind] = useState<Kind | null>(null);
  const [showFrom, setShowFrom] = useState("");
  const [waitingFor, setWaitingFor] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [projectId, setProjectId] = useState(task.projectId ?? "");
  const [tagIds, setTagIds] = useState(task.tagIds);
  const [tags, setTags] = useState(initialTags);
  const [starred, setStarred] = useState(task.starred);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function edit(list: TaskEdit["list"]): TaskEdit {
    return {
      title,
      notes: task.notes,
      starred,
      list,
      projectId: projectId || null,
      tagIds,
      dueDate: task.dueDate,
      showFrom: kind === "schedule" ? showFrom || null : null,
      waitingFor: kind === "waiting" ? waitingFor || null : null,
      followUpDate: kind === "waiting" ? followUp || null : null,
    };
  }

  function run(save: () => Promise<{ ok: boolean; error?: string }>) {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await save();
      if (result.ok) onDone();
      else setError(result.error ?? "Couldn't save.");
    });
  }

  function save() {
    if (!kind) {
      setError("Pick what it is first.");
      return;
    }
    if (kind === "schedule" && !showFrom) {
      setError("Pick the day it should show up.");
      return;
    }
    run(async () => {
      switch (kind) {
        case "note":
          return convertTaskToNote(task.id, {
            title,
            body: task.notes ?? "",
            projectId: projectId || null,
            tagIds,
          });
        case "now": {
          const saved = await updateTask(task.id, edit("next"));
          if (!saved.ok) return saved;
          return completeTask(task.id);
        }
        case "schedule":
          return updateTask(task.id, edit("scheduled"));
        default:
          return updateTask(task.id, edit(kind));
      }
    });
  }

  function remove() {
    run(async () => {
      const result = await deleteTask(task.id);
      if (result.ok)
        showUndoToast(`Deleted: ${task.title}`, () => restoreTask(task.id));
      return result;
    });
  }

  const field = (name: string) => `${ids}-${name}`;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="flex flex-col gap-1">
        <p className="font-display text-2xl font-extrabold uppercase">
          Process {position}/{total}
        </p>
        {captured ? (
          <p className="text-xs text-muted-foreground">{captured}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={field("title")}
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          ITEM
        </label>
        <textarea
          id={field("title")}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={TASK_TITLE_MAX}
          rows={2}
          aria-describedby={field("title-hint")}
          className={cn(
            inputClass,
            "h-auto py-3 text-[17px] leading-snug font-semibold",
          )}
        />
        <p id={field("title-hint")} className="text-xs text-muted-foreground">
          Rename it as an action if you can: &ldquo;Book dentist
          check-up&rdquo;.
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
          WHAT IS IT?
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map(({ kind: option, label, hint, Icon }) => (
            <label
              key={option}
              className={cn(
                "flex min-h-16 cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
                kind === option
                  ? "bg-primary text-primary-foreground"
                  : "border border-track bg-surface",
              )}
            >
              <input
                type="radio"
                name={field("kind")}
                value={option}
                checked={kind === option}
                onChange={() => setKind(option)}
                className="sr-only"
              />
              <Icon size={20} aria-hidden="true" className="shrink-0" />
              <span className="flex flex-col">
                <span className="text-sm font-bold">{label}</span>
                <span
                  className={cn(
                    "text-[11px]",
                    kind === option
                      ? "text-primary-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {hint}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "schedule" ? (
        <DateField
          id={field("show-from")}
          label="SHOW FROM"
          value={showFrom}
          onChange={setShowFrom}
        />
      ) : null}
      {kind === "waiting" ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={field("waiting-for")}
              className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
            >
              WAITING FOR
            </label>
            <input
              id={field("waiting-for")}
              value={waitingFor}
              onChange={(event) => setWaitingFor(event.target.value)}
              maxLength={WAITING_FOR_MAX}
              placeholder="Who?"
              autoComplete="off"
              className={inputClass}
            />
          </div>
          <DateField
            id={field("follow-up")}
            label="FOLLOW UP"
            value={followUp}
            onChange={setFollowUp}
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={field("project")}
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          PROJECT
        </label>
        <select
          id={field("project")}
          value={projectId}
          onChange={(event) => setProjectId(event.target.value)}
          className={inputClass}
        >
          <option value="">No project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>

      <TagPicker
        tags={tags}
        selected={tagIds}
        onChange={setTagIds}
        onCreated={(tag) => setTags((current) => [...current, tag])}
      />

      {kind !== "note" ? (
        <button
          type="button"
          role="switch"
          aria-checked={starred}
          onClick={() => setStarred((on) => !on)}
          className="flex min-h-14 items-center gap-3 rounded-[14px] bg-muted px-3.5 text-left"
        >
          <StarIcon
            size={20}
            fill={starred ? "currentColor" : "none"}
            className="shrink-0 text-primary-text"
          />
          <span className="flex-1 text-[15px] font-semibold">In Focus</span>
          <span
            aria-hidden="true"
            className={cn(
              "flex h-7.5 w-13 items-center rounded-full p-0.75 transition-colors",
              starred ? "justify-end bg-primary" : "bg-track",
            )}
          >
            <span className="size-6 rounded-full bg-background" />
          </span>
        </button>
      ) : null}

      <p
        aria-live="polite"
        className="min-h-5 text-[13px] font-semibold text-destructive"
      >
        {error ?? ""}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="h-14 rounded-button bg-primary font-display text-xl font-bold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
      >
        {kind === "now" ? "Done, next item" : "Save, next item"}
      </button>
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        className="flex h-12 items-center justify-center gap-2 rounded-button text-[15px] font-semibold text-destructive disabled:opacity-60"
      >
        <Trash2 size={18} aria-hidden="true" />
        Delete
      </button>
    </form>
  );
}

function DateField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
      >
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      />
    </div>
  );
}
