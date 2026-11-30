/** Helpers for messages pasted into WhatsApp, which reads *bold* and _italic_ and nothing else. */

const IST = "Asia/Kolkata";

/** Names go between * and _ markers, so those characters would break the formatting. */
export const plain = (s: string) => s.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim();

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** "5 Dec" */
export const shortDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: IST });

/** "Mon, 30 Nov 2026" */
export const longDate = (d: Date) =>
  `${d.toLocaleDateString("en-IN", { weekday: "short", timeZone: IST })}, ${shortDate(d)} ${d.toLocaleDateString("en-IN", { year: "numeric", timeZone: IST })}`;

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
