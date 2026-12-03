import mongoose, {Schema, model, models} from "mongoose";
import bcrypt from "bcryptjs";

// 3–20 chars: lowercase letters, numbers, underscore, dot
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,20}$/;

export interface IUser {
    email: string;
    password: string;
    username: string; // public, unique handle shown as @username
    lastSeenAt?: Date; // updated by the Pusher presence webhook
    online?: boolean; // true while the user has PopReels open (Pusher webhook)
    followersCount?: number; // denormalised, kept in sync by lib/services/follows.ts
    followingCount?: number;
    // Profile totals, denormalised so a profile never has to sum over all of a user's videos
    videosCount?: number;
    likesReceived?: number;
    commentsReceived?: number;
    // Profile images in ImageKit (fileId kept so a replaced image can be deleted)
    avatarUrl?: string;
    avatarFileId?: string;
    bannerUrl?: string;
    bannerFileId?: string;
    _id?: mongoose.Types.ObjectId;
    createdAt?: Date;
    updatedAt?: Date;
}

const userSchema = new Schema<IUser>({
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    username: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        match: [USERNAME_PATTERN, "Username must be 3–20 characters: letters, numbers, _ or ."],
    },
    lastSeenAt: { type: Date },
    online: { type: Boolean, default: false },
    followersCount: { type: Number, default: 0, min: 0 },
    followingCount: { type: Number, default: 0, min: 0 },
    videosCount: { type: Number, default: 0, min: 0 },
    likesReceived: { type: Number, default: 0, min: 0 },
    commentsReceived: { type: Number, default: 0, min: 0 },
    avatarUrl: { type: String },
    avatarFileId: { type: String },
    bannerUrl: { type: String },
    bannerFileId: { type: String },
}, {
    timestamps: true
});

userSchema.pre("save", async function (next) {
    if (!this.isModified("password")) return next();
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

const User = models.User || model<IUser>("User", userSchema);

export default User;
