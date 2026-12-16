import { FORBIDDEN_COLUMN_TERMS } from "@/data/templates";

/** Template columns that contain a blocked word but are allowed (district lookup by name). */
const ALLOWED_COLUMNS = new Set(["district_name", "state_name"]);

/**
 * True when an uploaded column name must block the upload (DATA.md §3, TESTING.md V-05):
 * any word of the name, split on spaces, underscores, hyphens and dots (case ignored),
 * is a forbidden term. `district_name` and `state_name` are allowed.
 */
export function isForbiddenColumn(column: string): boolean {
  const normalised = column.trim().toLowerCase();
  if (ALLOWED_COLUMNS.has(normalised.replace(/[\s.-]+/g, "_"))) return false;
  const words = normalised.split(/[\s_.-]+/).filter(Boolean);
  return words.some((word) =>
    (FORBIDDEN_COLUMN_TERMS as readonly string[]).includes(word),
  );
}
