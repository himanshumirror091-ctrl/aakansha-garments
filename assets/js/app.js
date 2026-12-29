/* ==========================================================================
   AAKANSHA GARMENT'S — Main Application & /AakanshaGarmentsCNTRL Controller
   ========================================================================== */

(function () {
  const PAGE_SIZE = 50;
  const AUTO_LOAD_ROW = 30;

  let currentLang = localStorage.getItem("ag_lang") || "en";
  let activeCategory = "all";
  let activeOccasion = "all";
  let searchQuery = "";
  let catalogLoadedCount = PAGE_SIZE;
  let userReportLoadedCount = PAGE_SIZE;
  let adminOrdersLoadedCount = PAGE_SIZE;
  let adminInvLoadedCount = PAGE_SIZE;
  let adminLogsLoadedCount = PAGE_SIZE;
  let adminTab = "overview";
  let adminSession = JSON.parse(sessionStorage.getItem("ag_admin_session") || "null");
  let pendingUnblockTarget = null;
  let cart = JSON.parse(localStorage.getItem("ag_cart") || "[]");

  /* ------------------------------------------------------------------------
     TOAST & OFFLINE DETECTION
     ------------------------------------------------------------------------ */
  let toastTimer;
  window.AGToast = function (msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2800);
  };

  function updateOnlineState() {
    const banner = document.getElementById("offline-banner");
    if (banner) banner.classList.toggle("visible", !navigator.onLine);
  }
  window.addEventListener("online", updateOnlineState);
  window.addEventListener("offline", updateOnlineState);
  updateOnlineState();

  /* ------------------------------------------------------------------------
     ROUTER: Storefront vs /AakanshaGarmentsCNTRL (NO /admin route)
     ------------------------------------------------------------------------ */
  function isAdminRoute() {
    return (
      window.location.pathname.toLowerCase().includes("aakanshagarmentscntrl") ||
      window.location.hash.toLowerCase().includes("aakanshagarmentscntrl")
    );
  }

  window.navigateToView = function (view, triggerBtn) {
    window.AGActionLock.run(triggerBtn, view === "cntrl" ? "Opening AakanshaGarmentsCNTRL..." : "Loading Storefront...", async () => {
      if (view === "cntrl") {
        window.location.hash = "#/AakanshaGarmentsCNTRL";
      } else {
        window.location.hash = "#home";
      }
      renderRoute();
    });
  };

  function renderRoute() {
    const storeView = document.getElementById("storefront-view");
    const cntrlView = document.getElementById("cntrl-view");
    if (isAdminRoute()) {
      storeView.style.display = "none";
      cntrlView.style.display = "block";
      renderAdminCNTRL();
    } else {
      cntrlView.style.display = "none";
      storeView.style.display = "block";
      renderCategoryPills();
      renderOccasionPills();
      renderCatalog();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.addEventListener("hashchange", renderRoute);
  window.addEventListener("storage", (e) => {
    if (e.key && (e.key.startsWith("ag_custom_") || e.key === "ag_orders_list")) {
      window.AGCache.flush();
      renderCategoryPills();
      renderOccasionPills();
      renderCatalog();
      renderUserReport();
    }
  });

  /* ------------------------------------------------------------------------
     LANGUAGE SWITCHER (EN / हिंदी)
     ------------------------------------------------------------------------ */
  function applyLanguage(lang) {
    currentLang = lang;
    localStorage.setItem("ag_lang", lang);
    document.querySelectorAll(".lang-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.lang === lang);
    });
    document.querySelectorAll("[data-en][data-hi]").forEach((el) => {
      el.innerHTML = lang === "hi" ? el.dataset.hi : el.dataset.en;
    });
    document.querySelectorAll("[data-en-ph][data-hi-ph]").forEach((el) => {
      el.placeholder = lang === "hi" ? el.dataset.hiPh : el.dataset.enPh;
    });
    renderCategoryPills();
    renderOccasionPills();
    renderCatalog();
    renderUserReport();
  }

  document.querySelectorAll(".lang-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      window.AGActionLock.run(btn, "Switching Language...", async () => {
        applyLanguage(btn.dataset.lang);
        window.AGToast(btn.dataset.lang === "hi" ? "भाषा: हिंदी सक्रिय" : "Language: English Active");
      });
    });
  });

  /* ------------------------------------------------------------------------
     STOREFRONT: CATEGORIES, A-TO-Z CATALOG (50/PAGE + AUTO LOAD AT ROW 30)
     ------------------------------------------------------------------------ */
  function renderCategoryPills() {
    const wrap = document.getElementById("category-pills");
    if (!wrap) return;
    const cats = window.AGStoreData.getCategories();
    wrap.innerHTML = cats.map((c) => `
      <button type="button" class="cat-pill ${activeCategory === c.id ? "active" : ""}" data-cat="${c.id}">
        ${currentLang === "hi" ? c.hi : c.en}
      </button>
    `).join("");

    wrap.querySelectorAll(".cat-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.AGActionLock.run(btn, "Filtering A-Z Collection...", async () => {
          activeCategory = btn.dataset.cat;
          catalogLoadedCount = PAGE_SIZE;
          renderCategoryPills();
          renderCatalog();
        });
      });
    });
  }

  function renderOccasionPills() {
    const wrap = document.getElementById("occasion-pills");
    if (!wrap) return;
    const occs = window.AGStoreData.getOccasions();
    wrap.innerHTML = occs.map((o) => `
      <button type="button" class="cat-pill ${activeOccasion === o.id ? "active" : ""}" data-occ="${o.id}">
        ${currentLang === "hi" ? o.hi : o.en}
      </button>
    `).join("");

    wrap.querySelectorAll("[data-occ]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.AGActionLock.run(btn, "Filtering by Occasion...", async () => {
          activeOccasion = btn.dataset.occ;
          catalogLoadedCount = PAGE_SIZE;
          renderOccasionPills();
          renderCatalog();
        });
      });
    });
  }

  function getFilteredCatalog() {
    return window.AGStoreData.getCatalog().filter((item) => {
      const catOk = activeCategory === "all" || item.cat === activeCategory;
      const occOk = activeOccasion === "all" || item.occasion === activeOccasion;
      const q = searchQuery.trim().toLowerCase();
      const qOk = !q || item.nameEn.toLowerCase().includes(q) || item.nameHi.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
      return catOk && occOk && qOk;
    });
  }

  let catalogObserver = null;
  function renderCatalog() {
    const grid = document.getElementById("catalog-grid");
    const info = document.getElementById("catalog-page-info");
    if (!grid) return;

    const cacheKey = `catalog:${activeCategory}:${activeOccasion}:${searchQuery}:${catalogLoadedCount}`;
    let cachedSlice = window.AGCache.get(cacheKey);
    const filtered = getFilteredCatalog();

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="state-panel" style="grid-column:1/-1;">
          <h3>${currentLang === "hi" ? "कोई कपड़ा नहीं मिला" : "Zero Search Results"}</h3>
          <p>${currentLang === "hi" ? "कृपया दूसरा नाम या श्रेणी चुनकर देखें।" : "No garments matched your filter. Try clearing the search or choosing All A–Z Clothes."}</p>
          <button type="button" class="btn btn-gold btn-sm" id="reset-search-btn">${currentLang === "hi" ? "सभी कपड़े दिखाएं" : "Reset Filters"}</button>
        </div>
      `;
      document.getElementById("reset-search-btn")?.addEventListener("click", () => {
        activeCategory = "all";
        activeOccasion = "all";
        searchQuery = "";
        const inp = document.getElementById("catalog-search");
        if (inp) inp.value = "";
        catalogLoadedCount = PAGE_SIZE;
        renderCategoryPills();
        renderOccasionPills();
        renderCatalog();
      });
      if (info) info.textContent = "0 / 0";
      return;
    }

    if (!cachedSlice) {
      cachedSlice = filtered.slice(0, catalogLoadedCount);
      window.AGCache.set(cacheKey, cachedSlice, 90);
    }

    grid.innerHTML = cachedSlice.map((p, idx) => `
      <article class="mirror-card product-card" data-row-index="${idx + 1}">
        <div class="product-thumb">
          <img src="${p.img}" alt="${p.nameEn}" loading="lazy" />
          <span class="product-badge">${p.badge} • #${idx + 1}</span>
        </div>
        <div class="product-body">
          <div class="product-cat">${p.cat} • ${p.id}</div>
          <h3 class="product-title">${currentLang === "hi" ? p.nameHi : p.nameEn}</h3>
          <div class="product-meta">${p.sizes} • Stock: ${p.stock}</div>
          <div class="product-price-row">
            <span class="product-price">₹${p.price}</span>
            <button type="button" class="btn btn-primary btn-sm" data-add-cart="${p.id}" data-action-key="ADD_CART_${p.id}">
              ${currentLang === "hi" ? "+ चुनें" : "+ Select"}
            </button>
          </div>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-add-cart]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.AGActionLock.run(btn, "Adding to Bag...", async () => {
          const item = window.AGStoreData.getCatalog().find((x) => x.id === btn.dataset.addCart);
          if (item) {
            cart.push(item);
            localStorage.setItem("ag_cart", JSON.stringify(cart));
            updateCartBadge();
            window.AGToast(`Added: ${item.nameEn} (₹${item.price})`);
          }
        });
      });
    });

    if (info) {
      info.textContent = `Showing ${cachedSlice.length} of ${filtered.length} items (50/page • Auto-loads at row 30)`;
    }

    // REQ 3: Auto-load next 50 items when user scrolls to row 30 of the latest page
    if (catalogObserver) catalogObserver.disconnect();
    if (cachedSlice.length < filtered.length) {
      const triggerRow = Math.max(1, cachedSlice.length - (PAGE_SIZE - AUTO_LOAD_ROW));
      const targetCard = grid.querySelector(`[data-row-index="${triggerRow}"]`);
      if (targetCard) {
        catalogObserver = new IntersectionObserver((entries) => {
          if (entries[0].isIntersecting) {
            catalogObserver.disconnect();
            catalogLoadedCount += PAGE_SIZE;
            renderCatalog();
            window.AGToast("⚡ Row 30 reached — Auto-loaded next 50 items!");
          }
        }, { threshold: 0.2 });
        catalogObserver.observe(targetCard);
      }
    }
  }

  document.getElementById("catalog-search")?.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    catalogLoadedCount = PAGE_SIZE;
    renderCatalog();
  });

  document.getElementById("load-more-catalog")?.addEventListener("click", (e) => {
    window.AGActionLock.run(e.currentTarget, "Loading Next 50 Clothes...", async () => {
      catalogLoadedCount += PAGE_SIZE;
      renderCatalog();
    });
  });

  /* ------------------------------------------------------------------------
     USER-SIDE REPORTS (50 PER PAGE + AUTO-LOAD AT ROW 30 + MOBILE CARDS)
     ------------------------------------------------------------------------ */
  let userReportObserver = null;
  function renderUserReport() {
    const tbody = document.getElementById("user-report-tbody");
    const info = document.getElementById("user-report-info");
    if (!tbody) return;

    const allOrders = window.AGStoreData.getOrders();
    if (allOrders.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7"><div class="state-panel"><h3>${currentLang === "hi" ? "अभी कोई बिल नहीं है" : "No Bills Yet"}</h3><p>${currentLang === "hi" ? "जब आप कोई प्रोडक्ट या ऑर्डर जोड़ेंगे, तो उसका बिल यहाँ Pending में दिखेगा।" : "When a product or order is added, its Pending bill will appear here automatically."}</p></div></td></tr>`;
      if (info) info.textContent = "0 Bills (50/page • Auto-loads at row 30)";
      return;
    }

    const slice = allOrders.slice(0, userReportLoadedCount);
    tbody.innerHTML = slice.map((r, idx) => `
      <tr data-user-row="${idx + 1}">
        <td data-label="Row">#${idx + 1}</td>
        <td data-label="Bill No"><strong>${r.billNo}</strong></td>
        <td data-label="Item">${r.item}</td>
        <td data-label="Category">${r.category}</td>
        <td data-label="Qty">${r.qty}</td>
        <td data-label="Amount">₹${r.amount}</td>
        <td data-label="Status"><span class="status-pill ${r.status === "Completed" ? "status-ok" : "status-warn"}">${r.status}</span></td>
      </tr>
    `).join("");

    if (info) info.textContent = `Showing ${slice.length} of ${allOrders.length} bills (50/page • Auto-loads at row 30)`;

    if (userReportObserver) userReportObserver.disconnect();
    if (slice.length < allOrders.length) {
      const triggerRow = Math.max(1, slice.length - (PAGE_SIZE - AUTO_LOAD_ROW));
      const rowEl = tbody.querySelector(`[data-user-row="${triggerRow}"]`);
      if (rowEl) {
        userReportObserver = new IntersectionObserver((entries) => {
          if (entries[0].isIntersecting) {
            userReportObserver.disconnect();
            userReportLoadedCount += PAGE_SIZE;
            renderUserReport();
            window.AGToast("⚡ Report Row 30 reached — Auto-loaded next 50 rows!");
          }
        }, { threshold: 0.2 });
        userReportObserver.observe(rowEl);
      }
    }
  }

  /* ------------------------------------------------------------------------
     CART / ORDER FORM WITH INLINE VALIDATION & ENCRYPTED API TEST
     ------------------------------------------------------------------------ */
  function updateCartBadge() {
    const el = document.getElementById("cart-count");
    if (el) el.textContent = cart.length;
  }
  updateCartBadge();

  // Persist draft form state (Req 12: Session Expiry draft preservation)
  ["ord-name", "ord-phone", "ord-notes"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const saved = localStorage.getItem("ag_draft_" + id);
    if (saved) el.value = saved;
    el.addEventListener("input", () => localStorage.setItem("ag_draft_" + id, el.value));
  });

  document.getElementById("order-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const btn = e.submitter || e.target.querySelector("button[type='submit']");
    const nameEl = document.getElementById("ord-name");
    const phoneEl = document.getElementById("ord-phone");
    const nameErr = document.getElementById("err-ord-name");
    const phoneErr = document.getElementById("err-ord-phone");

    let valid = true;
    if (!nameEl.value.trim()) {
      nameEl.classList.add("has-error");
      nameErr.classList.add("visible");
      valid = false;
    } else {
      nameEl.classList.remove("has-error");
      nameErr.classList.remove("visible");
    }

    if (phoneEl.value.replace(/\D/g, "").length < 10) {
      phoneEl.classList.add("has-error");
      phoneErr.classList.add("visible");
      valid = false;
    } else {
      phoneEl.classList.remove("has-error");
      phoneErr.classList.remove("visible");
    }

    if (!valid) return;

    window.AGActionLock.run(btn, "Encrypting & Preparing Order...", async () => {
      const itemsText = cart.length
        ? cart.map((c) => `${c.nameEn} (₹${c.price})`).join(", ")
        : document.getElementById("ord-category").value;
      const totalAmt = cart.length ? cart.reduce((sum, c) => sum + Number(c.price || 0), 0) : 0;

      const createdBill = window.AGStoreData.addOrderBill({
        customer: nameEl.value.trim(),
        area: "Geedam / Customer",
        item: itemsText,
        category: cart.length ? cart[0].cat : document.getElementById("ord-category").value,
        qty: cart.length || 1,
        amount: totalAmt,
        payment: "WhatsApp Order"
      });
      renderUserReport();

      const env = await window.AGCrypto.encryptPayload({
        billNo: createdBill.billNo,
        customer: nameEl.value.trim(),
        phone: phoneEl.value.trim(),
        items: itemsText
      });

      document.getElementById("encrypted-preview").textContent = JSON.stringify(env, null, 2);
      const waMsg = encodeURIComponent(
        `🛍️ *NEW ORDER (${createdBill.billNo}) — ${STORE_CONFIG.name}*\nCustomer: ${nameEl.value.trim()}\nPhone: ${phoneEl.value.trim()}\nItems: ${itemsText}\nNotes: ${document.getElementById("ord-notes").value.trim() || "None"}`
      );
      window.open(`https://wa.me/${STORE_CONFIG.whatsapp}?text=${waMsg}`, "_blank", "noopener");
      window.AGToast(`✅ Bill ${createdBill.billNo} created (Pending) & encrypted!`);
    });
  });

  /* ------------------------------------------------------------------------
     ADMIN CNTRL PANEL (/AakanshaGarmentsCNTRL)
     ------------------------------------------------------------------------ */
  function renderAdminCNTRL() {
    const authGate = document.getElementById("cntrl-auth-gate");
    const workspace = document.getElementById("cntrl-workspace");
    if (!authGate || !workspace) return;

    if (!adminSession) {
      authGate.style.display = "block";
      workspace.style.display = "none";
      const cfg = window.AGAuthConfig.get();
      document.getElementById("auth-client-display").textContent = cfg.googleEnabled
        ? `Google OAuth Active (${cfg.googleClientId.slice(0, 22)}...)`
        : "Google OAuth Disabled in Settings";
      return;
    }

    authGate.style.display = "none";
    workspace.style.display = "grid";
    document.getElementById("cntrl-user-badge").textContent = `${adminSession.name} (${adminSession.role})`;
    renderAiAlertsBanner();
    renderAdminTabContent();
  }

  document.getElementById("google-login-btn")?.addEventListener("click", (e) => {
    window.AGActionLock.run(e.currentTarget, "Verifying Google Identity...", async () => {
      const cfg = window.AGAuthConfig.get();
      const email = document.getElementById("login-google-email").value.trim().toLowerCase();
      if (!email || !cfg.allowedEmails.map((x) => x.toLowerCase()).includes(email)) {
        window.AIMonitor.recordEvent("UNKNOWN_LOGIN", "GOOGLE_AUTH_FAILED", true);
        window.AGToast("⛔ Permission Denied: Email not in Allowed Admin/Staff list!");
        return;
      }
      adminSession = { email, name: email.split("@")[0], role: email.includes("abhishek") ? "OWNER ADMIN" : "STAFF" };
      sessionStorage.setItem("ag_admin_session", JSON.stringify(adminSession));
      window.AIMonitor.recordEvent(adminSession.role, "GOOGLE_LOGIN_SUCCESS", false);
      renderAdminCNTRL();
    });
  });

  document.getElementById("pin-login-btn")?.addEventListener("click", (e) => {
    window.AGActionLock.run(e.currentTarget, "Authenticating PIN...", async () => {
      const pin = document.getElementById("login-pin").value;
      const cfg = window.AGAuthConfig.get();
      if (pin !== cfg.adminPin) {
        window.AIMonitor.recordEvent("PIN_ATTEMPT", "INVALID_ADMIN_PIN", true);
        window.AGToast("⛔ Invalid Admin PIN");
        return;
      }
      adminSession = { email: cfg.allowedEmails[0], name: "Abhishek Aakansha", role: "OWNER ADMIN" };
      sessionStorage.setItem("ag_admin_session", JSON.stringify(adminSession));
      renderAdminCNTRL();
    });
  });

  document.getElementById("cntrl-logout-btn")?.addEventListener("click", () => {
    adminSession = null;
    sessionStorage.removeItem("ag_admin_session");
    renderAdminCNTRL();
  });

  document.querySelectorAll("[data-cntrl-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      window.AGActionLock.run(btn, "Loading Module...", async () => {
        adminTab = btn.dataset.cntrlTab;
        document.querySelectorAll("[data-cntrl-tab]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderAdminTabContent();
      });
    });
  });

  function renderAiAlertsBanner() {
    const banner = document.getElementById("ai-alerts-banner");
    if (!banner) return;
    const state = window.AIMonitor.getState();
    const activeAlerts = state.alerts.filter((a) => !a.resolved);
    if (!activeAlerts.length) {
      banner.style.display = "none";
      return;
    }
    const latest = activeAlerts[0];
    banner.style.display = "flex";
    banner.innerHTML = `
      <div>
        <strong style="color:#fecaca;">🤖 AI BEHAVIOR ALERT (${activeAlerts.length} Active):</strong>
        <span style="color:#fff;font-size:0.88rem;">${latest.reason} — Function <code>${latest.target}</code> AUTO-FROZEN!</span>
      </div>
      <button type="button" class="btn btn-gold btn-sm" onclick="openUnblockModal('${latest.target}')">
        🔐 Verify &amp; Resume Function
      </button>
    `;
  }

  window.openUnblockModal = function (targetFn) {
    pendingUnblockTarget = targetFn;
    document.getElementById("unblock-target-label").textContent = targetFn;
    document.getElementById("unblock-modal").classList.add("open");
  };

  document.getElementById("confirm-unblock-btn")?.addEventListener("click", (e) => {
    window.AGActionLock.run(e.currentTarget, "Verifying Admin Auth...", async () => {
      const pin = document.getElementById("unblock-pin-input").value;
      const res = window.AIMonitor.unblockWithAuth(pendingUnblockTarget, pin);
      if (!res.ok) {
        window.AGToast(res.error);
        return;
      }
      document.getElementById("unblock-modal").classList.remove("open");
      document.getElementById("unblock-pin-input").value = "";
      window.AGToast(`✅ "${pendingUnblockTarget}" verified and resumed!`);
      renderAiAlertsBanner();
      renderAdminTabContent();
    });
  });

  window.addEventListener("ag:ai-updated", () => {
    if (isAdminRoute() && adminSession) {
      renderAiAlertsBanner();
      if (adminTab === "ai-monitor") renderAdminTabContent();
    }
  });

  function renderAdminTabContent() {
    const host = document.getElementById("cntrl-tab-host");
    if (!host) return;
    const cacheStats = window.AGCache.stats();
    const aiState = window.AIMonitor.getState();
    const cfg = window.AGAuthConfig.get();

    if (adminTab === "overview") {
      const totalCatalog = window.AGStoreData.getCatalog().length;
      const totalOrders = window.AGStoreData.getOrders().length;
      host.innerHTML = `
        <div class="kpi-grid">
          <div class="mirror-card kpi-card"><div class="kpi-label">A-Z Catalog</div><div class="kpi-val">${totalCatalog}</div><div class="kpi-sub">All Categories Active</div></div>
          <div class="mirror-card kpi-card"><div class="kpi-label">Total Bills</div><div class="kpi-val">${totalOrders}</div><div class="kpi-sub">50/page Auto-Pagination</div></div>
          <div class="mirror-card kpi-card"><div class="kpi-label">Cache Engine</div><div class="kpi-val">${cacheStats.hits} Hits</div><div class="kpi-sub">${cacheStats.engine}</div></div>
          <div class="mirror-card kpi-card"><div class="kpi-label">AI Alerts</div><div class="kpi-val">${aiState.alerts.filter((a) => !a.resolved).length}</div><div class="kpi-sub">${Object.keys(aiState.blockedFunctions).length} Frozen Functions</div></div>
        </div>
        <div class="mirror-card" style="padding:20px;margin-bottom:18px;">
          <h3 style="font-family:var(--font-display);color:#fff;margin-bottom:8px;">Category Sales Distribution (Geedam Store)</h3>
          <div class="chart-bars">
            <div class="chart-col"><div class="chart-bar" style="height:88%;"></div><span>Sarees</span></div>
            <div class="chart-col"><div class="chart-bar" style="height:76%;"></div><span>Kurtis</span></div>
            <div class="chart-col"><div class="chart-bar" style="height:64%;"></div><span>Men's</span></div>
            <div class="chart-col"><div class="chart-bar" style="height:58%;"></div><span>Kids</span></div>
            <div class="chart-col"><div class="chart-bar" style="height:49%;"></div><span>Winter</span></div>
            <div class="chart-col"><div class="chart-bar" style="height:42%;"></div><span>Fabrics</span></div>
          </div>
        </div>
        <div class="mirror-card" style="padding:18px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;">
          <div>
            <strong style="color:#fff;">Redis / Browser Cache Controls</strong>
            <div style="font-size:0.8rem;color:var(--text-3);">Keys: ${cacheStats.keys} | Hits: ${cacheStats.hits} | Misses: ${cacheStats.misses}</div>
          </div>
          <button type="button" class="btn btn-gold btn-sm" id="flush-cache-btn">Flush Cache</button>
        </div>
      `;
      document.getElementById("flush-cache-btn")?.addEventListener("click", (e) => {
        window.AGActionLock.run(e.currentTarget, "Flushing Cache...", async () => {
          window.AGCache.flush();
          window.AGToast("Cache cleared!");
          renderAdminTabContent();
        });
      });
      return;
    }

    if (adminTab === "orders") {
      const allOrders = window.AGStoreData.getOrders();
      const slice = allOrders.slice(0, adminOrdersLoadedCount);
      host.innerHTML = `
        <div class="mirror-card" style="padding:18px;">
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
            <h3 style="font-family:var(--font-display);color:#fff;">All Orders &amp; Bills (${slice.length}/${allOrders.length})</h3>
            <span class="status-pill status-ok">50/page • Auto-loads at Row 30</span>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Row</th><th>Bill</th><th>Customer</th><th>Item</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
              <tbody id="admin-orders-tbody">
                ${slice.length ? slice.map((r, i) => `
                  <tr data-ao-row="${i + 1}">
                    <td data-label="Row">#${i + 1}</td>
                    <td data-label="Bill"><strong>${r.billNo}</strong></td>
                    <td data-label="Customer">${r.customer}</td>
                    <td data-label="Item">${r.item}</td>
                    <td data-label="Amount">₹${r.amount}</td>
                    <td data-label="Status"><span class="status-pill ${r.status === "Completed" ? "status-ok" : "status-warn"}">${r.status}</span></td>
                    <td data-label="Action">
                      ${r.status === "Pending"
                        ? `<button type="button" class="btn btn-emerald btn-sm" data-deliver-bill="${r.billNo}">✅ Mark Delivered</button>`
                        : `<span style="font-size:0.78rem;color:var(--emerald);">Delivered ✓</span>`}
                    </td>
                  </tr>
                `).join("") : `<tr><td colspan="7"><div class="state-panel"><h3>No Bills Yet</h3><p>Add a product or customer order — its Pending bill will appear here automatically.</p></div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
      host.querySelectorAll("[data-deliver-bill]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.AGActionLock.run(btn, "Updating Delivery Status...", async () => {
            window.AGStoreData.markDelivered(btn.dataset.deliverBill);
            renderUserReport();
            renderAdminTabContent();
            window.AGToast(`✅ ${btn.dataset.deliverBill} marked Delivered (Completed)!`);
          });
        });
      });
      observeAdminRow("admin-orders-tbody", "data-ao-row", slice.length, allOrders.length, () => {
        adminOrdersLoadedCount += PAGE_SIZE;
        renderAdminTabContent();
      });
      return;
    }

    if (adminTab === "add-product") {
      const cats = window.AGStoreData.getCategories().filter((c) => c.id !== "all");
      const occs = window.AGStoreData.getOccasions().filter((o) => o.id !== "all");
      host.innerHTML = `
        <div style="display:grid;gap:18px;">
          <div class="mirror-card" style="padding:22px;">
            <h3 style="font-family:var(--font-display);color:#fff;margin-bottom:6px;">➕ Add New Garment Product</h3>
            <p style="font-size:0.84rem;color:var(--text-3);margin-bottom:16px;">Add any cloth item with Category, Occasion ("Kab/Kaise Chahiye"), Price &amp; Photo — appears immediately on the storefront.</p>
            <form id="admin-add-product-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
              <div>
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">Product Name (English) *</label>
                <input type="text" id="np-name-en" class="form-control" required placeholder="e.g. Bridal Silk Lehenga" />
              </div>
              <div>
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">Product Name (Hindi)</label>
                <input type="text" id="np-name-hi" class="form-control" placeholder="जैसे: ब्राइडल सिल्क लहंगा" />
              </div>
              <div>
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">Category *</label>
                <select id="np-cat" class="form-control">
                  ${cats.map((c) => `<option value="${c.id}">${c.en} (${c.hi})</option>`).join("")}
                </select>
              </div>
              <div>
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">When / How Needed (Kab Kaise Chahiye) *</label>
                <select id="np-occ" class="form-control">
                  ${occs.map((o) => `<option value="${o.id}">${o.en} (${o.hi})</option>`).join("")}
                </select>
              </div>
              <div>
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">Price (₹) *</label>
                <input type="number" id="np-price" class="form-control" required value="999" min="50" />
              </div>
              <div>
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">Sizes</label>
                <input type="text" id="np-sizes" class="form-control" value="S, M, L, XL, XXL" />
              </div>
              <div>
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">Stock Qty</label>
                <input type="number" id="np-stock" class="form-control" value="15" min="1" />
              </div>
              <div>
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">Select Store Photo</label>
                <select id="np-img-preset" class="form-control">
                  <option value="assets/images/saree-showcase.jpg">Saree Showcase</option>
                  <option value="assets/images/teal-anarkali.jpg">Teal Anarkali</option>
                  <option value="assets/images/white-suit-dupatta.jpg">White Suit Dupatta</option>
                  <option value="assets/images/kurti-pack.jpg">Kurti Pack</option>
                  <option value="assets/images/ethnic-duo.jpg">Ethnic Duo</option>
                  <option value="assets/images/shop-shelves.jpg">Shop Shelves</option>
                </select>
              </div>
              <div style="grid-column:1/-1;">
                <label style="font-size:0.78rem;display:block;margin-bottom:4px;">Or Upload New Photo (Optional)</label>
                <input type="file" id="np-img-file" class="form-control" accept="image/*" />
              </div>
              <div style="grid-column:1/-1;">
                <button type="submit" class="btn btn-primary">Save &amp; Publish Product</button>
              </div>
            </form>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;">
            <form id="admin-add-cat-form" class="mirror-card" style="padding:20px;display:grid;gap:10px;">
              <h4 style="font-family:var(--font-display);color:#fff;">🏷️ Add New Clothing Category</h4>
              <input type="text" id="nc-en" class="form-control" required placeholder="Category (English) e.g. Lehanga & Sherwani" />
              <input type="text" id="nc-hi" class="form-control" placeholder="Category (Hindi) e.g. लहंगा व शेरवानी" />
              <button type="submit" class="btn btn-gold btn-sm">Add Category</button>
            </form>

            <form id="admin-add-occ-form" class="mirror-card" style="padding:20px;display:grid;gap:10px;">
              <h4 style="font-family:var(--font-display);color:#fff;">📅 Add "Kab / Kaise Chahiye" Option</h4>
              <input type="text" id="no-en" class="form-control" required placeholder="Occasion (English) e.g. Haldi / Mehndi" />
              <input type="text" id="no-hi" class="form-control" placeholder="Occasion (Hindi) e.g. हल्दी / मेहंदी स्पेशल" />
              <button type="submit" class="btn btn-gold btn-sm">Add Occasion Option</button>
            </form>
          </div>
        </div>
      `;

      document.getElementById("admin-add-product-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const btn = e.submitter;
        window.AGActionLock.run(btn, "Saving New Garment...", async () => {
          const fileInput = document.getElementById("np-img-file");
          let imgSrc = document.getElementById("np-img-preset").value;
          if (fileInput?.files?.[0]) {
            imgSrc = await new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.readAsDataURL(fileInput.files[0]);
            });
          }
          const created = window.AGStoreData.addProduct({
            nameEn: document.getElementById("np-name-en").value.trim(),
            nameHi: document.getElementById("np-name-hi").value.trim(),
            cat: document.getElementById("np-cat").value,
            occasion: document.getElementById("np-occ").value,
            price: document.getElementById("np-price").value,
            sizes: document.getElementById("np-sizes").value,
            stock: document.getElementById("np-stock").value,
            img: imgSrc
          });
          window.AGCache.flush();
          renderCatalog();
          window.AGToast(`✅ Added "${created.nameEn}" (${created.id}) to Store!`);
          e.target.reset();
        });
      });

      document.getElementById("admin-add-cat-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        window.AGActionLock.run(e.submitter, "Adding Category...", async () => {
          window.AGStoreData.addCategory(document.getElementById("nc-en").value.trim(), document.getElementById("nc-hi").value.trim());
          window.AGCache.flush();
          renderCategoryPills();
          renderAdminTabContent();
          window.AGToast("✅ New Category Added!");
        });
      });

      document.getElementById("admin-add-occ-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        window.AGActionLock.run(e.submitter, "Adding Occasion...", async () => {
          window.AGStoreData.addOccasion(document.getElementById("no-en").value.trim(), document.getElementById("no-hi").value.trim());
          window.AGCache.flush();
          renderOccasionPills();
          renderAdminTabContent();
          window.AGToast("✅ New Occasion Option Added!");
        });
      });
      return;
    }

    if (adminTab === "inventory") {
      const fullInv = window.AGStoreData.getCatalog();
      const slice = fullInv.slice(0, adminInvLoadedCount);
      host.innerHTML = `
        <div class="mirror-card" style="padding:18px;">
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
            <h3 style="font-family:var(--font-display);color:#fff;">Inventory Report (${slice.length}/${fullInv.length})</h3>
            <span class="status-pill status-ok">50/page • Auto-loads at Row 30</span>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Row</th><th>SKU</th><th>Garment</th><th>Category</th><th>Occasion</th><th>Price</th><th>Stock</th></tr></thead>
              <tbody id="admin-inv-tbody">
                ${slice.map((p, i) => `
                  <tr data-ai-row="${i + 1}">
                    <td data-label="Row">#${i + 1}</td>
                    <td data-label="SKU">${p.id}</td>
                    <td data-label="Garment">${p.nameEn}</td>
                    <td data-label="Category">${p.cat.toUpperCase()}</td>
                    <td data-label="Occasion">${(p.occasion || "daily").toUpperCase()}</td>
                    <td data-label="Price">₹${p.price}</td>
                    <td data-label="Stock">${p.stock} pcs</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
      observeAdminRow("admin-inv-tbody", "data-ai-row", slice.length, fullInv.length, () => {
        adminInvLoadedCount += PAGE_SIZE;
        renderAdminTabContent();
      });
      return;
    }

    if (adminTab === "ai-monitor") {
      const logs = aiState.logs.slice(0, adminLogsLoadedCount);
      const blockedKeys = Object.keys(aiState.blockedFunctions);
      host.innerHTML = `
        <div class="mirror-card" style="padding:18px;margin-bottom:16px;">
          <h3 style="font-family:var(--font-display);color:#fff;margin-bottom:8px;">AI Behavior Monitoring &amp; Auto-Freeze Controls</h3>
          <p style="font-size:0.85rem;color:var(--text-3);margin-bottom:12px;">Detects anomalous user bursts and suspicious admin/staff modifications, auto-freezes the exact function, and requires authentication to resume.</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            <button type="button" class="btn btn-danger btn-sm" id="sim-user-anomaly">Simulate User Burst Anomaly</button>
            <button type="button" class="btn btn-danger btn-sm" id="sim-admin-anomaly">Simulate Suspicious Admin Change</button>
          </div>
          ${blockedKeys.length ? `
            <div style="margin-top:14px;display:grid;gap:8px;">
              ${blockedKeys.map((fn) => `
                <div style="padding:10px 14px;border-radius:10px;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.4);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                  <div><strong style="color:#fca5a5;">FROZEN: ${fn}</strong><div style="font-size:0.78rem;color:var(--text-2);">${aiState.blockedFunctions[fn].reason}</div></div>
                  <button type="button" class="btn btn-gold btn-sm" onclick="openUnblockModal('${fn}')">🔐 Auth &amp; Start</button>
                </div>
              `).join("")}
            </div>
          ` : `<p style="margin-top:12px;color:var(--emerald);font-size:0.84rem;">✅ All functions running normally. No active freezes.</p>`}
        </div>
        <div class="mirror-card" style="padding:18px;">
          <h3 style="font-family:var(--font-display);color:#fff;margin-bottom:12px;">AI Activity &amp; Security Log (${logs.length})</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Row</th><th>Log ID</th><th>Actor</th><th>Action</th><th>Risk</th><th>Status</th></tr></thead>
              <tbody id="admin-logs-tbody">
                ${logs.length ? logs.map((l, i) => `
                  <tr data-al-row="${i + 1}">
                    <td data-label="Row">#${i + 1}</td>
                    <td data-label="Log ID">${l.id}</td>
                    <td data-label="Actor">${l.actor}</td>
                    <td data-label="Action">${l.action}</td>
                    <td data-label="Risk">${l.risk}</td>
                    <td data-label="Status"><span class="status-pill ${l.status === "FROZEN" ? "status-blocked" : "status-ok"}">${l.status}</span></td>
                  </tr>
                `).join("") : `<tr><td colspan="6" style="text-align:center;">No security events recorded yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById("sim-user-anomaly")?.addEventListener("click", () => {
        window.AIMonitor.triggerSimulatedAnomaly("USER_IP_103.42", "CATALOG_EXPORT_API", "High-rate scraping burst detected (18 req/2s)");
      });
      document.getElementById("sim-admin-anomaly")?.addEventListener("click", () => {
        window.AIMonitor.triggerSimulatedAnomaly("STAFF_SESSION", "BULK_PRICE_OVERRIDE", "Unusual off-hours bulk price modification detected");
      });
      return;
    }

    if (adminTab === "settings") {
      host.innerHTML = `
        <div class="mirror-card" style="padding:22px;">
          <h3 style="font-family:var(--font-display);color:#fff;margin-bottom:6px;">Google Authentication &amp; Security Settings</h3>
          <p style="font-size:0.86rem;color:var(--text-3);margin-bottom:16px;">Add, edit, or change Google OAuth Client ID, allowed Admin/Staff Google emails, and Master PIN.</p>
          <form id="auth-settings-form" style="display:grid;gap:14px;max-width:560px;">
            <div>
              <label style="display:block;font-size:0.82rem;margin-bottom:6px;">Google OAuth Client ID</label>
              <input type="text" id="cfg-client-id" class="form-control" value="${cfg.googleClientId}" />
            </div>
            <div>
              <label style="display:block;font-size:0.82rem;margin-bottom:6px;">Allowed Admin &amp; Staff Google Emails (comma separated)</label>
              <input type="text" id="cfg-emails" class="form-control" value="${cfg.allowedEmails.join(", ")}" />
            </div>
            <div>
              <label style="display:block;font-size:0.82rem;margin-bottom:6px;">Admin Verification PIN (for Unblock &amp; Fallback)</label>
              <input type="text" id="cfg-pin" class="form-control" value="${cfg.adminPin}" />
            </div>
            <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
              <input type="checkbox" id="cfg-google-enabled" ${cfg.googleEnabled ? "checked" : ""} />
              <span>Require Google Authentication on Admin &amp; Staff Login</span>
            </label>
            <button type="submit" class="btn btn-gold" style="width:fit-content;">Save Auth Settings</button>
          </form>
        </div>
      `;
      document.getElementById("auth-settings-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const btn = e.submitter;
        window.AGActionLock.run(btn, "Saving Google Auth Settings...", async () => {
          window.AGAuthConfig.save({
            googleClientId: document.getElementById("cfg-client-id").value.trim(),
            allowedEmails: document.getElementById("cfg-emails").value.split(",").map((s) => s.trim()).filter(Boolean),
            adminPin: document.getElementById("cfg-pin").value.trim() || "Abhishek@6261",
            googleEnabled: document.getElementById("cfg-google-enabled").checked
          });
          window.AGToast("✅ Google Auth settings updated!");
        });
      });
    }
  }

  function observeAdminRow(tbodyId, attr, loaded, total, onTrigger) {
    if (loaded >= total) return;
    const tbody = document.getElementById(tbodyId);
    const triggerRow = Math.max(1, loaded - (PAGE_SIZE - AUTO_LOAD_ROW));
    const el = tbody?.querySelector(`[${attr}="${triggerRow}"]`);
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        obs.disconnect();
        onTrigger();
        window.AGToast("⚡ Row 30 reached — Auto-loaded next 50 report rows!");
      }
    }, { threshold: 0.2 });
    obs.observe(el);
  }

  // Mobile Menu
  const navToggle = document.getElementById("nav-toggle");
  const navLinks = document.getElementById("nav-links");
  navToggle?.addEventListener("click", () => navLinks?.classList.toggle("open"));
  navLinks?.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => navLinks.classList.remove("open")));

  // Init
  applyLanguage(currentLang);
  renderRoute();
})();
