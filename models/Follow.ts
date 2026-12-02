import mongoose, { Schema, model, models } from "mongoose";

/**
 * One document per (follower → following) edge. User.followersCount / followingCount are the
 * denormalised totals, kept in sync by lib/services/follows.ts.
 */
export interface IFollow {
    _id?: mongoose.Types.ObjectId;
    followerId: mongoose.Types.ObjectId; // the user who clicked Follow
    followingId: mongoose.Types.ObjectId; // the user being followed
    createdAt?: Date;
}

const followSchema = new Schema<IFollow>({
    followerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    followingId: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

followSchema.index({ followerId: 1, followingId: 1 }, { unique: true }); // one edge per pair; "do I follow them?" lookups; future Following feed
followSchema.index({ followingId: 1, createdAt: -1 }); // future: a user's followers list

const Follow = models.Follow || model<IFollow>("Follow", followSchema);

export default Follow;
