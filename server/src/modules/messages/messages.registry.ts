import { env } from "../../config/env.js";
import { notFound } from "../../lib/errors.js";
import type { Table } from "./messages.table.js";
import { formatPendingLeads, loadPendingLeads, pendingLeadsTable } from "./pendingLeads.js";

interface Message<Data> {
  title: string;
  description: string;
  /** Reads what the message is about, once for both the text and the table. */
  load: () => Promise<Data>;
  /** Ready-to-send WhatsApp text. */
  text: (data: Data, now: Date, portalUrl: string) => string;
  /** The same as rows, for its tab in the Google Sheet. */
  table: (data: Data, now: Date, portalUrl: string) => Table;
}

const message = <Data>(m: Message<Data>) => m;

/**
 * Updates for the team: WhatsApp text (from the portal or an iPhone Shortcut) and a tab in the
 * Google Sheet. A new kind of update is a new entry here.
 */
const MESSAGES = {
  "pending-leads": message({
    title: "Pledges to close",
    description: "Everyone not confirmed yet, by who's following up: who to contact now and who has a date ahead.",
    load: loadPendingLeads,
    text: formatPendingLeads,
    table: pendingLeadsTable,
  }),
};

type Kind = keyof typeof MESSAGES;
const KINDS = Object.keys(MESSAGES) as Kind[];

const portalUrl = () => `${env().ALLOWED_ORIGINS[0]}/portal/`;

function find(kind: string) {
  if (!Object.hasOwn(MESSAGES, kind)) throw notFound("Message");
  return MESSAGES[kind as Kind] as Message<unknown>;
}

export const list = () => KINDS.map((kind) => ({ kind, title: MESSAGES[kind].title, description: MESSAGES[kind].description }));

export async function render(kind: string, now = new Date()) {
  const m = find(kind);
  return { kind, title: m.title, text: m.text(await m.load(), now, portalUrl()) };
}

/** Every message as a table, titled, in the order above. */
export async function tables(now = new Date()) {
  return Promise.all(
    KINDS.map(async (kind) => {
      const m = find(kind);
      return { name: m.title, ...m.table(await m.load(), now, portalUrl()) };
    }),
  );
}
