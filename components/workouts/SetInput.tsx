"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/Field";

/** Scroll margins that clear the app header, and the dock at its current height. */
export const SCROLL_CLEAR =
  "scroll-mt-20 scroll-mb-[calc(var(--bottom-nav-height)+16px+var(--scroll-top-lift,64px))]";

/** A weight or reps field. Keeps the typed text ("0.", "42.50") while editing. */
export function SetInput({
  value,
  onValueChange,
  completed,
  ...props
}: {
  value: number;
  onValueChange: (value: number) => void;
  completed: boolean;
  inputMode: "decimal" | "numeric";
  "aria-label": string;
}) {
  const [text, setText] = useState<string | null>(null);
  // Text that no longer matches (a copied value) gives way to the real number.
  const typed = text !== null && (Number(text) || 0) === value ? text : null;
  return (
    <Input
      {...props}
      type="number"
      min={0}
      step="any"
      placeholder="0"
      value={typed ?? (value || "")}
      onFocus={(e) => e.target.select()}
      onBlur={() => setText(null)}
      onChange={(e) => {
        setText(e.target.value);
        onValueChange(Math.max(0, Number(e.target.value) || 0));
      }}
      className={cn(
        SCROLL_CLEAR,
        "h-11! rounded-xl! px-1! text-center text-[17px]! font-bold tabular-nums [appearance:textfield] placeholder:font-medium [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        completed && "border-transparent! bg-transparent!",
      )}
    />
  );
}
