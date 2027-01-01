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

/* ══════════════════════════════════════════════════════════════════════════
 * [2027.01.01.6] .72 24번 — 공통 팝업 창 도우미 BibiWindow
 *   모든 팝업/모달 창(.modal-card · .comp-map-card · .deck-tax-card · .deck-pop-card · .modal)에
 *   최대화 ↔ 원래 크기 토글 · 모서리/가장자리 드래그 크기 조절 · 헤더 드래그 이동을 한 곳에서 붙인다.
 *   · 양도소득세 상세 계산(deckTaxPop·deck-tax-card), 토지대장/건축물대장(ledgerModal), 사업성 분석(#infoModal),
 *     추정시세 산정 기준·행위제한 등 공통 모달(infoModal), 비교사례 지도(compMapModal), 금리·산정근거 팝업(deck-pop-card) 전부.
 *   · 닫기는 각 창의 기존 × / 닫기 버튼 그대로(배경 클릭·Esc 닫힘 금지 규칙 유지).
 *   · 이미 자체 최대화 버튼이 있는 창(#btnFeasMax·#btnRvMax·#btnReportMax)은 그 버튼을 그대로 쓰고,
 *     없는 창(양도세 상세 계산·토지대장 등)에는 공통 버튼(.bibi-win-max)을 헤더에 추가한다.
 * ══════════════════════════════════════════════════════════════════════════ */
(function (global) {
  "use strict";
  if (global.BibiWindow) return;
  var CARD_SEL = ".modal-card, .comp-map-card, .deck-tax-card, .deck-pop-card, .modal";
  var HEAD_SEL = ".modal-head, .comp-map-head, .deck-tax-head, .deck-pop-head";
  var CLOSE_SEL = ".modal-x-btn, .deck-tax-x, .deck-pop-x, [data-close], #closeModal, #closeLedgerModal";
  var EXISTING_MAX_SEL = "#btnFeasMax, #btnRvMax, #btnReportMax, #btnLegalMax, #btnRoadviewMax";
  /* [2027.01.02.2] .89 4번 보완 — 팝업마다 자체 최대화 버튼(예: 매물관리 확인·설명서 #btnLegalMax, 로드뷰 #btnRoadviewMax)이
     이미 있는데 공통 버튼(.bibi-win-max-btn)을 하나 더 붙여 2개로 보이던 문제 → 헤더의 기존 버튼을 찾는 단일 판정으로 통합.
     id 목록에 없더라도 헤더 안에 '최대화' / '원래 크기' 글자 버튼이 있으면 그것을 기존 버튼으로 본다. */
  function findExistingMax(card) {
    var el = card.querySelector(EXISTING_MAX_SEL);
    if (el) return el;
    var btns = card.querySelectorAll("button, a, [role='button']");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (!b || !b.classList || b.classList.contains("bibi-win-max-btn")) continue;
      if (b.offsetParent === null) continue;
      var t = String(b.textContent || "").replace(/\s+/g, "");
      if (t.indexOf("최대화") >= 0 || t.indexOf("원래크기") >= 0) return b;
    }
    return null;
  }
  var DIRS = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

  function isOpenOverlayEl(el) {
    if (!el || !el.classList) return false;
    return el.classList.contains("open") || el.classList.contains("show");
  }
  function overlayOf(card) {
    var el = card.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
      if (el.classList && (el.classList.contains("modal-backdrop") || el.classList.contains("modal-bg") ||
          el.classList.contains("deck-tax-pop") || el.classList.contains("deck-pop-overlay") || el.classList.contains("modal"))) return el;
      el = el.parentElement;
    }
    return null;
  }
  function visible(card) {
    if (!card || !document.body.contains(card)) return false;
    var ov = overlayOf(card);
    if (ov) return isOpenOverlayEl(ov);
    try { var r = card.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch (e) { return false; }
  }
  function headerOf(card) {
    var h = card.querySelector(HEAD_SEL);
    return h || card.firstElementChild || null;
  }
  function findCloseBtn(card) {
    var btns = card.querySelectorAll(CLOSE_SEL);
    for (var i = 0; i < btns.length; i++) { if (btns[i] && btns[i].offsetParent !== null) return btns[i]; }
    return null;
  }
  function resetCard(card) {
    if (card._bibiDirty) {
      card.style.left = ""; card.style.top = ""; card.style.width = ""; card.style.height = "";
      card.style.right = ""; card.style.bottom = ""; card.style.position = ""; card.style.margin = "";
      card.style.transform = ""; card.style.zIndex = "";
      card._bibiDirty = false;
    }
    if (card.classList.contains("bibi-win-max")) {
      card.classList.remove("bibi-win-max");
      var b = card.querySelector(".bibi-win-max-btn");
      if (b) b.textContent = "⤢ 최대화";
    }
  }

  function startDragMove(card, head, e) {
    if (card.classList.contains("bibi-win-max")) return;
    if (e.target && e.target.closest && e.target.closest("button, input, select, textarea, a, label, summary, [role='checkbox']")) return;
    if (e.button != null && e.button !== 0) return;
    var rect = card.getBoundingClientRect();
    var ox = e.clientX - rect.left, oy = e.clientY - rect.top;
    var moved = false;
    function setupFixed() {
      if (moved) return;
      moved = true;
      card.style.position = "fixed"; card.style.margin = "0";
      card.style.left = rect.left + "px"; card.style.top = rect.top + "px";
      card.style.width = rect.width + "px"; card.style.height = rect.height + "px";
      card.style.right = "auto"; card.style.bottom = "auto"; card.style.transform = "none"; card.style.zIndex = "70";
      card._bibiDirty = true;
    }
    function mv(ev) {
      if (ev.pointerId !== e.pointerId) return;
      if (!moved && Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 3) return;
      setupFixed();
      var w = parseInt(card.style.width, 10) || rect.width, h = parseInt(card.style.height, 10) || rect.height;
      var nx = Math.min(Math.max(-w * 0.5, ev.clientX - ox), global.innerWidth - w * 0.5);
      var ny = Math.min(Math.max(0, ev.clientY - oy), global.innerHeight - 44);
      card.style.left = nx + "px"; card.style.top = ny + "px";
      ev.preventDefault();
    }
    function up(ev) {
      if (ev && ev.pointerId !== e.pointerId) return;
      try { head.releasePointerCapture(e.pointerId); } catch (er) {}
      head.removeEventListener("pointermove", mv); head.removeEventListener("pointerup", up); head.removeEventListener("pointercancel", up);
    }
    try { head.setPointerCapture(e.pointerId); } catch (er) {}
    head.addEventListener("pointermove", mv); head.addEventListener("pointerup", up); head.addEventListener("pointercancel", up);
    e.preventDefault();
  }

  function startResize(card, dir, e) {
    if (card.classList.contains("bibi-win-max")) return;
    if (e.button != null && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    var rect = card.getBoundingClientRect();
    var start = { x: e.clientX, y: e.clientY, w: rect.width, h: rect.height, l: rect.left, t: rect.top };
    var minW = 300, minH = 180;
    card.style.position = "fixed"; card.style.margin = "0";
    card.style.left = start.l + "px"; card.style.top = start.t + "px";
    card.style.width = start.w + "px"; card.style.height = start.h + "px";
    card.style.right = "auto"; card.style.bottom = "auto"; card.style.transform = "none"; card.style.zIndex = "70";
    card.style.maxWidth = "none"; card.style.maxHeight = "none";
    card._bibiDirty = true;
    var handle = e.currentTarget;
    function mv(ev) {
      if (ev.pointerId !== e.pointerId) return;
      var dx = ev.clientX - start.x, dy = ev.clientY - start.y;
      var nw = start.w, nh = start.h, nl = start.l, nt = start.t;
      if (dir.indexOf("e") >= 0) nw = Math.max(minW, Math.min(global.innerWidth - start.l - 2, start.w + dx));
      if (dir.indexOf("s") >= 0) nh = Math.max(minH, Math.min(global.innerHeight - start.t - 2, start.h + dy));
      if (dir.indexOf("w") >= 0) { nw = Math.max(minW, start.w - dx); nl = Math.min(start.l + (start.w - nw), start.l + start.w - minW); }
      if (dir.indexOf("n") >= 0) { nh = Math.max(minH, start.h - dy); nt = Math.max(0, Math.min(start.t + (start.h - nh), start.t + start.h - minH)); }
      card.style.width = nw + "px"; card.style.height = nh + "px"; card.style.left = nl + "px"; card.style.top = nt + "px";
      ev.preventDefault();
    }
    function up(ev) {
      if (ev && ev.pointerId !== e.pointerId) return;
      try { handle.releasePointerCapture(e.pointerId); } catch (er) {}
      handle.removeEventListener("pointermove", mv); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up);
      try { global.dispatchEvent(new Event("resize")); } catch (er2) {}
    }
    try { handle.setPointerCapture(e.pointerId); } catch (er) {}
    handle.addEventListener("pointermove", mv); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
  }

  function enhance(card) {
    if (!card || card.nodeType !== 1) return card;
    if (card.dataset.bibiWin === "1") return card;
    card.dataset.bibiWin = "1";
    card.classList.add("bibi-win");
    var head = headerOf(card);
    /* 1) 최대화 버튼 — 없으면 헤더에 공통 버튼 추가(단일 클래스 .bibi-win-max-btn) */
    var existingMax = findExistingMax(card);
    if (existingMax) {
      existingMax.classList.add("bibi-win-existing-max");
    } else if (head && !card.querySelector(".bibi-win-max-btn") && !findExistingMax(card)) {
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "bibi-win-max-btn"; btn.textContent = "⤢ 최대화";
      btn.setAttribute("aria-label", "창 최대화 / 원래 크기"); btn.title = "최대화 / 원래 크기";
      btn.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var on = card.classList.toggle("bibi-win-max");
        btn.textContent = on ? "⤡ 원래 크기" : "⤢ 최대화";
        if (!on && card._bibiDirty) {
          card.style.position = ""; card.style.left = ""; card.style.top = ""; card.style.width = ""; card.style.height = "";
          card.style.maxWidth = ""; card.style.maxHeight = ""; card.style.transform = ""; card.style.zIndex = "";
          card._bibiDirty = false;
        }
        try { global.dispatchEvent(new Event("resize")); } catch (e) {}
      });
      var closeBtn = findCloseBtn(card);
      if (closeBtn && closeBtn.parentNode) closeBtn.parentNode.insertBefore(btn, closeBtn);
      else if (head) head.appendChild(btn);
      head.classList.add("bibi-win-head-act");
    }
    /* 2) 헤더 드래그 이동 */
    if (head && !head.dataset.bibiWinDrag) {
      head.dataset.bibiWinDrag = "1";
      head.style.cursor = "move";
      head.addEventListener("pointerdown", function (e) { startDragMove(card, head, e); });
    }
    /* 3) 모서리·가장자리 크기 조절 핸들 8방향 */
    if (!card.querySelector(":scope > .bibi-win-h")) {
      DIRS.forEach(function (d) {
        var h = document.createElement("div");
        h.className = "bibi-win-h bibi-win-h-" + d; h.dataset.dir = d;
        h.addEventListener("pointerdown", function (e) { startResize(card, d, e); });
        card.appendChild(h);
      });
    }
    return card;
  }

  function scan() {
    var cards = document.querySelectorAll(CARD_SEL);
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (visible(c)) enhance(c);
      else if (c.dataset && c.dataset.bibiWin === "1") resetCard(c);
    }
  }
  function init() {
    if (document.body && global.MutationObserver) {
      var mo = new MutationObserver(function () { scan(); });
      mo.observe(document.body, { attributes: true, attributeFilter: ["class", "style"], childList: true, subtree: true });
    }
    global.addEventListener("resize", function () { /* 위치 보정은 CSS 에 맡김 */ });
    scan();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  global.BibiWindow = { enhance: enhance, scan: scan, CARD_SEL: CARD_SEL };
})(typeof window !== "undefined" ? window : this);
