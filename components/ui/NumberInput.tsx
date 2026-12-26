"use client";

import { useRef, useState } from "react";
import { parseDecimal } from "@/lib/food-portions";
import { Input } from "./Field";

type InputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> & { inputMode: "decimal" | "numeric" };

/** Whether text is a non-negative number, or the start of one. */
export const isDecimalText = (text: string) =>
  /^\s*[.,]?\s*$/.test(text) || parseDecimal(text) !== undefined;

/**
 * A number kept as typed, with a dot or a comma. Not `type="number"`, which drops a comma
 * and turns 62,5 into 625. An edit that isn't a number is refused, so the field never shows
 * anything other than what is stored.
 */
export function DecimalInput({
  value,
  onValueChange,
  ...props
}: InputProps & { value: string; onValueChange: (text: string) => void }) {
  return (
    <Input
      dir="ltr"
      autoComplete="off"
      {...props}
      type="text"
      value={value}
      onChange={(e) => {
        if (isDecimalText(e.target.value)) onValueChange(e.target.value);
      }}
    />
  );
}

/**
 * The same for a value that is stored on every change. The typed text ("0,", "42.50") stays
 * while editing. `blank` is what an empty field means: a number, nothing (undefined), or
 * "before", the value it had when editing began, which shows again on leaving the field.
 */
export function NumberInput({
  value,
  onValueChange,
  blank,
  positive = false,
  onFocus,
  onBlur,
  ...props
}: InputProps & {
  value: number | undefined;
  onValueChange: (value: number | undefined) => void;
  blank?: number | "before";
  /** Zero isn't a value here, only the start of one ("0.5"). */
  positive?: boolean;
}) {
  const [edit, setEdit] = useState<{ text: string; value: number | undefined } | null>(null);
  const before = useRef(value);
  const shown = value === undefined || value === blank ? "" : String(value);
  return (
    <DecimalInput
      {...props}
      // Text that no longer matches (a copied value) gives way to the real number.
      value={edit && edit.value === value ? edit.text : shown}
      onFocus={(e) => {
        before.current = value;
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setEdit(null);
        onBlur?.(e);
      }}
      onValueChange={(text) => {
        const typed = parseDecimal(text);
        const next =
          typed === undefined || (positive && typed === 0)
            ? blank === "before"
              ? before.current
              : blank
            : typed;
        setEdit({ text, value: next });
        onValueChange(next);
      }}
    />
  );
}
