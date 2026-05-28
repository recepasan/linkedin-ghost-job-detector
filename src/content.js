// content.js — akışı yönetir: kazı -> analiz -> panel. LinkedIn SPA olduğu için
// URL ve DOM değişikliklerini izleyip yeniden çalışır. AI tetiklemeyi background'a iletir.
(function () {
  const GD = window.__ghostDetector;
  const t = (k, p) => (window.GhostI18n ? window.GhostI18n.t(k, p) : k);
  const VOYAGER_TAG = "__ghost_detector_voyager__";
  let lastUrl = "";
  let lastKey = "";
  let lastResult = null;
  let lastData = null;
  const apiByJob = {}; // jobId -> GD.parseVoyager sonucu (interceptor'dan)

  function fingerprint(data) {
    return data.jobId || `${data.title}|${data.company}|${data.descriptionLength}`;
  }

  // Eklenti yeniden yüklenince/güncellenince eski content script'in chrome.* erişimi
  // kopar ("Extension context invalidated"). Bunu güvenle yönetmek için kontrol.
  function contextValid() {
    try {
      return !!(chrome.runtime && chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }
  function isContextError(e) {
    return /Extension context invalidated|message port closed|receiving end does not exist/i.test(
      (e && e.message) || ""
    );
  }

  // MAIN world'deki interceptor'dan gelen Voyager JSON'unu yakala.
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const d = event.data;
    if (!d || d.source !== VOYAGER_TAG || !d.payload) return;
    const parsed = GD.parseVoyager(d.payload);
    if (parsed && parsed.jobId) {
      apiByJob[parsed.jobId] = parsed;
      lastKey = ""; // kesin veri geldi, yeniden analiz et
      schedule(true);
    }
  });

  async function runAi(data, heuristic) {
    if (!contextValid()) {
      GD.renderPanel(heuristic, data, {
        aiError: t("err.contextInvalid"),
        onAiClick: runAi,
      });
      return;
    }
    GD.renderPanel(heuristic, data, { aiBusy: true, onAiClick: runAi });
    try {
      const resp = await chrome.runtime.sendMessage({
        type: "ANALYZE_AI",
        payload: {
          title: data.title,
          company: data.company,
          description: data.description.slice(0, 6000),
          metaText: data.metaText,
          facts: {
            ageDays: data.ageDays,
            listedAt: data.listedAt ? new Date(data.listedAt).toISOString().slice(0, 10) : null,
            expireAt: data.expireAt ? new Date(data.expireAt).toISOString().slice(0, 10) : null,
            listingWindowDays: data.listingWindowDays,
            reposted: data.isReposted,
            repostGapDays: data.repostGapDays,
            applicantCount: data.applicantCount,
            activelyReviewing: data.activelyReviewing,
            hasNamedPoster: data.hasNamedPoster,
            hasSalary: data.hasSalary,
            jobState: data.jobState,
            expired: data.expired,
            suspended: data.suspended,
            dataSource: data.source,
          },
          heuristic: { score: heuristic.score, reasons: heuristic.reasons },
          lang: window.GhostI18n ? window.GhostI18n.getLang() : "tr",
        },
      });
      if (resp && resp.ok) {
        lastResult = { ...resp.result, source: "ai" };
        GD.renderPanel(lastResult, data, { onAiClick: runAi });
      } else {
        const msg =
          resp && resp.error === "NO_API_KEY"
            ? t("err.noApiKey")
            : t("err.aiGeneric", { msg: (resp && resp.error) || "unknown error" });
        GD.renderPanel(heuristic, data, { aiError: msg, onAiClick: runAi });
      }
    } catch (e) {
      GD.renderPanel(heuristic, data, {
        aiError: isContextError(e) ? t("err.contextInvalid") : t("err.aiFailed", { msg: e.message }),
        onAiClick: runAi,
      });
    }
  }

  async function analyzeCurrent(force) {
    if (!contextValid()) {
      obs.disconnect(); // eski script: chrome.* erişimi koptu, gözlemeyi bırak
      return;
    }
    if (!GD.isJobPage()) return;
    const dom = GD.scrape();
    // Aktif ilan için kesin API verisi geldiyse birleştir.
    const api = dom.jobId ? apiByJob[dom.jobId] : null;
    const data = GD.merge(dom, api);
    if (!data.title && !data.description) return;

    const key = fingerprint(data) + (api ? ":api" : "");
    if (!force && key === lastKey) return; // aynı ilan, tekrar etme
    lastKey = key;

    const result = GD.analyze(data);
    lastResult = result;
    lastData = data;

    const { autoAi } = await chrome.storage.local.get(["autoAi"]);
    GD.renderPanel(result, data, { onAiClick: runAi });
    if (autoAi) runAi(data, result);
  }

  // SPA navigasyonu: URL değişimini ve DOM mutasyonunu izle (debounce'lı).
  let debounce;
  function schedule(force) {
    clearTimeout(debounce);
    debounce = setTimeout(() => analyzeCurrent(force), 600);
  }

  const obs = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      lastKey = "";
      schedule(true);
    } else {
      schedule(false);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });

  // Popup'tan gelen istekler
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "GET_RESULT") {
      sendResponse({ result: lastResult, data: lastData });
    } else if (msg.type === "RUN_ANALYSIS") {
      analyzeCurrent(true).then(() => sendResponse({ ok: true }));
      return true; // async
    } else if (msg.type === "RUN_AI" && lastData && lastResult) {
      runAi(lastData, lastResult).then(() => sendResponse({ ok: true }));
      return true;
    }
  });

  lastUrl = location.href;
  schedule(true);
})();
