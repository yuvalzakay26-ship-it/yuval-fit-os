/** Shown next to a form's save button, which is then the retry. */
export function SaveError({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p role="alert" className="text-[13px] font-semibold text-red-600 dark:text-red-400">
      השמירה במכשיר נכשלה. אפשר לנסות שוב.
    </p>
  );
}
