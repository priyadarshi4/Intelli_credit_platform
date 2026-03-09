const Redis = require("ioredis");
const logger = require("./logger");

let client;

async function connectRedis() {
  client = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
    retryStrategy: (times) => Math.min(times * 100, 3000),
    maxRetriesPerRequest: 3,
    lazyConnect: false,
  });
  client.on("error", (err) => logger.error("Redis error:", err.message));
  await client.ping();
  return client;
}

function getClient() {
  if (!client) {
    // Return a no-op stub so app doesn't crash if Redis is down
    return {
      set: async () => null,
      get: async () => null,
      del: async () => null,
      ping: async () => "PONG",
    };
  }
  return client;
}

module.exports = { connectRedis, getClient };
