"use client";

import { cn } from "@/lib/utils";
import { NumberInput } from "@/components/ui/NumberInput";

/** Scroll margins that clear the app header, and the dock at its current height. */
export const SCROLL_CLEAR =
  "scroll-mt-20 scroll-mb-[calc(var(--bottom-nav-height)+16px+var(--scroll-top-lift,64px))]";

/** A weight or reps field. Empty means 0. */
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
  return (
    <NumberInput
      {...props}
      placeholder="0"
      value={value}
      blank={0}
      onFocus={(e) => e.target.select()}
      onValueChange={(next) => onValueChange(next ?? 0)}
      className={cn(
        SCROLL_CLEAR,
        "h-11! rounded-xl! px-1! text-center text-[17px]! font-bold tabular-nums placeholder:font-medium",
        completed && "border-transparent! bg-transparent!",
      )}
    />
  );
}
