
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
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(cfg.kakaoJsKey)}&autoload=false`;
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

/* 도로(로드뷰 위치) → 매물 좌표 방위각. 카카오 로드뷰 pan 기준(북=0°, 시계방향)과 같다. */
function _mgrBearingDeg(lat1, lng1, lat2, lng2) {
  const toRad = d => d * Math.PI / 180;
  const p1 = toRad(Number(lat1)), p2 = toRad(Number(lat2)), dl = toRad(Number(lng2) - Number(lng1));
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const deg = Math.atan2(y, x) * 180 / Math.PI;
  return Math.round((deg + 360) % 360 * 10) / 10;
}

function clearListingMinimap() {
  try {
    [STATE._miniCone, STATE._miniCam, STATE._miniPin].forEach(o => {
      if (o && o.overlay && typeof o.overlay.setMap === "function") o.overlay.setMap(null);
    });
  } catch (e) {}
  STATE._miniCone = null; STATE._miniCam = null; STATE._miniPin = null;
  STATE._miniMap = null;
  const mini = document.getElementById("listingRoadviewMini");
  if (mini) { mini.style.display = "none"; mini.innerHTML = ""; }
}

/* 등록창 로드뷰 위에 작은 카카오 미니맵 — 매물 빨간 핀 + 카메라 시야각 부채꼴 */
function ensureListingMinimap(targetLat, targetLng) {
  const mini = document.getElementById("listingRoadviewMini");
  if (!mini || !(window.kakao && kakao.maps && typeof kakao.maps.Map === "function")) return null;
  clearListingMinimap();
  try {
    // 미니맵 컨테이너를 먼저 보이게 한 뒤 지도를 만든다(숨김 상태에서 만들면 크기가 0으로 잡힘)
    mini.style.display = "block";
    const map = new kakao.maps.Map(mini, { center: new kakao.maps.LatLng(Number(targetLat), Number(targetLng)), level: 3 });
    // 사용자가 미니맵을 드래그·확대/축소할 수 있게 setDraggable/setZoomable 제한은 두지 않는다.
    setTimeout(() => {
      try { map.relayout(); map.setCenter(new kakao.maps.LatLng(Number(targetLat), Number(targetLng))); } catch (e) {}
    }, 60);
    const pinEl = document.createElement("div");
    pinEl.className = "rv-mini-pin";
    const pin = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(Number(targetLat), Number(targetLng)),
      content: pinEl, xAnchor: 0.5, yAnchor: 0.95, zIndex: 4, clickable: false,
    });
    pin.setMap(map);
    const camEl = document.createElement("div");
    camEl.className = "rv-mini-cam";
    const cam = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(Number(targetLat), Number(targetLng)),
      content: camEl, xAnchor: 0.5, yAnchor: 0.5, zIndex: 5, clickable: false,
    });
    const coneEl = document.createElement("div");
    coneEl.className = "rv-mini-cone";
    coneEl.innerHTML = `<svg viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M36 36 L20 10 A30 30 0 0 1 52 10 Z" fill="rgba(37,99,235,.38)" stroke="#2563eb" stroke-width="2.5"/><circle cx="36" cy="36" r="5.5" fill="#2563eb" stroke="#ffffff" stroke-width="2"/></svg>`;
    const cone = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(Number(targetLat), Number(targetLng)),
      content: coneEl, xAnchor: 0.5, yAnchor: 0.5, zIndex: 6, clickable: false,
    });
    const lbl = document.createElement("div");
    lbl.className = "rv-mini-label";
    lbl.textContent = "매물 핀 · 시야각";
    mini.appendChild(lbl);
    STATE._miniMap = map;
    STATE._miniPin = { overlay: pin };
    STATE._miniCam = { overlay: cam, el: camEl };
    STATE._miniCone = { overlay: cone, el: coneEl };
    return map;
  } catch (e) {
    mini.style.display = "none";
    return null;
  }
}

function updateListingMinimap(rv) {
  try {
    if (!rv || !STATE._miniMap) return;
    const p = typeof rv.getPosition === "function" ? rv.getPosition() : null;
    if (!p) return;
    const vp = typeof rv.getViewpoint === "function" ? rv.getViewpoint() : null;
    const pan = (vp && vp.pan !== undefined && vp.pan !== null) ? Number(vp.pan) : 0;
    if (STATE._miniCam) { STATE._miniCam.overlay.setPosition(p); STATE._miniCam.overlay.setMap(STATE._miniMap); }
    if (STATE._miniCone) {
      STATE._miniCone.overlay.setPosition(p);
      STATE._miniCone.overlay.setMap(STATE._miniMap);
      if (STATE._miniCone.el) STATE._miniCone.el.style.transform = `rotate(${pan}deg)`;
    }
  } catch (e) {}
}

function relayoutManagerRoadview() {
  try { if (STATE._roadview && typeof STATE._roadview.relayout === "function") STATE._roadview.relayout(); } catch (e) {}
}

function renderRoadviewInto(box, msgEl, lat, lng, opts) {
  opts = opts || {};
  if (!box) return;
  if (!(window.kakao && kakao.maps && typeof kakao.maps.Roadview === "function" && typeof kakao.maps.RoadviewClient === "function")) {
    if (msgEl) msgEl.textContent = "카카오 지도를 불러온 뒤 로드뷰를 볼 수 있어요.";
    return;
  }
  try {
    const pos = new kakao.maps.LatLng(Number(lat), Number(lng));
    const client = new kakao.maps.RoadviewClient();
    box.innerHTML = "";
    const rv = new kakao.maps.Roadview(box);
    STATE._roadview = rv;
    const aimTarget = (opts.targetLat != null && opts.targetLng != null && isFinite(Number(opts.targetLat)) && isFinite(Number(opts.targetLng)))
      ? { lat: Number(opts.targetLat), lng: Number(opts.targetLng) } : null;
    let aimed = false;
    const aimAtTarget = () => {
      if (!aimTarget) return false;
      try {
        const p = (typeof rv.getPosition === "function") ? rv.getPosition() : null;
        if (!p) return false;
        const bearing = _mgrBearingDeg(p.getLat(), p.getLng(), aimTarget.lat, aimTarget.lng);
        rv.setViewpoint({ pan: bearing, tilt: 0, zoom: 0 });
        return true;
      } catch (e) { return false; }
    };
    if (!rv.__bibiBound && kakao.maps.event && kakao.maps.event.addListener) {
      rv.__bibiBound = true;
      kakao.maps.event.addListener(rv, "viewpoint_changed", () => {
        try {
          const vp = typeof rv.getViewpoint === "function" ? rv.getViewpoint() : null;
          if (vp && vp.pan !== undefined && vp.pan !== null) rotateManagerRoadviewCone(vp.pan);
        } catch (e) {}
        try {
          const p = typeof rv.getPosition === "function" ? rv.getPosition() : null;
          if (p && STATE._rvCone && STATE._rvCone.overlay) STATE._rvCone.overlay.setPosition(p);
        } catch (e) {}
        updateListingMinimap(rv);
        if (!aimed && aimTarget) aimed = aimAtTarget();
      });
      kakao.maps.event.addListener(rv, "position_changed", () => {
        try {
          const p = typeof rv.getPosition === "function" ? rv.getPosition() : null;
          if (p && STATE._rvCone && STATE._rvCone.overlay) STATE._rvCone.overlay.setPosition(p);
        } catch (e) {}
        updateListingMinimap(rv);
      });
      // 초기 위치·시야각도 미니맵에 바로 반영
      updateListingMinimap(rv);
    }
    client.getNearestPanoId(pos, 120, (panoId) => {
      if (!panoId) {
        box.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#cbd5e1;font-size:var(--fs-head);font-weight:700;">이 위치 주변 로드뷰가 없어요</div>`;
        if (msgEl) msgEl.textContent = "이 위치 주변 로드뷰가 없어요";
        return;
      }
      try { rv.setPanoId(panoId, pos); } catch (e) {}
      if (msgEl) msgEl.textContent = "";
      updateListingMinimap(rv);
      setTimeout(() => updateListingMinimap(rv), 120);
      if (aimTarget) {
        // setPanoId 직후엔 위치가 아직 없을 수 있어 첫 viewpoint_changed 에서 자동 회전, 안 오면 320ms 뒤 재시도
        setTimeout(() => { if (!aimed) aimed = aimAtTarget(); updateListingMinimap(rv); }, 320);
      }
    });
  } catch (e) {
    if (msgEl) msgEl.textContent = "이 위치 주변 로드뷰를 불러오지 못했어요.";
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
  // 등록창 로드뷰: 도로(로드뷰 위치) → 매물 좌표 방위각으로 처음부터 매물을 바라보게 자동 회전 + 미니맵(매물 핀·시야각 부채꼴)
  const mini = ensureListingMinimap(lat, lng);
  if (mini) { setTimeout(() => { try { mini.relayout(); } catch (e) {} }, 140); }
  if (msg) msg.textContent = "매물 정면 로드뷰를 불러오는 중…";
  setTimeout(() => renderRoadviewInto(box, msg, lat, lng, { targetLat: lat, targetLng: lng, minimap: true }), 80);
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
    /* [2026.12.31.6] .52 9번 — 면적 힌트 천 단위 쉼표 누락 수정 */
    const fmtAreaNum = (x) => Number(Number(x).toFixed(1)).toLocaleString("ko-KR", { maximumFractionDigits: 1 });
    he.textContent = isPy
      ? `${fmtAreaNum(v)}평 · 약 ${fmtAreaNum(v * 3.305785)}㎡`
      : `${Number(v).toLocaleString("ko-KR")}㎡ · 약 ${fmtAreaNum(v / 3.305785)}평`;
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
  /* ④ 동일 지번 복수 임대 층·호실 선택 / 수기 해당 층·호실 — 토지는 숨김, 나머지는 거래유형 규칙 유지 */
  const floorSelWrap = document.getElementById("floorSelectWrap");
  const floorInpWrap = document.getElementById("floorInputWrap");
  if (floorSelWrap) floorSelWrap.style.display = (!tp.isLand && !isSale && hasFloorRows) ? "flex" : "none";
  if (floorInpWrap) floorInpWrap.style.display = (!tp.isLand && !isSale && !hasFloorRows) ? "flex" : "none";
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
  const tags = `${dongTag} #${it.prop_type.replace(/[^가-힣a-zA-Z0-9]/g, "")} #${it.deal_type} #비비부동산 #매물분석`.trim();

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
      `"더 자세한 시세·주변 실거래 분석은 ${s.office_name || "비비 부동산"}(${s.office_phone || ""})으로 편하게 연락 주세요!"`,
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
      `\n📞 문의: ${s.office_name || "비비 부동산"} ${s.office_phone || ""}`,
      `등록번호: ${s.reg_no || "미입력"}`,
      `\n${tags}`,
    ].filter(Boolean).join("\n");
  }

  return [
    `[제목] ${it.title} (${priceStr})`,
    ``,
    `안녕하세요, ${s.office_name || "비비 부동산"}입니다.`,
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
  /* [2026.12.31.5] .51 — 11건: 상하분할·드래그높이·부번자동완성·층별용도추천·기계식 타워 매립·툴팁 통일·합계 ? 이동·분양 KPI·다가구/다세대 법정상한·호실 자동설계·30일 장기캐시 */
  /* [2026.12.31.6] .52 — 15건 통합 수정 + 공통 모듈 5개 분리(객체지향 · 단일 출처) */
  /* [2026.12.31.7] .53 — 7건 통합 수정 + 공통 모듈 확장(전체 버튼 잔류 · 조회 중 오버레이 · 층·호실 문구/면적 · 입주가능일 칩 · 주차 콤보 · 매도(임대인) 정보 · 3D 정석 배치) */
  /* [2026.12.31.8] .54 — 4건 UI 정리 + 비비맵 고유 디자인(층별 한 줄 스트립 · 3D 조감도 통일 · 오버레이 툴바 공통화 · 공시지가 추이 개편) */
  /* [2026.12.31.9] .55 — 3건 + 핫픽스(동→층→호실 3단 분리 · 주차대수 자동 채움 타이밍/키 폴백 · 매도인 구분 정비+거래완료 시 매수(임차인) 정보 · 정북일조권 clipPolyNorth 복구) */
  /* [2026.12.31.10] .56 — 신축·리모델링 기본 대출 자동 설정(공통 LoanDefaults 모듈) + 실무 가산금리 + ? 설명 */
  /* [2026.12.31.12] .58 — 8건+1건(주인 토지대출 70%) 모듈화 배포: 등기부 대출 평가 · 신축비 평당 단가 · 주차 ? 5줄 · 자동 저장 · 보관함 정비 · 상단 중복 제거 · 임시저장 문구 · 평 우선 표시 */
  /* [2026.12.31.13] .59 — 9건+확장(리모델링 준공 후 대환) 모듈화 배포: 공사기간 단계별 이자 · 준공 후 대환·월 순수익 · 지하1층 월세 왜곡 완치+가치 반영 · 상가주택 용적률 상한 해제 · 3D 단면도 명칭/기둥/배지 · 신축비 부제 한 줄 · 만만원 수정 · 리모델링 층별 정보 통일 */
  /* [2026.12.31.15] .61 — 2건: 층별 정보 · 3D 단면도 왼쪽 층 목록 독립 스크롤 복구 · 추천안·대안 비교 ≤900px 카드형 전환(갤럭시 폴드 펼침 포함) */
  /* [2026.12.31.17] .63 — 전국 주차장 설치 및 관리 조례 별표 반영(지역키 9개: 서울·부산·대구·인천·전남광주 29·46·대전·세종·제주) */
  /* [2026.12.31.19] .65 — 설정 불러오기 500 수정 · 조회 결과 캐시(SWR) 키를 필지(정규화 주소) 단위로 통일 · 공시지가 빈 응답을 '자료 없음'으로 쓰지 않게 */
  /* [2026.12.31.20] .66 — 다세대·다가구: 1층 필로티는 주택 층수에서 제외(주거 4층 + 필로티 1층 = 지상 5층) · 법정 주차가 필로티 용량을 넘으면 기계식 대신 세대 수를 줄여 필로티 유지(기계식 매립·1층 면적 차감 없음) */
  /* [2027.01.01.1] .67 — 법규 전수 대조 감사 불일치·누락 일괄 수정: 필로티 면적 제외 · 대지 안의 공지/일조권 조례 데이터 · 공동주택 일조 검증 · 주차 정밀화 · 건폐율·용적률 상한표 · 용도지역 폴백 · 리모델링 요건 · 세금·중개보수 문구 */
  /* [2027.01.01.3] .69 — 상단 조회 정적 데모 단축 경로 제거(사직동 98-8 17.7↔17.4) · 주인 신축·매각 표기 분리(매각 후 회수 현금 · 실제 순이익) · 신축 판정 배너 · 추천안 비교 1줄 요약 */
  /* [2027.01.01.4] .70 — 주인 수익·수익률을 땅값 반영 실제 기준으로 통일 · 신축/대안 비교 UI 정리 · 리모델링 세부 용도·주차(비고 제5호)·3D 건폐율·정렬 */
  /* [2027.01.01.12] .78 — 시세·단면도 문구 정리(상단 중복 삭제 · 전용/공급 표기) · 단면도 세대 수·컷어웨이 호실 번호(201호) · 메인 지도 사이드바 좌우 드래그 리사이즈 · 3D 조감도 전체 보기 회귀 수정 */
  /* [2027.01.01.13] .79 — 구조 정리 · 단일 계산 통일: 추천 층수 스캔 = 화면 층수 변경 경로 · 종합 대안 비교 판정/칼럼 정상화(처분vs보유 N년) · 분양 평당가 표본(토지 실거래 641만원/평 오류) 수정 · 전 조합 자동 대조 회귀 테스트 */
  /* [2027.01.01.17] .83 — `자동차`(자동차관련시설) → 공장·창고(A안) · 공장/창고 단독 배타 모드(공업·자연녹지·생산녹지·계획관리·생산관리만 노출 · 주차 350/400㎡ · 4층 이하 상한 · 상가·주거 대안 잠금) */
  { ver: "2027.01.02.1", date: "2027-01-02", title: ".88 — 공식 서식 대조(건축물대장·토지대장) · 유사거래 위치 비공개 해소·아파트 반경 원 · 리모델링 3D 실제 건물 외곽(전/후) · 동 선택 탭 정리 · 행위제한 카드 정리 · 양도세 산출 항목 정리", items: [
    "유사거래 아파트 목록의 `참고 · 인근 단지` 배지를 없앴습니다(전·월세·매매 통일 — 출처 안내에만 사용)",
    "유사거래 `위치 비공개` 해소: `사직동 590-3 · 사직2차삼정그린코아`처럼 지번·단지명이 다 있는 거래는 단지명 매칭 → 지번 좌표(사직동 내장표·캐시·지오코더)로 지도 번호 핀을 연결하고, 지번이 가려진(`9*`·`1**`) 거래에만 `위치 비공개`를 표시합니다",
    "아파트 유사거래 탭에서도 단지 내 상가 탭과 같은 반경 점선 원(500m)을 표시합니다",
    "건축물대장(별지 제1호·제3호서식) 공식 원본 대조: 건축물 현황 지1→1→2→3층(아래→위) 정렬 · 소유자 현황 4칸(성명(명칭)/주민(법인)등록번호 | 주소 | 소유권 지분 | 변동일/변동원인) · 토지대장 소유정보(2명 공유) 오연결 제거 · 2쪽 `(2쪽 중 제2쪽)` 표기와 중복 제목 삭제 · 1동 건물의 [본관] 탭 숨김 · 서식 밖 배지·워터마크·안내 박스 정리(하단 1줄만)",
    "토지대장(별지 제63호서식) 공식 원본과 대조했습니다(원본 파일은 work/official-forms/land/)",
    "리모델링 3D 조감도(전·후)가 대상 필지 건물의 실제 외곽(브이월드 WFS) 위에 그려지고, 수직증축 층은 그 외곽 위로 층만 올립니다(합정동 52 A동·B동 실제 위치·모양 · 외곽을 못 받은 필지만 기존 축소 도형)",
    "리모델링 `층별 정보 · 3D 단면도` 동 선택: `전체` 버튼 삭제 → [A동]·[B동]만(기본 주건축물 A동) · 상단에 `대지 전체: 연면적 ○평 · 건폐율 ○% · 용적률 ○%` 한 줄 고정 표시",
    "행위제한 탭 카드 정리: `시행 YYYY.MM.DD · 일부개정 · …` 메타 줄과 본문 날것 URL(`https://www.law.go.kr/…`) 줄 삭제 — 조례·법령 제목, `법제처 원문 ↗` 버튼, 조문/별표 칩만",
    "세금 계산 창 양도소득세 산출 항목: 아코디언 바로 아래 중복 요약 바 삭제 · 표 헤더 첫 칸의 중복 `산출 항목` 글자 제거 · 세금 계산 창(.deck-tax-card) 표 셀 글씨를 본문 크기(--fs-body 14px, 모바일 13px)로 통일",
  ] },
  { ver: "2027.01.01.21", date: "2027-01-01", title: ".87 — 유사거래 위치 핀 · 평형별 추정시세 표 좁은 폭 정리 · 건물 동별 연동 · 건축물대장/토지대장 실데이터 서식 · 리모델링 동별 3D·합계·공장 용도", items: [
    "유사거래에서 거리와 단지명(`반경 83m` 등)이 있는 거래가 `위치 비공개`로 뜨던 문제를 고쳤습니다. 같은 단지의 다른 거래나 단지 목록에 있는 대표 좌표로 위치를 채워 지도 번호 핀으로 보여 주고, 정말 위치가 없는 거래만 `위치 비공개`로 남깁니다.",
    "시세 탭 `평형별 추정시세` 표가 사이드바를 좁혀도 잘리지 않게 정리했습니다. 핵심 4열(평형·전용·추정시세·만원/평)은 줄바꿈 없이 보이고, 좁을 때 기간은 `10.09~26.10`처럼 줄이거나 자동으로 숨깁니다. 표 아래 이중으로 뜨던 `기간·표본 기준 ?` 안내는 삭제했습니다.",
    "건물 탭에서 위 `동별 현황`의 동 탭(전체 합계 / A동 / B동)을 고르면 아래 `층별현황 · 입점 업체`도 같은 동으로 함께 바뀝니다(중복 단면도 1개로 정리). 전체=A+B 5개 층 341.0평, A동=4개 층 302.5평, B동=1개 층 38.4평으로 일치합니다.",
    "건축물대장·토지대장 보기 팝업을 실제 법정 서식만으로 정리했습니다. 다동 건물은 서식 바로 위 동 선택 탭/드롭다운으로 동별 대장을 그대로 볼 수 있고, 건축HUB·토지이음·VWorld의 실제 값(건물ID·높이·지붕·용적률 산정용 연면적·주차 상세·승강기·허가/착공/사용승인일·내진·에너지절감률 등)을 채워 `미제공`을 없앴습니다(소유자 성명·등록번호·주소만 개인정보로 제외).",
    "사업성 분석 2단계 리모델링에서 동을 바꾸면 3D 단면도·합계 박스·층별 용도가 모두 그 동 기준으로 바뀝니다. 대장 용도가 `정비공장`·`창고`인 건물은 층별 용도 기본값이 `공장·정비공장`·`창고`로 잡힙니다(주차 기준 공장 350㎡/1대·창고 400㎡/1대)."
  ] },
  { ver: "2027.01.01.20", date: "2027-01-01", title: ".86 — 공장·창고 비교사례 반경 확장(1km·2km) · 배지 글자 크기 분리(--fs-badge) · 건축물대장 팝업 건축HUB 원본 직결", items: [
    "공장·창고 추정시세: 반경 500m 안에 진짜 공장·창고 비교사례가 2건 미만이면 500m → 1km → 2km로 단계적으로 넓혀 찾습니다(건축물대장 주용도가 공장·창고로 확인된 거래만). 쓴 반경을 `반경 1km 기준`처럼 화면에 솔직하게 표시하고, 2km까지 넓혀도 2건 미만이면 지금처럼 `산정 보류`로 막습니다. 아파트·빌라·오피스텔·상가·토지는 기존 반경 500m 그대로입니다.",
    "배지·태그·작은 보조 버튼(`매물분석`·`위치 비공개`·`매매/전세/월세` 칩·법령 근거 칩·유형 배지 등) 전용 글자 크기 `--fs-badge`(PC 11.5px · 모바일 11px)를 새로 만들어, 본문·제목보다 배지가 더 커 보이던 역전을 없앴습니다. 본문·제목·금액·표 글자 크기는 그대로입니다.",
    "`건축물대장 보기` 팝업이 국토교통부 건축HUB 원본을 직접 불러와 채웁니다 — 표제부 동 전체(합정동 52는 A동·B동 모두), 총괄표제부, 층별개요(동별 실제 용도·면적), 전유부(공동주택·구분소유), 건축 인허가 이력. 서버 장기 캐시로 다시 열면 즉시 뜨고, 원본 조회에 실패하면 기존 자료로 자동 폴백하며 팝업 하단에 출처(`국토교통부 건축HUB 원본` / `대체 자료`)를 표기합니다. 일반 필지 첫 조회 속도·흐름은 그대로입니다."
  ] },
  { ver: "2027.01.01.19", date: "2027-01-01", title: ".85 — 평형별 최근 실거래 · 유형 배지 앰버 원복 · 새로고침 위치 · 다국어 공유 · 토지이용계획 배너/용어 툴팁 · 전 화면 글자 크기 통일 · 세금 계산 팝업 정리", items: [
    "건물 탭 `최근 실거래`가 위에서 고른 평형과 다른 평형(예: 공급 58평형 선택 시 49평형 전용 40.4평)을 보여 주던 문제를 고쳤습니다. 이제 선택한 평형의 전용면적과 같은 최근 실거래만 보여 주고, 그 평형 거래가 없으면 `이 평형 최근 실거래 없음 (인근 평형 참고)`로 안내합니다.",
    "상단 부동산 유형 배지(`부동산 유형: 아파트` 등)를 원래의 노란(앰버) 계통으로 되돌렸습니다 — 배경 연한 앰버·테두리와 글씨 진한 앰버, 다크모드에서도 읽기 쉽습니다.",
    "`↻` 새로고침 버튼을 `🔍 조회` 버튼 바로 오른쪽으로 옮겨 느낌표(!) 유형 안내 버튼과 헷갈리지 않게 했습니다.",
    "매물분석(/map) 헤더에도 매물관리(/)와 같은 다국어(언어) 버튼을 추가했습니다. 같은 저장 키(bibi_lang_v1)를 써서 두 화면의 언어 설정이 서로 이어집니다.",
    "토지이용계획 `지역 · 지구 · 구역` — `(접합)`·`(저촉)`이 두 번 찍히던 표기를 한 번만 나오게 고치고, `(접합)`의 파란 강조를 없앴습니다(저촉만 경고색). 카드 상단에 1줄 판단 요약(저촉 주의 · 참고 규제 · 특이 제한 없음)을 띄우고, 칩에 마우스를 올리거나(모바일 탭) 쉬운 한국어 용어 설명을 보여 줍니다.",
    "전 화면 글자 크기를 공통 CSS 변수(--fs-body·--fs-sub·--fs-head·--fs-strong)로 통일했습니다(등기부등본 카드·세금 계산 팝업·매물관리·관리자 포함). 세금 계산 팝업의 `양도 당시 주택 수`·`조정대상지역 주택`·`1세대 1주택 거주 연수`가 한 줄로 정렬됩니다.",
    "세금 계산 팝업의 법령 근거를 긴 13개 줄글 대신 짧은 제목 칩으로 정리했습니다. 칩 하나를 누르면 법제처 국가법령정보센터의 대표 조문 원문이 새 탭으로 열립니다.",
    "`세후 실수령액` 박스 아래 중복으로 찍히던 `총 양도가액 · 총 납부예상세액 (국세 + 지방소득세)` 요약 줄을 삭제했습니다.",
    "3줄짜리 `등기부 자동 입력 안내`를 `등기부 PDF를 올리면 소유자·지분·취득일이 자동으로 채워집니다.` 한 줄로 줄였습니다."
  ] },
  { ver: "2027.01.01.18", date: "2027-01-01", title: ".84 — 공장·창고 오분류 제외 · 공장/창고 층별 용도 · 3D 주차칸 · 리모델링 가정치 헤더 · 법령 문구 통합(law_texts) · 통건물 다동 전체 표시 · 보기 버튼 파란 배경", items: [
    "공장·창고 매각가(핀테이트 INDUSTRIAL) 주변 실거래에서 건축물대장 주용도가 근린생활시설·상업·업무·주택 같은 비(非)공장·창고 필지를 자동으로 제외합니다. 합정동 52(자동차관련시설)에서 합정동 866-2(제1종근린생활시설)가 빠져 예상 매각가가 현실적인 값(약 37억 7,067만원)으로 정상화됩니다.",
    "사업성 분석 공장·창고 단독 모드의 층별 정보에 남아 있던 `상가 · 200㎡/1대` 드롭다운을 없앴습니다. 4안 공장은 `공장 · 350㎡/1대`, 5안 창고는 `창고 · 400㎡/1대`만 표시하고, 층별 예상 임대료·분양가는 공장·창고 실거래/표준 단가 기준과 100% 일치합니다.",
    "3D 조감도에서 옥외 자주식 주차칸이 대지 끝 모서리로 밀려 보이지 않던 문제를 고쳤습니다. 이제 건물 바로 옆 마당 안쪽 눈에 잘 띄는 자리에 주차칸 2대(공장 3대)가 선명하게 표시됩니다.",
    "`리모델링 가정치 설정` 헤더 오른쪽에 본문 글자(가치 상승률·월세 인상률·※ 참고 가정치)가 잘려 나오던 문제를 없앴습니다.",
    "법령 시행일·조문 번호를 모아 둔 공통 모듈 `modules/law_texts.js`(LawTexts)를 추가했습니다. 용도지역 층수 상한 · 공장/창고 · 주차 · 주택법 · 건축법 등 화면 툴팁과 배지가 한 곳에서 읽습니다.",
    "통건물(2동 이상)을 건물 탭의 동별 탭([전체 합계]·[A동]·[B동]), 사업성 상단 법정 기준 바(합산 건폐율·용적률), 철거비(모든 동 연면적 합계), 리모델링 층별 정보([전체]·[A동]·[B동]), 3D 조감도(모든 동 표시 · 선택한 동만 진한 파란색), 1단계 연식 ? 툴팁(동별 준공연차), 통합 리포트(다동 현황·합계 비율·철거비)까지 전부 표시합니다.",
    "`~~보기` 버튼(조례 원문 보기 · 법제처 원문 보기 · 건축물대장 보기 · 은행별 금리 보기 등)을 파란 배경 + 흰 글씨로 통일했습니다. 마우스 올리면 짙은 파랑으로 바뀌고, 팝업 닫기 ×·새로고침 ↻ 버튼은 그대로입니다."
  ] },
  { ver: "2027.01.01.17", date: "2027-01-01", title: ".83 — 자동차관련시설을 공장·창고로 분류 · 사업성 분석 공장/창고 단독 배타 모드", items: [
    "건축물대장 주용도에 `자동차`(자동차관련시설)가 있는 건물은 이제 `상업/업무`가 아니라 `공장/창고`로 분류합니다. 유형 배지 · 실거래(핀테이트 INDUSTRIAL · 콘마켓 indu)가 공장·창고 기준으로 바뀌고, 건물 탭에서 주변 직방 상가 임대 호가·권리금을 붙이지 않습니다 — 대신 `공장·창고 유형은 직방 임대 호가·권리금이 제공되지 않습니다` 안내를 보여 줍니다.",
    "사업성 분석 철거·신축 대안에 `공장` · `창고`를 추가했습니다. 토지이음 용도지역상 공장/창고가 가능한 땅(공업지역은 허용 · 자연녹지·생산녹지·계획관리·생산관리는 `조건부 가능 — 첨단·식품·지산 등 조례 허용 업종만 가능`)에서만 나오고, 주거·상업지역에서는 나오지 않습니다.",
    "공장/창고를 선택하면 상가·주거 대안(근생/상가주택/다세대/다가구/오피스텔/단독)은 비교·리포트에서 자동 해제되고 잠깁니다. 반대로 상가·주거 대안을 선택하면 공장/창고는 자동 해제됩니다. 공장/창고를 보고 있을 때는 추천안·대안 비교표 대신 사업비 · 층수 · 주차 · 실거래 기반 매각가/임대료 수익성만 담은 단독 카드를 보여 줍니다.",
    "공장/창고 주차는 주차장법 시행령 별표 1(시행 2026.08.28) 기준 공장 350㎡당 1대 · 창고시설 400㎡당 1대입니다(소수점 0.5 이상 올림 · 1대 미만 0대 · 조례 ±50% 강화·완화 가능). 층수는 .82의 용도지역 법정 층수 상한을 그대로 따릅니다(자연녹지 등 4층 이하 · 공업지역 제한 없음).",
    "공장·창고 건축비·매각가는 공장·창고 실거래(핀테이트 INDUSTRIAL · 콘마켓 indu) 표본이 있으면 반영하고, 표본이 없으면 한국부동산원 「2025년도 건물신축단가표」 공장 348.2만원/평 · 창고 284.6만원/평 기준 `참고 추정치`임을 정직하게 표시합니다. 임대료는 공개 임대 실거래·호가가 없어 실거래 기반 매각가 × 참고 환원율 4.5% 역산 `참고 추정치`로 계산합니다(직방 상가 호가 미적용). 3 통합 리포트에도 같은 단독 분석 표를 반영합니다.",
    "1단계 목적 카드의 노란 연식 알약(`준공 8년차 · 철거 실익 낮음`)을 없애고, 제목 옆의 다른 `?` 도움말 버튼과 같은 디자인의 `?` 버튼 + 툴팁으로 통일했습니다(PC 호버·핀 고정·텍스트 복사, 모바일 탭). `?` 를 눌러도 카드 선택(✓)은 토글되지 않습니다. 공장/창고 단독 카드의 조건부 안내도 같은 `?` 툴팁으로 옮겼습니다.",
    "리모델링·용도변경 2단계 상단 법정 기준 바의 적용 건폐율을 건축물대장 건축면적 ÷ 대지면적으로 바로잡았습니다 — 합정동 52는 종전 100.0%(500.0%)로 잘못 계산되어 가짜 `법정 상한 초과` 경고가 떴는데, 이제 14.3%(달성 71.5%)로 표시되고 경고가 사라집니다(건축면적 미확인 시 1층 바닥면적 기준). 용도지역 `?` 툴팁의 중복 문구(법정 층수 상한 접두어 · 필로티 안내 2번)도 정리했습니다."
  ] },
  { ver: "2027.01.01.16", date: "2027-01-01", title: ".82 — 용도지역별 법정 층수 상한(국토계획법 시행령 별표 2~22) 적용 · 15년 미만 신축급 건물 연식 안내", items: [
    "용도지역에 따른 법정 층수 상한을 적용했습니다 — 「국토의 계획 및 이용에 관한 법률 시행령」 별표 2~22(2027.01.01 시행 · 대통령령 제37050호) 원문 기준으로 제1종일반주거 · 보전·생산·자연녹지 · 보전·생산·계획관리지역은 4층 이하입니다(필로티 1층도 층수에 포함 · 법제처 25-0061). 추천 층수 · 최적 층수 자동 설계 · 층수 [−][＋] 상한 · 리모델링 수직증축 상한이 모두 같은 상한을 따릅니다.",
    "사업성 분석 상단 용도지역 기준 바에 `법정 층수 상한: 4층 이하 (국토계획법 시행령 별표 17)`처럼 근거를 표시하고, 3 통합 리포트에도 같은 표기를 반영했습니다. 별표 원문에 층수 제한이 없는 용도지역(제2종·제3종일반주거 · 준주거 · 상업 · 공업 · 전용주거 · 농림 · 자연환경보전)은 `법정 층수 상한 없음`으로 안내합니다.",
    "사용승인일 기준 15년 미만 신축급 통건물은 1단계 목적 카드에서 `철거·신축`을 기본 선택에서 풀었습니다(카드 안 `준공 8년차 · 철거 실익 낮음` 안내 배지 · 원하면 직접 선택 가능). `리모델링·용도변경`은 계속 선택되어 있고 `준공 8년차 · 주로 용도변경 검토` 배지(공동주택은 「주택법」 15년 미만 리모델링 제한)를 보여 줍니다. 15년 이상 건물과 나대지는 기존과 같습니다."
  ] },
  { ver: "2027.01.01.15", date: "2027-01-01", title: ".81 — 상가 호실별 월세 시세 정확 · 주변 상가 매매 실거래 폴백 · 종합 대안 비교 칼럼 통일 · 매도 정산 명칭 통일 · 전 화면 글자 크기 통일", items: [
    "단지 내 상가 `월세` 탭에서 호실마다 전용면적이 반영된 보증금·월세를 보여 줍니다. 그동안은 층 전체 면적으로 계산한 금액을 모든 호실에 똑같이 붙여, 101호(전용 9.6평)와 209호(전용 29.3평)가 같은 금액으로 보였습니다. 이제 같은 층 평당 시세 × 그 호실의 전용면적으로 계산하며, 단면도와 선택 호실 상세 카드가 같은 기준을 씁니다.",
    "상가 `매매` 탭에 이 필지 상가 실거래·직방 매매 호가가 없으면, 이미 받아 둔 주변 상가 매매 실거래(반경 500m · 국토부 상업·업무)로 계산하고 `주변 상가 매매 실거래 N건 참고`처럼 출처를 표시합니다.",
    "`종합 대안 비교`의 `리모델링(보유)` 보유 시 칸도 신축 1·2·3안과 같은 모양으로 통일했습니다 — 큰 숫자는 `보유 시 수익률 9.7%`(추가 투자 대비), 부제는 1줄 `월 순수익 615만원 → 671만원` · 2줄 `회수 123.6개월 · 가치 변화 -5천만`입니다.",
    "`매도 정산`의 처분 시 부제를 두 줄로 나눴습니다 — 1줄 `세후 실수령액 · 실수령률 82.7%`, 2줄 `양도세 약 2억 8천 · 참고 매도가 17억 4천`(중개보수 문구는 계속 표시하지 않고 계산에서만 차감).",
    "`그냥 매도`라는 이름을 `매도 정산`으로 통일했습니다(종합 대안 비교 행 이름·결론 문구·목적 카드·3 통합 리포트).",
    "전 화면(왼쪽 사이드바 · 사업성 분석 창 · 3 통합 리포트)의 글자 크기를 공통 CSS 변수로 통일했습니다 — 본문 14 · 강조 14.5 · 머리글 12.5 · 부제 12 · 결론 14px, 모바일·폴드(≤768px)는 한 단계 작게(13 · 13.5 · 12 · 11.5 · 13.5px). 지나치게 작던 9~11px 고정 글자도 없앴습니다."
  ] },
  { ver: "2027.01.01.14", date: "2027-01-01", title: ".80 — 대안 비교 경고 배너 정상화 · 매도·리모델링 칼럼 정리 · 리모델링 지하1층 실호가 연동 · 리모델링 1등 판정 · 글자 한 단계 축소", items: [
    "`추천안 · 대안 비교` 경고 배너를 바로잡았습니다. 처분 손익과 보유 순수익률을 함께 보고 둘 다 손실일 때만 경고를 띄우며, 처분은 −여도 보유 수익률이 +인 안이 있으면 `처분보다 신축 후 보유(임대)가 유리합니다`로 안내합니다. 매수인 나대지에는 `리모델링` 문구를 쓰지 않습니다.",
    "`종합 대안 비교`의 `그냥 매도` 행은 `처분 시` 한 칸에 세후 실수령액(부제: 세후 실수령액 · 실수령률 · 양도세 약 · 참고 매도가)만, `보유 시`는 `—`로 표시합니다.",
    "`리모델링(보유)` 행은 `처분 시`를 `—`로 두고 `보유 시`에 월 순수익 변화(615만원 → 671만원)와 부제로 수익률 · 회수기간 · 가치 변화를 보여 줍니다.",
    "리모델링 후 `지하1층` 월세·보증금이 직방 지하 실호가 대신 0.35 계수로 재분배돼 오히려 하락하던 버그를 고쳤습니다. 이제 1~3층과 같은 공통배율로 지하 실호가를 반영하고, 지하 표본이 없는 필지에서만 0.35 폴백을 씁니다.",
    "리모델링 가치 변화가 −여도 보유 수익(월 순수익 · 월세 증가 수익률)이 +면 `종합 대안 비교` 후보로 남아, 사직동 98-8(주인)에서 월 순수익 615→671만원 · 수익률 9.7%인 리모델링이 1등으로 선정됩니다.",
    "`종합 대안 비교`와 `3 통합 리포트`의 글자를 한 단계 줄였습니다(본문 16→14px · 강조 17→14.5px · 부제 13→12px · 머리글 13.5→12.5px · 결론 16→14px)."
  ] },
  { ver: "2027.01.01.13", date: "2027-01-01", title: ".79 — 추천 층수 단일 계산 · 종합 대안 비교 판정 정상화 · 분양가 표본 검증 · 전 조합 자동 대조", items: [
    "추천 층수 자동 설계가 실제 화면에서 [ − ] [ ＋ ] 로 층수를 바꿨을 때와 완전히 같은 계산 경로·입력을 쓰도록 하나로 묶었습니다. 이제 처음 열었을 때의 기본 층수는 2층~최대층 실계산 곡선에서 가장 수익률이 높은 층과 항상 같습니다(용이동 662-8 · 사직동 98-8 × 상가주택·다가구·다세대 × 주인·매수인 전 조합 자동 검증).",
    "`종합 대안 비교`에서 처분 손익이 −여도 보유 순수익률이 +면 `수익 나는 안이 없어요`가 뜨던 오류를 고쳤습니다. 다세대의 처분 시 칸은 `분양 손익`(부제: 분양 마진 · 세대 수 · 세대당 분양가), 보유 시 칸은 모든 유형 공통 `보유 시 순수익률`(부제: 보증금 / 연 월세 · 월 순수익)으로 표시합니다.",
    "처분과 보유를 자동으로 판정합니다 — 한쪽만 +면 +인 쪽, 둘 다 +면 회수기간(처분 순이익 ÷ 연 순임대수익) 5년 이내 보유 · 10년 이상 처분 · 5~10년은 보유 기간에 따라 선택. 같은 판정·칼럼을 `3 통합 리포트`에도 1:1 반영했습니다.",
    "다세대 예상 세대수 / 평당 분양가의 근거를 바로잡았습니다. 그동안은 주변 토지 실거래 평당가(용이동 641만원/평)를 분양 평당가로 쓰고 있었습니다 → 연립·다세대 전용면적 실거래 표본(용이동 13건 · 중앙값 1,082만원/평 · 연식 2017~2025년식)으로 계산하고, 화면 근거 줄에 `표본 N건 · 연식 범위 · 중앙값`을 표시합니다.",
    "`그냥 매도` 행은 중개보수 문구를 빼고 실수령액 · 양도세 · 참고 매도가 3가지만 보여 줍니다(계산에서 중개보수 차감은 그대로 유지).",
    "`종합 대안 비교`와 리포트 표의 금액은 1억 이상 `14억 4천`·`5천만`처럼 천만원 단위로 짧게, 1천만원 미만은 그대로(157만원) 표시하며, 이 영역의 글자를 전체적으로 한 단계 키웠습니다.",
  ] },
  { ver: "2027.01.01.12", date: "2027-01-01", title: ".78 — 전용·공급 표기 · 단면도 세대 수·호실 번호 · 메인 지도 좌우 리사이즈 · 3D 조감도 전체 보기 회귀 수정", items: [
    "`층별 정보 · 3D 단면도` 상단 한 줄 요약에서 바로 위 `🅿 법정 배지`와 중복되는 `· 주차 기준 자동 조정(필로티 N대 + 옥외 M대 이하)` 문구를 지워 한 줄로 정리했습니다.",
    "`전용 11.6평 · 전용률 82%`처럼 헷갈리던 표기를 실무 기준(몇 평 = 공급면적)으로 바꿔 `세대당 전용 11.6평 · 공급 약 14.2평`으로 보여 줍니다. 전용률 82%는 요약 옆 ? 툴팁과 리포트 산출 근거에만 남깁니다.",
    "다세대·다가구 단면도의 주거 층(주택) 마다 실제 세대 수(`주택 · 3세대`)와 세대당 전용·공급을 표시하고, 1층 필로티(주차)는 제외했습니다. 3D 컷어웨이 호실 칸 위에는 `201호 · 202호 · 203호`(5층 → 501호…) 호실 번호 라벨을 띄웁니다.",
    "메인 지도 화면에서 왼쪽 필지 정보 패널과 오른쪽 지도 사이 경계선을 드래그해 폭을 조절합니다(최소 320px ~ 최대 min(680px, 화면 폭 55%) · 드래그 중/후 지도 relayout · 리사이즈 종료 시 localStorage 저장 · 더블클릭하면 기본 390px 복귀). 모바일/폴드 세로 쌓임 레이아웃에서는 동작하지 않습니다.",
    "`3D 조감도 → 전체 보기` 회귀 수정 — 아코디언 본문(.deck-acc-body)이 남는 높이를 채우지 못해 캔버스 높이가 0이 되고 우상단 `원래대로` 버튼도 잘리던 문제를 고쳤습니다. 이제 전체 화면에서 조감도와 `✕ 닫기(원래대로)` 버튼이 모두 보이고 버튼 클릭·ESC로 정상 복귀합니다."
  ] },
  /* [2027.01.01.11] .77 — 1층 컷어웨이 · 항공 3D 주차칸·기둥·대지 경계선 4건 수정(ParkingSiteLayout 단일 출처) */
  { ver: "2027.01.01.11", date: "2027-01-01", title: ".77 — 1층 컷어웨이·항공 3D 주차칸·기둥·대지 경계선 4건 수정", items: [
    "옥외 주차칸은 대지 경계(대지 폴리곤) 안쪽이면서 건물 발자국 바깥에만, 필로티 주차칸은 1층 발자국 안쪽이면서 코어(계단·EL)·기둥 바깥에만 놓이도록 실제 배치를 기하 판정으로 검증해 그립니다. 항공 3D 와 1층 컷어웨이가 같은 좌표(ParkingSiteLayout 단일 출처)를 씁니다.",
    "1층 컷어웨이에도 항공 3D 와 같은 대지 경계선(lotPoly — 연한 바닥면 + 실선·점선 테두리)을 함께 그려 건물 바닥·필로티 주차칸·옥외 마당 주차칸의 실제 배치가 한눈에 보입니다.",
    "1층 컷어웨이의 큰 파란 `P 필로티 N대 + 옥외 M대` 라벨이 주차칸을 가리던 문제를 고쳐, 상단 칩과 하단 안내 줄로 옮겼습니다(주차칸 선과 기둥이 모두 보입니다).",
    "필로티 외곽 모서리 기둥과 경간(6m 이하) 지지 기둥을 빠짐없이 세우고(코어가 차지한 모서리는 코어 벽체가 지지), 주차칸이 기둥을 피해 배치되어 기둥이 주차칸·차로를 막지 않습니다."
  ] },
  /* [2027.01.01.10] .76 — 단지 내 상가 시세 섹션을 아파트 동과 같은 매매 · 전세 · 월세 3탭으로 통일(표본 없으면 정직하게 표본 없음) */
  { ver: "2027.01.01.10", date: "2027-01-01", title: ".76 — 단지 내 상가 매매·전세·월세 3탭 통일", items: [
    "단지 내 상가 탭 아래 시세 섹션을 아파트 동과 같은 `매매` · `전세` · `월세` 3탭으로 통일했습니다. 기본은 지금처럼 `월세`(보증금·월세·권리금)이며, 층 → 호실 선택과 호실별 시세 단면도(.rl-est)는 그대로입니다.",
    "`매매` 탭은 이 필지(단지) 상가 매매 실거래가 있으면 그 평당 매매가로 호실 참고가를 보여 주고, 없으면 직방 상가 매매 호가를 씁니다. 둘 다 없으면 숫자를 만들지 않고 `국토부 상가 매매 실거래 표본 없음`으로 안내합니다.",
    "`전세` 탭은 직방 상가 전세 호가가 있으면 보여 주고, 없으면 `전세 표본 없음 — 보통 상가는 보증금 · 월세 · 권리금으로 거래됩니다`로 안내합니다.",
    "아파트 동 `적정 매매 · 전세 · 월세 시세`와 탭 마크업·상태 로직을 공통 헬퍼(rentModeTabsHtml · rentModeTabState)로 함께 씁니다."
  ] },
  /* [2027.01.01.9] .75 — 1층 필로티 + 옥외 자주식 혼합 주차(다세대·다가구·상가주택 공통) · 주차 한도 안에서 남는 전용 면적을 채우는 자동 맞춤 평형 · 3 통합 리포트 1:1 동기화 */
  { ver: "2027.01.01.9", date: "2027-01-01", title: ".75 — 1층 필로티+옥외 혼합 주차 · 자동 맞춤 평형 · 3 통합 리포트 1:1 동기화", items: [
    "1층 필로티와 잔여 마당 옥외 자주식을 함께 쓰는 혼합 주차를 추가했습니다(다세대·다가구·상가주택 공통). 필로티 실배치 용량과 건물 밖 잔여 마당의 옥외 실배치 용량을 각각 실제 기하로 세어 겹치는 면적 없이 합산하고, 옥외·필로티 각각 단독으로는 모자랄 때만 혼합을 택합니다.",
    "주차 배지·3D 칩·사업비 표·리포트는 `법정 6대 · 필로티 4대 + 옥외 2대` 형식으로 함께 표시합니다. 3D 조감도와 층별 컷어웨이에도 1층 필로티 주차칸과 마당 옥외 주차칸을 함께 그립니다. 잔여 마당이 없어 옥외 0대인 필지는 필로티만 표시합니다.",
    "`자동 맞춤 평형`을 추가했습니다 — 주차 한도로 세대 수가 정해지면 남는 전용 면적을 세대당 전용 면적으로 자동 확장해 버려지는 면적을 줄입니다(다세대·다가구 공통, 주차 한도 안에서만 확장). 평형을 직접 고르면 그 선택을 그대로 두고 남는 전용 면적을 1줄로 안내합니다.",
    "3 통합 리포트에 세대 구성 · 자동 맞춤 평형 · 잔여 면적 안내 · 혼합 주차를 2단계 화면과 똑같이 반영했습니다."
  ] },
  /* [2027.01.01.8] .74 — 최적 층수 자동 설계 · 종합 대안 비교 개편(규모·처분 시·보유 시·백만원 단위·색상·정직한 1줄 결론) · 3 통합 리포트 1:1 동기화 · 사업성 분석 창 크기(1단계 원래 크기→2단계 자동 최대화) · 양도세 창 등기부 아코디언·sticky 합계 열 불투명 배경·산출 근거 박스 묶음·PC 넓은 초기 폭 */
  { ver: "2027.01.01.8", date: "2027-01-01", title: ".74 — 최적 층수 자동 설계 · 종합 대안 비교 개편 · 3 통합 리포트 1:1 동기화 · 양도세 팝업 정리 2", items: [
    "철거·신축 기본 설계가 무조건 용적률 최대 층수로 올라가던 것을, 법정 가능한 층수 범위(2층 ~ 법정/필로티 가능 최대층)를 빠르게 스캔해 가장 수익률이 높은 층수(임대형 = 실제 보유 순수익률 · 분양형 = 분양 마진)를 초기 추천으로 보여 줍니다. 층수는 언제든 − / ＋ 로 바꿀 수 있습니다.",
    "종합 대안 비교 표를 '대안 · 규모 · 추가 투입·투입 현금 · 처분 시 · 보유 시' 5칸으로 정리하고 금액을 백만원 단위로 반올림했습니다(월 순수익처럼 천만원 미만은 만원 그대로). 보유 시 지표도 수익은 파랑 · 손실은 빨강으로 색을 입혔습니다.",
    "그냥 매도는 처분 시에 세후 실수령 현금을, 보유 시에 '양도세 약 … · 중개보수 약 … · 실수령률 …%'를 보여 주고, 상단 1줄 결론은 쉬운 말로 정직하게 바꿨습니다 — 유리한 안이 있으면 그 안을, 모두 적자이고 양도세 부담이 크면 '그대로 보유', 부담이 적으면 '그냥 매도', 매수인은 수익 나는 안이 없으면 매수 보류를 권합니다.",
    "3 통합 리포트(PPT·PDF)를 2단계 화면과 1:1로 맞췄습니다 — 종합 대안 비교 표·정직한 1줄 결론·규모/처분 시/보유 시 머리글·백만원 단위·색상 규칙·신축 1·2·3 → 리모델링 → 매도 순서·조건부 승인 항목 정리·층별 합계 표기(지상/지하 분리).",
    "사업성 분석 창은 1단계(대상자·목적)에서는 원래 크기로 열고, 분석 시작으로 2단계(목적별 분석)·3단계(통합 리포트)에 들어가면 자동으로 최대화됩니다(직접 줄이면 다시 강제하지 않음).",
    "양도세 상세 계산 창에 '등기부 정보 · 첨부' 접힘 아코디언을 추가하고, sticky 합계 열이 모든 행에서 불투명 배경으로 뒤쪽 글자를 가리게 고쳤습니다. 산출 근거는 공통 1박스 + 소유자별 1박스로 묶고 항목별 줄바꿈으로 정리했으며, PC에서는 처음부터 소유자 열이 한눈에 보이도록 창을 넓게 엽니다."
  ] },
  /* [2027.01.01.7] .73 — 양도세 팝업 정리(산출 근거 접기·섹션 아코디언·합계 열 고정) · 매도가 변경 시 자동 취득가액 재산출 · 동별/상가 호실 시세 중복 제거 · 상가동별 탭 · 상가 UI 통일 · 자동 산정 근거 버튼 삭제 · 소규모 대지 기계식 주차 차단 */
  { ver: "2027.01.01.7", date: "2027-01-01", title: ".73 — 양도세 팝업 정리 · 매도가 변경 시 환산취득가액 자동 재산출 · 동별/상가 호실 시세 중복 제거 · 상가동별 탭 · 소규모 대지 기계식 주차 차단", items: [
    "양도세 상세 계산 창의 초록 산출 근거 9개를 '▸ 산출 근거 N건 보기' 접힘 아코디언(기본 닫힘)으로 넣고, 산출 항목 표 바로 위에는 한 줄 요약(토지·건물 비율 | 총 납부예상세액)만 남겼습니다. 합계 열은 오른쪽에 고정해 가로로 밀려도 잘리지 않습니다.",
    "양도세 상세 계산 창의 주요 섹션(소유자 목록 · 산출 근거 · 산출 항목)마다 펼치기/접기 아코디언을 붙였습니다 — 기본 상태: 소유자 목록 열림 · 산출 근거 닫힘 · 산출 항목 열림.",
    "매도가를 수동으로 바꿔도(예: 17.4억 → 27억) 자동 계산된 환산취득가액·공시지가 추정·필요경비가 첫 소유자 칸에 '직접 입력'으로 굳지 않아, 매도가 기준으로 즉시 다시 산출됩니다. 같은 사람의 토지분·건물분 합산과세는 기본공제·과세표준·산출세액을 안분 표기하고 합산 결과를 근거에 명시해 열마다 숫자가 맞습니다.",
    "건물 탭 '동별 현황 · 층별 단면도'에서는 호실 구조·공급/전용 면적만 표시하고, 매매·전세·월세 추정시세는 아래 '적정 매매·전세·월세 시세'가 전담합니다(중복 표시 제거).",
    "단지 내 상가는 건축물대장 동별(근생-1동 · 근생-2동 …) 선택 탭으로 분리해 각 동의 단면도·호실 시세만 표시합니다.",
    "상가 호실 시세 화면을 아파트 동과 같은 UI(층 → 호실 선택 · 호실별 단면도 · 보증금/월세/권리금)로 통일하고, 상가 단면도 층 순서를 정방향(1층 아래 · 2층 위)으로 고쳤습니다. '월 87만 / 원' · '12.1 / 평'처럼 글자 중간에서 줄바꿈되던 문제를 nowrap로 고쳤습니다.",
    "철거·신축 '사업비 · 자금 구조 · 수익' 패널의 [ⓘ 자동 산정 근거 보기] 버튼과 옆 ? 아이콘을 삭제했습니다(리모델링 .70과 동일).",
    "소규모 대지 기계식 주차 차단 — 층 바닥면적 150㎡ 미만(또는 대지 130㎡ 미만)이면 기계식 주차타워 매립을 막고 필로티 가능 층수·면적 안에서 설계를 유지하며 '⚠ 소규모 대지 기계식 불가' 경고를 표시합니다.",
    "3D 조감도 우측 하단 빨간 N 방위표를 안쪽·위로 올려 '드래그 회전 · 휠/핀치 줌 · 두 손가락 회전' 안내 문구와 겹치지 않게 했습니다."
  ] },
  /* [2027.01.01.6] .72 — 17건+추가 7건: 원룸 세대수 역전 해소 · 분양/월세/대환 단일 기준 · 법정 상한 반올림 클램프 · 리모델링 가정치 설정 · 3D 전체화면 수정 · 공시지가 추이 복원 · 팝업 공통 최대화/크기조절 · 보기 버튼 통일 · 매도 정산 주택 세법 입력 정리 */
  { ver: "2027.01.01.6", date: "2027-01-01", title: ".72 — 원룸 세대수 역전 해소 · 분양가·월세·대환 단일 기준 · 법정 상한 반올림 클램프 · 리모델링 가정치 · 3D 전체화면 · 공시지가 추이 복원 · 공통 팝업창(최대화·크기조절) · 보기 버튼 통일", items: [
    "다세대·다가구 필로티 5층이 주차 한도로 세대수를 깎으면(parkCapApplied) 4층 옥외 자주식 후보를 함께 계산해 세대수가 더 많은 옥외 자주식 안을 자동 채택합니다 — 원룸·투룸 세대수 역전 해소(사직동 98-8 1.5룸 A안 유지).",
    "분양형(다세대·오피스텔)의 분양가·월세·준공 후 대환 한도를 세대수·세대당 공급면적 단일 기준으로 계산하고, 대환 한도 초과 자기자금 상환분을 보유 순수익률·투입 현금에 반영했습니다. 분양형의 임대 시 영역은 '(참고) 미분양·임대 전환 시'로 낮춰 접어 두었습니다.",
    "자동 설계의 건폐율·용적률을 법정 상한 이하로 버림(floor1) 클램프해 200.1%처럼 법정 상한을 넘던 표시·경고를 없앴습니다.",
    "리모델링 '전' 보증금·월세를 건물 탭 직방 층별 실호가 합계와 하나의 출처로 연결했습니다.",
    "리모델링 예상 가치 상승 모순을 없애고(같은 기준 금액·증가분만 표시) 툴팁의 '만만원' 단위 오타를 고치고 3~4줄로 압축했습니다.",
    "전 탭 자동 교차 검증 스크립트로 자동 설계 자기 상한·건물↔리모델링 일치·세대수 일관성·가치 상승 차액·콘솔 오류를 검사합니다.",
    "리모델링 '가치 상승률'(기본 12%)·'월세 인상률'(기본 15%) 가정치 입력 박스를 대출·금리 설정 위에 추가했습니다.",
    "3D 전체화면 하단 컨트롤 바 잘림 수정 · 전체화면 닫기 버튼을 새로고침과 같은 색으로 통일 · 합계 바에 대지면적·건폐율·용적률 라이브 표시 · 세대 타입 줄 왼쪽 고정 · 사업성 분석 창 기본 최대화 · '가능한 목적 안내' 삭제.",
    "신축 안 카드를 '1안 상가/상가주택' 한 줄로 단순화하고 파란 ✓는 현재 선택된 카드 한 곳에만 표시합니다.",
    "공시지가 추이 그래프를 영역+꺾은선 스타일로 복원하고 툴팁을 차트 위쪽 여백에 띄워 점을 가리지 않게 했습니다.",
    "공통 보기 버튼 클래스(.vb-btn)로 토지대장·건축물대장·정부24·세움터·행위제한·실거래·원본 PDF 버튼을 통일했습니다.",
    "토지대장·양도세 상세 계산을 포함한 모든 팝업·모달 창에 공통 최대화/원래 크기·모서리/가장자리 크기 조절·헤더 이동을 묶은 BibiWindow를 적용했습니다."
  ] },
  /* [2027.01.01.5] .71 — 전국 시·도 주택 중개보수 조례 · 2027 시행 세법 · 등기부 파서 정밀화 · 취득가액 자동추정 · 종합 대안 비교 · KPI/표 정리 */
  { ver: "2027.01.01.5", date: "2027-01-01", title: ".71 — 시·도 중개보수 조례 · 2027년 세법 · 등기부 공유지분 파서 · 취득가액 자동 추정 · 하단 종합 대안 비교", items: [
    "전국 시·도 주택 중개보수 조례를 법제처 현행 시행본으로 확인해 반영했습니다 — 필지의 시·도(PNU 앞 두 자리)에 맞는 조례 상한요율을 쓰고, 중개대상물 소재지와 중개사무소 소재지가 다르면 중개사무소 소재지 시·도 조례를 적용합니다(「공인중개사법 시행규칙」 제20조①·③). 매도 정산 중개보수 ? 툴팁에 근거 조례명과 시행일을 보여 줍니다. 조례가 없는 지역은 시행규칙 별표 1을 기본으로 씁니다",
    "2027-01-01 시행 「소득세법」·「종합부동산세법」·「조세특례제한법」을 세금 계산 팝업에 반영했습니다 — 조정대상지역 다주택 중과 한시 완화(2027년 양도 2주택 +5%p·3주택 이상 +10%p / 2028년 +10%p·+15%p / 2029년 원복, 중과 대상은 장기보유특별공제 배제), 1세대 1주택 장기거주(거주 10년↑·양도가액 30억 이하) 기본공제 연 2,500만원, 2년 미만 단기세율과 중과세율 중 큰 세액을 적용합니다. 매도 정산 입력칸에 '양도 당시 주택 수 · 조정대상지역 · 1세대 1주택 거주연수'를 추가했습니다",
    "등기부 PDF 파서를 정밀화했습니다 — 갑구 소유자·공유자 전원의 잔여 지분을 '~ 중 일부(분의 ~) 이전' 차감까지 추적해 '(예) 200/866 · 23.09%'처럼 표시하고, 지분 합계가 100%(±0.1%)가 아니면 빨간 경고 배너를 띄웁니다(단독소유로 조용히 바뀌지 않음). 을구 말소(예: 전세권설정 말소)된 권리는 유효 권리에서 빼고, 열람일시도 하단 문자열에서 정확히 읽습니다",
    "양도세 계산에서 같은 사람(이름 + 주민번호 앞자리)이 토지·건물 양쪽 등기부에 있으면 한 과세연도 합산과세합니다 — 양도소득금액을 합산해 기본공제 250만원은 한 번만, 누진세율도 합산 과표에 한 번만 적용합니다",
    "취득가액을 입력하지 않았거나 0원이면 조용히 0원으로 과세하지 않고 공시지가 이력으로 자동 추정합니다 — 증여·상속은 등기원인일 공시지가 × 지분 면적('참고: 증여·상속일 공시지가 추정 (신고 평가액 있으면 직접 수정)'), 매매·보존·기타는 환산취득가액(양도가액 × 취득 당시 기준시가 ÷ 양도 당시 기준시가, 1990년 이전 취득은 1990-01-01 의제취득일 기준)입니다. 어떤 방식을 썼는지(직접 입력·공시지가 추정·환산취득가액·미확인) 계산표와 요약 문장에 표시하며, 직접 입력한 취득가액이 항상 최우선입니다",
    "어느 목적 탭을 보고 있든 화면 하단에 '종합 대안 비교'가 공통으로 보입니다 — 그냥 매도(세후 실수령 현금) · 리모델링(보유) · 철거·신축 1·2·3안(투입 현금 · 매각/분양 시 실제 순이익 · 임대 시 월 순수익/실제 순수익률)을 같은 기준으로 나란히 비교하고, PC는 표·모바일은 카드로 보이며 행을 누르면 해당 탭·안으로 바로 이동합니다",
    "신축 KPI 4번째 카드를 '보유 시 순수익률(세전)'으로 바꿨습니다(큰 숫자 + '예상 보증금 … / 월세 …원' 부제, 음수 빨간색·양수 파란색). '추천안 · 대안 비교' 마지막 칼럼도 임대형은 '보유 시 순수익률', 분양형은 '분양 마진'을 큰 숫자로, 그 아래에 세대·보증금·월세를 작은 글씨로 보여 줍니다",
    "신축·리모델링 '임대 시' 영역의 임대료·대출이자·순수익을 '연 (월)' 병기로 통일했습니다 — 예: 완공 후 임대료 1억 44만원 (월 837만원) · 준공 후 대출이자 1억 392만원 (월 866만원) · 순수익 -348만원 (월 -29만원) — 바로 아래 '보유 시 순수익률(세전)' · 회수기간이 이어집니다",
    "리모델링 3D에서 건물이 땅 한가운데 떠 보이던 것을 도로변(남쪽) 기준으로 줄여, 남는 공터가 뒤쪽(북쪽)에 보이게 고쳤습니다",
    "리모델링 '대출 · 금리 설정' 헤더 오른쪽에 본문 글자가 잘려 나오던 버그를 없애고 오른쪽 요약을 빈 칸으로 정리했습니다",
  ] },
  { ver: "2027.01.01.4", date: "2027-01-01", title: ".70 — 주인 수익·수익률을 땅값까지 반영한 실제 기준으로 통일 · 리모델링 세부 용도·증축 주차·3D 건폐율 · 화면 정리", items: [
    "주인(기존 소유) 신축 화면의 수익 숫자를 땅값까지 반영한 실제 기준으로 모두 바꿨습니다 — 큰 숫자는 '매각 시 실제 순이익'(분양형은 '분양 시 실제 순이익')이고, 그 아래 '회수 현금(땅값 차감 전)'을 함께 보여 줍니다. 매각·분양 마진은 실제 순이익 ÷ (땅값 + 총사업비), ROE는 실제 순이익 ÷ (땅값 + 자기자본)으로 계산합니다. 땅값을 0원으로 치던 옛 '분양 마진 12.9%'와 '수익률 5.7%/3.8%'는 없앴습니다",
    "임대 수익률은 '임대 실제 순수익률(세전)' 하나로 통일했습니다 — (연 임대료 − 준공 후 연 대출이자) ÷ (땅값 + 실제 투입 현금 − 보증금)이며 세금·공실·관리비 전 기준입니다. 매수인은 (연 임대료 − 연 대출이자) ÷ (총사업비 − 대출원금 − 보증금)으로 계산합니다. 회수기간도 실제 투입 현금 기준으로 바꿨습니다",
    "신축 화면에서 KPI 위 판정 배너, KPI 아래 파란 '참고 비교' 줄, '추천안 · 대안 비교' 맨 위 빨간 요약 줄을 없앴습니다 — 노란 줄(현재 조건에선 신축보다 지금 매도·보유 검토가 유리합니다)만 남깁니다",
    "추천안 · 대안 비교 표와 폰 카드에서 주인 기준 칸은 '회수 현금' 대신 '매각 시 실제 순이익'(분양형은 '분양 시 실제 순이익')을 큰 숫자로 보여 주고, 작은 글씨로 '회수 현금 … · 땅값 차감'을 붙였습니다. 매수인은 기존 개발이익 그대로입니다",
    "추천안 · 대안 비교 표와 폰 카드의 규모 칸에 '층당 2세대 × 4개층 = 총 8세대'처럼 세대 구성을 함께 표시합니다(다세대·다가구 등 세대 정보가 있는 주택형)",
    "리모델링 층별 용도 드롭다운을 세부 용도(소매점 · 일반음식점 · 휴게음식점 · 사무소 · 학원 · 의원 · 판매 · 숙박 · 운동시설 · 기타 근생)만 보이게 바꿨습니다 — 1종근생·2종근생이나 고정 '㎡/1대' 표기는 없앴고, 그 필지 용도지역에서 가능한 용도만 나옵니다. 기본값은 건축물대장 실제 용도(예: 사직동 98-8 → 지하1층 소매점, 1층 일반음식점, 2·3층 사무소)로 자동으로 채워집니다",
    "층마다 법정 분류와 주차 기준을 실시간 배지로 보여 줍니다 — 건물 안 같은 용도 바닥면적을 합해 「건축법 시행령」 별표 1(시행 2027-01-01)로 1종근생·2종근생·일반업무시설 등을 판정하고(예: 사무소 30㎡ 미만 1종근생, 30~500㎡ 미만 2종근생, 500㎡ 이상 일반업무시설), 지역 주차장 조례로 134㎡/1대·100㎡/1대 같은 기준면적을 함께 표시합니다",
    "리모델링 증축 주차를 「주차장법 시행령」 별표 1 비고 제5호대로 계산합니다 — 상가·근생은 증축으로 면적이 늘어난 부분에만 설치기준을 적용해(사직동 98-8: 증축 0개층 0대, +1층 134.1㎡ 1대) 부풀려 잡던 추가 주차(3대·4대)를 바로잡았습니다. 주택·오피스텔은 증축 후 전체 − 증축 전 차액으로 계산합니다",
    "리모델링 3D에서 대상 건물만 건축물대장 건축면적 비율(예: 134.1㎡ ÷ 226.5㎡ = 59.2%)에 맞게 줄여 그려, 남는 공터 40.8%가 보이게 했습니다 — 주변 건물은 VWorld 실데이터 그대로입니다",
    "리모델링 '층별 정보 · 3D 단면도'에서 3층·4층의 바닥·전용·층고 줄만 오른쪽으로 밀리던 정렬을 다른 층과 같게(왼쪽 정렬) 고쳤습니다",
    "리모델링 '투자비 · 자금 구조 · 수익'에서 '3) 수익' 아래 불필요한 '보유·임대 시' 소제목을 없앴고, 수익률을 '월세 증가분 ÷ 총 투자비'((연 임대료 후 − 전) ÷ 총 투자비)로 바로잡았습니다 — 연 임대료 전체를 나누던 63% 뻥튀기 수익률이 8%대로 정정됩니다. 상자 위 '자동 산정 근거 보기' 버튼과 옆 ? 아이콘은 없앴고, 각 항목 줄의 ? 툴팁은 그대로입니다",
  ] },
  { ver: "2027.01.01.3", date: "2027-01-01", title: ".69 — 주소 조회 결과 통일(사직동 98-8 17.7억↔17.4억) · 주인 신축 표기를 '매각 후 회수 현금·실제 순이익'으로 분리 · 신축 판정 배너", items: [
    "상단 [조회] 버튼이 입력한 주소를 정적 데모 카드로 갈아태우던 단축 경로를 없앴습니다 — 이제 조회·F5·↻ 모두 같은 실조회로 열려서 사직동 98-8 추정가가 한 값(17.4억)으로 나옵니다. 정적 카드 p1의 좌표·면적·용도지역 등도 실제 값으로 바로잡았고, 그 카드를 누르면 실조회로 열립니다.",
    "주인(기존 소유) 신축·매각 화면의 '개발이익 3.7억'을 두 줄로 나눠 보여 줍니다 — 총사업비(토지 제외)를 뺀 금액은 '매각 후 회수 현금'(분양형은 '분양 후 회수 현금'), 그냥 매도와 비교한 진짜 손익은 '실제 순이익(땅값 차감)'입니다. 손해면 빨간색으로 표시합니다. 총사업비를 토지 없이 계산하는 식은 그대로입니다.",
    "신축해도 되는지 3초 만에 알 수 있도록 KPI 위에 [신축 판정 배너]를 띄웁니다 — '지금은 신축 비추 / 바로 매각은 손해 · 장기 임대만 검토 / 신축 유리' 중 하나와 이유 3줄(바로 매각 · 임대 보유 월 순수익 · 그냥 매도 연 3.5% 비교)을 보여 줍니다.",
    "추천안 · 대안 비교 표 맨 위에 한 줄 요약을 넣었습니다 — 모든 대안이 그냥 매도보다 불리한지, 몇 개가 유리한지 바로 보입니다. 주인 모드에서는 대안별 '회수 현금'과 '실제 순이익'으로 표시합니다."
  ] },
  /* [2027.01.01.2] .68 — 전국 건축 조례(대지 안의 공지·일조권) 확장: 서울·대구·인천·대전·세종·제주 추가(부산 포함 7개 시·도) + 주간 조례 감시에 건축 조례·국가 법령 10건 추가 */
  { ver: "2027.01.01.2", date: "2027-01-01", title: ".68 — 서울·대구·인천·대전·세종·제주 건축 조례 반영(대지 안의 공지·일조권) · 다가구주택 공지 분리", items: [
    "서울·대구·인천·대전·세종·제주 6개 시·도의 건축 조례(대지 안의 공지 별표 · 일조 조항)를 자료에 추가했습니다 — 부산과 함께 7개 시·도에서 필지의 PNU 앞 두 자리로 관할 조례를 자동으로 찾습니다. 예를 들어 서울 다세대주택은 인접 대지경계선 1m · 건축선 1m, 인천 아파트는 건축선 6m(도시형생활주택·리모델링·정비사업 아파트는 3m), 대구 다가구주택은 인접 경계 1m, 제주 아파트는 3m입니다",
    "조례가 용도마다 정한 값이 다르면 그 값으로 공지를 띄웁니다 — 안 쓰는 지역은 종전처럼 시행령 별표 2 최저 0.5m에 '조례 미확인 지역(기본값)' 안내를 붙입니다. 울산·전남광주통합특별시·경기도 등 도 단위 7개 지역은 도 건축 조례에 공지·일조 수치 조항이 없어(시·군 조례 사항) 기본값으로 둡니다",
    "일조권 거리도 시·도 조례를 따릅니다 — 서울·대구는 10m 이하 1.5m · 10~17m 5m · 17m 초과는 높이의 1/2, 인천·대전·세종·제주는 10m 초과면 높이의 1/2(5m 구간 없음)입니다. 다세대주택 단서 거리는 서울 1m · 인천·세종 1.5m · 대구·대전·제주 2m이고, 같은 대지 두 동 사이 거리는 대구·인천·대전·세종 1배, 제주 0.8배, 서울 0.5배입니다",
    "다가구주택의 공지 거리를 단독주택과 따로 계산합니다 — 대구·대전·제주 조례가 다가구주택(다중주택)의 공지 거리를 따로 정하고 있어, 다가구주택이 그 조례 값을 쓰도록 바로잡았습니다(단독주택은 종전과 같습니다)",
    "주간 조례 감시 대상을 넓혔습니다 — 주차장 조례 8건·도시계획 조례 16건에 건축 조례 7건과 국가 법령 10건(건축법·시행령, 주택법·시행령, 주차장법 시행령, 주택건설기준 등에 관한 규정, 국토계획법 시행령, 지방세법, 소득세법, 공인중개사법 시행규칙)을 더해 모두 41건을 매주 월요일 새벽 3시 30분에 확인합니다",
  ] },
  { ver: "2027.01.01.1", date: "2027-01-01", title: ".67 — 법 규정에 맞춘 사업성 분석 숫자 정리(필로티 면적 제외 · 조례 공지·일조 · 주차 · 용도지역 · 리모델링 요건)", items: [
    "1층 필로티 주차장 면적은 이제 연면적·용적률 계산에서 빠집니다 — 「건축법 시행령」 제119조에 따라 필로티(부분 필로티는 뒤쪽 주차 면적)를 용적률 산정 연면적에서 빼고, 남는 용적을 다른 층에 다시 배분합니다(예: 5층 · 1층 필로티 100㎡ 건물이면 용적률 산정 연면적 500㎡ → 400㎡). 연면적 합계 · KPI · 건폐율 · 용적률 달성률이 모두 같은 계산을 씁니다",
    "대지 안의 공지를 0.5m 한 가지로만 띄우던 것을 지자체 건축조례 값으로 바꿨습니다 — 인접 대지경계선과 건축선(도로 경계)을 구분해 적용합니다. 부산은 다세대 1m · 연립 1.5~2m · 아파트 3m 등이고, 조례가 확인되지 않은 지역이나 정함이 없는 용도만 시행령 별표 2 최저 0.5m를 적용하며 '조례 미확인 지역(기본값)'이라고 표시합니다",
    "일조권 거리에 지자체 조례를 반영했습니다 — 법 제61조 제1항 최소값과 조례 거리 중 큰 값을 씁니다. 부산(조례 제43조)은 10m를 넘는 부분이 높이의 1/2(12m → 6m, 5m 구간 없음)입니다. 공동주택의 일조 높이 제한(채광창 벽면 수평거리의 2배, 근린상업·준주거는 4배) · 다세대 단서 · 같은 대지 두 동 사이 거리(10m · 8m · 4m · 부대시설 1배)를 검증하는 도구를 넣었습니다",
    "다가구·다세대는 1층 필로티 주차장을 두는 경우 지상 5층(필로티 1층 + 주거 4층)을 기본 추천합니다 — 전에는 4층(필로티 + 주거 3층)으로 추천되는 곳이 남아 있었습니다",
    "주차대수 계산을 법 조문에 맞게 다듬었습니다 — 단독주택은 별표 1 제4호·조례 기준(예: 부산 180㎡ 이하 1대, 초과 120㎡당 1대), 주택·오피스텔은 세대별 조례 기준(서울 60㎡ 이하 0.8대, 대구 다가구 30㎡ 이하 0.75대 등)과 주택건설기준 제27조의 지역별 면적당 표를 함께 보고 더 큰 값을 씁니다. 주택·오피스텔의 소수 끝수는 반올림이 아니라 올림(1대)입니다. 미확인 지역 기본값도 바로잡았습니다(45㎡ 이하 세대 하한 0.7대, 그 밖의 건축물 300㎡당 1대)",
    "건폐율·용적률이 확인되지 않았을 때 50%/200%를 임의로 쓰던 것을 없앴습니다 — 용도지역이 있으면 국토계획법 시행령 제84·85조 상한표를 '조례 확인 전 참고 상한'으로 쓰고, 용도지역도 모르면 계산을 보류합니다. 용도지역별 가능한 용도 판정도 바로잡았습니다(계획관리지역: 4층 이하 주택·다세대·제1종근린생활 가능, 아파트·업무시설 불가 / 전용주거: 다가구·다세대는 조례 조건부)",
    "공동주택 리모델링(수직증축)은 사용승인 후 15년이 지났는지, 세대수 15% · 세대당 전용면적 30%(전용 85㎡ 미만은 40%) 한도를 넘지 않는지 확인해 보여 줍니다 — 15년 미만이면 수직증축을 추천하지 않습니다",
    "취득세 다주택 중과를 바로잡았습니다(1세대 4주택 이상, 조정대상지역 밖 12%). 오피스텔 중개보수 0.5%는 전용 85㎡ 이하에 전용입식 부엌·전용수세식 화장실·목욕시설을 모두 갖춘 경우에만 적용된다는 안내를 붙였습니다. 지하층 거실 제한(건축법 제53조 제2항)과 피난계단(시행령 제35조) 인용 문구도 현행 조문에 맞게 다듬었습니다",
  ] },
  { ver: "2026.12.31.20", date: "2026-12-31", title: ".66 — 다세대·다가구 1층 필로티는 주택 층수에서 제외(지상 5층) · 주차가 모자라면 세대 수를 줄여 필로티 유지 · 지하1층 용도에서 주택 제외", items: [
    "다세대주택·다가구주택은 「건축법 시행령」 별표 1 단서에 따라 1층을 필로티 주차장(과 주택 외 용도)으로 쓰면 그 층을 주택 층수에서 빼고 셉니다 — 주거 4개 층 + 1층 필로티 = 지상 5층까지 설계됩니다(사직동 98-8 다세대 5층 · 연면적 205.5평 · 용적률 300%)",
    "법정 주차대수가 1층 필로티 실배치 용량을 넘으면 기계식 주차로 넘어가지 않고, 층당 세대 수를 줄여 필로티 안에서 맞춥니다 — 사직동 98-8 다세대 1.5룸은 층당 3세대(12세대·12대)에서 층당 2세대(8세대·8대)로 자동 조정되고, 1층 바닥면적은 41.1평 그대로 유지됩니다(기계식 타워의 1층 매립·면적 차감 없음)",
    "층당 1세대로 줄여도 필로티 용량을 넘는 작은 필지는 '⚠ 법정 주차 대수 초과 — 세대 수 조정 불가' 경고 배지로 알립니다. 원룸·투룸·쓰리룸처럼 이미 필로티로 충족되는 타입은 세대 수 조정 없이 그대로입니다",
    "리모델링·용도변경의 지하1층 용도에서 '주택'을 고를 수 없게 했습니다 — 「건축법」 제53조 제2항(단독주택·공동주택 등 대통령령으로 정하는 건축물의 지하층에는 거실 설치 금지) · 같은 법 시행령 제63조의6(대상은 단독주택·공동주택, 오피스텔은 해당 없음). 지하1층은 건축물대장 용도(소매점·근린생활 → 상가)를 기본으로 하고, 이미 '주택'으로 저장된 값도 대장 용도로 되돌려 월세·보증금을 계산합니다(오피스텔은 그대로 선택 가능)",
  ] },
  { ver: "2026.12.31.19", date: "2026-12-31", title: ".65 — 설정 불러오기 500 수정 · 조회 결과는 필지당 하나(표기 달라도 같은 값) · 공시지가 빈 응답 보류", items: [
    "지도 첫 진입 때 사무소 설정을 읽는 요청(`/api/manager/settings`)이 HTTP 500을 내어 사무소 좌표로 지도가 이동하지 못하던 문제를 고쳤습니다 — Supabase 모드에서 연결 객체가 없는 것을 그대로 닫으려 한 오류입니다(내보내기·불러오기도 같은 원인이라 함께 고쳤습니다)",
    "같은 필지를 '부산광역시 동래구 사직동 98-8' · '부산 동래구 사직동 98-8' · '…98-8번지'처럼 다른 표기로 조회해도 이제 같은 조회 결과를 보여 줍니다 — 조회 결과 캐시를 주소 문자열이 아니라 필지(정규화 주소·PNU) 단위로 보관해, 한 필지에 다른 금액이 따로 남던 문제를 없앴습니다",
    "토지이음 공시지가 응답이 200이지만 비어 있고 '조회된 자료가 없습니다' 안내도 아닐 때는 '자료 없음'으로 쓰지 않고 조회 실패로 처리해, 비교사례가 조용히 빠진 채 추정시세가 바뀌지 않도록 보류합니다",
  ] },
  /* [2026.12.31.18] .64 — ↻ 새로고침 값 고정(refresh=1 은 SWR 최종 결과만 다시 계산) · 비교사례 조회 실패 시 추정시세 보류 · SWR 영구 저장 · 관리자 가입 경로 연결 수단 전부 표시 */
  { ver: "2026.12.31.18", date: "2026-12-31", title: ".64 — ↻ 새로고침 값 고정 · 비교사례 누락 시 추정시세 보류 · 조회 결과 영구 캐시 · 관리자 가입 경로 전부 표시", items: [
    "↻ 새로고침이 일반 조회와 다른 추정시세를 내던 문제를 고쳤습니다 — 이제 새로고침은 최종 조회 결과 캐시만 다시 계산하고 토지이음·건축물대장·공시지가 같은 사실 자료는 그대로 재사용해 항상 같은 값(예: 사직동 98-8 17.7억)을 보여 주며, 외부 호출이 줄어 훨씬 빨라집니다",
    "비교사례 건축물대장이나 공시지가 조회가 실패해 일부 자료가 빠진 채로는 추정시세를 확정하지 않고 기존 보류 카드([다시 조회])로 안내합니다",
    "조회 결과 캐시를 Supabase에 함께 저장해 서버가 재배포·재기동된 뒤에도 12시간 동안 첫 조회가 빠릅니다",
    "관리자 화면 `가입 경로` 칸에 연결된 로그인 수단을 모두 표시합니다 — 예: 이메일로 가입한 뒤 네이버 로그인을 연결한 회원은 `이메일 · 네이버`로 보입니다",
  ] },
  { ver: "2026.12.31.17", date: "2026-12-31", title: ".63 — 전국 8개 시·도 주차장 조례 별표 반영(지역키 9개) · 미확인 지역은 시행령 별표 1 유지", items: [
    "사업성 분석 주차대수 기준에 서울·부산·대구·인천·전남광주통합특별시(29·46)·대전·세종·제주 8개 시·도의 「주차장 설치 및 관리 조례」 별표를 반영했습니다 — 법제처 원본 별표에서 직접 추출한 설치기준(예: 서울 제1·2종 근린생활 134㎡당 1대 · 업무 100㎡당 1대)으로 계산합니다",
    "울산광역시와 7개 도(경기·강원·충북·충남·전북·경북·경남)처럼 기준이 확인되지 않은 지역은 그대로 주차장법 시행령 별표 1 기본 기준을 적용하고 화면에 미확인 지역으로 표시합니다",
  ] },
  /* [2026.12.31.16] .62 — 괄호 중복 표기 제거 · 매각가 교차검증 70:30 조정 · 개인정보 DB 암호화 + 세션 토큰 해시 */
  { ver: "2026.12.31.16", date: "2026-12-31", title: ".62 — 면적 괄호 중복 제거 · 매각가 교차검증 70:30(원가법 70 : 수익환원법 30) · 개인정보 DB 암호화 · 세션 토큰 해시", items: [
    "`층별 정보 · 3D 단면도`에서 평 모드일 때 `바닥 39.1평(39.1평)`·`전용 33.3평(33.3평)`처럼 같은 단위가 괄호 안에 한 번 더 붙던 표기를 고쳤습니다 — 괄호 안에는 항상 다른 단위만 표시합니다(`39.1평(129㎡)` · `129㎡(39.1평)`)",
    "임대형 `예상 매각가`의 교차검증 가중치를 원가법 70% : 수익환원법 30%로 조정했습니다 — 사직동 98-8 신축 7층 상가 기준 56.2억(50:50)이 아니라 약 47억(원가법 70 : 수익환원법 30)으로 계산되며, 계산 내역 툴팁도 실제 가중치로 자동 표시됩니다(리모델링 후 가치도 같은 비율)",
    "매물 비공개메모 · 매도(임대인)/매수(임차인) 성명·연락처, 회원 이름·사무소·연락처 등을 DB에 암호화해 저장하고, 로그인 세션 토큰은 원문 대신 SHA-256 해시로만 저장합니다(기존 자료·로그인은 그대로 이어집니다)",
  ] },
  { ver: "2026.12.31.15", date: "2026-12-31", title: ".61 — 층별 정보 왼쪽 층 목록 스크롤 복구 · 추천안·대안 비교 카드형(≤900px · 폴드 펼침)", items: [
    "`층별 정보 · 3D 단면도` 전체 보기에서 왼쪽 층 목록이 4층에서 잘린 채 위아래로 스크롤되지 않던 문제를 고쳤습니다 — 높이 제약(min-height:0)을 걸어 왼쪽 층 목록만 독립적으로 스크롤되고 1층·지하1층까지 내려가며 오른쪽 3D 뷰어는 고정됩니다(마우스 휠·터치 모두)",
    "`추천안 · 대안 비교`가 갤럭시 폴드 펼친 화면(700px대)에서 6칼럼 표로 짜부라지던 문제를 고쳤습니다 — 폭 900px 이하(뷰포트·패널 실폭 모두)에서 카드형으로 전환하고, 넓은 표에서도 `적자 · 손실 최소 안` 배지와 `연면적 274.0평` 같은 규모 텍스트가 낱글자로 쪼개지지 않습니다",
  ] },
  { ver: "2026.12.31.14", date: "2026-12-31", title: ".60 — 리모델링 건축물대장 자동 세팅 · 3D 중간 층 벽체 복구 · 노후 건물 주차 정직 표시 · 수직증축 실무 상한 +1층 · 매각가 수익환원법 교차검증 · 면적 단위 통일 · 3D 유령 지하 차단", items: [
    "리모델링 최초 진입 시 건축물대장 층별개요(지하층 포함)의 주용도·기타용도·층별 면적을 읽어 각 층 프로그램·면적을 자동 세팅하고, 대장 용도와 입점 상호를 층 행 참고 라벨로 표시합니다",
    "리모델링 3D 조감도에서 1~4층 벽체가 사라지고 옥상 파라펫만 뜨던 버그를 고쳤습니다(층별 색상 함수 단일 출처화), 기존 주차는 대장 값 그대로(0대) 표시하고 증축 추가 필요 대수와 현장 여유 공간을 함께 보여 줍니다",
    "30년 이상 노후 건물의 수직증축은 실무 권장 상한을 +1층으로 안내하고 +2층 이상 입력 시 경고 배지를 표시합니다(입력은 막지 않음)",
    "`수직증축 층수 ?` 도움말을 5줄로 간결하게 개편하고, 옛 주차 문구를 실제 값 배지(`기존 주차 0대 · 증축 추가 주차 N대`)로 바로잡았습니다",
    "리모델링 `공사기간 ?`의 `undefined개월` 버그를 고치고 신축과 같은 공통 공사기간 3단계 표를 재사용합니다",
    "매도 정산 `중개보수 ?`에 계산 내역(매도가 × 상한요율 + VAT)을 추가하고, `정산 명세` 옆 안내 문구·하단 4줄 안내는 풍선도움말로 옮겼습니다",
    "면적 표시를 선택 단위(평/㎡)로 전 화면 통일하고 `연면적 · 전용 · 대지 · 바닥` 라벨을 명시했습니다(법령 인용만 ㎡ 고정), `추천안 1안` 이중 라벨과 `원로` 조사 오타도 정리했습니다",
    "임대형 `예상 매각가`에 수익환원법(NOI ÷ 시장 환원율) 교차검증 값을 실제 반영해 상가 > 다가구 역전을 해소했습니다(원가법·수익환원법 50:50, 리모델링 후 가치도 같은 로직)",
    "매각가/분양가가 나오는 모든 곳에 `매각가` / `분양가` 라벨을 통일했습니다",
    "지하가 없는 유형(다가구·다세대)이나 체크 해제 시 3D 지하 박스·라벨·주차 P를 그리지 않도록 단일 조건으로 차단했습니다",
    "추천안·대안 비교표를 폰에서는 카드 레이아웃으로 보여 주고, 숫자·라벨 낱글자 줄바꿈을 없앴습니다",
    "`추천 이유 보기` 영역을 삭제했습니다 — 표와 배지만 보고 사람이 판단합니다",
  ] },
  { ver: "2026.12.31.13", date: "2026-12-31", title: ".59 — 공사기간 단계별 이자 · 준공 후 대환 · 지하1층 월세 왜곡 완치 · 상가주택 용적률 상한 해제 · 3D 단면도 기둥/배지 · 신축비 부제 · 리모델링 층별 정보 통일", items: [
    "공사기간 입력은 1개 그대로 두고, 내부에서 인허가(20%) · 철거·시공(70%) · 사용승인(10%) 3단계로 나눠 이자를 계산합니다(공통 LoanDefaults.constructionStages/rebuildInterest) — 토지대출은 전체 기간 100%, 건축대출은 인허가 제외 실제 시공기간만 기성고 평균 50%를 적용합니다. `공사기간 ?` 도움말에 단계별 기준표(인허가 / 철거·시공 / 사용승인)와 이자 산정식을 실었습니다",
    "대출·금리 설정 3번째 줄에 `준공 후 대환`(금리 · 대환 LTV 기본값 + 수정 가능)을 추가했습니다 — 준공 후 토지·건축대출(리모델링은 공사비 대출) 합계를 장기 주택담보대출(금감원 주담대 평균 금리 · LTV 70%)로 갈아탄 대환금액과 월 이자를 보여 줍니다",
    "임대 시 영역 `회수기간` 바로 아래에 `준공 후 월 대출이자`와 `월 순수익(월 임대수익 − 월 대출이자)`을 표시합니다 — 리모델링·용도변경도 신축과 같은 공통 헬퍼로 같은 줄을 쓰고, 같은 대환 가산을 적용합니다",
    "`지하1층 상가·근생`을 켰을 때 2·3층 월세가 약 2배 뛰던 문제를 고쳤습니다 — 법정 주차 증가로 1층이 필로티로 바뀔 때 1층 임대 몫만큼 전체 월세를 줄이고 윗층에 재배분하지 않습니다(2·3층 월세는 자기 몫 그대로). 예상 매각가 계산에 빠져 있던 지하1층 상가 면적·임대 가치(지하 가치 계수 0.35)도 반영합니다",
    "`층별 정보 · 3D 층별 컷어웨이 평면도` 같은 긴 제목을 신축·리모델링 공통 `층별 정보 · 3D 단면도`로 통일했습니다",
    "`상가/상가주택`의 법정 용적률 상한(farFactor 0.8 · 5층)을 해제(farFactor 1.0 · 최대 20층)해 준주거·상업지역(예: 사직동 98-8 용적률 400%)에서도 용도지역 법정 용적률까지 기본 설계됩니다",
    "3D 단면도: 필로티 구조 기둥을 RC 실무 기준 주차 2대 단위(약 5.3~6.0m) 격자로 앞쪽 경계선 ↔ 뒤쪽 이면도로 변에 대칭 배치하고(사직동 98-8 앞 3개 + 뒤 3개 = 6개), 꼭짓점 허용오차를 0.05m로 고쳤습니다. 오른쪽 위 `× 닫기(원래대로)` 버튼이 좁은 폭에서 잘리지 않게 패딩/gap/flex-wrap을 정리했고, 3D 컷어웨이 배지도 평/㎡ 선택 단위(`1층 앞 상가 24.0평`)로 통일하고 살짝 컴팩트하게 바꿨습니다",
    "사업비 `N. 신축비`(리모델링 수리비·수직증축 공사비 포함) 보조 문구 `6층 · 연면적 246.7평 · 평당 단가 700만원`을 아랫줄이 아니라 제목 바로 옆 한 줄로 붙였습니다",
    "층별 정보의 `3,428만만원` 이중 표기 버그를 고쳐 전 층·리모델링 `보증금 ○원 / 월세 ○원`으로 표시하고, 1층 초록 배지(`1층: 앞 상가 24.0평 + 뒤 필로티 주차 4대`)를 두 번째 줄에 놓아 층 행을 2줄로 정리했습니다",
    "리모델링·용도변경의 층별 정보를 철거·신축과 같은 공통 렌더러·포맷으로 통일했습니다 — `월세(후)` 표기를 없애고 `보증금 ○원 / 월세 ○원` 병기, 각 층 행 2줄, 하단 합계 바도 신축과 100% 같은 `보증금 · 월세`입니다(층별 보증금은 월세와 같은 방식으로 자동 산정)",
    "자산 버전을 2026.12.31.13으로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.12", date: "2026-12-31", title: ".58 — 등기부 대출 평가 · 신축비 평당 단가 · 주차 도움말 5줄 · 상세 입력 자동 저장(PC↔폰) · 보관함 영구 저장 · 상단 중복 제거 · 평 우선 표시 · 주인 토지대출 70%", items: [
    "주인(기존 소유자)에게 등기부등본 PDF를 올리면 등기부 OCR 결과를 그대로 읽어 기존 대출 원금(추정 = 을구 유효 근저당권 채권최고액 합계 ÷ 1.2)을 계산하고, 추가 대출 가능 한도 = MAX(0, 담보 감정가 × 70% − 기존 대출 원금)을 대출 패널에 표시합니다. 갑구·을구에 압류 · 가압류 · 가처분 · 경매개시결정이 말소 없이 살아 있으면 빨간 경고 배지 `선순위 권리 말소 전 추가 대출 불가`를 띄우고 추가 대출 한도를 0으로 막으며, 철거·신축 시 기존 건물 근저당권 말소·대환 안내를 1줄 붙입니다 — 공통 RegistryLoanEval 모듈",
    "주인도 매수인과 똑같이 토지담보대출 기본 70%(금리 금감원 주담대 평균 + 1.0%p) + 건축대출 70%(+1.5%p)로 자동 설정합니다(기존 주인 토지대출 0% 폐기). 대출 ? 툴팁 문구도 `주인·매수인 공통: 토지·건축 각 70%`(등기부 업로드 시 기존 근저당 원금 자동 차감)로 바꿨습니다",
    "사업비 `신축비` 항목 부제에 `6층 · 연면적 246.7평 · 평당 단가 700만원` 형식으로 층수 · 연면적 · 평당 단가를 바로 표시합니다(천 단위 쉼표 · 평/㎡ 단위 토글 연동). 리모델링의 기존 수리비 · 수직증축 공사비에도 같은 형식으로 연면적 · 평당 단가를 병기합니다",
    "주차 ? 툴팁을 정확히 5줄(기준 · 계산 · 배치 · 가능 · 비용) + ※ 1줄로 깎았습니다 — `—` · `→` · 이중 괄호 · `앞뒤 땅 높낮이` 중복 · `지자체 확인` · DEM 같은 문구를 모두 빼고, 비용은 `추가 설비비 0원(기계식·지하 비용 없음, 골조는 신축비 포함)`처럼 분명하게 씁니다. 사업비 쪽 주차 ? 는 `법정 N대 · 방식 · 추가 설비비 X원` 1줄 + `상세 기준은 왼쪽 [층별 정보] 🅿 주차 ? 참조`로 통일해 같은 데이터를 한 곳에서만 설명합니다",
    "상세 입력을 1초 디바운스로 자동 저장하고 창을 다시 열거나 다른 기기(PC↔폰)에서 같은 계정·지번을 열면 즉시 복원합니다 — 새 테이블 없이 기존 Supabase app_settings 공용 JSON 테이블(key = deck_draft:{user_id}:{pnu})을 쓰고 GET/PUT/DELETE /api/deck_draft · 계정당 최근 50개 LRU 정리 · 로컬 캐시 병행. 상단에 작은 `저장됨` 배지와 `↺ 기본값으로` 초기화 버튼을 추가했습니다 — 공통 DeckDraftStore 모듈",
    "사업성 분석 창의 보관함 탭은 `이 필지만 보기` 체크박스를 없애고 항상 현재 지번(PNU) 리포트만 보여 줍니다. 보관함을 열어도 창이 좁아지지 않고 원래 높이·폭을 그대로 유지하며 하단 1단계 안내 문구를 숨겼습니다. 행 버튼 `매물 등록`은 `📌 영구 저장`으로 바꿔 누르면 만료(30일)를 해제해 `영구 저장됨` 배지로 표시합니다(삭제는 유지)",
    "상단 중복을 정리했습니다 — 맨 위 제목(`📊 사업성 분석 · 주소`) 1곳만 남기고 제목 밑 📍 핀 요약 영역과 `🎯 대상자 · 목적` 중복 버튼을 없앴으며, 모달 헤더 오른쪽(최대화 · × 옆)에 `✨ 신규 분석` · `📁 보관함 N` 두 버튼만 배치했습니다. 보관함 카드 안의 중복 주소도 빼고 핵심 배지만 표시합니다",
    "`💾 임시 보관(30일)` 버튼은 `💾 임시저장`으로, 완료 메시지는 SQLite · Supabase · 테이블 미생성 같은 개발 용어를 빼고 `임시저장했어요 (30일 보관)` 한 줄로 통일했습니다(리포트 창 문구 포함)",
    "`평` 모드일 때 단면도 각 층(`바닥 41.1평(136㎡) · 전용 34.9평(116㎡)`), 하단 합계 바(`246.7평 · 815㎡`), 상단 요약 · KPI 연면적 · 1층 초록 배지(`앞 상가 24.1평`)까지 모든 면적 표시에서 평이 먼저 나오게 통일했습니다(㎡ 모드에서는 ㎡ 먼저). 1층 초록 배지를 왼쪽 용도 드롭다운 아래로 옮겨 오른쪽 바닥 · 전용 · 층고 · 보증금/월세가 2~6층과 일렬 정렬됩니다. 부분 필로티일 때 1층 앞 상가 면적까지 합산해 법정 주차대수를 다시 세어 상단 배지 · ? 툴팁 · 1층 배지 · 3D · 사업비가 모두 한 숫자로 맞습니다",
    "자산 버전을 2026.12.31.12로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.11", date: "2026-12-31", title: ".57 — 3D 오버레이 툴바 가독성(대비) · 주차칸 벽면 직각 정렬 · 부분 필로티(앞 1층 상가+뒤 필로티 주차)", items: [
    "3D 조감도·3D 층별 컷어웨이 위 오버레이 버튼(정면 · 항공 · 북측 · ↺ · 전체 보기)을 흰 바탕 + 진한 글씨의 솔리드 고대비로 바꿨습니다. 선택된 버튼(항공 등)은 진한 파란 바탕(#1d4ed8) + 흰 글씨, '✕ 닫기(원래대로)'는 빨간 바탕 + 흰 글씨로 어두운 3D 화면·도로 위에서도 또렷하게 읽힙니다(라이트·다크 모드 모두 명암비 4.5:1 이상)",
    "주차칸이 건물 안에서 대각선으로 돌아가고 4대 중 3칸만 보이던 문제를 고쳤습니다 — 주차칸 정렬 각도를 도로 방향이 아니라 건물 벽면(발자국 최장변) 각도로 잡아 벽에 나란히 0°/90°로 깔리도록 했고, 회전 필지에서도 실제 꼭짓점 기준으로 배치해 법정 4대가 전부 들어갑니다(3D 조감도·층별 컷어웨이·옥외 주차 공통)",
    "앞쪽(대로변)과 뒤쪽(이면도로)이 모두 있는 필지의 1층 필로티 신축을 '부분 필로티'로 나눕니다 — 필요 주차칸·진출입은 뒤쪽 이면도로에 면한 필로티(기둥 + 직각 주차칸 + P 표시)에 넣고, 남는 앞쪽 면적은 1층 상가 매스(유리 전면·상가 라벨)로 되살렸습니다. 3D 뿐 아니라 사업성 계산의 1층 상가 전용·임대 면적·보증금·월세·예상 매각가·개발이익·ROE에도 그대로 반영됩니다",
    "층별 정보·단면도 1층 줄에 '1층: 앞 상가 ○㎡ + 뒤 필로티 주차 ○대' 배지를 넣어 어떻게 나뉘었는지 바로 보이게 했습니다. 1층 전체를 필로티로 써야 하는 좁은 대지나 뒤쪽 도로가 없는 필지는 기존 전체 필로티로 그대로 둡니다",
    "자산 버전을 2026.12.31.11로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.10", date: "2026-12-31", title: ".56 — 신축·리모델링 기본 대출 자동 설정(70%) · 실무 가산금리 · ? 설명", items: [
    "사업성 분석 철거·신축과 리모델링·용도변경에 '기본 대출'을 대상자별로 자동 설정합니다 — 주인은 건축·공사비 대출만 70%(토지대출 0% 미사용), 매수인은 토지·매입 대출 70% + 건축·공사비 대출 70%입니다. 금리는 금감원 주택담보대출 평균 금리를 조회해 토지·매입 +1.0%p, 건축·공사비 +1.5%p 실무 가산금리를 더해 넣습니다(조회 실패 시 기본 참고 금리 4.9% 사용)",
    "대출 섹션 제목 옆 ? 툴팁(고정 핀)에 기준 금리(금감원 주담대 평균 X.XX%) · 실무 가산금리(+1.0%p · +1.5%p) · 대출 비율 70%(주인 공사비만 / 매수인 토지·매입+공사비, 대지 LTV는 실제 40~60%로 보수적일 수 있음) · 리모델링은 기존 건물 담보 추가대출(감정가 − 기존 대출)이 더 낮은 금리일 수 있다는 안내를 담았습니다",
    "화면에서 비율·금리를 직접 바꾸면 즉시 다시 계산되고, 대상자(주인 ↔ 매수인)를 전환할 때만 손대지 않은 필드에 기본 정책을 다시 적용합니다(수동 수정값은 유지). 금감원 주담대 금리가 늦게 도착해도 손대지 않은 금리·비율을 새 평균 금리로 다시 채웁니다 — 공통 LoanDefaults 단일 출처 모듈",
    "자산 버전을 2026.12.31.10으로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.9", date: "2026-12-31", title: ".55 — 동→층→호실 3단 선택 · 주차대수 자동 채움 · 매수(임차인) 정보 · 정북일조권 3D 복구", items: [
    "여러 동 아파트·오피스텔 매물 등록의 '동·층·호실 선택'을 동 → 층 → 호실 3단으로 나누고, 동은 자연 오름차순(101동 → 102동 → … → 302동(상가)), 층은 지하 아래→위 → 지상 오름차순으로 정렬합니다. 단일 동은 기존처럼 층 → 호실 2단만 보여 주고, 호실 옵션에는 공급·전용 면적을 병기합니다 — 공통 UnitSelectFormatter 모듈",
    "아파트·오피스텔 '주차 대수' 자동 채움이 비어 있던 문제를 고쳤습니다 — 건축물대장 주차대수·세대수 키 폴백(parking_cnt · total_parking_cnt · parking · hhld_cnt · total_house_cnt · householdCount)을 공통 헬퍼로 단일화하고, /api/parcel_tab?tab=building 응답이 오면 그 값(동별 표제부 합산 포함)으로 즉시 다시 채웁니다(사용자가 직접 고른 값은 덮어쓰지 않습니다) — 공통 ParkingField 모듈",
    "'🔒 매도(임대인) 정보' 구분에서 '세입자'를 빼고 소유주 · 대리인 · 공동명의로 정비했습니다(예전에 세입자로 저장된 값만 하위 호환 유지). 거래완료 매물을 열면 '🔒 매수(임차인) 정보'(성명 · 연락처 자동 하이픈)가 자동으로 함께 표시되고, 거래완료 상태에서도 이 정보만은 저장할 수 있습니다(만기·재계약 연락용 · extra_json.buyer_tenant_info · 같은 OwnerContactSection 모듈 재사용)",
    "매수(임차인) 정보도 매도(임대인) 정보와 똑같이 광고 문구·공유·매물 내보내기(/api/manager/export)에서 완전히 제외됩니다",
    "정북일조권(전용·일반주거지역) 적용 필지에서 사업성 분석 3D 조감도·층별 컷어웨이를 켜면 'clipPolyNorth is not defined' 오류로 멈추던 문제를 고쳤습니다 — 북측 클리핑(Sutherland–Hodgman · p[1] ≤ maxY)을 SitePlacementPlanner.Geom.clipPolyNorth 공통 함수로 되살렸습니다",
    "자산 버전을 2026.12.31.9로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.8", date: "2026-12-31", title: ".54 — 층별 정보 한 줄 정리 · 3D 조감도 통일 · 3D 오버레이 툴바 공통화 · 공시지가 추이 고유 디자인", items: [
    "사업성 분석 층별 정보에서 제목 줄의 중복 배지('전체 건물 · N개 층 전체 보기')를 없애고, 층수 스텝퍼 · 🅿 법정 주차(방식·금액) · 지하1층 상가·근생 체크를 한 줄 통합 스트립으로 묶었습니다(모바일 390px에서는 자연스럽게 줄바꿈). 중간의 회색 '추천안 — …' 요약 줄은 삭제했습니다",
    "신축·리모델링 3D 제목을 '3D 조감도'로 통일하고 Three.js 배지·중복 층수/연면적을 제거했습니다. 하단에 길게 뜨던 VWorld GIS건물통합정보 출처 안내는 제목 옆 ? 툴팁으로 옮겼습니다",
    "3D 조감도 상단 버튼(정면 · 항공 · 북측 · ↺ · 전체 보기, 리모델링은 전/후 포함)을 3D 캔버스 안 오른쪽 위 오버레이로 옮기고, 아래 3D 층별 컷어웨이와 같은 공통 툴바 스타일을 쓰도록 공통화했습니다(모바일 배지 겹침 없음)",
    "토지 탭 '공시지가 추이'를 비비맵 고유 디자인으로 전면 개편했습니다 — 주황 꺾은선·그라데이션·도넛 끝점을 없애고 네이비·로열블루·슬레이트 톤의 슬림 연도별 막대 + 부드러운 추세선, 상단 2칸 카드(최근 공시지가 평당 · 공시지가 총액) + 전년 대비 증감 배지, 4~5년 간격 X축('02 · '06 … '26), 호버/터치 시 연도별 금액·전년 대비 등락률 툴팁으로 바꿨습니다(다크모드 연동, 공통 PriceTrendChart 모듈)",
    "자산 버전을 2026.12.31.8로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.7", date: "2026-12-31", title: ".53 — [전체] 잔류 수정 · 조회 중 오버레이 · 층·호실 면적 병기 · 입주가능일 칩 · 주차대수 콤보 · 매도(임대인) 정보 · 3D 정북일조권 남측 배치+북측 주차", items: [
    "매물관리 [전체] 버튼을 눌러도 부산시청(연산동 1000) 주소·필지 테두리·'아직 등록되지 않은 필지' 말풍선이 남던 버그를 고쳤습니다 — 전체 클릭 직전에 보낸 지도 주소 조회(quick_parcel)가 늦게 도착해 검색창·테두리·말풍선·지도 중심을 다시 덮어쓰는 경합이 원인이었습니다. 조회에 세대 토큰과 AbortController를 붙여 전체 클릭·새 조회 때 진행 중 요청을 끊고 늦은 응답은 무시하며, 검색창·말풍선·필지 테두리를 항상 먼저 초기화한 뒤 좌표 있는 매물 전체 바운즈로 이동합니다(좌표 0건이어도 검색창·테두리·말풍선은 초기화)",
    "매물 등록 '조회' 중에는 버튼 글자('조회 중…')를 바꾸지 않고 모달을 반투명 블러+스피너+'공적 자료 조회 중...' 창(공통 LoadingOverlay 모듈)으로 덮어 다른 입력·클릭을 막습니다 — 완료·실패·15초 안전 타임아웃 시 자동 해제",
    "층·호실 선택 드롭다운 문구를 바로잡았습니다 — 여러 동이면 '동·층을 선택하세요 (N개 동 · M호)', 단일 동이면 '층을 선택하세요 (K개 층 · M호)'(동×층 조합 수를 '개 층'으로 세던 버그). 호실 옵션에는 공급·전용 면적을 병기합니다 — '101호 · 공급 33평(109㎡) / 전용 25평(84㎡)' (공급면적 없으면 전용만). 공통 UnitSelectFormatter 모듈",
    "입주가능일을 [즉시] [협의] [날짜 지정] 칩 3개 + 조건부 달력으로 개편했습니다 — 즉시='즉시 입주', 협의='협의 가능', 날짜 지정은 날짜 선택+'이후' 표시('YYYY-MM-DD 이후'). 예전 자유 텍스트 저장값은 '기존: …' 칩으로 하위 호환. 공통 MoveInSelector 모듈",
    "주차대수를 콤보(불가 (0대) · 1대~10대 · 직접 입력)로 개편하고, 아파트·오피스텔은 건축물대장 총 주차대수·세대수로 '총 N대 (세대당 X.XX대)'를 자동 채웁니다(수정 가능). 기존 '0' 저장값은 '불가 (0대)'로 매칭. 공통 ParkingField 모듈",
    "매물 등록에 '🔒 매도(임대인) 정보' 구조화 섹션(성명 · 연락처 자동 하이픈 · 구분 소유주/대리인/세입자)을 추가했습니다 — extra_json.owner_info 로 저장/복원(DB 스키마 변경 없음), 광고 문구·공개 링크·외부 공유 카드·매물 내보내기에는 절대 들어가지 않습니다(내보내기에서 제거). 공통 OwnerContactSection 모듈 + BibiShared.Phone",
    "3D 신축 배치를 정석화했습니다 — 「민법」 제242조 제1항(경계 0.5m) · 「건축법」 제58조·시행령 제80조의2 [별표 2] 대지 안의 공지 이격을 지켜 건물을 정북일조권 우선 남측 경계에 배치하고, 확보된 북측 마당(또는 도로 접면 마당)에 2.5m×5.0m 주차칸과 P를 실제로 배치합니다. 남는 실제 마당 형상에 주차칸이 다 들어가면 옥외 자주식, 아니면 필로티 → 기계식 → 지하로 자동 전환. 공통 SitePlacementPlanner 모듈(기하 헬퍼·주차 패킹 단일 출처)",
  ] },
  { ver: "2026.12.31.6", date: "2026-12-31", title: ".52 — 일조권 현행(제61조) · 3D 보기 버튼 이동 · 합계 4칸 · 컷어웨이 P 라벨 · 나대지 오판 방지 · 부번 VWorld search · 툴팁 resize both · 필로티 이면도로 직접진입 · 리모델링 5종 · 대안 비교표/적자/매각가 엔진 통일 · 모듈화", items: [
    "일조권 사선제한을 「건축법」 제61조 제1항(법률 제21880호 · 2026.11.12 시행) 현행 기준(10m 이하 1.5m / 10~17m 5m / 17m 초과 H÷2)으로 3D 사선·엔벨로프·라벨 문구까지 모두 갱신했습니다",
    "[입체(3D) / 평면 / 전체 보기] 버튼을 상단 헤더에서 아래 3D 층별 컷어웨이 뷰어 안으로 옮겼습니다",
    "사업성 분석 합계 바를 4칸 요약(층수·높이 / 연면적(지하 별도) / 전용(지하 별도) / 보증금·월세)으로 개편하고 가로 스크롤을 없앴습니다 — 전용 합계에 지하면적이 섞이던 버그 분리, 파란 바 ? 동그라미는 반투명 흰색·일반 ?는 은은한 연회색",
    "아래 3D 층별 컷어웨이에 주차 구획과 P 라벨을 표시합니다(필로티·주차층·기계식·옥외, 전체 보기 포함, 2D 폴백 포함)",
    "건축물대장 총괄표제부·표제부의 0건 행을 건너뛰고 VWorld 건물통합정보(LT_C_BLDGINFO/LT_C_SPBD) 폴백을 추가해 대형 공공·복합 건물이 토지(나대지)로 오판되지 않게 했습니다 · 큰 금액·면적 천 단위 쉼표(9,997.3억) 점검",
    "시세 탭 비교사례 번호 핀 툴팁을 3줄 좌우 배치(번호·금액 / 거래시기·면적·평당가 / 지번)로 정리했습니다",
    "행위제한(land_act) 결과를 30일 Supabase 장기 캐시(parcel_long_cache)에 편입해 재조회 시 외부 호출을 없앴습니다",
    "조례·법령 검색 버튼에 white-space:nowrap·flex-shrink:0 을 적용해 좁은 화면에서 '검/색' 세로 줄바꿈을 막았습니다",
    "매물 등록 전유부 동·호실 자동 조회를 복구했습니다 — lazy 응답에 exclusive_parts 가 없으면 /api/parcel_tab?tab=building 을 자동 호출(매물분석·매물관리 양쪽 진입점, 매매·전세·월세 공통), 거래유형을 바꾸면 자동 제목도 다시 생성, 면적 힌트 천 단위 쉼표 수정",
    "주소 자동완성 부번 보조를 VWorld search API(category=parcel · size=20)로 바꿔 '용이동 662' → 662-1~662-12 부번 전체를 숫자순으로 보여 줍니다",
    "지도 높이 손잡이의 '지도 높이 조절' 문구를 제거하고 드래그 바만 남겼습니다 · 폰에서는 dvh/innerHeight 기준 96px 안전 여백 상한으로 손잡이가 화면 밖으로 사라지지 않게 했습니다",
    "? 풍선도움말을 resize:both(가로+세로 동시 조절 · 항목별 localStorage)로 바꾸고 리사이즈 직후 외부 클릭으로 닫히던 버그를 막았습니다 · 주차 도움말을 5줄(기준/계산/배치/가능/비용) + 작고 흐린 규정 메모 1줄로 개편",
    "1층 필로티 주차 수용량을 현실화했습니다 — 건물 뒤쪽 이면도로를 진입 차로로 공유하는 직각/종렬 직접 진입형(코어 제외 전폭×깊이)을 PilotisCapacityCalculator 모듈로 판정하고, 경사 단차는 DEM 자료가 없어 현장 확인 안내로 유지",
    "리모델링·용도변경 버그 5종 수정 — 기존 지상층수(grndFlrCnt/floorsAbove/층별 데이터 우선, 9층 오판), 건축면적(archArea)으로 건폐율 100% 가짜 경고 제거, 지하1층을 단면도·연면적·3D·용도 선택에 표시(493㎡÷4층), costPerPyeong 누락(undefined) 수정, 3D 헤더 제목줄/버튼줄 2줄 분리와 합계 4칸 요약",
    "대안 비교표를 분양형(다세대·오피스텔)까지 대응(매각/분양가 · 예상 수익(매각/분양 기준) · 운영/분양 지표), 적자 안은 추천안 대신 '적자 · 손실 최소 안 / 사업성 미달' 배지와 전 안 적자 안내 배너를 표시, 추천 이유를 실제 계산 문장으로 생성, 예상 매각가를 매물분석 신축(경과연수 0년)+수익환원/최근 10년 동종 실거래 엔진으로 통일(×0.75 할인 삭제), 다세대에 지하 상가가 자동 포함돼 상가보다 총사업비가 커지던 역전 원인 수정",
    "공통 모듈 5개를 modules/ 로 분리했습니다 — bibi_shared(포맷터·일조권·건축물대장 파싱·합계 4칸·툴팁 리사이저), pilotis_capacity, sale_value_estimator, remodel_model, alternative_comparer",
    "자산 버전을 2026.12.31.6으로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.5", date: "2026-12-31", title: ".51 — 매물관리 상하분할 · 지도 높이 드래그 · 주소 부번 보조 · 상가 층별 용도 추천 · 기계식 타워 매립 · ? 도움말 통일 · 분양 KPI · 다가구·다세대 상한/호실 · 30일 장기 캐시", items: [
    "매물관리 모바일/좁은 PC(<=860px)를 목록↔지도 탭 전환 대신 위 지도 + 아래 매물 목록 상하 분할로 바꾸고, [전체] 버튼 핀 맞춤 여백을 40px로 조정했습니다",
    "매물관리·매물분석 상하 분할에 드래그 손잡이를 추가했습니다(지도 22~72vh, 드래그 종료 시 카카오 지도 relayout, 두 번 탭하면 기본 높이 복귀, 높이 localStorage 기억)",
    "주소 자동완성에서 카카오 결과가 없거나 본번까지만 친 입력(예: 용이동 662)이면 VWorld 보조 1회(1.2초)로 하위 부번(662-8) 후보를 보여 줍니다",
    "상가/상가주택 기본 층별 용도를 기존 건물 건축물대장 층별 구조 → 주변 상가 건물의 가장 흔한 구조 → 전 층 상가 순으로 추천합니다",
    "기계식 주차타워가 필지 밖으로 빠지지 않게 대로 반대편(건물 뒤쪽)에 배치하고, 건물 내 매립 시 1층 상가 면적·보증금·월세에서 입출고구 30㎡를 차감합니다. 3D 헤더 층수 요약도 즉시 동기화합니다",
    "? 풍선도움말을 라이트/다크 모드에 맞춰 색 전환하고 PC에서 드래그로 폭 조절(280~680px) + 항목별 폭 기억, 주차 도움말은 같은 기준 층을 묶어 5~6줄로 압축했습니다(1,800만원 쉼표 수정)",
    "합계 ? 버튼을 '합계' 글자 옆으로 옮겨 가로 스크롤을 없앴고, 합계 안내를 6~7줄로 압축해 현재 층별 용도와 동적으로 맞췄습니다",
    "다세대주택 등 분양형 KPI 4장을 총사업비 · 예상 총분양가 · 예상 분양 수익(ROE·이익률) · 예상 세대수/평당 분양가로 개편하고 보증금/월세 KPI 숫자 여백을 보강했습니다",
    "다가구·다세대주택에 건축법 시행령 별표 1(2026.11.12 시행) 상한을 적용했습니다 — 주택 4개 층 이하(1층 필로티+비주거 시 5층) · 1개 동 1,000㎡ 미만 · 다가구 19세대 이하, 다가구는 지하 상가 체크박스 숨김",
    "다가구·다세대 세대 타입(원룸 23㎡·1.5룸 33㎡·투룸 45㎡·쓰리룸 60㎡)을 고르면 층당 세대수·세대당 주차(전용 30㎡ 이하 0.5대, 초과 1대)·수익(다세대 분양가 합계, 다가구 보증금·월세 합계)을 자동 계산합니다",
    "토지이음·개별공시지가·좌표/필지경계 결과를 30일 장기 캐시(Supabase, 총 12MB 상한)에 저장하고 timings_ms에 eum_cache_hit·pnu_cache_hit·price_cache_hit를 표시합니다",
    "자산 버전을 2026.12.31.5로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.4", date: "2026-12-31", title: ".50 — 조회 속도·실거래 캐시 (조기 출발 원인 수정 · 주변 실거래 7일 임시 캐시 · 주력 권역 사전 적재)", items: [
    "연립·다세대 건물의 실거래 보강이 토지이음 응답을 기다린 뒤에야 출발하던 문제를 고쳤습니다 — 건축물대장 주용도가 '공동주택'이면 아파트로 분류돼 조기 출발이 막혔는데, 층별 주용도로 유형을 먼저 세분해(연립·다세대 등) 유형이 확인되는 즉시 토지이음과 동시에 실거래 조회를 출발시킵니다. 사직동 62-9 실측에서 조기 출발(aug_early)이 0에서 1로 바뀌고, 겹쳐 진행된 시간(aug_early_overlap_ms)이 응답 진단값에 표시됩니다",
    "핀테이트 주변 실거래(반경 500m)를 약 280m 격자 버킷으로 7일 동안 임시 저장합니다 — 같은 동네 다른 지번을 조회해도 외부 호출 0회로 즉시 응답하고, 7일이 지나면 자동 삭제됩니다. 최대 150버킷 · 총 저장 용량 8MB 상한을 넘으면 오래 안 쓴 버킷부터 자동 삭제하며, 실패·부분 응답은 저장하지 않습니다",
    "로그인한 사무소 주소(첫 지도 초기 위치와 같은 기준)로 본인 구와 주변에 걸친 시·군·구(최대 6곳)의 주변 실거래를 미리 저장해 둡니다 — 하루 한 번 새벽에 자동으로 다시 채워 최신 상태로 유지합니다",
    "조회 응답의 timings_ms에 조기 출발 겹침 시간과 주변 캐시 적중 여부(nearby_cache_hit)·외부 호출 수·저장 크기(KB)·버킷 수를 표시합니다",
    "자산 버전을 2026.12.31.4로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.3", date: "2026-12-31", title: ".49 — 6건 (전 화면 출처·※·설명 줄 ? 풍선도움말 이전 · 폰 다크모드 지도 타일 · 매물관리 폰 범례 복구 · 폰 핀 터치 관통 수정 · 양도세 소유자 표 폭 · 나대지 토지/건물 분리 추정 통일)", items: [
    "전 화면의 출처·※·설명·유의사항 줄을 ? 풍선도움말(📌 핀 고정·스크롤 추적)로 옮겼습니다 — 건물 탭 ① 건축물 대장 요약(자료 출처·위반건축물 API 미제공 안내) ② 건축 이력·리모델링(건축HUB 건축인허가 기준·등재 누락 가능, 0건은 '조회된 이력 없음' 1줄) ③ 층별현황·입점 업체(하단 4줄 출처)를 각 아코디언 제목 옆 ? 로 옮기고, '사직동·평산동' 고정 문구를 제거했습니다. 토지·시세·실거래·유사거래·매물·사업성 분석·매물관리·관리자 화면의 출처·참고·유의 안내도 같은 ? 풍선으로 옮겼고, 오류·빈 상태·법정 서식 원문·계산식은 본문에 그대로 둡니다",
    "폰 다크모드에서 카카오 지도 일반(로드맵) 타일이 밝게 보이던 문제를 고쳤습니다 — 모바일 고해상도(DPR 1.5·2·3)는 SDK가 PNG02 타일을 요청하므로 PNGSD02 와 함께 PNG02 에만 다크 필터를 적용하고, 위성·지적도·로드뷰 타일은 제외합니다(매물분석·매물관리 공통)",
    "폰 매물관리 지도 상태 범례(.map-legend)를 복구했습니다 — 검색창 바로 아래 슬림 한 줄(가로 스크롤, 스크롤바 숨김)로 표시하고 빠진 '가계약' 색 점(#14b8a6)을 추가했습니다",
    "폰 매물 핀 터치 관통을 막았습니다 — 마커와 말풍선·필지 팝업 안에 touchstart·touchend 전파 차단을 추가하고 지도 클릭 억제 시간을 800ms 이상으로 늘렸습니다",
    "양도소득세 소유자별 취득정보 표 — 7번째 삭제(×) 열을 36px 고정하고 1~6열 폭을 줄여 PC 모달에서 스크롤·잘림 없이 7열이 모두 보이게 했습니다",
    "나대지(토지)의 토지/건물 분리 추정 카드를 건물 있을 때와 같은 구조(.val-split-bar·.val-split-grid·하단 근거 줄)로 통일했습니다 — 토지 100% / 건물 0% 막대, 토지 추정가·평당가·공시지가 참고치, 건물 0원 · 건물 없음",
    "자산 버전을 2026.12.31.3으로 일괄 갱신했습니다",
  ] },
  { ver: "2026.12.31.2", date: "2026-12-31", title: ".48 — 6건 통합 (조회 속도 최적화 · 주차 전국 조례 · 3D 필로티 · 수치 통일 · 소셜 버튼 hover · 자동완성 고속화)", items: [
    "매물분석 /api/lookup 조회 속도를 실측 병목 기준으로 개선했습니다 — 토지이음·핀테이트를 병렬로 출발시키고 실거래 보강을 유형 확정 즉시 미리 출발, 실패한 핀테이트 상세는 90초간 재시도하지 않으며 데이터 보류 시 불필요한 추정가 계산을 생략합니다. 시세 탭 첫 표시(lazy=1)는 병렬 경로로 먼저 응답하고 응답에 timings_ms 진단 필드를 남깁니다(부분 실패 시 기존 보류 원칙 유지)",
    "주차 대수 계산에 지자체 「주차장 설치 및 관리 조례」 별표 기준을 적용했습니다 — 법제처 원본 별표(.hwp)에서 직접 추출한 data/parking_ordinances.json을 PNU 지역코드로 찾아 적용하고(현재 부산광역시 별표 7, 시행 2026.4.8.), 파일에 없는 지역은 '미확인 지역 — 주차장법 시행령 별표 1 기본 기준 적용'으로 정확히 표시합니다. 부동소수 오차로 3.4가 3.3으로 내려가던 반올림 버그를 보정하고 주차 도움말을 6~7줄로 간결하게 정리했습니다",
    "3D 층별 컷어웨이에서 필로티 층의 2.2m 외벽을 없애고 기둥·코어·주차칸만 보이도록 전체 매스 뷰어와 맞췄습니다",
    "상단 용도지역 요약 바에 연면적(㎡·평)을 추가하고, 1안·2안·3안 탭 버튼 · 3D 신축 매스 제목 · 예상 매각가 KPI 부제 · 단면도 합계 행(지하층 면적은 '(지하 ○㎡ 별도)' 분리)의 층수·연면적을 현재 계산값으로 통일했습니다",
    "소셜 로그인 버튼(네이버·카카오·구글)에 마우스를 올려도 브랜드 배경색·글씨색이 유지되도록 :hover 색상을 고정했습니다",
    "주소 자동완성에서 타이핑 중 VWorld 조회를 제거해 카카오 주소·키워드 검색만으로 즉시 응답하게 하고, 최근 검색·내 매물 주소는 0ms로 먼저 보여 주며 디바운스를 90ms로 줄였습니다",
    "자산 버전을 2026.12.31.2로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.31.1", date: "2026-12-31", title: ".47 — 연결된 로그인 수단 다중 저장·표시 (이메일 가입 계정에 네이버·카카오·구글 연결도 모두 표시)", items: [
    "이메일로 가입한 계정에 네이버·카카오·구글 로그인을 연결하면 그 연결을 user_identities에 저장하고, 설정 → 내 계정의 '연결된 로그인 수단'에 연결된 모든 로그인 방식을 브랜드 아이콘 배지로 나란히(줄바꿈 허용) 표시합니다 — 예: ✉️ 이메일 · 비밀번호 + N 네이버 로그인",
    "같은 이메일로 소셜 로그인할 때 기존 회원(users.provider)은 그대로 두고 연결만 추가하며, 이후에는 이메일이 달라지거나 비어 있어도 같은 소셜 계정(provider + 회원번호)으로 재로그인하면 같은 회원으로 매칭됩니다",
    "신규 소셜 가입도 user_identities에 기록하고, /api/auth/me 등 사용자 응답에 linked_providers(이메일·카카오·네이버·구글 순)를 내려줍니다(소셜 회원번호 등 내부 식별자는 노출하지 않음)",
    "운영 Supabase에 user_identities 테이블이 아직 없어도 로그인·가입은 그대로 동작합니다 — 테이블이 없으면 기존 app_settings 테이블에 안전하게 임시 저장하고, supabase_schema.sql의 user_identities DDL을 실행해 테이블이 생기면 자동으로 옮겨 저장합니다",
    "자산 버전을 2026.12.31.1로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.11", date: "2026-12-30", title: ".46 — 전 화면 긴 안내·경고·출처·노트 문구 전수 의미 단위 줄바꿈 정비", items: [
    "매물분석(map.js) · 사업성 분석(deck_ui.js) · 매물관리(manager.js) · 관리자(admin.html)의 긴 한 줄 안내·경고·출처·노트 문구를 의미 단위 2~3줄로 줄바꿈 정비했습니다 — .lp-note·.floor-source·.apt-room-est-note·.vi-note·.deck-note·.check-warn, 호실별 출처·층별 현황 출처, 산정 기준(추정시세·건물 원가·비교사례 필터) 안내, 신축 가능 규모·주차대수·한도 안내, 유사거래·매물 출처와 주의사항, 토지이용계획·행위제한·토지소유 안내, 사업성 분석·리포트 참고 문구와 ? 툴팁 본문",
    "등기부 드롭존·분석 완료 힌트처럼 textContent/esc 로 출력되는 문구는 줄바꿈(\\n) + CSS white-space: pre-line 로 표시해 줄바꿈이 실제로 보이게 했습니다",
    "매물관리 말풍선·배너 안내(등기부 빈 상태, 표시·광고 체크, 중복 매물 안내, 엑셀·CSV 불러오기 헤더 매핑·좌표 미확인 안내, 가입 승인 대기, 광고 문구 비공개 메모 안내)와 관리자 따라하기 설정 안내도 함께 정비",
    "내용·수치·법령 근거·변수 바인딩은 그대로 유지했습니다(문구 왜곡 없음). 노후 건물 배지 3줄(.45)도 그대로 유지",
  ] },
  { ver: "2026.12.30.10", date: "2026-12-30", title: ".45 — 비비맵 12건+추가 1건 수정 (법정서식 원문 일치 · 주차 정합성 · ? 핀 스크롤 추적 · 매도 정산 개편 등)", items: [
    "매물 등록 '공적 자료 → 총 층수'에 지하층을 함께 반영합니다 — 지하층이 있으면 '지하 1층 / 지상 3층' 형식으로 자동 입력하고, 기존 매물을 재조회할 때 지하층이 빠진 구형 자동값('지상 ○층')은 최신 공적 자료 값으로 자동 덮어씁니다. 공적 자료 조회 성공 시 조회일시를 extra_json.official_fetched_at에 저장하고 헤더 옆에 '최근 조회: YYYY-MM-DD HH:mm'을 작게 표시합니다(DB 스키마 변경 없음)",
    "[?] 풍선도움말을 📌 핀으로 고정한 뒤 페이지·모달을 스크롤하거나 창 크기를 바꿔도 열려 있는 풍선이 ? 버튼을 따라 이동합니다 — 매물분석(map.js)와 사업성 분석(deck_ui.js) 모두 적용, 대상 ? 버튼이 화면 밖으로 완전히 빠지면 풍선을 자동으로 닫습니다",
    "법정서식 [확인·설명서] · [거래계약서]의 '사무소 소재지'가 빈칸으로 나오던 문제를 고쳤습니다 — 설정에 저장된 사무소 소재지(office_addr)를 우선 사용하고 기존 키(office_address)도 호환합니다",
    "설정 화면 '대표 연락처'에 한국 전화번호 자동 하이픈 포맷을 적용했습니다 — 02-XXX-XXXX/02-XXXX-XXXX, 010-XXXX-XXXX, 051-XXX-XXXX, 1588-XXXX 등 입력·설정 불러오기·사무소 선택 시 자동으로 정리·표시합니다",
    "중개대상물 확인·설명서 4종([Ⅰ] 주거용 2026. 8. 11. 개정 · [Ⅱ] 비주거용 2021. 12. 31. 개정 · [Ⅲ] 토지 2020. 10. 27. 개정 · [Ⅳ] 입목·광업재단·공장재단 2020. 10. 27. 개정)을 법제처 원문 표 구조·항목 문구·[ ] 체크박스·필수 안내문(민간임대 보증·HUG 전세보증금반환보증 권고·임대차 30일 이내 신고·최우선변제금 주석)·서명란(④ 임대차 확인 서명란·공동중개 2인 서명란·중개보조원 신분고지 체크)·작성방법까지 재구성하고, 인쇄 시 쪽 나눔을 적용했습니다. 토지 면적 칸의 대지지분 혼입 버그를 고쳐 토지 면적과 대지지분을 분리 표시합니다",
    "[거래계약서] 표기일을 「공인중개사법 시행령」 제22조(시행 2026. 12. 29. · 대통령령 제36972호, 타법개정)로 현행화하고, 시행령 제22조제1항 필수 기재사항 9개(인적사항·물건의 표시·계약일·거래금액·계약금액 및 지급일자 등·인도일시·권리이전·계약의 조건이나 기한·확인·설명서 교부일자·그 밖의 약정내용)를 빠짐없이 표시합니다",
    "사업성 분석 신축/철거·신축 KPI 카드 4개를 '총사업비 → 예상 매각가 → 개발이익 → 예상 보증금 / 월세' 순서로 바꿨습니다(마지막 카드에 보증금·월세를 함께 표시)",
    "사업성 분석 층별 정보 단면도에서 층 라벨 밑 창·문 작은 네모(.bld-winrow)를 없앴습니다(건물 외곽·옥상·지면·층 라벨은 그대로)",
    "주차면수 계산·배치 정합성을 수정했습니다 — 주차장법 시행령 별표1 비고 4·6호에 따라 용도별 소수점 이하 첫째자리까지 합산 후 최종 반올림(0.5 이상 올림·1대 미만 0대)하고, 1층 필로티 주차면적은 시설면적에서 제외(비고 2호)하며, 지하1층 상가·근생은 별도 키(b1Facility)로 한 번만 반영합니다. 학원 등 상가 층 세부 시설이 2종근생보다 많이 나오는 역전을 없앴고, 법정 M대는 M대 전부를 수용할 수 있는 방식(옥외 → 필로티 → 기계식 → 지하)을 자동 선정해 옥외·필로티도 실제 2.5m×5.0m 주차칸 실배치 용량으로 판정합니다",
    "1층이 자동 주차로 '필로티'로 고정되면 활성 드롭다운 대신 비활성 고정 배지 '필로티(주차)'로 표시합니다",
    "사업성 분석 층별 카드를 2줄·우측 정렬 레이아웃으로 정리했습니다 — 1줄: 왼쪽 용도·세부 시설 | 오른쪽 바닥 ○㎡(○평) · 전용 ○㎡(○평) · 층고 ○m(+일조 후퇴·용적률 제외 배지), 2줄: 오른쪽 보증금 ○만원 / 월세 ○만원 · 예상 분양가(리모델링은 월세(후))",
    "주차 층수 조절 [−] N층 [＋] 바로 옆에 모든 대안 상시 '🅿 법정 N대 · 방식(자동)' 배지와 ? 📌 핀 툴팁을 표시합니다 — 자동 선정 이유·주차장법 시행령 제6조·별표1(시행 2026. 8. 28.) 기준·옥외/필로티/기계식/지하 가능 여부·부산광역시 주차장 조례 제14조·별표7 안내(조례 별표 본문은 법제처 미리보기 미제공으로 수치 확인 불가)",
    "매도 정산 화면을 개편했습니다 — 취득가액(가정)·양도차익·필요경비 3줄과 가정·자동경비 안내 2줄을 없애고, max-width 780px 중앙 1열 명세서(상단 KPI 1줄: 예상 매도가·총 차감 비용·실수령 현금·중개보수 → 중단 3칸 입력 바: 매도가·대출 잔액·기타 비용 → 하단 정산 명세표)로 바꿨습니다. [🧮 상세 계산] 팝업 결과는 세금 합계에 그대로 반영됩니다",
    "매물분석 추정가의 노후 건물 지수감가 배지를 3줄로 나눠 읽기 쉽게 정리했습니다 — ⚠노후 건물 ○년(○○○○년 사용승인) / · 감가 기준 적용 / · 건물 상태·리모델링에 따라 실제 가치 차이가 클 수 있어요",
    "자산 버전을 2026.12.30.10로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.9", date: "2026-12-30", title: ".44 — 사업성 분석 4건 수정 (주인 토지 담보대출 · 조례 기준 층수·최대 용적률 고정 · 실제 건물 단면도 · 합계 ? 툴팁)", items: [
    "사업성 분석 '주인' 신축에서도 토지대출 줄을 숨기지 않고, 매수인과 같은 기본 대출비율 50%(LTV)로 보유 토지를 담보로 한 토지대출을 계산·표시합니다 — 토지 취득비는 그대로 총사업비에서 빼지만, 토지대출금은 대출 합계·건설기간 이자·자기자본에 똑같이 반영합니다(조달 필요액을 넘으면 그 필요액까지만 적용해 자기자본이 음수가 되지 않습니다). 금리 보기·대출비율 입력칸도 동일하게 열려 있습니다",
    "신축 기본 추천 층수를 조례(법정) 기준으로 정리했습니다 — ceil(법정 용적률 ÷ 법정 건폐율) (유형별 최소·최대 층수와 일조권 안전 범위 안에서). 층수를 −/＋로 조절하면 최대 용적률 고정 방식으로 다시 계산합니다: 최대 바닥면적 = 대지면적 × 법정 건폐율, 총 지상 연면적 = min(대지면적 × 법정 용적률, 층수 × 최대 바닥면적), 층당 바닥면적 = 총 지상 연면적 ÷ 층수",
    "일조권 사선제한(「건축법 시행령」 제86조 제1항)으로 상층부가 정북 후퇴하는 경우 그 층의 바닥면적을 후퇴한 만큼 줄여, 단면도 합계 연면적·적용 건폐율·용적률·달성 비율이 KPI·상단 요약과 같은 값으로 맞도록 했습니다",
    "2단계 상단 건폐율·용적률 요약 바에 조례(법정) → 현재 적용 → 달성 비율(%)을 함께 표시합니다 (예: 건폐율 법정 60% → 적용 40.0% (66.7%) · 용적률 법정 200% → 적용 200.0% (100.0%)) — 층수를 바꾸면 즉시 갱신됩니다",
    "사업성 분석 단면도를 매물분석 건물 탭과 같은 실제 건물 단면도(.bld-section·.bld-roof·.bld-row·.bld-winrow 구조, 옥상·파라펫/지붕·지면·기초, 층 칸의 창·문)로 바꿨습니다 — 신축·리모델링 모두 층별 용도·세부 시설 드롭다운, 지하1층, 추가 배지, 선택 층 강조(누르면 3D 컷어웨이 연동), 합계 줄 클릭(전체 건물 보기)은 그대로입니다",
    "단면도 '합계' 아래에 길게 붙어 있던 설명 줄글(배증금·월세 배분 근거, 세부 시설·주차 기준, 층별 용도 기본값, 지하1층 상가·근생, 단면도 사용법)을 모두 없애고 합계 바로 옆 [?] 툴팁(📌 핀 고정)으로 옮겼습니다 — 호버 유지·200ms 닫힘/클릭·핀 고정/Esc·바깥 클릭 닫힘 동일",
    "자산 버전을 2026.12.30.9로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.8", date: "2026-12-30", title: ".43 — 매물 등록 입력 개선·지도 다크모드·? 도움말 통일 등 11건 수정", items: [
    "매물 등록 '특징 문구 생성'를 고쳤습니다 — 대지·연면적·전용면적을 현재 단위(평/㎡)에서 ㎡로 바꿔 '㎡(약 ○○평)'로 표시하고, 건축물대장 지하 층수가 있으면 '층수: 지하 1층 / 지상 3층'으로, 사용승인일은 YYYY-MM-DD 형식으로, 항목마다 줄바꿈해 출력합니다",
    "매물관리의 구형 [📊 리포트]·[📊 분석 리포트] 버튼을 없앴습니다 (매물 카드·상세 창)",
    "매물분석 첫 화면에서 옛 내장 사직동 타일 지도가 잠깐 번쩍이던 문제를 없앴습니다 — 로딩 중에는 깔끔한 테마 배경과 '지도 불러오는 중…'만 표시하고, 사직동 98-8·사직로 13 하드코딩 문구를 비웠습니다",
    "소스에 하드코딩된 개인 정보(대표 공인중개사 성명·연락처·사무소명)를 삭제했습니다 — 기본 설정값은 빈 값, 입력칸 예시는 일반 예시 문구로 교체(다국어 파일은 제외)",
    "다크모드에서 카카오 지도 일반(ROADMAP) 베이스 타일에만 어두운 CSS 필터를 적용했습니다 — 빨간 핀·필지 경계·배지·오버레이는 원래 색 그대로, 위성·로드뷰 모드에서는 자동 해제됩니다 (매물분석·매물관리)",
    "추정시세 산정 기준 팝업의 '사용기간 / 보통수명' 옆에 [?] 풍선도움말을 추가했습니다 — 「법인세법 시행규칙」 [별표 5] 기준내용연수 40년(범위 30~50년) 상한 50년과 감가 방식(30년 미만 정액 20% / 30년 이상 지수감가 반감기 25년·최소 5%), 공장·창고 등 특수 용도 절반(20년) 근거",
    "앱 전체의 [?] 도움말 버튼과 풍선도움말 디자인을 사업성 분석과 동일하게 통일하고, 모든 풍선도움말에 📌 고정 핀 동작(호버 유지·200ms 닫힘 / 핀 고정 / 다시 핀·바깥 클릭·Esc·다른 ? 열기로 닫힘)을 공통 적용했습니다",
    "매물 등록의 층 선택 리스트·호실 선택 리스트 면적을 평↔㎡ 단위와 연동했습니다 — '층 바닥면적 ○○평/㎡' 표기, 층 선택 시 전용면적도 현재 단위로 자동 입력, 전용면적 입력칸 예시(평 25.6 / ㎡ 84.5)도 단위에 맞춰 바뀌고, 단위를 바꾸면 리스트도 즉시 다시 그립니다",
    "매물 등록 '방향'을 8방위 리스트박스(선택 안 함·남향·남동향·남서향·동향·서향·북동향·북서향·북향)로 바꿨습니다 — 기존에 다른 문구가 저장된 매물은 그 값을 보존합니다",
    "호실 선택 리스트에 '401호호'처럼 '호'가 겹쳐 보이던 문제를 고쳤고, 호실 목록의 전용면적도 현재 단위(평/㎡)로 표시합니다",
    "매물 등록 '방 / 욕실 수'를 방 콤보박스(선택 안 함·원룸·1~6개 이상) + 욕실 콤보박스(선택 안 함·1~4개 이상) 2개로 나눴습니다 — 기존 저장 문구(예: '방 2 / 욕실 1')는 그대로 불러와 콤보박스에 맞추고, 해석할 수 없는 문구는 원문 그대로 보존합니다",
    "자산 버전을 2026.12.30.8로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.7", date: "2026-12-30", title: ".42 — 비비맵 사업성 분석 17건 통합 수정 (버튼 내 체크 · 사업비 3파트 · 단면도 · 지하1층 상가 · 📌 핀 · 리모델링 정리 · 글자 통일)", items: [
    "1안·2안·3안 버튼 아래 별도 줄의 [비교 포함] 체크박스를 없애고 버튼 안쪽 원형 ✓ 체크박스로 옮겼습니다 — ✓ 클릭은 비교·리포트 포함 토글만, 버튼 나머지 클릭은 그 안으로 탭 전환",
    "토지비 포함/제외 토글을 통째로 없앴습니다 — 주인은 항상 제외, 매수인은 항상 포함 기준으로 계산합니다",
    "? 도움말 버튼을 16×16px 얇은 1px 테두리로 작고 얌전하게 다듬고, 클릭·호버 영역만 넓게 유지했습니다",
    "제목을 [🏗️ 사업비 · 자금 구조 · 수익]으로 바꾸고 1) 사업비 / 2) 자금 구조 / 3) 수익(매각 시·임대 시) 3개 파트를 소제목·구분선으로 나눴습니다 · '완공 후 연 매출/임대료' → '완공 후 연 임대료'",
    "PC 기본 창 폭을 1320px 수준으로 넓혀 KPI 4개(총사업비·예상매각가·예상월세·개발이익)가 항상 1줄로 보이게 했습니다 (모바일 반응형 유지)",
    "층별 정보 합계 줄에서 '전체 보기 중'·'전체 건물 보기' 배지를 없애고 '합계'만 남겼습니다 (합계 줄 클릭 = 전체 건물 보기 유지)",
    "층별 세부 시설 드롭다운에서 불가(blocked) 시설을 목록에서 아예 뺐습니다 — 기존 선택값이 불가면 자동 기본으로 안전 복귀",
    "옥외 자주식 주차장을 단순 면적 합계 대신 실제 2.5m×5.0m 주차칸이 건물 외벽 주변에 법정 대수만큼 들어가는지 기하학적으로 판정합니다 — 안 들어가면 1층 필로티 → 기계식 → 지하주차장 순으로 자동 폴백 · 옥외 주차칸에 어두운 아스팔트 바닥 패드 + 선명한 흰 구획선 + P 마킹",
    "층별 정보 층 선택 리스트를 건물 단면도 스택(지붕선 → 최상층 → … → 1층 → 지면선 → 지하층)으로 바꿨습니다 — 칸을 누르면 해당 층 3D 컷어웨이로 전환",
    "지하1층 상가·근생 조건부 추천을 추가했습니다 (「건축법」 제53조 제2항 지하 주거 금지 · 「건축법 시행령」 제119조 용적률 제외 · 제34조 제2항 제5호 200㎡ 이상 직통계단 2개소 · 제35조 지하 2층 이하 제외) — 상업·준주거(또는 근생 허용) 필지에서 추천, 굴착·방수 공사비 1.25배 가산, 지하 임대료 계수 0.35 연동",
    "신축 층수 컨트롤 [ − ] N층 [ ＋ ]을 층별 단면도 바로 위에 두고, 누를 때마다 단면도·3D·적용 건폐율/용적률(초과 경고)·주차·신축비·대출·수익을 즉시 다시 계산합니다",
    "? 도움말 툴팁 오른쪽 위에 📌 고정 핀 버튼을 추가했습니다 — 기본은 호버 유지형(벗어나면 200ms 뒤 닫힘), 핀을 꽂으면 마우스를 어디로 옮겨도 그대로 유지되며 다시 핀·바깥 클릭·Esc·다른 ? 열기로 닫힙니다",
    "리모델링·용도변경 화면을 신축과 같은 구조로 정리했습니다 — 기본 입력 패널(연면적·수리비·증축 단가·가치 상승률·현재 월세·인상률 등) 제거(모두 자동), KPI 4개 · 투자비·자금구조·수익 3파트 + ⓘ 자동 산정 근거 보기 · 대출·금리 2줄(금리% + 금리 보기 + 대출비율% → 금액 자동 / 공사기간 → 이자 자동) · 수직증축 층수 [ − ] N층 [ ＋ ] · 층별 용도(상가/주택/오피스텔)·세부 시설 드롭다운 활성화(blocked 제외) 시 월세·층고·주차·3D 색상 즉시 재계산 · 증축 층은 층 칸에 '추가' 배지",
    "매물분석(/map)·매물관리(/manager)·관리자(/admin)·사업성 분석·세금 계산 팝업 등 모든 화면의 깨알 글씨를 최소 12.5px, 행간 1.5~1.6, 자연 줄바꿈으로 통일했습니다 (리포트 PPT 슬라이드와 법정 서식 양식은 제외)",
    "양도소득세 [🧮 상세 계산] 안내 등 빽빽한 한 줄 설명을 의미 단위 짧은 불릿으로 정리했습니다",
    "주인 호가 상단 큰 입력 바를 없애고 2단계는 항상 비비맵 추정시세 기준으로 계산합니다 — 주인 호가(선택)는 리포트 미리보기 단계에만 작게 두어 입력 시 리포트의 추정시세 대비 비교에 반영됩니다",
    "매도 정산의 중복 [🧮 상세 계산] 버튼을 1개로 통합했습니다 — KPI 카드 버튼은 빼고 정산 표의 양도소득세 + 지방소득세 행에만 둡니다",
    "자산 버전을 2026.12.30.7로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.6", date: "2026-12-30", title: ".41 — 사업성 분석 간소화 · 대출 3줄(비율%) · 금감원 금리 팝업 · 자동 산정 근거 · 용도지역 요약 · ? 툴팁", items: [
    "사업성 분석 [대출 · 금리 설정]을 3줄로 간소화했습니다 — 토지대출(금리·금리 보기·대출비율 %·자동 대출금액) / 건축대출(금리·금리 보기·대출비율 %·자동 대출금액) / 공사기간(개월). 토지가·주인 호가·신축비·층수·대안이 바뀌면 대출금액·건설기간 이자·자기자본·총사업비가 비율(%) 기준으로 자동 재계산되고, 주인(토지비 제외)에게는 토지대출 줄을 숨깁니다",
    "사업성 분석 [금리 보기]를 누르면 금감원 주담대 상품 전체를 스크롤 팝업으로 보여 줍니다 — 낮은 금리순/은행별 정렬, 은행 배지 아이콘, 금감원 금융상품한눈에 원본 사이트 바로가기, 상품을 누르면 토지대출·건축대출 금리에 즉시 적용되고 창이 닫힙니다(기존 8개·6개 자르기 제거)",
    "사업성 분석 2단계 신축·개발/철거·신축 상단에 용도지역 · 법정 건폐율·용적률과 현재 선택한 대안의 적용 건폐율·용적률을 항상 표시하고, 법정 상한을 넘으면 빨간 경고를 띄웁니다",
    "사업성 분석 [✏️ 기본 입력] 패널과 [🅿 주차 배치] 수동 선택 패널을 없앴습니다. 모든 기본값은 자동 계산하고, [ⓘ 자동 산정 근거 보기]를 누르면 층수·층고·건폐율·철거비(RC 12·철골 15·벽돌 9·목조 6만원/㎡)·신축비(연면적×기본 평당 단가×용도 계수)·설계·인허가 5.5%·예비비 3.0%·예상 매각가·보증금·월세·대출·주차 대수(주차장법 시행령 별표 1)와 자동 선정된 주차 방식 이유를 표로 보여 줍니다",
    "사업성 분석 [사업비 · 자금 구조] 제목 옆 작은 부가 설명을 빼고 제목만 깔끔하게 두었습니다",
    "사업성 분석 주차 배치는 주차장법 시행령 별표 1 + 대지면적·건폐율·용적률로 가능한 최적 방식 1개를 항상 자동 선정해 3D·주차칸·설치비에 반영합니다(수동 선택 제거)",
    "사업성 분석 창 전반의 작은 글씨를 최소 12~13px 이상으로 키우고, 설명 문구의 한 줄 잘림·줄바꿈 없음을 없애 자연스럽게 줄바꿈되도록 했습니다",
    "사업성 분석 창의 작은 설명 문구를 제목·항목 옆 [?] 버튼 + 툴팁으로 정리했습니다 — PC는 마우스를 ?에서 툴팁 박스로 옮겨도 닫히지 않고 텍스트를 선택·복사할 수 있으며, 모바일은 탭으로 열고 바깥 클릭·Esc로 닫습니다(글자 13.5px · 라이트·다크 대비 확보 · 화면 경계 자동 보정)",
    "자산 버전을 2026.12.30.6으로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.5", date: "2026-12-30", title: ".40 — 매물분석 첫 진입·사업성 분석 정리 12건", items: [
    "매물분석: 주소를 고르지 않고 처음 들어와도 사직동 98-8을 기본 조회하지 않고, 사무소 등록 위치 → 접속 위치(위치 허용 시) → 부산광역시청 순으로 지도를 옮기고 조회합니다",
    "사업성 분석: 토지이음 조건부(△) 항목을 한 줄로 늘어놓지 않고 '조건부 N개 · 자세히 보기' 토글을 눌렀을 때만 대안별·항목별 목록으로 보여 줍니다(추천안 위·3D 아래·비교표 아래)",
    "사업성 분석: 주거·상업지역 대안에서 별도 근린생활시설을 빼고 상가/상가주택 하나로 통합했습니다",
    "사업성 분석: 추천안·대안 버튼을 1단계 목적 버튼처럼 카드형 + 원형 [비교 포함] 체크로 통일하고, 아코디언 제목의 펼치기/접기 글자는 빼고 화살표만 남겼습니다",
    "사업성 분석: 매도 정산 표에서 '취득세 (취득 시 납부)' 줄을 빼고(취득세는 양도세 상세 계산 팝업 안에서 다룸), 세금 팝업 반영 배지의 초록 바탕 흰 글자가 묻히던 색상 충돌을 고쳤습니다",
    "사업성 분석: 상가/상가주택은 구분상가·다세대 등 집합건물일 때만 층별 표에 분양가를 표시하고, 일반 상가+다가구(통건물)는 임대(보증금·월세)만 표시합니다",
    "사업성 분석: 층별 용도 선택지에서 필로티를 빼고, 주차 배치를 '1층 필로티'로 고를 때만 1층이 필로티 주차장으로 자동 연동됩니다",
    "리포트: 손익분기 매입가가 0원 이하이면 '땅값이 0원이어도 건축비·금융비만으로 적자' 문구로 안내하고, '은(는)·이(가)' 대신 받침에 맞는 조사를 쓰며, 내부 개발자 문구를 정리했습니다",
  ] },
  { ver: "2026.12.30.4", date: "2026-12-30", title: ".39 — 매물관리·매물분석·사업성 분석·리포트 전 화면 통합 수정", items: [
    "매물관리: 첫 로드 때 [전체] 매물을 한 번에 보여 주고, 매물 0건이면 사무소 위치(미등록 시 접속 위치 → 부산시청) 중심으로 지도를 옮기며 축척을 최대(level 1)로 맞춥니다. 물건을 고른 뒤 매물관리를 열면 예전에 남아 있던 '사직동 98-8'이 덮어쓰던 문제를 고쳤습니다",
    "매물관리: 상단 [+ 매물 등록] 하나로 정리하고, 누르면 [1건 등록] / [일괄 등록(엑셀·CSV)] 중 골라 등록합니다(기존 엑셀·CSV 불러오기 기능 그대로)",
    "매물분석: 탭 이름 [추정가] → [시세], 본문·카드 명칭 [추정가] → [추정시세]로 통일하고, 조회 중 문구에서는 주소를 빼고 '조회 중'만 표시합니다",
    "매물분석: 개별 시세 조회 타임아웃을 줄이도록 외부 호출 병렬화·주소 보강 대기 단축·핀테이트 차단(429) 시 45초 쉬었다 호출·토지이음 공시지가 연도별 요청 병렬화를 적용했습니다",
    "사업성 분석: 오피스텔은 상업·준주거(준공업 예외)·10층 이상·대지 500㎡ 이상일 때만 추천 대안에 올리고, 토지이음 △(조건부)는 [조건부] 배지와 제한 사유를 표시합니다(국토계획법 시행령 별표 4·5·6 기준)",
    "사업성 분석: 3D 컷어웨이가 건물의 긴 변 각도에 맞춰 정렬되고 밝은 코어(계단·EL)와 상가(기둥·화장실)/주택(세대 칸막이)/오피스텔(복도·호실) 단면을 그립니다. 주차칸은 코어를 피해 배치하고 '실제 배치 N대 / 법정 M대'와 부족 대수를 표시하며, 첫 화면은 전체 건물 보기입니다",
    "사업성 분석: 매도 정산의 취득가·취득일·양도일·필요경비 입력칸을 없애고 [🧮 상세 계산] 버튼으로 지도 화면 세금 계산 팝업(취득세·양도소득세)을 열어 그 결과(총액·세율·공제·필요경비·지분별 합산)를 KPI·표·리포트에 반영합니다",
    "사업성 분석: 대안을 오가도 대안별 입력값을 기억하고, [비교 포함] 체크한 대안만 비교표와 리포트에 담습니다. 대안을 바꾸면 주요 패널이 기본 접힘으로 시작하고 아코디언 버튼을 눌러야 펼쳐지는 느낌이 뚜렷해졌습니다",
    "사업성 분석: 1단계 창 높이를 줄여 [분석 시작]이 바로 보이게 하고(2·3단계는 기존 크기), 중복 보관함 버튼을 1개로 정리했습니다. 주인 입장에서는 [토지비 포함(매입)] 옵션을 숨기고 토지 매입비를 뺍니다",
    "사업성 분석: 다가구주택은 층별 표에서 분양가 열을 빼고(임대·보증금만), 다세대주택은 보증금/월세 열을 뺍니다(분양가만). 상가주택은 [상가/상가주택]으로 이름을 바꾸고 상가 층마다 세부 시설(1·2종근생·학원·의원·판매·사무소·숙박)을 골라 주차장법 시행령 별표1 기준 주차대수를 자동 재계산합니다",
    "리포트: 글자를 키우고 페이지를 밀도 있게 합쳐 가독성을 높였으며, '매수인/주인 리포트·대상자' 같은 내부 호칭을 고객용 제안서 문구로 바꿨습니다. 대안 비교표는 보증금+연 월세(환산보증금)·개발이익(매각 기준)·✓ 선택 표시를 맞추고, 사업비·수익 요약에 어느 대안인지와 평당 단가 산정 근거를 명시합니다",
    "자산 버전을 2026.12.30.4로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.3", date: "2026-12-30", title: ".38 — 사업성 분석 리포트 '01 물건 소개' 로드뷰를 카카오 로드뷰 위젯 직접 삽입으로 수정 + 리포트 미리보기 폰 폭 자동 맞춤", items: [
    "리포트 첫 장 '01 물건 소개'의 로드뷰가 늘 '현장 로드뷰 미제공 필지'로 나오던 문제를 고쳤습니다 — 화면 밖에서 로드뷰 캔버스를 이미지로 캡처하던 방식은 외부 타일 CORS 제한으로 항상 실패했습니다. 이제 캡처 없이 카카오 로드뷰 위젯을 슬라이드 안에 바로 띄웁니다(약관상 캡처·저장 없음). 가장 가까운 로드뷰를 150m → 300m → 600m → 1,000m 순서로 찾고, 정말 주변에 로드뷰가 없을 때만 '현장 로드뷰 미제공 필지' 안내를 보여 줍니다",
    "로드뷰 위젯은 슬라이드를 다시 그리거나 리포트 창을 닫으면 기존 인스턴스·감시·타이머를 정리하고, 슬라이드가 축소(transform: scale)되어 있어도 위젯 크기를 다시 맞춥니다(relayout)",
    "리포트 미리보기가 폰·좁은 창에서 A4 가로 슬라이드(1122×794px) 폭에 꽉 맞게 자동으로 줄어듭니다 — 화면 미리보기에서만 transform: scale(컨테이너 폭 ÷ 1122)을 적용하고 슬라이드 간 세로 간격도 보정해 가로 스크롤이 생기지 않습니다. 창 크기 변경·기기 회전·모달 최대화 시 다시 계산하며, 넓은 화면(1122px 이상)에서는 기존과 동일합니다",
    "인쇄·PDF 저장(@media print)에서는 축소를 풀어 원본 A4 가로 1122×794px(297×210mm) 그대로 출력합니다",
    "자산 버전을 2026.12.30.3로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.2", date: "2026-12-30", title: ".37 — 사업성 분석 통합 개편 · 대상자(주인/매수인) → 목적 전체 자동 체크 → 목적 탭별 분석(주인 호가 연동) → A4 가로 통합 리포트(위치 지도·로드뷰·비교 요약·임팩트 결론)", items: [
    "'📊 분석 · 리포트'를 '📊 사업성 분석'으로 이름을 바꾸고, 사업성 분석 버튼은 A 토지(나대지·전·답·임야)와 B 통건물(단독·다가구·상가건물·근린생활시설·상가주택·공장/창고 등 호실형이 아닌 건물)에만 표시합니다 — 호실형 전체(아파트·오피스텔·연립/다세대·구분상가/집합건축물 전유부)와 도로·학교·기타에서는 버튼을 숨깁니다(혹시 열려도 '사업성 분석 대상 필지가 아닙니다'로 차단)",
    "1단계는 대상자 2종(주인·매수인)만 두고, 대상자를 고르면 그 유형·대상자에게 가능한 목적을 모두 자동 체크합니다 — A 토지: 주인 = 신축·개발 + 매도 정산(2개) / 매수인 = 신축·개발(1개), B 통건물: 주인 = 철거·신축 + 리모델링·용도변경 + 매도 정산(3개) / 매수인 = 철거·신축 + 리모델링·용도변경(2개). 빼고 싶은 것만 해제하고, 0개면 [분석 시작]이 잠기며 '최소 1개 이상 선택해 주세요' 안내가 뜹니다(단기 매입·매각·매입·임대 보유·상가 창업·실거주·잘 모르겠어요·공동중개·임대인·임차인 제거)",
    "2단계는 선택한 목적이 한 화면 위 탭으로 보입니다(2개 이상일 때만 탭 바, 1개면 탭 없이 바로 분석). 맨 위 공통 '주인 호가' 입력칸(만원·오른쪽 정렬·기본 비어 있음)에 금액을 넣으면 즉시 다시 계산됩니다 — 주인은 매도 정산의 예상 양도가·양도세·실수령액과 '지금 그냥 매도' 비교가 바뀌고(사업비 토지가 제외 유지), 매수인은 철거·신축 사업비의 토지가(매입가)로 들어가 총사업비·개발이익·ROE·수익률·결론이 바뀝니다. 탭을 오가도 입력은 유지되며 별도 '매도가 협상 비교' 페이지는 넣지 않았습니다",
    "3단계는 체크한 모든 목적을 하나의 A4 가로 리포트로 묶습니다 — 첫 장에 물건 소개(위치 지도 + 외부 사진(로드뷰) 나란히, 캡처 불가·로드뷰 없는 필지는 '현장 로드뷰 미제공 필지' 안내 폴백), 목적별 핵심 분석·3D·층별 표, 2개 이상이면 목적별 투자비·수익·수익률 비교 요약 슬라이드, 마지막 장은 계산 수치에 따라 결론이 달라지는 규칙 기반 임팩트 문구(헤드라인 1줄 + 근거 2~3줄)입니다",
    "리포트 위치 지도는 서버가 카카오 정적 지도(키는 서버에만 보관) 또는 OSM 타일로 합성한 이미지(/api/parcel_static_map, 로그인 필수)를 data URL로 박아 인쇄·PDF에서도 빈 칸이 뜨지 않습니다",
    "리모델링·용도변경(수직증축 3D 포함)과 매도 정산(등기부 2슬롯 연동) 계산 엔진·3D 뷰어·층별 표는 기존 구현을 그대로 연결했습니다",
    "자산 버전을 2026.12.30.2로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.30.1", date: "2026-12-30", title: ".36 — 지도 빨간 핀 이탈 수정 + [추정가] 탭 조회 중 중복 '불러오는 중…' 문구 제거", items: [
    "지도를 확대·축소할 때 파란 필지 경계에서 빨간 핀이 오른쪽 아래로 밀려나던 문제를 고쳤습니다 — 핀을 필지 경계(VWorld 폴리곤)의 실제 내부 중심점에 두고(오목한 필지는 경계에서 가장 먼 내부 점), 핀 기준점을 0×0 컨테이너의 바늘 끝으로 고정해 줌 레벨·라벨 길이와 무관하게 오차 0px입니다(경계가 없으면 기존 지오코딩 좌표)",
    "[추정가] 탭 조회 중 알약 아래에 겹쳐 보이던 '불러오는 중…' 문구를 뺐습니다 — 스피너·지번명·경과 초·✕ 중지 알약과 안내 줄만 남습니다",
    "자산 버전을 2026.12.30.1로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.12", date: "2026-12-29", title: ".35 — 로딩 UX 핫픽스 3건 · '불러오는 중…' 폰트 교정 + 조회 중 알약을 [추정가] 탭 안으로 + 조회 중 다른 탭 클릭 차단", items: [
    "[추정가] 탭의 '불러오는 중…' 표시를 거대한 숫자용 글자 대신 본문 톤(14.5px · 600 · 차분한 회색, 라이트·다크 모두 읽기 편한 대비)으로 교체했습니다",
    "조회 중 지도 위에 뜨던 '조회 중' 알약은 지도에서 숨기고, 같은 한 줄 알약(회전 스피너 + '필지명 조회 중' + 0.1초마다 올라가는 경과 초 + ✕ 중지)을 [추정가] 탭 안으로 옮겼습니다 — 조회가 끝나면(완료·오류·취소 모두) 바로 사라지고, 지도 위에는 오류 안내만 잠깐 표시됩니다",
    "조회 중에는 [토지]·[건물]·[실거래]·[유사거래]·[매물]·[행위제한] 탭이 잠기고(흐리게 · 클릭 차단) [추정가] 탭을 유지합니다 — 조회가 정상·오류·취소·중단 어느 경로로 끝나도 탭 잠금은 반드시 풀립니다",
    "자산 버전을 2026.12.29.12로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.11", date: "2026-12-29", title: ".34 — 조회 속도·UX 핫픽스 · 자동 선로딩 7발 중지 + 누른 탭만 온디맨드 조회 + 조회 시 추정가 탭 자동 전환 + 분석 · 리포트 필수값 보충", items: [
    "추정가 첫 표시 0.15초 뒤 7개 탭(토지·건물·실거래·유사거래·매물·행위제한·토지이용계획)을 백그라운드로 한꺼번에 미리 불러오던 자동 선로딩을 완전히 멈췄습니다 — 첫 조회 뒤에는 사용자가 누른 탭만 그때 1개씩 /api/parcel_tab 으로 조회합니다",
    "한 번 연 탭은 메모리 캐시(p._tabLoaded)를 재사용해 다시 눌러도 재조회 0건으로 즉시 표시됩니다",
    "🔍 조회 직후·매물관리에서 지번을 물고 /map에 들어온 직후에는 지도를 먼저 옮기고 핀을 띄우며, 어느 탭에 있었든 [추정가] 탭으로 자동 전환합니다 — 큰 단계 진행 카드 대신 숫자 자리에만 가벼운 ‘불러오는 중…’ 표시가 떴다가 완료되면 바로 숫자로 채워집니다",
    "📊 분석 · 리포트를 열 때 아직 안 받은 필수값(토지이용계획 · 직방 층별 실호가 floorRent가 들어 있는 건물 탭 · 토지 탭)만 그때 Promise.allSettled 로 보충하고, 이미 열어 둔 탭은 재조회하지 않습니다 — 보충 중에는 창 안에 ‘데이터 불러오는 중…’ 안내를 띄우고 완료되면 최신 값으로 다시 계산·갱신합니다",
    "자산 버전을 2026.12.29.11로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.10", date: "2026-12-29", title: ".33 — 토지 유형 미확인 핫픽스 · 토지이음 빈 응답 필지를 핀테이트 공적자료로 토지 분류", items: [
    "충남 아산시 둔포면 운교리 231-5(지목 답 · 생산관리지역)처럼 토지이음 응답이 비고 건축물대장도 없는 필지가 ‘유형 미확인’으로 빠져 추정가·토지 탭·유사거래·사업성 분석이 막히던 문제를 고쳤습니다 — 핀테이트 공적자료의 지목·면적·공시지가·용도지역이 확인되면 부동산 유형을 ‘토지’로 확정하고 첫 조회부터 지목·면적·공시지가·용도지역을 채워 표시합니다",
    "리(里) 단위 주소(운교리 등)에서 지역 검색이 면(面) 법정동코드를 돌려줘 엉뚱한 PNU로 토지이음을 조회하던 경로를 바로잡았습니다 — 주소 좌표·지번으로 확인한 필지의 법정동코드를 우선 사용합니다",
    "학교 등 기타 비거래 시설과 일반 건물·나대지의 유형 분류는 기존과 똑같이 유지됩니다",
    "자산 버전을 2026.12.29.10으로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.9", date: "2026-12-29", title: ".32 — 분석 · 리포트 층별 보증금·월세에 직방 인근 층별 실호가(floorRent) 연동 + 실무 가중치 폴백 + 근거 표시", items: [
    "분석 · 리포트의 층별 정보 표(철거 · 신축 · 리모델링)에서 보증금·월세를 모든 층에 똑같이 나누지 않고, 1층·2층·3층이상 직방 인근 상가 실호가(㎡당 보증금·월세) 비율대로 층별 배분합니다 — 1층이 가장 높고 위층일수록 낮아지며, 표본이 없는 층은 실무 가중치(상가 1층 1.0 / 2층 0.65 / 3층 0.5 / 4층+ 0.45 · 주택·오피스텔 1층 0.9 / 2~4층 1.0 / 5층+ 1.05)를 적용합니다. 필로티·주차장 층은 0원입니다",
    "층별 배분 합계(보증금·월세·연 임대수익)는 상단 수익 KPI와 정확히 일치하며, 층별 정보 표 아래와 PPT 리포트 층별 표에 실제 사용한 근거(‘직방 인근 층별 실호가 기준 (1층·2층·3층이상)’ 또는 ‘층별 실무 가중치 적용 (…)’)를 1줄로 표시합니다",
    "분석 · 리포트 1단계 순서를 ① 누구에게 보여 줄까요?(대상자) → ② 이 필지로 무엇을 하려는 건가요?(목적)로 바꿨습니다 — 임차인은 상가 창업·실거주만(비교 숨김), 매도인·건축주·임대인은 철거·신축/리모델링/매입·임대(+매도인은 그냥 매도 정산)와 비교, 매수인·공동중개는 기존 목적 전체를 보여 주며 대상자를 바꾸면 목적 그리드가 즉시 갱신되고 사라진 목적 선택은 초기화됩니다",
    "자산 버전을 2026.12.29.9로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.8", date: "2026-12-29", title: ".31 — 엑셀·CSV 매물 불러오기 주소→좌표 병렬 자동 변환·진행률 + 추정가 보류(외부 실거래 타임아웃) 안전장치", items: [
    "📥 엑셀·CSV 불러오기에서 lat/lng 가 없는 행의 주소를 병렬로 좌표 변환해 지도 핀을 자동으로 채웁니다 — 같은 주소는 1회만 조회(6개 동시 · 건당 3.5초 상한), 좌표를 못 찾아도 매물은 저장하고 '좌표 미확인' 주소를 안내하며, 덮어쓰기 시 좌표 없던 매물을 새 좌표로 갱신합니다",
    "대량 불러오기는 10건씩 청크로 저장하며 진행률 바와 '좌표 변환 및 저장 중… (20 / 50건 · 좌표 성공 19건)' · 저장 완료/좌표 변환 성공/좌표 미확인/건너뜀 건수를 실시간으로 표시하고, 저장 뒤 지도 핀을 전체 보기로 다시 맞춥니다",
    "외부 실거래 호출 대기 상한을 2.0초 → 3.5초로 늘리고, 타임아웃으로 비교사례 일부가 빠진 경우 불완전한 추정가를 표시하거나 SWR 캐시에 저장하지 않습니다 — 추정가 탭에 '실거래 비교사례 일부가 지연되어 추정가를 보류했어요. [다시 조회]를 눌러 주세요.' 안내와 다시 조회 버튼을 보여 주며, 같은 지번도 상단 조회 버튼으로 바로 다시 조회할 수 있습니다",
    "자산 버전을 2026.12.29.8로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.7", date: "2026-12-29", title: ".30 — 리모델링 · 용도변경 3D 수직증축 뷰어(전/후) + 법적 증축 한도(주택법 시행령 제13조·건축법) + 분석 · 리포트 전수 점검 수정", items: [
    "‘리모델링 · 용도변경’ 2단계에도 ‘철거 · 신축’과 같은 3D 매스 뷰어·⤢ 전체 보기·층별 정보 표·3D 층별 컷어웨이 평면도를 넣었습니다 — 기존 층은 회색, 수직증축 층은 앰버 반투명으로 강조하고 [리모델링 전]·[리모델링 후] 버튼으로 바로 비교합니다",
    "수직증축 층수(0 ~ 법적 상한) 입력칸을 추가했습니다 — 공동주택(아파트·연립·다세대)은 「주택법 시행령」 제13조 제1항(시행 2026. 11. 24., 대통령령 제36860호)에 따라 기존 14층 이하 2개층·15층 이상 3개층까지이고 신축 당시 구조도 보유 체크(제2항)가 필요하며, 상가·단독·다가구·오피스텔 등 일반건물은 「건축법」상 잔여 건폐율·용적률·높이·정북 일조권 사선제한(건축법 시행령 제86조 제1항) 한도 안에서 자동 산출합니다. 상한을 넘겨 입력하면 법적 상한으로 되돌리고, 층수를 바꾸면 3D 매스·층별 표·수리비/증축비·임대수익·예상 가치가 즉시 다시 계산됩니다",
    "PPT 리포트(리모델링 목적)에 리모델링 전·후 3D 캡처, 층별 정보 표, 법적 증축 한도 근거를 넣었습니다",
    "‘분석 · 리포트’ 전수 점검에서 찾은 결함을 고쳤습니다 — 나대지(토지) ‘신축 · 개발’에서 철거(비) 항목·문구를 없애고 제목을 ‘신축 · 개발’로 표시, 리모델링 층별 표 합계 면적이 계산값과 0.1~0.4㎡ 어긋나던 반올림 오차 수정, 모바일 390px에서 표·패널이 가로 스크롤을 넘치던 넘침 0으로 수정, 취득세·중개보수·양도세·대출 원리금·손익분기 등 주요 비용·수익 항목에 산식·법령 근거 1줄을 보강했습니다",
    "자산 버전을 2026.12.29.7로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.6", date: "2026-12-29", title: ".29 — 엑셀·CSV 매물 불러오기 · 설정 탭 전환 즉시 반영 · 등기부 토지·건물 2슬롯(localStorage 공유·다중 업로드) · 을구/열람일시 OCR · 조회 속도(SWR·선로딩) · 나대지 창업 제외·층별 표 역순/전체 보기·아코디언", items: [
    "매물관리 상단에 📥 엑셀·CSV 불러오기 버튼을 추가했습니다 — .csv(UTF-8/UTF-8-BOM/EUC-KR 자동 감지)·.xlsx를 드래그하거나 고르면 헤더를 자동으로 맞추고, 헷갈리는 열은 드롭다운으로 고쳐 저장합니다. 처음 10건 미리보기·주소 누락 경고·중복 처리(건너뛰기/덮어쓰기/그대로 추가) 후 최대 500건을 한 번에 저장합니다",
    "관리자 설정을 바꾸고 이미 열려 있던 매물분석·매물관리 탭으로 돌아오면 F5 없이 바로 반영됩니다 — 공통 설정 동기화(BibiConfig, 2초 디바운스)가 탭 활성화·포커스 시 /api/config를 다시 읽고, 따라하기 버튼 보임/숨김과 진행 중인 투어를 즉시 갱신합니다",
    "매물분석 등기부등본이 토지·건물 2칸으로 저장됩니다 — 토지 등기부를 올린 뒤 건물 등기부를 올려도 서로 덮어쓰지 않고, 브라우저 localStorage에 저장해 같은 브라우저의 매물분석·매물관리·세금·리포트가 즉시 공유합니다(서버 미저장, 로그아웃 시 삭제). 한 번에 2개까지 드래그/선택해 순서대로 자동 분석(1/2 → 2/2)하고, 다른 지번 등기부는 즉시 차단합니다",
    "매물관리 매물 상세도 등기부 토지·건물 2슬롯(서버 registry_slots)과 다중 파일 자동 분석을 지원하고, 매물분석에서 올려 둔 등기부를 이 브라우저 공유 저장소에서 함께 보여 줍니다",
    "양도소득세 계산이 토지·건물 등기부 2슬롯을 함께 보여 주고, 취득일·거래가액이 다르면 토지분·건물분을 각자의 보유기간(장기보유특별공제·세율)·취득가액으로 나눠 합산 계산합니다(「소득세법」 제100조 제2항 참고 안내 포함). 같으면 일괄 1건으로 계산합니다",
    "등기부 OCR이 을구 머리글자(올구·을ㄱ·각구 등 오타와 ‘소유권 이외의 권리에 관한 사항’ 보조 문구)을 찾아내고, 하단의 열람일시(발급일시) 줄을 별도로 다시 읽어 시각까지 추출합니다",
    "조회 속도를 개선했습니다 — 한 번 조회한 필지는 SWR 캐시(기본 12시간 신선·7일까지 즉시 반환 + 백그라운드 갱신)로 0.1~0.3초에 열리고, 추정가가 먼저 뜬 뒤 150ms 뒤 나머지 탭을 조용히 미리 불러와 탭 전환 대기가 없습니다. 새로고침 뒤 매 탭마다 서버 캐시를 다시 깨던 버그를 고쳤고, 느린 외부 API는 2초 상한을 둡니다",
    "나대지(토지) 목적에서 ‘상가 창업·입점’을 없앴고, 층별 정보 표는 최상층 → 1층 순서(맨 아래 합계)로 바꿨으며, 합계 행을 누르면 전체 건물 보기(상단 3D 매스 전체 복원 + 하단 전체 층 3D 입체)로 돌아갑니다. 분석 화면 각 구분 영역 제목을 누르면 접기/펼치기(아코디언)됩니다",
    "자산 버전을 2026.12.29.6으로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.5", date: "2026-12-29", title: ".28 — 층별 정보·3D 컷어웨이 평면도·전체 보기 + 대상자별 토지가 제외·대출/금리 패널·주차 가능 방식 제한·상가주택 층별 용도·건축 가능 대안·핵심 요약형 PPT 리포트", items: [
    "추정가 산정 기준 창의 공시지가 변동 단위를 현재 평↔㎡ 설정에 맞췄습니다(평 모드에서 원/㎡로 나오던 문제). 나대지·순수 토지의 건물 탭에서는 등기부등본 표를 숨기고 토지 탭 안내와 ‘토지 탭으로 →’ 버튼을 보여 줍니다",
    "해제(취소) 거래 제외 건수에서 전체 DB 통계(474건) 노출을 없애고, 이 필지 추정가 비교사례 후보 중 실제로 해제·취소로 빠진 건수만 0건 초과일 때 표시합니다. 이상치 제외에는 배수 이상·특수/소액 건수를 1줄로 함께 보여 줍니다",
    "철거·신축 분석에서 매도인(기존 소유자)은 기본적으로 토지가·토지대출을 제외하고, 매수인·투자자는 포함합니다 — 2단계에서 토지비 포함/제외를 직접 바꿔 비교할 수 있고, 매도인은 ‘지금 그냥 매도(토지가) vs 직접 신축 후 매각 순이익’ 1줄 비교를 봅니다",
    "철거비(기존 연면적 × 구조별 단가)·신축비 평당 단가(참고 범위)·예상 매각가 산식(표본 부족 시 명시) 근거를 각 항목 아래 1줄로 표시합니다. 대출 입력은 🏦 대출·금리 설정 패널로 묶고 금감원 주담대 은행별 금리 칩으로 토지대출·건축대출 금리를 원클릭 적용합니다",
    "근린생활시설은 건축주(매도인·임대인)에게 임대 수익 중심(보증금·월세·연 임대수익·수익률·회수기간)으로, 매수인·투자자에게는 ‘임대 보유 / 준공 후 매도’ 탭으로 나눠 보여 줍니다",
    "주차 배치는 대지면적·폭·여유면적으로 가능한 방식만 선택할 수 있습니다(98-8 같은 소형 필지는 지하주차장·옥외 자주식 비활성, 사유 표시). 지하주차장·기계식을 선택했을 때만 해당 단가 입력칸이 보이고 바꾸는 즉시 3D·총사업비가 다시 계산됩니다",
    "3D 신축 매스 아래에 층별 정보 표(층·용도·바닥/전용면적·층고·일조권 후퇴·보증금/월세·분양가, 합계는 KPI와 자동 일치)와 독립 인터랙티브 3D 층별 컷어웨이 평면도(360° 회전·기울기·줌·팬·평면↔입체 전환)를 추가했습니다. 층 행을 누르면 3D 매스에서 그 층이 강조되고 평면도가 바뀝니다",
    "3D 신축 매스와 층별 표+평면도 두 영역 모두 ‘⤢ 전체 보기’로 화면 전체(100vw×100dvh)에 꽉 차게 볼 수 있고, ✕ 닫기 또는 폰 뒤로가기로 분석 모달은 유지한 채 전체 보기만 닫힙니다",
    "상가주택은 주변 실제 건물(건축물대장 용도·층수)을 참고해 층별 용도(상가·주택·오피스텔·필로티) 기본값을 정하고, 층별로 용도를 바꾸면 층고·복합 법정 주차대수·신축비·전용률·임대/분양 수익·3D 색상이 즉시(수 밀리초) 다시 계산됩니다",
    "대안 용도에서 ‘다가구·오피스텔’ 묶음을 없애고 다가구주택(단독·통임대) / 다세대주택(공동·분양 가능) / 오피스텔(업무시설·분양 가능) / 근린생활시설 / 상가주택으로 나눴으며, 용도지역·토지이음 행위제한으로 건축 가능한 용도만 대안으로 제시합니다",
    "PPT 리포트를 핵심 요약형 5~6장으로 개편했습니다 — 실거래·유사거래·임대 시세 리스트, 토지이용규제 전체 목록, 권리관계 장을 없애고 표지·물건 개요·목적별 핵심 시뮬레이션(대안 비교·사업비·단가 근거)·3D 매스와 층별 평면·층별 수익표·결론/확인사항/면책만 담았습니다",
    "부동산 유형별로 가능한 분석 목적만 보여 줍니다 — 상업·업무(상가)는 실거주·내집마련을, 아파트·연립·다세대·오피스텔은 철거·신축과 상가 창업을, 나대지·토지는 리모델링·실거주를 숨기고 철거·신축은 ‘신축·개발’로 표시합니다. 대상자에서 ‘내 참고용’을 빼고 매도인·매수인·임대인·임차인·공동중개 5종으로 정리했으며 기본값은 매수인입니다",
    "자산 버전을 2026.12.29.5로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.4", date: "2026-12-29", title: "3D 완성도 마감 — 현실 층고(1층 4.2m)·도로 중앙점선/도로명 라벨·옥상 파라펫·가리는 건물만 자동 반투명 + 주차장법 별표1 기반 3D 주차면 설계(옥외/필로티/지하/기계식)", items: [
    "분석·리포트 창에서 목적 카드·대상자·추천안 탭·비교 카드를 눌러도 스크롤이 맨 위로 튀지 않고 보던 위치를 그대로 유지합니다 — 맨 위로 이동은 단계 전환이나 보관함 탭 전환처럼 실제 화면이 바뀔 때만 합니다",
    "금액·숫자 입력칸과 표의 숫자 열을 오른쪽 정렬(tabular-nums)로 통일했고, 매도 취득일·양도일과 세금 계산의 등기접수일·양도일, 매물관리 사용승인일을 달력(type=date) 컨트롤로 바꿨습니다. 다크모드에서도 달력 아이콘이 보이도록 color-scheme을 적용했습니다",
    "매도 정산의 필요경비를 자동으로 채웁니다 — 취득가액이 등기부·사용자 입력으로 확인되면 취득세(일반 4.6%·농지 3.4%·주택 1.1~3.5%) + 매수 중개보수(상한요금+VAT) + 등기비(법무사비 약 0.2%)를 합산해 필요경비에 반영하고, 직접 수정하면 덮어쓰지 않습니다. 취득가 미확인(추정가 70% 가정)이면 0원 그대로 둡니다",
    "최근 실거래 카드가 아파트·연립·다세대·오피스텔의 호실(1세대) 추정가와 건물 전체(통매매) 거래를 섞지 않습니다 — 전용면적 ±35% 이내 호실 거래를 우선 고르고, 통매매뿐이면 ‘건물 전체(통매매) · 참고 거래’ 배지를 붙이고 오해 소지 있는 실거래→추정가 비교 1줄과 산정 기준 팝업의 비교 카드를 숨깁니다",
    "분석·리포트 창을 열면 토지이용계획 도착을 기다리지 않고 앞 화면의 추정가·대지면적·건물정보·실거래를 먼저 보여 줍니다. 토지이용계획을 불러오는 동안에는 가짜 3층 대신 ‘토지이용계획 불러오는 중’ 배지를 띄우고, 도착하면 건폐율·용적률·추천 층수·추천안을 실데이터로 다시 계산합니다",
    "신축 3D 건물의 층고를 현실화했습니다 — 근린생활시설·상업·업무 1층 4.2m + 기준층 3.6m, 상가주택 1층 4.2m + 기준층 3.3m, 다가구·오피스텔·주거 3.2~3.3m. 7층 근생이 약 27m(파라펫 1.5m 포함)로 실제 상가 건물 높이에 맞고, 기준층 층고는 입력칸에서 직접 바꿀 수 있습니다",
    "3D 주변 건물은 평소 불투명 회색 매스로 두고, 카메라를 돌리거나 기울일 때 신축 건물을 실제로 가리는 앞쪽 건물만 자동으로 반투명(0.22) + 얇은 외곽선으로 바뀝니다. 2D 폴백도 같은 기준으로 반투명 처리합니다",
    "3D 도로를 다듬었습니다 — 지적 필지 쪼개짐 외곽선을 없애 매끈한 단일 톤 아스팔트로 깔고, 도로명주소 도로(LT_L_SPRD) 중심선을 따라 흰색·연노랑 중앙 점선과 도로명 알약 라벨(예: 사직로·미남로)을 표시합니다. 중심선만 있을 때는 아스팔트 리본 + 연석 선 + 중앙 점선 + 라벨로 보여 줍니다. 다크모드 3D 바닥·격자도 어두운 슬레이트 톤으로 맞췄습니다",
    "신축 3D 매스에 1층 강조(색·상가 입구 띠) · 층간 슬래브 라인 · 옥상 파라펫(낮은 난간)을 넣어 건축 모형처럼 보이게 했습니다. 3단계 PPT용 3D 캡처는 다크모드에서도 흰 종이에 어울리는 밝은 배경으로 저장됩니다",
    "주차장법 시행령 [별표 1](시행 2026. 8. 28.) 기준으로 법정 주차대수를 계산하고 3D에 주차면을 설계합니다 — 근린생활시설(1·2종)·숙박 연면적/200㎡, 업무·판매·의료/150㎡, 위락/100㎡, 다가구·오피스텔·공동주택은 주택건설기준 제27조 근사(전용 약 60㎡당 1대), 지자체 조례 ±50% 안내 포함. 옥외 자주식·1층 필로티·지하주차장·기계식·자동 추천 중 고를 수 있고, 필지 모양과 도로 방향을 반영해 흰색 주차 구획선과 P 마킹을 실제 개수만큼 배치합니다. 1층 필로티는 회색 기둥과 열린 1층(거주·영업 층은 2층부터)으로 표현하고, 지하주차장은 진입로 램프와 대당 3,000만원(수정 가능) 설치비를, 기계식은 주차타워 매스와 대당 1,800만원(수정 가능) 설치비를 총사업비·개발이익·ROE·PPT 리포트에 자동 반영합니다",
    "자산 버전을 2026.12.29.4로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.3", date: "2026-12-29", title: "3D 매스 방향 바로잡기(동서남북·카메라·태양 그림자·방위표 N) + 3D 바닥 실제 도로 + 모바일 빈 회색 박스 수정 + 다크모드 KPI 카드 수정", items: [
    "3D 신축 매스 뷰어의 좌표계를 표준 GIS 축(+X=동, +Y=위, -Z=북)으로 바로잡았습니다 — 그동안 북쪽이 +Z로 들어가 정면·항공 시점이 동서·남북 거울처럼 뒤집혀 보이던 문제를 고쳐 카카오맵과 같은 방향(화면 오른쪽 = 동쪽, 화면 위 = 북쪽)으로 보입니다. 항공 시점은 남동쪽 상공에서 북서쪽을, 북측 시점은 북쪽에서 남쪽을 바라봅니다",
    "태양 방향도 교정했습니다 — 한국 정오에는 태양이 남쪽(+Z)에 있어 건물 그림자가 북쪽(-Z)으로 뻗고, 동지·하지 09:00(동남)·12:00(남)·15:00(서남) 이동이 실제 방향과 일치합니다. 바닥 북쪽에는 빨간 화살표와 작은 N 방위표를 넣어 실제 지도와 바로 대조할 수 있습니다. 2D 아이소메트릭 폴백도 같은 방향·태양으로 맞췄습니다",
    "3D 바닥에 실제 도로를 깐습니다 — 브이월드 연속지적도(LP_PA_CBND_BUBUN)의 지목 ‘도’ 도로 필지를 실제 도로 폭 그대로 짙은 슬레이트 아스팔트로 보여 주고, 도로 필지가 없으면 도로명주소 도로(LT_L_SPRD) 중심선을 도로 폭 리본(중앙 점선)으로 그립니다(반경+20m · 최대 60개 · 7일 캐시 v2). 도로명도 도로명주소 도로에서 함께 읽어 보강합니다. 3D 칩 문구는 ‘주변 건물 N동 · 도로 K개 · 실데이터’로 표시합니다(도로 0개면 기존 문구 그대로)",
    "폰·폴드에서 ‘분석 · 사업성 분석 리포트’ 상단 필지 요약 줄(.deck-parcel-line)이 세로 320px 크기의 거대한 빈 회색 박스로 늘어나던 문제를 고쳤습니다 — 모바일 세로 배치에서 flex-basis 320px이 높이로 바뀌지 않도록 너비 100%·자동 높이로 지정했습니다",
    "다크모드에서 2단계 KPI 카드(총사업비·예상 매각가·예상 월세·개발이익)가 흰 배경에 흰 글씨로 숫자가 보이지 않던 문제를 고쳤습니다 — 다크모드 카드·패널·탭·표·배지·색 강조 글자를 어두운 배경과 밝은 글자로 맞췄습니다. 3단계 PPT 리포트 슬라이드는 인쇄용 흰 종이 그대로 유지합니다. 하단 고정 바는 폰 안전영역을 반영해 버튼이 잘리지 않습니다",
    "자산 버전을 2026.12.29.3으로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.2", date: "2026-12-29", title: "사업성 분석 · 분석 리포트 통합 창(6종 목적 · 3칸 비교 · 3D 신축 매스 · 제안서급 PPT 리포트) + 폰 뒤로가기로 최상단 팝업 닫기", items: [
    "매물분석 사이드바의 ‘사업성 분석’과 ‘분석 리포트’ 버튼을 ‘📊 분석 · 리포트’ 하나로 통합했습니다 — 1단계 목적 6종(철거·신축 / 리모델링·용도변경 / 매입·임대 보유 / 단기 매입·매각 / 실거주·내집마련 / 상가 창업·입점) 2×3 버튼과 ‘🧭 잘 모르겠어요 · 매도 / 리모델링 / 신축 한눈에 비교’ 3칸 비교표, 대상자 6종(내 참고용·매도인·매수인·임대인·임차인·공동중개)을 먼저 고르고 ‘분석 시작 →’으로 2단계 상세 시뮬레이션에 들어갑니다",
    "2단계는 목적별 입력값을 추정가·공시지가·용도지역·건폐율/용적률·취득세/양도세·금감원 주담대 금리·직방 임대시세 등 실데이터로 자동 채우고, 값을 바꾸면 즉시 다시 계산합니다. 하단 고정 바에서 목적 다시 고르기·임시 보관(30일)·PPT PDF 리포트 뽑기로 이어집니다(리포트 보관함은 창 상단 탭으로 유지 — 불러오기·삭제·매물 등록 연결 그대로)",
    "‘철거 · 신축’에는 무료 3D 신축 매스 뷰어를 넣었습니다 — 주변 건물은 브이월드 GIS건물통합정보(LT_C_BLDGINFO/LT_C_SPBD) 실데이터 윤곽·높이(반경 80m, 로그인 필수 /api/parcel_3d_context · 캐시 · 타임아웃 폴백)를 무광 회색 3D 매스로 세우고, 대상 필지에는 건폐율×층수×용적률을 반영한 층별 슬래브를 강조색 반투명으로 표시합니다. 드래그 360° 회전·기울기·줌, 정면/항공/북측 시점, 동지·하지 09~15시 태양 그림자 슬라이더, 건축법 시행령 제86조 제1항 정북방향 일조권 사선제한(10m 이하 1.5m · 10m 초과 H/2, 전용·일반주거지역만 적용) 자동 깎임과 ON/OFF 토글을 지원합니다. Three.js 로컬 번들 실패 시 2D 아이소메트릭으로 깔끔하게 폴백합니다",
    "3단계는 제안서(컨설팅 덱)급 PPT 리포트로 전면 개편했습니다 — A4 가로 297×210mm(1122×794px) 고정, 딥 네이비·슬레이트·골드 디자인 시스템, 표지 히어로 · KPI 카드 · SVG 차트(토지 vs 건물 비율 스택 막대, 공시지가 추이, 3칸 비교, 비용/수익 워터폴) · 3D 매스 캡처 이미지 자동 삽입. 내용이 한 장을 넘으면 잘라내지 않고 자동으로 다음 장(N / M)으로 분할합니다(실거래 20건·행위제한 30건 스트레스 테스트 통과)",
    "공동중개 대상은 집주인 연락처·비공개 메모·등기부 개인정보·소유 정보를 리포트와 보관함 저장 단계에서 완전히 제외합니다. 인쇄는 html.deck-print-mode + 동적 @page(A4 landscape, 여백 0)로만 적용해 대장(ledger-print-mode)·법정서식(legal-print-mode) 인쇄와 충돌하지 않습니다",
    "폰(모바일) 뒤로가기 버튼/제스처가 이제 페이지를 나가지 않고 가장 위에 열린 팝업 1개만 닫습니다 — 모든 모달을 열 때 history.pushState로 쌓고, popstate에서 최상단 모달만 닫으며, × 버튼으로 닫을 때도 쌓인 history를 깔끔하게 정리합니다(무한 루프·유령 뒤로가기 방지). 배경 클릭·Esc 차단 원칙은 그대로",
    "자산 버전을 2026.12.29.2로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.29.1", date: "2026-12-29", title: "토지대장·건축물대장 법정 서식(별지 서식) 배치 그대로 구현 — 63호/64호·1호/3호 서식", items: [
    "[📄 토지대장 보기]를 「공간정보의 구축 및 관리 등에 관한 법률 시행규칙」 [별지 제63호서식] 토지대장(산 필지는 [별지 제64호서식] 임야대장) 서식 그대로 다시 만들었습니다 — 고유번호(PNU)·토지소재·지번·축척·도면번호(도호)·장번호 칸 아래에 좌측 ‘토지표시’(지목·면적·사유)와 우측 ‘소유자’(변동일자·변동원인·성명 또는 명칭·등록번호·주소·지분), 하단 ‘토지등급 및 개별공시지가’(최근 연도별 기준일·개별공시지가 이력)를 실제 데이터로 채웁니다",
    "[📄 건축물대장 보기]를 「건축물대장의 기재 및 관리 등에 관한 규칙」 [별지 제1호서식] 일반건축물대장(갑)·[별지 제3호서식] 집합건축물대장(표제부, 갑) 297×210mm 가로 1쪽·2쪽 서식 그대로 다시 만들었습니다 — 1쪽은 건물의 표시(대지위치·지번·도로명주소·면적·주구조·주용도·층수·건폐율·용적률 등)와 건축물 현황(층별개요 실데이터)·소유자 현황(일반) 또는 건축물 현황 2단(집합), 2쪽은 건축관계자·주차장·승강기·인허가 시기·인증/구조/내진설계·변동사항입니다",
    "공공 API가 주지 않는 칸은 빈칸·가짜 값 없이 ‘미제공’으로 표시하고 직인·담당자·발급일·증명 문구는 넣지 않았습니다. 종이 안은 다크모드에서도 흰 종이+검정 선/글씨이며 ‘참고용 · 법적 효력 없음’ 배지·대각선 워터마크·면책 안내만 둡니다",
    "인쇄(🖨️ 인쇄 / PDF 저장)는 A4 가로(297×210mm, 여백 0) @page 규칙을 인쇄하는 동안에만 넣고 afterprint에서 회수하며, 건축물대장 1쪽·2쪽은 페이지 나눔으로 2장에 깔끔히 출력됩니다(모달 안에서는 가로 스크롤 래퍼)",
    "자산 버전을 2026.12.29.1로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.28.8", date: "2026-12-28", title: "토지/건물 비율 막대 복구 — 추정가 카드 아래 토지·건물 분리 추정 다시 표시", items: [
    "추정가 카드의 금액·면적 줄(.val-hero-sub) 바로 아래에 토지 / 건물 분리 추정 상자(비율 막대·토지/건물 추정금액·비율)를 다시 표시합니다. 순수 토지는 ‘토지 100%’ 한 줄 안내, 공동주택처럼 분리 추정이 없는 물건은 표시하지 않습니다. 추정가 범위·경고 박스는 넣지 않아 메인 카드는 깔끔한 모습 그대로이며, 신뢰도 배지·산정 기준 팝업·최근 실거래 카드도 그대로 유지합니다",
    "자산 버전을 2026.12.28.8로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.28.7", date: "2026-12-28", title: "첫 조회 속도(실거래·비교사례 병렬 조회) · 토지대장·건축물대장 공적 서식 보기 + 인쇄 백지 버그 수정 · 산정 기준 글꼴 통일 · 행위제한 카테고리 접기/컬러 칩 · 최근 실거래 카드와 추정가 비교 설명 · 관리자 따라하기 노출 ON/OFF", items: [
    "첫 조회(③ 실거래 · 비교사례) 속도 개선 — 추정가 탭에 쓰지 않는 상가 목록을 먼저 읽지 않고, 직방 단지 조회·핀테이트 필지거래·주변 실거래·콘마켓 유사거래처럼 서로 기다리던 외부 호출을 동시에(병렬) 받습니다. 직방 주변 단지 목록은 한 조회에서 한 번만 불러옵니다",
    "진행창 3단계 이름을 실제 동작에 맞게 ‘③ 실거래 · 비교사례’로 바꿨습니다 (매물은 탭을 열 때 지연 로드)",
    "[📄 토지대장 보기]·[📄 건축물대장 보기]를 정부24 토지(임야)대장 · 세움터 건축물대장의 공적 서식 순서(토지의 표시 / 소유자 / 개별공시지가 / 변동사항, 건물의 표시 / 층별 현황 / 변동사항·소유자)로 정리해 보여 줍니다. 실제 데이터가 없는 칸은 빈칸·가짜 값 없이 ‘공공 API 미제공’·‘건축물대장 미기재’·‘정부24·세움터 원본 확인’으로 표시합니다",
    "인쇄/PDF 저장 백지 버그 수정 — 분석 리포트·법정서식의 인쇄 숨김 규칙을 각자의 인쇄 모드에서만 적용되게 분리하고, 대장 인쇄는 A4 세로(여백 10mm)로 대장 모달의 모든 글자가 보이도록 명시했습니다",
    "‘추정가 산정 기준’ 팝업의 산식(.vi-formula) 글꼴을 고정폭 대신 본문 글꼴(Pretendard)로 통일했습니다",
    "행위제한 탭을 카테고리별 접기/펼치기로 정리 — 제목 줄에 ‘가능 N · 조건부 N · 불가 N’ 건수 요약을 보여 주고, 펼치면 시설이 O(초록)·△(노랑)·X(빨강) 콤팩트 컬러 칩으로 가로로 감겨 스크롤이 짧아집니다. 검색·필터 시 매칭 항목이 있는 카테고리만 자동으로 펼쳐지며 검색창 고정·스크롤 튐 방지는 그대로 유지합니다",
    "‘대표 거래·매물가’ 카드를 ‘최근 실거래’ 카드로 개편 — 최신 거래의 연월·유형(매매/전세/월세)·면적·층·호실/지분 여부를 보여 주고, 누르면 실거래 탭으로 이동합니다. 매매 거래면 ‘2021.05 실거래 3.3억 → 현재 추정 4.6억 (+39% · +1.3억)’ 비교 줄을 붙입니다",
    "‘추정가 산정 기준’ 팝업에 ‘최근 실거래 → 현재 추정가, 왜 달라졌나요?’ 요약 카드 추가 — ① 공시지가 변동 ② 주변 시세 배수 차이 ③ 건물 감가·연식 반영을 실제 수치로만 분해하고, 없는 값은 ‘미제공’으로 표시합니다",
    "관리자 콘솔(/admin) ‘⚙️ 기능 설정’ 탭에 ‘따라하기(BibiTour) 사용자 노출’ ON/OFF 토글 추가 — 기본값은 OFF(숨김)이며, 켤 때만 매물분석·매물관리의 모든 ▶ 따라하기 버튼과 첫 방문 자동 투어가 보입니다",
    "자산 버전을 2026.12.28.7로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.28.6", date: "2026-12-28", title: "건물 탭 아코디언 개편 · 추정가 신뢰도 배지 · 유형별 맞춤형 매물 등록 창", items: [
    "건물 탭을 기존 화면 순서 그대로 아코디언으로 개편 — ① 건축물 대장 요약 ② 건축 이력·리모델링 ③ 동별/층별 현황(층별현황·입점 업체) ④ 공동주택 적정 매매·전세·월세 시세 ⑤ 층별 적정 보증금·월세·권리금 추정 ⑥ 등기부등본. 토지 탭과 같은 아코디언 디자인을 쓰고 제목을 누르면 펼치기/접기, 열림 상태는 필지별로 기억합니다(기본 모두 펼침)",
    "추정가 제목 옆에 짧은 신뢰도 배지 1개 추가 — 경고 없음+표본 충분은 초록 ‘신뢰 높음’, 일반 추정·호실 거래 참고는 파랑 ‘신뢰 보통’, 특수 지목·초소형 필지·비교사례 부족·배수 괴리 등 신뢰도 경고가 있으면 주황 ‘신뢰 낮음’. 배지를 누르면 기존 산정 기준(!) 팝업이 바로 열려 사유와 신뢰구간을 확인할 수 있고, 메인 카드는 깔끔한 모습 그대로입니다",
    "매물 등록·수정 창을 부동산 유형별 맞춤 입력으로 개편 — 토지는 대지면적·거래 조건만 보이고 건물 관련 항목(공급/연면적·사용승인일·총층수·전용면적·층·호실·관리비·위반/미등기·주차·방향·방/욕실)은 숨김. 입주가능일은 토지에서 ‘인도·잔금 가능일’로 바뀝니다. 상가·공장/창고는 방/욕실 수와 주택 관리비 세부 비목을 숨기고 방향은 ‘출입구 기준’, 등기부 안내는 통건물이면 ‘선택한 주소를…’, 호실을 고르면 ‘선택한 주소·층·호실을…’로 바뀝니다",
    "아파트·오피스텔·연립/다세대는 전용·공급면적·관리비(정액 월 10만원 이상 세부 비목)·입주가능일·위반/미등기·주차·방향(주실 기준)·방/욕실 수를 그대로 유지하고 등기부 안내는 ‘선택한 주소·동·층·호실을…’, 단독/다가구는 전유부 층·호실 드롭다운만 빼고 주소 기준 안내로 맞췄습니다",
    "유형을 잠깐 바꿨다 되돌려도 입력해 둔 값은 그대로 보존되고, 광고 문구 생성·표시광고 체크리스트도 유형에 맞는 항목만 쓰고 숨긴 항목을 요구하지 않습니다",
    "매물 등록 창의 ‘등기부 열람 ↗’ 버튼을 연결 — 선택한 주소(·층·호실)를 클립보드에 복사하고 인터넷등기소를 엽니다",
    "매물 등록 ‘▶ 따라하기’에 물건 종류별 맞춤 입력·면적·관리비 단계를 추가 — 현재 유형에서 숨겨진 필드는 자동으로 건너뛰고 보이는 다음 단계로 이어집니다",
    "자산 버전을 2026.12.28.6으로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.28.5", date: "2026-12-28", title: "대장 요약본(토지대장·건축물대장 A4/PDF) + 정부24·세움터 바로 열기 · Pretendard 웹폰트 실연동 · 토지이용계획의 사업성 블록 제거 · 행위제한 검색 스크롤 튐 수정", items: [
    "토지 탭 ‘토지대장 정보’ 아코디언에 [📄 토지대장 요약본] + [정부24 바로 열기(주소 복사)] 버튼 추가 — 소재지(지번·도로명)·고유번호(PNU)·지목·면적(㎡·평)·용도지역·지구·구역·개별공시지가(최근 연도·변동 추이)·토지소유정보(소유구분·공유인수·소유권 변동일자·원인·거주지구분)를 실데이터로 채운 참고용 A4 요약본을 모달로 보여 주고 [🖨️ 인쇄 / PDF 저장]으로 A4 세로 출력합니다",
    "건물 탭 ‘건축물 대장 요약’ 카드에 [📄 건축물대장 요약본] + [세움터 바로 열기(주소 복사)] 버튼 추가 — 소재지·건물명·주용도·구조·대지면적·건축면적·연면적(㎡·평)·건폐율·용적률(미기재 시 ‘건축물대장 미기재’)·규모(지상/지하 층수)·세대·가구수·주차대수·사용승인일과 층별 현황 표를 보여 줍니다. 건축물대장이 없는 순수 토지 필지는 요약본 버튼 대신 안내만 표시합니다",
    "요약본 상단·하단에 ‘참고용 요약본 · 법적 효력 없음 (공적 발급은 정부24·세움터 이용)’ 면책 문구를 눈에 띄게 표시하고, 공통 모달 규칙(배경 클릭·Esc 닫힘 금지, 통일 × 버튼, PC 크기조절)을 따릅니다",
    "[정부24 바로 열기]/[세움터 바로 열기]를 누르면 필지 지번 주소를 클립보드에 자동 복사(HTTPS clipboard API + 구형 폴백)하고 ‘주소가 복사됐어요. 열린 창에 붙여넣으세요!’ 안내 토스트를 띄운 뒤 정부24 토지(임야)대장 발급 페이지(https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000026)·세움터 건축물대장 발급 페이지(https://www.eais.go.kr/moct/bci/aaa02/BCIAAA02L01)를 새 탭으로 엽니다",
    "지연 로딩 .19 연동 — 요약본을 열 때 아직 안 불러온 토지·건물 탭 데이터를 ensureParcelTabsLoaded로, 토지 탭은 토지이용계획(ensureLandPlan)까지 자동으로 먼저 불러와 빈 값 없이 채웁니다",
    "Pretendard 웹폰트 실연동 — Pretendard Variable 동적 서브셋 CDN(cdn.jsdelivr.net · v1.3.9)을 index.html·manager.html·admin.html에 preconnect + stylesheet로 불러오고, map.css·manager.css·help_bot.css·admin.html·i18n.js의 font-family 맨 앞에 'Pretendard Variable', Pretendard를 배치했습니다(고정폭 monospace는 유지)",
    "토지 탭 ‘토지이용계획’ 아코디언에 잘못 들어가 있던 신축 가능 규모·예상 건축비(사업성 분석) 블록을 제거 — 용도지역·건폐율·용적률·토지이용 규제와 [행위제한 보기 →] 버튼만 깔끔하게 남겼습니다(사업성 분석 팝업에서는 그대로 표시)",
    "행위제한 탭 시설명 검색 스크롤 튐 수정 — 검색창·필터 영역을 상단 고정(position: sticky)하고 #actList에 overflow-anchor: none과 검색 중 최소 높이를 유지해 글자를 입력·삭제할 때 스크롤이 출렁이지 않습니다. 입력값이 있을 때만 우측 지우기 × 버튼을 보여 주고, 쉼표·공백 다중 검색(예: 학원, 교습소)을 지원합니다",
    "자산 버전을 2026.12.28.5로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.28.4", date: "2026-12-28", title: "탭별 지연 로딩 + 필지별 메모리 캐시 — 추정가 탭 먼저 빠르게 열고 토지·건물·실거래·유사거래·매물·행위제한은 탭을 누를 때 조회", items: [
    "매물분석(/map) 첫 조회를 경량 모드(lazy=1)로 바꿔 추정가 탭에 꼭 필요한 자료(좌표·필지 경계·주소·PNU·부동산 유형·공시지가 1줄·실거래/유사거래 비교사례·추정가·대표 거래·매물가)만 먼저 가져옵니다",
    "토지 탭 상세(토지소유정보·토지이용계획 조례·행위제한)·건물 탭 상세(건축 이력·층별 입점 업체·전유부 호실·상가 적정 시세)·매물 탭(직방 매물)·유사거래 탭(공동주택 전·월세 보강)은 그 탭을 처음 열 때 전용 API(/api/parcel_tab)로 그 탭 데이터만 지연 조회합니다",
    "아직 안 불러온 탭을 처음 누르면 깔끔한 로딩 스켈레톤이 먼저 보이고, 데이터가 도착하면 그 탭만 바로 그립니다 — 실패하면 '다시 불러오기' 버튼을 보여 줍니다",
    "같은 필지 안에서 다른 탭을 갔다가 다시 돌아오면 재조회 0건으로 즉시 표시됩니다(필지별 메모리 캐시). 추정가 산정·대표 거래가에 이미 쓴 실거래·유사거래 목록은 아파트 등 공동주택에서 캐시를 그대로 재사용해 중복 호출이 없습니다",
    "필지 ↻ 새로고침을 누르면 해당 필지의 탭 캐시를 비우고 현재 보고 있는 탭부터 refresh=1로 최신 데이터를 강제 갱신합니다",
    "다른 필지로 빠르게 전환해도 이전 필지의 늦게 도착한 지연 응답이 화면을 덮어쓰지 않습니다(요청 토큰·PNU 가드)",
    "세금 계산·사업성 분석·분석 리포트·부동산 유형 안내(!) 팝업은 아직 안 불러온 탭 데이터가 필요하면 해당 탭을 자동으로 먼저 1회 불러온 뒤 열어 빈 값이 없습니다",
    "유형 미확인·기타 비거래 시설은 추정가·유사거래·매물·사업성 호출을 아예 하지 않고 토지·건물만 필요할 때 불러옵니다",
    "탭별 지연 전용 API(/api/parcel_tab)에도 로그인 잠금(미인증 401)을 적용하고 기존 /api/lookup은 100% 하위호환 유지합니다",
    "자산 버전을 2026.12.28.4로 일괄 갱신했습니다"
  ] },
  { ver: "2026.12.28.3", date: "2026-12-28", title: "13건 수정 + 공통 모달 CSS 분리 — 추정가 500m 원·매물 선택 위치 튐·PC 팝업 폭 복원·설정 창 고정 높이·배경/Esc 닫힘 금지·통일 × 버튼·따라하기 6개 창·유형 안내 3가지·유형 미확인 숨김·토지 4단 아코디언·추정가 카드 깔끔화", items: [
    "추정가 탭 지도에 비교사례 반경 500m 점선 원 표시 — 다른 탭으로 이동하면 바로 사라집니다",
    "매물관리 ‘전체’를 본 뒤 매물을 누를 때 지도 위치가 튀던 버그 수정 — 지도 확대 수준(레벨 1)을 먼저 맞춘 뒤 중심을 옮기도록 순서를 바꿨습니다(focusListing · 모바일 지도 탭 복귀)",
    "PC 팝업 기본 폭 복원 + 마우스로 96vw까지 늘리기 — 설정·매물 등록·광고문구 680px, 삭제 확인 340px, 계약 해지 400px, 법정서식·사업성 780px, 리포트 980px, 추정가·유형 안내 480px 등 원래 폭으로 돌아왔습니다. 설정 창은 탭(사무소 정보·내 계정·업데이트 이력)을 바꿔도 높이가 그대로이고 안쪽 내용만 스크롤됩니다",
    "공통 모달 CSS(common_modal.css) 분리 — 매물분석·매물관리·관리자 모두 공통 로드. 모달 기본 틀·고정 헤더/푸터·스크롤·PC 크기조절을 한 곳에서 관리합니다",
    "모든 팝업(매물분석·매물관리·관리자·리포트·보관함·세금·사업성·설정·매물 등록·법정서식·광고문구·우편번호·로드뷰·비교사례 지도·날짜 선택 등)은 바깥(배경) 클릭과 Esc 키로 닫히지 않습니다 — 헤더 × / 닫기 / 취소 버튼으로만 닫힙니다",
    "모든 팝업 우측 상단 닫기 버튼을 같은 디자인의 × 버튼(.modal-x-btn · aria-label=닫기)으로 통일 — 작은 폰(360~390px)에서도 36px 정사각 터치 영역으로 누르기 쉽습니다",
    "‘▶ 따라하기’ 버그 수정: 설정 창에서 누르면 설정 단계 뒤에 매물 등록 따라하기가 이어 붙던 문제 → 이제 그 팝업 안의 입력 단계만 독립 실행하고 끝납니다. 설정(사무소 정보 탭 자동 이동 → 검색 → 선택 → 저장), 매물 등록, 확인·설명서·거래계약서, 분석 리포트, 세금 계산, 사업성 분석 6개 창 모두 실제 입력칸으로 스크롤·포커스 이동하며 다음 단계로 자동 진행합니다. 분석 리포트 창에 ▶ 따라하기 버튼 새로 추가",
    "‘!’ 부동산 유형 안내 팝업 개편 — 전체 유형 목록과 ‘전체 유형 판별 기준 보기’를 빼고 ① 현재 판정한 유형 ② 이 필지 판정 이유(건축물대장 주용도·층별 용도와 면적 비율·지목·대지면적) ③ 이 필지 자료 근거(실거래·주변 유사거래·추정가·매물 출처와 건수)만 보여 줍니다",
    "유형 미확인(및 기타 비거래 시설) 필지에서는 추정가·유사거래·매물·사업성 분석·적정 시세 자동 분석을 숨기고 안내 한 줄만 표시합니다 — 토지·건물(건축물대장)·이 필지 직접 실거래는 그대로 보여 줍니다",
    "건폐율·용적률 건축물대장 미기재 문구를 ‘건축물대장 미기재’로 간결하게 정리했습니다",
    "토지 탭을 4단 아코디언으로 개편(제목 클릭으로 펼치기/접기): ① 토지대장 정보 ② 공시지가 추이 ③ 토지이용계획(용도지역·지구·구역·건폐율/용적률·신축 가능 규모·행위제한 안내) ④ 토지 등기부 정보(공통 RegistryUI) — 어려운 법령·개발 용어 문구를 쉬운 말로 정리했습니다",
    "대표 거래·매물가를 토지 탭에서 추정가 탭(주변 비교사례 바로 위)으로 이동 — 상가·건물이 섞인 매매가가 땅값으로 오해되지 않게 했습니다",
    "추정가 탭 메인 카드 초깔끔화 — 범위(하한~상한)·계산 방식(적산법 등)·긴 ⚠ 경고 배지/박스·토지/건물 분리 추정을 메인에서 빼고 산정 기준(!) 팝업 안으로 옮겼습니다. 메인 순서는 단일 추정가 숫자 + ! → 대표 거래·매물가 → 주변 비교사례입니다",
    "매물 등록 ‘조회’ 버튼을 누를 때 제목·특징·비공개 메모 자동 초안과 유형 추정이 건너뛰어지던 버그 수정(클릭 이벤트가 인자로 넘어가던 문제) — 따라하기대로 조회 → 가격 → 저장까지 한 번에 완료됩니다"
  ] },
  { ver: "2026.12.28.2", date: "2026-12-28", title: "부동산 유형(prop_kind) 판별 전수 점검·수정 + 추정가 정확도 개선 — 층별 면적 과반 세분·‘동N가’ 지번/PNU·특수 지목 보류·경고 배지·노후 감가·최근 거래 가중", items: [
    "부동산 유형 판별 전수 점검: ① 층별 주용도를 중복 제거 목록이 아닌 실제 층 면적 가중 과반(50% 초과)으로 판정 — 업무시설·공동주택 건물이 오피스텔/연립·다세대로 제대로 세분(역삼동 719-24, 동교동 159-6, 봉산동 50, 둔산동 1405, 치평동 1238-1, 부전동 394-34)",
    "② 기타용도 문자열에 ‘오피스텔’이 섞여 있으면 무조건 오피스텔로 덮어쓰던 것 수정 — 층별 아파트 과반(중동 1199-4)은 아파트 유지, 건물명이 오피스텔인 혼합 건물(성수동1가 13-163)만 오피스텔",
    "③ ‘성수동2가’·‘수성동3가’·‘동인동1가’의 ‘N가’를 번지로 잘못 읽던 지번 정규식 수정 — 토지이음 PNU가 다른 동으로 샜던 성수동2가 302-21 등 9건 토지정보(지목·용도지역·공시지가) 복구, get_bcode_for_address의 ‘일산동구’→‘일산동’ 오인도 수정",
    "④ 주소 지번과 지오코딩 PNU가 다르면 주소 지번 기준으로 PNU를 보정하고, 핀테이트 건물 지번이 필지와 다르면 붙이지 않음 — 범어동 665-3·642-1에 이웃 678-3 초등학교 건물이 붙던 오매칭 수정(665-3→아진아파트, 642-1→토지)",
    "⑤ 학교(교육연구시설+초·중·고·대학교)는 상업·업무로 단정하지 않고 ‘기타’로 표시, 상가주택은 주거·상가 면적이 둘 다 연면적 5% 이상일 때만 배지(업무 빌딩 19층 중 66.7㎡ 주거 1실 오분류 수정), 판별 근거(prop_kind_basis)를 API·유형 안내 팝업에 노출",
    "특수 지목: 지목이 도로·구거·하천·유지·제방·철도용지·수도용지·공원·광장·묘지·사적지인 토지는 추정가를 보류(역삼동 693-40 +376% 등); 전·답·과수원·임야 등은 ‘특수 지목 참고’ 경고 + 넓은 신뢰구간",
    "추정가 신뢰도 경고 배지: 초소형 필지(20㎡ 미만, 동교동 180-6), 비교사례 5건 미만(조곡동 82-68), 당해 필지 최근 거래의 공시지가 배수가 동네 중앙값과 ±50% 이상 다르면 ‘특수 가치 · 동네 평균 대비 배수 차이 큼’ 배지 + 신뢰구간 ±40% 확장(사직동 98-11 등), 집합건물 호실 거래에는 ‘호실 거래 · 필지 전체 추정가와 비교 불가’ 배지",
    "노후 건물(사용승인 30년+) 잔존가치를 지수감가(반감기 25년 · 최소 5%)로 더 빠르게 감가 — 백테스트 노후 21건 MdAPE 35.3%→15.6%, 전체 13.2%→12.0%",
    "공동주택(아파트·연립·다세대·오피스텔) 최근 거래 가중: 24개월 내 2건 이상이면 그 창 사용(부족 시 60개월→최근 8건), 이상치 기준·중앙값·사분위를 반감기 18개월 가중 중앙값으로 — 백테스트 33건 MdAPE 5.2%→2.1%"
  ] },
  { ver: "2026.12.28.1", date: "2026-12-28", title: "6건 수정 — 로그인 필수 잠금·분석 리포트(매물분석 중심)·30일 임시 보관함·설정 사업자번호 제거·토지소유정보 정리·따라하기 개편·팝업 크기조절", items: [
    "매물분석(/map) 로그인 필수 잠금: 미로그인 /map 요청은 / 로그인 화면으로 이동(로그인 후 ?next= 로 복귀). 공적자료 조회·분석 API(/api/lookup·lookup_stream·quick_parcel·addr_suggest·mortgage_rates·exclusive_dong·land_ownership·trades·land_act·ordinance·law_search·land_plan_detail·parcel_polygon·tile·map_image·legal_place·broker_suggest·broker_search·biz_status·registry-pdf·analysis_reports)는 미인증 시 401 login_required. /healthz·/·정적 자산·인증 API 는 공개 유지",
    "분석 리포트를 공통 모듈(report_ui.js/css)로 분리해 매물분석(/map)에서도 사용: 사이드바 📊 분석 리포트·📁 리포트 보관함 버튼 추가. PDF 저장/인쇄는 서버 저장 없는 로컬 인쇄, ‘임시 보관 (30일)’은 user_id + PNU 기준 analysis_reports 저장(30일 뒤 자동 삭제). 보관함에서 열기·매물 등록·삭제, 매물 등록 창에서 이 필지 임시 리포트 자동 감지 배너(이어서 연결) → 매물 저장 시 자동 link(만료 해제·영구 보관). Supabase 테이블 미생성 시 SQLite 안전 폴백(supabase_schema.sql DDL 안내)",
    "설정 → 사무소 정보의 사업자등록번호(국세청 상태조회) 칸 제거 — 거래계약서 안 매도인·매수인 생년월일/사업자번호 체크섬과 /api/biz_status 는 유지",
    "토지 탭 토지소유정보 정리: 브이월드 공유인수 합계에 줄 수(row_count) 반영(사직동 98-8 ‘2명 공유’ 표시), 중복 ‘공유자 수’ 라벨 제거, 표시를 ‘N명 공유 / 단독 소유’로 정리, 기술적 자료원·기준일 문구 삭제 후 ‘※ 참고용이며 실제 소유권은 등기부로 확인하세요.’ 한 줄만 표시",
    "체험형 ‘사용법 따라하기’ 개편: 설정·매물 등록·세금 계산·사업성 분석·확인·설명서·거래계약서 모달 헤더에 ▶ 따라하기 버튼 추가(그 모달 전용 단계별 투어 즉시 실행). 도움말 따라하기는 사무소 정보가 없으면 설정 창을 자동으로 열어 설정 투어부터 진행. 단계마다 실제 스크롤·포커스·완료 감지(소재지 → 조회 → 가격 → 저장, 사무소 검색 → 선택 → 저장 → 닫기)",
    "모든 팝업창(모달) 마우스 크기조절 지원(PC 화면) + 크기조절 드래그 후 모달 바깥에서 마우스를 떼면 창이 닫히던 버그 수정 — 배경 클릭 닫힘은 pointerdown·mousedown·click 의 target 이 모두 배경 자체였을 때만 닫는다"
  ] },
  { ver: "2026.12.27.15", date: "2026-12-28", title: "7건 수정 — PPT형 PDF 분석 리포트·토지소유정보 연동·라이트 제목 입체 그림자·따라하기 확장·위치 추적·주소 자동완성 중복 제거·사무소 검색 초고속화", items: [
    "매물관리 PPT형 PDF 분석 리포트 추가: 대상 6종(매도자 · 매수자(투자/사업성 체크) · 임대인 · 임차인 · 공동중개 · 세무 상담) 선택 → 대상별 맞춤 입력 모달 → 가로형(16:9) PPT 슬라이드 미리보기 → 인쇄(‘PDF로 저장’)로 PDF 생성. 등기부가 필요한 대상은 공통 RegistryUI(registry_ui.js/css)를 그대로 재사용하고, 공동중개용 리포트는 집주인 연락처·비공개 메모·등기부 개인정보를 생성 단계에서 제외",
    "매물 목록 카드와 매물 상세 하단에 ‘📊 리포트’·‘📊 분석 리포트’ 버튼 추가 — 공적자료(토지·건물·공시지가·추정가·실거래·유사거래)는 /api/lookup으로 자동 채움(매물관리→매물분석 분석 결과를 그대로 리포트로)",
    "토지 탭 ‘토지소유정보’ 연동: 브이월드 국가중점 API getPossessionAttr(기존 VWORLD_API_KEY)로 소유구분·소유권변동일자·소유권변동원인·공유인수·거주지구분 표시(개인 실명은 미공개 안내). 지목이 도로인 필지는 국·공유지/개인 사도 판별 배지 표시. 키 누락·timeout·실패 시 live_cache(성공 30일·빈 응답 6시간)와 안내 폴백으로 /api/lookup 전체가 깨지지 않음",
    "라이트 모드 제목성 글자(딥 네이비 #1E3A5F)에 미세 3D/그림자(text-shadow) 적용 — 매물분석(map.css)·매물관리(manager.css)·관리자(admin.html) 공통, 다크 모드는 기존 스타일 유지",
    "체험형 ‘사용법 따라하기’(BibiTour) 확장: 설정 창 풀 동선(사무소명 입력 → 브이월드 검색 선택 → 사업자번호 상태조회 → 저장)에 설정 창 ‘사업자등록번호 상태조회’(국세청 /api/biz_status) 추가, 주요 입력 창(매물 등록 · 세금 계산 · 사업성 분석 · 확인·설명서 · 거래계약서) 열림 시 한 줄 액션 말풍선 + 실제 입력/클릭 완료 감지 자동 진행 가이드 추가",
    "BibiTour 스포트라이트·말풍선 실시간 위치 추적 수정: 창 resize · 페이지/모달 내부 스크롤(window+scroll capture) · visualViewport · ResizeObserver · rAF 스로틀 + 180ms 위치 드리프트 검사로 스크롤·창 크기 변경·모달 이동에도 타깃에 밀착 추적",
    "주소 자동완성(/api/addr_suggest) 중복 제거: 시도 약칭↔정식명 통일·괄호 부기/번지/공백 제거·PNU 정규화 키로 같은 주소는 1줄만(예: ‘부산 동래구 사직동 98-8’과 ‘부산광역시 동래구 사직동 98-8’ 중복 제거). 매물관리 지도 검색창·매물 등록 소재지 입력창에도 동일한 /api/addr_suggest 실시간 자동완성(130ms 디바운스·키보드 이동·최근 검색) 적용",
    "중개사무소 자동 검색 초고속화: broker_index에 SQLite FTS5 문자 2-gram(bigram) 색인 추가(사무소명·대표자명·종사자명 부분 일치), 자동완성(/api/broker_suggest)은 로컬 색인만 즉시 반환(live 폴백 차단), 수동 검색(/api/broker_search)은 로컬 0건일 때만 data.go.kr live 조회. 색인 상태 COUNT(*) 15초 캐시",
    "참고: ‘사직동 산 14’ 건축물대장 오매칭(산 구분 pnu[10]=='2') 수정은 새벽 백테스트 배포(7c9e464)에 이미 반영되어 본 버전은 회귀 확인만 함"
  ] },
  { ver: "2026.12.27.14", date: "2026-12-27", title: "9건 수정 — 사업성 분석 창 확대·✕ 전용 닫힘·등기부 위로·알약 버튼·금액 콤마·사직동 1041 호실 복구·체험형 따라하기·매물관리 첫 지도 맞춤·주소 실시간 자동완성·사무소 검색 속도", items: [
    "사업성 분석 창 기본 너비 확대(560px → 780px, 좁은 화면은 96vw) — 배경 클릭·Esc 로는 닫히지 않고 오직 닫기(✕) 버튼으로만 닫힘(크기조절·최대화 유지)",
    "사업성 분석 창의 등기부등본(을구) 위젯을 일반 주택담보대출 섹션 바로 위로 이동",
    "'은행별 금리 보기' 버튼을 '조례 조문 보기'·'법령 근거·시행일'과 같은 알약/테두리(.ord-link) 버튼 디자인으로 통일(열림/닫힘 화살표 유지, 라이트·다크 대응)",
    "사업성 분석 창 금액 입력칸(주담대·토지대출·건축대출 금액)을 천 단위 콤마 실시간 포맷(type=text·inputmode=numeric)으로 전환하고 결과 금액 표시도 콤마 포맷으로 통일",
    "사직동 1041 아파트 호실 정보 복구: 전유부 동명을 원문('104동')→'동' 뗀 후보('104')로 자동 폴백 조회(초읍동 505 '1호동'은 원문 그대로) — 호실 0건 빈 응답은 7일 캐시하지 않고 캐시 키를 expos:v5·expos_dong:v6로 갱신",
    "'사용법 따라하기'를 게임식 체험형 인터랙티브 온보딩으로 개편: 말풍선 한 줄 안내 + 스포트라이트 구멍 안의 실제 요소를 직접 입력·클릭하면 실제 동작을 감지해 자동으로 다음 단계(설정 창 사무소 검색·선택·저장 → 빈 매물관리에서 매물분석 이동 → 주소 조회·탭 전환·세금 계산·사업성 분석 체험 → 매물관리 첫 매물 등록)",
    "매물관리 첫 진입 지도 위치 3단 자동 맞춤: 매물 있으면 전체 버튼처럼 모든 핀 보기 → 매물 0건이면 등록한 중개사무소 주소 가운데(level 4) → 사무소 미등록이면 기본값 '부산광역시 동래구 사직동 98-8' 가운데",
    "매물분석 주소 검색창 실시간 자동완성 추가: 입력 130ms 디바운스로 /api/addr_suggest 호출(병렬 조회·10분 캐시·최대 500건·상위 8건, AbortController 이전 요청 취소) — 최근 검색(0ms) + 지번·도로명·장소 추천, ↑/↓·Enter·클릭 선택 즉시 조회, Esc·바깥 클릭 닫힘",
    "설정의 중개사무소 자동 검색 속도 개선: 서버 인메모리 캐시(TTL 10분·최대 500건)와 실시간 API 병렬 조회·타임아웃 단축, 프론트 디바운스 150ms + AbortController 이전 요청 취소"
  ] },
  { ver: "2026.12.27.13", date: "2026-12-27", title: "게임식 스포트라이트 사용법 따라하기 튜토리얼 · 도움말 챗봇 Q&A 21개 대폭 보강(설정·사무소·매물관리·화면·계정·서식)", items: [
    "게임식 스포트라이트 '사용법 따라하기' 튜토리얼 추가(매물분석 · 매물관리 공용): 화면을 어둡게 덮고 가리키는 버튼에 빛나는 펄스 링을 띄우는 말풍선 카드(BB 캐릭터 아바타) — 단계 표시(1/N)·진행 바·이전/다음/건너뛰기/완료·키보드 ←/→·Esc 닫기·폰(≤640px) 위치 자동 보정, 라이트는 딥 네이비 · 다크는 골드 테마",
    "매물분석 따라하기 10단계: 주소 검색 → 7개 분석 탭 → 세금 계산 → 사업성 분석 → 평↔㎡ → 밝게/어둡게 → 폰/PC 보기 → 도움말 → 네이버 부동산·콘마켓 바로가기 → 완료",
    "매물관리 따라하기 11단계: 매물 등록 → 매물 검색 → 상태 필터 → 매물분석 바로가기 → 평↔㎡ → 밝게/어둡게 → 폰/PC 보기 → 4개 국어 → 설정(중개사무소 등록) → 도움말 → 완료",
    "첫 방문 1회 자동 실행(localStorage bibi_tour_done_map_v1 · bibi_tour_done_manager_v1) — 로그인 오버레이·조회 중·모달이 열려 있으면 자동 실행하지 않고 준비된 뒤에만 실행, 타깃이 화면에 없으면 그 단계는 건너뜀",
    "도움말 창 헤더에 '▶ 사용법 따라하기' 버튼 추가 — 언제든 처음부터 다시 실행(첫 인사 카드에도 칩)",
    "도움말 챗봇 Q&A 29개 → 50개로 보강: 설정·중개사무소(설정 위치, 중개사무소 등록·수정, 브이월드 중개사무소·종사자 검색·국세청 사업자등록 상태조회, 프로필·명함·사무소 이미지) · 매물관리(매물 등록, 수정·삭제·사진, 검색·상태 필터·공개/비공개, 매물 상세 바로가기) · 화면·편의(밝게/어둡게, 폰/PC, 4개 국어, 업데이트 이력, 사용법 따라하기, 홈 화면 앱 추가 PWA) · 계정·관리자(카카오 로그인, 이메일 회원가입·인증번호, 로그아웃, /admin 관리자 콘솔) · 서식·인쇄·공유(확인·설명서 ①~⑮·인쇄/PDF, 거래계약서, 외부 링크 공유)",
    "도움말 주제 탭을 10개로 정리(추정가 · 면적·시세 · 세금·대출 · 등기부 · 사무소·설정 · 매물관리 · 화면·편의 · 계정·관리자 · 서식·인쇄·공유 · 기타) — 기존 29개 Q&A는 그대로 유지",
    "새 문구 4개 국어(한국어·영어·중국어·일본어) 번역 추가 — 튜토리얼 단계·버튼·도움말 주제 탭·새 Q&A 제목",
    "매물분석 필지 헤더 2줄 정리: 부동산 유형 배지(+ ! 버튼)의 오른쪽 끝을 ↻ 새로고침 버튼과 같은 선에 맞추고 도로명과 같은 줄에 배치 — 배지는 `부동산 유형:` 라벨(보조색·보통 굵기)과 실제 유형명(진한 강조색·굵게)을 구분해 표시하고, `!` 안내 버튼 색도 부동산 유형 배지와 동일(일반 파랑 accent · 상업·업무 amber · 미확인 border/ink-muted)하게 연동"
  ] },
  { ver: "2026.12.27.12", date: "2026-12-27", title: "오늘의 대기 12건 — 추정가 기준 팝업 보강 · 선택 필지 경계 하이라이트 · 유형 배지 복원 · 금감원 주담대·신축대출·ROE · 면적 라벨 · 전유부·평형 폴백 · 임시 핀 문구 · 반경 원 · 세금 팝업 다듬기 · 등기부 공통 모듈 · 무료 도움말 챗봇", items: [
    "추정가 산정 기준 팝업 보강: 비교사례 거리 조건(반경 500m 또는 동일 단지 우선)과 3가지 필터를 쉬운 말로 풀어 쓴 안내 카드 추가 — ① 급지 0.5~2배(공시지가 수준이 반값 이하·2배 초과인 이질 필지 제외) ② 배수 0.9~12배(가족 거래·급매·개발 호재 등 특수거래 제외) ③ 10㎡·2,000만원 미만 제외(자투리 땅·초소액 지분 거래 제외)",
    "유사거래·매물·비교사례 핀/리스트를 선택하면 해당 필지의 지적 경계를 핀과 같은 색 반투명 폴리곤으로 지도에 표시(메인 필지 파란 테두리는 유지) — 다른 항목 선택·탭 전환·새 조회 시 이전 하이라이트 제거, 실패하면 조용히 핀만 강조",
    "상단 '부동산 유형' 배지를 오른쪽 정렬로 옮기고 이전 색감 복원 — 기본 파란 accent(pill-toggle on 계열), 상업·업무는 주황(amber), 다크는 accent-soft로 라이트/다크 가독성 유지",
    "금감원 은행별 주택담보대출 금리 연동: Cloudtype에 FINLIFE_API_KEY를 11번째 환경변수로 추가하고 GET /api/mortgage_rates(금융상품통합비교공시 · 6시간 캐시 · 키 미설정/장애 시 안전 폴백) 추가 — 사업성 분석 팝업에 평균 금리 기본값(수정 가능)·'은행별 금리 보기' 목록(항목 클릭 즉시 금리 적용)·금감원 출처(이용약관 제9조 제4항)·등기부 을구 근저당권 채권최고액 참고 표시",
    "사업성 분석 신축 대출 분리 계산: 토지대출(LTV·금액·금리) + 건축대출(비율·금액·금리·공사기간, 기성고 평균 50% 이자)을 따로 입력해 총 사업비·건설기간 이자·자기자본·자기자본 수익률(ROE) 표시 — 금감원 공시에 토지·건축대출이 없음을 명시하고 실무 기본값(토지 LTV 50%·건축 공사비 80%·24개월) 직접 수정 가능",
    "잔여 면적 기준 라벨 전수 정리: 건물 단면도는 '층 면적'(직방 상가 매물은 '면적'), 단지 내 상가는 '연면적'·층별 '층 면적', 층별현황은 '층 면적'으로 통일 — 직방 상가 매물 원본에 전용·계약(공급) 구분이 없어 안내 문구를 추가(평↔㎡ 토글 연동 유지)",
    "초읍동 505 전유부 빈 응답 수정: 건축물대장 전유공용면적 API의 동명 매칭('1호동' 그대로 보내기)과 병렬 다중 페이지 조회로 호실을 살리고, 동별 캐시 키를 갱신 — 전유부가 없고 평형 정보만 있는 단지도 '공급 24평형 / 32평형' 평형 선택으로 적정 시세를 볼 수 있게 폴백 추가",
    "임시 핀 문구 변경: '위치 확인 중…' → '매물 분석 중...' (4개 국어 포함)",
    "지도 반경 점선 원(유사거래 500m·매물 700m) 표시 보장: 새 조회·탭 전환·지도 활성화 후 반경 원·배지를 다시 동기화하고, 원이 지도에서 빠졌으면 다시 붙임(다른 탭 이동 시 제거 유지)",
    "세금 계산 팝업 다듬기: 가로 폭 940px → 740px 슬림 구성(다소유자 표는 래퍼 안에서 가로 스크롤), '법령 근거·시행일' <details> 버튼을 '조례 조문 보기'와 같은 알약/테두리 버튼 스타일로 통일",
    "등기부등본 공통 모듈(registry_ui.js/css) 신설: 토지·건물 탭 · 세금 계산 · 사업성 분석 · 매물관리 매물 상세의 등기부 UI(업로드·드래그 앤 드롭·진행률 바·요약 칩·갑구/을구)를 100% 통일 — 매물분석 4곳은 한 곳에서 PDF를 올리면 즉시 연동(세금 계산 갑구 자동 입력·사업성 분석 을구 채권최고액 참고, sessionStorage 임시 저장), 매물관리는 Supabase 서버 저장과 '확인·설명서에 반영'·'등기부 삭제' 버튼 유지",
    "비비맵 무료 도움말 챗봇 추가: 상단 '도움말' 버튼(BB 캐릭터 아이콘)으로 열리는 말풍선 창 — 외부 AI 없이 비용 0원, 추정가·면적·시세·세금·대출·등기부·매물관리 22개 주제를 키워드·유의어로 검색해 답변 카드(요약·팁·후속 질문) 제공, 주제 탭·추천 질문 칩·다크/라이트 테마·ESC 닫기 지원",
  ] },
  { ver: "2026.12.27.11", date: "2026-12-27", title: "대기 7건 — 대표 주건축물 선정 · 면적 기준 라벨 · SSE 단계별 조회 · 조회 중 핀 정리 · 도로 제외 · 직방 매물 문구 · 세금 계산(양도세·취득세)", items: [
    "대표 주건축물 선정 기준 변경: 공동주택(아파트·연립·다세대) 우선 → 연면적 최대 → 세대수 최대 → 최신 사용승인일 (초읍동 505 — 옛 단독주택 대신 초읍우신그린피아아파트 1호동 기준, 아파트로 정상 판별)",
    "앱 전체 면적 표기에 기준 라벨 통일: 실거래·유사거래·매물은 '전용 ○○평/㎡'(토지는 '대지', 단독주택 연면적은 '연면적'), 매물은 '전용 ○○평 · 공급 ○○평'(상가 매물은 '면적'), 건물 탭은 '연면적 ○○평' — 평↔㎡ 토글과 연동",
    "조회 진행창을 실제 응답 단계별 SSE(/api/lookup_stream) 표시로 전환: ① 좌표·필지 경계 → ② 토지·건축물대장 → ③ 실거래·매물 → ④ 추정가 정리, 각 단계의 실제 소요 시간(구간·누적) 표시 — 스트림 오류·연결 중단 시 일반 /api/lookup JSON으로 자동 폴백(중지 버튼·refresh=1 유지)",
    "quick_parcel 로 새 좌표로 지도를 옮길 때 이전 필지의 핀(메인 마커·비교사례·유사거래·상가/매물 핀)과 반경 점선 원·배지를 즉시 제거하고 새 위치에 '위치 확인 중…' 임시 핀 표시 — 조회가 끝나면 정식 마커로 교체",
    "지목이 '도로'인 필지는 건축이 불가능해 사업성 분석을 계산하지 않고 '도로 필지는 건축이 불가능해 사업성 분석 대상에서 제외됩니다.' 안내만 표시",
    "매물 없음 안내 정확화: 직방 연동 유형(아파트·연립·다세대·오피스텔·단독주택·상가주택·상업·업무)은 '현재 등록된 직방 매물이 없습니다.', 토지·공장·창고는 '직방에서 ○○ 매물은 지원하지 않습니다. 네이버 부동산·콘마켓에서 확인하세요.'",
    "상단 '🧮 세금 계산' 버튼 추가 — 양도소득세 탭(양도가액 기본값=현재 추정가, 토지·건물 비율 자동, 등기부 갑구 OCR 소유자·지분·등기원인·등기접수일·거래가액 자동 반영, 1~6인 공동소유 분산 계산, 이월과세 10년 경고, 표준 세로 산출표+소유자별 열+합계+세후 실수령액) · 취득세 탭(유형 자동, 주택 수·조정대상지역·전용 85㎡ 초과 선택, 취득세+지방교육세+농어촌특별세 산출표) — 법제처 원문 조문·시행일 표시(참고용 추정치)",
  ] },
  { ver: "2026.12.27.10", date: "2026-12-27", title: "대기 5건 — 인근 상가 실거래 유사거래 이동 · 부동산 유형 통합+! 안내 · 상가 매물 문구·배지 · 반경 점선 원", items: [
    "실거래 → 🏪 단지 내 상가: 이 필지(단지)의 직접 상가 실거래만 표시하고 0건이면 빈 안내만 깔끔하게 표시 — 반경 500m 인근 상가 실거래 10건(지도 번호 핀·리스트↔핀 연동 포함)은 유사거래 → 🏪 단지 내 상가로 이동",
    "유사거래 탭에 아파트 [🏠 아파트 | 🏪 단지 내 상가] 서브탭 추가 — 🏪 단지 내 상가 선택 시 단지 인근 상가 실거래 10건과 지도 번호 핀을 표시하고 목록 클릭 ↔ 핀 강조를 연동",
    "부동산 유형 표시를 탭마다 반복 표시하던 것을 상단 필지 헤더(탭바 위)에 한 번만 표시하도록 통합 — 라이트는 딥 네이비(#1E3A5F), 다크는 기존 포인트색",
    "상단 부동산 유형 옆 ! 버튼: 앱이 판별·지원하는 전체 유형(아파트·연립·다세대·오피스텔·단독/다가구·상가주택·상업/업무·토지·공장/창고·기타·유형 미확인)의 판별 기준·자료 범위와 현재 필지의 판별 근거(주용도·층별 면적 비율·지목)를 안내하는 팝업(현재 조회 필지 유형 강조 · 닫기 버튼·ESC 지원)",
    "매물 탭 상가 매물 정리: 제목에서 동 이름 제거, 좌표 25m 기준으로 '이 필지 부근 · 주변 상가 매물 (직방 · 반경 700m)' 등 제목·설명을 구분하고 카드 배지를 '이 필지(추정)' / '주변 상가 · ○○m'로 표시(25m 안 매물 맨 위 정렬) — '정확한 필지 매물은 네이버 부동산·콘마켓에서 확인하세요' 문구 삭제",
    "지도 반경 점선 원: 매물 탭 직방 상가(반경 700m)·유사거래 탭 반경 500m 인근 실거래를 볼 때 현재 필지 중심에 얇고 반투명한 점선 원을 표시하고 지도 좌하단에 '반경 700m / 500m' 안내 — 다른 탭·다른 필지로 가면 즉시 제거",
  ] },
  { ver: "2026.12.27.9", date: "2026-12-27", title: "대기 3건 — 업데이트 이력 열림 강조·PC 여백 정리 · 관리자 중개사 이름·카카오 표시", items: [
    "⚙️ 설정 → 업데이트 이력: 파란 강조가 맨 위 최신 버전에 고정되어 있던 것을 '지금 펼쳐 둔 버전' 기준으로 변경 — 다른 버전을 클릭해 열면 테두리·버전 배지·배경 강조가 그 버전으로 깔끔하게 이동(다크·라이트 공통). 최신 버전에는 작은 '최신' 배지 표시",
    "업데이트 이력 PC 화면: 창 높이를 내용에 맞춰 줄이고(max 86vh) '이전 이력 더 보기' 버튼을 이전 버전 목록 바로 아래에 붙임 — 버튼이 너무 아래로 밀리고 그 밑에 빈 여백이 남던 문제 정리",
    "업데이트 이력: 최신 버전 항목을 스크롤 없이 한 번에 표시(최대 26vh, 항목이 많을 때만 스크롤) — '이전 이력 더 보기'로 3개씩 펼쳐도 창이 화면 밖으로 커지지 않고 이전 버전 박스 안에서만 스크롤(기존 아코디언·스크롤 동작 유지)",
    "관리자(/admin) 중개사 목록: 설정에 입력한 중개사명(broker_name)을 우선 표시 — 없을 때만 계정 이름/닉네임, 아바타 첫 글자·삭제 확인 문구도 같은 기준(두 이름이 다르면 이름 옆에 원래 이름을 작게 표시)",
    "관리자(/admin): 이메일이 없는 카카오 계정은 이름 아래에 'kakao #회원번호'(provider_id)를 표시 — 사무소 등록 전에도 모든 카카오 사용자를 구분 가능",
  ] },
  { ver: "2026.12.27.8", date: "2026-12-27", title: "대기 메모 7건 — 지도 번호 핀(단지 내 상가·매물) · 실거래 0건 정리 · 상업·업무 유사거래 안내 · 조회 속도 · 새로고침 캐시 우회", items: [
    "실거래 → 🏪 단지 내 상가: 좌표가 있는 인근 상가 실거래를 지도에 번호 핀으로 표시하고, 목록 항목 클릭 ↔ 지도 핀 이동·선택을 연동 (다른 탭으로 가면 핀 정리)",
    "매물 탭: 직방 상가·아파트·주택 매물에 좌표(lat·lng·dist_m)를 내려 지도 번호 핀으로 표시 — 같은 단지 아파트 매물은 한 위치에 '×N' 배지로 묶음",
    "실거래 탭: 이 필지 실거래가 0건이면 인근 참고 거래로 폴백하지 않고 빈 상태 문구만 깔끔하게 표시 — '아래 유사거래·매물을 참고하세요'와 ※ 이하 출처·지번 마스킹 안내 문구 삭제",
    "유사거래 출처·안내(!) 팝업: 상업·업무는 국토교통부·콘마켓·핀테이트 모두 매매 실거래만 공개해 전·월세가 없다는 안내와 상가 임대 시세 참고처(건물·매물 탭 직방 상가 호가) 추가",
    "최초 조회 속도: 지도·필지 경계(quick_parcel)를 /api/lookup 과 기다리지 않고 동시에 출발시켜 지도를 먼저 표시 — 늦게 끝난 quick 결과가 lookup 결과를 덮어쓰지 않도록 토큰 가드 적용",
    "↻ 새로고침: /api/lookup?refresh=1 이 서버 캐시(공용 캐시·직방 캐시·지오코드 캐시)를 이번 요청만 우회해 새로 조회하고 최신 값으로 갱신",
  ] },
  { ver: "2026.12.27.7", date: "2026-12-27", title: "앱 아이콘·PWA — 비비맵 BB 아이콘으로 파비콘·홈 화면 아이콘·헤더 로고 교체", items: [
    "앱 아이콘·파비콘·PWA 홈 화면 아이콘을 새 비비맵 BB 아이콘으로 교체 (favicon 32·64, apple-touch-icon 180, icon 192·512, favicon.ico)",
    "매물분석·매물관리·관리자 화면의 헤더 브랜드 로고와 매물관리 로그인 카드 로고를 새 아이콘으로 교체",
    "PWA 매니페스트(manifest.json) 추가 — 홈 화면에 추가하면 전체 화면(standalone)으로 열리고 앱 이름은 '비비맵', 테마 색 #1E3A5F",
  ] },
  { ver: "2026.12.27.6", date: "2026-12-27", title: "대기 메모 4건 — 보기 전환 단일 버튼 · 라이트 제목 색 · 폰 버튼 위치 · 실거래/매물 탭 분리", items: [
    "매물분석·매물관리의 PC | 폰 2버튼 전환을 현재 상태를 보여 주는 단일 버튼(📱 폰 ↔ 🖥️ PC)으로 변경 — 면적단위(평)·밝게/어둡게 버튼과 통일된 모양, 누르면 반대 모드로 전환(저장 키·동작 유지)",
    "밝게(라이트) 모드의 제목·섹션 헤더·카드/모달 타이틀·브랜드 제목 글자색을 노란/골드에서 눈에 띄는 딥 네이비(#1E3A5F)로 통일 (다크 모드 색상은 그대로)",
    "매물분석 화면(폰 보기)에서 폰/PC 전환 버튼을 헤더의 밝게/어둡게 버튼 바로 뒤로 이동",
    "매물분석 탭을 추정가·토지·건물·실거래·유사거래·매물·행위제한 7개로 분리 — 실거래/매물 탭 안의 [실거래|매물] 서브탭을 없애고 실거래·매물을 각각 독립 탭으로 배치(아파트 [🏠 아파트|🏪 단지 내 상가] 전환·sticky 헤더·필터 유지)",
  ] },
  { ver: "2026.12.27.5", date: "2026-12-27", title: "2단계 소스 정리 (map.js·manager.js 및 백엔드 모듈 분리, 기능 동일)", items: [
    "매물분석(index.html)·매물관리(manager.html) 인라인 스크립트를 외부 JS(map.js · manager.js)로 분리 — 화면·동작 변경 없음",
    "서버 app.py에서 건축물대장·건축 인허가(building_api.py)와 입지·비선호시설·사업자 상태(legal_api.py)를 별도 모듈로 분리 — API·응답·캐시 동일",
  ] },
  { ver: "2026.12.27.4", date: "2026-12-27", title: "1단계 소스 정리 (CSS·OCR·직방 모듈 분리, 기능 동일)", items: [
    "매물분석(index.html)·매물관리(manager.html) 인라인 스타일을 외부 CSS(map.css · manager.css)로 분리 — 화면·동작 변경 없음",
    "서버 app.py에서 등기부 OCR·파싱(ocr.py)과 직방 연동(zigbang.py)을 별도 모듈로 분리 — API·응답·캐시 동일",
  ] },
  { ver: "2026.12.27.3", date: "2026-12-27", title: "나대지 물건 유형 오분류 수정 · 사업성 분석 창 크기 조절·최대화", items: [
    "건축물대장이 없거나 건물 면적·층수가 0인 나대지를 지목이 '대'여도 '상업·업무'가 아닌 '토지'로 분류 (경기 평택시 용이동 662-8)",
    "매물분석 건물 탭: 건물이 없는 나대지에는 '층별 적정 보증금·월세·권리금 추정' 카드를 표시하지 않음 (서버 분류 + 화면 이중 차단)",
    "매물분석 사업성 분석 창: 마우스 드래그로 크기 조절 + 헤더에 ⤢ 최대화 / ⤡ 원래 크기 버튼 추가",
    "사업성 분석 창: 크기 조절 뒤 최대화·복원해도 화면 안에 고정되고 닫기·복원 버튼이 화면 밖으로 나가지 않음 · 닫았다 다시 열면 기본 크기",
  ] },
  { ver: "2026.12.27.2", date: "2026-12-27", title: "확인·설명서·계약서·매물분석 다음 23건 — 공적 기준 자동 계산·카카오 연동·전세가율 방식", items: [
    "① 구조: 건축물대장 구조(strct) 자동 입력 보강",
    "① 위반건축물 여부를 자유 입력에서 해당 없음/위반건축물/확인 불가 3지 체크박스로 변경",
    "② 기타확인 3항목(신탁·공동담보·갱신요구권 / 민간임대·의무기간·갱신요구권) 한 줄 배치",
    "③ /api/lookup 주소 파라미터 ?addr= → ?q= 오류 수정 + /api/land_act 연동으로 토지이용계획·공법상 규제 자동 입력",
    "④ 임대차 확인사항 원본 행 구조로 정리 + 법제처 원문 기준 최우선변제금 자동 계산·근거 표시",
    "등기부 PDF OCR 갑구 부기등기 민간임대주택·임대사업자 감지(미확인 시 '등기부상 기재 미확인')",
    "⑤ 입지조건 카카오 Local 자동 조회(지하철·버스·초중고·대형마트·종합병원) + 건축물대장 주차대수",
    "⑤ 입지조건 5항목 한 줄 배치(좁은 화면 자동 줄바꿈)",
    "⑥ 경비·관리주체와 관리비 부과방식 중복값 분리",
    "⑦ 비선호시설 반경 1km 자동 조회 — 이름(거리m) 최대 3개, 없으면 현장 확인 안내",
    "⑧·⑨ 공시지가·취득 관련 조세 한 줄 배치",
    "⑧·⑨ 공시지가 자동 입력 + 법제처 원문 기준 취득세·지방교육세·농어촌특별세 자동 계산(1주택 기본세율 참고치)",
    "⑪·⑫·⑬ 체크박스 아래 중복 자유 입력칸 삭제(체크값은 저장·인쇄에 ■/□로 반영)",
    "⑮ 별도 중개보수 계산기 패널 삭제 — 매물의 거래유형·물건유형·가격으로 법정 표 자동 채움·금액 직접 수정 가능",
    "거래계약서 계약일·인도일·확인설명서 교부일을 비비맵 테마 커스텀 달력 팝업으로 교체(연·월 이동, 주말 색, 오늘·닫기)",
    "거래계약서 제6조 조건·기한 항목 삭제(입력·미리보기·인쇄)",
    "주소 검색을 카카오(다음) 우편번호 postcode.v2.js embed() 모달로 교체(다크/라이트 테마)",
    "매물분석 건물 탭 건축 이력·리모델링 빈 안내문 중복 출력 제거",
    "매물분석 /api/exclusive_dong 페이지 상한 3→25쪽·시간 상한으로 해제, 캐시 v4로 갱신(104동 누락 호실 복구)",
    "매물분석 적정 시세 단면도 아래 잔여 집계·요약 블록 삭제",
    "매물분석 적정 시세 호실 선택 드롭다운을 '공급 ○○평형/공급 ○○㎡'로 통일(공급면적 없을 때만 전용)",
    "매물분석 🏪 상가 탭에도 층 → 호실 선택 드롭다운 추가 + 선택 호실 면적·같은 층 임대 시세 표시",
    "전·월세 인근 단지 fallback을 전세 평당가 복사에서 '거래사례비교법 + 시장추출 전세가율' 방식으로 교체(사직동 98-6 174.9% 왜곡 수정, 표본 부족 시 미산정)",
  ] },
  { ver: "2026.12.27.1", date: "2026-12-27", title: "법정서식 A4 표 직접 입력 · 호실별 단면도 · 공급평형 기준 통일 (20건)", items: [
    "법정서식(확인·설명서 4종·거래계약서) 창 크기 조절 + 최대화/복원 버튼 추가",
    "매물 등록·법정서식·설정 창은 배경 클릭으로 닫히지 않고 닫기 버튼으로만 닫힘 (ESC 유지)",
    "중개보수·실비 입력칸을 가로 전체 폭 3줄 텍스트칸으로 변경 · 자동 계산 반영도 텍스트칸에 적용",
    "중개보수 자동 계산 문구를 거래금액·상한요율·산출 중개보수·한도액 적용·부가세 합계 항목별 줄바꿈 (미리보기·인쇄 반영)",
    "거래계약서 계약일·인도일·설명서 교부일을 달력(date) 입력으로 변경 (기존 글자 입력은 그대로 유지)",
    "거래계약서 매도인·매수인 주소에 주소 검색(🔍) 추가 — 조회 후 동·호수 이어 입력",
    "생년월일/사업자번호 10자리 입력 시 사업자등록번호 체크섬 즉시 판별 배지 + 국세청 상태조회(선택, 미연동 시 형식 검증만 안내)",
    "확인·설명서 4종·거래계약서 입력창을 미리보기(A4 법정서식)와 같은 표 구조로 통일 — 표 안에서 바로 입력·체크 (PC·폰 공통)",
    "매물분석 토지·건물 탭 등기부등본 중복 안내문구 삭제 (분석 결과 안 1개만 유지)",
    "아파트·연립·다세대는 토지 탭에서 등기부등본 박스를 숨기고 건물 탭에만 표시",
    "건물 탭 배치 순서 전 유형 통일 — 건물 현황 → 적정 시세 → 등기부등본",
    "동별 현황 좌·우 이동을 둥근 SVG 화살표 + 양끝 페이드로 개선, 맨 끝 동을 눌러도 처음으로 돌아가던 스크롤 버그 수정",
    "🏪 상가 탭 선택 시 아래 적정 시세 단면도에 101동이 뜨던 문제 수정",
    "평수 단독 표시를 항상 공급면적 기준(공급 ○○평형 / ㎡ 모드 공급 ○○㎡)으로 통일 — 산출식은 전용 ○○평 × 전용평당 ○○○만원",
    "1호실 강조 박스 면적 단위(평↔㎡) 실시간 연동 — ㎡ 모드에서 전용 ○○㎡ × ○○○만원/㎡",
    "아파트 전유부 공급면적 오류 수정 — 지하주차장 등 기타공용 제외, 주거공용만 합산(사직동 1041 2103호 49평형·502호 45평형)",
    "층별·적정 시세 단면도를 층 합계 대신 호실별(공급평형 + 매매·전세·월세)로 개편",
    "공동주택 시세 단면도 아래 동별·층별 합계 집계 박스 제거 (통건물 임대수익 합계는 유지)",
    "단일동 공동주택(예: 사직동 98-6)도 아파트처럼 층 → 호실 선택 + 호실별 단면도 표시",
    "전·월세 표본 다단계 fallback — 동일 단지 → 인근 동일 유형 단지(직방) → 인근 유사 주거 유형(참고 배지)",
    "관리자 화면 밝게/어둡게 버튼을 매물관리·매물분석과 같은 모양으로 통일",
  ] },
  { ver: "2026.12.26.7", date: "2026-12-26", title: "확인·설명서 ①~⑮ 번호·체크박스·중개보수 자동계산 + 매물분석 4건", items: [
    "법정서식 미리보기 중에는 저장 버튼 숨김 (미리보기·인쇄만 표시)",
    "확인·설명서 입력 라벨에 법정서식 번호 ①~⑮ 표시 — ⑫ 벽면·바닥·도배, ⑬ 환경조건 등 바로 찾기",
    "⑪~⑬ 시설물·벽면/도배·환경조건 항목을 클릭 체크박스로 입력 + 직접 입력 양방향 동기화 + 인쇄 반영",
    "⑮ 중개보수 자동 계산 — 매매/교환/임대차 · 주택/오피스텔/주택 외 · 월세 환산(×100, 5천만원 미만 ×70) · 상한요율·한도액·부가세 별도 + 자동 계산 반영 버튼",
    "매물분석 토지·건물 탭 등기부등본 박스를 각 탭 맨 밑으로 이동",
    "매물분석 아파트 건물 탭 적정 시세에 층 → 호실 선택 추가 — 선택한 1호실 매매·전세·월세 시세 강조",
    "매물분석 실거래/매물 탭 헤더([실거래|매물] · [아파트|단지 내 상가]) 스크롤 고정",
    "직방 아파트 매물 링크를 item-catalog?areaHoId=…&tranType=… 주소로 수정",
    "건물 동별 현황 탭바 ▾ 드롭다운 대신 ‹ › 좌우 슬라이드 화살표로 변경 (🏪 상가 포함)",
    "공용 다이얼로그 버튼 글자 정렬 수정 + 미저장 닫기 확인 문구 정리",
  ] },
  { ver: "2026.12.26.6", date: "2026-12-26", title: "대기 메모 21건 — 테마·밑줄 탭·공급평형·전월세 실거래·등기부 즉시 분석", items: [
    "관리자 화면 다크/라이트 테마 실시간 연동 + 헤더 전환 버튼",
    "테마 버튼 문구를 현재 상태 표시(☀️ 밝게 / 🌙 어둡게)로 통일 + 4개 국어 반영",
    "앱 전체 탭 전환 UI를 깔끔한 밑줄 탭으로 통일 (건물 동별 탭 ▾ 드롭다운 포함)",
    "아파트 동일 단지 비교사례 '위치 비공개' 수정 — 동일 단지 · 사직동 1041 · 15층 / 같은 좌표 핀 묶음(동일 단지 N건 · ×N)",
    "추정가 산정 기준 팝업 — 조회 기간(최근 24개월 · 3건 미만 시 최신 20건) 명시 + 맨 밑 중복 비교사례 리스트 삭제",
    "아파트 건물 탭 — 적정 매매·전세·월세 시세를 동별 현황 아래 단면도([매매 | 전세 | 월세])로 이동",
    "매물 등록/상세 창 — 동은 그대로, 층 → 호실 드롭다운 2개로 분리(해당 층 호실만 필터·면적 자동 입력)",
    "업데이트 이력 — '이전 이력 더 보기' 버튼을 스크롤 박스 바깥 아래로 이동",
    "미저장 변경 시 닫기 확인 모달 — 매물 등록·상세 / 법정서식 / 설정 (계속 편집 / 저장 안 하고 닫기)",
    "아파트 평형별 추정가 칩 — 직방 공급면적 기준 공급평형만 표시 + 평↔㎡ 연동 + 표본 없음 안내",
    "등기부 열람 ↗ 버튼을 층·호실 선택 영역 맨 아래로 이동 + 주소·동·층·호실 자동 조립·복사",
    "매물분석(/map)에서도 등기부 PDF 즉시 분석 — 서버 저장 0바이트, 탭 안(sessionStorage) 임시 기억 + 주의사항 안내",
    "라이트 모드 제목·강조색을 딥 브론즈 골드로 대비 강화",
    "아파트 실거래에 직방 전세·월세 실거래 연동 — 전체·매매·전세·월세 필터로 구분",
    "/map?addr=... 진입 시 기본 사직동 98-8 선표시 제거 — 바로 '⏳ 불러오는 중…' 로딩",
    "평↔㎡ 단위 변경 시 펼쳐 둔 비교사례·아코디언 상태 유지",
    "등기부 PDF·물건 사진 드래그 앤 드롭 업로드 (점선 하이라이트 → 드롭 즉시 업로드)",
    "매물 상세에서 광고문구·확인·설명서·거래계약서를 열어도 뒤 매물 상세 창 유지",
    "광고 문구 자동 생성 창의 '비비맵 분석' 버튼 삭제",
    "설정 창 저장 후 창 유지 — 저장 완료 토스트만 표시",
    "완료·안내 토스트를 화면 상단 중앙 + 모달 위(z-index 최상위)로 이동, 3.5초 표시",
  ] },
  { ver: "2026.12.26.5", date: "2026-12-26", title: "업데이트 이력 아코디언·평형 전체 확대·상가동 호실·OCR 복구", items: [
    "등기부 한글 OCR 복구 — 서버 파이썬 런타임을 3.12로 고정해 OCR 패키지 설치·동작 확인",
    "업데이트 이력 — 한 버전을 열면 다른 열린 버전은 자동으로 닫히는 단일 열림 아코디언",
    "업데이트 이력 — 창 크기를 고정하고, 이전 버전 목록은 전용 박스 안에서만 스크롤",
    "아파트 평형별 추정가 — 최근 20건 제한을 풀고 단지 전체 평형(전용면적 그룹)별 추정가·표본·기간·비교사례 표시",
    "아파트 건물 > 🏪 상가 탭 — 상가동(201동 등) 전유부 호실(전용·공용·공급면적·용도) 지연 조회 추가",
    "건물 > 🏪 상가 탭에서 중복된 인근 상가 실거래·매물 제거 (실거래/매물 탭에만 표시)",
    "아파트 단지·준공 10년 이하 신축 건물은 사업성 분석 버튼을 숨기고 안내 문구 표시",
  ] },
  { ver: "2026.12.26.4", date: "2026-12-26", title: "비비맵 15건 개선 — 사업성 분석·전유부 호실·평형별 추정가·등기부 OCR", items: [
    "신축 필지의 이전 건물 실거래를 '참고 · 이전 건물' 배지로 실거래 탭에 표시 (추정가 표본에서는 제외)",
    "사업성 분석 창을 [🏠 단독(통건물) | 🏢 공동(구분)] 구조로 개편 — 예상 통 매매가·개발이익·전체 임대수익, 층별 분양가·보증금·월세",
    "추정가 산정 기준 ? 말풍선 디자인 개선 + 평↔㎡ 설정에 맞춰 면적·단가 실시간 변환",
    "업데이트 이력 창 크기 고정 + 최신 20개 표시 + 이전 이력 3개씩 더 보기",
    "다크/라이트 전환 버튼을 면적단위 옆으로 이동·리디자인(🌙 다크 / ☀️ 라이트), 설정 첫 탭 이름을 '사무소 정보'로 변경",
    "설정 창 저장 버튼 문구를 '저장'으로 정리",
    "등기부 PDF가 이미지 조각이어도 한글 OCR로 자동 전환해 소유자·근저당·전세권 분석",
    "공동주택 전유부 호실별 명세(호수·층·전용·공용면적) + 건물 탭 층별 현황 단면도 [매매 | 전세 | 월세] + 매물 등록 호실 선택",
    "아파트 평형별 추정가 선택 칩 + 평형별 비교표 + 추정가 산정 기준 팝업 실시간 연동",
    "건물 탭 동별 탭 + 🏪 상가 탭 + 고층 반복 층 축약(⋯) 표시",
    "실거래 탭에도 [🏠 아파트 | 🏪 단지 내 상가] 스위치 적용",
    "유사거래 ! 안내 팝업을 카드형으로 정리 + '대상 필지·단지 제외 안내' 추가",
    "로드뷰 ⤢ 최대화 버튼을 모달 헤더로 이동 + 최대화 시 화면 안에 정확히 고정(헤더 잘림 수정)",
    "매물관리 등록창 로드뷰 미니맵 드래그·확대 가능하게 수정 + 크기 0 버그·시야각 갱신 수정",
    "현재 필지 압정 핀 길이 축소 + 번지 라벨은 핀에 마우스를 올렸을 때만 표시",
  ] },
  { ver: "2026.12.26.3", date: "2026-12-26", title: "매물분석·매물관리 14건 개선", items: [
    "매물관리 좌측 목록 ↓ 지도 사이 너비 드래그 조절(PC) + 위치 저장·복원",
    "아파트 실거래·매물에 전세·월세 추가 + 동·거래유형 필터",
    "직방에서 가져온 매물 카드에 '직방 ↗' 바로가기 링크",
    "토지 탭 '토지 가격'을 '거래 · 공시가격'으로 정리 — 아파트·연립·오피스텔은 공시지가·기준 총액 중심 표시",
    "아파트 단지에 상가 정보가 있으면 [🏠 아파트] | [🏪 단지 내 상가] 조건부 분리 스위치",
    "단독·다가구·상가주택도 직방 원룸·빌라 임대 매물 연동 (원룸·빌라 / 상가 구분 배지)",
    "상가주택 보조 배지 + 층별 용도 면적 비율로 상가·주택 신축단가 분리 계산(추정가 산정 기준 반영)",
    "로드뷰 창 '최대화' 버그 수정 — 크기조절 인라인 스타일 초기화, 98vw×96vh 전체 최대화",
    "매물관리 라이트 모드 지도 하단 버튼바(.map-seg) 테마 수정",
    "로드뷰 아이콘을 직관적인 파란 원 카메라 SVG로 교체, 로드뷰 창을 닫아도 로드뷰 모드 유지(ESC로 해제)",
    "매물 등록창 로드뷰 매물 정면 자동 회전 + 미니맵(매물 빨간 핀·시야각 부채꼴)",
    "현재 필지 압정 핀 바늘을 회색 금속으로 복구 (머리만 빨강)",
    "공용 alert·confirm·prompt 모달 디자인 전면 리뉴얼(아이콘 배지·블러·팝인 애니메이션·2등분 버튼)",
    "실거래/매물 탭도 유사거래처럼 거래유형 배지·필터(전체·매매·전세·월세) 통일",
  ] },
  { ver: "2026.12.26.2", date: "2026-12-26", title: "매물관리·매물분석 17건 개선", items: [
    "계약진행 매물에 '계약 해지(광고중 복귀)' 버튼 — 해지 사유 입력 후 광고중 복귀, 이력 메모 기록",
    "모든 화면의 기본 alert·confirm·prompt를 비비맵 커스텀 모달로 교체 (ESC·배경 클릭 취소)",
    "카카오·네이버·구글 로그인 버튼에 공식 브랜드 SVG 아이콘 표시",
    "유사거래 안내 버튼을 추정가 ? 아이콘과 같은 디자인으로 통일",
    "집합건물(연립·다세대·아파트·오피스텔) 추정가에 (전용 ○평 · 1세대 기준) 표시",
    "공동주택 '적정 매매·전세·월세 시세' 카드 + 유사거래 전·월세 거래·필터 연동",
    "직방 빌라(연립·다세대)·오피스텔·원룸 실시간 매물 연동",
    "현재 필지 압정 핀을 단색 플랫 SVG로 정리 (광택 원 제거·바늘 축소)",
    "토지 필지에서 층별 적정 임대 추정 카드 숨김",
    "사업성 분석 — 토지이음 장애 시 국토계획법 시행령 상한 폴백 + 임대수익·수익률 추정",
    "토지 필지에서 주변 상가 매물 제거, '토지 매물은 네이버 부동산·콘마켓에서 확인' 안내만 표시",
    "추정가 산정 기준 팝업의 중복 설명 문장 삭제",
    "'지금 새로 지으면 드는 비용' 긴 설명을 ? 도움말 풍선으로 교체",
    "업데이트 이력 — 짧은 번호 항목 + 최신 버전만 펼치는 아코디언",
    "업데이트 이력 상단 안내 문구 삭제",
    "로그아웃 후 설정·모달이 안 열리던 버그 수정",
    "지도 전체보기(fitAllMarkers)가 모든 매물 핀을 한눈에 맞추도록 kakaoMap 요소 수정",
  ] },
  { ver: "2026.12.26.1", date: "2026-12-26", title: "추정가 정확도·도로명 주소·로드뷰·매물관리 UX 22건", items: [
    "추정가 자기거래 제외·노후 건물 잔존가치 하한 20%·면적 유사도 가중 보정",
    "도로명 주소를 지번·PNU로 역변환해 조회",
    "건축 인허가 이력(대수선·증축·개축·용도변경) 리모델링 배지",
    "유사거래 거래유형 배지·필터",
    "로드뷰 아이콘 버튼·크기조절·시야각 표시",
    "설정 업데이트 이력, 로그아웃 시 열린 탭 자동 닫기",
  ] },
  { ver: "2026.12.25.4", date: "2026-12-25", title: "법정 서식·중개사무소 검색·이메일 인증·모바일 버튼 수정", items: [
    "법정 확인·설명서 4종과 거래계약서 서식",
    "브이월드 기반 중개사무소·소속 공인중개사·보조원 검색",
    "회원가입 이메일 인증번호 발송",
    "모바일 좌하단 버튼 겹침 수정",
  ] },
  { ver: "2026.12.25.3", date: "2026-12-25", title: "Supabase 영구 DB·카카오 로그인·등기부 PDF 자동 분석", items: [
    "계정·매물·서식을 Supabase에 영구 저장",
    "카카오 로그인 연동",
    "등기부등본 PDF 자동 분석 (소유자·근저당·주의 권리)",
  ] },
  { ver: "2026.12.25.2", date: "2026-12-25", title: "비비맵 - 매물관리 오픈(공인중개사용)", items: [
    "/manager 매물관리 앱(매물 CRUD·지도 핀·광고 문구·매물분석 연동) 공개",
    "/admin 관리자 콘솔 공개",
  ] },
  { ver: "2026.12.25.1", date: "2026-12-25", title: "추정가 적산법·토지·건물·실거래·유사거래 탭 개편", items: [
    "독립 적산법 추정가와 비교사례 지도 핀",
    "개별공시지가 25년 추이 차트",
    "층별 임대 추정",
  ] },
  { ver: "2026.12.24.1", date: "2026-12-24", title: "비비맵 - 매물분석 리브랜딩 및 Cloudtype 서울 배포", items: [
    "피클 미니앱에서 독립 웹앱으로 전환, Cloudtype 서울 서버 배포",
    "카카오맵·필지 경계·토지이음·건축물대장·실거래 연동",
  ] },
  { ver: "2026.12.21.1", date: "2026-12-21", title: "비비 부동산 지도탐색 미니앱 시작", items: [
    "사직동 지도와 매물·실거래·공적 자료 조회를 갖춘 비비맵 미니앱 제작",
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
  return LEGAL_CHECK_SPEC[fieldKey] || [];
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
    const r = await fetch(`api/lookup?q=${encodeURIComponent(it.address)}`).then(res => res.json());
    const d = r && (r.data || r);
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
    const pnu = d.store_pnu || (d.place && d.place.pnu) || l.pnu || "";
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
    const auto = { 토지대장: true, 건축물대장: tab !== "disc_3", 토지이용계획확인서: true };
    return `<table class="lform-tbl">
      <colgroup><col style="width:18%"><col style="width:12%"><col style="width:70%"></colgroup>
      <tr>
        <th rowspan="2">확인ㆍ설명<br>자료</th>
        <th>확인ㆍ설명<br>근거자료 등</th>
        <td>${items.map(o => lchk(o, !!auto[o])).join(" ")} ${lchk("그 밖의 자료(", false)}${isEdit ? `<span style="display:inline-block;width:90px;">${inTxt("evidence_other", "")}</span>${lchk(")", false)}` : ""}</td>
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
    const dealLine = `( 거래 형태: ${lchk("매매ㆍ교환", dealLbl === "매매" || dealLbl === "교환")} ${lchk("임대", !(dealLbl === "매매" || dealLbl === "교환"))} )`;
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
          <th>허가·신고 구역 여부</th><td>${lchk("토지거래허가구역", (vo("permit_area") || "").indexOf("토지거래허가") >= 0)} ${isEdit ? inTxt("permit_area", "토지거래허가구역·투기지역 등") : ""}</td>
        </tr>
        <tr>
          <th colspan="2">투기지역 여부</th><td colspan="4">${lchk("토지투기지역", false)} ${lchk("주택투기지역", false)} ${lchk("투기과열지구", (vo("permit_area") || "").indexOf("투기과열") >= 0)}</td>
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
        <tr><th rowspan="5">⑤ 입지조건</th><th>도로와의 관계</th><td>${inTxt("road", "(폭×포장·접근성) 예: 8m×6m 도로에 접함 · 포장 · 용이함")}</td><th>접근성: ${lchk("용이함", false)} ${lchk("불편함", false)} &nbsp; ${lchk("포장", false)} ${lchk("비포장", false)}</th></tr>
        <tr><th>대중교통 (버스)</th><td colspan="2">${inTxt("transit_bus", "정류장 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>대중교통 (지하철)</th><td colspan="2">${inTxt("transit_sub", "역 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>주차장</th><td colspan="2">${isEdit ? inTxt("parking_type", "없음 / 전용주차시설 / 공동주차시설 / 그 밖의 주차시설") : `${lchk("없음", false)} ${lchk("전용주차시설", false)} ${lchk("공동주차시설", false)} ${lchk("그 밖의 주차시설", false)} ${E(vo("parking_type") || it.parking || "")}`}</td></tr>
        <tr><th>교육시설 (초·중·고)</th><td colspan="2">${inTxt("school", "초등학교 · 중학교 · 고등학교 (도보/차량 · 약 분)")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:13%"><col style="width:78%"></colgroup>
        <tr><th rowspan="4">⑥ 관리에<br>관한 사항</th><th>경비실</th><td>${lchk("있음", false)} ${lchk("없음", false)} &nbsp; 관리주체: ${lchk("위탁관리", false)} ${lchk("자체관리", false)} ${lchk("그 밖의 유형", false)} ${inTxt("security_mgmt", "경비·관리주체 (위탁/자체)")}</td></tr>
        <tr><th>관리비</th><td>관리비 금액: 총 ${inTxt("mgmt_fee_total", "원")} &nbsp; 공동관리비 금액: 총 ${inTxt("mgmt_shared_fee", "원")}</td></tr>
        <tr><th>비목</th><td>관리비 포함 비목: ${inTxt("mgmt_include", "전기료·수도료·가스사용료·난방비·인터넷·TV·그 밖의 비목")}</td></tr>
        <tr><th>부과방식</th><td>${lchk("임대인이 직접 부과", false)} ${lchk("관리규약에 따라 부과", false)} ${lchk("그 밖의 부과 방식", false)} ${inTxt("mgmt_method", "관리비 부과방식·공동관리비")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:22%"><col style="width:78%"></colgroup>
        <tr><th>⑦ 비선호시설(1km이내)</th><td>${lchk("없음", false)} ${lchk("있음(종류 및 위치)", !!(vo("dislike_1km") || "").trim())} ${inTxt("dislike_1km", "종류 및 위치 — 반경 1km 자동 조회")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:30%"><col style="width:26%"><col style="width:26%"></colgroup>
        <tr><th rowspan="2">⑧ 거래예정금액 등</th><th>거래예정금액</th><td colspan="2"><b>${E(priceText(it))}</b></td></tr>
        <tr><th>개별공시지가(㎡당)</th><td colspan="2">${inTxt("jiga_pub", "개별공시지가(㎡당) / 주택공시가격")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
        <tr><th>⑨ 취득 시 부담할<br>조세의 종류 및 세율</th><td>${isEdit ? `취득세 ${inTxt("tax_acq", "%")} &nbsp; 농어촌특별세 ${inTxt("tax_agri", "%")} &nbsp; 지방교육세 ${inTxt("tax_edu", "%")} <div style="margin-top:2px;">${inTxt("taxes", "세율·금액 참고치")}</div>` : (E(vo("taxes")) || `${lchk("취득세", false)} % ${lchk("농어촌특별세", false)} % ${lchk("지방교육세", false)} %`)}<div style="font-size:8.5px;color:#333;">※ 재산세와 종합부동산세는 6월 1일 기준으로 대상물건 소유자가 납세의무를 부담합니다.</div></td></tr>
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
        <tr><th>난방방식 및<br>연료공급</th><th>공급방식·종류</th><td>${chkEd("fac_gas_heat")}<div style="margin-top:2px;">${lchk("중앙공급", false)} ${lchk("개별공급", false)} ${lchk("지역난방", false)} · ${lchk("시설작동 정상", false)} ${lchk("수선 필요", false)} · ${lchk("도시가스", false)} ${lchk("기름", false)} ${lchk("프로판가스", false)} ${lchk("연탄", false)} ${lchk("그 밖의 종류", false)} ${inTxt("heat_use", "사용연한")}</div></td></tr>
        <tr><th>승강기·배수·그 밖의 시설물</th><th>상태</th><td>${lchk("있음", false)} ${lchk("양호", false)} ${lchk("불량", false)} ${lchk("없음", false)} &nbsp; ${lchk("배수 정상", false)} ${lchk("배수 수선 필요", false)}<div style="margin-top:2px;">그 밖의 시설물: ${inTxt("other_facility", "그 밖의 시설물")}</div></td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:17%"><col style="width:83%"></colgroup>
        <tr><th>⑫ 벽면ㆍ바닥면 및 도배 상태</th><td>${chkEd("wall_floor")}</td></tr>
        <tr><th>⑬ 환경조건</th><td>${chkEd("env")}</td></tr>
        <tr>
          <th>⑭ 현장안내자</th>
          <td>${lchk("개업공인중개사", false)} ${lchk("소속공인중개사", false)} ${lchk("중개보조원(신분고지 여부: [ ] 예 [ ] 아니오)", false)} ${lchk("해당 없음", false)}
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
    const dealLine = `( ${lchk("매매ㆍ교환", dealLbl === "매매" || dealLbl === "교환")} ${lchk("임대", !(dealLbl === "매매" || dealLbl === "교환"))} ${lchk("그 밖의 경우", false)} )`;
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
          <th>허가ㆍ신고 구역 여부</th><td>${lchk("토지거래허가구역", (vo("permit_area") || "").indexOf("토지거래허가") >= 0)} ${isEdit ? inTxt("permit_area", "토지거래허가구역·투기지역 등") : ""}</td>
        </tr>
        <tr>
          <th colspan="2">투기지역 여부</th><td colspan="4">${lchk("토지투기지역", false)} ${lchk("주택투기지역", false)} ${lchk("투기과열지구", (vo("permit_area") || "").indexOf("투기과열") >= 0)}</td>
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
        <tr><th rowspan="4">④ 입지조건</th><th>도로와의 관계</th><td>${inTxt("road", "(폭×포장·접근성) 예: 8m×6m 도로에 접함 · 포장 · 용이함")}</td><th>접근성: ${lchk("용이함", false)} ${lchk("불편함", false)} &nbsp; ${lchk("포장", false)} ${lchk("비포장", false)}</th></tr>
        <tr><th>대중교통 (버스)</th><td colspan="2">${inTxt("transit_bus", "정류장 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>대중교통 (지하철)</th><td colspan="2">${inTxt("transit_sub", "역 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>주차장</th><td colspan="2">${isEdit ? inTxt("parking_type", "없음 / 전용주차시설 / 공동주차시설 / 그 밖의 주차시설") : `${lchk("없음", false)} ${lchk("전용주차시설", false)} ${lchk("공동주차시설", false)} ${lchk("그 밖의 주차시설", false)} ${E(vo("parking_type") || it.parking || "")}`}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:9%"><col style="width:13%"><col style="width:78%"></colgroup>
        <tr><th rowspan="2">⑤ 관리에<br>관한사항</th><th>경비실</th><td>${lchk("있음", false)} ${lchk("없음", false)} &nbsp; 관리주체: ${lchk("위탁관리", false)} ${lchk("자체관리", false)} ${lchk("그 밖의 유형", false)} ${inTxt("security_mgmt", "경비·관리주체")}</td></tr>
        <tr><th>관리비</th><td>${inTxt("mgmt_method", "관리비 부과방식·공동관리비")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:30%"><col style="width:26%"><col style="width:26%"></colgroup>
        <tr><th rowspan="2">⑥ 거래예정금액 등</th><th>거래예정금액</th><td colspan="2"><b>${E(priceText(it))}</b></td></tr>
        <tr><th>개별공시지가(㎡당) · 건물(주택)공시가격</th><td colspan="2">${inTxt("jiga_pub", "개별공시지가(㎡당) / 건물(주택)공시가격")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
        <tr><th>⑦ 취득 시 부담할<br>조세의 종류 및 세율</th><td>${isEdit ? `취득세 ${inTxt("tax_acq", "%")} &nbsp; 농어촌특별세 ${inTxt("tax_agri", "%")} &nbsp; 지방교육세 ${inTxt("tax_edu", "%")} <div style="margin-top:2px;">${inTxt("taxes", "세율·금액 참고치")}</div>` : (E(vo("taxes")) || `${lchk("취득세", false)} % ${lchk("농어촌특별세", false)} % ${lchk("지방교육세", false)} %`)}<div style="font-size:8.5px;color:#333;">※ 재산세와 종합부동산세는 6월 1일 기준 대상물건 소유자가 납세의무를 부담합니다.</div></td></tr>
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
        <tr><th>난방방식 및<br>연료공급</th><th>공급방식·종류</th><td>${chkEd("fac_gas_heat")}<div style="margin-top:2px;">${lchk("중앙공급", false)} ${lchk("개별공급", false)} · ${lchk("시설작동 정상", false)} ${lchk("수선 필요", false)} · ${lchk("도시가스", false)} ${lchk("기름", false)} ${lchk("프로판가스", false)} ${lchk("연탄", false)} ${lchk("그 밖의 종류", false)} ${inTxt("heat_use", "사용연한")}</div></td></tr>
        <tr><th>승강기·배수·그 밖의 시설물</th><th>상태</th><td>${lchk("있음", false)} ${lchk("양호", false)} ${lchk("불량", false)} ${lchk("없음", false)} &nbsp; ${lchk("배수 정상", false)} ${lchk("배수 수선 필요", false)}<div style="margin-top:2px;">그 밖의 시설물: ${inTxt("other_facility", "상업용 오수정화시설용량 · 공업용 전기용량·오수정화시설용량·용수시설 등")}</div></td></tr>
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
    const dealLine = `( ${lchk("매매ㆍ교환", dealLbl === "매매" || dealLbl === "교환")} ${lchk("임대", !(dealLbl === "매매" || dealLbl === "교환"))} )`;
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
        <tr><th colspan="2">도시ㆍ군계획 시설</th><td>${inTxt("plan_fac", "도시ㆍ군계획시설 · 지구단위계획")}</td><th>허가ㆍ신고 구역 여부</th><td>${lchk("토지거래허가구역", (vo("permit_area") || "").indexOf("토지거래허가") >= 0)} ${isEdit ? inTxt("permit_area", "토지거래허가구역·투기지역 등") : ""}</td></tr>
        <tr><th colspan="2">투기지역 여부</th><td colspan="4">${lchk("토지투기지역", false)} ${lchk("주택투기지역", false)} ${lchk("투기과열지구", (vo("permit_area") || "").indexOf("투기과열") >= 0)}</td></tr>
        <tr><th colspan="2">지구단위계획구역, 그 밖의 도시ㆍ군관리계획 / 그 밖의 이용제한 및 거래규제사항</th><td colspan="4">${inTxt("plan_limit", "지구단위계획구역 · 그 밖의 이용제한 및 거래규제사항")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:12%"><col style="width:14%"><col style="width:30%"><col style="width:44%"></colgroup>
        <tr><th rowspan="3">④ 입지조건</th><th>도로와의 관계</th><td>${inTxt("road", "(폭×포장·접근성) 예: 8m×6m 도로에 접함 · 포장 · 용이함")}</td><th>접근성: ${lchk("용이함", false)} ${lchk("불편함", false)} &nbsp; ${lchk("포장", false)} ${lchk("비포장", false)}</th></tr>
        <tr><th>대중교통 (버스)</th><td colspan="2">${inTxt("transit_bus", "정류장 · 도보/차량 · 약 분")}</td></tr>
        <tr><th>대중교통 (지하철)</th><td colspan="2">${inTxt("transit_sub", "역 · 도보/차량 · 약 분")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:22%"><col style="width:78%"></colgroup>
        <tr><th>⑤ 비선호시설(1km이내)</th><td>${lchk("없음", false)} ${lchk("있음(종류 및 위치)", !!(vo("dislike_1km") || "").trim())} ${inTxt("dislike_1km", "종류 및 위치 — 반경 1km 자동 조회")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:30%"><col style="width:26%"><col style="width:26%"></colgroup>
        <tr><th rowspan="2">⑥ 거래예정금액 등</th><th>거래예정금액</th><td colspan="2"><b>${E(priceText(it))}</b></td></tr>
        <tr><th>개별공시지가(㎡당)</th><td colspan="2">${inTxt("jiga_pub", "개별공시지가(㎡당)")}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:18%"><col style="width:82%"></colgroup>
        <tr><th>⑦ 취득 시 부담할<br>조세의 종류 및 세율</th><td>${isEdit ? `취득세 ${inTxt("tax_acq", "%")} &nbsp; 농어촌특별세 ${inTxt("tax_agri", "%")} &nbsp; 지방교육세 ${inTxt("tax_edu", "%")} <div style="margin-top:2px;">${inTxt("taxes", "세율·금액 참고치")}</div>` : (E(vo("taxes")) || `${lchk("취득세", false)} % ${lchk("농어촌특별세", false)} % ${lchk("지방교육세", false)} %`)}<div style="font-size:8.5px;color:#333;">※ 재산세는 6월 1일 기준 대상물건 소유자가 납세의무를 부담합니다.</div></td></tr>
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
    const dealLine = `( ${lchk("매매ㆍ교환", dealLbl === "매매" || dealLbl === "교환")} ${lchk("임대", !(dealLbl === "매매" || dealLbl === "교환"))} )`;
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
        <tr><th>⑥ 취득 시 부담할<br>조세의 종류 및 세율</th><td>${isEdit ? `취득세 ${inTxt("tax_acq", "%")} &nbsp; 농어촌특별세 ${inTxt("tax_agri", "%")} &nbsp; 지방교육세 ${inTxt("tax_edu", "%")} <div style="margin-top:2px;">${inTxt("taxes", "세율·금액 참고치")}</div>` : (E(vo("taxes")) || `${lchk("취득세", false)} % ${lchk("농어촌특별세", false)} % ${lchk("지방교육세", false)} %`)}<div style="font-size:8.5px;color:#333;">※ 재산세는 6월 1일 기준 대상물건 소유자가 납세의무를 부담합니다.</div></td></tr>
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
/* [2026.12.27.2] 카카오(다음) 우편번호 표준 검색창 — postcode.v2.js embed()로 모바일 웹뷰에서도 안전하게 연다. */
const KAKAO_POSTCODE_SRC = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
let _postcodeTarget = null;
function loadKakaoPostcode() {
  if (window.daum && window.daum.Postcode) return Promise.resolve(window.daum);
  if (loadKakaoPostcode._p) return loadKakaoPostcode._p;
  loadKakaoPostcode._p = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = KAKAO_POSTCODE_SRC;
    s.async = true;
    s.onload = () => (window.daum && window.daum.Postcode) ? resolve(window.daum) : reject(new Error("postcode unavailable"));
    s.onerror = () => reject(new Error("postcode load failed"));
    document.head.appendChild(s);
  });
  return loadKakaoPostcode._p;
}
function legalPostcodeTheme() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  return dark ? {
    bgColor: "#111827", searchBgColor: "#1e293b", contentBgColor: "#172033", pageBgColor: "#0b1120",
    textColor: "#f8fafc", queryTextColor: "#cbd5e1", postcodeTextColor: "#60a5fa", emphTextColor: "#fcd34d", outlineColor: "#334155"
  } : {
    bgColor: "#ffffff", searchBgColor: "#f1f5f9", contentBgColor: "#ffffff", pageBgColor: "#f8fafc",
    textColor: "#0f172a", queryTextColor: "#475569", postcodeTextColor: "#1d4ed8", emphTextColor: "#1E3A5F", outlineColor: "#cbd5e1"
  };
}
function openPostcodeModal(k) {
  if (!_legalItem) return;
  _postcodeTarget = k;
  const box = document.getElementById("postcodeEmbed");
  if (box) box.innerHTML = "<div style=\"padding:24px;text-align:center;color:var(--muted);font-size: var(--fs-head);\">주소 검색을 불러오는 중…</div>";
  openModal("postcodeModal");
  loadKakaoPostcode().then(daum => {
    if (!box || !_postcodeTarget) return;
    box.innerHTML = "";
    const draft = (_legalDraft[_legalTab] = _legalDraft[_legalTab] || {});
    new daum.Postcode({
      theme: legalPostcodeTheme(),
      oncomplete: data => {
        const road = String(data.roadAddress || "").trim();
        const jibun = String(data.jibunAddress || "").trim();
        const base = data.userSelectedType === "J" ? (jibun || road) : (road || jibun);
        const bname = String(data.buildingName || "").trim();
        const addr = base + (bname && base.indexOf(bname) === -1 ? ` (${bname})` : "");
        const field = _postcodeTarget;
        if (field) {
          draft[field] = addr;
          const inp = document.querySelector(`#legalFormBody [data-lk="${field}"]`);
          if (inp) { inp.value = addr; inp.dispatchEvent(new Event("input", { bubbles: true })); }
          toast("주소를 입력했어요: " + addr);
        }
        closeModal("postcodeModal");
      },
      onclose: () => { closeModal("postcodeModal"); }
    }).embed(box, { autoClose: true, theme: legalPostcodeTheme(), q: String(draft[_postcodeTarget] || "") });
  }).catch(() => {
    if (box) box.innerHTML = "<div style=\"padding:24px;text-align:center;color:var(--red);font-size: var(--fs-head);\">주소 검색 서비스를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</div>";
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
/* 기존 함수명 호환 — 주소 검색은 카카오 우편번호 모달을 연다. */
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
