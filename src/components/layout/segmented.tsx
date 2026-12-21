"use client";
/**
 * A row of mutually exclusive options (ADR-083): native radio inputs under a fieldset, so
 * arrow keys, labels and the disabled state work without custom scripting.
 */
import { cn } from "@/lib/utils";

export function Segmented<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  disabled = false,
  describedBy,
  className,
}: {
  /** Radio group name; also the fieldset's accessible name via the legend. */
  name: string;
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  describedBy?: string;
  className?: string;
}) {
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={describedBy}
      className={cn("flex items-center gap-2", className)}
    >
      <legend className="sr-only">{legend}</legend>
      <span
        aria-hidden
        className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
      >
        {legend}
      </span>
      <span
        className={cn(
          "inline-flex glass rounded-full p-1",
          disabled && "opacity-55",
        )}
      >
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "relative cursor-pointer rounded-full px-3 py-1 text-xs font-medium tabular-nums transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring",
              value === o.value
                ? "bg-ink text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]"
                : "text-muted-foreground hover:text-foreground",
              disabled && "cursor-not-allowed",
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </span>
    </fieldset>
  );
}
