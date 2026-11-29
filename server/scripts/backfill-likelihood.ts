/**
 * Marks pledges that were already confirmed when levels came in as "Very likely", so staff only adjust
 * the ones that aren't. Leaves alone pledges that already have a level, and ones marked not genuine.
 * Safe to repeat.
 *
 *   npm run backfill-likelihood            # shows what would change
 *   npm run backfill-likelihood -- --apply # saves it
 */
import { parseArgs } from "node:util";
import { ObjectId } from "mongodb";
import { closeDb, collections } from "../src/db/mongo.js";

const { values } = parseArgs({ options: { apply: { type: "boolean", default: false } } });

const filter = { status: "confirmed" as const, likelihood: { $exists: false }, flag: { $exists: false } };
const [pledges, sevaks, auditLogs] = await Promise.all([collections.pledges(), collections.sevaks(), collections.auditLogs()]);
const todo = await pledges.find(filter).toArray();
const names = new Map((await sevaks.find({ _id: { $in: todo.map((p) => p.sevakId) } }).toArray()).map((s) => [s._id.toHexString(), s.name]));

for (const p of todo) console.log(`${p._id.toHexString()} ${names.get(p.sevakId.toHexString()) ?? "Unknown sevak"}`);
console.log(`\n${todo.length} confirmed pledges without a level.`);

if (values.apply && todo.length) {
  const ids = todo.map((p) => p._id);
  const { modifiedCount } = await pledges.updateMany({ _id: { $in: ids }, ...filter }, { $set: { likelihood: "very_likely", updatedAt: new Date() } });
  await auditLogs.insertMany(
    ids.map((id) => ({
      _id: new ObjectId(),
      actorId: null,
      action: "pledge.edit",
      entity: "pledge",
      entityId: id,
      data: { from: { likelihood: null }, to: { likelihood: "very_likely" }, backfill: true },
      createdAt: new Date(),
    })),
  );
  console.log(`Set ${modifiedCount} to Very likely.`);
} else console.log("Nothing saved. Run again with --apply to save.");
await closeDb();
