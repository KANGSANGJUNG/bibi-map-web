
const STATE = {
  user: null,
  authMode: "login",
  providers: {},
  listings: [],
  settings: {
    office_name: "비비 부동산 공인중개사사무소",
    broker_name: "강상중",
    reg_no: "",
    office_addr: "부산광역시 동래구 사직동",
    office_phone: "010-5512-7394"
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
    + "#bibiDialogMsg{font-size:13.5px;line-height:1.65;color:var(--ink-muted,var(--muted,#475569));word-break:keep-all;white-space:pre-line;}"
    + "#bibiDialogInputWrap{margin-top:13px;text-align:left;}"
    + "#bibiDialogInput{width:100%;box-sizing:border-box;padding:11px 13px;border-radius:11px;border:1.5px solid var(--border,#cbd5e1);background:var(--surface-sub,var(--bg,#fff));color:var(--ink,#0f172a);font-size:14px;outline:none;font-family:inherit;}"
    + "#bibiDialogInput:focus{border-color:var(--accent,#2563eb);box-shadow:0 0 0 3px rgba(37,99,235,.18);}"
    + "#bibiDialogBtns{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:19px;}"
    + "#bibiDialogBtns.single{grid-template-columns:1fr;}"
    + ".bibi-dlg-btn{display:inline-flex;align-items:center;justify-content:center;text-align:center;white-space:nowrap;line-height:1.1;min-height:44px;padding:0 14px;border-radius:12px;font-size:14px;font-weight:800;cursor:pointer;font-family:inherit;transition:transform .08s,filter .12s,background .12s;}"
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
      if (ev.key === "Escape") {
        if (ev.preventDefault) ev.preventDefault();
        close(kind === "alert" ? undefined : (kind === "prompt" ? null : false));
      } else if (ev.key === "Enter" && kind === "prompt") {
        if (ev.preventDefault) ev.preventDefault();
        close(iEl.value);
      }
    }
    bg._bibiKey = onKey;
    try { document.addEventListener("keydown", onKey); } catch (e) {}
    bg.onclick = function (ev) {
      if (ev && ev.target === bg) close(kind === "alert" ? undefined : (kind === "prompt" ? null : false));
    };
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
  const n = Number(sqm || 0);
  return n > 0 ? (n / 3.305785).toFixed(1) : "";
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
          <button type="button" class="btn btn-sm" data-report="${it.id}" onclick="event.stopPropagation();" title="PPT형 PDF 분석 리포트">📊 리포트</button>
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
  el.querySelectorAll("[data-report]").forEach(b => {
    b.addEventListener("click", () => openReportModal(Number(b.dataset.report)));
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
    STATE.map.setCenter(new kakao.maps.LatLng(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng));
    STATE.map.setLevel(3);
    return;
  }
  if (pts.length === 1) {
    STATE.map.setCenter(new kakao.maps.LatLng(pts[0].lat, pts[0].lng));
    STATE.map.setLevel(1);
    return;
  }
  const bounds = new kakao.maps.LatLngBounds();
  pts.forEach(it => bounds.extend(new kakao.maps.LatLng(it.lat, it.lng)));
  STATE.map.setBounds(bounds, 60, 60, 60, 60);
}

/* ── [2026.12.27.14] 매물관리 첫 진입 지도 위치 3단 자동 맞춤 ────────────────────
 *  1) 매물 1건 이상(좌표 있는 매물) → 전체 버튼처럼 모든 핀이 보이게 setBounds
 *  2) 매물 0건 + 등록된 중개사무소 주소 있음 → 사무소 주소를 지도 가운데에(level 4)
 *  3) 매물 0건 + 사무소 미등록/지오코딩 실패 → 기본값 `부산광역시 동래구 사직동 98-8` 가운데(level 4)
 * ──────────────────────────────────────────────────────────────────────────── */
const MANAGER_DEFAULT_ADDR = "부산광역시 동래구 사직동 98-8";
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
async function applyInitialManagerMapView(list) {
  if (!STATE.map || !window.kakao || !kakao.maps) return;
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
  let center = null, tier = "default", addrUsed = MANAGER_DEFAULT_ADDR;
  if (officeAddr) {
    center = await managerGeocodeAddress(officeAddr);
    if (center) { tier = "office"; addrUsed = officeAddr; }
  }
  if (!center) center = await managerGeocodeAddress(MANAGER_DEFAULT_ADDR);
  if (seq !== STATE._initialMapViewSeq || STATE.activeId) return;
  const lat = center ? center.lat : DEFAULT_CENTER.lat;
  const lng = center ? center.lng : DEFAULT_CENTER.lng;
  STATE.map.setCenter(new kakao.maps.LatLng(lat, lng));
  STATE.map.setLevel(4);
  updateExtMapLinks(addrUsed, lat, lng, "");
  STATE._initialMapTier = tier;
}

async function focusListing(id) {
  STATE.activeId = id;
  closeParcelOverlay();
  renderList();
  const it = STATE.listings.find(x => x.id === id);
  if (it && it.lat != null && it.lng != null && STATE.map && window.kakao) {
    const pos = new kakao.maps.LatLng(it.lat, it.lng);
    STATE.map.setCenter(pos);
    STATE.map.setLevel(1);
    showMarkerInfo(it, pos);
    const topBibi = document.getElementById("btnBibiLinkTop");
    if (topBibi && it.address) topBibi.href = bibiUrl(it.address, it.lat, it.lng);
    updateExtMapLinks(it.address, it.lat, it.lng, "");
    try {
      const q = it.address ? `q=${encodeURIComponent(it.address)}` : `lat=${it.lat}&lng=${it.lng}`;
      const qp = await fetch(`api/quick_parcel?${q}`).then(r => r.json());
      if (qp && qp.ok && STATE.activeId === id) {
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
    <div style="padding:10px 12px;min-width:220px;color:#0f172a;font-family:-apple-system,sans-serif;background:#fff;border-radius:10px;box-shadow:0 8px 26px rgba(0,0,0,.26);border:1px solid #cbd5e1;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:2px;">
        <div style="font-size:11px;font-weight:800;color:${STATUS_COLORS[it.status] || "#2563eb"};">${esc(it.status)} · ${esc(it.prop_type)}</div>
        <button type="button" data-close-ov="1" class="parcel-ov-close" aria-label="닫기">×</button>
      </div>
      <div style="font-size:13px;font-weight:800;margin-bottom:2px;">${esc(it.title)}</div>
      <div style="font-size:13px;font-weight:900;color:#1d4ed8;margin-bottom:4px;">${esc(priceText(it))}</div>
      <div style="font-size:11px;color:#475569;margin-bottom:7px;">${esc(it.address)}</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        <a href="${esc(bibiUrl(it.address, it.lat, it.lng))}" target="bibi_map" onclick="window.__openAnalyzeTab(event, '${esc(String(it.address || "").replace(/'/g, ""))}')" style="font-size:11px;font-weight:700;color:#fff;background:#2563eb;padding:4px 8px;border-radius:6px;text-decoration:none;">매물분석 ↗</a>
        <button type="button" onclick="window.__editFromMap(${it.id})" style="font-size:11px;font-weight:700;color:#0f172a;background:#e2e8f0;border:0;padding:4px 8px;border-radius:6px;cursor:pointer;">상세</button>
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
    cb.addEventListener("touchstart", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 400; }, { passive: true });
    cb.addEventListener("click", stopAll);
  }
  wrap.addEventListener("mousedown", ev => ev.stopPropagation());
  wrap.addEventListener("click", ev => ev.stopPropagation());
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

const DEFAULT_CENTER = { lat: 35.19763, lng: 129.06459, addr: "부산광역시 동래구 사직동 98-8" };
let _searchPolygons = [];
let _lastParcelData = null;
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
    closeBtn.addEventListener("touchstart", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 400; }, { passive: true });
    closeBtn.addEventListener("click", ev => {
      ev.stopPropagation();
      ev.preventDefault();
      _suppressMapClickUntil = Date.now() + 400;
      closeParcelOverlay();
    });
  }
  wrap.addEventListener("mousedown", ev => ev.stopPropagation());
  wrap.addEventListener("click", ev => ev.stopPropagation());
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
        <div style="font-size:10.5px;font-weight:800;color:#b45309;margin-bottom:3px;">등록된 매물 ${matched.length}건</div>
        ${matched.map(m => `<div style="font-size:11px;color:#0f172a;display:flex;justify-content:space-between;gap:6px;padding:2px 0;">
          <span>${esc([m.floor || "전체", m.deal_type, m.status].join(" · "))}</span>
          <a href="#" onclick="event.preventDefault();window.__editFromMap(${m.id});" style="color:#2563eb;font-weight:700;text-decoration:none;">상세</a>
        </div>`).join("")}
      </div>`
    : `<div style="font-size:11px;color:#64748b;margin:4px 0 7px;">아직 등록되지 않은 필지예요.</div>`;
  return `
    <div style="padding:10px 12px;min-width:215px;color:#0f172a;font-family:-apple-system,sans-serif;background:#fff;border-radius:10px;box-shadow:0 8px 26px rgba(0,0,0,.26);border:1px solid #cbd5e1;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:2px;">
        <div style="font-size:12.5px;font-weight:800;line-height:1.3;">${esc(qp.address || "선택 필지")}</div>
        <button type="button" data-close-ov="1" class="parcel-ov-close" aria-label="닫기">×</button>
      </div>
      ${listHtml}
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" onclick="window.__registerFromMap('${esc(String(qp.address || "").replace(/'/g, ""))}')" style="font-size:11px;font-weight:800;color:#fff;background:#2563eb;border:0;padding:5px 12px;border-radius:7px;cursor:pointer;">등록</button>
        <a href="${esc(bibiUrl(qp.address, qp.lat, qp.lng))}" target="bibi_map" onclick="window.__openAnalyzeTab(event, '${esc(String(qp.address || "").replace(/'/g, ""))}')" style="font-size:11px;font-weight:700;color:#0f172a;background:#e2e8f0;padding:5px 9px;border-radius:7px;text-decoration:none;">매물분석 ↗</a>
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
  const btn = document.getElementById("btnMapSearch");
  const old = btn ? btn.textContent : "";
  if (btn) { btn.textContent = "…"; btn.disabled = true; }
  try {
    const d = await fetch(`api/quick_parcel?q=${encodeURIComponent(q)}`).then(r => r.json());
    if (!d || !d.ok) { toast((d && d.error) || "주소를 찾지 못했습니다."); return; }
    pushSearchHistory(d.address || q, d.address || q);
    const inp = document.getElementById("mapAddrInput");
    if (inp) inp.value = d.address || q;
    const topBibi = document.getElementById("btnBibiLinkTop");
    if (topBibi) topBibi.href = bibiUrl(d.address || q, d.lat, d.lng);
    updateExtMapLinks(d.address, d.lat, d.lng, d.pnu);
    if (STATE.map && window.kakao) {
      const pos = new kakao.maps.LatLng(d.lat, d.lng);
      STATE.map.setCenter(pos);
      STATE.map.setLevel(1);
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
  } finally {
    if (btn) { btn.textContent = old || "조회"; btn.disabled = false; }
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
      font-size:11px; font-weight:800; white-space:nowrap; cursor:pointer;
      box-shadow:0 3px 10px rgba(0,0,0,.35);
    `;
    el.textContent = items.length > 1
      ? `${first.prop_type} · ${items.length}건`
      : (fmtPriceMan(first.price_man) || first.deal_type);
    el.addEventListener("mousedown", ev => { ev.stopPropagation(); _suppressMapClickUntil = Date.now() + 250; });
    el.addEventListener("click", async ev => {
      ev.stopPropagation();
      _suppressMapClickUntil = Date.now() + 300;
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
      tip.style.cssText = "background:#0f172a;color:#fcd34d;border:1px solid #fcd34d;border-radius:8px;padding:4px 9px;font-size:11.5px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.35);pointer-events:none;";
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

async function initKakaoMap() {
  try {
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
        const firstValid = list.find(x => x.lat != null && x.lng != null);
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
          try {
            const d = await fetch(`api/quick_parcel?lat=${ll.getLat()}&lng=${ll.getLng()}`).then(r => r.json());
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
        renderMapMarkers(list);
        const initAddr = (new URLSearchParams(location.search).get("addr") || "").trim();
        if (initAddr) {
          document.getElementById("mapAddrInput").value = initAddr;
          if (window.innerWidth <= 860) {
            document.getElementById("app").setAttribute("data-mtab", "map");
            document.querySelectorAll("[data-mtab-btn]").forEach(x => x.classList.toggle("active", x.dataset.mtabBtn === "map"));
            setTimeout(() => STATE.map.relayout(), 80);
          }
          setTimeout(() => searchMapAddress(initAddr), 120);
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
        box.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#cbd5e1;font-size:12.5px;font-weight:700;">이 위치 주변 로드뷰가 없어요</div>`;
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
      extra = ho ? [dong, `${ho}호`].filter(Boolean).join(" ") : [dong, fl].filter(Boolean).join(" ");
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

function renderRegistrySection(it, locked) {
  const sec = document.getElementById("listingRegistrySection");
  const host = document.getElementById("mgrRegHost");
  if (!sec || !host || typeof RegistryUI === "undefined") return;
  if (!it || !it.id) { sec.style.display = "none"; host.innerHTML = ""; return; }
  sec.style.display = "block";
  const ex = parseExtra(it);
  const reg = ex.registry && typeof ex.registry === "object" ? ex.registry : null;
  const actionsHtml = (reg && !locked) ? `
      <button type="button" class="btn btn-sm btn-primary" id="btnRegistryApplyLegal">📄 확인·설명서에 반영</button>
      <button type="button" class="btn btn-sm btn-ico" id="btnRegistryDelete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/></svg>등기부 삭제</button>` : "";
  const resultHtml = reg
    ? RegistryUI.resultHtml(reg, {
        storageNote: "서버 저장됨 (Supabase) · 매물을 다시 열어도 유지",
        fileUrl: reg.file_url || "", fileName: reg.file_name || "",
        actionsHtml,
      })
    : `<div class="regui-card"><div class="regui-empty">올려 둔 등기부등본이 없습니다. 인터넷등기소에서 받은 PDF를 올리면 소유자·근저당·주의 권리를 자동으로 정리해 드려요.</div></div>`;
  host.innerHTML = RegistryUI.boxHtml("mgrReg", {
    label: "📄 등기부등본",
    sub: "인터넷등기소 열람 · PDF 자동 분석 · 서버 저장(Supabase)",
    uploadLabel: reg ? "다른 등기부 PDF 올리기" : "등기부 PDF 올리기",
    openLabel: "등기부 열람 ↗",
    dropText: locked ? "계약진행·거래완료 매물은 등기부를 바꿀 수 없어요." : "등기부 PDF를 여기로 끌어다 놓아도 돼요 (10MB 이하 · 올리면 자동 분석)",
    resultHtml,
  });
  const boxEl = host.querySelector(".regui-box");
  RegistryUI.bind(boxEl, {
    prefix: "mgrReg",
    onFile: f => uploadRegistryPdfFile(f),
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
    await loadData();
    const refreshed = STATE.listings.find(x => x.id === it.id);
    if (refreshed) renderRegistrySection(refreshed, isLegalLocked(refreshed));
    toast("등기부등본을 삭제했어요.");
  });
}

async function applyRegistryToLegal(it) {
  if (!it || !it.id) return;
  const ex = parseExtra(it);
  const reg = ex.registry || null;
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

async function uploadRegistryPdfFile(f) {
  const lid = Number(document.getElementById("fId").value || 0);
  if (!f) return;
  if (!Number.isFinite(lid) || lid <= 0) { toast("매물을 먼저 저장한 뒤 등기부 PDF를 올려 주세요."); return; }
  if (typeof RegistryUI === "undefined") return;
  const out = await RegistryUI.upload(f, {
    prefix: "mgrReg",
    uploadUrl: `api/manager/listings/${lid}/registry-pdf?async=1`,
    statusUrl: jobId => `api/manager/listings/${lid}/registry-pdf/status/${jobId}`,
  });
  if (!out || !out.ok) {
    const em = (out && out.error) || "등기부 업로드 실패";
    RegistryUI.setHint("mgrReg", "❌ " + em, "#dc2626");
    toast(em);
    return;
  }
  await loadData();
  const it = STATE.listings.find(x => x.id === lid);
  if (it) renderRegistrySection(it, isLegalLocked(it));
  const reg = out.registry || {};
  RegistryUI.setHint("mgrReg",
    reg.parsed ? "✅ 등기부 분석 완료 — 서버(Supabase)에 저장했어요." : ((reg.warnings && reg.warnings[0]) || "등기부 PDF를 저장했어요."),
    reg.parsed ? "var(--green, #10b981)" : "var(--amber, #f59e0b)");
  toast(reg.parsed ? "등기부등본을 분석했어요!" : ((reg.warnings && reg.warnings[0]) || "등기부 PDF를 저장했어요."));
}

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
  initKakaoMap();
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
    ReportState.preview = false; ReportState.loading = false;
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
    he.textContent = isPy
      ? `${v}평 · 약 ${(v * 3.305785).toFixed(1)}㎡`
      : `${v}㎡ · 약 ${sqmToPy(v)}평`;
  });
}

function syncDealUnitVisibility() {
  const deal = document.getElementById("fDealType").value;
  const prop = document.getElementById("fPropType").value;
  const isSale = deal === "매매";
  const hasFloorRows = _lastLookupFloorRows.length > 0;
  const floorSelWrap = document.getElementById("floorSelectWrap");
  const floorInpWrap = document.getElementById("floorInputWrap");
  const rentWrap = document.getElementById("rentFieldWrap");
  const mgmtWrap = document.getElementById("mgmtDetailWrap");
  const secTitle = document.getElementById("unitSectionTitle");
  const secSub = document.getElementById("unitSectionSub");
  const priceLbl = document.getElementById("priceLabel");
  if (floorSelWrap) floorSelWrap.style.display = (!isSale && hasFloorRows) ? "flex" : "none";
  if (floorInpWrap) floorInpWrap.style.display = (!isSale && !hasFloorRows) ? "flex" : "none";
  if (rentWrap) rentWrap.style.display = (deal === "월세" || deal === "단기임대") ? "flex" : "none";
  const isHousing = ["아파트", "오피스텔", "연립/다세대", "단독/다가구"].includes(prop);
  const mgmtVal = Number(document.getElementById("fMgmt").value || 0);
  if (mgmtWrap) mgmtWrap.style.display = (isHousing && mgmtVal >= 10) ? "flex" : "none";
  if (secTitle) secTitle.textContent = isSale ? "💰 매매 조건 · 상세 정보" : "🚪 층·호실별 임대 조건 · 상세 정보";
  if (secSub) secSub.textContent = isSale ? "매매 전체 기준" : `${deal} · 선택한 층/호실 기준`;
  if (priceLbl) priceLbl.textContent = isSale ? "매매가 (만원)" : "보증금 (만원)";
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
  const dealType = document.getElementById("fDealType").value || "매매";
  const floor = document.getElementById("fFloor").value.trim();
  const totalFloor = document.getElementById("fTotalFloor").value.trim();
  const areaLand = Number(document.getElementById("fAreaLand").value || 0);
  const areaSup = Number(document.getElementById("fAreaSup").value || 0);
  const areaEx = Number(document.getElementById("fAreaEx").value || 0);
  const parts = addr.split(/\s+/).filter(Boolean);
  const dong = parts.find(x => /(동|읍|면|리)$/.test(x)) || parts[parts.length - 2] || "";
  const p = _lastParcelData || {};
  if (kind === "title") {
    const bits = [dong, floor && floor !== "전체" ? floor : "", propType, dealType].filter(Boolean);
    return bits.join(" ") || `${propType} ${dealType}`;
  }
  if (kind === "features") {
    const lines = [];
    if (p.zone) lines.push(`용도지역: ${p.zone}`);
    if (p.jimok) lines.push(`지목: ${p.jimok}`);
    if (areaLand > 0) lines.push(`대지면적 ${areaLand}㎡(약 ${sqmToPy(areaLand)}평)`);
    if (areaEx > 0) lines.push(`전용면적 ${areaEx}㎡(약 ${sqmToPy(areaEx)}평)`);
    else if (areaSup > 0) lines.push(`연면적 ${areaSup}㎡(약 ${sqmToPy(areaSup)}평)`);
    if (floor || totalFloor) lines.push(`층수: ${[floor, totalFloor ? `/ 총 ${totalFloor}` : ""].filter(Boolean).join(" ")}`);
    if (p.approvalDate) lines.push(`사용승인일: ${p.approvalDate}`);
    return lines.join(", ") || `${addr} ${propType} ${dealType} 매물입니다.`;
  }
  if (kind === "private") {
    const notes = [];
    if (p.pnu) notes.push(`PNU: ${p.pnu}`);
    if (p.jigaTotalText) notes.push(`개별공시지가 합계: ${p.jigaTotalText}`);
    if (p.valText) notes.push(`비비맵 추정가: ${p.valText}`);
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
    opts.push(`<option value="${idx}">${esc(label)}${area ? ` · 층 면적 ${area}㎡` : ""}${purp ? ` (${esc(purp)})` : ""}${mark}</option>`);
  });
  sel.innerHTML = opts.join("");
  syncDealUnitVisibility();
}

function openAddModal(prefillAddr = "") {
  document.getElementById("formTitle").textContent = "새 매물 등록";
  document.getElementById("listingForm").reset();
  document.getElementById("fId").value = "";
  document.getElementById("fStatus").value = "접수";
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
  _lastLookupFloorRows = [];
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
    grid.innerHTML = `<span style="font-size:11.5px;color:var(--muted);">등록된 사진이 없습니다.</span>`;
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
  document.getElementById("fParking").value = it.parking || "";
  document.getElementById("fAreaEx").value = sqmToInputVal(it.area_exclusive_sqm);
  document.getElementById("fAreaSup").value = sqmToInputVal(it.area_supply_sqm);
  document.getElementById("fAreaLand").value = sqmToInputVal(it.area_land_sqm);
  document.getElementById("fDirection").value = it.direction || "";
  document.getElementById("fFloor").value = it.floor || "";
  document.getElementById("fTotalFloor").value = it.total_floor || "";
  document.getElementById("fRooms").value = it.rooms || "";
  document.getElementById("fFeatures").value = it.features || "";
  document.getElementById("fPrivate").value = it.private_memo || "";
  document.getElementById("fMoveIn").value = ex.move_in || "";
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
  const repBtn = document.getElementById("btnOpenReportFromEdit");
  if (repBtn) { repBtn.style.display = "inline-flex"; repBtn.onclick = () => { openReportModal(it.id); }; }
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
function unitRoomFloorKey(r) {
  const f = String((r && r.floor) || "").trim();
  return f || "층 미상";
}
function unitFloorRank(f) {
  const s = String(f || "").trim().toUpperCase();
  let m;
  if ((m = s.match(/^B\s*(\d+)/)) || (m = s.match(/^지\s*하?\s*(\d+)/))) return -parseInt(m[1], 10);
  if ((m = s.match(/^(\d+)\s*층?$/))) return parseInt(m[1], 10);
  if ((m = s.match(/(\d+)/))) return parseInt(m[1], 10);
  return -9999;
}
/* 전유부 rooms → 층 드롭다운 → 해당 층 호실만 필터 → 호실 선택 시 층·호수·면적 자동 입력 */
function populateUnitHoSelect(ep, propKind) {
  const wrap = document.getElementById("unitHoSelectWrap");
  const flSel = document.getElementById("fUnitFloorSelect");
  const sel = document.getElementById("fUnitHoSelect");
  if (!wrap || !flSel || !sel) return;
  _lastExclusiveRooms = (ep && Array.isArray(ep.rooms)) ? ep.rooms : [];
  if (!_lastExclusiveRooms.length) {
    wrap.style.display = "none";
    _unitFloorKeys = [];
    flSel.innerHTML = `<option value="">층을 선택하세요</option>`;
    sel.innerHTML = `<option value="">호실을 선택하세요</option>`;
    sel.disabled = true;
    return;
  }
  const dongs = [];
  _lastExclusiveRooms.forEach(r => { const d = String(r.dong || "").trim(); if (d && dongs.indexOf(d) === -1) dongs.push(d); });
  const multiDong = dongs.length > 1;
  const floors = [];
  _lastExclusiveRooms.forEach(r => {
    const f = unitRoomFloorKey(r);
    const key = (multiDong && r.dong ? String(r.dong).trim() + "|" : "") + f;
    if (floors.indexOf(key) === -1) floors.push(key);
  });
  const floorLabelOf = key => {
    const parts = String(key).split("|");
    return parts.length > 1 ? `${parts[0]} ${parts[1]}` : parts[0];
  };
  floors.sort((a, b) => unitFloorRank(floorLabelOf(b)) - unitFloorRank(floorLabelOf(a)));
  _unitFloorKeys = floors;
  flSel.innerHTML = `<option value="">층을 선택하세요 (${floors.length}개 층 · ${_lastExclusiveRooms.length}호)</option>` +
    floors.map((key, i) => `<option value="${i}">${esc(floorLabelOf(key))}</option>`).join("");
  sel.innerHTML = `<option value="">호실을 선택하세요</option>`;
  sel.disabled = true;
  wrap.style.display = "";
  // 이미 층·호실이 입력되어 있으면 해당 선택으로 맞춰 둔다
  try {
    const cur = String(document.getElementById("fFloor").value || "").trim();
    if (cur) {
      const hit = _lastExclusiveRooms.findIndex(r => `${unitRoomFloorKey(r)} ${r.ho}호` === cur || `${r.ho}호` === cur);
      if (hit >= 0) {
        const r0 = _lastExclusiveRooms[hit];
        const key0 = (multiDong && r0.dong ? String(r0.dong).trim() + "|" : "") + unitRoomFloorKey(r0);
        const fi = _unitFloorKeys.indexOf(key0);
        if (fi >= 0) { flSel.value = String(fi); flSel.dispatchEvent(new Event("change")); sel.value = String(hit); }
      }
    }
  } catch (e) {}
}
function fillUnitHoOptions(floorKey) {
  const sel = document.getElementById("fUnitHoSelect");
  if (!sel) return;
  const multiDong = _lastExclusiveRooms.some(r => r.dong) && _lastExclusiveRooms.some(r => r.dong) && (() => {
    const ds = []; _lastExclusiveRooms.forEach(r => { const d = String(r.dong || "").trim(); if (d && ds.indexOf(d) === -1) ds.push(d); }); return ds.length > 1;
  })();
  const rooms = [];
  _lastExclusiveRooms.forEach((r, i) => {
    const f = unitRoomFloorKey(r);
    const key = (multiDong && r.dong ? String(r.dong).trim() + "|" : "") + f;
    if (key === floorKey) rooms.push({ r, i });
  });
  if (!rooms.length) {
    sel.innerHTML = `<option value="">호실을 선택하세요</option>`;
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  sel.innerHTML = `<option value="">호실을 선택하세요 (${rooms.length}호)</option>` + rooms.map(({ r, i }) => {
    const lbl = `${r.dong && multiDong ? r.dong + " " : ""}${r.ho}호 · 전용 ${Number(r.exclusive_m2 || 0).toFixed(1)}㎡`;
    return `<option value="${i}">${esc(lbl)}</option>`;
  }).join("");
}
(function bindUnitHoSelect() {
  const flSel = document.getElementById("fUnitFloorSelect");
  const sel = document.getElementById("fUnitHoSelect");
  if (!sel) return;
  if (flSel) {
    flSel.addEventListener("change", () => {
      const key = _unitFloorKeys[Number(flSel.value)];
      if (!key) {
        sel.innerHTML = `<option value="">호실을 선택하세요</option>`;
        sel.disabled = true;
        return;
      }
      fillUnitHoOptions(key);
    });
  }
  sel.addEventListener("change", () => {
    const r = _lastExclusiveRooms[Number(sel.value)];
    if (!r) return;
    const floorTxt = [r.floor, `${r.ho}호`].filter(Boolean).join(" ");
    const ff = document.getElementById("fFloor");
    if (ff) ff.value = floorTxt;
    const ex = document.getElementById("fAreaEx");
    if (ex) ex.value = sqmToInputVal(Number(r.exclusive_m2 || 0));
    const sup = document.getElementById("fAreaSup");
    if (sup && Number(r.supply_m2 || 0) > 0) sup.value = sqmToInputVal(Number(r.supply_m2 || 0));
    updateAreaHints();
    if (typeof toast === "function") toast("호실 정보를 입력했어요: " + floorTxt);
  });
})();

async function geocodeFormAddress(preserveExisting = false) {
  const addr = document.getElementById("fAddress").value.trim();
  if (!addr) { toast("주소를 먼저 입력해 주세요."); return; }
  const hint = document.getElementById("geoHint");
  const btn = document.getElementById("btnGeocode");
  const oldTxt = btn ? btn.textContent : "조회";
  if (btn && !preserveExisting) { btn.textContent = "조회 중…"; btn.disabled = true; }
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
          jigaTotalText: l.official_won ? `${Number(l.official_won).toLocaleString()}원/㎡ (${l.official_ym || ""})` : "",
          valText: v.est_total ? `${fmtPriceMan(Math.round(Number(v.est_total) / 10000))} (${v.method_label || "추정"})` : (v.badge || ""),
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
        if (p.floorsAbove && (!preserveExisting || !document.getElementById("fTotalFloor").value.trim())) {
          document.getElementById("fTotalFloor").value = `지상 ${p.floorsAbove}층`;
        }
        if (!preserveExisting) {
          document.getElementById("fPropType").value = guessPropType(p);
        }
        setOfficialReadonly(true);
        const floorList = (lu.floors || (b && b.floors) || []);
        populateFloorSelect(floorList, qp.address || addr);
        populateUnitHoSelect(lu.exclusive_parts || null, lu.prop_kind || "");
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
        document.getElementById("fTitle").value = generateDraftText("title");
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
  } finally {
    if (btn && !preserveExisting) { btn.textContent = oldTxt; btn.disabled = false; }
  }
}

async function saveListing() {
  const id = document.getElementById("fId").value;
  const prev = id ? STATE.listings.find(x => String(x.id) === String(id)) : null;
  const extra = parseExtra(prev);
  extra.move_in = document.getElementById("fMoveIn").value.trim();
  extra.violation = document.getElementById("fViolation").value || "적법";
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
    rooms: document.getElementById("fRooms").value.trim(),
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
  await loadData();
  const saved = STATE.listings.find(x => x.id === res.listing.id) || res.listing;
  openEditModal(saved.id);
  toast(id ? "매물을 수정했어요." : "새 매물을 등록했어요!");
  try { window.dispatchEvent(new CustomEvent("bibi:listing-saved", { detail: { id: res.listing.id, isNew: !id } })); } catch (e) {}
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
  const priceStr = priceText(it);
  const mgmtStr = Number(it.mgmt_fee_man || 0) > 0 ? `월 ${it.mgmt_fee_man}만원` : "별도 문의";
  const exStr = Number(it.area_exclusive_sqm || 0) > 0 ? `${it.area_exclusive_sqm}㎡ (약 ${sqmToPy(it.area_exclusive_sqm)}평)` : "확인 중";
  const supStr = Number(it.area_supply_sqm || 0) > 0 ? `${it.area_supply_sqm}㎡ (약 ${sqmToPy(it.area_supply_sqm)}평)` : "";
  const landStr = Number(it.area_land_sqm || 0) > 0 ? `${it.area_land_sqm}㎡ (약 ${sqmToPy(it.area_land_sqm)}평)` : "";
  const flStr = [it.floor, it.total_floor ? `총 ${it.total_floor}` : ""].filter(Boolean).join(" / ") || "확인 중";
  const ex = parseExtra(it);
  const violStr = ex.violation && ex.violation !== "적법" ? ` [${ex.violation}]` : "";
  const moveStr = ex.move_in ? `입주가능일: ${ex.move_in}` : "입주가능일: 협의";
  const md = ex.mgmt_detail || {};
  const mgmtBreak = (!md.unknown && Number(it.mgmt_fee_man || 0) >= 10)
    ? [["일반", md.gen],["전기", md.elec],["수도", md.water],["가스", md.gas],["난방", md.heat],["인터넷", md.net],["TV", md.tv],["기타", md.etc]]
        .filter(([,v]) => v).map(([k,v]) => `${k} ${v}만`).join(", ")
    : (md.unknown ? "세부 비목 의뢰인 미제시(확인 불가)" : "");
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
      `• 거래 조건: ${priceStr} (관리비 ${mgmtStr})`,
      `• 면적: 전용 ${exStr}${landStr ? ` / 대지 ${landStr}` : ""}`,
      `• 층수·방향: ${flStr}${it.direction ? ` · ${it.direction}` : ""}`,
      it.parking ? `• 주차: ${it.parking}` : null,
      it.approval_date ? `• 사용승인일: ${fmtDateStr(it.approval_date)}` : null,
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
      `💰 ${priceStr} (관리비 ${mgmtStr})`,
      `📍 ${it.address}`,
      `📐 전용 ${exStr}${flStr !== "확인 중" ? ` · ${flStr}` : ""}`,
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
    `• 관리비: ${mgmtStr}`,
    `• 중개대상물 종류: ${it.prop_type}`,
    `• 전용면적: ${exStr}`,
    supStr ? `• 공급/연면적: ${supStr}` : null,
    landStr ? `• 대지면적: ${landStr}` : null,
    `• 해당층 / 총층: ${flStr}`,
    it.rooms ? `• 방 / 욕실: ${it.rooms}` : null,
    it.direction ? `• 방향: ${it.direction}` : null,
    it.parking ? `• 주차: ${it.parking}` : null,
    it.approval_date ? `• 사용승인일: ${fmtDateStr(it.approval_date)}` : null,
    ``,
    it.features ? `■ 매물 특징\n${it.features}\n` : null,
    `자세한 현장 안내와 주변 실거래·추정가 비교가 필요하시면 언제든 편하게 연락 주세요!`,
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
  const missing = [];
  if (!s.reg_no) missing.push("사무소 등록번호");
  if (!s.office_addr) missing.push("사무소 소재지");
  if (!s.office_phone) missing.push("대표 연락처");
  if (!Number(it.area_exclusive_sqm || 0) && !Number(it.area_land_sqm || 0)) missing.push("면적");
  if (!it.approval_date) missing.push("사용승인일");
  if (!it.floor) missing.push("층수");

  document.getElementById("adCheckBox").innerHTML = missing.length
    ? `<span class="check-warn">⚠️ 공인중개사법 표시·광고 체크:</span> 아래 항목을 채워 두면 더 안전해요 → <b>${esc(missing.join(", "))}</b>`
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
    "상단 부동산 유형 옆 ! 버튼: 앱이 판별·지원하는 전체 유형(아파트·연립·다세대·오피스텔·단독/다가구·상가주택·상업/업무·토지·공장/창고·유형 미확인)의 판별 기준·자료 범위를 안내하는 팝업(현재 조회 필지 유형 강조 · 닫기 버튼·ESC 지원)",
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
  const card = document.querySelector("#settingsModal .modal");
  if (card) card.classList.toggle("upd-fixed", safe === "updates");
}
function renderAccountTab() {
  const u = STATE.user || {};
  const box = document.getElementById("accountInfoBox");
  const provKey = String(u.auth_provider || u.provider || "").toLowerCase();
  const provIconHtml = key => {
    if (key === "kakao") return `<span class="prov-ico" style="background:#FEE500;color:#191919;"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.86 1.88 5.36 4.71 6.79-.21.77-.76 2.8-.87 3.23-.14.54.2.53.42.39.17-.11 2.75-1.87 3.86-2.63.61.09 1.24.13 1.88.13 5.52 0 10-3.58 10-8s-4.48-8-10-8z"/></svg></span>`;
    if (key === "naver") return `<span class="prov-ico" style="background:#03C75A;color:#fff;font-size:12px;">N</span>`;
    if (key === "google") return `<span class="prov-ico" style="background:#fff;color:#4285F4;border:1px solid #cbd5e1;"><svg width="13" height="13" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.1-6.7-4.93H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.32a7.2 7.2 0 0 1 0-4.64V6.58H1.3a12 12 0 0 0 0 10.84l4-3.1z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.58l4 3.1C6.24 6.85 8.88 4.75 12 4.75z"/></svg></span>`;
    return `<span class="prov-ico" style="background:#334155;color:#fcd34d;">✉️</span>`;
  };
  const provMap = { kakao: "카카오 로그인", naver: "네이버 로그인", google: "구글 로그인", email: "이메일 · 비밀번호" };
  const effectiveKey = provMap[provKey] ? provKey : (u.has_password ? "email" : "kakao");
  const provLabel = provMap[effectiveKey] || "소셜 로그인";
  const provFull = (u.has_password && provKey && provKey !== "email") ? `${provLabel} + 비밀번호 통합` : provLabel;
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
      ["로그인 방식", `<span class="prov-badge">${provIconHtml(effectiveKey)}<span>${esc(provFull)}</span></span>`, true],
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
      metaItems.map(([k, v], i) => `<div${i === 3 ? ' style="grid-column:1 / -1;padding-top:6px;border-top:1px dashed var(--border);"' : ""}><div class="field-hint" style="margin:0 0 2px;">${k}</div><div style="font-size:12px;font-weight:700;word-break:break-word;">${esc(v)}</div></div>`).join("") +
      `</div>`;
  }
  const agentsBox = document.getElementById("officeAgentsBox");
  if (agentsBox) {
    const staffOnly = (Array.isArray(meta.agents) ? meta.agents : []).filter(a => !String(a.role || "").includes("대표"));
    if (!staffOnly.length) {
      agentsBox.innerHTML = "";
    } else {
      agentsBox.innerHTML = `<div style="font-size:12px;font-weight:800;margin-bottom:6px;color:var(--muted);">소속공인중개사 · 중개보조원</div>` +
        staffOnly.map(a => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border:1px solid var(--border);border-radius:8px;margin-bottom:4px;background:rgba(148,163,184,.06);gap:8px;flex-wrap:wrap;">
            <div style="font-size:12.5px;"><b>${esc(a.name)}</b> <span style="font-size:11px;color:var(--accent-text);font-weight:700;">${esc(a.role)}</span></div>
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
          <div style="font-size:12.5px;"><b>${esc(st.name)}</b> <span style="font-size:11px;color:var(--accent-text);font-weight:700;">${esc(st.role)}</span>${st.phone ? ` · <span class="field-hint" style="margin:0;">${esc(st.phone)}</span>` : ""}</div>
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
function openSettingsModal() {
  const s = STATE.settings || {};
  const u = STATE.user || {};
  const _metaBiz = loadOfficeMeta();
  const bizInp = document.getElementById("sBizNo");
  if (bizInp) bizInp.value = _metaBiz.biz_no || "";
  renderSettingsBizBadge(_metaBiz.biz_no || "", _metaBiz.biz_status || null, false);
  document.getElementById("sOfficeName").value = s.office_name || "";
  document.getElementById("sBrokerName").value = s.broker_name || "";
  document.getElementById("sRegNo").value = s.reg_no || "";
  document.getElementById("sOfficeAddr").value = s.office_addr || "";
  document.getElementById("sOfficePhone").value = s.office_phone || "";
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
  const payload = {
    office_name: document.getElementById("sOfficeName").value.trim(),
    broker_name: document.getElementById("sBrokerName").value.trim(),
    reg_no: document.getElementById("sRegNo").value.trim(),
    office_addr: document.getElementById("sOfficeAddr").value.trim(),
    office_phone: document.getElementById("sOfficePhone").value.trim(),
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

/* [2026.12.27.15] 설정 창 — 사업자등록번호 국세청 상태조회 (로컬 메모에 저장 · 투어용 bibi:biz-status 이벤트) */
function renderSettingsBizBadge(no, st, live) {
  const el = document.getElementById("sBizBadge");
  if (!el) return;
  const digits = String(no || "").replace(/\D/g, "");
  if (!digits) {
    el.style.color = "var(--muted)";
    el.textContent = "사업자등록번호 10자리를 입력하면 국세청 사업자 상태를 조회합니다.";
    return;
  }
  const checksumOk = bizNoChecksumOk(digits);
  if (st && st.status_text) {
    el.style.color = st.ok === false ? "var(--amber, #d97706)" : "var(--green, #10b981)";
    el.innerHTML = `체크섬 ${checksumOk ? "정상" : "불일치"} · 국세청: <b>${esc(st.status_text || st.status || "조회됨")}</b>${st.tax_type ? ` · ${esc(st.tax_type)}` : ""}${st.note ? ` <span style="font-weight:600;">(${esc(st.note)})</span>` : ""}`;
    return;
  }
  el.style.color = checksumOk ? "var(--muted)" : "var(--red, #dc2626)";
  el.textContent = digits.length === 10
    ? (checksumOk ? "체크섬 정상 — [상태조회]를 눌러 국세청 사업자 상태를 확인하세요." : "체크섬 불일치 — 사업자등록번호 10자리를 다시 확인해 주세요.")
    : `사업자등록번호는 10자리입니다. (현재 ${digits.length}자리)`;
  if (live === "input") {
    const meta = loadOfficeMeta();
    saveOfficeMeta({ ...meta, biz_no: digits, biz_status: null });
  }
}

async function checkSettingsBizStatus() {
  const inp = document.getElementById("sBizNo");
  const badge = document.getElementById("sBizBadge");
  const digits = String((inp && inp.value) || "").replace(/\D/g, "");
  if (!digits || digits.length !== 10) {
    renderSettingsBizBadge(digits, null, "input");
    toast(digits ? "사업자등록번호 10자리를 확인해 주세요." : "사업자등록번호를 먼저 입력해 주세요.");
    return;
  }
  if (badge) { badge.style.color = "var(--muted)"; badge.textContent = "국세청 사업자 상태를 조회하는 중…"; }
  let payload = null;
  try {
    const r = await fetch(`api/biz_status?bno=${encodeURIComponent(digits)}`).then(x => x.json()).catch(() => null);
    if (r && (r.ok || r.status_text || r.note)) {
      payload = { ok: !!r.ok, status: r.status || "", status_text: r.status_text || "", tax_type: r.tax_type || "", note: r.note || "" };
    } else {
      payload = { ok: false, status: "", status_text: "조회 실패", note: "네트워크 또는 서버 오류" };
    }
  } catch (e) {
    payload = { ok: false, status: "", status_text: "조회 실패", note: "네트워크 오류" };
  }
  const meta = loadOfficeMeta();
  saveOfficeMeta({ ...meta, biz_no: digits, biz_status: payload });
  renderSettingsBizBadge(digits, payload, false);
  try { window.dispatchEvent(new CustomEvent("bibi:biz-status", { detail: { ok: !!payload.ok, bno: digits, status_text: payload.status_text || "" } })); } catch (e) {}
  toast(payload.ok ? `국세청 사업자 상태: ${payload.status_text || payload.status || "조회됨"}` : "사업자 상태를 조회하지 못했어요 — 형식 검증 결과를 표시했습니다.");
}

(function bindSettingsBizStatus() {
  const btn = document.getElementById("btnBizStatus");
  const inp = document.getElementById("sBizNo");
  if (inp) {
    inp.addEventListener("input", () => {
      inp.value = String(inp.value || "").replace(/[^0-9]/g, "").slice(0, 10);
      renderSettingsBizBadge(inp.value, null, "input");
    });
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); checkSettingsBizStatus(); } });
  }
  if (btn) btn.addEventListener("click", checkSettingsBizStatus);
})();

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

document.getElementById("btnAdd").addEventListener("click", () => openAddModal(""));
document.getElementById("btnSave").addEventListener("click", saveListing);
document.getElementById("btnDelete").addEventListener("click", deleteListing);
document.getElementById("btnGeocode").addEventListener("click", geocodeFormAddress);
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
    if (t === "road") {
      STATE.map.setMapTypeId(kakao.maps.MapTypeId.ROADMAP);
      if (STATE._districtOn) { STATE.map.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); STATE._districtOn = false; }
    } else if (t === "sky") {
      STATE.map.setMapTypeId(kakao.maps.MapTypeId.HYBRID);
      if (STATE._districtOn) { STATE.map.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); STATE._districtOn = false; }
    } else if (t === "cadastral") {
      STATE._districtOn = !STATE._districtOn;
      if (STATE._districtOn) {
        try { STATE.map.addOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); } catch (e) {}
      } else {
        try { STATE.map.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); } catch (e) {}
      }
      btn.classList.toggle("active", STATE._districtOn);
      btn.setAttribute("aria-pressed", STATE._districtOn ? "true" : "false");
      return;
    }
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
    return;
  }
  const f = _lastLookupFloorRows[Number(val)];
  if (!f) return;
  const label = String(f.flrNoNm || f.floor || f.flr || "").trim();
  const area = Number(f.area || f.areaSqm || 0);
  document.getElementById("fFloor").value = label;
  if (area > 0) document.getElementById("fAreaEx").value = area;
  updateAreaHints();
  const deal = document.getElementById("fDealType").value;
  const dup = sameParcelListings(document.getElementById("fAddress").value)
    .find(m => String(m.floor || "").trim() === label && m.deal_type === deal && String(m.id) !== String(document.getElementById("fId").value || ""));
  const hint = document.getElementById("floorSelectHint");
  if (dup) {
    hint.innerHTML = `<span style="color:#f87171;font-weight:700;">⚠️ 이미 '${esc(label)} · ${esc(deal)}' 매물이 등록돼 있어요. 기존 매물을 수정하거나 그대로 새로 추가할 수 있습니다.</span>`;
  } else {
    hint.textContent = `✅ '${label}' 선택됨${area ? ` · 전용 ${area}㎡ 자동 반영` : ""}`;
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
document.getElementById("fPropType").addEventListener("change", syncDealUnitVisibility);
document.getElementById("fMgmt").addEventListener("input", syncDealUnitVisibility);

// === 법정 서식 (확인·설명서 4종 + 거래계약서) ===
let _legalItem = null;
let _legalMode = "disc";
let _legalTab = "disc_1";
let _legalSubIdx = 0;
let _legalDraft = {};
let _legalPreview = false;
let _legalParcelCache = {};
const LEGAL_FORM_META_VER = {
  disc_1: "별지 제20호서식 (2026.08.11 개정)",
  disc_2: "별지 제20호의2서식 (2020.10.27 개정)",
  disc_3: "별지 제20호의3서식",
  disc_4: "별지 제20호의4서식",
  contract: "시행령 제22조 (2026.08.28 시행)",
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
  const reg = (ex && ex.registry) || null;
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
    pre.seller_name = ex.owner_name || "";
    pre.seller_phone = ex.owner_phone || "";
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

function buildLegalPrintHtml() {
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
        <th>사무소 소재지</th><td colspan="3">${esc(s.office_address || "")}</td>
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
        <div class="lform-tag">공인중개사법 시행령 제22조 (거래계약서 표준 양식)</div>
        <div class="lform-title">부동산 ${esc(dealLbl)} 계약서</div>
        <div class="lform-sub">${lchk("매매", dealLbl === "매매")} ${lchk("전세", dealLbl === "전세")} ${lchk("월세", dealLbl === "월세" || dealLbl === "단기임대")} ${lchk("교환", dealLbl === "교환")}</div>
        <div style="font-size:9.5px;margin-bottom:6px;color:#222;">${esc(partyA)}과 ${esc(partyB)} 쌍방은 아래 표시 부동산에 관하여 다음 계약 내용과 같이 ${esc(dealLbl)}계약을 체결한다.</div>

        <div class="lform-sec">1. 부동산의 표시</div>
        <table class="lform-tbl">
          <colgroup><col style="width:12%"><col style="width:14%"><col style="width:28%"><col style="width:14%"><col style="width:32%"></colgroup>
          <tr><th>소재지</th><td colspan="4">${esc(it.address || "")}</td></tr>
          <tr><th>토 지</th><th>지목 / 대지권</th><td>${esc(d.jimok_pub || "대")}</td><th>면 적</th><td>${esc(areaLand || "-")}</td></tr>
          <tr><th>건 물</th><th>구조 · 용도</th><td>${esc([d.structure, d.use_pub || it.prop_type].filter(Boolean).join(" · ") || it.prop_type || "-")}</td><th>면적 · 층</th><td>${esc([areaEx ? `전용 ${areaEx}` : "", areaSup ? `공급 ${areaSup}` : "", flStr].filter(Boolean).join(" / ") || "-")}</td></tr>
          <tr><th colspan="2">사용승인일 · 방향</th><td>${esc([fmtDateStr(it.approval_date || ""), it.direction].filter(Boolean).join(" · ") || "-")}</td><th>확인설명서 교부일</th><td>${esc(d.disc_issue_date || cd)}</td></tr>
        </table>

        <div class="lform-sec">2. 계약 내용</div>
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
          <tr><th>특약사항<br><span style="font-weight:400;font-size:8.5px;">(그 밖의 약정)</span></th><td class="pre" style="min-height:80px;height:86px;">${esc(d.special_terms || "")}</td></tr>
        </table>

        <div class="lform-box-note">
          본 계약을 증명하기 위하여 계약 당사자가 이의 없음을 확인하고 각각 서명·날인 후 각 1통씩 보관한다. (개업공인중개사는 공인중개사법 시행령 제22조제2항에 따라 본 계약서 사본을 5년간 보존한다.)
        </div>
        <div class="lform-date">${esc(cd)}</div>

        <table class="lform-tbl">
          <colgroup><col style="width:12%"><col style="width:14%"><col style="width:26%"><col style="width:13%"><col style="width:23%"><col style="width:12%"></colgroup>
          <tr><th rowspan="2">${esc(partyA)}</th><th>성명/상호</th><td>${esc(d.seller_name || "")}</td><th>생년월일<br>/사업자</th><td>${esc(d.seller_birth || "")}</td><td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명·날인)</td></tr>
          <tr><th>주소</th><td>${esc(d.seller_addr || "")}</td><th>전화번호</th><td>${esc(d.seller_phone || "")}</td></tr>
          <tr><th rowspan="2">${esc(partyB)}</th><th>성명/상호</th><td>${esc(d.buyer_name || "")}</td><th>생년월일<br>/사업자</th><td>${esc(d.buyer_birth || "")}</td><td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명·날인)</td></tr>
          <tr><th>주소</th><td>${esc(d.buyer_addr || "")}</td><th>전화번호</th><td>${esc(d.buyer_phone || "")}</td></tr>
        </table>
        ${brokerBlock}
        <div class="lform-foot">비비맵 - 매물관리 · 공인중개사법 시행령 제22조 기준</div>
      </div>
    `;
  }

  const formMeta = {
    disc_1: { no: "제20호서식", rev: "<개정 2026. 8. 11.>", sub: "[Ⅰ] (주거용 건축물)", cats: ["단독주택","공동주택","주거용 오피스텔"] },
    disc_2: { no: "제20호의2서식", rev: "<개정 2020. 10. 27.>", sub: "[Ⅱ] (비주거용 건축물)", cats: ["업무용","상업용","공업용"] },
    disc_3: { no: "제20호의3서식", rev: "", sub: "[Ⅲ] (토지)", cats: [] },
    disc_4: { no: "제20호의4서식", rev: "", sub: "[Ⅳ] (입목·광업재단·공장재단)", cats: ["공장재단","광업재단","입목"] },
  };
  const fm = formMeta[_legalTab] || formMeta.disc_1;
  const catRow = fm.cats.length
    ? fm.cats.map(c => lchk(c, (d.subtype || "") === c)).join(" ")
    : esc(it.prop_type || "토지");
  /* [2026.12.26.7] 서식별 항목 번호(법제처 별지 원문) — ⑩~⑮ 영역이 서식마다 번호가 다르다 */
  const noUndisc = _legalTab === "disc_1" ? "⑩" : ((_legalTab === "disc_2" || _legalTab === "disc_3") ? "⑧" : "⑦");
  const noFac = _legalTab === "disc_2" ? "⑨" : "⑪";
  const noWall = _legalTab === "disc_2" ? "⑩" : "⑫";
  const noEnv = _legalTab === "disc_2" ? "⑪" : "⑬";
  const noGuide = _legalTab === "disc_1" ? "⑭" : (_legalTab === "disc_2" ? "⑫" : "");
  const noFee = _legalTab === "disc_2" ? "⑬" : (_legalTab === "disc_3" ? "⑨" : (_legalTab === "disc_4" ? "⑧" : "⑮"));
  const noJiga = _legalTab === "disc_1" ? "⑧" : ("⑥");
  const noTax = _legalTab === "disc_1" ? "⑨" : ("⑦");
  const isFirst = _legalTab === "disc_1";

  return `
    <div class="lform">
      <div class="lform-tag">■ 공인중개사법 시행규칙 [별지 ${esc(fm.no)}] ${esc(fm.rev)}</div>
      <div class="lform-title">중개대상물 확인ㆍ설명서${esc(fm.sub)}</div>
      <div class="lform-sub">( ${catRow} ) &nbsp;&nbsp; ( 거래 형태: ${lchk("매매·교환", dealLbl === "매매" || dealLbl === "교환")} ${lchk("임대", dealLbl !== "매매" && dealLbl !== "교환")} )</div>

      <table class="lform-tbl">
        <colgroup><col style="width:20%"><col style="width:80%"></colgroup>
        <tr><th>확인·설명 근거자료 등<br><span style="font-weight:400;font-size:8.5px;">(자료요구 사항)</span></th><td style="font-size:9px;">${lchk("등기권리증",false)} ${lchk("등기사항증명서",false)} ${lchk("토지대장",true)} ${lchk("건축물대장",_legalTab!=="disc_3")} ${lchk("지적도",false)} ${lchk("임야도",false)} ${lchk("토지이용계획확인서",true)} ${lchk("신탁원부",false)} ${_legalTab==="disc_1"?`${lchk("확정일자 부여현황",false)} ${lchk("국세납세증명서",false)} ${lchk("지방세납세증명서",false)} ${lchk("전입세대확인서",false)} `:""}${lchk("그 밖의 자료(      )",false)}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:20%"><col style="width:80%"></colgroup>
        <tr><th colspan="2" style="background:#e2e8f0;font-size:9.5px;">유 의 사 항</th></tr>
        <tr><th style="font-size:9px;">개업공인중개사의<br>확인·설명 의무</th><td style="font-size:9px;">개업공인중개사는 중개대상물에 관한 권리를 취득하려는 중개의뢰인에게 성실·정확하게 설명하고, 토지대장 등본, 등기사항증명서 등 설명의 근거자료를 제시해야 합니다.</td></tr>
        <tr><th style="font-size:9px;">실제 거래가격 신고</th><td style="font-size:9px;">「부동산 거래신고 등에 관한 법률」에 따른 실제 거래가격은 매수인이 부동산을 양도하는 경우 취득 당시의 실제 거래가액으로 보아 양도차익이 계산될 수 있음을 유의하시기 바랍니다.</td></tr>
      </table>

      <div class="lform-sec">Ⅰ. 개업공인중개사 기본 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:14%"><col style="width:12%"><col style="width:26%"><col style="width:16%"><col style="width:32%"></colgroup>
        <tr>
          <th rowspan="4">① 대상<br>물건의<br>표시</th>
          <th>토 지</th><td colspan="3">소재지: <b>${esc(it.address || "")}</b> &nbsp;|&nbsp; 면적: ${esc(d.land_share || areaLand || "-")} &nbsp;|&nbsp; 공부상 지목: ${esc(d.jimok_pub || "-")} / 실제 이용: ${esc(d.jimok_act || "-")}</td>
        </tr>
        <tr>
          <th>건축물</th><td>전용면적: ${esc(areaEx || "-")}${areaSup ? ` / 공급 ${esc(areaSup)}` : ""}</td><th>대지지분(㎡)</th><td>${esc(d.land_share || "-")}</td>
        </tr>
        <tr>
          <th>준공/구조</th><td>${esc([fmtDateStr(it.approval_date || ""), d.structure].filter(Boolean).join(" · ") || "-")}</td><th>용도(대장/실제)</th><td>${esc(d.use_pub || "-")} / ${esc(d.use_act || "-")}</td>
        </tr>
        <tr>
          <th>층 / 방향</th><td>${esc([flStr, it.direction].filter(Boolean).join(" · ") || "-")} &nbsp; 내진: ${esc(d.seismic || "확인불가")}</td><th>위반건축물 여부</th><td>${legalViolationPrintHtml(d.violation, _legalTab)}</td>
        </tr>
        <tr>
          <th rowspan="2">② 권리<br>관계</th>
          <th>소유권</th><td>${esc(d.owner_rights || "")}</td><th>소유권 외 권리</th><td>${esc(d.other_rights || "")}</td>
        </tr>
        <tr>
          <th>기타 확인</th><td colspan="3"><div class="legal-inline ${isFirst ? "legal-inline-3" : "legal-inline-3"}">
            ${isFirst ? `
            <div class="legal-inline-item"><div class="legal-item-lbl">신탁등기 여부</div><div>${esc(d.trust || "해당 없음")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">공동담보</div><div>${esc(d.joint_mort || "해당 없음")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">계약갱신요구권 행사 여부</div><div>${esc(d.renewal || "해당 없음")}</div></div>` : `
            <div class="legal-inline-item"><div class="legal-item-lbl">민간임대 등록 여부</div><div>${esc(d.priv_rental || "등기부상 기재 미확인")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">임대의무기간·임대개시일</div><div>${esc(d.priv_rental_detail || "-")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">계약갱신요구권 행사 여부</div><div>${esc(d.renewal || "해당 없음")}</div></div>`}
          </div></td>
        </tr>
        <tr>
          <th rowspan="2">③ 토지이용<br>계획·규제</th>
          <th>지역·지구</th><td>${esc(d.zone || "")}</td><th>건폐율 / 용적률</th><td>${esc(d.bcr_far || "")}</td>
        </tr>
        <tr>
          <th>계획·규제</th><td colspan="3">${esc([d.plan_fac, d.permit_area].filter(Boolean).join(" · ") || "-")}</td>
        </tr>
        ${_legalTab === "disc_1" ? `
        <tr>
          <th rowspan="4">④ 임대차<br>확인사항</th>
          <th>확정일자 부여현황 정보</th><td>${esc(d.fixed_date_info || "미확인")}</td><th>국세·지방세 체납정보</th><td>${esc(d.tax_info || "미확인")}</td>
        </tr>
        <tr>
          <th>전입세대 확인서</th><td colspan="3">${esc(d.movein_cert || "해당 없음")}</td>
        </tr>
        <tr>
          <th>최우선변제금</th><td colspan="1">소액임차인 범위: ${esc(d.top_repay_range || "-")}<br>최우선변제금액: <b>${esc(d.top_repay || "-")}</b><div class="legal-basis-note">${esc(legalTopRepayInfo(it, false).basis)}</div></td>
          <th>민간임대 등록</th><td>${esc(d.priv_rental || "등기부상 기재 미확인")}${d.priv_rental_detail ? `<div class="legal-basis-note">${esc(d.priv_rental_detail)}</div>` : ""}</td>
        </tr>
        <tr>
          <td colspan="4" style="font-size:9px;">계약갱신요구권 행사 여부: <b>${esc(d.renewal || "해당 없음")}</b>
            <div style="margin-top:4px;border-top:0.6px dashed #888;padding-top:3px;">※ 개업공인중개사가 “④ 임대차 확인사항”을 임대인 및 임차인에게 설명하였음을 확인함. &nbsp;&nbsp; 개업공인중개사(인) &nbsp;&nbsp; 임대인(인) &nbsp;&nbsp; 임차인(인)</div>
          </td>
        </tr>` : ``}
        <tr>
          <th>⑤ 입지조건</th>
          <td colspan="4"><div class="legal-inline legal-inline-5">
            <div class="legal-inline-item"><div class="legal-item-lbl">도로와의 관계</div><div>${esc(d.road || "-")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">대중교통 (버스·지하철)</div><div>${esc(d.transit || "-")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">교육시설 (초·중·고)</div><div>${esc(d.school || "-")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">대형마트·종합병원</div><div>${esc(d.amenity || "-")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">주차장</div><div>${esc(d.parking_type || it.parking || "-")}</div></div>
          </div></td>
        </tr>
        <tr>
          <th>⑥ 관리사항</th>
          <td colspan="4"><div class="legal-inline" style="grid-template-columns:1fr 1fr;">
            <div class="legal-inline-item"><div class="legal-item-lbl">경비실·관리주체</div><div>${esc(d.security_mgmt || "-")}</div></div>
            <div class="legal-inline-item"><div class="legal-item-lbl">관리비 부과방식·공동관리비</div><div>${esc(d.mgmt_method || "-")}</div></div>
          </div></td>
        </tr>
        <tr>
          <th>⑦ 비선호시설</th>
          <th>1km 이내</th><td colspan="3">${esc(d.dislike_1km || "□ 없음   □ 있음 (       )")}</td>
        </tr>
        ${_legalTab === "disc_4" ? `
        <tr><th>${noTax} 취득 관련 조세</th><td colspan="4">${esc(d.taxes || "-")}</td></tr>` : `
        <tr>
          <th>${noJiga} 공시지가</th>
          <td colspan="1">거래예정: <b>${esc(priceText(it))}</b><br>${esc(d.jiga_pub || "-")}</td>
          <th>${noTax} 취득 관련 조세</th><td>${esc(d.taxes || "-")}</td>
        </tr>`}
      </table>

      <div class="lform-sec">Ⅱ. 개업공인중개사 세부 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:16%"><col style="width:84%"></colgroup>
        <tr><th>${noUndisc} 실제 권리관계<br><span style="font-weight:400;font-size:8.5px;">(비공시 권리)</span></th><td class="pre">${esc(d.undisclosed || "")}</td></tr>
        ${_legalTab === "disc_1" || _legalTab === "disc_2" ? `
        <tr><th>${noFac} 내부·외부<br>시설물의 상태</th><td style="font-size:9.5px;">
          • 수도·전기·배수: ${legalCheckPrintHtml("fac_water_elec", _legalTab, d.fac_water_elec)}<br>
          • 가스·난방방식: ${legalCheckPrintHtml("fac_gas_heat", _legalTab, d.fac_gas_heat)}<br>
          • 소방·승강기·IT: ${legalCheckPrintHtml("fac_fire_elev", _legalTab, d.fac_fire_elev)}
        </td></tr>
        <tr><th>${noWall} 벽면·바닥·도배</th><td style="font-size:9.5px;">${legalCheckPrintHtml("wall_floor", _legalTab, d.wall_floor)}</td></tr>
        <tr><th>${noEnv} 환경조건</th><td style="font-size:9.5px;">${legalCheckPrintHtml("env", _legalTab, d.env)}</td></tr>
        ` : _legalTab === "disc_4" ? `
        <tr><th>③ 재단목록·등기부 내역</th><td class="pre">${esc(d.reg_detail || "")}</td></tr>
        ` : ``}
        <tr><th>${noGuide ? noGuide + " " : ""}현장안내자</th><td style="font-size:9.5px;">${esc(d.guide_person || "□ 개업공인중개사  □ 소속공인중개사  □ 중개보조원(신고: □ 예 □ 아니오)  □ 해당 없음")}</td></tr>
      </table>
      <div style="font-size:8.5px;color:#444;margin:2px 0 6px;">※ 중개보조원은 「공인중개사법」 제18조의4에 따라 현장안내 등 중개업무를 보조하는 경우 본인이 중개보조원이라는 사실을 미리 알려야 합니다.</div>

      <div class="lform-sec">Ⅲ. 중개보수 등에 관한 사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:20%"><col style="width:22%"><col style="width:16%"><col style="width:16%"><col style="width:26%"></colgroup>
        <tr><th>${noFee} 중개보수 및 실비</th><th>중개보수</th><th>실비</th><th>계</th><th>지급시기</th></tr>
        <tr><td></td><td>${esc(d.fee_broker || "-")}</td><td>${esc(d.fee_expense || "-")}</td><td><b>${esc(d.fee_total || "-")}</b></td><td>${esc(d.fee_due || "계약 시·잔금 시 (협의)")}</td></tr>
        <tr><th>산출내역</th><td colspan="4" class="pre" style="white-space:pre-line;">${esc(d.broker_fee || "")}</td></tr>
      </table>
      <div style="font-size:9px;color:#444;margin-bottom:6px;">※ 중개보수는 시·도 조례로 정한 요율한도에서 중개의뢰인과 개업공인중개사가 협의하여 결정하며, 부가가치세는 별도로 부과될 수 있습니다.</div>

      <div class="lform-box-note">
        「공인중개사법」 제25조제3항 및 제30조제5항에 따라 거래당사자는 개업공인중개사로부터 위 중개대상물에 관한 확인·설명 및 손해배상책임의 보장에 관한 설명을 듣고, 같은 법 시행령 제21조제3항에 따른 본 확인·설명서와 같은 법 시행령 제24조제2항에 따른 손해배상책임 보장 증명서류(사본 또는 전자문서)를 수령합니다.
      </div>
      <div class="lform-date">${y}년 &nbsp; ${m}월 &nbsp; ${day}일</div>
      <table class="lform-tbl">
        <colgroup><col style="width:14%"><col style="width:24%"><col style="width:12%"><col style="width:14%"><col style="width:24%"><col style="width:12%"></colgroup>
        <tr>
          <th>매도인(임대인)</th><td style="font-size:9px;">성명: ${esc(d.seller_name || "")}<br>연락처: ${esc(d.seller_phone || "")}</td><td class="c" style="font-size:8.5px;color:#444;">(서명 또는 날인)</td>
          <th>매수인(임차인)</th><td style="font-size:9px;">성명: ${esc(d.buyer_name || "")}<br>연락처: ${esc(d.buyer_phone || "")}</td><td class="c" style="font-size:8.5px;color:#444;">(서명 또는 날인)</td>
        </tr>
      </table>
      ${brokerBlock}
      <div class="lform-foot">210mm×297mm[백상지(80g/㎡)] · 비비맵 - 매물관리 (법제처 [별지 ${esc(fm.no)}] 기준)</div>
    </div>
  `;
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
  if (box) box.innerHTML = "<div style=\"padding:24px;text-align:center;color:var(--muted);font-size:12px;\">주소 검색을 불러오는 중…</div>";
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
    if (box) box.innerHTML = "<div style=\"padding:24px;text-align:center;color:var(--red);font-size:12px;\">주소 검색 서비스를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</div>";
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
  bg.addEventListener("click", ev => { if (ev.target === bg) closeLegalDatePopup(); });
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
  if (e.key === "Escape" && document.getElementById("legalDatePopBg")) {
    e.preventDefault(); e.stopImmediatePropagation(); closeLegalDatePopup();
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
      <tr><th>사무소 소재지</th><td colspan="3">${esc(s.office_address || "")}</td></tr>
      <tr>
        <th>대표 / 소속</th><th>성명(대표자)</th><td>${esc(s.broker_name || "")}</td>
        <th>전화번호</th><td>${esc(s.office_phone || "")}</td>
        <td class="c" style="font-size:8.5px;color:#444;">(서명 및 날인)</td>
      </tr>
    </table>`;
  const hintBar = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;color:#1d4ed8;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:4px 8px;margin-bottom:6px;">📝 서식 표 안을 직접 눌러 입력·체크할 수 있어요 · 입력 내용은 저장 버튼을 눌러야 반영됩니다</div>`;

  if (_legalTab === "contract") {
    const isRent = dealLbl === "월세" || dealLbl === "전세" || dealLbl === "단기임대";
    const partyA = dealLbl === "매매" ? "매도인" : "임대인";
    const partyB = dealLbl === "매매" ? "매수인" : "임차인";
    const cd = vo("contract_date") || `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return `<div class="lform-edit-wrap">${hintBar}
      <div class="lform">
        <div class="lform-tag">공인중개사법 시행령 제22조 (거래계약서 표준 양식)</div>
        <div class="lform-title">부동산 ${esc(dealLbl)} 계약서</div>
        <div class="lform-sub">${lchk("매매", dealLbl === "매매")} ${lchk("전세", dealLbl === "전세")} ${lchk("월세", dealLbl === "월세" || dealLbl === "단기임대")} ${lchk("교환", dealLbl === "교환")}</div>
        <div style="font-size:9.5px;margin-bottom:6px;color:#222;">${esc(partyA)}과 ${esc(partyB)} 쌍방은 아래 표시 부동산에 관하여 다음 계약 내용과 같이 ${esc(dealLbl)}계약을 체결한다.</div>

        <div class="lform-sec">1. 부동산의 표시</div>
        <table class="lform-tbl">
          <colgroup><col style="width:12%"><col style="width:14%"><col style="width:28%"><col style="width:14%"><col style="width:32%"></colgroup>
          <tr><th>소재지</th><td colspan="4">${esc(it.address || "")}</td></tr>
          <tr><th>토 지</th><th>지목 / 대지권</th><td>${inp("jimok_pub", "대")}</td><th>면 적</th><td>${esc(areaLand || "-")}</td></tr>
          <tr><th>건 물</th><th>구조 · 용도</th><td>${inp("structure", "구조")} / ${inp("use_pub", "용도")}</td><th>면적 · 층</th><td>${esc([areaEx ? `전용 ${areaEx}` : "", areaSup ? `공급 ${areaSup}` : "", flStr].filter(Boolean).join(" / ") || "-")}</td></tr>
          <tr><th colspan="2">사용승인일 · 방향</th><td>${esc([fmtDateStr(it.approval_date || ""), it.direction].filter(Boolean).join(" · ") || "-")}</td><th>확인설명서 교부일</th><td>${dateInp("disc_issue_date")}</td></tr>
        </table>

        <div class="lform-sec">2. 계약 내용</div>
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
          <tr><th>특약사항<br><span style="font-weight:400;font-size:8.5px;">(그 밖의 약정)</span></th><td>${area("special_terms", 4)}</td></tr>
        </table>

        <div class="lform-box-note">
          본 계약을 증명하기 위하여 계약 당사자가 이의 없음을 확인하고 각각 서명·날인 후 각 1통씩 보관한다. (개업공인중개사는 공인중개사법 시행령 제22조제2항에 따라 본 계약서 사본을 5년간 보존한다.)
        </div>
        <div class="lform-date">계약일: ${dateInp("contract_date")}</div>

        <table class="lform-tbl">
          <colgroup><col style="width:12%"><col style="width:14%"><col style="width:26%"><col style="width:13%"><col style="width:23%"><col style="width:12%"></colgroup>
          <tr><th rowspan="2">${esc(partyA)}</th><th>성명/상호</th><td>${inp("seller_name")}</td><th>생년월일<br>/사업자</th><td>${bizInp("seller_birth")}</td><td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명·날인)</td></tr>
          <tr><th>주소</th><td>${addrInp("seller_addr")}</td><th>전화번호</th><td>${inp("seller_phone")}</td></tr>
          <tr><th rowspan="2">${esc(partyB)}</th><th>성명/상호</th><td>${inp("buyer_name")}</td><th>생년월일<br>/사업자</th><td>${bizInp("buyer_birth")}</td><td rowspan="2" class="c" style="font-size:8.5px;color:#444;">(서명·날인)</td></tr>
          <tr><th>주소</th><td>${addrInp("buyer_addr")}</td><th>전화번호</th><td>${inp("buyer_phone")}</td></tr>
        </table>
        ${brokerBlock}
        <div class="lform-foot">비비맵 - 매물관리 · 공인중개사법 시행령 제22조 기준</div>
      </div>
    </div>`;
  }

  const formMeta = {
    disc_1: { no: "제20호서식", rev: "<개정 2026. 8. 11.>", sub: "[Ⅰ] (주거용 건축물)", cats: ["단독주택", "공동주택", "주거용 오피스텔"] },
    disc_2: { no: "제20호의2서식", rev: "<개정 2020. 10. 27.>", sub: "[Ⅱ] (비주거용 건축물)", cats: ["업무용", "상업용", "공업용"] },
    disc_3: { no: "제20호의3서식", rev: "", sub: "[Ⅲ] (토지)", cats: [] },
    disc_4: { no: "제20호의4서식", rev: "", sub: "[Ⅳ] (입목·광업재단·공장재단)", cats: ["공장재단", "광업재단", "입목"] },
  };
  const fm = formMeta[_legalTab] || formMeta.disc_1;
  const noUndisc = _legalTab === "disc_1" ? "⑩" : ((_legalTab === "disc_2" || _legalTab === "disc_3") ? "⑧" : "⑦");
  const noFac = _legalTab === "disc_2" ? "⑨" : "⑪";
  const noWall = _legalTab === "disc_2" ? "⑩" : "⑫";
  const noEnv = _legalTab === "disc_2" ? "⑪" : "⑬";
  const noGuide = _legalTab === "disc_1" ? "⑭" : (_legalTab === "disc_2" ? "⑫" : "");
  const noFee = _legalTab === "disc_2" ? "⑬" : (_legalTab === "disc_3" ? "⑨" : (_legalTab === "disc_4" ? "⑧" : "⑮"));
  const noJiga = _legalTab === "disc_1" ? "⑧" : "⑥";
  const noTax = _legalTab === "disc_1" ? "⑨" : "⑦";
  const catRow = fm.cats.length ? `<select class="lin" data-lk="subtype" style="display:inline-block;width:auto;min-width:120px;">${fm.cats.map(c => `<option${vo("subtype") === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>` : esc(it.prop_type || "토지");
  const isFirst = _legalTab === "disc_1";
  const isSecond = _legalTab === "disc_2";

  return `<div class="lform-edit-wrap">${hintBar}
    <div class="lform">
      <div class="lform-tag">■ 공인중개사법 시행규칙 [별지 ${esc(fm.no)}] ${esc(fm.rev)}</div>
      <div class="lform-title">중개대상물 확인ㆍ설명서${esc(fm.sub)}</div>
      <div class="lform-sub">( ${catRow} ) &nbsp;&nbsp; ( 거래 형태: ${lchk("매매·교환", dealLbl === "매매" || dealLbl === "교환")} ${lchk("임대", dealLbl !== "매매" && dealLbl !== "교환")} )</div>

      <table class="lform-tbl">
        <colgroup><col style="width:20%"><col style="width:80%"></colgroup>
        <tr><th>확인·설명 근거자료 등<br><span style="font-weight:400;font-size:8.5px;">(자료요구 사항)</span></th><td style="font-size:9px;">${lchk("등기권리증", false)} ${lchk("등기사항증명서", false)} ${lchk("토지대장", true)} ${lchk("건축물대장", _legalTab !== "disc_3")} ${lchk("지적도", false)} ${lchk("임야도", false)} ${lchk("토지이용계획확인서", true)} ${lchk("신탁원부", false)} ${isFirst ? `${lchk("확정일자 부여현황", false)} ${lchk("국세납세증명서", false)} ${lchk("지방세납세증명서", false)} ${lchk("전입세대확인서", false)} ` : ""}${lchk("그 밖의 자료(      )", false)}</td></tr>
      </table>
      <table class="lform-tbl">
        <colgroup><col style="width:20%"><col style="width:80%"></colgroup>
        <tr><th colspan="2" style="background:#e2e8f0;font-size:9.5px;">유 의 사 항</th></tr>
        <tr><th style="font-size:9px;">개업공인중개사의<br>확인·설명 의무</th><td style="font-size:9px;">개업공인중개사는 중개대상물에 관한 권리를 취득하려는 중개의뢰인에게 성실·정확하게 설명하고, 토지대장 등본, 등기사항증명서 등 설명의 근거자료를 제시해야 합니다.</td></tr>
        <tr><th style="font-size:9px;">실제 거래가격 신고</th><td style="font-size:9px;">「부동산 거래신고 등에 관한 법률」에 따른 실제 거래가격은 매수인이 부동산을 양도하는 경우 취득 당시의 실제 거래가액으로 보아 양도차익이 계산될 수 있음을 유의하시기 바랍니다.</td></tr>
      </table>

      <div class="lform-sec">Ⅰ. 개업공인중개사 기본 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:14%"><col style="width:12%"><col style="width:26%"><col style="width:16%"><col style="width:32%"></colgroup>
        <tr>
          <th rowspan="4">① 대상<br>물건의<br>표시</th>
          <th>토 지</th><td colspan="3">소재지: <b>${esc(it.address || "")}</b> &nbsp;|&nbsp; 면적: ${inp("land_share", "대지면적")} &nbsp;|&nbsp; 공부상 지목: ${inp("jimok_pub")} / 실제 이용: ${inp("jimok_act")}</td>
        </tr>
        <tr>
          <th>건축물</th><td>전용면적: ${esc(areaEx || "-")}${areaSup ? ` / 공급 ${esc(areaSup)}` : ""}</td><th>대지지분(㎡)</th><td>${inp("land_share", "대지지분")}</td>
        </tr>
        <tr>
          <th>준공/구조</th><td>${esc(fmtDateStr(it.approval_date || ""))} · ${inp("structure", "구조")}</td><th>용도(대장/실제)</th><td>${inp("use_pub", "대장상 용도")} / ${inp("use_act", "실제 용도")}</td>
        </tr>
        <tr>
          <th>층 / 방향</th><td>${esc(flStr || "-")} · ${esc(it.direction || "")} &nbsp; 내진: ${inp("seismic", "내진설계/능력")}</td><th>위반건축물 여부</th><td>${legalViolationEditorHtml(vo("violation"), _legalTab)}</td>
        </tr>
        <tr>
          <th rowspan="2">② 권리<br>관계</th>
          <th>소유권</th><td>${area("owner_rights", 1)}</td><th>소유권 외 권리</th><td>${area("other_rights", 1)}</td>
        </tr>
        <tr>
          <th>기타 확인</th><td colspan="3"><div class="legal-inline legal-inline-3">
            ${isFirst ? `
            <div class="legal-inline-item"><div class="legal-item-lbl">신탁등기 여부</div>${inp("trust", "해당 없음")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">공동담보</div>${inp("joint_mort", "해당 없음")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">계약갱신요구권 행사 여부</div>${inp("renewal", "해당 없음")}</div>` : `
            <div class="legal-inline-item"><div class="legal-item-lbl">민간임대 등록 여부</div>${sel("priv_rental", ["등기부상 기재 미확인", "등록 — 민간임대주택(갑구 부기등기)", "확인 필요"])}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">임대의무기간·임대개시일</div>${inp("priv_rental_detail", "예: 의무기간 8년 · 개시일 2024-01-01")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">계약갱신요구권 행사 여부</div>${sel("renewal", ["해당 없음", "확인(첨부)", "서류 미확인"])}</div>`}
          </div></td>
        </tr>
        <tr>
          <th rowspan="2">③ 토지이용<br>계획·규제</th>
          <th>지역·지구</th><td>${inp("zone", "용도지역/지구")}</td><th>건폐율 / 용적률</th><td>${inp("bcr_far", "건폐율 % / 용적률 %")}</td>
        </tr>
        <tr>
          <th>계획·규제</th><td colspan="3">${inp("plan_fac", "도시·군계획시설 / 지구단위계획")} <div style="margin-top:2px;">${inp("permit_area", "토지거래허가구역·투기지역 등")}</div></td>
        </tr>
        ${isFirst ? `
        <tr>
          <th rowspan="4">④ 임대차<br>확인사항</th>
          <th>확정일자 부여현황 정보</th><td>${sel("fixed_date_info", ["임대인 자료 제출", "열람 동의", "미확인", "해당 없음"])}</td>
          <th>국세·지방세 체납정보</th><td>${sel("tax_info", ["임대인 자료 제출", "열람 동의", "미확인", "해당 없음"])}</td>
        </tr>
        <tr>
          <th>전입세대 확인서</th><td colspan="3">${sel("movein_cert", ["확인(확인서류 첨부)", "미확인(열람·교부 신청방법 설명)", "해당 없음"])}</td>
        </tr>
        <tr>
          <th>최우선변제금</th><td colspan="1"><div class="legal-inline" style="grid-template-columns:1fr 1fr;">
            <div class="legal-inline-item"><div class="legal-item-lbl">소액임차인 범위</div>${inp("top_repay_range", "예: 8,500만원 이하")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">최우선변제금액</div>${inp("top_repay", "예: 최대 2,800만원")}</div>
          </div><div class="legal-basis-note">${esc(legalTopRepayInfo(it, false).basis)}</div></td>
          <th>민간임대 등록</th><td>${sel("priv_rental", ["등기부상 기재 미확인", "등록 — 민간임대주택(갑구 부기등기)", "확인 필요"])}${inp("priv_rental_detail", "임대의무기간·임대개시일·비고")}</td>
        </tr>
        <tr>
          <th>계약갱신요구권 행사 여부</th><td>${sel("renewal", ["해당 없음", "확인(첨부)", "서류 미확인"])}</td>
          <td colspan="2" style="font-size:9px;">※ 개업공인중개사가 “④ 임대차 확인사항”을 임대인 및 임차인에게 설명하였음을 확인함. &nbsp; 개업공인중개사(인) · 임대인(인) · 임차인(인)</td>
        </tr>` : ``}
        <tr>
          <th>⑤ 입지조건</th>
          <td colspan="4"><div class="legal-inline legal-inline-5">
            <div class="legal-inline-item"><div class="legal-item-lbl">도로와의 관계 (폭×포장·접근성)</div>${inp("road", "도로와의 관계")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">대중교통 (버스·지하철·도보)</div>${inp("transit", "대중교통")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">교육시설 (초·중·고·도보)</div>${inp("school", "교육시설")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">대형마트·종합병원</div>${inp("amenity", "대형마트·종합병원")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">주차장 구분 (전용/공동/없음)</div>${inp("parking_type", "주차장 구분")}</div>
          </div></td>
        </tr>
        <tr>
          <th>⑥ 관리사항</th>
          <td colspan="4"><div class="legal-inline" style="grid-template-columns:1fr 1fr;">
            <div class="legal-inline-item"><div class="legal-item-lbl">경비실·관리주체</div>${inp("security_mgmt", "경비·관리주체 (위탁/자체)")}</div>
            <div class="legal-inline-item"><div class="legal-item-lbl">관리비 부과방식·공동관리비</div>${inp("mgmt_method", "관리비 부과방식")}</div>
          </div></td>
        </tr>
        <tr>
          <th>⑦ 비선호시설</th>
          <th>1km 이내</th><td colspan="3">${inp("dislike_1km", "없음 / 있음(위치) — 반경 1km 자동 조회")}</td>
        </tr>
        ${_legalTab === "disc_3" ? `<tr><th>⑨ 면적 비고</th><td colspan="4">${inp("area_note", "지적·면적 비고")}</td></tr>` : ``}
        ${_legalTab === "disc_4" ? `
        <tr><th>${noTax} 취득 관련 조세</th><td colspan="4">${area("taxes", 2)}</td></tr>` : `
        <tr>
          <th>${noJiga} 공시지가</th>
          <td colspan="1">거래예정: <b>${esc(priceText(it))}</b><div style="margin-top:2px;">${inp("jiga_pub", "개별공시지가 / 주택공시가격")}</div></td>
          <th>${noTax} 취득 관련 조세</th><td>${area("taxes", 2)}</td>
        </tr>`}
      </table>

      <div class="lform-sec">Ⅱ. 개업공인중개사 세부 확인사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:16%"><col style="width:84%"></colgroup>
        <tr><th>${noUndisc} 실제 권리관계<br><span style="font-weight:400;font-size:8.5px;">(비공시 권리)</span></th><td>${area("undisclosed", 2)}</td></tr>
        ${(isFirst || isSecond) ? `
        <tr><th>${noFac} 내부·외부<br>시설물의 상태</th><td style="font-size:9.5px;">
          <div>• 수도·전기·배수: ${legalCheckEditorCellHtml("fac_water_elec", _legalTab, vo("fac_water_elec"))}</div>
          <div style="margin-top:2px;">• 가스·난방방식: ${legalCheckEditorCellHtml("fac_gas_heat", _legalTab, vo("fac_gas_heat"))}</div>
          <div style="margin-top:2px;">• 소방·승강기·IT: ${legalCheckEditorCellHtml("fac_fire_elev", _legalTab, vo("fac_fire_elev"))}</div>
        </td></tr>
        <tr><th>${noWall} 벽면·바닥·도배</th><td>${legalCheckEditorCellHtml("wall_floor", _legalTab, vo("wall_floor"))}</td></tr>
        <tr><th>${noEnv} 환경조건</th><td>${legalCheckEditorCellHtml("env", _legalTab, vo("env"))}</td></tr>
        ` : (_legalTab === "disc_4" ? `
        <tr><th>③ 재단목록·등기부 내역</th><td>${area("reg_detail", 2)}</td></tr>
        ` : ``)}
        <tr><th>${noGuide ? noGuide + " " : ""}현장안내자</th><td>${inp("guide_person", "개업공인중개사 / 소속 / 중개보조원(신분고지)")}</td></tr>
      </table>
      <div style="font-size:8.5px;color:#444;margin:2px 0 6px;">※ 중개보조원은 「공인중개사법」 제18조의4에 따라 현장안내 등 중개업무를 보조하는 경우 본인이 중개보조원이라는 사실을 미리 알려야 합니다.</div>

      <div class="lform-sec">Ⅲ. 중개보수 등에 관한 사항</div>
      <table class="lform-tbl">
        <colgroup><col style="width:20%"><col style="width:22%"><col style="width:16%"><col style="width:16%"><col style="width:26%"></colgroup>
        <tr><th>${noFee} 중개보수 및 실비</th><th>중개보수</th><th>실비</th><th>계</th><th>지급시기</th></tr>
        <tr>
          <td>거래예정금액<br><b>${esc(priceText(it))}</b></td>
          <td>${inp("fee_broker", "예: 1,234,000원")}</td>
          <td>${inp("fee_expense", "실비 (없으면 비움)")}</td>
          <td>${inp("fee_total", "자동 합계")}</td>
          <td>${inp("fee_due", "예: 계약 시·잔금 시")}</td>
        </tr>
        <tr><th>산출내역</th><td colspan="4">${area("broker_fee", 5)}</td></tr>
      </table>
      <div style="font-size:9px;color:#444;margin-bottom:6px;">※ 중개보수는 시·도 조례로 정한 요율한도에서 중개의뢰인과 개업공인중개사가 협의하여 결정하며, 부가가치세는 별도로 부과될 수 있습니다. 중개보수는 매물의 거래유형·물건유형·가격에서 자동 계산한 상한 참고치이며, 협의 금액·실비에 맞게 직접 수정할 수 있습니다.</div>

      <div class="lform-box-note">
        「공인중개사법」 제25조제3항 및 제30조제5항에 따라 거래당사자는 개업공인중개사로부터 위 중개대상물에 관한 확인·설명 및 손해배상책임의 보장에 관한 설명을 듣고, 같은 법 시행령 제21조제3항에 따른 본 확인·설명서와 같은 법 시행령 제24조제2항에 따른 손해배상책임 보장 증명서류(사본 또는 전자문서)를 수령합니다.
      </div>
      <div class="lform-date">${y}년 &nbsp; ${m}월 &nbsp; ${day}일</div>
      <table class="lform-tbl">
        <colgroup><col style="width:14%"><col style="width:24%"><col style="width:12%"><col style="width:14%"><col style="width:24%"><col style="width:12%"></colgroup>
        <tr>
          <th>매도인(임대인)</th><td style="font-size:9px;">성명: ${inp("seller_name")}<br>연락처: ${inp("seller_phone")}</td><td class="c" style="font-size:8.5px;color:#444;">(서명 또는 날인)</td>
          <th>매수인(임차인)</th><td style="font-size:9px;">성명: ${inp("buyer_name")}<br>연락처: ${inp("buyer_phone")}</td><td class="c" style="font-size:8.5px;color:#444;">(서명 또는 날인)</td>
        </tr>
      </table>
      ${brokerBlock}
      <div class="lform-foot">210mm×297mm[백상지(80g/㎡)] · 비비맵 - 매물관리 (법제처 [별지 ${esc(fm.no)}] 기준)</div>
    </div>
  </div>`;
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
  window.print();
  if (!prev && !locked) area.style.display = "none";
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
  renderList();
});
bindSearchHistoryInput("mapAddrInput", "mapHistDd", q => searchMapAddress(q));
bindSearchHistoryInput("fAddress", "formHistDd", () => geocodeFormAddress());
/* [2026.12.27.15] 매물관리 주소 입력창에도 실시간 자동완성(/api/addr_suggest) 적용 */
bindMgrAddrSuggest("mapAddrInput", "mapHistDd", q => searchMapAddress(q));
bindMgrAddrSuggest("fAddress", "formHistDd", () => geocodeFormAddress());
syncUnitToggleUI();
syncDealUnitVisibility();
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
      const mi = document.getElementById("mapAddrInput");
      if (mi) mi.value = "";
      closeParcelOverlay();
      clearSearchPolygons();
      renderList();
      if (STATE.map) { try { STATE.map.relayout(); } catch (e) {} }
      fitAllMarkers(STATE.listings);
    } else {
      renderList();
    }
  });
});
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => requestCloseModal(b.dataset.close)));

/* [2026.12.27.1] formModal · legalModal · settingsModal 은 배경(오버레이) 클릭으로 닫지 않는다 — 닫기(×) 버튼을 눌렀을 때만 닫힘 (ESC 는 유지) */

/* ESC: 로드뷰 창이 열려 있으면 창만 닫고(로드뷰 모드 유지), 열린 모달이 있으면 가장 위 모달을 닫는다(미저장 변경 시 확인). */
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const dlg = document.getElementById("bibiDialogBg");
  if (dlg && dlg.classList.contains("open")) return;
  const rv = document.getElementById("roadviewModal");
  if (rv && rv.classList.contains("open")) { e.preventDefault(); closeModal("roadviewModal"); return; }
  const openIds = ["postcodeModal", "deleteConfirmModal", "cancelContractModal", "adModal", "reportModal", "legalModal", "formModal", "settingsModal"];
  for (let i = 0; i < openIds.length; i++) {
    const m = document.getElementById(openIds[i]);
    if (m && m.classList.contains("open")) {
      e.preventDefault();
      if (DIRTY_GUARD_MODALS[openIds[i]]) requestCloseModal(openIds[i]);
      else closeModal(openIds[i]);
      return;
    }
  }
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
document.querySelectorAll("[data-mtab-btn]").forEach(b => {
  b.addEventListener("click", () => {
    document.getElementById("app").setAttribute("data-mtab", b.dataset.mtabBtn);
    document.querySelectorAll("[data-mtab-btn]").forEach(x => x.classList.toggle("active", x === b));
    if (b.dataset.mtabBtn === "map" && STATE.map) {
      setTimeout(() => {
        STATE.map.relayout();
        if (STATE.activeId) {
          const it = STATE.listings.find(x => x.id === STATE.activeId);
          if (it && it.lat != null && it.lng != null) {
            STATE.map.setCenter(new kakao.maps.LatLng(it.lat, it.lng));
            STATE.map.setLevel(1);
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
  if (_bibiBC) { try { _bibiBC.postMessage({ type: "theme", theme: next }); } catch (e) {} }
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
  document.getElementById("sOfficePhone").value = it.office_phone || "";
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
    office_phone: it.office_phone || "",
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
            ? `<div style="padding:10px 12px;font-size:12px;color:var(--muted);">자동완성 색인 준비 중… 오른쪽 [검색] 버튼으로 조회할 수 있어요.</div>`
            : `<div style="padding:10px 12px;font-size:12px;color:var(--muted);">'${esc(q)}'에 해당하는 사무소가 없어요.</div>`;
          dd.hidden = false;
          return;
        }
        dd.innerHTML = items.map((x, i) => `
          <button type="button" data-sug-office="${i}" style="display:block;width:100%;text-align:left;padding:8px 11px;border:0;border-bottom:1px solid var(--border);background:transparent;color:var(--ink);cursor:pointer;font-size:12px;line-height:1.4;">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <b>${esc(x.office_name)}</b>
              <span style="color:var(--accent-text);font-size:11px;font-weight:700;white-space:nowrap;">개공 ${esc(x.broker_name || "-")}${x.status_name && x.status_name !== "영업중" ? ` · ${esc(x.status_name)}` : ""}</span>
            </div>
            <div style="font-size:11px;color:var(--muted);">${esc(x.reg_no)} · ${esc(x.office_addr)}${x.matched_agents ? ` · 소속 ${esc(x.matched_agents)}` : (x.staff_cnt ? ` · ${esc(x.staff_cnt)}` : "")}</div>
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
 * [2026.12.27.15] PPT형 PDF 분석 리포트 — 매물관리
 *   · 대상 6종: 매도자 · 매수자(투자/사업성 체크) · 임대인 · 임차인 · 공동중개 · 세무 상담
 *   · 대상별 맞춤 입력 모달 + 등기부 연동(공통 RegistryUI 재사용)
 *   · 공동중개용은 집주인 연락처·비공개 메모·등기부 개인정보를 반드시 제외
 *   · 가로형(16:9) PPT 슬라이드 HTML 미리보기 → 인쇄(Windows/Mac 'PDF로 저장')로 PDF 생성
 * ══════════════════════════════════════════════════════════════════════ */
const REPORT_TARGETS = {
  seller: {
    name: "매도자", icon: "🏷️", sub: "매도가·중개보수·세일즈 포인트", registry: true,
    fields: [
      { k: "askPrice", label: "희망 매도가 (만원)", type: "money", ph: "예: 180,000" },
      { k: "minPrice", label: "최소 협의가 (만원, 선택)", type: "money", ph: "예: 172,000" },
      { k: "timeline", label: "희망 매도 시기 (선택)", type: "text", ph: "예: 2027년 상반기" },
      { k: "reason", label: "매도 사유 (선택)", type: "text", ph: "예: 이주·자금 계획" },
      { k: "note", label: "매도인께 전할 메모 (선택)", type: "textarea", ph: "예: 1월 중 입주 가능, 임차인 협의 완료" },
    ],
  },
  buyer: {
    name: "매수자 (투자/사업성 체크)", icon: "📈", sub: "매수 희망가·임대수익률·사업성 체크리스트", registry: true,
    fields: [
      { k: "hopePrice", label: "예상 매수 희망가 (만원)", type: "money", ph: "예: 170,000" },
      { k: "equity", label: "자기자본 (만원, 선택)", type: "money", ph: "예: 70,000" },
      { k: "loan", label: "예상 대출금 (만원, 선택)", type: "money", ph: "예: 100,000" },
      { k: "rate", label: "대출 금리 (연 %, 선택)", type: "num", ph: "예: 4.2" },
      { k: "deposit", label: "예상 임대 보증금 (만원, 선택)", type: "money", ph: "예: 30,000" },
      { k: "rent", label: "예상 월세 (만원/월, 선택)", type: "money", ph: "예: 250" },
      { k: "holdYears", label: "보유 예정 기간 (년, 선택)", type: "num", ph: "예: 5" },
      { k: "note", label: "체크 포인트 메모 (선택)", type: "textarea", ph: "예: 리모델링 후 임대 예정" },
    ],
  },
  landlord: {
    name: "임대인", icon: "🔑", sub: "희망 보증금·월세·전세가율·임대 체크", registry: false,
    fields: [
      { k: "deposit", label: "희망 보증금 (만원)", type: "money", ph: "예: 30,000" },
      { k: "rent", label: "희망 월세 (만원/월)", type: "money", ph: "예: 250" },
      { k: "mgmt", label: "관리비 (만원/월, 선택)", type: "money", ph: "예: 10" },
      { k: "availDate", label: "입주 가능일 (선택)", type: "text", ph: "예: 즉시 / 2027-01 중순" },
      { k: "note", label: "임대인께 전할 메모 (선택)", type: "textarea", ph: "예: 공실 최소화, 장기 임차인 선호" },
    ],
  },
  tenant: {
    name: "임차인", icon: "🏠", sub: "예산·월 부담·권리관계·임차 체크리스트", registry: true,
    fields: [
      { k: "budgetDeposit", label: "희망 보증금 예산 (만원, 선택)", type: "money", ph: "예: 20,000" },
      { k: "budgetRent", label: "희망 월세 예산 (만원/월, 선택)", type: "money", ph: "예: 150" },
      { k: "moveIn", label: "희망 입주일 (선택)", type: "text", ph: "예: 2027-02 초" },
      { k: "note", label: "임차인께 전할 메모 (선택)", type: "textarea", ph: "예: 주차 1대 필요" },
    ],
  },
  cobroker: {
    name: "공동중개", icon: "🤝", sub: "거래 조건·중개 수수료 (연락처·비공개 메모 제외)", registry: false,
    fields: [
      { k: "feeAmount", label: "공동중개 수수료 금액 (만원, 선택)", type: "money", ph: "예: 200" },
      { k: "feeRate", label: "공동중개 수수료율 (%, 선택)", type: "num", ph: "예: 0.4" },
      { k: "shareScope", label: "공유 범위 (선택)", type: "text", ph: "예: 물건 요약·거래조건만" },
      { k: "note", label: "공동중개 조건 메모 (선택)", type: "textarea", ph: "예: 손님 확인 후 협의" },
    ],
  },
  tax: {
    name: "세무 상담", icon: "🧾", sub: "취득가·보유기간·양도가·등기 권리관계", registry: true,
    fields: [
      { k: "acqPrice", label: "취득가액 (만원)", type: "money", ph: "예: 120,000" },
      { k: "acqDate", label: "취득일 (YYYY-MM-DD)", type: "text", ph: "예: 2019-05-10" },
      { k: "salePrice", label: "예상 양도가액 (만원)", type: "money", ph: "예: 180,000" },
      { k: "expense", label: "필요경비 (만원, 선택)", type: "money", ph: "예: 5,000" },
      { k: "note", label: "세무 상담 메모 (선택)", type: "textarea", ph: "예: 1세대1주택 여부 확인 필요" },
    ],
  },
};
const REPORT_TARGET_ORDER = ["seller", "buyer", "landlord", "tenant", "cobroker", "tax"];
const ReportState = {
  listingId: null, target: "", inputs: {}, preview: false, loading: false, err: "",
  lookup: null, lookupErr: "", reg: null, slidesHtml: "", regBusy: false,
};
const _reportLookupCache = {};

function _repIt() {
  return STATE.listings.find(x => x.id === ReportState.listingId) || null;
}

function reportDefaultInput(it, k) {
  const ex = parseExtra(it);
  switch (k) {
    case "askPrice": case "hopePrice": case "salePrice":
      return it.price_man ? String(it.price_man) : "";
    case "deposit":
      return (it.deal_type !== "매매" && it.price_man) ? String(it.price_man) : "";
    case "rent":
      return it.rent_man ? String(it.rent_man) : "";
    case "mgmt":
      return it.mgmt_fee_man ? String(it.mgmt_fee_man) : "";
    case "availDate": case "moveIn":
      return ex.move_in || "";
    default:
      return "";
  }
}

function reportInputVal(it, k) {
  const t = ReportState.target;
  const saved = (ReportState.inputs[t] || {})[k];
  if (saved !== undefined) return saved;
  return reportDefaultInput(it, k);
}

function collectReportInputs() {
  const t = ReportState.target;
  if (!t) return;
  const obj = ReportState.inputs[t] || (ReportState.inputs[t] = {});
  document.querySelectorAll("#reportBody [data-rep-input]").forEach(el => {
    obj[el.dataset.repInput] = String(el.value || "").trim();
  });
}

function openReportModal(id) {
  const it = STATE.listings.find(x => Number(x.id) === Number(id));
  if (!it) return;
  const ex = parseExtra(it);
  ReportState.listingId = Number(it.id);
  ReportState.target = "";
  ReportState.inputs = {};
  ReportState.preview = false;
  ReportState.loading = false;
  ReportState.err = "";
  ReportState.lookup = _reportLookupCache[(it.address || "").trim()] || null;
  ReportState.lookupErr = "";
  ReportState.reg = (ex.registry && typeof ex.registry === "object") ? ex.registry : null;
  ReportState.slidesHtml = "";
  ReportState.regBusy = false;
  const card = document.getElementById("reportModalCard");
  if (card) { card.style.width = ""; card.style.height = ""; card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = ""; card.classList.remove("report-max"); }
  const mx = document.getElementById("btnReportMax");
  if (mx) mx.textContent = "⤢ 최대화";
  renderReportModal();
  openModal("reportModal");
}

function renderReportModal() {
  const it = _repIt();
  const body = document.getElementById("reportBody");
  if (!it || !body) return;
  const tgt = REPORT_TARGETS[ReportState.target] || null;
  const titleEl = document.getElementById("reportModalTitle");
  if (titleEl) titleEl.textContent = `📊 PPT형 PDF 분석 리포트 · ${it.address || it.title || ""}`;

  let html = "";
  html += `<div class="no-print">
    <div class="rep-step-title">1. 누구에게 보여 줄 리포트인가요? (대상 6종)</div>
    <div class="rep-target-grid">` +
    REPORT_TARGET_ORDER.map(k => {
      const t = REPORT_TARGETS[k];
      const on = ReportState.target === k;
      return `<button type="button" class="rep-target-btn${on ? " on" : ""}" data-rep-target="${k}" aria-pressed="${on ? "true" : "false"}">
        <span class="rep-target-ico" aria-hidden="true">${t.icon}</span>
        <span class="rep-target-name">${esc(t.name)}</span>
        <span class="rep-target-sub">${esc(t.sub)}</span>
      </button>`;
    }).join("") + `</div></div>`;

  if (tgt) {
    html += `<div class="no-print" style="margin-top:14px;">
      <div class="rep-step-title">2. ${esc(tgt.name)} 리포트에 넣을 내용을 입력하세요 <span style="font-weight:600;color:var(--muted);font-size:11px;">(비워 둔 항목은 ‘확인 필요’로 표시)</span></div>
      <div class="rep-input-grid">` +
      tgt.fields.map(f => {
        const val = reportInputVal(it, f.k);
        const full = f.type === "textarea";
        const input = f.type === "textarea"
          ? `<textarea rows="2" data-rep-input="${f.k}" placeholder="${esc(f.ph || "")}">${esc(val)}</textarea>`
          : `<input type="${f.type === "num" ? "number" : "text"}" ${f.type === "num" ? 'step="any" ' : ""}${f.type === "money" ? 'inputmode="numeric" ' : ""}data-rep-input="${f.k}" value="${esc(val)}" placeholder="${esc(f.ph || "")}" autocomplete="off">`;
        return `<div class="field${full ? " full" : ""}"><label>${esc(f.label)}</label>${input}</div>`;
      }).join("") + `</div>`;
    if (tgt.registry && typeof RegistryUI !== "undefined") {
      const reg = ReportState.reg;
      const regResult = reg ? RegistryUI.resultHtml(reg, {
        storageNote: "매물에 저장된 등기부를 불러왔습니다.",
        fileUrl: reg.file_url || "", fileName: reg.file_name || "",
      }) : undefined;
      html += `<div style="margin-top:10px;" id="repRegHost">${RegistryUI.boxHtml("repReg", {
        label: "📄 등기부등본 (선택)",
        sub: "등기부 PDF를 올리면 소유자·근저당 권리관계가 리포트에 반영됩니다",
        uploadLabel: reg ? "다른 등기부 PDF 올리기" : "등기부 PDF 올리기",
        openLabel: "등기부 열람 ↗",
        dropText: "등기부 PDF를 여기로 끌어다 놓아도 돼요 (10MB 이하 · 올리면 자동 분석)",
        resultHtml: regResult,
      })}</div>`;
    }
    html += ReportState.target === "cobroker"
      ? `<div class="rep-note warn" style="margin-top:10px;">🔒 공동중개용 리포트에는 <b>집주인 연락처·비공개 메모·등기부 개인정보</b>가 포함되지 않습니다.</div>`
      : `<div class="rep-note" style="margin-top:10px;">지번·공적자료(토지·건물·공시지가·추정가·실거래·등기부)는 자동으로 채워집니다. 등기부를 올리면 권리관계도 함께 들어갑니다.</div>`;
    html += `<div class="no-print" style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end;align-items:center;">
      <span class="field-hint" style="margin:0;">PPT 슬라이드(16:9 가로형)로 미리보기를 만든 뒤 인쇄 → ‘PDF로 저장’을 누르면 PDF 파일이 됩니다.</span>
      <button type="button" class="btn btn-primary" id="btnReportBuild">👁️ 미리보기 · PPT 리포트 만들기</button>
    </div></div>`;
  }

  if (ReportState.preview || ReportState.loading) {
    html += `<div class="rep-preview-wrap" id="repPreviewWrap" style="margin-top:14px;">`;
    if (ReportState.loading) {
      html += `<div class="rep-loading" style="color:#e2e8f0;">📊 공적자료(토지·건물·추정가·실거래)를 불러와 PPT 리포트를 만드는 중…</div>`;
    } else if (ReportState.err && !ReportState.slidesHtml) {
      html += `<div class="rep-loading" style="color:#fca5a5;">${esc(ReportState.err)}</div>`;
    } else {
      html += `<div class="rep-slides" id="repSlides">${ReportState.slidesHtml}</div>`;
    }
    html += `</div>`;
  }
  body.innerHTML = html;

  // 이벤트 바인딩
  body.querySelectorAll("[data-rep-target]").forEach(btn => {
    btn.addEventListener("click", () => {
      collectReportInputs();
      ReportState.target = btn.dataset.repTarget;
      ReportState.preview = false;
      ReportState.loading = false;
      ReportState.err = "";
      renderReportModal();
    });
  });
  body.querySelectorAll("[data-rep-input]").forEach(el => {
    const k = el.dataset.repInput;
    const t = ReportState.target;
    const isMoney = (REPORT_TARGETS[t]?.fields || []).find(f => f.k === k)?.type === "money";
    el.addEventListener("input", () => {
      if (isMoney) {
        const caretEnd = el.value.length;
        el.value = fmtNumComma(el.value);
        if (caretEnd !== el.value.length) { try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} }
      }
      (ReportState.inputs[t] || (ReportState.inputs[t] = {}))[k] = String(el.value || "").trim();
    });
  });
  const buildBtn = document.getElementById("btnReportBuild");
  if (buildBtn) buildBtn.addEventListener("click", () => buildReportPreview());

  // RegistryUI 재사용 바인딩 (reportModal 안)
  const regHost = document.getElementById("repRegHost");
  if (regHost && tgt && tgt.registry && typeof RegistryUI !== "undefined") {
    const boxEl = regHost.querySelector(".regui-box");
    RegistryUI.bind(boxEl, {
      prefix: "repReg",
      onFile: f => reportUploadRegistryPdf(f),
      onOpen: () => openIrosFromManager(it.address || ""),
    });
    if (ReportState.regBusy) RegistryUI.setBusy("repReg", true);
  }

  const backBtn = document.getElementById("btnReportBack");
  if (backBtn) {
    backBtn.style.display = ReportState.target ? "inline-flex" : "none";
    backBtn.onclick = () => {
      collectReportInputs();
      ReportState.preview = false;
      ReportState.loading = false;
      ReportState.err = "";
      ReportState.slidesHtml = "";
      renderReportModal();
    };
  }
  const printBtn = document.getElementById("btnReportPrint");
  if (printBtn) {
    const ready = !!(ReportState.slidesHtml && !ReportState.loading);
    printBtn.style.display = ready ? "inline-flex" : "none";
    printBtn.onclick = () => reportPrint();
  }
  const hint = document.getElementById("reportHint");
  if (hint) {
    if (ReportState.loading) hint.textContent = "공적자료 조회 중…";
    else if (ReportState.slidesHtml) hint.textContent = "미리보기 완료 — PDF 저장을 누르면 인쇄 창이 열립니다(대상: ‘PDF로 저장’).";
    else if (tgt) hint.textContent = "대상 선택 완료 — 입력 후 미리보기를 눌러 리포트를 만들어 보세요.";
    else hint.textContent = "대상을 선택해 주세요.";
  }
}

async function reportUploadRegistryPdf(f) {
  const id = ReportState.listingId;
  if (!id || !f || typeof RegistryUI === "undefined") return;
  ReportState.regBusy = true;
  const out = await RegistryUI.upload(f, {
    prefix: "repReg",
    uploadUrl: `api/manager/listings/${id}/registry-pdf?async=1`,
    statusUrl: jobId => `api/manager/listings/${id}/registry-pdf/status/${jobId}`,
  });
  ReportState.regBusy = false;
  if (!out || !out.ok) {
    const em = (out && out.error) || "등기부 업로드 실패";
    RegistryUI.setHint("repReg", "❌ " + em, "#dc2626");
    toast(em);
    return;
  }
  await loadData();
  const it = _repIt();
  const ex = parseExtra(it || {});
  ReportState.reg = (ex.registry && typeof ex.registry === "object") ? ex.registry : (out.registry || null);
  renderReportModal();
  toast("등기부등본을 분석해 리포트에 반영했어요!");
}

async function buildReportPreview() {
  collectReportInputs();
  const it = _repIt();
  if (!it || !ReportState.target) return;
  ReportState.preview = true;
  ReportState.loading = true;
  ReportState.err = "";
  renderReportModal();
  const q = (it.address || "").trim();
  let lu = _reportLookupCache[q] || null;
  let lookupErr = "";
  try {
    if (!lu && q) {
      const r = await fetch(`api/lookup?q=${encodeURIComponent(q)}`).then(x => x.json());
      if (r && r.ok) { lu = r; _reportLookupCache[q] = r; }
      else lookupErr = (r && r.error) || "공적자료를 불러오지 못했습니다.";
    } else if (!q) {
      lookupErr = "매물 소재지 주소가 없어 공적자료를 조회하지 못했습니다.";
    }
  } catch (e) {
    lookupErr = "공적자료 조회 중 네트워크 오류가 발생했습니다.";
  }
  ReportState.lookup = lu;
  ReportState.lookupErr = lookupErr;
  try {
    ReportState.slidesHtml = buildReportSlidesHtml(it, ReportState.target, ReportState.inputs[ReportState.target] || {}, lu, ReportState.reg);
  } catch (e) {
    ReportState.slidesHtml = "";
    ReportState.err = "리포트를 만드는 중 오류: " + String((e && e.message) || e);
  }
  ReportState.loading = false;
  renderReportModal();
}

function reportPrint() {
  if (!ReportState.slidesHtml || ReportState.loading) return;
  const it = _repIt() || {};
  const tgt = REPORT_TARGETS[ReportState.target] || { name: "리포트" };
  const prevTitle = document.title;
  const safeAddr = String(it.address || it.title || "물건").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 40);
  document.title = `비비맵 분석리포트_${tgt.name.replace(/[\\/:*?"<>|]/g, "")}_${safeAddr}`;
  try { window.print(); } catch (e) {}
  setTimeout(() => { try { document.title = prevTitle; } catch (e) {} }, 800);
}

/* ── 리포트 데이터 정리 (공동중개는 비공개 정보 완전 제외) ───────────────── */
function buildReportContext(it, targetKey, inputs, lookup, reg) {
  const ex = parseExtra(it);
  const isCo = targetKey === "cobroker";
  const lu = lookup || {};
  const land = lu.land || {};
  const bld = lu.building || {};
  const val = lu.valuation || {};
  const place = lu.place || {};
  const regRaw = isCo ? null : (reg || null);
  const ctx = {
    target: targetKey,
    targetName: (REPORT_TARGETS[targetKey] || {}).name || targetKey,
    isCo,
    inputs: inputs || {},
    listing: {
      id: it.id, title: it.title || "", address: it.address || "", roadAddress: it.road_address || "",
      propType: it.prop_type || "", dealType: it.deal_type || "", status: it.status || "",
      priceMan: Number(it.price_man || 0), rentMan: Number(it.rent_man || 0), mgmtMan: Number(it.mgmt_fee_man || 0),
      areaEx: Number(it.area_exclusive_sqm || 0), areaSup: Number(it.area_supply_sqm || 0), areaLand: Number(it.area_land_sqm || 0),
      floor: it.floor || "", totalFloor: it.total_floor || "", rooms: it.rooms || "", parking: it.parking || "",
      direction: it.direction || "", approval: it.approval_date || "", features: it.features || "",
      moveIn: ex.move_in || "", violation: ex.violation || "",
    },
    land: { jimok: land.jimok || "", area: Number(land.area || 0), zone: land.zone || "", officialWon: Number(land.official_won || 0), officialYm: land.official_ym || "", pnu: land.pnu || place.pnu || "" },
    building: { name: bld.bld_nm || "", mainPurps: bld.main_purps || "", strct: bld.strct || "", useAprDay: bld.use_apr_day || "", grndFlr: Number(bld.grnd_flr || 0), ugrndFlr: Number(bld.ugrnd_flr || 0), totArea: Number(bld.tot_area || 0), platArea: Number(bld.plat_area || 0), bcRat: Number(bld.bc_rat || 0), vlRat: Number(bld.vl_rat || 0) },
    val: { estTotal: Number(val.est_total || 0), estLow: Number(val.est_low || 0), estHigh: Number(val.est_high || 0), estPyeong: Number(val.est_pyeong || 0), estUnitSqm: Number(val.est_unit_sqm || 0), methodLabel: val.method_label || "", badge: val.badge || "", basis: val.basis || "", note: val.note || "", compCount: Number(val.comp_count || 0), split: val.split || {}, ok: !!val.ok },
    exactTrades: Array.isArray(lu.exact_trades) ? lu.exact_trades : [],
    similarTrades: Array.isArray(lu.similar_trades) ? lu.similar_trades : [],
    rentMarket: lu.rent_market || null,
    landOwnership: isCo ? null : (lu.land_ownership && lu.land_ownership.available ? lu.land_ownership : null),
    roadOwnership: lu.road_ownership || null,
    propertyKind: lu.prop_kind || "",
    lookupErr: isCo ? "" : (ReportState.lookupErr || ""),
    // 등기부 — 공동중개에서는 null (개인정보 제외)
    registry: regRaw ? {
      owner: regRaw.owner || {},
      owners: Array.isArray(regRaw.owners) ? regRaw.owners : [],
      cautions: (regRaw.cautions || []).filter(c => c && !c.cancelled),
      mortgages: (regRaw.mortgages || []).filter(m => m && !m.cancelled),
      others: (regRaw.other_rights || []).filter(o => o && !o.cancelled),
      maxClaimTotal: Number(regRaw.max_claim_total || 0),
      viewedAt: regRaw.viewed_at || "",
      propertyKind: regRaw.property_kind || "",
      privateRental: regRaw.private_rental || null,
      warnings: Array.isArray(regRaw.warnings) ? regRaw.warnings : [],
      parsed: !!regRaw.parsed,
    } : null,
    office: (() => {
      const s = STATE.settings || {};
      const u = STATE.user || {};
      return { officeName: s.office_name || u.office_name || "", brokerName: s.broker_name || u.broker_name || u.name || "", regNo: s.reg_no || "", addr: s.office_addr || "", phone: s.office_phone || "" };
    })(),
    privateFiltered: isCo,
  };
  // 공동중개 보안 필터 — 집주인 연락처·비공개 메모·개인정보가 어떤 경로로도 들어가지 않는다
  if (isCo) {
    delete ctx.listing.privateMemo;
    ctx.registry = null;
    ctx.landOwnership = null;
  }
  return ctx;
}

/* ── 슬라이드 HTML ───────────────────────────────────────────────────────── */
function buildReportSlidesHtml(it, targetKey, inputs, lookup, reg) {
  const C = buildReportContext(it, targetKey, inputs, lookup, reg);
  const escH = esc;
  const today = new Date();
  const todayStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, "0")}.${String(today.getDate()).padStart(2, "0")}`;
  const L = C.listing, LD = C.land, B = C.building, V = C.val, SP = V.split || {};
  const tgt = REPORT_TARGETS[targetKey] || REPORT_TARGETS.seller;
  const man = v => (Number(v) > 0 ? (fmtPriceMan(Math.round(Number(v))) || "0") : "-");
  const won = v => (Number(v) > 0 ? regWon(v) : "-");
  const sqm = v => {
    const n = Number(v || 0);
    return n > 0 ? `<b>${n.toLocaleString()}㎡</b> <span style="color:#64748b;font-weight:600;">(${sqmToPy(n)}평)</span>` : "-";
  };
  const pct = (a, b) => (Number(b) > 0 ? `${(Number(a) / Number(b) * 100).toFixed(1)}%` : "-");
  const jibunTxt = LD.pnu ? `${L.address} (PNU ${LD.pnu})` : (L.address || "-");
  const estMan = Math.round(V.estTotal / 10000);
  const listPriceMan = L.priceMan;
  const slides = [];
  let idx = 0;
  const foot = () => `<div class="rep-slide-foot"><span>비비맵 분석 리포트 · ${escH(tgt.name)} · ${escH(L.address || L.title || "")}</span><span>${todayStr} · 참고용 · 계약 전 원본 확인</span></div>`;
  const slide = (kicker, title, inner, opts) => {
    idx += 1;
    const o = opts || {};
    return `<section class="rep-slide"><div class="rep-slide-inner">
      <div class="rep-slide-top"><span class="rep-slide-kicker">${kicker}</span><span class="rep-slide-no">${idx} / {{TOTAL}}</span></div>
      ${title ? `<h2>${title}</h2>` : ""}
      ${inner}
      ${o.noFoot ? "" : foot()}
    </div></section>`;
  };
  const KPI = (k, v, s) => `<div class="rep-kpi"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ""}</div>`;
  const box = (title, inner) => `<div class="rep-box"><h3>${title}</h3>${inner}</div>`;
  const ul = arr => `<ul>${arr.filter(Boolean).map(x => `<li>${x}</li>`).join("")}</ul>`;

  /* ① 표지 */
  idx += 1;
  const areaParts = [];
  if (L.areaLand > 0) areaParts.push(`대지 ${Number(L.areaLand).toLocaleString()}㎡`);
  if (L.areaSup > 0) areaParts.push(`공급/연면적 ${Number(L.areaSup).toLocaleString()}㎡`);
  if (L.areaEx > 0) areaParts.push(`전용 ${Number(L.areaEx).toLocaleString()}㎡`);
  slides.push(`<section class="rep-slide"><div class="rep-slide-inner">
    <div class="rep-slide-top"><span class="rep-slide-kicker">비비맵 · 매물 분석 리포트</span><span class="rep-slide-no">1 / {{TOTAL}}</span></div>
    <div class="rep-cover-band">${tgt.icon} ${escH(tgt.name)} 맞춤 분석 리포트</div>
    <h1>${escH(L.title || L.address || "물건 분석 리포트")}</h1>
    <div class="rep-sub">${escH(L.address || "-")}${L.roadAddress ? ` · ${escH(L.roadAddress)}` : ""}</div>
    <div class="rep-cover-meta">
      <div>물건 유형: <b>${escH(L.propType || "-")}</b></div>
      <div>거래 유형·가격: <b>${escH(priceText({ deal_type: L.dealType, price_man: L.priceMan, rent_man: L.rentMan }))}</b></div>
      <div>면적: <b>${escH(areaParts.join(" · ") || "-")}</b></div>
      <div>작성일: <b>${todayStr}</b>${C.lookupErr ? ` <span class="rep-badge amber">공적자료 일부 미조회</span>` : ""}</div>
    </div>
    <div class="rep-office-box"><div>${C.office.officeName ? `<b>${escH(C.office.officeName)}</b>` : "<b>비비맵</b>"}${C.office.brokerName ? ` · 대표 ${escH(C.office.brokerName)}` : ""}${C.office.regNo ? `<br>등록번호 ${escH(C.office.regNo)}` : ""}</div><div style="text-align:right;">${C.office.phone ? `☎ ${escH(C.office.phone)}` : ""}${C.office.addr ? `<br>${escH(C.office.addr)}` : ""}</div></div>
    ${foot()}
  </div></section>`);

  /* ② 물건 한눈에 */
  const bldSummary = [B.name, B.mainPurps, B.strct].filter(Boolean).join(" · ") || "건축물대장 없음/미확인";
  const bldDate = B.useAprDay ? fmtDateStr(B.useAprDay) : "-";
  const flrTxt = B.grndFlr ? `지상 ${B.grndFlr}층${B.ugrndFlr ? ` / 지하 ${B.ugrndFlr}층` : ""}` : (L.totalFloor || "-");
  slides.push(slide("01 · 물건 요약",
    `물건 한눈에 보기 <small>${escH(L.address || "")}</small>`,
    `<div class="rep-kpis">
      ${KPI("비비맵 추정가", V.estTotal > 0 ? won(V.estTotal) : "산정 전", V.methodLabel ? escH(V.methodLabel) : "공적자료 조회 후 산정")}
      ${KPI("개별공시지가", LD.officialWon > 0 ? `${Math.round(LD.officialWon / 10000).toLocaleString()}만원/㎡` : "-", LD.officialYm ? `기준 ${escH(LD.officialYm)}` : "")}
      ${KPI("대지면적", L.areaLand > 0 ? `${Number(L.areaLand).toLocaleString()}㎡` : "-", L.areaLand > 0 ? `${sqmToPy(L.areaLand)}평` : "")}
    </div>
    <table class="rep-table">
      <tr><th style="width:20%;">소재지</th><td colspan="3">${escH(jibunTxt)}</td></tr>
      <tr><th>물건·거래</th><td>${escH(L.propType || "-")} · ${escH(L.dealType || "-")} · ${escH(priceText({ deal_type: L.dealType, price_man: L.priceMan, rent_man: L.rentMan }))}${L.mgmtMan > 0 ? ` · 관리비 ${escH(man(L.mgmtMan))}원/월` : ""}</td><th style="width:16%;">층·호실</th><td>${escH([L.floor, L.totalFloor ? `/ ${L.totalFloor}` : ""].filter(Boolean).join(" ") || "-")}</td></tr>
      <tr><th>토지</th><td>지목 ${escH(LD.jimok || "-")} · 용도지역 ${escH(LD.zone || "-")}</td><th>대지면적</th><td>${sqm(LD.area || L.areaLand)}</td></tr>
      <tr><th>건축물</th><td>${escH(bldSummary)}</td><th>사용승인일</th><td>${escH(bldDate)}</td></tr>
      <tr><th>규모·면적</th><td>${escH(flrTxt)} · 연면적 ${B.totArea > 0 ? `${Number(B.totArea).toLocaleString()}㎡(${sqmToPy(B.totArea)}평)` : "-"}${B.bcRat > 0 ? ` · 건폐율 ${B.bcRat}% / 용적률 ${B.vlRat}%` : ""}</td><th>전용/공급</th><td>${L.areaEx > 0 ? `${Number(L.areaEx).toLocaleString()}㎡(${sqmToPy(L.areaEx)}평)` : "-"}${L.areaSup > 0 ? ` / ${Number(L.areaSup).toLocaleString()}㎡` : ""}</td></tr>
      <tr><th>입주·표기</th><td>${escH([L.moveIn, L.violation].filter(Boolean).join(" · ") || "-")}</td><th>주차·방향</th><td>${escH([L.parking, L.direction].filter(Boolean).join(" · ") || "-")}</td></tr>
      ${L.features ? `<tr><th>특징</th><td colspan="3">${escH(L.features)}</td></tr>` : ""}
    </table>
    ${C.lookupErr ? `<div class="rep-note" style="margin-top:8px;">※ ${escH(C.lookupErr)} — 토지·건물·시세 항목은 일부 ‘확인 필요’로 표시됩니다.</div>` : ""}`
  ));

  /* ③ 추정가 · 시세 분석 */
  {
    const tr = C.exactTrades.length ? C.exactTrades : C.similarTrades;
    const trLabel = C.exactTrades.length ? `최근 실거래 ${C.exactTrades.length}건` : `유사거래 ${C.similarTrades.length}건 (반경 ${(lookup && lookup.similar_meta && lookup.similar_meta.radius_m) || 500}m)`;
    const trRows = tr.slice(0, 6).map(t => {
      const ym = t.deal_ymd || (t.deal_ym ? `${String(t.deal_ym).slice(0, 4)}.${String(t.deal_ym).slice(4, 6)}` : "-");
      const amt = t.deal_amount ? `${Number(String(t.deal_amount).replace(/[^0-9]/g, "")).toLocaleString()}만원` : (t.comp_total_man ? `${Number(t.comp_total_man).toLocaleString()}만원` : "-");
      const areaTxt = t.area ? `${Number(t.area).toLocaleString()}㎡` : (t.comp_area ? `${Number(t.comp_area).toLocaleString()}㎡` : "-");
      return `<tr><td>${escH(ym)}</td><td>${escH([t.umd_nm, t.jibun].filter(Boolean).join(" ") || t.label || "-")}</td><td>${escH(t.kind || t.name || "-")}</td><td class="r">${escH(areaTxt)}</td><td class="r"><b>${escH(amt)}</b></td></tr>`;
    }).join("");
    const splitBoxes = [];
    if (SP.mode === "summation" || SP.land_est || SP.bld_est) {
      splitBoxes.push(`<div class="rep-box"><h3>토지 · 건물 가치 구성</h3><table class="rep-table">
        <tr><th>구분</th><th class="r">추정액</th><th class="r">비중</th></tr>
        <tr><td>토지 (공시지가 배수 ${SP.land_jiga_ratio ? `${SP.land_jiga_ratio}배` : "-"}${SP.land_ratio_low ? `, 범위 ${SP.land_ratio_low}~${SP.land_ratio_high}배` : ""})</td><td class="r">${won(SP.land_est)}</td><td class="r">${SP.land_share_pct ? `${SP.land_share_pct}%` : "-"}</td></tr>
        <tr><td>건물 (원가법${SP.bld_remain_pct ? `, 잔존율 ${SP.bld_remain_pct}%` : ""}${SP.bld_age_years != null ? `, 경과 ${SP.bld_age_years}년` : ""})</td><td class="r">${won(SP.bld_est)}</td><td class="r">${SP.bld_share_pct ? `${SP.bld_share_pct}%` : "-"}</td></tr>
      </table></div>`);
    }
    const basisBox = `<div class="rep-box"><h3>산정 근거</h3>
      <p><b>${escH(V.methodLabel || "추정가 산정 전")}</b>${V.badge ? ` · ${escH(V.badge)}` : ""}</p>
      ${V.basis ? `<p style="margin-top:4px;">${escH(V.basis)}</p>` : ""}
      ${V.note ? `<p style="margin-top:4px;color:#475569;">${escH(String(V.note).slice(0, 300))}${String(V.note).length > 300 ? "…" : ""}</p>` : ""}
      <p style="margin-top:4px;">비교사례 <b>${V.compCount || 0}건</b>${SP.land_comp_count ? ` (순수 토지 비교 ${SP.land_comp_count}건)` : ""} · 추정 범위 ${won(V.estLow)} ~ ${won(V.estHigh)}</p>
      ${C.lookupErr ? `<p style="margin-top:4px;color:#b45309;">※ ${escH(C.lookupErr)}</p>` : ""}
    </div>`;
    slides.push(slide("02 · 추정가 · 시세",
      `추정가와 주변 시세 <small>${escH(L.address || "")}</small>`,
      `<div class="rep-kpis">
        ${KPI("비비맵 추정가", V.estTotal > 0 ? won(V.estTotal) : "산정 전", V.methodLabel ? escH(V.methodLabel) : "")}
        ${KPI("평단가 (추정)", V.estPyeong > 0 ? `${fmtPriceMan(Math.round(V.estPyeong / 10000))}원/평` : "-", V.estUnitSqm > 0 ? `${Math.round(V.estUnitSqm / 10000).toLocaleString()}만원/㎡` : "")}
        ${KPI("시세 범위", V.estLow > 0 ? `${won(V.estLow)} ~` : "-", V.estHigh > 0 ? `~ ${won(V.estHigh)}` : "")}
      </div>
      ${basisBox}
      ${splitBoxes.length ? `<div style="margin-top:10px;">${splitBoxes.join("")}</div>` : ""}
      ${tr.length ? `<div class="rep-box" style="margin-top:10px;"><h3>${escH(trLabel)}</h3><table class="rep-table"><tr><th>시점</th><th>소재</th><th>용도·유형</th><th class="r">면적</th><th class="r">거래금액</th></tr>${trRows}</table></div>` : `<div class="rep-note" style="margin-top:10px;">주변 실거래·유사거래 자료가 없습니다.</div>`}
      ${C.rentMarket && (C.rentMarket.available || C.rentMarket.jeonse_ratio) ? `<div class="rep-note" style="margin-top:8px;">임대 시세: ${escH(JSON.stringify(C.rentMarket).slice(0, 220))}</div>` : ""}`
    ));
  }

  /* ④ 권리관계 (등기부) — 공동중개는 생략 */
  if (!C.isCo) {
    const R = C.registry;
    if (R) {
      const ownerTxt = R.owner && R.owner.name ? R.owner.name : (R.owners.length ? R.owners.map(o => o.name || "").filter(Boolean).join(", ") : "확인 안 됨");
      const ownersTxt = R.owners.length ? R.owners.map(o => `${escH(o.name || "")}${o.share ? ` (지분 ${escH(o.share)})` : ""}`).join(", ") : escH(ownerTxt);
      const mRows = R.mortgages.slice(0, 6).map(m => `<tr><td>${escH(m.rank ? `${m.rank}순위` : "-")}</td><td>${escH(m.creditor || "채권자 미상")}</td><td class="r">${escH(regWon(m.max_claim))}</td><td>${escH(m.date || "-")}</td></tr>`).join("");
      const cRows = R.cautions.slice(0, 5).map(c => `<tr><td>⚠ ${escH(c.type || "주의 권리")}</td><td>${escH(c.rank ? `${c.rank}순위` : "-")}</td><td colspan="2">${escH(String(c.detail || "").slice(0, 80))}</td></tr>`).join("");
      slides.push(slide("03 · 권리관계",
        `권리관계 (등기부등본) ${R.viewedAt ? `<small>열람 ${escH(R.viewedAt)}</small>` : `<small>열람일 미확인</small>`}`,
        `<div class="rep-kpis">
          ${KPI("소유자 (갑구)", escH(ownerTxt), R.owners.length > 1 ? `공유자 ${R.owners.length}명` : (R.owner && R.owner.changed_at ? `소유권 변동 ${escH(R.owner.changed_at)}` : ""))}
          ${KPI("근저당 채권최고액 합계 (을구)", escH(regWon(R.maxClaimTotal)), `${R.mortgages.length}건`)}
          ${KPI("주의 권리", `${R.cautions.length}건`, R.cautions.map(c => escH(c.type || "")).join(", ") || "없음")}
        </div>
        <table class="rep-table">
          <tr><th style="width:18%;">소유자 (갑구)</th><td colspan="3">${ownersTxt}</td></tr>
          <tr><th>등기 구분</th><td>${escH(R.propertyKind || "-")}${R.privateRental && R.privateRental.detected ? " · 민간임대주택 부기등기" : ""}</td><th>등기부 분석</th><td>${R.parsed ? "분석 완료" : "원문 확인 필요"}</td></tr>
        </table>
        ${R.mortgages.length ? `<div class="rep-box" style="margin-top:10px;"><h3>근저당권 (을구)</h3><table class="rep-table"><tr><th>순위</th><th>채권자</th><th class="r">채권최고액</th><th>설정일</th></tr>${mRows}</table></div>` : `<div class="rep-note" style="margin-top:10px;">근저당권 등 소유권 외 권리사항이 등기부등본에서 확인되지 않았습니다.</div>`}
        ${R.cautions.length ? `<div class="rep-box" style="margin-top:10px;"><h3>주의 권리</h3><table class="rep-table">${cRows}</table></div>` : ""}
        ${R.warnings.length ? `<div class="rep-note" style="margin-top:8px;">※ ${R.warnings.map(escH).join(" ")}</div>` : ""}
        <div class="rep-fine" style="margin-top:8px;">※ 등기부등본은 열람 시점 기준이며, 계약 전 인터넷등기소 최신 열람본으로 다시 확인해야 합니다.</div>`
      ));
    } else {
      slides.push(slide("03 · 권리관계",
        `권리관계 (등기부등본 미첨부)`,
        `<div class="rep-box"><h3>등기부등본이 아직 없습니다</h3><p>등기부 PDF를 올리면 소유자·공유지분·근저당권·주의 권리(신탁·가압류 등)가 이 페이지에 자동으로 정리됩니다.</p></div>
        <div class="rep-box" style="margin-top:10px;"><h3>계약 전 꼭 확인하세요</h3>${ul([
          "인터넷등기소에서 최신 등기부등본(갑구·을구)을 열람해 소유자·근저당·신탁·가압류 여부를 확인",
          "건축물대장의 위반건축물·미등기 여부 확인",
          "임대차가 있는 경우 임대차계약서와 확정일자·전입신고 여부 확인",
          "토지소유정보(소유구분)와 토지이용계획·행위제한 확인",
        ])}</div>`
      ));
    }
  }

  /* ⑤ 대상별 맞춤 슬라이드 */
  const I = C.inputs || {};
  if (targetKey === "seller") {
    const ask = Number(I.askPrice || listPriceMan || estMan || 0);
    const minP = Number(I.minPrice || 0);
    const vsEst = (ask && estMan) ? ((ask - estMan) / estMan * 100) : null;
    const fee = calcBrokerFee({
      deal: L.dealType === "매매" ? "sale" : "rent",
      prop: L.propType === "오피스텔" ? "officetel" : (["아파트", "단독/다가구", "연립/다세대"].indexOf(L.propType) >= 0 ? "house" : "other"),
      priceMan: L.dealType === "매매" ? ask : 0,
      depositMan: L.dealType === "매매" ? 0 : ask,
      rentMan: L.dealType === "매매" ? 0 : L.rentMan,
    });
    slides.push(slide("04 · 매도자 맞춤", `매도 전략 — 희망 매도가와 근거`,
      `<div class="rep-kpis">
        ${KPI("희망 매도가", escH(man(ask)), L.dealType !== "매매" ? `보증금 기준` : "")}
        ${KPI("비비맵 추정가", escH(man(estMan)), V.methodLabel ? escH(V.methodLabel) : "")}
        ${KPI("추정가 대비", vsEst == null ? "-" : `${vsEst >= 0 ? "+" : ""}${vsEst.toFixed(1)}%`, minP > 0 ? `최소 협의가 ${escH(man(minP))}` : "최소 협의가 미입력")}
      </div>
      <div class="rep-cols">
        ${box("가격 포지션", `<p>${vsEst == null ? "추정가를 산정하지 못해 비교할 수 없습니다." : `희망 매도가는 비비맵 추정가(${escH(man(estMan))}) 대비 <b>${vsEst >= 0 ? "높은" : "낮은"} 수준(${vsEst >= 0 ? "+" : ""}${vsEst.toFixed(1)}%)</b>입니다.`}</p>
          <p style="margin-top:5px;">시세 범위: ${escH(won(V.estLow))} ~ ${escH(won(V.estHigh))}${I.timeline ? `<br>희망 매도 시기: ${escH(I.timeline)}` : ""}${I.reason ? `<br>매도 사유: ${escH(I.reason)}` : ""}</p>`)}
        ${box("예상 중개보수 (참고)", fee && fee.ok
          ? `<p>적용 상한요율 <b>${fee.rate}%</b> · 적용 중개보수 <b>${escH(fmtFeeWon(fee.feeWon))}원</b><br>부가가치세 10% 별도 ${escH(fmtFeeWon(fee.vatWon))}원 · 합계 <b>${escH(fmtFeeWon(fee.totalWon))}원</b>${fee.capApplied ? `<br>한도액 ${escH(fmtFeeWon(fee.capMan * 10000))}원 적용` : ""}</p><p style="margin-top:5px;color:#64748b;">근거: 공인중개사법 시행규칙 제20조·별표 · 시·도 조례 상한 이내 협의</p>`
          : `<p>희망 매도가를 입력하면 예상 중개보수를 계산합니다.</p>`)}
      </div>
      <div class="rep-box" style="margin-top:10px;"><h3>매도 준비 체크리스트</h3>${ul([
        "등기부등본 갑·을구 확인 — 근저당 말소 계획, 신탁·가압류·전세권 등 권리 정리",
        "가격 근거 자료 — 공시지가·실거래·유사거래·추정가 범위 준비",
        "임대차가 있으면 임차인에게 매도 사실·명도 일정·보증금 반환 계획 안내",
        "표시·광고 필수 항목 — 입주가능일, 위반건축물·미등기 여부, 관리비 세부 비목",
        "양도소득세·취득세 등 세금은 ‘세무 상담’ 리포트로 준비해 세무사 확인",
      ])}</div>
      ${I.note ? `<div class="rep-note" style="margin-top:10px;"><b>매도인 메모:</b> ${escH(I.note)}</div>` : ""}`
    ));
  } else if (targetKey === "buyer") {
    const buy = Number(I.hopePrice || listPriceMan || estMan || 0);
    const loan = Number(I.loan || 0);
    const rate = Number(I.rate || 0);
    const eqIn = Number(I.equity || 0);
    const equity = eqIn > 0 ? eqIn : Math.max(0, buy - loan);
    const dep = Number(I.deposit || 0);
    const rentM = Number(I.rent || (L.dealType === "월세" || L.dealType === "단기임대" ? L.rentMan : 0));
    const annRent = rentM * 12;
    const capRate = buy > 0 && annRent > 0 ? annRent / buy * 100 : null;
    const netAfterInt = annRent - loan * rate / 100;
    const cashRate = equity > 0 && annRent > 0 ? netAfterInt / equity * 100 : null;
    const vsEst = buy && estMan ? (buy - estMan) / estMan * 100 : null;
    const fee = calcBrokerFee({
      deal: "sale",
      prop: L.propType === "오피스텔" ? "officetel" : (["아파트", "단독/다가구", "연립/다세대"].indexOf(L.propType) >= 0 ? "house" : "other"),
      priceMan: buy,
    });
    slides.push(slide("04 · 매수자 맞춤 (투자/사업성 체크)", `투자 수익성 — 매수 희망가 기준`,
      `<div class="rep-kpis">
        ${KPI("매수 희망가", escH(man(buy)), vsEst == null ? "" : `추정가 대비 ${vsEst >= 0 ? "+" : ""}${vsEst.toFixed(1)}%`)}
        ${KPI("자기자본 (투입)", escH(man(equity)), loan > 0 ? `대출 ${escH(man(loan))}${rate > 0 ? ` · 연 ${rate}%` : ""}` : "대출 미입력")}
        ${KPI("연 임대수익률", capRate == null ? "-" : `${capRate.toFixed(2)}%`, cashRate == null ? "월세 미입력" : `자기자본 수익률 ${cashRate.toFixed(2)}% (연 이자 차감 후)`)}
      </div>
      <div class="rep-cols">
        ${box("수익 지표", `<table class="rep-table">
          <tr><th>연 임대수익</th><td class="r">${annRent > 0 ? `${escH(man(annRent))}원` : "-"}</td></tr>
          <tr><th>예상 보증금 / 월세</th><td class="r">${escH(man(dep))} / ${rentM > 0 ? `${escH(man(rentM))}원` : "-"}</td></tr>
          <tr><th>연 대출이자</th><td class="r">${loan > 0 && rate > 0 ? `${escH(man(Math.round(loan * rate / 100)))}원` : "-"}</td></tr>
          <tr><th>매수 중개보수 (참고)</th><td class="r">${fee && fee.ok ? `${escH(fmtFeeWon(fee.feeWon))}원 (+VAT)` : "-"}</td></tr>
        </table>
        <p style="margin-top:5px;color:#64748b;">※ 취득세·법무비·리모델링비 등 취득 부대비용과 공실·세금은 별도 반영이 필요합니다.</p>`)}
        ${box("사업성 체크", ul([
          `용도지역 <b>${escH(LD.zone || "-")}</b>${B.bcRat > 0 ? ` · 건폐율 ${B.bcRat}% / 용적률 ${B.vlRat}%` : ""}`,
          B.name || B.useAprDay ? `건물 <b>${escH(B.name || "건축물")}</b>${B.useAprDay ? ` · 사용승인 ${escH(fmtDateStr(B.useAprDay))}` : ""}${SP.bld_age_years != null ? ` · 경과 ${SP.bld_age_years}년` : ""}` : "건축물대장 정보 없음",
          SP.land_share_pct ? `가치 구성: 토지 ${SP.land_share_pct}% / 건물 ${SP.bld_share_pct}%` : "가치 구성: 공적자료 조회 후 표시",
          V.compCount ? `주변 비교사례 ${V.compCount}건${SP.land_jiga_ratio ? ` · 순수 토지 배수 ${SP.land_jiga_ratio}배` : ""}` : "비교사례 없음",
          I.holdYears ? `보유 예정 ${escH(I.holdYears)}년 — 보유 기간 중 이자·공실·유지보수 반영 필요` : "보유 기간 미입력",
        ]))}
      </div>
      ${I.note ? `<div class="rep-note" style="margin-top:10px;"><b>체크 포인트 메모:</b> ${escH(I.note)}</div>` : ""}
      <div class="rep-note" style="margin-top:8px;">이 수익률은 입력하신 가격·대출·월세를 가정한 단순 참고값입니다. 실제 수익은 공실·관리비·세금·수선비에 따라 달라집니다.</div>`
    ));
  } else if (targetKey === "landlord") {
    const dep = Number(I.deposit || (L.dealType !== "매매" ? listPriceMan : 0));
    const rentM = Number(I.rent || L.rentMan || 0);
    const mgmt = Number(I.mgmt || L.mgmtMan || 0);
    const jr = (dep && estMan) ? dep / estMan * 100 : null;
    const gap = estMan - dep;
    const yieldGap = (gap > 0 && rentM > 0) ? (rentM * 12 / gap * 100) : null;
    slides.push(slide("04 · 임대인 맞춤", `임대 조건 — 희망 보증금·월세 점검`,
      `<div class="rep-kpis">
        ${KPI("희망 보증금", escH(man(dep)), "")}
        ${KPI("희망 월세", rentM > 0 ? `${escH(man(rentM))}원/월` : "-", mgmt > 0 ? `관리비 ${escH(man(mgmt))}원/월` : "")}
        ${KPI("전세가율 (보증금÷추정가)", jr == null ? "-" : `${jr.toFixed(1)}%`, yieldGap == null ? "" : `보증금 차액 대비 수익률 ${yieldGap.toFixed(2)}%`)}
      </div>
      <div class="rep-cols">
        ${box("임대 조건 요약", `<table class="rep-table">
          <tr><th>물건</th><td>${escH([L.propType, L.dealType].join(" · "))}</td></tr>
          <tr><th>면적</th><td>${L.areaEx > 0 ? `전용 ${Number(L.areaEx).toLocaleString()}㎡(${sqmToPy(L.areaEx)}평)` : (L.areaSup > 0 ? `공급 ${Number(L.areaSup).toLocaleString()}㎡` : (LD.area > 0 ? `대지 ${Number(LD.area).toLocaleString()}㎡` : "-"))}</td></tr>
          <tr><th>보증금 / 월세</th><td>${escH(man(dep))} / ${rentM > 0 ? `${escH(man(rentM))}원` : "-"}</td></tr>
          <tr><th>입주 가능일</th><td>${escH(I.availDate || L.moveIn || "-")}</td></tr>
          <tr><th>연 임대수익</th><td>${rentM > 0 ? `${escH(man(rentM * 12))}원` : "-"}</td></tr>
        </table>`)}
        ${box("임대 전 체크리스트", ul([
          "등기부등본 갑·을구 확인 — 근저당이 있으면 보증금 반환 순위·비용 확인",
          "임대차 계약 기간·갱신요구권(2+2년)·차임 증감 청구 시기 안내",
          "관리비 세부 비목(일반·전기·수도·가스·난방 등) 고지 — 주택·준주택 정액 월 10만원 이상 광고 필수",
          "위반건축물·미등기 여부와 입주 가능일 표시",
          "보증금 반환 계획과 필요 시 보증보험(전세보증금 반환보증) 가능 여부 확인",
          "임대소득 과세는 ‘세무 상담’ 리포트로 정리해 세무사 확인",
        ]))}
      </div>
      ${I.note ? `<div class="rep-note" style="margin-top:10px;"><b>임대인 메모:</b> ${escH(I.note)}</div>` : ""}`
    ));
  } else if (targetKey === "tenant") {
    const dep = L.dealType !== "매매" ? listPriceMan : Math.round(estMan * 0.7);
    const rentM = L.rentMan || 0;
    const mgmt = L.mgmtMan || 0;
    const bDep = Number(I.budgetDeposit || 0), bRent = Number(I.budgetRent || 0);
    const jr = (dep && estMan) ? dep / estMan * 100 : null;
    const R = C.registry;
    slides.push(slide("04 · 임차인 맞춤", `임차 전 확인 — 월 부담과 권리관계`,
      `<div class="rep-kpis">
        ${KPI("보증금", escH(man(dep)), bDep > 0 ? `예산 ${escH(man(bDep))} 기준` : "")}
        ${KPI("월세", rentM > 0 ? `${escH(man(rentM))}원/월` : "-", mgmt > 0 ? `관리비 ${escH(man(mgmt))}원/월` : "관리비 미입력")}
        ${KPI("월 총 부담", (rentM + mgmt) > 0 ? `${escH(man(rentM + mgmt))}원/월` : "-", jr != null ? `보증금은 추정가의 ${jr.toFixed(1)}%` : "")}
      </div>
      <div class="rep-cols">
        ${box("예산 대비", `<table class="rep-table">
          <tr><th>희망 예산</th><td class="r">${bDep > 0 ? escH(man(bDep)) : "-"} / ${bRent > 0 ? `${escH(man(bRent))}원` : "-"}</td></tr>
          <tr><th>물건 조건</th><td class="r">${escH(man(dep))} / ${rentM > 0 ? `${escH(man(rentM))}원` : "-"}${mgmt > 0 ? ` + 관리비 ${escH(man(mgmt))}원` : ""}</td></tr>
          <tr><th>입주 가능일</th><td class="r">${escH(L.moveIn || "-")}</td></tr>
          <tr><th>희망 입주일</th><td class="r">${escH(I.moveIn || "-")}</td></tr>
        </table>`)}
        ${box("권리관계 확인", R
          ? `<p>소유자: <b>${escH((R.owner && R.owner.name) || "확인 안 됨")}</b>${R.owners.length > 1 ? ` · 공유자 ${R.owners.length}명` : ""}<br>
             근저당 채권최고액 합계: <b>${escH(regWon(R.maxClaimTotal))}</b> (${R.mortgages.length}건)<br>
             주의 권리: <b>${R.cautions.length ? R.cautions.map(c => escH(c.type || "")).join(", ") : "없음"}</b>${R.cautions.length ? ` <span class="rep-badge red">계약 전 해결·확인 필요</span>` : ""}<br>
             열람일: ${escH(R.viewedAt || "미확인")}</p>`
          : `<p>등기부등본이 아직 첨부되지 않았습니다. 계약 전 인터넷등기소에서 갑구·을구를 꼭 열람하세요.</p>`)}
      </div>
      <div class="rep-box" style="margin-top:10px;"><h3>임차 체크리스트</h3>${ul([
        "등기부등본 갑구(소유자·공유지분)·을구(근저당·가압류·신탁) 열람 — 근저당 채권최고액과 보증금 수준 비교",
        "건축물대장 위반건축물·미등기 여부 확인 (전입신고 불가·보증보험 제한 가능)",
        "계약 직후 전입신고 + 확정일자(또는 계약서 확정일자)로 대항력·우선변제권 확보",
        "전세보증금 반환보증(HUG·HF) 가입 가능 여부 — 보증금이 추정가 대비 높으면 가입 제한 가능",
        "관리비 세부 비목·원상복구 범위·특약(주차·반려동물·수리) 서면 확인",
        "계약갱신요구권(최초 2년 + 갱신 2년)과 묵시적 갱신 조건 확인",
      ])}</div>
      ${I.note ? `<div class="rep-note" style="margin-top:10px;"><b>임차인 메모:</b> ${escH(I.note)}</div>` : ""}`
    ));
  } else if (targetKey === "cobroker") {
    const feeAmt = Number(I.feeAmount || 0);
    const feeRate = Number(I.feeRate || 0);
    const refPrice = listPriceMan || estMan || 0;
    const fee = calcBrokerFee({
      deal: L.dealType === "매매" ? "sale" : "rent",
      prop: L.propType === "오피스텔" ? "officetel" : (["아파트", "단독/다가구", "연립/다세대"].indexOf(L.propType) >= 0 ? "house" : "other"),
      priceMan: L.dealType === "매매" ? refPrice : 0,
      depositMan: L.dealType === "매매" ? 0 : refPrice,
      rentMan: L.dealType === "매매" ? 0 : L.rentMan,
    });
    slides.push(slide("04 · 공동중개", `공동중개 조건 — 거래 정보 공유`,
      `<div class="rep-note warn" style="margin-top:0;margin-bottom:10px;">🔒 이 리포트는 공동중개용으로, <b>집주인 연락처·비공개 메모·등기부 개인정보</b>를 제외한 공개 가능 정보만 담았습니다.</div>
      <div class="rep-kpis">
        ${KPI("거래 유형·가격", escH(priceText({ deal_type: L.dealType, price_man: L.priceMan, rent_man: L.rentMan })), `${escH(L.propType || "-")} · ${escH(L.floor || "층 미입력")}`)}
        ${KPI("면적", L.areaEx > 0 ? `${Number(L.areaEx).toLocaleString()}㎡` : (L.areaSup > 0 ? `${Number(L.areaSup).toLocaleString()}㎡` : (LD.area > 0 ? `${Number(LD.area).toLocaleString()}㎡` : "-")), L.areaEx > 0 ? `전용 ${sqmToPy(L.areaEx)}평` : (L.areaSup > 0 ? `공급 ${sqmToPy(L.areaSup)}평` : (LD.area > 0 ? `대지 ${sqmToPy(LD.area)}평` : "")))}
        ${KPI("공동중개 수수료", feeAmt > 0 ? `${escH(man(feeAmt))}원` : (feeRate > 0 ? `${feeRate}%` : (fee && fee.ok ? `상한 ${escH(fmtFeeWon(fee.feeWon))}원` : "-")), feeRate > 0 && feeAmt > 0 ? `요율 ${feeRate}%` : "협의 가능")}
      </div>
      <div class="rep-cols">
        ${box("물건 요약", `<table class="rep-table">
          <tr><th>소재지</th><td>${escH(L.address || "-")}</td></tr>
          <tr><th>유형·용도</th><td>${escH([L.propType, LD.jimok ? `지목 ${LD.jimok}` : "", LD.zone].filter(Boolean).join(" · "))}</td></tr>
          <tr><th>사용승인일</th><td>${escH(bldDate)}</td></tr>
          <tr><th>면적</th><td>${escH(areaParts.join(" · ") || "-")}</td></tr>
          <tr><th>입주 가능일</th><td>${escH(L.moveIn || "-")}</td></tr>
          <tr><th>추정가 (참고)</th><td>${V.estTotal > 0 ? `${escH(won(V.estTotal))} <span class="rep-badge blue">참고</span>` : "-"}</td></tr>
          <tr><th>특징</th><td>${escH(L.features || "-")}</td></tr>
        </table>`)}
        ${box("공동중개 안내", ul([
          I.shareScope ? `공유 범위: <b>${escH(I.shareScope)}</b>` : "공유 범위: 물건 요약·거래 조건 (협의)",
          feeRate > 0 || feeAmt > 0 ? `수수료: ${feeRate > 0 ? `${feeRate}%` : ""}${feeRate > 0 && feeAmt > 0 ? " · " : ""}${feeAmt > 0 ? `${escH(man(feeAmt))}원` : ""} (부가세 별도 · 세부 조건 협의)` : "수수료: 협의 (공인중개사법 시행규칙 상한 이내)",
          "손님 확인·중복 문의 여부는 협의 후 진행",
          "권리관계·임대차 현황·집주인 연락처는 이 리포트에 포함되지 않으니 별도 확인",
          "계약 전 최신 등기부등본·건축물대장 원문 확인 필수",
        ]))}
      </div>
      ${I.note ? `<div class="rep-note" style="margin-top:10px;"><b>공동중개 조건 메모:</b> ${escH(I.note)}</div>` : ""}
      <div class="rep-fine" style="margin-top:8px;">※ 비공개 필터 적용됨 — 비공개 메모·집주인 연락처·등기부 소유자 개인정보는 생성 단계에서 제외됩니다.</div>`
    ));
  } else if (targetKey === "tax") {
    const acq = Number(I.acqPrice || 0);
    const sale = Number(I.salePrice || listPriceMan || estMan || 0);
    const exp = Number(I.expense || 0);
    const gain = acq > 0 ? sale - acq - exp : null;
    let holdTxt = "-";
    let holdYears = null;
    if (I.acqDate) {
      const d0 = new Date(I.acqDate + "T00:00:00");
      if (!isNaN(d0.getTime())) {
        const months = Math.max(0, (today.getFullYear() - d0.getFullYear()) * 12 + (today.getMonth() - d0.getMonth()));
        holdYears = months / 12;
        holdTxt = `${Math.floor(months / 12)}년 ${months % 12}개월`;
      }
    }
    const R = C.registry;
    slides.push(slide("04 · 세무 상담 정리", `세무 상담 전 사실관계 정리`,
      `<div class="rep-kpis">
        ${KPI("예상 양도가액", escH(man(sale)), V.estTotal > 0 ? `비비맵 추정가 ${escH(man(estMan))}원` : "")}
        ${KPI("취득가액", acq > 0 ? escH(man(acq)) : "미입력", I.acqDate ? `취득일 ${escH(I.acqDate)} · 보유 ${escH(holdTxt)}` : "취득일 미입력")}
        ${KPI("잠정 양도차익", gain == null ? "-" : escH(man(gain)), exp > 0 ? `필요경비 ${escH(man(exp))}원 반영` : "필요경비 미입력")}
      </div>
      <div class="rep-cols">
        ${box("입력 사실관계", `<table class="rep-table">
          <tr><th>취득가액</th><td class="r">${acq > 0 ? escH(man(acq)) : "-"}</td></tr>
          <tr><th>취득일 / 보유기간</th><td class="r">${escH(I.acqDate || "-")}${holdYears != null ? ` (${escH(holdTxt)})` : ""}</td></tr>
          <tr><th>양도 예정가액</th><td class="r">${escH(man(sale))}</td></tr>
          <tr><th>필요경비</th><td class="r">${exp > 0 ? escH(man(exp)) : "-"}</td></tr>
          <tr><th>소유자·지분</th><td class="r">${R ? (R.owners.length ? R.owners.map(o => `${escH(o.name || "")}${o.share ? ` ${escH(o.share)}` : ""}`).join(", ") : escH((R.owner && R.owner.name) || "-")) : "-"}</td></tr>
        </table>
        ${I.note ? `<p style="margin-top:6px;"><b>메모:</b> ${escH(I.note)}</p>` : ""}`)}
        ${box("등기·권리 참고", R
          ? `<p>등기 구분: ${escH(R.propertyKind || "-")}${R.privateRental && R.privateRental.detected ? " · 민간임대주택 부기등기" : ""}<br>
             근저당 채권최고액 합계: ${escH(regWon(R.maxClaimTotal))} (${R.mortgages.length}건)<br>
             주의 권리: ${R.cautions.length ? R.cautions.map(c => escH(c.type || "")).join(", ") : "없음"}<br>
             열람일: ${escH(R.viewedAt || "미확인")}</p>`
          : `<p>등기부등본이 첨부되지 않았습니다. 취득·보유 기간 확인을 위해 등기부 갑구를 함께 준비하면 좋습니다.</p>`)}
      </div>
      <div class="rep-box" style="margin-top:10px;"><h3>세무 상담 안내 (참고)</h3>${ul([
        "양도소득세: 「소득세법」 제95조(장기보유특별공제)·제104조(세율), 제89조(1세대1주택 비과세) 등 개별 사정에 따라 달라집니다.",
        "보유기간은 취득일부터 양도일까지 — 1년 미만 70%, 1~2년 60% 등 단기세율 구간 확인이 필요합니다.",
        "취득가액·필요경비는 계약서·영수증 등 증빙으로 확인되며, 취득 당시 취득세는 취득가액에 포함하지 않습니다.",
        "상속·증여 취득 시 이월과세(10년)·취득가액 산정 방식이 달라질 수 있습니다.",
        "이 페이지는 상담 전 사실관계 정리용이며 세액을 확정하지 않습니다 — 정확한 세액은 세무사 확인이 필요합니다.",
      ])}</div>`
    ));
  }

  /* ⑥ 마무리 · 출처 · 면책 */
  const srcs = [
    "국토교통부 건축HUB 건축물대장(표제부·층별현황·전유부)",
    "토지이음 토지이용계획·개별공시지가",
    "국토교통부 실거래가·한국부동산원 / 핀테이트 / 콘마켓",
    "브이월드 국가중점 API(토지소유정보 getPossessionAttr·연속지적도)",
    "국가공간정보포털 전국공인중개사사무소 표준데이터",
    "인터넷등기소 등기부등본 PDF(첨부 시)",
  ];
  slides.push(slide("마무리 · 안내",
    `확인 사항 및 자료 출처`,
    `<div class="rep-cols">
      ${box("꼭 확인하세요", ul([
        "이 리포트는 공개 자료와 입력 값을 바탕으로 한 <b>참고용 분석</b>입니다. 계약·세무 결정의 근거로 단독 사용하지 마세요.",
        "계약 전 최신 등기부등본·건축물대장·토지이용계획확인서와 현장을 반드시 확인하세요.",
        "추정가는 비교사례·공시지가 기반 통계적 추정으로 실제 거래가와 차이가 있을 수 있습니다.",
        "개인 실명·연락처 등 개인정보는 공개 자료에 포함되지 않습니다.",
      ]))}
      ${box("자료 출처", ul(srcs.map(s => escH(s))))}
    </div>
    <div class="rep-office-box"><div>${C.office.officeName ? `<b>${escH(C.office.officeName)}</b>` : "<b>비비맵</b>"}${C.office.brokerName ? ` · 대표 ${escH(C.office.brokerName)}` : ""}${C.office.regNo ? `<br>등록번호 ${escH(C.office.regNo)}` : ""}</div><div style="text-align:right;">${C.office.phone ? `☎ ${escH(C.office.phone)}` : ""}${C.office.addr ? `<br>${escH(C.office.addr)}` : ""}<br>작성일 ${todayStr}</div></div>`
  ));

  return slides.join("").replace(/\{\{TOTAL\}\}/g, String(slides.length));
}

(function initReportModalEvents() {
  const card = document.getElementById("reportModalCard");
  const maxBtn = document.getElementById("btnReportMax");
  if (maxBtn) {
    maxBtn.addEventListener("click", () => {
      if (!card) return;
      card.style.width = ""; card.style.height = ""; card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = "";
      const on = card.classList.toggle("report-max");
      maxBtn.textContent = on ? "⤡ 원래 크기" : "⤢ 최대화";
    });
  }
  const modal = document.getElementById("reportModal");
  if (modal) {
    modal.addEventListener("click", e => { if (e.target === modal) closeModal("reportModal"); });
  }
})();

checkAuthAndLoad();
