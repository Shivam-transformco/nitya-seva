import { Router } from "express";
import { env } from "../../config/env.js";
import { ok } from "../../lib/http.js";
import { requireBearer } from "../../middleware/bearer.js";
import * as messages from "./messages.registry.js";

/** For staff signed in to the portal. */
export const messagesRouter = Router();

messagesRouter.get("/", (_req, res) => {
  ok(res, messages.list());
});

messagesRouter.get("/:kind", async (req, res) => {
  ok(res, await messages.render(String(req.params.kind)));
});

/** For an iPhone Shortcut: the same messages as plain text, behind their own secret. */
export const shortcutRouter = Router();
shortcutRouter.use(requireBearer(() => env().SHORTCUT_SECRET));

shortcutRouter.get("/:kind", async (req, res) => {
  const { text } = await messages.render(String(req.params.kind));
  res.type("text/plain; charset=utf-8").set("Cache-Control", "no-store").send(text);
});
