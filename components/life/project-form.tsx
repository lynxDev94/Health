"use client";

import { type ReactNode, useActionState, useId } from "react";

import type { ProjectFormState } from "@/app/(app)/life/projects/actions";
import { Chip } from "@/components/ui/chip";
import { Field, inputClass } from "@/components/ui/field";
import {
  PROJECT_NAME_MAX,
  PROJECT_NOTES_MAX,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUSES,
} from "@/lib/life/constants";
import type { LifeProject } from "@/lib/life/queries";
import { cn } from "@/lib/utils";

type ProjectFormProps = {
  action: (
    state: ProjectFormState,
    formData: FormData,
  ) => Promise<ProjectFormState>;
  /** present when editing (Project options): notes are edited on the project page */
  project?: LifeProject;
  /** Delete, under Save when editing */
  children?: ReactNode;
};

/** New project (name, notes, status, aim date) and Project options (the same without notes). */
export function ProjectForm({ action, project, children }: ProjectFormProps) {
  const [state, formAction, pending] = useActionState(action, {});
  const id = useId();
  const errors = state.fieldErrors ?? {};
  // React resets the form after each submit; re-fill it with what was sent.
  const initial = state.values ?? {
    name: project?.name ?? "",
    notes: project?.notes ?? "",
    status: project?.status ?? "active",
    targetDate: project?.targetDate ?? "",
  };

  return (
    <form
      action={formAction}
      noValidate
      className="flex flex-col gap-4.5 md:max-w-2xl"
    >
      <Field label="NAME" htmlFor={`${id}-name`} error={errors.name}>
        <input
          id={`${id}-name`}
          name="name"
          required
          maxLength={PROJECT_NAME_MAX}
          defaultValue={initial.name}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          className={inputClass}
        />
      </Field>
      {project ? null : (
        <Field label="NOTES" htmlFor={`${id}-notes`} error={errors.notes}>
          <textarea
            id={`${id}-notes`}
            name="notes"
            rows={4}
            maxLength={PROJECT_NOTES_MAX}
            defaultValue={initial.notes}
            placeholder="What done looks like, links, ideas"
            aria-invalid={errors.notes ? true : undefined}
            className={cn(inputClass, "h-auto py-3 leading-snug")}
          />
        </Field>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
          STATUS
        </legend>
        <div className="flex flex-wrap gap-2">
          {PROJECT_STATUSES.map((status) => (
            <Chip
              key={status}
              type="radio"
              name="status"
              value={status}
              defaultChecked={initial.status === status}
            >
              {PROJECT_STATUS_LABELS[status]}
            </Chip>
          ))}
        </div>
      </fieldset>
      <Field
        label="AIM TO FINISH BY"
        htmlFor={`${id}-target`}
        error={errors.targetDate}
      >
        <input
          id={`${id}-target`}
          name="targetDate"
          type="date"
          defaultValue={initial.targetDate}
          aria-invalid={errors.targetDate ? true : undefined}
          className={inputClass}
        />
      </Field>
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
        {project ? "Save" : "Create project"}
      </button>
      {children}
    </form>
  );
}
