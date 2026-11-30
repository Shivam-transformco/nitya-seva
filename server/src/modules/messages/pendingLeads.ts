import type { Frequency, Likelihood, PledgeStatus } from "../../domain/types.js";
import { endOfIstDay } from "../../lib/dates.js";
import * as pledgesRepo from "../pledges/pledges.repository.js";
import * as sevaksRepo from "../sevaks/sevaks.repository.js";
import * as usersRepo from "../users/users.repository.js";
import { count, longDate, plain, rupees, shortDate } from "./messages.format.js";

/** Pledges still to be closed: everything not yet giving and not given up on. */
export const PENDING_STATUSES: PledgeStatus[] = ["new", "contacted", "paused", "cancelled"];

export interface Lead {
  name: string;
  amount: number;
  frequency: Frequency;
  monthly: number;
  status: PledgeStatus;
  likelihood?: Likelihood;
  nextFollowUpAt?: Date;
  followUpReason?: string;
  /** null when nobody is assigned. */
  assignee: { name: string; active: boolean } | null;
}

const LEVELS: Record<Likelihood, string> = { very_likely: "Very likely", likely: "Likely", unsure: "Unsure", unlikely: "Unlikely" };
/** Best prospects first; not judged yet sits above the unlikely ones so it gets looked at. */
const RANK: Record<Likelihood | "none", number> = { very_likely: 0, likely: 1, unsure: 2, none: 3, unlikely: 4 };
const PER: Record<Frequency, string> = { Monthly: "/month", Quarterly: "/quarter", "Half-yearly": "/half-year", Yearly: "/year", "One-time": " once" };
const STATUS_TAG: Partial<Record<PledgeStatus, string>> = { paused: "Paused", cancelled: "Had stopped" };

const amountOf = (l: Lead) => (l.amount > 0 ? `${rupees(l.amount)}${PER[l.frequency]}` : "amount not decided");

function line(l: Lead, when?: string) {
  return [plain(l.name), l.likelihood ? LEVELS[l.likelihood] : "Not set", amountOf(l), STATUS_TAG[l.status], when].filter(Boolean).join(" · ");
}

const byProspect = (a: Lead, b: Lead) => RANK[a.likelihood ?? "none"] - RANK[b.likelihood ?? "none"] || b.monthly - a.monthly;

/** The message itself, kept apart from the database so it's easy to test and to reword. */
export function formatPendingLeads(leads: Lead[], now: Date, portalUrl: string): string {
  const today = endOfIstDay(now);
  const isDue = (l: Lead) => !l.nextFollowUpAt || l.nextFollowUpAt <= today;
  const title = `*Nitya Seva – pledges to close*\n${longDate(now)}`;
  if (!leads.length) return `${title}\n\nNo pledges waiting to be closed. Everyone has been confirmed or closed.`;

  const due = leads.filter(isDue);
  const levels = (["very_likely", "likely", "unsure", "unlikely"] as const)
    .map((k) => [LEVELS[k], leads.filter((l) => l.likelihood === k).length] as const)
    .concat([["Not set", leads.filter((l) => !l.likelihood).length]])
    .filter(([, n]) => n > 0)
    .map(([label, n]) => `${label} ${n}`);
  const unassigned = leads.filter((l) => !l.assignee).length;
  const summary = [
    `• ${count(leads.length, "pledge")} to close, up to ${rupees(leads.reduce((s, l) => s + l.monthly, 0))} a month`,
    `• ${due.length} to contact now, ${leads.length - due.length} with a follow-up date ahead`,
    `• ${levels.join(" · ")}`,
    unassigned && `• ${count(unassigned, "pledge")} not assigned to anyone`,
  ].filter(Boolean);

  const groups = new Map<string, Lead[]>();
  for (const l of leads) {
    const key = l.assignee ? plain(l.assignee.name) + (l.assignee.active ? "" : " (inactive)") : "";
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const people = [...groups.entries()].sort(([a, x], [b, y]) => (a === "") !== (b === "") ? (a === "" ? 1 : -1) : y.length - x.length || a.localeCompare(b));

  const sections = people.map(([who, list]) => {
    const now = list.filter(isDue).sort(byProspect);
    const later = list.filter((l) => !isDue(l)).sort((a, b) => a.nextFollowUpAt!.getTime() - b.nextFollowUpAt!.getTime());
    const out = [`*${who || "Not assigned yet"}* – ${list.length} to close`];
    if (now.length) {
      out.push("_Contact now_");
      now.forEach((l, i) => out.push(`${i + 1}. ${line(l, l.nextFollowUpAt && `was due ${shortDate(l.nextFollowUpAt)}`)}`));
    }
    if (later.length) {
      out.push("_Follow-up date ahead_");
      later.forEach((l) => {
        const reason = l.followUpReason ? ` (${plain(l.followUpReason)})` : "";
        out.push(`• ${line(l, `${shortDate(l.nextFollowUpAt!)}${reason}`)}`);
      });
    }
    return out.join("\n");
  });

  return [title, `*Summary*\n${summary.join("\n")}`, ...sections, `Numbers and details: ${portalUrl}`].join("\n\n");
}

export async function pendingLeads(now: Date, portalUrl: string): Promise<string> {
  const [pledges, users] = await Promise.all([pledgesRepo.listByStatus(PENDING_STATUSES), usersRepo.list()]);
  const sevaks = await sevaksRepo.findByIds(pledges.map((p) => p.sevakId));
  const people = new Map(users.map((u) => [u._id.toHexString(), u]));
  const leads = pledges.map((p): Lead => {
    const user = p.assignedTo && people.get(p.assignedTo.toHexString());
    return {
      name: sevaks.get(p.sevakId.toHexString())?.name ?? "Unknown",
      amount: p.amount,
      frequency: p.frequency,
      monthly: p.monthly ?? p.amount,
      status: p.status,
      likelihood: p.likelihood,
      nextFollowUpAt: p.nextFollowUpAt,
      followUpReason: p.followUpReason,
      assignee: user ? { name: user.name, active: user.active } : null,
    };
  });
  return formatPendingLeads(leads, now, portalUrl);
}
