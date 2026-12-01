import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import User, { USERNAME_PATTERN } from "@/models/User";

/** Public: GET ?username=foo → { available, valid } (used by the register form). */
export async function GET(request: NextRequest) {
    const username = (request.nextUrl.searchParams.get("username") ?? "").trim().toLowerCase();
    if (!USERNAME_PATTERN.test(username)) {
        return NextResponse.json({ valid: false, available: false });
    }
    try {
        await connectToDatabase();
        const taken = await User.exists({ username });
        return NextResponse.json({ valid: true, available: !taken });
    } catch (error) {
        console.error("Error checking username:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
