// analyzer.js — Kural tabanlı (heuristic) ghost-job skorlaması.
// Dil-bağımsız sebep nesneleri üretir: { points, key, params }. Çeviri ui.js /
// popup.js tarafında GhostI18n.t() ile yapılır.
(function () {
  const GD = (window.__ghostDetector = window.__ghostDetector || {});

  const BUZZWORDS = [
    "fast-paced environment", "wear many hats", "rockstar", "ninja", "guru",
    "work hard play hard", "dynamic team", "self-starter", "hit the ground running",
    "synergy", "think outside the box", "go-getter", "passionate about",
    "like a family", "we are a family", "unlimited pto", "competitive salary",
    "wear multiple hats", "hustle", "fast paced",
    "dinamik ekip", "dinamik bir ekip", "genç ve dinamik", "esnek çalışma saatleri",
    "aileden biri", "bir aile gibi", "tutkulu", "kendini geliştirmek isteyen",
    "rekabetçi maaş", "öğrenmeye açık", "stres altında çalışabilen",
    "çok yönlü", "yoğun tempolu",
  ];
  const EVERGREEN = [
    "always hiring", "always looking", "ongoing recruitment", "talent pool",
    "talent pipeline", "future opportunities", "future openings", "pipeline of candidates",
    "we're constantly", "continuously hiring", "evergreen",
    "her zaman alım", "sürekli alım", "yetenek havuzu", "sürekli arıyoruz",
    "havuz oluştur", "geleceğe yönelik", "potansiyel pozisyon",
  ];

  function countMatches(text, list) {
    const hits = [];
    for (const p of list) if (text.includes(p)) hits.push(p);
    return hits;
  }

  GD.analyze = function (data) {
    const reasons = [];
    let score = 0;
    const text = (data.description + " " + data.metaText).toLowerCase();
    const add = (points, key, params) => {
      score += points;
      reasons.push({ points, key, params: params || null });
    };

    // Güvenlik / şüphe
    if (data.suspended) add(30, "reason.suspended");
    if (data.trustFlag) add(15, "reason.trustFlag");

    // Kapalı / süresi dolmuş
    if (data.isClosed) add(25, "reason.closed", { state: data.jobState || "closed" });
    else if (data.expired) add(15, "reason.expired");

    // Uzun listeleme penceresi
    if (data.listingWindowDays != null) {
      if (data.listingWindowDays > 120) add(12, "reason.veryLongWindow", { days: data.listingWindowDays });
      else if (data.listingWindowDays > 60) add(8, "reason.longWindow", { days: data.listingWindowDays });
    }

    // İlan yaşı
    if (data.ageDays != null) {
      if (data.ageDays > 45) add(30, "reason.veryOld", { days: data.ageDays });
      else if (data.ageDays > 21) add(20, "reason.old", { days: data.ageDays });
      else if (data.ageDays > 7) add(10, "reason.aging", { days: data.ageDays });
    }

    // Repost
    if (data.repostGapDays != null) add(20, "reason.repostGap", { days: data.repostGapDays });
    else if (data.isReposted) add(15, "reason.reposted");

    // Yüksek başvuru + hâlâ açık + eski
    if (
      data.applicantCount != null &&
      (data.applicantIsOver || data.applicantCount >= 100) &&
      (data.ageDays == null || data.ageDays > 14)
    ) {
      const count = data.applicantIsOver ? data.applicantCount + "+" : String(data.applicantCount);
      add(10, "reason.highApplicants", { count });
    }

    // Evergreen / "sürekli alım"
    const evergreenHits = countMatches(text, EVERGREEN);
    if (evergreenHits.length) add(20, "reason.evergreen", { phrase: evergreenHits[0] });

    // Klişe / buzzword
    const buzzHits = countMatches(text, BUZZWORDS);
    if (buzzHits.length) {
      add(Math.min(buzzHits.length * 3, 18), "reason.buzzwords", {
        count: buzzHits.length, phrase: buzzHits[0],
      });
    }

    // Maaş yok
    if (!data.hasSalary) add(5, "reason.noSalary");

    // Açıklama uzunluğu
    if (data.descriptionLength > 0 && data.descriptionLength < 400) add(8, "reason.shortDesc");
    else if (data.descriptionLength === 0) add(5, "reason.noDesc");

    // Pozitif sinyaller (skoru düşür)
    if (data.activelyReviewing) add(-15, "reason.activelyReviewing");
    if (data.hasNamedPoster) add(-8, "reason.namedPoster");

    score = Math.max(0, Math.min(100, score));

    let verdictKey, level;
    if (score >= 60) { verdictKey = "verdict.high"; level = "high"; }
    else if (score >= 30) { verdictKey = "verdict.medium"; level = "medium"; }
    else { verdictKey = "verdict.low"; level = "low"; }

    return { score, verdictKey, level, reasons, source: "heuristic" };
  };
})();
