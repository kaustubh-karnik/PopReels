// One-time migration: fill the stored profile totals (videosCount, likesReceived, commentsReceived)
// on every user from their videos. Safe to re-run: it overwrites the totals with fresh sums.
// Usage: node --env-file=.env scripts/backfill-profile-totals.mjs
import mongoose from "mongoose";

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

const totals = await db
  .collection("videos")
  .aggregate([
    {
      $group: {
        _id: "$userId",
        videosCount: { $sum: 1 },
        likesReceived: { $sum: { $ifNull: ["$likesCount", 0] } },
        commentsReceived: { $sum: { $ifNull: ["$commentsCount", 0] } },
      },
    },
  ])
  .toArray();

// Users with no videos get zeros
const reset = await db
  .collection("users")
  .updateMany({}, { $set: { videosCount: 0, likesReceived: 0, commentsReceived: 0 } });

if (totals.length > 0) {
  await db.collection("users").bulkWrite(
    totals
      .filter((t) => t._id)
      .map((t) => ({
        updateOne: {
          filter: { _id: t._id },
          update: {
            $set: {
              videosCount: t.videosCount,
              likesReceived: Math.max(0, t.likesReceived),
              commentsReceived: Math.max(0, t.commentsReceived),
            },
          },
        },
      }))
  );
}

console.log(`Reset ${reset.modifiedCount} users; filled totals for ${totals.length} users with videos.`);
await mongoose.disconnect();
