import { ObjectId } from "mongodb";
import { collections } from "../../db/mongo.js";
import type { SevakNoteDoc } from "../../domain/types.js";

export async function insert(note: Omit<SevakNoteDoc, "_id" | "createdAt">): Promise<SevakNoteDoc> {
  const doc: SevakNoteDoc = { ...note, _id: new ObjectId(), createdAt: new Date() };
  await (await collections.sevakNotes()).insertOne(doc);
  return doc;
}

export async function listForSevak(sevakId: ObjectId): Promise<SevakNoteDoc[]> {
  return (await collections.sevakNotes()).find({ sevakId }).sort({ createdAt: -1 }).limit(200).toArray();
}

export async function findById(id: ObjectId): Promise<SevakNoteDoc | null> {
  return (await collections.sevakNotes()).findOne({ _id: id });
}

export async function updateText(id: ObjectId, text: string): Promise<SevakNoteDoc | null> {
  return (await collections.sevakNotes()).findOneAndUpdate({ _id: id }, { $set: { text, editedAt: new Date() } }, { returnDocument: "after" });
}

export async function remove(id: ObjectId): Promise<void> {
  await (await collections.sevakNotes()).deleteOne({ _id: id });
}
