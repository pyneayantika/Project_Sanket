"use client";
/** Jump to a district by name. Options read "Name, State" because some names repeat. */
import { useId, useMemo, useState } from "react";
import type { DistrictView } from "@/lib/hazard-map";

export function FindDistrict({
  views,
  onSelect,
}: {
  views: ReadonlyMap<string, DistrictView>;
  onSelect: (code: string) => void;
}) {
  const listId = useId();
  const [text, setText] = useState("");
  const [missed, setMissed] = useState(false);
  const options = useMemo(
    () =>
      [...views.values()]
        .map((v) => ({ code: v.code, label: `${v.name}, ${v.state}` }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [views],
  );
  return (
    <form
      role="search"
      className="flex flex-col gap-1 glass-panel rounded-[1.75rem] p-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const q = text.trim().toLowerCase();
        if (!q) return;
        const hit =
          options.find((o) => o.label.toLowerCase() === q) ??
          options.find((o) => o.label.toLowerCase().startsWith(q));
        setMissed(!hit);
        if (hit) onSelect(hit.code);
      }}
    >
      <div className="flex gap-1">
        <input
          type="text"
          list={listId}
          value={text}
          aria-label="Go to a district"
          placeholder="Go to a district"
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
            setMissed(false);
          }}
          className="h-8 w-52 min-w-0 rounded-full bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground"
        />
        <datalist id={listId}>
          {options.map((o) => (
            <option key={o.code} value={o.label} />
          ))}
        </datalist>
        <button
          type="submit"
          className="h-8 rounded-full bg-brand px-4 text-sm font-medium text-brand-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
        >
          Go
        </button>
      </div>
      <p role="status" className="px-2 text-xs empty:hidden">
        {missed ? "No district starts with that name." : ""}
      </p>
    </form>
  );
}
