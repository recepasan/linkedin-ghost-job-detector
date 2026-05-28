// background.js — OpenAI API ile derin metin analizi (opsiyonel).
// API anahtarı chrome.storage.local içinde tutulur; çağrı service worker'dan yapılır.
const DEFAULT_MODEL = "gpt-4o-mini";

function buildPrompt(p) {
  return `Sen bir işe alım uzmanısın. Aşağıdaki LinkedIn iş ilanının "hayalet ilan" (ghost job) olma olasılığını değerlendir.

Hayalet ilan: şirketin aktif olarak işe almadığı halde açık tuttuğu ilanlar (CV havuzu oluşturma, marka görünürlüğü, sürekli açık "evergreen" ilanlar, çok eski/tekrar yayınlanan, muğlak ve kişiselleştirilmemiş ilanlar).

Başlık: ${p.title || "(yok)"}
Şirket: ${p.company || "(yok)"}
Meta: ${p.metaText || "(yok)"}

Kesin veriler (LinkedIn'in gömülü modelinden — göreli metinden daha güvenilir):
${p.facts ? JSON.stringify(p.facts) : "(yok)"}
Not: "activelyReviewing=true" ve "hasNamedPoster=true" ilanın CANLI/gerçek olduğuna işaret eder (ghost skorunu düşür). "reposted=true", uzun "ageDays", "expired=true" veya "jobState != LISTED" ghost olasılığını artırır.

Kural tabanlı ön skor: ${p.heuristic?.score ?? "?"}/100

İlan açıklaması:
"""
${p.description || "(boş)"}
"""

Yanıtı SADECE şu alanlara sahip bir JSON nesnesi olarak ver:
{"ghostScore": <0-100 tamsayı>, "verdict": "<tek cümle Türkçe karar>", "signals": ["<sinyal1>", "<sinyal2>"], "summary": "<2-3 cümle Türkçe özet>"}`;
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

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || DEFAULT_MODEL,
      messages: [
        {
          role: "system",
          content:
            "Sen iş ilanlarını analiz eden bir uzmansın. Yalnızca geçerli JSON döndür.",
        },
        { role: "user", content: buildPrompt(payload) },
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
      verdict: parsed.verdict || "AI değerlendirmesi",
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
