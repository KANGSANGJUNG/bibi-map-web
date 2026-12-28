/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.28.1] PPT형 PDF 분석 리포트 · 30일 임시 보관함 · 리포트 보관함 공통 모듈
 *   · 매물분석(/map) 과 매물관리(/manager) 가 같은 UI·로직(ReportUI)을 쓴다
 *   · 대상 6종: 매도자 · 매수자(투자/사업성 체크) · 임대인 · 임차인 · 공동중개 · 세무 상담
 *   · 공동중개용은 집주인 연락처·비공개 메모·등기부 개인정보를 반드시 제외
 *   · PDF 저장 / 인쇄는 서버 저장 없이 로컬 인쇄(‘PDF로 저장’)로만 생성
 *   · 임시 보관 (30일): user_id + pnu 기준 /api/analysis_reports 저장, 매물 연결 시 영구 보관
 * ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  "use strict";
  if (global.ReportUI) return;

  var H = {};            /* 페이지별 호스트 콜백 */
  var VAULT = { items: [], loading: false, onlyPnu: false, err: "" };
  var _bound = false;

  /* ── 로컬 헬퍼 (페이지 전역에 의존하지 않는다) ───────────────────────── */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }
  function toast(msg) {
    if (typeof H.toast === "function") { try { H.toast(msg); return; } catch (e) {} }
    try { if (typeof global.toast === "function") { global.toast(msg); return; } } catch (e) {}
    try { if (typeof global.showBibiToast === "function") { global.showBibiToast(msg); return; } } catch (e) {}
    try { console.log("[ReportUI]", msg); } catch (e) {}
  }
  function confirmDialog(msg, opts) {
    if (typeof H.confirm === "function") { try { return H.confirm(msg, opts || {}); } catch (e) {} }
    try { if (typeof global.bibiConfirm === "function") return global.bibiConfirm(msg, opts || {}); } catch (e) {}
    return Promise.resolve(global.confirm ? global.confirm(msg) : true);
  }
  function parseExtra(it) {
    if (!it) return {};
    if (it.extra_json && typeof it.extra_json === "object") return it.extra_json;
    try {
      var o = JSON.parse(it.extra_json || "{}");
      return (o && typeof o === "object") ? o : {};
    } catch (e) { return {}; }
  }
  function fmtDateStr(raw) {
    var s = String(raw || "").replace(/[^0-9]/g, "");
    if (s.length === 8) return s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8);
    if (s.length === 6) return s.slice(0, 4) + "-" + s.slice(4, 6);
    return String(raw || "").trim();
  }
  function fmtNumComma(val) {
    var digits = String(val == null ? "" : val).replace(/[^0-9]/g, "");
    if (!digits) return "";
    return Number(digits).toLocaleString();
  }
  function fmtPriceMan(man) {
    var n = Number(man || 0);
    if (!n) return "";
    var eok = Math.floor(n / 10000);
    var rem = n % 10000;
    if (eok && rem) return eok.toLocaleString() + "억 " + rem.toLocaleString() + "만";
    if (eok) return eok.toLocaleString() + "억";
    return rem.toLocaleString() + "만";
  }
  function priceText(it) {
    var p = fmtPriceMan(it.price_man);
    var r = fmtPriceMan(it.rent_man);
    if (it.deal_type === "월세" || it.deal_type === "단기임대") {
      return it.deal_type + " " + (p || "0") + " / " + (r || "0");
    }
    return (it.deal_type || "매매") + " " + (p || "가격 협의");
  }
  function sqmToPy(sqm) {
    var n = Number(sqm || 0);
    return n > 0 ? (n / 3.305785).toFixed(1) : "";
  }
  function regWon(v) {
    var n = Math.round(Number(v) || 0);
    if (n <= 0) return "0원";
    var comma = function (x) { return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ","); };
    var eok = Math.floor(n / 100000000);
    var man = Math.round((n % 100000000) / 10000);
    var parts = [];
    if (eok) parts.push(eok + "억");
    if (man) parts.push(comma(man) + "만");
    if (!parts.length) return comma(n) + "원";
    return parts.join(" ") + "원";
  }
  function fmtFeeWon(v) {
    var n = Math.round(Number(v) || 0);
    return (n < 0 ? "-" : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  var BROKER_FEE_TABLE = {
    sale: [
      { limit: 5000, rate: 0.6, cap: 25 }, { limit: 20000, rate: 0.5, cap: 80 },
      { limit: 90000, rate: 0.4, cap: 0 }, { limit: 120000, rate: 0.5, cap: 0 },
      { limit: 150000, rate: 0.6, cap: 0 }, { limit: Infinity, rate: 0.7, cap: 0 },
    ],
    rent: [
      { limit: 5000, rate: 0.5, cap: 20 }, { limit: 10000, rate: 0.4, cap: 30 },
      { limit: 60000, rate: 0.3, cap: 0 }, { limit: 120000, rate: 0.4, cap: 0 },
      { limit: 150000, rate: 0.5, cap: 0 }, { limit: Infinity, rate: 0.6, cap: 0 },
    ],
  };
  function calcBrokerFee(opts) {
    var o = opts || {};
    var deal = (o.deal === "rent") ? "rent" : (o.deal === "exchange" ? "exchange" : "sale");
    var prop = (o.prop === "officetel" || o.prop === "other") ? o.prop : "house";
    var priceMan = Math.max(0, Number(o.priceMan) || 0);
    var depositMan = Math.max(0, Number(o.depositMan) || 0);
    var rentMan = Math.max(0, Number(o.rentMan) || 0);
    var isRent = deal === "rent";
    var res = { ok: false, kind: deal, prop: prop, dealAmountMan: 0, converted: false, rate: 0, ratePermille: 0, capMan: 0, capApplied: false, rawFeeWon: 0, feeWon: 0, vatWon: 0, totalWon: 0, note: "" };
    var amountMan = 0;
    if (isRent) {
      if (depositMan + rentMan <= 0) { res.note = "보증금(또는 월세)을 입력하면 상한 중개보수를 계산합니다."; return res; }
      if (rentMan > 0) {
        var conv100 = depositMan + rentMan * 100;
        if (conv100 < 5000) { amountMan = depositMan + rentMan * 70; res.converted = true; }
        else { amountMan = conv100; }
      } else { amountMan = depositMan; }
    } else {
      if (priceMan <= 0) { res.note = "매매가를 입력하면 상한 중개보수를 계산합니다."; return res; }
      amountMan = priceMan;
    }
    res.dealAmountMan = amountMan;
    if (prop === "house") {
      var table = isRent ? BROKER_FEE_TABLE.rent : BROKER_FEE_TABLE.sale;
      var band = table[table.length - 1];
      for (var i = 0; i < table.length; i++) { if (amountMan < table[i].limit) { band = table[i]; break; } }
      res.rate = band.rate; res.capMan = band.cap || 0;
    } else if (prop === "officetel") {
      res.rate = isRent ? 0.4 : 0.5; res.capMan = 0;
    } else {
      res.rate = 0.9; res.capMan = 0;
    }
    res.ratePermille = Math.round(res.rate * 10);
    var rawFeeMan = amountMan * res.rate / 100;
    res.rawFeeWon = Math.round(rawFeeMan * 10000);
    var capWon = res.capMan * 10000;
    res.capApplied = capWon > 0 && res.rawFeeWon > capWon;
    res.feeWon = res.capApplied ? capWon : res.rawFeeWon;
    res.vatWon = Math.round(res.feeWon * 0.1);
    res.totalWon = res.feeWon + res.vatWon;
    res.ok = true;
    return res;
  }

  /* ── 상태 ─────────────────────────────────────────────────────────────── */
  const ReportState = {
    listing: null, listingId: null, target: "", inputs: {}, preview: false, loading: false, err: "",
    lookup: null, lookupErr: "", reg: null, slidesHtml: "", regBusy: false,
    storageId: null, pnu: "", savedAt: 0,
  };
  const _reportLookupCache = {};

  function _repIt() {
    return ReportState.listing || null;
  }

  function openIrosFromManager(addr) {
    var it = _repIt() || {};
    if (typeof H.openRegistry === "function") { try { H.openRegistry(it, addr); return; } catch (e) {} }
    if (typeof global.openIrosWithAddress === "function") { try { global.openIrosWithAddress(addr || it.address || ""); } catch (e) {} }
  }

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


/* ── 모달 열기 · 공통 렌더 래퍼 ───────────────────────────────────────── */
function openReportModal(id, opts) {
  opts = opts || {};
  ensureDom();
  bindEvents();
  var it = opts.listing || (typeof H.getListingById === "function" ? H.getListingById(id) : null) || _repIt();
  if (!it) return;
  ReportState.listing = it;
  ReportState.listingId = (it.id != null && it.id !== "") ? Number(it.id) : null;
  ReportState.target = opts.target || "";
  ReportState.inputs = opts.inputs ? JSON.parse(JSON.stringify(opts.inputs)) : {};
  ReportState.preview = false;
  ReportState.loading = false;
  ReportState.err = "";
  ReportState.lookup = opts.lookup || _reportLookupCache[(it.address || "").trim()] || null;
  ReportState.lookupErr = "";
  ReportState.reg = (opts.reg !== undefined) ? opts.reg : ((typeof H.getRegistry === "function" ? H.getRegistry(it) : null) || null);
  ReportState.slidesHtml = "";
  ReportState.regBusy = false;
  ReportState.storageId = opts.storageId || null;
  ReportState.savedAt = 0;
  ReportState.pnu = String(opts.pnu || it.pnu || (typeof H.getPnuOf === "function" ? H.getPnuOf(it) : "") || "").trim();
  var card = document.getElementById("reportModalCard");
  if (card) { card.style.width = ""; card.style.height = ""; card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = ""; card.classList.remove("report-max"); }
  var mx = document.getElementById("btnReportMax");
  if (mx) mx.textContent = "⤢ 최대화";
  renderReportModal();
  openEl("reportModal");
  if (opts.autoPreview && ReportState.target) { try { buildReportPreview(); } catch (e) {} }
}

function renderReportModal() {
  _renderReportBody();
  syncFooter();
}

function syncFooter() {
  var storeBtn = document.getElementById("btnReportStore");
  if (storeBtn) {
    var can = !!ReportState.target;
    storeBtn.disabled = !can;
    storeBtn.textContent = ReportState.storageId ? "💾 임시 보관 업데이트" : "💾 임시 보관 (30일)";
    storeBtn.style.opacity = can ? "" : ".55";
  }
  var vaultBtn = document.getElementById("btnReportVault");
  if (vaultBtn) vaultBtn.textContent = "📁 리포트 보관함";
  var printBtn = document.getElementById("btnReportPrint");
  if (printBtn) printBtn.textContent = "🖨️ PDF 저장 / 인쇄";
}

async function reportUploadRegistryPdf(f) {
  var it = _repIt();
  if (!f || typeof RegistryUI === "undefined") return;
  var opts = null;
  if (typeof H.registryUploadOpts === "function") { try { opts = H.registryUploadOpts(it); } catch (e) { opts = null; } }
  if (!opts && it && it.id) {
    var lid = it.id;
    opts = { uploadUrl: "api/manager/listings/" + lid + "/registry-pdf?async=1", statusUrl: function (jobId) { return "api/manager/listings/" + lid + "/registry-pdf/status/" + jobId; } };
  }
  if (!opts) return;
  opts.prefix = "repReg";
  ReportState.regBusy = true;
  var out = await RegistryUI.upload(f, opts);
  ReportState.regBusy = false;
  if (!out || !out.ok) {
    var em = (out && out.error) || "등기부 업로드 실패";
    RegistryUI.setHint("repReg", "❌ " + em, "#dc2626");
    toast(em);
    return;
  }
  if (typeof H.afterRegistryUpload === "function") { try { await H.afterRegistryUpload(it, out); } catch (e) {} }
  var reg2 = null;
  if (typeof H.getRegistry === "function") { try { reg2 = H.getRegistry(it); } catch (e) {} }
  ReportState.reg = reg2 || out.registry || null;
  renderReportModal();
  toast("등기부등본을 분석해 리포트에 반영했어요!");
}

async function buildReportPreview() {
  collectReportInputs();
  var it = _repIt();
  if (!it || !ReportState.target) return;
  ReportState.preview = true;
  ReportState.loading = true;
  ReportState.err = "";
  renderReportModal();
  var q = (it.address || "").trim();
  var lu = _reportLookupCache[q] || null;
  var lookupErr = "";
  try {
    if (typeof H.fetchLookup === "function" && q) {
      var got = await H.fetchLookup(q);
      if (got && got.lookup !== undefined) {
        lu = got.lookup || null;
        if (lu) _reportLookupCache[q] = lu;
        lookupErr = got.error || "";
      } else if (got && got.ok) {
        lu = got; _reportLookupCache[q] = got;
      } else {
        lookupErr = (got && got.error) || "공적자료를 불러오지 못했습니다.";
      }
    } else if (q) {
      if (!lu) {
        var r = await fetch("api/lookup?q=" + encodeURIComponent(q)).then(function (x) { return x.json(); });
        if (r && r.ok) { lu = r; _reportLookupCache[q] = r; }
        else lookupErr = (r && r.error) || "공적자료를 불러오지 못했습니다.";
      }
    } else {
      lookupErr = "소재지 주소가 없어 공적자료를 조회하지 못했습니다.";
    }
  } catch (e) {
    lookupErr = "공적자료 조회 중 네트워크 오류가 발생했습니다.";
  }
  ReportState.lookup = lu;
  ReportState.lookupErr = lookupErr;
  if (lu && !/^\d{19}$/.test(String(ReportState.pnu || ""))) {
    try {
      var p = String((lu.land && lu.land.pnu) || (lu.place && lu.place.pnu) || lu.pnu || "").trim();
      if (/^\d{19}$/.test(p)) ReportState.pnu = p;
    } catch (e) {}
  }
  try {
    ReportState.slidesHtml = buildReportSlidesHtml(it, ReportState.target, ReportState.inputs[ReportState.target] || {}, lu, ReportState.reg);
  } catch (e) {
    ReportState.slidesHtml = "";
    ReportState.err = "리포트를 만드는 중 오류: " + String((e && e.message) || e);
  }
  ReportState.loading = false;
  renderReportModal();
}


function _renderReportBody() {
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


/* [2026.12.28.7] 리포트 인쇄 모드 — 인쇄 규칙은 html.report-print-mode 아래에서만 적용되므로
   인쇄하는 동안에만 클래스를 붙이고 @page(가로 A4 · 여백 0)를 임시 스타일로 넣는다. 인쇄가 끝나면 반드시 해제한다. */
function reportPrintCleanup() {
  try { document.documentElement.classList.remove("report-print-mode"); } catch (e) {}
  try { const s = document.getElementById("reportPrintPageStyle"); if (s) s.remove(); } catch (e) {}
}

function reportPrint() {
  if (!ReportState.slidesHtml || ReportState.loading) return;
  const it = _repIt() || {};
  const tgt = REPORT_TARGETS[ReportState.target] || { name: "리포트" };
  const prevTitle = document.title;
  const safeAddr = String(it.address || it.title || "물건").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 40);
  document.title = `비비맵 분석리포트_${tgt.name.replace(/[\\/:*?"<>|]/g, "")}_${safeAddr}`;
  try {
    if (!document.getElementById("reportPrintPageStyle")) {
      const st = document.createElement("style");
      st.id = "reportPrintPageStyle";
      st.textContent = "@page { size: A4 landscape; margin: 0; }";
      document.head.appendChild(st);
    }
    document.documentElement.classList.add("report-print-mode");
  } catch (e) {}
  let cleaned = false;
  const cleanup = () => { if (cleaned) return; cleaned = true; reportPrintCleanup(); };
  try { window.addEventListener("afterprint", cleanup, { once: true }); } catch (e) {}
  try { window.print(); } catch (e) { cleanup(); }
  /* window.print() 가 돌아온 뒤(인쇄 대화상자가 닫힌 동기 브라우저)에도 한 번 더 보장 정리한다 */
  setTimeout(cleanup, 1200);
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
      const s = (typeof H.getSettings === "function" ? H.getSettings() : null) || {};
      const u = (typeof H.getUser === "function" ? H.getUser() : null) || {};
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



/* ── 30일 임시 보관함 API ────────────────────────────────────────────── */
function apiJson(url, opts) {
  return fetch(url, opts || {}).then(function (r) {
    return r.json().catch(function () { return { ok: false, error: "응답 해석 실패" }; }).then(function (d) {
      d._status = r.status;
      if (r.status === 401) d.error = d.error || "login_required";
      return d;
    });
  }).catch(function () { return { ok: false, error: "네트워크 오류" }; });
}

function reportSnapshot(it, targetKey) {
  var isCo = targetKey === "cobroker";
  var ex = parseExtra(it);
  var snap = {};
  ["id", "title", "address", "road_address", "prop_type", "deal_type", "status", "price_man", "rent_man", "mgmt_fee_man", "area_exclusive_sqm", "area_supply_sqm", "area_land_sqm", "floor", "total_floor", "rooms", "direction", "parking", "approval_date", "features"].forEach(function (k) { snap[k] = it[k]; });
  snap.move_in = ex.move_in || "";
  snap.violation = ex.violation || "";
  if (!isCo) snap.private_memo = it.private_memo || "";
  if (!isCo && ex.pnu) snap.pnu = ex.pnu;
  return snap;
}

function compactRegistry(reg, targetKey) {
  if (targetKey === "cobroker" || !reg) return null;
  try {
    return {
      owner: reg.owner || {},
      owners: Array.isArray(reg.owners) ? reg.owners : [],
      cautions: (reg.cautions || []).filter(function (c) { return c && !c.cancelled; }),
      mortgages: (reg.mortgages || []).filter(function (m) { return m && !m.cancelled; }),
      other_rights: (reg.other_rights || []).filter(function (o) { return o && !o.cancelled; }),
      max_claim_total: Number(reg.max_claim_total || 0),
      viewed_at: reg.viewed_at || "",
      property_kind: reg.property_kind || "",
      private_rental: reg.private_rental || null,
      warnings: Array.isArray(reg.warnings) ? reg.warnings : [],
      parsed: !!reg.parsed,
    };
  } catch (e) { return null; }
}

function resolvePnu() {
  var it = _repIt() || {};
  var p = String(ReportState.pnu || it.pnu || (typeof H.getPnuOf === "function" ? H.getPnuOf(it) : "") || "").trim();
  if (!/^\d{19}$/.test(p) && ReportState.lookup) {
    try { p = String((ReportState.lookup.land && ReportState.lookup.land.pnu) || (ReportState.lookup.place && ReportState.lookup.place.pnu) || "").trim(); } catch (e) {}
  }
  if (/^\d{19}$/.test(p)) ReportState.pnu = p;
  return /^\d{19}$/.test(p) ? p : "";
}

async function storeTempReport() {
  collectReportInputs();
  var it = _repIt();
  if (!it || !ReportState.target) { toast("리포트 대상을 먼저 선택해 주세요."); return; }
  var pnu = resolvePnu();
  if (!pnu) { toast("필지번호(PNU)를 확인하지 못해 임시 보관할 수 없어요. 공적자료 조회 후 다시 시도해 주세요."); return; }
  var tgt = REPORT_TARGETS[ReportState.target] || {};
  var payload = {
    target: ReportState.target,
    inputs: ReportState.inputs || {},
    listing: reportSnapshot(it, ReportState.target),
    reg: compactRegistry(ReportState.reg, ReportState.target),
  };
  var body = {
    pnu: pnu,
    address: it.address || it.title || "",
    target_type: ReportState.target,
    title: (it.address || it.title || "") + " · " + (tgt.name || "리포트"),
    payload: payload,
  };
  var url = ReportState.storageId ? ("api/analysis_reports/" + ReportState.storageId) : "api/analysis_reports";
  var method = ReportState.storageId ? "PATCH" : "POST";
  var res = await apiJson(url, { method: method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res || !res.ok || !res.report) { toast((res && res.error) || "임시 보관에 실패했어요."); return; }
  ReportState.storageId = res.report.id;
  ReportState.savedAt = Date.now();
  renderReportModal();
  toast(res.storage_fallback
    ? "📁 30일 임시 보관했어요 (Supabase analysis_reports 테이블 미생성 → SQLite 임시 보관)"
    : "📁 30일 임시 보관했어요 — 📁 리포트 보관함에서 열거나 매물 등록에 이어 연결할 수 있어요.");
}

/* ── 리포트 보관함 모달 ───────────────────────────────────────────────── */
function vaultRemain(it) {
  if (it.listing_id) return "매물 연결됨";
  if (!it.expires_at) return "영구 보관";
  var ms = Number(it.expires_at) * 1000 - Date.now();
  if (ms <= 0) return "만료됨";
  return "D-" + Math.max(0, Math.ceil(ms / 86400000));
}

async function openVault() {
  ensureDom();
  bindEvents();
  openEl("reportVaultModal");
  await loadVault();
}

async function loadVault() {
  ensureDom();
  VAULT.loading = true;
  VAULT.err = "";
  renderVault();
  var pnu = ReportState.pnu || "";
  if (!/^\d{19}$/.test(pnu) && typeof H.getPnuOf === "function") {
    try { pnu = String(H.getPnuOf(_repIt() || {}) || ""); } catch (e) {}
  }
  if (/^\d{19}$/.test(pnu)) ReportState.pnu = pnu;
  var url = "api/analysis_reports";
  if (VAULT.onlyPnu && ReportState.pnu) url += "?pnu=" + encodeURIComponent(ReportState.pnu);
  var res = await apiJson(url);
  VAULT.loading = false;
  if (!res || !res.ok) {
    VAULT.err = (res && res.error === "login_required") ? "로그인이 필요해요." : ((res && res.error) || "보관함을 불러오지 못했어요.");
    VAULT.items = [];
    renderVault();
    return;
  }
  VAULT.items = res.items || [];
  renderVault();
}

function renderVault() {
  var body = document.getElementById("reportVaultBody");
  if (!body) return;
  var html = "";
  if (ReportState.pnu) {
    html += '<div class="rep-vault-tools"><label style="display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" id="vaultOnlyPnu"' + (VAULT.onlyPnu ? " checked" : "") + '> 이 필지만 보기</label><span class="rep-vault-note">임시 보관은 30일 뒤 자동 삭제 · 매물 등록에 연결하면 영구 보관</span></div>';
  }
  if (VAULT.loading) {
    html += '<div class="rep-loading">📁 보관함을 불러오는 중…</div>';
  } else if (VAULT.err) {
    html += '<div class="rep-loading" style="color:#fca5a5;">' + esc(VAULT.err) + "</div>";
  } else if (!VAULT.items.length) {
    html += '<div class="rep-loading">' + (VAULT.onlyPnu ? "이 필지에 보관된 임시 리포트가 없어요." : "보관된 리포트가 없어요. 리포트 창에서 ‘임시 보관 (30일)’을 눌러 저장해 보세요.") + "</div>";
  } else {
    html += '<div class="rep-vault-list">' + VAULT.items.map(function (it) {
      var t = REPORT_TARGETS[it.target_type] || {};
      var linked = !!it.listing_id;
      var saved = String(it.updated_at || it.created_at || "").slice(0, 10);
      return '<div class="rep-vault-row" data-vid="' + esc(it.id) + '">' +
        '<div class="rep-vault-main"><div class="rep-vault-addr">' + esc(it.address || it.title || "-") + "</div>" +
        '<div class="rep-vault-meta"><span class="rep-badge blue">' + esc((t.icon || "📊") + " " + (t.name || it.target_type || "리포트")) + "</span>" +
        '<span class="rep-vault-date">' + esc(saved || "-") + "</span>" +
        '<span class="rep-badge ' + (linked ? "green" : "amber") + '">' + esc(vaultRemain(it)) + "</span></div></div>" +
        '<div class="rep-vault-btns">' +
        '<button type="button" class="btn btn-sm btn-primary" data-vault-open="' + esc(it.id) + '">열기</button>' +
        '<button type="button" class="btn btn-sm" data-vault-reg="' + esc(it.id) + '">매물 등록</button>' +
        '<button type="button" class="btn btn-sm btn-danger" data-vault-del="' + esc(it.id) + '">삭제</button>' +
        "</div></div>";
    }).join("") + "</div>";
  }
  body.innerHTML = html;
  var chk = document.getElementById("vaultOnlyPnu");
  if (chk) chk.onchange = function () { VAULT.onlyPnu = !!chk.checked; loadVault(); };
  body.querySelectorAll("[data-vault-open]").forEach(function (b) { b.onclick = function () { openVaultItem(Number(b.dataset.vaultOpen)); }; });
  body.querySelectorAll("[data-vault-reg]").forEach(function (b) { b.onclick = function () { registerVaultItem(Number(b.dataset.vaultReg)); }; });
  body.querySelectorAll("[data-vault-del]").forEach(function (b) { b.onclick = function () { deleteVaultItem(Number(b.dataset.vaultDel)); }; });
}

function openVaultItem(id) {
  var item = VAULT.items.filter(function (x) { return Number(x.id) === Number(id); })[0];
  if (!item) return;
  closeVaultModal();
  var payload = item.payload || {};
  var snap = payload.listing || {};
  var live = null;
  if (item.listing_id && typeof H.getListingById === "function") { try { live = H.getListingById(item.listing_id); } catch (e) {} }
  var listing = Object.assign({
    id: item.listing_id || null, title: item.address || "", address: item.address || "",
    road_address: "", prop_type: "", deal_type: "매매", status: "", price_man: 0, rent_man: 0, mgmt_fee_man: 0,
    area_exclusive_sqm: 0, area_supply_sqm: 0, area_land_sqm: 0, floor: "", total_floor: "", rooms: "",
    direction: "", parking: "", approval_date: "", features: "", private_memo: "", extra_json: {},
  }, snap, live || {});
  if (!listing.address) listing.address = item.address || "";
  var reg = payload.reg || null;
  if (live && typeof H.getRegistry === "function") { try { reg = H.getRegistry(live) || reg; } catch (e) {} }
  openReportModal(item.listing_id || null, {
    listing: listing,
    target: payload.target || item.target_type || "",
    inputs: payload.inputs || {},
    reg: reg,
    storageId: item.id,
    pnu: item.pnu || "",
    autoPreview: !!(payload.target || item.target_type),
  });
}

function registerVaultItem(id) {
  var item = VAULT.items.filter(function (x) { return Number(x.id) === Number(id); })[0];
  if (!item) return;
  closeVaultModal();
  var opts = { address: item.address || "", pnu: item.pnu || "", reportId: item.id, payload: item.payload || {} };
  if (typeof H.openAddListing === "function") { try { H.openAddListing(opts); return; } catch (e) {} }
  var qs = "manager?add=1&addr=" + encodeURIComponent(opts.address) + "&pnu=" + encodeURIComponent(opts.pnu) + "&report=" + encodeURIComponent(opts.reportId);
  var w = global.open(qs, "bibi_manager");
  if (!w) { try { global.location.href = qs; } catch (e) {} }
}

async function deleteVaultItem(id) {
  var item = VAULT.items.filter(function (x) { return Number(x.id) === Number(id); })[0] || { id: id };
  var ok = await confirmDialog("이 리포트를 보관함에서 삭제할까요? 삭제하면 되돌릴 수 없어요.", { title: "리포트 삭제", okText: "삭제", cancelText: "취소", danger: true });
  if (!ok) return;
  var res = await apiJson("api/analysis_reports/" + id, { method: "DELETE" });
  if (!res || !res.ok) { toast((res && res.error) || "삭제에 실패했어요."); return; }
  if (Number(ReportState.storageId) === Number(id)) { ReportState.storageId = null; syncFooter(); }
  toast("리포트를 보관함에서 삭제했어요.");
  await loadVault();
}

/* ── 모달 DOM · 공통 이벤트(배경 클릭 가드 포함) ──────────────────────── */
function openEl(id) {
  var el = document.getElementById(id);
  if (!el) return;
  if (el.style) el.style.display = "";
  el.classList.add("open");
}

function closeReportModal() {
  var el = document.getElementById("reportModal");
  if (el) el.classList.remove("open");
  /* [2026.12.28.7] 리포트 창을 닫으면 인쇄 모드도 반드시 해제 */
  try { if (typeof reportPrintCleanup === "function") reportPrintCleanup(); } catch (e) {}
  var body = document.getElementById("reportBody");
  if (body) body.innerHTML = "";
  ReportState.preview = false;
  ReportState.loading = false;
  var card = document.getElementById("reportModalCard");
  if (card) { card.classList.remove("report-max"); card.style.width = ""; card.style.height = ""; card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = ""; }
  var mx = document.getElementById("btnReportMax");
  if (mx) mx.textContent = "⤢ 최대화";
}

function closeVaultModal() {
  var el = document.getElementById("reportVaultModal");
  if (el) el.classList.remove("open");
}

/* [2026.12.28.3] 배경 클릭 닫힘 제거 — 리포트·보관함 팝업은 바깥을 누르거나 Esc 를 눌러도 닫히지 않는다.
   반드시 우측 상단 × 버튼(.modal-x-btn)으로만 닫힌다. (기존 bindBackdropGuard 는 호환용 무동작으로 남겨 둠) */
function bindBackdropGuard(el, onClose) {
  return;
}

function ensureDom() {
  if (!document.getElementById("reportModal")) {
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="modal-bg rep-overlay" id="reportModal" style="z-index:285;">' +
      '  <div class="modal report-modal rep-modal" id="reportModalCard">' +
      '    <div class="modal-head">' +
      '      <h3 id="reportModalTitle">📊 PPT형 PDF 분석 리포트</h3>' +
      '      <div class="modal-head-actions">' +
      '        <button type="button" class="btn btn-sm tour-btn" id="btnTourReport" data-tour="report" title="분석 리포트 창 사용법을 단계별로 따라 해 보세요">▶ 따라하기</button>' +
      '        <button type="button" class="btn btn-sm" id="btnReportMax">⤢ 최대화</button>' +
      '        <button type="button" class="modal-x-btn" id="btnReportClose" data-close="reportModal" aria-label="닫기" title="닫기">×</button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="modal-body" id="reportBody"></div>' +
      '    <div class="modal-foot no-print">' +
      '      <span class="field-hint" id="reportHint" style="margin:0;margin-right:auto;"></span>' +
      '      <button type="button" class="btn" id="btnReportVault">📁 리포트 보관함</button>' +
      '      <button type="button" class="btn" id="btnReportStore">💾 임시 보관 (30일)</button>' +
      '      <button type="button" class="btn" id="btnReportBack" style="display:none;">← 대상 다시 선택</button>' +
      '      <button type="button" class="btn btn-primary" id="btnReportPrint" style="display:none;">🖨️ PDF 저장 / 인쇄</button>' +
      "    </div>" +
      "  </div>" +
      "</div>";
    document.body.appendChild(wrap.firstChild);
  } else {
    var rm = document.getElementById("reportModal");
    if (rm && rm.classList) rm.classList.add("rep-overlay");
    var rc = document.getElementById("reportModalCard");
    if (rc && rc.classList) rc.classList.add("rep-modal");
    /* 기존 매물관리 모달에 없던 보관 버튼은 자동으로 붙인다 */
    var foot = document.querySelector("#reportModal .modal-foot");
    if (foot && !document.getElementById("btnReportStore")) {
      var hintEl = document.getElementById("reportHint");
      var tmp = document.createElement("div");
      tmp.innerHTML = '<button type="button" class="btn" id="btnReportVault">📁 리포트 보관함</button>' +
        '<button type="button" class="btn" id="btnReportStore">💾 임시 보관 (30일)</button>';
      var rows = Array.prototype.slice.call(tmp.children);
      var anchor = document.getElementById("btnReportBack") || null;
      rows.forEach(function (b) { if (anchor) foot.insertBefore(b, anchor); else foot.appendChild(b); });
    }
  }
  if (!document.getElementById("reportVaultModal")) {
    var vw = document.createElement("div");
    vw.innerHTML =
      '<div class="modal-bg rep-overlay" id="reportVaultModal" style="z-index:290;">' +
      '  <div class="modal rep-modal report-vault-modal" id="reportVaultCard">' +
      '    <div class="modal-head">' +
      "      <h3>📁 리포트 보관함</h3>" +
      '      <div class="modal-head-actions">' +
      '        <button type="button" class="modal-x-btn" id="btnVaultClose" aria-label="닫기" title="닫기">×</button>' +
      "      </div>" +
      "    </div>" +
      '    <div class="modal-body" id="reportVaultBody"></div>' +
      "  </div>" +
      "</div>";
    document.body.appendChild(vw.firstChild);
  }
}

function bindEvents() {
  if (_bound) return;
  _bound = true;
  var maxBtn = document.getElementById("btnReportMax");
  if (maxBtn) {
    maxBtn.addEventListener("click", function () {
      var card = document.getElementById("reportModalCard");
      if (!card) return;
      card.style.width = ""; card.style.height = ""; card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = "";
      var on = card.classList.toggle("report-max");
      maxBtn.textContent = on ? "⤡ 원래 크기" : "⤢ 최대화";
    });
  }
  var closeBtn = document.getElementById("btnReportClose") || document.querySelector('#reportModal [data-close="reportModal"]');
  if (closeBtn) closeBtn.addEventListener("click", closeReportModal);
  var vaultBtn = document.getElementById("btnReportVault");
  if (vaultBtn) vaultBtn.addEventListener("click", function () { openVault(); });
  var storeBtn = document.getElementById("btnReportStore");
  if (storeBtn) storeBtn.addEventListener("click", function () { storeTempReport(); });
  var vClose = document.getElementById("btnVaultClose");
  if (vClose) vClose.addEventListener("click", closeVaultModal);
  /* [2026.12.28.3] 배경 클릭 닫힘 없음 — × 버튼으로만 닫힘 */
}

function configure(host) {
  H = host || {};
}

function apiListAll(pnu) {
  return apiJson("api/analysis_reports" + (pnu ? "?pnu=" + encodeURIComponent(pnu) : ""));
}

function apiLinkReport(rid, listingId) {
  return apiJson("api/analysis_reports/" + rid + "/link", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ listing_id: listingId }),
  });
}

global.ReportUI = {
  configure: configure,
  open: function (opts) { opts = opts || {}; return openReportModal(opts.listingId, opts); },
  openVault: openVault,
  close: closeReportModal,
  closeVault: closeVaultModal,
  list: apiListAll,
  link: apiLinkReport,
  storeTemp: storeTempReport,
  targets: REPORT_TARGETS,
  order: REPORT_TARGET_ORDER,
  state: function () { return ReportState; },
  buildSlides: buildReportSlidesHtml,
  buildContext: buildReportContext,
  _bindBackdropGuard: bindBackdropGuard,
};
})(window);
