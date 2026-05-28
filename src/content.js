// content.js — akışı yönetir: kazı -> analiz -> panel. LinkedIn SPA olduğu için
// URL ve DOM değişikliklerini izleyip yeniden çalışır. AI tetiklemeyi background'a iletir.
(function () {
  const GD = window.__ghostDetector;
  let lastUrl = "";
  let lastKey = "";
  let lastResult = null;
  let lastData = null;

  function fingerprint(data) {
    return data.jobId || `${data.title}|${data.company}|${data.descriptionLength}`;
  }

  async function runAi(data, heuristic) {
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
            reposted: data.isReposted,
            repostGapDays: data.repostGapDays,
            applicantCount: data.applicantCount,
            activelyReviewing: data.activelyReviewing,
            hasNamedPoster: data.hasNamedPoster,
            hasSalary: data.hasSalary,
            jobState: data.jobState,
            expired: data.expired,
          },
          heuristic: { score: heuristic.score, reasons: heuristic.reasons },
        },
      });
      if (resp && resp.ok) {
        lastResult = { ...resp.result, source: "ai" };
        GD.renderPanel(lastResult, data, { onAiClick: runAi });
      } else {
        const msg =
          resp && resp.error === "NO_API_KEY"
            ? "API anahtarı yok. Eklenti simgesine tıklayıp ayarlardan ekleyin."
            : "AI analizi başarısız: " + (resp ? resp.error : "bilinmeyen hata");
        GD.renderPanel(heuristic, data, { aiError: msg, onAiClick: runAi });
      }
    } catch (e) {
      GD.renderPanel(heuristic, data, {
        aiError: "AI çağrısı yapılamadı: " + e.message,
        onAiClick: runAi,
      });
    }
  }

  async function analyzeCurrent(force) {
    if (!GD.isJobPage()) return;
    const data = GD.scrape();
    if (!data.title && !data.description) return;

    const key = fingerprint(data);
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
