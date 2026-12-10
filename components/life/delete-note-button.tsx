"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { deleteNote, restoreNote } from "@/app/(app)/life/notes/actions";
import { showUndoToast } from "@/components/ui/undo-toast";

/** Deletes the note and goes back to Notes, with Undo. */
export function DeleteNoteButton({
  noteId,
  title,
}: {
  noteId: string;
  title: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await deleteNote(noteId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push("/life/notes");
      showUndoToast(`Deleted: ${title}`, () => restoreNote(noteId));
    });
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        className="flex h-12 items-center justify-center gap-2 rounded-button px-4 text-[15px] font-semibold text-destructive disabled:opacity-60"
      >
        <Trash2 size={18} aria-hidden="true" />
        Delete note
      </button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
