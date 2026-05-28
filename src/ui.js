// ui.js — Sayfaya yüzen skor kartı enjekte eder ve günceller. Tüm metinler
// GhostI18n.t() üzerinden çevrilir; dil değişince son render parametreleri
// hatırlanarak panel yeniden çizilir.
(function () {
  const GD = (window.__ghostDetector = window.__ghostDetector || {});
  const t = (k, p) => (window.GhostI18n ? window.GhostI18n.t(k, p) : k);
  const PANEL_ID = "ghost-detector-panel";

  function levelEmoji(level) {
    return { low: "✅", medium: "⚠️", high: "🚫" }[level] || "❓";
  }

  // Bir sebep nesnesini insan-okur metne çevirir.
  // Heuristic: { key, params } — i18n. AI: { label } — düz metin (model dilinde).
  function reasonText(r) {
    if (r.key) return t(r.key, r.params || {});
    return r.label || "";
  }

  function reasonsHtml(reasons) {
    if (!reasons || !reasons.length) {
      return `<li class="gd-empty">${escapeHtml(t("panel.no_signals"))}</li>`;
    }
    return reasons
      .map((r) => {
        const pts =
          r.points !== "" && r.points != null
            ? `<span class="gd-pts">${r.points >= 0 ? "+" : ""}${r.points}</span>`
            : '<span class="gd-pts gd-pts-ai">•</span>';
        return `<li>${pts}${escapeHtml(reasonText(r))}</li>`;
      })
      .join("");
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  }

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function applyPos(panel, pos) {
    if (!pos) return;
    panel.style.left = pos.left + "px";
    panel.style.top = pos.top + "px";
    panel.style.right = "auto";
  }

  function savePos(left, top) {
    try {
      if (chrome.runtime && chrome.runtime.id) chrome.storage.local.set({ panelPos: { left, top } });
    } catch (_) {}
  }

  function makeDraggable(panel, handle) {
    if (!handle) return;
    handle.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) return;
      e.preventDefault();
      const rect = panel.getBoundingClientRect();
      const offsetX = e.clientX - rect.left;
      const offsetY = e.clientY - rect.top;
      panel.classList.add("gd-dragging");

      function onMove(ev) {
        const left = clamp(ev.clientX - offsetX, 0, window.innerWidth - panel.offsetWidth);
        const top = clamp(ev.clientY - offsetY, 0, window.innerHeight - 36);
        panel.style.left = left + "px";
        panel.style.top = top + "px";
        panel.style.right = "auto";
      }
      function onUp() {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        panel.classList.remove("gd-dragging");
        savePos(parseInt(panel.style.left, 10) || 0, parseInt(panel.style.top, 10) || 0);
      }
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  }

  // Dil değişiminde yeniden çizebilmek için son parametreleri sakla.
  let lastArgs = null;

  GD.renderPanel = function (result, data, opts) {
    opts = opts || {};
    lastArgs = { result, data, opts };

    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement("div");
      panel.id = PANEL_ID;
      document.body.appendChild(panel);
      try {
        if (chrome.runtime && chrome.runtime.id) {
          chrome.storage.local.get(["panelPos"], (r) => r && r.panelPos && applyPos(panel, r.panelPos));
        }
      } catch (_) {}
    }

    const aiTag =
      result.source === "ai" ? '<span class="gd-aibadge">AI</span>' : "";

    // Verdict: heuristic'te key gelir, AI'da düz metin
    const verdictText = result.verdictKey ? t(result.verdictKey) : (result.verdict || "");

    panel.className = `gd-level-${result.level}`;
    panel.innerHTML = `
      <div class="gd-header" title="${escapeHtml(t("panel.drag_tip"))}">
        <span class="gd-emoji">${levelEmoji(result.level)}</span>
        <div class="gd-title">
          <strong>${escapeHtml(t("panel.score_label"))}: ${result.score}/100 ${aiTag}</strong>
          <div class="gd-verdict">${escapeHtml(verdictText)}</div>
        </div>
        <button class="gd-close" title="${escapeHtml(t("panel.close_title"))}">×</button>
      </div>
      <div class="gd-bar"><div class="gd-bar-fill" style="width:${result.score}%"></div></div>
      <ul class="gd-reasons">${reasonsHtml(result.reasons)}</ul>
      ${result.summary ? `<p class="gd-summary">${escapeHtml(result.summary)}</p>` : ""}
      <div class="gd-actions">
        <button class="gd-ai-btn" ${opts.aiBusy ? "disabled" : ""}>
          ${escapeHtml(opts.aiBusy ? t("panel.ai_busy") : t("panel.ai_button"))}
        </button>
      </div>
      ${opts.aiError ? `<p class="gd-error">${escapeHtml(opts.aiError)}</p>` : ""}
    `;

    panel.querySelector(".gd-close").onclick = () => panel.remove();
    const aiBtn = panel.querySelector(".gd-ai-btn");
    if (aiBtn && opts.onAiClick) aiBtn.onclick = () => opts.onAiClick(data, result);
    makeDraggable(panel, panel.querySelector(".gd-header"));
  };

  // Dil değişiminde paneli aynı sonuçla yeniden çiz.
  if (window.GhostI18n && window.GhostI18n.onChange) {
    window.GhostI18n.onChange(() => {
      if (lastArgs && document.getElementById(PANEL_ID)) {
        GD.renderPanel(lastArgs.result, lastArgs.data, lastArgs.opts);
      }
    });
  }
})();
