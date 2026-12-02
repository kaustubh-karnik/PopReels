import mongoose from "mongoose";

// Checked when connecting, not at import: the Docker image is built without secrets, and
// `next build` imports route modules while collecting page data.
const MONGODB_URI = process.env.MONGODB_URI;

/**
 * Connection pool sizing.
 *
 * On serverless hosting (Vercel) every warm function instance keeps its own pool, so the total
 * number of connections ≈ instances × maxPoolSize. Atlas tiers cap connections (M0/M2/M5: 500,
 * M10: 1,500, …), so keep the per-instance pool small and raise it only on long-lived servers
 * (containers/VMs) where few processes share the load. Override with MONGODB_MAX_POOL_SIZE.
 */
const MAX_POOL_SIZE = Number(process.env.MONGODB_MAX_POOL_SIZE) || 10;

let cached = global.mongoose;

if (!cached) {
    cached = global.mongoose = { conn: null, promise: null };
}

export async function connectToDatabase() {
    if (cached.conn) {
        return cached.conn;
    }

    if (!MONGODB_URI) {
        throw new Error("Please define the MONGODB_URI environment variable");
    }

    if (!cached.promise) {
        cached.promise = mongoose
            .connect(MONGODB_URI, {
                maxPoolSize: MAX_POOL_SIZE,
                minPoolSize: 0, // let idle serverless instances release connections
                maxIdleTimeMS: 60_000,
                serverSelectionTimeoutMS: 10_000, // fail fast instead of hanging requests if Atlas is unreachable
                socketTimeoutMS: 45_000,
            })
            .then(() => mongoose.connection);
    }

    try {
        cached.conn = await cached.promise;
    } catch (error) {
        // Don't cache a failed connection attempt, so the next request retries
        cached.promise = null;
        throw error;
    }
    return cached.conn;
}
