import mongoose, { Schema, model, models } from "mongoose";

export const MAX_GROUP_MEMBERS = 32;
export const GROUP_NAME_MAX = 50;

export interface IConversation {
    _id?: mongoose.Types.ObjectId;
    type: "dm" | "group";
    members: mongoose.Types.ObjectId[];
    /** DMs only: the two member ids sorted and joined, so each pair has exactly one DM. */
    dmKey?: string;
    name?: string;
    createdBy: mongoose.Types.ObjectId;
    lastMessage?: {
        text: string;
        type: "text" | "reel" | "system";
        senderId: mongoose.Types.ObjectId;
        at: Date;
    };
    createdAt?: Date;
    updatedAt?: Date;
}

const conversationSchema = new Schema<IConversation>({
    type: { type: String, enum: ["dm", "group"], required: true },
    members: {
        type: [{ type: Schema.Types.ObjectId, ref: "User" }],
        validate: [(v: unknown[]) => v.length >= 2 && v.length <= MAX_GROUP_MEMBERS, "Invalid member count"],
    },
    dmKey: { type: String },
    name: { type: String, trim: true, maxlength: GROUP_NAME_MAX },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lastMessage: {
        text: String,
        type: { type: String, enum: ["text", "reel", "system"] },
        senderId: { type: Schema.Types.ObjectId, ref: "User" },
        at: Date,
    },
}, { timestamps: true });

conversationSchema.index({ dmKey: 1 }, { unique: true, partialFilterExpression: { dmKey: { $type: "string" } } });
conversationSchema.index({ members: 1, updatedAt: -1 });

export function dmKeyFor(a: string, b: string) {
    return [a, b].sort().join(":");
}

const Conversation = models.Conversation || model<IConversation>("Conversation", conversationSchema);

export default Conversation;
