/** A message laid out as rows, for a tab in the Google Sheet. */

/** How the sheet should show a column. Dates are "YYYY-MM-DD" in India time; links are URLs. */
export type ColumnType = "text" | "number" | "money" | "date" | "link";
export interface Column {
  name: string;
  type?: ColumnType;
}
export type Cell = string | number | null;
export interface Table {
  columns: Column[];
  rows: Cell[][];
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** "2026-11-30" in India time, or null. */
export const day = (d?: Date | null) => (d ? new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10) : null);

export const pledgeLink = (portalUrl: string, id: { toHexString(): string } | string) =>
  `${portalUrl}#/pledges/${typeof id === "string" ? id : id.toHexString()}`;
