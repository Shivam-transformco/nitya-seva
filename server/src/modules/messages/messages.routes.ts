import { timingSafeEqual } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { env } from "../../config/env.js";
import { forbidden } from "../../lib/errors.js";
import { ok } from "../../lib/http.js";
import * as messages from "./messages.registry.js";

/** For staff signed in to the portal. */
export const messagesRouter = Router();

messagesRouter.get("/", (_req, res) => {
  ok(res, messages.list());
});

messagesRouter.get("/:kind", async (req, res) => {
  ok(res, await messages.render(String(req.params.kind)));
});

function requireShortcutSecret(req: Request, _res: Response, next: NextFunction) {
  const secret = env().SHORTCUT_SECRET;
  const given = Buffer.from(req.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) throw forbidden();
  next();
}

/** For an iPhone Shortcut: the same messages as plain text, behind their own secret. */
export const shortcutRouter = Router();
shortcutRouter.use(requireShortcutSecret);

shortcutRouter.get("/:kind", async (req, res) => {
  const { text } = await messages.render(String(req.params.kind));
  res.type("text/plain; charset=utf-8").set("Cache-Control", "no-store").send(text);
});
