import type { ObjectId } from "mongodb";
import { LIKELIHOOD_LABELS, STATUS_LABELS } from "../../domain/labels.js";
import type { Frequency, Likelihood, PledgeStatus } from "../../domain/types.js";
import { endOfIstDay } from "../../lib/dates.js";
import * as pledgesRepo from "../pledges/pledges.repository.js";
import * as sevaksRepo from "../sevaks/sevaks.repository.js";
import * as usersRepo from "../users/users.repository.js";
import { count, longDate, plain, rupees, shortDate } from "./messages.format.js";
import { day, LIKELIHOOD_COLORS, pledgeLink, STATUS_COLORS, type Table } from "./messages.table.js";

/** Pledges still to be closed: new ones and those being talked to. */
export const PENDING_STATUSES: PledgeStatus[] = ["new", "contacted"];

export interface Lead {
  id: ObjectId | string;
  name: string;
  phone: string;
  status: PledgeStatus;
  amount: number;
  frequency: Frequency;
  monthly: number;
  likelihood?: Likelihood;
  nextFollowUpAt?: Date;
  followUpReason?: string;
  lastContactAt?: Date;
  /** null when nobody is assigned. */
  assignee: { name: string; active: boolean } | null;
}

/** Best prospects first; not judged yet sits above the unlikely ones so it gets looked at. */
const RANK: Record<Likelihood | "none", number> = { very_likely: 0, likely: 1, unsure: 2, none: 3, unlikely: 4 };
const PER: Record<Frequency, string> = { Monthly: "/month", Quarterly: "/quarter", "Half-yearly": "/half-year", Yearly: "/year", "One-time": " once" };
const level = (l: Lead) => (l.likelihood ? LIKELIHOOD_LABELS[l.likelihood] : "Not set");
const amountOf = (l: Lead) => (l.amount > 0 ? `${rupees(l.amount)}${PER[l.frequency]}` : "amount not decided");
const byProspect = (a: Lead, b: Lead) => RANK[a.likelihood ?? "none"] - RANK[b.likelihood ?? "none"] || b.monthly - a.monthly;

/**
 * Leads by who's following up (most first, unassigned last), each split into those to contact now
 * (date passed or none set), best prospects first, and those with a date ahead, soonest first.
 */
function byPerson(leads: Lead[], now: Date) {
  const today = endOfIstDay(now);
  const isDue = (l: Lead) => !l.nextFollowUpAt || l.nextFollowUpAt <= today;
  const groups = new Map<string, Lead[]>();
  for (const l of leads) {
    const key = l.assignee ? plain(l.assignee.name) + (l.assignee.active ? "" : " (inactive)") : "";
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  return [...groups.entries()]
    .sort(([a, x], [b, y]) => ((a === "") !== (b === "") ? (a === "" ? 1 : -1) : y.length - x.length || a.localeCompare(b)))
    .map(([who, list]) => ({
      who: who || "Not assigned yet",
      now: list.filter(isDue).sort(byProspect),
      later: list.filter((l) => !isDue(l)).sort((a, b) => a.nextFollowUpAt!.getTime() - b.nextFollowUpAt!.getTime()),
    }));
}

/** The message itself, kept apart from the database so it's easy to test and to reword. */
export function formatPendingLeads(leads: Lead[], now: Date, portalUrl: string): string {
  const title = `*Nitya Seva – pledges to close*\n${longDate(now)}`;
  if (!leads.length) return `${title}\n\nNo pledges waiting to be closed. Everyone has been confirmed or closed.`;

  const people = byPerson(leads, now);
  const due = people.reduce((n, p) => n + p.now.length, 0);
  const levels = (["very_likely", "likely", "unsure", "unlikely"] as const)
    .map((k) => [LIKELIHOOD_LABELS[k], leads.filter((l) => l.likelihood === k).length] as const)
    .concat([["Not set", leads.filter((l) => !l.likelihood).length]])
    .filter(([, n]) => n > 0)
    .map(([label, n]) => `${label} ${n}`);
  const unassigned = leads.filter((l) => !l.assignee).length;
  const unscheduled = leads.filter((l) => !l.nextFollowUpAt).length;
  const summary = [
    `• ${count(leads.length, "pledge")} to close, up to ${rupees(leads.reduce((s, l) => s + l.monthly, 0))} a month`,
    `• ${due} to contact now, ${leads.length - due} with a follow-up date ahead`,
    unscheduled && `• ${count(unscheduled, "pledge")} with no follow-up scheduled`,
    `• ${levels.join(" · ")}`,
    unassigned && `• ${count(unassigned, "pledge")} not assigned to anyone`,
  ].filter(Boolean);

  const line = (l: Lead, when: string) => [plain(l.name), level(l), amountOf(l), when].join(" · ");
  const sections = people.map((p) => {
    const out = [`*${p.who}* – ${p.now.length + p.later.length} to close`];
    if (p.now.length) {
      out.push("_Contact now_");
      p.now.forEach((l, i) => out.push(`${i + 1}. ${line(l, l.nextFollowUpAt ? `was due ${shortDate(l.nextFollowUpAt)}` : "no follow-up scheduled")}`));
    }
    if (p.later.length) {
      out.push("_Follow-up date ahead_");
      p.later.forEach((l) => out.push(`• ${line(l, `${shortDate(l.nextFollowUpAt!)}${l.followUpReason ? ` (${plain(l.followUpReason)})` : ""}`)}`));
    }
    return out.join("\n");
  });

  return [title, `*Summary*\n${summary.join("\n")}`, ...sections, `Numbers and details: ${portalUrl}`].join("\n\n");
}

const FOLLOW_UP = { overdue: "Overdue", unscheduled: "Not scheduled", upcoming: "Upcoming" };

/** The same leads, in the same order, as rows for the sheet. */
export function pendingLeadsTable(leads: Lead[], now: Date, portalUrl: string): Table {
  const row = (who: string, l: Lead, when: string) => [
    who,
    l.name,
    l.phone,
    when,
    day(l.nextFollowUpAt),
    level(l),
    l.amount || null,
    l.frequency,
    l.followUpReason ?? null,
    day(l.lastContactAt),
    STATUS_LABELS[l.status],
    pledgeLink(portalUrl, l.id),
  ];
  return {
    columns: [
      { name: "Following up", width: 170 },
      { name: "Sevak", width: 190 },
      { name: "Phone", width: 130 },
      { name: "Follow-up", width: 115, colors: { [FOLLOW_UP.overdue]: "#f6d4cf", [FOLLOW_UP.unscheduled]: "#fde7bf", [FOLLOW_UP.upcoming]: "#d7ecd6" } },
      { name: "Follow-up date", type: "date", width: 110 },
      { name: "How likely", width: 105, colors: LIKELIHOOD_COLORS },
      { name: "Amount", type: "money", width: 90 },
      { name: "Frequency", width: 95 },
      { name: "Reason", width: 240, wrap: true },
      { name: "Last contact", type: "date", width: 105 },
      { name: "Status", width: 95, colors: STATUS_COLORS },
      { name: "Open", type: "link", width: 60 },
    ],
    rows: byPerson(leads, now).flatMap((p) => [
      ...p.now.map((l) => row(p.who, l, l.nextFollowUpAt ? FOLLOW_UP.overdue : FOLLOW_UP.unscheduled)),
      ...p.later.map((l) => row(p.who, l, FOLLOW_UP.upcoming)),
    ]),
    groupBy: "Following up",
    frozenColumns: 2,
  };
}

export async function loadPendingLeads(): Promise<Lead[]> {
  const [pledges, users] = await Promise.all([pledgesRepo.listByStatus(PENDING_STATUSES), usersRepo.list()]);
  const sevaks = await sevaksRepo.findByIds(pledges.map((p) => p.sevakId));
  const people = new Map(users.map((u) => [u._id.toHexString(), u]));
  return pledges.map((p): Lead => {
    const user = p.assignedTo && people.get(p.assignedTo.toHexString());
    const sevak = sevaks.get(p.sevakId.toHexString());
    return {
      id: p._id,
      name: sevak?.name ?? "Unknown",
      phone: sevak?.phone ?? "",
      status: p.status,
      amount: p.amount,
      frequency: p.frequency,
      monthly: p.monthly ?? p.amount,
      likelihood: p.likelihood,
      nextFollowUpAt: p.nextFollowUpAt,
      followUpReason: p.followUpReason,
      lastContactAt: p.lastContactAt,
      assignee: user ? { name: user.name, active: user.active } : null,
    };
  });
}
