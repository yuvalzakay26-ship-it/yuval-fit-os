import Link from "next/link";
import { cn } from "@/lib/utils";
import { ChevronIcon } from "./icons";

type CardVariant = "default" | "raised" | "flat";

const VARIANTS: Record<CardVariant, string> = {
  // Standard surface card with soft layered shadow.
  default: "bg-surface border border-border shadow-soft",
  // More elevated, for hero / featured content.
  raised: "bg-surface-raised border border-border shadow-float",
  // Quiet inset, no shadow — for nested groupings.
  flat: "bg-surface-2 border border-border",
};

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

export function Card({
  variant = "default",
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn("rounded-2xl p-4", VARIANTS[variant], className)}
      {...props}
    >
      {children}
    </div>
  );
}

/** Compact card heading: module icon, title, optional extras, link to the full screen. */
export function CardHeader({
  icon,
  title,
  accent,
  href,
  linkLabel,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  /** CSS colour for the icon, e.g. `var(--accent-water)`. */
  accent: string;
  href: string;
  /** Accessible name of the link, which shows only a chevron. */
  linkLabel: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <span style={{ color: accent }}>{icon}</span>
      <h2 className="flex-1 text-[15px] font-bold text-foreground">{title}</h2>
      {children}
      <Link
        href={href}
        aria-label={linkLabel}
        className="tap -my-2.5 -me-2.5 flex h-10 w-10 items-center justify-center rounded-full text-muted"
      >
        <ChevronIcon className="h-4 w-4 rotate-180" />
      </Link>
    </div>
  );
}

export function CardTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn(
        "text-[15px] font-semibold tracking-tight text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardLabel({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        "text-[11px] font-semibold uppercase tracking-[0.08em] text-faint",
        className,
      )}
      {...props}
    >
      {children}
    </p>
  );
}
