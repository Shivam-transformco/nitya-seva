import { env } from "../../config/env.js";
import { LIKELIHOOD_LABELS, MANDATE_LABELS, MODE_LABELS, ORIGIN_LABELS, STATUS_LABELS } from "../../domain/labels.js";
import { ACTIVE_PLEDGE_STATUSES, PLEDGE_STATUSES, type PledgeDoc } from "../../domain/types.js";
import * as messages from "../messages/messages.registry.js";
import { day, LIKELIHOOD_COLORS, pledgeLink, STATUS_COLORS, type Table } from "../messages/messages.table.js";
import * as paymentsRepo from "../payments/payments.repository.js";
import { originOf } from "../pledges/pledges.rules.js";
import * as pledgesRepo from "../pledges/pledges.repository.js";
import * as sevaksRepo from "../sevaks/sevaks.repository.js";
import * as usersRepo from "../users/users.repository.js";

/** Every genuine pledge, newest first, with everything staff might look up. */
async function pledgesTable(portalUrl: string): Promise<Table> {
  const [pledges, users, paid] = await Promise.all([pledgesRepo.listByStatus([...PLEDGE_STATUSES]), usersRepo.list(), paymentsRepo.totalsByPledge()]);
  const sevaks = await sevaksRepo.findByIds(pledges.map((p) => p.sevakId));
  const names = new Map(users.map((u) => [u._id.toHexString(), u.name]));
  const level = (p: PledgeDoc) => (p.status === "confirmed" ? LIKELIHOOD_LABELS.giving : p.likelihood ? LIKELIHOOD_LABELS[p.likelihood] : null);
  return {
    frozenColumns: 1,
    columns: [
      { name: "Sevak", width: 190 },
      { name: "Phone", width: 130 },
      { name: "Other phones", width: 130 },
      { name: "Email", width: 200 },
      { name: "Status", width: 95, colors: STATUS_COLORS },
      { name: "How likely", width: 110, colors: LIKELIHOOD_COLORS },
      { name: "Amount", type: "money" },
      { name: "Frequency" },
      { name: "Per month", type: "money" },
      { name: "Assigned to" },
      { name: "Next follow-up", type: "date" },
      { name: "Follow-up reason", width: 220, wrap: true },
      { name: "Last contact", type: "date" },
      { name: "Received so far", type: "money" },
      { name: "Last payment", type: "date" },
      { name: "Pays by" },
      { name: "Mandate status" },
      { name: "Mandate bank" },
      { name: "Mandate reference" },
      { name: "Debit day", type: "number" },
      { name: "Paused until", type: "date" },
      { name: "Came from" },
      { name: "Giving since" },
      { name: "Seva" },
      { name: "On public counter" },
      { name: "Their message", width: 280, wrap: true },
      { name: "Created", type: "date" },
      { name: "Open", type: "link", width: 60 },
    ],
    rows: pledges
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((p) => {
        const s = sevaks.get(p.sevakId.toHexString());
        const money = paid.get(p._id.toHexString());
        const setup = p.paymentSetup;
        return [
          s?.name ?? "Unknown",
          s?.phone ?? null,
          s?.otherPhones?.join(", ") || null,
          s?.email || null,
          STATUS_LABELS[p.status],
          level(p),
          p.amount || null,
          p.frequency,
          (p.monthly ?? p.amount) || null,
          p.assignedTo ? (names.get(p.assignedTo.toHexString()) ?? "Unknown") : null,
          day(p.nextFollowUpAt),
          p.followUpReason ?? null,
          day(p.lastContactAt),
          money?.total ?? null,
          day(money?.last),
          setup ? MODE_LABELS[setup.mode] : null,
          setup?.mandate ? MANDATE_LABELS[setup.mandate.status] : null,
          setup?.mandate?.bank || null,
          setup?.mandate?.reference || null,
          setup?.mandate?.debitDay ?? null,
          day(p.pausedUntil),
          ORIGIN_LABELS[originOf(p)],
          p.givingSince ?? null,
          p.seva,
          !p.hiddenFromCounter && ACTIVE_PLEDGE_STATUSES.includes(p.status) ? "Yes" : "No",
          p.message || null,
          day(p.createdAt),
          pledgeLink(portalUrl, p._id),
        ];
      }),
  };
}

/** Tabs for the Google Sheet: all pledges first, then one per message. */
export async function tabs(now = new Date()) {
  const portalUrl = `${env().ALLOWED_ORIGINS[0]}/portal/`;
  const [pledges, rest] = await Promise.all([pledgesTable(portalUrl), messages.tables(now)]);
  return { updatedAt: now, tabs: [{ name: "Pledges", ...pledges }, ...rest] };
}