"use client";

import { type ReactNode, useActionState, useId, useState } from "react";

import type { NoteFormState } from "@/app/(app)/life/notes/actions";
import { Field, inputClass } from "@/components/ui/field";
import { NOTE_BODY_MAX, NOTE_TITLE_MAX } from "@/lib/life/constants";
import type { LifeNote, LifeProject, LifeTag } from "@/lib/life/queries";
import { cn } from "@/lib/utils";

import { TagPicker } from "./tag-picker";

type NoteFormProps = {
  action: (state: NoteFormState, formData: FormData) => Promise<NoteFormState>;
  /** present when editing */
  note?: LifeNote;
  projects: Pick<LifeProject, "id" | "name">[];
  tags: LifeTag[];
  /** Delete, under Save when editing */
  children?: ReactNode;
};

/** The note editor: a title, a Markdown body, a project and tags. */
export function NoteForm({
  action,
  note,
  projects,
  tags: initialTags,
  children,
}: NoteFormProps) {
  const [state, formAction, pending] = useActionState(action, {});
  const id = useId();
  const errors = state.fieldErrors ?? {};
  // React resets the form after each submit; re-fill it with what was sent.
  const initial = state.values ?? {
    title: note?.title ?? "",
    body: note?.body ?? "",
    projectId: note?.projectId ?? "",
    tagIds: note?.tagIds ?? [],
  };
  const [tags, setTags] = useState(initialTags);
  const [tagIds, setTagIds] = useState(initial.tagIds);

  return (
    <form
      action={formAction}
      noValidate
      className="flex flex-col gap-4.5 md:max-w-2xl"
    >
      <Field label="TITLE" htmlFor={`${id}-title`} error={errors.title}>
        <input
          id={`${id}-title`}
          name="title"
          required
          maxLength={NOTE_TITLE_MAX}
          defaultValue={initial.title}
          autoComplete="off"
          aria-invalid={errors.title ? true : undefined}
          className={inputClass}
        />
      </Field>
      <Field label="NOTE" htmlFor={`${id}-body`} error={errors.body}>
        <textarea
          id={`${id}-body`}
          name="body"
          rows={12}
          maxLength={NOTE_BODY_MAX}
          defaultValue={initial.body}
          placeholder="Markdown works: # heading, - list, **bold**, [link](https://…)"
          aria-invalid={errors.body ? true : undefined}
          className={cn(inputClass, "h-auto min-h-60 py-3 leading-relaxed")}
        />
      </Field>
      <Field label="PROJECT" htmlFor={`${id}-project`}>
        <select
          id={`${id}-project`}
          name="projectId"
          defaultValue={initial.projectId}
          className={inputClass}
        >
          <option value="">No project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </Field>
      <TagPicker
        tags={tags}
        selected={tagIds}
        onChange={setTagIds}
        onCreated={(tag) => setTags((current) => [...current, tag])}
      />
      {tagIds.map((tagId) => (
        <input key={tagId} type="hidden" name="tagIds" value={tagId} />
      ))}
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-14 rounded-button bg-primary font-display text-xl font-bold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
      >
        Save note
      </button>
      {children}
    </form>
  );
}
