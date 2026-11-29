import { ObjectId, type Document, type Filter } from "mongodb";
import { collections } from "../../db/mongo.js";
import { LIKELIHOODS, type PledgeDoc } from "../../domain/types.js";

export async function insert(pledge: Omit<PledgeDoc, "_id" | "createdAt" | "updatedAt">, at = new Date()): Promise<PledgeDoc> {
  const doc: PledgeDoc = { ...pledge, _id: new ObjectId(), createdAt: at, updatedAt: at };
  await (await collections.pledges()).insertOne(doc);
  return doc;
}

export async function findById(id: ObjectId): Promise<PledgeDoc | null> {
  return (await collections.pledges()).findOne({ _id: id });
}

export type PledgeSort = "newest" | "oldest" | "nextFollowUp" | "amount" | "lastContact" | "lastPaid" | "likelihood";

const monthly = { $ifNull: ["$monthly", "$amount"] };

/** Each sort may add a `_key` field to sort on; it's removed before the pledges are returned. */
function sortStages(sort: PledgeSort): Document[] {
  switch (sort) {
    case "oldest":
      return [{ $sort: { createdAt: 1, _id: 1 } }];
    case "nextFollowUp":
      return [{ $sort: { nextFollowUpAt: 1, createdAt: 1 } }];
    case "amount":
      return [{ $addFields: { _key: monthly } }, { $sort: { _key: -1, createdAt: -1 } }];
    // Never contacted first, then longest ago.
    case "lastContact":
      return [{ $sort: { lastContactAt: 1, createdAt: 1 } }];
    // Never paid first, then by the latest month paid for.
    case "lastPaid":
      return [
        {
          $lookup: {
            from: "payments",
            localField: "_id",
            foreignField: "pledgeId",
            pipeline: [{ $group: { _id: null, month: { $max: "$month" } } }],
            as: "_paid",
          },
        },
        { $addFields: { _key: { $first: "$_paid.month" } } },
        { $sort: { _key: 1, createdAt: 1 } },
      ];
    // Best first; not judged yet last.
    case "likelihood":
      return [
        { $addFields: { _key: { $indexOfArray: [LIKELIHOODS, "$likelihood"] } } },
        { $addFields: { _key: { $cond: [{ $gte: ["$_key", 0] }, "$_key", LIKELIHOODS.length] } } },
        { $sort: { _key: 1, createdAt: -1 } },
      ];
    default:
      return [{ $sort: { createdAt: -1, _id: -1 } }];
  }
}

export async function list(filter: Filter<PledgeDoc>, opts: { skip: number; limit: number; sort: PledgeSort }) {
  const col = await collections.pledges();
  const [items, total] = await Promise.all([
    col
      .aggregate<PledgeDoc>([
        { $match: filter },
        ...sortStages(opts.sort),
        { $skip: opts.skip },
        { $limit: opts.limit },
        { $project: { _key: 0, _paid: 0 } },
      ])
      .toArray(),
    col.countDocuments(filter),
  ]);
  return { items, total };
}

type Bucket = { _id: string | null; count: number; monthly: number };

/** Totals for the pledges matching `filter`, overall and split by status, likelihood and how they pay. */
export async function summarise(filter: Filter<PledgeDoc>) {
  const group = (key: string) => [{ $group: { _id: key, count: { $sum: 1 }, monthly: { $sum: monthly } } }];
  const [result] = await (await collections.pledges())
    .aggregate<{ total: Bucket[]; status: Bucket[]; likelihood: Bucket[]; mode: Bucket[] }>([
      { $match: filter },
      {
        $facet: {
          total: group(""),
          status: group("$status"),
          likelihood: group("$likelihood"),
          mode: group("$paymentSetup.mode"),
        },
      },
    ])
    .toArray();
  return result ?? { total: [], status: [], likelihood: [], mode: [] };
}

/** A pledge's follow-up reason only makes sense with the date it was given for. */
function withReasonRule(set: Partial<PledgeDoc>, unset: (keyof PledgeDoc)[]) {
  const dateGone = unset.includes("nextFollowUpAt");
  const dateMoved = set.nextFollowUpAt !== undefined && set.followUpReason === undefined;
  const cleared = set.followUpReason === "";
  if (!(dateGone || dateMoved || cleared) || unset.includes("followUpReason")) return { set, unset };
  const { followUpReason: _, ...rest } = set;
  return { set: rest, unset: [...unset, "followUpReason" as const] };
}

export async function update(id: ObjectId, changes: Partial<Omit<PledgeDoc, "_id">>, without: (keyof PledgeDoc)[] = []): Promise<PledgeDoc | null> {
  const { set, unset } = withReasonRule(changes, without);
  return (await collections.pledges()).findOneAndUpdate(
    { _id: id },
    {
      $set: { ...set, updatedAt: new Date() },
      ...(unset.length ? { $unset: Object.fromEntries(unset.map((k) => [k, ""])) } : {}),
    },
    { returnDocument: "after" },
  );
}

/** Hex ids of the pledges in `ids` that exist. */
export async function existing(ids: ObjectId[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const docs = await (await collections.pledges()).find({ _id: { $in: ids } }, { projection: { _id: 1 } }).toArray();
  return new Set(docs.map((d) => d._id.toHexString()));
}

export async function remove(id: ObjectId): Promise<void> {
  await (await collections.pledges()).deleteOne({ _id: id });
}

/** Puts a deleted pledge back as it was; safe to repeat. */
export async function restore(doc: PledgeDoc): Promise<void> {
  await (await collections.pledges()).replaceOne({ _id: doc._id }, doc, { upsert: true });
}

/** Pledges with a follow-up due by `before`, assigned to someone and still in progress. */
export async function listDue(before: Date): Promise<PledgeDoc[]> {
  return (await collections.pledges())
    .find({
      nextFollowUpAt: { $lte: before },
      assignedTo: { $exists: true },
      status: { $in: ["new", "contacted", "confirmed", "paused"] },
      flag: { $exists: false },
    })
    .toArray();
}

export async function* iterate(filter: Filter<PledgeDoc>) {
  const cursor = (await collections.pledges()).find(filter).sort({ createdAt: -1 });
  for await (const doc of cursor) yield doc;
}
