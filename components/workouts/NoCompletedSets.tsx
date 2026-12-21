/** Marks a saved workout in which nothing was recorded as done. */
export function NoCompletedSets() {
  return (
    <span className="inline-flex rounded-full bg-amber-500/15 px-2 py-1 text-[11.5px] font-semibold leading-none text-amber-800 dark:text-amber-300">
      אין סטים שסומנו כבוצעו
    </span>
  );
}
