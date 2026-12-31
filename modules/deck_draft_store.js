/* ═══════════════════════════════════════════════════════════════════════════
 * modules/deck_draft_store.js — [2026.12.31.12] .58 (4번)
 *
 * DeckDraftStore — 사업성 분석 '상세 입력' 자동 저장 · 복원 (PC↔폰 동기화) 공통 저장소
 *
 *  · 서버(Supabase app_settings 공용 JSON 테이블 · key = deck_draft:{user_id}:{pnu}):
 *        GET    /api/deck_draft?pnu=...   → { ok, draft: { pnu, data, updated_at, saved_ts } | null }
 *        PUT    /api/deck_draft           → { pnu, data } 저장
 *        DELETE /api/deck_draft?pnu=...   → 기본값으로 초기화
 *    (로그인 필수 · 사용자별·지번별 분리 · 계정당 최근 50개 LRU 자동 정리 — 서버 담당)
 *  · 로컬 캐시(localStorage bibi_deck_draft_v1:{pnu}, 최근 30개):
 *        오프라인·지연 방지용 병행 저장. 서버 응답이 없으면 로컬본으로 복원한다.
 *  · 이 모듈은 네트워크·저장소만 다룬다. 무엇을 저장할지(입력값 형태)는 deck_ui.js 가 정한다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var LOCAL_PREFIX = "bibi_deck_draft_v1:";
  var LOCAL_MAX = 30;
  var API_BASE = "api/deck_draft";

  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }
  function lkey(pnu) { return LOCAL_PREFIX + String(pnu || ""); }

  function localRead(pnu) {
    var s = ls(); if (!s) return null;
    try {
      var raw = s.getItem(lkey(pnu));
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object" || !o.data) return null;
      return { data: o.data, saved_ts: Number(o.saved_ts) || 0, updated_at: String(o.updated_at || ""), source: "local" };
    } catch (e) { return null; }
  }
  function trimLocal() {
    var s = ls(); if (!s) return;
    try {
      var keys = [];
      for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k && k.indexOf(LOCAL_PREFIX) === 0) keys.push([k, Number((JSON.parse(s.getItem(k) || "{}") || {}).saved_ts) || 0]); }
      if (keys.length <= LOCAL_MAX) return;
      keys.sort(function (a, b) { return a[1] - b[1]; });
      var drop = keys.length - LOCAL_MAX;
      for (var j = 0; j < drop; j++) s.removeItem(keys[j][0]);
    } catch (e) {}
  }
  function localWrite(pnu, rec) {
    var s = ls(); if (!s) return;
    try { s.setItem(lkey(pnu), JSON.stringify({ data: rec.data, saved_ts: rec.saved_ts || Date.now(), updated_at: rec.updated_at || "" })); trimLocal(); } catch (e) {}
  }
  function localRemove(pnu) { var s = ls(); if (!s) return; try { s.removeItem(lkey(pnu)); } catch (e) {} }

  function request(method, url, body) {
    if (typeof root.fetch !== "function") return Promise.resolve({ status: 0, body: null });
    var opt = { method: method, headers: { "Content-Type": "application/json" } };
    try { opt.credentials = "same-origin"; } catch (e) {}
    if (body != null) opt.body = JSON.stringify(body);
    return root.fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) { return { status: r.status, body: j || {} }; });
    }).catch(function () { return { status: 0, body: null }; });
  }

  /* 서버 우선 → 없거나 실패하면 로컬 캐시. 없으면 null */
  function load(pnu) {
    pnu = String(pnu || "");
    if (!pnu) return Promise.resolve(null);
    return request("GET", API_BASE + "?pnu=" + encodeURIComponent(pnu)).then(function (res) {
      var b = res && res.body;
      if (res && res.status === 200 && b && b.ok && b.draft && b.draft.data) {
        var rec = { data: b.draft.data, saved_ts: Number(b.draft.saved_ts) || Date.now(), updated_at: String(b.draft.updated_at || ""), source: "server" };
        localWrite(pnu, rec);
        return rec;
      }
      var loc = localRead(pnu);
      if (loc) return loc;
      return null;
    });
  }

  /* 로컬 즉시 저장 + 서버 PUT. 서버 응답 { ok, saved_ts, updated_at } */
  function save(pnu, rec) {
    pnu = String(pnu || "");
    rec = rec || {};
    var r = { data: rec.data, saved_ts: rec.saved_ts || Date.now(), updated_at: rec.updated_at || new Date().toISOString() };
    localWrite(pnu, r);
    if (!pnu) return Promise.resolve({ ok: false, local: true });
    return request("PUT", API_BASE, { pnu: pnu, data: r.data, saved_ts: r.saved_ts, updated_at: r.updated_at }).then(function (res) {
      var b = res && res.body;
      if (res && res.status === 200 && b && b.ok) {
        var rec2 = { data: r.data, saved_ts: b.saved_ts || r.saved_ts, updated_at: b.updated_at || r.updated_at };
        localWrite(pnu, rec2);
        return { ok: true, saved_ts: rec2.saved_ts, updated_at: rec2.updated_at };
      }
      return { ok: false, local: true, status: res ? res.status : 0 };
    });
  }

  /* 기본값으로 초기화 — 로컬 + 서버 모두 삭제 */
  function remove(pnu) {
    pnu = String(pnu || "");
    localRemove(pnu);
    if (!pnu) return Promise.resolve({ ok: true });
    return request("DELETE", API_BASE + "?pnu=" + encodeURIComponent(pnu)).then(function (res) {
      var b = res && res.body;
      return { ok: !!(res && res.status === 200 && b && b.ok) };
    });
  }

  var DeckDraftStore = {
    LOCAL_PREFIX: LOCAL_PREFIX, LOCAL_MAX: LOCAL_MAX, API_BASE: API_BASE,
    localRead: localRead, save: save, load: load, remove: remove,
  };
  root.DeckDraftStore = DeckDraftStore;
  if (root.BibiShared) root.BibiShared.DeckDraftStore = DeckDraftStore;
  if (typeof module !== "undefined" && module.exports) module.exports = DeckDraftStore;
})(typeof window !== "undefined" ? window : this);
