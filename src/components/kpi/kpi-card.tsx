/** One headline figure with a label and an optional note (PRD M4). */
export function KpiCard({
  label,
  value,
  note,
  badge,
}: {
  label: string;
  value: string;
  note?: React.ReactNode;
  /** Short text next to the value, e.g. the RAG band (never colour alone). */
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border p-4">
      <dt className="text-xs tracking-wide text-muted-foreground">{label}</dt>
      <dd className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
        {badge}
      </dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}
