"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/PageHeader";
import { RefreshIcon } from "@/components/ui/icons";

/** The address stays that of the page asked for, so loading it again opens that page. */
const reload = () => window.location.reload();

export function OfflineView() {
  useEffect(() => {
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, []);

  return (
    <EmptyState
      icon={<RefreshIcon className="h-6 w-6" />}
      title="המסך הזה לא זמין בלי חיבור"
      description="הנתונים שלך שמורים במכשיר, והמסכים הראשיים זמינים מהתפריט למטה."
      action={<Button onClick={reload}>ניסיון נוסף</Button>}
    />
  );
}
