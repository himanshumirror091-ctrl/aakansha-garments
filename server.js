/**
 * Aakansha Garment's — Express + Redis/LRU Cache + AES-256-GCM Encrypted API Server
 * Custom Admin Route: /AakanshaGarmentsCNTRL
 */
const express = require("express");
const crypto = require("crypto");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "2mb" }));

// ============================================================================
// 1. REDIS + IN-MEMORY LRU TTL CACHE LAYER
// ============================================================================
class HybridCache {
  constructor() {
    this.memory = new Map();
    this.redisClient = null;
    this.mode = "MEMORY_LRU";
    this.hits = 0;
    this.misses = 0;
    this.initRedis();
  }

  async initRedis() {
    if (!process.env.REDIS_URL) return;
    try {
      const { createClient } = require("redis");
      const client = createClient({ url: process.env.REDIS_URL });
      client.on("error", () => {
        this.mode = "MEMORY_LRU (Redis Fallback)";
      });
      await client.connect();
      this.redisClient = client;
      this.mode = "REDIS_CONNECTED";
    } catch {
      this.mode = "MEMORY_LRU";
    }
  }

  async get(key) {
    if (this.redisClient && this.redisClient.isReady) {
      const raw = await this.redisClient.get(key);
      if (raw) {
        this.hits++;
        return JSON.parse(raw);
      }
      this.misses++;
      return null;
    }
    const entry = this.memory.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      this.hits++;
      return entry.value;
    }
    if (entry) this.memory.delete(key);
    this.misses++;
    return null;
  }

  async set(key, value, ttlSeconds = 120) {
    if (this.redisClient && this.redisClient.isReady) {
      await this.redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
      return;
    }
    if (this.memory.size > 300) {
      const oldestKey = this.memory.keys().next().value;
      this.memory.delete(oldestKey);
    }
    this.memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async flush() {
    if (this.redisClient && this.redisClient.isReady) {
      await this.redisClient.flushDb();
    }
    this.memory.clear();
  }

  stats() {
    return {
      engine: this.mode,
      keys: this.memory.size,
      hits: this.hits,
      misses: this.misses
    };
  }
}

const cache = new HybridCache();

// ============================================================================
// 2. AES-256-GCM + HMAC-SHA256 URL & PAYLOAD ENCRYPTION
// ============================================================================
const MASTER_SECRET = process.env.AG_ENCRYPTION_SECRET || "AakanshaGarmentsGeedam2026SecureKey!";
const AES_KEY = crypto.createHash("sha256").update(MASTER_SECRET).digest();

function toBase64Url(buf) {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  return Buffer.from(b64, "base64");
}

function encryptEnvelope(dataObj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", AES_KEY, iv);
  const plaintext = JSON.stringify({ data: dataObj, ts: Date.now() });
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = toBase64Url(encrypted);
  const ivStr = toBase64Url(iv);
  const tagStr = toBase64Url(tag);
  const sig = toBase64Url(
    crypto.createHmac("sha256", AES_KEY).update(`${ivStr}.${tagStr}.${payload}`).digest()
  );
  return { v: "AG-AES256-GCM-1", iv: ivStr, tag: tagStr, payload, sig };
}

function decryptEnvelope(envelope) {
  const { iv, tag, payload, sig } = envelope;
  const expectedSig = toBase64Url(
    crypto.createHmac("sha256", AES_KEY).update(`${iv}.${tag}.${payload}`).digest()
  );
  if (sig !== expectedSig) throw new Error("HMAC signature mismatch");
  const decipher = crypto.createDecipheriv("aes-256-gcm", AES_KEY, fromBase64Url(iv));
  decipher.setAuthTag(fromBase64Url(tag));
  const decrypted = Buffer.concat([
    decipher.update(fromBase64Url(payload)),
    decipher.final()
  ]).toString("utf8");
  return JSON.parse(decrypted);
}

// ============================================================================
// 3. ENCRYPTED API GATEWAY (/api/v1/enc/:token)
// ============================================================================
app.post("/api/v1/enc", async (req, res) => {
  try {
    const envelope = req.body;
    const { data } = decryptEnvelope(envelope);
    const cacheKey = `ag:${data.action}:${JSON.stringify(data.params || {})}`;
    const cached = await cache.get(cacheKey);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.json(encryptEnvelope({ ok: true, cache: "HIT", result: cached }));
    }

    const result = {
      action: data.action,
      serverTime: new Date().toISOString(),
      cacheStats: cache.stats()
    };
    await cache.set(cacheKey, result, 90);
    res.setHeader("X-Cache", "MISS");
    return res.json(encryptEnvelope({ ok: true, cache: "MISS", result }));
  } catch (err) {
    return res.status(400).json({ error: "Invalid encrypted request", detail: err.message });
  }
});

app.get("/api/v1/cache/stats", (req, res) => {
  res.json(cache.stats());
});

app.post("/api/v1/cache/flush", async (req, res) => {
  await cache.flush();
  res.json({ ok: true, message: "Cache cleared", stats: cache.stats() });
});

// Serve static files & custom Admin CNTRL route (NO /admin route)
app.use(express.static(path.join(__dirname)));
app.get(["/AakanshaGarmentsCNTRL", "/AakanshaGarmentsCNTRL/*"], (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Aakansha Garment's Server running on http://localhost:${PORT}`);
  console.log(`Admin Control URL: http://localhost:${PORT}/AakanshaGarmentsCNTRL`);
});
