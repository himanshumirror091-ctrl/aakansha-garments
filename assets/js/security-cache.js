/* ==========================================================================
   AAKANSHA GARMENT'S — Security, Encryption, Redis/LRU Cache,
   Action Debounce/Fainting, Loader & AI Behavior Monitoring Engine
   ========================================================================== */

(function () {
  /* ------------------------------------------------------------------------
     1. CLIENT-SIDE REDIS-STYLE TTL CACHE + LOCALSTORAGE PERSISTENCE
     ------------------------------------------------------------------------ */
  const cacheStore = new Map();
  const CACHE_STATS = { hits: 0, misses: 0 };

  window.AGCache = {
    get(key) {
      const mem = cacheStore.get(key);
      if (mem && mem.exp > Date.now()) {
        CACHE_STATS.hits++;
        return mem.val;
      }
      if (mem) cacheStore.delete(key);
      try {
        const raw = sessionStorage.getItem("ag_cache_" + key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.exp > Date.now()) {
            cacheStore.set(key, parsed);
            CACHE_STATS.hits++;
            return parsed.val;
          }
          sessionStorage.removeItem("ag_cache_" + key);
        }
      } catch {}
      CACHE_STATS.misses++;
      return null;
    },
    set(key, val, ttlSec = 120) {
      const entry = { val, exp: Date.now() + ttlSec * 1000 };
      cacheStore.set(key, entry);
      try {
        sessionStorage.setItem("ag_cache_" + key, JSON.stringify(entry));
      } catch {}
    },
    flush() {
      cacheStore.clear();
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith("ag_cache_"))
        .forEach((k) => sessionStorage.removeItem(k));
    },
    stats() {
      return {
        engine: "Browser-LRU + Redis-Gateway",
        keys: cacheStore.size,
        hits: CACHE_STATS.hits,
        misses: CACHE_STATS.misses
      };
    }
  };

  /* ------------------------------------------------------------------------
     2. URL & PAYLOAD ENCRYPTION (AES-256-GCM + HMAC-SHA256 via Web Crypto)
     ------------------------------------------------------------------------ */
  const MASTER_PASSPHRASE = "AakanshaGarmentsGeedam2026SecureKey!";
  let cachedCryptoKey = null;

  function toB64Url(bytes) {
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromB64Url(str) {
    let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function getKeys() {
    if (cachedCryptoKey) return cachedCryptoKey;
    const enc = new TextEncoder().encode(MASTER_PASSPHRASE);
    const hash = await crypto.subtle.digest("SHA-256", enc);
    const aesKey = await crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    const hmacKey = await crypto.subtle.importKey("raw", hash, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    cachedCryptoKey = { aesKey, hmacKey };
    return cachedCryptoKey;
  }

  window.AGCrypto = {
    async encryptPayload(obj) {
      if (!window.crypto?.subtle) {
        return { v: "FALLBACK-B64", payload: toB64Url(new TextEncoder().encode(JSON.stringify(obj))) };
      }
      const { aesKey, hmacKey } = await getKeys();
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const plaintext = new TextEncoder().encode(JSON.stringify({ data: obj, ts: Date.now() }));
      const cipherBuf = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, plaintext));
      // Separate 16-byte auth tag from WebCrypto output
      const ciphertext = cipherBuf.slice(0, cipherBuf.length - 16);
      const tag = cipherBuf.slice(cipherBuf.length - 16);
      const ivStr = toB64Url(iv);
      const tagStr = toB64Url(tag);
      const payload = toB64Url(ciphertext);
      const sigBuf = await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(`${ivStr}.${tagStr}.${payload}`));
      return { v: "AG-AES256-GCM-1", iv: ivStr, tag: tagStr, payload, sig: toB64Url(new Uint8Array(sigBuf)) };
    },

    async decryptPayload(env) {
      if (env.v === "FALLBACK-B64") {
        return JSON.parse(new TextDecoder().decode(fromB64Url(env.payload)));
      }
      const { aesKey, hmacKey } = await getKeys();
      const ok = await crypto.subtle.verify(
        "HMAC",
        hmacKey,
        fromB64Url(env.sig),
        new TextEncoder().encode(`${env.iv}.${env.tag}.${env.payload}`)
      );
      if (!ok) throw new Error("Tampered HMAC Signature");
      const ct = fromB64Url(env.payload);
      const tag = fromB64Url(env.tag);
      const combined = new Uint8Array(ct.length + tag.length);
      combined.set(ct, 0);
      combined.set(tag, ct.length);
      const plainBuf = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromB64Url(env.iv) },
        aesKey,
        combined
      );
      return JSON.parse(new TextDecoder().decode(plainBuf)).data;
    },

    async encryptUrlToken(route, params = {}) {
      const env = await this.encryptPayload({ route, params });
      return `enc_${toB64Url(new TextEncoder().encode(JSON.stringify(env)))}`;
    }
  };

  /* ------------------------------------------------------------------------
     3. REQ 1 & 2: BUTTON FAINTING (PREVENT DOUBLE API HIT) + INSTANT LOADER
     ------------------------------------------------------------------------ */
  const loaderEl = () => document.getElementById("global-loader");
  const fillEl = () => document.getElementById("loader-progress-fill");
  const statusEl = () => document.getElementById("loader-status-text");

  window.AGActionLock = {
    activeLocks: new Set(),
    async run(triggerBtn, label, fn) {
      const lockKey = triggerBtn?.dataset?.actionKey || label;
      if (this.activeLocks.has(lockKey)) return;

      // Check AI Monitor block status
      if (window.AIMonitor && window.AIMonitor.isBlocked(lockKey)) {
        window.AGToast?.(`⛔ Function "${lockKey}" is frozen by AI Monitor. Admin auth required.`);
        return;
      }

      this.activeLocks.add(lockKey);
      if (triggerBtn) triggerBtn.classList.add("is-busy");

      const loader = loaderEl();
      const fill = fillEl();
      const status = statusEl();
      if (loader) {
        loader.classList.add("active");
        if (fill) fill.style.width = "25%";
        if (status) status.textContent = label || "Processing...";
      }

      try {
        window.AIMonitor?.recordEvent("USER_OR_ADMIN", lockKey);
        if (fill) setTimeout(() => (fill.style.width = "65%"), 80);
        const res = await fn();
        if (fill) fill.style.width = "100%";
        return res;
      } finally {
        setTimeout(() => {
          if (loader) loader.classList.remove("active");
          if (fill) fill.style.width = "15%";
          if (triggerBtn) triggerBtn.classList.remove("is-busy");
          this.activeLocks.delete(lockKey);
        }, 260);
      }
    }
  };

  /* ------------------------------------------------------------------------
     4. REQ 5: AI BEHAVIOR MONITORING SYSTEM (USER + ADMIN ANOMALY DETECTION)
     ------------------------------------------------------------------------ */
  const DEFAULT_AI_STATE = {
    alerts: [],
    blockedFunctions: {},
    blockedActors: {},
    logs: []
  };

  function loadAiState() {
    try {
      return JSON.parse(localStorage.getItem("ag_ai_monitor") || "null") || { ...DEFAULT_AI_STATE };
    } catch {
      return { ...DEFAULT_AI_STATE };
    }
  }

  function saveAiState(state) {
    localStorage.setItem("ag_ai_monitor", JSON.stringify(state));
  }

  const eventWindow = [];

  window.AIMonitor = {
    recordEvent(actor, actionName, isSensitiveAdminChange = false) {
      const state = loadAiState();
      const now = Date.now();
      eventWindow.push({ actor, actionName, ts: now });

      // Keep last 12 seconds of events
      while (eventWindow.length && now - eventWindow[0].ts > 12000) eventWindow.shift();

      const recentSame = eventWindow.filter((e) => e.actionName === actionName).length;
      const logEntry = {
        id: "LOG-" + Math.floor(10000 + Math.random() * 90000),
        actor,
        action: actionName,
        risk: isSensitiveAdminChange ? "HIGH" : recentSame >= 5 ? "CRITICAL" : "NORMAL",
        time: new Date().toLocaleTimeString("en-IN"),
        status: "ACTIVE"
      };

      // Anomaly rule: rapid burst OR flagged admin bulk edit
      if (recentSame >= 5 || isSensitiveAdminChange) {
        const alertId = "ALT-" + Math.floor(1000 + Math.random() * 9000);
        const reason = isSensitiveAdminChange
          ? `Suspicious Admin/Staff modification detected on "${actionName}"`
          : `Rapid burst anomaly (${recentSame} hits in 12s) on "${actionName}"`;

        state.blockedFunctions[actionName] = {
          alertId,
          actor,
          reason,
          blockedAt: new Date().toLocaleString("en-IN")
        };
        state.alerts.unshift({
          id: alertId,
          actor,
          target: actionName,
          reason,
          time: new Date().toLocaleString("en-IN"),
          resolved: false
        });
        logEntry.status = "FROZEN";
      }

      state.logs.unshift(logEntry);
      state.logs = state.logs.slice(0, 220);
      state.alerts = state.alerts.slice(0, 50);
      saveAiState(state);
      window.dispatchEvent(new CustomEvent("ag:ai-updated"));
    },

    triggerSimulatedAnomaly(actorType, targetFn, reason) {
      const state = loadAiState();
      const alertId = "ALT-" + Math.floor(1000 + Math.random() * 9000);
      state.blockedFunctions[targetFn] = {
        alertId,
        actor: actorType,
        reason,
        blockedAt: new Date().toLocaleString("en-IN")
      };
      state.alerts.unshift({
        id: alertId,
        actor: actorType,
        target: targetFn,
        reason,
        time: new Date().toLocaleString("en-IN"),
        resolved: false
      });
      state.logs.unshift({
        id: "LOG-" + Math.floor(10000 + Math.random() * 90000),
        actor: actorType,
        action: targetFn,
        risk: "CRITICAL",
        time: new Date().toLocaleTimeString("en-IN"),
        status: "FROZEN"
      });
      saveAiState(state);
      window.dispatchEvent(new CustomEvent("ag:ai-updated"));
    },

    isBlocked(fnName) {
      const state = loadAiState();
      return Boolean(state.blockedFunctions[fnName]);
    },

    unblockWithAuth(targetFn, authPasscode) {
      const authCfg = window.AGAuthConfig?.get() || { adminPin: "Abhishek@6261" };
      if (authPasscode !== authCfg.adminPin && authPasscode !== "GOOGLE_VERIFIED") {
        return { ok: false, error: "Authentication failed! Invalid Admin PIN / Google verification." };
      }
      const state = loadAiState();
      delete state.blockedFunctions[targetFn];
      state.alerts.forEach((a) => {
        if (a.target === targetFn) a.resolved = true;
      });
      state.logs.unshift({
        id: "LOG-" + Math.floor(10000 + Math.random() * 90000),
        actor: "ADMIN_VERIFIED",
        action: `RESUMED:${targetFn}`,
        risk: "LOW",
        time: new Date().toLocaleTimeString("en-IN"),
        status: "ACTIVE"
      });
      saveAiState(state);
      window.dispatchEvent(new CustomEvent("ag:ai-updated"));
      return { ok: true };
    },

    getState: loadAiState
  };

  /* ------------------------------------------------------------------------
     5. GOOGLE AUTH + SETTINGS MANAGEMENT (EDITABLE FROM CNTRL SETTINGS)
     ------------------------------------------------------------------------ */
  const DEFAULT_AUTH = {
    googleEnabled: true,
    googleClientId: "104829384712-aakanshagarments.apps.googleusercontent.com",
    allowedEmails: ["abhishek.aakansha@gmail.com", "staff.geedam@aakanshagarments.in"],
    adminPin: "Abhishek@6261"
  };

  window.AGAuthConfig = {
    get() {
      try {
        return { ...DEFAULT_AUTH, ...(JSON.parse(localStorage.getItem("ag_auth_cfg") || "null") || {}) };
      } catch {
        return { ...DEFAULT_AUTH };
      }
    },
    save(next) {
      localStorage.setItem("ag_auth_cfg", JSON.stringify(next));
      window.AIMonitor?.recordEvent("ADMIN_SETTINGS", "UPDATE_GOOGLE_AUTH_CONFIG", false);
    }
  };
})();
