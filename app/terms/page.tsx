import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  InfoSection,
  InfoList,
  PlainLanguageNote,
} from "@/components/legal/InfoSection";

export const metadata = {
  title: "תנאי שימוש · Fit OS",
};

/**
 * /terms — "תנאי שימוש". A calm, plain-language note about what Fit OS is
 * today: a personal project, open without an account. It sets expectations (bugs, change,
 * keep backups) and is explicit that the app is not medical / nutrition /
 * fitness advice. No aggressive legal language, no behaviour changes.
 */
export default function TermsPage() {
  return (
    <div className="pb-4">
      <PageHeader
        title="תנאי שימוש"
        subtitle="כמה דברים חשובים לדעת על השימוש במערכת"
      />

      <div className="space-y-4">
        <PlainLanguageNote>
          מסמך זה נועד להסביר בשפה פשוטה איך המערכת עובדת ומה כדאי לדעת לפני
          השימוש. הוא אינו מהווה ייעוץ משפטי.
        </PlainLanguageNote>

        <InfoSection title="המערכת בפיתוח מתמשך">
          <p>
            Fit OS היא מערכת אישית בפיתוח מתמשך. אנחנו משתדלים שהכל יעבוד טוב,
            אבל ייתכנו באגים, תקלות, תכונות חסרות, אובדן נתונים או חישובים לא
            מדויקים.
          </p>
          <p>
            המערכת עשויה להשתנות עם הזמן — תכונות יכולות להתווסף, להשתנות או
            להיעלם.
          </p>
        </InfoSection>

        <InfoSection title="שמור גיבויים">
          <p>
            כדי להפחית סיכון לאובדן מידע, מומלץ לשמור גיבוי מעת לעת דרך תכונת{" "}
            <Link href="/backup" className="font-semibold text-accent underline">
              הגיבוי והשחזור
            </Link>
            . כך תוכל לשחזר את הנתונים שלך גם אם משהו משתבש.
          </p>
        </InfoSection>

        <InfoSection title="המערכת היא כלי למעקב אישי בלבד">
          <p>
            Fit OS נועדה לעזור לך לעקוב ולארגן מידע אישי על אימונים ותזונה. היא
            אינה תחליף לייעוץ מקצועי, וזה לא:
          </p>
          <InfoList
            items={[
              "ייעוץ רפואי",
              "ייעוץ תזונתי",
              "אימון או הדרכת כושר אישית",
              "אבחון או טיפול",
            ]}
          />
          <p>
            לכל החלטה שקשורה לבריאות, תזונה או אימון — כדאי להשתמש בשיקול דעת
            ולהתייעץ עם איש מקצוע מוסמך.
          </p>
        </InfoSection>

        <InfoSection title="מידע על מוצרים">
          <p>
            פרטי מוצרים שנסרקו מגיעים מ־
            <a
              href="https://world.openfoodfacts.org"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-accent underline"
            >
              Open Food Facts
            </a>
            , מאגר שיתופי ברישיון{" "}
            <a
              href="https://opendatacommons.org/licenses/odbl/1-0/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-accent underline"
            >
              Open Database License (ODbL)
            </a>
            . ייתכנו בהם טעויות, ולכן יש לבדוק אותם מול התווית.
          </p>
        </InfoSection>

        <InfoSection title="גישה למערכת">
          <p>
            Fit OS היא פרויקט אישי שפתוח כרגע לשימוש ללא הרשמה או התחברות. אין
            התחייבות לזמינות רציפה של המערכת, ואופן הגישה עשוי להשתנות בעתיד.
          </p>
        </InfoSection>

        <InfoSection title="פרטיות ו־AI">
          <p>
            למידע על אופן שמירת הנתונים ראה{" "}
            <Link href="/privacy" className="font-semibold text-accent underline">
              מדיניות פרטיות
            </Link>
            , ולמידע על ניתוח תמונות האוכל ראה{" "}
            <Link
              href="/ai-disclaimer"
              className="font-semibold text-accent underline"
            >
              הבהרת AI ותזונה
            </Link>
            .
          </p>
        </InfoSection>
      </div>
    </div>
  );
}
