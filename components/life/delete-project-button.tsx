"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  deleteProject,
  restoreProject,
} from "@/app/(app)/life/projects/actions";
import { showUndoToast } from "@/components/ui/undo-toast";

/**
 * Delete project, after a choice: delete its tasks too, or keep them (Inbox, Next and
 * Scheduled ones move to Next without a project). Back to Projects with Undo.
 */
export function DeleteProjectButton({
  projectId,
  projectName,
}: {
  projectId: string;
  projectName: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function remove(deleteTasks: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await deleteProject(projectId, deleteTasks);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push("/life/projects");
      showUndoToast(`Deleted: ${projectName}`, async () => {
        const undone = await restoreProject(projectId);
        if (undone.ok) router.refresh();
        return undone;
      });
    });
  }

  if (!confirming)
    return (
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-11 items-center text-[15px] font-semibold text-destructive"
        >
          Delete project
        </button>
      </div>
    );

  return (
    <div
      role="group"
      aria-labelledby="delete-project-question"
      className="flex flex-col gap-2 rounded-[18px] bg-surface p-4"
    >
      <p id="delete-project-question" className="text-[15px] font-semibold">
        Delete {projectName}?
      </p>
      <p className="text-xs text-muted-foreground">
        Its notes stay. Kept Waiting and Someday tasks stay in their lists. You
        can undo right after.
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => remove(true)}
        className="min-h-12 rounded-button bg-destructive px-4 text-[15px] font-bold text-destructive-foreground disabled:opacity-60"
      >
        Delete its tasks too
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => remove(false)}
        className="min-h-12 rounded-button bg-muted px-4 text-[15px] font-semibold disabled:opacity-60"
      >
        Keep tasks (move them to Next without a project)
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="min-h-11 text-sm text-muted-foreground"
      >
        Cancel
      </button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
