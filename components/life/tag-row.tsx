"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { deleteTag, renameTag } from "@/app/(app)/life/tags/actions";
import { inputClass } from "@/components/ui/field";
import { TAG_NAME_MAX } from "@/lib/life/constants";
import { tagLabel } from "@/lib/life/tag-label";
import { cn } from "@/lib/utils";

type Mode = "view" | "rename" | "delete";

/** A tag in Tags: rename in place, or delete after a second tap (tasks keep going). */
export function TagRow({
  tag,
  uses,
}: {
  tag: { id: string; name: string };
  /** open tasks and notes with this tag */
  uses: number;
}) {
  const [mode, setMode] = useState<Mode>("view");
  const [name, setName] = useState(tag.name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) setMode("view");
      else setError(result.error ?? "Couldn't save.");
    });
  }

  return (
    <li className="flex flex-col gap-1 border-b border-border py-1.5 last:border-b-0">
      {mode === "rename" ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run(() => renameTag(tag.id, name));
          }}
          className="flex gap-2"
        >
          <label htmlFor={`tag-${tag.id}`} className="sr-only">
            New name for {tagLabel(tag.name)}
          </label>
          <input
            id={`tag-${tag.id}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={TAG_NAME_MAX + 1}
            autoComplete="off"
            className={cn(inputClass, "h-11 flex-1")}
          />
          <button
            type="submit"
            disabled={pending}
            className="h-11 rounded-[14px] bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-60"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setName(tag.name);
              setMode("view");
            }}
            className="h-11 px-2 text-sm text-muted-foreground"
          >
            Cancel
          </button>
        </form>
      ) : (
        <div className="flex min-h-11 items-center gap-1">
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
            {tagLabel(tag.name)}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {uses}
              <span className="sr-only"> {uses === 1 ? "use" : "uses"}</span>
            </span>
          </span>
          {mode === "delete" ? (
            <>
              <button
                type="button"
                onClick={() => setMode("view")}
                className="h-11 px-2 text-sm text-muted-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => deleteTag(tag.id))}
                className="h-11 px-2 text-sm font-semibold text-destructive disabled:opacity-60"
              >
                Delete {tagLabel(tag.name)}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setMode("rename")}
                aria-label={`Rename ${tagLabel(tag.name)}`}
                className="flex size-11 items-center justify-center text-muted-foreground"
              >
                <Pencil size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setMode("delete")}
                aria-label={`Delete ${tagLabel(tag.name)}`}
                className="-mr-2.5 flex size-11 items-center justify-center text-muted-foreground"
              >
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      )}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}
