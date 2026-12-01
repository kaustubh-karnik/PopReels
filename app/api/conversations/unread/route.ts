import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireUser, toObjectId } from "@/lib/api";
import ConversationMember from "@/models/ConversationMember";

/** GET → { count } total unread messages across your conversations (navbar badge). */
export async function GET() {
    try {
        const auth = await requireUser();
        if ("error" in auth) return auth.error;

        await connectToDatabase();
        const [result] = await ConversationMember.aggregate<{ count: number }>([
            { $match: { userId: toObjectId(auth.userId), unreadCount: { $gt: 0 } } },
            { $group: { _id: null, count: { $sum: "$unreadCount" } } },
        ]);
        return NextResponse.json({ count: result?.count ?? 0 });
    } catch (error) {
        console.error("Error counting unread:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
