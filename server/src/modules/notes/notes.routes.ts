import { Router } from "express";
import { z } from "zod";
import { body, idParam, ok } from "../../lib/http.js";
import { actorOf } from "../../middleware/auth.js";
import * as service from "./notes.service.js";

const noteBody = z.object({ text: z.string().trim().min(1, "write something").max(2000) });

/** Mounted at /api/pledges/:id/notes. */
export const notesRouter = Router({ mergeParams: true });

notesRouter.get("/", async (req, res) => {
  ok(res, await service.list(actorOf(req), idParam(req)));
});

notesRouter.post("/", async (req, res) => {
  ok(res, await service.create(actorOf(req), idParam(req), body(req, noteBody).text), 201);
});

notesRouter.patch("/:noteId", async (req, res) => {
  ok(res, await service.edit(actorOf(req), idParam(req), idParam(req, "noteId"), body(req, noteBody).text));
});

notesRouter.delete("/:noteId", async (req, res) => {
  await service.remove(actorOf(req), idParam(req), idParam(req, "noteId"));
  ok(res, null);
});
