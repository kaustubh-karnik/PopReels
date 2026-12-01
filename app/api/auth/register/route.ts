import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ApiError, parseBody, route } from "@/lib/api";
import { registerSchema } from "@/lib/validation";
import User from "@/models/User";

/** POST { email, username, password } → create an account. */
export const POST = route(async (request) => {
    const { email, username, password } = await parseBody(request, registerSchema);

    await connectToDatabase();
    if (await User.exists({ email })) throw new ApiError(409, "User already exists", { field: "email" });
    if (await User.exists({ username })) throw new ApiError(409, "That username is taken", { field: "username" });

    try {
        await new User({ email, password, username }).save();
    } catch (error) {
        // Two sign-ups racing for the same email/username: the unique index decides
        if ((error as { code?: number }).code === 11000) throw new ApiError(409, "That email or username is already taken");
        throw error;
    }
    return NextResponse.json({ message: "User registered successfully" }, { status: 201 });
});
