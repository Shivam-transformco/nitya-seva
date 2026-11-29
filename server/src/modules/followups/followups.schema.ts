import { z } from "zod";
import { FOLLOWUP_OUTCOMES, LOGGABLE_CHANNELS } from "../../domain/types.js";

export const createFollowupBody = z
  .object({
    channel: z.enum(LOGGABLE_CHANNELS),
    outcome: z.enum(FOLLOWUP_OUTCOMES),
    note: z.string().trim().max(2000).default(""),
    nextFollowUpAt: z.coerce.date().optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((b) => b.outcome !== "callback" || b.nextFollowUpAt, {
    message: "choose when to call back",
    path: ["nextFollowUpAt"],
  });
