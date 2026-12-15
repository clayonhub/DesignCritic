import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

if (typeof window !== "undefined") throw new Error("Redis requires a server runtime");
if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
  throw new Error("Missing Upstash credentials. Run npm run setup:redis.");
}

export const redis = Redis.fromEnv({ cache: "no-store" });

// For server-side JS handlers only. FastAPI already enforces its own limits.
export const reviewLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(5, "1 m"),
  prefix: "designcritic:review",
  analytics: false,
  timeout: 0,
});
