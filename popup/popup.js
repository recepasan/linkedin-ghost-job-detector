// popup.js — aktif sekmedeki içerik script'i ile konuşur, sonuçları gösterir,
// ayarları yönetir. Tüm metinler GhostI18n üzerinden çevrilir.
const $ = (id) => document.getElementById(id);
const t = (k, p) => window.GhostI18n.t(k, p);
const EMOJI = { low: "✅", medium: "⚠️", high: "🚫" };

let lastResult = null; // dil değişince sonuç kartını yeniden çizmek için

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToTab(message) {
  const tab = await activeTab();
  if (!tab || !/^https:\/\/www\.linkedin\.com\//.test(tab.url || "")) return null;
  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    return null;
  }
}

// data-i18n öznitelikli tüm DOM düğümlerini geçerli dile çevir.
function applyI18nToDom(root) {
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
}

function reasonText(r) {
  return r.key ? t(r.key, r.params || {}) : (r.label || "");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

function renderResult(result) {
  lastResult = result;
  const card = $("result-card");
  const none = $("no-result");
  if (!result) {
    card.hidden = true;
    none.hidden = false;
    return;
  }
  none.hidden = true;
  card.hidden = false;
  card.className = "lvl-" + result.level;

  const verdict = result.verdictKey ? t(result.verdictKey) : (result.verdict || "");
  const aiTag = result.source === "ai" ? " · AI" : "";

  $("score-emoji").textContent = EMOJI[result.level] || "❓";
  $("score-num").textContent = `${result.score}/100${aiTag}`;
  $("score-verdict").textContent = verdict;
  $("bar-fill").style.width = result.score + "%";

  $("reasons").innerHTML = (result.reasons || [])
    .map((r) => {
      const pts =
        r.points !== "" && r.points != null
          ? `${r.points >= 0 ? "+" : ""}${r.points}`
          : "•";
      return `<li><span class="pts">${pts}</span>${escapeHtml(reasonText(r))}</li>`;
    })
    .join("");

  const summary = $("summary");
  if (result.summary) {
    summary.hidden = false;
    summary.textContent = result.summary;
  } else {
    summary.hidden = true;
  }
}

// --- Görünüm geçişi ---
$("tab-toggle").onclick = () => {
  const settings = $("settings-view");
  const result = $("result-view");
  const showSettings = settings.hidden;
  settings.hidden = !showSettings;
  result.hidden = showSettings;
  $("tab-toggle").textContent = showSettings ? t("popup.back_btn") : t("popup.settings_btn");
};

// --- Aksiyonlar ---
$("reanalyze").onclick = async () => {
  await sendToTab({ type: "RUN_ANALYSIS" });
  setTimeout(loadResult, 500);
};
$("run-ai").onclick = async () => {
  $("run-ai").textContent = t("popup.ai_running");
  $("run-ai").disabled = true;
  await sendToTab({ type: "RUN_AI" });
  setTimeout(() => {
    loadResult();
    $("run-ai").textContent = t("popup.ai_analyze");
    $("run-ai").disabled = false;
  }, 600);
};

$("save").onclick = async () => {
  await chrome.storage.local.set({
    apiKey: $("apiKey").value.trim(),
    model: $("model").value,
    autoAi: $("autoAi").checked,
    lang: $("lang").value,
  });
  // Anında etkin: i18n setLang chrome.storage.onChanged ile öğreniyor ama
  // popup'taki çevirileri de hemen tazele.
  window.GhostI18n.setLang($("lang").value, false);
  const msg = $("saved-msg");
  msg.hidden = false;
  setTimeout(() => (msg.hidden = true), 1500);
};

async function loadResult() {
  const resp = await sendToTab({ type: "GET_RESULT" });
  renderResult(resp && resp.result);
}

async function loadSettings() {
  const { apiKey, model, autoAi, lang } = await chrome.storage.local.get([
    "apiKey", "model", "autoAi", "lang",
  ]);
  if (apiKey) $("apiKey").value = apiKey;
  if (model) $("model").value = model;
  $("autoAi").checked = !!autoAi;
  $("lang").value = lang || "tr";
}

// Dil değişiminde tüm metinleri tazele (sonuç kartı dahil).
window.GhostI18n.onChange(() => {
  applyI18nToDom(document);
  if (lastResult) renderResult(lastResult);
  // Aktif sekme/durum etiketi
  const settingsVisible = !$("settings-view").hidden;
  $("tab-toggle").textContent = settingsVisible ? t("popup.back_btn") : t("popup.settings_btn");
});

// İlk yüklemede çevirileri uygula
applyI18nToDom(document);
loadResult();
loadSettings();
