/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.29.2] common_modal.js — 폰 뒤로가기 버튼/제스처 → 최상단 팝업 1개만 닫기
 *   · 매물분석(/map) · 매물관리(/manager) 공통 (index.html · manager.html 로드)
 *   · 모든 모달(.modal-bg / .modal-backdrop 의 .open·.show)이 열릴 때 history.pushState 1칸
 *   · popstate 가 오면 페이지를 벗어나지 않고 마지막에 열린 모달 1개만 × 버튼 클릭으로 닫는다
 *   · × 로 직접 닫을 때는 쌓아 둔 history 엔트리를 history.back() 으로 정리(가드 플래그로 1회 무시)
 *   · 중첩 모달: 뒤로가기 1번 → 위 모달, 2번 → 아래 모달. 모달이 없으면 기존처럼 정상 뒤로가기
 *   · PC 배경 클릭·Esc 닫힘 금지는 건드리지 않는다(오직 기존 × 버튼 클릭만 유발)
 * ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  "use strict";
  if (global.BibiModalBack) return;
  var SEL = ".modal-bg, .modal-backdrop";
  var stack = [];           /* [{el, token}] — 연 순서대로 */
  var seq = 0;
  var skipPop = 0;          /* 내부 history.back() 으로 생긴 popstate 무시 횟수 */
  var handlingPop = false;  /* popstate 처리 중 (추가 history.back 금지) */
  var syncing = false;

  function isOpen(el) {
    if (!el || !el.classList) return false;
    return el.classList.contains("open") || el.classList.contains("show");
  }
  function inStack(el) { for (var i = 0; i < stack.length; i++) if (stack[i].el === el) return true; return false; }
  function zOf(el) {
    var z = parseInt((el.style && el.style.zIndex) || 0, 10);
    if (!z && global.getComputedStyle) { try { z = parseInt(global.getComputedStyle(el).zIndex, 10) || 0; } catch (e) {} }
    return z;
  }
  function sortByOpenOrder(els) {
    return els.slice().sort(function (a, b) {
      var za = zOf(a), zb = zOf(b);
      if (za !== zb) return za - zb;
      /* 같은 z-index 면 DOM 뒤쪽(나중에 붙은)을 위로 */
      if (a === b) return 0;
      var pos = a.compareDocumentPosition ? a.compareDocumentPosition(b) : 0;
      return (pos & 8 /* DOCUMENT_POSITION_FOLLOWING */) ? -1 : 1; /* b 가 뒤면 a 먼저 */
    });
  }
  function topStateToken() {
    try { return (global.history && global.history.state && global.history.state.bibiModal) || 0; } catch (e) { return 0; }
  }
  function pushFor(el) {
    seq += 1;
    var token = "m" + Date.now().toString(36) + "_" + seq;
    try { el.__bibiModalToken = token; } catch (e) {}
    stack.push({ el: el, token: token });
    try {
      var base = (global.history && global.history.state && global.history.state.bibiBase) || null;
      global.history.pushState({ bibiModal: token, bibiBase: base }, "", global.location.href);
    } catch (e) {}
  }
  function findCloseBtn(el) {
    if (!el || !el.querySelector) return null;
    var btns = el.querySelectorAll(".modal-x-btn, [data-close], #closeModal, #btnReportClose, #btnVaultClose, #closeLedgerModal, #closeCompMap");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (!b) continue;
      var r = null;
      try { r = b.getBoundingClientRect(); } catch (e) {}
      if (r && r.width > 0 && r.height > 0) return b;
    }
    return btns[0] || null;
  }
  function closeElement(el) {
    if (!el) return false;
    var btn = findCloseBtn(el);
    if (btn) { try { btn.click(); return true; } catch (e) {} }
    try { el.classList.remove("open", "show"); return true; } catch (e) { return false; }
  }
  function sync() {
    if (syncing) return;
    syncing = true;
    try {
      /* 1) 닫힌 모달 정리 */
      var kept = [], removed = [];
      for (var i = 0; i < stack.length; i++) {
        var it = stack[i];
        if (document.body && document.body.contains(it.el) && isOpen(it.el)) kept.push(it);
        else removed.push(it);
      }
      stack = kept;
      /* 2) 새로 열린 모달 — z-index·DOM 순으로 위에 쌓는다 */
      var all = Array.prototype.slice.call(document.querySelectorAll(SEL)).filter(isOpen).filter(function (el) { return !inStack(el); });
      if (all.length) sortByOpenOrder(all).forEach(pushFor);
      /* 3) × 등으로 직접 닫힌 모달의 history 정리 */
      if (removed.length && !handlingPop && global.history) {
        for (var k = 0; k < removed.length; k++) {
          var tok = removed[k].token;
          if (removed[k].el && removed[k].el.__bibiClosedByPop) continue;
          /* 현재 history state 가 이 모달의 token 이면(보통 최상단) 한 칸 back — popstate 는 1회 무시 */
          if (tok && topStateToken() === tok) {
            skipPop += 1;
            try { global.history.back(); } catch (e) { skipPop = Math.max(0, skipPop - 1); }
            break;
          }
        }
      }
    } finally { syncing = false; }
  }
  function onPopState() {
    if (skipPop > 0) { skipPop -= 1; sync(); return; }
    if (!stack.length) return; /* 열린 모달 없음 → 정상 뒤로가기(이미 페이지 이동) */
    var it = stack[stack.length - 1];
    stack.pop();
    try { it.el.__bibiClosedByPop = true; } catch (e) {}
    handlingPop = true;
    try { closeElement(it.el); } catch (e) {}
    handlingPop = false;
    try { delete it.el.__bibiClosedByPop; } catch (e) {}
    /* 닫힘 뒤 DOM 상태를 한 번 더 맞춘다 */
    setTimeout(sync, 0);
  }
  function init() {
    if (!global.MutationObserver || !document.body) return;
    var mo = new MutationObserver(function () { sync(); });
    mo.observe(document.body, { attributes: true, attributeFilter: ["class", "style"], childList: true, subtree: true });
    global.addEventListener("popstate", onPopState);
    sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  global.BibiModalBack = {
    sync: sync, stack: function () { return stack.map(function (s) { return s.el.id || "(no-id)"; }); },
    _onPopState: onPopState,
  };
})(typeof window !== "undefined" ? window : this);
