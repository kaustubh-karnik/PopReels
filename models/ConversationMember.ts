import mongoose, { Schema, model, models } from "mongoose";

/**
 * Per-user state for a conversation (read position, unread count).
 * Kept separate from Conversation so the inbox query is a single indexed lookup
 * and unread counters can be $inc'd without rewriting the conversation document.
 */
export interface IConversationMember {
    _id?: mongoose.Types.ObjectId;
    conversationId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    unreadCount: number;
    lastReadAt?: Date;
    lastReadMessageId?: mongoose.Types.ObjectId;
    /** Mirrors Conversation.updatedAt so the inbox can sort by recent activity from this collection alone. */
    activityAt: Date;
}

const memberSchema = new Schema<IConversationMember>({
    conversationId: { type: Schema.Types.ObjectId, ref: "Conversation", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    unreadCount: { type: Number, default: 0, min: 0 },
    lastReadAt: Date,
    lastReadMessageId: { type: Schema.Types.ObjectId, ref: "Message" },
    activityAt: { type: Date, default: Date.now },
});

memberSchema.index({ conversationId: 1, userId: 1 }, { unique: true });
memberSchema.index({ userId: 1, activityAt: -1 });

const ConversationMember =
    models.ConversationMember || model<IConversationMember>("ConversationMember", memberSchema);

export default ConversationMember;
