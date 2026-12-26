import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  InfoSection,
  InfoList,
  PlainLanguageNote,
} from "@/components/legal/InfoSection";

export const metadata = {
  title: "מדיניות פרטיות · Fit OS",
};

/**
 * /privacy — "מדיניות פרטיות". A plain-language explanation of how Fit OS
 * handles data as a publicly accessible, local-first app with no accounts. It is purely
 * informational: it reads no storage, calls no API, and changes nothing. The
 * wording is intentionally careful — it describes how the system is built today
 * and avoids absolute privacy guarantees or legal-compliance claims.
 */
export default function PrivacyPage() {
  return (
    <div className="pb-4">
      <PageHeader
        title="מדיניות פרטיות"
        subtitle="איך Fit OS שומרת ומשתמשת בנתונים שלך, בשפה פשוטה"
      />

      <div className="space-y-4">
        <PlainLanguageNote>
          מסמך זה נועד להסביר בשפה פשוטה איך המערכת עובדת. הוא אינו מהווה ייעוץ
          משפטי. Fit OS היא פרויקט אישי שפתוח לשימוש ללא הרשמה. הדברים כאן מתארים
          את מצב המערכת הנוכחי ועשויים להשתנות עם הזמן.
        </PlainLanguageNote>

        <InfoSection title="הנתונים נשמרים קודם כל אצלך במכשיר">
          <p>
            Fit OS בנויה כמערכת מקומית (local-first). המשמעות היא שרוב הנתונים
            האישיים שלך נשמרים כרגע בעיקר על המכשיר שלך, בתוך אחסון מקומי של
            הדפדפן/האפליקציה (localStorage), ולא בשרת מרוחק.
          </p>
          <p>בין השאר נשמרים מקומית:</p>
          <InfoList
            items={[
              "אימונים ותבניות אימון",
              "יומן תזונה וערכי מאקרו",
              "מעקב שתיית מים",
              "תוספים שהגדרת",
              "מדדי גוף: משקל והיקפים",
              "נוכחות וכניסות למכון",
              "הגדרות אישיות והעדפות",
              "קבצי גיבוי שנוצרו במכשיר",
            ]}
          />
        </InfoSection>

        <InfoSection title="מחיקת נתוני הדפדפן עלולה למחוק את המידע">
          <p>
            מכיוון שהמידע נשמר במכשיר, ניקוי נתוני הדפדפן או האפליקציה, מחיקת
            ההתקנה, או שימוש במצב גלישה פרטית עלולים למחוק את הנתונים המקומיים.
          </p>
          <p>
            לכן המערכת בנויה כך שתוכל לייצא{" "}
            <Link href="/backup" className="font-semibold text-accent underline">
              גיבוי
            </Link>{" "}
            — קובץ JSON שמכיל את הנתונים שלך — ולשמור אותו במקום בטוח. אם לא יצרת
            גיבוי, ייתכן שלא נוכל לשחזר מידע שנמחק.
          </p>
        </InfoSection>

        <InfoSection title="אין חשבון ואין התחברות">
          <p>
            המערכת פתוחה לשימוש ללא הרשמה, ללא חשבון וללא סיסמה. אין סנכרון לענן:
            הנתונים האישיים של כושר ותזונה (אימונים, יומן אוכל, מים, תוספים,
            נוכחות במכון ועוד) נשארים בדפדפן שבו הוזנו, ואינם גלויים למבקרים
            אחרים במכשירים אחרים.
          </p>
          <p>
            מי שמשתמש באותו דפדפן ובאותו מכשיר יכול לראות את הנתונים שנשמרו בו,
            ולכן כדאי להימנע משימוש במכשיר משותף.
          </p>
        </InfoSection>

        <InfoSection title="סריקת ברקוד">
          <p>
            המצלמה נפתחת רק אחרי שמפעילים סריקה, ונסגרת כשהברקוד נקרא או כשיוצאים
            מהמסך. Fit OS אינה שומרת את התמונה ואינה שולחת אותה.
          </p>
          <p>
            מוצר שעדיין לא שמור במכשיר מחופש ישירות מהדפדפן שלך במאגר הציבורי Open Food
            Facts. נשלח אליו מספר הברקוד, וכמו בכל גלישה הוא רואה את כתובת ה־IP ואת פרטי
            הדפדפן. יומן האוכל והנתונים האישיים לא נשלחים.
          </p>
        </InfoSection>

        <InfoSection title="סריקת תמונת אוכל וניתוח AI">
          <p>
            התכונה אינה פעילה כרגע ולא נשלחות תמונות. אם תופעל בעתיד ובוחרים
            להשתמש בה, התמונה שנבחרה נשלחת
            למסלול ניתוח בצד השרת לצורך ניתוח בלבד, כדי לבנות טיוטת תזונה לעריכה.
          </p>
          <p>
            המערכת בנויה כך שהתמונה אינה נשמרת באופן מכוון ב־localStorage,
            ב־Supabase, בבסיס נתונים או בדיסק. עם זאת, איננו יכולים להבטיח באופן
            מוחלט מה כל שירות חיצוני עושה עם נתונים, ולכן איננו מתחייבים שהתמונה
            לעולם לא תישמר בשום מקום על ידי אף צד שלישי.
          </p>
          <p>
            תוצאות הניתוח הן הערכה בלבד וטיוטה לעריכה. למידע נוסף ראה{" "}
            <Link
              href="/ai-disclaimer"
              className="font-semibold text-accent underline"
            >
              הבהרת AI ותזונה
            </Link>
            .
          </p>
        </InfoSection>

        <p className="px-1 pt-1 text-center text-[12px] text-faint">
          ראה גם{" "}
          <Link href="/terms" className="font-semibold text-accent underline">
            תנאי שימוש
          </Link>
        </p>
      </div>
    </div>
  );
}
