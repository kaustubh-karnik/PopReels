import mongoose, {Schema,model, models} from "mongoose";

export const VIDEO_DIMENTIONS = {
    width: 1080,
    height: 1920
} as const;

export interface IVideo {
    _id?: mongoose.Types.ObjectId;
    userId?: mongoose.Types.ObjectId; // uploader (ref: User)
    // Denormalised counters, updated with $inc (see lib/services). Individual likes live in the Like collection.
    likesCount?: number;
    commentsCount?: number;
    shares?: number;
    title: string;
    description: string;
    videoUrl: string;
    thumbnailUrl: string;
    fileId?: string; // ImageKit file id (videos uploaded before this field existed have none)
    controls?: boolean;
    transformation?: {
        height: number;
        width: number;
        quality?: number;
    };
    createdAt?: Date;
    updatedAt?: Date;
}

const videoSchema = new Schema<IVideo>({
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    likesCount: { type: Number, default: 0, min: 0 },
    commentsCount: { type: Number, default: 0, min: 0 },
    shares: { type: Number, default: 0, min: 0 },
    title: { type: String, required: true },
    description: { type: String, default: "" }, // required for new uploads by POST /api/video
    videoUrl: { type: String, required: true },
    thumbnailUrl: { type: String, required: true },
    fileId: { type: String },
    controls: { type: Boolean, default: true },
    transformation: {
        height: { type: Number, default: VIDEO_DIMENTIONS.height },
        width: { type: Number, default: VIDEO_DIMENTIONS.width },
        quality: { type: Number, min: 1, max: 100 }
    }
}, {
    timestamps: true
});

// Feed: newest first, with _id as a tie-breaker so cursor pagination is stable
videoSchema.index({ createdAt: -1, _id: -1 });
// Profile grids: one user's videos, newest first (also serves plain userId lookups)
videoSchema.index({ userId: 1, createdAt: -1, _id: -1 });

const Video = models.Video || model<IVideo>("Video", videoSchema);

export default Video;
