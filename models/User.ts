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
