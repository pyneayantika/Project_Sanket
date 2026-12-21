import { cn } from "@/lib/utils";

/**
 * One headline figure with a label and an optional note (PRD M4). `lead` is the ink card for
 * the one figure a page leads with (ADR-083). The value is always the first <dd> after the
 * label, so tests and screen readers read label → value.
 */
export function KpiCard({
  label,
  value,
  note,
  badge,
  info,
  visual,
  tone = "default",
}: {
  label: string;
  /** Usually an <InfoRef>, shown after the label. */
  info?: React.ReactNode;
  value: string;
  note?: React.ReactNode;
  /** Short text next to the value, e.g. the RAG band (never colour alone). */
  badge?: React.ReactNode;
  /** A small decorative graphic under the value; its numbers must also be in `note`. */
  visual?: React.ReactNode;
  tone?: "default" | "lead";
}) {
  const lead = tone === "lead";
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-xl border p-5",
        lead
          ? "border-ink bg-ink text-white"
          : "border-border bg-card shadow-[0_1px_2px_rgb(20_32_43/0.04)]",
      )}
    >
      <dt
        className={cn(
          "flex items-center gap-1.5 text-xs tracking-wide",
          lead ? "text-ink-foreground" : "text-muted-foreground",
        )}
      >
        {label}
        {info}
      </dt>
      <dd className="flex items-baseline gap-2">
        <span
          className={cn(
            "font-serif font-semibold tabular-nums",
            lead ? "text-4xl" : "text-[1.7rem] leading-tight",
          )}
        >
          {value}
        </span>
        {badge}
      </dd>
      {visual && (
        <dd aria-hidden className="pt-1">
          {visual}
        </dd>
      )}
      {note && (
        <dd
          className={cn(
            "text-xs leading-5",
            lead ? "text-ink-foreground" : "text-muted-foreground",
          )}
        >
          {note}
        </dd>
      )}
    </div>
  );
}
