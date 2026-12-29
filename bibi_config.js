/* [2026.12.29.6] 전역 런타임 설정(/api/config) 동기화 공통 헬퍼 — 비비맵 매물분석(/map) · 매물관리(/manager) · 관리자(/admin) 공용
 *
 *   · /admin 에서 전역 설정(예: 따라하기 tour_enabled)을 바꾼 뒤 이미 열려 있던 탭으로 돌아오면
 *     F5 없이 바로 반영되도록, 탭이 다시 보이거나(visibilitychange) 창에 포커스가 올 때(focus)
 *     /api/config 를 cache:"no-store" 로 다시 읽는다.
 *   · 2초 내 중복 요청은 디바운스로 막고(같은 값이면 다시 발행), 응답이 오면 window 에
 *     `bibi:config-updated` CustomEvent(detail = /api/config 응답 객체)를 발행한다.
 *   · 화면 스크립트는 이 이벤트를 받아 자기 상태를 갱신하면 된다. (help_bot.js: 따라하기 게이트)
 *
 *   사용: window.BibiConfig.get() · BibiConfig.refresh(force?) · BibiConfig.lastUpdatedAt()
 *         window.addEventListener("bibi:config-updated", e => { e.detail.tour_enabled ... })
 */
(function (global) {
  "use strict";
  if (global.BibiConfig) return;

  var DEDUP_MS = 2000; /* 2초 내 중복 요청 방지 */
  var state = { data: null, ts: 0, lastAt: 0, inflight: null };

  function emit(data) {
    try {
      var ev;
      if (typeof global.CustomEvent === "function") {
        ev = new CustomEvent("bibi:config-updated", { detail: data });
      } else {
        ev = document.createEvent("CustomEvent");
        ev.initCustomEvent("bibi:config-updated", false, false, data);
      }
      global.dispatchEvent(ev);
    } catch (e) {}
  }

  function get() { return state.data; }

  function refresh(opts) {
    opts = opts || {};
    var now = Date.now();
    if (state.inflight) return state.inflight;
    if (!opts.force && state.lastAt && (now - state.lastAt) < DEDUP_MS) {
      emit(state.data);
      return Promise.resolve(state.data);
    }
    state.lastAt = now;
    state.inflight = Promise.resolve()
      .then(function () { return global.fetch("api/config", { cache: "no-store" }); })
      .then(function (r) { return r.json(); })
      .then(function (cfg) {
        state.data = (cfg && typeof cfg === "object") ? cfg : {};
        state.ts = Date.now();
        emit(state.data);
        return state.data;
      })
      .catch(function () { return state.data; })
      .then(function (d) { state.inflight = null; return d; });
    return state.inflight;
  }

  try {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") refresh();
    });
    global.addEventListener("focus", function () { refresh(); });
    global.addEventListener("pageshow", function (ev) { if (ev && ev.persisted) refresh(); });
  } catch (e) {}

  refresh({ force: true });

  global.BibiConfig = {
    get: get,
    refresh: refresh,
    lastUpdatedAt: function () { return state.ts; },
    DEDUP_MS: DEDUP_MS
  };
})(window);
