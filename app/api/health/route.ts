import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/health → 200 { ok: true } while the server is up (Docker healthcheck, deploy script).
 * GET /api/health?deep=1 also pings MongoDB and returns 503 if it's unreachable.
 * Public (see middleware.ts) and reveals nothing beyond up/down.
 */
export async function GET(request: Request) {
    const deep = new URL(request.url).searchParams.get("deep") === "1";
    if (!deep) return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });

    try {
        await connectToDatabase();
        await mongoose.connection.db?.admin().ping();
        return NextResponse.json({ ok: true, db: "up" }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("Health check: database unreachable", error);
        return NextResponse.json({ ok: false, db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
}
