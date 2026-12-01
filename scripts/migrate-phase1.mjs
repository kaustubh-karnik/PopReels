// Phase 1 data migration. Safe to run more than once.
//   node --env-file=.env scripts/migrate-phase1.mjs
//
// 1. Move Video.likes (array of user ids) into the `likes` collection, then remove the array.
// 2. Recompute denormalised counters from the source of truth:
//      likesCount    = number of Like documents for the video
//      commentsCount = number of Comment documents for the video
// 3. Create the new indexes and drop ones they replace.
import mongoose from "mongoose";

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const videos = db.collection("videos");
const likes = db.collection("likes");
const comments = db.collection("comments");

// --- indexes first, so step 1's upserts can rely on uniqueness ---
await likes.createIndex({ videoId: 1, userId: 1 }, { unique: true });
await likes.createIndex({ userId: 1, createdAt: -1 });
await videos.createIndex({ createdAt: -1, _id: -1 });
await videos.createIndex({ userId: 1, createdAt: -1, _id: -1 });
const existing = await videos.indexes();
if (existing.some((i) => i.name === "userId_1")) {
  await videos.dropIndex("userId_1"); // covered by the userId+createdAt compound index
  console.log("dropped redundant index videos.userId_1");
}

// --- 1. likes array → likes collection ---
let moved = 0;
for await (const v of videos.find({ likes: { $exists: true } }, { projection: { likes: 1 } })) {
  const userIds = [...new Set((v.likes ?? []).map(String))];
  if (userIds.length) {
    const res = await likes.bulkWrite(
      userIds.map((u) => ({
        updateOne: {
          filter: { videoId: v._id, userId: new mongoose.Types.ObjectId(u) },
          update: { $setOnInsert: { videoId: v._id, userId: new mongoose.Types.ObjectId(u), createdAt: new Date() } },
          upsert: true,
        },
      }))
    );
    moved += res.upsertedCount;
  }
  await videos.updateOne({ _id: v._id }, { $unset: { likes: "" } });
}
console.log(`moved ${moved} likes into the likes collection`);

// --- 2. recompute counters ---
const likeCounts = new Map((await likes.aggregate([{ $group: { _id: "$videoId", n: { $sum: 1 } } }]).toArray()).map((r) => [String(r._id), r.n]));
const commentCounts = new Map((await comments.aggregate([{ $group: { _id: "$videoId", n: { $sum: 1 } } }]).toArray()).map((r) => [String(r._id), r.n]));

const all = await videos.find({}, { projection: { _id: 1, shares: 1 } }).toArray();
if (all.length) {
  await videos.bulkWrite(
    all.map((v) => ({
      updateOne: {
        filter: { _id: v._id },
        update: {
          $set: {
            likesCount: likeCounts.get(String(v._id)) ?? 0,
            commentsCount: commentCounts.get(String(v._id)) ?? 0,
            shares: v.shares ?? 0,
          },
        },
      },
    }))
  );
}
console.log(`recomputed counters for ${all.length} videos`);

// Orphans: likes/comments pointing at deleted videos
const ids = all.map((v) => v._id);
const orphanLikes = await likes.deleteMany({ videoId: { $nin: ids } });
const orphanComments = await comments.deleteMany({ videoId: { $nin: ids } });
console.log(`removed ${orphanLikes.deletedCount} orphan likes, ${orphanComments.deletedCount} orphan comments`);

await mongoose.disconnect();
console.log("phase 1 migration complete");
