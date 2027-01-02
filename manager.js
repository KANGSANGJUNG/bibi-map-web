
const STATE = {
  user: null,
  authMode: "login",
  providers: {},
  listings: [],
  settings: {
    office_name: "",
    broker_name: "",
    reg_no: "",
    office_addr: "부산광역시 동래구 사직동",
    office_phone: ""
  },
  statusFilter: "전체",
  query: "",
  areaUnit: (function() { try { return localStorage.getItem("bibi_area_unit_v1") || "pyeong"; } catch (e) { return "pyeong"; } })(),
  activeId: null,
  adItem: null,
  adTab: "blog",
  kakaoReady: false,
  map: null,
  markers: [],
  infoWindow: null,
  parcelOverlay: null,
  _activePopups: [],
};

const SEARCH_HISTORY_KEY = "bibi_search_history_v1";
const SEARCH_HISTORY_MAX = 10;

function loadSearchHistory() {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter(x => x && x.q) : [];
  } catch (e) {
    return [];
  }
}

function saveSearchHistory(list) {
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify((list || []).slice(0, SEARCH_HISTORY_MAX)));
  } catch (e) {}
}

function pushSearchHistory(q, label) {
  const query = String(q || "").trim();
  if (!query) return;
  const item = { q: query, label: String(label || query).trim(), ts: Date.now() };
  const next = [item, ...loadSearchHistory().filter(x => x.q !== query)].slice(0, SEARCH_HISTORY_MAX);
  saveSearchHistory(next);
}

function renderSearchHistoryDropdown(inputId, ddId, onPick) {
  const dd = document.getElementById(ddId);
  if (!dd) return;
  const list = loadSearchHistory();
  if (!list.length) { dd.hidden = true; dd.innerHTML = ""; return; }
  dd.innerHTML = `
    <div class="hist-head">
      <span>최근 검색</span>
      <button type="button" class="hist-clear" data-hist-clear="1">전체 삭제</button>
    </div>
    ${list.map((it, idx) => `
      <div class="hist-item" data-hist-idx="${idx}">
        <span class="hist-item-text">🕘 ${esc(it.label || it.q)}</span>
        <button type="button" class="hist-del" data-hist-del="${idx}" aria-label="삭제">×</button>
      </div>
    `).join("")}
  `;
  dd.hidden = false;
  const clearBtn = dd.querySelector("[data-hist-clear]");
  if (clearBtn) {
    clearBtn.addEventListener("mousedown", e => {
      e.preventDefault();
      saveSearchHistory([]);
      dd.hidden = true;
    });
  }
  dd.querySelectorAll("[data-hist-del]").forEach(btn => {
    btn.addEventListener("mousedown", e => {
      e.preventDefault();
      e.stopPropagation();
      const idx = Number(btn.dataset.histDel);
      const next = loadSearchHistory().filter((_, i) => i !== idx);
      saveSearchHistory(next);
      renderSearchHistoryDropdown(inputId, ddId, onPick);
    });
  });
  dd.querySelectorAll(".hist-item").forEach(row => {
    row.addEventListener("mousedown", e => {
      if (e.target.closest("[data-hist-del]")) return;
      e.preventDefault();
      const idx = Number(row.dataset.histIdx);
      const item = loadSearchHistory()[idx];
      if (!item) return;
      const inp = document.getElementById(inputId);
      if (inp) inp.value = item.q;
      dd.hidden = true;
      onPick(item.q);
    });
  });
}

function bindSearchHistoryInput(inputId, ddId, onPick) {
  const inp = document.getElementById(inputId);
  const dd = document.getElementById(ddId);
  if (!inp || !dd) return;
  inp.addEventListener("focus", () => renderSearchHistoryDropdown(inputId, ddId, onPick));
  inp.addEventListener("click", () => renderSearchHistoryDropdown(inputId, ddId, onPick));
  inp.addEventListener("blur", () => setTimeout(() => { dd.hidden = true; }, 160));
  inp.addEventListener("keydown", e => { if (e.key === "Escape") dd.hidden = true; });
}

/* ── [2026.12.27.15] 매물관리 주소 입력창 실시간 자동완성(/api/addr_suggest) ──────────
 *  · 지도 검색창(#mapAddrInput) · 매물 등록 소재지(#fAddress) 공통
 *  · 130ms 디바운스 · 2글자 이상 · AbortController · ↑↓/Enter/Esc · 최근 검색(로컬) 함께 표시
 *  · 선택하면 입력값을 채우고 기존 조회 함수(searchMapAddress / geocodeFormAddress)를 바로 호출
 * ─────────────────────────────────────────────────────────────────────────── */
const MgrAddrSuggest = { states: {} };

function renderMgrAddrDropdown(inputId, ddId, onPick) {
  const st = MgrAddrSuggest.states[inputId];
  const dd = document.getElementById(ddId);
  const inp = document.getElementById(inputId);
  if (!st || !dd || !inp) return;
  const q = String(st.q || "").trim();
  const ql = q.toLowerCase();
  const hist = loadSearchHistory()
    .filter(x => !ql || String(x.label || x.q).toLowerCase().includes(ql))
    .slice(0, ql ? 2 : 5)
    .map(h => ({ type: "hist", title: h.label || h.q, q: h.q }));
  const sug = (st.items || []).map(it => ({
    type: "sug", title: it.title || it.address || "", sub: it.sub || it.address || "",
    kind: it.kind || "주소", q: it.address || it.title || "",
  }));
  const rows = q ? sug : hist;
  st.rows = rows;
  if (st.active >= rows.length) st.active = rows.length - 1;
  if (!q && !rows.length) { dd.hidden = true; dd.innerHTML = ""; return; }
  const msTxt = st.loading ? "검색 중" : (st.ms != null ? `${Math.round(st.ms)}ms` : "");
  let html = "";
  if (q) {
    html += `<div class="hist-head"><span>추천 주소</span><span class="msug-ms">${esc(msTxt)}</span></div>`;
    if (st.loading && !rows.length) {
      html += `<div class="msug-empty">주소를 찾는 중…</div>`;
    } else if (!rows.length) {
      html += `<div class="msug-empty">추천 주소가 없어요. [조회]를 눌러 그대로 검색해 보세요.</div>`;
    } else {
      html += rows.map((r, i) => {
        const kcls = r.kind === "지번" ? "jibun" : (r.kind === "도로명" ? "road" : "place");
        return `<div class="hist-item msug-row${st.active === i ? " active" : ""}" data-msug-idx="${i}">
          <span class="msug-kind ${kcls}">${esc(r.kind)}</span>
          <span class="msug-txt"><span class="msug-title">${esc(r.title)}</span><span class="msug-sub">${esc(r.sub)}</span></span>
        </div>`;
      }).join("");
    }
  } else {
    html += `<div class="hist-head"><span>최근 검색</span></div>`;
    html += rows.map((r, i) => `<div class="hist-item msug-row${st.active === i ? " active" : ""}" data-msug-idx="${i}"><span class="hist-item-text">🕘 ${esc(r.title)}</span></div>`).join("");
  }
  dd.innerHTML = html;
  dd.hidden = false;
  dd.querySelectorAll("[data-msug-idx]").forEach(row => {
    row.addEventListener("mousedown", ev => {
      ev.preventDefault();
      const r = st.rows[Number(row.dataset.msugIdx)];
      if (!r) return;
      const i2 = document.getElementById(inputId);
      if (i2) i2.value = r.q;
      st.q = ""; st.items = []; st.rows = []; st.loading = false;
      dd.hidden = true;
      onPick(r.q);
    });
  });
}

function bindMgrAddrSuggest(inputId, ddId, onPick) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const st = MgrAddrSuggest.states[inputId] = { timer: 0, abort: null, seq: 0, items: [], q: "", loading: false, ms: null, active: -1, rows: [] };
  const runInput = () => {
    const q = String(inp.value || "").trim();
    st.q = q; st.active = -1;
    clearTimeout(st.timer); st.timer = 0;
    if (st.abort) { try { st.abort.abort(); } catch (e) {} st.abort = null; }
    const mySeq = ++st.seq;
    if (q.length < 2) {
      st.items = []; st.loading = false; st.ms = null; st.rows = [];
      renderMgrAddrDropdown(inputId, ddId, onPick);
      return;
    }
    st.items = []; st.loading = true; st.ms = null;
    renderMgrAddrDropdown(inputId, ddId, onPick);
    st.timer = setTimeout(async () => {
      if (mySeq !== st.seq) return;
      if (String(inp.value || "").trim() !== q) return;
      const ac = new AbortController();
      st.abort = ac;
      const t0 = (performance && performance.now) ? performance.now() : Date.now();
      try {
        const d = await fetch(`api/addr_suggest?q=${encodeURIComponent(q)}`, { signal: ac.signal, cache: "no-store" }).then(r => r.json());
        if (mySeq !== st.seq) return;
        if (String(inp.value || "").trim() !== q) return;
        st.items = (d && Array.isArray(d.items)) ? d.items : [];
        st.ms = (d && typeof d.ms === "number") ? d.ms : Math.round(((performance && performance.now) ? performance.now() : Date.now()) - t0);
        st.loading = false;
        renderMgrAddrDropdown(inputId, ddId, onPick);
      } catch (e) {
        if (e && e.name === "AbortError") return;
        if (mySeq !== st.seq) return;
        st.loading = false; st.items = [];
        renderMgrAddrDropdown(inputId, ddId, onPick);
      } finally {
        if (st.abort === ac) st.abort = null;
      }
    }, 130);
  };
  inp.addEventListener("input", runInput);
  inp.addEventListener("compositionend", runInput);
  inp.addEventListener("keydown", e => {
    const dd = document.getElementById(ddId);
    const open = !!(dd && !dd.hidden);
    if (e.key === "Escape" || e.key === "Esc") { if (open) { dd.hidden = true; } return; }
    if (!open || !st.rows || !st.rows.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      st.active = (st.active + 1) % st.rows.length;
      renderMgrAddrDropdown(inputId, ddId, onPick);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      st.active = (st.active - 1 + st.rows.length) % st.rows.length;
      renderMgrAddrDropdown(inputId, ddId, onPick);
    } else if (e.key === "Enter") {
      if (st.active >= 0 && st.active < st.rows.length) {
        e.preventDefault(); e.stopPropagation();
        const r = st.rows[st.active];
        if (!r) return;
        inp.value = r.q;
        st.q = ""; st.items = []; st.rows = []; st.loading = false;
        dd.hidden = true;
        onPick(r.q);
      }
    }
  });
}

function fmtAreaByUnit(sqm) {
  const n = Number(sqm || 0);
  if (!(n > 0)) return "";
  if (STATE.areaUnit === "sqm") return `${n.toLocaleString()}㎡`;
  return `${sqmToPy(n)}평`;
}

function syncUnitToggleUI() {
  const btn = document.getElementById("btnUnitToggle");
  if (btn) {
    btn.textContent = STATE.areaUnit === "sqm" ? "㎡" : "평";
    btn.title = STATE.areaUnit === "sqm" ? "면적 단위 변경 (누르면 평)" : "면적 단위 변경 (누르면 ㎡)";
  }
  updateAreaHints();
}

const STATUS_COLORS = {
  "접수": "#0ea5e9",
  "광고중": "#2563eb",
  "가계약": "#14b8a6",
  "계약진행": "#f59e0b",
  "거래완료": "#64748b",
  "보류": "#8b5cf6",
};
let _suppressMapClickUntil = 0;

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, m => (
    {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]
  ));
}

/* [2026.12.31.3] .49 — 1번: 화면 본문의 출처·※·설명 줄을 ? 풍선도움말(📌 핀 고정)로 옮기기 위한 공용 헬퍼.
   initBibiHelpTip 이 .val-help > .val-help-bubble 내용을 #bibiHelpTipBox 로 띄운다(매물분석과 동일 컴포넌트). */
function helpTipHtml(innerHtml, aria) {
  return `<span class="val-help"><button type="button" class="val-help-btn" aria-label="${esc(aria || "자료 출처·안내 보기")}" aria-expanded="false">?</button><span class="val-help-bubble">${innerHtml}</span></span>`;
}

/* ══ [2026.12.31.3] .49 — 1번: 전 화면 ? 풍선도움말 통일 컴포넌트(매물분석 initBibiHelpTip 과 동일) ══
   · 호버 = 열림(버튼을 벗어나면 200ms 후 닫힘) / 클릭 = 고정 / 📌 핀 = 고정 토글
   · 다시 핀 클릭 · 바깥 클릭 · Esc · 다른 ? 열기 → 닫힘 · 스크롤·리사이즈 시 ? 버튼 추적 */
(function initBibiHelpTip() {
  const ST = { box: null, target: null, hideTimer: 0, pinned: false, key: "", resizing: false };
  /* ══ [2026.12.31.5] .51 — 6번: ? 풍선도움말 PC 폭 조절(resize: horizontal) + 항목(key)별 폭 localStorage 기억 ══ */
  /* [2026.12.31.6] .52 12번 — ? 풍선도움말 resize: both(가로+세로) · 항목별 localStorage · 외부 클릭 닫힘 가드
     → BibiShared.TooltipResizer 공통 모듈(deck_ui.js 와 단일 출처)에 위임 */
  const TIP_RESIZER = new(window.BibiShared.TooltipResizer)({
    isNarrow: () => (window.innerWidth || document.documentElement.clientWidth || 0) <= 640,
    storeKey: "bibi_tip_size_v1", minW: 280, maxW: 680, minH: 90,
    onEnd: () => { try { if (ST.target) place(ST.target); } catch (e) {} },
  });
  function tipKeyOf(btn) {
    try {
      const wrap = btn.closest(".val-help");
      const bub = wrap ? wrap.querySelector(".val-help-bubble .vh-title") : null;
      const title = bub ? String(bub.textContent || "").trim().slice(0, 30) : "";
      const host = btn.closest("[id]");
      return "mgr:" + (host && host.id ? host.id : "tip") + "|" + (title || String(btn.getAttribute("aria-label") || "").slice(0, 30));
    } catch (e) { return "mgr:tip"; }
  }
  function applyTipWidth(el, key) { TIP_RESIZER.apply(el, key); }
  function tipResizeStart(el, ev) { TIP_RESIZER.start(el, ev); ST.resizing = TIP_RESIZER.resizing; }
  function tipResizeEnd(el) { TIP_RESIZER.end(el, ST.key); ST.resizing = false; }
  /* 드래그가 툴팁 밖에서 끝나도(pointerup 이 el 밖) 크기 저장·가드가 동작하도록 전역 리스너 */
  try {
    window.addEventListener("pointerup", () => { if (TIP_RESIZER.resizing && ST.box) tipResizeEnd(ST.box); });
    window.addEventListener("mouseup", () => { if (TIP_RESIZER.resizing && ST.box) tipResizeEnd(ST.box); });
  } catch (eG) {}
  function ensureBox() {
    if (ST.box && document.body && document.body.contains(ST.box)) return ST.box;
    let el = document.getElementById("bibiHelpTipBox");
    if (!el) {
      el = document.createElement("div");
      el.id = "bibiHelpTipBox";
      el.className = "bibi-tip-box";
      el.setAttribute("role", "tooltip");
      el.addEventListener("mouseenter", () => { if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; } });
      el.addEventListener("mouseleave", () => { if (!ST.pinned) scheduleHide(200); });
      /* [2026.12.31.5] .51 — 6번: 모서리 드래그 폭 조절 → 드래그 종료 시 그 항목(key) 폭 기억 */
      el.addEventListener("pointerdown", ev => tipResizeStart(el, ev));
      el.addEventListener("pointerup", () => tipResizeEnd(el));
      el.addEventListener("mouseup", () => tipResizeEnd(el));
      el.addEventListener("touchend", () => tipResizeEnd(el));
      el.addEventListener("click", ev => {
        const pb = ev.target && ev.target.closest ? ev.target.closest("[data-bibi-tip-pin]") : null;
        if (!pb) return;
        try { ev.stopPropagation(); } catch (e0) {}
        if (ST.pinned) { hideNow(); return; }
        ST.pinned = true;
        el.classList.add("pinned");
        pb.setAttribute("aria-pressed", "true");
        if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
      });
      document.body.appendChild(el);
    }
    ST.box = el;
    return el;
  }
  function bubbleHtmlOf(btn) {
    const wrap = btn && btn.closest ? btn.closest(".val-help") : null;
    const bub = wrap ? wrap.querySelector(".val-help-bubble") : null;
    return bub ? bub.innerHTML : "";
  }
  function place(btn) {
    const el = ensureBox();
    el.style.left = "0px"; el.style.top = "0px";
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 360;
    const vh = window.innerHeight || document.documentElement.clientHeight || 640;
    const tw = el.offsetWidth, th = el.offsetHeight, m = 8;
    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(m, Math.min(left, vw - tw - m));
    let top = rect.bottom + 8;
    if (top + th > vh - m) {
      const above = rect.top - th - 8;
      top = (above >= m) ? above : Math.max(m, vh - th - m);
    }
    el.style.left = Math.round(left) + "px";
    el.style.top = Math.round(top) + "px";
  }
  function followTarget() {
    if (!ST.target || !ST.box || !ST.box.classList.contains("open")) return;
    if (!document.body.contains(ST.target)) { hideNow(); return; }
    const rect = ST.target.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 360;
    const vh = window.innerHeight || document.documentElement.clientHeight || 640;
    if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) { hideNow(); return; }
    place(ST.target);
  }
  function show(btn, pinned) {
    if (!btn) return;
    const html = bubbleHtmlOf(btn);
    if (!html) return;
    const el = ensureBox();
    el.innerHTML = '<button type="button" class="bibi-tip-pin" data-bibi-tip-pin="1" aria-pressed="' + (pinned ? "true" : "false") + '" aria-label="도움말 고정" title="고정(핀)">📌</button>' +
      '<div class="bibi-tip-body">' + html + '</div>';
    el.classList.add("open");
    el.classList.toggle("pinned", !!pinned);
    ST.target = btn; ST.pinned = !!pinned;
    ST.key = tipKeyOf(btn);
    applyTipWidth(el, ST.key);
    if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
    try { btn.setAttribute("aria-expanded", "true"); } catch (e) {}
    place(btn);
  }
  function scheduleHide(delay) {
    if (ST.hideTimer) clearTimeout(ST.hideTimer);
    ST.hideTimer = setTimeout(() => { ST.hideTimer = 0; if (!ST.pinned) hideNow(); }, delay == null ? 200 : delay);
  }
  function hideNow() {
    if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
    if (ST.target) { try { ST.target.setAttribute("aria-expanded", "false"); } catch (e) {} }
    if (ST.box) { ST.box.classList.remove("open"); ST.box.classList.remove("pinned"); }
    ST.target = null; ST.pinned = false;
  }
  document.addEventListener("mouseover", e => {
    const b = e.target && e.target.closest ? e.target.closest(".val-help-btn") : null;
    if (b) {
      if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
      if (ST.target === b) return;
      if (ST.pinned) hideNow();
      show(b, false);
      return;
    }
    if (ST.box && e.target && ST.box.contains(e.target) && ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
  });
  document.addEventListener("mouseout", e => {
    const b = e.target && e.target.closest ? e.target.closest(".val-help-btn") : null;
    if (!b) return;
    const rel = e.relatedTarget;
    if (rel && ST.box && ST.box.contains(rel)) return;
    if (rel && b.contains && b.contains(rel)) return;
    if (!ST.pinned) scheduleHide(200);
  });
  document.addEventListener("click", e => {
    const t = e.target;
    const b = t && t.closest ? t.closest(".val-help-btn") : null;
    if (b) {
      try { e.stopPropagation(); e.preventDefault(); } catch (e0) {}
      if (ST.target === b && ST.pinned) hideNow(); else show(b, true);
      return;
    }
    /* [2026.12.31.6] .52 12번 — 리사이즈 드래그 직후 마우스를 떼며 생기는 click 으로 닫히지 않게 가드 */
    if (TIP_RESIZER.guard()) return;
    if (ST.target && ST.pinned) {
      const inBox = ST.box && t && ST.box.contains(t);
      if (!inBox) hideNow();
    }
  });
  document.addEventListener("keydown", e => {
    const k = e.key || e.keyCode;
    if (k === "Escape" || k === "Esc" || k === 27) { if (ST.target) hideNow(); }
  });
  window.addEventListener("resize", () => { if (ST.target && ST.box && ST.box.classList.contains("open")) { applyTipWidth(ST.box, ST.key); show(ST.target, ST.pinned); } });
  window.addEventListener("scroll", () => { followTarget(); }, { capture: true, passive: true });
  window.__bibiHelpTip = {
    hide: hideNow,
    state: () => ({ open: !!(ST.box && ST.box.classList.contains("open")), pinned: ST.pinned, hasTarget: !!ST.target }),
  };
})();

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 3500);
}

/* ── 비비맵 공용 커스텀 다이얼로그 (기본 alert/confirm/prompt 대체) ──
   Promise 기반 · ESC/배경 클릭 취소 · 다크/라이트 테마 대응
   디자인: 상단 원형 SVG 아이콘 배지 · blur 배경 · 팝인 애니메이션 · 2등분 버튼 */
function _bibiDialogCss() {
  if (document.getElementById("bibiDialogCss")) return;
  var st = document.createElement("style");
  st.id = "bibiDialogCss";
  st.textContent =
    "@keyframes bibiDlgIn{from{opacity:0;transform:translateY(6px) scale(.95)}to{opacity:1;transform:none}}"
    + "@keyframes bibiDlgBgIn{from{opacity:0}to{opacity:1}}"
    + "#bibiDialogBg{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font-family:inherit;}"
    + "#bibiDialogBg.open{display:flex;animation:bibiDlgBgIn 160ms ease-out;}"
    + "#bibiDialogCard{width:100%;max-width:372px;box-sizing:border-box;background:var(--card,var(--surface,#ffffff));color:var(--ink,#0f172a);border:1px solid var(--border,#e2e8f0);border-radius:18px;box-shadow:0 24px 64px rgba(2,6,23,.42),0 2px 8px rgba(2,6,23,.18);padding:24px 22px 18px;text-align:center;animation:bibiDlgIn 160ms cubic-bezier(.2,.8,.2,1);}"
    + "#bibiDialogIcon{width:54px;height:54px;border-radius:999px;margin:0 auto 13px;display:flex;align-items:center;justify-content:center;}"
    + "#bibiDialogIcon svg{width:27px;height:27px;display:block;}"
    + "#bibiDialogIcon.alert{background:rgba(37,99,235,.14);color:#2563eb;}"
    + "#bibiDialogIcon.confirm{background:rgba(37,99,235,.14);color:#2563eb;}"
    + "#bibiDialogIcon.danger{background:rgba(220,38,38,.13);color:#dc2626;}"
    + "#bibiDialogIcon.prompt{background:rgba(13,148,136,.14);color:#0d9488;}"
    + "#bibiDialogTitle{font-size:17px;font-weight:900;letter-spacing:-.01em;line-height:1.35;margin:0 0 5px;color:var(--ink,#0f172a);}"
    + "#bibiDialogMsg{font-size:var(--fs-body);line-height:1.65;color:var(--ink-muted,var(--muted,#475569));word-break:keep-all;white-space:pre-line;}"
    + "#bibiDialogInputWrap{margin-top:13px;text-align:left;}"
    + "#bibiDialogInput{width:100%;box-sizing:border-box;padding:11px 13px;border-radius:11px;border:1.5px solid var(--border,#cbd5e1);background:var(--surface-sub,var(--bg,#fff));color:var(--ink,#0f172a);font-size:var(--fs-body);outline:none;font-family:inherit;}"
    + "#bibiDialogInput:focus{border-color:var(--accent,#2563eb);box-shadow:0 0 0 3px rgba(37,99,235,.18);}"
    + "#bibiDialogBtns{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:19px;}"
    + "#bibiDialogBtns.single{grid-template-columns:1fr;}"
    + ".bibi-dlg-btn{display:inline-flex;align-items:center;justify-content:center;text-align:center;white-space:nowrap;line-height:1.1;min-height:44px;padding:0 14px;border-radius:12px;font-size:var(--fs-body);font-weight:800;cursor:pointer;font-family:inherit;transition:transform .08s,filter .12s,background .12s;}"
    + ".bibi-dlg-btn:active{transform:scale(.97);}"
    + "#bibiDialogCancel{border:1.5px solid var(--border,#cbd5e1);background:transparent;color:var(--ink,#0f172a);}"
    + "#bibiDialogCancel:hover{background:var(--surface-alt,var(--surface-sub,rgba(148,163,184,.12)));}"
    + "#bibiDialogOk{border:0;background:var(--accent,#2563eb);color:#fff;box-shadow:0 6px 16px rgba(37,99,235,.28);}"
    + "#bibiDialogOk:hover{filter:brightness(1.06);}"
    + "#bibiDialogOk.danger{background:#dc2626;box-shadow:0 6px 16px rgba(220,38,38,.28);}";
  document.head.appendChild(st);
}
var BIBI_DLG_ICONS = {
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 11v5.2"/><circle cx="12" cy="7.8" r=".95" fill="currentColor" stroke="none"/></svg>',
  confirm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M9.4 9.3a2.7 2.7 0 1 1 3.9 2.4c-.8.4-1.22.9-1.22 1.8"/><circle cx="12" cy="16.5" r=".95" fill="currentColor" stroke="none"/></svg>',
  danger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 2.6 17.2A1.9 1.9 0 0 0 4.3 20h15.4a1.9 1.9 0 0 0 1.7-2.8L13.7 3.9a1.9 1.9 0 0 0-3.4 0z"/><path d="M12 9.2v4.4"/><circle cx="12" cy="16.5" r=".95" fill="currentColor" stroke="none"/></svg>',
  prompt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4.2L19.6 8.6a2.1 2.1 0 0 0-3-3L5.2 17 4 20z"/><path d="M14.8 7.2l3 3"/></svg>'
};
function _bibiDialogEl() {
  var bg = document.getElementById("bibiDialogBg");
  if (bg) return bg;
  try { _bibiDialogCss(); } catch (e) {}
  bg = document.createElement("div");
  bg.id = "bibiDialogBg";
  bg.setAttribute("role", "dialog");
  bg.setAttribute("aria-modal", "true");
  bg.innerHTML = '<div id="bibiDialogCard" role="document">'
    + '<div id="bibiDialogIcon" class="alert">' + BIBI_DLG_ICONS.alert + '</div>'
    + '<div id="bibiDialogTitle"></div>'
    + '<div id="bibiDialogMsg"></div>'
    + '<div id="bibiDialogInputWrap" style="display:none;"><input id="bibiDialogInput" type="text" autocomplete="off"></div>'
    + '<div id="bibiDialogBtns">'
    + '<button type="button" id="bibiDialogCancel" class="bibi-dlg-btn">취소</button>'
    + '<button type="button" id="bibiDialogOk" class="bibi-dlg-btn">확인</button>'
    + '</div></div>';
  document.body.appendChild(bg);
  return bg;
}
function _bibiDialog(opts) {
  opts = opts || {};
  return new Promise(function (resolve) {
    var bg = _bibiDialogEl();
    var iconEl = document.getElementById("bibiDialogIcon");
    var tEl = document.getElementById("bibiDialogTitle");
    var mEl = document.getElementById("bibiDialogMsg");
    var iWrap = document.getElementById("bibiDialogInputWrap");
    var iEl = document.getElementById("bibiDialogInput");
    var okBtn = document.getElementById("bibiDialogOk");
    var cancelBtn = document.getElementById("bibiDialogCancel");
    var btnsEl = document.getElementById("bibiDialogBtns");
    var kind = opts.kind || "alert";
    var isDanger = !!opts.danger;
    var iconKey = isDanger ? "danger" : (kind === "confirm" ? "confirm" : (kind === "prompt" ? "prompt" : "alert"));
    if (iconEl) {
      iconEl.className = iconKey;
      iconEl.innerHTML = BIBI_DLG_ICONS[iconKey] || BIBI_DLG_ICONS.alert;
    }
    tEl.textContent = opts.title || "비비맵";
    mEl.textContent = opts.message || "";
    mEl.style.display = opts.message ? "block" : "none";
    okBtn.textContent = opts.okText || "확인";
    okBtn.className = "bibi-dlg-btn" + (isDanger ? " danger" : "");
    cancelBtn.style.display = kind === "alert" ? "none" : "inline-flex";
    cancelBtn.textContent = opts.cancelText || "취소";
    if (btnsEl) btnsEl.className = kind === "alert" ? "single" : "";
    if (kind === "prompt") {
      iWrap.style.display = "block";
      iEl.value = opts.defaultValue || "";
      iEl.placeholder = opts.placeholder || "";
    } else {
      iWrap.style.display = "none";
    }
    bg.classList.add("open");
    bg.style.display = "flex";
    var prevKey = bg._bibiKey;
    if (prevKey) { try { document.removeEventListener("keydown", prevKey); } catch (e) {} }
    function close(val) {
      bg.classList.remove("open");
      bg.style.display = "none";
      try { document.removeEventListener("keydown", onKey); } catch (e) {}
      bg._bibiKey = null;
      bg.onclick = null;
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      iEl.onkeydown = null;
      resolve(val);
    }
    function onKey(ev) {
      if (!ev) return;
      /* [2026.12.28.3] Esc 로는 닫지 않는다 — 버튼(확인/취소)으로만 닫힘. prompt 입력의 Enter 만 허용 */
      if (ev.key === "Enter" && kind === "prompt") {
        if (ev.preventDefault) ev.preventDefault();
        close(iEl.value);
      }
    }
    bg._bibiKey = onKey;
    try { document.addEventListener("keydown", onKey); } catch (e) {}
    /* [2026.12.28.3] 배경 클릭으로는 닫지 않는다 */
    bg.onclick = null;
    okBtn.onclick = function () { close(kind === "alert" ? true : (kind === "prompt" ? iEl.value : true)); };
    cancelBtn.onclick = function () { close(kind === "prompt" ? null : false); };
    try {
      if (kind === "prompt") iEl.focus();
      else if (kind !== "alert") cancelBtn.focus();
    } catch (e) {}
  });
}
function bibiAlert(message, opts) {
  return _bibiDialog(Object.assign({ kind: "alert", title: "알림", message: message }, opts || {})).then(function () { return true; });
}
function bibiConfirm(message, opts) {
  return _bibiDialog(Object.assign({ kind: "confirm", title: "확인", message: message }, opts || {}));
}
function bibiPrompt(message, opts) {
  return _bibiDialog(Object.assign({ kind: "prompt", title: "입력", message: message }, opts || {}));
}

function fmtDateStr(raw) {
  const s = String(raw || "").replace(/[^0-9]/g, "");
  if (s.length === 8) return `${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}`;
  if (s.length === 6) return `${s.slice(0,4)}-${s.slice(4,6)}`;
  return String(raw || "").trim();
}
function fmtNumComma(val) {
  const digits = String(val ?? "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  return Number(digits).toLocaleString();
}
function parseNumComma(val) {
  const digits = String(val ?? "").replace(/[^0-9]/g, "");
  return digits ? Number(digits) : "";
}
function fmtMoneyHint(id, hintId) {
  const el = document.getElementById(id);
  const he = document.getElementById(hintId);
  if (!el || !he) return;
  const n = parseNumComma(el.value);
  he.textContent = n ? fmtPriceMan(n) : "";
}

function fmtPriceMan(man) {
  const n = Number(man || 0);
  if (!n) return "";
  const eok = Math.floor(n / 10000);
  const rem = n % 10000;
  if (eok && rem) return `${eok.toLocaleString()}억 ${rem.toLocaleString()}만`;
  if (eok) return `${eok.toLocaleString()}억`;
  return `${rem.toLocaleString()}만`;
}

function priceText(it) {
  const p = fmtPriceMan(it.price_man);
  const r = fmtPriceMan(it.rent_man);
  if (it.deal_type === "월세" || it.deal_type === "단기임대") {
    return `${it.deal_type} ${p || "0"} / ${r || "0"}`;
  }
  return `${it.deal_type} ${p || "가격 협의"}`;
}

function sqmToPy(sqm) {
  /* [2026.12.31.6] .52 9번 — 큰 면적 천 단위 쉼표 (예: 70,213㎡ → 21,240.9평) */
  const n = Number(sqm || 0);
  return n > 0 ? (n / 3.305785).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "";
}

function bibiUrl(addr, lat, lng) {
  if (!addr) return "map";
  const ps = new URLSearchParams({ addr });
  if (lat != null && lng != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
    ps.set("lat", String(lat));
    ps.set("lng", String(lng));
  }
  return `map?${ps.toString()}`;
}

function filteredListings() {
  const q = STATE.query.trim().toLowerCase();
  return STATE.listings.filter(it => {
    if (STATE.statusFilter !== "전체" && it.status !== STATE.statusFilter) return false;
    if (!q) return true;
    return [it.title, it.address, it.road_address, it.prop_type, it.deal_type, it.features]
      .join(" ").toLowerCase().includes(q);
  });
}

function renderList() {
  const list = filteredListings();
  const el = document.getElementById("listingList");
  const pinCount = list.filter(it => it.lat != null && it.lng != null).length;
  document.getElementById("countText").textContent = `매물 ${list.length}건`;
  const pinEl = document.getElementById("pinText");
  if (pinEl) {
    const noCoord = list.length - pinCount;
    if (noCoord > 0) { pinEl.textContent = `(위치 미확인 ${noCoord}건)`; pinEl.hidden = false; }
    else { pinEl.textContent = ""; pinEl.hidden = true; }
  }

  if (!list.length) {
    el.innerHTML = `<div class="empty">조건에 맞는 매물이 없어요.<br>우측 상단 <b>+ 매물 등록</b>을 눌러 첫 매물을 올려 보세요!</div>`;
    renderMapMarkers([]);
    return;
  }

  el.innerHTML = list.map(it => {
    const areaLine = Number(it.area_exclusive_sqm || 0) > 0
      ? `전용 ${fmtAreaByUnit(it.area_exclusive_sqm)}`
      : (Number(it.area_land_sqm || 0) > 0 ? `대지 ${fmtAreaByUnit(it.area_land_sqm)}` : "");
    const fl = [it.floor, it.total_floor ? `/ ${it.total_floor}` : ""].filter(Boolean).join(" ");
    const meta = [it.address || "주소 미입력", areaLine, fl].filter(Boolean).join(" · ");
    return `
      <div class="card ${STATE.activeId === it.id ? "active" : ""}" data-id="${it.id}">
        <div class="card-top">
          <span class="badge st-${esc(it.status)}">${esc(it.status)}</span>
          <span class="deal-tag">${esc(it.prop_type)} · ${esc(it.deal_type)}</span>
        </div>
        <div class="card-title">${esc(it.title)}</div>
        <div class="card-price">${esc(priceText(it))}</div>
        <div class="card-meta">${esc(meta)}</div>
        <div class="card-actions">
          <a class="btn btn-sm" href="${esc(bibiUrl(it.address, it.lat, it.lng))}" target="bibi_map" onclick="window.__openAnalyzeTab(event, '${esc(String(it.address || "").replace(/'/g, ""))}')">🗺️ 매물분석 ↗</a>
          <button type="button" class="btn btn-sm" data-edit="${it.id}" onclick="event.stopPropagation();">상세</button>
        </div>
      </div>
    `;
  }).join("");

  el.querySelectorAll(".card").forEach(card => {
    card.addEventListener("click", () => focusListing(Number(card.dataset.id)));
  });
  el.querySelectorAll("[data-edit]").forEach(b => {
    b.addEventListener("click", () => openEditModal(Number(b.dataset.edit)));
  });
  el.querySelectorAll("[data-ad]").forEach(b => {
    b.addEventListener("click", () => openAdModal(Number(b.dataset.ad)));
  });
  el.querySelectorAll("[data-legal]").forEach(b => {
    b.addEventListener("click", () => openLegalModal(Number(b.dataset.legal)));
  });
  renderMapMarkers(list);
}

function drawQuickPolygons(d, pos) {
  if (!STATE.map || !window.kakao || !d) return;
  clearSearchPolygons();
  const polys = Array.isArray(d.polygons) ? d.polygons : [];
  polys.forEach(rings => {
    if (!Array.isArray(rings)) return;
    const path = rings.map(ring => ring.map(c => new kakao.maps.LatLng(Number(c[0]), Number(c[1]))));
    if (!path.length) return;
    const poly = new kakao.maps.Polygon({
      map: STATE.map,
      path,
      strokeWeight: 3,
      strokeColor: "#2563eb",
      strokeOpacity: 0.95,
      fillColor: "#3b82f6",
      fillOpacity: 0.24,
    });
    kakao.maps.event.addListener(poly, "mouseover", () => { poly.setOptions({ fillOpacity: 0.36 }); });
    kakao.maps.event.addListener(poly, "mouseout", () => { poly.setOptions({ fillOpacity: 0.24 }); });
    kakao.maps.event.addListener(poly, "click", () => {
      if (Date.now() < _suppressMapClickUntil) return;
      openParcelOverlay(d, pos);
    });
    _searchPolygons.push(poly);
  });
}

function fitAllMarkers(list) {
  if (!STATE.map || !window.kakao || !kakao.maps) return;
  // 실제 카카오지도 DOM id는 kakaoMap — #map 은 항상 null 이라 setBounds 가 한 번도 안 불렸다.
  const mapEl = document.getElementById("kakaoMap") || (STATE.map.getNode ? STATE.map.getNode() : null);
  if (!mapEl || mapEl.offsetWidth === 0 || mapEl.offsetHeight === 0) {
    STATE._pendingFitOnShow = true;
    return;
  }
  STATE._pendingFitOnShow = false;
  const pts = (list || filteredListings()).filter(x => x.lat != null && x.lng != null);
  if (!pts.length) {
    /* [2026.12.30.4] .39 — 매물 0건이면 사무소 → 접속 위치 → 부산시청 순, 축척 최대화(applyInitialManagerMapView) */
    STATE.map.setCenter(new kakao.maps.LatLng(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng));
    STATE.map.setLevel(1, { animate: false });
    try { applyInitialManagerMapView([]); } catch (e) {}
    return;
  }
  if (pts.length === 1) {
    if (typeof STATE.map.setLevel === "function") STATE.map.setLevel(1, { animate: false });
    STATE.map.setCenter(new kakao.maps.LatLng(pts[0].lat, pts[0].lng));
    return;
  }
  const bounds = new kakao.maps.LatLngBounds();
  pts.forEach(it => bounds.extend(new kakao.maps.LatLng(it.lat, it.lng)));
  /* [2026.12.31.5] .51 — 1번: 모바일/좁은 PC(<= 860px) 상하 분할에서는 지도 여백 40px 로 전체 핀을 한눈에 맞춘다 */
  const fitPad = (window.innerWidth || 9999) <= 860 ? 40 : 60;
  STATE.map.setBounds(bounds, fitPad, fitPad, fitPad, fitPad);
}

/* ── [2026.12.30.4] .39 — 매물관리 첫 진입 지도 위치 자동 맞춤 ────────────────────
 *  0) ?addr= 로 진입(매물분석에서 물건 선택 후 호출) → 그 주소만 조회(초기 자동 맞춤이 덮어쓰지 않는다)
 *  1) 매물 1건 이상(좌표 있는 매물) → 전체 버튼처럼 모든 핀이 보이게 setBounds
 *  2) 매물 0건 + 등록된 중개사무소 주소 있음 → 사무소 중심 + 축척 최대화(level 1)
 *  3) 매물 0건 + 사무소 미등록/지오코딩 실패 + 접속 위치(geolocation) 허용 → 접속 위치 중심 + level 1
 *  4) 위치도 알 수 없음 → 부산광역시청(실좌표) 중심 + level 1
 * ──────────────────────────────────────────────────────────────────────────── */
/* [2026.12.30.4] .39 — 매물 0건·사무소 무등록·위치 확인 불가일 때 마지막 폴백은 부산광역시청 */
const MANAGER_DEFAULT_ADDR = "부산광역시 연제구 중앙대로 1001";
const MANAGER_CITY_HALL = { lat: 35.1799421, lng: 129.0752054, addr: "부산광역시청(연제구 중앙대로 1001)" };
const MGR_GEOCODE_CACHE_KEY = "bibi_mgr_geocode_cache_v1";
const _mgrGeocodeMem = {};
function managerGeocodeCacheLoad() {
  try { return JSON.parse(localStorage.getItem(MGR_GEOCODE_CACHE_KEY) || "{}") || {}; } catch (e) { return {}; }
}
function managerGeocodeCacheSave(map) {
  try { localStorage.setItem(MGR_GEOCODE_CACHE_KEY, JSON.stringify(map)); } catch (e) {}
}
async function managerGeocodeAddress(addr) {
  const q = String(addr || "").trim();
  if (!q) return null;
  const key = normAddr(q);
  if (_mgrGeocodeMem[key]) return _mgrGeocodeMem[key];
  const ck = q.replace(/\s+/g, " ");
  const cache = managerGeocodeCacheLoad();
  const hit = cache[ck];
  if (hit && Number.isFinite(Number(hit.lat)) && Number.isFinite(Number(hit.lng))) {
    const out = { lat: Number(hit.lat), lng: Number(hit.lng), address: hit.address || q };
    _mgrGeocodeMem[key] = out;
    return out;
  }
  try {
    const d = await fetch(`api/manager/geocode?q=${encodeURIComponent(q)}`).then(r => r.json());
    if (d && d.ok && Number.isFinite(Number(d.lat)) && Number.isFinite(Number(d.lng))) {
      const out = { lat: Number(d.lat), lng: Number(d.lng), address: d.address || q };
      _mgrGeocodeMem[key] = out;
      cache[ck] = out;
      managerGeocodeCacheSave(cache);
      return out;
    }
  } catch (e) {}
  return null;
}
/* [2026.12.30.4] .39 — 접속 위치(navigator.geolocation) 한 번 조회. 허용·성공하면 좌표, 거부·실패·미지원이면 null */
function managerCurrentPosition(maxWaitMs) {
  return new Promise(resolve => {
    try {
      if (!navigator || !navigator.geolocation) { resolve(null); return; }
      let done = false;
      const finish = v => { if (!done) { done = true; resolve(v); } };
      const timer = setTimeout(() => finish(null), Math.max(1500, Number(maxWaitMs) || 6000));
      navigator.geolocation.getCurrentPosition(
        pos => { clearTimeout(timer); finish({ lat: Number(pos.coords.latitude), lng: Number(pos.coords.longitude) }); },
        () => { clearTimeout(timer); finish(null); },
        { enableHighAccuracy: false, timeout: Math.max(1500, Number(maxWaitMs) || 6000), maximumAge: 300000 }
      );
    } catch (e) { resolve(null); }
  });
}
async function applyInitialManagerMapView(list) {
  if (!STATE.map || !window.kakao || !kakao.maps) return;
  /* [2026.12.30.4] .39 — ?addr= 로 들어온 경우(매물분석에서 물건 선택 후 매물관리 호출)에는
     초기 자동 맞춤(사무소·98-8 등)이 덮어쓰지 않는다. searchMapAddress(addr) 가 그 물건을 보여 준다. */
  if (STATE._initAddrParam) { STATE._initialMapTier = "addr_param"; return; }
  const seq = (STATE._initialMapViewSeq = (STATE._initialMapViewSeq || 0) + 1);
  const src = list || [];
  const pts = src.filter(x => x.lat != null && x.lng != null);
  if (pts.length > 0) {
    STATE._initialMapTier = "listings";
    fitAllMarkers(src);
    updateExtMapLinks(pts[0].address, pts[0].lat, pts[0].lng, "");
    return;
  }
  const s = STATE.settings || {};
  const officeAddr = String(s.office_addr || "").trim();
  let center = null, tier = "", addrUsed = "";
  if (officeAddr) {
    center = await managerGeocodeAddress(officeAddr);
    if (center) { tier = "office"; addrUsed = officeAddr; }
  }
  if (!center) {
    const geo = await managerCurrentPosition(6000);
    if (seq !== STATE._initialMapViewSeq || STATE.activeId) return;
    if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) {
      center = { lat: geo.lat, lng: geo.lng }; tier = "geolocation"; addrUsed = "현재 위치";
    }
  }
  if (!center) {
    center = await managerGeocodeAddress(MANAGER_DEFAULT_ADDR);
    if (center) { tier = "cityhall"; addrUsed = center.address || MANAGER_DEFAULT_ADDR; }
  }
  if (!center) { center = { lat: MANAGER_CITY_HALL.lat, lng: MANAGER_CITY_HALL.lng }; tier = "cityhall"; addrUsed = MANAGER_CITY_HALL.addr; }
  if (seq !== STATE._initialMapViewSeq || STATE.activeId) return;
  /* 축척 최대화 = 카카오맵 최대 확대(level 1) */
  STATE.map.setLevel(1, { animate: false });
  STATE.map.setCenter(new kakao.maps.LatLng(center.lat, center.lng));
  STATE._initialMapCenter = { lat: center.lat, lng: center.lng };
  updateExtMapLinks(addrUsed, center.lat, center.lng, "");
  STATE._initialMapTier = tier;
}

async function focusListing(id) {
  const seqFocus = _mapSearchSeq;
  STATE.activeId = id;
  closeParcelOverlay();
  renderList();
  const it = STATE.listings.find(x => x.id === id);
  if (it && it.lat != null && it.lng != null && STATE.map && window.kakao) {
    const pos = new kakao.maps.LatLng(it.lat, it.lng);
    /* [2026.12.28.3] setBounds로 축소한 상태에서 setCenter → setLevel 순서면 카카오맵 줌 앵커가 엇나가 위치가 튄다.
       레벨을 먼저(애니메이션 없이) 맞춘 뒤 중심을 옮긴다. */
    if (typeof STATE.map.setLevel === "function") STATE.map.setLevel(1, { animate: false });
    STATE.map.setCenter(pos);
    showMarkerInfo(it, pos);
    const topBibi = document.getElementById("btnBibiLinkTop");
    if (topBibi && it.address) topBibi.href = bibiUrl(it.address, it.lat, it.lng);
    updateExtMapLinks(it.address, it.lat, it.lng, "");
    try {
      const q = it.address ? `q=${encodeURIComponent(it.address)}` : `lat=${it.lat}&lng=${it.lng}`;
      const qp = await fetch(`api/quick_parcel?${q}`).then(r => r.json());
      if (qp && qp.ok && STATE.activeId === id && seqFocus === _mapSearchSeq) {
        drawQuickPolygons(qp, pos);
        if (qp.pnu) updateExtMapLinks(qp.address || it.address, qp.lat || it.lat, qp.lng || it.lng, qp.pnu);
      }
    } catch (e) {}
  }
}

function clearMarkers() {
  STATE.markers.forEach(m => m.setMap(null));
  STATE.markers = [];
}

function showMarkerInfo(it, pos) {
  if (!STATE.map || !window.kakao) return;
  closeParcelOverlay();
  if (STATE.infoWindow) STATE.infoWindow.close();
  const wrap = document.createElement("div");
  wrap.innerHTML = `
    <div style="padding:10px 12px;min-width:220px;color:#0f172a;font-family:'Pretendard Variable',Pretendard,-apple-system,sans-serif;background:#fff;border-radius:10px;box-shadow:0 8px 26px rgba(0,0,0,.26);border:1px solid #cbd5e1;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:2px;">
        <div style="font-size: var(--fs-head);font-weight:800;color:${STATUS_COLORS[it.status] || "#2563eb"};">${esc(it.status)} · ${esc(it.prop_type)}</div>
        <button type="button" data-close-ov="1" class="parcel-ov-close" aria-label="닫기">×</button>
      </div>
      <div style="font-size:var(--fs-body);font-weight:800;margin-bottom:2px;">${esc(it.title)}</div>
      <div style="font-size:var(--fs-body);font-weight:900;color:#1d4ed8;margin-bottom:4px;">${esc(priceText(it))}</div>
      <div style="font-size: var(--fs-head);color:#475569;margin-bottom:7px;">${esc(it.address)}</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        <a href="${esc(bibiUrl(it.address, it.lat, it.lng))}" target="bibi_map" onclick="window.__openAnalyzeTab(event, '${esc(String(it.address || "").replace(/'/g, ""))}')" style="font-size: var(--fs-badge);font-weight:700;color:#fff;background:#2563eb;padding:4px 8px;border-radius:6px;text-decoration:none;">매물분석 ↗</a>
        <button type="button" onclick="window.__editFromMap(${it.id})" style="font-size: var(--fs-head);font-weight:700;color:#0f172a;background:#e2e8f0;border:0;padding:4px 8px;border-radius:6px;cursor:pointer;">상세</button>
      </div>
    </div>
  `;
  const cb = wrap.querySelector("[data-close-ov]");
  if (cb) {
    const stopAll = ev => {
      ev.stopPropagation();
      ev.preventDefault();
      _suppressMapClickUntil = Date.now() + 400;
      closeParcelOverlay();
    };
    cb.addEventListener("mousedown", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 400; });
    cb.addEventListener("touchstart", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 800; }, { passive: true });
    cb.addEventListener("touchend", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 800; }, { passive: true });
    cb.addEventListener("click", stopAll);
  }
  wrap.addEventListener("mousedown", ev => ev.stopPropagation());
  wrap.addEventListener("click", ev => ev.stopPropagation());
  /* [2026.12.31.3] .49 — 4번: 말풍선 내부 터치도 지도 클릭으로 관통되지 않게 막는다 */
  const wrapStopTouch = ev => { try { ev.stopPropagation(); } catch (e0) {} _suppressMapClickUntil = Date.now() + 800; };
  wrap.addEventListener("touchstart", wrapStopTouch, { passive: true });
  wrap.addEventListener("touchend", wrapStopTouch, { passive: true });
  STATE.parcelOverlay = new kakao.maps.CustomOverlay({
    position: pos,
    content: wrap,
    xAnchor: 0.5,
    yAnchor: 1.55,
    zIndex: 40,
  });
  STATE._activePopups.push(STATE.parcelOverlay);
  STATE.parcelOverlay.setMap(STATE.map);
}
window.__openAd = id => openAdModal(id);

/* [2026.12.30.4] .39 — 기본 중심을 사직동 98-8 고정에서 부산광역시청(실좌표)으로 교체 */
const DEFAULT_CENTER = { lat: 35.1799421, lng: 129.0752054, addr: "부산광역시청" };
let _searchPolygons = [];
/* [2026.12.31.7] .53 1번 — 지도 주소 조회 세대 토큰: 전체 클릭·새 조회 때 증가시켜
   늦게 도착한 quick_parcel 응답이 검색창·필지 테두리·말풍선을 되살리지 못하게 막는다. */
let _mapSearchSeq = 0;
let _mapSearchAbort = null;
let _lastParcelData = null;
/* [2026.12.31.6] .52 9번 — 자동 생성 제목 추적(거래유형 변경 시 자동 제목 재생성, 사용자가 고친 제목은 보존) */
let _lastAutoTitle = "";
/* [2026.12.30.10] .45 — 1번: 공적 자료 마지막 조회일시(YYYY-MM-DD HH:mm) — extra_json.official_fetched_at 에 저장 */
let _officialFetchedAt = "";
function nowOfficialFetchedAt() {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function renderOfficialFetchedAt(at) {
  _officialFetchedAt = String(at || "").trim();
  const el = document.getElementById("officialFetchedAt");
  if (!el) return;
  if (_officialFetchedAt) {
    el.textContent = "최근 조회: " + _officialFetchedAt;
    el.style.display = "";
  } else {
    el.textContent = "";
    el.style.display = "none";
  }
}
let _lastLookupFloorRows = [];

function normAddr(s) {
  return String(s || "").replace(/\s+/g, "").replace(/번지$/g, "").replace(/특별시|광역시|특별자치시|특별자치도/g, "").toLowerCase();
}

function sameParcelListings(addr) {
  const n = normAddr(addr);
  return (STATE.listings || []).filter(it => {
    const itn = normAddr(it.address);
    if (!itn) return false;
    return !!(n && (itn === n || itn.endsWith(n) || n.endsWith(itn)));
  });
}

function floorSortRank(raw) {
  const s = String(raw || "").trim().replace(/\s+/g, "");
  if (!s) return 0;
  if (/옥탑|PH|R/i.test(s)) return 10000;
  const b = s.match(/(?:지하|지|B)(\d+)/i);
  if (b) return -parseInt(b[1], 10);
  const f = s.match(/(\d+)/);
  if (f) return parseInt(f[1], 10);
  return 0;
}

function updateExtMapLinks(addr, lat, lng, pnu) {
  const nav = document.getElementById("extNaverLand");
  const con = document.getElementById("extConmarket");
  if (nav) {
    nav.href = (lat != null && lng != null)
      ? `https://new.land.naver.com/offices?ms=${lat},${lng},18`
      : "https://new.land.naver.com/";
  }
  if (con) {
    con.href = /^\d{19}$/.test(String(pnu || ""))
      ? `https://www.conmarket.net/map?pnu=${encodeURIComponent(pnu)}`
      : "https://www.conmarket.net/map";
  }
}

function clearSearchPolygons() {
  _searchPolygons.forEach(p => { try { p.setMap(null); } catch (e) {} });
  _searchPolygons = [];
}

function closeParcelOverlay() {
  if (Array.isArray(STATE._activePopups)) {
    STATE._activePopups.forEach(ov => {
      try { ov.setMap(null); } catch (e) {}
    });
    STATE._activePopups = [];
  }
  if (STATE.parcelOverlay) {
    try { STATE.parcelOverlay.setMap(null); } catch (e) {}
    STATE.parcelOverlay = null;
  }
  if (STATE.infoWindow) {
    try { STATE.infoWindow.close(); } catch (e) {}
  }
}

function openParcelOverlay(qp, pos) {
  if (!STATE.map || !window.kakao) return;
  closeParcelOverlay();
  if (STATE.infoWindow) STATE.infoWindow.close();
  const wrap = document.createElement("div");
  wrap.innerHTML = buildParcelPopupHtml(qp);
  const closeBtn = wrap.querySelector("[data-close-ov]");
  if (closeBtn) {
    closeBtn.addEventListener("mousedown", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 400; });
    closeBtn.addEventListener("touchstart", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 800; }, { passive: true });
    closeBtn.addEventListener("touchend", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 800; }, { passive: true });
    closeBtn.addEventListener("click", ev => {
      ev.stopPropagation();
      ev.preventDefault();
      _suppressMapClickUntil = Date.now() + 400;
      closeParcelOverlay();
    });
  }
  wrap.addEventListener("mousedown", ev => ev.stopPropagation());
  wrap.addEventListener("click", ev => ev.stopPropagation());
  /* [2026.12.31.3] .49 — 4번: 필지 말풍선 내부 터치도 지도 클릭으로 관통되지 않게 막는다 */
  const wrapStopTouch = ev => { try { ev.stopPropagation(); } catch (e0) {} _suppressMapClickUntil = Date.now() + 800; };
  wrap.addEventListener("touchstart", wrapStopTouch, { passive: true });
  wrap.addEventListener("touchend", wrapStopTouch, { passive: true });
  STATE.parcelOverlay = new kakao.maps.CustomOverlay({
    position: pos,
    content: wrap,
    xAnchor: 0.5,
    yAnchor: 1.48,
    zIndex: 30,
  });
  STATE._activePopups.push(STATE.parcelOverlay);
  STATE.parcelOverlay.setMap(STATE.map);
}

function buildParcelPopupHtml(qp) {
  const matched = sameParcelListings(qp.address);
  const listHtml = matched.length
    ? `<div style="margin:5px 0 7px;padding:5px 7px;background:#f1f5f9;border-radius:7px;max-height:110px;overflow:auto;">
        <div style="font-size: var(--fs-head);font-weight:800;color:#b45309;margin-bottom:3px;">등록된 매물 ${matched.length}건</div>
        ${matched.map(m => `<div style="font-size: var(--fs-head);color:#0f172a;display:flex;justify-content:space-between;gap:6px;padding:2px 0;">
          <span>${esc([m.floor || "전체", m.deal_type, m.status].join(" · "))}</span>
          <a href="#" onclick="event.preventDefault();window.__editFromMap(${m.id});" style="color:#2563eb;font-weight:700;text-decoration:none;">상세</a>
        </div>`).join("")}
      </div>`
    : `<div style="font-size: var(--fs-head);color:#64748b;margin:4px 0 7px;">아직 등록되지 않은 필지예요.</div>`;
  return `
    <div style="padding:10px 12px;min-width:215px;color:#0f172a;font-family:'Pretendard Variable',Pretendard,-apple-system,sans-serif;background:#fff;border-radius:10px;box-shadow:0 8px 26px rgba(0,0,0,.26);border:1px solid #cbd5e1;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:2px;">
        <div style="font-size:var(--fs-head);font-weight:800;line-height:1.3;">${esc(qp.address || "선택 필지")}</div>
        <button type="button" data-close-ov="1" class="parcel-ov-close" aria-label="닫기">×</button>
      </div>
      ${listHtml}
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" onclick="window.__registerFromMap('${esc(String(qp.address || "").replace(/'/g, ""))}')" style="font-size: var(--fs-head);font-weight:800;color:#fff;background:#2563eb;border:0;padding:5px 12px;border-radius:7px;cursor:pointer;">등록</button>
        <a href="${esc(bibiUrl(qp.address, qp.lat, qp.lng))}" target="bibi_map" onclick="window.__openAnalyzeTab(event, '${esc(String(qp.address || "").replace(/'/g, ""))}')" style="font-size: var(--fs-badge);font-weight:700;color:#0f172a;background:#e2e8f0;padding:4px 8px;border-radius:7px;text-decoration:none;">매물분석 ↗</a>
      </div>
    </div>
  `;
}

window.__editFromMap = id => {
  closeParcelOverlay();
  if (STATE.infoWindow) STATE.infoWindow.close();
  openEditModal(id);
};
window.__registerFromMap = addr => {
  closeParcelOverlay();
  if (STATE.infoWindow) STATE.infoWindow.close();
  openAddModal(addr);
};

async function searchMapAddress(q) {
  q = (q || "").trim();
  if (!q) { toast("주소를 입력해 주세요."); return; }
  /* [2026.12.31.7] .53 1번 — 조회 세대(seq) + AbortController: 전체 버튼을 누르면 진행 중 요청을 끊고,
     혹시 늦게 도착한 응답이 와도 seq 가 다르면 검색창·필지 테두리·말풍선·지도 중심을 절대 건드리지 않는다. */
  const seq = ++_mapSearchSeq;
  try { if (_mapSearchAbort) _mapSearchAbort.abort(); } catch (eAb) {}
  const ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
  _mapSearchAbort = ctrl;
  const btn = document.getElementById("btnMapSearch");
  const old = btn ? btn.textContent : "";
  if (btn) { btn.textContent = "…"; btn.disabled = true; }
  try {
    const d = await fetch(`api/quick_parcel?q=${encodeURIComponent(q)}`, ctrl ? { signal: ctrl.signal } : undefined).then(r => r.json());
    if (seq !== _mapSearchSeq) return;
    if (!d || !d.ok) { toast((d && d.error) || "주소를 찾지 못했습니다."); return; }
    pushSearchHistory(d.address || q, d.address || q);
    const inp = document.getElementById("mapAddrInput");
    if (inp) inp.value = d.address || q;
    const topBibi = document.getElementById("btnBibiLinkTop");
    if (topBibi) topBibi.href = bibiUrl(d.address || q, d.lat, d.lng);
    updateExtMapLinks(d.address, d.lat, d.lng, d.pnu);
    if (STATE.map && window.kakao) {
      const pos = new kakao.maps.LatLng(d.lat, d.lng);
      if (typeof STATE.map.setLevel === "function") STATE.map.setLevel(1, { animate: false });
      STATE.map.setCenter(pos);
      clearSearchPolygons();
      const polys = Array.isArray(d.polygons) ? d.polygons : [];
      polys.forEach(rings => {
        if (!Array.isArray(rings)) return;
        const path = rings.map(ring => ring.map(c => new kakao.maps.LatLng(Number(c[0]), Number(c[1]))));
        if (!path.length) return;
        const poly = new kakao.maps.Polygon({
          map: STATE.map,
          path,
          strokeWeight: 3,
          strokeColor: "#2563eb",
          strokeOpacity: 0.95,
          fillColor: "#3b82f6",
          fillOpacity: 0.24,
        });
        kakao.maps.event.addListener(poly, "mouseover", () => {
          poly.setOptions({ fillOpacity: 0.36 });
        });
        kakao.maps.event.addListener(poly, "mouseout", () => {
          poly.setOptions({ fillOpacity: 0.24 });
        });
        kakao.maps.event.addListener(poly, "click", () => {
          openParcelOverlay(d, pos);
        });
        _searchPolygons.push(poly);
      });
      openParcelOverlay(d, pos);
    }
  } catch (e) {
    if (e && (e.name === "AbortError" || /aborted/i.test(String(e.message || "")))) return;
  } finally {
    if (btn && seq === _mapSearchSeq) { btn.textContent = old || "조회"; btn.disabled = false; }
  }
}

function renderMapMarkers(list) {
  if (!STATE.map || !window.kakao || !kakao.maps) return;
  clearMarkers();
  const bounds = new kakao.maps.LatLngBounds();
  const groups = new Map();
  let count = 0;
  list.forEach(it => {
    if (it.lat == null || it.lng == null) return;
    count++;
    const key = `${Number(it.lat).toFixed(5)},${Number(it.lng).toFixed(5)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  });
  groups.forEach(items => {
    const first = items[0];
    const pos = new kakao.maps.LatLng(first.lat, first.lng);
    bounds.extend(pos);
    const color = STATUS_COLORS[first.status] || "#2563eb";
    const el = document.createElement("div");
    el.style.cssText = `
      background:${color}; color:${first.status === "계약진행" ? "#111" : "#fff"};
      border:2px solid #fff; border-radius:999px; padding:4px 9px;
      font-size: var(--fs-head); font-weight:800; white-space:nowrap; cursor:pointer;
      box-shadow:0 3px 10px rgba(0,0,0,.35);
    `;
    el.textContent = items.length > 1
      ? `${first.prop_type} · ${items.length}건`
      : (fmtPriceMan(first.price_man) || first.deal_type);
    el.addEventListener("mousedown", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 800; });
    /* [2026.12.31.3] .49 — 4번: 모바일 터치 관통 방지 — 마커 el 에서 touchstart·touchend 전파를 막고 지도 클릭 억제 시간을 800ms 이상 유지 */
    const elStopTouch = ev => { try { ev.stopPropagation(); } catch (e0) {} _suppressMapClickUntil = Date.now() + 800; };
    el.addEventListener("touchstart", elStopTouch, { passive: true });
    el.addEventListener("touchend", elStopTouch, { passive: true });
    el.addEventListener("click", async ev => {
      ev.stopPropagation();
      _suppressMapClickUntil = Date.now() + 900;
      STATE.activeId = first.id;
      renderList();
      const card = document.querySelector(`.card[data-id="${first.id}"]`);
      if (card) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (items.length > 1) {
        openParcelOverlay({ address: first.address, pnu: "" }, pos);
      } else {
        closeParcelOverlay();
        showMarkerInfo(first, pos);
      }
      try {
        const qp = await fetch(`api/quick_parcel?q=${encodeURIComponent(first.address)}`).then(r => r.json());
        if (qp && qp.ok && STATE.activeId === first.id) drawQuickPolygons(qp, pos);
      } catch (e) {}
    });
    const ov = new kakao.maps.CustomOverlay({ position: pos, content: el, yAnchor: 1.2 });
    ov.setMap(STATE.map);
    STATE.markers.push(ov);
  });
  if (!STATE.activeId && !STATE._didInitialMapCenter) {
    STATE._didInitialMapCenter = true;
    /* [2026.12.27.14] 첫 진입 3단 자동 맞춤 — 매물 있으면 전체 보기, 없으면 사무소 주소(미등록 시 사직동 98-8) 가운데 */
    applyInitialManagerMapView(list);
  }
  renderOfficePin();
}

let _officeOverlay = null;
async function renderOfficePin() {
  if (!STATE.map || !window.kakao || !kakao.maps) return;
  if (_officeOverlay) { try { _officeOverlay.setMap(null); } catch (e) {} _officeOverlay = null; }
  const s = STATE.settings || {};
  const officeAddr = (s.office_addr || "").trim();
  const officeName = (s.office_name || "").trim();
  if (!officeAddr || !officeName) return;
  try {
    let lat = null, lng = null;
    const qp = await fetch(`api/quick_parcel?q=${encodeURIComponent(officeAddr)}`).then(r => r.json());
    if (qp && qp.ok && Number.isFinite(Number(qp.lat)) && Number.isFinite(Number(qp.lng))) {
      lat = Number(qp.lat); lng = Number(qp.lng);
    } else {
      const lk = await fetch(`api/lookup?q=${encodeURIComponent(officeAddr)}`).then(r => r.json());
      if (lk && lk.ok && lk.place && lk.place.lat && lk.place.lng) {
        lat = Number(lk.place.lat); lng = Number(lk.place.lng);
      }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const el = document.createElement("div");
    el.style.cssText = "width:30px;height:30px;border-radius:999px;background:#0f172a;border:2px solid #fcd34d;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,.38);pointer-events:auto;user-select:none;cursor:default;";
    el.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fcd34d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h1"/><path d="M9 13h1"/><path d="M9 17h1"/></svg>`;
    let _officeTip = null;
    el.addEventListener("mouseenter", () => {
      if (_officeTip) return;
      const tip = document.createElement("div");
      tip.style.cssText = "background:#0f172a;color:#fcd34d;border:1px solid #fcd34d;border-radius:8px;padding:4px 9px;font-size: var(--fs-head);font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.35);pointer-events:none;";
      tip.textContent = officeName;
      _officeTip = new kakao.maps.CustomOverlay({
        position: new kakao.maps.LatLng(lat, lng),
        content: tip,
        xAnchor: 0.5,
        yAnchor: 2.05,
        zIndex: 25,
      });
      _officeTip.setMap(STATE.map);
    });
    el.addEventListener("mouseleave", () => {
      if (_officeTip) { try { _officeTip.setMap(null); } catch (e) {} _officeTip = null; }
    });
    _officeOverlay = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(lat, lng),
      content: el,
      xAnchor: 0.5,
      yAnchor: 0.5,
      zIndex: 12,
    });
    _officeOverlay.setMap(STATE.map);
  } catch (e) {}
}

/* [2026.12.30.4] .39 — 첫 로드 시 '전체' 버튼 클릭 효과: 상태 필터·검색어 초기화 + 전체 칩 활성 + 목록 전체 표시 */
function applyFirstLoadAllView() {
  STATE.statusFilter = "전체";
  STATE.query = "";
  STATE.activeId = null;
  const qi = document.getElementById("qInput"); if (qi) qi.value = "";
  document.querySelectorAll("#statusChips .chip").forEach(x => x.classList.toggle("active", x.dataset.st === "전체"));
  renderList();
}
async function initKakaoMap() {
  try {
    /* [2026.12.30.4] .39 — ?addr= 로 호출되면 그 주소만 보여 준다(초기 자동 맞춤이 98-8·사무소로 덮어쓰지 않게) */
    STATE._initAddrParam = (new URLSearchParams(location.search).get("addr") || "").trim();
    const cfg = await fetch("api/config").then(r => r.json());
    if (!cfg.kakaoJsKey) {
      document.getElementById("mapFallback").style.display = "flex";
      return;
    }
    const s = document.createElement("script");
    /* [2027.01.02.5] .92 2번 — `libraries=services` 를 더해 외관 로드뷰가 도로명주소를 주출입구 기준점으로 쓴다(Geocoder) */
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(cfg.kakaoJsKey)}&libraries=services&autoload=false`;
    s.onload = () => {
      kakao.maps.load(() => {
        const list = filteredListings();
        const firstValid = STATE._initAddrParam ? null : list.find(x => x.lat != null && x.lng != null);
        const initLat = firstValid ? firstValid.lat : DEFAULT_CENTER.lat;
        const initLng = firstValid ? firstValid.lng : DEFAULT_CENTER.lng;
        STATE.map = new kakao.maps.Map(document.getElementById("kakaoMap"), {
          center: new kakao.maps.LatLng(initLat, initLng),
          level: 1,
        });
        kakao.maps.event.addListener(STATE.map, "click", async mouseEvent => {
          if (Date.now() < _suppressMapClickUntil) return;
          const ll = mouseEvent.latLng;
          if (STATE._roadviewOn) { openRoadviewModal(ll.getLat(), ll.getLng()); return; }
          const seqClick = _mapSearchSeq;
          try {
            const d = await fetch(`api/quick_parcel?lat=${ll.getLat()}&lng=${ll.getLng()}`).then(r => r.json());
            /* [2026.12.31.7] .53 1번 — 그사이 '전체'를 눌렀으면 늦은 응답으로 말풍선·테두리를 다시 그리지 않는다 */
            if (seqClick !== _mapSearchSeq) return;
            if (!d || !d.ok || !d.address) return;
            updateExtMapLinks(d.address, d.lat, d.lng, d.pnu);
            const pos = new kakao.maps.LatLng(d.lat, d.lng);
            drawQuickPolygons(d, pos);
            const matched = sameParcelListings(d.address);
            if (matched.length) {
              STATE.activeId = matched[0].id;
              document.querySelectorAll(".card").forEach(c => c.classList.toggle("active", Number(c.dataset.id) === STATE.activeId));
              const card = document.querySelector(`.card[data-id="${matched[0].id}"]`);
              if (card) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
            } else {
              STATE.activeId = null;
              document.querySelectorAll(".card.active").forEach(c => c.classList.remove("active"));
            }
            openParcelOverlay(d, pos);
          } catch (e) {}
        });
        STATE.infoWindow = new kakao.maps.InfoWindow({ removable: true });
        STATE.kakaoReady = true;
        /* [2026.12.30.8] .43 — 5번: 다크모드면 ROADMAP 베이스 타일에만 CSS 필터 */
        try { syncMgrKakaoDarkTiles(); } catch (e) {}
        renderMapMarkers(list);
        const initAddr = STATE._initAddrParam || "";
        if (initAddr) {
          STATE._didInitialMapCenter = true; /* 초기 3·4단 자동 맞춤이 선택 물건을 덮어쓰지 않게 */
          document.getElementById("mapAddrInput").value = initAddr;
          /* [2026.12.31.5] .51 — 1번: 상하 분할 전환으로 지도는 항상 보인다(탭 전환 불필요) — 지도 높이만 재계산 */
          if (window.innerWidth <= 860) { setTimeout(() => STATE.map.relayout(), 80); }
          setTimeout(() => { if (STATE._initAddrParam) searchMapAddress(initAddr); }, 120);
        }
      });
    };
    s.onerror = () => {
      document.getElementById("mapFallback").style.display = "flex";
    };
    document.head.appendChild(s);
  } catch (e) {
    document.getElementById("mapFallback").style.display = "flex";
  }
}

/* ── 🛣️ 카카오 실시간 로드뷰 (약관상 캡처·저장 없이 위젯으로만 표시) ── */
function clearManagerRoadviewCone() {
  const c = STATE._rvCone;
  if (c && c.overlay) { try { c.overlay.setMap(null); } catch (e) {} }
  STATE._rvCone = null;
}

function ensureManagerRoadviewCone(lat, lng) {
  if (!STATE.map || !window.kakao || !kakao.maps) return;
  clearManagerRoadviewCone();
  try {
    const el = document.createElement("div");
    el.className = "rv-cone";
    el.innerHTML = `<svg viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M36 36 L20 10 A30 30 0 0 1 52 10 Z" fill="rgba(59,130,246,.42)" stroke="#2563eb" stroke-width="2"/><path d="M36 36 L28 12" stroke="rgba(96,165,250,.9)" stroke-width="1.2"/><path d="M36 36 L44 12" stroke="rgba(96,165,250,.9)" stroke-width="1.2"/><circle cx="36" cy="36" r="5.5" fill="#2563eb" stroke="#ffffff" stroke-width="2"/></svg>`;
    const overlay = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(Number(lat), Number(lng)),
      content: el, xAnchor: 0.5, yAnchor: 0.5, zIndex: 6, clickable: false,
    });
    overlay.setMap(STATE.map);
    STATE._rvCone = { overlay, el };
  } catch (e) {}
}

function rotateManagerRoadviewCone(pan) {
  const c = STATE._rvCone;
  if (c && c.el) { try { c.el.style.transform = `rotate(${Number(pan) || 0}deg)`; } catch (e) {} }
}

/* [2027.01.02.2] .89 3번 — 도로→매물 방위각 계산은 modules/exterior_roadview.js(ExteriorRoadview.bearingDeg) 한 곳으로 통합 */

/* [2027.01.02.4] .91 2번 — 매물 위치 미니맵(빨간 핀 + 실시간 시야각 부채꼴)은 modules/exterior_roadview.js
   (ExteriorRoadview.attachMinimap · mount({minimapEl})) 한 곳으로 통합했다.
   매물관리 `매물 상세`와 매물분석 `건물` 탭 맨 위 `외관 로드뷰`가 같은 코드로 미니맵·방향 부채꼴을 표시한다. */
function clearListingMinimap() {
  try { if (STATE._rvMini && typeof STATE._rvMini.destroy === "function") STATE._rvMini.destroy(); } catch (e) {}
  STATE._rvMini = null;
  const mini = document.getElementById("listingRoadviewMini");
  if (mini) { mini.style.display = "none"; mini.innerHTML = ""; }
}

function relayoutManagerRoadview() {
  try { if (STATE._roadview && typeof STATE._roadview.relayout === "function") STATE._roadview.relayout(); } catch (e) {}
  try { if (STATE._rvMini && typeof STATE._rvMini.relayout === "function") STATE._rvMini.relayout(); } catch (e) {}
}

/* [2027.01.02.5] .92 2번 — 매물 상세 외관 로드뷰의 도로명주소(주출입구 기준점).
   매물의 도로명주소가 도로명(로·길 + 번호) 형태일 때만 넘긴다(지번은 필지 중심점 탐색과 같아 생략). */
function listingRoadAddr(it) {
  const list = [it && it.road_address, it && it.address];
  for (const raw of list) {
    const s = String(raw || "").split("·")[0].trim().replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (/(로|길)\s*\d/.test(s)) return s;
  }
  return "";
}

function renderRoadviewInto(box, msgEl, lat, lng, opts) {
  opts = opts || {};
  if (!box) return;
  /* [2027.01.02.2] .89 3번 — 카카오 실시간 로드뷰 단일 컴포넌트(modules/exterior_roadview.js)를 그대로 쓴다.
     [2027.01.02.4] .91 2번 — 미니맵·시야각 부채꼴도 같은 컴포넌트 옵션(minimapEl)으로 넘긴다(공용 헬퍼). */
  if (!window.ExteriorRoadview) {
    if (msgEl) msgEl.textContent = "카카오 지도를 불러온 뒤 로드뷰를 볼 수 있어요.";
    return;
  }
  const res = ExteriorRoadview.mount(box, msgEl, lat, lng, {
    targetLat: opts.targetLat, targetLng: opts.targetLng,
    minimapEl: opts.minimapEl || null,
    minimapLabel: opts.minimapLabel || "매물 핀 · 시야각",
    roadAddr: opts.roadAddr || "",
    roadHint: opts.roadHint || "",
    onViewpoint: (vp) => {
      try { if (vp && vp.pan !== undefined && vp.pan !== null) rotateManagerRoadviewCone(vp.pan); } catch (e) {}
    },
    onPosition: (p) => {
      try { if (p && STATE._rvCone && STATE._rvCone.overlay) STATE._rvCone.overlay.setPosition(p); } catch (e) {}
    }
  });
  STATE._rvMini = (res && res.minimap) ? res.minimap : null;
  if (res && res.ok && res.rv) {
    STATE._roadview = res.rv;
  }
}

function renderListingRoadview(it, locked) {
  const sec = document.getElementById("listingRoadviewSection");
  const box = document.getElementById("listingRoadviewBox");
  const msg = document.getElementById("listingRoadviewMsg");
  if (!sec || !box) return;
  const lat = Number(it && it.lat), lng = Number(it && it.lng);
  if (!it || !it.id || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    sec.style.display = "none";
    box.innerHTML = "";
    clearListingMinimap();
    return;
  }
  sec.style.display = "block";
  box.innerHTML = "";
  clearListingMinimap();
  const miniEl = document.getElementById("listingRoadviewMini");
  // 등록창 로드뷰: 도로(로드뷰 위치) → 매물 좌표 방위각으로 처음부터 매물을 바라보게 자동 회전 + 미니맵(매물 핀·시야각 부채꼴)
  if (msg) msg.textContent = "매물 정면 로드뷰를 불러오는 중…";
  setTimeout(() => renderRoadviewInto(box, msg, lat, lng, { targetLat: lat, targetLng: lng, minimapEl: miniEl, minimapLabel: "매물 핀 · 시야각", roadAddr: listingRoadAddr(it) }), 80);
}

function toggleManagerRoadview(force, silent) {
  if (!STATE.map || !window.kakao) return;
  const next = typeof force === "boolean" ? force : !STATE._roadviewOn;
  try {
    if (next) STATE.map.addOverlayMapTypeId(kakao.maps.MapTypeId.ROADVIEW);
    else STATE.map.removeOverlayMapTypeId(kakao.maps.MapTypeId.ROADVIEW);
  } catch (e) {
    if (!silent) toast("로드뷰 도로선을 표시할 수 없어요");
    return;
  }
  STATE._roadviewOn = next;
  /* [2026.12.30.8] .43 — 5번: 로드뷰 모드 활성 시 지도 타일 다크 필터 자동 해제 */
  try { syncMgrKakaoDarkTiles(); } catch (e) {}
  const btn = document.getElementById("btnManagerRoadview");
  if (btn) {
    btn.classList.toggle("rv-on", next);
    btn.setAttribute("aria-pressed", next ? "true" : "false");
  }
  const mapEl = document.getElementById("kakaoMap");
  if (mapEl) mapEl.classList.toggle("map-rv-cursor", next);
  if (!next) clearManagerRoadviewCone();
  if (!silent) toast(next ? "로드뷰 모드 — 지도에서 위치를 클릭해 주세요" : "로드뷰 모드를 껐습니다");
}

function openRoadviewModal(lat, lng, label) {
  openModal("roadviewModal");
  document.getElementById("roadviewTitle").textContent = "🛣️ 로드뷰" + (label ? ` · ${label}` : "");
  const card = document.getElementById("roadviewModalCard");
  if (card) { card.classList.remove("rv-max"); card.style.width = ""; card.style.height = ""; }
  const mx = document.getElementById("btnRoadviewMax");
  if (mx) mx.textContent = "⤢ 최대화";
  ensureManagerRoadviewCone(lat, lng);
  const box = document.getElementById("roadviewModalBox");
  const msg = document.getElementById("roadviewModalMsg");
  if (box) box.innerHTML = "";
  if (msg) msg.textContent = "가장 가까운 로드뷰를 불러오는 중…";
  setTimeout(() => renderRoadviewInto(box, msg, lat, lng), 80);
}

const _btnRoadviewMax = document.getElementById("btnRoadviewMax");
if (_btnRoadviewMax) {
  _btnRoadviewMax.addEventListener("click", () => {
    const card = document.getElementById("roadviewModalCard");
    if (!card) return;
    // 사용자가 크기조절(resize:both)로 드래그한 인라인 width/height 가 .rv-max CSS를 덮지 않도록 초기화
    card.style.width = "";
    card.style.height = "";
    const on = card.classList.toggle("rv-max");
    _btnRoadviewMax.textContent = on ? "⤡ 원래 크기" : "⤢ 최대화";
    setTimeout(relayoutManagerRoadview, 70);
    setTimeout(relayoutManagerRoadview, 280);
    setTimeout(relayoutManagerRoadview, 460);
  });
}
try {
  const _rvBox = document.getElementById("roadviewModalBox");
  if (_rvBox && typeof ResizeObserver !== "undefined") {
    let _rvT = null;
    new ResizeObserver(() => {
      if (_rvT) clearTimeout(_rvT);
      _rvT = setTimeout(relayoutManagerRoadview, 80);
    }).observe(_rvBox);
  }
} catch (e) {}

/* ── 📄 등기부등본 (PDF 업로드 → 자동 분석 → 확인·설명서 권리관계 반영) ── */
function regWon(v) {
  const n = Math.round(Number(v) || 0);
  if (n <= 0) return "0원";
  const comma = x => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const eok = Math.floor(n / 100000000);
  const man = Math.round((n % 100000000) / 10000);
  const parts = [];
  if (eok) parts.push(`${eok}억`);
  if (man) parts.push(`${comma(man)}만`);
  if (!parts.length) return `${comma(n)}원`;
  return parts.join(" ") + "원";
}

async function copyTextToClipboardMgr(text) {
  const clean = String(text || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  let ok = false;
  try {
    if (clean && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(clean);
      ok = true;
    }
  } catch (e) { ok = false; }
  if (!ok && clean) {
    try {
      const ta = document.createElement("textarea");
      ta.value = clean;
      ta.setAttribute("readonly", "readonly");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      ok = document.execCommand && document.execCommand("copy");
      document.body.removeChild(ta);
    } catch (e) { ok = false; }
  }
  return ok;
}

function buildIrosSearchText(address) {
  const base = String(address || "").trim();
  if (!base) return "";
  // 선택한 호실(전유부)이 있으면 `주소 + 동 + 호실`(호실 번호에 층이 포함)로 검색어를 조립한다.
  // 예: 부산 동래구 사직동 1041 101동 1502호
  let extra = "";
  try {
    const selHo = document.getElementById("fUnitHoSelect");
    const r = (selHo && selHo.value !== "" && _lastExclusiveRooms[Number(selHo.value)]) || null;
    if (r) {
      const dong = String(r.dong || "").trim();
      const ho = String(r.ho || "").trim();
      const fl = String(r.floor || "").trim();
      /* [2026.12.30.8] .43 — 10번: '401호호' 중복 방지 */
      extra = ho ? [dong, unitHoLabel(ho)].filter(Boolean).join(" ") : [dong, fl].filter(Boolean).join(" ");
    } else {
      const ff = document.getElementById("fFloor");
      const txt = ff ? String(ff.value || "").trim() : "";
      if (txt) extra = txt;
    }
  } catch (e) {}
  return extra ? `${base} ${extra}`.trim() : base;
}
async function openIrosFromManager(addr) {
  const search = buildIrosSearchText(addr);
  const ok = await copyTextToClipboardMgr(search);
  toast(ok ? `검색어가 복사됐어요: ${search}` : "인터넷등기소에서 주소를 직접 입력해 주세요");
  try { window.open("https://www.iros.go.kr/", "_blank", "noopener"); }
  catch (e) { window.location.href = "https://www.iros.go.kr/"; }
}

function buildRegistryLegalFields(reg) {
  const owner = reg.owner || {};
  const owners = Array.isArray(reg.owners) ? reg.owners : [];
  const cautions = (reg.cautions || []).filter(c => !c.cancelled);
  const mortgages = (reg.mortgages || []).filter(m => !m.cancelled);
  const others = (reg.other_rights || []).filter(o => !o.cancelled);
  let ownerTxt = owner.name
    ? `소유자 ${owner.name}${owner.changed_at ? ` (소유권 변동일 ${owner.changed_at})` : ""}`
    : "";
  if (owners.length > 1) ownerTxt += `${ownerTxt ? " · " : ""}공유자 ${owners.length}명`;
  if (reg.viewed_at) ownerTxt += `${ownerTxt ? " · " : ""}등기부 열람일 ${reg.viewed_at}`;
  if (reg.property_kind && reg.property_kind !== "확인 안 됨") ownerTxt = `[${reg.property_kind}] ${ownerTxt}`.trim();
  let otherTxt = mortgages.map(m => `${m.rank ? m.rank + "순위 " : ""}근저당권${m.creditor ? `(${m.creditor})` : ""} 채권최고액 ${regWon(m.max_claim)}`).join(" / ");
  if (mortgages.length) otherTxt += ` · 합계 ${regWon(reg.max_claim_total)}`;
  if (others.length) otherTxt += `${otherTxt ? " / " : ""}` + others.map(o => `${o.type || "기타"}${o.rank ? ` ${o.rank}순위` : ""}`).join(" / ");
  if (cautions.length) otherTxt += `${otherTxt ? " / " : ""}` + cautions.map(c => `[주의] ${c.type}${c.rank ? ` ${c.rank}순위` : ""}`).join(", ");
  if (!otherTxt) otherTxt = "소유권 외의 권리사항 없음(등기부등본 기준)";
  const trustHit = cautions.find(c => c.type === "신탁");
  const jointMort = mortgages.filter(m => m.joint);
  const detailLines = [];
  detailLines.push(`■ 소유자: ${owners.length ? owners.map(o => `${o.name}${o.share ? ` (지분 ${o.share})` : ""}`).join(", ") : "확인 안 됨"}`);
  if (mortgages.length) detailLines.push(...mortgages.map(m => `■ 근저당권 ${m.rank ? m.rank + "순위 " : ""}: ${m.creditor || "채권자 미상"} · 채권최고액 ${regWon(m.max_claim)}${m.date ? ` · ${m.date}` : ""}`));
  if (cautions.length) detailLines.push(...cautions.map(c => `■ 주의 권리(${c.type}) ${c.rank ? c.rank + "순위 " : ""}: ${c.date || ""}`));
  if (others.length) detailLines.push(...others.map(o => `■ ${o.type} ${o.rank ? o.rank + "순위 " : ""}: ${o.detail || ""}`));
  if (reg.viewed_at) detailLines.push(`■ 열람일시: ${reg.viewed_at}`);
  const outFields = {
    owner_rights: ownerTxt,
    other_rights: otherTxt,
    trust: trustHit ? `신탁등기 있음 — ${trustHit.detail || "수탁자 확인"}` : "해당 없음(등기부등본 기준)",
    joint_mort: jointMort.length ? `${jointMort.map(m => regWon(m.max_claim)).join(", ")} (공동담보)` : "해당 없음(등기부등본 기준)",
    reg_detail: detailLines.join("\n"),
  };
  // [2026.12.27.2] 갑구 부기등기에서 민간임대주택·임대사업자 기재가 확인될 때만 등록으로 반영(없을 때 '아님' 단정 금지).
  const pr = reg.private_rental || null;
  if (pr && pr.detected) {
    outFields.priv_rental = "등록 — 민간임대주택(갑구 부기등기)";
    outFields.priv_rental_detail = "등기부 갑구 부기등기에서 민간임대주택·임대사업자 기재 확인 · 임대의무기간·임대개시일은 원본 대조 필요";
  }
  return outFields;
}

/* ── [2026.12.29.6] 매물관리 상세 — 등기부 토지·건물 2슬롯(서버 registry_slots + 브라우저 localStorage 공유) ── */
function mgrRegSlotOf(reg) {
  const k = String((reg && reg.property_kind) || "");
  return (k.indexOf("토지") >= 0 && k.indexOf("건물") < 0) ? "land" : "building";
}
function mgrLocalRegKeyForPnu(pnu) { return "bibi_map_registry_v1:" + String(pnu || "").trim(); }
function mgrLocalRegKeysOf(it) {
  const ex = parseExtra(it || {});
  const pnu = String(ex.pnu || (it && it.pnu) || "").trim();
  const jb = String((it && it.address) || "").trim();
  const keys = [];
  if (pnu) keys.push(mgrLocalRegKeyForPnu(pnu));
  if (jb) keys.push(mgrLocalRegKeyForPnu(jb));
  return keys;
}
function _mgrParseSlotObj(raw) {
  try {
    const o = JSON.parse(raw || "null");
    if (!o) return null;
    if (o.land || o.building) return { land: o.land || null, building: o.building || null };
    if (o.summary && typeof o.summary === "object") {
      const s = o.summary;
      return mgrRegSlotOf(s) === "land" ? { land: s, building: null } : { land: null, building: s };
    }
  } catch (e) {}
  return null;
}
function mgrLocalRegistrySlots(it) {
  const out = { land: null, building: null };
  try {
    mgrLocalRegKeysOf(it).forEach(k => {
      const sl = _mgrParseSlotObj(localStorage.getItem(k));
      if (!sl) return;
      if (!out.land && sl.land) out.land = sl.land;
      if (!out.building && sl.building) out.building = sl.building;
    });
  } catch (e) {}
  return out;
}
function mgrServerRegistrySlots(ex) {
  const s = ex && ex.registry_slots && typeof ex.registry_slots === "object" ? ex.registry_slots : null;
  if (s && (s.land || s.building)) return { land: s.land || null, building: s.building || null };
  const r = ex && ex.registry && typeof ex.registry === "object" ? ex.registry : null;
  if (!r) return { land: null, building: null };
  return mgrRegSlotOf(r) === "land" ? { land: r, building: null } : { land: null, building: r };
}
function mergeRegistrySlotsMgr(slots) {
  const s = slots || {};
  const land = s.land, bld = s.building;
  if (!land && !bld) return null;
  if (!land) return bld;
  if (!bld) return land;
  const out = Object.assign({}, bld);
  out.owners = (bld.owners && bld.owners.length) ? bld.owners : (land.owners || []);
  out.owner = (bld.owner && bld.owner.name) ? bld.owner : (land.owner || {});
  out.cautions = [].concat(bld.cautions || [], land.cautions || []);
  out.mortgages = [].concat(bld.mortgages || [], land.mortgages || []);
  out.other_rights = [].concat(bld.other_rights || [], land.other_rights || []);
  out.max_claim_total = (Number(bld.max_claim_total) || 0) + (Number(land.max_claim_total) || 0);
  out.warnings = [].concat(bld.warnings || [], land.warnings || []);
  out.property_kind = "건물·토지";
  out.parsed = !!(bld.parsed || land.parsed);
  out.viewed_at = bld.viewed_at || land.viewed_at || "";
  return out;
}
function mgrMergedRegistry(it, ex) {
  const srv = mgrServerRegistrySlots(ex || parseExtra(it || {}));
  const loc = mgrLocalRegistrySlots(it);
  const slots = { land: srv.land || loc.land || null, building: srv.building || loc.building || null };
  if (!slots.land && !slots.building) return null;
  if (!slots.land || !slots.building) return slots.land || slots.building;
  return mergeRegistrySlotsMgr(slots);
}
function mgrMirrorRegistrySlot(it, reg) {
  if (!reg || typeof reg !== "object") return;
  const slot = mgrRegSlotOf(reg);
  try {
    mgrLocalRegKeysOf(it).forEach(key => {
      try {
        const cur = JSON.parse(localStorage.getItem(key) || "null") || {};
        const slots = { land: cur.land || null, building: cur.building || null };
        if (!slots.land && !slots.building && cur.summary && typeof cur.summary === "object") {
          const s = cur.summary;
          if (mgrRegSlotOf(s) === "land") slots.land = s; else slots.building = s;
        }
        slots[slot] = reg;
        localStorage.setItem(key, JSON.stringify({ ts: Date.now(), land: slots.land, building: slots.building, summary: slots.building || slots.land }));
      } catch (e) {}
    });
  } catch (e) {}
}
function mgrClearLocalRegistry(it) {
  try { mgrLocalRegKeysOf(it).forEach(k => { try { localStorage.removeItem(k); } catch (e) {} }); } catch (e) {}
}
function clearMapRegistryLocalStorageMgr() {
  /* [2026.12.29.6] 로그아웃 시 bibi_map_registry_* 전체 삭제 */
  try {
    const dels = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf("bibi_map_registry_") === 0) dels.push(k);
    }
    dels.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
}

function renderRegistrySection(it, locked) {
  const sec = document.getElementById("listingRegistrySection");
  const host = document.getElementById("mgrRegHost");
  if (!sec || !host || typeof RegistryUI === "undefined") return;
  if (!it || !it.id) { sec.style.display = "none"; host.innerHTML = ""; return; }
  sec.style.display = "block";
  const ex = parseExtra(it);
  const srvSlots = mgrServerRegistrySlots(ex);
  const locSlots = mgrLocalRegistrySlots(it);
  const slots = { land: srvSlots.land || locSlots.land || null, building: srvSlots.building || locSlots.building || null };
  const hasAny = !!(slots.land || slots.building);
  const hasServer = !!(srvSlots.land || srvSlots.building);
  const actionsHtml = (hasAny && !locked) ? `
      <button type="button" class="btn btn-sm btn-primary" id="btnRegistryApplyLegal">📄 확인·설명서에 반영</button>
      ${hasServer ? `<button type="button" class="btn btn-sm btn-ico" id="btnRegistryDelete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/></svg>등기부 삭제</button>` : ""}` : "";
  const SVR_NOTE = "서버 저장됨 (Supabase) · 매물을 다시 열어도 유지";
  const LOC_NOTE = "이 브라우저 임시 저장 · 서버 미저장 (매물분석에서 올린 등기부 공유)";
  const slotOpts = {};
  ["land", "building"].forEach(k => {
    if (!slots[k]) return;
    const isSrv = !!(srvSlots[k] && (!locSlots[k] || srvSlots[k] === locSlots[k]));
    const o = { storageNote: isSrv ? SVR_NOTE : LOC_NOTE };
    if (isSrv) {
      o.fileUrl = (srvSlots[k] && srvSlots[k].file_url) || "";
      o.fileName = (srvSlots[k] && srvSlots[k].file_name) || "";
    }
    slotOpts[k] = o;
  });
  const resultHtml = hasAny
    ? RegistryUI.slotsHtml(slots, { slotOpts, actionsHtml })
    : `<div class="regui-card"><div class="regui-empty">올려 둔 등기부등본이 없습니다.<br>인터넷등기소에서 받은 PDF를 올리면 소유자·근저당·주의 권리를 자동으로 정리해 드려요.</div></div>`;
  host.innerHTML = RegistryUI.boxHtml("mgrReg", {
    label: "📄 등기부등본",
    sub: "인터넷등기소 열람 · PDF 자동 분석\n· 토지·건물 최대 2개 · 서버 저장(Supabase)",
    uploadLabel: hasAny ? "다른 등기부 PDF 올리기" : "등기부 PDF 올리기",
    openLabel: "등기부 열람 ↗",
    dropText: locked ? "계약진행·거래완료 매물은 등기부를 바꿀 수 없어요." : "등기부 PDF(토지·건물)를 여기로 끌어다 놓아도 돼요\n· 한 번에 최대 2개 · 10MB 이하 · 올리면 순서대로 자동 분석",
    resultHtml,
  });
  const boxEl = host.querySelector(".regui-box");
  RegistryUI.bind(boxEl, {
    prefix: "mgrReg",
    onFiles: fs => uploadRegistryPdfFiles(fs, it),
    onFile: f => uploadRegistryPdfFiles([f], it),
    onNotice: msg => toast(msg),
    onOpen: () => openIrosFromManager(it.address || ""),
  });
  if (locked) RegistryUI.setBusy("mgrReg", true);
  const applyBtn = host.querySelector("#btnRegistryApplyLegal");
  if (applyBtn) applyBtn.addEventListener("click", () => applyRegistryToLegal(it));
  const delBtn = host.querySelector("#btnRegistryDelete");
  if (delBtn) delBtn.addEventListener("click", async () => {
    if (!(await bibiConfirm("이 매물의 등기부등본 분석·원본 PDF를 삭제할까요?", { title: "등기부등본 삭제", danger: true, okText: "삭제" }))) return;
    const r = await fetch(`api/manager/listings/${it.id}/registry-pdf`, { method: "DELETE" }).then(x => x.json()).catch(() => ({ ok: false }));
    if (!r.ok) { toast(r.error || "삭제 실패"); return; }
    mgrClearLocalRegistry(it);
    await loadData();
    const refreshed = STATE.listings.find(x => x.id === it.id);
    if (refreshed) renderRegistrySection(refreshed, isLegalLocked(refreshed));
    toast("등기부등본을 삭제했어요.");
  });
}

async function applyRegistryToLegal(it) {
  if (!it || !it.id) return;
  const ex = parseExtra(it);
  const reg = mgrMergedRegistry(it, ex);
  if (!reg) { toast("먼저 등기부 PDF를 올려 주세요."); return; }
  const fields = buildRegistryLegalFields(reg);
  if (!ex.legal || typeof ex.legal !== "object") ex.legal = {};
  ["disc_1", "disc_2", "disc_3", "disc_4"].forEach(tab => {
    if (!ex.legal[tab] || typeof ex.legal[tab] !== "object") ex.legal[tab] = {};
    Object.keys(fields).forEach(k => {
      if (k === "reg_detail" && tab !== "disc_4") return;
      if (fields[k]) ex.legal[tab][k] = fields[k];
    });
  });
  const res = await fetch(`api/manager/listings/${it.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ extra_json: ex }),
  }).then(r => r.json()).catch(() => ({ ok: false }));
  if (!res.ok) { toast(res.error || "반영 실패"); return; }
  await loadData();
  toast("확인·설명서 권리관계에 반영했어요! 📄 서식을 열어 확인해 보세요.");
}

/* [2026.12.29.6] 등기부 PDF 여러 개(최대 2개) → 순서대로 서버 업로드·분석(1/2 → 2/2). 서버가 토지/건물 슬롯에 저장 */
async function uploadRegistryPdfFiles(files, itArg) {
  const lid = Number(document.getElementById("fId").value || 0);
  const arr = (Array.isArray(files) ? files : [files]).filter(Boolean);
  if (!arr.length) return;
  if (!Number.isFinite(lid) || lid <= 0) { toast("매물을 먼저 저장한 뒤 등기부 PDF를 올려 주세요."); return; }
  if (typeof RegistryUI === "undefined") return;
  const results = await RegistryUI.analyzeQueue(arr, {
    prefix: "mgrReg",
    analyzeOne: async (f, idx, total) => {
      const ql = total > 1 ? `${idx + 1}/${total}` : "";
      const out = await RegistryUI.upload(f, {
        prefix: "mgrReg", queueLabel: ql,
        uploadUrl: `api/manager/listings/${lid}/registry-pdf?async=1`,
        statusUrl: jobId => `api/manager/listings/${lid}/registry-pdf/status/${jobId}`,
      });
      if (!out || !out.ok) {
        const em = (out && out.error) || "등기부 업로드 실패";
        RegistryUI.setHint("mgrReg", "❌ " + em, "#dc2626");
        toast(em);
        return { ok: false, error: em };
      }
      return { ok: true, registry: out.registry || {}, slot: out.slot || "" };
    }
  });
  RegistryUI.setBusy("mgrReg", false);
  RegistryUI.setProgress("mgrReg", null);
  const oks = results.filter(r => r && r.ok);
  await loadData();
  const it = STATE.listings.find(x => x.id === lid) || itArg || null;
  /* 이 브라우저의 매물분석(/map) 탭과 즉시 공유되도록 localStorage 슬롯에도 반영 */
  if (it) oks.forEach(r => mgrMirrorRegistrySlot(it, r.registry));
  if (it) renderRegistrySection(it, isLegalLocked(it));
  if (!oks.length) return;
  const lastReg = oks[oks.length - 1].registry || {};
  const slotLbl = (oks.length === 2) ? "토지·건물 2칸" : ((oks[oks.length - 1].slot === "land") ? "토지" : "건물");
  RegistryUI.setHint("mgrReg",
    lastReg.parsed ? `✅ 등기부 분석 완료 — ${slotLbl} 서버(Supabase)에 저장했어요.` : ((lastReg.warnings && lastReg.warnings[0]) || "등기부 PDF를 저장했어요."),
    lastReg.parsed ? "var(--green, #10b981)" : "var(--amber, #f59e0b)");
  toast(oks.length > 1 ? "등기부 2건을 분석해 토지·건물 칸에 저장했어요!" : (lastReg.parsed ? "등기부등본을 분석했어요!" : ((lastReg.warnings && lastReg.warnings[0]) || "등기부 PDF를 저장했어요.")));
}
/* 기존 단일 호출 호환 */
async function uploadRegistryPdfFile(f) { return uploadRegistryPdfFiles([f]); }

/* placeholder 포커스 즉시 100% 숨김 (input·textarea 공통) — blur 시 복원, i18n 번역과도 충돌 없음 */
(function initMgrPlaceholderHide() {
  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
    if (el.dataset && el.dataset.phActive === "1") return;
    const cur = el.getAttribute("placeholder");
    if (cur == null) return;
    try {
      el.dataset.phSaved = cur;
      el.dataset.phActive = "1";
    } catch (_) {}
    el.setAttribute("placeholder", "");
    try { el.placeholder = ""; } catch (_) {}
  });
  document.addEventListener("focusout", (e) => {
    const el = e.target;
    if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
    if (!el.dataset || el.dataset.phActive !== "1") return;
    const saved = el.dataset.phSaved || "";
    delete el.dataset.phActive;
    el.dataset.phSaved = "";
    el.setAttribute("placeholder", saved);
    try { el.placeholder = saved; } catch (_) {}
  });
})();

(function bindManagerRoadviewBtn() {
  const btn = document.getElementById("btnManagerRoadview");
  if (btn) btn.addEventListener("click", () => toggleManagerRoadview());
})();

function renderUserHeader() {
  const badge = document.getElementById("userBadge");
  const adminBtn = document.getElementById("btnAdmin");
  const logoutBtn = document.getElementById("btnLogout");
  if (!STATE.user) {
    badge.style.display = "none";
    adminBtn.style.display = "none";
    if (logoutBtn) logoutBtn.style.display = "none";
    return;
  }
  const offNm = ((STATE.settings && STATE.settings.office_name) || "").trim();
  const usrNm = (STATE.user.name || STATE.user.email || "").trim();
  const initial = (usrNm || "?").slice(0, 1).toUpperCase();
  const av = STATE.user.profile_img
    ? `<img src="${esc(STATE.user.profile_img)}" alt="">`
    : `<span class="user-av-init">${esc(initial)}</span>`;
  const badgeText = offNm ? `${offNm} · ${usrNm}` : usrNm;
  badge.innerHTML = `${av} <span class="user-badge-text">${esc(badgeText)}</span>`;
  badge.title = badgeText;
  badge.style.display = "inline-flex";
  adminBtn.style.display = STATE.user.role === "admin" ? "inline-flex" : "none";
  if (logoutBtn) logoutBtn.style.display = "none";
}

function showAuthError(msg) {
  const el = document.getElementById("authErr");
  if (!msg) { el.classList.remove("show"); el.textContent = ""; return; }
  el.textContent = msg;
  el.classList.add("show");
}

const OAUTH_BRAND_SVG = {
  kakao: '<span class="oauth-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#191919" d="M12 3C6.48 3 2 6.58 2 11c0 2.86 1.88 5.36 4.71 6.79-.21.77-.76 2.8-.87 3.23-.14.54.2.53.42.39.17-.11 2.75-1.87 3.86-2.63.61.09 1.24.13 1.88.13 5.52 0 10-3.58 10-8s-4.48-8-10-8z"/></svg></span>',
  naver: '<span class="oauth-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#fff" d="M16.273 12.845 7.376 6H4v12h3.727v-6.845L16.624 18H20V6h-3.727z"/></svg></span>',
  google: '<span class="oauth-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.1-6.7-4.93H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.32a7.2 7.2 0 0 1 0-4.64V6.58H1.3a12 12 0 0 0 0 10.84l4-3.1z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.58l4 3.1C6.24 6.85 8.88 4.75 12 4.75z"/></svg></span>'
};

function renderProviders() {
  const map = { kakao: ["oauthKakao", "카카오"], naver: ["oauthNaver", "네이버"], google: ["oauthGoogle", "구글"] };
  Object.entries(map).forEach(([k, [id, label]]) => {
    const el = document.getElementById(id);
    if (!el) return;
    const on = Boolean(STATE.providers[k] && STATE.providers[k].enabled);
    el.classList.toggle("btn-social-off", !on);
    el.innerHTML = `${OAUTH_BRAND_SVG[k] || ""}<span>${on ? `${label}로 계속하기` : `${label} 로그인 (연동 준비 중)`}</span>`;
  });
}

function syncEmailVerifyUI() {
  const on = STATE.authMode === "register" && Boolean(STATE.emailVerifyEnabled);
  const sendBtn = document.getElementById("btnSendEmailCode");
  const row = document.getElementById("emailVerifyRow");
  const msg = document.getElementById("emailVerifyMsg");
  if (sendBtn) sendBtn.style.display = on ? "inline-flex" : "none";
  if (!on) {
    if (row) row.style.display = "none";
    if (msg) { msg.className = "pw-msg"; msg.textContent = ""; }
  }
}

function setAuthMode(mode) {
  STATE.authMode = mode;
  document.getElementById("tabLogin").classList.toggle("active", mode === "login");
  document.getElementById("tabRegister").classList.toggle("active", mode === "register");
  document.getElementById("fRegNameWrap").style.display = mode === "register" ? "flex" : "none";
  document.getElementById("fRegOfficeWrap").style.display = mode === "register" ? "flex" : "none";
  document.getElementById("fRegPassConfirmWrap").style.display = mode === "register" ? "flex" : "none";
  document.getElementById("aPassConfirm").required = mode === "register";
  if (mode === "login") document.getElementById("aPassConfirm").value = "";
  document.getElementById("btnAuthSubmit").textContent = mode === "register" ? "회원가입" : "로그인";
  syncEmailVerifyUI();
  showAuthError("");
}

async function maybeAutoOpenSettings() {
  try { if (sessionStorage.getItem("bibi_settings_autoshown_v1")) return; } catch (e) {}
  const s = STATE.settings || {};
  const missing = !String(s.office_name || "").trim() || !String(s.reg_no || "").trim();
  if (!missing) return;
  try { sessionStorage.setItem("bibi_settings_autoshown_v1", "1"); } catch (e) {}
  showToastSafe("사무소명·등록번호 등 사무소 정보를 먼저 입력해 주세요.");
  openSettingsModal();
}

function showToastSafe(msg) {
  try { if (typeof toast === "function") toast(msg); } catch (e) {}
}

async function checkAuthAndLoad() {
  try {
    const pRes = await fetch("api/auth/providers").then(r => r.json());
    if (pRes.ok) {
      STATE.providers = pRes.providers || {};
      STATE.emailVerifyEnabled = Boolean(pRes.email_verify_enabled);
      syncEmailVerifyUI();
    }
  } catch (e) {}
  renderProviders();

  const urlParams = new URLSearchParams(location.search);
  const authErr = urlParams.get("auth_error");
  if (authErr) showAuthError(authErr);

  const me = await fetch("api/auth/me").then(r => r.json());
  const overlay = document.getElementById("authOverlay");
  const pendingBox = document.getElementById("pendingBox");
  const formWrap = document.getElementById("authFormWrap");

  if (!me.logged_in || !me.user) {
    STATE.user = null;
    renderUserHeader();
    formWrap.style.display = "block";
    pendingBox.style.display = "none";
    overlay.classList.add("open");
    return;
  }
  STATE.user = me.user;
  renderUserHeader();
  if (me.user.status !== "active") {
    formWrap.style.display = "none";
    pendingBox.style.display = "block";
    overlay.classList.add("open");
    return;
  }
  overlay.classList.remove("open");
  await loadData();
  /* [2026.12.30.4] .39 — 첫 로드 시 '전체' 버튼 클릭 효과(전체 매물 한 번에 보기) */
  try { applyFirstLoadAllView(); } catch (e) {}
  initKakaoMap();
  /* [2026.12.28.1] 매물분석(/map) 잠금 → 로그인 후 ?next=/map 으로 복귀 */
  let _next = "";
  try { _next = new URLSearchParams(location.search).get("next") || ""; } catch (e) {}
  if (/^\/map(\?|$)/.test(_next)) { location.replace(_next); return; }
  if (maybeOpenAddFromQuery()) return;
  maybeAutoOpenSettings();
}

async function submitAuthForm(e) {
  e.preventDefault();
  showAuthError("");
  const endpoint = STATE.authMode === "register" ? "api/auth/register" : "api/auth/login";
  const body = {
    email: document.getElementById("aEmail").value.trim(),
    password: document.getElementById("aPass").value,
  };
  if (STATE.authMode === "register") {
    const emailRe = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRe.test(body.email) || body.email.includes("..")) {
      showAuthError("올바른 이메일 주소를 입력해 주세요. (예: name@example.com)");
      return;
    }
    if (STATE.emailVerifyEnabled) {
      if (!STATE.verifiedEmailToken || STATE.verifiedEmailAddr !== body.email.toLowerCase()) {
        showAuthError("이메일 인증번호 확인을 먼저 완료해 주세요.");
        return;
      }
      body.email_verify_token = STATE.verifiedEmailToken;
    }
    if (!body.password || body.password.length < 6) {
      showAuthError("비밀번호는 6자 이상 입력해 주세요.");
      return;
    }
    const pwConfirm = document.getElementById("aPassConfirm").value;
    if (body.password !== pwConfirm) {
      showAuthError("비밀번호와 비밀번호 확인이 일치하지 않습니다.");
      document.getElementById("aPassConfirm").focus();
      return;
    }
    body.name = document.getElementById("aName").value.trim();
    body.office_name = document.getElementById("aOffice").value.trim();
  }
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(r => r.json());
  if (!res.ok) {
    showAuthError(res.error || "인증에 실패했습니다.");
    return;
  }
  toast(STATE.authMode === "register" ? "가입이 완료됐어요!" : "로그인됐어요!");
  await checkAuthAndLoad();
}

async function logoutUser() {
  document.querySelectorAll(".modal-bg.show, .modal-bg.open").forEach(m => {
    m.classList.remove("show", "open");
    // 인라인 display:none 을 남기면 재로그인 뒤 모달이 영영 안 열리므로 반드시 초기화한다.
    m.style.display = "";
  });
  try { sessionStorage.removeItem("bibi_settings_autoshown_v1"); } catch (e) {}
  try { clearMapRegistryLocalStorageMgr(); } catch (e) {}
  try { if (typeof _authBC !== "undefined" && _authBC) _authBC.postMessage({ type: "logout" }); } catch (e) {}
  await fetch("api/auth/logout", { method: "POST" });
  STATE.user = null;
  STATE.listings = [];
  renderList();
  renderUserHeader();
  checkAuthAndLoad();
}

function renderProfileImages() {
  const u = STATE.user || {};
  [["profile","prevProfile","delProfile"], ["card","prevCard","delCard"], ["office","prevOffice","delOffice"]].forEach(([k, pid, did]) => {
    const val = u[k + "_img"] || "";
    const pv = document.getElementById(pid);
    const db = document.getElementById(did);
    if (pv) pv.innerHTML = val ? `<img src="${esc(val)}" alt="${k}">` : `<span class="field-hint">미등록</span>`;
    if (db) db.style.display = val ? "inline-flex" : "none";
  });
}

async function uploadProfileImage(kind, file) {
  const fd = new FormData();
  fd.append("kind", kind);
  fd.append("file", file);
  const res = await fetch("api/manager/profile/image", { method: "POST", body: fd }).then(r => r.json());
  if (!res.ok) { toast(res.error || "이미지 업로드 실패"); return; }
  STATE.user = res.user;
  renderProfileImages();
  renderUserHeader();
  toast("이미지를 저장했어요!");
}

async function deleteProfileImage(kind) {
  const res = await fetch(`api/manager/profile/image/${kind}`, { method: "DELETE" }).then(r => r.json());
  if (!res.ok) { toast(res.error || "삭제 실패"); return; }
  STATE.user = res.user;
  renderProfileImages();
  renderUserHeader();
  toast("이미지를 삭제했어요!");
}

async function loadData() {
  const resp = await fetch("api/manager/listings");
  const res = await resp.json();
  if (resp.status === 401 || resp.status === 403) {
    checkAuthAndLoad();
    return;
  }
  if (!res.ok) {
    toast("매물 목록을 불러오지 못했습니다.");
    return;
  }
  STATE.listings = res.listings || [];
  if (res.settings) STATE.settings = res.settings;
  if (res.user) { STATE.user = res.user; renderUserHeader(); }
  renderList();
}

function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  // 이전 logoutUser() 등에서 남은 인라인 display:none 을 안전하게 초기화
  if (el.style) el.style.display = "";
  el.classList.add("open");
  if (DIRTY_GUARD_MODALS[id]) clearModalDirty(id);
}

/* ── 미저장 변경 감지 (매물 등록·상세 / 법정서식 / 설정) ──
   내용을 고치고 저장하지 않은 채 닫기·×·ESC·바깥 클릭하면 bibiConfirm으로 확인한다. */
const DIRTY_GUARD_MODALS = { formModal: true, legalModal: true, settingsModal: true };
const _modalDirty = { formModal: false, legalModal: false, settingsModal: false };
function markModalDirty(id) {
  if (DIRTY_GUARD_MODALS[id]) _modalDirty[id] = true;
}
function clearModalDirty(id) { _modalDirty[id] = false; }
function isModalDirty(id) { return !!_modalDirty[id]; }
function _markDirtyFromEvent(e) {
  const t = e && e.target;
  const m = t && t.closest ? t.closest(".modal-bg.open") : null;
  if (m && DIRTY_GUARD_MODALS[m.id]) markModalDirty(m.id);
}
document.addEventListener("input", _markDirtyFromEvent, true);
document.addEventListener("change", _markDirtyFromEvent, true);
async function requestCloseModal(id) {
  if (DIRTY_GUARD_MODALS[id] && isModalDirty(id)) {
    let ok = false;
    try {
      ok = await bibiConfirm("수정한 내용이 저장되지 않았어요. 그래도 닫을까요?", {
        title: "저장하지 않고 닫을까요?", okText: "닫기", cancelText: "계속 편집", danger: true
      });
    } catch (e) { ok = false; }
    if (!ok) return;
    clearModalDirty(id);
  }
  closeModal(id);
}
function closeModal(id) {
  if (id === "roadviewModal") {
    // 로드뷰 창을 닿아도 로드뷰 모드는 그대로 유지 — 연속으로 다른 지점을 클릭할 수 있다.
    // (모드는 로드뷰 버튼을 다시 누르거나 ESC 로 해제)
    clearManagerRoadviewCone();
    const card = document.getElementById("roadviewModalCard");
    if (card) { card.classList.remove("rv-max"); card.style.width = ""; card.style.height = ""; }
    const mx = document.getElementById("btnRoadviewMax");
    if (mx) mx.textContent = "⤢ 최대화";
  }
  if (id === "legalModal") {
    const card = document.getElementById("legalModalCard");
    if (card) { card.classList.remove("legal-max"); card.style.width = ""; card.style.height = ""; card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = ""; }
    const mx = document.getElementById("btnLegalMax");
    if (mx) mx.textContent = "⤢ 최대화";
    closeLegalDatePopup();
  }
  if (id === "reportModal") {
    const rcard = document.getElementById("reportModalCard");
    if (rcard) { rcard.classList.remove("report-max"); rcard.style.width = ""; rcard.style.height = ""; rcard.style.transform = ""; rcard.dataset.dragX = ""; rcard.dataset.dragY = ""; }
    const rmx = document.getElementById("btnReportMax");
    if (rmx) rmx.textContent = "⤢ 최대화";
    const rbody = document.getElementById("reportBody");
    if (rbody) rbody.innerHTML = "";
    /* [2026.12.28.1] 리포트 상태는 공통 모듈(report_ui.js) ReportUI 가 관리한다 */
  }
  if (id === "postcodeModal") {
    _postcodeTarget = null;
    try { if (window.AddressSearch) AddressSearch.close(); } catch (e) {}
    const pe = document.getElementById("postcodeEmbed");
    if (pe) pe.innerHTML = "";
  }
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("open");
}

function sqmToInputVal(sqm) {
  const n = Number(sqm || 0);
  if (!(n > 0)) return "";
  return STATE.areaUnit !== "sqm" ? Number((n / 3.305785).toFixed(2)) : n;
}
function inputValToSqm(val) {
  const n = Number(val || 0);
  if (!(n > 0)) return "";
  return STATE.areaUnit !== "sqm" ? Number((n * 3.305785).toFixed(2)) : n;
}
function updateAreaHints() {
  const isPy = STATE.areaUnit !== "sqm";
  const lblMap = [["lblAreaLand","대지면적"],["lblAreaSup","공급 / 연면적"],["lblAreaEx","전용면적"]];
  lblMap.forEach(([id, base]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = `${base} (${isPy ? "평" : "㎡"})`;
  });
  [["fAreaEx","hintAreaEx"],["fAreaSup","hintAreaSup"],["fAreaLand","hintAreaLand"]].forEach(([fid, hid]) => {
    const el = document.getElementById(fid);
    const he = document.getElementById(hid);
    if (!el || !he) return;
    const v = Number(el.value || 0);
    if (!(v > 0)) { he.textContent = ""; return; }
    /* [2026.12.31.6] .52 9번 — 면적 힌트 천 단위 쉼표 누락 수정
       [2027.01.02.8] .95 5번 — 평·㎡ 병기(`74.1평 · 약 244.9㎡`) 제거, 지금 설정된 단위 하나만 표시(`74.1평` 또는 `244.9㎡`). */
    const fmtAreaNum = (x) => Number(Number(x).toFixed(1)).toLocaleString("ko-KR", { maximumFractionDigits: 1 });
    he.textContent = isPy ? `${fmtAreaNum(v)}평` : `${fmtAreaNum(v)}㎡`;
  });
  /* [2026.12.30.8] .43 — 8번: 전용면적 입력칸 예시도 현재 단위에 맞춰 바꾼다(평 예: 25.6 / ㎡ 예: 84.5) */
  const exEl = document.getElementById("fAreaEx");
  if (exEl) exEl.placeholder = isPy ? "예: 25.6" : "예: 84.5";
}

/* [2026.12.28.6] 매물 등록/수정 창 — 부동산 유형별 입력 항목 실시간 전환.
   · 새 등록(openAddModal) · 수정(openEditModal) · 주소 조회 후 유형 자동 변경 · 유형 드롭다운 직접 변경 모두 이 함수 하나로 동기화한다.
   · 숨김은 display:none 만 적용하고 입력값은 그대로 둔다(유형을 잠깐 바꿔도 입력값 보존). */
function formTypeProfile(prop) {
  const t = String(prop === undefined || prop === null ? "" : prop).trim();
  const isLand = t === "토지";
  const isAptLike = ["아파트", "오피스텔", "연립/다세대"].indexOf(t) >= 0;
  const isDetached = t === "단독/다가구";
  const isHousing = isAptLike || isDetached;
  const isCommercial = ["상가", "공장/창고", "사무실"].indexOf(t) >= 0;
  const isEtc = !isLand && !isHousing && !isCommercial; /* 기타·미확인(구버전 저장값 등) → 안전한 공통 항목 */
  return { t: t, isLand: isLand, isAptLike: isAptLike, isDetached: isDetached, isHousing: isHousing, isCommercial: isCommercial, isEtc: isEtc };
}
function setFieldShown(id, show) {
  const el = document.getElementById(id);
  if (el) el.style.display = show ? "" : "none";
}
function syncFormFieldsByType() {
  const deal = document.getElementById("fDealType").value;
  const prop = document.getElementById("fPropType").value;
  const tp = formTypeProfile(prop);
  const isSale = deal === "매매";
  const hasFloorRows = _lastLookupFloorRows.length > 0;
  const rentWrap = document.getElementById("rentFieldWrap");
  const mgmtWrap = document.getElementById("mgmtDetailWrap");
  const secTitle = document.getElementById("unitSectionTitle");
  const secSub = document.getElementById("unitSectionSub");
  const priceLbl = document.getElementById("priceLabel");

  /* ① 공적 자료 — 토지는 건물 전용 항목(공급/연면적 · 사용승인일 · 총층수) 숨김 */
  setFieldShown("areaLandField", true);
  setFieldShown("areaSupField", !tp.isLand);
  setFieldShown("approvalField", !tp.isLand);
  setFieldShown("totalFloorField", !tp.isLand);
  /* ② 거래 조건 · 상세 정보 — 토지: 전용면적 · 관리비 · 위반/미등기 · 주차 · 방향 숨김 / 방·욕실은 주거유형만 */
  setFieldShown("areaExField", !tp.isLand);
  setFieldShown("mgmtField", !tp.isLand);
  setFieldShown("moveInField", true);
  setFieldShown("violationField", !tp.isLand);
  setFieldShown("parkingField", !tp.isLand);
  setFieldShown("directionField", !tp.isLand);
  setFieldShown("roomsField", tp.isHousing);
  setFieldShown("unitRegistryOpenWrap", true);

  /* ③ 층·호실 선택(건축물대장 전유부) — 아파트·오피스텔·연립/다세대 + 상가·공장/창고(구분건물 호실), 단독·토지·기타는 숨김 */
  const hoWrap = document.getElementById("unitHoSelectWrap");
  const allowUnitHo = (tp.isAptLike || tp.isCommercial) && _lastExclusiveRooms.length > 0;
  if (hoWrap) hoWrap.style.display = allowUnitHo ? "" : "none";
  /* ④ 동일 지번 복수 임대 층·호실 선택 / 수기 해당 층·호실 — 토지는 숨김, 나머지는 거래유형 규칙 유지
     [2027.01.02.8] .95 3번 — 위쪽 `동 · 층 · 호실 선택 (건축물대장 전유부)` 가 보일 때(allowUnitHo)는
     아래 `층 / 호실 선택 (동일 지번 복수 임대 물건)` · `해당 층 / 호실` 입력칸을 같이 띄우지 않는다(같은 선택이 두 번 보이던 것). */
  const floorSelWrap = document.getElementById("floorSelectWrap");
  const floorInpWrap = document.getElementById("floorInputWrap");
  if (floorSelWrap) floorSelWrap.style.display = (!tp.isLand && !isSale && hasFloorRows && !allowUnitHo) ? "flex" : "none";
  if (floorInpWrap) floorInpWrap.style.display = (!tp.isLand && !isSale && !hasFloorRows && !allowUnitHo) ? "flex" : "none";
  if (rentWrap) rentWrap.style.display = (deal === "월세" || deal === "단기임대") ? "flex" : "none";
  const mgmtVal = Number(document.getElementById("fMgmt").value || 0);
  if (mgmtWrap) mgmtWrap.style.display = (tp.isHousing && mgmtVal >= 10) ? "flex" : "none";

  if (secTitle) secTitle.textContent = isSale ? "💰 매매 조건 · 상세 정보" : (tp.isLand ? "🚪 임대 조건 · 상세 정보" : "🚪 층·호실별 임대 조건 · 상세 정보");
  if (secSub) secSub.textContent = isSale ? "매매 전체 기준" : (tp.isLand ? `${deal} · 토지 전체 기준` : `${deal} · 선택한 층/호실 기준`);
  if (priceLbl) priceLbl.textContent = isSale ? "매매가 (만원)" : "보증금 (만원)";

  /* ⑤ 라벨·예시 문구 — 유형에 맞는 표현으로 */
  const lblMoveIn = document.getElementById("lblMoveIn");
  if (lblMoveIn) lblMoveIn.textContent = tp.isLand ? "인도·잔금 가능일" : "입주가능일 (광고 필수)";
  /* [2026.12.31.7] .53 4번 — 칩 3개(즉시·협의·날짜 지정) + 조건부 달력으로 개편(자유 텍스트 placeholder 제거) */
  const hintMoveIn = document.getElementById("hintMoveIn");
  if (hintMoveIn) hintMoveIn.textContent = tp.isLand ? "즉시 인도 · 협의 · 날짜(이후) 중 선택하세요. (광고 필수)" : "즉시 입주 · 협의 · 날짜(이후) 중 선택하세요. (광고 필수)";
  /* [2026.12.31.7] .53 5번 — 아파트·오피스텔이면 세대수 기반 자동 옵션을 쓰는 apt 변형 */
  try { const pkS = parkingUi(); if (pkS) pkS.setVariant((prop === "아파트" || prop === "오피스텔") ? "apt" : "general"); } catch (ePkS) {}
  const lblDirection = document.getElementById("lblDirection");
  if (lblDirection) lblDirection.textContent = tp.isHousing ? "방향 (주실 기준)" : (tp.isCommercial ? "방향 (출입구 기준)" : "방향 (및 기준)");
  /* [2026.12.30.8] .43 — 9번: 방향은 8방위 리스트박스(placeholder 없음) → 라벨·안내만 기준별로 유지 */
  const fDirection = document.getElementById("fDirection");
  if (fDirection) fDirection.title = tp.isHousing ? "방향 — 주실(거실) 기준" : "방향 — 출입구 기준";
  const fFeatures = document.getElementById("fFeatures");
  if (fFeatures) {
    fFeatures.placeholder = tp.isLand
      ? "예: 대로변 접도, 용도지역·건폐율/용적률 참고, 즉시 인도 가능"
      : (tp.isCommercial ? "예: 권리금 협의, 코너 자리, 층고·하역 편리"
        : (tp.isHousing ? "예: 역세권 도보 3분, 올수리, 즉시 입주 가능" : "예: 위치·특징·거래 조건 참고 사항"));
  }

  /* ⑥ 등기부 열람 안내 — 아파트·오피스텔·연립/다세대는 주소·동·층·호실, 상가·공장은 호실 선택 시 주소·층·호실, 그 외는 주소 */
  const hint = document.getElementById("unitRegistryOpenHint");
  if (hint) {
    const hasUnit = String((document.getElementById("fFloor") || {}).value || "").trim().length > 0
      || !!((document.getElementById("fUnitHoSelect") || {}).value) || !!((document.getElementById("fFloorSelect") || {}).value);
    const tail = "자동으로 복사해 인터넷등기소 열람을 엽니다.";
    hint.textContent = tp.isAptLike
      ? `선택한 주소·동·층·호실을 ${tail}`
      : ((tp.isCommercial && hasUnit) ? `선택한 주소·층·호실을 ${tail}` : `선택한 주소를 ${tail}`);
  }

  /* [2026.12.31.6] .52 9번 — 거래유형(매매/전세/월세)을 바꾸면 자동 제목 끝의 거래유형이 따라 바뀌지 않던 버그 수정
     · 자동 생성 제목(_lastAutoTitle)과 같거나 비어 있을 때만 다시 생성 → 사용자가 고친 제목은 보존 */
  try {
    const tEl = document.getElementById("fTitle");
    if (tEl) {
      const curT = String(tEl.value || "").trim();
      const addrEl = document.getElementById("fAddress");
      const hasAddr = !!(addrEl && String(addrEl.value || "").trim());
      if ((_lastAutoTitle && (curT === "" || curT === String(_lastAutoTitle).trim())) || (!curT && hasAddr && _lastParcelData)) {
        const newT = generateDraftText("title");
        tEl.value = newT;
        _lastAutoTitle = newT;
      }
    }
  } catch (eT) {}
}
function syncDealUnitVisibility() {
  /* 기존 호출부 호환 — 유형별 전환을 포함한 통합 동기화로 연결 */
  syncFormFieldsByType();
}

function parseExtra(it) {
  if (!it) return {};
  if (it.extra_json && typeof it.extra_json === "object") return it.extra_json;
  try {
    const o = JSON.parse(it.extra_json || "{}");
    return (o && typeof o === "object") ? o : {};
  } catch (e) {
    return {};
  }
}

function setOfficialReadonly(isLocked) {
  ["fApproval", "fAreaLand", "fAreaSup", "fTotalFloor"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (isLocked) {
      el.setAttribute("readonly", "readonly");
      el.classList.add("ro-field");
    } else {
      el.removeAttribute("readonly");
      el.classList.remove("ro-field");
    }
  });
}

function renderExistingOnParcel(addr) {
  const wrap = document.getElementById("existingOnParcelWrap");
  const box = document.getElementById("existingOnParcelBox");
  const editId = String(document.getElementById("fId").value || "");
  const matched = sameParcelListings(addr).filter(x => String(x.id) !== editId);
  if (!wrap || !box) return;
  if (!matched.length) {
    wrap.style.display = "none";
    box.innerHTML = "";
    return;
  }
  wrap.style.display = "block";
  box.innerHTML = `
    <div style="font-weight:800;color:#fbbf24;margin-bottom:4px;">⚠️ 같은 지번에 이미 등록된 매물 ${matched.length}건</div>
    ${matched.map(m => `
      <div class="existing-parcel-item">
        <span>${esc([m.floor || "전체", m.deal_type, m.status, priceText(m)].join(" · "))}</span>
        <button type="button" class="mini-btn" onclick="openEditModal(${m.id})">기존 상세</button>
      </div>
    `).join("")}
  `;
}

function guessPropType(p) {
  p = p || {};
  const pk = String(p.propKind || p.prop_kind || "").trim();
  const etc = String(p.etcPurpose || p.etc_purps || p.useEtc || p.etc_purpose || "").trim();
  const toUi = { "연립·다세대": "연립/다세대", "오피스텔": "오피스텔", "아파트": "아파트", "단독주택": "단독/다가구", "상업·업무": "상가", "공장·창고": "공장/창고", "토지": "토지" };
  // 1) 서버 prop_kind(건축물대장 기타용도·층별 주용도까지 반영)를 우선한다.
  if (pk && toUi[pk]) return toUi[pk];
  // 2) 기타용도(etc_purps)에 다세대·연립·오피스텔이 명시되면 주용도보다 우선한다.
  if (/오피스텔/.test(etc)) return "오피스텔";
  if (/다세대|연립/.test(etc)) return "연립/다세대";
  if (/아파트/.test(etc)) return "아파트";
  if (/단독|다가구|다중주택/.test(etc)) return "단독/다가구";
  if (/공장|창고/.test(etc)) return "공장/창고";
  if (/근린생활|상가|판매|업무|숙박|위락|운동|의료/.test(etc)) return "상가";
  const usage = `${p.mainPurpose || ""} ${p.bldName || ""} ${p.jimok || ""}`;
  if (/오피스텔/.test(usage)) return "오피스텔";
  if (/다세대|연립/.test(usage)) return "연립/다세대";
  if (/아파트/.test(usage)) return "아파트";
  if (/단독|다가구|다중주택/.test(usage)) return "단독/다가구";
  if (/공장|창고/.test(usage)) return "공장/창고";
  if (/근린생활|상가|판매|업무|숙박|위락|운동|의료/.test(usage)) return "상가";
  if (/공동주택/.test(usage)) return "연립/다세대";
  if (!p.bldName && !(Number(p.totAreaSqm || 0) > 0)) return "토지";
  return "상가";
}

function generateDraftText(kind) {
  const addr = document.getElementById("fAddress").value.trim();
  const propType = document.getElementById("fPropType").value || "상가";
  const tp = formTypeProfile(propType);
  const dealType = document.getElementById("fDealType").value || "매매";
  const floor = document.getElementById("fFloor").value.trim();
  const totalFloor = document.getElementById("fTotalFloor").value.trim();
  /* [2026.12.30.8] .43 — 1번: 입력칸 값은 현재 단위(평/㎡)로 들어 있으므로 ㎡로 변환해 ㎡·평을 함께 출력 */
  const areaLand = Number(inputValToSqm(document.getElementById("fAreaLand").value) || 0);
  const areaSup = Number(inputValToSqm(document.getElementById("fAreaSup").value) || 0);
  const areaEx = Number(inputValToSqm(document.getElementById("fAreaEx").value) || 0);
  const parts = addr.split(/\s+/).filter(Boolean);
  const dong = parts.find(x => /(동|읍|면|리)$/.test(x)) || parts[parts.length - 2] || "";
  const p = _lastParcelData || {};
  if (kind === "title") {
    const bits = [dong, (!tp.isLand && floor && floor !== "전체") ? floor : "", propType, dealType].filter(Boolean);
    return bits.join(" ") || `${propType} ${dealType}`;
  }
  if (kind === "features") {
    const lines = [];
    /* [2026.12.30.8] .43 — 1번: ㎡ 값은 소수 첫째 자리까지만, 항목마다 줄바꿈 */
    const fmtM2 = v => Number(Number(v).toFixed(1)).toLocaleString("ko-KR", { maximumFractionDigits: 1 });
    if (p.zone) lines.push(`용도지역: ${p.zone}`);
    if (p.jimok) lines.push(`지목: ${p.jimok}`);
    if (areaLand > 0) lines.push(`대지면적 ${fmtM2(areaLand)}㎡(약 ${sqmToPy(areaLand)}평)`);
    if (!tp.isLand && areaEx > 0) lines.push(`전용면적 ${fmtM2(areaEx)}㎡(약 ${sqmToPy(areaEx)}평)`);
    else if (!tp.isLand && areaSup > 0) lines.push(`연면적 ${fmtM2(areaSup)}㎡(약 ${sqmToPy(areaSup)}평)`);
    if (!tp.isLand) {
      /* [2026.12.30.8] .43 — 1번: 건축물대장 지하층(ugrnd_flr)이 있으면 '지하 N층 / 지상 M층'으로 */
      const fb = Number(p.floorsBelow || 0);
      const fa = Number(p.floorsAbove || 0);
      if (fb > 0 && fa > 0) lines.push(`층수: 지하 ${fb}층 / 지상 ${fa}층`);
      else if (floor || totalFloor) lines.push(`층수: ${[floor, totalFloor ? `/ 총 ${totalFloor}` : ""].filter(Boolean).join(" ")}`);
    }
    /* [2026.12.30.8] .43 — 1번: 사용승인일 YYYYMMDD → YYYY-MM-DD */
    if (!tp.isLand && p.approvalDate) lines.push(`사용승인일: ${fmtDateStr(p.approvalDate)}`);
    return lines.join("\n") || `${addr} ${propType} ${dealType} 매물입니다.`;
  }
  if (kind === "private") {
    const notes = [];
    if (p.pnu) notes.push(`PNU: ${p.pnu}`);
    if (p.jigaTotalText) notes.push(`개별공시지가 합계: ${p.jigaTotalText}`);
    if (p.valText) notes.push(`비비맵 추정시세: ${p.valText}`);
    notes.push("소유주 연락처: ");
    notes.push("최소 협의가/특이사항: ");
    return notes.join("\n");
  }
  return "";
}

function populateFloorSelect(floors, addr) {
  const wrap = document.getElementById("floorSelectWrap");
  const sel = document.getElementById("fFloorSelect");
  if (!wrap || !sel) return;
  const arr = Array.isArray(floors) ? floors : [];
  if (!arr.length) {
    _lastLookupFloorRows = [];
    wrap.style.display = "none";
    return;
  }
  const matched = sameParcelListings(addr);
  const regSet = new Set(matched.map(m => String(m.floor || "").trim()).filter(Boolean));
  const sorted = arr.slice().sort((a, b) => floorSortRank(b.flrNoNm || b.floor || b.flr) - floorSortRank(a.flrNoNm || a.floor || a.flr));
  _lastLookupFloorRows = sorted;
  const opts = [`<option value="">전체 건물 / 토지</option>`];
  sorted.forEach((f, idx) => {
    const label = String(f.flrNoNm || f.floor || f.flr || `${idx + 1}층`).trim();
    const area = Number(f.area || f.areaSqm || 0);
    const purp = String(f.mainPurpsCdNm || f.purpose || "").trim();
    const mark = regSet.has(label) ? " [등록됨]" : "";
    /* [2026.12.30.8] .43 — 8번: 현재 단위(평↔㎡) 연동 + '층 바닥면적'으로 명확히 */
    opts.push(`<option value="${idx}">${esc(label)}${area ? ` · 층 바닥면적 ${esc(fmtAreaByUnit(area))}` : ""}${purp ? ` (${esc(purp)})` : ""}${mark}</option>`);
  });
  sel.innerHTML = opts.join("");
  syncDealUnitVisibility();
}

/* [2026.12.30.8] .43 — 8번: 평↔㎡ 단위를 바꾸면 이미 채워진 층·호실 리스트의 면적 표시도 즉시 다시 그린다 */
function refreshAreaUnitDependentOptions() {
  try {
    const flSel = document.getElementById("fFloorSelect");
    if (flSel && _lastLookupFloorRows.length) {
      const cur = flSel.value;
      populateFloorSelect(_lastLookupFloorRows, document.getElementById("fAddress").value.trim());
      flSel.value = cur;
    }
    const ufl = document.getElementById("fUnitFloorSelect");
    const uho = document.getElementById("fUnitHoSelect");
    if (uho && _lastExclusiveRooms.length) {
      const curHo = uho.value;
      /* [2026.12.31.9] .55 1번 — 선택한 동·층 그대로 면적 표시만 다시 그린다 */
      if (ufl && ufl.value !== "") {
        const key = _unitFloorKeys[Number(ufl.value)];
        if (key) { fillUnitHoOptions(key, unitSelectedDong()); uho.value = curHo; }
      }
    }
  } catch (e) {}
}

/* ══ [2026.12.31.7] .53 4·5·6번 — 매물 등록 폼 공통 모듈 UI 연결(MoveInSelector · ParkingField · OwnerContactSection) ══ */
let _moveInSelUi = null, _parkingFieldUi = null, _ownerSectionUi = null, _buyerSectionUi = null;
function moveInUi() {
  if (_moveInSelUi) return _moveInSelUi;
  if (typeof window.MoveInSelector !== "function") return null;
  _moveInSelUi = new window.MoveInSelector({
    chipsEl: document.getElementById("fMoveInChips"),
    dateWrapEl: document.getElementById("fMoveInDateWrap"),
    dateEl: document.getElementById("fMoveInDate"),
    hiddenEl: document.getElementById("fMoveIn"),
  });
  return _moveInSelUi;
}
function parkingUi() {
  if (_parkingFieldUi) return _parkingFieldUi;
  if (typeof window.ParkingField !== "function") return null;
  _parkingFieldUi = new window.ParkingField({
    selectEl: document.getElementById("fParkingSelect"),
    customEl: document.getElementById("fParkingCustom"),
    hiddenEl: document.getElementById("fParking"),
    variant: "general",
  });
  return _parkingFieldUi;
}
function ownerUi() {
  if (_ownerSectionUi) return _ownerSectionUi;
  if (typeof window.OwnerContactSection !== "function") return null;
  _ownerSectionUi = new window.OwnerContactSection({
    nameEl: document.getElementById("fOwnerName"),
    phoneEl: document.getElementById("fOwnerPhone"),
    typeEl: document.getElementById("fOwnerType"),
  });
  return _ownerSectionUi;
}
/* [2026.12.31.9] .55 3번 — 매수(임차인) 정보: 같은 OwnerContactSection 모듈 재사용(성명·연락처만 · extra_json.buyer_tenant_info) */
function buyerUi() {
  if (_buyerSectionUi) return _buyerSectionUi;
  if (typeof window.OwnerContactSection !== "function") return null;
  _buyerSectionUi = new window.OwnerContactSection({
    nameEl: document.getElementById("fBuyerName"),
    phoneEl: document.getElementById("fBuyerPhone"),
    typeEl: null,
    extraKey: window.OwnerContactSection.BUYER_EXTRA_KEY || "buyer_tenant_info",
  });
  return _buyerSectionUi;
}
/* 거래완료 상태일 때만 매수(임차인) 정보 섹션을 자동으로 함께 표시한다 */
function syncBuyerTenantVisibility() {
  const sec = document.getElementById("buyerTenantSection");
  if (!sec) return;
  const st = String((document.getElementById("fStatus") || {}).value || "");
  sec.style.display = (st === "거래완료") ? "" : "none";
}
/* 거래완료(잠금) 매물의 매수(임차인) 정보만 따로 저장 — 만기·재계약 연락용(서버도 이 키 하나만 허용) */
async function saveBuyerTenantInfo() {
  const id = Number(document.getElementById("fId").value || 0);
  if (!id) return;
  const bu = buyerUi();
  if (!bu) return;
  const payload = { buyer_tenant_info: bu.getValue() };
  try {
    const r = await fetch(`api/manager/listings/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then(x => x.json());
    if (!r || !r.ok) { toast((r && r.error) || "저장 실패"); return; }
    const it = STATE.listings.find(x => String(x.id) === String(id));
    if (it && r.listing) Object.assign(it, r.listing);
    toast("매수(임차인) 정보를 저장했어요.");
  } catch (e) {
    toast("매수(임차인) 정보를 저장하지 못했어요.");
  }
}
(function bindBuyerTenantSection() {
  const st = document.getElementById("fStatus");
  if (st) st.addEventListener("change", syncBuyerTenantVisibility);
  const btn = document.getElementById("btnSaveBuyer");
  if (btn) btn.addEventListener("click", saveBuyerTenantInfo);
})();
/* 아파트·오피스텔 건축물대장 총 주차대수·세대수 → `총 N대 (세대당 X.XX대)` 자동 채움(사용자 입력은 보존) */
function applyParkingAutoFromLedger(totalParking, hhldCnt) {
  try {
    const pk = parkingUi();
    if (!pk) return;
    const propNow = String((document.getElementById("fPropType") || {}).value || "");
    const isApt = propNow === "아파트" || propNow === "오피스텔";
    pk.setVariant(isApt ? "apt" : "general");
    if (isApt && window.ParkingField && typeof window.ParkingField.autoText === "function") {
      const autoTxt = window.ParkingField.autoText(totalParking, hhldCnt);
      if (autoTxt) pk.setAuto(autoTxt);
    } else if (!isApt) {
      pk.setAuto("");
    }
  } catch (e) {}
}
/* [2026.12.31.9] .55 2번 — 건물 dict·탭 응답 어디서 오든 ParkingField 공통 키 폴백으로 주차·세대를 뽑아 자동 채움 재적용(수동 입력은 보존) */
function applyParkingAutoFromObject(obj) {
  try {
    if (!window.ParkingField || typeof window.ParkingField.parkingInfo !== "function") return;
    const info = window.ParkingField.parkingInfo(obj) || {};
    if (Number(info.totalParking || 0) > 0) applyParkingAutoFromLedger(info.totalParking, info.households || 0);
  } catch (e) {}
}

function openAddModal(prefillAddr = "", opts = {}) {
  opts = opts || {};
  _pendingReportLink.ids = [];
  _pendingReportLink.registry = null;
  _tempReportApplied = false;
  clearTempReportBanner();
  document.getElementById("formTitle").textContent = "새 매물 등록";
  document.getElementById("listingForm").reset();
  /* [2026.12.30.8] .43 — 9·11번: 이전 매물의 기존값 보존용 임시 옵션(방향·방/욕실)을 정리하고 기본값으로 */
  try { setDirectionSelectValue(""); setRoomsSelects(""); } catch (e) {}
  document.getElementById("fId").value = "";
  document.getElementById("fStatus").value = "접수";
  /* [2026.12.31.7] .53 4·5·6번 — 칩/콤보 위젯 상태 초기화 */
  try { if (moveInUi()) moveInUi().clear(); else document.getElementById("fMoveIn").value = ""; } catch (eMv0) {}
  try { const pk0 = parkingUi(); if (pk0) { pk0.autoValue = ""; pk0.setVariant("general"); pk0.rebuild(); pk0.clear(); } } catch (ePk0) {}
  try { if (ownerUi()) ownerUi().clear(); } catch (eOw0) {}
  try { if (buyerUi()) buyerUi().clear(); } catch (eBu0) {}
  try { syncBuyerTenantVisibility(); } catch (eBs0) {}
  document.getElementById("fMoveIn").value = "";
  document.getElementById("fViolation").value = "적법";
  ["mGen","mElec","mWater","mGas","mHeat","mNet","mTv","mEtc"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  const mu = document.getElementById("mUnknown"); if (mu) mu.checked = false;
  document.getElementById("btnDelete").style.display = "none";
  ["btnOpenAdFromEdit","btnOpenDiscFromEdit","btnOpenContractFromEdit","btnMarkDealDone"].forEach(bid => {
    const b = document.getElementById(bid); if (b) b.style.display = "none";
  });
  document.getElementById("existingOnParcelWrap").style.display = "none";
  _lastParcelData = null;
  _lastAutoTitle = "";
  renderOfficialFetchedAt("");
  _lastLookupFloorRows = [];
  /* [2026.12.28.6] 새 등록을 열면 이전 필지의 전유부 호실·바닥 선택 상태를 비운다 */
  _lastExclusiveRooms = [];
  _unitFloorKeys = [];
  const _hoWrapAdd = document.getElementById("unitHoSelectWrap");
  if (_hoWrapAdd) _hoWrapAdd.style.display = "none";
  const _hoSelAdd = document.getElementById("fUnitHoSelect");
  if (_hoSelAdd) _hoSelAdd.innerHTML = `<option value="">호실을 선택하세요</option>`;
  const _flSelAdd = document.getElementById("fUnitFloorSelect");
  if (_flSelAdd) _flSelAdd.innerHTML = `<option value="">층을 선택하세요</option>`;
  /* [2026.12.31.9] .55 1번 — 동 선택도 초기화(여러 동이면 조회 후 다시 채워진다) */
  const _dongSelAdd = document.getElementById("fUnitDongSelect");
  if (_dongSelAdd) { _dongSelAdd.innerHTML = `<option value="">동을 선택하세요</option>`; _dongSelAdd.hidden = true; _dongSelAdd.disabled = true; }
  const _unitGridAdd = document.getElementById("unitSelectGrid");
  if (_unitGridAdd) _unitGridAdd.classList.remove("multi");
  setOfficialReadonly(false);
  setListingFormLocked(false);
  renderListingPhotos(null, false);
  renderRegistrySection(null, false);
  renderListingRoadview(null, false);
  const gh = document.getElementById("geoHint");
  gh.style.display = "none";
  gh.textContent = "";
  syncDealUnitVisibility();
  updateAreaHints();
  openModal("formModal");
  if (typeof prefillAddr === "string" && prefillAddr.trim()) {
    document.getElementById("fAddress").value = prefillAddr.trim();
  }
  /* [2026.12.28.1] 신규 등록 모달을 열면 이 필지의 미연결 임시 리포트를 자동 감지해 배너 표시 */
  const _detectOpts = { pnu: opts.pnu || "", address: (typeof prefillAddr === "string" ? prefillAddr.trim() : ""), reportId: opts.reportId || "" };
  if (_detectOpts.pnu || _detectOpts.address) {
    setTimeout(() => { try { detectTempReportsForForm(_detectOpts); } catch (e) {} }, 30);
  }
  if (typeof prefillAddr === "string" && prefillAddr.trim()) {
    geocodeFormAddress(false);
  }
}

function setListingFormLocked(locked) {
  const form = document.getElementById("listingForm");
  if (form) {
    form.querySelectorAll("input, select, textarea, button").forEach(el => {
      if (el.id === "fId") return;
      el.disabled = Boolean(locked);
    });
  }
  /* [2026.12.31.9] .55 3번 — 거래완료 매물은 '매수(임차인) 정보'만 수정 가능(만기·재계약 연락용 · 전용 저장 버튼) */
  const _buyerEditable = Boolean(locked) && String((document.getElementById("fStatus") || {}).value || "") === "거래완료";
  ["fBuyerName", "fBuyerPhone", "btnSaveBuyer"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = Boolean(locked) && !_buyerEditable;
  });
  const banner = document.getElementById("listingLockBanner");
  if (banner) banner.style.display = locked ? "block" : "none";
  const saveBtn = document.getElementById("btnSave");
  if (saveBtn) saveBtn.style.display = locked ? "none" : "inline-flex";
  const delBtn = document.getElementById("btnDelete");
  if (delBtn && locked) delBtn.style.display = "none";
  const addPhotoBtn = document.getElementById("btnAddListingPhoto");
  if (addPhotoBtn) addPhotoBtn.style.display = locked ? "none" : "inline-flex";
}

function renderListingPhotos(it, locked) {
  const sec = document.getElementById("listingPhotoSection");
  const grid = document.getElementById("listingPhotoGrid");
  const cnt = document.getElementById("listingPhotoCount");
  if (!sec || !grid) return;
  if (!it || !it.id) { sec.style.display = "none"; return; }
  sec.style.display = "block";
  const ex = parseExtra(it);
  const photos = Array.isArray(ex.photos) ? ex.photos : [];
  if (cnt) cnt.textContent = `(${photos.length}/12)`;
  if (!photos.length) {
    grid.innerHTML = `<span style="font-size: var(--fs-head);color:var(--muted);">등록된 사진이 없습니다.</span>`;
    return;
  }
  grid.innerHTML = photos.map((p, idx) => `
    <div style="position:relative;width:82px;height:82px;border-radius:8px;overflow:hidden;border:1px solid var(--border);background:var(--surface-2);">
      <img src="${esc(p.url || "")}" alt="매물 사진 ${idx + 1}" style="width:100%;height:100%;object-fit:cover;cursor:pointer;" onclick="window.open('${esc(p.url || "")}','_blank','noopener')">
      ${locked ? "" : `<button type="button" class="photo-del-btn" data-del-photo="${idx}" title="사진 삭제" aria-label="사진 삭제"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg></button>`}
    </div>
  `).join("");
  if (!locked) {
    grid.querySelectorAll("[data-del-photo]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const i = Number(btn.dataset.delPhoto);
        const ph = photos[i];
        if (!ph || !(await bibiConfirm("이 사진을 삭제할까요?", { title: "사진 삭제", danger: true, okText: "삭제" }))) return;
        const r = await fetch(`api/manager/listings/${it.id}/photos`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: ph.url || "", path: ph.path || "" }),
        }).then(x => x.json());
        if (!r.ok) { toast(r.error || "삭제 실패"); return; }
        await loadData();
        const refreshed = STATE.listings.find(x => x.id === it.id);
        if (refreshed) renderListingPhotos(refreshed, false);
        toast("사진을 삭제했어요.");
      });
    });
  }
}

async function uploadListingPhotosFiles(files) {
  files = Array.from(files || []);
  const lid = Number(document.getElementById("fId").value || 0);
  if (!lid || !files.length) return;
  const hint = document.getElementById("listingPhotoHint");
  if (hint) hint.textContent = `업로드 중... (${files.length}장)`;
  let okCount = 0;
  for (const f of files) {
    const fd = new FormData();
    fd.append("file", f);
    const r = await fetch(`api/manager/listings/${lid}/photos`, { method: "POST", body: fd }).then(x => x.json()).catch(() => ({ ok: false }));
    if (r && r.ok) okCount++;
    else toast((r && r.error) || "사진 업로드 실패");
  }
  await loadData();
  const refreshed = STATE.listings.find(x => x.id === lid);
  if (refreshed) renderListingPhotos(refreshed, isLegalLocked(refreshed));
  if (hint) hint.textContent = "장당 8MB 이하, 최대 12장";
  if (okCount > 0) toast(`사진 ${okCount}장을 올렸어요!`);
}
document.addEventListener("change", async e => {
  if (!e.target || e.target.id !== "listingPhotoInput") return;
  const files = Array.from(e.target.files || []);
  e.target.value = "";
  if (!files.length) return;
  await uploadListingPhotosFiles(files);
});

/* ── 드래그 앤 드롭 업로드 (등기부 PDF · 물건 사진) ──
   마우스로 파일을 끌어다 놓으면 점선 하이라이트 → 드롭 즉시 자동 업로드 */
(function initManagerDropZones() {
  function hasFiles(ev) {
    try {
      const dt = ev && ev.dataTransfer;
      if (!dt) return false;
      const types = dt.types ? Array.prototype.slice.call(dt.types) : [];
      return types.indexOf("Files") !== -1 || (dt.files && dt.files.length > 0);
    } catch (e) { return false; }
  }
  function bindZone(zoneEl, onDropFiles) {
    if (!zoneEl) return;
    let depth = 0;
    zoneEl.addEventListener("dragenter", ev => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      depth += 1;
      zoneEl.classList.add("drop-hot");
    });
    zoneEl.addEventListener("dragover", ev => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      try { ev.dataTransfer.dropEffect = "copy"; } catch (e) {}
      zoneEl.classList.add("drop-hot");
    });
    zoneEl.addEventListener("dragleave", ev => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) zoneEl.classList.remove("drop-hot");
    });
    zoneEl.addEventListener("drop", ev => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      depth = 0;
      zoneEl.classList.remove("drop-hot");
      const files = Array.prototype.slice.call((ev.dataTransfer && ev.dataTransfer.files) || []);
      if (files.length) onDropFiles(files);
    });
  }
  bindZone(document.getElementById("listingPhotoSection"), async files => {
    const imgs = files.filter(x => /^image\//.test(x.type || "") || /\.(png|jpe?g|webp|gif)$/i.test(x.name || ""));
    if (!imgs.length) { toast("사진 파일(jpg·png 등)만 올릴 수 있어요."); return; }
    if (!Number(document.getElementById("fId").value || 0)) { toast("매물을 먼저 저장한 뒤 사진을 올려 주세요."); return; }
    await uploadListingPhotosFiles(imgs);
  });
})();

function openEditModal(id) {
  const it = STATE.listings.find(x => x.id === id);
  if (!it) return;
  const locked = isLegalLocked(it);
  const ex = parseExtra(it);
  document.getElementById("formTitle").textContent = locked ? `🔒 매물 상세 (${it.status} · 수정불가)` : "매물 상세";
  document.getElementById("fId").value = it.id;
  document.getElementById("fTitle").value = it.title || "";
  document.getElementById("fStatus").value = it.status || "접수";
  document.getElementById("fDealType").value = it.deal_type || "매매";
  document.getElementById("fPropType").value = it.prop_type || "상가";
  document.getElementById("fApproval").value = fmtDateStr(it.approval_date || "");
  document.getElementById("fAddress").value = it.address || "";
  document.getElementById("fLat").value = it.lat ?? "";
  document.getElementById("fLng").value = it.lng ?? "";
  document.getElementById("fPrice").value = fmtNumComma(it.price_man);
  document.getElementById("fRent").value = fmtNumComma(it.rent_man);
  document.getElementById("fMgmt").value = fmtNumComma(it.mgmt_fee_man);
  fmtMoneyHint("fPrice", "hintPrice");
  fmtMoneyHint("fRent", "hintRent");
  /* [2026.12.31.7] .53 5번 — 주차대수 콤보 복원("0" → 불가 (0대), 1~10대, 그 밖은 직접 입력) */
  try { const pkE = parkingUi(); if (pkE) pkE.setValue(it.parking || ""); else document.getElementById("fParking").value = it.parking || ""; } catch (ePkE) { document.getElementById("fParking").value = it.parking || ""; }
  document.getElementById("fAreaEx").value = sqmToInputVal(it.area_exclusive_sqm);
  document.getElementById("fAreaSup").value = sqmToInputVal(it.area_supply_sqm);
  document.getElementById("fAreaLand").value = sqmToInputVal(it.area_land_sqm);
  /* [2026.12.30.8] .43 — 9번: 방향 8방위 리스트박스(기존 저장값은 임시 옵션으로 보존) */
  setDirectionSelectValue(it.direction || "");
  document.getElementById("fFloor").value = it.floor || "";
  document.getElementById("fTotalFloor").value = it.total_floor || "";
  /* [2026.12.30.10] .45 — 1번: 저장된 공적 자료 조회일시 표시 */
  renderOfficialFetchedAt(ex.official_fetched_at || "");
  /* [2026.12.30.8] .43 — 11번: 기존 rooms 문자열을 방/욕실 콤보박스로 복원(파싱 불가 값 보존) */
  setRoomsSelects(it.rooms || "");
  document.getElementById("fFeatures").value = it.features || "";
  document.getElementById("fPrivate").value = it.private_memo || "";
  /* [2026.12.31.7] .53 4번 — 입주가능일 복원(즉시/협의/날짜/예전 자유 텍스트 하위 호환) */
  try { const mvE = moveInUi(); if (mvE) mvE.setValue(ex.move_in || ""); else document.getElementById("fMoveIn").value = ex.move_in || ""; } catch (eMvE) { document.getElementById("fMoveIn").value = ex.move_in || ""; }
  /* [2026.12.31.7] .53 6번 — 매도(임대인) 정보 복원(extra_json.owner_info) */
  try { const owE = ownerUi(); if (owE) owE.setValue(ex.owner_info || {}); } catch (eOwE) {}
  /* [2026.12.31.9] .55 3번 — 거래완료 매물이면 매수(임차인) 정보 섹션 표시 + extra_json.buyer_tenant_info 복원 */
  try { syncBuyerTenantVisibility(); const buE = buyerUi(); if (buE) buE.setValue(ex.buyer_tenant_info || {}); } catch (eBuE) {}
  document.getElementById("fViolation").value = ex.violation || "적법";
  const md = ex.mgmt_detail || {};
  [["mGen","gen"],["mElec","elec"],["mWater","water"],["mGas","gas"],["mHeat","heat"],["mNet","net"],["mTv","tv"],["mEtc","etc"]].forEach(([elId, k]) => {
    const el = document.getElementById(elId);
    if (el) el.value = md[k] || "";
  });
  const mu = document.getElementById("mUnknown");
  if (mu) mu.checked = Boolean(md.unknown);
  document.getElementById("btnDelete").style.display = locked ? "none" : "inline-flex";
  const adBtn = document.getElementById("btnOpenAdFromEdit");
  // 자식 모달(광고문구·분석리포트·법정서식·거래계약서)은 뒤의 매물 상세 창을 닫지 않고 위에 겹쳐 띄운다.
  if (adBtn) { adBtn.style.display = "inline-flex"; adBtn.onclick = () => { openAdModal(it.id); }; }
  /* [2026.12.30.8] .43 — 2번: 구형 '📊 분석 리포트' 버튼(#btnOpenReportFromEdit) 삭제 — 핸들러 정리 */
  const discBtn = document.getElementById("btnOpenDiscFromEdit");
  if (discBtn) { discBtn.style.display = "inline-flex"; discBtn.onclick = () => { openLegalModal(it.id, "disc"); }; }
  const ctBtn = document.getElementById("btnOpenContractFromEdit");
  if (ctBtn) { ctBtn.style.display = "inline-flex"; ctBtn.onclick = () => { openLegalModal(it.id, "contract"); }; }
  const doneBtn = document.getElementById("btnMarkDealDone");
  if (doneBtn) {
    doneBtn.style.display = it.status === "계약진행" ? "inline-flex" : "none";
    doneBtn.onclick = async () => {
      if (!(await bibiConfirm("이 매물을 거래완료로 전환할까요? 전환 후에는 다시 바꿀 수 없습니다.", { title: "거래완료 전환", okText: "거래완료 전환" }))) return;
      const r = await fetch(`api/manager/listings/${it.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "거래완료" }),
      }).then(x => x.json());
      if (!r.ok) { toast(r.error || "전환 실패"); return; }
      await loadData();
      openEditModal(it.id);
      toast("거래완료로 전환했어요!");
    };
  }
  const cancelContractBtn = document.getElementById("btnCancelContract");
  if (cancelContractBtn) {
    cancelContractBtn.style.display = it.status === "계약진행" ? "inline-flex" : "none";
    cancelContractBtn.onclick = () => openCancelContractModal(it);
  }
  setOfficialReadonly(false);
  setListingFormLocked(locked);
  renderListingPhotos(it, locked);
  renderRegistrySection(it, locked);
  renderListingRoadview(it, locked);
  renderExistingOnParcel(it.address);
  _lastLookupFloorRows = [];
  _lastExclusiveRooms = [];
  const hoWrap = document.getElementById("unitHoSelectWrap");
  if (hoWrap) hoWrap.style.display = "none";
  syncDealUnitVisibility();
  updateAreaHints();
  openModal("formModal");
  if (it.address && !locked) {
    geocodeFormAddress(true);
  }
}

let _lastExclusiveRooms = [];
let _unitFloorKeys = [];
/* [2026.12.30.8] .43 — 10번: 전유부 호수에 '호'가 이미 붙어 있으면(예: 401호) 중복으로 붙이지 않는다 */
function unitHoLabel(ho) {
  const s = String(ho == null ? "" : ho).trim();
  if (!s) return "";
  return /호$/.test(s) ? s : s + "호";
}

/* ══ [2026.12.30.8] .43 — 9번: 방향 8방위 리스트박스 · 11번: 방/욕실 콤보박스 2개 ══ */
const DIRECTION_LIST = ["남향", "남동향", "남서향", "동향", "서향", "북동향", "북서향", "북향"];
const ROOM_COUNT_LIST = ["원룸", "1개", "2개", "3개", "4개", "5개", "6개 이상"];
const BATH_COUNT_LIST = ["1개", "2개", "3개", "4개 이상"];
function setDirectionSelectValue(val) {
  const sel = document.getElementById("fDirection");
  if (!sel) return;
  [...sel.querySelectorAll("option[data-legacy]")].forEach(o => o.remove());
  const v = String(val == null ? "" : val).trim();
  if (!v) { sel.value = ""; return; }
  const has = [...sel.options].some(o => o.value === v);
  if (!has) {
    /* 기존에 다른 문자열이 저장된 매물은 그 값을 임시 옵션으로 추가해 유실되지 않게 보존 */
    const o = document.createElement("option");
    o.value = v; o.textContent = v; o.setAttribute("data-legacy", "1");
    sel.appendChild(o);
  }
  sel.value = v;
}
function parseRoomsCombo(raw) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s) return { ok: true, rooms: "", bath: "" };
  let rooms = "", bath = "", rest = s.replace(/\s+/g, " ");
  const rm = rest.match(/방\s*(원룸|[1-6])\s*(개\s*이상|개)?/);
  if (rm) {
    rooms = rm[1] === "원룸" ? "원룸" : (rm[1] + (/이상/.test(rm[2] || "") ? "개 이상" : "개"));
    rest = rest.replace(rm[0], " ");
  } else if (/원룸/.test(rest)) {
    rooms = "원룸"; rest = rest.replace(/원룸/, " ");
  }
  const bm = rest.match(/욕실\s*([1-4])\s*(개\s*이상|개)?/);
  if (bm) {
    bath = bm[1] + (/이상/.test(bm[2] || "") ? "개 이상" : "개");
    rest = rest.replace(bm[0], " ");
  }
  rest = rest.replace(/[\/·,|+\s]/g, "");
  if (rest.length) return { ok: false, rooms: "", bath: "" };
  if (rooms && ROOM_COUNT_LIST.indexOf(rooms) < 0) return { ok: false, rooms: "", bath: "" };
  if (bath && BATH_COUNT_LIST.indexOf(bath) < 0) return { ok: false, rooms: "", bath: "" };
  if (!rooms && !bath) return { ok: false, rooms: "", bath: "" };
  return { ok: true, rooms, bath };
}
function composeRoomsString(roomsVal, bathVal) {
  const r = String(roomsVal || "").trim();
  const b = String(bathVal || "").trim();
  if (!r && !b) return "";
  const parts = [];
  if (r === "원룸") parts.push("원룸");
  else if (r) parts.push("방 " + r.replace(/개$/, ""));
  if (b) parts.push("욕실 " + b.replace(/개$/, ""));
  return parts.join(" / ");
}
let _roomsLegacyRaw = "";
function setRoomsSelects(raw) {
  const rSel = document.getElementById("fRoomsSel");
  const bSel = document.getElementById("fBathSel");
  if (!rSel || !bSel) return;
  _roomsLegacyRaw = "";
  [...rSel.querySelectorAll("option[data-legacy]")].forEach(o => o.remove());
  const parsed = parseRoomsCombo(raw);
  if (!parsed.ok) {
    /* 파싱할 수 없는 기존 저장값(예: 직접 입력한 자유 문구)은 임시 옵션으로 보존해 저장 시 원문 그대로 */
    _roomsLegacyRaw = String(raw == null ? "" : raw).trim();
    const o = document.createElement("option");
    o.value = "__legacy__"; o.textContent = _roomsLegacyRaw; o.setAttribute("data-legacy", "1");
    rSel.appendChild(o);
    rSel.value = "__legacy__";
    bSel.value = "";
    return;
  }
  rSel.value = parsed.rooms;
  bSel.value = parsed.bath;
}
function readRoomsString() {
  const rSel = document.getElementById("fRoomsSel");
  const bSel = document.getElementById("fBathSel");
  if (!rSel || !bSel) return "";
  if (rSel.value === "__legacy__") return _roomsLegacyRaw;
  return composeRoomsString(rSel.value, bSel.value);
}
(function bindRoomsCombo() {
  const rSel = document.getElementById("fRoomsSel");
  const bSel = document.getElementById("fBathSel");
  if (rSel) rSel.addEventListener("change", () => {
    if (rSel.value !== "__legacy__" && _roomsLegacyRaw) {
      _roomsLegacyRaw = "";
      [...rSel.querySelectorAll("option[data-legacy]")].forEach(o => o.remove());
    }
  });
})();

/* ══ [2026.12.31.9] .55 1번 — 전유부 rooms → (동 →) 층 → 호실 드롭다운 ══
   정렬·문구·필터는 공통 UnitSelectFormatter 모듈 단일 출처(DRY).
   여러 동이면 `동 → 층 → 호실` 3단, 단일 동이면 동 숨김 + `층 → 호실` 2단. */
function unitRoomFloorKey(r) {
  const UF = window.UnitSelectFormatter;
  if (UF) return UF.floorText(r);
  const f = String((r && r.floor) || "").trim();
  return f || "층 미상";
}
function unitDongText(d) {
  const UF = window.UnitSelectFormatter;
  return UF ? UF.dongText(d) : String(d == null ? "" : d).trim();
}
function unitDongList() {
  const UF = window.UnitSelectFormatter;
  if (UF) return UF.dongsOf(_lastExclusiveRooms);
  const out = [];
  _lastExclusiveRooms.forEach(r => { const d = String((r && r.dong) || "").trim(); if (d && out.indexOf(d) === -1) out.push(d); });
  return out.sort();
}
function unitIsMultiDong() { return unitDongList().length > 1; }
/* 지금 고른 동(여러 동일 때) — 단일 동이면 ""(전체) */
function unitSelectedDong() {
  const dongSel = document.getElementById("fUnitDongSelect");
  if (!unitIsMultiDong() || !dongSel || dongSel.value === "") return "";
  const list = unitDongList();
  const d = list[Number(dongSel.value)];
  return d == null ? "" : d;
}
function unitFloorListFor(dong) {
  const UF = window.UnitSelectFormatter;
  const rooms = _lastExclusiveRooms;
  const want = String(dong || "").trim();
  if (UF) return UF.floorsOf(rooms, want);
  const out = [];
  rooms.forEach(r => {
    if (want && String((r && r.dong) || "").trim() !== want) return;
    const f = unitRoomFloorKey(r);
    if (out.indexOf(f) === -1) out.push(f);
  });
  return out;
}
/* 동(또는 단일 동 전체) 기준으로 층 드롭다운을 채운다 — 층을 고르기 전에는 호실 잠금 */
function fillUnitFloorOptions(dong) {
  const flSel = document.getElementById("fUnitFloorSelect");
  const hoSel = document.getElementById("fUnitHoSelect");
  const UF = window.UnitSelectFormatter;
  if (!flSel) return;
  const want = String(dong || "").trim();
  const floors = unitFloorListFor(want);
  const roomsIn = want ? _lastExclusiveRooms.filter(r => String((r && r.dong) || "").trim() === want) : _lastExclusiveRooms;
  _unitFloorKeys = floors;
  const flHead = UF ? UF.floorPlaceholder({ floorCount: floors.length, roomCount: roomsIn.length })
    : `층을 선택하세요 (${floors.length}개 층 · ${roomsIn.length}호)`;
  flSel.innerHTML = `<option value="">${esc(flHead)}</option>` +
    floors.map((f, i) => `<option value="${i}">${esc(f)}</option>`).join("");
  flSel.disabled = !floors.length;
  if (hoSel) {
    hoSel.innerHTML = `<option value="">${esc(UF ? UF.roomPlaceholder(0) : "호실을 선택하세요")}</option>`;
    hoSel.disabled = true;
  }
}
/* 선택한 (동·)층의 호실만 채운다 — 옵션 값은 _lastExclusiveRooms 의 원본 인덱스 */
function fillUnitHoOptions(floorLabel, dong) {
  const sel = document.getElementById("fUnitHoSelect");
  if (!sel) return;
  const UF = window.UnitSelectFormatter;
  const want = String(dong || "").trim();
  const rows = UF ? UF.roomsOf(_lastExclusiveRooms, want, floorLabel || "")
    : _lastExclusiveRooms.map((r, i) => ({ r, i })).filter(({ r }) => !want || String((r && r.dong) || "").trim() === want);
  if (!rows.length) {
    sel.innerHTML = `<option value="">호실을 선택하세요</option>`;
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  sel.innerHTML = `<option value="">${esc(UF ? UF.roomPlaceholder(rows.length) : `호실을 선택하세요 (${rows.length}호)`)}</option>` +
    rows.map(({ r, i }) => {
      const lbl = UF ? UF.roomOptionLabel(r, { multiDong: false })
        : `${unitHoLabel(r.ho)} · 전용 ${fmtAreaByUnit(r.exclusive_m2)}`;
      return `<option value="${i}">${esc(lbl)}</option>`;
    }).join("");
}
function populateUnitHoSelect(ep, propKind) {
  const wrap = document.getElementById("unitHoSelectWrap");
  const dongSel = document.getElementById("fUnitDongSelect");
  const flSel = document.getElementById("fUnitFloorSelect");
  const sel = document.getElementById("fUnitHoSelect");
  const grid = document.getElementById("unitSelectGrid");
  if (!wrap || !flSel || !sel) return;
  _lastExclusiveRooms = (ep && Array.isArray(ep.rooms)) ? ep.rooms : [];
  if (!_lastExclusiveRooms.length) {
    wrap.style.display = "none";
    _unitFloorKeys = [];
    if (dongSel) { dongSel.innerHTML = `<option value="">동을 선택하세요</option>`; dongSel.hidden = true; dongSel.disabled = true; }
    if (grid) grid.classList.remove("multi");
    flSel.innerHTML = `<option value="">층을 선택하세요</option>`;
    sel.innerHTML = `<option value="">호실을 선택하세요</option>`;
    sel.disabled = true;
    return;
  }
  const UF = window.UnitSelectFormatter;
  const dongs = unitDongList();
  const multiDong = dongs.length > 1;
  if (grid) grid.classList.toggle("multi", multiDong);
  if (dongSel) {
    dongSel.hidden = !multiDong;
    dongSel.disabled = !multiDong;
    dongSel.innerHTML = multiDong
      ? `<option value="">${esc(UF ? UF.dongPlaceholder({ dongCount: dongs.length, roomCount: _lastExclusiveRooms.length }) : `동을 선택하세요 (${dongs.length}개 동 · ${_lastExclusiveRooms.length}호)`)}</option>` +
        dongs.map((d, i) => `<option value="${i}">${esc(UF ? UF.dongText(d) : d)}</option>`).join("")
      : `<option value="">동을 선택하세요</option>`;
  }
  if (multiDong) {
    /* 여러 동: 동을 고르기 전에는 층·호실 잠금 */
    _unitFloorKeys = [];
    flSel.innerHTML = `<option value="">${esc(UF ? UF.floorPlaceholder({ floorCount: 0, roomCount: 0 }) : "층을 선택하세요")}</option>`;
    flSel.disabled = true;
    sel.innerHTML = `<option value="">${esc(UF ? UF.roomPlaceholder(0) : "호실을 선택하세요")}</option>`;
    sel.disabled = true;
  } else {
    /* 단일 동: 동 드롭다운 숨김 · 바로 층 선택(2단 유지) */
    fillUnitFloorOptions("");
  }
  wrap.style.display = "";
  // 이미 층·호실이 입력되어 있으면 해당 선택으로 맞춰 둔다
  try {
    const cur = String(document.getElementById("fFloor").value || "").trim();
    if (cur) {
      const fKey = r => unitRoomFloorKey(r);
      const fTxtWithDong = r => [r && r.dong ? unitDongText(r.dong) : "", fKey(r), unitHoLabel(r && r.ho)].filter(Boolean).join(" ");
      const hit = _lastExclusiveRooms.findIndex(r => fTxtWithDong(r) === cur || `${fKey(r)} ${unitHoLabel(r.ho)}` === cur || unitHoLabel(r.ho) === cur);
      if (hit >= 0) {
        const r0 = _lastExclusiveRooms[hit];
        const d0 = String((r0 && r0.dong) || "").trim();
        if (multiDong && d0 && dongSel) {
          const di = dongs.indexOf(d0);
          if (di >= 0) { dongSel.value = String(di); fillUnitFloorOptions(d0); }
        }
        const fi = _unitFloorKeys.indexOf(fKey(r0));
        if (fi >= 0) {
          flSel.value = String(fi);
          fillUnitHoOptions(fKey(r0), multiDong ? d0 : "");
          sel.value = String(hit);
        }
      }
    }
  } catch (e) {}
}
(function bindUnitHoSelect() {
  const dongSel = document.getElementById("fUnitDongSelect");
  const flSel = document.getElementById("fUnitFloorSelect");
  const sel = document.getElementById("fUnitHoSelect");
  if (!sel) return;
  if (dongSel) {
    dongSel.addEventListener("change", () => {
      const dong = unitSelectedDong();
      if (!dong) {
        _unitFloorKeys = [];
        if (flSel) {
          flSel.innerHTML = `<option value="">층을 선택하세요</option>`;
          flSel.disabled = true;
        }
        sel.innerHTML = `<option value="">호실을 선택하세요</option>`;
        sel.disabled = true;
        return;
      }
      fillUnitFloorOptions(dong);
    });
  }
  if (flSel) {
    flSel.addEventListener("change", () => {
      const floor = flSel.value === "" ? "" : _unitFloorKeys[Number(flSel.value)];
      if (!floor) {
        sel.innerHTML = `<option value="">호실을 선택하세요</option>`;
        sel.disabled = true;
        return;
      }
      fillUnitHoOptions(floor, unitSelectedDong());
    });
  }
  sel.addEventListener("change", () => {
    const r = _lastExclusiveRooms[Number(sel.value)];
    if (!r) return;
    const multiDong = unitIsMultiDong();
    const floorTxt = [multiDong && r.dong ? unitDongText(r.dong) : "", r.floor, unitHoLabel(r.ho)].filter(Boolean).join(" ");
    const ff = document.getElementById("fFloor");
    if (ff) ff.value = floorTxt;
    const ex = document.getElementById("fAreaEx");
    if (ex) ex.value = sqmToInputVal(Number(r.exclusive_m2 || 0));
    const sup = document.getElementById("fAreaSup");
    if (sup && Number(r.supply_m2 || 0) > 0) sup.value = sqmToInputVal(Number(r.supply_m2 || 0));
    updateAreaHints();
    if (typeof toast === "function") toast("호실 정보를 입력했어요: " + floorTxt);
    syncFormFieldsByType();
  });
})();

/* [2026.12.31.7] .53 2번 — 공통 LoadingOverlay 모듈(반투명 블러 + 스피너 + 진행 문구 · 15초 안전장치) */
let _formLoadingOverlay = null;
function formLoadingOverlay() {
  if (_formLoadingOverlay) return _formLoadingOverlay;
  if (typeof window.LoadingOverlay !== "function") return null;
  _formLoadingOverlay = new window.LoadingOverlay({ hostSelector: "#formModal", message: "공적 자료 조회 중...", timeoutMs: 15000 });
  return _formLoadingOverlay;
}
async function geocodeFormAddress(preserveExisting = false) {
  const addr = document.getElementById("fAddress").value.trim();
  if (!addr) { toast("주소를 먼저 입력해 주세요."); return; }
  const hint = document.getElementById("geoHint");
  /* [2026.12.31.7] .53 2번 — 버튼 글자('조회 중…')는 건드리지 않고, 모달을 덮는 조회 중 창으로 다른 입력·클릭을 막는다 */
  const ov = formLoadingOverlay();
  if (ov) ov.show("공적 자료 조회 중...");
  hint.style.display = "none";
  hint.textContent = "";
  try {
    const qp = await fetch(`api/quick_parcel?q=${encodeURIComponent(addr)}`).then(r => r.json());
    if (!qp.ok) {
      if (!preserveExisting) {
        hint.style.display = "block";
        hint.textContent = qp.error || "좌표를 찾지 못했습니다.";
      }
      return;
    }
    if (!preserveExisting) {
      pushSearchHistory(qp.address || addr, qp.address || addr);
      document.getElementById("fAddress").value = qp.address || addr;
    }
    document.getElementById("fLat").value = qp.lat;
    document.getElementById("fLng").value = qp.lng;
    renderExistingOnParcel(qp.address || addr);

    let p = { pnu: qp.pnu || "" };
    try {
      const lu = await fetch(`api/lookup?q=${encodeURIComponent(qp.address || addr)}`).then(r => r.json());
      if (lu && lu.ok && lu.place) {
        const pl = lu.place;
        const b = lu.building || {};
        const l = lu.land || {};
        const v = lu.valuation || {};
        p = {
          pnu: l.pnu || qp.pnu || "",
          zone: l.zone || "",
          jimok: l.jimok || "",
          landSqm: Number(l.area || l.area_sqm || b.plat_area || 0),
          totAreaSqm: Number(b.tot_area || b.tot_area_sqm || 0),
          bldName: b.bld_nm || b.bld_name || "",
          mainPurpose: b.main_purps || b.main_purpose || "",
          etcPurpose: b.etc_purps || b.etc_purpose || b.use_etc || "",
          propKind: lu.prop_kind || "",
          approvalDate: b.use_apr_day || "",
          floorsAbove: b.grnd_flr || b.grnd_flr_cnt || "",
          /* [2026.12.30.8] .43 — 1번: 건축물대장 지하 층수(ugrnd_flr) */
          floorsBelow: b.ugrnd_flr || b.ugrnd_flr_cnt || "",
          jigaTotalText: l.official_won ? `${Number(l.official_won).toLocaleString()}원/㎡ (${l.official_ym || ""})` : "",
          valText: v.est_total ? `${fmtPriceMan(Math.round(Number(v.est_total) / 10000))} (${v.method_label || "추정"})` : (v.badge || ""),
          /* [2026.12.31.7] .53 5번 · [2026.12.31.9] .55 2번 — 아파트·오피스텔 주차대수 자동 채움용: 건축물대장 총 주차대수·총 세대수(키 폴백은 ParkingField 단일 출처) */
          totalParking: (window.ParkingField && window.ParkingField.pickParking) ? window.ParkingField.pickParking(b) : (Number(b.parking_cnt || b.parkingTotal || b.total_parking_cnt || 0) || 0),
          hhldCnt: (window.ParkingField && window.ParkingField.pickHouseholds) ? window.ParkingField.pickHouseholds(b) : (Number(b.hhld_cnt || b.household_cnt || b.householdCount || 0) || 0),
        };
        if (p.landSqm > 0 && (!preserveExisting || !Number(document.getElementById("fAreaLand").value))) {
          document.getElementById("fAreaLand").value = sqmToInputVal(p.landSqm);
        }
        if (p.totAreaSqm > 0 && (!preserveExisting || !Number(document.getElementById("fAreaSup").value))) {
          document.getElementById("fAreaSup").value = sqmToInputVal(p.totAreaSqm);
        }
        if (p.approvalDate && (!preserveExisting || !document.getElementById("fApproval").value.trim())) {
          document.getElementById("fApproval").value = fmtDateStr(p.approvalDate);
        }
        /* [2026.12.30.10] .45 — 1번: 총 층수에 지하층 반영(지하 N층 / 지상 M층) + 구형 자동 입력값('지상 N층') 자동 덮어쓰기 */
        if (p.floorsAbove) {
          const tfEl = document.getElementById("fTotalFloor");
          const curTf = tfEl.value.trim();
          const fbN = Number(p.floorsBelow || 0) > 0 ? Number(p.floorsBelow) : 0;
          const newTf = fbN > 0 ? `지하 ${fbN}층 / 지상 ${p.floorsAbove}층` : `지상 ${p.floorsAbove}층`;
          const legacyAuto = /^지상\s*\d+층$/.test(curTf);
          if (!preserveExisting || !curTf || legacyAuto) tfEl.value = newTf;
        }
        /* [2026.12.30.10] .45 — 1번: 공적 자료 조회 성공 시 조회일시 기록 */
        renderOfficialFetchedAt(nowOfficialFetchedAt());
        if (!preserveExisting) {
          document.getElementById("fPropType").value = guessPropType(p);
        }
        /* [2026.12.31.7] .53 5번 — 아파트·오피스텔이면 건축물대장 총 주차대수·세대수로 자동 채움(수정 가능) */
        applyParkingAutoFromLedger(p.totalParking, p.hhldCnt);
        setOfficialReadonly(true);
        const floorList = (lu.floors || (b && b.floors) || []);
        populateFloorSelect(floorList, qp.address || addr);
        populateUnitHoSelect(lu.exclusive_parts || null, lu.prop_kind || "");
        /* [2026.12.31.6] .52 9번 — lazy 조회 응답에 exclusive_parts 가 없으면 /api/parcel_tab?tab=building 을 자동 호출해
           아파트 동·호실 목록(전유부) 복구 — 매물분석·매물관리 양쪽 진입점, 매매·전세·월세 전 거래유형 공통
           [2026.12.31.9] .55 2번 — 아파트·오피스텔인데 주차대수가 비어 있어도 tab=building 을 불러(동별 표제부 합산 폴백)ParkingField 자동 채움 재시도 */
        const _propNowB = String((document.getElementById("fPropType") || {}).value || "");
        const _aptNoPark = (_propNowB === "아파트" || _propNowB === "오피스텔") && !(p.totalParking > 0);
        const _noEp = !(lu.exclusive_parts && Array.isArray(lu.exclusive_parts.rooms) && lu.exclusive_parts.rooms.length);
        if (_noEp || _aptNoPark) {
          try {
            const _pnuB = String(p.pnu || qp.pnu || "");
            const _qB = String(qp.address || addr || "");
            if (_pnuB || _qB) {
              const _bu = await fetch(`api/parcel_tab?tab=building&pnu=${encodeURIComponent(_pnuB)}&q=${encodeURIComponent(_qB)}`).then(r => r.json());
              /* [2026.12.31.9] .55 2번 — tab=building 응답의 건축물대장 주차대수·세대수로 자동 채움을 즉시 재적용(수동 입력은 보존) */
              if (_bu && _bu.ok) applyParkingAutoFromObject(_bu);
              if (_bu && _bu.ok && _bu.exclusive_parts && Array.isArray(_bu.exclusive_parts.rooms) && _bu.exclusive_parts.rooms.length) {
                if (_noEp) populateUnitHoSelect(_bu.exclusive_parts, _bu.prop_kind || lu.prop_kind || p.propKind || "");
                if ((!floorList || !floorList.length) && Array.isArray(_bu.floors) && _bu.floors.length) populateFloorSelect(_bu.floors, qp.address || addr);
              }
            }
          } catch (eEp) {}
        }
        const curFloor = document.getElementById("fFloor").value.trim();
        if (curFloor && _lastLookupFloorRows.length) {
          const idx = _lastLookupFloorRows.findIndex(f => String(f.flrNoNm || f.floor || f.flr || "").trim() === curFloor);
          if (idx >= 0) document.getElementById("fFloorSelect").value = String(idx);
        }
      }
    } catch (e) {}

    _lastParcelData = p;
    if (!preserveExisting) {
      if (!document.getElementById("fTitle").value.trim()) {
        const _autoT = generateDraftText("title");
        document.getElementById("fTitle").value = _autoT;
        _lastAutoTitle = _autoT;
      }
      if (!document.getElementById("fFeatures").value.trim()) {
        document.getElementById("fFeatures").value = generateDraftText("features");
      }
      if (!document.getElementById("fPrivate").value.trim()) {
        document.getElementById("fPrivate").value = generateDraftText("private");
      }
    }
    syncDealUnitVisibility();
    updateAreaHints();
    try { window.dispatchEvent(new CustomEvent("bibi:form-geocoded", { detail: { ok: true, address: document.getElementById("fAddress").value.trim() } })); } catch (e) {}
    /* [2026.12.28.1] 조회로 PNU가 확인되면 그 필지의 미연결 임시 리포트를 자동 감지해 배너 표시 */
    try {
      const _fm = document.getElementById("formModal");
      if (_fm && _fm.classList.contains("open")) {
        detectTempReportsForForm({ pnu: (p && p.pnu) || "", address: document.getElementById("fAddress").value.trim() });
      }
    } catch (e) {}
  } finally {
    if (ov) ov.hide();
  }
}

async function saveListing() {
  const id = document.getElementById("fId").value;
  const prev = id ? STATE.listings.find(x => String(x.id) === String(id)) : null;
  const extra = parseExtra(prev);
  /* [2026.12.31.7] .53 6번 — 매도(임대인) 정보는 extra_json.owner_info 로 저장(광고·공유·내보내기 미포함) */
  try { const owS = ownerUi(); if (owS) owS.applyToExtra(extra); } catch (eOwS) {}
  /* [2026.12.31.9] .55 3번 — 거래완료 상태로 저장할 때만 매수(임차인) 정보도 extra_json.buyer_tenant_info 로 저장 */
  if (String(document.getElementById("fStatus").value || "") === "거래완료") {
    try { const buS = buyerUi(); if (buS) buS.applyToExtra(extra); } catch (eBuS) {}
  }
  extra.move_in = document.getElementById("fMoveIn").value.trim();
  extra.violation = document.getElementById("fViolation").value || "적법";
  if (_pendingReportLink.registry && !extra.registry) extra.registry = _pendingReportLink.registry;
  if (!extra.pnu && _lastParcelData && /^\d{19}$/.test(String(_lastParcelData.pnu || ""))) extra.pnu = String(_lastParcelData.pnu);
  /* [2026.12.30.10] .45 — 1번: 공적 자료 최근 조회일시 저장(DB 스키마 변경 없이 extra_json) */
  if (_officialFetchedAt) extra.official_fetched_at = _officialFetchedAt;
  else if (extra.official_fetched_at) extra.official_fetched_at = String(extra.official_fetched_at);
  extra.mgmt_detail = {
    gen: document.getElementById("mGen").value.trim(),
    elec: document.getElementById("mElec").value.trim(),
    water: document.getElementById("mWater").value.trim(),
    gas: document.getElementById("mGas").value.trim(),
    heat: document.getElementById("mHeat").value.trim(),
    net: document.getElementById("mNet").value.trim(),
    tv: document.getElementById("mTv").value.trim(),
    etc: document.getElementById("mEtc").value.trim(),
    unknown: Boolean(document.getElementById("mUnknown").checked),
  };
  const payload = {
    title: document.getElementById("fTitle").value.trim(),
    status: document.getElementById("fStatus").value,
    deal_type: document.getElementById("fDealType").value,
    prop_type: document.getElementById("fPropType").value,
    approval_date: fmtDateStr(document.getElementById("fApproval").value.trim()),
    address: document.getElementById("fAddress").value.trim(),
    lat: document.getElementById("fLat").value,
    lng: document.getElementById("fLng").value,
    price_man: parseNumComma(document.getElementById("fPrice").value),
    rent_man: parseNumComma(document.getElementById("fRent").value),
    mgmt_fee_man: parseNumComma(document.getElementById("fMgmt").value),
    parking: document.getElementById("fParking").value.trim(),
    area_exclusive_sqm: inputValToSqm(document.getElementById("fAreaEx").value),
    area_supply_sqm: inputValToSqm(document.getElementById("fAreaSup").value),
    area_land_sqm: inputValToSqm(document.getElementById("fAreaLand").value),
    direction: document.getElementById("fDirection").value.trim(),
    floor: document.getElementById("fFloor").value.trim(),
    total_floor: document.getElementById("fTotalFloor").value.trim(),
    /* [2026.12.30.8] .43 — 11번: 방/욕실 콤보박스 2개를 기존 rooms 문자열 형식으로 조합 저장 */
    rooms: readRoomsString(),
    features: document.getElementById("fFeatures").value.trim(),
    private_memo: document.getElementById("fPrivate").value.trim(),
    extra_json: extra,
  };
  if (!payload.title || !payload.address) {
    toast("매물 제목과 소재지는 꼭 입력해 주세요.");
    return;
  }
  const url = id ? `api/manager/listings/${id}` : "api/manager/listings";
  const res = await fetch(url, {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).then(r => r.json());
  if (!res.ok) { toast(res.error || "저장 실패"); return; }
  STATE.activeId = res.listing.id;
  /* [2026.12.28.1] 임시 리포트를 이어서 연결 — 저장 완료 시 자동 link(만료 해제 → 영구 보관) */
  let _linkedN = 0;
  try { _linkedN = await linkPendingReports(res.listing.id); } catch (e) { _linkedN = 0; }
  if (_linkedN) clearTempReportBanner();
  await loadData();
  const saved = STATE.listings.find(x => x.id === res.listing.id) || res.listing;
  openEditModal(saved.id);
  toast(id ? "매물을 수정했어요." : (_linkedN ? `새 매물을 등록하고 임시 리포트 ${_linkedN}건을 연결했어요!` : "새 매물을 등록했어요!"));
  try { window.dispatchEvent(new CustomEvent("bibi:listing-saved", { detail: { id: res.listing.id, isNew: !id, linkedReports: _linkedN } })); } catch (e) {}
}

function deleteListing() {
  const id = document.getElementById("fId").value;
  if (!id) return;
  openModal("deleteConfirmModal");
}

async function confirmDeleteListing() {
  const id = document.getElementById("fId").value;
  if (!id) return;
  const res = await fetch(`api/manager/listings/${id}`, { method: "DELETE" }).then(r => r.json());
  closeModal("deleteConfirmModal");
  if (!res.ok) { toast("삭제 실패"); return; }
  closeModal("formModal");
  STATE.activeId = null;
  await loadData();
  toast("매물을 삭제했어요.");
}
document.getElementById("btnConfirmDelete").addEventListener("click", confirmDeleteListing);

/* 계약진행 → 계약 해지(광고중 복귀): 커스텀 확인 모달 + 사유 입력 → 광고중으로 복귀(잠금 해제 + 이력 메모) */
let _cancelContractTarget = null;
function openCancelContractModal(it) {
  if (!it) return;
  _cancelContractTarget = it;
  const t = document.getElementById("cancelContractTarget");
  if (t) t.textContent = `${it.title || "매물"} · ${it.address || ""}`;
  const sel = document.getElementById("cancelContractReason");
  if (sel) sel.value = "합의 해제";
  const note = document.getElementById("cancelContractNote");
  if (note) note.value = "";
  openModal("cancelContractModal");
}
async function submitCancelContract() {
  const it = _cancelContractTarget;
  if (!it) return;
  const sel = document.getElementById("cancelContractReason");
  const noteEl = document.getElementById("cancelContractNote");
  const reason = (sel && sel.value) ? sel.value : "합의 해제";
  const note = noteEl ? String(noteEl.value || "").trim() : "";
  const ex = parseExtra(it);
  const hist = Array.isArray(ex.status_history) ? ex.status_history.slice() : [];
  hist.push({ from: "계약진행", to: "광고중", action: "계약 해지(광고중 복귀)", reason, note, at: new Date().toISOString() });
  ex.status_history = hist;
  const r = await fetch(`api/manager/listings/${it.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "광고중", reason, note, extra_json: ex }),
  }).then(x => x.json());
  if (!r.ok) { toast(r.error || "계약 해지 실패"); return; }
  closeModal("cancelContractModal");
  await loadData();
  openEditModal(it.id);
  toast("계약을 해지하고 광고중으로 되돌렸어요!");
}
const _btnCancelContractConfirm = document.getElementById("btnCancelContractConfirm");
if (_btnCancelContractConfirm) _btnCancelContractConfirm.addEventListener("click", submitCancelContract);

function buildAdContent(it, tab) {
  const s = STATE.settings || {};
  /* [2026.12.28.6] 유형별 광고 문구 — 숨긴 항목(토지의 전용면적·관리비·층수·방/욕실 등)은 억지로 넣지 않는다 */
  const tp = formTypeProfile(it.prop_type || "상가");
  const isLand = tp.isLand;
  const priceStr = priceText(it);
  const mgmtStr = (!isLand && Number(it.mgmt_fee_man || 0) > 0) ? `월 ${it.mgmt_fee_man}만원` : "";
  const exStr = Number(it.area_exclusive_sqm || 0) > 0 ? `${it.area_exclusive_sqm}㎡ (약 ${sqmToPy(it.area_exclusive_sqm)}평)` : "확인 중";
  const supStr = Number(it.area_supply_sqm || 0) > 0 ? `${it.area_supply_sqm}㎡ (약 ${sqmToPy(it.area_supply_sqm)}평)` : "";
  const landStr = Number(it.area_land_sqm || 0) > 0 ? `${it.area_land_sqm}㎡ (약 ${sqmToPy(it.area_land_sqm)}평)` : "";
  const flStr = [it.floor, it.total_floor ? `총 ${it.total_floor}` : ""].filter(Boolean).join(" / ") || "확인 중";
  /* [2026.12.31.9] .55 3번 — 광고 문구에는 매도(임대인)·매수(임차인) 정보를 절대 쓰지 않는다(공통 모듈이 두 키를 모두 제거) */
  const _rawEx = parseExtra(it);
  const ex = (window.OwnerContactSection && typeof window.OwnerContactSection.stripExtra === "function")
    ? window.OwnerContactSection.stripExtra(_rawEx) : _rawEx;
  const violStr = (!isLand && ex.violation && ex.violation !== "적법") ? ` [${ex.violation}]` : "";
  const moveLabel = isLand ? "인도·잔금 가능일" : "입주가능일";
  const moveStr = ex.move_in ? `${moveLabel}: ${ex.move_in}` : `${moveLabel}: 협의`;
  const md = ex.mgmt_detail || {};
  const mgmtBreak = tp.isHousing
    ? ((!md.unknown && Number(it.mgmt_fee_man || 0) >= 10)
        ? [["일반", md.gen],["전기", md.elec],["수도", md.water],["가스", md.gas],["난방", md.heat],["인터넷", md.net],["TV", md.tv],["기타", md.etc]]
            .filter(([,v]) => v).map(([k,v]) => `${k} ${v}만`).join(", ")
        : (md.unknown ? "세부 비목 의뢰인 미제시(확인 불가)" : ""))
    : "";
  const officeBlock = [
    `[중개사무소 정보]`,
    `• 사무소명: ${s.office_name || "미입력"}`,
    `• 대표 공인중개사: ${s.broker_name || "미입력"}`,
    `• 등록번호: ${s.reg_no || "미입력 (설정에서 입력해 주세요)"}`,
    `• 소재지: ${s.office_addr || "미입력"}`,
    `• 연락처: ${s.office_phone || "미입력"}`,
    `• ${moveStr}${violStr}${mgmtBreak ? ` / 관리비 내역: ${mgmtBreak}` : ""}`,
  ].join("\n");

  const dongTag = (it.address || "").split(/\s+/).filter(Boolean).slice(1, 3).map(x => "#" + x.replace(/[^가-힣a-zA-Z0-9]/g, "")).join(" ");
  /* [2027.01.02.10] .97 7번 — 고정 사무소 해시태그 제거: 로그인·설정된 사무소명 사용, 비어 있으면 중립 표기 `#중개사무소` */
  const officeTag = String(s.office_name || "").replace(/[^가-힣a-zA-Z0-9]/g, "");
  const tags = `${dongTag} #${it.prop_type.replace(/[^가-힣a-zA-Z0-9]/g, "")} #${it.deal_type} #${officeTag || "중개사무소"} #매물분석`.trim();

  if (tab === "youtube") {
    return [
      `[유튜브 쇼츠 대본 · 약 35~45초]`,
      `제목: ${it.title} | ${priceStr}`,
      ``,
      `[0~3초 오프닝]`,
      `"${it.address} 핵심 ${it.prop_type} 매물, 바로 핵심만 보여 드립니다!"`,
      ``,
      `[3~20초 핵심 스펙]`,
      `• 거래 조건: ${priceStr}${mgmtStr ? ` (관리비 ${mgmtStr})` : ""}`,
      isLand ? `• 면적: 대지 ${landStr || "확인 중"}` : `• 면적: 전용 ${exStr}${landStr ? ` / 대지 ${landStr}` : ""}`,
      isLand ? null : `• 층수·방향: ${flStr}${it.direction ? ` · ${it.direction}` : ""}`,
      (!isLand && it.parking) ? `• 주차: ${it.parking}` : null,
      (!isLand && it.approval_date) ? `• 사용승인일: ${fmtDateStr(it.approval_date)}` : null,
      ``,
      `[20~35초 포인트]`,
      it.features ? it.features : `현장 답사 및 실거래 비교 분석은 아래 연락처로 문의 주세요.`,
      ``,
      `[엔딩 CTA]`,
      `"더 자세한 시세·주변 실거래 분석은 ${s.office_name || "중개사무소"}(${s.office_phone || ""})으로 편하게 연락 주세요!"`,
      ``,
      officeBlock,
      ``,
      tags,
    ].filter(x => x !== null).join("\n");
  }

  if (tab === "sns") {
    return [
      `[${it.deal_type}] ${it.title}`,
      `💰 ${priceStr}${mgmtStr ? ` (관리비 ${mgmtStr})` : ""}`,
      `📍 ${it.address}`,
      isLand ? `📐 대지 ${landStr || "확인 중"}` : `📐 전용 ${exStr}${flStr !== "확인 중" ? ` · ${flStr}` : ""}`,
      it.features ? `\n✨ ${it.features}` : "",
      `\n📞 문의: ${s.office_name || "중개사무소"} ${s.office_phone || ""}`,
      `등록번호: ${s.reg_no || "미입력"}`,
      `\n${tags}`,
    ].filter(Boolean).join("\n");
  }

  return [
    `[제목] ${it.title} (${priceStr})`,
    ``,
    `안녕하세요, ${s.office_name || "중개사무소"}입니다.`,
    `오늘은 ${it.address}에 위치한 ${it.prop_type} ${it.deal_type} 매물을 소개해 드립니다.`,
    ``,
    `■ 매물 기본 정보 (공인중개사법 표시·광고 기준)`,
    `• 소재지: ${it.address}`,
    `• 거래 형태 / 금액: ${priceStr}`,
    mgmtStr ? `• 관리비: ${mgmtStr}` : null,
    `• 중개대상물 종류: ${it.prop_type}`,
    isLand ? null : `• 전용면적: ${exStr}`,
    (!isLand && supStr) ? `• 공급/연면적: ${supStr}` : null,
    landStr ? `• 대지면적: ${landStr}` : null,
    isLand ? null : `• 해당층 / 총층: ${flStr}`,
    (!isLand && tp.isHousing && it.rooms) ? `• 방 / 욕실: ${it.rooms}` : null,
    (!isLand && it.direction) ? `• 방향: ${it.direction}` : null,
    (!isLand && it.parking) ? `• 주차: ${it.parking}` : null,
    (!isLand && it.approval_date) ? `• 사용승인일: ${fmtDateStr(it.approval_date)}` : null,
    ``,
    it.features ? `■ 매물 특징\n${it.features}\n` : null,
    `자세한 현장 안내와 주변 실거래·추정시세 비교가 필요하시면 언제든 편하게 연락 주세요!`,
    ``,
    officeBlock,
    ``,
    tags,
  ].filter(x => x !== null).join("\n");
}

function renderAdModal() {
  const it = STATE.adItem;
  if (!it) return;
  const s = STATE.settings || {};
  const tp = formTypeProfile(it.prop_type || "상가");
  const missing = [];
  if (!s.reg_no) missing.push("사무소 등록번호");
  if (!s.office_addr) missing.push("사무소 소재지");
  if (!s.office_phone) missing.push("대표 연락처");
  /* [2026.12.28.6] 유형별 체크리스트 — 토지는 대지면적만, 나머지도 숨긴 항목(사용승인일·층수)은 요구하지 않는다 */
  if (tp.isLand ? !(Number(it.area_land_sqm || 0) > 0) : (!Number(it.area_exclusive_sqm || 0) && !Number(it.area_land_sqm || 0))) missing.push("면적");
  if (!tp.isLand && !it.approval_date) missing.push("사용승인일");
  if (!tp.isLand && !it.floor) missing.push("층수");

  document.getElementById("adCheckBox").innerHTML = missing.length
    ? `<span class="check-warn">⚠️ 공인중개사법 표시·광고 체크:</span><br>아래 항목을 채워 두면 더 안전해요 → <b>${esc(missing.join(", "))}</b>`
    : `<span class="check-ok">✅ 공인중개사법 표시·광고 주요 필수 항목이 모두 들어가 있어요!</span>`;

  document.getElementById("adText").value = buildAdContent(it, STATE.adTab);
}

function openAdModal(id) {
  const it = STATE.listings.find(x => x.id === id);
  if (!it) return;
  STATE.adItem = it;
  STATE.adTab = "blog";
  document.querySelectorAll("[data-adtab]").forEach(b => b.classList.toggle("active", b.dataset.adtab === "blog"));
  renderAdModal();
  openModal("adModal");
}

function _officeMetaKey() {
  const uid = (STATE.user && STATE.user.id) ? String(STATE.user.id) : "anon";
  return `bibi_office_meta_v1_${uid}`;
}
function loadOfficeMeta() {
  try { return JSON.parse(localStorage.getItem(_officeMetaKey()) || "{}") || {}; }
  catch (e) { return {}; }
}
function saveOfficeMeta(meta) {
  try { localStorage.setItem(_officeMetaKey(), JSON.stringify(meta || {})); } catch (e) {}
}
const UPDATE_HISTORY = [
  { ver: "2027.01.02.11", date: "2027-01-02", title: ".98 — 상가 임대료 건물 탭 기준 통일 · 3D 일조·층별 평면·실내 둘러보기 · 3D 배지 겹침 수정", items: [
    "신축 사업성 분석의 상가 임대료를 건물 탭과 같은 상가 호가의 층별 중앙값(연식 가중치 없음)으로 맞췄습니다. 상가 층은 실제 상가 호가로, 주택 층은 전월세 실거래 기준으로 계산합니다.",
    "3D 조감도 위 둥근 배지 안에 파란 직사각형이 겹쳐 보이던 문제를 고쳤습니다. 폰에서 배지를 길게 눌러 글자가 선택되며 생기던 것입니다.",
    "사업성 분석 3D 화면을 3D · 층별 평면 · 안 비교 탭으로 나누고, 오른쪽 겉모습에서 하얀 모형 등을 고를 수 있게 했습니다.",
    "3D 탭에서 실제 위도·경도로 해의 움직임을 계산해 노란 해 길과 해 뜸·해 짐·가장 높을 때를 보여 주고, 하루 재생과 시간 슬라이더로 그림자가 움직이는 모습을 볼 수 있습니다.",
    "땅에 해 드는 시간, 시각별 그림자, 북쪽으로 띄우는 거리를 3D에 겹쳐 보고, 오른쪽 층 버튼으로 한 층만 떼어 보거나 아래층을 반투명하게 볼 수 있습니다.",
    "층별 평면 탭은 층마다 개략 평면도를 자동으로 그려 줍니다(세대 나누기·방 배치·가구·창문, 상가는 근린생활시설, 1층 필로티는 주차칸). 3D 우하단 노란 버튼으로 방 안을 1인칭으로 둘러봅니다.",
  ] },
  { ver: "2027.01.02.10", date: "2027-01-02", title: ".97 — 사업성 리포트 새 디자인 · 주인 호가 입력 편하게 · 시세·건물 탭 정리 · 3안 층수 맞춤", items: [
    "사업성 분석 리포트를 A4 세로 제안서 디자인으로 새로 만들었습니다. 고른 목적만 골라 담고, 표지에는 예상 완공가치와 예상 수익률을 크게 보여 줍니다.",
    "리포트 표지에는 임대 보유 수익률(세전·만실 기준)과 처분 시 손실, 원금 회수 기간을 솔직하게 적고, 주인 호가가 추정시세보다 높으면 협상을 권합니다.",
    "매수인으로 주인 호가를 넣으면 주인 호가와 추정시세로 각각 매수했을 때를 나란히 비교한 표와 1억 낮출 때마다 줄어드는 비용을 보여 줍니다.",
    "리포트 표지와 서명이 지금 로그인한 중개사무소 이름·대표자·연락처로 자동으로 바뀝니다. 매물 홍보 문구의 해시태그도 내 사무소 이름으로 나갑니다.",
    "01 입지에 물건 외관 로드뷰 사진을 넣고, 길게 늘어놓던 지역지구·행위제한 목록과 외부 사이트 이름은 뺐습니다.",
    "사업성 1단계 주인 호가 입력칸이 매수인일 때만 나오고, 숫자에 쉼표와 '= 10억원' 한글 금액, +1천만·+1억 버튼으로 편하게 넣을 수 있습니다.",
    "2단계 위에 있던 조건부 법규 개수와 '자세히 보기'를 없앴고, 3개 안의 탭 제목과 표의 층수가 서로 다르게 보이던 문제를 고쳤습니다.",
    "시세 탭에는 대지면적과 건물 기준시가 배수를 나란히 보여 주고, 건물 기준시가 차트 아래 어려운 설명은 쉬운 말 도움말로 옮겼습니다.",
  ] },
  { ver: "2027.01.02.9", date: "2027-01-02", title: ".96 — 공시지가·기준시가 단위 하나만 · 연도 겹침 수정 · 기준시가 차트 통일 · 주인 호가 1단계 이동", items: [
    "토지 공시지가 추이와 건물 기준시가에서 평과 ㎡를 함께 보여 주던 것을 설정한 단위 하나만 보여 주도록 바꿨습니다. 대지·연면적과 위치지수 공시지가 단가도 같은 단위로 맞춥니다.",
    "공시지가 추이 차트 아래 연도 글씨가 서로 겹치던 문제를 고쳤습니다. 연도가 많아도 읽기 좋게 몇 해 간격으로만 보여 주고, 마우스를 올린 해의 글씨는 이웃과 겹치지 않게 정리합니다.",
    "건물 기준시가를 토지 공시지가 추이와 같은 모양(최근 값·총액 두 칸 카드와 연도별 꺾은선 차트)으로 통일했습니다. 연면적·구조·용도·위치지수·잔가율·고시번호를 차트 아래에 정리해 보여 줍니다.",
    "사업성 분석 1단계의 [분석 시작] 버튼 바로 위에서 주인 호가를 먼저 입력할 수 있게 옮겼습니다. 입력한 호가는 2단계 사업비·대출·수익률과 3단계 리포트에 모두 반영되며, 비우면 기존 추정시세 그대로입니다.",
  ] },
  { ver: "2027.01.02.8", date: "2027-01-02", title: ".95 — 대장 글씨체 · 건물 기준시가 · 매물 상세 칸 정리 · 면적 단위 하나만", items: [
    "토지대장과 공유지연명부 글씨를 정부24 발급본과 같은 고딕 계열로 되돌리고, 맨 위 머리표가 본표 선에 빈틈없이 붙도록 맞췄습니다. 용도지역 설명이 길어도 공시지가 칸이 지나치게 길어지지 않습니다.",
    "건물 탭에 건물 기준시가(시가표준액 참고)를 추가했습니다. 국세청 공식 계산식으로 올해 값과 최근 6년 추이를 보여 주며, 지자체 가감산을 뺀 참고값임을 안내합니다. 공동주택은 공동주택 공시가격 기준이라 해당 없음으로 표시합니다.",
    "매물 상세에서 건축물대장 전유부로 동·층·호실을 고를 때 아래의 층·호실 선택 칸이 함께 나오던 중복을 없앴습니다.",
    "매물 상세의 층·호실 드롭다운 폭을 조정해 호실 이름과 면적이 잘리지 않게 했고, 폼 글씨 크기를 화면 전체 공통 기준에 맞춰 읽기 좋게 통일했습니다.",
    "호실 드롭다운과 면적 입력칸 아래 안내가 평과 ㎡를 함께 보여 주던 것을 설정한 단위 하나만 보여 주도록 바꿨습니다.",
  ] },
  { ver: "2027.01.02.7", date: "2027-01-02", title: ".94 — 지도 클릭 배율 유지 · 새로고침 깜박임 제거 · 미니맵 잘림 수정 · 대장 글씨 다듬기", items: [
    "지도를 확대해 둔 상태에서 옆 땅을 마우스로 누르면 화면이 멀리 축소되던 불편을 고쳤습니다. 이제 보던 배율 그대로 이어서 옆 필지를 눌러 볼 수 있고, 검색창으로 찾을 때만 주변 500m가 보이게 맞춥니다.",
    "매물분석과 매물관리를 새로고침할 때 어두운 화면이 잠깐 보였다가 밝게 바뀌던 깜박임을 없앴습니다. 저장해 둔 테마로 처음부터 바로 열립니다.",
    "외관 로드뷰 미니맵이 매물과 로드뷰 카메라를 모두 담도록 필요한 만큼만 넓혀 보여 줍니다. 이제 멀리 잡힌 로드뷰도 파란 시야각 부채꼴이 미니맵 안에 들어오고, 확대·축소 버튼을 가리지 않도록 미니맵을 왼쪽 위로 옮겼습니다.",
    "건축물대장 1쪽의 고유번호 칸과 용도 칸을 다듬었습니다. 고유번호가 칸 선에 닿지 않게 여유를 두고, 용도 이름은 괄호 부분이 어색하게 쪼개지지 않게 줄이 바뀝니다.",
    "공유지연명부에서 같은 공유자가 변동 이력 때문에 여러 줄로 겹쳐 나오던 것을 공유자마다 가장 최근 한 줄만 보이도록 정리했습니다.",
    "토지이용계획의 가로구역별 최고높이 칩이 두 개일 때 기준 높이와 최고 높이를 이름 옆에 함께 적어 서로 다르게 보이게 했습니다.",
  ] },
  { ver: "2027.01.02.6", date: "2027-01-02", title: ".93 — 지도 클릭한 땅을 정확히 · 대장 서식을 발급본처럼 · 토지대장 바로 열기", items: [
    "지도에서 붙어 있는 땅을 눌렀을 때 옆 필지로 잘못 잡히던 문제를 고쳤습니다. 이제 클릭한 자리에 실제로 들어 있는 필지를 정확히 골라 보여 줍니다.",
    "외관 로드뷰 제목 옆에 있던 어수선한 안내 문구를 없애 제목만 깔끔하게 보이게 했습니다.",
    "토지대장 보기를 누르면 누르는 즉시 창이 열리고, 내용을 불러오는 동안 진행 표시가 보입니다. 예전처럼 한 번 눌러 반응이 없어 다시 누르지 않아도 됩니다.",
    "토지대장과 공유지연명부를 정부24 발급본처럼 바탕체 글씨와 실제 칸 비율로 다듬었습니다. 날짜가 두 줄로 깨지거나 같은 줄이 두 번 나오던 곳을 고쳤고, 공유지연명부는 주소 칸과 등록번호·성명 칸을 나눴습니다.",
    "건축물대장 1쪽과 2쪽의 칸 제목이 두 줄로 깨지던 것을 한 줄로 정리했습니다. 용도 칸에는 전체 용도 이름을, 주차장 칸에는 실제 서식처럼 칸별 주차 대수와 면적을 보여 줍니다.",
  ] },
  { ver: "2027.01.02.5", date: "2027-01-02", title: ".92 — 외관 로드뷰 방향 바로잡기 · 건물 정문·큰길 쪽에서 먼저 찾기", items: [
    "매물분석 건물 탭과 매물관리 매물 상세의 외관 로드뷰가 반대 방향이나 다른 건물을 보여 주던 문제를 고쳤습니다. 이제 로드뷰가 완전히 자리 잡은 뒤 실제 도로 위치에서 매물 쪽을 정확히 바라봅니다.",
    "아파트 단지처럼 넓은 땅은 한가운데가 아니라 도로명주소가 가리키는 주출입구·큰길 쪽에서 로드뷰를 먼저 찾습니다. 그곳에 로드뷰가 없으면 예전처럼 가장 가까운 곳에서 찾습니다.",
    "로드뷰를 직접 드래그해서 둘러본 뒤에는 화면이 멋대로 다시 돌아가지 않습니다. 로드뷰에서 다른 위치로 옮겨 다녀도 미니맵의 카메라와 파란 시야각 부채꼴이 함께 따라갑니다.",
  ] },
  { ver: "2027.01.02.4", date: "2027-01-02", title: ".91 — 건축물대장 층수 바로잡기 · 외관 로드뷰 방향 미니맵 · 공식 서식 모양 정리 · 주소 검색 창 · 확인·설명서 빨라진 열기", items: [
    "아파트 단지 건축물대장 요약의 규모·층수가 '지상 0층'으로 나오던 문제를 고쳤습니다. 이제 같은 단지 동들의 표제부를 함께 살펴 실제 최고층과 지하 층수를 보여 줍니다.",
    "매물분석 건물 탭의 외관 로드뷰 오른쪽 위에 매물 위치 미니맵을 추가했습니다. 매물 핀과 지금 바라보는 방향·범위를 나타내는 파란 부채꼴이 로드뷰를 돌리면 실시간으로 함께 움직입니다.",
    "건축물대장·토지대장 보기 창을 실제 발급본과 같은 가로 A4 공식 서식 모양으로 다듬었습니다. 칸과 선, 글씨 위치, 쪽수 표기, 층별 구분(주1·부1)과 층 순서, 소유자 현황 네 칸, 두 쪽 구성이 발급본과 같습니다.",
    "토지대장·임야대장도 같은 가로 A4 크기로 맞추고, 공유 토지는 공유지연명부를 함께 보여 줍니다.",
    "매물관리 주소 검색 창을 자체 검색 창으로 바꿨습니다. 도로명·지번·건물명으로 찾아 도로명주소·지번주소·우편번호를 보여 주고, 아래 안내 문구는 없앴습니다.",
    "매물 상세에서 확인·설명서나 거래계약서를 열 때 공적 자료를 더 빠르게 불러옵니다. 꼭 필요한 토지·건물 기본 정보만 받아 오도록 바꿨습니다.",
  ] },
  { ver: "2027.01.02.3", date: "2027-01-02", title: ".90 — 공장·창고 건물값 계산 바로잡기 · 추정가 산정 기준 안내 정리", items: [
    "공장·창고의 건물값을 새로 짓는 공장·창고 공식 단가(공장 평당 348.2만원, 창고 평당 284.6만원)로 계산하도록 고쳤습니다. 상가 단가를 쓰던 때보다 건물값이 현실에 가깝게 줄어듭니다.",
    "공시지가보다 낮게 계산되던 토지값은 공시지가만큼은 최소로 잡고, 나머지를 건물값으로 옮겨 토지·건물 금액의 합이 추정가와 그대로 맞도록 했습니다.",
    "추정가 산정 기준 창의 별도 항목 안내에서 어려운 수식과 긴 설명을 덜어 내고 누구나 읽을 수 있는 3~4줄로 정리했습니다. 반경 확장·비교 건수·제외 건수·참고 안내는 짧은 한 줄씩 그대로 보여 드립니다.",
  ] },
  { ver: "2027.01.02.2", date: "2027-01-02", title: ".89 — 유사거래 500m 일치 · 건물 탭 외관 로드뷰 · 법무부 표준 임대차계약서 · 확인·설명서 체크박스 · 팝업 최대화 버튼 정리", items: [
    "유사거래 아파트 탭이 실제 반경 500m 안의 거래와 단지만 보여 드립니다. 지도 500m 점선 원·목록·번호 핀·표시 거리가 모두 같은 기준으로 맞습니다.",
    "매물 탭 단지 내 상가에서 필터 위 안내·연면적·입점 업체 목록을 덜어 냈습니다(입점 업체는 건물 탭에 있음). 단지 인근 상가 매물은 반경 500m까지 찾고 지도에 500m 원으로 표시합니다.",
    "건물 탭 맨 위에 외관 로드뷰를 추가했습니다. 건물 탭을 열 때만 불러오므로 첫 조회 속도에는 영향이 없고, 로드뷰가 없는 곳은 안내 문구만 보여 줍니다.",
    "거래계약서가 임대차일 때 법무부 표준계약서로 열립니다. 주택은 주택임대차 표준계약서(2023.10.6 개정), 상가·공장·창고는 상가건물 임대차 표준계약서(2026.5.12 개정), 매매는 기존 공인중개사법 시행령 제22조 서식을 씁니다.",
    "표준계약서에 당사자·물건 표시·보증금·차임·관리비·계약기간·수리·특약·법적 확인사항·서명란이 공식 순서대로 들어 있고, 자동 채우기와 인쇄·PDF 저장이 그대로 됩니다.",
    "확인·설명서 네 서식에서 눌리지 않던 빈 체크칸(□)을 모두 실제 체크박스로 바꿨습니다. 투기지역·난방·배수·경비·입지조건을 직접 체크해 저장할 수 있고, 두 번 나오던 항목은 한 번만 보입니다.",
    "확인·설명서 입력 화면의 글자를 본문 크기로 키워 읽기 편하게 했습니다. 인쇄·PDF 저장 시 A4 쪽 나눔과 서식 배치는 그대로 유지됩니다.",
    "매물 상세를 비롯한 모든 팝업에서 최대화 버튼이 두 개로 보이던 문제를 고쳤습니다. 어두운 화면에서도 옆 닫기 버튼과 같은 톤으로 또렷하게 보입니다.",
    "사업성 분석 리모델링 3D 조감도에 합정동 52의 A동과 B동이 모두 표시되고, 아래 3D 단면도도 선택한 동의 실제 건물 모양으로 그려 위 조감도와 똑같이 맞춥니다.",
    "업데이트 이력의 모든 안내 문장을 어려운 개발 용어 없이 누구나 읽기 쉬운 말로 다시 정리했습니다.",
  ] },
  { ver: "2027.01.02.1", date: "2027-01-02", title: ".88 — 건축물대장·토지대장 공식 서식에 맞춤 · 유사거래 위치 표시 개선 · 리모델링 3D 실제 건물 모양 · 화면 정리", items: [
    "유사거래에서 지번과 단지명이 다 있는 거래는 지도 번호 핀으로 위치를 보여 주고, 지번이 가려진 거래에만 `위치 비공개`를 표시합니다. 아파트 목록의 불필요한 `참고 · 인근 단지` 배지도 없앴습니다.",
    "아파트 유사거래 탭에도 단지 내 상가 탭처럼 반경 500m 점선 원을 표시합니다.",
    "건축물대장과 토지대장 보기 화면을 법제처 공식 서식과 직접 대조해 맞췄습니다. 건축물 현황은 지하부터 위층 순서로, 소유자 현황은 성명·주소·지분·변동내역 4칸으로 보여 줍니다.",
    "건물이 한 동뿐이면 불필요한 동 선택 탭을 숨기고, 서식 바깥에 있던 참고 배지와 안내 상자를 정리해 서식만 깔끔하게 보이도록 했습니다.",
    "사업성 분석 리모델링 3D가 대상 건물의 실제 모양(합정동 52의 A동·B동)을 그대로 그리고, 늘린 층은 그 모양 위로만 올립니다. 실제 도면 정보를 못 받은 필지만 예전 축소 도형으로 보여 줍니다.",
    "리모델링 동 선택에서 `전체` 버튼을 없애고 A동·B동만 보여 주며, 위에 대지 전체의 연면적·건폐율·용적률을 한 줄로 고정 표시합니다.",
    "행위제한 카드에서 어려운 시행일·개정 표기와 긴 인터넷 주소를 없애고, 조례 이름과 법제처 원문 버튼, 조문·별표 표시만 남겼습니다.",
    "세금 계산 창의 양도소득세 산출 항목에서 중복 요약 줄과 중복 글자를 없애고, 표 글자를 본문 크기로 키웠습니다.",
  ] },
  { ver: "2027.01.01.21", date: "2027-01-01", title: ".87 — 유사거래 위치 표시 · 좁은 화면의 평형별 시세표 · 건물 동별와 대장 실데이터 · 리모델링 동별 표시", items: [
    "거리와 단지명이 있는 유사거래가 `위치 비공개`로 뜨던 문제를 고쳐, 같은 단지의 다른 거래나 단지 정보를 이용해 지도 번호 핀으로 보여 줍니다.",
    "시세 탭의 평형별 추정시세 표가 좁은 화면에서도 잘리지 않게 정리하고, 표 아래 겹쳐 보이던 안내를 없앴습니다.",
    "건물 탭에서 위쪽 동별 현황의 동을 고르면 아래 층별현황·입점 업체도 같은 동으로 함께 바뀝니다.",
    "건축물대장·토지대장 보기를 실제 건축물대장·공적 자료 값(건물ID·높이·지붕·주차·승강기·허가일 등)으로 채워 `미제공`을 줄였습니다. 다동 건물은 동을 골라 동별 대장을 볼 수 있습니다.",
    "리모델링에서 동을 바꾸면 3D 단면도·합계·층별 용도가 모두 그 동 기준으로 바뀝니다. 대장 용도가 정비공장·창고인 건물은 공장·창고 기준으로 안내합니다.",
  ] },
  { ver: "2027.01.01.20", date: "2027-01-01", title: ".86 — 공장·창고 시세 찾기 범위 확대 · 배지 글자 크기 정리 · 건축물대장 원본 자료 연결", items: [
    "공장·창고 추정시세는 반경 500m 안에 비교할 거래가 2건이 안 되면 1km, 2km까지 넓혀 찾습니다. 찾은 범위를 화면에 정직하게 표시하고, 그래도 부족하면 산정을 보류합니다.",
    "배지·태그·작은 보조 버튼의 글자를 본문보다 작게 전용 크기로 맞춰, 배지가 제목보다 커 보이던 문제를 없앴습니다.",
    "건축물대장 보기 창이 국토교통부 건축물대장 원본 자료를 직접 불러와 동별 용도·면적·전유부·허가 이력을 채웁니다. 다시 열면 더 빠르고, 원본을 못 받으면 기존 자료로 대신합니다.",
  ] },
  { ver: "2027.01.01.19", date: "2027-01-01", title: ".85 — 평형별 최근 실거래 · 새로고침 버튼 위치 · 두 화면 언어 설정 연동 · 토지이용계획 안내 · 글자 크기 통일", items: [
    "건물 탭의 최근 실거래가 위에서 고른 평형과 같은 거래만 보여 주도록 고쳤습니다. 그 평형 거래가 없으면 안내 문구를 보여 줍니다.",
    "부동산 유형 배지를 보기 쉬운 노란 계열로 되돌리고, 새로고침 버튼을 조회 버튼 바로 옆으로 옮겼습니다.",
    "매물분석 화면에도 매물관리와 같은 언어 선택 버튼을 추가해 두 화면의 언어 설정이 이어집니다.",
    "토지이용계획 안내에서 중복 표기를 없애고, 한 줄 판단 요약과 쉬운 용어 설명을 추가했습니다.",
    "화면 전체의 글자 크기를 한 체계로 맞추고, 세금 계산 창의 기준 안내를 짧은 버튼으로 정리했습니다.",
  ] },
  { ver: "2027.01.01.18", date: "2027-01-01", title: ".84 — 공장·창고 매각가 바로잡기 · 3D 주차칸 · 통건물 여러 동 표시 · 보기 버튼 통일", items: [
    "공장·창고 매각가 계산에서 주용도가 공장·창고가 아닌 주변 건물 거래를 빼, 합정동 52의 예상 매각가가 현실적인 값으로 나오게 했습니다.",
    "공장·창고의 층별 용도는 공장(350㎡당 1대)·창고(400㎡당 1대) 기준만 보여 줍니다.",
    "3D 조감도에서 옥외 주차칸이 대지 끝으로 밀려 안 보이던 문제를 고쳐, 건물 옆 마당 안쪽에 잘 보이게 표시합니다.",
    "2동 이상인 건물은 건물 탭 동별 탭, 사업성 분석 층별 정보, 3D 조감도에서 모든 동을 함께 보여 주고 선택한 동을 진하게 표시합니다.",
    "리모델링 가정치 설정 제목 줄에서 글자가 잘리던 문제를 고치고, 모든 `보기` 버튼을 파란 바탕·흰 글씨로 통일했습니다.",
  ] },
  { ver: "2027.01.01.17", date: "2027-01-01", title: ".83 — 자동차 관련 건물 분류 · 공장·창고 사업성 분석 추가", items: [
    "건축물대장 주용도에 자동차 관련 시설이 있는 건물은 이제 공장·창고로 분류합니다.",
    "사업성 분석에 공장·창고 대안을 추가했습니다. 용도지역상 공장·창고가 가능한 땅에서만 나오고, 상가·주거 대안과 섞이지 않게 정리했습니다.",
    "공장·창고 주차 기준(공장 350㎡당 1대·창고 400㎡당 1대)과 용도지역 층수 상한을 따르며, 건축비·매각가는 공장·창고 거래 자료나 공식 신축단가표를 근거로 참고치임을 표시합니다.",
    "리모델링·용도변경의 법정 기준 건폐율 계산을 바로잡아 잘못된 초과 경고가 뜨지 않게 했습니다.",
  ] },
  { ver: "2027.01.01.16", date: "2027-01-01", title: ".82 — 용도지역별 법정 층수 상한 적용 · 신축급 건물 안내", items: [
    "용도지역에 따른 법정 층수 상한을 적용했습니다. 제1종일반주거·녹지·관리지역은 4층 이하이며, 필로티 1층도 층수에 포함합니다.",
    "용도지역 기준 표시줄과 통합 리포트에 어느 법령 근거인지 함께 표시하고, 층수 제한이 없는 용도지역은 제한 없음으로 안내합니다.",
    "사용승인 15년 미만의 새 건물은 철거·신축을 기본 선택에서 풀어, 현실적으로 권하기 어려운 철거를 먼저 권하지 않게 했습니다.",
  ] },
  { ver: "2027.01.01.15", date: "2027-01-01", title: ".81 — 상가 호실별 월세 정확 · 주변 상가 매매 참고 · 수익률 표시 통일 · 글자 크기 통일", items: [
    "단지 내 상가 월세가 호실마다의 전용면적을 반영해 계산됩니다. 같은 층이라도 좁은 호실과 넓은 호실의 금액이 다르게 나옵니다.",
    "상가 매매 시세는 이 필지 거래나 호가가 없으면 반경 500m 주변 상가 매매 실거래를 참고하고 그 사실을 표시합니다.",
    "종합 대안 비교와 매도 정산의 보유·처분 칸 모양을 통일하고, `그냥 매도`라는 이름을 `매도 정산`으로 바꿨습니다.",
    "화면 전체의 글자 크기를 한 체계로 통일해 어디서나 같은 크기로 보입니다.",
  ] },
  { ver: "2027.01.01.14", date: "2027-01-01", title: ".80 — 대안 비교 경고 정리 · 리모델링 지하층 시세 · 글자 크기 조정", items: [
    "추천안·대안 비교의 경고 안내를 바로잡아, 처분과 보유를 함께 보고 정말 손실일 때만 경고하도록 했습니다.",
    "종합 대안 비교의 매도 정산·리모델링 칸을 각각 처분 시와 보유 시 내용으로 나눠 보기 쉽게 정리했습니다.",
    "리모델링 후 지하 1층 월세가 실제 주변 지하 상가 시세 대신 임의 비율로 줄던 문제를 고쳐, 지상층과 같은 방식으로 실제 시세를 반영합니다.",
    "종합 대안 비교와 통합 리포트 글자를 한 단계 줄여 한눈에 더 많이 들어오게 했습니다.",
  ] },
  { ver: "2027.01.01.13", date: "2027-01-01", title: ".79 — 가장 수익 좋은 층수 추천 · 대안 판정 정리 · 분양가 근거 바로잡기", items: [
    "추천 층수 자동 설계가 화면에서 층수를 직접 바꿨을 때와 같은 계산을 쓰도록 하나로 묶어, 처음 열었을 때 가장 수익이 좋은 층수가 나옵니다.",
    "종합 대안 비교에서 처분은 손해여도 보유 수익이 좋으면 수익 나는 안이 없는 것으로 잘못 뜨던 문제를 고쳤습니다.",
    "다세대 분양 평당가를 주변 토지 거래가 아니라 연립·다세대 전용면적 실거래에서 구해, 예상 분양가가 실제와 맞게 나옵니다.",
  ] },
  { ver: "2027.01.01.12", date: "2027-01-01", title: ".78 — 몇 평 기준을 공급면적으로 통일 · 단면도 세대수·호실 번호 · 지도 폭 조절", items: [
    "몇 평이라고 할 때는 실무처럼 공급면적 기준으로 표시하고(`세대당 전용 11.6평 · 공급 약 14.2평`), 전용률은 도움말에만 남겼습니다.",
    "다세대·다가구 단면도에 층별 세대 수와 세대당 면적을 표시하고, 3D 단면도에 호실 번호(201호·202호…)를 띄웁니다.",
    "메인 지도 왼쪽 정보 패널과 지도 사이 경계를 드래그해 폭을 조절할 수 있습니다.",
    "3D 조감도를 전체 화면으로 볼 때 캔버스와 닫기 버튼이 잘리던 문제를 고쳤습니다.",
  ] },
  { ver: "2027.01.01.11", date: "2027-01-01", title: ".77 — 주차칸과 기둥 배치 · 1층 단면도 대지 경계선", items: [
    "옥외 주차칸은 대지 안쪽·건물 밖에, 필로티 주차칸은 1층 안쪽·기둥과 코어 밖에 놓이도록 실제 위치를 검증해 그립니다.",
    "1층 단면도에도 항공 3D와 같은 대지 경계선을 그려 주차칸과 건물 배치를 한눈에 볼 수 있습니다.",
    "1층 단면도에서 큰 주차 라벨이 주차칸을 가리던 문제를 고쳐, 위쪽 표시와 아래 안내 줄로 옮겼습니다.",
    "필로티 기둥을 빠짐없이 세우고 주차칸이 기둥을 피해 배치되도록 했습니다.",
  ] },
  { ver: "2027.01.01.10", date: "2027-01-01", title: ".76 — 단지 내 상가 매매·전세·월세 탭 정리", items: [
    "단지 내 상가 시세를 아파트와 같은 매매·전세·월세 세 탭으로 통일했습니다.",
    "매매 탭은 실제 상가 매매 실거래가 있으면 그 가격으로, 없으면 주변 상가 매매 호가로 참고가를 보여 주고, 둘 다 없으면 숫자를 만들지 않고 안내합니다.",
    "전세 탭은 전세 호가가 없으면 상가는 보통 보증금·월세·권리금으로 거래된다고 안내합니다.",
  ] },
  { ver: "2027.01.01.9", date: "2027-01-01", title: ".75 — 필로티+마당 함께 쓰는 주차 · 자동 맞춤 평형 · 리포트 일치", items: [
    "1층 필로티와 남는 마당 옥외 주차를 함께 쓰는 혼합 주차를 추가했습니다. 실제 배치 가능한 칸 수를 각각 세어 겹치지 않게 합칩니다.",
    "주차 한도로 세대 수가 정해지면 남는 전용 면적을 세대당 면적에 자동으로 나눠 버려지는 면적을 줄입니다.",
    "통합 리포트에도 세대 구성·자동 맞춤 평형·혼합 주차를 화면과 똑같이 반영했습니다.",
  ] },
  { ver: "2027.01.01.8", date: "2027-01-01", title: ".74 — 가장 수익 좋은 층수 자동 설계 · 종합 대안 비교 개편 · 양도세 창 정리", items: [
    "철거·신축 기본 설계가 가장 수익률이 높은 층수를 먼저 추천하도록 바꿨습니다. 층수는 언제든 직접 바꿀 수 있습니다.",
    "종합 대안 비교 표를 대안·규모·추가 투입·처분 시·보유 시 5칸으로 정리하고 금액을 보기 좋게 반올림했으며, 수익은 파랑·손실은 빨강으로 표시합니다.",
    "통합 리포트를 2단계 화면과 똑같은 표와 결론으로 맞췄습니다.",
    "사업성 분석 창은 1단계에서는 원래 크기로 열고, 2·3단계로 들어가면 자동으로 최대화됩니다.",
    "양도세 상세 계산 창에 등기부 접기 영역을 추가하고 합계 칸이 항상 또렷하게 보이도록 고쳤습니다.",
  ] },
  { ver: "2027.01.01.7", date: "2027-01-01", title: ".73 — 양도세 창 정리 · 매도가 바꾸면 취득가 재계산 · 상가 호실 시세 정리", items: [
    "양도세 상세 계산 창의 산출 근거를 접었다 펼 수 있게 하고, 합계 칸을 오른쪽에 고정했습니다.",
    "매도가를 바꾸면 환산취득가액 등이 그 가격 기준으로 바로 다시 계산됩니다.",
    "건물 탭 동별 현황에서는 호실 구조·면적만 보여 주고 시세는 아래 적정 시세가 맡도록 중복을 없앴습니다.",
    "단지 내 상가를 동별로 나눠 보고, 상가 호실 시세 화면을 아파트와 같은 모양으로 통일했습니다.",
    "아주 작은 대지에서는 기계식 주차를 넣지 않도록 막고 안내합니다.",
  ] },
  { ver: "2027.01.01.6", date: "2027-01-01", title: ".72 — 세대수·분양가 계산 기준 통일 · 리모델링 가정치 · 3D 전체화면 · 모든 팝업 최대화·크기조절", items: [
    "필로티 주차 한도로 세대 수가 줄 때는 마당 옥외 주차 안도 함께 비교해 세대 수가 더 많은 안을 고릅니다.",
    "분양가·월세·준공 후 대환 한도를 세대 수와 세대당 공급면적 한 기준으로 계산합니다.",
    "건폐율·용적률이 법정 상한을 넘는 것처럼 표시되던 반올림 문제를 고쳤습니다.",
    "리모델링의 가치 상승률·월세 인상률 가정치를 직접 입력할 수 있습니다.",
    "3D 전체화면 컨트롤 바 잘림을 고치고, 공시지가 추이 그래프를 보기 좋은 모양으로 되돌렸습니다.",
    "모든 팝업·창에 최대화/원래 크기, 모서리 크기 조절, 제목줄을 잡고 이동하는 기능을 넣었습니다.",
  ] },
  { ver: "2027.01.01.5", date: "2027-01-01", title: ".71 — 시·도 중개보수 조례 · 2027년 세법 · 등기부 공유지분 · 취득가액 자동 추정 · 하단 대안 비교", items: [
    "전국 시·도 주택 중개보수 조례를 현행 기준으로 반영해, 필지가 있는 지역의 상한 요율을 적용합니다. 사무소 소재지가 다르면 사무소 기준 조례를 씁니다.",
    "2027년 1월 1일 시행 세법(다주택 중과 완화 일정 등)을 세금 계산에 반영했습니다.",
    "등기부 공유지분을 정밀하게 읽어 지분 합계가 100%가 아니면 빨간 경고를 띄우고, 같은 사람의 토지·건물 양도소득은 합산해 계산합니다.",
    "취득가액을 모르면 공시지가 이력으로 자동 추정해 조용히 0원으로 계산되는 일을 막았습니다.",
    "어느 목적 탭에서도 화면 아래에 종합 대안 비교(매도·리모델링·신축 안)를 같은 기준으로 나란히 볼 수 있습니다.",
  ] },
  { ver: "2027.01.01.4", date: "2027-01-01", title: ".70 — 주인 수익·수익률을 땅값까지 반영한 실제 기준으로 통일 · 리모델링 세부 용도·주차·3D 건폐율", items: [
    "주인(기존 소유) 신축 화면의 수익을 땅값까지 반영한 실제 순이익과 실제 순수익률로 통일하고, 회수 현금도 함께 보여 줍니다.",
    "신축 화면 위쪽의 중복 경고·비교 줄을 정리해 꼭 필요한 안내만 남겼습니다.",
    "리모델링 층별 용도를 세부 용도(소매점·일반음식점·사무소·학원 등)로 고를 수 있고, 층별 법정 분류와 주차 기준을 실시간 표시합니다.",
    "리모델링 증축 주차는 늘어난 면적에만 기준을 적용해, 필요 이상으로 잡히던 주차 대수를 바로잡았습니다.",
    "리모델링 3D가 대상 건물을 건축면적 비율에 맞게 그려 남는 마당이 보이게 했고, 리모델링 수익률 계산 오류를 고쳤습니다.",
  ] },
  { ver: "2027.01.01.3", date: "2027-01-01", title: ".69 — 주소 조회 결과 통일 · 주인 신축 손익을 두 줄로 분리 · 신축 판정 안내", items: [
    "조회 버튼과 새로고침이 서로 다른 값(17.7억↔17.4억)을 보이던 문제를 고쳐, 어느 경로로 조회해도 같은 값이 나옵니다.",
    "주인 신축 화면의 개발이익을 `매각 후 회수 현금`과 `실제 순이익(땅값 차감)`으로 나눠 보여 주고, 손해면 빨간색으로 표시합니다.",
    "신축해도 되는지 바로 알 수 있도록 신축 판정 안내와 이유를 보여 줍니다.",
  ] },
  { ver: "2027.01.01.2", date: "2027-01-01", title: ".68 — 서울·대구·인천·대전·세종·제주 건축 조례 반영 · 다가구 공지 분리", items: [
    "서울·대구·인천·대전·세종·제주 건축 조례의 대지 안 공지와 일조권 기준을 추가해, 부산과 함께 7개 시·도에서 관할 조례를 자동으로 찾습니다.",
    "조례에 공지·일조 수치가 없는 지역은 기본 기준을 쓰고, 조례 미확인 지역이라고 안내합니다.",
    "다가구주택의 공지 거리를 단독주택과 따로 정한 조례를 반영했습니다.",
  ] },
  { ver: "2027.01.01.1", date: "2027-01-01", title: ".67 — 법 규정에 맞춘 사업성 분석 숫자 정리", items: [
    "1층 필로티 주차장 면적을 연면적·용적률에서 빼고, 남는 용적을 다른 층에 다시 나눠 계산합니다.",
    "대지 안 공지와 일조권 거리를 지자체 건축조례 값으로 적용하고, 인접 대지경계선과 도로 경계를 구분합니다.",
    "다가구·다세대는 필로티 주차장을 두면 지상 5층(주거 4층)을 기본으로 추천합니다.",
    "주차 대수·건폐율·용적률·가능 용도 판정을 법 조문과 조례에 맞게 다듬었고, 확인되지 않은 값은 임의로 쓰지 않고 보류합니다.",
    "공동주택 리모델링은 사용승인 15년 이상과 세대수·면적 한도를 확인해 보여 줍니다.",
  ] },
  { ver: "2026.12.31.20", date: "2026-12-31", title: ".66 — 다세대·다가구 1층 필로티는 주택 층수에서 제외 · 주차 모자라면 세대 수 조정", items: [
    "다세대·다가구는 1층을 필로티 주차장으로 쓰면 그 층을 주택 층수에서 빼 지상 5층(주거 4층)까지 설계합니다.",
    "법정 주차가 필로티 자리보다 많으면 기계식 주차로 가지 않고 세대 수를 줄여 필로티 안에서 맞춥니다.",
    "그래도 모자라는 작은 필지는 세대 수 조정 불가 경고를 표시합니다.",
    "리모델링의 지하 1층 용도에서는 주택을 고를 수 없게 했습니다(법령상 지하층 거실 금지).",
  ] },
  { ver: "2026.12.31.19", date: "2026-12-31", title: ".65 — 설정 불러오기 오류 수정 · 주소 표기가 달라도 같은 조회 결과", items: [
    "지도 첫 진입 때 사무소 설정을 불러오지 못해 사무소 위치로 지도가 이동하지 않던 오류를 고쳤습니다.",
    "같은 필지를 주소 표기를 조금 다르게 입력해도 같은 조회 결과를 보여 줍니다.",
    "공시지가 응답이 비어 있을 때는 자료 없음으로 단정하지 않고 조회 실패로 처리해 추정시세가 조용히 바뀌지 않게 했습니다.",
  ] },
  { ver: "2026.12.31.18", date: "2026-12-31", title: ".64 — 새로고침 값 고정 · 일부 자료가 빠지면 추정시세 보류 · 조회 결과 오래 보관", items: [
    "새로고침이 일반 조회와 다른 추정시세를 보이던 문제를 고쳐, 항상 같은 값을 보여 주고 더 빠르게 열립니다.",
    "비교사례 건축물대장·공시지가 조회가 실패해 일부 자료가 빠지면 추정시세를 확정하지 않고 다시 조회하도록 안내합니다.",
    "조회 결과를 서버에 12시간 보관해 서버가 새로 시작된 뒤에도 첫 조회가 빠릅니다.",
    "관리자 화면 가입 경로에 연결된 로그인 수단을 모두 표시합니다(예: 이메일·네이버).",
  ] },
  { ver: "2026.12.31.17", date: "2026-12-31", title: ".63 — 전국 8개 시·도 주차장 조례 반영", items: [
    "서울·부산·대구·인천·전남광주·대전·세종·제주의 주차장 조례 설치기준을 반영해 사업성 분석 주차 대수를 더 정확하게 계산합니다.",
    "기준을 확인하지 못한 지역은 기본 법령 기준을 적용하고 미확인 지역으로 표시합니다.",
  ] },
  { ver: "2026.12.31.16", date: "2026-12-31", title: ".62 — 면적 단위 중복 표기 정리 · 매각가 교차검증 · 개인정보 암호화", items: [
    "평 모드에서 `39.1평(39.1평)`처럼 같은 단위가 두 번 나오던 표기를 고쳐, 괄호 안에는 다른 단위만 표시합니다.",
    "임대형 예상 매각가를 원가법 70%, 수익환원법 30%로 교차검증해 더 현실적인 값으로 계산합니다.",
    "비공개 메모·임대인·임차인 연락처·회원 정보를 암호화해 저장하고, 로그인 세션도 원래 값을 남기지 않고 안전하게 보관합니다.",
  ] },
  { ver: "2026.12.31.15", date: "2026-12-31", title: ".61 — 층별 정보 왼쪽 층 목록 스크롤 복구 · 좁은 화면 대안 비교 카드형", items: [
    "층별 정보 전체 보기에서 왼쪽 층 목록이 잘리고 스크롤되지 않던 문제를 고쳐, 지하층까지 내려가며 볼 수 있습니다.",
    "추천안·대안 비교 표가 갤럭시 폴드 펼침 같은 좁은 화면에서 찌그러지지 않고 카드형으로 바뀌어 보입니다.",
  ] },
  { ver: "2026.12.31.14", date: "2026-12-31", title: ".60 — 리모델링 대장 자동 입력 · 3D 벽체 복구 · 주차·매각가·면적 표시 정리", items: [
    "리모델링을 처음 열면 건축물대장의 층별 용도·면적을 읽어 각 층 프로그램을 자동으로 채웁니다.",
    "리모델링 3D에서 중간 층 벽체가 사라지던 문제를 고치고, 기존 주차는 대장 값 그대로 보여 줍니다.",
    "30년 이상 노후 건물은 수직증축을 1층 늘리는 것을 권장 범위로 안내하고, 2층 이상 늘리면 경고합니다.",
    "예상 매각가에 수익환원법 교차검증을 반영하고, 면적 표시를 선택한 단위(평/㎡)로 통일했습니다.",
    "지하가 없는 건물에는 3D 지하 박스가 그려지지 않게 했고, 좁은 화면에서는 대안 비교를 카드로 보여 줍니다.",
  ] },
  { ver: "2026.12.31.13", date: "2026-12-31", title: ".59 — 공사기간 단계별 이자 · 준공 후 대환 · 리모델링 지하층 월세·주차·3D 정리", items: [
    "공사기간을 인허가·시공·사용승인 3단계로 나눠 대출 이자를 더 현실적으로 계산합니다.",
    "준공 후 대환(장기 주택담보대출로 갈아타기)을 대출 설정에 추가해 월 이자와 월 순수익을 보여 줍니다.",
    "지하 1층 상가를 켤 때 윗층 월세가 갑자기 두 배로 뛰던 문제를 고쳤습니다.",
    "상가·상가주택의 용적률 상한 제한을 풀어 용도지역에서 허용되는 최대 용적률까지 설계됩니다.",
    "3D 단면도의 필로티 기둥·주차칸 배치와 닫기 버튼 잘림을 고치고, 리모델링 층별 정보를 신축과 같은 모양으로 통일했습니다.",
  ] },
  { ver: "2026.12.31.12", date: "2026-12-31", title: ".58 — 등기부로 기존 대출 평가 · 신축비 단가 표시 · 입력 자동 저장 · 화면 정리", items: [
    "주인(기존 소유자)이 등기부등본을 올리면 기존 대출 원금을 추정해 사업성 분석에 반영합니다.",
    "주인도 매수인처럼 토지담보대출과 건축대출을 기본 비율(70%)로 자동 설정합니다.",
    "상세 입력값이 자동 저장되어 창을 다시 열거나 PC↔폰에서 같은 계정으로 열면 바로 이어집니다.",
    "사업성 분석 창의 중복 제목·버튼을 정리하고, 완료 안내에서 어려운 개발 용어를 뺐습니다.",
    "평 모드의 단면도·합계·요약 표시를 평을 먼저 보여 주는 형식으로 통일했습니다.",
  ] },
  { ver: "2026.12.31.11", date: "2026-12-31", title: ".57 — 3D 버튼 가독성 · 주차칸 정렬 · 앞 상가+뒤 필로티 주차", items: [
    "3D 화면 위 버튼을 흰 바탕·진한 글씨로 바꿔 어두운 배경에서도 또렷하게 보이게 했습니다.",
    "주차칸이 건물 벽면에 나란히 정렬되도록 고쳐, 4대 중 일부가 보이지 않던 문제를 해결했습니다.",
    "앞쪽 도로와 뒤쪽 골목이 모두 있는 필지는 1층을 앞 상가와 뒤 필로티 주차로 나눠 설계합니다.",
  ] },
  { ver: "2026.12.31.10", date: "2026-12-31", title: ".56 — 기본 대출 자동 설정 · 실무 가산금리 안내", items: [
    "사업성 분석에서 대상자(주인·매수인)에 맞는 기본 대출 비율과 금리를 자동으로 채워 줍니다.",
    "대출 제목 옆 도움말에 기준 금리, 실무 가산금리, 대출 비율 기준을 설명합니다.",
    "비율·금리를 직접 바꾸면 즉시 다시 계산됩니다.",
  ] },
  { ver: "2026.12.31.9", date: "2026-12-31", title: ".55 — 동→층→호실 선택 · 주차대수 자동 입력 · 매수(임차인) 정보 · 3D 일조권 오류 수정", items: [
    "여러 동이 있는 아파트·오피스텔 매물 등록의 동·층·호실 선택을 동 → 층 → 호실 순서로 나눴습니다.",
    "아파트·오피스텔 주차 대수가 자동으로 채워지지 않던 문제를 고쳤습니다.",
    "매도(임대인) 정보에서 세입자를 빼고 소유주·대리인·공동명의로 정비하고, 거래완료 매물에서는 매수(임차인) 정보를 함께 보여 줍니다.",
    "일조권 적용 필지에서 3D 화면이 멈추던 오류를 고쳤습니다.",
  ] },
  { ver: "2026.12.31.8", date: "2026-12-31", title: ".54 — 층별 정보 정리 · 3D 조감도 통일 · 공시지가 추이 새 디자인", items: [
    "층별 정보 제목 줄의 중복 표시를 없애고, 층수 조절·법정 주차·지하 1층 상가 옵션을 한 줄로 정리했습니다.",
    "신축·리모델링 3D 제목과 버튼을 통일하고, 버튼을 3D 화면 오른쪽 위로 옮겼습니다.",
    "토지 탭 공시지가 추이를 비비맵만의 깔끔한 막대·추세 디자인으로 새로 만들었습니다.",
  ] },
  { ver: "2026.12.31.7", date: "2026-12-31", title: ".53 — 매물관리 전체 버튼 · 조회 중 표시 · 입주가능일·주차 입력 개선 · 매도 정보", items: [
    "매물관리에서 전체 버튼을 눌러도 이전 주소가 남던 문제를 고쳤습니다.",
    "매물 등록 조회 중에는 흐린 창과 진행 표시로 바뀌어, 버튼 글자만 바뀌는 답답함을 없앴습니다.",
    "입주가능일을 즉시·협의·날짜 지정 버튼으로, 주차대수를 선택 목록으로 바꿔 입력을 쉽게 했습니다.",
    "매물 등록에 매도(임대인) 정보 칸을 추가했습니다.",
    "3D 배치를 일조권·경계 이격 기준에 맞춰 남쪽에 건물, 북쪽에 주차를 두는 방식으로 정리했습니다.",
  ] },
  { ver: "2026.12.31.6", date: "2026-12-31", title: ".52 — 일조권 현행 기준 · 3D 보기 버튼 정리 · 합계 4칸 · 나대지 오판 방지 · 주소 보조", items: [
    "일조권 사선제한을 현행 법령 기준(10m 이하 1.5m, 10~17m 5m, 17m 초과 높이의 1/2)으로 적용했습니다.",
    "3D 보기 버튼을 3D 화면 안으로 옮기고, 합계 표시줄을 4칸 요약으로 정리해 가로 스크롤을 없앴습니다.",
    "아래 3D 단면도에 주차 구획과 주차 표시를 넣었습니다.",
    "대형 공공·복합 건물이 토지(나대지)로 잘못 분류되던 문제를 고쳤습니다.",
    "주소 자동완성에서 번지수만 입력해도 하위 번지(예: 662-1~662-12) 후보를 보여 주고, 여러 기능을 한 곳에서 관리하도록 정리했습니다.",
  ] },
  { ver: "2026.12.31.5", date: "2026-12-31", title: ".51 — 매물관리 상하 배치 · 지도 높이 조절 · 주소 보조 · 층별 용도 추천 · 30일 보관", items: [
    "매물관리의 좁은 화면을 목록↔지도 전환 대신 위 지도·아래 매물 목록으로 바꾸고, 경계를 드래그해 높이를 조절할 수 있습니다.",
    "주소 자동완성에서 번지까지만 입력해도 하위 번지 후보를 보여 줍니다.",
    "상가·상가주택의 층별 용도를 건축물대장과 주변 상가 건물 구조를 참고해 추천합니다.",
    "기계식 주차타워가 필지 밖으로 나가지 않게 배치하고, 3D 표시를 정리했습니다.",
    "도움말 풍선을 밝게·어둡게 모드에 맞게 바꾸고, 큰 계산 자료는 30일 동안 보관해 조회를 빠르게 했습니다.",
  ] },
  { ver: "2026.12.31.4", date: "2026-12-31", title: ".50 — 조회 속도 개선 · 주변 실거래 임시 보관", items: [
    "연립·다세대 건물 실거래 조회가 다른 자료를 기다리느라 늦게 시작되던 문제를 고쳐 조회가 빨라졌습니다.",
    "주변 실거래(반경 500m)를 7일 동안 보관해 같은 동네 다른 지번을 조회하면 더 빠르게 열립니다.",
    "사무소 주변 지역의 실거래를 미리 모아 두어 첫 조회가 빨라졌습니다.",
  ] },
  { ver: "2026.12.31.3", date: "2026-12-31", title: ".49 — 안내 줄을 도움말로 정리 · 어두운 지도 타일 · 핀 터치 수정 · 양도세 표 폭", items: [
    "화면 곳곳의 출처·설명·유의사항 줄을 물음표 도움말로 옮겨 화면을 깔끔하게 했습니다.",
    "휴대폰 어두운 모드에서 지도가 밝게 보이던 문제와, 매물관리 휴대폰 범례가 빠지던 문제를 고쳤습니다.",
    "휴대폰에서 핀을 눌렀을 때 아래 지도까지 눌리는 문제를 막았습니다.",
    "양도세 소유자별 취득정보 표의 모든 열이 스크롤 없이 보이게 폭을 조정했고, 나대지의 토지·건물 분리 추정 표시를 통일했습니다.",
  ] },
  { ver: "2026.12.31.2", date: "2026-12-31", title: ".48 — 조회 속도 최적화 · 주차 조례 · 3D 필로티 · 로그인 버튼 색 수정", items: [
    "토지·실거래 자료를 동시에 불러오도록 바꿔 첫 조회가 더 빨라졌습니다.",
    "지자체 주차장 조례 별표 기준을 주차 대수 계산에 반영했습니다.",
    "3D 단면도에서 필로티 층의 벽을 없애고 기둥·코어·주차칸만 보이게 해 전체 3D와 맞췄습니다.",
    "네이버·카카오·구글 로그인 버튼에 마우스를 올려도 브랜드 색과 글씨가 유지되게 했습니다.",
    "주소 자동완성이 입력 중에도 즉시 반응하도록 빨라졌습니다.",
  ] },
  { ver: "2026.12.31.1", date: "2026-12-31", title: ".47 — 연결된 로그인 수단을 모두 표시", items: [
    "이메일로 가입한 계정에 네이버·카카오·구글을 연결하면 설정 → 내 계정에 연결된 모든 로그인 수단이 보입니다.",
    "같은 이메일로 소셜 로그인하면 기존 회원에 로그인 수단만 추가되고, 이후에는 이메일이 달라도 같은 소셜 계정으로 이어집니다.",
  ] },
  { ver: "2026.12.30.11", date: "2026-12-30", title: ".46 — 긴 안내·경고 문구를 읽기 쉽게 줄바꿈 정리", items: [
    "화면 곳곳에 길게 한 줄로 붙어 있던 안내·경고·출처 문장을 뜻 단위로 줄을 나눠 읽기 쉽게 정리했습니다.",
    "내용과 수치는 그대로 두고 보기 편하게만 다듬었습니다.",
  ] },
  { ver: "2026.12.30.10", date: "2026-12-30", title: ".45 — 법정서식 원문 일치 · 주차 계산 정리 · 도움말 고정 · 매도 정산 개편", items: [
    "매물 등록의 총 층수에 지하층을 함께 반영해 `지하 1층 / 지상 3층` 형식으로 자동 입력합니다.",
    "도움말 풍선을 고정하면 화면을 스크롤하거나 창 크기를 바꿔도 도움말이 버튼을 따라옵니다.",
    "법정서식 확인·설명서·거래계약서의 사무소 소재지가 빈칸으로 나오던 문제를 고쳤습니다.",
    "확인·설명서 네 가지 서식의 최신 개정 내용을 다시 대조하고, 거래계약서의 필수 기재사항 9가지를 빠짐없이 표시했습니다.",
    "주차면수 계산과 배치를 법령에 맞게 다듬고, 매도 정산 화면을 한눈에 읽히는 명세서 모양으로 개편했습니다.",
  ] },
  { ver: "2026.12.30.9", date: "2026-12-30", title: ".44 — 주인 토지대출 · 조례 기준 층수 · 실제 건물 단면도", items: [
    "주인 신축에서도 보유 토지를 담보로 한 토지대출을 계산해 보여 줍니다.",
    "신축 기본 추천 층수를 법정 용적률과 건폐율 기준으로 정하고, 일조권 후퇴로 줄어든 층 면적을 합계에 반영합니다.",
    "사업성 분석 단면도를 매물분석 건물 탭과 같은 실제 건물 모양으로 바꾸고, 길게 붙던 설명 줄은 도움말로 옮겼습니다.",
  ] },
  { ver: "2026.12.30.8", date: "2026-12-30", title: ".43 — 매물 등록 입력 개선 · 어두운 지도 · 도움말 통일", items: [
    "매물 특징 문구 생성을 현재 단위(평/㎡)에 맞게 고치고, 지하층이 있으면 층 표시에 함께 넣습니다.",
    "매물관리의 오래된 리포트 버튼을 없애고, 매물분석 첫 화면에서 예전 지도가 번쩍이던 문제를 없앴습니다.",
    "어두운 모드에서 지도 기본 도로 지도만 어둡게 바꾸고, 빨간 핀·필지 경계·배지는 원래 색을 유지합니다.",
    "화면 전체의 물음표 도움말을 같은 모양·같은 조작(고정 핀)으로 통일했습니다.",
    "매물 등록의 층·호실 면적을 평/㎡ 설정과 연동하고, 방향·방/욕실 수를 선택 목록으로 바꿨습니다.",
  ] },
  { ver: "2026.12.30.7", date: "2026-12-30", title: ".42 — 사업성 분석 화면 정리 · 사업비 3단 구성 · 지하 1층 상가 · 도움말 고정", items: [
    "안별 포함 체크를 버튼 안으로 옮기고, 토지비 포함/제외 토글을 없애 주인·매수인 기준으로 자동 계산합니다.",
    "사업비를 1) 사업비 2) 자금 구조 3) 수익의 세 부분으로 나눠 보기 쉽게 정리하고, PC 창을 넓혀 주요 숫자가 한 줄에 보이게 했습니다.",
    "옥외 주차장이 실제로 주차칸이 들어가는 자리인지 계산해 배치하고, 지하 1층 상가·근생을 조건부로 추천합니다.",
    "층별 정보를 건물 단면도 모양 목록으로 바꾸고, 도움말에 고정 핀 기능을 추가했습니다.",
    "모든 화면의 작은 글씨를 키우고 긴 설명을 짧은 항목으로 나눴습니다.",
  ] },
  { ver: "2026.12.30.6", date: "2026-12-30", title: ".41 — 사업성 분석 대출 3줄 정리 · 금리 보기 · 자동 산정 근거 · 도움말", items: [
    "대출·금리 설정을 토지대출·건축대출·준공 후 대환 등 세 줄로 간단히 정리했습니다.",
    "금리 보기를 누르면 금융감독원 주택담보대출 금리를 은행별로 비교해 보여 줍니다.",
    "용도지역·법정 건폐율·용적률과 현재 안의 적용 비율을 항상 위에 표시하고, 상한을 넘으면 빨간 경고를 띄웁니다.",
    "수동 입력 패널을 없애고 모든 기본값을 자동 계산하며, 자동 산정 근거를 버튼으로 확인할 수 있습니다.",
    "작은 설명 문구를 물음표 도움말로 정리했습니다.",
  ] },
  { ver: "2026.12.30.5", date: "2026-12-30", title: ".40 — 매물분석 첫 화면 정리 · 사업성 분석 12건 정리", items: [
    "매물분석에 처음 들어와도 사직동 98-8을 임의로 조회하지 않고, 사무소 위치 → 현재 위치 → 부산시청 순으로 지도를 옮깁니다.",
    "토지이용계획의 조건부 항목은 접어 두고 필요할 때만 펼쳐 봅니다.",
    "주거·상업지역 대안에서 별도 근린생활시설을 빼고 상가·상가주택으로 통합했습니다.",
    "매도 정산 표와 세금 안내 표시를 정리하고, 리포트 문구를 고객이 읽기 쉬운 표현으로 다듬었습니다.",
  ] },
  { ver: "2026.12.30.4", date: "2026-12-30", title: ".39 — 매물관리·매물분석·사업성 분석·리포트 전 화면 통합 수정", items: [
    "매물관리 첫 화면에서 전체 매물을 한 번에 보여 주고, 매물 등록 버튼을 하나로 합쳐 1건 등록과 엑셀·CSV 일괄 등록 중 고르게 했습니다.",
    "매물분석 탭 이름을 `추정가`에서 `시세`로 바꾸고 조회가 더 빠르게 응답하도록 외부 조회를 정리했습니다.",
    "사업성 분석은 대안별 입력값을 기억하고, 비교에 포함한 대안만 비교표와 리포트에 담습니다.",
    "3D 단면도가 건물 방향에 맞춰 서고, 상가·주택·오피스텔 내부 구성을 그립니다.",
  ] },
  { ver: "2026.12.30.3", date: "2026-12-30", title: ".38 — 리포트 물건 소개 로드뷰 수정 · 휴대폰 리포트 폭 맞춤", items: [
    "리포트 첫 장 물건 소개의 로드뷰가 항상 `미제공`으로 나오던 문제를 고쳐 카카오 로드뷰를 직접 보여 줍니다.",
    "휴대폰·좁은 창에서는 리포트 미리보기가 화면 폭에 꽉 맞게 자동으로 줄어들고, 인쇄·PDF는 A4 가로 원래 크기로 출력됩니다.",
  ] },
  { ver: "2026.12.30.2", date: "2026-12-30", title: ".37 — 사업성 분석 통합 개편 · 목적별 분석 · A4 가로 통합 리포트", items: [
    "`분석·리포트`를 `사업성 분석`으로 바꾸고, 나대지·건물 등 유형에 맞는 목적만 보여 줍니다.",
    "대상자(주인·매수인)를 고르면 가능한 목적이 자동 선택되고, 목적별 탭에서 분석한 내용을 하나의 A4 가로 리포트로 묶습니다.",
    "리포트 첫 장에 위치 지도와 외관 로드뷰, 비교 요약, 결론을 담습니다.",
  ] },
  { ver: "2026.12.30.1", date: "2026-12-30", title: ".36 — 지도 핀이 경계 밖으로 밀리던 문제 · 조회 중 중복 문구 제거", items: [
    "지도를 확대·축소할 때 빨간 핀이 필지 경계 밖으로 밀리던 문제를 고쳐 필지 안쪽에 정확히 두었습니다.",
    "조회 중 중복으로 보이던 `불러오는 중` 문구를 없앴습니다.",
  ] },
  { ver: "2026.12.29.12", date: "2026-12-29", title: ".35 — 조회 중 표시 정리 · 조회 중 다른 탭 잠금", items: [
    "조회 중 표시를 큰 숫자 대신 읽기 편한 본문 크기로 바꿨습니다.",
    "조회 중 표시를 지도에서 시세 탭 안으로 옮기고, 조회가 끝날 때까지 다른 탭은 잠깁니다.",
  ] },
  { ver: "2026.12.29.11", date: "2026-12-29", title: ".34 — 탭을 누를 때만 불러오기 · 조회 후 시세 탭 자동 이동", items: [
    "처음 조회할 때 모든 탭을 미리 불러오던 것을 멈춰 첫 화면이 훨씬 빨리 열립니다.",
    "한 번 연 탭은 다시 눌러도 즉시 보이고, 조회가 끝나면 시세 탭으로 자동 이동합니다.",
  ] },
  { ver: "2026.12.29.10", date: "2026-12-29", title: ".33 — 토지 유형을 못 알아보던 문제 수정", items: [
    "토지이용계획 응답이 비고 건축물대장도 없는 토지가 유형 미확인으로 빠지던 문제를 고쳐, 공적 자료로 토지로 분류합니다.",
    "리 단위 주소에서 엉뚱한 지역으로 조회되던 문제를 고쳤습니다.",
  ] },
  { ver: "2026.12.29.9", date: "2026-12-29", title: ".32 — 층별 보증금·월세에 주변 상가 실호가 반영", items: [
    "분석·리포트의 층별 보증금·월세를 모든 층에 똑같이 나누지 않고, 1층·2층·3층 이상 주변 상가의 실제 호가를 반영합니다.",
    "층별 합계가 위 수익 숫자와 정확히 맞고, 사용한 근거를 함께 표시합니다.",
  ] },
  { ver: "2026.12.29.8", date: "2026-12-29", title: ".31 — 엑셀·CSV 매물 불러오기 좌표 자동 변환 · 추정가 안전장치", items: [
    "엑셀·CSV로 불러온 매물 중 좌표가 없는 주소를 자동으로 좌표로 바꿔 지도 핀을 채웁니다.",
    "대량 불러오기 진행률과 성공·미확인 건수를 보여 줍니다.",
    "외부 실거래 응답이 늦어 일부 자료가 빠지면 불완전한 추정가를 보여 주지 않고 다시 조회하도록 안내합니다.",
  ] },
  { ver: "2026.12.29.7", date: "2026-12-29", title: ".30 — 리모델링 3D(전/후) · 법적 증축 한도", items: [
    "리모델링·용도변경에도 철거·신축과 같은 3D 화면, 전체 보기, 층별 정보 표, 3D 단면도를 넣었습니다.",
    "늘릴 수 있는 층수 범위를 법적 기준으로 안내하고, 리포트에 리모델링 전후 3D와 근거를 담았습니다.",
  ] },
  { ver: "2026.12.29.6", date: "2026-12-29", title: ".29 — 엑셀·CSV 매물 불러오기 · 등기부 토지·건물 따로 보관 · 조회 속도", items: [
    "매물관리에 엑셀·CSV 불러오기를 추가해 파일을 올리면 열 제목을 자동으로 맞춰 여러 매물을 한 번에 등록합니다.",
    "관리자 설정을 바꾸면 이미 열어 둔 화면에도 새로고침 없이 반영됩니다.",
    "등기부등본을 토지·건물 두 칸으로 나눠 보관하고, 토지·건물 취득일이 다르면 각각의 보유기간과 취득가액으로 양도세를 계산합니다.",
    "한 번 조회한 필지는 임시 보관에서 빠르게 다시 열립니다.",
  ] },
  { ver: "2026.12.29.5", date: "2026-12-29", title: ".28 — 층별 정보·3D 단면도·전체 보기 · 상가주택 층별 용도 · 주차 가능 방식", items: [
    "3D 신축 건물 아래에 층별 정보 표와 따로 돌려 볼 수 있는 3D 단면도를 넣고, 둘 다 전체 화면으로 볼 수 있습니다.",
    "주인은 토지가·토지대출을 빼고, 매수인은 포함해 계산하며 2단계에서 직접 바꿔 비교할 수 있습니다.",
    "대지 상황상 가능한 주차 방식만 고를 수 있고, 이미 정한 건축물대장·주변 건물을 참고해 상가주택 층별 용도를 추천합니다.",
    "PPT 리포트를 핵심 요약형으로 간추렸습니다.",
  ] },
  { ver: "2026.12.29.4", date: "2026-12-29", title: "3D 마감 · 현실 층고 · 도로 표시 · 가리는 건물 투명 처리 · 3D 주차면", items: [
    "1층 층고를 실제처럼 높이고(상가 4.2m 등), 지붕 난간·층 사이 선·1층 강조를 넣어 건축 모형처럼 보이게 했습니다.",
    "3D 도로에 중앙 점선과 도로 이름을 표시하고, 신축 건물을 가리는 앞쪽 건물만 자동으로 반투명하게 바꿉니다.",
    "법정 주차 대수를 계산해 3D에 필로티·옥외·지하·기계식 주차칸을 그립니다.",
    "목적 카드나 대안을 눌러도 보던 스크롤 위치가 유지되고, 금액 입력칸을 오른쪽 정렬로 통일했습니다.",
  ] },
  { ver: "2026.12.29.3", date: "2026-12-29", title: "3D 방향 바로잡기 · 3D 바닥 실제 도로 · 휴대폰 빈 회색 박스 수정", items: [
    "3D 화면의 동서남북 방향과 태양 방향을 바로잡아, 정면·항공 시점이 실제와 같은 방향으로 보입니다.",
    "3D 바닥에 실제 도로를 깔고, 휴대폰에서 요약 줄이 거대한 빈 회색 상자로 늘어나던 문제를 고쳤습니다.",
    "어두운 모드에서 숫자 카드가 흰 배경에 흰 글씨로 안 보이던 문제를 고쳤습니다.",
  ] },
  { ver: "2026.12.29.2", date: "2026-12-29", title: "사업성 분석·리포트 통합 창 · 3D 신축 건물 · 제안서형 리포트 · 뒤로가기로 팝업 닫기", items: [
    "사이드바의 사업성 분석과 분석 리포트를 하나로 합치고, 6가지 목적을 고르면 실데이터로 자동 계산합니다.",
    "철거·신축에 무료 3D 신축 건물 뷰어를 넣고, 리포트를 제안서 수준의 PPT 모양으로 새로 만들었습니다.",
    "공동중개 대상은 집주인 연락처·비공개 메모·등기부 개인정보를 리포트와 보관함에서 완전히 뺍니다.",
    "휴대폰 뒤로가기를 누르면 페이지를 나가지 않고 가장 위에 열린 팝업만 닫힙니다.",
  ] },
  { ver: "2026.12.29.1", date: "2026-12-29", title: "토지대장·건축물대장을 법정 서식 모양 그대로", items: [
    "토지대장 보기를 공식 토지대장(산은 임야대장) 서식 모양으로 다시 만들고, 건축물대장 보기도 공식 일반·집합건축물대장 서식으로 맞췄습니다.",
    "자료가 없는 칸은 가짜 값 없이 `미제공`으로 두고, 인쇄·PDF 저장 시 A4 가로로 깔끔하게 출력됩니다.",
  ] },
  { ver: "2026.12.28.8", date: "2026-12-28", title: "토지·건물 비율 막대 복구", items: [
    "추정가 카드 아래에 토지와 건물을 나눠 추정한 금액과 비율 막대를 다시 보여 줍니다.",
  ] },
  { ver: "2026.12.28.7", date: "2026-12-28", title: "첫 조회 속도 · 토지대장·건축물대장 보기 · 행위제한 정리 · 최근 실거래 카드", items: [
    "첫 조회에서 시세 탭에 필요 없는 자료를 먼저 읽지 않게 해 조회가 빨라졌습니다.",
    "토지대장·건축물대장 보기를 공적 서식 순서로 정리하고 인쇄가 백지로 나오던 문제를 고쳤습니다.",
    "행위제한 탭을 가능·조건부·불가 건수와 함께 접었다 펼 수 있게 정리했습니다.",
    "대표 거래·매물가 카드를 최근 실거래 카드로 바꿔 최신 거래의 면적·층·거래유형을 보여 주고, 추정가와 달라진 이유를 안내합니다.",
  ] },
  { ver: "2026.12.28.6", date: "2026-12-28", title: "건물 탭 접기 정리 · 추정가 신뢰도 배지 · 유형별 맞춤 매물 등록", items: [
    "건물 탭을 건축물 대장 요약·건축 이력·층별 현황·적정 시세·등기부 순서의 접기 상자로 정리했습니다.",
    "추정가 제목 옆에 `신뢰 높음/보통/낮음` 배지로 자료의 믿음을 한눈에 보여 줍니다.",
    "매물 등록 창이 부동산 유형에 맞는 입력칸만 보여 주고, 유형을 바꿨다 되돌려도 입력값은 그대로 남습니다.",
  ] },
  { ver: "2026.12.28.5", date: "2026-12-28", title: "토지대장·건축물대장 요약본 · 정부24·세움터 바로 열기 · 글꼴 통일", items: [
    "토지 탭과 건물 탭에 토지대장·건축물대장 요약본과 정부24·세움터 바로 열기 버튼을 추가했습니다.",
    "바로 열기를 누르면 해당 주소가 복사됩니다. 요약본에는 참고용이며 법적 효력이 없다는 안내를 붙였습니다.",
    "화면 글꼴을 Pretendard로 통일하고, 토지이용계획 안에 잘못 들어 있던 사업성 분석 내용을 뺐습니다.",
  ] },
  { ver: "2026.12.28.4", date: "2026-12-28", title: "탭을 누를 때만 불러오는 방식으로 빨라진 조회", items: [
    "첫 조회에서는 시세 탭에 필요한 자료만 먼저 불러오고, 토지·건물·실거래·유사거래·매물·행위제한은 탭을 누를 때 불러옵니다.",
    "같은 필지 안에서 다른 탭을 갔다 와도 다시 불러오지 않고 바로 보여 줍니다.",
    "새로고침을 누르면 현재 보고 있는 탭부터 최신 자료로 다시 불러옵니다.",
  ] },
  { ver: "2026.12.28.3", date: "2026-12-28", title: "시세 반경 원 · 팝업 닫기 통일 · 따라하기 수정 · 토지 탭 정리", items: [
    "시세 탭 지도에 비교사례 반경 500m 점선 원을 표시하고, 다른 탭으로 가면 사라집니다.",
    "매물관리에서 전체를 본 뒤 매물을 누를 때 지도 위치가 튀던 문제를 고쳤습니다.",
    "모든 팝업의 닫기 버튼을 같은 모양으로 통일하고, 마우스로 창 크기를 조절하거나 배경을 눌러 닫히지 않게 했습니다.",
    "토지 탭을 네 단계 접기 상자로 정리하고, 유형을 알 수 없는 필지에서는 분석 대신 안내 한 줄만 보여 줍니다.",
  ] },
  { ver: "2026.12.28.2", date: "2026-12-28", title: "부동산 유형 판별 점검 · 추정가 정확도 개선", items: [
    "건물 유형 판별을 층별 면적 비중에 따라 더 정확하게 하고, `성수동2가` 같은 지번을 잘못 읽던 문제를 고쳤습니다.",
    "도로·하천·공원 같은 특수 지목 토지는 추정가를 보류하고, 너무 작은 필지·사례 부족·오래된 거래는 경고 배지로 알려 줍니다.",
    "노후 건물의 가치를 시간에 따라 더 빠르게 줄여 감가하고, 최근 거래를 더 우선 반영합니다.",
  ] },
  { ver: "2026.12.28.1", date: "2026-12-28", title: "로그인 필수 전환 · 분석 리포트 공통화 · 따라하기 개편", items: [
    "매물분석도 로그인해야 볼 수 있게 바꿨습니다. 로그인하지 않으면 로그인 화면으로 이동하고, 로그인 후 보던 곳으로 돌아옵니다.",
    "분석 리포트를 매물분석에서도 쓸 수 있게 공통으로 만들고, 30일 동안 임시 보관하는 보관함을 추가했습니다.",
    "설정의 사업자등록번호 칸을 빼고, 각 팝업에 ▶ 따라하기 버튼을 추가했습니다.",
  ] },
  { ver: "2026.12.27.15", date: "2026-12-28", title: "PPT형 PDF 분석 리포트 · 토지소유정보 · 따라하기 확장 · 주소 자동완성 정리", items: [
    "매물관리에 PPT 모양의 PDF 분석 리포트를 추가했습니다(매도자·매수자·임대인·임차인·공동중개·세무 등 6가지 대상).",
    "토지 탭의 토지소유정보를 공적 자료와 연결하고, 따라하기를 실제 입력까지 따라 하는 방식으로 넓혔습니다.",
    "주소 자동완성의 중복을 없애고, 중개사무소 검색을 더 빠르게 했습니다.",
  ] },
  { ver: "2026.12.27.14", date: "2026-12-27", title: "사업성 분석 창 확대 · 주소 실시간 자동완성 · 따라하기 체험형", items: [
    "사업성 분석 창을 넓히고 닫기 버튼으로만 닫히게 했으며, 등기부 영역을 대출 칸 위로 옮겼습니다.",
    "금액 입력칸에 천 단위 쉼표를 자동으로 넣고, 사직동 1041 호실 정보가 빠지던 문제를 고쳤습니다.",
    "매물분석 주소 검색창에 입력하는 동안 실시간 자동완성을 추가하고, 따라하기를 체험형으로 개편했습니다.",
  ] },
  { ver: "2026.12.27.13", date: "2026-12-27", title: "체험형 사용법 따라하기 · 도움말 질문 대폭 보강", items: [
    "화면을 어둡게 하고 가리킬 버튼을 비추는 체험형 따라하기를 추가했습니다(매물분석 10단계·매물관리 11단계).",
    "도움말 챗봇 질문을 크게 늘려 설정·매물관리·화면·계정·서식 등 무엇이든 물어볼 수 있습니다.",
    "새 문구를 한국어·영어·중국어·일본어로 번역해 넣었습니다.",
  ] },
  { ver: "2026.12.27.12", date: "2026-12-27", title: "유사거래 기준 안내 · 선택 필지 경계 강조 · 금리 연동 · 3D·등기부 정리", items: [
    "추정가 산정 기준 창에 비교사례 거리 조건과 필터를 쉬운 말로 설명했습니다.",
    "유사거래·매물·비교사례를 누르면 해당 필지 경계를 같은 색으로 지도에 표시합니다.",
    "금융감독원 주택담보대출 금리를 은행별로 연동하고, 신축 대출을 토지대출과 건축대출로 나눠 계산합니다.",
    "등기부등본 입력 화면을 매물분석·매물관리에서 같은 모양으로 쓰도록 통일하고, 무료 도움말 챗봇을 추가했습니다.",
  ] },
  { ver: "2026.12.27.11", date: "2026-12-27", title: "대표 건물 선정 · 면적 기준 표시 통일 · 단계별 조회 · 세금 계산 추가", items: [
    "대표 건물을 공동주택 우선, 연면적·세대수·최신 사용승인일 순으로 고르도록 정리했습니다.",
    "면적 표시에 기준(전용·대지·연면적)을 붙이고, 조회 진행을 좌표·대장·실거래 단계별로 보여 줍니다.",
    "도로 필지는 사업성 분석 대상에서 제외한다고 안내하고, 상단에 세금 계산 버튼을 추가했습니다.",
  ] },
  { ver: "2026.12.27.10", date: "2026-12-27", title: "단지 내 상가 유사거래 · 부동산 유형 안내 통합 · 반경 원", items: [
    "유사거래 탭에 아파트와 단지 내 상가 하위 탭을 추가해, 단지 주변 상가 실거래를 번호 핀과 함께 보여 줍니다.",
    "부동산 유형 표시를 화면 상단에 한 번만 표시하고, 옆 느낌표 버튼으로 판정 기준을 설명합니다.",
    "지도에 반경 점선 원(유사거래 500m·매물 700m)을 표시합니다.",
  ] },
  { ver: "2026.12.27.9", date: "2026-12-27", title: "업데이트 이력 보기 편하게 · 관리자 표시 정리", items: [
    "업데이트 이력에서 지금 펼친 버전이 파란색으로 강조되고, PC 화면의 빈 여백을 줄였습니다.",
    "관리자 화면에서 중개사 이름과 카카오 회원 번호를 함께 보여 줍니다.",
  ] },
  { ver: "2026.12.27.8", date: "2026-12-27", title: "지도 번호 핀 · 실거래 빈 화면 · 상업·업무 안내 · 조회 속도", items: [
    "단지 내 상가 실거래와 매물에 좌표를 넣어 지도 번호 핀과 목록을 서로 연결했습니다.",
    "이 필지 실거래가 없을 때 주변 거래로 대신 채우지 않고 빈 안내만 보여 줍니다.",
    "상업·업무는 매매 실거래만 공개된다는 안내를 넣고, 첫 조회와 새로고침이 더 빨라지도록 정리했습니다.",
  ] },
  { ver: "2026.12.27.7", date: "2026-12-27", title: "비비맵 아이콘 · 홈 화면 앱", items: [
    "비비맵 BB 아이콘으로 파비콘과 홈 화면 아이콘, 헤더 로고를 바꿨습니다.",
    "휴대폰 홈 화면에 추가하면 전체 화면 앱처럼 열리도록 설정했습니다.",
  ] },
  { ver: "2026.12.27.6", date: "2026-12-27", title: "PC/폰 전환 버튼 단순화 · 밝은 모드 제목 색 · 탭 분리", items: [
    "PC/폰 전환을 현재 상태를 보여 주는 버튼 하나로 바꿨습니다.",
    "밝은 모드의 제목 글자를 눈에 띄는 짙은 남색으로 통일했습니다.",
    "실거래와 매물을 각각 따로 탭으로 나눴습니다.",
  ] },
  { ver: "2026.12.27.5", date: "2026-12-27", title: "내부 구조 정리 2단계", items: [
    "화면과 기능은 그대로 두고, 프로그램 내부를 역할별로 나눠 정리했습니다.",
  ] },
  { ver: "2026.12.27.4", date: "2026-12-27", title: "내부 구조 정리 1단계", items: [
    "화면과 기능은 그대로 두고, 스타일·등기부 분석·직방 연동 부분을 별도 파일로 나눠 정리했습니다.",
  ] },
  { ver: "2026.12.27.3", date: "2026-12-27", title: "나대지 유형 오분류 수정 · 사업성 분석 창 크기 조절", items: [
    "건물이 없는 나대지를 상업·업무가 아닌 토지로 분류하고, 나대지에서는 적정 임대 시세 카드를 숨깁니다.",
    "사업성 분석 창을 마우스로 크기 조절하고 최대화·원래 크기로 바꿀 수 있습니다.",
  ] },
  { ver: "2026.12.27.2", date: "2026-12-27", title: "확인·설명서·계약서 자동 계산과 입력 개선 · 전·월세 추정 방식 정리", items: [
    "확인·설명서의 위반건축물 여부를 체크박스로 바꾸고, 입지조건·비선호시설·공시지가·취득세를 자동 조회·계산해 채웁니다.",
    "중개보수 자동 계산과 최우선변제금 계산 근거를 넣고, 거래계약서의 날짜를 달력으로 고르게 했습니다.",
    "주소 검색을 카카오 우편번호 찾기 창으로 바꾸고, 상가 탭에도 호실 선택을 추가했습니다.",
    "전·월세 시세 추정을 전세가율과 거래사례를 함께 보는 방식으로 개선했습니다.",
  ] },
  { ver: "2026.12.27.1", date: "2026-12-27", title: "법정서식 표에서 바로 입력 · 호실별 단면도 · 공급면적 기준 통일", items: [
    "확인·설명서와 거래계약서 입력창을 미리보기와 같은 표 모양으로 바꿔 표 안에서 바로 입력·체크하게 했습니다.",
    "건물 탭 동별 현황의 좌우 이동 버튼과 스크롤 문제를 고치고, 배치 순서를 모든 유형에 맞춰 통일했습니다.",
    "평수 표시를 공급면적 기준으로 통일하고, 적정 시세 단면도를 호실별로 바꿨습니다.",
    "아파트를 포함한 공동주택의 등기부 안내를 건물 탭에만 두고, 공급면적 계산 오류를 고쳤습니다.",
  ] },
  { ver: "2026.12.26.7", date: "2026-12-26", title: "확인·설명서 번호·체크박스·중개보수 자동 계산", items: [
    "확인·설명서 입력 항목에 법정서식 번호(①~⑮)를 붙여 찾기 쉽게 했습니다.",
    "시설물·벽면·환경조건 항목을 클릭 체크박스로 입력하고 인쇄에도 반영합니다.",
    "중개보수를 거래 유형과 가격에 맞춰 자동 계산합니다.",
    "아파트 건물 탭의 적정 시세에 층 → 호실 선택을 추가해 고른 호실 시세를 강조합니다.",
  ] },
  { ver: "2026.12.26.6", date: "2026-12-26", title: "화면 테마·탭 디자인 통일 · 전월세 실거래 · 등기부 즉시 분석", items: [
    "관리자 화면도 밝게·어둡게 테마가 바로 바뀌고, 탭 디자인을 모든 화면에서 통일했습니다.",
    "아파트 실거래에 직방 전세·월세 실거래를 더하고, 평형별 추정가를 공급면적 기준으로 표시합니다.",
    "매물분석에서도 등기부 PDF를 올리면 바로 분석해 주의사항을 보여 줍니다.",
    "미저장 내용이 있을 때 창을 닫으면 확인하고, 평↔㎡ 전환 시 보던 화면 상태를 유지합니다.",
  ] },
  { ver: "2026.12.26.5", date: "2026-12-26", title: "등기부 글자 인식 복구 · 업데이트 이력 정리 · 평형 전체 표시", items: [
    "등기부 한글 글자 인식이 다시 동작하도록 고쳤습니다.",
    "업데이트 이력을 한 번에 한 버전만 펼쳐지는 방식으로 정리하고, 이전 버전은 전용 상자에서 스크롤합니다.",
    "아파트 평형별 추정가를 최근 20건 제한 없이 단지 전체 평형으로 보여 줍니다.",
  ] },
  { ver: "2026.12.26.4", date: "2026-12-26", title: "사업성 분석 개편 · 전유부 호실 · 평형별 추정가 · 등기부 글자 인식", items: [
    "신축 필지의 이전 건물 실거래를 `참고 · 이전 건물`로 표시하고 추정가 계산에서는 뺍니다.",
    "사업성 분석 창을 단독(통건물)과 공동(구분) 구조로 나누고, 업데이트 이력을 보기 편하게 정리했습니다.",
    "등기부 PDF가 이미지여도 한글 글자 인식으로 소유자·근저당·전세권을 분석합니다.",
    "공동주택 전유부 호실 명세, 평형별 추정가, 동별 탭과 상가 탭을 추가했습니다.",
    "로드뷰 최대화 버튼 위치와 로드뷰 미니맵 크기 문제를 고쳤습니다.",
  ] },
  { ver: "2026.12.26.3", date: "2026-12-26", title: "매물분석·매물관리 14건 개선", items: [
    "매물관리 목록과 지도 사이 너비를 드래그로 조절하고 위치를 기억합니다.",
    "아파트 실거래·매물에 전세·월세와 동·거래유형 필터를 추가하고, 직방으로 바로 가는 링크를 붙였습니다.",
    "아파트 단지에 상가가 있으면 아파트와 단지 내 상가를 나눠 볼 수 있습니다.",
    "로드뷰 최대화 오류를 고치고, 매물 등록창 로드뷰가 매물 정면을 바라보도록 개선했습니다.",
    "알림·확인 창을 비비맵 디자인으로 새로 만들었습니다.",
  ] },
  { ver: "2026.12.26.2", date: "2026-12-26", title: "매물관리·매물분석 17건 개선", items: [
    "계약진행 매물을 계약 해지해 광고 중으로 되돌리는 기능을 추가했습니다.",
    "모든 알림·확인 창을 비비맵 디자인으로 바꾸고, 로그인 버튼에 공식 브랜드 아이콘을 넣었습니다.",
    "공동주택 적정 매매·전세·월세 시세 카드를 추가하고, 직방 빌라·오피스텔·원룸 매물을 연동했습니다.",
    "토지 필지에서는 층별 임대 추정과 주변 상가 매물을 숨기고, 주소 조회·지도 전체 보기 문제를 고쳤습니다.",
  ] },
  { ver: "2026.12.26.1", date: "2026-12-26", title: "추정가 정확도 · 도로명 주소 · 로드뷰 · 매물관리 화면 개선", items: [
    "추정가에서 자기 거래를 빼고, 노후 건물 가치 하한과 면적 유사도 보정을 넣었습니다.",
    "도로명 주소를 지번으로 바꿔 조회하고, 건축 인허가 이력(증축·용도변경 등)을 리모델링 참고로 표시합니다.",
    "로드뷰 버튼·크기조절·시야각 표시를 다듬고, 설정의 업데이트 이력을 보기 편하게 했습니다.",
  ] },
  { ver: "2026.12.25.4", date: "2026-12-25", title: "법정 서식 · 중개사무소 검색 · 이메일 인증 · 휴대폰 버튼 수정", items: [
    "확인·설명서 네 가지 서식과 거래계약서 서식을 추가했습니다.",
    "전국 중개사무소와 소속 공인중개사 검색, 회원가입 이메일 인증을 넣었습니다.",
    "휴대폰 화면 왼쪽 아래 버튼이 겹치던 문제를 고쳤습니다.",
  ] },
  { ver: "2026.12.25.3", date: "2026-12-25", title: "계정·매물 영구 저장 · 카카오 로그인 · 등기부 자동 분석", items: [
    "계정·매물·서식을 서버에 영구 저장하고, 카카오 로그인을 연결했습니다.",
    "등기부등본 PDF를 올리면 소유자·근저당·주의 권리를 자동으로 분석합니다.",
  ] },
  { ver: "2026.12.25.2", date: "2026-12-25", title: "비비맵 - 매물관리 공개(공인중개사용)", items: [
    "공인중개사용 매물관리 화면(매물 등록·수정·지도 핀·광고 문구·매물분석 연동)을 공개했습니다.",
    "관리자 화면을 함께 공개했습니다.",
  ] },
  { ver: "2026.12.25.1", date: "2026-12-25", title: "추정가 계산과 토지·건물·실거래·유사거래 탭 개편", items: [
    "적산법에 기반한 추정가와 비교사례 지도 핀을 새로 만들었습니다.",
    "개별공시지가 25년 추이 차트와 층별 임대료 추정을 추가했습니다.",
  ] },
  { ver: "2026.12.24.1", date: "2026-12-24", title: "비비맵 - 매물분석 출시 및 운영 서버 오픈", items: [
    "미니앱에서 독립 웹앱으로 바꾸고 서울 서버에서 서비스하기 시작했습니다.",
    "카카오 지도·필지 경계·토지이음·건축물대장·실거래를 연결했습니다.",
  ] },
  { ver: "2026.12.21.1", date: "2026-12-21", title: "비비 부동산 지도탐색 시작", items: [
    "사직동 지도에서 매물·실거래·공적 자료를 조회하는 비비맵의 첫 버전을 만들었습니다.",
  ] },
];

const UPD_PREV_STEP = 3;
const UPD_LATEST_MAX = 20;
function renderUpdateHistory() {
  const box = document.getElementById("updateHistoryBox");
  if (!box) return;
  let prevTotal = 0;
  let latestHtml = "";
  const prevHtml = [];
  UPDATE_HISTORY.forEach((u, i) => {
    const lines = Array.isArray(u.items) ? u.items : (u.body ? [u.body] : []);
    if (i === 0) {
      const shown = lines.slice(0, UPD_LATEST_MAX);
      const more = lines.length - shown.length;
      latestHtml = `
      <details class="upd-item latest" open>
        <summary class="upd-head"><span class="upd-ver">v${esc(u.ver)}</span><span class="upd-date">${esc(u.date)}</span><span class="upd-badge-new">최신</span>${u.title ? `<span class="upd-title">${esc(u.title)}</span>` : ""}<span class="upd-caret" aria-hidden="true">▾</span></summary>
        <ol class="upd-lines latest-scroll">${shown.map(l => `<li>${esc(l)}</li>`).join("")}</ol>
        ${more > 0 ? `<div class="field-hint" style="margin-top:6px;">최신 버전은 최대 ${UPD_LATEST_MAX}개 항목까지 표시합니다 (${more}개 더 있음)</div>` : ""}
      </details>`;
      return;
    }
    const prevIdx = prevTotal++;
    prevHtml.push(`
    <details class="upd-item upd-prev-item" data-upd-prev="${i}" data-upd-prev-idx="${prevIdx}"${prevIdx >= UPD_PREV_STEP ? " hidden" : ""}>
      <summary class="upd-head"><span class="upd-ver">v${esc(u.ver)}</span><span class="upd-date">${esc(u.date)}</span>${u.title ? `<span class="upd-title">${esc(u.title)}</span>` : ""}<span class="upd-caret" aria-hidden="true">▾</span></summary>
      <ol class="upd-lines">${lines.map(l => `<li>${esc(l)}</li>`).join("")}</ol>
    </details>`);
  });
  const restPrev = Math.max(0, prevTotal - UPD_PREV_STEP);
  // 이전 버전은 전용 스크롤 박스(#updPrevBox) 안에만 넣어, 펼쳐도 모달 창 크기·전체 스크롤이 변하지 않는다.
  // `이전 이력 더 보기` 버튼은 스크롤 박스 안이 아니라 바로 아래(바깥)에 고정 배치한다.
  box.innerHTML = latestHtml + `<div class="upd-prev-box" id="updPrevBox">` + prevHtml.join("") + `</div>` +
    (restPrev > 0 ? `<button type="button" class="upd-more-btn" id="updPrevMore" data-upd-prev-more="1">이전 이력 더 보기 (${restPrev}개 남음)</button>` : "");
  // 단일 열림 아코디언 — 한 버전을 펼치면 다른 열려 있던 버전은 자동으로 닫는다.
  const items = box.querySelectorAll("details.upd-item");
  if (items && typeof items.forEach === "function") {
    items.forEach(d => {
      if (!d || typeof d.addEventListener !== "function") return;
      d.addEventListener("toggle", () => {
        if (!d.open) return;
        const openItems = box.querySelectorAll("details.upd-item[open]");
        if (openItems && typeof openItems.forEach === "function") {
          openItems.forEach(o => { if (o && o !== d) o.open = false; });
        }
      });
    });
  }
  const moreBtn = box.querySelector("[data-upd-prev-more]");
  if (moreBtn) {
    moreBtn.addEventListener("click", ev => {
      ev.preventDefault();
      const hiddenItems = Array.prototype.slice.call(box.querySelectorAll(".upd-prev-item[hidden]"));
      hiddenItems.slice(0, UPD_PREV_STEP).forEach(d => { d.hidden = false; d.open = false; });
      const left = box.querySelectorAll(".upd-prev-item[hidden]").length;
      if (left <= 0) moreBtn.style.display = "none";
      else moreBtn.textContent = `이전 이력 더 보기 (${left}개 남음)`;
    });
  }
}

function switchSettingsTab(tab) {
  const safe = (tab === "account" || tab === "updates") ? tab : "basic";
  document.querySelectorAll("#settingsTabs [data-stab]").forEach(b => {
    const on = b.dataset.stab === safe;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
  });
  const m = { basic: "sTabBasic", account: "sTabAccount", updates: "sTabUpdates" };
  Object.keys(m).forEach(k => {
    const el = document.getElementById(m[k]);
    if (el) el.style.display = k === safe ? "" : "none";
  });
  if (safe === "basic") renderOfficeMembersTab();
  if (safe === "account") renderAccountTab();
  if (safe === "updates") renderUpdateHistory();
  const footEl = document.getElementById("settingsModalFoot");
  if (footEl) footEl.style.display = safe === "basic" ? "flex" : "none";
  /* [2026.12.28.3] 설정 창은 탭을 바꿔도 고정 높이를 유지하고 내부 .modal-body 만 스크롤한다(예전 upd-fixed 자동 높이 제거) */
  const sbody = document.querySelector("#settingsModal .modal-body");
  if (sbody) sbody.scrollTop = 0;
}
function renderAccountTab() {
  const u = STATE.user || {};
  const box = document.getElementById("accountInfoBox");
  const provKey = String(u.auth_provider || u.provider || "").toLowerCase();
  const provIconHtml = key => {
    if (key === "kakao") return `<span class="prov-ico" style="background:#FEE500;color:#191919;"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.86 1.88 5.36 4.71 6.79-.21.77-.76 2.8-.87 3.23-.14.54.2.53.42.39.17-.11 2.75-1.87 3.86-2.63.61.09 1.24.13 1.88.13 5.52 0 10-3.58 10-8s-4.48-8-10-8z"/></svg></span>`;
    if (key === "naver") return `<span class="prov-ico" style="background:#03C75A;color:#fff;font-size: var(--fs-head);">N</span>`;
    if (key === "google") return `<span class="prov-ico" style="background:#fff;color:#4285F4;border:1px solid #cbd5e1;"><svg width="13" height="13" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.1-6.7-4.93H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.32a7.2 7.2 0 0 1 0-4.64V6.58H1.3a12 12 0 0 0 0 10.84l4-3.1z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.58l4 3.1C6.24 6.85 8.88 4.75 12 4.75z"/></svg></span>`;
    return `<span class="prov-ico" style="background:#334155;color:#fcd34d;">✉️</span>`;
  };
  const provMap = { kakao: "카카오 로그인", naver: "네이버 로그인", google: "구글 로그인", email: "이메일 · 비밀번호" };
  const provOrder = ["email", "kakao", "naver", "google"];
  /* [2026.12.31.1] .47 — 연결된 로그인 수단 다중 표시(이메일 가입 후 네이버·카카오·구글 연결도 모두 표시).
     서버의 linked_providers(중복 제거·정렬)를 우선 쓰고, 없으면(하위호출) 예전처럼 users.provider + has_password 로 추정한다. */
  let linkedKeys = [];
  if (Array.isArray(u.linked_providers)) {
    linkedKeys = u.linked_providers
      .map(k => String(k || "").toLowerCase())
      .filter((k, i, arr) => provMap[k] && arr.indexOf(k) === i);
  }
  if (!linkedKeys.length) {
    if (u.has_password) linkedKeys.push("email");
    if (provMap[provKey] && linkedKeys.indexOf(provKey) < 0) linkedKeys.push(provKey);
    if (!linkedKeys.length) linkedKeys.push(provMap[provKey] ? provKey : "kakao");
  }
  linkedKeys.sort((a, b) => provOrder.indexOf(a) - provOrder.indexOf(b));
  const provBadgesHtml = `<div class="prov-badges">` + linkedKeys.map(k => `<span class="prov-badge">${provIconHtml(k)}<span>${esc(provMap[k])}</span></span>`).join("") + `</div>`;
  const roleLabel = u.role === "admin" ? "🛡️ 최고 관리자" : "중개사";
  const stMap = { active: "✅ 승인됨", pending: "⏳ 승인 대기", suspended: "⛔ 정지" };
  const stLabel = stMap[u.status] || (u.status || "-");
  const fmtDt = v => {
    if (!v) return "-";
    let s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) && !/(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
      s = s.replace(" ", "T") + "Z";
    }
    const d = new Date(s);
    if (isNaN(d.getTime())) return String(v).slice(0, 16).replace("T", " ");
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(d);
    const get = t => (parts.find(p => p.type === t) || {}).value || "";
    const hh = get("hour") === "24" ? "00" : get("hour");
    return `${get("year")}-${get("month")}-${get("day")} ${hh}:${get("minute")}`;
  };
  if (box) {
    box.innerHTML = [
      ["연결된 로그인 수단", provBadgesHtml, true],
      ["이름", u.name || "-", false],
      ["이메일(아이디)", u.email || "-", false],
      ["권한 / 상태", `${roleLabel} · ${stLabel}`, false],
      ["가입일", fmtDt(u.created_at), false],
      ["최근 로그인", fmtDt(u.last_login_at), false],
    ].map(([k, v, raw]) => `<div class="acct-item"><div class="acct-k">${esc(k)}</div><div class="acct-v">${raw ? v : esc(v)}</div></div>`).join("");
  }
  const pwSec = document.getElementById("pwChangeSection");
  if (pwSec) pwSec.style.display = u.has_password ? "block" : "none";
  const cpMsg = document.getElementById("cpMsg");
  if (cpMsg) cpMsg.textContent = "";
}
function renderOfficeMembersTab() {
  const s = STATE.settings || {};
  const meta = loadOfficeMeta();
  const box = document.getElementById("officeMembersSummary");
  if (box) {
    const guar = (meta.guar_start || meta.guar_end) ? `${meta.guar_start || ""} ~ ${meta.guar_end || ""}` : (meta.ddc_join_yn === "Y" ? "가입" : (meta.ddc_join_yn === "N" ? "미가입" : "미확인"));
    const agentsAll = Array.isArray(meta.agents) ? meta.agents : [];
    const repAgent = agentsAll.find(a => String(a.role || "").includes("대표"))
      || agentsAll.find(a => s.broker_name && String(a.name || "").trim() === String(s.broker_name).trim());
    const certText = repAgent && (repAgent.cert_no || repAgent.cert_ymd)
      ? `${repAgent.cert_no || "-"}${repAgent.cert_ymd ? ` (취득 ${repAgent.cert_ymd})` : ""}`
      : "";
    const metaItems = [
      ["등록일", meta.estbl_reg_ymd || "-"],
      ["보증기간", guar],
      ["기준일", meta.ref_date || "-"],
    ];
    if (certText) metaItems.push(["대표자 자격증", certText]);
    box.innerHTML = `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 10px;padding:8px 10px;border:1px solid var(--border);border-radius:9px;background:rgba(148,163,184,.06);">` +
      metaItems.map(([k, v], i) => `<div${i === 3 ? ' style="grid-column:1 / -1;padding-top:6px;border-top:1px dashed var(--border);"' : ""}><div class="field-hint" style="margin:0 0 2px;">${k}</div><div style="font-size: var(--fs-head);font-weight:700;word-break:break-word;">${esc(v)}</div></div>`).join("") +
      `</div>`;
  }
  const agentsBox = document.getElementById("officeAgentsBox");
  if (agentsBox) {
    const staffOnly = (Array.isArray(meta.agents) ? meta.agents : []).filter(a => !String(a.role || "").includes("대표"));
    if (!staffOnly.length) {
      agentsBox.innerHTML = "";
    } else {
      agentsBox.innerHTML = `<div style="font-size: var(--fs-head);font-weight:800;margin-bottom:6px;color:var(--muted);">소속공인중개사 · 중개보조원</div>` +
        staffOnly.map(a => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border:1px solid var(--border);border-radius:8px;margin-bottom:4px;background:rgba(148,163,184,.06);gap:8px;flex-wrap:wrap;">
            <div style="font-size:var(--fs-head);"><b>${esc(a.name)}</b> <span style="font-size: var(--fs-head);color:var(--accent-text);font-weight:700;">${esc(a.role)}</span></div>
            <div class="field-hint" style="margin:0;">${a.cert_no ? `자격번호 ${esc(a.cert_no)}` : ""}${a.cert_ymd ? ` · 취득 ${esc(a.cert_ymd)}` : ""}</div>
          </div>
        `).join("");
    }
  }
  const listBox = document.getElementById("staffListBox");
  if (listBox) {
    const staff = Array.isArray(meta.manual_staff) ? meta.manual_staff : [];
    if (!staff.length) {
      listBox.innerHTML = `<div class="field-hint">아직 등록된 개별 메모가 없어요.</div>`;
    } else {
      listBox.innerHTML = staff.map((st, i) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;border:1px solid var(--border);border-radius:8px;margin-bottom:6px;background:rgba(148,163,184,.06);">
          <div style="font-size:var(--fs-head);"><b>${esc(st.name)}</b> <span style="font-size: var(--fs-head);color:var(--accent-text);font-weight:700;">${esc(st.role)}</span>${st.phone ? ` · <span class="field-hint" style="margin:0;">${esc(st.phone)}</span>` : ""}</div>
          <button type="button" class="btn btn-sm btn-danger" data-del-staff="${i}">삭제</button>
        </div>
      `).join("");
      listBox.querySelectorAll("[data-del-staff]").forEach(btn => {
        btn.addEventListener("click", () => {
          const cur = loadOfficeMeta();
          cur.manual_staff = (cur.manual_staff || []).filter((_, idx) => idx !== Number(btn.dataset.delStaff));
          saveOfficeMeta(cur);
          renderOfficeMembersTab();
        });
      });
    }
  }
}
function updateOfficeIndexHint(st) {
  const el = document.getElementById("officeIdxHint");
  if (!el) return;
  el.textContent = "";
}
/* [2026.12.30.10] .45 — 4번: 대표 연락처 한국 전화번호 자동 하이픈 포맷(설정 입력·불러오기·사무소 선택)
   서울 02(XXX-XXXX · XXXX-XXXX) · 휴대전화 010(XXXX-XXXX) · 지역번호 051(XXX-XXXX · XXXX-XXXX) · 대표번호 1588-XXXX 등 */
/* [2026.12.31.7] .53 6번 — 한국 전화번호 하이픈 포맷터를 BibiShared.Phone 공통 모듈로 이동(단일 출처) */
function formatPhoneKr(raw) {
  if (window.BibiShared && window.BibiShared.Phone && typeof window.BibiShared.Phone.formatKr === "function") {
    return window.BibiShared.Phone.formatKr(raw);
  }
  return String(raw == null ? "" : raw).trim();
}
(function bindOfficePhoneFormat() {
  const el = document.getElementById("sOfficePhone");
  if (!el) return;
  if (window.BibiShared && window.BibiShared.Phone) { window.BibiShared.Phone.bind(el, { live: true }); return; }
})();

function openSettingsModal() {
  const s = STATE.settings || {};
  const u = STATE.user || {};
  document.getElementById("sOfficeName").value = s.office_name || "";
  document.getElementById("sBrokerName").value = s.broker_name || "";
  document.getElementById("sRegNo").value = s.reg_no || "";
  document.getElementById("sOfficeAddr").value = s.office_addr || "";
  document.getElementById("sOfficePhone").value = formatPhoneKr(s.office_phone || "");
  document.getElementById("sBio").value = u.bio || "";
  renderProfileImages();
  renderOfficeMembersTab();
  renderUpdateHistory();
  switchSettingsTab("basic");
  const dd = document.getElementById("officeSuggestDd");
  if (dd) dd.hidden = true;
  fetch("api/broker_index_status?kick=1").then(r => r.json()).then(d => {
    if (d && d.ok) updateOfficeIndexHint(d);
  }).catch(() => {});
  openModal("settingsModal");
}

async function saveSettings() {
  const phoneFmt = formatPhoneKr(document.getElementById("sOfficePhone").value.trim());
  document.getElementById("sOfficePhone").value = phoneFmt;
  const payload = {
    office_name: document.getElementById("sOfficeName").value.trim(),
    broker_name: document.getElementById("sBrokerName").value.trim(),
    reg_no: document.getElementById("sRegNo").value.trim(),
    office_addr: document.getElementById("sOfficeAddr").value.trim(),
    office_phone: phoneFmt,
    bio: document.getElementById("sBio").value.trim(),
  };
  const res = await fetch("api/manager/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).then(r => r.json());
  if (!res.ok) { toast(res.error || "저장 실패"); return; }
  STATE.settings = res.settings;
  if (res.user) { STATE.user = res.user; renderUserHeader(); }
  clearModalDirty("settingsModal");
  toast("내 정보·사무소 정보를 저장했어요!");
  /* [2026.12.27.14] 실제 저장 완료 알림 — 인터랙티브 사용법 따라하기(BibiTour) 다음 단계 감지용 */
  try { window.dispatchEvent(new CustomEvent("bibi:settings-saved")); } catch (e) {}
}

/* [2026.12.28.1] 설정 → 사무소 정보의 사업자등록번호(국세청 상태조회) 칸 제거 —
   거래계약서 안의 매도인/매수인 생년월일·사업자번호 체크섬(bizNoChecksumOk)과 /api/biz_status 는 그대로 유지한다. */

async function exportJson() {
  const data = await fetch("api/manager/export").then(r => r.json());
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bibi-listings-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("JSON 백업 파일을 다운로드했어요!");
}

async function importJson(file) {
  try {
    const txt = await file.text();
    const json = JSON.parse(txt);
    const res = await fetch("api/manager/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...json, replace: false }),
    }).then(r => r.json());
    if (!res.ok) { toast(res.error || "복원 실패"); return; }
    await loadData();
    toast(`${res.imported}건 복원 완료!`);
  } catch (e) {
    toast("유효한 JSON 백업 파일이 아니에요.");
  }
}

/* [2026.12.30.4] .39 — + 매물 등록 통합 메뉴: 1건 등록 / 일괄 등록(엑셀·CSV) 선택 */
(function bindAddMenu() {
  const addBtn = document.getElementById("btnAdd");
  const menu = document.getElementById("addMenu");
  const wrap = document.getElementById("addMenuWrap");
  if (!addBtn) return;
  const setOpen = (open) => {
    if (!menu) return;
    menu.hidden = !open;
    addBtn.setAttribute("aria-expanded", open ? "true" : "false");
  };
  addBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    setOpen(!(menu && !menu.hidden));
  });
  if (menu) {
    menu.querySelectorAll("[data-add-choice]").forEach(item => {
      item.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setOpen(false);
        const choice = item.dataset.addChoice;
        if (choice === "bulk") {
          if (window.BibiImport && typeof window.BibiImport.open === "function") window.BibiImport.open();
          else toast("일괄 등록 창을 열 수 없어요.");
        } else {
          openAddModal("");
        }
      });
    });
  }
  document.addEventListener("click", (ev) => {
    if (menu && !menu.hidden && wrap && !wrap.contains(ev.target)) setOpen(false);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && menu && !menu.hidden) { setOpen(false); addBtn.focus(); }
  });
})();
/* [2026.12.28.1] 모달 헤더의 ▶ 따라하기 버튼([data-tour])은 help_bot.js BibiTour 가 위임 처리한다 */

document.getElementById("btnSave").addEventListener("click", saveListing);
document.getElementById("btnDelete").addEventListener("click", deleteListing);
/* [2026.12.28.3] 클릭 이벤트 객체가 preserveExisting 인자로 넘어가 제목·특징·비공개 메모 자동 초안과 유형 추정이 건너뛰어지던 버그 수정 */
document.getElementById("btnGeocode").addEventListener("click", () => geocodeFormAddress());
/* [2026.12.28.6] 매물 등록 창 '등기부 열람 ↗' — 선택한 주소(·층·호실)를 복사해 인터넷등기소 열기(기존에는 연결이 빠져 있었음) */
const _btnRegistryOpenEl = document.getElementById("btnRegistryOpen");
if (_btnRegistryOpenEl) _btnRegistryOpenEl.addEventListener("click", () => openIrosFromManager(document.getElementById("fAddress").value.trim()));
document.getElementById("btnSettings").addEventListener("click", openSettingsModal);
document.getElementById("btnSaveSettings").addEventListener("click", saveSettings);
document.getElementById("mapAddrForm").addEventListener("submit", e => {
  e.preventDefault();
  searchMapAddress(document.getElementById("mapAddrInput").value);
});
document.querySelectorAll("[data-maptype]").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!STATE.map || !window.kakao) return;
    const t = btn.dataset.maptype;
    STATE._mapType = t === "sky" ? "sky" : "road";
    if (t === "road") {
      STATE.map.setMapTypeId(kakao.maps.MapTypeId.ROADMAP);
      if (STATE._districtOn) { STATE.map.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); STATE._districtOn = false; }
    } else if (t === "sky") {
      STATE.map.setMapTypeId(kakao.maps.MapTypeId.HYBRID);
      if (STATE._districtOn) { STATE.map.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); STATE._districtOn = false; }
    } else if (t === "cadastral") {
      STATE._mapType = (STATE._mapType === "sky") ? "sky" : "road";
      STATE._districtOn = !STATE._districtOn;
      if (STATE._districtOn) {
        try { STATE.map.addOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); } catch (e) {}
      } else {
        try { STATE.map.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); } catch (e) {}
      }
      btn.classList.toggle("active", STATE._districtOn);
      btn.setAttribute("aria-pressed", STATE._districtOn ? "true" : "false");
      /* [2026.12.30.8] .43 — 5번: 지적도 오버레이는 베이스 타일이 그대로(ROADMAP) → 필터 유지 */
      try { syncMgrKakaoDarkTiles(); } catch (e) {}
      return;
    }
    /* [2026.12.30.8] .43 — 5번: 위성(HYBRID)이면 필터 자동 해제 */
    try { syncMgrKakaoDarkTiles(); } catch (e) {}
    if (STATE._roadviewOn) { try { STATE.map.addOverlayMapTypeId(kakao.maps.MapTypeId.ROADVIEW); } catch (e) {} }
    document.querySelectorAll("[data-maptype]").forEach(x => {
      const on = x === btn;
      x.classList.toggle("active", on);
      if (x.dataset.maptype === "cadastral") x.setAttribute("aria-pressed", "false");
    });
  });
});
document.getElementById("btnZoomIn").addEventListener("click", () => {
  if (STATE.map) STATE.map.setLevel(Math.max(1, STATE.map.getLevel() - 1));
});
document.getElementById("btnZoomOut").addEventListener("click", () => {
  if (STATE.map) STATE.map.setLevel(Math.min(14, STATE.map.getLevel() + 1));
});
document.querySelectorAll("[data-clear]").forEach(btn => {
  btn.addEventListener("click", () => {
    const el = document.getElementById(btn.dataset.clear);
    if (el) { el.value = ""; el.focus(); }
  });
});
document.querySelectorAll("[data-gen]").forEach(btn => {
  btn.addEventListener("click", () => {
    const k = btn.dataset.gen;
    const targetId = k === "title" ? "fTitle" : k === "features" ? "fFeatures" : "fPrivate";
    document.getElementById(targetId).value = generateDraftText(k);
    toast("초안을 채웠어요!");
  });
});
document.getElementById("fFloorSelect").addEventListener("change", e => {
  const val = e.target.value;
  if (val === "") {
    document.getElementById("fFloor").value = "";
    syncFormFieldsByType();
    return;
  }
  const f = _lastLookupFloorRows[Number(val)];
  if (!f) return;
  const label = String(f.flrNoNm || f.floor || f.flr || "").trim();
  const area = Number(f.area || f.areaSqm || 0);
  document.getElementById("fFloor").value = label;
  /* [2026.12.30.8] .43 — 8번: 층 바닥면적을 현재 단위(평/㎡)로 변환해 전용면적 칸에 반영 */
  if (area > 0) document.getElementById("fAreaEx").value = sqmToInputVal(area);
  updateAreaHints();
  syncFormFieldsByType();
  const deal = document.getElementById("fDealType").value;
  const dup = sameParcelListings(document.getElementById("fAddress").value)
    .find(m => String(m.floor || "").trim() === label && m.deal_type === deal && String(m.id) !== String(document.getElementById("fId").value || ""));
  const hint = document.getElementById("floorSelectHint");
  if (dup) {
    hint.innerHTML = `<span style="color:#f87171;font-weight:700;">⚠️ 이미 '${esc(label)} · ${esc(deal)}' 매물이 등록돼 있어요.<br>기존 매물을 수정하거나 그대로 새로 추가할 수 있습니다.</span>`;
  } else {
    hint.textContent = `✅ '${label}' 선택됨${area ? ` · 층 바닥면적 ${fmtAreaByUnit(area)} 자동 반영` : ""}`;
  }
});
function syncPwMatchMsg() {
  const msg = document.getElementById("pwMatchMsg");
  if (!msg) return;
  if (STATE.authMode !== "register") { msg.className = "pw-msg"; msg.textContent = ""; return; }
  const p1 = document.getElementById("aPass").value;
  const p2 = document.getElementById("aPassConfirm").value;
  if (!p2) { msg.className = "pw-msg"; msg.textContent = ""; return; }
  if (p1 === p2) {
    msg.className = "pw-msg ok";
    msg.textContent = "✅ 비밀번호가 일치합니다.";
  } else {
    msg.className = "pw-msg err";
    msg.textContent = "⚠️ 비밀번호가 일치하지 않습니다.";
  }
}

(function bindEmailVerifyEvents() {
  let evTimer = null;
  const emailInp = document.getElementById("aEmail");
  const sendBtn = document.getElementById("btnSendEmailCode");
  const verifyBtn = document.getElementById("btnVerifyEmailCode");
  const codeInp = document.getElementById("aEmailCode");
  const row = document.getElementById("emailVerifyRow");
  const msg = document.getElementById("emailVerifyMsg");
  if (!emailInp || !sendBtn || !verifyBtn || !codeInp) return;

  emailInp.addEventListener("input", () => {
    if (STATE.verifiedEmailAddr && emailInp.value.trim().toLowerCase() !== STATE.verifiedEmailAddr) {
      STATE.verifiedEmailToken = "";
      STATE.verifiedEmailAddr = "";
      if (msg) { msg.className = "pw-msg"; msg.textContent = ""; }
    }
  });

  sendBtn.addEventListener("click", async () => {
    const email = emailInp.value.trim();
    const emailRe = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRe.test(email) || email.includes("..")) {
      showAuthError("올바른 이메일 주소를 입력한 뒤 발송해 주세요.");
      return;
    }
    showAuthError("");
    sendBtn.disabled = true;
    sendBtn.textContent = "발송 중…";
    try {
      const res = await fetch("api/auth/send_email_code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      }).then(r => r.json());
      if (!res.ok) {
        showAuthError(res.error || "인증번호 발송에 실패했습니다.");
        sendBtn.disabled = false;
        sendBtn.textContent = "인증번호 발송";
        return;
      }
      STATE.verifiedEmailToken = "";
      STATE.verifiedEmailAddr = "";
      if (row) row.style.display = "flex";
      codeInp.value = "";
      codeInp.focus();
      if (msg) {
        msg.className = "pw-msg ok";
        msg.textContent = "📩 인증번호 6자리를 보냈어요. (메일함·스팸함을 확인해 주세요)";
      }
      let left = Number(res.cooldown || 45);
      if (evTimer) clearInterval(evTimer);
      sendBtn.textContent = `재발송 (${left}초)`;
      evTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(evTimer);
          evTimer = null;
          sendBtn.disabled = false;
          sendBtn.textContent = "인증번호 재발송";
        } else {
          sendBtn.textContent = `재발송 (${left}초)`;
        }
      }, 1000);
    } catch (e) {
      showAuthError("네트워크 오류로 발송에 실패했습니다.");
      sendBtn.disabled = false;
      sendBtn.textContent = "인증번호 발송";
    }
  });

  verifyBtn.addEventListener("click", async () => {
    const email = emailInp.value.trim();
    const code = codeInp.value.trim();
    if (code.length !== 6) {
      if (msg) { msg.className = "pw-msg err"; msg.textContent = "6자리 인증번호를 입력해 주세요."; }
      return;
    }
    verifyBtn.disabled = true;
    try {
      const res = await fetch("api/auth/verify_email_code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      }).then(r => r.json());
      if (!res.ok) {
        if (msg) { msg.className = "pw-msg err"; msg.textContent = res.error || "인증번호가 일치하지 않습니다."; }
        verifyBtn.disabled = false;
        return;
      }
      STATE.verifiedEmailToken = res.verified_token;
      STATE.verifiedEmailAddr = email.toLowerCase();
      if (row) row.style.display = "none";
      if (msg) { msg.className = "pw-msg ok"; msg.textContent = "✅ 이메일 인증이 완료되었습니다."; }
      if (evTimer) { clearInterval(evTimer); evTimer = null; }
      sendBtn.textContent = "인증 완료";
      sendBtn.disabled = true;
    } catch (e) {
      if (msg) { msg.className = "pw-msg err"; msg.textContent = "네트워크 오류가 발생했습니다."; }
      verifyBtn.disabled = false;
    }
  });
})();
document.getElementById("aPass").addEventListener("input", syncPwMatchMsg);
document.getElementById("aPassConfirm").addEventListener("input", syncPwMatchMsg);
["fAreaEx","fAreaSup","fAreaLand"].forEach(id => document.getElementById(id).addEventListener("input", updateAreaHints));
document.getElementById("qInput").addEventListener("input", e => {
  STATE.query = e.target.value;
  if (STATE.activeId != null && !filteredListings().some(x => x.id === STATE.activeId)) {
    STATE.activeId = null;
  }
  renderList();
});
document.getElementById("fDealType").addEventListener("change", syncDealUnitVisibility);
document.getElementById("fPropType").addEventListener("change", syncFormFieldsByType);
document.getElementById("fMgmt").addEventListener("input", syncDealUnitVisibility);
/* [2026.12.28.6] 층·호실 선택/수기 입력이 바뀌면 등기부 안내 문구(주소 vs 주소·층·호실)도 즉시 맞춘다 */
document.getElementById("fFloor").addEventListener("input", syncFormFieldsByType);

// === 법정 서식 (확인·설명서 4종 + 거래계약서) ===
let _legalItem = null;
let _legalMode = "disc";
let _legalTab = "disc_1";
let _legalSubIdx = 0;
let _legalDraft = {};
let _legalPreview = false;
let _legalParcelCache = {};
const LEGAL_FORM_META_VER = {
  disc_1: "별지 제20호서식 (2026.08.11 개정 · 2026.08.28 시행)",
  disc_2: "별지 제20호의2서식 (2021.12.31 개정 · 2026.08.28 시행)",
  disc_3: "별지 제20호의3서식 (2020.10.27 개정 · 2026.08.28 시행)",
  disc_4: "별지 제20호의4서식 (2020.10.27 개정 · 2026.08.28 시행)",
  contract: "시행령 제22조 (2026.12.29 시행 · 대통령령 제36972호, 타법개정)",
};
function isLegalLocked(it) {
  return Boolean(it && (it.status === "계약진행" || it.status === "거래완료"));
}

const LEGAL_SCHEMA = {
  disc_1: [
    { sec: "① 대상물건의 표시 ([Ⅰ] 주거용 건축물 · 별지 제20호서식)", tab: "① 대상물건의 표시", fields: [
      ["subtype", "주택 유형", "select", ["단독주택","공동주택","주거용 오피스텔"]],
      ["jimok_pub", "공부상 지목"], ["jimok_act", "실제 이용상태"],
      ["land_share", "대지지분 (㎡)"], ["structure", "구조"],
      ["seismic", "내진설계/내진능력"], ["violation", "위반건축물 여부·내용"],
      ["use_pub", "건축물대장상 용도"], ["use_act", "실제 용도"],
    ]},
    { sec: "② 권리관계 · 신탁 · 공동담보 · 갱신요구권", tab: "② 권리관계", fields: [
      ["owner_rights", "소유권에 관한 사항 (토지/건축물)"], ["other_rights", "소유권 외의 권리사항 (근저당·전세권 등)"],
      ["trust", "신탁등기 여부/수탁자"], ["joint_mort", "공동담보 채권최고액"],
      ["renewal", "계약갱신요구권 행사 여부", "select", ["해당 없음","확인(첨부)","미확인"]],
    ]},
    { sec: "③ 토지이용계획 · 공법상 제한 · 거래규제", tab: "③ 토지이용계획·공법", fields: [
      ["zone", "용도지역/지구/구역"], ["bcr_far", "건폐율 / 용적률 상한 (%)"],
      ["plan_fac", "도시·군계획시설 / 지구단위계획"], ["permit_area", "토지거래허가구역·투기지역 등"],
    ]},
    { sec: "④ 임대차 확인사항 (주택 임대차 전용)", tab: "④ 임대차 확인사항", fields: [
      ["fixed_date_info", "확정일자 부여현황", "select", ["해당 없음","임대인 자료 제출","열람 동의","미확인"]],
      ["tax_info", "국세·지방세 체납정보", "select", ["해당 없음","임대인 자료 제출","열람 동의","미확인"]],
      ["movein_cert", "전입세대확인서", "select", ["해당 없음","확인(첨부)","미확인(열람 안내)"]],
      ["top_repay_range", "소액임차인 범위"], ["top_repay", "최우선변제금"],
      ["priv_rental", "민간임대 등록 여부"], ["priv_rental_detail", "임대의무기간·임대개시일"],
    ]},
    { sec: "⑤ 입지조건 · ⑥ 관리 · ⑦ 비선호시설 · ⑧ 공시가격 · ⑨ 조세", tab: "⑤~⑨ 입지·관리·공시·조세", fields: [
      ["road", "도로와의 관계 (폭×포장·접근성)"], ["transit", "대중교통 (버스/지하철·분)"],
      ["school", "교육시설 (초/중/고·분)"], ["amenity", "대형마트·종합병원"], ["parking_type", "주차장 구분 (전용/공동/없음)"],
      ["security_mgmt", "경비실·관리주체 (위탁/자체)"], ["mgmt_method", "관리비 부과방식·공동관리비"],
      ["dislike_1km", "비선호시설 (1km 이내 유무·위치)"], ["jiga_pub", "개별공시지가 / 주택공시가격"],
      ["taxes", "취득세·농어촌특별세·지방교육세 (%)"],
    ]},
    { sec: "⑩ 비공시 권리 · ⑪ 시설물 · ⑫ 벽면/도배 · ⑬ 환경 · ⑭ 현장안내 · ⑮ 중개보수", tab: "⑩~⑮ 시설물·환경·중개보수", fields: [
      ["undisclosed", "실제 권리관계·공시되지 않은 권리 (유치권·기존임대차 등)", "area"],
      ["fac_water_elec", "내부·외부 시설물 — 수도·전기·배수 상태", "checks"], ["fac_gas_heat", "내부·외부 시설물 — 가스·난방방식/연료/사용연한", "checks"],
      ["fac_fire_elev", "내부·외부 시설물 — 소방(단독경보형 감지기)·승강기·IT시설", "checks"],
      ["wall_floor", "벽면·바닥·도배 상태", "checks"], ["env", "환경조건 (일조량·소음·진동)", "checks"],
      ["guide_person", "현장안내자 (개업/소속/중개보조원·신분고지)"],
      ["fee_broker", "중개보수"], ["fee_expense", "실비"], ["fee_total", "합계"], ["fee_due", "지급시기"],
      ["broker_fee", "중개보수·실비 산출내역", "fee"],
    ]},
  ],
  disc_2: [
    { sec: "① 대상물건의 표시 ([Ⅱ] 비주거용·상가 · 별지 제20호의2서식)", tab: "① 대상물건의 표시", fields: [
      ["subtype", "용도 구분", "select", ["상업용","업무용","공업용"]],
      ["jimok_pub", "공부상 지목"], ["jimok_act", "실제 이용상태"],
      ["land_share", "대지지분 (㎡)"], ["structure", "구조"],
      ["seismic", "내진설계/내진능력"], ["violation", "위반건축물 여부·내용"],
      ["use_pub", "건축물대장상 용도"], ["use_act", "실제 용도"],
    ]},
    { sec: "② 권리관계 · ③ 공법상 제한 · ④ 입지 · ⑤ 관리 · ⑥ 공시가격 · ⑦ 조세", tab: "②~⑦ 권리·공법·입지·조세", fields: [
      ["owner_rights", "소유권에 관한 사항"], ["other_rights", "소유권 외의 권리사항"],
      ["priv_rental", "민간임대 등록 여부"], ["renewal", "계약갱신요구권 행사 여부"],
      ["zone", "용도지역/지구/구역"], ["bcr_far", "건폐율 / 용적률 상한 (%)"],
      ["road", "도로와의 관계 (폭×포장·접근성)"], ["transit", "대중교통 (버스/지하철·분)"],
      ["amenity", "대형마트·종합병원"], ["parking_type", "주차장 구분"], ["security_mgmt", "경비실·관리주체·관리비"],
      ["top_repay_range", "소액임차인 범위(상가)"], ["top_repay", "최우선변제금(상가)"],
      ["jiga_pub", "개별공시지가 / 건물기준시가"], ["taxes", "취득세·농어촌특별세·지방교육세 (%)"],
    ]},
    { sec: "⑧ 비공시 권리 · ⑨ 시설물 · ⑩ 벽면/바닥 · ⑪ 환경 · ⑫ 현장안내 · ⑬ 중개보수", tab: "⑧~⑬ 시설물·환경·중개보수", fields: [
      ["undisclosed", "실제 권리관계·권리금/기존임대차 등", "area"],
      ["fac_water_elec", "내부·외부 시설물 — 수도·전기·배수 상태", "checks"], ["fac_gas_heat", "내부·외부 시설물 — 가스·난방방식/연료", "checks"],
      ["fac_fire_elev", "내부·외부 시설물 — 소방(소화전·비상벨)·승강기 상태", "checks"],
      ["wall_floor", "벽면·바닥 상태", "checks"], ["env", "환경조건 (일조·소음·진동)", "checks"],
      ["guide_person", "현장안내자 (신분고지 여부)"],
      ["fee_broker", "중개보수"], ["fee_expense", "실비"], ["fee_total", "합계"], ["fee_due", "지급시기"],
      ["broker_fee", "중개보수·실비 산출내역", "fee"],
    ]},
  ],
  disc_3: [
    { sec: "① 대상 토지의 표시 ([Ⅲ] 토지 · 별지 제20호의3서식)", tab: "① 대상 토지의 표시", fields: [
      ["jimok_pub", "공부상 지목"], ["jimok_act", "실제 이용상태"],
      ["area_note", "지적·면적 비고"], ["zone", "용도지역/지구/구역"],
      ["bcr_far", "건폐율 / 용적률 상한 (%)"], ["plan_fac", "도시·군계획시설 / 지구단위계획"],
      ["permit_area", "토지거래허가구역·농지취득자격증명 등"],
    ]},
    { sec: "② 권리관계 · 입지 · 비선호 · 공시지가 · 조세 · 중개보수", tab: "②~⑨ 권리·입지·공시·중개보수", fields: [
      ["owner_rights", "소유권에 관한 사항"], ["other_rights", "소유권 외의 권리사항"],
      ["road", "도로와의 관계 (폭×포장·접근성)"], ["transit", "대중교통 접근성"], ["amenity", "대형마트·종합병원"],
      ["dislike_1km", "비선호시설 (1km 이내)"], ["jiga_pub", "개별공시지가 (㎡당)"],
      ["taxes", "취득세·농어촌특별세·지방교육세 (%)"],
      ["undisclosed", "법정지상권·유치권·분묘기지권 등 비공시 권리", "area"],
      ["guide_person", "현장안내자 (신분고지 여부)"],
      ["fee_broker", "중개보수"], ["fee_expense", "실비"], ["fee_total", "합계"], ["fee_due", "지급시기"],
      ["broker_fee", "중개보수·실비 산출내역", "fee"],
    ]},
  ],
  disc_4: [
    { sec: "① 대상물건 표시 ([Ⅳ] 입목·광업재단·공장재단 · 별지 제20호의4서식)", tab: "① 대상물건 표시", fields: [
      ["subtype", "유형", "select", ["공장재단","광업재단","입목"]],
      ["reg_detail", "등기부 내역 (공장·광업재단 목록 또는 입목 수종·수량·수령)", "area"],
      ["zone", "용도지역/공법상 이용제한"], ["road", "도로·입지조건"],
    ]},
    { sec: "② 권리관계 · 금액 · 조세 · 비공시 권리 · 중개보수", tab: "②~⑧ 권리·조세·중개보수", fields: [
      ["owner_rights", "소유권에 관한 사항"], ["other_rights", "소유권 외의 권리사항"],
      ["undisclosed", "실제 권리관계·공시되지 않은 권리", "area"],
      ["taxes", "취득 시 부담 조세 및 세율"],
      ["guide_person", "현장안내자 (신분고지 여부)"],
      ["fee_broker", "중개보수"], ["fee_expense", "실비"], ["fee_total", "합계"], ["fee_due", "지급시기"],
      ["broker_fee", "중개보수·실비 산출내역", "fee"],
    ]},
  ],
  contract: [
    { sec: "거래 당사자 인적사항 (시행령 제22조)", tab: "당사자 인적사항", fields: [
      ["seller_name", "매도인(임대인) 성명/상호"], ["seller_birth", "생년월일/사업자번호"],
      ["seller_addr", "매도인 주소"], ["seller_phone", "매도인 연락처"],
      ["buyer_name", "매수인(임차인) 성명/상호"], ["buyer_birth", "생년월일/사업자번호"],
      ["buyer_addr", "매수인 주소"], ["buyer_phone", "매수인 연락처"],
    ]},
    { sec: "계약 내용 · 대금 지급 · 인도 · 교부일자", tab: "계약 내용·대금·특약", fields: [
      ["contract_date", "계약일"], ["delivery_date", "물건의 인도일시"],
      ["deposit", "계약금 (금액 · 지급일/수령인)"], ["mid_pay", "중도금 (금액 · 지급일)"],
      ["balance", "잔금 (금액 · 지급일)"], ["rent_pay_day", "차임(월세) 및 지급일"],
      ["right_transfer", "권리이전의 내용"],
      ["disc_issue_date", "확인·설명서 교부일자"],
      ["special_terms", "특약사항", "area"],
    ]},
  ],
};

/* ── [2026.12.26.7] 법정서식 항목 번호(①~⑮) — 입력창 라벨 앞 배지 ──
   별지 제20호서식[Ⅰ] ①~⑮ · 제20호의2서식[Ⅱ] ①~⑬ · 제20호의3서식[Ⅲ] ①~⑨ · 제20호의4서식[Ⅳ] ①~⑧ (법제처 원문 기준) */
const LEGAL_ITEM_NO = {
  disc_1: {
    subtype:"①", jimok_pub:"①", jimok_act:"①", land_share:"①", structure:"①", seismic:"①", violation:"①", use_pub:"①", use_act:"①",
    owner_rights:"②", other_rights:"②", trust:"②", joint_mort:"②", renewal:"②",
    zone:"③", bcr_far:"③", plan_fac:"③", permit_area:"③",
    fixed_date_info:"④", tax_info:"④", movein_cert:"④", top_repay:"④", priv_rental:"④",
    road:"⑤", transit:"⑤", school:"⑤", amenity:"⑤",
    security_mgmt:"⑥", mgmt_method:"⑥",
    dislike_1km:"⑦",
    jiga_pub:"⑧",
    taxes:"⑨",
    undisclosed:"⑩",
    fac_water_elec:"⑪", fac_gas_heat:"⑪", fac_fire_elev:"⑪",
    wall_floor:"⑫",
    env:"⑬",
    guide_person:"⑭",
    fee_broker:"⑮", fee_expense:"⑮", fee_total:"⑮", fee_due:"⑮", broker_fee:"⑮",
    top_repay_range:"④", priv_rental_detail:"④",
  },
  disc_2: {
    subtype:"①", jimok_pub:"①", jimok_act:"①", land_share:"①", structure:"①", seismic:"①", violation:"①", use_pub:"①", use_act:"①",
    owner_rights:"②", other_rights:"②", priv_rental:"②", renewal:"②",
    zone:"③", bcr_far:"③",
    road:"④", transit:"④", amenity:"④",
    parking_type:"⑤", security_mgmt:"⑤",
    top_repay_range:"②", top_repay:"②",
    jiga_pub:"⑥",
    taxes:"⑦",
    undisclosed:"⑧",
    fac_water_elec:"⑨", fac_gas_heat:"⑨", fac_fire_elev:"⑨",
    wall_floor:"⑩",
    env:"⑪",
    guide_person:"⑫",
    fee_broker:"⑬", fee_expense:"⑬", fee_total:"⑬", fee_due:"⑬", broker_fee:"⑬",
  },
  disc_3: {
    jimok_pub:"①", jimok_act:"①", area_note:"①",
    owner_rights:"②", other_rights:"②",
    zone:"③", bcr_far:"③", plan_fac:"③", permit_area:"③",
    road:"④", transit:"④", amenity:"④",
    dislike_1km:"⑤",
    jiga_pub:"⑥",
    taxes:"⑦",
    undisclosed:"⑧",
    guide_person:"",
    fee_broker:"⑨", fee_expense:"⑨", fee_total:"⑨", fee_due:"⑨", broker_fee:"⑨",
  },
  disc_4: {
    subtype:"①",
    owner_rights:"②", other_rights:"②",
    reg_detail:"③",
    zone:"④", road:"④",
    taxes:"⑥",
    undisclosed:"⑦",
    guide_person:"",
    fee_broker:"⑧", fee_expense:"⑧", fee_total:"⑧", fee_due:"⑧", broker_fee:"⑧",
  },
  contract: {},
};

/* ⑪~⑬ 클릭형 체크박스 — 저장값은 기존 자유 입력 문자열과 같은 키(양방향 호환) */
const LEGAL_CHECK_SPEC = {
  violation: [
    { label: "", single: true, options: ["해당 없음", "위반건축물", "확인 불가"] },
  ],
  fac_water_elec: [
    { label: "", single: false, options: ["파손 없음", "파손 있음", "용수량 정상", "전기 공급 정상", "배수 정상"] },
  ],
  fac_gas_heat: [
    { label: "", single: true, options: ["도시가스", "개별공급", "중앙공급", "지역난방"] },
  ],
  wall_floor: [
    { label: "균열", single: true, options: ["없음", "있음"] },
    { label: "누수", single: true, options: ["없음", "있음"] },
    { label: "바닥면", single: true, options: ["깨끗함", "보통임"] },
    { label: "도배", single: true, options: ["깨끗함", "보통임", "필요"] },
  ],
  env: [
    { label: "일조량", single: true, options: ["풍부함", "보통임", "불충분"] },
    { label: "소음", single: true, options: ["아주 작음", "보통임", "심한 편임"] },
    { label: "진동", single: true, options: ["아주 작음", "보통임", "심한 편임"] },
  ],
};
function legalCheckGroups(fieldKey, tab) {
  if (fieldKey === "fac_fire_elev") {
    return tab === "disc_2"
      ? [
          { label: "소화전", single: true, options: ["있음", "없음"] },
          { label: "비상벨", single: true, options: ["있음", "없음"] },
          { label: "승강기", single: true, options: ["있음", "없음"] },
        ]
      : [
          { label: "단독경보형 감지기", single: true, options: ["있음", "없음"] },
          { label: "승강기", single: true, options: ["있음", "없음"] },
        ];
  }
  /* [2027.01.02.2] .89 6·7번 — 확인·설명서 안쪽 선택지(LEGAL_INLINE_CHECKS)와
     법무부 표준계약서 선택지(StandardContractForms.CHECKS)도 같은 체크박스 저장 로직을 쓴다. */
  if (LEGAL_INLINE_CHECKS[fieldKey]) return LEGAL_INLINE_CHECKS[fieldKey];
  if (window.StandardContractForms && StandardContractForms.CHECKS && StandardContractForms.CHECKS[fieldKey]) return StandardContractForms.CHECKS[fieldKey];
  return LEGAL_CHECK_SPEC[fieldKey] || [];
}
/* [2027.01.02.2] .89 7번 — 확인·설명서 4종 안의 인라인 체크박스 선택지 등록소(한 곳 정의)
   · 각 항목은 LEGAL_CHECK_SPEC 과 같은 형식(groups)이라 저장·인쇄(■/□)가 공통 로직을 그대로 탄다. */
const LEGAL_INLINE_CHECKS = {
  i_permit_land: [{ label: "", single: true, options: ["토지거래허가구역"] }],
  i_permit_over: [{ label: "", single: true, options: ["투기과열지구"] }],
  i_spec_land: [{ label: "", single: true, options: ["토지투기지역"] }],
  i_spec_house: [{ label: "", single: true, options: ["주택투기지역"] }],
  parking_type: [{ label: "", single: true, options: ["없음", "전용주차시설", "공동주차시설", "그 밖의 주차시설"] }],
  security_present: [{ label: "경비실", single: true, options: ["있음", "없음"] }],
  mgmt_agent: [{ label: "관리주체", single: true, options: ["위탁관리", "자체관리", "그 밖의 유형"] }],
  mgmt_method: [{ label: "부과방식", single: true, options: ["임대인이 직접 부과", "관리규약에 따라 부과", "그 밖의 부과 방식"] }],
  dislike_flag: [{ label: "", single: true, options: ["없음", "있음(종류 및 위치)"] }],
  tax_types: [{ label: "", single: false, options: ["취득세", "농어촌특별세", "지방교육세"] }],
  heat_state: [{ label: "", single: true, options: ["시설작동 정상", "수선 필요"] }],
  heat_src_etc: [{ label: "", single: true, options: ["기름", "프로판가스", "연탄", "그 밖의 종류"] }],
  fac_elev: [{ label: "승강기", single: true, options: ["있음", "없음"] }],
  fac_cond: [{ label: "상태", single: true, options: ["양호", "불량"] }],
  drain_state: [{ label: "배수", single: true, options: ["배수 정상", "배수 수선 필요"] }],
  broker_role: [{ label: "", single: true, options: ["개업공인중개사", "소속공인중개사", "중개보조원(신분고지 여부: 예)", "중개보조원(신분고지 여부: 아니오)", "해당 없음"] }],
  deal_line: [{ label: "", single: true, options: ["매매ㆍ교환", "임대"] }],
  deal_line2: [{ label: "", single: true, options: ["매매ㆍ교환", "임대", "그 밖의 경우"] }],
  i_evidence1: [{ label: "", single: false, options: ["등기권리증", "등기사항증명서", "신탁원부", "토지대장", "건축물대장", "지적도", "임야도", "토지이용계획확인서", "확정일자 부여현황", "전입세대확인서", "국세납세증명서", "지방세납세증명서"] }],
  i_evidence2: [{ label: "", single: false, options: ["등기권리증", "등기사항증명서", "토지대장", "건축물대장", "지적도", "임야도", "토지이용계획확인서"] }],
  i_evidence_other: [{ label: "", single: true, options: ["그 밖의 자료"] }],
};
/* 인라인 체크박스 한 벌 — 편집: 실제 <input type="checkbox">, 인쇄: ■/□ (공통 저장 로직 재사용) */
function legalInlineCheckHtml(key, tab, mode, val) {
  if (mode !== "edit") return legalCheckPrintHtml(key, tab, val);
  return '<span class="lchk-inline">' + legalCheckGroups(key, tab).map(g => {
    const parsed = legalCheckParse(key, tab, val);
    return '<span class="lchk-inline-group">' + (g.label ? `<span class="lchk-glabel">${esc(g.label)}</span>` : "") + g.options.map(o => {
      const tk = legalCheckToken(g, o);
      return `<label class="lchk-item"><input type="checkbox" data-lchk-field="${esc(key)}" data-lchk-token="${esc(tk)}" data-lchk-single="${g.single ? "1" : "0"}"${parsed.checked[tk] ? " checked" : ""}> ${esc(o)}</label>`;
    }).join("") + "</span>";
  }).join(" ") + "</span>";
}
function legalCheckToken(g, opt) { return g && g.label ? `${g.label} ${opt}` : String(opt); }
function legalCheckParse(fieldKey, tab, raw) {
  const groups = legalCheckGroups(fieldKey, tab);
  const tokens = [];
  groups.forEach(g => g.options.forEach(o => tokens.push(legalCheckToken(g, o))));
  const checked = {};
  const extra = [];
  String(raw == null ? "" : raw).split(/[,·|\n]+|\s{2,}/).forEach(seg => {
    const t = String(seg || "").replace(/[□■☐☑▣✔]/g, "").replace(/\s+/g, " ").trim();
    if (!t) return;
    let hit = null;
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      if (t === tk || t.slice(-tk.length) === tk) { hit = tk; break; }
    }
    if (hit) checked[hit] = true;
    else if (extra.indexOf(t) === -1) extra.push(t);
  });
  return { checked: checked, extra: extra };
}
function legalCheckCompose(fieldKey, tab, checkedMap, extra) {
  const out = [];
  legalCheckGroups(fieldKey, tab).forEach(g => g.options.forEach(o => {
    const tk = legalCheckToken(g, o);
    if (checkedMap && checkedMap[tk]) out.push(tk);
  }));
  (extra || []).forEach(x => { if (x && out.indexOf(x) === -1) out.push(x); });
  return out.join(", ");
}
function legalCheckPrintHtml(fieldKey, tab, raw) {
  const groups = legalCheckGroups(fieldKey, tab);
  const parsed = legalCheckParse(fieldKey, tab, raw);
  const hasChecked = Object.keys(parsed.checked).length > 0;
  const rawStr = String(raw == null ? "" : raw).trim();
  if (rawStr && !hasChecked) return esc(rawStr);   // 선택지에 없는 기존 자유 입력은 그대로
  const lines = groups.map(g => {
    const opts = g.options.map(o => {
      const tk = legalCheckToken(g, o);
      return `<span class="lform-chk">${parsed.checked[tk] ? "■" : "□"} ${esc(o)}</span>`;
    }).join("");
    return `${g.label ? `<b>${esc(g.label)}</b> ` : ""}${opts}`;
  }).join(" &nbsp; ");
  return lines + (parsed.extra.length ? ` <span class="lform-chk">${esc(parsed.extra.join(", "))}</span>` : "");
}
function legalCheckEditorHtml(fieldKey, labelHtml, tab, val) {
  const groups = legalCheckGroups(fieldKey, tab);
  const parsed = legalCheckParse(fieldKey, tab, val);
  const gHtml = groups.map(g => `<div class="lchk-group">${g.label ? `<span class="lchk-glabel">${esc(g.label)}</span>` : ""}${g.options.map(o => {
    const tk = legalCheckToken(g, o);
    return `<label class="lchk-item"><input type="checkbox" data-lchk-field="${esc(fieldKey)}" data-lchk-token="${esc(tk)}" data-lchk-single="${g.single ? "1" : "0"}"${parsed.checked[tk] ? " checked" : ""}> ${esc(o)}</label>`;
  }).join("")}</div>`).join("");
  return `<div class="field full lchk-field" data-lchk-root="${esc(fieldKey)}">
    <label>${labelHtml}</label>
    <div class="lchk-groups">${gHtml}</div>
  </div>`;
}
function legalCheckExtraHtml(fieldKey, tab, val) {
  const parsed = legalCheckParse(fieldKey, tab, val);
  return (parsed.extra && parsed.extra.length) ? `<div class="legal-static-extra">기존 입력: ${esc(parsed.extra.join(", "))}</div>` : "";
}

/* ── [2026.12.26.7] ⑮ 중개보수 자동 계산 ──
   근거: 공인중개사법 시행규칙 [시행 2026. 8. 28.] 제20조 · 별표 1(주택) · 별표 2(오피스텔)
   · 주택 매매·교환: 5천만 미만 6/1000(한도 25만) · 5천만~2억 5/1000(80만) · 2억~9억 4/1000 · 9억~12억 5/1000 · 12억~15억 6/1000 · 15억+ 7/1000
   · 주택 임대차: 5천만 미만 5/1000(한도 20만) · 5천만~1억 4/1000(30만) · 1억~6억 3/1000 · 6억~12억 4/1000 · 12억~15억 5/1000 · 15억+ 6/1000
   · 오피스텔(전용 85㎡ 이하 + 요건 충족): 매매·교환 5/1000 · 임대차 4/1000 (한도액 없음)
   · 그 밖(상가·토지 등): 9/1000 이내 협의 (제20조④2호)
   · 월세 거래금액 = 보증금 + 월차임×100, 그 합이 5천만원 미만이면 보증금 + 월차임×70 (제20조⑤1호)
   · 금액 단위: 만원 · 부가가치세 10% 별도 · 시·도 조례 상한 이내 협의 */
const BROKER_FEE_TABLE = {
  sale: [
    { limit: 5000, rate: 0.6, cap: 25 },
    { limit: 20000, rate: 0.5, cap: 80 },
    { limit: 90000, rate: 0.4, cap: 0 },
    { limit: 120000, rate: 0.5, cap: 0 },
    { limit: 150000, rate: 0.6, cap: 0 },
    { limit: Infinity, rate: 0.7, cap: 0 },
  ],
  rent: [
    { limit: 5000, rate: 0.5, cap: 20 },
    { limit: 10000, rate: 0.4, cap: 30 },
    { limit: 60000, rate: 0.3, cap: 0 },
    { limit: 120000, rate: 0.4, cap: 0 },
    { limit: 150000, rate: 0.5, cap: 0 },
    { limit: Infinity, rate: 0.6, cap: 0 },
  ],
};
function calcBrokerFee(opts) {
  const o = opts || {};
  const deal = (o.deal === "rent") ? "rent" : (o.deal === "exchange" ? "exchange" : "sale");
  const prop = (o.prop === "officetel" || o.prop === "other") ? o.prop : "house";
  const priceMan = Math.max(0, Number(o.priceMan) || 0);
  const depositMan = Math.max(0, Number(o.depositMan) || 0);
  const rentMan = Math.max(0, Number(o.rentMan) || 0);
  const isRent = deal === "rent";
  const res = {
    ok: false, kind: deal, prop: prop, dealAmountMan: 0, converted: false, rate: 0, ratePermille: 0,
    capMan: 0, capApplied: false, rawFeeWon: 0, feeWon: 0, vatWon: 0, totalWon: 0, note: "",
  };
  let amountMan = 0;
  if (isRent) {
    if (depositMan + rentMan <= 0) { res.note = "보증금(또는 월세)을 입력하면 상한 중개보수를 계산합니다."; return res; }
    if (rentMan > 0) {
      const conv100 = depositMan + rentMan * 100;
      if (conv100 < 5000) { amountMan = depositMan + rentMan * 70; res.converted = true; }
      else { amountMan = conv100; }
    } else {
      amountMan = depositMan;
    }
  } else {
    if (priceMan <= 0) { res.note = (deal === "exchange" ? "교환대상 중 거래금액이 큰 가액을" : "매매가를") + " 입력하면 상한 중개보수를 계산합니다."; return res; }
    amountMan = priceMan;
  }
  res.dealAmountMan = amountMan;
  if (prop === "house") {
    const table = isRent ? BROKER_FEE_TABLE.rent : BROKER_FEE_TABLE.sale;
    let band = table[table.length - 1];
    for (let i = 0; i < table.length; i++) { if (amountMan < table[i].limit) { band = table[i]; break; } }
    res.rate = band.rate;
    res.capMan = band.cap || 0;
  } else if (prop === "officetel") {
    res.rate = isRent ? 0.4 : 0.5;
    res.capMan = 0;
  } else {
    res.rate = 0.9;
    res.capMan = 0;
  }
  res.ratePermille = Math.round(res.rate * 10);
  const rawFeeMan = amountMan * res.rate / 100;
  res.rawFeeWon = Math.round(rawFeeMan * 10000);
  const capWon = res.capMan * 10000;
  res.capApplied = capWon > 0 && res.rawFeeWon > capWon;
  res.feeWon = res.capApplied ? capWon : res.rawFeeWon;
  res.vatWon = Math.round(res.feeWon * 0.1);
  res.totalWon = res.feeWon + res.vatWon;
  res.ok = true;
  return res;
}
function fmtFeeWon(v) {
  const n = Math.round(Number(v) || 0);
  return (n < 0 ? "-" : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
function brokerFeeKindLabel(res) {
  const kindLbl = res.kind === "rent" ? "임대차" : (res.kind === "exchange" ? "교환" : "매매");
  const propLbl = res.prop === "house" ? "주택" : (res.prop === "officetel" ? "오피스텔(전용 85㎡ 이하·요건 충족)" : "주택 외");
  return `${propLbl} ${kindLbl}`;
}
function brokerFeeCalcText(res, st) {
  if (!res || !res.ok) return "";
  const amountTxt = `${fmtPriceMan(Math.round(res.dealAmountMan))}원`;
  const convTxt = (res.kind === "rent" && Number(st && st.rent) > 0)
    ? (res.converted ? `(보증금 ${fmtPriceMan(Math.round(Number(st.deposit) || 0))}원 + 월 ${Number(st.rent).toLocaleString()}만원 × 70 환산)` : `(보증금 ${fmtPriceMan(Math.round(Number(st.deposit) || 0))}원 + 월 ${Number(st.rent).toLocaleString()}만원 × 100 환산)`)
    : "";
  /* [2026.12.27.1] 항목별 줄바꿈(\n) — 미리보기·인쇄에서 white-space: pre-line 으로 줄바꿈 표시 */
  const capLine = res.capApplied
    ? `한도액 적용: 예 — 한도액 ${fmtFeeWon(res.capMan * 10000)}원 적용 (산출 ${fmtFeeWon(res.rawFeeWon)}원 → 한도액 ${fmtFeeWon(res.capMan * 10000)}원)`
    : (res.capMan > 0 ? `한도액 적용: 아니오 (산출 ${fmtFeeWon(res.rawFeeWon)}원 · 한도액 ${fmtFeeWon(res.capMan * 10000)}원 이하)` : "한도액 적용: 해당 없음 (한도액 없음)");
  return [
    `중개보수: ${fmtFeeWon(res.feeWon)}원 (${brokerFeeKindLabel(res)})`,
    `거래금액: ${amountTxt}${convTxt ? " " + convTxt : ""}`,
    `상한요율: ${res.rate}%[${res.ratePermille}/1000] (공인중개사법 시행규칙 제20조·별표 1·2)`,
    `산출 중개보수: ${fmtFeeWon(res.rawFeeWon)}원 → 적용 ${fmtFeeWon(res.feeWon)}원`,
    capLine,
    `부가가치세 10% 별도: ${fmtFeeWon(res.vatWon)}원 · 합계 ${fmtFeeWon(res.totalWon)}원`,
    `실비 별도 · 시·도 조례 상한 이내 협의`,
  ].join("\n");
}
function listingFeeState(it) {
  const o = it || {};
  const deal = (o.deal_type === "월세" || o.deal_type === "단기임대" || o.deal_type === "전세") ? "rent" : (o.deal_type === "교환" ? "exchange" : "sale");
  const pt = String(o.prop_type || "");
  const prop = pt === "오피스텔" ? "officetel" : (["아파트", "단독/다가구", "연립/다세대"].indexOf(pt) >= 0 ? "house" : "other");
  const price = o.price_man ? String(o.price_man) : "";
  return { deal: deal, prop: prop, price: price, deposit: price, rent: o.rent_man ? String(o.rent_man) : "" };
}
function brokerFeeAutoFields(it) {
  const st = listingFeeState(it);
  const res = calcBrokerFee({ deal: st.deal, prop: st.prop, priceMan: st.price, depositMan: st.deposit, rentMan: st.rent });
  if (!res || !res.ok) return {};
  return {
    fee_broker: `${fmtFeeWon(res.feeWon)}원`,
    fee_total: `${fmtFeeWon(res.feeWon)}원`,
    broker_fee: brokerFeeCalcText(res, st),
  };
}
function feeWonFromText(v) {
  const digits = String(v == null ? "" : v).replace(/[^0-9]/g, "");
  return digits ? Number(digits) : 0;
}
function defaultLegalTab(propType) {
  if (["아파트","오피스텔","연립/다세대","단독/다가구"].includes(propType)) return "disc_1";
  if (propType === "토지") return "disc_3";
  if (propType === "공장/창고") return "disc_4";
  return "disc_2";
}

/* [2026.12.27.2] 최우선변제금 — 법제처 원문 확인 기준(주택임대차보호법 시행령 제10·11조 / 상가건물 임대차보호법 시행령 제2·6·7조)
   · 2026-12-27 현재 시행 조문의 지역별 기준금액을 그대로 쓴다. 선순위 담보물권 설정 당시 기준 적용은 각주로 안내. */
function legalRegionBucket(address, commercial) {
  const a = String(address || "").replace(/\s+/g, " ").trim();
  if (/^서울/.test(a)) return "seoul";
  const isMetro = /^(부산|대구|인천|광주|대전|울산)(광역시)?/.test(a);
  const county = /(?:^|\s)[가-힣]+군(?:\s|$)/.test(a);
  if (commercial) {
    // 상가건물 임대차보호법 시행령 제6·7조
    if (/^(인천|성남|수원|안양|부천|광명|과천|의왕|군포|시흥|하남|구리|남양주|오산)/.test(a)) return "capital_over";
    if (isMetro && !county) return "metro";
    if (/안산|용인|김포|광주시/.test(a)) return "metro";
    return "other";
  }
  // 주택임대차보호법 시행령 제10·11조
  if (/^(인천|성남|수원|안양|부천|광명|과천|의왕|군포|시흥|하남|구리|남양주|오산)/.test(a)) return "capital_over";
  if (/세종|용인|화성|김포/.test(a)) return "capital_over";
  if (isMetro && !county) return "metro";
  if (/안산|광주시|파주|이천|평택/.test(a)) return "metro";
  return "other";
}
function legalTopRepayInfo(it, commercial) {
  const addr = String((it && it.address) || "");
  const bucket = legalRegionBucket(addr, commercial);
  const table = commercial
    ? { seoul: [6500, 2200, "서울특별시"], capital_over: [5500, 1900, "수도권 과밀억제권역"], metro: [3800, 1300, "광역시 등"], other: [3000, 1000, "그 밖의 지역"] }
    : { seoul: [16500, 5500, "서울특별시"], capital_over: [14500, 4800, "과밀억제권역·세종·용인·화성·김포"], metro: [8500, 2800, "광역시·안산·광주·파주·이천·평택"], other: [7500, 2500, "그 밖의 지역"] };
  const row = table[bucket] || table.other;
  const thresholdMan = row[0], repayMan = row[1], regionLbl = row[2];
  const deal = String((it && it.deal_type) || "");
  const isLease = /전세|월세|단기임대/.test(deal);
  const dep = Math.max(0, Number((it && it.price_man) || 0));
  const rent = Math.max(0, Number((it && it.rent_man) || 0));
  const convDep = commercial && /월세|단기임대/.test(deal) ? dep + rent * 100 : dep;
  const lawName = commercial ? "상가건물 임대차보호법 시행령 제6·7조" : "주택임대차보호법 시행령 제10·11조";
  const basis = `${lawName} · ${regionLbl} 소액임차인 기준 ${fmtFeeWon(thresholdMan * 10000)}원 이하 / 최우선변제금 최대 ${fmtFeeWon(repayMan * 10000)}원 · 선순위 담보물권 설정 당시 기준`;
  if (!isLease) {
    return { rangeText: `${fmtFeeWon(thresholdMan)}만원 이하`, repayText: "임대차 계약 시 보증금 기준", basis: basis };
  }
  const eligible = convDep > 0 && convDep <= thresholdMan;
  const amountMan = eligible ? Math.min(convDep, repayMan) : 0;
  const rangeText = eligible
    ? `${fmtFeeWon(thresholdMan)}만원 이하${commercial && convDep !== dep ? ` (환산보증금 ${fmtFeeWon(convDep * 10000)}원)` : ""}`
    : `해당 없음 (${commercial && convDep !== dep ? "환산보증금" : "보증금"} ${fmtFeeWon(convDep * 10000)}원 > 기준 ${fmtFeeWon(thresholdMan)}만원)`;
  const repayText = eligible ? `최대 ${fmtFeeWon(amountMan)}만원` : "해당 없음";
  return { rangeText: rangeText, repayText: repayText, basis: basis };
}
/* [2026.12.27.2] 취득세·지방교육세·농어촌특별세 — 지방세법 제11조·제151조, 농어촌특별세법 제4조·제5조 및 시행령 제4조 기준(1주택 기본세율 참고치) */
function legalAcquisitionTaxInfo(it) {
  const o = it || {};
  if (!/매매|교환/.test(String(o.deal_type || ""))) return { text: "" };
  const priceMan = Number(o.price_man || 0);
  if (!(priceMan > 0)) return { text: "" };
  const pt = String(o.prop_type || "");
  const isHouse = ["아파트", "단독/다가구", "연립/다세대", "오피스텔"].indexOf(pt) >= 0;
  const area = Number(o.area_exclusive_sqm || 0);
  const priceEok = priceMan / 10000;
  let acqPct, eduPct, agriPct, totalPct;
  if (isHouse) {
    if (priceEok <= 6) acqPct = 1;
    else if (priceEok <= 9) acqPct = Math.round(((priceEok * 2 / 3) - 3) * 10000) / 10000;
    else acqPct = 3;
    eduPct = Math.round(acqPct * 0.1 * 10000) / 10000;
    agriPct = area > 85 ? 0.2 : 0;
    totalPct = Math.round((acqPct + eduPct + agriPct) * 10000) / 10000;
  } else {
    acqPct = 4; eduPct = 0.4; agriPct = 0.2; totalPct = 4.6;
  }
  const areaNote = isHouse && area <= 0 ? " (전용 85㎡ 이하 면제·초과 시 0.2%)" : "";
  const wo = Math.round(priceMan * 10000);
  const amt = (pct) => `${fmtFeeWon(Math.round(wo * pct / 100))}원`;
  const text = [
    `취득세 ${acqPct}%${isHouse && priceEok > 6 && priceEok <= 9 ? `(6억 초과~9억 이하 누진세율)` : ""} (${amt(acqPct)})`,
    isHouse ? `지방교육세 ${eduPct}% (${amt(eduPct)})` : `지방교육세 ${eduPct}% (${amt(eduPct)})`,
    isHouse ? `농어촌특별세 ${agriPct}%${areaNote} (${amt(agriPct)})` : `농어촌특별세 ${agriPct}% (${amt(agriPct)})`,
    `합계 ${totalPct}% (${amt(totalPct)})`,
    "1주택·기본세율 참고치 (다주택·중과·감면 별도 확인)",
  ].join(" · ");
  return { text: text };
}
function legalPrivateRentalInfo(it, ex) {
  const reg = mgrMergedRegistry(it, ex) || null;
  const pr = reg && reg.private_rental ? reg.private_rental : null;
  if (pr && pr.detected) return { value: "등록 — 민간임대주택(갑구 부기등기)", detail: "등기부 갑구 부기등기에서 민간임대주택·임대사업자 기재 확인" };
  if (pr && pr.matches && pr.matches.length) return { value: "확인 필요", detail: "민간임대 기재가 말소 표시됨 — 등기부 원본 대조 필요" };
  return { value: "등기부상 기재 미확인", detail: "등기부만으로 민간임대 아님을 단정하지 않음 — 임대사업자 등록 여부는 임대인·임대주택정보체계 확인" };
}
function buildAutoLegalPrefill(it, tab, parcelOverride) {
  const ex = parseExtra(it);
  const s = STATE.settings || {};
  const p = parcelOverride || ((_lastParcelData && _lastParcelData._addr === it.address) ? _lastParcelData : (_legalParcelCache[it.address] || {}));
  const md = ex.mgmt_detail || {};
  const mgmtBreak = (!md.unknown && Number(it.mgmt_fee_man || 0) >= 10)
    ? [["일반",md.gen],["전기",md.elec],["수도",md.water],["가스",md.gas],["난방",md.heat],["인터넷",md.net],["TV",md.tv],["기타",md.etc]]
        .filter(([,v]) => v).map(([k,v]) => `${k} ${v}만`).join(", ")
    : "";
  const mgmtSummary = Number(it.mgmt_fee_man || 0) > 0
    ? `월 ${it.mgmt_fee_man}만원${mgmtBreak ? ` (${mgmtBreak})` : (md.unknown ? " (세부 비목 미제시)" : "")}`
    : "";
  const areaLand = Number(it.area_land_sqm || 0) > 0 ? `${it.area_land_sqm}㎡` : (p.landArea ? `${p.landArea}㎡` : "");
  const areaEx = Number(it.area_exclusive_sqm || 0) > 0 ? `${it.area_exclusive_sqm}㎡` : "";
  const areaSup = Number(it.area_supply_sqm || 0) > 0 ? `${it.area_supply_sqm}㎡` : "";
  const areaNote = [
    areaLand ? `대지 ${areaLand}` : "",
    areaSup ? `공급/연면적 ${areaSup}` : "",
    areaEx ? `전용 ${areaEx}` : "",
    it.floor ? `층수 ${it.floor}${it.total_floor ? `/${it.total_floor}` : ""}` : "",
    it.direction ? `방향 ${it.direction}` : "",
    it.approval_date ? `사용승인 ${fmtDateStr(it.approval_date)}` : "",
  ].filter(Boolean).join(" · ");
  const bcrFar = [
    p.bcr ? `건폐율 ${p.bcr}%` : "",
    p.far ? `용적률 ${p.far}%` : "",
  ].filter(Boolean).join(" / ");
  const pre = {};
  if (tab === "contract") {
    const today = new Date().toISOString().slice(0, 10);
    pre.contract_date = today;
    pre.disc_issue_date = today;
    pre.delivery_date = ex.move_in || "";
    /* [2026.12.31.7] .53 6번 — 매도(임대인) 정보(owner_info)도 확인·설명서·계약서 매도인 칸 자동 채움에 반영 */
    const _oi = (ex.owner_info && typeof ex.owner_info === "object") ? ex.owner_info : {};
    pre.seller_name = ex.owner_name || _oi.name || "";
    pre.seller_phone = ex.owner_phone || _oi.phone || "";
    pre.right_transfer = it.deal_type === "매매" ? "소유권 이전 및 인도" : `${it.deal_type || "임대차"} 목적물 인도`;
    if (it.deal_type === "월세" || it.deal_type === "단기임대") {
      pre.deposit = it.price_man ? `보증금 ${fmtPriceMan(it.price_man)}` : "";
      pre.rent_pay_day = it.rent_man ? `월 ${fmtPriceMan(it.rent_man)}` : "";
    } else if (it.price_man) {
      pre.balance = `총액 ${fmtPriceMan(it.price_man)} 기준 (협의)`;
    }
    pre.special_terms = [
      areaNote ? `물건 현황: ${areaNote}` : "",
      legalViolationNorm(ex.violation) === "위반건축물" ? `본 건은 위반건축물 상태임을 확인함.` : "",
      it.parking ? `주차: ${it.parking}` : "",
      mgmtSummary ? `관리비: ${mgmtSummary}` : "",
      it.features ? `참고사항: ${it.features}` : "",
    ].filter(Boolean).join("\n");
    /* [2027.01.02.2] .89 6번 — 법무부 표준 임대차계약서(주택·상가) 입력값 자동 채움 */
    if (window.StandardContractForms && StandardContractForms.kindOf(it) !== "sale") {
      pre.jimok_pub = p.jimok || (it.prop_type === "토지" ? "" : "대");
      pre.structure = p.structure || ex.structure || "";
      pre.use_pub = p.mainPurpose || it.prop_type || "";
      const _addrRoad = it.road_address || it.address || "";
      pre.hl_addr = _addrRoad; pre.cl_addr = _addrRoad;
      pre.hl_land_area = areaLand; pre.cl_land_area = areaLand;
      pre.hl_bldg_area = areaSup || areaEx || ""; pre.cl_bldg_area = areaSup || areaEx || "";
      pre.hl_part_area = areaEx || areaSup || ""; pre.cl_part_area = areaEx || areaSup || "";
      const _part = [it.floor, it.ho || it.unit_no || ""].filter(Boolean).join(" ");
      pre.hl_part_addr = _part; pre.cl_part_addr = _part;
      const _dk = it.deal_type === "전세" ? "전세" : ((Number(it.price_man) || 0) > 0 ? "보증금 있는 월세" : "월세");
      pre.hl_deal_kind = _dk; pre.cl_deal_kind = _dk;
      pre.hl_contract_kind = "신규 계약";
      if (Number(it.price_man) > 0) {
        pre.hl_deposit_num = String(it.price_man); pre.cl_deposit_num = String(it.price_man);
        pre.hl_converted_deposit = _dk === "전세" ? `${fmtPriceMan(it.price_man)}` : (Number(it.rent_man) > 0 ? `보증금 ${fmtPriceMan(it.price_man)} + 월 ${fmtPriceMan(it.rent_man)}×100` : "");
        pre.cl_converted_deposit = pre.hl_converted_deposit;
      }
      if (Number(it.rent_man) > 0) pre.rent_pay_day = fmtPriceMan(it.rent_man);
      const _bf = brokerFeeAutoFields(it) || {};
      const _feeWon = feeWonFromText(_bf.fee_broker);
      if (_feeWon > 0) { pre.hl_fee_amount = String(_feeWon); pre.cl_fee_amount = String(_feeWon); }
      pre.hl_mediation = "동의"; pre.hl_detail_addr_agree = "동의"; pre.hl_rebuild_plan = "없음";
      pre.hl_repair_need = "없음";
    }
    return pre;
  }
  pre.jimok_pub = p.jimok || (it.prop_type === "토지" ? "" : "대");
  pre.jimok_act = pre.jimok_pub;
  pre.land_share = areaLand;
  pre.area_note = areaNote;
  pre.structure = p.structure || ex.structure || "";
  pre.use_pub = p.mainPurpose || it.prop_type || "";
  pre.use_act = pre.use_pub;
  pre.violation = legalViolationNorm(ex.violation || "확인 불가");
  pre.zone = p.zone || "";
  pre.plan_fac = p.planFac || "";
  pre.permit_area = p.permitArea || "";
  pre.bcr_far = bcrFar;
  pre.jiga_pub = p.jigaTotalText || "";
  pre.road = p.roadCond || "";
  pre.transit = p.transit || "";
  pre.school = p.school || "";
  pre.amenity = p.amenity || "";
  pre.dislike_1km = p.dislike || "";
  const parkingBits = [];
  if (it.parking) parkingBits.push(it.parking);
  if (Number(p.parkingCount || 0) > 0) parkingBits.push(`건축물대장 주차 ${Number(p.parkingCount)}대`);
  pre.parking_type = parkingBits.join(" · ");
  // [2026.12.27.2] 경비·관리주체(security_mgmt)와 관리비 부과방식(mgmt_method)을 같은 값으로 복사하지 않는다.
  pre.mgmt_method = mgmtSummary ? `관리비 부과: ${mgmtSummary}` : "";
  const tr = legalTopRepayInfo(it, tab === "disc_2");
  pre.top_repay_range = tr.rangeText;
  pre.top_repay = tr.repayText;
  const tax = legalAcquisitionTaxInfo(it);
  pre.taxes = tax.text;
  const pr = legalPrivateRentalInfo(it, ex);
  if (tab === "disc_1" || tab === "disc_2") {
    pre.priv_rental = pr.value;
    pre.priv_rental_detail = pr.detail;
  }
  Object.assign(pre, brokerFeeAutoFields(it));
  pre.guide_person = s.broker_name ? `개업공인중개사 ${s.broker_name}${s.reg_no ? ` (${s.reg_no})` : ""} · 신분고지 완료` : "";
  if (it.features) pre.undisclosed = `참고(매물 특징): ${it.features}`;
  /* [2027.01.02.2] .89 7번 — 인라인 체크박스 기본값(공적 자료에서 확인된 값만) */
  if (p.permitArea) {
    if (p.permitArea.includes("토지거래허가")) pre.i_permit_land = "토지거래허가구역";
    if (p.permitArea.includes("투기과열")) pre.i_permit_over = "투기과열지구";
    if (p.permitArea.includes("토지투기")) pre.i_spec_land = "토지투기지역";
    if (p.permitArea.includes("주택투기")) pre.i_spec_house = "주택투기지역";
  }
  if (p.dislike) pre.dislike_flag = "있음(종류 및 위치)";
  else pre.dislike_flag = "없음";
  pre.deal_line = (it.deal_type === "매매" || it.deal_type === "교환") ? "매매ㆍ교환" : "임대";
  pre.deal_line2 = pre.deal_line;
  pre.i_evidence1 = "토지대장, 건축물대장, 토지이용계획확인서";
  pre.i_evidence2 = tab === "disc_2" ? "토지대장, 건축물대장, 토지이용계획확인서" : "토지대장, 토지이용계획확인서";
  if (tab === "disc_1") {
    pre.subtype = it.prop_type === "단독/다가구" ? "단독주택"
      : (it.prop_type === "오피스텔" ? "주거용 오피스텔" : "공동주택");
  } else if (tab === "disc_2") {
    pre.subtype = it.prop_type === "공장/창고" ? "공업용" : "상업용";
  } else if (tab === "disc_4") {
    pre.subtype = "공장재단";
  }
  return pre;
}

function applyLegalPrefill(it, tab, parcelOverride) {
  if (!_legalDraft[tab]) _legalDraft[tab] = {};
  const pre = buildAutoLegalPrefill(it, tab, parcelOverride);
  Object.entries(pre).forEach(([k, v]) => {
    if (v && !String(_legalDraft[tab][k] || "").trim()) {
      _legalDraft[tab][k] = String(v);
    }
  });
}

const _legalPlaceCache = {};
function legalFmtWon(n) {
  const v = Math.round(Number(n) || 0);
  if (v <= 0) return "-";
  const eok = Math.floor(v / 100000000);
  const man = Math.round((v % 100000000) / 10000);
  const parts = [];
  if (eok) parts.push(`${eok.toLocaleString()}억`);
  if (man) parts.push(`${man.toLocaleString()}만원`);
  return parts.join(" ") || `${fmtFeeWon(v)}원`;
}
async function fetchLegalPlacePrefill(it, lookup) {
  if (!it) return;
  let lat = Number(it.lat), lng = Number(it.lng);
  if (!(lat && lng) && lookup) {
    lat = Number(lookup.lat || (lookup.place && lookup.place.lat) || (lookup.coord && lookup.coord.lat) || 0);
    lng = Number(lookup.lng || (lookup.place && lookup.place.lng) || (lookup.coord && lookup.coord.lng) || 0);
  }
  if (!(lat && lng)) return;
  const key = `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;
  if (_legalPlaceCache[key]) {
    const c = _legalPlaceCache[key];
    _legalParcelCache[it.address] = Object.assign(_legalParcelCache[it.address] || { _addr: it.address }, { transit: c.transit, school: c.school, amenity: c.amenity, dislike: c.dislike });
    if (_legalItem && _legalItem.id === it.id) { applyLegalPrefill(it, _legalTab, _legalParcelCache[it.address]); renderLegalModal(); }
    return;
  }
  try {
    const r = await fetch(`api/legal_place?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`).then(res => res.json());
    if (!r || !r.ok || !r.texts) return;
    const c = { transit: r.texts.transit || "", school: r.texts.school || "", amenity: r.texts.amenity || "", dislike: r.texts.nonpreferred || "" };
    _legalPlaceCache[key] = c;
    const prev = _legalParcelCache[it.address] || { _addr: it.address };
    _legalParcelCache[it.address] = Object.assign({}, prev, c);
    if (_legalItem && _legalItem.id === it.id) {
      applyLegalPrefill(it, _legalTab, _legalParcelCache[it.address]);
      renderLegalModal();
    }
  } catch (e) {}
}
async function fetchLegalParcelPrefill(it) {
  if (!it || !it.address || _legalParcelCache[it.address]) return;
  try {
    /* [2027.01.02.4] .91 5번 — /api/lookup 전체 파이프라인(실거래·유사거래·직방·상가정보·추정시세) 대신
       토지·건축물 기본값만 돌려주는 경량 엔드포인트를 쓴다(캐시가 있으면 외부 호출 0). */
    const r = await fetch(`api/legal_parcel_prefill?q=${encodeURIComponent(it.address)}`, { credentials: "same-origin" }).then(res => res.json());
    const d = r && r.ok ? r : null;
    if (!d) return;
    const b = d.building || (Array.isArray(d.buildings) && d.buildings[0]) || {};
    const l = d.land || {};
    let officialWon = Number(l.official_won || 0);
    if (!(officialWon > 0) && Array.isArray(l.trend) && l.trend.length) {
      officialWon = Number(l.trend[l.trend.length - 1] || 0) * 10000;
    }
    const landArea = Number(l.area || l.parea || d.land_area || 0);
    let jiga = (d.jiga && (d.jiga.total_text || d.jiga.price_text)) || l.jiga_text || "";
    if (!jiga && officialWon > 0) {
      jiga = `㎡당 ${fmtFeeWon(officialWon)}원${l.official_ym ? ` (${l.official_ym} 기준)` : ""}${landArea > 0 ? ` · 공시지가 총액 ${legalFmtWon(officialWon * landArea)}` : ""}`;
    }
    const parsed = {
      _addr: it.address,
      jimok: l.jimok || d.jimok || "",
      landArea: landArea || "",
      zone: l.zone || l.use_zone || d.zone || "",
      bcr: b.bc_rat || b.bcr || (l.limitations && l.limitations.bcr && l.limitations.bcr.pct) || "",
      far: b.vl_rat || b.far || (l.limitations && l.limitations.far && l.limitations.far.pct) || "",
      structure: b.strct_cd_nm || b.strct || b.structure || "",
      mainPurpose: b.main_purps || b.main_purpose || "",
      jigaTotalText: jiga,
      roadCond: l.road_side || l.road_cond || l.road || "",
      parkingCount: Number(b.parking_cnt || b.parkingTotal || b.parking || 0) || 0,
      planFac: "",
      permitArea: "",
    };
    // [2026.12.27.2] 토지이용계획·공법상 규제는 /api/land_act로 보강한다(토지이음 장애 시 lookup만 사용).
    const pnu = d.pnu || d.store_pnu || (d.place && d.place.pnu) || l.pnu || "";
    const laP = (String(pnu).length === 19) ? fetch(`api/land_act?pnu=${encodeURIComponent(pnu)}`).then(x => x.json()).catch(() => null) : Promise.resolve(null);
    fetchLegalPlacePrefill(it, d);
    let la = null;
    try { la = await laP; } catch (e) { la = null; }
    if (la && la.ok) {
      const zs = (la.zones || la.land_use_zones || []).filter(Boolean);
      if (!parsed.zone && zs.length) parsed.zone = zs.join(" · ");
      const other = (la.other_laws || []).filter(Boolean);
      const planBits = other.slice();
      (la.land_use_zones || []).forEach(z => { if (z && z !== parsed.zone && planBits.indexOf(z) === -1) planBits.push(z); });
      parsed.planFac = planBits.join(" · ");
      const allTxt = ((la.items || []).map(it => `${it.category || ""} ${it.name || ""}`)).concat(planBits, zs).join(" ");
      const permitWords = ["토지거래허가", "투기과열", "투기지역", "조정대상", "개발제한", "용도구역", "보전관리", "생산관리", "농지취득자격"];
      const hits = [];
      permitWords.forEach(w => { if (allTxt.includes(w) && hits.indexOf(w) === -1) hits.push(w); });
      parsed.permitArea = hits.join(" · ");
    }
    const prevCache = _legalParcelCache[it.address] || {};
    _legalParcelCache[it.address] = Object.assign({}, prevCache, parsed);
    if (_legalItem && _legalItem.id === it.id) {
      applyLegalPrefill(it, _legalTab, _legalParcelCache[it.address]);
      renderLegalModal();
    }
  } catch (e) {}
}

function openLegalModal(id, mode = "disc") {
  const it = STATE.listings.find(x => x.id === id);
  if (!it) return;
  _legalItem = it;
  _legalMode = mode === "contract" ? "contract" : "disc";
  const locked = isLegalLocked(it);
  _legalPreview = locked;
  const ex = parseExtra(it);
  _legalDraft = JSON.parse(JSON.stringify(ex.legal || {}));
  // [2026.12.27.2] 예전 자동 채움값 정리 — 경비·관리 중복, 민간임대 '해당 없음' 단정 제거
  const prInfo = legalPrivateRentalInfo(it, ex);
  Object.keys(_legalDraft || {}).forEach(t => {
    const d = _legalDraft[t];
    if (!d || typeof d !== "object") return;
    if (d.violation) d.violation = legalViolationNorm(d.violation);
  });
  ["disc_1", "disc_2"].forEach(t => {
    const d = _legalDraft[t];
    if (!d) return;
    if (!d.priv_rental || /해당 없음|미등록|적법/.test(String(d.priv_rental))) d.priv_rental = prInfo.value;
    if (!d.priv_rental_detail || /등기부상|등기부만으로/.test(String(d.priv_rental_detail))) d.priv_rental_detail = prInfo.detail;
    if (d.security_mgmt && d.mgmt_method && d.security_mgmt === d.mgmt_method && /월\s/.test(String(d.security_mgmt))) d.security_mgmt = "";
  });
  _legalTab = _legalMode === "contract" ? "contract" : defaultLegalTab(it.prop_type);
  if (!locked) applyLegalPrefill(it, _legalTab);
  _legalSubIdx = 0;
  const modeLabel = _legalMode === "contract" ? "거래계약서" : "확인·설명서";
  document.getElementById("legalTitle").textContent = `${locked ? "🔒" : (_legalMode === "contract" ? "📜" : "📄")} ${modeLabel} · ${it.title}${locked ? " (보관본·수정불가)" : ""}`;
  renderLegalModal();
  openModal("legalModal");
  if (!locked) fetchLegalParcelPrefill(it);
}

const LAW_FORM_URLS = {
  disc_1: "https://www.law.go.kr/LSW/lsBylInfoPLinkR.do?bylBrNo=00&bylCls=BF&bylEfYdYn=Y&bylNo=0020&lsNm=%EA%B3%B5%EC%9D%B8%EC%A4%91%EA%B0%9C%EC%82%AC%EB%B2%95+%EC%8B%9C%ED%96%89%EA%B7%9C%EC%B9%99",
  disc_2: "https://www.law.go.kr/LSW/lsBylInfoPLinkR.do?bylBrNo=02&bylCls=BF&bylEfYdYn=Y&bylNo=0020&lsNm=%EA%B3%B5%EC%9D%B8%EC%A4%91%EA%B0%9C%EC%82%AC%EB%B2%95+%EC%8B%9C%ED%96%89%EA%B7%9C%EC%B9%99",
  disc_3: "https://www.law.go.kr/LSW/lsBylInfoPLinkR.do?bylBrNo=03&bylCls=BF&bylEfYdYn=Y&bylNo=0020&lsNm=%EA%B3%B5%EC%9D%B8%EC%A4%91%EA%B0%9C%EC%82%AC%EB%B2%95+%EC%8B%9C%ED%96%89%EA%B7%9C%EC%B9%99",
  disc_4: "https://www.law.go.kr/LSW/lsBylInfoPLinkR.do?bylBrNo=04&bylCls=BF&bylEfYdYn=Y&bylNo=0020&lsNm=%EA%B3%B5%EC%9D%B8%EC%A4%91%EA%B0%9C%EC%82%AC%EB%B2%95+%EC%8B%9C%ED%96%89%EA%B7%9C%EC%B9%99",
  contract: "https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lspttninfSeq=106767",
};

function lchk(label, checked) {
  return `<span class="lform-chk">${checked ? "■" : "□"} ${esc(label)}</span>`;
}


const LEGAL_GUIDE = {
  disc_1: [
    ["작성방법(주거용 건축물)", "<작성일반>", "1. \"[ ]\"있는 항목은 해당하는 \"[ ]\"안에 √로 표시합니다.", "2. 세부항목 작성 시 해당 내용을 작성란에 모두 작성할 수 없는 경우에는 별지로 작성하여 첨부하고, 해당란에는 \"별지 참고\"라고 적습니다.", "<세부항목>", "1. 「확인ㆍ설명자료」 항목의 \"확인ㆍ설명 근거자료 등\"에는 개업공인중개사가 확인·설명 과정에서 제시한 자료를 적으며, \"대상물건의 상태에 관한 자료요구 사항\"에는 매도(임대)의뢰인에게 요구한 사항 및 그 관련 자료의 제출 여부와⑩ 실제 권리관계 또는 공시되지 않은 물건의 권리사항부터 ⑬ 환경조건까지의 항목을 확인하기 위한 자료의 요구 및 그 불응 여부를 적습니다.", "2. ① 대상물건의 표시부터 ⑨ 취득 시 부담할 조세의 종류 및 세율까지는 개업공인중개사가 확인한 사항을 적어야 합니다.", "3. ① 대상물건의 표시는 토지대장 및 건축물대장 등을 확인하여 적고, 건축물의 방향은 주택의 경우 거실이나 안방 등주실(主室)의 방향을, 그 밖의 건축물은 주된 출입구의 방향을 기준으로 남향, 북향 등 방향을 적고 방향의 기준 이 불분명한 경우 기준(예: 남동향 － 거실 앞 발코니 기준)을 표시하여 적습니다.", "※ 건축물대장에서“내진설계 적용여부”,“내진능력”을  확인하기 어려운 경우에는‘확인불가’등으로 그 사유를 적습니다.", "4. ② 권리관계의 \"등기부 기재사항\"은 등기사항증명서를 확인하여 적습니다. 가. 대상물건에 신탁등기가 되어 있는 경우에는 수탁자 및 신탁물건(신탁원부 번호)임을 적고, 신탁원부 약정사항에 명시된 대상물건에 대한 임대차계약의 요건(수탁자 및 수익자의 동의 또는 승낙, 임대차계약 체결의 당사자, 그 밖의 요건 등)등 주요내용을 확인하여 그 요건에 따라 유효한 임대차계약을 체결할 수 있음을 설명하면서 신탁원부를 제시해야 합니다. 나. 대상물건에 공동담보가 설정되어 있는 경우에는 공동담보 목록 등을 확인하여 공동담보의 채권최고액 등 해당중개물건의 권리관계를 명확히 적고 설명해야 합니다.", "※ 예를 들어, 다세대주택 건물 전체에 설정된 근저당권 현황을 확인ㆍ제시하지 않으면서, 계약대상 물건이 포함된 일부호실의 공동담보 채권최고액이 마치 건물 전체에 설정된 근저당권의 채권최고액인 것처럼 중개의뢰인을 속이는 경우에는 「공인중개사법」 위반으로 형사처벌 대상이 될 수 있습니다. 다. \"계약갱신요구권 행사여부\"는 대상물건이 「주택임대차보호법」의 적용을 받는 주택으로서 임차인이 있는 경우 매도인(임대인)으로부터 계약갱신요구권 행사 여부에 관한 사항을 확인할 수 있는 서류를 받으면 \"확인\"에√로 표시하여 해당 서류를 첨부하고, 서류를 받지 못한 경우 \"미확인\"에 √로 표시하며, 임차인이 없는 경우에는 \"해당 없음\"에 √로 표시합니다. 이 경우 개업공인중개사는 「주택임대차보호법」에 따른 임대인과 임차인의권리ㆍ의무사항을 매수인에게 설명해야 합니다.", "5. ③ 토지이용계획, 공법상 이용제한 및 거래규제에 관한 사항(토지)의 \"건폐율 상한 및 용적률 상한\"은 시ㆍ군의 조례에따라 적고, \"도시·군계획시설\", \"지구단위계획구역, 그 밖의 도시ㆍ군관리계획\"은 개업공인중개사가 확인하여 적으며, \"그 밖의 이용제한 및 거래규제사항\"은 토지이용계획확인서의 내용을 확인하고, 공부에서 확인할 수 없는 사항은부동산종합공부시스템 등에서 확인하여 적습니다(임대차의 경우에는 생략할 수 있습니다).", "6. ④ 임대차 확인사항은 다음 각 목의 구분에 따라 적습니다. 가. 「주택임대차보호법」 제3조의7에 따라 임대인이 확정일자 부여일, 차임 및 보증금 등 정보(확정일자 부여 현황정보) 및 국세 및 지방세 납세증명서(국세 및 지방세 체납 정보)의 제출 또는 열람 동의로 갈음했는지 구분하여표시하고, 「공인중개사법」 제25조의3에 따른 임차인의 권리에 관한 설명 여부를 표시합니다. 나. 임대인이 제출한 전입세대 확인서류가 있는 경우에는 확인에 √로 표시를 한 후 설명하고, 없는 경우에는 미확인에√로 표시한 후 「주민등록법」 제29조의2에 따른 전입세대확인서의 열람ㆍ교부 방법에 대해 설명합니다(임대인이 거주하는 경우이거나 확정일자 부여현황을 통해 선순위의 모든 세대가 확인되는 경우 등에는‘해당 없음’에 √로 표시합니다). 다. 최우선변제금은 「주택임대차보호법 시행령」 제10조(보증금 중 일정액의 범위 등) 및 제11조(우선변제를 받을임차인의 범위)를 확인하여 각각 적되, 근저당권 등 선순위 담보물권이 설정되어 있는 경우 선순위 담보물권 설정당시의 소액임차인범위 및 최우선변제금액을 기준으로 적어야 합니다. 라. \"민간임대 등록여부\"는 대상물건이 「민간임대주택에 관한 특별법」에 따라 등록된 민간임대주택인지 여부를 같은 법 제60조에 따른 임대주택정보체계에 접속하여 확인하거나 임대인에게 확인하여 \"[ ]\"안에 √로 표시하고, 민간임대주택인 경우 같은 법에 따른 권리ㆍ의무사항을 임대인 및 임차인에게 설명해야 합니다. 6 ====="],
    ["7. ⑥ 관리비 및 공동관리비는 직전 1년간 월평균 관리비 등을 기초로 산출한 총 금액을 적되, 관리비에 포함되는 비목 및 사용량 또는 비용 확인이 가능한 비목들에 대해서는 해당하는 곳에 √로 표시하며, 그 밖의 비목에 대해서는 √로 표시한 후 비목 내역을 적습니다. 공동관리비 금액은 관리비 총 금액에서 검침기 등을 통해 세대별로 사용량을 알수 있거나 비용을 고정적으로 정해 두어 확인이 가능한 비목을 제외한 금액들을 의미합니다. 관리비 부과방식은 해당하는 곳에 √로 표시하고, 그 밖의 부과방식을 선택한 경우에는 그 부과방식에 대해서 작성해야 합니다. 이 경우세대별 사용량을 계량하여 부과하는 전기료, 수도료 등 비목은 실제 사용량에 따라 금액이 달라질 수 있고, 이에따라 관리비 및 공동관리비가 변동될 수 있음을 설명해야 합니다.", "8. ⑦ 비선호시설(1㎞이내)의 \"종류 및 위치\"는 대상물건으로부터 1㎞ 이내에 사회통념상 기피 시설인 화장장ㆍ봉안당ㆍ공동묘지ㆍ쓰레기처리장ㆍ쓰레기소각장ㆍ분뇨처리장ㆍ하수종말처리장 등의 시설이 있는 경우, 그 시설의 종류 및 위치를 적습니다.", "9. ⑧ 거래예정금액 등의 \"거래예정금액\"은 중개가 완성되기 전 거래예정금액을, \"개별공시지가(㎡당)\" 및 \"건물(주택) 공시가격\"은 중개가 완성되기 전 공시된 공시지가 또는 공시가격을 적습니다[임대차의 경우에는 \"개별공시지가(㎡당)\" 및 \"건물(주택)공시가격\"을 생략할 수 있습니다].", "10. ⑨ 취득 시 부담할 조세의 종류 및 세율은 중개가 완성되기 전 「지방세법」의 내용을 확인하여 적습니다(임대차의 경우에는 제외합니다).", "11. ⑩ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항은 매도(임대)의뢰인이 고지한 사항(법정지상권, 유치권, 「주택임대차보호법」에 따른 임대차, 토지에 부착된 조각물 및 정원수, 계약 전 소유권 변동 여부, 도로의 점용허가 여부 및 권리ㆍ의무 승계 대상 여부 등)을 적습니다. 「건축법 시행령」 별표 1 제2호에 따른 공동주택(기숙사는제외합니다) 중 분양을 목적으로 건축되었으나 분양되지 않아 보존등기만 마쳐진 상태인 공동주택에 대해 임대차계약을 알선하는 경우에는 이를 임차인에게 설명해야 합니다.", "※ 임대차계약의 경우 현재 존속 중인 임대차의 임대보증금, 월 단위의 차임액, 계약기간 및 임대차 계약의 장기수선충당금의 처리 등을 확인하여 적습니다. 그 밖에 경매 및 공매 등의 특이사항이 있는 경우 이를 확인하여 적습니다.", "12. ⑪ 내부ㆍ외부 시설물의 상태(건축물), ⑫ 벽면ㆍ바닥면 및 도배 상태와 ⑬ 환경조건은 중개대상물에 대해 개업공인중개사가 매도(임대)의뢰인에게 자료를 요구하여 확인한 사항을 적고, ⑪ 내부ㆍ외부 시설물의 상태(건축물)의 \"그 밖의 시설물\"은 가정자동화 시설(Home Automation 등 IT 관련 시설)의 설치 여부를 적습니다.", "13. ⑮ 중개보수 및 실비는 개업공인중개사와 중개의뢰인이 협의하여 결정한 금액을 적되 \"중개보수\"는 거래예정금액을 기준으로 계산하고, \"산출내역(중개보수)\"은 \"거래예정금액(임대차의 경우에는 임대보증금 + 월 단위의 차임액 ×100) × 중개보수 요율\"과 같이 적습니다. 다만, 임대차로서 거래예정금액이 5천만원 미만인 경우에는 \"임대보증금 + 월 단위의 차임액 × 70\"을 거래예정금액으로 합니다.", "14. 공동중개 시 참여한 개업공인중개사(소속공인중개사를 포함합니다)는 모두 서명ㆍ날인해야 하며, 2명을 넘는 경우에는 별지로 작성하여 첨부합니다.", "※ 민간임대주택은 「민간임대주택에 관한 특별법」 제5조에 따른 임대사업자가 등록한 주택으로서, 임대인과 임차인 간 임대차계약(재계약 포함) 시에는 다음의 사항이 적용됩니다.", "- 「민간임대주택에 관한 특별법」 제44조에 따라 임대의무기간 중 임대료 증액청구는 5퍼센트의 범위에서 주거비 물가지수, 인근 지역의 임대료 변동률 등을 고려하여 같은 법 시행령으로 정하는 증액비율을 초과하여 청구할 수 없으며, 임대차계약 또는임대료 증액이 있은 후 1년 이내에는 그 임대료를 증액할 수 없습니다.", "- 「민간임대주택에 관한 특별법」 제45조에 따라 임대사업자는 임차인이 의무를 위반하거나 임대차를 계속하기 어려운 경우 등에 해당하지 않으면 임대의무기간 동안 임차인과의 계약을 해제ㆍ해지하거나 재계약을 거절할 수 없습니다."],
  ],
  disc_2: [
    ["작성방법(비주거용 건축물)", "<작성일반>", "1. “[ ]”있는 항목은 해당하는 “[ ]”안에 √로 표시합니다.", "2. 세부항목 작성 시 해당 내용을 작성란에 모두 작성할 수 없는 경우에는 별지로 작성하여 첨부하고, 해당란에는 “별지 참고”라고 적습니다.", "<세부항목>", "1. 「확인ㆍ설명자료」 항목의 “확인ㆍ설명 근거자료 등”에는 개업공인중개사가 확인ㆍ설명 과정에서 제시한 자료를 적으며, “대상물건의상태에 관한 자료요구 사항”에는 매도(임대)의뢰인에게 요구한 사항 및 그 관련 자료의 제출 여부와 ⑧ 실제 권리관계 또는 공시되지 않은 물건의권리 사항부터 ⑩ 벽면까지의 항목을 확인하기 위한 자료의 요구 및 그 불응 여부를 적습니다.", "2. ① 대상물건의 표시부터 ⑦ 취득 시 부담할 조세의 종류 및 세율까지는 개업공인중개사가 확인한 사항을 적어야 합니다.", "3. ① 대상물건의 표시는 토지대장 및 건축물대장 등을 확인하여 적습니다.", "4. ② 권리관계의 “등기부 기재사항”은 등기사항증명서를 확인하여 적습니다.", "5. ② 권리관계의 “민간임대 등록여부”는 대상물건이 「민간임대주택에 관한 특별법」에 따라 등록된 민간임대주택인지 여부를  같은 법 제60조에 따른 임대주택정보체계에 접속하여 확인하거나 임대인에게 확인하여 “[ ]”안에 √로 표시하고, 민간임대주택인 경우 「민간임대주택에 관한 특별법」에 따른 권리ㆍ의무사항을 임차인에게 설명해야 합니다.", "* 민간임대주택은 「민간임대주택에 관한 특별법」 제5조에 따른 임대사업자가 등록한 주택으로서, 임대인과 임차인간임대차 계약(재계약 포함)시 다음과 같은 사항이 적용됩니다.", "① 같은 법 제44조에 따라 임대의무기간 중 임대료 증액청구는 5퍼센트의 범위에서 주거비 물가지수, 인근 지역의 임대료 변동률 등을 고려하여 같은 법 시행령으로 정하는 증액비율을 초과하여 청구할 수 없으며, 임대차계약 또는 임대료 증액이 있은후 1년 이내에는 그 임대료를 증액할 수 없습니다.", "② 같은 법 제45조에 따라 임대사업자는 임차인이 의무를 위반하거나 임대차를 계속하기 어려운 경우 등에 해당하지 않으면 임대의무기간 동안 임차인과의 계약을 해제ㆍ해지하거나 재계약을 거절할 수 없습니다.", "6. ② 권리관계의 “계약갱신요구권 행사여부”는 대상물건이 「주택임대차보호법」 및 「상가건물 임대차보호법」의 적용을 받는 임차인이있는 경우 매도인(임대인)으로부터 계약갱신요구권 행사 여부에 관한 사항을 확인할 수 있는 서류를 받으면 “확인”에 √로 표시하여 해당 서류를 첨부하고, 서류를 받지 못한 경우 “미확인”에 √로 표시합니다. 이 경우 「주택임대차보호법」및 「상가건물 임대차보호법」에 따른 임대인과 임차인의 권리ㆍ의무사항을 매수인에게 설명해야 합니다.", "7. ③ 토지이용계획, 공법상 이용제한 및 거래규제에 관한 사항(토지)의 “건폐율 상한 및 용적률 상한”은 시ㆍ군의 조례에 따라 적고, “도시ㆍ군계획시설”, “지구단위계획구역, 그 밖의 도시ㆍ군관리계획”은 개업공인중개사가 확인하여 적으며, “그 밖의 이용제한 및 거래규제사항”은 토지이용계획확인서의 내용을 확인하고, 공부에서 확인할 수 없는 사항은 부동산종합공부시스템 등에서 확인하여 적습니다(임대차의 경우에는 생략할 수 있습니다).", "8. ⑥ 거래예정금액 등의 “거래예정금액”은 중개가 완성되기 전 거래예정금액을, “개별공시지가(㎡당)” 및 “건물(주택)공시가격”은 중개가 완성되기 전 공시된 공시지가 또는 공시가격을 적습니다[임대차의 경우에는 “개별공시지가(㎡당)” 및 “건물(주택)공시가격”을 생략할 수 있습니다].", "9. ⑦ 취득 시 부담할 조세의 종류 및 세율은 중개가 완성되기 전 「지방세법」의 내용을 확인하여 적습니다(임대차의 경우에는 제외합니다).", "10. ⑧ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항은 매도(임대)의뢰인이 고지한 사항(법정지상권, 유치권, 「상가건물 임대차보호법」에 따른 임대차, 토지에 부착된 조각물 및 정원수, 계약 전 소유권 변동여부, 도로의 점용허가 여부 및 권리ㆍ의무 승계 대상여부 등) 을 적습니다. 「건축법 시행령」 별표 1 제2호에 따른 공동주택(기숙사는 제외합니다) 중 분양을 목적으로 건축되었으나 분양되지 않아보존등기만 마쳐진 상태인 공동주택에 대해 임대차계약을 알선하는 경우에는 이를 임차인에게 설명해야 합니다.", "※ 임대차계약의 경우 임대보증금, 월 단위의 차임액, 계약기간, 장기수선충당금의 처리 등을 확인하고, 근저당 등이 설정된 경우 채권최고액을 확인하여 적습니다. 그 밖에 경매 및 공매 등의 특이사항이 있는 경우 이를 확인하여 적습니다.", "11. ⑨ 내부ㆍ외부 시설물의 상태(건축물) 및 ⑩ 벽면 및 바닥면은 중개대상물에 대하여 개업공인중개사가 매도(임대)의뢰인에게 자료를요구하여 확인한 사항을 적고, ⑨ 내부ㆍ외부 시설물의 상태(건축물)의 \"그 밖의 시설물\"에는 건축물이 상업용인 경우에는 오수정화시설용량, 공업용인 경우에는 전기용량, 오수정화시설용량 및 용수시설의 내용에 대하여 개업공인중개사가 매도(임대)의뢰인에게 자료를 요구하여 확인한 사항을 적습니다.", "12. ⑪ 중개보수 및 실비의 금액과 산출내역은 개업공인중개사와 중개의뢰인이 협의하여 결정한 금액을 적되 “중개보수”는 거래예정금액을 기준으로 계산하고, “산출내역(중개보수)”은 “거래예정금액(임대차의 경우에는 임대보증금 + 월 단위의 차임액 × 100) × 중개보수요율”과 같이 적습니다. 다만, 임대차로서 거래예정금액이 5천만원 미만인 경우에는 “임대보증금 + 월 단위의 차임액 × 70”을거래예정금액으로 합니다.", "13. 공동중개 시 참여한 개업공인중개사(소속공인중개사를 포함합니다)는 모두 서명ㆍ날인해야 하며, 2명을 넘는 경우에는 별지로 작성하여첨부합니다."],
  ],
  disc_3: [
    ["작성방법(토지)", "<작성일반>", "1. \"［ ］\"있는 항목은 해당하는 \"［ ］\"안에 √로 표시합니다.", "2. 세부항목 작성 시 해당 내용을 작성란에 모두 작성할 수 없는 경우에는 별지로 작성하여 첨부하고, 해당란에는 \"별지 참고\"라고 적습니다.", "<세부항목>", "1. 「확인ㆍ설명 자료」 항목의 \"확인ㆍ설명 근거자료 등\"에는 개업공인중개사가 확인ㆍ설명 과정에서 제시한 자료를적으며, \"대상물건의 상태에 관한 자료요구 사항\"에는 매도(임대)의뢰인에게 요구한 사항 및 그 관련 자료의 제출 여부와⑧ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항의 항목을 확인하기 위한 자료요구 및 그 불응 여부를 적습니다.", "2. ① 대상물건의 표시부터 ⑦ 취득 시 부담할 조세의 종류 및 세율까지는 개업공인중개사가 확인한 사항을 적어야합니다.", "3. ① 대상물건의 표시는 토지대장 등을 확인하여 적습니다.", "4. ② 권리관계의 \"등기부 기재사항\"은 등기사항증명서를 확인하여 적습니다.", "5. ③ 토지이용계획, 공법상 이용제한 및 거래규제에 관한 사항(토지)의 \"건폐율 상한\" 및 \"용적률 상한\"은 시ㆍ군의 조례에 따라 적고, \"도시ㆍ군계획시설\", \"지구단위계획구역, 그 밖의 도시ㆍ군관리계획\"은 개업공인중개사가 확인하여 적으며, 그밖의 사항은 토지이용계획확인서의 내용을 확인하고, 공부에서 확인할 수 없는 사항은 부동산종합공부시스템 등에서 확인하여 적습니다(임대차의 경우에는 생략할 수 있습니다).", "6. ⑥ 거래예정금액 등의 \"거래예정금액\"은 중개가 완성되기 전 거래예정금액을, \"개별공시지가\"는 중개가 완성되기 전 공시가격을 적습니다(임대차의 경우에는 \"개별공시지가\"를 생략할 수 있습니다).", "7. ⑦ 취득 시 부담할 조세의 종류 및 세율은 중개가 완성되기 전 「지방세법」의 내용을 확인하여 적습니다(임대차의 경우에는 제외합니다).", "8. ⑧ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항은 매도(임대)의뢰인이 고지한 사항(임대차, 지상에 점유권 행사여부, 구축물, 적치물, 진입로, 경작물, 계약 전 소유권 변동여부 등)을 적습니다.", "※ 임대차계약이 있는 경우 임대보증금, 월 단위의 차임액, 계약기간 등을 확인하고, 근저당 등이 설정된 경우 채권최고액을 확인하여 적습니다. 그 밖에 경매 및 공매 등의 특이사항이 있는 경우 이를 확인하여 적습니다.", "9. ⑨ 중개보수 및 실비의 금액과 산출내역의 \"중개보수\"는 거래예정금액을 기준으로 계산하고, \"산출내역(중개보수)\"은 \"거래예정금액(임대차의 경우에는 임대보증금 + 월 단위의 차임액 × 100) × 중개보수 요율\"과 같이 적습니다. 다만, 임대차로서 거래예정금액이 5천만원 미만인 경우에는 \"임대보증금 + 월 단위의 차임액 × 70\"을 거래예정금액으로합니다.", "10. 공동중개 시 참여한 개업공인중개사(소속공인중개사를 포함합니다)는 모두 서명ㆍ날인해야 하며, 2명을 넘는 경우에는별지로 작성하여 첨부합니다."],
  ],
  disc_4: [
    ["작성방법(입목ㆍ광업재단ㆍ공장재단)", "<작성일반>", "1. \"［ ］\"있는 항목은 해당하는 \"［ ］\"안에 √로 표시합니다.", "2. 세부항목 작성 시 해당 내용을 작성란에 모두 작성할 수 없는 경우에는 별지로 작성하여 첨부하고, 해당란에는 \"별지 참고\"라고 적습니다.", "<세부항목>", "1. 「확인ㆍ설명 자료」 항목의 \"확인ㆍ설명 근거자료 등\"에는 개업공인중개사가 확인ㆍ설명 과정에서 제시한 자료를 적으며, \"대상물건의 상태에 관한 자료요구 사항\"에는 매도(임대)의뢰인에게 요구한 사항 및 그 관련 자료의 제출 여부와 ⑦ 실제권리관계 또는 공시되지 않은 물건의 권리 사항의 항목을 확인하기 위한 자료요구 및 그 불응 여부를 적습니다.", "2. ① 대상물건의 표시부터 ⑥ 취득 시 부담할 조세의 종류 및 세율까지는 개업공인중개사가 확인한 사항을 적어야 합니다.", "3. ① 대상물건의 표시는 대상물건별 등기사항증명서 등을 확인하여 적습니다.", "4. ② 권리관계의\"등기부 기재사항\"은 등기사항증명서를 확인하여 적습니다.", "5. ③ 재단목록 또는 입목의 생육상태는 공장재단의 경우에는 공장재단 목록과 공장재단 등기사항증명서를, 광업재단의경우에는 광업재단 목록과 광업재단 등기사항증명서를, 입목의 경우에는 입목등록원부와 입목 등기사항증명서를 확인하여 적습니다.", "6. ⑤ 거래예정금액 등의 \"거래예정금액\"은 중개가 완성되기 전의 거래예정금액을 적으며, \"개별공시지가\" 및 \"건물(주택)공시가격\"은 해당하는 경우에 중개가 완성되기 전 공시된 공시지가 또는 공시가격을 적습니다[임대차계약의 경우에는 \"개별공시지가\" 및 \"건물(주택)공시가격\"을 생략할 수 있습니다].", "7. ⑥ 취득 시 부담할 조세의 종류 및 세율은 중개가 완성되기 전 「지방세법」의 내용을 확인하여 적습니다(임대차의 경우에는 제외합니다).", "8. ⑦ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항은 매도(임대)의뢰인이 고지한 사항(임대차, 법정지상권, 법정저당권, 유치권, 계약 전 소유권 변동여부 등)을 적습니다.", "※ 임대차계약이 있는 경우 임대보증금, 월 단위의 차임액, 계약기간 등을 확인하고, 근저당 등이 설정된 경우 채권최고액을 확인하여 적습니다. 그 밖에 경매 및 공매 등의 특이사항이 있는 경우 이를 확인하여 적습니다.", "9. ⑧ 중개보수 및 실비의 금액과 산출내역의 \"중개보수\"는 거래예정금액을 기준으로 계산하고, \"산출내역(중개보수)\"은 \"거래예정금액(임대차의 경우에는 임대보증금 + 월 단위의 차임액 × 100) × 중개보수 요율\"과 같이 적습니다.  다만, 임대차로서 거래예정금액이 5천만원 미만인 경우에는 \"임대보증금 + 월 단위의 차임액 × 70\"을 거래예정금액으로 합니다.", "10. 공동중개 시 참여한 개업공인중개사(소속공인중개사를 포함합니다)는 모두 서명ㆍ날인해야 하며, 2명을 넘는 경우에는 별지로 작성하여 첨부합니다."],
  ],
};

/* ════════════════════════════════════════════════════════════════════════════
   [2026.12.30.10] .45 — 5번: 법정서식(중개대상물 확인·설명서 4종) 법제처 원문 재구성
     · [별지 제20호서식]   [Ⅰ] 주거용 건축물        <개정 2026. 8. 11.> (6쪽, 시행 2026. 8. 28.)
     · [별지 제20호의2서식] [Ⅱ] 비주거용 건축물     <개정 2021. 12. 31.> (4쪽)
     · [별지 제20호의3서식] [Ⅲ] 토지               <개정 2020. 10. 27.> (3쪽)
     · [별지 제20호의4서식] [Ⅳ] 입목·광업재단·공장재단 <개정 2020. 10. 27.> (3쪽)
   원문 표 구조 · 항목 문구 · [ ] 체크박스 · 필수 안내문(HUG 반환보증·30일 신고 등) ·
   서명란(④ 임대차 확인 서명란 · 공동중개 2인 서명란 · 중개보조원 신분고지) · 인쇄 쪽 나눔(작성방법 포함).
   미리보기(mode="print")와 인라인 편집(mode="edit")이 같은 표 구조를 쓴다. */
function legalDiscFormHtml(tab, mode) {
  const isEdit = mode === "edit";
  const it = _legalItem || {};
  const s = STATE.settings || {};
  const d = _legalDraft[tab] || {};
  const dealLbl = it.deal_type || "거래";
  const today = new Date();
  const Y = today.getFullYear(), M = today.getMonth() + 1, D = today.getDate();
  const E = v => esc(String(v == null ? "" : v));
  const vo = k => (d[k] != null ? String(d[k]) : "");
  const areaLand = Number(it.area_land_sqm || 0) > 0 ? `${it.area_land_sqm}㎡` : "";
  const areaEx = Number(it.area_exclusive_sqm || 0) > 0 ? `${it.area_exclusive_sqm}㎡` : "";
  const areaSup = Number(it.area_supply_sqm || 0) > 0 ? `${it.area_supply_sqm}㎡` : "";
  const flStr = [it.floor, it.total_floor ? `총 ${it.total_floor}` : ""].filter(Boolean).join(" / ");
  const fdate = fmtDateStr(it.approval_date || "");
  const inTxt = (k, ph) => isEdit ? `<input class="lin" data-lk="${E(k)}" value="${E(vo(k))}"${ph ? ` placeholder="${E(ph)}"` : ""}>` : E(vo(k));
  const tx = (k, rows, ph) => isEdit ? `<textarea class="lin" data-lk="${E(k)}" rows="${rows || 2}"${ph ? ` placeholder="${E(ph)}"` : ""}>${E(vo(k))}</textarea>` : E(vo(k));
  const dateIn = k => isEdit ? `<div class="ldate-field"><input class="lin ldate-input" data-lk="${E(k)}" data-ldate="${E(k)}" value="${E(vo(k))}" placeholder="YYYY-MM-DD" autocomplete="off"><button type="button" class="lform-btn" data-ldate-open="${E(k)}" aria-label="달력 열기">📅</button></div>` : E(vo(k));
  const addrIn = k => isEdit ? `<input class="lin" data-lk="${E(k)}" value="${E(vo(k))}" placeholder="주소 (검색 후 동·호수 이어 입력)"><button type="button" class="lform-btn" data-addrsearch="${E(k)}">🔍 주소 검색</button>` : E(vo(k));
  const chkEd = k => isEdit ? legalCheckEditorCellHtml(k, tab, vo(k)) : legalCheckPrintHtml(k, tab, vo(k));
  /* [2027.01.02.2] .89 7번 — 서식 안 인라인 □ 선택지: 편집=체크박스, 인쇄=■/□ (한 곳 정의) */
  const ck = k => legalInlineCheckHtml(k, tab, isEdit ? "edit" : "print", vo(k));
  /* [ ] 체크박스형 선택지 — 미리보기: ■/□ 표시, 편집: 드롭다운(현재 값이 목록에 없어도 보존) */
  function pick(k, opts) {
    const cur = String(vo(k) || "").trim();
    if (isEdit) {
      const list = opts.slice();
      if (cur && list.indexOf(cur) < 0) list.unshift(cur);
      return `<select class="lin" data-lk="${E(k)}">` + list.map(o => `<option${o === cur ? " selected" : ""}>${E(o)}</option>`).join("") + "</select>";
    }
    if (!cur) return opts.map(o => lchk(o, false)).join(" ");
    let any = false;
    const out = opts.map(o => {
      const hit = cur === o || cur.replace(/\s+/g, "").indexOf(o.replace(/\s+/g, "")) >= 0;
      if (hit) any = true;
      return lchk(o, hit);
    }).join(" ");
    return out + (any ? "" : ` <span class="lform-chk">→ ${E(cur)}</span>`);
  }
  function pg(no, total, inner) {
    return `<section class="lform-page" data-lform-page="${no}"><div class="lform-page-head">(${total}쪽 중 제${no}쪽)</div>${inner}</section>`;
  }
  const evidenceRow = (first) => {
    const items = first
      ? ["등기권리증", "등기사항증명서", "신탁원부", "토지대장", "건축물대장", "지적도", "임야도", "토지이용계획확인서", "확정일자 부여현황", "전입세대확인서", "국세납세증명서", "지방세납세증명서"]
      : ["등기권리증", "등기사항증명서", "토지대장", "건축물대장", "지적도", "임야도", "토지이용계획확인서"];
    const evKey = first ? "i_evidence1" : "i_evidence2";
    return `<table class="lform-tbl">
      <colgroup><col style="width:18%"><col style="width:12%"><col style="width:70%"></colgroup>
      <tr>
        <th rowspan="2">확인ㆍ설명<br>자료</th>
        <th>확인ㆍ설명<br>근거자료 등</th>
        <td>${isEdit ? legalInlineCheckHtml(evKey, tab, "edit", vo(evKey)) : legalCheckPrintHtml(evKey, tab, vo(evKey))} ${isEdit ? legalInlineCheckHtml("i_evidence_other", tab, "edit", vo("i_evidence_other")) : legalCheckPrintHtml("i_evidence_other", tab, vo("i_evidence_other"))} (${isEdit ? `<span style="display:inline-block;width:90px;">${inTxt("evidence_other", "")}</span>` : E(vo("evidence_other"))})</td>
      </tr>
      <tr>
        <th>대상물건의<br>상태에 관한<br>자료요구 사항</th>
        <td>${isEdit ? tx("evidence_request", 2, "의뢰인에게 요구한 사항 · 제출 여부 · 불응 여부") : E(vo("evidence_request"))}</td>
      </tr>
    </table>
    <table class="lform-tbl">
      <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
      <tr><th colspan="2" style="background:#e2e8f0;">유 의 사 항</th></tr>
      <tr><th>개업공인중개사의<br>확인ㆍ설명 의무</th><td style="font-size:9.5px;">개업공인중개사는 중개대상물에 관한 권리를 취득하려는 중개의뢰인에게 성실ㆍ정확하게 설명하고, 토지대장 등본, 등기사항증명서 등 설명의 근거자료를 제시해야 합니다.</td></tr>
      <tr><th>실제 거래가격<br>신고</th><td style="font-size:9.5px;">「부동산 거래신고 등에 관한 법률」 제3조 및 같은 법 시행령 별표 1 제1호마목에 따른 실제 거래가격은 매수인이 매수한 부동산을 양도하는 경우 「소득세법」 제97조제1항 및 제7항과 같은 법 시행령 제163조제11항제2호에 따라 취득 당시의 실제 거래가액으로 보아 양도차익이 계산될 수 있음을 유의하시기 바랍니다.</td></tr>
    </table>`;
  };
  const confirmNote = `<div class="lform-box-note">「공인중개사법」 제25조제3항 및 제30조제5항에 따라 거래당사자는 개업공인중개사로부터 위 중개대상물에 관한 확인ㆍ설명 및 손해배상책임의 보장에 관한 설명을 듣고, 같은 법 시행령 제21조제3항에 따른 본 확인ㆍ설명서와 같은 법 시행령 제24조제2항에 따른 손해배상책임 보장 증명서류(사본 또는 전자문서)를 수령합니다.</div>`;
  const dateLine = `<div class="lform-date">${Y}년 &nbsp; ${M}월 &nbsp; ${D}일</div>`;
  const partyTbl = () => {
    const row = (label, nk, bk, ak, pk) => `<tr><th rowspan="2">${label}</th><th>주소</th><td>${addrIn(ak)}</td><td rowspan="2" class="c">(서명 또는 날인)</td></tr>
      <tr><th>생년월일 · 전화번호 · 성명</th><td>${inTxt(bk, "생년월일(사업자번호)")} &nbsp; ${inTxt(pk, "전화번호")} &nbsp; ${inTxt(nk, "성명")}</td></tr>`;
    return `<table class="lform-tbl"><colgroup><col style="width:14%"><col style="width:20%"><col style="width:44%"><col style="width:22%"></colgroup>
      ${row("매도인<br>(임대인)", "seller_name", "seller_birth", "seller_addr", "seller_phone")}
      ${row("매수인<br>(임차인)", "buyer_name", "buyer_birth", "buyer_addr", "buyer_phone")}
    </table>`;
  };
  const brokerTbl = (two) => {
    const one = `<tr><th rowspan="3">개업<br>공인중개사</th><th>등록번호</th><td>${E(s.reg_no || "")}</td><th>성명(대표자)</th><td>${E(s.broker_name || "")} <span class="lform-seal">(서명 및 날인)</span></td></tr>
      <tr><th>사무소 명칭</th><td>${E(s.office_name || "")}</td><th>소속공인중개사</th><td><span class="lform-seal">(서명 및 날인)</span></td></tr>
      <tr><th>사무소 소재지</th><td>${E(s.office_addr || s.office_address || "")}</td><th>전화번호</th><td>${E(s.office_phone || "")}</td></tr>`;
    const twoRow = `<tr><th rowspan="3">개업<br>공인중개사<br><span style="font-weight:400;font-size:8px;">(공동중개)</span></th><th>등록번호</th><td></td><th>성명(대표자)</th><td><span class="lform-seal">(서명 및 날인)</span></td></tr>
      <tr><th>사무소 명칭</th><td></td><th>소속공인중개사</th><td><span class="lform-seal">(서명 및 날인)</span></td></tr>
      <tr><th>사무소 소재지</th><td></td><th>전화번호</th><td></td></tr>`;
    return `<table class="lform-tbl"><colgroup><col style="width:10%"><col style="width:14%"><col style="width:30%"><col style="width:14%"><col style="width:32%"></colgroup>${one}${twoRow}</table>`;
  };
  const head = (no, total, titleSub, catLine, dealLine, rev) => `<div class="lform-tag">■ 공인중개사법 시행규칙 [별지 ${no}] ${rev}</div>
    <div class="lform-title">중개대상물 확인ㆍ설명서${titleSub}</div>
    <div class="lform-sub">${catLine}${dealLine ? ` &nbsp;&nbsp; ${dealLine}` : ""}</div>`;
  const guidePages = () => {
    const gps = LEGAL_GUIDE[tab] || [];
    const total = tab === "disc_1" ? 6 : (tab === "disc_2" ? 4 : 3);
    const start = total - gps.length + 1;
    return gps.map((lines, i) => `<section class="lform-page lform-guide" data-lform-page="${start + i}"><div class="lform-page-head">(${total}쪽 중 제${start + i}쪽)</div><div class="lform-guide-body">${lines.map(l => `<div class="lform-guide-p">${E(l)}</div>`).join("")}</div></section>`).join("\n");
  };
  const feeTbl = (note) => `<table class="lform-tbl">
      <colgroup><col style="width:17%"><col style="width:19%"><col style="width:13%"><col style="width:13%"><col style="width:17%"><col style="width:21%"></colgroup>
      <tr><th rowspan="3">중개보수 및 실비의<br>금액과 산출내역</th><th>중개보수</th><th>실비</th><th>계</th><th colspan="2">지급시기</th></tr>
      <tr>
        <td>${inTxt("fee_broker", "예: 1,234,000원")}</td>
        <td>${inTxt("fee_expense", "실비(없으면 비움)")}</td>
        <td>${inTxt("fee_total", "자동 합계")}</td>
        <td colspan="2">${inTxt("fee_due", "예: 계약 시·잔금 시")}</td>
      </tr>
      <tr>
        <td colspan="5"><b>&lt;산출내역&gt;</b><br>중개보수: ${isEdit ? tx("broker_fee", 4, "산출내역") : `<span class="pre">${E(vo("broker_fee"))}</span>`}</td>
      </tr>
    </table>
    ${note ? `<div style="font-size:9px;color:#444;margin:2px 0 5px;">${note}</div>` : ""}`;
  const feeRateNote = `※ 중개보수는 시ㆍ도 조례로 정한 요율한도에서 중개의뢰인과 개업공인중개사가 서로 협의하여 결정하며 부가가치세는 별도로 부과될 수 있습니다.`;
  const feeRateNoteFixed = `※ 중개보수는 거래금액의 1천분의 9 이내에서 중개의뢰인과 개업공인중개사가 서로 협의하여 결정하며, 부가가치세는 별도로 부과될 수 있습니다.`;

  /* ───────────────────────── [Ⅰ] 주거용 건축물 (별지 제20호서식, 6쪽) ───────────────────────── */
  if (tab === "disc_1") {
    const cats = ["단독주택", "공동주택", "주거용 오피스텔"];
    const catLine = isEdit
      ? `<span>주택 유형: <select class="lin" data-lk="subtype" style="display:inline-block;width:auto;min-width:120px;">${cats.map(c => `<option${vo("subtype") === c ? " selected" : ""}>${c}</option>`).join("")}</select></span>`
      : `( 주택 유형: ${cats.map(c => lchk(c, vo("subtype") === c)).join(" ")} )`;
    const dealLine = `( 거래 형태: ${ck("deal_line")} )`;
    const p1 = `
      ${head("제20호서식", 6, "[Ⅰ] (주거용 건축물)", catLine, dealLine, "<개정 2026. 8. 11.>")}
      ${evidenceRow(true)}
      <div class="lform-sec">Ⅰ. 개업공인중개사 기본 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:13%"><col style="width:14%"><col style="width:16%"><col style="width:14%"><col style="width:16%"><col style="width:18%"></colgroup>
        <tr>
          <th rowspan="8">① 대상물건<br>의 표시</th>
          <th rowspan="2">토지</th><th>소재지</th><td colspan="4"><b>${E(it.address || "")}</b></td>
        </tr>
        <tr>
          <th>면적(㎡)</th><td>${E(areaLand)}</td>
          <th rowspan="2">지목</th><th>공부(公簿)상 지목</th><td>${inTxt("jimok_pub")}</td>
        </tr>
        <tr>
          <th rowspan="6">건축물</th><th>실제 이용 상태</th><td>${inTxt("jimok_act")}</td><td colspan="2" rowspan="2"></td>
        </tr>
        <tr>
          <th>전용면적(㎡)</th><td>${E(areaEx || "-")}${areaSup ? ` / 공급 ${E(areaSup)}` : ""}</td><th>대지지분(㎡)</th><td colspan="2">${inTxt("land_share", "대지지분")}</td>
        </tr>
        <tr>
          <th>준공년도<br>(증개축년도)</th><td>${E(fdate || "-")}</td><th rowspan="2">용도</th><th>건축물대장상 용도</th><td>${inTxt("use_pub")}</td>
        </tr>
        <tr>
          <th>구조</th><td>${inTxt("structure")}</td><th>실제 용도</th><td>${inTxt("use_act")}</td>
        </tr>
        <tr>
          <th>방향 (기준: ${inTxt("direction_basis", "예: 거실 앞 발코니")})</th><td colspan="4">${E(it.direction || "")}</td>
        </tr>
        <tr>
          <th>내진설계 적용여부 / 내진능력</th><td colspan="5">${inTxt("seismic", "예: 내진설계 적용 / 확인불가")}</td>
        </tr>
        <tr>
          <th colspan="2">건축물대장상<br>위반건축물 여부</th><td colspan="2">${chkEd("violation")}</td><th>위반내용</th><td colspan="2">${inTxt("violation_detail")}</td>
        </tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:11%"><col style="width:22%"><col style="width:11%"><col style="width:22%"><col style="width:25%"></colgroup>
        <tr>
          <th rowspan="3">② 권리관계</th><th rowspan="2">등기부<br>기재사항</th><th>소유권에 관한 사항 — 토지</th><td>${inTxt("owner_rights_land", "토지 소유권")}</td><th>소유권 외의 권리사항 — 토지</th><td>${inTxt("other_rights_land", "토지 근저당 등")}</td>
        </tr>
        <tr>
          <th>소유권에 관한 사항 — 건축물</th><td>${inTxt("owner_rights", "건축물 소유권")}</td><th>소유권 외의 권리사항 — 건축물</th><td>${inTxt("other_rights", "건축물 근저당 등")}</td>
        </tr>
        <tr>
          <th>신탁등기 여부</th><td colspan="4">${isEdit ? pick("trust", ["해당 없음", "확인", "확인 + 주요내용 설명"]) : pick("trust", ["확인", "유효한 임대차계약 여부 등 주요내용 설명", "해당 없음"])}<div style="font-size:8.5px;color:#475569;margin-top:2px;">신탁원부 약정사항(수탁자·수익자 동의, 임대차계약 요건 등) 주요내용: ${inTxt("trust_detail")}</div></td>
        </tr>
        <tr>
          <th colspan="2">공동담보 여부</th><td colspan="4">${isEdit ? pick("joint_mort", ["해당 없음", "확인", "확인 + 선순위권리관계 설명"]) : pick("joint_mort", ["확인", "공동담보 목록 등 선순위권리관계 설명", "해당 없음"])} <div style="font-size:8.5px;color:#475569;margin-top:2px;">공동담보 목록·채권최고액 등: ${inTxt("joint_mort_detail")}</div></td>
        </tr>
        <tr>
          <th colspan="2">계약갱신요구권<br>행사 여부</th><td colspan="4">${isEdit ? pick("renewal", ["해당 없음", "확인(첨부)", "서류 미확인"]) : pick("renewal", ["서류 확인(첨부)", "서류 미확인", "해당 없음"])}</td>
        </tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:11%"><col style="width:11%"><col style="width:20%"><col style="width:12%"><col style="width:14%"><col style="width:32%"></colgroup>
        <tr>
          <th rowspan="3">③ 토지이용<br>계획, 공법상<br>이용제한 및<br>거래규제에<br>관한 사항<br>(토지)</th>
          <th rowspan="2">지역ㆍ지구</th><th>용도지역</th><td colspan="2">${inTxt("zone", "용도지역/지구/구역")}</td>
          <th>건폐율 상한 / 용적률 상한</th>
        </tr>
        <tr>
          <th>용도지구 · 용도구역</th><td colspan="2">${inTxt("zone_detail", "용도지구 · 용도구역")}</td><td>${inTxt("bcr_far", "건폐율 % / 용적률 %")}</td>
        </tr>
        <tr>
          <th colspan="2">도시ㆍ군계획 시설</th><td>${inTxt("plan_fac", "도시ㆍ군계획시설 · 지구단위계획")}</td>
          <th>허가·신고 구역 여부</th><td>${ck("i_permit_land")} ${isEdit ? inTxt("permit_area", "토지거래허가구역·투기지역 등") : E(vo("permit_area"))}</td>
        </tr>
        <tr>
          <th colspan="2">투기지역 여부</th><td colspan="4">${ck("i_permit_over")} ${ck("i_spec_land")} ${ck("i_spec_house")}</td>
        </tr>
        <tr>
          <th colspan="2">지구단위계획구역, 그 밖의 도시ㆍ군관리계획</th><td colspan="4">${inTxt("plan_district", "지구단위계획구역 등")}</td>
        </tr>
        <tr>
          <th colspan="2">그 밖의 이용제한 및 거래규제사항</th><td colspan="4">${inTxt("plan_limit", "그 밖의 이용제한·거래규제")}</td>
        </tr>
      </table>`;

    const p2 = `
      <table class="lform-tbl">
        <colgroup><col style="width:10%"><col style="width:17%"><col style="width:40%"><col style="width:33%"></colgroup>
        <tr><th rowspan="5">④ 임대차<br>확인사항</th><th>확정일자 부여현황 정보</th><td colspan="2">${isEdit ? pick("fixed_date_info", ["임대인 자료 제출", "열람 동의", "임차인 권리 설명", "미확인", "해당 없음"]) : pick("fixed_date_info", ["임대인 자료 제출", "열람 동의", "임차인 권리 설명"])}</td></tr>
        <tr><th>국세 및 지방세 체납정보</th><td colspan="2">${isEdit ? pick("tax_info", ["임대인 자료 제출", "열람 동의", "임차인 권리 설명", "미확인", "해당 없음"]) : pick("tax_info", ["임대인 자료 제출", "열람 동의", "임차인 권리 설명"])}</td></tr>
        <tr><th>전입세대 확인서</th><td colspan="2">${isEdit ? pick("movein_cert", ["확인(확인서류 첨부)", "미확인(열람ㆍ교부 신청방법 설명)", "해당 없음"]) : pick("movein_cert", ["확인(확인서류 첨부)", "미확인(열람ㆍ교부 신청방법 설명)", "해당 없음"])}</td></tr>
        <tr><th>최우선변제금</th><td colspan="2">소액임차인범위: ${inTxt("top_repay_range", "예: 8,500만원 이하")} &nbsp; 최우선변제금액: ${inTxt("top_repay", "예: 최대 2,800만원 이하")}<div class="legal-basis-note">${E(legalTopRepayInfo(it, false).basis)}</div></td></tr>
        <tr>
          <th>민간임대 등록여부</th>
          <td colspan="2">
            <div>${isEdit ? pick("priv_rental", ["등기부상 기재 미확인", "등록 — 장기일반민간임대주택", "등록 — 공공지원민간임대주택", "등록 — 그 밖의 유형", "미등록", "확인 필요"]) : `${lchk("장기일반민간임대주택", (vo("priv_rental") || "").indexOf("장기일반") >= 0)} ${lchk("공공지원민간임대주택", (vo("priv_rental") || "").indexOf("공공지원") >= 0)} ${lchk("그 밖의 유형", (vo("priv_rental") || "").indexOf("그 밖의") >= 0)} ${lchk("임대보증금 보증 설명", false)} &nbsp; ${lchk("미등록", (vo("priv_rental") || "").indexOf("미등록") >= 0)}`}</div>
            <div style="margin-top:2px;">임대의무기간·임대개시일: ${inTxt("priv_rental_detail", "예: 의무기간 8년 · 개시일 2024-01-01")}</div>
          </td>
        </tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:52%"><col style="width:14%"><col style="width:34%"></colgroup>
        <tr><td rowspan="4" style="vertical-align:middle;">개업공인중개사가 “④ 임대차 확인사항”을 임대인 및 임차인에게 설명하였음을 확인함</td><th>임대인</th><td class="c">(서명 또는 날인)</td></tr>
        <tr><th>임차인</th><td class="c">(서명 또는 날인)</td></tr>
        <tr><th>개업공인중개사</th><td class="c">(서명 또는 날인)</td></tr>
        <tr><th>개업공인중개사<span style="font-weight:400;font-size:8px;">(공동중개)</span></th><td class="c">(서명 또는 날인)</td></tr>
      </table>
      <div class="lform-notes" style="font-size:8.5px;color:#222;line-height:1.5;margin:3px 0 5px;">
        ※ 민간임대주택의 임대사업자는 「민간임대주택에 관한 특별법」 제49조에 따라 임대보증금에 대한 보증에 가입해야 합니다.<br>
        ※ 임차인은 주택도시보증공사(HUG) 등이 운영하는 전세보증금반환보증에 가입할 것을 권고합니다.<br>
        ※ 임대차 계약 후 「부동산 거래신고 등에 관한 법률」 제6조의2에 따라 30일 이내 신고해야 합니다(신고 시 확정일자 자동부여).<br>
        ※ 최우선변제금은 근저당권 등 선순위 담보물권 설정 당시의 소액임차인범위 및 최우선변제금액을 기준으로 합니다.
      </div>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:13%"><col style="width:30%"><col style="width:48%"></colgroup>
        <tr><th rowspan="5">⑤ 입지조건</th><th>도로와의 관계</th><td>${inTxt("road", "(폭×포장·접근성) 예: 8m×6m 도로에 접함 · 포장 · 용이함")}</td><th>접근성: ${ck("i_access")} &nbsp; ${ck("i_pave")}</th></tr>
        <tr><th>대중교통 (버스)</th><td colspan="2">${inTxt("transit_bus", "정류장 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>대중교통 (지하철)</th><td colspan="2">${inTxt("transit_sub", "역 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>주차장</th><td colspan="2">${ck("parking_type")}${isEdit ? "" : (vo("parking_type") ? "" : ` ${E(it.parking || "")}`)}</td></tr>
        <tr><th>교육시설 (초·중·고)</th><td colspan="2">${inTxt("school", "초등학교 · 중학교 · 고등학교 (도보/차량 · 약 분)")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:13%"><col style="width:78%"></colgroup>
        <tr><th rowspan="4">⑥ 관리에<br>관한 사항</th><th>경비실</th><td>${ck("security_present")} &nbsp; ${ck("mgmt_agent")} ${inTxt("security_mgmt", "경비·관리주체 (위탁/자체)")}</td></tr>
        <tr><th>관리비</th><td>관리비 금액: 총 ${inTxt("mgmt_fee_total", "원")} &nbsp; 공동관리비 금액: 총 ${inTxt("mgmt_shared_fee", "원")}</td></tr>
        <tr><th>비목</th><td>관리비 포함 비목: ${inTxt("mgmt_include", "전기료·수도료·가스사용료·난방비·인터넷·TV·그 밖의 비목")}</td></tr>
        <tr><th>부과방식</th><td>${ck("mgmt_method")} ${inTxt("mgmt_method_text", "관리비 부과방식·공동관리비")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:22%"><col style="width:78%"></colgroup>
        <tr><th>⑦ 비선호시설(1km이내)</th><td>${ck("dislike_flag")} ${inTxt("dislike_1km", "종류 및 위치 — 반경 1km 자동 조회")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:30%"><col style="width:26%"><col style="width:26%"></colgroup>
        <tr><th rowspan="2">⑧ 거래예정금액 등</th><th>거래예정금액</th><td colspan="2"><b>${E(priceText(it))}</b></td></tr>
        <tr><th>개별공시지가(㎡당)</th><td colspan="2">${inTxt("jiga_pub", "개별공시지가(㎡당) / 주택공시가격")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
        <tr><th>⑨ 취득 시 부담할<br>조세의 종류 및 세율</th><td>${ck("tax_types")}<div style="margin-top:2px;">${isEdit ? `취득세 ${inTxt("tax_acq", "%")} &nbsp; 농어촌특별세 ${inTxt("tax_agri", "%")} &nbsp; 지방교육세 ${inTxt("tax_edu", "%")} &nbsp; ${inTxt("taxes", "세율·금액 참고치")}` : (E(vo("taxes")) || `취득세 ${E(vo("tax_acq"))}% · 농어촌특별세 ${E(vo("tax_agri"))}% · 지방교육세 ${E(vo("tax_edu"))}%`)}</div><div style="font-size:8.5px;color:#333;">※ 재산세와 종합부동산세는 6월 1일 기준으로 대상물건 소유자가 납세의무를 부담합니다.</div></td></tr>
      </table>`;

    const p3 = `
      <div class="lform-sec">Ⅱ. 개업공인중개사 세부 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:83%"></colgroup>
        <tr><th>⑩ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항</th><td style="min-height:40px;">${tx("undisclosed", 2)}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:20%"><col style="width:17%"><col style="width:46%"></colgroup>
        <tr><th rowspan="7">⑪ 내부ㆍ외부<br>시설물의 상태<br>(건축물)</th><th rowspan="2">수도</th><th>파손 여부</th><td>${chkEd("fac_water_elec")}</td></tr>
        <tr><th>용수량</th><td>${isEdit ? inTxt("water_cap", "정상 / 부족함(위치)") : E(vo("water_cap"))}</td></tr>
        <tr><th>전기</th><th>공급상태</th><td>${isEdit ? inTxt("elec_state", "정상 / 교체 필요(교체할 부분)") : E(vo("elec_state"))}</td></tr>
        <tr><th>가스(취사용)</th><th>공급방식</th><td>${isEdit ? inTxt("gas_state", "도시가스 / 그 밖의 방식") : E(vo("gas_state"))}</td></tr>
        <tr><th>소방</th><th>단독경보형감지기</th><td>${isEdit ? inTxt("fire_alarm", "없음 / 있음(수량: 개)") : E(vo("fire_alarm"))}<div style="font-size:8px;color:#444;">※ 「소방시설 설치 및 관리에 관한 법률」 제10조 및 같은 법 시행령 제10조에 따른 주택용 소방시설로서 아파트(주택으로 사용하는 층수가 5개층 이상인 주택을 말합니다)를 제외한 주택의 경우만 적습니다.</div></td></tr>
        <tr><th>난방방식 및<br>연료공급</th><th>공급방식·종류</th><td>${chkEd("fac_gas_heat")}<div style="margin-top:2px;">${ck("heat_state")} · ${ck("heat_src_etc")} ${inTxt("heat_use", "사용연한")}</div></td></tr>
        <tr><th>승강기·배수·그 밖의 시설물</th><th>상태</th><td>${ck("fac_elev")} ${ck("fac_cond")} &nbsp; ${ck("drain_state")}<div style="margin-top:2px;">그 밖의 시설물: ${inTxt("other_facility", "그 밖의 시설물")}</div></td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:83%"></colgroup>
        <tr><th>⑫ 벽면ㆍ바닥면 및 도배 상태</th><td>${chkEd("wall_floor")}</td></tr>
        <tr><th>⑬ 환경조건</th><td>${chkEd("env")}</td></tr>
        <tr>
          <th>⑭ 현장안내자</th>
          <td>${ck("broker_role")}
            <div style="margin-top:2px;">${inTxt("guide_person", "성명·구분 (개업공인중개사/소속/중개보조원·신분고지)")}</div>
            <div style="font-size:8px;color:#444;line-height:1.45;margin-top:2px;">※ “중개보조원”이란 공인중개사가 아닌 사람으로서 개업공인중개사에 소속되어 중개대상물에 대한 현장안내 및 일반서무 등 개업공인중개사의 중개업무와 관련된 단순한 업무를 보조하는 사람을 말합니다.<br>※ 중개보조원은 「공인중개사법」 제18조의4에 따라 현장안내 등 중개업무를 보조하는 경우 중개의뢰인에게 본인이 중개보조원이라는 사실을 미리 알려야 합니다.</div>
          </td>
        </tr>
      </table>`;

    const p4 = `
      <div class="lform-sec">Ⅲ. 중개보수 등에 관한 사항</div>
      ${feeTbl(feeRateNote)}
      ${confirmNote}
      ${dateLine}
      ${partyTbl()}
      ${brokerTbl(true)}
      <div class="lform-foot">210mm×297mm[백상지(80g/㎡)] · 비비맵 - 매물관리 (법제처 [별지 제20호서식] &lt;개정 2026. 8. 11.&gt; 기준)</div>`;

    return `<div class="lform lform-disc lform-disc1">
      ${pg(1, 6, p1)}
      ${pg(2, 6, p2)}
      ${pg(3, 6, p3)}
      ${pg(4, 6, p4)}
      ${guidePages()}
    </div>`;
  }

  /* ───────────────────────── [Ⅱ] 비주거용 건축물 (별지 제20호의2서식, 4쪽) ───────────────────────── */
  if (tab === "disc_2") {
    const cats = ["업무용", "상업용", "공업용"];
    const catLine = isEdit
      ? `<span>용도: <select class="lin" data-lk="subtype" style="display:inline-block;width:auto;min-width:110px;">${cats.map(c => `<option${vo("subtype") === c ? " selected" : ""}>${c}</option>`).join("")}</select></span>`
      : `( ${cats.map(c => lchk(c, vo("subtype") === c)).join(" ")} )`;
    const dealLine = `( ${ck("deal_line2")} )`;
    const p1 = `
      ${head("제20호의2서식", 4, "[Ⅱ] (비주거용 건축물)", catLine, dealLine, "<개정 2021. 12. 31.>")}
      ${evidenceRow(false)}
      <div class="lform-sec">Ⅰ. 개업공인중개사 기본 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:13%"><col style="width:14%"><col style="width:16%"><col style="width:14%"><col style="width:16%"><col style="width:18%"></colgroup>
        <tr>
          <th rowspan="8">① 대상물건<br>의 표시</th>
          <th rowspan="2">토지</th><th>소재지</th><td colspan="4"><b>${E(it.address || "")}</b></td>
        </tr>
        <tr>
          <th>면적(㎡)</th><td>${E(areaLand)}</td>
          <th rowspan="2">지목</th><th>공부상 지목</th><td>${inTxt("jimok_pub")}</td>
        </tr>
        <tr>
          <th rowspan="6">건축물</th><th>실제 이용 상태</th><td>${inTxt("jimok_act")}</td><td colspan="2" rowspan="2"></td>
        </tr>
        <tr>
          <th>전용면적(㎡)</th><td>${E(areaEx || "-")}${areaSup ? ` / 공급 ${E(areaSup)}` : ""}</td><th>대지지분(㎡)</th><td colspan="2">${inTxt("land_share", "대지지분")}</td>
        </tr>
        <tr>
          <th>준공년도<br>(증개축년도)</th><td>${E(fdate || "-")}</td><th rowspan="2">용도</th><th>건축물대장상 용도</th><td>${inTxt("use_pub")}</td>
        </tr>
        <tr>
          <th>구조</th><td>${inTxt("structure")}</td><th>실제 용도</th><td>${inTxt("use_act")}</td>
        </tr>
        <tr>
          <th>방향 (기준: ${inTxt("direction_basis", "예: 주된 출입구 기준")})</th><td colspan="4">${E(it.direction || "")}</td>
        </tr>
        <tr>
          <th>내진설계 적용여부 / 내진능력</th><td colspan="5">${inTxt("seismic", "예: 내진설계 적용 / 확인불가")}</td>
        </tr>
        <tr>
          <th colspan="2">건축물대장상<br>위반건축물 여부</th><td colspan="2">${chkEd("violation")}</td><th>위반내용</th><td colspan="2">${inTxt("violation_detail")}</td>
        </tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:11%"><col style="width:22%"><col style="width:11%"><col style="width:22%"><col style="width:25%"></colgroup>
        <tr>
          <th rowspan="2">② 권리관계</th><th rowspan="2">등기부<br>기재사항</th><th>소유권에 관한 사항 — 토지</th><td>${inTxt("owner_rights_land", "토지 소유권")}</td><th>소유권 외의 권리사항 — 토지</th><td>${inTxt("other_rights_land", "토지 근저당 등")}</td>
        </tr>
        <tr>
          <th>소유권에 관한 사항 — 건축물</th><td>${inTxt("owner_rights", "건축물 소유권")}</td><th>소유권 외의 권리사항 — 건축물</th><td>${inTxt("other_rights", "건축물 근저당 등")}</td>
        </tr>
        <tr>
          <th rowspan="2">민간임대<br>등록여부</th><th>등록</th>
          <td colspan="4">
            ${isEdit ? pick("priv_rental", ["등기부상 기재 미확인", "등록 — 장기일반민간임대주택", "등록 — 공공지원민간임대주택", "등록 — 그 밖의 유형", "미등록", "확인 필요"]) : `${lchk("장기일반민간임대주택", (vo("priv_rental") || "").indexOf("장기일반") >= 0)} ${lchk("공공지원민간임대주택", (vo("priv_rental") || "").indexOf("공공지원") >= 0)} ${lchk("그 밖의 유형", (vo("priv_rental") || "").indexOf("그 밖의") >= 0)} &nbsp; ${lchk("미등록", (vo("priv_rental") || "").indexOf("미등록") >= 0)} ${lchk("해당사항 없음", false)}`}
            <div style="margin-top:2px;">임대의무기간·임대개시일: ${inTxt("priv_rental_detail", "예: 의무기간 8년 · 개시일 2024-01-01")}</div>
          </td>
        </tr>
        <tr>
          <th>계약갱신요구권<br>행사 여부</th>
          <td colspan="4">${isEdit ? pick("renewal", ["해당 없음", "확인(확인서류 첨부)", "서류 미확인"]) : pick("renewal", ["확인(확인서류 첨부)", "미확인", "해당 없음"])}</td>
        </tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:11%"><col style="width:11%"><col style="width:20%"><col style="width:12%"><col style="width:14%"><col style="width:32%"></colgroup>
        <tr>
          <th rowspan="3">③ 토지이용<br>계획, 공법상<br>이용제한 및<br>거래규제에<br>관한 사항<br>(토지)</th>
          <th rowspan="2">지역ㆍ지구</th><th>용도지역</th><td colspan="2">${inTxt("zone", "용도지역/지구/구역")}</td>
          <th>건폐율 상한 / 용적률 상한</th>
        </tr>
        <tr>
          <th>용도지구 · 용도구역</th><td colspan="2">${inTxt("zone_detail", "용도지구 · 용도구역")}</td><td>${inTxt("bcr_far", "건폐율 % / 용적률 %")}</td>
        </tr>
        <tr>
          <th colspan="2">도시ㆍ군계획 시설</th><td>${inTxt("plan_fac", "도시ㆍ군계획시설 · 지구단위계획")}</td>
          <th>허가ㆍ신고 구역 여부</th><td>${ck("i_permit_land")} ${isEdit ? inTxt("permit_area", "토지거래허가구역·투기지역 등") : E(vo("permit_area"))}</td>
        </tr>
        <tr>
          <th colspan="2">투기지역 여부</th><td colspan="4">${ck("i_permit_over")} ${ck("i_spec_land")} ${ck("i_spec_house")}</td>
        </tr>
        <tr>
          <th colspan="2">지구단위계획구역, 그 밖의 도시ㆍ군관리계획</th><td colspan="4">${inTxt("plan_district", "지구단위계획구역 등")}</td>
        </tr>
        <tr>
          <th colspan="2">그 밖의 이용제한 및 거래규제사항</th><td colspan="4">${inTxt("plan_limit", "그 밖의 이용제한·거래규제")}</td>
        </tr>
      </table>`;

    const p2 = `
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:13%"><col style="width:30%"><col style="width:48%"></colgroup>
        <tr><th rowspan="4">④ 입지조건</th><th>도로와의 관계</th><td>${inTxt("road", "(폭×포장·접근성) 예: 8m×6m 도로에 접함 · 포장 · 용이함")}</td><th>접근성: ${ck("i_access")} &nbsp; ${ck("i_pave")}</th></tr>
        <tr><th>대중교통 (버스)</th><td colspan="2">${inTxt("transit_bus", "정류장 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>대중교통 (지하철)</th><td colspan="2">${inTxt("transit_sub", "역 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>주차장</th><td colspan="2">${ck("parking_type")}${isEdit ? "" : (vo("parking_type") ? "" : ` ${E(it.parking || "")}`)}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:13%"><col style="width:78%"></colgroup>
        <tr><th rowspan="2">⑤ 관리에<br>관한사항</th><th>경비실</th><td>${ck("security_present")} &nbsp; ${ck("mgmt_agent")} ${inTxt("security_mgmt", "경비·관리주체")}</td></tr>
        <tr><th>관리비</th><td>${inTxt("mgmt_method", "관리비 부과방식·공동관리비")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:30%"><col style="width:26%"><col style="width:26%"></colgroup>
        <tr><th rowspan="2">⑥ 거래예정금액 등</th><th>거래예정금액</th><td colspan="2"><b>${E(priceText(it))}</b></td></tr>
        <tr><th>개별공시지가(㎡당) · 건물(주택)공시가격</th><td colspan="2">${inTxt("jiga_pub", "개별공시지가(㎡당) / 건물(주택)공시가격")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
        <tr><th>⑦ 취득 시 부담할<br>조세의 종류 및 세율</th><td>${ck("tax_types")}<div style="margin-top:2px;">${isEdit ? `취득세 ${inTxt("tax_acq", "%")} &nbsp; 농어촌특별세 ${inTxt("tax_agri", "%")} &nbsp; 지방교육세 ${inTxt("tax_edu", "%")} &nbsp; ${inTxt("taxes", "세율·금액 참고치")}` : (E(vo("taxes")) || `취득세 ${E(vo("tax_acq"))}% · 농어촌특별세 ${E(vo("tax_agri"))}% · 지방교육세 ${E(vo("tax_edu"))}%`)}</div><div style="font-size:8.5px;color:#333;">※ 재산세와 종합부동산세는 6월 1일 기준 대상물건 소유자가 납세의무를 부담합니다.</div></td></tr>
      </table>
      <div class="lform-sec">Ⅱ. 개업공인중개사 세부 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:83%"></colgroup>
        <tr><th>⑧ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항</th><td>${tx("undisclosed", 2)}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:20%"><col style="width:17%"><col style="width:46%"></colgroup>
        <tr><th rowspan="7">⑨ 내부ㆍ외부<br>시설물의 상태<br>(건축물)</th><th rowspan="2">수도</th><th>파손 여부</th><td>${chkEd("fac_water_elec")}</td></tr>
        <tr><th>용수량</th><td>${isEdit ? inTxt("water_cap", "정상 / 부족함(위치)") : E(vo("water_cap"))}</td></tr>
        <tr><th>전기</th><th>공급상태</th><td>${isEdit ? inTxt("elec_state", "정상 / 교체 필요(교체할 부분)") : E(vo("elec_state"))}</td></tr>
        <tr><th>가스(취사용)</th><th>공급방식</th><td>${isEdit ? inTxt("gas_state", "도시가스 / 그 밖의 방식") : E(vo("gas_state"))}</td></tr>
        <tr><th>소방</th><th>소화전 · 비상벨</th><td>${isEdit ? inTxt("fire_state", "소화전 · 비상벨 없음/있음(위치)") : E(vo("fire_state"))}</td></tr>
        <tr><th>난방방식 및<br>연료공급</th><th>공급방식·종류</th><td>${chkEd("fac_gas_heat")}<div style="margin-top:2px;">${ck("heat_state")} · ${ck("heat_src_etc")} ${inTxt("heat_use", "사용연한")}</div></td></tr>
        <tr><th>승강기·배수·그 밖의 시설물</th><th>상태</th><td>${ck("fac_elev")} ${ck("fac_cond")} &nbsp; ${ck("drain_state")}<div style="margin-top:2px;">그 밖의 시설물: ${inTxt("other_facility", "상업용 오수정화시설용량 · 공업용 전기용량·오수정화시설용량·용수시설 등")}</div></td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:83%"></colgroup>
        <tr><th>⑩ 벽면 및 바닥면</th><td>${chkEd("wall_floor")}</td></tr>
      </table>`;

    const p3 = `
      <div class="lform-sec">Ⅲ. 중개보수 등에 관한 사항</div>
      ${feeTbl(feeRateNote)}
      ${confirmNote}
      ${dateLine}
      ${partyTbl()}
      ${brokerTbl(true)}
      <div class="lform-foot">210mm×297mm[백상지(80g/㎡) 또는 중질지(80g/㎡)] · 비비맵 - 매물관리 (법제처 [별지 제20호의2서식] &lt;개정 2021. 12. 31.&gt; 기준)</div>`;

    return `<div class="lform lform-disc lform-disc2">
      ${pg(1, 4, p1)}
      ${pg(2, 4, p2)}
      ${pg(3, 4, p3)}
      ${guidePages()}
    </div>`;
  }

  /* ───────────────────────── [Ⅲ] 토지 (별지 제20호의3서식, 3쪽) ───────────────────────── */
  if (tab === "disc_3") {
    const dealLine = `( ${ck("deal_line")} )`;
    const p1 = `
      ${head("제20호의3서식", 3, "[Ⅲ] (토지)", "", dealLine, "<개정 2020. 10. 27.>")}
      ${evidenceRow(false)}
      <div class="lform-sec">Ⅰ. 개업공인중개사 기본 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:12%"><col style="width:14%"><col style="width:20%"><col style="width:20%"><col style="width:34%"></colgroup>
        <tr><th rowspan="2">① 대상물건의 표시</th><th>토지</th><th>소재지</th><td colspan="2"><b>${E(it.address || "")}</b></td></tr>
        <tr>
          <th>토지</th>
          <th>면적(㎡)</th><td>${E(areaLand)}</td>
          <th>지목: 공부상 지목 ${inTxt("jimok_pub")} / 실제이용 상태 ${inTxt("jimok_act")}</th>
        </tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:12%"><col style="width:14%"><col style="width:37%"><col style="width:37%"></colgroup>
        <tr><th>② 권리관계</th><th>등기부기재사항</th><th>소유권에 관한 사항 — 토지 ${inTxt("owner_rights_land", "토지 소유권")}</th><th>소유권 외의 권리사항 — 토지 ${inTxt("other_rights_land", "토지 근저당 등")}</th></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:12%"><col style="width:11%"><col style="width:20%"><col style="width:13%"><col style="width:14%"><col style="width:30%"></colgroup>
        <tr>
          <th rowspan="5">③ 토지이용<br>계획, 공법상<br>이용 제한<br>및 거래규제<br>에 관한 사항<br>(토지)</th>
          <th rowspan="2">지역ㆍ지구</th><th>용도지역</th><td colspan="2">${inTxt("zone", "용도지역/지구/구역")}</td>
          <th>건폐율 상한 ${inTxt("bcr_far", "건폐율 % / 용적률 %")}</th>
        </tr>
        <tr><th>용도지구 · 용도구역</th><td colspan="2">${inTxt("zone_detail", "용도지구 · 용도구역")}</td><td>용적률 상한</td></tr>
        <tr><th colspan="2">도시ㆍ군계획 시설</th><td>${inTxt("plan_fac", "도시ㆍ군계획시설 · 지구단위계획")}</td><th>허가ㆍ신고 구역 여부</th><td>${ck("i_permit_land")} ${isEdit ? inTxt("permit_area", "토지거래허가구역·투기지역 등") : E(vo("permit_area"))}</td></tr>
        <tr><th colspan="2">투기지역 여부</th><td colspan="4">${ck("i_permit_over")} ${ck("i_spec_land")} ${ck("i_spec_house")}</td></tr>
        <tr><th colspan="2">지구단위계획구역, 그 밖의 도시ㆍ군관리계획 / 그 밖의 이용제한 및 거래규제사항</th><td colspan="4">${inTxt("plan_limit", "지구단위계획구역 · 그 밖의 이용제한 및 거래규제사항")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:12%"><col style="width:14%"><col style="width:30%"><col style="width:44%"></colgroup>
        <tr><th rowspan="3">④ 입지조건</th><th>도로와의 관계</th><td>${inTxt("road", "(폭×포장·접근성) 예: 8m×6m 도로에 접함 · 포장 · 용이함")}</td><th>접근성: ${ck("i_access")} &nbsp; ${ck("i_pave")}</th></tr>
        <tr><th>대중교통 (버스)</th><td colspan="2">${inTxt("transit_bus", "정류장 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>대중교통 (지하철)</th><td colspan="2">${inTxt("transit_sub", "역 · 도보/차량 · 약 분")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:22%"><col style="width:78%"></colgroup>
        <tr><th>⑤ 비선호시설(1km이내)</th><td>${ck("dislike_flag")} ${inTxt("dislike_1km", "종류 및 위치 — 반경 1km 자동 조회")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:30%"><col style="width:26%"><col style="width:26%"></colgroup>
        <tr><th rowspan="2">⑥ 거래예정금액 등</th><th>거래예정금액</th><td colspan="2"><b>${E(priceText(it))}</b></td></tr>
        <tr><th>개별공시지가(㎡당)</th><td colspan="2">${inTxt("jiga_pub", "개별공시지가(㎡당)")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
        <tr><th>⑦ 취득 시 부담할<br>조세의 종류 및 세율</th><td>${ck("tax_types")}<div style="margin-top:2px;">${isEdit ? `취득세 ${inTxt("tax_acq", "%")} &nbsp; 농어촌특별세 ${inTxt("tax_agri", "%")} &nbsp; 지방교육세 ${inTxt("tax_edu", "%")} &nbsp; ${inTxt("taxes", "세율·금액 참고치")}` : (E(vo("taxes")) || `취득세 ${E(vo("tax_acq"))}% · 농어촌특별세 ${E(vo("tax_agri"))}% · 지방교육세 ${E(vo("tax_edu"))}%`)}</div><div style="font-size:8.5px;color:#333;">※ 재산세는 6월 1일 기준 대상물건 소유자가 납세의무를 부담합니다.</div></td></tr>
      </table>`;

    const p2 = `
      <div class="lform-sec">Ⅱ. 개업공인중개사 세부 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:83%"></colgroup>
        <tr><th>⑧ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항</th><td style="min-height:46px;">${tx("undisclosed", 3)}</td></tr>
      </table>
      <div class="lform-sec">Ⅲ. 중개보수 등에 관한 사항</div>
      ${feeTbl(feeRateNoteFixed)}
      ${confirmNote}
      ${dateLine}
      ${partyTbl()}
      ${brokerTbl(true)}
      <div class="lform-foot">210mm×297mm[백상지(80g/㎡) 또는 중질지(80g/㎡)] · 비비맵 - 매물관리 (법제처 [별지 제20호의3서식] &lt;개정 2020. 10. 27.&gt; 기준)</div>`;

    return `<div class="lform lform-disc lform-disc3">
      ${pg(1, 3, p1)}
      ${pg(2, 3, p2)}
      ${guidePages()}
    </div>`;
  }

  /* ───────────────────────── [Ⅳ] 입목·광업재단·공장재단 (별지 제20호의4서식, 3쪽) ───────────────────────── */
  if (tab === "disc_4") {
    const cats = ["공장재단", "광업재단", "입목"];
    const dealLine = `( ${ck("deal_line")} )`;
    const p1 = `
      ${head("제20호의4서식", 3, "[Ⅳ] (입목ㆍ광업재단ㆍ공장재단)", "", dealLine, "<개정 2020. 10. 27.>")}
      ${evidenceRow(false)}
      <div class="lform-sec">Ⅰ. 개업공인중개사 기본 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:13%"><col style="width:15%"><col style="width:72%"></colgroup>
        <tr>
          <th rowspan="2">① 대상물건의 표시</th>
          <th>대상물 종별</th>
          <td>${isEdit ? `<select class="lin" data-lk="subtype" style="display:inline-block;width:auto;min-width:120px;">${cats.map(c => `<option${vo("subtype") === c ? " selected" : ""}>${c}</option>`).join("")}</select>` : cats.map(c => lchk(c, vo("subtype") === c)).join(" ")}</td>
        </tr>
        <tr>
          <th>소재지<br>(등기ㆍ등록지)</th>
          <td><b>${E(vo("jimok_pub") || it.address || "")}</b> ${isEdit ? inTxt("jimok_pub", "등기·등록지 주소") : ""}</td>
        </tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:13%"><col style="width:16%"><col style="width:71%"></colgroup>
        <tr>
          <th rowspan="2">② 권리관계</th><th>등기부기재사항 — 소유권에 관한 사항</th>
          <td>성명: ${inTxt("owner_rights", "소유자 성명")} &nbsp; 주소: ${inTxt("owner_rights_addr", "소유자 주소")}</td>
        </tr>
        <tr>
          <th>소유권 외의 권리사항</th>
          <td>${inTxt("other_rights", "근저당·전세권 등 소유권 외의 권리사항")}</td>
        </tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:13%"><col style="width:15%"><col style="width:72%"></colgroup>
        <tr><th>③ 재단목록 또는<br>입목의 생육상태</th><th>등기부·목록 내역</th><td style="min-height:46px;">${tx("reg_detail", 3, "공장재단·광업재단 목록/등기사항증명서 또는 입목등록원부·수종·수량·수령")}</td></tr>
        <tr><th>④ 그 밖의 참고사항</th><th>이용제한·입지조건</th><td>${tx("etc_note", 2, "용도지역·공법상 이용제한·도로·입지조건 등")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:30%"><col style="width:26%"><col style="width:26%"></colgroup>
        <tr><th rowspan="2">⑤ 거래예정금액 등</th><th>거래예정금액</th><td colspan="2"><b>${E(priceText(it))}</b></td></tr>
        <tr><th>개별공시지가(㎡당) · 건물(주택)공시가격</th><td colspan="2">${inTxt("jiga_pub", "해당하는 경우 개별공시지가·공시가격")}</td></tr>
      </table>`;

    const p2 = `
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
        <tr><th>⑥ 취득 시 부담할<br>조세의 종류 및 세율</th><td>${ck("tax_types")}<div style="margin-top:2px;">${isEdit ? `취득세 ${inTxt("tax_acq", "%")} &nbsp; 농어촌특별세 ${inTxt("tax_agri", "%")} &nbsp; 지방교육세 ${inTxt("tax_edu", "%")} &nbsp; ${inTxt("taxes", "세율·금액 참고치")}` : (E(vo("taxes")) || `취득세 ${E(vo("tax_acq"))}% · 농어촌특별세 ${E(vo("tax_agri"))}% · 지방교육세 ${E(vo("tax_edu"))}%`)}</div><div style="font-size:8.5px;color:#333;">※ 재산세는 6월 1일 기준 대상물건 소유자가 납세의무를 부담합니다.</div></td></tr>
      </table>
      <div class="lform-sec">Ⅱ. 개업공인중개사 세부 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:83%"></colgroup>
        <tr><th>⑦ 실제 권리관계 또는 공시되지 않은 물건의 권리 사항</th><td style="min-height:50px;">${tx("undisclosed", 3)}</td></tr>
      </table>
      <div class="lform-sec">Ⅲ. 중개보수 등에 관한 사항</div>
      ${feeTbl(feeRateNoteFixed)}
      ${confirmNote}
      ${dateLine}
      ${partyTbl()}
      ${brokerTbl(true)}
      <div class="lform-foot">210mm×297mm[백상지(80g/㎡) 또는 중질지(80g/㎡)] · 비비맵 - 매물관리 (법제처 [별지 제20호의4서식] &lt;개정 2020. 10. 27.&gt; 기준)</div>`;

    return `<div class="lform lform-disc lform-disc4">
      ${pg(1, 3, p1)}
      ${pg(2, 3, p2)}
      ${guidePages()}
    </div>`;
  }
  return "";
}

function buildLegalPrintHtml() {
  if (!_legalItem) return "";
  const it = _legalItem;
  const s = STATE.settings || {};
  const d = _legalDraft[_legalTab] || {};
  const today = new Date();
  const y = today.getFullYear(), m = today.getMonth() + 1, day = today.getDate();
  const dealLbl = it.deal_type || "거래";
  /* [2026.12.30.10] .45 — 5번: 확인·설명서 4종은 법제처 원문 재구성 빌더(legalDiscFormHtml)로 그린다 */
  if (_legalTab !== "contract") return legalDiscFormHtml(_legalTab, "print");
  /* [2027.01.02.2] .89 6번 — 임대차(주택·상가)는 법무부 표준계약서 서식으로, 매매는 기존 시행령 제22조 빌더로 분기 */
  if (window.StandardContractForms) {
    const stdKind = StandardContractForms.kindOf(it);
    if (stdKind !== "sale") return StandardContractForms.render(stdKind, "print", { it: it, s: s, d: d });
  }
  const areaEx = Number(it.area_exclusive_sqm || 0) > 0 ? `${it.area_exclusive_sqm}㎡` : "";
  const areaSup = Number(it.area_supply_sqm || 0) > 0 ? `${it.area_supply_sqm}㎡` : "";
  const areaLand = Number(it.area_land_sqm || 0) > 0 ? `${it.area_land_sqm}㎡` : "";
  const flStr = [it.floor, it.total_floor ? `총 ${it.total_floor}` : ""].filter(Boolean).join(" / ");
  const brokerBlock = `
    <table class="lform-tbl">
      <colgroup><col style="width:12%"><col style="width:14%"><col style="width:26%"><col style="width:13%"><col style="width:23%"><col style="width:12%"></colgroup>
      <tr>
        <th rowspan="2">개업<br>공인중개사</th>
        <th>사무소 명칭</th><td>${esc(s.office_name || "")}</td>
        <th>등록번호</th><td>${esc(s.reg_no || "")}</td>
        <td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명 및 날인)</td>
      </tr>
      <tr>
        <th>사무소 소재지</th><td colspan="3">${esc(s.office_addr || s.office_address || "")}</td>
      </tr>
      <tr>
        <th>대표 / 소속</th>
        <th>성명(대표자)</th><td>${esc(s.broker_name || "")}</td>
        <th>전화번호</th><td>${esc(s.office_phone || "")}</td>
        <td class="c" style="font-size:8.5px;color:#444;">(서명 및 날인)</td>
      </tr>
    </table>
    <table class="lform-tbl">
      <colgroup><col style="width:12%"><col style="width:14%"><col style="width:26%"><col style="width:13%"><col style="width:23%"><col style="width:12%"></colgroup>
      <tr>
        <th rowspan="2">개업<br>공인중개사<br><span style="font-weight:400;font-size:8px;">(공동중개)</span></th>
        <th>사무소 명칭</th><td></td>
        <th>등록번호</th><td></td>
        <td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명 및 날인)</td>
      </tr>
      <tr>
        <th>사무소 소재지</th><td></td>
        <th>성명 / 전화</th><td></td>
      </tr>
    </table>
  `;

  if (_legalTab === "contract") {
    const cd = d.contract_date || `${y}-${String(m).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    const isRent = dealLbl === "월세" || dealLbl === "전세" || dealLbl === "단기임대";
    const partyA = dealLbl === "매매" ? "매도인" : "임대인";
    const partyB = dealLbl === "매매" ? "매수인" : "임차인";
    return `
      <div class="lform">
        <div class="lform-tag">공인중개사법 시행령 제22조 (거래계약서 표준 양식) — 시행 2026. 12. 29. · 대통령령 제36972호(타법개정)</div>
        <div class="lform-title">부동산 ${esc(dealLbl)} 계약서</div>
        <div class="lform-sub">${lchk("매매", dealLbl === "매매")} ${lchk("전세", dealLbl === "전세")} ${lchk("월세", dealLbl === "월세" || dealLbl === "단기임대")} ${lchk("교환", dealLbl === "교환")}</div><div class="lform-req-list">시행령 제22조제1항 필수 기재사항: ① 거래당사자의 인적 사항 ② 물건의 표시 ③ 계약일 ④ 거래금액ㆍ계약금액 및 그 지급일자 등 지급에 관한 사항 ⑤ 물건의 인도일시 ⑥ 권리이전의 내용 ⑦ 계약의 조건이나 기한(있는 경우) ⑧ 중개대상물 확인ㆍ설명서 교부일자 ⑨ 그 밖의 약정내용</div>
        <div style="font-size:9.5px;margin-bottom:6px;color:#222;">${esc(partyA)}과 ${esc(partyB)} 쌍방은 아래 표시 부동산에 관하여 다음 계약 내용과 같이 ${esc(dealLbl)}계약을 체결한다.</div>

        <div class="lform-sec">2. 물건의 표시</div>
        <table class="lform-tbl">
          <colgroup><col style="width:12%"><col style="width:14%"><col style="width:28%"><col style="width:14%"><col style="width:32%"></colgroup>
          <tr><th>소재지</th><td colspan="4">${esc(it.address || "")}</td></tr>
          <tr><th>토 지</th><th>지목 / 대지권</th><td>${esc(d.jimok_pub || "대")}</td><th>면 적</th><td>${esc(areaLand || "-")}</td></tr>
          <tr><th>건 물</th><th>구조 · 용도</th><td>${esc([d.structure, d.use_pub || it.prop_type].filter(Boolean).join(" · ") || it.prop_type || "-")}</td><th>면적 · 층</th><td>${esc([areaEx ? `전용 ${areaEx}` : "", areaSup ? `공급 ${areaSup}` : "", flStr].filter(Boolean).join(" / ") || "-")}</td></tr>
          <tr><th colspan="2">사용승인일 · 방향</th><td>${esc([fmtDateStr(it.approval_date || ""), it.direction].filter(Boolean).join(" · ") || "-")}</td><th>확인설명서 교부일</th><td>${esc(d.disc_issue_date || cd)}</td></tr>
        </table>

        <div class="lform-sec">4. 거래금액ㆍ계약금액 및 그 지급일자 등 지급에 관한 사항 (계약 내용)</div>
        <table class="lform-tbl">
          <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
          <tr><th>제1조 (목적 · 대금)</th><td>${isRent ? "보증금 및 차임" : "매매대금"} : <b>${esc(priceText(it))}</b></td></tr>
          <tr><th>계 약 금</th><td>${esc(d.deposit || "금                  원정은 계약 시에 지불하고 영수함.   영수자(            인)")}</td></tr>
          <tr><th>중 도 금</th><td>${esc(d.mid_pay || "금                  원정은      년    월    일에 지불한다.")}</td></tr>
          <tr><th>잔 금</th><td>${esc(d.balance || "금                  원정은      년    월    일에 지불한다.")}</td></tr>
          ${isRent ? `<tr><th>차 임 (월세)</th><td>${esc(d.rent_pay_day || "월 금              원정은 매월    일에 지불한다.")}</td></tr>` : ``}
          <tr><th>제2조 (인도 · 이전)</th><td>${esc(d.right_transfer || (isRent ? "임대인은 위 부동산을 임대차 목적대로 사용·수익할 수 있는 상태로 인도한다." : "매도인은 잔금 수령과 동시에 소유권이전등기 서류를 교부하고 등기절차에 협력한다."))} · 인도일: <b>${esc(d.delivery_date || "     년   월   일")}</b></td></tr>
          <tr><th>제3조 (제한물권 소멸)</th><td>${esc(partyA)}은 저당권·지상권·임차권 등 제한사유 및 공과금 미납금이 있는 경우 잔금(또는 인도)일까지 이를 제거한다. 다만 승계하기로 합의한 권리는 그러하지 아니하다.</td></tr>
          <tr><th>제4조 (지방세 등)</th><td>수익 귀속과 제세공과금 부담은 인도일을 기준으로 하되, 지방세 납부의무는 지방세법 규정에 따른다.</td></tr>
          <tr><th>제5조 (계약의 해제)</th><td>중도금(없으면 잔금) 지불 전까지 ${esc(partyA)}은 계약금의 배액을 상환하고, ${esc(partyB)}은 계약금을 포기하고 본 계약을 해제할 수 있다.</td></tr>
          <tr><th>제6조 (채무불이행)</th><td>계약 불이행 시 상대방은 서면으로 최고하고 계약을 해제할 수 있으며, 별도 약정이 없는 한 계약금을 손해배상의 기준으로 본다.</td></tr>
          <tr><th>⑦ 계약의 조건 · 기한<br><span style="font-weight:400;font-size:8.5px;">(시행령 제22조제1항제7호 — 있는 경우)</span></th><td>${esc(d.cond_term || "")}</td></tr>
          <tr><th>⑨ 그 밖의 약정내용<br><span style="font-weight:400;font-size:8.5px;">(특약사항)</span></th><td class="pre" style="min-height:80px;height:86px;">${esc(d.special_terms || "")}</td></tr>
        </table>

        <div class="lform-box-note">
          본 계약을 증명하기 위하여 계약 당사자가 이의 없음을 확인하고 각각 서명·날인 후 각 1통씩 보관한다. (개업공인중개사는 공인중개사법 시행령 제22조제2항에 따라 본 계약서 사본을 5년간 보존한다.)
        </div>
        <div class="lform-date">③ 계약일: ${esc(cd)}</div>

        <table class="lform-tbl">
          <colgroup><col style="width:12%"><col style="width:14%"><col style="width:26%"><col style="width:13%"><col style="width:23%"><col style="width:12%"></colgroup>
          <tr><th rowspan="2">${esc(partyA)}</th><th>성명/상호</th><td>${esc(d.seller_name || "")}</td><th>생년월일<br>/사업자</th><td>${esc(d.seller_birth || "")}</td><td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명·날인)</td></tr>
          <tr><th>주소</th><td>${esc(d.seller_addr || "")}</td><th>전화번호</th><td>${esc(d.seller_phone || "")}</td></tr>
          <tr><th rowspan="2">${esc(partyB)}</th><th>성명/상호</th><td>${esc(d.buyer_name || "")}</td><th>생년월일<br>/사업자</th><td>${esc(d.buyer_birth || "")}</td><td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명·날인)</td></tr>
          <tr><th>주소</th><td>${esc(d.buyer_addr || "")}</td><th>전화번호</th><td>${esc(d.buyer_phone || "")}</td></tr>
        </table>
        ${brokerBlock}
        <div class="lform-foot">비비맵 - 매물관리 · 공인중개사법 시행령 제22조 (시행 2026. 12. 29. · 대통령령 제36972호, 타법개정) 기준</div>
      </div>
    `;
  }

}

/* ── [2026.12.27.1] 법정서식 A4 표 직접 입력(인라인 편집) · 사업자번호 체크섬 · 날짜 달력 · 주소 검색 ── */
const BIZ_NO_WEIGHTS = [1, 3, 7, 1, 3, 7, 1, 3, 5];
function bizNoChecksumOk(bno) {
  const digits = String(bno || "").replace(/\D/g, "");
  if (digits.length !== 10) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * BIZ_NO_WEIGHTS[i];
  sum += Math.floor((Number(digits[8]) * 5) / 10);
  const check = (10 - (sum % 10)) % 10;
  return check === Number(digits[9]);
}
function bizNoBadgeHtml(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 6 || digits.length === 8) return `<span class="biz-tag birth">생년월일 ${digits.length}자리 · 검증 생략</span>`;
  if (digits.length === 10) {
    return bizNoChecksumOk(digits)
      ? `<span class="biz-tag ok">형식 유효</span>`
      : `<span class="biz-tag bad">번호 확인 필요</span>`;
  }
  return `<span class="biz-tag birth">${digits.length}자리 입력됨</span>`;
}
function updateLegalBizBadge(field) {
  const badge = document.getElementById("bizBadge_" + field);
  const el = document.querySelector(`[data-bizcheck][data-lk="${field}"]`);
  if (!badge || !el) return;
  const digits = String(el.value || "").replace(/\D/g, "");
  const baseHtml = bizNoBadgeHtml(el.value);
  badge.innerHTML = baseHtml;
  if (digits.length !== 10) return;
  if (!bizNoChecksumOk(digits)) return;
  // 형식이 유효할 때만 국세청 상태조회(선택) — 키 미신청(403/404 등)이면 형식 검증만 표시
  if (typeof fetch !== "function") return;
  badge.dataset.digits = digits;
  clearTimeout(updateLegalBizBadge._t);
  updateLegalBizBadge._t = setTimeout(() => {
    if (!document.getElementById("bizBadge_" + field)) return;
    fetch(`api/biz_status?bno=${encodeURIComponent(digits)}`).then(r => r.json()).then(r => {
      const b = document.getElementById("bizBadge_" + field);
      if (!b) return;
      if (r && r.ok) {
        b.innerHTML = baseHtml + ` <span class="biz-tag api">국세청: ${esc(r.status_text || r.status || "조회됨")}${r.tax_type ? " · " + esc(r.tax_type) : ""}</span>`;
      } else {
        b.innerHTML = baseHtml + ` <span class="biz-tag api">${esc((r && r.note) || "형식 검증만 완료 (국세청 API 미연동)")}</span>`;
      }
    }).catch(() => {
      const b = document.getElementById("bizBadge_" + field);
      if (b) b.innerHTML = baseHtml + ` <span class="biz-tag api">형식 검증만 완료 (국세청 API 미연동)</span>`;
    });
  }, 350);
}
/* [2027.01.02.4] .91 4번 — 매물관리 자체 주소 검색 창(modules/address_search.js)으로 교체.
   예전 카카오 우편번호 위젯 임베드와 그 하단 문구는 쓰지 않는다. 주소 검색 결과는
   예전 콜백과 같은 모양({ roadAddress, jibunAddress, zonecode, buildingName, userSelectedType })으로 받는다. */
let _postcodeTarget = null;
function legalApplyPickedAddress(field, data) {
  if (!field || !data) return;
  const road = String(data.roadAddress || "").trim();
  const jibun = String(data.jibunAddress || "").trim();
  const base = data.userSelectedType === "J" ? (jibun || road) : (road || jibun);
  const bname = String(data.buildingName || "").trim();
  const addr = base + (bname && base.indexOf(bname) === -1 ? ` (${bname})` : "");
  const draft = (_legalDraft[_legalTab] = _legalDraft[_legalTab] || {});
  draft[field] = addr;
  const inp = document.querySelector(`#legalFormBody [data-lk="${field}"]`);
  if (inp) { inp.value = addr; inp.dispatchEvent(new Event("input", { bubbles: true })); }
  const zc = String(data.zonecode || data.zone_no || "").trim();
  toast("주소를 입력했어요: " + addr + (zc ? ` (우편번호 ${zc})` : ""));
  closeModal("postcodeModal");
}
function openPostcodeModal(k) {
  if (!_legalItem) return;
  _postcodeTarget = k;
  const box = document.getElementById("postcodeEmbed");
  openModal("postcodeModal");
  if (!box) return;
  const draft = (_legalDraft[_legalTab] = _legalDraft[_legalTab] || {});
  if (!window.AddressSearch) {
    box.innerHTML = "<div style=\"padding:24px;text-align:center;color:var(--red);font-size: var(--fs-head);\">주소 검색 모듈을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</div>";
    return;
  }
  AddressSearch.open({
    box: box,
    query: String(draft[k] || ""),
    onSelect: (data) => legalApplyPickedAddress(k, data)
  });
}
/* [2026.12.27.2] 비비맵 테마 커스텀 달력 팝업 — YYYY-MM-DD, 연/월 이동, 주말 색상, 오늘·닫기 */
let _legalDatePopup = null;
function legalDateParse(raw) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw || "").trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}
function legalDateYmd(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function closeLegalDatePopup() {
  const bg = document.getElementById("legalDatePopBg");
  if (bg) bg.remove();
  _legalDatePopup = null;
}
function chooseLegalDate(k, ymd) {
  if (!_legalItem) return;
  const draft = (_legalDraft[_legalTab] = _legalDraft[_legalTab] || {});
  draft[k] = ymd;
  const inp = document.querySelector(`#legalFormBody [data-lk="${k}"]`);
  if (inp) { inp.value = ymd; inp.dispatchEvent(new Event("input", { bubbles: true })); }
  closeLegalDatePopup();
}
function openLegalDatePicker(k, anchor) {
  if (!_legalItem) return;
  const draft = (_legalDraft[_legalTab] = _legalDraft[_legalTab] || {});
  const d = legalDateParse(draft[k]) || new Date();
  _legalDatePopup = { field: k, y: d.getFullYear(), m: d.getMonth(), anchor: anchor || null };
  renderLegalDatePopup();
}
function renderLegalDatePopup() {
  const st = _legalDatePopup;
  if (!st) return;
  closeLegalDatePopup();
  _legalDatePopup = st;
  const draft = (_legalDraft[_legalTab] = _legalDraft[_legalTab] || {});
  const sel = legalDateParse(draft[st.field]);
  const today = new Date();
  const todayYmd = legalDateYmd(today);
  const bg = document.createElement("div");
  bg.className = "ldate-pop-bg"; bg.id = "legalDatePopBg";
  const pop = document.createElement("div");
  pop.className = "ldate-pop"; pop.id = "legalDatePop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "날짜 선택");
  const first = new Date(st.y, st.m, 1);
  const dow = first.getDay();
  const start = new Date(st.y, st.m, 1 - dow);
  const week = ["일", "월", "화", "수", "목", "금", "토"];
  let cells = "";
  for (let i = 0; i < 42; i++) {
    const dd = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const ymd = legalDateYmd(dd);
    const cls = ["ldate-day", dd.getDay() === 0 ? "sun" : (dd.getDay() === 6 ? "sat" : ""), dd.getMonth() !== st.m ? "out" : "", ymd === todayYmd ? "today" : "", sel && ymd === legalDateYmd(sel) ? "sel" : ""].filter(Boolean).join(" ");
    cells += `<button type="button" class="${cls}" data-ldate-day="${ymd}">${dd.getDate()}</button>`;
  }
  pop.innerHTML = `<div class="ldate-head">
      <button type="button" class="ldate-nav" data-ldate-nav="py" aria-label="이전 해">«</button>
      <button type="button" class="ldate-nav" data-ldate-nav="pm" aria-label="이전 달">‹</button>
      <div class="ldate-title">${st.y}년 ${st.m + 1}월</div>
      <button type="button" class="ldate-nav" data-ldate-nav="nm" aria-label="다음 달">›</button>
      <button type="button" class="ldate-nav" data-ldate-nav="ny" aria-label="다음 해">»</button>
    </div>
    <div class="ldate-week">${week.map((w, i) => `<span class="${i === 0 ? "sun" : (i === 6 ? "sat" : "")}">${w}</span>`).join("")}</div>
    <div class="ldate-grid">${cells}</div>
    <div class="ldate-foot"><button type="button" class="btn" data-ldate-today="1">오늘</button><button type="button" class="btn btn-primary" data-ldate-close="1">닫기</button></div>`;
  bg.appendChild(pop);
  document.body.appendChild(bg);
  if (st.anchor && window.innerWidth > 560) {
    try {
      const r = st.anchor.getBoundingClientRect();
      const w = 330, h = 380;
      const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left));
      const top = Math.max(8, Math.min(window.innerHeight - h - 8, r.bottom + 6));
      pop.style.position = "fixed"; pop.style.left = `${left}px`; pop.style.top = `${top}px`;
    } catch (e) {}
  }
  /* [2026.12.28.3] 배경 클릭으로는 닫지 않는다 — 날짜 팝업의 `닫기` 버튼으로만 닫힘 */
  pop.querySelectorAll("[data-ldate-nav]").forEach(btn => btn.addEventListener("click", () => {
    const n = btn.dataset.ldateNav;
    if (n === "py") st.y -= 1; else if (n === "ny") st.y += 1;
    else if (n === "pm") { st.m -= 1; if (st.m < 0) { st.m = 11; st.y -= 1; } }
    else if (n === "nm") { st.m += 1; if (st.m > 11) { st.m = 0; st.y += 1; } }
    renderLegalDatePopup();
  }));
  pop.querySelectorAll("[data-ldate-day]").forEach(btn => btn.addEventListener("click", () => chooseLegalDate(st.field, btn.dataset.ldateDay)));
  pop.querySelectorAll("[data-ldate-today]").forEach(btn => btn.addEventListener("click", () => chooseLegalDate(st.field, todayYmd)));
  pop.querySelectorAll("[data-ldate-close]").forEach(btn => btn.addEventListener("click", closeLegalDatePopup));
}
document.addEventListener("keydown", e => {
  /* [2026.12.28.3] Esc 로는 날짜 팝업도 닫지 않는다 — `닫기` 버튼으로만 닫힘 */
  if (e.key === "Escape" && document.getElementById("legalDatePopBg")) {
    e.preventDefault(); e.stopImmediatePropagation();
  }
}, true);
/* 기존 함수명 호환 — 주소 검색은 자체 주소 검색 창(modules/address_search.js)을 연다. */
function searchLegalAddress(k) { openPostcodeModal(k); }
function legalCheckEditorCellHtml(fieldKey, tab, val) {
  const groups = legalCheckGroups(fieldKey, tab);
  const parsed = legalCheckParse(fieldKey, tab, val);
  const gHtml = groups.map(g => `<div class="lchk-group">${g.label ? `<span class="lchk-glabel">${esc(g.label)}</span>` : ""}${g.options.map(o => {
    const tk = legalCheckToken(g, o);
    return `<label class="lchk-item"><input type="checkbox" data-lchk-field="${esc(fieldKey)}" data-lchk-token="${esc(tk)}" data-lchk-single="${g.single ? "1" : "0"}"${parsed.checked[tk] ? " checked" : ""}> ${esc(o)}</label>`;
  }).join("")}</div>`).join("");
  return `<div class="lform-chk-ed" data-lchk-root="${esc(fieldKey)}">${gHtml}${legalCheckExtraHtml(fieldKey, tab, val)}</div>`;
}
/* [2026.12.27.2] 위반건축물 여부 — 자유 입력 대신 3지 체크박스(해당 없음/위반건축물/확인 불가). 기존 문자열은 정규화 */
function legalViolationNorm(raw) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s) return "확인 불가";
  if (s.includes("위반")) return "위반건축물";
  if (s.includes("확인 불가") || s.includes("미확인")) return "확인 불가";
  if (s.includes("적법") || s.includes("해당 없음") || s.includes("없음")) return "해당 없음";
  return "확인 불가";
}
function legalViolationEditorHtml(raw, tab) {
  return legalCheckEditorCellHtml("violation", tab, legalViolationNorm(raw));
}
function legalViolationPrintHtml(raw, tab) {
  return legalCheckPrintHtml("violation", tab, legalViolationNorm(raw));
}
function buildLegalEditHtml() {
  if (!_legalItem) return "";
  const it = _legalItem;
  const s = STATE.settings || {};
  const d = _legalDraft[_legalTab] || {};
  const today = new Date();
  const y = today.getFullYear(), m = today.getMonth() + 1, day = today.getDate();
  const dealLbl = it.deal_type || "거래";
  const areaEx = Number(it.area_exclusive_sqm || 0) > 0 ? `${it.area_exclusive_sqm}㎡` : "";
  const areaSup = Number(it.area_supply_sqm || 0) > 0 ? `${it.area_supply_sqm}㎡` : "";
  const areaLand = Number(it.area_land_sqm || 0) > 0 ? `${it.area_land_sqm}㎡` : "";
  const flStr = [it.floor, it.total_floor ? `총 ${it.total_floor}` : ""].filter(Boolean).join(" / ");
  const vo = k => (d && d[k] != null ? String(d[k]) : "");
  /* [2026.12.30.10] .45 — 5번: 확인·설명서 4종 편집 화면도 법제처 원문 구조(legalDiscFormHtml) */
  if (_legalTab !== "contract") return legalDiscFormHtml(_legalTab, "edit");
  /* [2027.01.02.2] .89 6번 — 임대차(주택·상가)는 법무부 표준계약서 서식으로 편집, 매매는 기존 빌더 유지 */
  if (window.StandardContractForms) {
    const stdKind = StandardContractForms.kindOf(it);
    if (stdKind !== "sale") return '<div class="lform-edit-wrap">' + `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:var(--fs-sub);color:#1d4ed8;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:4px 8px;margin-bottom:6px;">📝 서식 표 안을 직접 눌러 입력·체크할 수 있어요 · 입력 내용은 저장 버튼을 눌러야 반영됩니다</div>` + StandardContractForms.render(stdKind, "edit", { it: it, s: s, d: d }) + '</div>';
  }
  const inp = (k, ph) => `<input class="lin" data-lk="${esc(k)}" value="${esc(vo(k))}"${ph ? ` placeholder="${esc(ph)}"` : ""}>`;
  const area = (k, rows) => `<textarea class="lin" data-lk="${esc(k)}" rows="${rows || 2}">${esc(vo(k))}</textarea>`;
  const sel = (k, opts) => { const v = vo(k); return `<select class="lin" data-lk="${esc(k)}">${opts.map(o => `<option${v === o ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`; };
  /* [2026.12.27.2] 날짜는 비비맵 테마 커스텀 달력 팝업으로 고른다. 기존 글자 입력도 그대로 편집 가능. */
  const dateInp = (k) => {
    const raw = vo(k).trim();
    return `<div class="ldate-field"><input class="lin ldate-input" data-lk="${esc(k)}" data-ldate="${esc(k)}" value="${esc(raw)}" placeholder="YYYY-MM-DD" autocomplete="off"><button type="button" class="lform-btn" data-ldate-open="${esc(k)}" aria-label="달력 열기">📅</button></div>`;
  };
  const bizInp = (k) => `<input class="lin" data-lk="${esc(k)}" data-bizcheck="1" value="${esc(vo(k))}" placeholder="생년월일 6자리 · 사업자번호 10자리"><div class="biz-badge" id="bizBadge_${esc(k)}"></div>`;
  const addrInp = (k) => `<input class="lin" data-lk="${esc(k)}" value="${esc(vo(k))}" placeholder="주소 (검색 후 동·호수 이어 입력)"><button type="button" class="lform-btn" data-addrsearch="${esc(k)}">🔍 주소 검색</button>`;
  const brokerBlock = `
    <table class="lform-tbl">
      <colgroup><col style="width:12%"><col style="width:14%"><col style="width:26%"><col style="width:13%"><col style="width:23%"><col style="width:12%"></colgroup>
      <tr>
        <th rowspan="2">개업<br>공인중개사</th>
        <th>사무소 명칭</th><td>${esc(s.office_name || "")}</td>
        <th>등록번호</th><td>${esc(s.reg_no || "")}</td>
        <td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명 및 날인)</td>
      </tr>
      <tr><th>사무소 소재지</th><td colspan="3">${esc(s.office_addr || s.office_address || "")}</td></tr>
      <tr>
        <th>대표 / 소속</th><th>성명(대표자)</th><td>${esc(s.broker_name || "")}</td>
        <th>전화번호</th><td>${esc(s.office_phone || "")}</td>
        <td class="c" style="font-size:8.5px;color:#444;">(서명 및 날인)</td>
      </tr>
    </table>`;
  const hintBar = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:var(--fs-sub);color:#1d4ed8;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:4px 8px;margin-bottom:6px;">📝 서식 표 안을 직접 눌러 입력·체크할 수 있어요 · 입력 내용은 저장 버튼을 눌러야 반영됩니다</div>`;

  if (_legalTab === "contract") {
    const isRent = dealLbl === "월세" || dealLbl === "전세" || dealLbl === "단기임대";
    const partyA = dealLbl === "매매" ? "매도인" : "임대인";
    const partyB = dealLbl === "매매" ? "매수인" : "임차인";
    const cd = vo("contract_date") || `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return `<div class="lform-edit-wrap">${hintBar}
      <div class="lform">
        <div class="lform-tag">공인중개사법 시행령 제22조 (거래계약서 표준 양식) — 시행 2026. 12. 29. · 대통령령 제36972호(타법개정)</div>
        <div class="lform-title">부동산 ${esc(dealLbl)} 계약서</div>
        <div class="lform-sub">${lchk("매매", dealLbl === "매매")} ${lchk("전세", dealLbl === "전세")} ${lchk("월세", dealLbl === "월세" || dealLbl === "단기임대")} ${lchk("교환", dealLbl === "교환")}</div><div class="lform-req-list">시행령 제22조제1항 필수 기재사항: ① 거래당사자의 인적 사항 ② 물건의 표시 ③ 계약일 ④ 거래금액ㆍ계약금액 및 그 지급일자 등 지급에 관한 사항 ⑤ 물건의 인도일시 ⑥ 권리이전의 내용 ⑦ 계약의 조건이나 기한(있는 경우) ⑧ 중개대상물 확인ㆍ설명서 교부일자 ⑨ 그 밖의 약정내용</div>
        <div style="font-size:9.5px;margin-bottom:6px;color:#222;">${esc(partyA)}과 ${esc(partyB)} 쌍방은 아래 표시 부동산에 관하여 다음 계약 내용과 같이 ${esc(dealLbl)}계약을 체결한다.</div>

        <div class="lform-sec">2. 물건의 표시</div>
        <table class="lform-tbl">
          <colgroup><col style="width:12%"><col style="width:14%"><col style="width:28%"><col style="width:14%"><col style="width:32%"></colgroup>
          <tr><th>소재지</th><td colspan="4">${esc(it.address || "")}</td></tr>
          <tr><th>토 지</th><th>지목 / 대지권</th><td>${inp("jimok_pub", "대")}</td><th>면 적</th><td>${esc(areaLand || "-")}</td></tr>
          <tr><th>건 물</th><th>구조 · 용도</th><td>${inp("structure", "구조")} / ${inp("use_pub", "용도")}</td><th>면적 · 층</th><td>${esc([areaEx ? `전용 ${areaEx}` : "", areaSup ? `공급 ${areaSup}` : "", flStr].filter(Boolean).join(" / ") || "-")}</td></tr>
          <tr><th colspan="2">사용승인일 · 방향</th><td>${esc([fmtDateStr(it.approval_date || ""), it.direction].filter(Boolean).join(" · ") || "-")}</td><th>확인설명서 교부일</th><td>${dateInp("disc_issue_date")}</td></tr>
        </table>

        <div class="lform-sec">4. 거래금액ㆍ계약금액 및 그 지급일자 등 지급에 관한 사항 (계약 내용)</div>
        <table class="lform-tbl">
          <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
          <tr><th>제1조 (목적 · 대금)</th><td>${isRent ? "보증금 및 차임" : "매매대금"} : <b>${esc(priceText(it))}</b></td></tr>
          <tr><th>계 약 금</th><td>${area("deposit", 1)}<span class="lform-hint" style="color:#666;">예: 금 1,000만 원정은 계약 시에 지불하고 영수함. 영수자(인)</span></td></tr>
          <tr><th>중 도 금</th><td>${area("mid_pay", 1)}</td></tr>
          <tr><th>잔 금</th><td>${area("balance", 1)}</td></tr>
          ${isRent ? `<tr><th>차 임 (월세)</th><td>${area("rent_pay_day", 1)}</td></tr>` : ``}
          <tr><th>제2조 (인도 · 이전)</th><td>${area("right_transfer", 1)} · 인도일: ${dateInp("delivery_date")}</td></tr>
          <tr><th>제3조 (제한물권 소멸)</th><td>${esc(partyA)}은 저당권·지상권·임차권 등 제한사유 및 공과금 미납금이 있는 경우 잔금(또는 인도)일까지 이를 제거한다. 다만 승계하기로 합의한 권리는 그러하지 아니하다.</td></tr>
          <tr><th>제4조 (지방세 등)</th><td>수익 귀속과 제세공과금 부담은 인도일을 기준으로 하되, 지방세 납부의무는 지방세법 규정에 따른다.</td></tr>
          <tr><th>제5조 (계약의 해제)</th><td>중도금(없으면 잔금) 지불 전까지 ${esc(partyA)}은 계약금의 배액을 상환하고, ${esc(partyB)}은 계약금을 포기하고 본 계약을 해제할 수 있다.</td></tr>
          <tr><th>제6조 (채무불이행)</th><td>계약 불이행 시 상대방은 서면으로 최고하고 계약을 해제할 수 있으며, 별도 약정이 없는 한 계약금을 손해배상의 기준으로 본다.</td></tr>
          <tr><th>⑦ 계약의 조건 · 기한<br><span style="font-weight:400;font-size:8.5px;">(시행령 제22조제1항제7호 — 있는 경우)</span></th><td>${area("cond_term", 1)}</td></tr>
          <tr><th>⑨ 그 밖의 약정내용<br><span style="font-weight:400;font-size:8.5px;">(특약사항)</span></th><td>${area("special_terms", 4)}</td></tr>
        </table>

        <div class="lform-box-note">
          본 계약을 증명하기 위하여 계약 당사자가 이의 없음을 확인하고 각각 서명·날인 후 각 1통씩 보관한다. (개업공인중개사는 공인중개사법 시행령 제22조제2항에 따라 본 계약서 사본을 5년간 보존한다.)
        </div>
        <div class="lform-date">③ 계약일: ${dateInp("contract_date")}</div>

        <table class="lform-tbl">
          <colgroup><col style="width:12%"><col style="width:14%"><col style="width:26%"><col style="width:13%"><col style="width:23%"><col style="width:12%"></colgroup>
          <tr><th rowspan="2">${esc(partyA)}</th><th>성명/상호</th><td>${inp("seller_name")}</td><th>생년월일<br>/사업자</th><td>${bizInp("seller_birth")}</td><td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명·날인)</td></tr>
          <tr><th>주소</th><td>${addrInp("seller_addr")}</td><th>전화번호</th><td>${inp("seller_phone")}</td></tr>
          <tr><th rowspan="2">${esc(partyB)}</th><th>성명/상호</th><td>${inp("buyer_name")}</td><th>생년월일<br>/사업자</th><td>${bizInp("buyer_birth")}</td><td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명·날인)</td></tr>
          <tr><th>주소</th><td>${addrInp("buyer_addr")}</td><th>전화번호</th><td>${inp("buyer_phone")}</td></tr>
        </table>
        ${brokerBlock}
        <div class="lform-foot">비비맵 - 매물관리 · 공인중개사법 시행령 제22조 (시행 2026. 12. 29. · 대통령령 제36972호, 타법개정) 기준</div>
      </div>
    </div>`;
  }

}


function renderLegalModal() {
  const tabsEl = document.getElementById("legalTabs");
  if (tabsEl) tabsEl.style.display = "none";
  const badgeMap = {
    disc_1: "📋 [Ⅰ] 주거용 건축물 (별지 제20호서식)",
    disc_2: "📋 [Ⅱ] 비주거용 건축물·상가 (별지 제20호의2서식)",
    disc_3: "📋 [Ⅲ] 토지 (별지 제20호의3서식)",
    disc_4: "📋 [Ⅳ] 입목·광업재단·공장재단 (별지 제20호의4서식)",
    contract: "📜 부동산 거래계약서 (공인중개사법 시행령 제22조)",
  };
  /* [2027.01.02.2] .89 6번 — 임대차(주택·상가)는 법무부 표준계약서 서식명을 배지에 표시 */
  if (_legalTab === "contract" && _legalItem && window.StandardContractForms) {
    const _k = StandardContractForms.kindOf(_legalItem);
    if (_k === "housing") badgeMap.contract = "📜 주택임대차 표준계약서 (법무부 · 2023.10.6. 개정)";
    else if (_k === "commercial") badgeMap.contract = "📜 상가건물 임대차 표준계약서 (법무부 · 2026.5.12. 개정)";
  }
  const locked = isLegalLocked(_legalItem);
  const ex = _legalItem ? parseExtra(_legalItem) : {};
  const snap = (ex.legal_snapshot && ex.legal_snapshot[_legalTab]) || null;
  const badgeEl = document.getElementById("legalTypeBadge");
  if (badgeEl) {
    badgeEl.textContent = locked
      ? `🔒 거래완료 · ${snap ? `당시 양식 보관본 (${snap.version || ""} · ${String(snap.saved_at || "").slice(0, 10)})` : "보관본 (수정 불가)"}`
      : ((_legalPreview ? "👁️ 미리보기 · " : "") + (badgeMap[_legalTab] || ""));
  }
  const lawLink = document.getElementById("btnLawFormLink");
  if (lawLink) {
    lawLink.href = LAW_FORM_URLS[_legalTab] || LAW_FORM_URLS.disc_1;
    lawLink.textContent = _legalTab === "contract" ? "⚖️ 시행령 제22조 원문 ↗" : "⚖️ 최신 법정서식 원문 ↗";
  }
  const prevBtn = document.getElementById("btnPreviewLegal");
  if (prevBtn) {
    prevBtn.style.display = locked ? "none" : "inline-flex";
    prevBtn.textContent = _legalPreview ? "✏️ 편집으로" : "👁️ 미리보기";
  }
  const printBtn = document.getElementById("btnPrintLegal");
  if (printBtn) printBtn.style.display = (locked || _legalPreview) ? "inline-flex" : "none";
  const saveBtn = document.getElementById("btnSaveLegal");
  if (saveBtn) saveBtn.style.display = (locked || _legalPreview) ? "none" : "inline-flex";

  const subBar = document.getElementById("legalSubTabs");
  const body = document.getElementById("legalFormBody");
  const area = document.getElementById("legalPrintArea");

  if (locked || _legalPreview) {
    if (subBar) subBar.style.display = "none";
    if (body) body.style.display = "none";
    if (area) {
      area.innerHTML = (locked && snap && snap.html) ? snap.html : buildLegalPrintHtml();
      area.style.display = "block";
    }
    return;
  }

  if (area) area.style.display = "none";
  if (body) body.style.display = "block";
  /* [2026.12.27.1] 입력창을 미리보기(A4 법정서식 .lform)와 같은 표 구조로 통일 — PC·폰 공통 1개 구조 */
  if (subBar) subBar.style.display = "none";
  body.innerHTML = buildLegalEditHtml();

  body.querySelectorAll("[data-lk]").forEach(el => {
    const sync = () => {
      if (!_legalDraft[_legalTab]) _legalDraft[_legalTab] = {};
      _legalDraft[_legalTab][el.dataset.lk] = el.value;
      if (el.dataset.bizcheck) updateLegalBizBadge(el.dataset.lk);
    };
    el.addEventListener("input", sync);
    el.addEventListener("change", sync);
  });
  /* ⑪~⑬·① 위반건축물 클릭 체크박스 — 체크값을 문자열로 구성해 저장·미리보기와 동기화(별도 자유 입력칸 없음) */
  body.querySelectorAll("input[data-lchk-field]").forEach(cb => {
    cb.addEventListener("change", () => {
      const fk = cb.dataset.lchkField;
      const draft = (_legalDraft[_legalTab] = _legalDraft[_legalTab] || {});
      const parsed = legalCheckParse(fk, _legalTab, draft[fk] || "");
      const tok = cb.dataset.lchkToken;
      if (cb.checked) {
        parsed.checked[tok] = true;
        if (cb.dataset.lchkSingle === "1") {
          legalCheckGroups(fk, _legalTab).forEach(g => {
            if (!g.single || !g.options.some(o => legalCheckToken(g, o) === tok)) return;
            g.options.forEach(o => { const t2 = legalCheckToken(g, o); if (t2 !== tok) delete parsed.checked[t2]; });
          });
        }
      } else {
        delete parsed.checked[tok];
      }
      const nextStr = legalCheckCompose(fk, _legalTab, parsed.checked, parsed.extra);
      draft[fk] = nextStr;
      body.querySelectorAll(`input[data-lchk-field="${fk}"]`).forEach(x => { x.checked = !!parsed.checked[x.dataset.lchkToken]; });
    });
  });
  /* [2026.12.27.2] 카카오 우편번호 주소 검색 · 비비맵 테마 달력 팝업 · 사업자번호 체크섬 배지 */
  body.querySelectorAll("[data-addrsearch]").forEach(btn => {
    btn.addEventListener("click", () => openPostcodeModal(btn.dataset.addrsearch));
  });
  body.querySelectorAll("[data-ldate-open]").forEach(btn => {
    btn.addEventListener("click", (ev) => { if (ev) ev.preventDefault(); openLegalDatePicker(btn.dataset.ldateOpen, btn); });
  });
  body.querySelectorAll("[data-bizcheck]").forEach(el => { updateLegalBizBadge(el.dataset.lk); });
  /* ⑮ 중개보수·실비 — 별도 계산기 패널 없이 매물 정보로 자동 채운 금액을 직접 수정하면 합계를 다시 계산 */
  (function bindFeeTotal() {
    const fb = body.querySelector('input[data-lk="fee_broker"]');
    const fe = body.querySelector('input[data-lk="fee_expense"]');
    const ft = body.querySelector('input[data-lk="fee_total"]');
    if (!fb || !fe || !ft) return;
    const sync = () => {
      const totalWon = feeWonFromText(fb.value) + feeWonFromText(fe.value);
      if (totalWon > 0) {
        const txt = `${fmtFeeWon(totalWon)}원`;
        ft.value = txt;
        (_legalDraft[_legalTab] = _legalDraft[_legalTab] || {}).fee_total = txt;
      }
    };
    fb.addEventListener("input", sync);
    fe.addEventListener("input", sync);
  })();
}

async function saveLegalModal() {
  if (!_legalItem) return;
  if (isLegalLocked(_legalItem)) { toast("거래완료 건은 수정할 수 없어요."); return; }
  const ex = parseExtra(_legalItem);
  ex.legal = _legalDraft;
  if (!ex.legal_snapshot) ex.legal_snapshot = {};
  ex.legal_snapshot[_legalTab] = {
    version: LEGAL_FORM_META_VER[_legalTab] || "",
    saved_at: new Date().toISOString(),
    html: buildLegalPrintHtml(),
  };
  const res = await fetch(`api/manager/listings/${_legalItem.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ extra_json: ex }),
  }).then(r => r.json());
  if (!res.ok) { toast(res.error || "저장 실패"); return; }
  await loadData();
  _legalItem = STATE.listings.find(x => x.id === _legalItem.id) || _legalItem;
  clearModalDirty("legalModal");
  toast("서식 내용과 현재 양식 보관본을 저장했어요!");
  try { window.dispatchEvent(new CustomEvent("bibi:legal-saved", { detail: { tab: _legalTab } })); } catch (e) {}
}

function printLegalModal() {
  if (!_legalItem) return;
  const locked = isLegalLocked(_legalItem);
  const ex = parseExtra(_legalItem);
  const snap = (ex.legal_snapshot && ex.legal_snapshot[_legalTab]) || null;
  const area = document.getElementById("legalPrintArea");
  area.innerHTML = (locked && snap && snap.html) ? snap.html : buildLegalPrintHtml();
  const prev = _legalPreview;
  area.style.display = "block";
  /* [2026.12.28.7] 법정서식 인쇄 모드 — manager.css 의 @media print 규칙은 html.legal-print-mode 아래에서만 적용된다 */
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try { document.documentElement.classList.remove("legal-print-mode"); } catch (e) {}
    if (!prev && !locked) area.style.display = "none";
  };
  try { document.documentElement.classList.add("legal-print-mode"); } catch (e) {}
  try { window.addEventListener("afterprint", cleanup, { once: true }); } catch (e) {}
  try { window.print(); } catch (e) { cleanup(); }
  setTimeout(cleanup, 1200);
}

document.querySelectorAll("[data-ltab]").forEach(b => {
  b.addEventListener("click", () => {
    _legalTab = b.dataset.ltab;
    if (_legalItem) applyLegalPrefill(_legalItem, _legalTab);
    _legalSubIdx = 0;
    renderLegalModal();
  });
});
document.getElementById("btnSaveLegal").addEventListener("click", saveLegalModal);
document.getElementById("btnPreviewLegal").addEventListener("click", () => {
  _legalPreview = !_legalPreview;
  renderLegalModal();
});
document.getElementById("btnPrintLegal").addEventListener("click", printLegalModal);
(function initLegalMax() {
  const btn = document.getElementById("btnLegalMax");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const card = document.getElementById("legalModalCard");
    if (!card) return;
    card.style.width = ""; card.style.height = ""; card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = "";
    const on = card.classList.toggle("legal-max");
    btn.textContent = on ? "⤡ 원래 크기" : "⤢ 최대화";
  });
})();
document.getElementById("btnUnitToggle").addEventListener("click", () => {
  STATE.areaUnit = STATE.areaUnit === "sqm" ? "pyeong" : "sqm";
  try { localStorage.setItem("bibi_area_unit_v1", STATE.areaUnit); } catch (e) {}
  /* [2027.01.02.8] .95 5번 — 단위를 바꿀 때 이미 입력된 면적 숫자도 바꿔 주는 단위로 환산한다.
     (예전에는 숫자를 그대로 두어 평→㎡ 로 바꿔도 `74.08` 이 그대로 남아 힌트·저장값이 74.08㎡ 로 잘못 읽혔다.) */
  ["fAreaLand", "fAreaSup", "fAreaEx"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const v = Number(el.value || 0);
    if (!(v > 0)) return;
    el.value = STATE.areaUnit === "sqm" ? Number((v * 3.305785).toFixed(2)) : Number((v / 3.305785).toFixed(2));
  });
  syncUnitToggleUI();
  /* [2026.12.30.8] .43 — 8번: 단위를 바꾸면 층/호실 리스트의 면적 표시도 즉시 다시 렌더 */
  refreshAreaUnitDependentOptions();
  renderList();
});
bindSearchHistoryInput("mapAddrInput", "mapHistDd", q => searchMapAddress(q));
bindSearchHistoryInput("fAddress", "formHistDd", () => geocodeFormAddress());
/* [2026.12.27.15] 매물관리 주소 입력창에도 실시간 자동완성(/api/addr_suggest) 적용 */
bindMgrAddrSuggest("mapAddrInput", "mapHistDd", q => searchMapAddress(q));
bindMgrAddrSuggest("fAddress", "formHistDd", () => geocodeFormAddress());
syncUnitToggleUI();
syncDealUnitVisibility();
/* [2026.12.31.7] .53 1번 — '전체' 버튼: 검색창·말풍선·필지 테두리·진행 중 조회를 항상 먼저 초기화한 뒤
   좌표가 있는 매물 전체가 한눈에 들어오도록 지도 바운즈를 맞춘다(좌표 0건이면 부산시청 기본 위치). */
function resetManagerMapSearchView() {
  _mapSearchSeq += 1;
  try { if (_mapSearchAbort) _mapSearchAbort.abort(); } catch (eAb) {}
  _mapSearchAbort = null;
  try { STATE._initAddrParam = ""; } catch (e0) {}
  try { STATE._initialMapViewSeq = (STATE._initialMapViewSeq || 0) + 1; } catch (e1) {}
  const mi = document.getElementById("mapAddrInput");
  if (mi) mi.value = "";
  const dd = document.getElementById("mapHistDd");
  if (dd) dd.hidden = true;
  const btn = document.getElementById("btnMapSearch");
  if (btn) { btn.textContent = "조회"; btn.disabled = false; }
  try { closeParcelOverlay(); } catch (e2) {}
  try { clearSearchPolygons(); } catch (e3) {}
  try { if (STATE.infoWindow && typeof STATE.infoWindow.close === "function") STATE.infoWindow.close(); } catch (e4) {}
  try { updateExtMapLinks(null, null, null, ""); } catch (e5) {}
  _lastParcelData = null;
}
document.querySelectorAll("#statusChips .chip").forEach(b => {
  b.addEventListener("click", () => {
    STATE.statusFilter = b.dataset.st;
    document.querySelectorAll("#statusChips .chip").forEach(x => x.classList.toggle("active", x === b));
    if (b.dataset.st === "전체") {
      STATE.statusFilter = "전체";
      STATE.query = "";
      STATE.activeId = null;
      const qi = document.getElementById("qInput");
      if (qi) qi.value = "";
      /* ① 검색창·필지 테두리·말풍선·진행 중 조회를 먼저 반드시 초기화(좌표 0건이어도 유지) */
      try { resetManagerMapSearchView(); } catch (eR) {}
      /* ② 목록·핀 다시 그린 뒤 좌표 있는 매물 전체 바운즈로 이동 */
      try { renderList(); } catch (eL) {}
      if (STATE.map) { try { STATE.map.relayout(); } catch (eM) {} }
      try { fitAllMarkers(STATE.listings); } catch (eF) {}
    } else {
      renderList();
    }
  });
});
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => requestCloseModal(b.dataset.close)));

/* [2026.12.28.3] 모든 모달은 배경 클릭·Esc 로 절대 닫히지 않는다 — 헤더 × / 닫기 / 취소 버튼으로만 닫힘.
   Esc 는 열린 모달이 있으면 아무것도 닫지 않고, 로드뷰 모드만 해제한다. */
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const dlg = document.getElementById("bibiDialogBg");
  if (dlg && dlg.classList.contains("open")) return;
  const anyOpen = document.querySelector(".modal-bg.open, .modal-bg.show, .modal-backdrop.open, .modal-backdrop.show");
  if (anyOpen) { e.preventDefault(); return; }
  if (STATE._roadviewOn) { e.preventDefault(); toggleManagerRoadview(false); }
});

/* ── 좌측 매물 목록·지도 사이 경계 드래그(데스크톱) — index.html 매물분석 스플리터와 같은 UX ── */
const MGR_SIDEBAR_W_KEY = "bibi_mgr_sidebar_w_v1";
const MGR_SIDEBAR_W_MIN = 300;
const MGR_SIDEBAR_W_MAX = 640;
const MGR_SIDEBAR_W_DEFAULT = 420;

function clampMgrSidebarWidth(w) {
  const n = Number(w);
  if (!Number.isFinite(n)) return MGR_SIDEBAR_W_DEFAULT;
  return Math.max(MGR_SIDEBAR_W_MIN, Math.min(MGR_SIDEBAR_W_MAX, Math.round(n)));
}

function currentMgrSidebarWidth() {
  const cs = getComputedStyle(document.documentElement).getPropertyValue("--mg-sidebar-w");
  const n = parseFloat(cs);
  if (Number.isFinite(n)) return clampMgrSidebarWidth(n);
  const sb = document.querySelector(".sidebar");
  if (sb) {
    const w = sb.getBoundingClientRect().width;
    if (w > 0) return clampMgrSidebarWidth(w);
  }
  return MGR_SIDEBAR_W_DEFAULT;
}

function relayoutManagerAfterSidebarResize() {
  try { if (STATE.map && typeof STATE.map.relayout === "function") STATE.map.relayout(); } catch (e) {}
}

function applyMgrSidebarWidth(w, doRelayout) {
  const px = clampMgrSidebarWidth(w);
  document.documentElement.style.setProperty("--mg-sidebar-w", px + "px");
  const sp = document.getElementById("mgrSidebarSplitter");
  if (sp) sp.setAttribute("aria-valuenow", String(px));
  if (doRelayout) relayoutManagerAfterSidebarResize();
  return px;
}

function initManagerSidebarSplitter() {
  let saved = MGR_SIDEBAR_W_DEFAULT;
  try {
    const v = window.localStorage.getItem(MGR_SIDEBAR_W_KEY);
    if (v) saved = Number(v);
  } catch (e) {}
  applyMgrSidebarWidth(saved, false);
  const sp = document.getElementById("mgrSidebarSplitter");
  if (!sp) return;
  const isDesktop = () => !window.matchMedia || window.matchMedia("(min-width: 861px)").matches;
  let drag = null;
  let raf = 0;
  const scheduleRelayout = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; relayoutManagerAfterSidebarResize(); });
  };
  const onMove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.width = applyMgrSidebarWidth(drag.startW + (e.clientX - drag.startX), false);
    scheduleRelayout();
  };
  const onEnd = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const done = drag;
    drag = null;
    sp.classList.remove("dragging");
    document.body.classList.remove("mgr-sidebar-resizing");
    try { sp.releasePointerCapture(done.id); } catch (err) {}
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onEnd);
    window.removeEventListener("pointercancel", onEnd);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    const finalW = clampMgrSidebarWidth(done.width);
    try { window.localStorage.setItem(MGR_SIDEBAR_W_KEY, String(finalW)); } catch (err) {}
    relayoutManagerAfterSidebarResize();
  };
  sp.addEventListener("pointerdown", e => {
    if (!isDesktop()) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const startW = currentMgrSidebarWidth();
    drag = { id: e.pointerId, startX: e.clientX, startW: startW, width: startW };
    try { sp.setPointerCapture(e.pointerId); } catch (err) {}
    sp.classList.add("dragging");
    document.body.classList.add("mgr-sidebar-resizing");
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  });
  sp.addEventListener("keydown", e => {
    if (!isDesktop()) return;
    const cur = currentMgrSidebarWidth();
    let next = null;
    if (e.key === "ArrowLeft") next = cur - 16;
    else if (e.key === "ArrowRight") next = cur + 16;
    else if (e.key === "Home") next = MGR_SIDEBAR_W_MIN;
    else if (e.key === "End") next = MGR_SIDEBAR_W_MAX;
    if (next === null) return;
    e.preventDefault();
    const w = applyMgrSidebarWidth(next, true);
    try { window.localStorage.setItem(MGR_SIDEBAR_W_KEY, String(w)); } catch (err) {}
  });
}
initManagerSidebarSplitter();
document.querySelectorAll("[data-adtab]").forEach(b => {
  b.addEventListener("click", () => {
    STATE.adTab = b.dataset.adtab;
    document.querySelectorAll("[data-adtab]").forEach(x => x.classList.toggle("active", x === b));
    renderAdModal();
  });
});
document.getElementById("btnCopyAd").addEventListener("click", async () => {
  const txt = document.getElementById("adText").value;
  try {
    await navigator.clipboard.writeText(txt);
    toast("광고 문구를 복사했어요!");
  } catch (e) {
    document.getElementById("adText").select();
    document.execCommand("copy");
    toast("광고 문구를 복사했어요!");
  }
});
/* [2026.12.31.5] .51 — 1번: 매물관리 모바일 상하 분할 전환(지도 항상 표시) — 기존 목록/지도 탭 전환은 더 이상 쓰지 않는다 */
document.querySelectorAll("[data-mtab-btn]").forEach(b => {
  b.addEventListener("click", () => {
    if (document.getElementById("mgrHSplitter")) return;
    document.getElementById("app").setAttribute("data-mtab", b.dataset.mtabBtn);
    document.querySelectorAll("[data-mtab-btn]").forEach(x => x.classList.toggle("active", x === b));
    if (b.dataset.mtabBtn === "map" && STATE.map) {
      setTimeout(() => {
        STATE.map.relayout();
        if (STATE.activeId) {
          const it = STATE.listings.find(x => x.id === STATE.activeId);
          if (it && it.lat != null && it.lng != null) {
            /* [2026.12.28.3] 레벨을 먼저 맞추고 중심을 옮긴다(순서가 바뀌면 위치가 튄다) */
            if (typeof STATE.map.setLevel === "function") STATE.map.setLevel(1, { animate: false });
            STATE.map.setCenter(new kakao.maps.LatLng(it.lat, it.lng));
            STATE._pendingFitOnShow = false;
            return;
          }
        }
        if (STATE._pendingFitOnShow) {
          STATE._pendingFitOnShow = false;
          fitAllMarkers();
        }
      }, 80);
    } else if (b.dataset.mtabBtn === "list" && STATE.activeId) {
      setTimeout(() => {
        document.querySelectorAll(".card").forEach(c => c.classList.toggle("active", Number(c.dataset.id) === STATE.activeId));
        const card = document.querySelector(`.card[data-id="${STATE.activeId}"]`);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    }
  });
});
/* 테마 버튼 문구 — 현재 상태 표시(평↔㎡ 버튼과 동일) · 4개 국어 반영 */
function mgrThemeLabel(theme) {
  const base = theme === "dark" ? "🌙 어둡게" : "☀️ 밝게";
  try { if (window.BibiI18n && typeof window.BibiI18n.t === "function") return window.BibiI18n.t(base); } catch (e) {}
  return base;
}
function syncMgrThemeButtons(theme) {
  const tb = document.getElementById("btnTheme");
  if (tb) tb.textContent = theme === "dark" ? "☀️ 밝게" : "🌙 어둡게";
  const hb = document.getElementById("btnThemeToggle");
  if (hb) { hb.textContent = mgrThemeLabel(theme); hb.setAttribute("aria-pressed", String(theme === "dark")); }
}
window.addEventListener("bibi:langchange", () => {
  const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  syncMgrThemeButtons(cur);
});
function toggleMgrTheme() {
  const html = document.documentElement;
  const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
  html.setAttribute("data-theme", next);
  try { localStorage.setItem("bibi_theme_v1", next); } catch (e) {}
  syncMgrThemeButtons(next);
  /* [2026.12.30.8] .43 — 5번: 테마 변경에 맞춰 지도 타일 다크 필터 동기화 */
  try { syncMgrKakaoDarkTiles(); } catch (e) {}
  if (_bibiBC) { try { _bibiBC.postMessage({ type: "theme", theme: next }); } catch (e) {} }
}
/* [2026.12.30.8] .43 — 5번: 매물관리 카카오 지도 다크모드 — ROADMAP 베이스 타일(img[src*="/tile/PNGSD02/"])에만 필터,
   위성(HYBRID)·로드뷰 활성 시 자동 해제. 핀·필지 경계·배지·오버레이·로드뷰에는 필터가 걸리지 않는다. */
function syncMgrKakaoDarkTiles() {
  const el = document.getElementById("kakaoMap");
  if (!el) return;
  let dark = false;
  const t = document.documentElement.getAttribute("data-theme");
  if (t === "dark") dark = true;
  else if (t !== "light") { try { dark = !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); } catch (e) { dark = false; } }
  const road = (STATE._mapType || "road") === "road";
  const rv = !!STATE._roadviewOn;
  el.classList.toggle("kakao-dark-tiles", !!(dark && road && !rv));
}
const _btnThemeInSettings = document.getElementById("btnTheme");
if (_btnThemeInSettings) _btnThemeInSettings.addEventListener("click", toggleMgrTheme);
(function bindThemeToggle() {
  const tb = document.getElementById("btnThemeToggle");
  if (tb) tb.addEventListener("click", toggleMgrTheme);
})();

// 두 탭 고정(bibi_manager <-> bibi_map) + 실시간 테마/단위/지번 동기화
try { window.name = "bibi_manager"; } catch (e) {}
const _bibiBC = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("bibi_sync") : null;
const _authBC = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("bibi_auth") : null;
(function initSyncedTheme() {
  let saved = "";
  try { saved = localStorage.getItem("bibi_theme_v1") || ""; } catch (e) {}
  const osDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const cur = (saved === "light" || saved === "dark") ? saved : (osDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", cur);
  syncMgrThemeButtons(cur);
  /* [2026.12.30.8] .43 — 5번: 초기 테마 설정 후 지도 타일 필터 동기화 */
  try { syncMgrKakaoDarkTiles(); } catch (e) {}
})();
window.__openAnalyzeTab = (ev, addr) => {
  if (ev) { ev.stopPropagation(); ev.preventDefault(); }
  const targetAddr = (addr || "").trim();
  const url = bibiUrl(targetAddr);
  if (_bibiBC && targetAddr) {
    try { _bibiBC.postMessage({ type: "lookup_addr", addr: targetAddr }); } catch (e) {}
  }
  try { const w = window.open(url, "bibi_map"); if (w && w.focus) w.focus(); } catch (e) { location.href = url; }
};
const _topAnalyzeBtn = document.getElementById("btnBibiLinkTop");
if (_topAnalyzeBtn) {
  _topAnalyzeBtn.addEventListener("click", ev => {
    const activeIt = STATE.activeId ? STATE.listings.find(x => x.id === STATE.activeId) : null;
    const inputAddr = (document.getElementById("mapAddrInput")?.value || "").trim();
    const chosenAddr = (activeIt && activeIt.address) || inputAddr || "";
    window.__openAnalyzeTab(ev, chosenAddr);
  });
}
if (_bibiBC) {
  _bibiBC.addEventListener("message", ev => {
    const msg = ev.data || {};
    if (msg.type === "select_addr" && msg.addr) {
      const inp = document.getElementById("mapAddrInput");
      if (inp) inp.value = msg.addr;
      const matched = sameParcelListings(msg.addr);
      if (matched.length) {
        focusListing(matched[0].id);
        const card = document.querySelector(`.card[data-id="${matched[0].id}"]`);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else {
        searchMapAddress(msg.addr);
      }
    } else if (msg.type === "theme" && msg.theme) {
      document.documentElement.setAttribute("data-theme", msg.theme);
      try { localStorage.setItem("bibi_theme_v1", msg.theme); } catch (e) {}
      syncMgrThemeButtons(msg.theme);
      try { syncMgrKakaoDarkTiles(); } catch (e) {}
    }
  });
}
let _officePickSeq = 0;

function applyPickedOffice(it, verifyLive = true) {
  if (!it) return;
  const seq = ++_officePickSeq;
  document.getElementById("sOfficeName").value = it.office_name || "";
  document.getElementById("sBrokerName").value = it.broker_name || "";
  document.getElementById("sRegNo").value = it.reg_no || "";
  document.getElementById("sOfficeAddr").value = it.office_addr || "";
  document.getElementById("sOfficePhone").value = formatPhoneKr(it.office_phone || "");
  const prev = loadOfficeMeta();
  saveOfficeMeta({
    ...prev,
    office_name: it.office_name || "",
    broker_name: it.broker_name || "",
    broker_type: it.broker_type || "",
    status_name: it.status_name || "",
    sigungu: it.sigungu || "",
    reg_no: it.reg_no || "",
    office_addr: it.office_addr || "",
    office_phone: formatPhoneKr(it.office_phone || ""),
    aff_cnt: it.aff_cnt ?? prev.aff_cnt ?? "",
    ast_cnt: it.ast_cnt ?? prev.ast_cnt ?? "",
    ddc_join_yn: it.ddc_join_yn || "",
    guar_start: it.guar_start || "",
    guar_end: it.guar_end || "",
    estbl_reg_ymd: it.estbl_reg_ymd || "",
    homepage: it.homepage || "",
    ref_date: it.ref_date || "",
    agents: Array.isArray(it.agents) && it.agents.length ? it.agents : (prev.reg_no === it.reg_no ? (prev.agents || []) : []),
  });
  renderOfficeMembersTab();
  const dd = document.getElementById("officeSuggestDd");
  if (dd) dd.hidden = true;
  const box = document.getElementById("officeSearchResult");
  if (box) box.textContent = `${it.office_name} 정보를 불러왔어요!`;
  if (verifyLive && it.reg_no) {
    fetch(`api/broker_search?live=1&q=${encodeURIComponent(it.reg_no)}`)
      .then(r => r.json())
      .then(d => {
        if (seq !== _officePickSeq) return;
        if (d && d.ok && Array.isArray(d.items) && d.items.length) {
          const liveItem = d.items[0];
          if (seq !== _officePickSeq) return;
          applyPickedOffice(liveItem, false);
          const box2 = document.getElementById("officeSearchResult");
          if (box2) box2.textContent = `${liveItem.office_name} 최신 정보로 재확인 완료했어요! (기준일 ${liveItem.ref_date || "-"})`;
        }
      }).catch(() => {});
  }
}

document.querySelectorAll("#settingsTabs [data-stab]").forEach(btn => {
  btn.addEventListener("click", () => switchSettingsTab(btn.dataset.stab));
});

const _btnRefreshMeta = document.getElementById("btnRefreshOfficeMeta");
if (_btnRefreshMeta) {
  _btnRefreshMeta.addEventListener("click", async () => {
    const regNo = (document.getElementById("sRegNo")?.value || "").trim() || (STATE.settings && STATE.settings.reg_no) || "";
    const q = regNo || (document.getElementById("sOfficeName")?.value || "").trim() || (STATE.settings && STATE.settings.office_name) || "";
    if (!q) { toast("등록번호 또는 사무소명이 먼저 있어야 해요."); return; }
    toast("실시간 정보를 다시 확인하는 중이에요…");
    try {
      const d = await fetch(`api/broker_search?live=1&q=${encodeURIComponent(q)}`).then(r => r.json());
      if (d && d.ok && Array.isArray(d.items) && d.items.length) {
        applyPickedOffice(d.items[0], false);
        toast("사무소·구성원 정보를 최신으로 갱신했어요!");
      } else {
        toast("일치하는 실시간 데이터를 찾지 못했어요.");
      }
    } catch (e) {
      toast("실시간 재조회 중 오류가 발생했어요.");
    }
  });
}



const _officeQInp = document.getElementById("sOfficeQuery");
let _suggestTimer = null;
let _suggestSeq = 0;
let _suggestAbort = null;
if (_officeQInp) {
  const _runSuggest = () => {
    clearTimeout(_suggestTimer);
    if (_suggestAbort) { try { _suggestAbort.abort(); } catch (e) {} _suggestAbort = null; }
    const q = (_officeQInp.value || "").trim();
    const dd = document.getElementById("officeSuggestDd");
    if (!q || /^[\u3131-\u314e]+$/.test(q)) {
      _suggestSeq++;
      if (dd) dd.hidden = true;
      return;
    }
    const mySeq = ++_suggestSeq;
    _suggestTimer = setTimeout(async () => {
      const curQ = (_officeQInp.value || "").trim();
      if (mySeq !== _suggestSeq || curQ !== q) return;
      const ac = new AbortController();
      _suggestAbort = ac;
      try {
        const d = await fetch(`api/broker_suggest?q=${encodeURIComponent(q)}`, { signal: ac.signal }).then(r => r.json());
        if (mySeq !== _suggestSeq || ((_officeQInp.value || "").trim() !== q)) return;
        if (d && d.index) updateOfficeIndexHint(d.index);
        if (!dd) return;
        const items = (d && d.items) || [];
        if (!items.length) {
          dd.innerHTML = (d && d.index && d.index.syncing)
            ? `<div style="padding:10px 12px;font-size: var(--fs-head);color:var(--muted);">자동완성 색인 준비 중… 오른쪽 [검색] 버튼으로 조회할 수 있어요.</div>`
            : `<div style="padding:10px 12px;font-size: var(--fs-head);color:var(--muted);">'${esc(q)}'에 해당하는 사무소가 없어요.</div>`;
          dd.hidden = false;
          return;
        }
        dd.innerHTML = items.map((x, i) => `
          <button type="button" data-sug-office="${i}" style="display:block;width:100%;text-align:left;padding:8px 11px;border:0;border-bottom:1px solid var(--border);background:transparent;color:var(--ink);cursor:pointer;font-size: var(--fs-head);line-height:1.4;">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <b>${esc(x.office_name)}</b>
              <span style="color:var(--accent-text);font-size: var(--fs-head);font-weight:700;white-space:nowrap;">개공 ${esc(x.broker_name || "-")}${x.status_name && x.status_name !== "영업중" ? ` · ${esc(x.status_name)}` : ""}</span>
            </div>
            <div style="font-size: var(--fs-head);color:var(--muted);">${esc(x.reg_no)} · ${esc(x.office_addr)}${x.matched_agents ? ` · 소속 ${esc(x.matched_agents)}` : (x.staff_cnt ? ` · ${esc(x.staff_cnt)}` : "")}</div>
          </button>
        `).join("");
        dd.hidden = false;
        dd.querySelectorAll("[data-sug-office]").forEach(btn => {
          btn.addEventListener("click", () => {
            _suggestSeq++;
            if (_suggestAbort) { try { _suggestAbort.abort(); } catch (e) {} _suggestAbort = null; }
            applyPickedOffice(items[Number(btn.dataset.sugOffice)], true);
          });
        });
      } catch (e) {
        // aborted or stale request — ignore silently
      } finally {
        if (_suggestAbort === ac) _suggestAbort = null;
      }
    }, 150);
  };
  _officeQInp.addEventListener("input", _runSuggest);
  _officeQInp.addEventListener("compositionend", _runSuggest);
  _officeQInp.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(_suggestTimer);
      _suggestSeq++;
      if (_suggestAbort) { try { _suggestAbort.abort(); } catch (err) {} _suggestAbort = null; }
      const b = document.getElementById("btnSearchOffice");
      if (b) b.click();
    }
  });
  document.addEventListener("click", e => {
    const dd = document.getElementById("officeSuggestDd");
    if (dd && !dd.hidden && !dd.contains(e.target) && e.target !== _officeQInp) {
      dd.hidden = true;
    }
  });
}

const _searchOfficeBtn = document.getElementById("btnSearchOffice");
if (_searchOfficeBtn) {
  _searchOfficeBtn.addEventListener("click", async () => {
    const q = (document.getElementById("sOfficeQuery")?.value || "").trim();
    const box = document.getElementById("officeSearchResult");
    const dd = document.getElementById("officeSuggestDd");
    if (dd) dd.hidden = true;
    if (!q) { toast("사무소명, 대표자명 또는 등록번호를 입력해 주세요."); return; }
    if (box) box.textContent = "조회 중…";
    try {
      const d = await fetch(`api/broker_search?q=${encodeURIComponent(q)}`).then(r => r.json());
      if (d && d.index) updateOfficeIndexHint(d.index);
      if (!d.ok) { if (box) box.textContent = d.error || "조회 실패"; return; }
      const items = d.items || [];
      if (!items.length) { if (box) box.textContent = "검색 결과가 없어요. 상호·대표자명·등록번호를 확인해 주세요."; return; }
      if (box) {
        box.innerHTML = items.map((x, i) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border);gap:8px;"><span><b>${esc(x.office_name)}</b> (개공 ${esc(x.broker_name || "-")}) · ${esc(x.reg_no)}<br>${esc(x.office_addr)}${x.staff_cnt ? ` · ${esc(x.staff_cnt)}` : ""}</span><button type="button" class="btn btn-sm" data-pick-office="${i}">선택</button></div>`).join("");
        box.querySelectorAll("[data-pick-office]").forEach(btn => {
          btn.addEventListener("click", () => {
            applyPickedOffice(items[Number(btn.dataset.pickOffice)], d.source !== "live");
          });
        });
      }
    } catch (e) {
      if (box) box.textContent = "사무소 조회 중 네트워크 오류가 발생했어요.";
    }
  });
}

document.getElementById("tabLogin").addEventListener("click", () => setAuthMode("login"));
document.getElementById("tabRegister").addEventListener("click", () => setAuthMode("register"));
document.getElementById("authForm").addEventListener("submit", submitAuthForm);
document.getElementById("btnLogout").addEventListener("click", logoutUser);
const _btnSettingsLogout = document.getElementById("btnSettingsLogout");
if (_btnSettingsLogout) _btnSettingsLogout.addEventListener("click", logoutUser);
const _btnChangePw = document.getElementById("btnChangePw");
if (_btnChangePw) {
  _btnChangePw.addEventListener("click", async () => {
    const cur = document.getElementById("cpCurrent")?.value || "";
    const nw = document.getElementById("cpNew")?.value || "";
    const cf = document.getElementById("cpConfirm")?.value || "";
    const msg = document.getElementById("cpMsg");
    if (!cur || !nw) { if (msg) { msg.style.color = "#f87171"; msg.textContent = "현재 비밀번호와 새 비밀번호를 입력해 주세요."; } return; }
    if (nw.length < 6) { if (msg) { msg.style.color = "#f87171"; msg.textContent = "새 비밀번호는 6자 이상이어야 해요."; } return; }
    if (nw !== cf) { if (msg) { msg.style.color = "#f87171"; msg.textContent = "새 비밀번호 확인이 일치하지 않아요."; } return; }
    try {
      const d = await fetch("api/auth/change_password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: cur, new_password: nw }),
      }).then(r => r.json());
      if (!d || !d.ok) {
        if (msg) { msg.style.color = "#f87171"; msg.textContent = (d && d.error) || "비밀번호 변경에 실패했어요."; }
        return;
      }
      document.getElementById("cpCurrent").value = "";
      document.getElementById("cpNew").value = "";
      document.getElementById("cpConfirm").value = "";
      if (msg) { msg.style.color = "#34d399"; msg.textContent = "✅ 비밀번호를 변경했어요!"; }
      toast("비밀번호를 변경했어요!");
    } catch (e) {
      if (msg) { msg.style.color = "#f87171"; msg.textContent = "네트워크 오류가 발생했어요."; }
    }
  });
}
// 모든 모달 팝업 마우스·터치 드래그 이동 지원
(function initDraggableModals() {
  document.querySelectorAll(".modal").forEach(modal => {
    const head = modal.querySelector(".modal-head");
    if (!head) return;
    let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    const setPos = (x, y) => {
      const maxX = Math.max(0, window.innerWidth - 120);
      const maxY = Math.max(0, window.innerHeight - 100);
      const cx = Math.max(-maxX, Math.min(maxX, x));
      const cy = Math.max(-maxY, Math.min(maxY, y));
      modal.dataset.dragX = String(cx);
      modal.dataset.dragY = String(cy);
      modal.style.transform = `translate(${cx}px, ${cy}px)`;
    };
    head.addEventListener("pointerdown", e => {
      if (e.target.closest("button, a, input, select, textarea, label")) return;
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      ox = Number(modal.dataset.dragX || 0);
      oy = Number(modal.dataset.dragY || 0);
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
    });
    head.addEventListener("pointermove", e => {
      if (!dragging) return;
      setPos(ox + (e.clientX - sx), oy + (e.clientY - sy));
    });
    const endDrag = () => { dragging = false; };
    head.addEventListener("pointerup", endDrag);
    head.addEventListener("pointercancel", endDrag);
  });
})();
document.getElementById("btnPendingLogout").addEventListener("click", logoutUser);
document.getElementById("btnPendingRefresh").addEventListener("click", checkAuthAndLoad);
document.querySelectorAll("[data-img-kind]").forEach(inp => {
  inp.addEventListener("change", e => {
    if (e.target.files && e.target.files[0]) uploadProfileImage(inp.dataset.imgKind, e.target.files[0]);
    e.target.value = "";
  });
});
document.querySelectorAll("[data-del-img]").forEach(btn => {
  btn.addEventListener("click", () => deleteProfileImage(btn.dataset.delImg));
});
document.querySelectorAll("[data-pw-toggle]").forEach(btn => {
  btn.addEventListener("click", () => {
    const inp = document.getElementById(btn.dataset.pwToggle);
    if (!inp) return;
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    btn.textContent = show ? "🙈" : "👁️";
    btn.setAttribute("aria-label", show ? "비밀번호 숨기기" : "비밀번호 보기");
  });
});

["fPrice","fRent","fMgmt"].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener("input", () => {
    el.value = fmtNumComma(el.value);
    if (id === "fPrice") fmtMoneyHint("fPrice", "hintPrice");
    if (id === "fRent") fmtMoneyHint("fRent", "hintRent");
  });
});
document.getElementById("fApproval").addEventListener("blur", e => {
  e.target.value = fmtDateStr(e.target.value);
});
function updateViewModeButton(mode) {
  const sw = document.getElementById("viewModeSwitch");
  if (!sw) return;
  const isPc = mode === "pc";
  sw.textContent = isPc ? "🖥️ PC" : "📱 폰";
  sw.setAttribute("aria-checked", isPc ? "true" : "false");
}
function applyViewMode(mode, save = true) {
  const m = mode === "pc" ? "pc" : "mobile";
  const vp = document.getElementById("bibiViewportMeta");
  if (vp) {
    vp.setAttribute(
      "content",
      m === "pc"
        ? "width=1280, minimum-scale=0.25, maximum-scale=5.0, user-scalable=yes, viewport-fit=cover"
        : "width=device-width, initial-scale=1.0, minimum-scale=0.5, maximum-scale=5.0, user-scalable=yes, viewport-fit=cover"
    );
  }
  document.documentElement.setAttribute("data-view-mode", m);
  updateViewModeButton(m);
  if (save) {
    try { localStorage.setItem("bibi_view_mode_v1", m); } catch (e) {}
    window.location.reload();
    return;
  }
  const relayoutMap = () => {
    if (STATE.map) {
      try { STATE.map.relayout(); } catch (e) {}
      if (m === "pc" && STATE._pendingFitOnShow) {
        STATE._pendingFitOnShow = false;
        try { fitAllMarkers(); } catch (e) {}
      }
    }
  };
  setTimeout(relayoutMap, 120);
  setTimeout(relayoutMap, 400);
}
(function initViewModeSeg() {
  let saved = "mobile";
  try { saved = localStorage.getItem("bibi_view_mode_v1") === "pc" ? "pc" : "mobile"; } catch (e) {}
  const sw = document.getElementById("viewModeSwitch");
  if (sw) {
    updateViewModeButton(saved);
    sw.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-view-mode") === "pc" ? "pc" : "mobile";
      applyViewMode(cur === "pc" ? "mobile" : "pc", true);
    });
  }
})();
/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.28.1] 분석 리포트 — 공통 모듈(report_ui.js)로 분리 (매물분석 /map 과 같은 UI·로직)
 *   · 매물 카드 '📊 리포트' · 상세 '📊 분석 리포트' → ReportUI.open(...)
 *   · 신규 매물 등록 모달을 열면 이 필지의 미연결 임시 리포트를 자동 감지해 상단 배너로 연결
 *   · 매물 저장 완료 시 /api/analysis_reports/<id>/link 로 연결(만료 해제 → 영구 보관)
 * ══════════════════════════════════════════════════════════════════════ */
const _pendingReportLink = { ids: [], registry: null };
let _tempReportApplied = false;

function openReportModal(id) {
  const it = STATE.listings.find(x => Number(x.id) === Number(id));
  if (!it) return;
  const ex = parseExtra(it);
  if (window.ReportUI) {
    window.ReportUI.open({
      listing: it,
      pnu: ex.pnu || it.pnu || "",
      reg: mgrMergedRegistry(it, ex) || null,
    });
  }
}

function _tempReportBannerEl() { return document.getElementById("tempReportBanner"); }

function clearTempReportBanner() {
  const old = _tempReportBannerEl();
  if (old) old.remove();
  _tempReportApplied = false;
}

function renderTempReportBanner(items) {
  const old = _tempReportBannerEl();
  if (old) old.remove();
  if (!items || !items.length) return;
  const host = document.querySelector("#formModal .modal-body");
  if (!host) return;
  const b = document.createElement("button");
  b.type = "button";
  b.id = "tempReportBanner";
  b.className = "temp-report-banner";
  const t0 = (window.ReportUI && window.ReportUI.targets && window.ReportUI.targets[items[0].target_type]) || {};
  const sub = `${t0.icon || "📊"} ${t0.name || items[0].target_type || "리포트"}${items.length > 1 ? ` 외 ${items.length - 1}건` : ""} · ${String(items[0].updated_at || items[0].created_at || "").slice(0, 10)} 보관`;
  b.innerHTML = `📄 이 필지 임시 리포트 <b>${items.length}건</b>이 있어요 · <span>이어서 연결 →</span>`
    + `<span class="temp-report-sub">${esc(sub)}</span>`;
  b.addEventListener("click", () => applyTempReportToForm(items[0], items.map(x => x.id)));
  host.insertBefore(b, host.firstChild);
}

/* 등록 모달: 해당 user_id + pnu(없으면 주소)의 미연결 임시 리포트를 자동 조회 */
async function detectTempReportsForForm(opts) {
  opts = opts || {};
  if (!window.ReportUI || typeof window.ReportUI.list !== "function") return [];
  if (_tempReportApplied) return [];
  const pnuRaw = String(opts.pnu || (_lastParcelData && _lastParcelData.pnu) || "").trim();
  const pnu = /^\d{19}$/.test(pnuRaw) ? pnuRaw : "";
  const addrEl = document.getElementById("fAddress");
  const addr = String(opts.address || (addrEl && addrEl.value) || "").trim();
  if (!pnu && !addr) return [];
  let res = null;
  try { res = await window.ReportUI.list(pnu); } catch (e) { res = null; }
  if (!res || !res.ok) return [];
  const now = Math.floor(Date.now() / 1000);
  let items = (res.items || []).filter(x => !x.listing_id && (!x.expires_at || Number(x.expires_at) > now));
  if (pnu) items = items.filter(x => x.pnu === pnu);
  else if (addr) items = items.filter(x => String(x.address || "").trim() === addr);
  else items = [];
  /* 같은 주소에서 pnu 조회가 안 된 경우 주소로만 찾은 리포트 */
  if (!items.length && pnu && addr) {
    items = (res.items || []).filter(x => !x.listing_id && (!x.expires_at || Number(x.expires_at) > now) && String(x.address || "").trim() === addr);
  }
  if (items.length) renderTempReportBanner(items);
  else { const old = _tempReportBannerEl(); if (old) old.remove(); }
  /* ?report=<id> 로 들어오면 바로 채워 준다 */
  if (opts.reportId) {
    const hit = items.find(x => Number(x.id) === Number(opts.reportId));
    if (hit) applyTempReportToForm(hit, items.map(x => x.id));
  }
  return items;
}

function _fillFormFromListingSnap(snap) {
  if (!snap) return;
  const setv = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null && v !== "") el.value = v; };
  setv("fTitle", snap.title);
  setv("fDealType", snap.deal_type);
  setv("fPropType", snap.prop_type);
  setv("fStatus", snap.status);
  setv("fAddress", snap.address);
  setv("fFloor", snap.floor);
  setv("fTotalFloor", snap.total_floor);
  /* [2026.12.30.8] .43 — 9·11번: 콤보박스(방향·방/욕실)는 전용 설정 함수로 복원 */
  if (snap.rooms !== undefined && snap.rooms !== null && snap.rooms !== "") setRoomsSelects(snap.rooms);
  if (snap.direction !== undefined && snap.direction !== null && snap.direction !== "") setDirectionSelectValue(snap.direction);
  try { const pkSn = parkingUi(); if (pkSn) pkSn.setValue(snap.parking || ""); else setv("fParking", snap.parking); } catch (ePkSn) {}
  setv("fFeatures", snap.features);
  setv("fPrivate", snap.private_memo);
  try { const mvSn = moveInUi(); if (mvSn) mvSn.setValue(snap.move_in || ""); else setv("fMoveIn", snap.move_in); } catch (eMvSn) {}
  setv("fViolation", snap.violation);
  const setNum = (id, v) => { const el = document.getElementById(id); if (el && Number(v || 0) > 0) el.value = fmtNumComma(String(Math.round(Number(v)))); };
  setNum("fPrice", snap.price_man);
  setNum("fRent", snap.rent_man);
  setNum("fMgmt", snap.mgmt_fee_man);
  if (Number(snap.area_land_sqm || 0) > 0) { const el = document.getElementById("fAreaLand"); if (el && !el.value) el.value = sqmToInputVal(snap.area_land_sqm); }
  if (Number(snap.area_supply_sqm || 0) > 0) { const el = document.getElementById("fAreaSup"); if (el && !el.value) el.value = sqmToInputVal(snap.area_supply_sqm); }
  if (Number(snap.area_exclusive_sqm || 0) > 0) { const el = document.getElementById("fAreaEx"); if (el && !el.value) el.value = sqmToInputVal(snap.area_exclusive_sqm); }
  if (snap.approval_date) { const el = document.getElementById("fApproval"); if (el && !el.value) el.value = fmtDateStr(snap.approval_date); }
  updateAreaHints();
  syncDealUnitVisibility();
}

/* 배너 클릭 → 입력값·희망가·등기부 정보 채움, 저장 시 자동 연결 */
function applyTempReportToForm(item, ids) {
  if (!item) return;
  const payload = item.payload || {};
  _pendingReportLink.ids = (ids && ids.length) ? ids.slice() : [item.id];
  _pendingReportLink.registry = payload.reg || null;
  _fillFormFromListingSnap(payload.listing || {});
  try {
    const inp = payload.inputs && payload.target ? (payload.inputs[payload.target] || {}) : {};
    const ask = inp.askPrice || inp.hopePrice || inp.salePrice || "";
    const priceEl = document.getElementById("fPrice");
    if (ask && priceEl && !priceEl.value) {
      priceEl.value = fmtNumComma(String(ask));
      if (typeof fmtMoneyHint === "function") fmtMoneyHint("fPrice", "hintPrice");
    }
  } catch (e) {}
  markModalDirty("formModal");
  _tempReportApplied = true;
  const b = _tempReportBannerEl();
  if (b) {
    b.classList.add("applied");
    b.innerHTML = `✅ 임시 리포트 <b>${_pendingReportLink.ids.length}건</b>을 입력값에 채웠어요 · 저장하면 자동으로 매물에 연결됩니다`;
  }
  toast("임시 리포트 내용을 등록 창에 채웠어요. 저장하면 매물에 자동 연결돼요.");
}

async function linkPendingReports(listingId) {
  if (!_pendingReportLink.ids || !_pendingReportLink.ids.length || !window.ReportUI) return 0;
  let n = 0;
  for (const rid of _pendingReportLink.ids) {
    try {
      const r = await window.ReportUI.link(rid, listingId);
      if (r && r.ok) n++;
    } catch (e) {}
  }
  _pendingReportLink.ids = [];
  _pendingReportLink.registry = null;
  return n;
}

/* ?add=1&addr=..&pnu=..&report=.. (매물분석 + 매물 등록 / 보관함 매물 등록) · ?next=/map 로그인 복귀 */
function maybeOpenAddFromQuery() {
  let p = null;
  try { p = new URLSearchParams(location.search); } catch (e) { return false; }
  const add = p.get("add");
  const reportId = p.get("report") || "";
  if (!add && !reportId) return false;
  const addr = (p.get("addr") || "").trim();
  const pnu = (p.get("pnu") || "").trim();
  try { history.replaceState(null, "", location.pathname); } catch (e) {}
  setTimeout(() => { try { openAddModal(addr || "", { pnu, reportId }); } catch (e) {} }, 80);
  return true;
}

/* ── ReportUI 호스트 설정 (매물관리) ─────────────────────────────────── */
(function configureReportUI() {
  if (!window.ReportUI) return;
  window.ReportUI.configure({
    toast: msg => toast(msg),
    confirm: (msg, opts) => bibiConfirm(msg, opts || {}),
    getSettings: () => STATE.settings || {},
    getUser: () => STATE.user || {},
    getListingById: id => STATE.listings.find(x => Number(x.id) === Number(id)) || null,
    getPnuOf: it => {
      const ex = parseExtra(it || {});
      const pnu = ex.pnu || (it && it.pnu) || (_lastParcelData && _lastParcelData.pnu) || "";
      return /^\d{19}$/.test(String(pnu)) ? String(pnu) : "";
    },
    getRegistry: it => {
      const ex = parseExtra(it || {});
      return mgrMergedRegistry(it, ex) || null;
    },
    registryUploadOpts: it => {
      const lid = it && it.id;
      return {
        uploadUrl: `api/manager/listings/${lid}/registry-pdf?async=1`,
        statusUrl: jobId => `api/manager/listings/${lid}/registry-pdf/status/${jobId}`,
      };
    },
    afterRegistryUpload: async (it) => {
      await loadData();
      const fresh = STATE.listings.find(x => Number(x.id) === Number(it && it.id));
      if (fresh) {
        it.extra_json = fresh.extra_json; it.updated_at = fresh.updated_at;
        /* [2026.12.29.6] 서버에 저장된 슬롯을 이 브라우저의 /map 공유 저장소에도 반영 */
        try {
          const sl = mgrServerRegistrySlots(parseExtra(fresh));
          ["land", "building"].forEach(k => { if (sl[k]) mgrMirrorRegistrySlot(fresh, sl[k]); });
        } catch (e) {}
      }
    },
    openRegistry: (it, addr) => openIrosFromManager(addr || (it && it.address) || ""),
    openAddListing: opts => {
      if (window.ReportUI && window.ReportUI.closeVault) window.ReportUI.closeVault();
      openAddModal(opts.address || "", { pnu: opts.pnu || "", reportId: opts.reportId || "" });
      if (opts.payload && opts.payload.listing) {
        try { applyTempReportToForm({ id: opts.reportId, payload: opts.payload }, [opts.reportId]); } catch (e) {}
      }
    },
  });
})();

/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.29.6] 📥 엑셀·CSV 매물 일괄 불러오기
 *   파일 선택/드래그 → 서버 파싱(/api/listings/import_parse) → 헤더 자동 매핑(드롭다운 수정·localStorage 기억)
 *   → 미리보기 표(처음 10건 + 총 건수 + 주소 누락 경고) → 중복 옵션(건너뛰기·덮어쓰기·그대로 추가)
 *   → 일괄 저장(/api/listings/bulk_import 최대 500건)
 *   [2026.12.29.8] 10건씩 청크로 나눠 저장하며 진행률 바 + 실시간 건수 표시,
 *   서버가 주소→좌표(lat/lng)를 병렬 변환한 결과(성공/미확인)를 요약에 보여 주고 저장 뒤 지도 핀을 다시 맞춘다.
 * ══════════════════════════════════════════════════════════════════════ */
(function initListingImport() {
  var MAP_KEY = "bibi_import_mapping_v1";
  var MAX_ROWS = 500;
  var FIELDS = [
    { key: "address", label: "소재지 (필수)", aliases: ["주소", "소재지", "지번", "도로명주소", "매물주소", "주소지", "소재지지번", "소재지도로명"] },
    { key: "prop_type", label: "물건종류", aliases: ["물건종류", "물건", "유형", "매물유형", "부동산유형", "종류"] },
    { key: "title", label: "매물제목", aliases: ["매물제목", "제목", "매물명", "매물이름"] },
    { key: "deal_type", label: "거래유형", aliases: ["거래유형", "거래종류", "거래구분", "거래"] },
    { key: "status", label: "상태", aliases: ["상태", "진행상태", "매물상태"] },
    { key: "floor", label: "해당층/호실", aliases: ["해당층/호실", "층/호실", "층호실", "호실", "해당층", "층"] },
    { key: "total_floor", label: "총층수", aliases: ["총층수", "총층", "전체층"] },
    { key: "area_land_sqm", label: "대지면적(㎡)", aliases: ["대지면적", "대지면적(㎡)", "대지"] },
    { key: "area_supply_sqm", label: "공급/연면적(㎡)", aliases: ["공급/연면적", "공급면적", "연면적", "공급면적(㎡)", "연면적(㎡)"] },
    { key: "area_exclusive_sqm", label: "전용면적(㎡)", aliases: ["전용면적", "전용면적(㎡)", "전용"] },
    { key: "price_man", label: "매매가/보증금(만원)", aliases: ["매매가/보증금", "매매가", "보증금", "가격", "매매가격", "매매가(만원)", "보증금(만원)", "시세"] },
    { key: "rent_man", label: "월세(만원)", aliases: ["월세", "월세(만원)", "차임", "월차임"] },
    { key: "mgmt_fee_man", label: "관리비(만원)", aliases: ["관리비", "관리비(만원)", "월관리비"] },
    { key: "approval_date", label: "사용승인일", aliases: ["사용승인일", "준공일", "승인일", "사용승인"] },
    { key: "move_in", label: "입주가능일", aliases: ["입주가능일", "입주가능", "입주일", "인도일", "입주"] },
    { key: "violation", label: "위반여부", aliases: ["위반여부", "위반건축물", "위반"] },
    { key: "parking", label: "주차", aliases: ["주차", "주차대수", "주차여부"] },
    { key: "direction", label: "방향", aliases: ["방향", "향"] },
    { key: "rooms", label: "방/욕실", aliases: ["방/욕실", "방/욕실수", "방욕실", "방수", "방", "욕실"] },
    { key: "features", label: "특징/광고문구", aliases: ["특징/광고문구", "특징", "광고문구", "홍보문구", "설명", "특이사항", "메모"] },
    { key: "private_memo", label: "비공개메모", aliases: ["비공개메모", "비공개", "내부메모", "비밀메모"] }
  ];
  var ST = { file: null, format: "", headers: [], rows: [], total: 0, mapping: [], busy: false, result: null, error: "", progress: null };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function norm(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/[\s_\-()\[\]/·.,:%㎡]/g, "");
  }
  function loadSavedMap() {
    try { var o = JSON.parse(localStorage.getItem(MAP_KEY) || "{}"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; }
  }
  function saveMappingToStorage() {
    try {
      var m = loadSavedMap();
      ST.headers.forEach((h, i) => { if (ST.mapping[i]) m[String(h)] = ST.mapping[i]; });
      localStorage.setItem(MAP_KEY, JSON.stringify(m));
    } catch (e) {}
  }
  /* 헤더 자동 매핑 — 저장된 매핑 우선, 아니면 유사 키워드 점수 매칭. 같은 필드는 한 번만 */
  function autoMapHeaders(headers) {
    var saved = loadSavedMap();
    var validKeys = {}; FIELDS.forEach(f => { validKeys[f.key] = 1; });
    var mapping = headers.map(() => "");
    var usedField = {}, usedHeader = {};
    headers.forEach((h, i) => {
      var s = saved[String(h)];
      if (s && validKeys[s] && !usedField[s]) { mapping[i] = s; usedField[s] = 1; usedHeader[i] = 1; }
    });
    var cands = [];
    headers.forEach((h, i) => {
      if (usedHeader[i]) return;
      var nh = norm(h);
      if (!nh) return;
      FIELDS.forEach(f => {
        f.aliases.forEach(a => {
          var na = norm(a);
          if (!na) return;
          var sc = 0;
          if (nh === na) sc = 1000 + na.length * 3;
          else if (nh.indexOf(na) >= 0) sc = 500 + na.length * 3;
          else if (na.indexOf(nh) >= 0) sc = 200 + nh.length * 3;
          if (sc > 0) cands.push({ h: i, f: f.key, sc: sc });
        });
      });
    });
    cands.sort((a, b) => b.sc - a.sc || a.h - b.h);
    cands.forEach(c => {
      if (usedHeader[c.h] || usedField[c.f]) return;
      mapping[c.h] = c.f; usedHeader[c.h] = 1; usedField[c.f] = 1;
    });
    return mapping;
  }
  /* 금액 → 만원. 숫자·"180,000"·"18억"·"26억 5,000만원"·"1,800,000,000원" 지원 */
  function impMoneyMan(v) {
    if (v == null) return 0;
    var raw = String(v).trim();
    if (!raw) return 0;
    var s = raw.replace(/,/g, "").replace(/\s+/g, "");
    if (/^-?[\d.]+$/.test(s)) return Math.round(Number(s));
    var isWon = /원$/.test(s);
    s = s.replace(/원$/, "");
    var total = 0, used = false, hadUnit = false, m;
    var re = /([\d.]+)(억|천만|백만|만|천)?/g;
    while ((m = re.exec(s))) {
      var n = Number(m[1]); if (!isFinite(n)) continue;
      var u = m[2] || "";
      if (u === "억") total += n * 10000;
      else if (u === "천만") total += n * 1000;
      else if (u === "백만") total += n * 100;
      else if (u === "만") total += n;
      else if (u === "천") total += n * 0.1;
      else total += n;
      if (u) hadUnit = true;
      used = true;
    }
    if (!used) return 0;
    /* [2026.12.29.6] 원 단위로만 적힌 금액("185,000,000원")만 만원으로 환산 — "5,000만원"처럼 단위가 이미 만원이면 그대로 둔다 */
    if (isWon && !hadUnit) total = total / 10000;
    return Math.round(total);
  }
  /* 면적 → ㎡. "84.5"·"84.5㎡"·"25평" 지원 */
  function impArea(v) {
    if (v == null) return 0;
    var s = String(v).trim().replace(/,/g, "");
    if (!s) return 0;
    var isPy = /평/.test(s);
    var n = parseFloat(s.replace(/[^\d.\-]/g, ""));
    if (!isFinite(n) || n <= 0) return 0;
    return Math.round((isPy ? n * 3.3058 : n) * 100) / 100;
  }
  /* 날짜 → YYYY-MM-DD. "2023-03-15"·"20230315"·"2023.3.15"·"2023년 3월 15일"·엑셀 일렬번호(20000~60000) */
  function impDate(v) {
    if (v == null) return "";
    var s = String(v).trim();
    if (!s) return "";
    if (/^\d+(\.\d+)?$/.test(s)) {
      var f = Number(s);
      if (f >= 20000 && f <= 60000) {
        var d = new Date(Date.UTC(1899, 11, 30) + Math.round(f) * 86400000);
        if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
      }
      if (/^\d{8}$/.test(s)) return s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8);
      return s;
    }
    var m = s.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
    if (m) return m[1] + "-" + String(m[2]).padStart(2, "0") + "-" + String(m[3]).padStart(2, "0");
    return s;
  }
  function impPropType(v) {
    var s = String(v == null ? "" : v).trim();
    if (!s) return "상가";
    if (/아파트/.test(s)) return "아파트";
    if (/오피스텔/.test(s)) return "오피스텔";
    if (/연립|다세대/.test(s)) return "연립/다세대";
    if (/단독|다가구/.test(s)) return "단독/다가구";
    if (/공장|창고/.test(s)) return "공장/창고";
    if (/토지|대지|나대지|임야/.test(s) && !/상가|근린|상업/.test(s)) return "토지";
    if (/상가|근린|상업|업무|점포|숍/.test(s)) return "상가";
    return ["상가", "아파트", "토지", "단독/다가구", "연립/다세대", "오피스텔", "공장/창고"].indexOf(s) >= 0 ? s : "상가";
  }
  function impDealType(v) {
    var s = String(v == null ? "" : v).trim();
    if (/단기/.test(s)) return "단기임대";
    if (/월세|반전세/.test(s)) return "월세";
    if (/전세/.test(s)) return "전세";
    if (/매매/.test(s)) return "매매";
    return "매매";
  }
  function impStatus(v) {
    var s = String(v == null ? "" : v).trim();
    return ["접수", "광고중", "가계약", "계약진행", "거래완료", "보류"].indexOf(s) >= 0 ? s : "접수";
  }
  function impViolation(v) {
    var s = String(v == null ? "" : v).trim();
    if (/미등기/.test(s)) return "미등기건물";
    if (/위반/.test(s)) return "위반건축물";
    return "적법";
  }
  function mappedObject(row) {
    var o = {};
    ST.mapping.forEach((key, i) => { if (key) o[key] = row[i] == null ? "" : String(row[i]).trim(); });
    return o;
  }
  function buildImportItem(row) {
    var o = mappedObject(row);
    var addr = String(o.address || "").trim();
    if (!addr) return null;
    var extra = { move_in: String(o.move_in || "").trim(), violation: impViolation(o.violation), imported: true };
    return {
      address: addr,
      title: String(o.title || "").trim() || addr,
      prop_type: impPropType(o.prop_type),
      deal_type: impDealType(o.deal_type),
      status: impStatus(o.status),
      floor: String(o.floor || "").trim(),
      total_floor: String(o.total_floor || "").trim(),
      area_land_sqm: impArea(o.area_land_sqm),
      area_supply_sqm: impArea(o.area_supply_sqm),
      area_exclusive_sqm: impArea(o.area_exclusive_sqm),
      price_man: impMoneyMan(o.price_man),
      rent_man: impMoneyMan(o.rent_man),
      mgmt_fee_man: impMoneyMan(o.mgmt_fee_man),
      approval_date: impDate(o.approval_date),
      move_in: String(o.move_in || "").trim(),
      violation: extra.violation,
      parking: String(o.parking || "").trim(),
      direction: String(o.direction || "").trim(),
      rooms: String(o.rooms || "").trim(),
      features: String(o.features || "").trim(),
      private_memo: String(o.private_memo || "").trim(),
      extra_json: extra,
    };
  }
  function importStats() {
    var valid = 0, missingAddr = 0;
    ST.rows.forEach(r => { var o = mappedObject(r); if (String(o.address || "").trim()) valid++; else missingAddr++; });
    return { valid: valid, missingAddr: missingAddr, mappedCols: ST.mapping.filter(Boolean).length };
  }

  function fileInputHtml() {
    return `<div class="imp-drop" id="impDropZone">
        <div class="imp-drop-ico">📥</div>
        <div class="imp-drop-title">엑셀(.xlsx) 또는 CSV 파일을 여기로 끌어다 놓거나 아래 버튼으로 선택하세요</div>
        <div class="imp-drop-sub">CSV는 UTF-8 · UTF-8-BOM · EUC-KR/CP949 자동 감지 · 최대 ${MAX_ROWS}건<br>어느 부동산 프로그램의 양식이든 헤더를 자동으로 맞춥니다</div>
        <label class="btn btn-primary" id="impFilePickLabel" style="cursor:pointer;margin-top:8px;">📂 파일 선택<input type="file" id="impFileInput" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none;"></label>
        <div class="imp-err" id="impErr">${esc(ST.error || "")}</div>
      </div>`;
  }

  function previewRowsHtml() {
    var keys = FIELDS.filter(f => ST.mapping.indexOf(f.key) >= 0).map(f => f.key);
    var out = [];
    var n = 0;
    for (var i = 0; i < ST.rows.length && n < 10; i++) {
      var it = buildImportItem(ST.rows[i]);
      if (!it) continue;
      out.push("<tr>" + keys.map(k => {
        var v = it[k];
        if (k === "price_man" || k === "rent_man" || k === "mgmt_fee_man") v = v ? Number(v).toLocaleString() : "";
        return `<td>${esc(String(v == null ? "" : v).slice(0, 40))}</td>`;
      }).join("") + "</tr>");
      n++;
    }
    if (!out.length) out.push(`<tr><td colspan="${keys.length || 1}" class="imp-empty">미리보기할 행이 없습니다(주소 값 확인).</td></tr>`);
    return out;
  }

  function mappingHtml() {
    var st = importStats();
    var opts = (sel) => `<option value="">— 매핑 안 함 —</option>` + FIELDS.map(f => `<option value="${f.key}"${f.key === sel ? " selected" : ""}>${esc(f.label)}</option>`).join("");
    var rows = ST.headers.map((h, i) => {
      var sample = (ST.rows[0] && ST.rows[0][i] != null) ? String(ST.rows[0][i]) : "";
      return `<div class="imp-map-row"><div class="imp-map-head" title="${esc(h)}"><b>${esc(h || `(열 ${i + 1})`)}</b><span>${esc(sample.slice(0, 24))}${sample.length > 24 ? "…" : ""}</span></div><select class="imp-map-sel" data-import-col="${i}" aria-label="${esc(h)} 열 매핑">${opts(ST.mapping[i] || "")}</select></div>`;
    }).join("");
    return `<div class="imp-sec">
        <div class="imp-sec-head"><b>① 헤더 매핑</b><span>자동으로 맞춘 열을 확인하고, 다른 열만 드롭다운으로 고치세요(기억됩니다).<br>${st.mappedCols}개 열 매핑 · 총 <b>${ST.total}건</b></span></div>
        <div class="imp-map-grid" id="impMapGrid">${rows}</div>
      </div>
      <div class="imp-sec">
        <div class="imp-sec-head"><b>② 미리보기</b><span>처음 ${Math.min(10, ST.rows.length)}건 / 전체 ${ST.total}건</span></div>
        ${st.missingAddr > 0 ? `<div class="imp-warn" id="impMissingWarn">⚠ 필수값(주소) 누락 ${st.missingAddr}건 — 해당 행은 불러오지 않습니다.</div>` : `<div class="imp-ok-note" id="impMissingWarn">✓ 필수값(주소) 누락 0건</div>`}
        <div class="imp-preview-wrap"><table class="imp-preview" id="impPreviewTable"><thead><tr>${FIELDS.filter(f => ST.mapping.indexOf(f.key) >= 0).map(f => `<th>${esc(f.label)}</th>`).join("")}</tr></thead><tbody>${previewRowsHtml().join("")}</tbody></table></div>
      </div>
      <div class="imp-sec">
        <div class="imp-sec-head"><b>③ 중복 처리</b><span>기준: 주소 + 거래유형 + 층/호실</span></div>
        <div class="imp-dup-row" id="impDupRow">
          <label><input type="radio" name="impDupMode" value="skip" checked> 중복 건너뛰기 <small>(기본)</small></label>
          <label><input type="radio" name="impDupMode" value="overwrite"> 덮어쓰기 <small>(기존 매물 갱신)</small></label>
          <label><input type="radio" name="impDupMode" value="append"> 그대로 추가 <small>(중복도 새 매물로)</small></label>
        </div>
      </div>`;
  }

  function footHtml() {
    if (ST.result) {
      return `<button type="button" class="btn" id="impAgainBtn">다른 파일 불러오기</button><button type="button" class="btn btn-primary" id="impDoneBtn">확인</button>`;
    }
    if (!ST.headers.length) return `<button type="button" class="btn" id="impCloseBtn">닫기</button>`;
    var st = importStats();
    return `<button type="button" class="btn" id="impAgainBtn">다른 파일</button><button type="button" class="btn" id="impCloseBtn">닫기</button><button type="button" class="btn btn-primary" id="impRunBtn"${ST.busy ? " disabled" : ""}>📥 ${st.valid}건 불러오기</button>`;
  }
  var CHUNK_SIZE = 10;
  function newProgress(total) {
    return { total: Number(total) || 0, done: 0, imported: 0, updated: 0, skipped: 0, failed: 0, geocoded: 0, geocodeFailed: 0 };
  }
  function progressText(p) {
    return `좌표 변환 및 저장 중… (${p.done} / ${p.total}건 · 좌표 성공 ${p.geocoded}건)`;
  }
  function progressStatsText(p) {
    return `저장 완료 ${p.done} · 좌표 변환 성공 ${p.geocoded} · 좌표 미확인 ${p.geocodeFailed} · 건너뜀 ${p.skipped}`;
  }
  function progressPct(p) {
    return p.total ? Math.min(100, Math.round((p.done / p.total) * 100)) : 0;
  }
  function progressHtml() {
    var p = ST.progress || newProgress(0);
    var pct = progressPct(p);
    return `<div class="imp-progress" id="impProgress">
        <div class="imp-prog-head"><span class="tab-load-spinner"></span><b id="impProgText">${esc(progressText(p))}</b><span class="imp-prog-pct" id="impProgPct">${pct}%</span></div>
        <div class="imp-prog-bar" id="impProgBar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div class="imp-prog-fill" id="impProgFill" style="width:${pct}%"></div></div>
        <div class="imp-prog-stats" id="impProgStats">${esc(progressStatsText(p))}</div>
      </div>`;
  }
  function updateImportProgressUi() {
    var p = ST.progress;
    if (!p) return;
    var pct = progressPct(p);
    var t = document.getElementById("impProgText"); if (t) t.textContent = progressText(p);
    var pc = document.getElementById("impProgPct"); if (pc) pc.textContent = pct + "%";
    var bar = document.getElementById("impProgBar"); if (bar) bar.setAttribute("aria-valuenow", String(pct));
    var fill = document.getElementById("impProgFill"); if (fill) fill.style.width = pct + "%";
    var st = document.getElementById("impProgStats"); if (st) st.textContent = progressStatsText(p);
    var run = document.getElementById("impRunBtn"); if (run) run.textContent = `⏳ ${p.done} / ${p.total}건 처리 중…`;
    var runGone = document.getElementById("impRunBtn");
    return runGone;
  }

  function resultHtml() {
    var r = ST.result || {};
    var geoOk = Number(r.geocoded) || 0;
    var geoFail = Number(r.geocode_failed) || 0;
    var geoSkip = Number(r.geocode_skipped) || 0;
    var failAddrs = Array.isArray(r.geocode_failed_addresses) ? r.geocode_failed_addresses : [];
    return `<div class="imp-result" id="impResult">
        <div class="imp-res-ico">✅</div>
        <div class="imp-res-title">매물 불러오기가 끝났어요</div>
        <div class="imp-res-grid">
          <div><span>새로 등록</span><b id="impResImported">${Number(r.imported) || 0}건</b></div>
          <div><span>덮어쓰기</span><b id="impResUpdated">${Number(r.updated) || 0}건</b></div>
          <div><span>중복 건너뜀</span><b id="impResSkipped">${Number(r.skipped) || 0}건</b></div>
          <div><span>실패</span><b id="impResFailed">${Number(r.failed) || 0}건</b></div>
        </div>
        <div class="imp-res-grid imp-res-coords">
          <div><span>좌표 변환 성공</span><b id="impResGeocoded">${geoOk}건</b></div>
          <div><span>좌표 미확인</span><b id="impResGeocodeFailed">${geoFail}건</b></div>
          <div><span>좌표 이미 있음</span><b id="impResGeocodeSkipped">${geoSkip}건</b></div>
        </div>
        ${geoFail > 0 ? `<div class="imp-warn imp-unconfirmed" id="impUnconfirmed">⚠ 좌표를 찾지 못한 주소 ${geoFail}건<br>주소를 보완해 덮어쓰기로 다시 불러오면 지도 핀이 표시됩니다${failAddrs.length ? `<div class="imp-unconf-list">${failAddrs.slice(0, 10).map(esc).join(" · ")}${failAddrs.length > 10 ? ` 외 ${failAddrs.length - 10}곳` : ""}</div>` : ""}</div>` : ""}
        ${(r.errors && r.errors.length) ? `<div class="imp-warn">${r.errors.slice(0, 5).map(e => `행 ${e.row}: ${esc(e.error)}`).join("<br>")}</div>` : ""}
        <div class="imp-res-total">전체 ${Number(r.total) || 0}건 · 중복 옵션: ${r.mode === "overwrite" ? "덮어쓰기" : (r.mode === "append" ? "그대로 추가" : "중복 건너뛰기")}</div>
      </div>`;
  }

  function renderImportModal() {
    var body = document.getElementById("importModalBody");
    var foot = document.getElementById("importModalFoot");
    if (!body || !foot) return;
    if (ST.busy && ST.progress) {
      body.innerHTML = progressHtml();
    } else if (ST.result) {
      body.innerHTML = resultHtml();
    } else if (!ST.headers.length) {
      body.innerHTML = fileInputHtml();
    } else {
      body.innerHTML = `<div class="imp-filebar"><b>📄 ${esc(ST.file ? ST.file.name : "")}</b><span>${esc(String(ST.format).toUpperCase())} · ${ST.total}건</span><button type="button" class="ord-link" id="impAgainBtnTop">다른 파일 선택</button></div>${ST.error ? `<div class="imp-err">${esc(ST.error)}</div>` : ""}` + mappingHtml();
    }
    foot.innerHTML = footHtml();
    bindImportModalEvents();
  }

  function bindImportModalEvents() {
    var inp = document.getElementById("impFileInput");
    if (inp) inp.addEventListener("change", () => { var f = (inp.files || [])[0]; inp.value = ""; if (f) handleImportFile(f); });
    var dz = document.getElementById("impDropZone");
    if (dz) {
      ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add("drop-hot"); }));
      dz.addEventListener("dragleave", () => dz.classList.remove("drop-hot"));
      dz.addEventListener("drop", e => {
        e.preventDefault(); dz.classList.remove("drop-hot");
        var files = (e.dataTransfer && e.dataTransfer.files) || [];
        var f = files[0];
        if (f) handleImportFile(f);
      });
    }
    document.querySelectorAll("#importModalBody [data-import-col]").forEach(sel => {
      sel.addEventListener("change", () => {
        var i = Number(sel.dataset.importCol);
        var v = sel.value || "";
        if (v) {
          /* 같은 필드를 다른 열이 이미 쓰면 그 열은 매핑 해제 */
          ST.mapping.forEach((k, j) => { if (j !== i && k === v) ST.mapping[j] = ""; });
        }
        ST.mapping[i] = v;
        saveMappingToStorage();
        renderImportModal();
      });
    });
    ["impAgainBtn", "impAgainBtnTop"].forEach(id => { var b = document.getElementById(id); if (b) b.addEventListener("click", () => { ST = { file: null, format: "", headers: [], rows: [], total: 0, mapping: [], busy: false, result: null, error: "", progress: null }; renderImportModal(); }); });
    ["impCloseBtn", "impDoneBtn"].forEach(id => { var b = document.getElementById(id); if (b) b.addEventListener("click", () => closeImportModal()); });
    var run = document.getElementById("impRunBtn");
    if (run) run.addEventListener("click", runBulkImport);
  }

  function showImportToast(msg) { try { if (typeof toast === "function") toast(msg); } catch (e) {} }

  async function handleImportFile(f) {
    var low = String(f.name || "").toLowerCase();
    if (!/\.(csv|xlsx|tsv|txt)$/.test(low)) { ST.error = "CSV(.csv) 또는 엑셀(.xlsx) 파일만 올릴 수 있어요."; renderImportModal(); return; }
    ST.error = "";
    var body = document.getElementById("importModalBody");
    if (body) body.innerHTML = `<div class="imp-loading"><span class="tab-load-spinner"></span> ⏳ ${esc(f.name)} 파일을 읽는 중…</div>`;
    var fd = new FormData();
    fd.append("file", f);
    var r = null;
    try {
      r = await fetch("api/listings/import_parse", { method: "POST", body: fd }).then(x => x.json());
    } catch (e) { r = { ok: false, error: "파일을 읽지 못했어요(네트워크 오류)." }; }
    if (!r || !r.ok) {
      ST.error = (r && r.error) || "파일을 읽지 못했어요.";
      ST.headers = []; ST.rows = [];
      renderImportModal();
      return;
    }
    ST.file = f; ST.format = r.format || ""; ST.headers = r.headers || []; ST.rows = r.rows || []; ST.total = Number(r.total) || ST.rows.length;
    if (ST.total > MAX_ROWS) {
      ST.rows = ST.rows.slice(0, MAX_ROWS);
      showImportToast(`최대 ${MAX_ROWS}건까지 불러올 수 있어 앞의 ${MAX_ROWS}건만 표시합니다(전체 ${ST.total}건).`);
    }
    ST.mapping = autoMapHeaders(ST.headers);
    ST.result = null;
    renderImportModal();
  }

  async function runBulkImport() {
    if (ST.busy) return;
    var items = [];
    ST.rows.forEach(r => { var it = buildImportItem(r); if (it) items.push(it); });
    if (!items.length) { showImportToast("불러올 수 있는 행이 없어요(주소 값을 확인해 주세요)."); return; }
    if (items.length > MAX_ROWS) items = items.slice(0, MAX_ROWS);
    var modeEl = document.querySelector('#importModalBody input[name="impDupMode"]:checked');
    var mode = modeEl ? modeEl.value : "skip";
    /* [2026.12.29.8] 10건씩 청크로 저장 — 청크마다 서버가 주소→좌표 병렬 변환 후 결과를 돌려주고 진행률을 갱신한다.
       기존 단일 호출(/api/listings/bulk_import 전체 items)과 같은 API·응답이라 호환성 유지. */
    var agg = {
      ok: true, imported: 0, updated: 0, skipped: 0, failed: 0,
      geocoded: 0, geocode_failed: 0, geocode_skipped: 0, geocode_lookups: 0,
      total: items.length, mode: mode, errors: [], geocode_failed_addresses: []
    };
    var p = newProgress(items.length);
    ST.busy = true;
    ST.error = "";
    ST.progress = p;
    ST.result = null;
    renderImportModal();
    var aborted = null;
    for (var start = 0; start < items.length; start += CHUNK_SIZE) {
      var chunk = items.slice(start, start + CHUNK_SIZE);
      var r = null;
      try {
        r = await fetch("api/listings/bulk_import", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: chunk, duplicate_mode: mode }),
        }).then(x => x.json());
      } catch (e) { r = { ok: false, error: "저장 중 네트워크 오류" }; }
      if (!r || !r.ok) { aborted = (r && r.error) || "불러오기 실패"; break; }
      agg.imported += Number(r.imported) || 0;
      agg.updated += Number(r.updated) || 0;
      agg.skipped += Number(r.skipped) || 0;
      agg.failed += Number(r.failed) || 0;
      agg.geocoded += Number(r.geocoded) || 0;
      agg.geocode_failed += Number(r.geocode_failed) || 0;
      agg.geocode_skipped += Number(r.geocode_skipped) || 0;
      agg.geocode_lookups += Number(r.geocode_lookups) || 0;
      (r.errors || []).forEach(e => { if (agg.errors.length < 20) agg.errors.push({ row: (Number(e.row) || 0) + start, error: e.error }); });
      (r.geocode_failed_addresses || []).forEach(a => { if (agg.geocode_failed_addresses.indexOf(a) < 0 && agg.geocode_failed_addresses.length < 20) agg.geocode_failed_addresses.push(a); });
      p.done = Math.min(items.length, start + chunk.length);
      p.imported = agg.imported; p.updated = agg.updated; p.skipped = agg.skipped; p.failed = agg.failed;
      p.geocoded = agg.geocoded; p.geocodeFailed = agg.geocode_failed;
      updateImportProgressUi();
      /* 다음 청크 전에 한 프레임 양보 — 진행률 텍스트·바가 화면에 바로 갱신되도록 */
      await new Promise(res => setTimeout(res, 0));
    }
    ST.busy = false;
    ST.progress = null;
    if (aborted) {
      ST.error = aborted;
      showImportToast(aborted);
      renderImportModal();
      try { await loadData(); } catch (e) {}
      return;
    }
    ST.result = agg;
    renderImportModal();
    try { await loadData(); } catch (e) {}
    /* [2026.12.29.8] 방금 좌표가 채워진 매물 핀이 지도에 바로 보이도록 전체 보기로 다시 맞춘다(숨김 탭이면 탭을 열 때 적용) */
    try { if (agg.geocoded > 0 || agg.imported > 0 || agg.updated > 0) fitAllMarkers(filteredListings()); } catch (e) {}
    var msg = `매물 불러오기 완료 — 새로 ${agg.imported}건 · 덮어쓰기 ${agg.updated}건 · 건너뜀 ${agg.skipped}건 · 실패 ${agg.failed}건 · 좌표 성공 ${agg.geocoded}건`;
    showImportToast(msg);
  }

  function openImportModal() {
    ST = { file: null, format: "", headers: [], rows: [], total: 0, mapping: [], busy: false, result: null, error: "", progress: null };
    var el = document.getElementById("importModal");
    if (el) el.classList.add("open");
    renderImportModal();
  }
  function closeImportModal() {
    var el = document.getElementById("importModal");
    if (el) el.classList.remove("open");
  }

  /* [2026.12.30.4] .39 — 상단 📥 버튼은 + 매물 등록 메뉴(일괄 등록)로 통합. 기존 id 가 있으면 그대로 연결 */
  var btn = document.getElementById("btnImportListings");
  if (btn) btn.addEventListener("click", openImportModal);
  var cls = document.getElementById("btnImportClose");
  if (cls) cls.addEventListener("click", closeImportModal);
  /* 테스트·재사용을 위한 공개 훅 */
  window.BibiImport = {
    open: openImportModal, close: closeImportModal,
    autoMapHeaders: autoMapHeaders, buildImportItem: buildImportItem,
    impMoneyMan: impMoneyMan, impArea: impArea, impDate: impDate,
    impPropType: impPropType, impDealType: impDealType,
    FIELDS: FIELDS, state: function () { return ST; }, CHUNK_SIZE: CHUNK_SIZE
  };
})();

checkAuthAndLoad();


/* ══ [2026.12.31.5] .51 — 2번: 매물관리 지도 ↔ 목록 드래그 높이 조절(<= 860px 상하 분할) ══
   · 터치·마우스 드래그로 지도 높이 22vh ~ 72vh 자유 조절(기본 43vh) · 높이 비율 localStorage 기억
   · 드래그 종료 시 카카오 지도 relayout() 자동 호출 · 두 번 탭/두 번 클릭 시 기본 높이 복귀 */
(function initMgrHeightSplit() {
  const KEY = "bibi_mgr_map_ratio_v1", DEF_VH = 43, MIN_VH = 22, MAX_VH = 72;
  /* [2026.12.31.6] .52 11번 — 폰(dvh/innerHeight) 기준 안전 여백 상한: 손잡이가 화면 밖으로 사라지지 않게 96px 남긴다 */
  const SAFE_BOTTOM_PX = 96;
  function ws() { return document.querySelector(".workspace"); }
  function pane() { return document.querySelector(".map-pane"); }
  function sp() { return document.getElementById("mgrHSplitter"); }
  function narrow() { return (window.innerWidth || document.documentElement.clientWidth || 0) <= 860; }
  function viewH() { return ((window.visualViewport && window.visualViewport.height) || window.innerHeight || document.documentElement.clientHeight || 700); }
  function maxVhNow() { const h = viewH(); return Math.max(MIN_VH, Math.min(MAX_VH, ((h - SAFE_BOTTOM_PX) / h) * 100)); }
  function curVh() { const r = pane() ? pane().getBoundingClientRect() : null; const h = viewH(); return r && h > 0 ? (r.height / h) * 100 : DEF_VH; }
  function applyVh(vh, persist) {
    const cap = Math.round(maxVhNow() * 10) / 10;
    vh = Math.max(MIN_VH, Math.min(MAX_VH, cap, Math.round(Number(vh) * 10) / 10));
    const w = ws(); if (!w) return;
    if (!narrow()) { w.style.removeProperty("--mgr-map-h"); return; }
    w.style.setProperty("--mgr-map-h", vh + "dvh");
    if (persist !== false) { try { localStorage.setItem(KEY, String(vh)); } catch (e) {} }
  }
  function relayoutMap() {
    try { if (STATE && STATE.map && typeof STATE.map.relayout === "function") STATE.map.relayout(); } catch (e) {}
  }
  let drag = null, lastTouchEnd = 0;
  function startAt(y) { drag = { y0: y, vh0: curVh(), moved: false }; const s = sp(); if (s) s.classList.add("dragging"); }
  function moveTo(y, ev) {
    if (!drag) return;
    const dy = y - drag.y0;
    if (Math.abs(dy) > 2) drag.moved = true;
    applyVh((drag.vh0 / 100 * viewH() + dy) / viewH() * 100, false);
    if (ev && ev.cancelable) { try { ev.preventDefault(); } catch (e0) {} }
  }
  function endAt() {
    if (!drag) return;
    const moved = drag.moved; drag = null;
    const s = sp(); if (s) s.classList.remove("dragging");
    if (moved) { applyVh(curVh(), true); relayoutMap(); }
  }
  function resetDefault() { applyVh(DEF_VH, true); relayoutMap(); }
  function init() {
    const s = sp();
    if (!s) return;
    try { const saved = Number(localStorage.getItem(KEY) || 0); if (saved >= MIN_VH && saved <= MAX_VH) applyVh(saved, false); } catch (e) {}
    s.addEventListener("pointerdown", function (ev) {
      if (!narrow()) return;
      try { s.setPointerCapture(ev.pointerId); } catch (e0) {}
      startAt(ev.clientY); ev.preventDefault();
    });
    s.addEventListener("pointermove", function (ev) { if (drag) moveTo(ev.clientY, ev); });
    s.addEventListener("pointerup", function () { endAt(); });
    s.addEventListener("pointercancel", function () { endAt(); });
    s.addEventListener("touchstart", function (ev) { if (drag || !ev.touches || !ev.touches[0]) return; startAt(ev.touches[0].clientY); }, { passive: true });
    s.addEventListener("touchmove", function (ev) { if (drag && ev.touches && ev.touches[0]) moveTo(ev.touches[0].clientY, ev); }, { passive: false });
    s.addEventListener("touchend", function () {
      if (lastTouchEnd && Date.now() - lastTouchEnd < 320) { resetDefault(); lastTouchEnd = 0; endAt(); return; }
      lastTouchEnd = Date.now(); endAt();
    });
    s.addEventListener("dblclick", function (ev) { ev.preventDefault(); resetDefault(); });
    s.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); resetDefault(); return; }
      if (ev.key === "ArrowUp") { ev.preventDefault(); applyVh(curVh() - 5, true); relayoutMap(); }
      if (ev.key === "ArrowDown") { ev.preventDefault(); applyVh(curVh() + 5, true); relayoutMap(); }
    });
    window.addEventListener("resize", function () {
      if (narrow()) { try { const saved = Number(localStorage.getItem(KEY) || 0); applyVh(saved >= MIN_VH && saved <= MAX_VH ? saved : curVh(), false); } catch (e1) {} }
      else { const w = ws(); if (w) w.style.removeProperty("--mgr-map-h"); }
      relayoutMap();
    });
    window.__bibiMgrHeightSplit = { getVh: curVh, setVh: function (v) { applyVh(v, true); relayoutMap(); }, reset: resetDefault, relayout: relayoutMap };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
