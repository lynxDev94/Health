"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { restoreProject } from "@/app/(app)/life/projects/actions";
import { showUndoToast } from "@/components/ui/undo-toast";

/**
 * After "Delete project" lands on Projects (?deleted=<id>): the Undo toast, once, and the
 * address without the parameter.
 */
export function DeletedProjectToast({
  projectId,
  name,
}: {
  projectId: string;
  name: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    showUndoToast(`Deleted: ${name}`, () => restoreProject(projectId));
    router.replace(pathname, { scroll: false });
  }, [name, pathname, projectId, router]);

  return null;
}
