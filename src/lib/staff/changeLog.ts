import { z } from "zod";
import { dateTimeInIndia } from "@/lib/dates";

// Turns change-log rows (public.change_log) into plain sentences for the
// super admin's "Change log" screen.

export const changeLogRowSchema = z.object({
  id: z.coerce.string(),
  changed_at: z.string(),
  changed_by: z.string(),
  action: z.enum(["added", "changed", "removed"]),
  table_name: z.string(),
  record_id: z.string(),
  details: z.record(z.string(), z.unknown()),
});

export type ChangeLogRow = z.infer<typeof changeLogRowSchema>;

export type ChangeLogText = {
  actions: Record<ChangeLogRow["action"], string>;
  tables: Record<string, string>;
  fields: Record<string, string>;
  values: Record<string, Record<string, string>>;
  hidden: string;
  empty: string;
};

export type ChangeLogEntry = { id: string; when: string; who: string; summary: string; lines: string[] };

const changeSchema = z.union([
  z.object({ hidden: z.literal(true) }),
  z.object({ from: z.unknown(), to: z.unknown() }),
]);

/** Wording for "table.field" wins over wording for "field" alone. */
function showValue(table: string, field: string, value: unknown, text: ChangeLogText): string {
  if (value === null || value === undefined || value === "") return text.empty;
  const key = String(value);
  return text.values[`${table}.${field}`]?.[key] ?? text.values[field]?.[key] ?? key;
}

/**
 * One row as a sentence. `names` gives a readable name for a record (e.g. a
 * staff member's name) when the row itself does not carry one.
 */
export function describeChange(
  row: ChangeLogRow,
  text: ChangeLogText,
  names: Record<string, string> = {},
): ChangeLogEntry {
  const table = row.table_name;
  const known = (field: string) => `${table}.${field}` in text.fields || field in text.fields;
  const fieldLabel = (field: string) => text.fields[`${table}.${field}`] ?? text.fields[field] ?? field;
  const show = (field: string, value: unknown) => showValue(table, field, value, text);
  const subject =
    names[row.record_id] ?? (typeof row.details.name === "string" ? row.details.name : `#${row.record_id}`);
  const lines = Object.entries(row.details).flatMap(([field, value]): string[] => {
    if (!known(field)) return [];
    if (row.action !== "changed") return [`${fieldLabel(field)}: ${show(field, value)}`];
    const change = changeSchema.safeParse(value);
    if (!change.success) return [];
    if ("hidden" in change.data) return [`${fieldLabel(field)}: ${text.hidden}`];
    return [
      `${fieldLabel(field)}: ${show(field, change.data.from)} → ${show(field, change.data.to)}`,
    ];
  });
  return {
    id: row.id,
    when: dateTimeInIndia(row.changed_at),
    who: row.changed_by,
    summary: `${text.actions[row.action]} ${text.tables[row.table_name] ?? row.table_name}: ${subject}`,
    lines,
  };
}
