// background.js — OpenAI API ile derin metin analizi (opsiyonel).
// API anahtarı chrome.storage.local içinde tutulur; çağrı service worker'dan yapılır.
const DEFAULT_MODEL = "gpt-4o-mini";

const PROMPTS = {
  tr: {
    intro:
      'Sen bir işe alım uzmanısın. Aşağıdaki LinkedIn iş ilanının "hayalet ilan" (ghost job) olma olasılığını değerlendir.\n\nHayalet ilan: şirketin aktif olarak işe almadığı halde açık tuttuğu ilanlar (CV havuzu oluşturma, marka görünürlüğü, sürekli açık "evergreen" ilanlar, çok eski/tekrar yayınlanan, muğlak ve kişiselleştirilmemiş ilanlar).',
    factsNote:
      'Not: "activelyReviewing=true" ve "hasNamedPoster=true" ilanın CANLI/gerçek olduğuna işaret eder (ghost skorunu düşür). "reposted=true", uzun "ageDays", "expired=true" veya "jobState != LISTED" ghost olasılığını artırır.',
    heuristicLabel: "Kural tabanlı ön skor",
    titleLabel: "Başlık", companyLabel: "Şirket", metaLabel: "Meta",
    factsLabel: "Kesin veriler (LinkedIn'in gömülü modelinden — göreli metinden daha güvenilir)",
    descLabel: "İlan açıklaması",
    none: "(yok)", empty: "(boş)",
    schema:
      'Yanıtı SADECE şu alanlara sahip geçerli bir JSON nesnesi olarak ver:\n{"ghostScore": <0-100 tamsayı>, "verdict": "<tek cümle Türkçe karar>", "signals": ["<sinyal1>", "<sinyal2>"], "summary": "<2-3 cümle Türkçe özet>"}',
  },
  en: {
    intro:
      'You are a recruitment expert. Evaluate how likely the following LinkedIn job posting is a "ghost job".\n\nGhost job: a posting kept open while the company isn\'t actively hiring (building a CV pool, brand visibility, perpetually open "evergreen" roles, very old/reposted, vague and impersonal listings).',
    factsNote:
      'Note: "activelyReviewing=true" and "hasNamedPoster=true" indicate the posting is LIVE/genuine (lower the ghost score). "reposted=true", a large "ageDays", "expired=true", or "jobState != LISTED" increase the ghost likelihood.',
    heuristicLabel: "Heuristic pre-score",
    titleLabel: "Title", companyLabel: "Company", metaLabel: "Meta",
    factsLabel: "Precise data (from LinkedIn's embedded model — more reliable than relative text)",
    descLabel: "Job description",
    none: "(none)", empty: "(empty)",
    schema:
      'Respond with ONLY a valid JSON object with exactly these fields:\n{"ghostScore": <integer 0-100>, "verdict": "<one-sentence English verdict>", "signals": ["<signal1>", "<signal2>"], "summary": "<2-3 sentence English summary>"}',
  },
};

function buildPrompt(p, lang) {
  const L = PROMPTS[lang === "en" ? "en" : "tr"];
  return `${L.intro}

${L.titleLabel}: ${p.title || L.none}
${L.companyLabel}: ${p.company || L.none}
${L.metaLabel}: ${p.metaText || L.none}

${L.factsLabel}:
${p.facts ? JSON.stringify(p.facts) : L.none}
${L.factsNote}

${L.heuristicLabel}: ${p.heuristic?.score ?? "?"}/100

${L.descLabel}:
"""
${p.description || L.empty}
"""

${L.schema}`;
}

function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("AI yanıtı JSON içermiyor");
  return JSON.parse(candidate.slice(start, end + 1));
}

async function analyzeAI(payload) {
  const { apiKey, model } = await chrome.storage.local.get(["apiKey", "model"]);
  if (!apiKey) return { ok: false, error: "NO_API_KEY" };

  const lang = payload.lang === "en" ? "en" : "tr";
  const systemMsg =
    lang === "en"
      ? "You analyze job postings. Return only valid JSON."
      : "Sen iş ilanlarını analiz eden bir uzmansın. Yalnızca geçerli JSON döndür.";

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || DEFAULT_MODEL,
      messages: [
        { role: "system", content: systemMsg },
        { role: "user", content: buildPrompt(payload, lang) },
      ],
      max_tokens: 700,
      temperature: 0.2,
      response_format: { type: "json_object" },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    return { ok: false, error: `API ${resp.status}: ${errText.slice(0, 200)}` };
  }

  const json = await resp.json();
  const text = json.choices?.[0]?.message?.content || "";
  const parsed = extractJson(text);

  const score = Math.max(0, Math.min(100, Math.round(Number(parsed.ghostScore) || 0)));
  const level = score >= 60 ? "high" : score >= 30 ? "medium" : "low";

  return {
    ok: true,
    result: {
      score,
      level,
      verdict: parsed.verdict || (lang === "en" ? "AI assessment" : "AI değerlendirmesi"),
      summary: parsed.summary || "",
      reasons: (parsed.signals || []).map((s) => ({ points: "", label: s })),
    },
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "ANALYZE_AI") {
    analyzeAI(msg.payload)
      .then(sendResponse)
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true; // async yanıt
  }
});
