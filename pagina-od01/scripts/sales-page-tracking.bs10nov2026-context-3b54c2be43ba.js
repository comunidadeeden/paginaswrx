(() => {
  "use strict";

  const match = location.pathname.match(/^\/(pagina0[2-4]|pagina-od01)(?:\/|$)/i);
  if (!match) return;

  const pageId = match[1].toLowerCase();
  window.__RX26_SITE = true;

  const cfg = {
    pageId,
    source: pageId,
    pageType: "sales_page",
    launch: "BS10NOV2026",
    endpoint: "https://qdbqeypuytzcdyczyepu.supabase.co/functions/v1/raiox-quiz-collect",
    currency: "BRL",
    value: 47,
    sessionMaxAgeMs: 21600000,
    queueMaxAgeMs: 86400000,
  };

  const uuid = () => crypto.randomUUID
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        return (c === "x" ? r : (r & 3 | 8)).toString(16);
      });

  const validUuid = value =>
    typeof value === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

  const testMode = new URLSearchParams(location.search).get("rx_test") === "1";
  const stateKey = pageId + "_tracking_v1" + (testMode ? "_test" : "");
  const queueKey = pageId + "_delivery_queue_v1" + (testMode ? "_test" : "");
  let state = null;

  try {
    const saved = JSON.parse(sessionStorage.getItem(stateKey) || "null");
    if (
      saved
      && validUuid(saved.session_id)
      && validUuid(saved.page_view_event_id)
      && Number.isFinite(saved.saved_at)
      && Date.now() - saved.saved_at >= 0
      && Date.now() - saved.saved_at < cfg.sessionMaxAgeMs
    ) state = saved;
  } catch (_) {}

  if (!state) {
    state = {
      session_id: uuid(),
      page_view_event_id: uuid(),
      checkout_event_id: null,
      quality_evidence_event_id: null,
      quality_evidence_sent: false,
      cta_view_event_ids: {},
      cta_click_event_ids: {},
      saved_at: Date.now(),
    };
  }

  const saveState = () => {
    state.saved_at = Date.now();
    try { sessionStorage.setItem(stateKey, JSON.stringify(state)); } catch (_) {}
  };
  if (!state.cta_view_event_ids || typeof state.cta_view_event_ids !== "object" || Array.isArray(state.cta_view_event_ids)) state.cta_view_event_ids = {};
  if (!state.cta_click_event_ids || typeof state.cta_click_event_ids !== "object" || Array.isArray(state.cta_click_event_ids)) state.cta_click_event_ids = {};
  if (!state.cta_click_sent_positions || typeof state.cta_click_sent_positions !== "object" || Array.isArray(state.cta_click_sent_positions)) state.cta_click_sent_positions = {};
  saveState();

  const eventIdForCta = (bucket, ctaPosition) => {
    const map = bucket === "view" ? state.cta_view_event_ids : state.cta_click_event_ids;
    if (validUuid(map[ctaPosition])) return map[ctaPosition];
    map[ctaPosition] = uuid();
    saveState();
    return map[ctaPosition];
  };

  const pageStartedAt = performance.now();
  const qualityProperties = (event, interactionKind, target = null, evidenceOnly = false) => ({
    quality_version: 1,
    ...(evidenceOnly ? { quality_evidence_only: true } : {}),
    interaction_trusted: event?.isTrusted === true,
    page_visible: document.visibilityState === "visible",
    target_visible: target ? isVisibleCta(target) : true,
    automation_driver: navigator.webdriver === true,
    user_activation: navigator.userActivation?.hasBeenActive === true,
    interaction_kind: interactionKind,
    dwell_ms: Math.max(0, Math.round(performance.now() - pageStartedAt)),
  });

  const allowedAttributionKeys = [
    "utm_source","utm_medium","utm_campaign","utm_content","utm_term","utm_id",
    "utm_adset","utm_ad","fbclid","gclid","gbraid","wbraid","ttclid","msclkid",
    "meta_campaign_id","meta_campaign_name","meta_adset_id","meta_adset_name",
    "meta_ad_id","meta_ad_name","meta_creative_id","meta_creative_name",
    "meta_platform","meta_placement","src","sck","xcod"
  ];

  const params = new URLSearchParams(location.search);
  const attribution = {};
  // sck oficial do rastreamento: sempre numero_numero. URL -> cookie "index" -> localStorage "index".
  const pickSck = (v) => { const m = /^\s*(\d+_\d+)(?=$|[~|])/.exec(String(v || "")); return m ? m[1] : ""; };
  const getCleanSck = () => {
    const pick = pickSck;
    let v = "";
    try { v = pick(new URLSearchParams(location.search).get("sck")); } catch (_) {}
    if (!v) { const c = document.cookie.split("; ").find((x) => x.startsWith("index=")); if (c) { try { v = pick(decodeURIComponent(c.slice(6))); } catch (_) {} } }
    if (!v) { try { v = pick(localStorage.getItem("index")); } catch (_) {} }
    return v;
  };
  const withCleanSck = () => { const a = { ...attribution }; const sck = getCleanSck(); if (sck) a.sck = sck; else delete a.sck; return a; };
  const validCampaignValue = value => typeof value === "string" && value.length > 0 && value.length <= 250 && !value.includes("@");
  const newCampaign = ["utm_source","utm_medium","utm_campaign","utm_id","fbclid","gclid","gbraid","wbraid","ttclid","msclkid"].some(key => params.has(key));
  if (!newCampaign && state.attribution) {
    for (const key of allowedAttributionKeys) {
      const value = state.attribution[key];
      if (validCampaignValue(value)) attribution[key] = value;
    }
  }
  for (const key of allowedAttributionKeys) {
    const value = params.get(key);
    if (value && value.length <= 250 && !value.includes("@")) attribution[key] = value;
  }

  state.attribution = { ...attribution };
  saveState();

  const safeUrl = value => {
    try {
      const url = new URL(value, location.href);
      return /^https?:$/.test(url.protocol) ? url.origin + url.pathname : "";
    } catch (_) {
      return "";
    }
  };

  const loadQueue = () => {
    try {
      const rows = JSON.parse(localStorage.getItem(queueKey) || "[]");
      if (!Array.isArray(rows)) return [];
      return rows.filter(item =>
        item && item.payload && validUuid(item.payload.event_id)
        && Number.isFinite(item.queued_at)
        && Date.now() - item.queued_at >= 0
        && Date.now() - item.queued_at < cfg.queueMaxAgeMs
      ).slice(-40);
    } catch (_) {
      return [];
    }
  };

  const saveQueue = rows => {
    try { localStorage.setItem(queueKey, JSON.stringify(rows.slice(-40))); } catch (_) {}
  };

  const removeQueued = eventId =>
    saveQueue(loadQueue().filter(item => item.payload.event_id !== eventId));

  const enqueue = payload => {
    const rows = loadQueue().filter(item => item.payload.event_id !== payload.event_id);
    rows.push({ queued_at: Date.now(), payload });
    saveQueue(rows);
  };

  const send = async payload => {
    // Ads crawler has no visitor analytics context; keep operational events and server origin validation.
    if (payload.event_name === "analytics_context"
      && /(?:^|[\s;(])meta-externalads\/\d+(?:\.\d+)*(?=$|[\s;)])/i.test(navigator.userAgent || "")) {
      removeQueued(payload.event_id);
      return true;
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const response = await fetch(cfg.endpoint, {
          method: "POST",
          mode: "cors",
          credentials: "omit",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
          keepalive: true,
        });
        const result = await response.json().catch(() => null);
        if (
          response.ok
          && result?.ok === true
          && result?.stored === true
          && result?.event_id === payload.event_id
          && result?.page_id === pageId
        ) {
          removeQueued(payload.event_id);
          return true;
        }
        if (response.status < 500 && response.status !== 429 && response.status !== 409) break;
      } catch (_) {
        // retry
      } finally {
        clearTimeout(timer);
      }
      await new Promise(resolve => setTimeout(resolve, 500 * Math.pow(2, attempt)));
    }
    enqueue(payload);
    return false;
  };

// Captures the existing Google tag's identifiers; never creates another page_view.
function makePurchaseAnalyticsContext(readConsent, isTest, notifyReady) {
  let clientId = null, sessionId = null, requestedAt = 0, lastNotified = '', epoch = 0;
  const measurementId = 'G-D4Y6SYSD4H';
  const enabledHost = /^(?:(?:www\.)?eventoraioxhumano\.com|pv\.brunosimplicio\.com\.br)$/.test(location.hostname);
  const cidValid = v => typeof v === 'string' && /^\d{1,20}\.\d{1,20}$/.test(v);
  const sidValid = v => /^\d{1,15}$/.test(String(v || '')) && Number(v) > 0;
  function snapshot() {
    const consent = readConsent() || {};
    if (!enabledHost) return null;
    if (consent.analytics !== true || isTest()) {
      clientId = null; sessionId = null; requestedAt = 0; lastNotified = ''; epoch += 1;
      return {measurement_id: measurementId, analytics: false, advertising: false};
    }
    if (Date.now() - requestedAt > 15000) {
      requestedAt = Date.now();
      const requestEpoch = epoch;
      const accept = (key, value) => {
        if (requestEpoch !== epoch || readConsent()?.analytics !== true || isTest()) return;
        if (key === 'client_id' && cidValid(value)) clientId = value;
        if (key === 'session_id' && sidValid(value)) sessionId = Number(value);
        if (clientId && sessionId) {
          const signature = clientId + ':' + sessionId;
          if (signature !== lastNotified) {
            lastNotified = signature;
            setTimeout(() => { if (readConsent()?.analytics === true && !isTest()) notifyReady(); }, 0);
          }
        }
      };
      window.dataLayer = window.dataLayer || [];
      const gtag = typeof window.gtag === 'function' ? window.gtag : function(){window.dataLayer.push(arguments);};
      gtag('get', measurementId, 'client_id', value => accept('client_id', value));
      gtag('get', measurementId, 'session_id', value => accept('session_id', value));
    }
    return {measurement_id: measurementId, analytics: true, advertising: consent.advertising === true,
      ...(clientId && sessionId ? {client_id: clientId, session_id: sessionId} : {})};
  }
  return snapshot;
}

  const purchaseAnalytics = makePurchaseAnalyticsContext(()=>window.RXConsent?.get(),()=>testMode,()=>{void send(payload('analytics_context',uuid()));});
  const payload = (eventName, eventId, properties = {}) => ({
    event_id: eventId,
    session_id: state.session_id,
    event_name: eventName,
    page_id: pageId,
    page_type: cfg.pageType,
    source: cfg.source,
    lancamento: cfg.launch,
    occurred_at: new Date().toISOString(),
    page_url: safeUrl(location.href),
    referrer: safeUrl(document.referrer),
    attribution: withCleanSck(),
    properties: {...properties, analytics_context: purchaseAnalytics()},
    test_mode: testMode,
  });

  window.dataLayer = window.dataLayer || [];
  const pageTracked = { analytics: false, advertising: false };
  const pushGtm = (name, eventId, properties = {}, permissions = null) => {
    if (testMode) return;
    const consent = permissions || window.RXConsent?.get() || { analytics: false, advertising: false };
    if (name === "page_view") { pageTracked.analytics ||= consent.analytics; pageTracked.advertising ||= consent.advertising; }
    window.dataLayer.push({ rx: null });
    window.dataLayer.push({
      event: "rx_event",
      rx: {
        name,
        event_id: eventId,
        session_id: state.session_id,
        quiz_id: "",
        page_id: pageId,
        page_type: cfg.pageType,
        source: cfg.source,
        launch: cfg.launch,
        technical_launch: pageId,
        page_location: safeUrl(location.href),
        page_referrer: safeUrl(document.referrer),
        analytics: consent.analytics === true,
        advertising: consent.advertising === true,
        test_mode: testMode,
        traffic: {
          campaign_source: attribution.utm_source || "",
          campaign_medium: attribution.utm_medium || "",
          campaign_name: attribution.utm_campaign || "",
          campaign_content: attribution.utm_content || "",
          campaign_term: attribution.utm_term || "",
          campaign_id: attribution.utm_id || "",
        },
        params: { ...properties, session_id: state.session_id },
      },
    });
  };

  const trackedKeys = [
    "utm_source","utm_medium","utm_campaign","utm_content","utm_term","utm_id",
    "utm_adset","utm_ad","fbclid","gclid","gbraid","wbraid","ttclid","msclkid",
    "meta_campaign_id","meta_campaign_name","meta_adset_id","meta_adset_name",
    "meta_ad_id","meta_ad_name","meta_creative_id","meta_creative_name",
    "meta_platform","meta_placement","xcod"
  ];

  window.addEventListener("rx:consent-changed", () => {
    void send(payload('analytics_context',uuid()));
    const consent = window.RXConsent.get();
    const permissions = { analytics: consent.analytics && !pageTracked.analytics, advertising: consent.advertising && !pageTracked.advertising };
    if (permissions.analytics || permissions.advertising) pushGtm("page_view", state.page_view_event_id, { metric: "sales_page_view" }, permissions);
  });

  const isCheckoutUrl = (value) => {
    try {
      const host = new URL(value, location.href).hostname.toLowerCase();
      return host === "pay.kiwify.com.br" || host === "lastlink.com" || host === "pay.hotmart.com" || host === "hub.la" || host.endsWith(".hub.la");
    } catch (_) {
      return false;
    }
  };

  const checkoutLinks = () => [...document.querySelectorAll('a[href]')].filter((link) => isCheckoutUrl(link.href));

  const isVisibleCta = (link) => {
    if (!(link instanceof HTMLElement)) return false;
    const style = getComputedStyle(link);
    const rect = link.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
  };

  const reindexVisibleCtas = () => {
    const links = checkoutLinks();
    links.forEach((link) => {
      delete link.dataset.rxSalesPageCta;
      delete link.dataset.rxSalesPageCtaTotal;
    });
    const visible = links.filter(isVisibleCta);
    visible.forEach((link, index) => {
      link.dataset.rxSalesPageCta = String(index + 1);
      link.dataset.rxSalesPageCtaTotal = String(visible.length);
    });
    return visible;
  };


  // No clique, garante que o checkout leva o sck limpo (numero_numero), sem sufixo.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!link) return;
    try {
      const url = new URL(link.href, location.href);
      if (!isCheckoutUrl(url.toString())) return;
      const sck = getCleanSck() || pickSck(url.searchParams.get("sck"));
      if (sck) url.searchParams.set("sck", sck); else url.searchParams.delete("sck");
      link.href = url.toString();
    } catch (_) {}
  }, true);

  const prepareCheckoutLinks = () => {
    const links = checkoutLinks();
    links.forEach((link) => {
      try {
        const url = new URL(link.href, location.href);
        if (!isCheckoutUrl(url.toString())) return;

        url.searchParams.set("src", pageId);
        for (const key of trackedKeys) {
          const value = attribution[key];
          if (value && value.length <= 250) url.searchParams.set(key, value);
        }

        // Hubla persiste oficialmente UTMs. Mantém o utm_content original e acrescenta a página de origem.
        const pageMarker = "pg_" + cfg.pageId;
        const currentContent = url.searchParams.get("utm_content") || "";
        const contentParts = currentContent.split("~").filter(Boolean);
        if (!contentParts.includes(pageMarker)) {
          url.searchParams.set("utm_content", currentContent ? currentContent + "~" + pageMarker : pageMarker);
        }

        // sck vai exatamente como o rastreamento definiu (numero_numero), sem sufixo.
        const sck = getCleanSck() || pickSck(url.searchParams.get("sck"));
        if (sck) url.searchParams.set("sck", sck); else url.searchParams.delete("sck");

        link.href = url.toString();
      } catch (_) {}
    });
    return reindexVisibleCtas();
  };

  const ctaProperties = (link) => {
    const rawIndex = Number(link.dataset.rxSalesPageCta);
    const ctaIndex = Number.isInteger(rawIndex) && rawIndex > 0 ? rawIndex : 0;
    const rawTotal = Number(link.dataset.rxSalesPageCtaTotal);
    const ctaTotal = Number.isInteger(rawTotal) && rawTotal > 0 ? rawTotal : reindexVisibleCtas().length;
    const ctaPosition = ctaIndex > 0 ? "cta_" + String(ctaIndex).padStart(2, "0") : "cta";
    return {
      cta_position: ctaPosition,
      cta_index: ctaIndex,
      cta_total: ctaTotal,
      cta_text: (link.textContent || "").trim().replace(/\s+/g, " ").slice(0, 120),
      currency: cfg.currency,
      value: cfg.value,
    };
  };

  const viewedCtas = new Set();
  const trackCtaView = (link) => {
    const properties = ctaProperties(link);
    if (!properties.cta_index || viewedCtas.has(properties.cta_position)) return;
    viewedCtas.add(properties.cta_position);
    const eventId = eventIdForCta("view", properties.cta_position);
    pushGtm("rx_sales_page_cta_view", eventId, properties);
    void send(payload("cta_view", eventId, properties));
  };

  let ctaObserver = null;
  const observeVisibleCtas = () => {
    const visible = reindexVisibleCtas();
    if (ctaObserver) ctaObserver.disconnect();
    if (!("IntersectionObserver" in window)) return visible;
    ctaObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.35) continue;
        trackCtaView(entry.target);
        ctaObserver?.unobserve(entry.target);
      }
    }, { threshold: [0.35] });
    visible.forEach((link) => ctaObserver.observe(link));
    return visible;
  };

  const sendQualityEvidence = (event, interactionKind, target = null) => {
    if (state.quality_evidence_sent) return;
    const quality = qualityProperties(event, interactionKind, target, true);
    if (!quality.interaction_trusted || !quality.page_visible || quality.automation_driver || quality.dwell_ms < 250) return;
    if (!validUuid(state.quality_evidence_event_id)) state.quality_evidence_event_id = uuid();
    state.quality_evidence_sent = true;
    saveState();
    void send(payload("cta_click", state.quality_evidence_event_id, quality));
  };

  const bindQualityEvidence = () => {
    const handler = (event) => {
      const kind = event.type === "pointerdown" ? "pointer"
        : event.type === "touchstart" ? "touch"
          : event.type === "keydown" ? "keyboard"
            : "wheel";
      sendQualityEvidence(event, kind);
    };
    window.addEventListener("pointerdown", handler, { capture: true, passive: true });
    window.addEventListener("touchstart", handler, { capture: true, passive: true });
    window.addEventListener("keydown", handler, { capture: true });
    window.addEventListener("wheel", handler, { capture: true, passive: true });
  };

  const pageView = payload("page_view", state.page_view_event_id, { metric: "sales_page_view" });
  pushGtm("page_view", state.page_view_event_id, { metric: "sales_page_view" });
  void send(pageView);

  prepareCheckoutLinks();
  observeVisibleCtas();
  bindQualityEvidence();
  for (const item of loadQueue()) void send(item.payload);

  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element
      ? event.target.closest('a[href]')
      : null;
    if (!link || !isCheckoutUrl(link.href)) return;

    if (!link.dataset.rxSalesPageCta) reindexVisibleCtas();
    let checkoutDomain = "";
    try { checkoutDomain = new URL(link.href, location.href).hostname.toLowerCase(); } catch (_) {}
    const properties = {
      ...ctaProperties(link),
      ...qualityProperties(event, "checkout", link),
      checkout_provider: checkoutDomain === "pay.kiwify.com.br" ? "kiwify" : checkoutDomain === "lastlink.com" ? "lastlink" : checkoutDomain.endsWith("hub.la") ? "hubla" : (checkoutDomain === "pay.hotmart.com" ? "hotmart" : "other"),
      checkout_domain: checkoutDomain,
    };
    sendQualityEvidence(event, "checkout", link);
    trackCtaView(link);

    if (properties.cta_index && state.cta_click_sent_positions[properties.cta_position] !== true) {
      const ctaClickEventId = eventIdForCta("click", properties.cta_position);
      const clickPayload = payload("cta_click", ctaClickEventId, properties);
      // Queue before recording the logical send: navigation must not lose retries.
      enqueue(clickPayload);
      state.cta_click_sent_positions[properties.cta_position] = true;
      saveState();
      pushGtm("rx_sales_page_cta_click", ctaClickEventId, properties);
      void send(clickPayload);
    }

    if (state.checkout_event_sent !== true) {
      if (!validUuid(state.checkout_event_id)) state.checkout_event_id = uuid();
      const checkoutPayload = payload("checkout_click", state.checkout_event_id, properties);
      enqueue(checkoutPayload);
      state.checkout_event_sent = true;
      saveState();
      pushGtm("rx_checkout_click", state.checkout_event_id, properties);
      void send(checkoutPayload);
    }
  }, { capture: true });

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => observeVisibleCtas(), 180);
  });

  window.addEventListener("online", () => {
    for (const item of loadQueue()) void send(item.payload);
  });
})();