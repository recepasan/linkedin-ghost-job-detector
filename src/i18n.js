// i18n.js — TR + EN sözlükleri ve dil yönetimi.
// Hem content script'lerde hem de popup'ta yüklenir; chrome.storage üzerinden
// senkronize olur (popup'tan dil değişince content script onChanged ile öğrenir).
(function () {
  const MESSAGES = {
    tr: {
      // Panel
      "panel.score_label": "Ghost Skoru",
      "panel.no_signals": "Belirgin ghost sinyali bulunamadı.",
      "panel.ai_button": "🤖 AI ile derin analiz",
      "panel.ai_busy": "AI analiz ediyor…",
      "panel.drag_tip": "Sürükleyerek taşı",
      "panel.close_title": "Kapat",

      // Karar
      "verdict.low": "Düşük risk — muhtemelen gerçek",
      "verdict.medium": "Orta risk — şüpheli",
      "verdict.high": "Yüksek risk — muhtemel hayalet ilan",

      // Sebepler
      "reason.suspended": "İlan LinkedIn tarafından şüpheli işaretlenmiş (suspend)",
      "reason.trustFlag": "İlan güven incelemesinden geçmiş/işaretli",
      "reason.closed": "İlan artık aktif değil (durum: {state})",
      "reason.expired": "İlan süresi dolmuş ama hâlâ listede görünüyor",
      "reason.veryLongWindow": "Çok uzun ilan süresi (~{days} gün) — sürekli alım olabilir",
      "reason.longWindow": "Uzun ilan süresi (~{days} gün)",
      "reason.veryOld": "İlan çok eski (~{days} gün) — hâlâ açık",
      "reason.old": "İlan eski (~{days} gün)",
      "reason.aging": "İlan {days} gündür açık",
      "reason.repostGap": "Yeniden yayınlanmış — orijinali ~{days} gün daha eski",
      "reason.reposted": "İlan yeniden yayınlanmış (reposted)",
      "reason.highApplicants": "Yüksek başvuru ({count}) olmasına rağmen ilan açık",
      "reason.evergreen": "\"Sürekli alım/yetenek havuzu\" ifadesi: \"{phrase}\"",
      "reason.buzzwords": "{count} klişe ifade (ör. \"{phrase}\")",
      "reason.noSalary": "Maaş bilgisi belirtilmemiş",
      "reason.shortDesc": "Açıklama çok kısa/muğlak",
      "reason.noDesc": "Açıklama metni okunamadı",
      "reason.activelyReviewing": "LinkedIn: başvurular aktif olarak inceleniyor (canlı ilan)",
      "reason.namedPoster": "İlanı yayınlayan kişi belli / işe alım ekibi ulaşılabilir",

      // Popup
      "popup.title": "👻 Ghost Job Detector (Beta)",
      "popup.settings_btn": "⚙️ Ayarlar",
      "popup.back_btn": "← Sonuç",
      "popup.no_result": "Bir LinkedIn iş ilanı açın. Analiz sayfada otomatik görünür.",
      "popup.reanalyze": "🔄 Yeniden Tara",
      "popup.ai_analyze": "🤖 AI Analizi",
      "popup.ai_running": "AI çalışıyor…",
      "popup.api_key": "OpenAI API Anahtarı",
      "popup.api_key_hint": "Anahtar yalnızca tarayıcınızda (chrome.storage) saklanır.",
      "popup.api_key_link": "Anahtar al ↗",
      "popup.model": "Model",
      "popup.auto_ai": "Her ilanda otomatik AI analizi yap",
      "popup.lang_label": "Panel dili",
      "popup.save": "Kaydet",
      "popup.saved": "✓ Kaydedildi",
      "model.4o_mini": "GPT-4o mini (hızlı/ucuz)",
      "model.4o": "GPT-4o (dengeli)",
      "model.5_4": "GPT-5.4 (en güçlü)",

      // Hatalar
      "err.contextInvalid": "Eklenti güncellendi/yeniden yüklendi. Lütfen sayfayı yenileyin (F5).",
      "err.aiFailed": "AI çağrısı yapılamadı: {msg}",
      "err.noApiKey": "API anahtarı yok. Eklenti simgesine tıklayıp ayarlardan ekleyin.",
      "err.aiGeneric": "AI analizi başarısız: {msg}",
    },

    en: {
      "panel.score_label": "Ghost Score",
      "panel.no_signals": "No clear ghost signals found.",
      "panel.ai_button": "🤖 Deep AI analysis",
      "panel.ai_busy": "AI analyzing…",
      "panel.drag_tip": "Drag to move",
      "panel.close_title": "Close",

      "verdict.low": "Low risk — likely real",
      "verdict.medium": "Medium risk — suspicious",
      "verdict.high": "High risk — likely ghost job",

      "reason.suspended": "Flagged as suspicious by LinkedIn (suspended)",
      "reason.trustFlag": "Marked in LinkedIn's trust review",
      "reason.closed": "Job is no longer active (state: {state})",
      "reason.expired": "Job has expired but is still listed",
      "reason.veryLongWindow": "Very long listing window (~{days} days) — possibly evergreen hiring",
      "reason.longWindow": "Long listing window (~{days} days)",
      "reason.veryOld": "Listing is very old (~{days} days) — still open",
      "reason.old": "Listing is old (~{days} days)",
      "reason.aging": "Open for {days} days",
      "reason.repostGap": "Reposted — original is ~{days} days older",
      "reason.reposted": "Job has been reposted",
      "reason.highApplicants": "High applicant count ({count}) yet still open",
      "reason.evergreen": "Evergreen-hiring phrase: \"{phrase}\"",
      "reason.buzzwords": "{count} cliché phrase(s) (e.g. \"{phrase}\")",
      "reason.noSalary": "No salary information",
      "reason.shortDesc": "Description is very short/vague",
      "reason.noDesc": "Could not read description text",
      "reason.activelyReviewing": "LinkedIn: applicants are being actively reviewed (live posting)",
      "reason.namedPoster": "Job poster is identifiable / hiring team is reachable",

      "popup.title": "👻 Ghost Job Detector (Beta)",
      "popup.settings_btn": "⚙️ Settings",
      "popup.back_btn": "← Result",
      "popup.no_result": "Open a LinkedIn job posting. The analysis appears automatically.",
      "popup.reanalyze": "🔄 Re-scan",
      "popup.ai_analyze": "🤖 AI Analysis",
      "popup.ai_running": "AI running…",
      "popup.api_key": "OpenAI API Key",
      "popup.api_key_hint": "Key is stored only in your browser (chrome.storage).",
      "popup.api_key_link": "Get a key ↗",
      "popup.model": "Model",
      "popup.auto_ai": "Run AI analysis automatically on every job",
      "popup.lang_label": "Panel language",
      "popup.save": "Save",
      "popup.saved": "✓ Saved",
      "model.4o_mini": "GPT-4o mini (fast/cheap)",
      "model.4o": "GPT-4o (balanced)",
      "model.5_4": "GPT-5.4 (most powerful)",

      "err.contextInvalid": "Extension was reloaded/updated. Please refresh the page (F5).",
      "err.aiFailed": "AI call failed: {msg}",
      "err.noApiKey": "No API key. Click the extension icon and add one in settings.",
      "err.aiGeneric": "AI analysis failed: {msg}",
    },
  };

  let currentLang = "tr";
  const listeners = [];

  function t(key, params) {
    const dict = MESSAGES[currentLang] || MESSAGES.tr;
    let s = dict[key] != null ? dict[key] : (MESSAGES.tr[key] != null ? MESSAGES.tr[key] : key);
    if (params) {
      for (const k in params) s = s.replace(new RegExp("\\{" + k + "\\}", "g"), params[k]);
    }
    return s;
  }

  function getLang() { return currentLang; }

  function setLang(lang, persist) {
    if (lang !== "tr" && lang !== "en") return;
    if (lang === currentLang) return;
    currentLang = lang;
    if (persist !== false) {
      try {
        if (chrome.runtime && chrome.runtime.id) chrome.storage.local.set({ lang });
      } catch (_) {}
    }
    listeners.forEach((fn) => { try { fn(currentLang); } catch (_) {} });
  }

  function onChange(fn) { listeners.push(fn); }

  // Kalıcı tercihi yükle
  try {
    if (chrome.runtime && chrome.runtime.id) {
      chrome.storage.local.get(["lang"], (r) => {
        if (r && r.lang && r.lang !== currentLang) setLang(r.lang, false);
      });
    }
  } catch (_) {}

  // Bağlamlar arası senkron: popup değiştirdiğinde content script aynı anda güncellensin.
  try {
    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes.lang && changes.lang.newValue) {
          setLang(changes.lang.newValue, false);
        }
      });
    }
  } catch (_) {}

  window.GhostI18n = { t, setLang, getLang, onChange, MESSAGES };
})();
