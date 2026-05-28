// scraper.js — LinkedIn iş ilanı sayfasından ham verileri çıkarır.
// İki kaynak birleştirilir:
//   1) Render edilmiş DOM (hangi ilanın görüntülendiği kesin)
//   2) Sayfaya gömülü voyager JSON modeli (mutlak timestamp'ler — göreli metinden
//      çok daha güvenilir: listedAt, originalListedAt, expireAt, closedAt, repostedJob...)
(function () {
  const GD = (window.__ghostDetector = window.__ghostDetector || {});

  function firstText(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      const txt = el && el.textContent.trim();
      if (txt) return txt;
    }
    return "";
  }

  // "3 weeks ago" / "3 hafta önce" / "Reposted 2 days ago" -> gün
  function relativeToDays(raw) {
    if (!raw) return null;
    const text = raw.toLowerCase();
    if (/(today|just now|moments? ago|an hour ago|hours? ago|minutes? ago|bugün|az önce|saat önce|dakika önce)/.test(text)) return 0;
    if (/(yesterday|dün)/.test(text)) return 1;
    const m = text.match(/(\d+)\s*(day|days|week|weeks|month|months|year|years|gün|hafta|ay|yıl)\b/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    const mult = { day: 1, days: 1, gün: 1, week: 7, weeks: 7, hafta: 7, month: 30, months: 30, ay: 30, year: 365, years: 365, yıl: 365 }[m[2]];
    return mult ? n * mult : null;
  }

  // "Over 200 applicants" / "100 başvurudan fazla" / "47 başvuru" / "ilk 25 başvuran"
  function parseApplicants(raw) {
    if (!raw) return { count: null, isOver: false };
    const text = raw.toLowerCase();
    const m = text.match(/(over|more than\s*)?(\d+)\s*\+?\s*(applicants?|başvuru\w*|aday|clicked apply)/);
    if (!m) return { count: null, isOver: false };
    // "fazla" (TR) ve "üzerinde" = over; "+" işareti veya "over/more than" de over
    const over = /over|more than|\+/.test(m[0]) || /(fazla|üzerinde)/.test(text);
    return { count: parseInt(m[2], 10), isOver: over };
  }

  // Görüntülenen ilanın ID'si: önce başvuru butonu (en güvenilir), sonra URL.
  function getActiveJobId() {
    const btn = document.querySelector("#jobs-apply-button-id[data-job-id], .jobs-apply-button[data-job-id]");
    if (btn) return btn.getAttribute("data-job-id");
    const m = location.href.match(/\/jobs\/view\/(\d+)/) || location.href.match(/currentJobId=(\d+)/);
    return m ? m[1] : null;
  }

  // Gömülü JSON modelinden kesin alanları çıkar. Aktif ilanın urn'üne yakın
  // pencereyi tercih eder; bulunamazsa sayfadaki tek veri bloğuna düşer.
  function extractJobModel(activeId) {
    const html = document.documentElement.innerHTML;
    let block = "";

    if (activeId) {
      const marker = "fsd_jobPosting:" + activeId;
      let idx = html.indexOf(marker);
      while (idx !== -1) {
        const win = html.slice(Math.max(0, idx - 1500), idx + 6000);
        if (/"listedAt":\d{10,}/.test(win)) { block = win; break; }
        idx = html.indexOf(marker, idx + 1);
      }
    }
    if (!block) {
      // Şema tanımı değil, gerçek veriyi yakala (sayısal değerli)
      const m = html.match(/"repostedJob":(?:true|false)[\s\S]{0,500}?"listedAt":\d{10,}/);
      block = m ? m[0] : "";
    }
    if (!block) return {};

    const num = (re) => { const m = block.match(re); return m ? Number(m[1]) : null; };
    const out = {
      listedAt: num(/"listedAt":(\d{10,})/),
      originalListedAt: num(/"originalListedAt":(\d{10,})/),
      expireAt: num(/"expireAt":(\d{10,})/),
      closedAt: num(/"closedAt":(\d{10,})/),
      applicantCount: num(/"applicantCount":(\d+)/),
      jobState: (block.match(/"jobState":"([A-Z_]+)"/) || [])[1] || null,
    };
    const rep = block.match(/"repostedJob":(true|false)/);
    out.repostedJob = rep ? rep[1] === "true" : null;
    return out;
  }

  GD.scrape = function () {
    const topCardSelectors = [
      ".job-details-jobs-unified-top-card__primary-description-container",
      ".job-details-jobs-unified-top-card__tertiary-description-container",
      ".jobs-unified-top-card__primary-description",
      ".jobs-unified-top-card__subtitle-primary-grouping",
    ];
    let metaText = "";
    for (const sel of topCardSelectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent.trim()) metaText += " " + el.textContent.trim();
    }

    const title = firstText([
      ".job-details-jobs-unified-top-card__job-title",
      ".jobs-unified-top-card__job-title",
      "h1.t-24",
      "h1",
    ]);
    const company = firstText([
      ".job-details-jobs-unified-top-card__company-name a",
      ".job-details-jobs-unified-top-card__company-name",
      ".jobs-unified-top-card__company-name a",
      ".jobs-unified-top-card__company-name",
    ]);
    const description = firstText([
      ".jobs-description__content .jobs-box__html-content",
      ".jobs-description-content__text",
      ".jobs-description__content",
      ".jobs-box__html-content",
      "#job-details",
    ]);

    const activeJobId = getActiveJobId();
    const model = extractJobModel(activeJobId);
    const now = Date.now();

    // Yaş: JSON listedAt varsa onu kullan (mutlak), yoksa DOM göreli metnine düş.
    let ageDays = model.listedAt ? Math.round((now - model.listedAt) / 86400000) : null;
    let ageText = "";
    if (ageDays == null) {
      const postedMatch = metaText.match(/(\d+\s*(?:day|days|week|weeks|month|months|year|years|gün|hafta|ay|yıl)\b[^.\n]*?(?:ago|önce))/i);
      ageText = postedMatch ? postedMatch[1] : metaText;
      ageDays = relativeToDays(ageText);
    } else {
      ageText = `listedAt: ${new Date(model.listedAt).toISOString().slice(0, 10)}`;
    }

    // Repost: JSON bayrağı > originalListedAt farkı > DOM metni
    let isReposted = model.repostedJob === true;
    let repostGapDays = null;
    if (model.originalListedAt && model.listedAt && model.listedAt - model.originalListedAt > 3 * 86400000) {
      isReposted = true;
      repostGapDays = Math.round((model.listedAt - model.originalListedAt) / 86400000);
    }
    if (!isReposted && /(reposted|yeniden yayınland|tekrar yayınland)/i.test(metaText)) isReposted = true;

    const applicants = parseApplicants(metaText);
    const applicantCount = model.applicantCount != null ? model.applicantCount : applicants.count;

    const pageText = (document.body.innerText || "").toLowerCase();
    const activelyReviewing = /(aktif olarak inceleme|actively reviewing applicants?)/.test(pageText);
    const hasNamedPoster = /(iş ilanını yayınlayan|posted by|işe alım takımı ile tanışın|meet the hiring team)/.test(pageText);

    const hasSalary = /(\$|€|£|₺|\bTL\b|maaş|salary|\/yr\b|\/year\b|per year|yıllık brüt|aylık brüt|₺\s*\d)/i.test(metaText + " " + description);

    const workplaceType = (metaText.match(/\b(remote|uzaktan|hybrid|hibrit|on-?site|i̇ş yerinde|ofiste)\b/i) || [])[0] || null;
    const employmentType = (metaText.match(/(tam zamanlı|yarı zamanlı|full-?time|part-?time|sözleşmeli|contract|stajyer|intern(ship)?|geçici)/i) || [])[0] || null;

    const expired = model.expireAt ? now > model.expireAt : false;
    const isClosed = model.closedAt != null || (model.jobState && model.jobState !== "LISTED");

    return {
      url: location.href,
      jobId: activeJobId,
      title,
      company,
      description: description || "",
      descriptionLength: (description || "").length,
      metaText: metaText.trim(),
      ageDays,
      ageText: (ageText || "").trim().slice(0, 120),
      isReposted,
      repostGapDays,
      applicantCount,
      applicantIsOver: applicants.isOver,
      hasSalary,
      workplaceType,
      employmentType,
      activelyReviewing,
      hasNamedPoster,
      expired,
      isClosed,
      jobState: model.jobState || null,
      listedAt: model.listedAt || null,
      expireAt: model.expireAt || null,
      scrapedAt: now,
    };
  };

  // Voyager GraphQL yanıtını (interceptor'dan gelen) bizim veri şekline çevirir.
  // En güvenilir kaynak budur: tüm timestamp'ler mutlak ve yapısaldır.
  GD.parseVoyager = function (payload) {
    const jp = payload && payload.jobPosting;
    if (!jp) return null;
    const inc = payload.included || [];
    const now = Date.now();

    const description = (jp.description && jp.description.text) || "";
    const emp = inc.find((e) => e.$type && e.$type.endsWith("hiring.EmploymentStatus"));
    const companyEntity = inc.find((e) => e.$type && e.$type.endsWith("organization.Company"));

    const ageDays = jp.listedAt ? Math.round((now - jp.listedAt) / 86400000) : null;
    let isReposted = jp.repostedJob === true;
    let repostGapDays = null;
    if (jp.originalListedAt && jp.listedAt && jp.listedAt - jp.originalListedAt > 3 * 86400000) {
      isReposted = true;
      repostGapDays = Math.round((jp.listedAt - jp.originalListedAt) / 86400000);
    }
    const listingWindowDays =
      jp.expireAt && jp.listedAt ? Math.round((jp.expireAt - jp.listedAt) / 86400000) : null;

    return {
      url: location.href,
      jobId: (jp.entityUrn || "").split(":").pop() || null,
      title: jp.title || "",
      company: companyEntity ? companyEntity.name || "" : "",
      description,
      descriptionLength: description.length,
      metaText: "",
      ageDays,
      ageText: jp.listedAt ? new Date(jp.listedAt).toISOString().slice(0, 10) : "",
      listedAt: jp.listedAt || null,
      expireAt: jp.expireAt || null,
      listingWindowDays,
      isReposted,
      repostGapDays,
      applicantCount: null, // API'de yok -> DOM'dan gelir
      applicantIsOver: false,
      hasSalary: /(\$|€|£|₺|\bTL\b|maaş|salary|brüt)/i.test(description),
      employmentType: emp ? emp.name || emp.localizedName || null : null,
      activelyReviewing: false, // DOM sinyali
      hasNamedPoster: jp.posterId != null,
      expired: jp.expireAt ? now > jp.expireAt : false,
      isClosed: jp.closedAt != null || (jp.jobState && jp.jobState !== "LISTED"),
      jobState: jp.jobState || null,
      suspended: Array.isArray(jp.suspendReasons) && jp.suspendReasons.length > 0,
      trustFlag: !!jp.trustReviewDecision,
      source: "voyager",
      scrapedAt: now,
    };
  };

  // DOM kazısı (dom) ile API verisini (api) birleştirir: zaman/durum alanlarında
  // API'yi, başvuru sayısı/aktif inceleme gibi yalnızca DOM'da olanlarda DOM'u tercih eder.
  GD.merge = function (dom, api) {
    if (!api) return dom;
    if (!dom) return api;
    return {
      ...dom,
      // API'den kesin alanlar
      jobId: api.jobId || dom.jobId,
      title: dom.title || api.title,
      company: dom.company || api.company,
      description: dom.description || api.description,
      descriptionLength: Math.max(dom.descriptionLength, api.descriptionLength),
      ageDays: api.ageDays != null ? api.ageDays : dom.ageDays,
      ageText: api.ageText || dom.ageText,
      listedAt: api.listedAt,
      expireAt: api.expireAt,
      listingWindowDays: api.listingWindowDays,
      isReposted: api.isReposted || dom.isReposted,
      repostGapDays: api.repostGapDays != null ? api.repostGapDays : dom.repostGapDays,
      expired: api.expired,
      isClosed: api.isClosed,
      jobState: api.jobState || dom.jobState,
      suspended: api.suspended,
      trustFlag: api.trustFlag,
      hasSalary: dom.hasSalary || api.hasSalary,
      employmentType: dom.employmentType || api.employmentType,
      // DOM-only sinyaller korunur
      applicantCount: dom.applicantCount != null ? dom.applicantCount : api.applicantCount,
      applicantIsOver: dom.applicantIsOver,
      activelyReviewing: dom.activelyReviewing,
      hasNamedPoster: dom.hasNamedPoster || api.hasNamedPoster,
      source: "voyager+dom",
    };
  };

  GD.isJobPage = function () {
    return (
      /linkedin\.com\/jobs\/(view|collections|search)/.test(location.href) &&
      !!document.querySelector(
        ".job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, .jobs-description__content"
      )
    );
  };
})();
