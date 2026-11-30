import { env } from "../../config/env.js";
import { notFound } from "../../lib/errors.js";
import { pendingLeads } from "./pendingLeads.js";

/**
 * Updates staff paste into the team's WhatsApp group. Each is ready-to-send text, fetched from the
 * portal or by an iPhone Shortcut. A new kind of update is a new entry here.
 */
const MESSAGES = {
  "pending-leads": {
    title: "Pledges to close",
    description: "Everyone not confirmed yet, by who's following up: who to contact now and who has a date ahead.",
    render: pendingLeads,
  },
} satisfies Record<string, { title: string; description: string; render: (now: Date, portalUrl: string) => Promise<string> }>;

type Kind = keyof typeof MESSAGES;

export const list = () => Object.entries(MESSAGES).map(([kind, m]) => ({ kind, title: m.title, description: m.description }));

export async function render(kind: string, now = new Date()) {
  if (!Object.hasOwn(MESSAGES, kind)) throw notFound("Message");
  const message = MESSAGES[kind as Kind];
  const portalUrl = `${env().ALLOWED_ORIGINS[0]}/portal/`;
  return { kind, title: message.title, text: await message.render(now, portalUrl) };
}
