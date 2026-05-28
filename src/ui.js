// ui.js — Sayfaya yüzen skor kartı enjekte eder ve günceller.
(function () {
  const GD = (window.__ghostDetector = window.__ghostDetector || {});
  const PANEL_ID = "ghost-detector-panel";

  function levelEmoji(level) {
    return { low: "✅", medium: "⚠️", high: "🚫" }[level] || "❓";
  }

  function reasonsHtml(reasons) {
    if (!reasons || !reasons.length) {
      return '<li class="gd-empty">Belirgin ghost sinyali bulunamadı.</li>';
    }
    return reasons
      .map((r) => {
        const pts =
          r.points !== "" && r.points != null
            ? `<span class="gd-pts">+${r.points}</span>`
            : '<span class="gd-pts gd-pts-ai">•</span>';
        return `<li>${pts}${escapeHtml(r.label)}</li>`;
      })
      .join("");
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  }

  GD.renderPanel = function (result, data, opts) {
    opts = opts || {};
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement("div");
      panel.id = PANEL_ID;
      document.body.appendChild(panel);
    }

    const aiTag =
      result.source === "ai"
        ? '<span class="gd-aibadge">AI</span>'
        : "";

    panel.className = `gd-level-${result.level}`;
    panel.innerHTML = `
      <div class="gd-header">
        <span class="gd-emoji">${levelEmoji(result.level)}</span>
        <div class="gd-title">
          <strong>Ghost Skoru: ${result.score}/100 ${aiTag}</strong>
          <div class="gd-verdict">${escapeHtml(result.verdict)}</div>
        </div>
        <button class="gd-close" title="Kapat">×</button>
      </div>
      <div class="gd-bar"><div class="gd-bar-fill" style="width:${result.score}%"></div></div>
      <ul class="gd-reasons">${reasonsHtml(result.reasons)}</ul>
      ${result.summary ? `<p class="gd-summary">${escapeHtml(result.summary)}</p>` : ""}
      <div class="gd-actions">
        <button class="gd-ai-btn" ${opts.aiBusy ? "disabled" : ""}>
          ${opts.aiBusy ? "AI analiz ediyor…" : "🤖 AI ile derin analiz"}
        </button>
      </div>
      ${opts.aiError ? `<p class="gd-error">${escapeHtml(opts.aiError)}</p>` : ""}
    `;

    panel.querySelector(".gd-close").onclick = () => panel.remove();
    const aiBtn = panel.querySelector(".gd-ai-btn");
    if (aiBtn && opts.onAiClick) aiBtn.onclick = () => opts.onAiClick(data, result);
  };
})();
