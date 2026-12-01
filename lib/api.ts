import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import { z, ZodError, type ZodType } from "zod";
import { authOptions } from "@/lib/auth";

/* ------------------------------------------------------------------ *
 * Shared API helpers. Every route returns errors in one shape:
 *   { error: string, details?: unknown }   with a matching HTTP status
 * ------------------------------------------------------------------ */

/** Throw anywhere inside a `route()` handler to return that status + message. */
export class ApiError extends Error {
    constructor(
        public status: number,
        message: string,
        public details?: unknown
    ) {
        super(message);
    }
}

export function errorResponse(status: number, message: string, details?: unknown) {
    return NextResponse.json(details === undefined ? { error: message } : { error: message, details }, { status });
}

/**
 * Wrap a route handler: turns ApiError / validation errors into clean responses and
 * anything unexpected into a logged 500, so handlers don't need their own try/catch.
 */
export function route<Ctx = unknown>(fn: (request: NextRequest, ctx: Ctx) => Promise<Response>) {
    return async (request: NextRequest, ctx: Ctx) => {
        try {
            return await fn(request, ctx);
        } catch (error) {
            if (error instanceof ApiError) return errorResponse(error.status, error.message, error.details);
            if (error instanceof ZodError) return errorResponse(400, error.issues[0]?.message ?? "Invalid request");
            console.error(`${request.method} ${request.nextUrl.pathname} failed:`, error);
            return errorResponse(500, "Internal Server Error");
        }
    };
}

/** Parse + validate a JSON body. Throws a 400 ApiError with the first problem. */
export async function parseBody<T>(request: NextRequest, schema: ZodType<T>): Promise<T> {
    const raw = await request.json().catch(() => {
        throw new ApiError(400, "Request body must be valid JSON");
    });
    const result = schema.safeParse(raw);
    if (!result.success) {
        throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid request", z.flattenError(result.error).fieldErrors);
    }
    return result.data;
}

/** Parse + validate query-string parameters. */
export function parseQuery<T>(request: NextRequest, schema: ZodType<T>): T {
    const result = schema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!result.success) throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid query");
    return result.data;
}

/** The logged-in user's id, or throw 401. */
export async function currentUserId(): Promise<string> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new ApiError(401, "Unauthorized");
    return session.user.id;
}

/** The logged-in user's id, or null for anonymous visitors. */
export async function optionalUserId(): Promise<string | null> {
    const session = await getServerSession(authOptions);
    return session?.user?.id ?? null;
}

/** Strict 24-hex ObjectId check (mongoose's isValid also accepts any 12-char string). */
export function isValidId(id: unknown): id is string {
    return typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);
}

/** Validate a route param id or throw 400. */
export function requireId(id: string, label = "id"): string {
    if (!isValidId(id)) throw new ApiError(400, `Invalid ${label}`);
    return id;
}

export function toObjectId(id: string) {
    return new mongoose.Types.ObjectId(id);
}

/** Escape user input for use inside a RegExp. */
export function escapeRegex(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Returns the logged-in user's id, or a 401 response to send back. (Older style; prefer currentUserId in route().) */
export async function requireUser(): Promise<{ userId: string } | { error: NextResponse }> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }
    return { userId: session.user.id };
}
