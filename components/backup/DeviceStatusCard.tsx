"use client";

import { useState } from "react";
import { requestPersistence, useOfflineStatus, type StorageMode } from "@/lib/offline-status";
import { Card } from "@/components/ui/Card";

const STORAGE: Record<StorageMode, { value: string; hint: string }> = {
  persistent: {
    value: "מופעל",
    hint: "הדפדפן לא ימחק את הנתונים מעצמו כדי לפנות מקום. מחיקת נתוני האתר עדיין תמחק אותם.",
  },
  temporary: {
    value: "לא אושר",
    hint: "הדפדפן עלול למחוק את הנתונים אם המקום במכשיר נגמר. התקנת האפליקציה וגיבוי קבוע עוזרים.",
  },
  unsupported: {
    value: "לא נתמך",
    hint: "הדפדפן הזה לא מאפשר לבקש שמירה קבועה, ולכן כדאי לגבות.",
  },
};

/** What this browser really promises, not what was asked of it. */
export function DeviceStatusCard() {
  const status = useOfflineStatus();
  const [asked, setAsked] = useState(false);
  if (!status) return null;
  const storage = STORAGE[status.storage];
  return (
    <Card data-testid="device-status" className="space-y-2 text-[13px]">
      <p className="flex justify-between gap-3">
        <span className="font-bold text-foreground">שימוש בלי חיבור</span>
        <span className="font-semibold text-muted">{status.ready ? "מוכן" : "עדיין לא מוכן"}</span>
      </p>
      <p className="flex justify-between gap-3">
        <span className="font-bold text-foreground">אחסון קבוע</span>
        <span className="font-semibold text-muted">{storage.value}</span>
      </p>
      <p className="text-[12.5px] leading-relaxed text-muted">{storage.hint}</p>
      {status.storage === "temporary" && (
        <button
          type="button"
          onClick={() => void requestPersistence().then(() => setAsked(true))}
          className="tap min-h-11 font-semibold text-accent"
        >
          {asked ? "הדפדפן לא אישר. לבקש שוב" : "בקשת אחסון קבוע"}
        </button>
      )}
    </Card>
  );
}
