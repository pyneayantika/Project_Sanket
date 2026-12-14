import { RUPEES_PER_CRORE } from "@/config/coefficients";
import { formatCrore } from "@/lib/format";

const RAG = [
  { label: "Green", detail: "below 40", swatch: "bg-rag-green" },
  { label: "Amber", detail: "40–70", swatch: "bg-rag-amber" },
  { label: "Red", detail: "above 70", swatch: "bg-rag-red" },
] as const;

export function Footer() {
  return (
    <footer className="border-t border-border px-6 py-8 text-xs leading-5 text-muted-foreground lg:px-10">
      <p className="max-w-3xl text-foreground">
        Illustrative prototype. Coefficients not validated. Not regulatory,
        credit or investment advice.
      </p>
      <ul className="mt-4 flex flex-wrap gap-3" aria-label="Hazard bands">
        {RAG.map((band) => (
          <li key={band.label} className="flex items-center gap-2">
            <span
              className={`inline-block size-2.5 rounded-full ${band.swatch}`}
              aria-hidden="true"
            />
            <span className="text-foreground">
              {band.label}{" "}
              <span className="tabular-nums text-muted-foreground">
                {band.detail}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-3xl">
        India Meteorological Department (IMD) · Copernicus ERA5 · NOAA IBTrACS ·
        NASA NEX-GDDP-CMIP6 · NGFS · Weather data by{" "}
        <a
          className="underline decoration-border underline-offset-2"
          href="https://open-meteo.com"
        >
          Open-Meteo.com
        </a>{" "}
        (CC BY 4.0).
      </p>
      <p className="mt-3 tabular-nums">
        Display unit {formatCrore(RUPEES_PER_CRORE)}.
      </p>
    </footer>
  );
}
