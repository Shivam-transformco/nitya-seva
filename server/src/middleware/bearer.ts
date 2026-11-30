import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { forbidden } from "../lib/errors.js";

/** For callers outside the portal (Vercel cron, a Shortcut, the Google Sheet), each with its own secret. Unset turns it off. */
export const requireBearer = (secret: () => string | undefined) => (req: Request, _res: Response, next: NextFunction) => {
  const expected = secret();
  const given = Buffer.from(req.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${expected}`);
  if (!expected || given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw forbidden();
  next();
};
