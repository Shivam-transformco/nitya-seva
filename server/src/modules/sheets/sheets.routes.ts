import { Router } from "express";
import { env } from "../../config/env.js";
import { ok } from "../../lib/http.js";
import { requireBearer } from "../../middleware/bearer.js";
import * as service from "./sheets.service.js";

/** For the Google Sheet's script (see integrations/google-sheets), behind its own secret. */
export const sheetsRouter = Router();
sheetsRouter.use(requireBearer(() => env().SHEETS_SECRET));

sheetsRouter.get("/", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  ok(res, await service.tabs());
});
