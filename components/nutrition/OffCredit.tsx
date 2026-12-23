import { ODBL_URL, productUrl } from "@/lib/open-food-facts";

/** The attribution ODbL asks for, wherever a product's data is shown. */
export function OffCredit({ barcode, corrected }: { barcode: string; corrected?: boolean }) {
  const link = "font-semibold underline";
  return (
    <p data-testid="off-credit" className="text-[11.5px] leading-relaxed text-muted">
      המידע מ־
      <a href={productUrl(barcode)} target="_blank" rel="noopener noreferrer" className={link}>
        Open Food Facts
      </a>
      , ברישיון{" "}
      <a href={ODBL_URL} target="_blank" rel="noopener noreferrer" className={link}>
        ODbL
      </a>
      {corrected && ", עם תיקונים שלך"}
    </p>
  );
}
