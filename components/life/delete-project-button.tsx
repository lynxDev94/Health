"use client";

import { useState, useTransition } from "react";

import { deleteProject } from "@/app/(app)/life/projects/actions";

/** Deleting keeps the project's tasks and notes (without a project). Asks for a second tap. */
export function DeleteProjectButton({ projectId }: { projectId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await deleteProject(projectId);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-center gap-1">
      {confirming ? (
        <>
          <p className="text-center text-xs text-muted-foreground">
            Its tasks and notes stay, without a project.
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="inline-flex min-h-11 items-center text-sm text-muted-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={remove}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-destructive disabled:opacity-50"
            >
              Delete project
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Delete this project
        </button>
      )}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
