"use client";

import { ArrowDown, ArrowUp, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";

import { deleteTask, restoreTask, updateTask } from "@/app/(app)/life/actions";
import { StarIcon } from "@/components/icons";
import { inputClass } from "@/components/ui/field";
import { showUndoToast } from "@/components/ui/undo-toast";
import { Sheet } from "@/components/workouts/sheet";
import {
  LIST_LABELS,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
  WAITING_FOR_MAX,
} from "@/lib/life/constants";
import type { LifeProject, LifeTag, LifeTask } from "@/lib/life/queries";
import type { TaskEdit } from "@/lib/life/task-edit";
import { LIFE_LISTS } from "@/lib/rules/gtd/effective-list";
import { cn } from "@/lib/utils";

import type { ReorderGroup } from "./reorder-group";
import { RepeatField } from "./repeat-field";
import { TaskChecklist } from "./task-checklist";
import { TagPicker } from "./tag-picker";

type ProjectOption = Pick<LifeProject, "id" | "name" | "status">;

type TaskSheetContext = {
  /** `group`: the reorderable group the row sits in, for Move up / Move down */
  open: (task: LifeTask, group?: ReorderGroup | null) => void;
};

const Context = createContext<TaskSheetContext | null>(null);

/** Opens the task detail sheet (19c) for a row. */
export function useTaskSheet(): TaskSheetContext | null {
  return useContext(Context);
}

/**
 * Wraps a screen of tasks: rows call `open(task)`, and one sheet edits it. The screen
 * passes the user's projects and tags for the pickers.
 */
export function TaskSheetProvider({
  projects,
  tags,
  children,
}: {
  projects: ProjectOption[];
  tags: LifeTag[];
  children: ReactNode;
}) {
  const [opened, setOpened] = useState<{
    task: LifeTask;
    group: ReorderGroup | null;
  } | null>(null);
  const task = opened?.task ?? null;
  const router = useRouter();
  // Checklist saves made while the sheet was open: the page refreshes once they settle,
  // after the sheet closes (rows show the new "2/5").
  const checklistSaves = useRef<Promise<unknown>[]>([]);

  function close() {
    setOpened(null);
    const saves = checklistSaves.current;
    if (saves.length === 0) return;
    checklistSaves.current = [];
    void Promise.allSettled(saves).then(() => router.refresh());
  }

  return (
    <Context.Provider
      value={{ open: (task, group = null) => setOpened({ task, group }) }}
    >
      {children}
      <Sheet open={task !== null} onClose={close} title="Task">
        {task ? (
          <TaskForm
            key={task.id}
            task={task}
            projects={projects}
            tags={tags}
            group={opened?.group ?? null}
            onDone={close}
            onChecklistSave={(save) => checklistSaves.current.push(save)}
          />
        ) : null}
      </Sheet>
    </Context.Provider>
  );
}

function editFrom(task: LifeTask): TaskEdit {
  return {
    title: task.title,
    notes: task.notes,
    starred: task.starred,
    // Shown as it is stored: a scheduled task keeps "Scheduled" and its day.
    list: task.list,
    projectId: task.projectId,
    tagIds: task.tagIds,
    dueDate: task.dueDate,
    showFrom: task.showFrom,
    waitingFor: task.waitingFor,
    followUpDate: task.followUpDate,
    repeat: task.repeat,
  };
}

function TaskForm({
  task,
  projects,
  tags: initialTags,
  group,
  onDone,
  onChecklistSave,
}: {
  task: LifeTask;
  projects: ProjectOption[];
  tags: LifeTag[];
  group: ReorderGroup | null;
  onDone: () => void;
  onChecklistSave: (save: Promise<unknown>) => void;
}) {
  const [edit, setEdit] = useState<TaskEdit>(() => editFrom(task));
  // The form mounts fresh each time the sheet opens, so this starts from the latest tags.
  const [tags, setTags] = useState(initialTags);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = useId();

  function set<K extends keyof TaskEdit>(key: K, value: TaskEdit[K]) {
    setEdit((current) => ({ ...current, [key]: value }));
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await updateTask(task.id, edit);
      if (result.ok) onDone();
      else setError(result.error);
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteTask(task.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDone();
      showUndoToast(`Deleted: ${task.title}`, () => restoreTask(task.id));
    });
  }

  const field = (name: string) => `${ids}-${name}`;
  const activeProjects = projects.filter(
    (project) => project.status !== "done" || project.id === edit.projectId,
  );

  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <TextArea
        id={field("title")}
        label="Title"
        value={edit.title}
        maxLength={TASK_TITLE_MAX}
        onChange={(value) => set("title", value)}
      />
      <TextArea
        id={field("notes")}
        label="Notes"
        value={edit.notes ?? ""}
        maxLength={TASK_NOTES_MAX}
        onChange={(value) => set("notes", value)}
      />
      <TaskChecklist
        taskId={task.id}
        items={task.checklist}
        onSave={onChecklistSave}
      />

      <div className="flex min-h-14 items-center gap-3 rounded-[14px] bg-muted px-3.5">
        <StarIcon size={20} className="shrink-0 text-primary-text" />
        <span id={field("focus")} className="flex-1 text-[15px] font-semibold">
          In Focus
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={edit.starred}
          aria-labelledby={field("focus")}
          onClick={() => set("starred", !edit.starred)}
          className="flex h-11 w-15 items-center"
        >
          <span
            className={cn(
              "flex h-7.5 w-13 items-center rounded-full p-0.75 transition-colors",
              edit.starred ? "justify-end bg-primary" : "bg-track",
            )}
          >
            <span className="size-6 rounded-full bg-foreground" />
          </span>
        </button>
      </div>

      <div className="flex flex-col divide-y divide-border rounded-[14px] bg-muted">
        <Row label="List" htmlFor={field("list")}>
          <select
            id={field("list")}
            value={edit.list}
            onChange={(event) =>
              set("list", event.target.value as TaskEdit["list"])
            }
            className={ROW_INPUT}
          >
            {LIFE_LISTS.map((list) => (
              <option key={list} value={list}>
                {LIST_LABELS[list]}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Project" htmlFor={field("project")}>
          <select
            id={field("project")}
            value={edit.projectId ?? ""}
            onChange={(event) => set("projectId", event.target.value || null)}
            className={ROW_INPUT}
          >
            <option value="">No project</option>
            {activeProjects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Due" htmlFor={field("due")}>
          <DateInput
            id={field("due")}
            value={edit.dueDate}
            onChange={(value) => set("dueDate", value)}
          />
        </Row>
        <Row label="Show from" htmlFor={field("show")}>
          <DateInput
            id={field("show")}
            value={edit.showFrom}
            emptyLabel="Now"
            onChange={(value) => set("showFrom", value)}
          />
        </Row>
        <RepeatField
          value={edit.repeat}
          anchor={edit.dueDate ?? edit.showFrom}
          rowClass={ROW}
          inputClass={ROW_INPUT}
          onChange={(rule) => set("repeat", rule)}
        />
        {edit.list === "waiting" ? (
          <>
            <Row label="Waiting for" htmlFor={field("waiting")}>
              <input
                id={field("waiting")}
                value={edit.waitingFor ?? ""}
                maxLength={WAITING_FOR_MAX}
                placeholder="Who?"
                onChange={(event) => set("waitingFor", event.target.value)}
                className={ROW_INPUT}
              />
            </Row>
            <Row label="Follow up" htmlFor={field("follow")}>
              <DateInput
                id={field("follow")}
                value={edit.followUpDate}
                onChange={(value) => set("followUpDate", value)}
              />
            </Row>
          </>
        ) : null}
      </div>

      <TagPicker
        tags={tags}
        selected={edit.tagIds}
        onChange={(tagIds) => set("tagIds", tagIds)}
        onCreated={(tag) => setTags((current) => [...current, tag])}
      />

      {group ? <MoveInGroup taskId={task.id} group={group} /> : null}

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
        Done
      </button>
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        className="flex h-12 items-center justify-center gap-2 rounded-button text-[15px] font-semibold text-destructive"
      >
        <Trash2 size={18} aria-hidden="true" />
        Delete task
      </button>
    </form>
  );
}

/**
 * Move up / Move down within the group the task was opened from: the same as dragging
 * the row, for keyboards and screen readers. Each move saves at once with Undo.
 */
function MoveInGroup({
  taskId,
  group,
}: {
  taskId: string;
  group: ReorderGroup;
}) {
  const [position, setPosition] = useState(() => group.position(taskId));
  const [moved, setMoved] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  if (!position || position.count < 2) return null;

  function move(delta: -1 | 1) {
    setFailed(null);
    const saving = group.move(taskId, delta);
    // Nothing to move (the list changed meanwhile): show where the task is now.
    if (!saving) {
      setPosition(group.position(taskId));
      return;
    }
    const now = group.position(taskId);
    setPosition(now);
    setMoved(
      now ? `Moved to ${now.index + 1} of ${now.count} in ${group.label}.` : "",
    );
    void saving.then((result) => {
      if (result.ok) return;
      setPosition(group.position(taskId));
      setMoved("");
      setFailed(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-[13px] font-semibold text-muted-foreground">
          {position.index + 1} of {position.count} in {group.label}
        </span>
        <MoveButton
          onClick={() => move(-1)}
          disabled={position.index === 0}
          icon={<ArrowUp size={18} aria-hidden="true" />}
        >
          Move up
        </MoveButton>
        <MoveButton
          onClick={() => move(1)}
          disabled={position.index === position.count - 1}
          icon={<ArrowDown size={18} aria-hidden="true" />}
        >
          Move down
        </MoveButton>
      </div>
      <p role="status" className="sr-only">
        {moved}
      </p>
      {failed ? (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {failed}
        </p>
      ) : null}
    </div>
  );
}

function MoveButton({
  onClick,
  disabled,
  icon,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-11 items-center gap-1 rounded-button bg-muted px-3 text-[13px] font-semibold disabled:opacity-40"
    >
      {icon}
      {children}
    </button>
  );
}

const ROW = "flex min-h-13 items-center gap-3 px-3.5";

const ROW_INPUT =
  "min-h-11 min-w-0 flex-1 bg-transparent text-right text-[15px] text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/60 rounded-cell";

function Row({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className={ROW}>
      <label htmlFor={htmlFor} className="shrink-0 text-[15px] font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}

function TextArea({
  id,
  label,
  value,
  maxLength,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  maxLength: number;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
      >
        {label}
      </label>
      <textarea
        id={id}
        rows={2}
        value={value}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className={cn(inputClass, "h-auto min-h-12.5 py-3 leading-snug")}
      />
    </div>
  );
}

/**
 * A native date picker with a clear button. Empty, it shows `emptyLabel` with the
 * (transparent) input over it, so a tap still opens the picker.
 */
function DateInput({
  id,
  value,
  emptyLabel = "None",
  onChange,
}: {
  id: string;
  value: string | null;
  emptyLabel?: string;
  onChange: (value: string | null) => void;
}) {
  return (
    <span className="flex min-w-0 flex-1 items-center justify-end gap-1">
      <span className="relative flex min-h-11 min-w-24 items-center justify-end rounded-cell focus-within:ring-3 focus-within:ring-ring/60">
        {value === null ? (
          <span
            aria-hidden="true"
            className="text-[15px] text-muted-foreground"
          >
            {emptyLabel}
          </span>
        ) : null}
        <input
          id={id}
          type="date"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
          className={cn(
            "min-h-11 bg-transparent text-right text-[15px] text-foreground outline-none",
            value === null && "absolute inset-0 w-full opacity-0",
          )}
        />
      </span>
      {value !== null ? (
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="Clear date"
          className="flex size-11 shrink-0 items-center justify-center text-muted-foreground"
        >
          <X size={18} aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}
