/** One headline figure with a label and an optional note (PRD M4). */
export function KpiCard({
  label,
  value,
  note,
  badge,
  info,
  strip = false,
}: {
  label: string;
  /** Usually an <InfoRef>, shown after the label. */
  info?: React.ReactNode;
  value: string;
  note?: React.ReactNode;
  /** Short text next to the value, e.g. the RAG band (never colour alone). */
  badge?: React.ReactNode;
  /** One cell of a figures strip (LendingScreen, ADR-086): no own border, the strip divides. */
  strip?: boolean;
}) {
  return (
    <div
      className={
        strip
          ? "flex flex-col gap-1 px-5 py-4"
          : "flex flex-col gap-1 rounded-md border border-border p-4"
      }
    >
      <dt className="flex items-center gap-1.5 text-xs tracking-wide text-muted-foreground">
        {label}
        {info}
      </dt>
      <dd className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
        {badge}
      </dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}
