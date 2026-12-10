"use client";

import { useId, useState, useTransition } from "react";

import { createTag } from "@/app/(app)/life/tags/actions";
import { Chip } from "@/components/ui/chip";
import { inputClass } from "@/components/ui/field";
import { TAG_NAME_MAX } from "@/lib/life/constants";
import { tagLabel } from "@/lib/life/tag-label";
import type { LifeTag } from "@/lib/life/queries";
import { cn } from "@/lib/utils";

/** Tag chips to pick from, and a field that creates a new tag and picks it. */
export function TagPicker({
  tags,
  selected,
  onChange,
  onCreated,
}: {
  tags: LifeTag[];
  selected: string[];
  onChange: (tagIds: string[]) => void;
  onCreated: (tag: LifeTag) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const group = useId();

  function toggle(tagId: string, on: boolean) {
    onChange(on ? [...selected, tagId] : selected.filter((id) => id !== tagId));
  }

  function add() {
    const text = name.trim();
    if (!text) return;
    setError(null);
    startTransition(async () => {
      const result = await createTag(text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (!tags.some((tag) => tag.id === result.tag.id)) onCreated(result.tag);
      if (!selected.includes(result.tag.id))
        onChange([...selected, result.tag.id]);
      setName("");
    });
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
        Tags
      </legend>
      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <Chip
              key={tag.id}
              type="checkbox"
              name={`${group}-tags`}
              value={tag.id}
              checked={selected.includes(tag.id)}
              onChange={(on) => toggle(tag.id, on)}
            >
              {tagLabel(tag.name)}
            </Chip>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            // Enter adds the tag instead of saving the whole task.
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          maxLength={TAG_NAME_MAX + 1}
          placeholder="New tag, e.g. phone"
          aria-label="New tag"
          aria-invalid={error ? true : undefined}
          className={cn(inputClass, "h-11 flex-1")}
        />
        <button
          type="button"
          onClick={add}
          disabled={pending || name.trim() === ""}
          className="h-11 rounded-[14px] bg-muted px-4 text-sm font-semibold disabled:opacity-60"
        >
          Add tag
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
