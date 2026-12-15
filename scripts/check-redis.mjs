try {
  const { redis } = await import("../lib/redis.ts");
  if (await redis.ping() !== "PONG") throw new Error();
  console.log("Upstash REST ping succeeded.");
} catch {
  console.error("Redis ping failed. Check your connection and run npm run setup:redis.");
  process.exitCode = 1;
}
