import { Router } from "express";
import { env } from "../../config/env.js";
import { endOfIstDay } from "../../lib/dates.js";
import { ok } from "../../lib/http.js";
import { requireBearer } from "../../middleware/bearer.js";
import * as notifications from "../notifications/notifications.service.js";
import * as pledgesRepo from "../pledges/pledges.repository.js";
import * as sevaksRepo from "../sevaks/sevaks.repository.js";

export const cronRouter = Router();
cronRouter.use(requireBearer(() => env().CRON_SECRET));

/** Daily at 9:00 IST (see vercel.json): remind assignees about follow-ups due today or overdue. */
cronRouter.get("/daily", async (_req, res) => {
  const due = await pledgesRepo.listDue(endOfIstDay());
  const sevaks = await sevaksRepo.findByIds(due.map((p) => p.sevakId));
  let created = 0;
  for (const pledge of due) {
    const sevak = sevaks.get(pledge.sevakId.toHexString());
    if (sevak && (await notifications.followupDue(pledge, sevak))) created++;
  }
  ok(res, { due: due.length, notificationsCreated: created });
});
