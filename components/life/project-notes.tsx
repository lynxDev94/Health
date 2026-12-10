"use client";

import { Pencil, Plus } from "lucide-react";
import { type ReactNode, useId, useState, useTransition } from "react";

import { saveProjectNotes } from "@/app/(app)/life/projects/actions";
import { inputClass } from "@/components/ui/field";
import { PROJECT_NOTES_MAX } from "@/lib/life/constants";
import { cn } from "@/lib/utils";

/**
 * A project's notes at the top of its page (18b): Markdown, rendered on the server and
 * passed in as `rendered`; "Edit notes" swaps it for a text box saved in place.
 */
export function ProjectNotes({
  projectId,
  notes,
  rendered,
}: {
  projectId: string;
  notes: string | null;
  rendered: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useId();

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await saveProjectNotes(projectId, draft);
      if (result.ok) setEditing(false);
      else setError(result.error);
    });
  }

  if (!editing)
    return notes ? (
      <section aria-label="Project notes" className="flex flex-col gap-1">
        <div className="flex flex-col gap-2 text-sm leading-relaxed break-words text-foreground-soft">
          {rendered}
        </div>
        <button
          type="button"
          onClick={() => {
            setDraft(notes);
            setEditing(true);
          }}
          className="-ml-1 inline-flex min-h-11 items-center gap-1.5 self-start px-1 text-[13px] font-semibold text-primary-text"
        >
          <Pencil size={14} aria-hidden="true" />
          Edit notes
        </button>
      </section>
    ) : (
      <button
        type="button"
        onClick={() => {
          setDraft("");
          setEditing(true);
        }}
        className="-ml-1 inline-flex min-h-11 items-center gap-1.5 self-start px-1 text-[13px] font-semibold text-primary-text"
      >
        <Plus size={16} aria-hidden="true" />
        Add notes
      </button>
    );

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={`${id}-notes`}
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
      >
        Project notes
      </label>
      <textarea
        id={`${id}-notes`}
        rows={6}
        value={draft}
        maxLength={PROJECT_NOTES_MAX}
        autoFocus
        placeholder="What done looks like, links, ideas. Markdown works: # heading, - list, **bold**, [link](https://…)"
        onChange={(event) => setDraft(event.target.value)}
        aria-invalid={error ? true : undefined}
        className={cn(inputClass, "h-auto py-3 leading-snug")}
      />
      {error ? (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="min-h-11 rounded-button bg-primary px-5 text-[15px] font-bold text-primary-foreground disabled:opacity-60"
        >
          Save notes
        </button>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setEditing(false);
          }}
          className="min-h-11 px-3 text-[15px] text-muted-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
