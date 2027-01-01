// Picks the default league. An explicit ?lang or an earlier manual choice wins over navigator.language.
(function () {
  var url = new URL(location.href);
  if (url.searchParams.has("lang") || !/^\/play\/derby(\/(daily|weekly|archive))?\/?$/.test(url.pathname)) return;
  var saved = null;
  try { saved = localStorage.getItem("derby_lang"); } catch (e) { /* storage blocked */ }
  var nav = (navigator.language || "en").slice(0, 2).toLowerCase();
  var want = saved || nav;
  if (["en", "ko", "ja"].indexOf(want) < 0) want = "en";
  if (want !== document.documentElement.lang) {
    url.searchParams.set("lang", want);
    location.replace(url);
  }
})();
