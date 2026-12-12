"use client";

import dynamic from "next/dynamic";

import { Sheet } from "@/components/workouts/sheet";
import type { IsoDate } from "@/lib/dates/iso-date";

import { closePlanSheet, usePlanSheet } from "./plan-sheet-store";

// The form loads on first open, so pages (and users without Plan) never download it.
const PlanForm = dynamic(() => import("./plan-form").then((m) => m.PlanForm), {
  ssr: false,
  loading: () => <div aria-busy="true" className="h-96" />,
});

/** Rendered once in the app layout while Plan is on. */
export function PlanSheetHost({ today }: { today: IsoDate }) {
  const { request, key } = usePlanSheet();
  return (
    <Sheet
      open={request !== null}
      onClose={closePlanSheet}
      title={request?.mode === "edit" ? "Edit" : "New"}
    >
      {request ? (
        <PlanForm
          key={key}
          request={request}
          today={today}
          onDone={closePlanSheet}
        />
      ) : null}
    </Sheet>
  );
}
