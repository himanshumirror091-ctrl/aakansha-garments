# Aakansha Garment's — Project, Security & Encryption Documentation

**Business Name:** Aakansha Garment's  
**Owner:** Abhishek Aakansha (`6261778522`)  
**Address:** Main Market, Geedam, Dantewada, Chhattisgarh, India  
**Custom Admin Route:** `/AakanshaGarmentsCNTRL` (or `#/AakanshaGarmentsCNTRL` — default `/admin` is intentionally disabled)

---

## 1. Encryption Architecture (URL, Payload & API Security)

All API requests (`POST /api/v1/enc`) and URL tokens (`enc_<base64url>`) use **Authenticated Encryption with Associated Data (AEAD)** via **AES-256-GCM** paired with an **HMAC-SHA256** integrity signature.

### Encryption Parameters
| Parameter | Type / Format | Description |
|---|---|---|
| `v` | String (`"AG-AES256-GCM-1"`) | Envelope protocol version |
| `iv` | URL-safe Base64 (12 bytes) | Random 96-bit Initialization Vector generated per request |
| `tag` | URL-safe Base64 (16 bytes) | AES-GCM Authentication Tag verifying ciphertext integrity |
| `payload` | URL-safe Base64 | AES-256-GCM encrypted JSON (`{ data, ts }`) |
| `sig` | URL-safe Base64 (32 bytes) | `HMAC-SHA256(AES_KEY, "${iv}.${tag}.${payload}")` |

### Key Derivation
- Master Secret (`AG_ENCRYPTION_SECRET` env var, or default `AakanshaGarmentsGeedam2026SecureKey!`)
- `AES_KEY = SHA256(MASTER_SECRET)` → 32-byte (256-bit) symmetric key.

---

## 2. Exact Decryption Method (Step-by-Step)

### Step 1: Verify `sig` (HMAC-SHA256)
Recompute `expectedSig = base64url(HMAC_SHA256(AES_KEY, iv + "." + tag + "." + payload))`. Reject if `sig !== expectedSig`.

### Step 2: Base64URL Decode
Convert `iv`, `tag`, and `payload` from URL-safe Base64 (`-` → `+`, `_` → `/`, pad `=`) to raw byte buffers.

### Step 3: AES-256-GCM Decryption
Initialize `aes-256-gcm` decipher with `AES_KEY` and `iv`, attach `tag` via `setAuthTag(tagBuffer)`, decrypt `payload`, and parse UTF-8 JSON `{ data, ts }`.

### Reference Node.js Decryption Code
```js
const crypto = require("crypto");

function fromBase64Url(str) {
  let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  return Buffer.from(b64, "base64");
}

function decryptEnvelope(envelope, masterSecret) {
  const key = crypto.createHash("sha256").update(masterSecret).digest();
  const { iv, tag, payload, sig } = envelope;

  const expectedSig = crypto
    .createHmac("sha256", key)
    .update(`${iv}.${tag}.${payload}`)
    .digest("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  if (sig !== expectedSig) throw new Error("Invalid HMAC signature");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, fromBase64Url(iv));
  decipher.setAuthTag(fromBase64Url(tag));
  const plain = Buffer.concat([
    decipher.update(fromBase64Url(payload)),
    decipher.final()
  ]).toString("utf8");

  return JSON.parse(plain); // { data, ts }
}
```

---

## 3. Caching & Redis (`server.js` & `security-cache.js`)
- **Backend:** Hybrid Redis (`REDIS_URL`) + In-Memory LRU TTL cache (`90s` default TTL) with `X-Cache: HIT / MISS` headers and `/api/v1/cache/flush`.
- **Frontend:** `window.AGCache` stores TTL entries in memory + `sessionStorage` and provides live hit/miss metrics inside `/AakanshaGarmentsCNTRL`.

## 4. Pagination, Action Lock, AI Monitor & Google Auth
- **Pagination:** `PAGE_SIZE = 50` across Catalog, User Reports, Orders Report, Inventory Report, and AI Logs; automatically loads next 50 items when scrolling to **Row 30** (`IntersectionObserver`).
- **Button Fainting & Loader:** `AGActionLock.run()` applies `.is-busy` (`opacity: 0.42; pointer-events: none`) and launches `#global-loader` immediately to block duplicate API hits.
- **AI Behavior Monitor:** Tracks rapid request bursts & sensitive admin edits, auto-freezes the offending function/user, raises a live dashboard alert, and requires Admin PIN / Google verification to resume.
- **Google Auth Settings:** Editable directly inside `/AakanshaGarmentsCNTRL` → **Google Auth Settings** (Client ID, allowed Admin/Staff emails, Admin PIN, and enable/disable toggle).
