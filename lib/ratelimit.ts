import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

/**
 * Distributed rate limiting via Upstash Redis (works across serverless instances).
 * Disabled (always allows) until UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are set.
 */
const enabled = Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

const messageLimiter = enabled
  ? new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(20, "10 s"),
      prefix: "rl:message",
    })
  : null;

/** true if this user may send another message right now. */
export async function allowMessage(userId: string) {
  if (!messageLimiter) return true;
  try {
    const { success } = await messageLimiter.limit(userId);
    return success;
  } catch (error) {
    console.error("Rate limiter unavailable, allowing request:", error);
    return true;
  }
}
