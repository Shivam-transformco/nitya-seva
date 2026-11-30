import type { Likelihood, MandateStatus, PaymentMode, PledgeOrigin, PledgeStatus } from "./types.js";
import { GIVING } from "./types.js";

/** Words staff see for stored values, in messages and sheets. The portal has its own copy. */
export const STATUS_LABELS: Record<PledgeStatus, string> = {
  new: "New",
  contacted: "Contacted",
  confirmed: "Confirmed",
  paused: "Paused",
  cancelled: "Cancelled",
  lost: "Lost",
};

export const LIKELIHOOD_LABELS: Record<Likelihood | typeof GIVING, string> = {
  [GIVING]: "Already giving",
  very_likely: "Very likely",
  likely: "Likely",
  unsure: "Unsure",
  unlikely: "Unlikely",
};

export const ORIGIN_LABELS: Record<PledgeOrigin, string> = {
  website: "Website",
  legacy: "Old website form",
  pre_website: "Before the website",
  google_form: "Google Form",
  staff: "Added by staff",
};

export const MODE_LABELS: Record<PaymentMode, string> = { ecs: "ECS / NACH auto-debit", upi_autopay: "UPI AutoPay", manual: "Pays each month" };

export const MANDATE_LABELS: Record<MandateStatus, string> = { submitted: "Form submitted", active: "Active", rejected: "Rejected by bank", cancelled: "Cancelled" };