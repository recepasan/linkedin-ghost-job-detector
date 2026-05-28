// interceptor.js — MAIN world'de çalışır (document_start).
// LinkedIn'in kendi Voyager GraphQL isteklerini (fetch + XHR) yamalar; bir ilan
// açıldığında dönen JobPosting yanıtını yakalayıp window.postMessage ile içerik
// script'ine iletir. Böylece auth/csrf/queryId taklidine gerek kalmaz.
(function () {
  const TAG = "__ghost_detector_voyager__";

  function looksLikeJob(url) {
    return /\/voyager\/api\/graphql/.test(url) && /(jobPostingUrn|JobPostings)/i.test(url);
  }

  function handle(url, text) {
    if (!text || !looksLikeJob(url)) return;
    try {
      const json = JSON.parse(text);
      const inc = json.included || [];
      const jp = inc.find(
        (e) => e && typeof e.$type === "string" && e.$type.endsWith("jobs.JobPosting") && e.listedAt
      );
      if (!jp) return;
      window.postMessage({ source: TAG, payload: { jobPosting: jp, included: inc } }, window.location.origin);
    } catch (_) {
      /* JSON değilse veya beklenmeyen şekilse sessizce geç */
    }
  }

  // --- fetch yaması ---
  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function (...args) {
      return origFetch.apply(this, args).then((res) => {
        try {
          const url =
            (res && res.url) ||
            (typeof args[0] === "string" ? args[0] : args[0] && args[0].url) ||
            "";
          if (looksLikeJob(url)) {
            res.clone().text().then((t) => handle(url, t)).catch(() => {});
          }
        } catch (_) {}
        return res;
      });
    };
  }

  // --- XMLHttpRequest yaması ---
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__gdUrl = url;
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener("load", function () {
      try {
        if (looksLikeJob(this.__gdUrl || "")) handle(this.__gdUrl, this.responseText);
      } catch (_) {}
    });
    return origSend.apply(this, arguments);
  };
})();
