// analyzer.js — Kural tabanlı (heuristic) ghost-job skorlaması.
// 0-100 arası skor; her sinyal "reasons" içinde puanıyla listelenir.
// Pozitif (canlı ilan) sinyalleri negatif puanla skoru düşürür.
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
    const add = (points, label) => { score += points; reasons.push({ points, label }); };

    // --- Kapalı / süresi dolmuş ilan (kesin JSON sinyali) ---
    if (data.isClosed) {
      add(25, `İlan artık aktif değil (durum: ${data.jobState || "kapalı"})`);
    } else if (data.expired) {
      add(15, "İlan süresi dolmuş ama hâlâ listede görünüyor");
    }

    // --- İlan yaşı ---
    if (data.ageDays != null) {
      if (data.ageDays > 45) add(30, `İlan çok eski (~${data.ageDays} gün) — hâlâ açık`);
      else if (data.ageDays > 21) add(20, `İlan eski (~${data.ageDays} gün)`);
      else if (data.ageDays > 7) add(10, `İlan ${data.ageDays} gündür açık`);
    }

    // --- Repost ---
    if (data.repostGapDays != null) {
      add(20, `Yeniden yayınlanmış — orijinali ~${data.repostGapDays} gün daha eski`);
    } else if (data.isReposted) {
      add(15, "İlan yeniden yayınlanmış (reposted)");
    }

    // --- Yüksek başvuru + hâlâ açık + eski ---
    if (
      data.applicantCount != null &&
      (data.applicantIsOver || data.applicantCount >= 100) &&
      (data.ageDays == null || data.ageDays > 14)
    ) {
      add(10, `Yüksek başvuru (${data.applicantIsOver ? data.applicantCount + "+" : data.applicantCount}) olmasına rağmen ilan açık`);
    }

    // --- Evergreen / "sürekli alım" ---
    const evergreenHits = countMatches(text, EVERGREEN);
    if (evergreenHits.length) add(20, `"Sürekli alım/yetenek havuzu" ifadesi: "${evergreenHits[0]}"`);

    // --- Klişe / buzzword yoğunluğu ---
    const buzzHits = countMatches(text, BUZZWORDS);
    if (buzzHits.length) {
      add(Math.min(buzzHits.length * 3, 18), `${buzzHits.length} klişe ifade (ör. "${buzzHits[0]}")`);
    }

    // --- Maaş yok ---
    if (!data.hasSalary) add(5, "Maaş bilgisi belirtilmemiş");

    // --- Kısa / muğlak açıklama ---
    if (data.descriptionLength > 0 && data.descriptionLength < 400) add(8, "Açıklama çok kısa/muğlak");
    else if (data.descriptionLength === 0) add(5, "Açıklama metni okunamadı");

    // --- POZİTİF sinyaller (canlı ilan -> skoru düşür) ---
    if (data.activelyReviewing) add(-15, "LinkedIn: başvurular aktif olarak inceleniyor (canlı ilan)");
    if (data.hasNamedPoster) add(-8, "İlanı yayınlayan kişi belli / işe alım ekibi ulaşılabilir");

    score = Math.max(0, Math.min(100, score));

    let verdict, level;
    if (score >= 60) { verdict = "Yüksek risk — muhtemel hayalet ilan"; level = "high"; }
    else if (score >= 30) { verdict = "Orta risk — şüpheli"; level = "medium"; }
    else { verdict = "Düşük risk — muhtemelen gerçek"; level = "low"; }

    return { score, verdict, level, reasons, source: "heuristic" };
  };
})();
