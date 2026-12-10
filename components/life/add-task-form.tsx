"use client";

import { Plus } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";

import { addTask } from "@/app/(app)/life/actions";
import { inputClass } from "@/components/ui/field";
import { TASK_TITLE_MAX } from "@/lib/life/constants";

/**
 * "Add task to Car sale" (18b): a one-line form that adds a Next action to the project
 * and stays open for the next one.
 */
export function AddTaskForm({
  projectId,
  projectName,
}: {
  projectId: string;
  projectName: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = title.trim();
    if (!text || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await addTask({ title: text, projectId, list: "next" });
      if (result.ok) setTitle("");
      else setError(result.error);
      input.current?.focus();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <label htmlFor={id} className="sr-only">
        Add task to {projectName}
      </label>
      <div className="flex gap-2">
        <input
          ref={input}
          id={id}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={TASK_TITLE_MAX}
          placeholder={`Add task to ${projectName}`}
          autoComplete="off"
          enterKeyHint="done"
          className={inputClass}
        />
        <button
          type="submit"
          aria-label="Add task"
          aria-disabled={pending || !title.trim() || undefined}
          className="flex size-12.5 shrink-0 items-center justify-center rounded-[14px] bg-primary text-primary-foreground aria-disabled:opacity-60"
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
