import type { ReactNode } from "react";

/** Move up / Move down: the keyboard and screen reader way to reorder a row. */
export function MoveButton({
  onClick,
  disabled,
  icon,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-11 items-center gap-1 rounded-button bg-muted px-3 text-[13px] font-semibold disabled:opacity-40"
    >
      {icon}
      {children}
    </button>
  );
}
