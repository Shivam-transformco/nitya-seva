/** A message laid out as rows, for a tab in the Google Sheet. */

/** How the sheet should show a column. Dates are "YYYY-MM-DD" in India time; links are URLs. */
export type ColumnType = "text" | "number" | "money" | "date" | "link";
export interface Column {
  name: string;
  type?: ColumnType;
  /** Pixels; unset fits the contents. */
  width?: number;
  /** Long text that should wrap within the width. */
  wrap?: boolean;
  /** Cell background by value, so the eye finds what matters. */
  colors?: Record<string, string>;
}
export type Cell = string | number | null;
export interface Table {
  columns: Column[];
  rows: Cell[][];
  /** Rows sharing this column's value are shaded as one block, with a line between blocks. */
  groupBy?: string;
  /** Columns kept in view while scrolling sideways. */
  frozenColumns?: number;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** "2026-11-30" in India time, or null. */
export const day = (d?: Date | null) => (d ? new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10) : null);

export const pledgeLink = (portalUrl: string, id: { toHexString(): string } | string) =>
  `${portalUrl}#/pledges/${typeof id === "string" ? id : id.toHexString()}`;

/** Colours for the portal's labels, matching its badges where it has them. */
export const LIKELIHOOD_COLORS: Record<string, string> = {
  "Already giving": "#cfe8d0",
  "Very likely": "#cfe8d0",
  Likely: "#e6f2dc",
  Unsure: "#fdf1c7",
  Unlikely: "#f6d9d6",
  "Not set": "#ececec",
};

export const STATUS_COLORS: Record<string, string> = {
  New: "#dde8f8",
  Contacted: "#fdf1c7",
  Confirmed: "#cfe8d0",
  Paused: "#ececec",
  Cancelled: "#f6d9d6",
  Lost: "#e2e2e2",
};
