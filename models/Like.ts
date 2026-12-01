import mongoose, { Schema, model, models } from "mongoose";

/**
 * One document per (video, user) like. Kept out of the Video document so it can grow
 * without limit (MongoDB documents max out at 16 MB) and so "did I like this?" is an index lookup.
 * Video.likesCount is the denormalised total, kept in sync by lib/services/likes.ts.
 */
export interface ILike {
    _id?: mongoose.Types.ObjectId;
    videoId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    createdAt?: Date;
}

const likeSchema = new Schema<ILike>({
    videoId: { type: Schema.Types.ObjectId, ref: "Video", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

likeSchema.index({ videoId: 1, userId: 1 }, { unique: true }); // one like per user per video; "liked by me?" lookups
likeSchema.index({ userId: 1, createdAt: -1 }); // future: "videos I liked"

const Like = models.Like || model<ILike>("Like", likeSchema);

export default Like;
