import { MessageSquare } from "lucide-react";

/** Where the coach's swap advice goes (Phase 4). Renders nothing until there is a note. */
export function CoachNoteSlot({ note }: { note: string | null }) {
  if (!note) return null;
  return (
    <div className="flex gap-2.5 rounded-[14px] bg-background px-3.5 py-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-cell bg-primary text-primary-foreground">
        <MessageSquare size={16} aria-hidden="true" />
      </span>
      <p className="text-[13px] leading-[1.45] text-foreground-soft">
        <b className="text-foreground">Coach:</b> {note}
      </p>
    </div>
  );
}
