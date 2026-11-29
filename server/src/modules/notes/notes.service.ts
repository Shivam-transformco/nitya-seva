import type { ObjectId } from "mongodb";
import { can } from "../../domain/permissions.js";
import { forbidden, notFound } from "../../lib/errors.js";
import type { Actor } from "../../middleware/auth.js";
import * as audit from "../audit/audit.service.js";
import { loadForActor } from "../pledges/pledges.service.js";
import * as usersRepo from "../users/users.repository.js";
import * as repo from "./notes.repository.js";

/** Notes belong to the sevak, so every pledge of theirs shows the same ones. */
export async function listForSevak(sevakId: ObjectId) {
  const [notes, users] = await Promise.all([repo.listForSevak(sevakId), usersRepo.list()]);
  const names = new Map(users.map((u) => [u._id.toHexString(), u.name]));
  return notes.map((n) => ({ ...n, byName: names.get(n.by.toHexString()) ?? "Someone" }));
}

export async function list(actor: Actor, pledgeId: ObjectId) {
  const pledge = await loadForActor(actor, pledgeId);
  return listForSevak(pledge.sevakId);
}

export async function create(actor: Actor, pledgeId: ObjectId, text: string) {
  const pledge = await loadForActor(actor, pledgeId);
  const note = await repo.insert({ sevakId: pledge.sevakId, text, by: actor.id });
  await audit.record(actor.id, "note.create", "sevak", pledge.sevakId, { noteId: note._id, pledgeId, text });
  return note;
}

async function loadNote(actor: Actor, pledgeId: ObjectId, noteId: ObjectId) {
  const pledge = await loadForActor(actor, pledgeId);
  const note = await repo.findById(noteId);
  if (!note || !note.sevakId.equals(pledge.sevakId)) throw notFound("Note");
  return note;
}

export async function edit(actor: Actor, pledgeId: ObjectId, noteId: ObjectId, text: string) {
  const note = await loadNote(actor, pledgeId, noteId);
  if (!note.by.equals(actor.id)) throw forbidden("Only the person who wrote this note can change it.");
  const updated = await repo.updateText(noteId, text);
  await audit.record(actor.id, "note.edit", "sevak", note.sevakId, { noteId, pledgeId, from: note.text, to: text });
  return updated;
}

export async function remove(actor: Actor, pledgeId: ObjectId, noteId: ObjectId) {
  const note = await loadNote(actor, pledgeId, noteId);
  if (!note.by.equals(actor.id) && !can(actor.role, "pledges.manage")) {
    throw forbidden("Only the person who wrote this note, or an admin, can delete it.");
  }
  await repo.remove(noteId);
  await audit.record(actor.id, "note.delete", "sevak", note.sevakId, { noteId, pledgeId, note });
}
