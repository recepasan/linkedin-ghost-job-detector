// popup.js — aktif sekmedeki içerik script'i ile konuşur, sonuçları gösterir, ayarları yönetir.
const $ = (id) => document.getElementById(id);
const EMOJI = { low: "✅", medium: "⚠️", high: "🚫" };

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
    return null; // content script henüz yüklenmemiş olabilir
  }
}

function renderResult(result) {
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

  $("score-emoji").textContent = EMOJI[result.level] || "❓";
  $("score-num").textContent = `${result.score}/100${result.source === "ai" ? " · AI" : ""}`;
  $("score-verdict").textContent = result.verdict || "";
  $("bar-fill").style.width = result.score + "%";

  $("reasons").innerHTML = (result.reasons || [])
    .map((r) => {
      const pts = r.points !== "" && r.points != null ? `+${r.points}` : "•";
      return `<li><span class="pts">${pts}</span>${escapeHtml(r.label)}</li>`;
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

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

// --- Görünüm geçişi ---
$("tab-toggle").onclick = () => {
  const settings = $("settings-view");
  const result = $("result-view");
  const showSettings = settings.hidden;
  settings.hidden = !showSettings;
  result.hidden = showSettings;
  $("tab-toggle").textContent = showSettings ? "← Sonuç" : "⚙️ Ayarlar";
};

// --- Aksiyonlar ---
$("reanalyze").onclick = async () => {
  await sendToTab({ type: "RUN_ANALYSIS" });
  setTimeout(loadResult, 500);
};
$("run-ai").onclick = async () => {
  $("run-ai").textContent = "AI çalışıyor…";
  $("run-ai").disabled = true;
  await sendToTab({ type: "RUN_AI" });
  setTimeout(() => {
    loadResult();
    $("run-ai").textContent = "🤖 AI Analizi";
    $("run-ai").disabled = false;
  }, 600);
};

$("save").onclick = async () => {
  await chrome.storage.local.set({
    apiKey: $("apiKey").value.trim(),
    model: $("model").value,
    autoAi: $("autoAi").checked,
  });
  const msg = $("saved-msg");
  msg.hidden = false;
  setTimeout(() => (msg.hidden = true), 1500);
};

async function loadResult() {
  const resp = await sendToTab({ type: "GET_RESULT" });
  renderResult(resp && resp.result);
}

async function loadSettings() {
  const { apiKey, model, autoAi } = await chrome.storage.local.get([
    "apiKey", "model", "autoAi",
  ]);
  if (apiKey) $("apiKey").value = apiKey;
  if (model) $("model").value = model;
  $("autoAi").checked = !!autoAi;
}

loadResult();
loadSettings();
