/* Ember Studios — global likes, downloads and private view stats.
   Backend: Abacus (https://abacus.jasoncameron.dev), namespace ember-studios-keicheong. */
(function () {
  "use strict";
  var API = "https://abacus.jasoncameron.dev/";
  var NS = "ember-studios-keicheong";
  var BASE_DOWNLOADS = 1000;
  var LIKED_KEY = "ember_liked_v1";
  var VIEW_KEY = "ember_view_counted_v1";
  var isHome = !!document.querySelector('script[data-ember-home]');
  var state = { likes: null, downloads: null, views: null };

  function fmt(n) { return Number(n).toLocaleString("en-US"); }
  function ls(store, k) { try { return window[store].getItem(k); } catch (e) { return null; } }
  function lsSet(store, k, v) { try { window[store].setItem(k, v); } catch (e) {} }

  function call(action, key, keepalive) {
    return fetch(API + action + "/" + NS + "/" + key, { cache: "no-store", keepalive: !!keepalive })
      .then(function (r) {
        if (r.status === 404) return 0; // key not created yet
        if (!r.ok) throw new Error("counter " + r.status);
        return r.json();
      })
      .then(function (j) { return Math.max(0, Number(j && j.value) || 0); });
  }
  var get = function (k) { return call("get", k, false); };
  var hit = function (k, keepalive) { return call("hit", k, keepalive); };

  function setText(sel, text) {
    document.querySelectorAll(sel).forEach(function (el) { el.textContent = text; });
  }
  function render() {
    if (state.likes !== null) setText("[data-ember-likes]", fmt(state.likes));
    if (state.downloads !== null) setText("[data-ember-downloads]", fmt(BASE_DOWNLOADS + state.downloads));
    if (state.views !== null) setText("[data-ember-views]", fmt(state.views));
  }
  function bump(el) {
    if (!el) return;
    el.classList.remove("ember-bump");
    void el.offsetWidth;
    el.classList.add("ember-bump");
  }

  function loadAll() {
    return Promise.all(["likes", "downloads", "views"].map(function (k) {
      return get(k).then(function (v) { state[k] = v; }).catch(function () {});
    })).then(render);
  }

  /* ---------- Like button (homepage) ---------- */
  function setupLike() {
    var btn = document.getElementById("ember-like");
    if (!btn) return;
    var label = btn.querySelector(".ember-like-label");
    function markLiked() {
      btn.classList.add("liked");
      btn.setAttribute("aria-pressed", "true");
      if (label) label.textContent = "Liked — thank you!";
    }
    if (ls("localStorage", LIKED_KEY) === "1") markLiked();
    btn.addEventListener("click", function () {
      if (ls("localStorage", LIKED_KEY) === "1" || btn.disabled) return;
      lsSet("localStorage", LIKED_KEY, "1");
      markLiked();
      btn.classList.add("pop");
      setTimeout(function () { btn.classList.remove("pop"); }, 700);
      if (state.likes !== null) { state.likes += 1; render(); }
      hit("likes").then(function (v) {
        state.likes = Math.max(v, state.likes || 0);
        render();
      }).catch(function () { /* keep optimistic value */ });
    });
  }

  /* ---------- Download counting (every page) ---------- */
  function isDownloadLink(a) {
    if (!a || !a.getAttribute) return false;
    var href = a.getAttribute("href") || "";
    if (!href || href.charAt(0) === "#" || /^mailto:/i.test(href)) return false;
    if (/\.pdf(\?|#|$)/i.test(href)) return false;
    if (/\.(apk|zip|exe)(\?|#|$)/i.test(href)) return true;
    if (/drive\.google\.com\/(file\/d\/|uc\?|open\?)/i.test(href)) return true;
    if (a.hasAttribute("download")) return true;
    return false;
  }
  var lastDl = 0;
  function countDownload() {
    var now = Date.now();
    if (now - lastDl < 800) return; // ignore accidental double clicks
    lastDl = now;
    if (state.downloads !== null) { state.downloads += 1; render(); }
    document.querySelectorAll("[data-ember-downloads]").forEach(bump);
    hit("downloads", true).then(function (v) {
      state.downloads = Math.max(v, state.downloads || 0);
      render();
    }).catch(function () {});
  }
  function onAnchorActivate(e) {
    if (e.type === "click" && e.button !== 0) return;
    if (e.type === "auxclick" && e.button !== 1) return;
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (isDownloadLink(a)) countDownload();
  }
  document.addEventListener("click", onAnchorActivate, true);
  document.addEventListener("auxclick", onAnchorActivate, true);

  /* ---------- Invisible view tracking (homepage only, once per session) ---------- */
  function trackView() {
    if (!isHome) return Promise.resolve();
    if (ls("sessionStorage", VIEW_KEY) === "1") return Promise.resolve();
    lsSet("sessionStorage", VIEW_KEY, "1");
    return hit("views", true).then(function (v) { state.views = v; render(); }).catch(function () {});
  }

  /* ---------- Private stats panel: ?views=ember or #ember-stats ---------- */
  function wantsPanel() {
    try {
      var q = new URLSearchParams(location.search);
      if (q.get("views") === "ember") return true;
    } catch (e) {}
    return location.hash === "#ember-stats";
  }
  function showPanel() {
    if (!wantsPanel() || document.getElementById("ember-private-stats")) return;
    var p = document.createElement("aside");
    p.id = "ember-private-stats";
    p.setAttribute("role", "dialog");
    p.setAttribute("aria-label", "Private site stats");
    p.innerHTML =
      '<div class="eps-head"><span class="eps-kicker">Private · Ember Studios</span>' +
      '<button type="button" class="eps-close" aria-label="Close stats">×</button></div>' +
      '<h3>Site Analytics</h3>' +
      '<div class="eps-row"><span>Page Views</span><b data-ember-views>—</b></div>' +
      '<div class="eps-row"><span>Total Likes</span><b data-ember-likes>—</b></div>' +
      '<div class="eps-row"><span>Total Downloads</span><b data-ember-downloads>1,000</b></div>' +
      '<p class="eps-note">Downloads include the 1,000 APKs shared directly. Only visible with this private link.</p>' +
      '<button type="button" class="eps-refresh">Refresh</button>';
    document.body.appendChild(p);
    requestAnimationFrame(function () { p.classList.add("open"); });
    p.querySelector(".eps-close").addEventListener("click", function () {
      p.classList.remove("open");
      setTimeout(function () { p.remove(); }, 250);
      try {
        var u = new URL(location.href);
        u.searchParams.delete("views");
        if (u.hash === "#ember-stats") u.hash = "";
        history.replaceState(null, "", u.pathname + u.search + u.hash);
      } catch (e) {}
    });
    p.querySelector(".eps-refresh").addEventListener("click", function () { loadAll(); });
    render();
  }

  function init() {
    setupLike();
    showPanel();
    trackView().then(loadAll, loadAll);
    // keep numbers fresh while the tab stays open
    setInterval(function () { if (!document.hidden) loadAll(); }, 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  window.addEventListener("hashchange", showPanel);
})();
