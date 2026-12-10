"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState, useTransition } from "react";

import { setupMoney } from "@/app/(app)/money/actions";
import { Field, inputClass } from "@/components/ui/field";
import { parseAmountCents, parseWholeEuros } from "@/lib/money/amount";
import {
  CATEGORY_NAME_MAX,
  type CategoryColor,
  firstFreeColor,
  OTHER_COLOR,
  STARTER_CATEGORIES,
} from "@/lib/money/categories";

import { MoneyLabel } from "./money-header";
import { ColorDot } from "./pill";

type Row = { key: number; name: string; color: CategoryColor };

/**
 * First-time setup (no design; the style of 23b): usual salary, savings and payday, and
 * the starter categories, each renamable or removable. Finish opens Salary arrived.
 */
export function SetupForm() {
  const id = useId();
  const router = useRouter();
  const [salary, setSalary] = useState("");
  const [savings, setSavings] = useState("");
  const [payday, setPayday] = useState("25");
  const [rows, setRows] = useState<Row[]>(() =>
    STARTER_CATEGORIES.map((category, index) => ({ key: index, ...category })),
  );
  const [nextKey, setNextKey] = useState(STARTER_CATEGORIES.length);
  const [error, setError] = useState<{ field: string; message: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();

  function rename(key: number, name: string) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, name } : row)),
    );
  }

  function addRow() {
    setRows((current) => [
      ...current,
      {
        key: nextKey,
        name: "",
        color: firstFreeColor([...current, { color: OTHER_COLOR }]),
      },
    ]);
    setNextKey((key) => key + 1);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const salaryCents = parseAmountCents(salary);
    const savingsCents = savings.trim() === "" ? 0 : parseWholeEuros(savings);
    const day = Number(payday);
    if (salaryCents === null)
      return setError({
        field: "salary",
        message: "Enter your usual salary, like 2600.",
      });
    if (savingsCents === null || savingsCents > salaryCents)
      return setError({
        field: "savings",
        message: "Enter what you put aside, up to the salary (0 for none).",
      });
    if (!Number.isInteger(day) || day < 1 || day > 31)
      return setError({ field: "payday", message: "Pick a day from 1 to 31." });
    const categories = rows
      .map((row) => ({
        name: row.name.replace(/\s+/g, " ").trim(),
        color: row.color,
      }))
      .filter((row) => row.name !== "");
    const names = categories.map((row) => row.name.toLowerCase());
    if (new Set(names).size !== names.length || names.includes("other"))
      return setError({
        field: "categories",
        message: "Each category needs its own name (Other is already there).",
      });
    setError(null);
    startTransition(async () => {
      const result = await setupMoney({
        usualSalaryCents: salaryCents,
        usualSavingsCents: savingsCents,
        paydayDay: day,
        categories,
      });
      if (!result.ok) {
        setError({ field: "form", message: result.error });
        return;
      }
      router.push("/money/salary");
    });
  }

  const fieldError = (field: string) =>
    error?.field === field ? error.message : undefined;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Money works in pay periods: each starts the day your salary arrives.
        Planned spending = salary − what you put aside.
      </p>
      <Field
        label="USUAL SALARY (€)"
        htmlFor={`${id}-salary`}
        error={fieldError("salary")}
      >
        <input
          id={`${id}-salary`}
          inputMode="decimal"
          autoComplete="off"
          value={salary}
          onChange={(event) => setSalary(event.target.value)}
          aria-invalid={fieldError("salary") ? true : undefined}
          className={inputClass}
        />
      </Field>
      <Field
        label="USUAL SAVINGS PER PAYDAY (€)"
        htmlFor={`${id}-savings`}
        error={fieldError("savings")}
      >
        <input
          id={`${id}-savings`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={savings}
          onChange={(event) => setSavings(event.target.value)}
          aria-invalid={fieldError("savings") ? true : undefined}
          className={inputClass}
        />
      </Field>
      <Field
        label="USUAL PAYDAY (DAY OF THE MONTH)"
        htmlFor={`${id}-payday`}
        error={fieldError("payday")}
      >
        <select
          id={`${id}-payday`}
          value={payday}
          onChange={(event) => setPayday(event.target.value)}
          className={inputClass}
        >
          {Array.from({ length: 31 }, (_, index) => String(index + 1)).map(
            (day) => (
              <option key={day} value={day}>
                {day === "31" ? "31 (or the month's last day)" : day}
              </option>
            ),
          )}
        </select>
      </Field>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2">
          <MoneyLabel>Categories</MoneyLabel>
        </legend>
        {rows.map((row, index) => (
          <div
            key={row.key}
            className="flex min-h-14 items-center gap-3 border-b border-border"
          >
            <ColorDot color={row.color} size={14} />
            <input
              aria-label={`Category ${index + 1} name`}
              value={row.name}
              maxLength={CATEGORY_NAME_MAX}
              onChange={(event) => rename(row.key, event.target.value)}
              autoComplete="off"
              className="h-11 min-w-0 flex-1 rounded-[10px] bg-transparent px-1 text-base font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
            />
            <button
              type="button"
              aria-label={`Remove ${row.name || "category"}`}
              onClick={() =>
                setRows((current) => current.filter((r) => r.key !== row.key))
              }
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        ))}
        <div className="flex min-h-14 items-center gap-3 border-b border-border">
          <ColorDot color={OTHER_COLOR} size={14} />
          <span className="flex-1 px-1 text-base font-semibold">Other</span>
          <span className="pr-1 text-xs text-muted-foreground">
            Always there
          </span>
        </div>
        <button
          type="button"
          onClick={addRow}
          className="mt-2 flex h-12 items-center justify-center gap-2 rounded-[14px] border border-dashed border-track text-[15px] font-semibold"
        >
          <Plus size={18} aria-hidden="true" />
          Add category
        </button>
        {fieldError("categories") ? (
          <p className="text-xs text-destructive">{fieldError("categories")}</p>
        ) : null}
      </fieldset>

      {fieldError("form") ? (
        <p role="alert" className="text-sm text-destructive">
          {fieldError("form")}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-13.5 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
      >
        Finish
      </button>
    </form>
  );
}
