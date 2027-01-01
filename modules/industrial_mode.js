/* ═══════════════════════════════════════════════════════════════════════════
 * modules/industrial_mode.js — [2027.01.01.17] .83 2번
 *
 * IndustrialMode — 사업성 분석 '공장/창고 단독 배타 모드' 단일 출처(정책·법령·표준 단가)
 *
 *  ① 용도지역 허용 게이트 — 「국토의 계획 및 이용에 관한 법률 시행령」 제71조·별표 12~20
 *     (2027.01.01 시행 · 대통령령 제37050호)
 *      · 공업지역 : 전용공업(별표 12) · 일반공업(별표 13) · 준공업(별표 14) → 허용
 *                   (전용공업·준공업은 일부 업종·규모 제한 — 조례·세부 기준 확인)
 *      · 자연녹지(별표 17 제2호 차목·카목) · 생산녹지(별표 16) · 생산관리(별표 19) · 계획관리(별표 20)
 *                   → 조건부: "첨단·식품·지산 등 조례 허용 업종만 가능 (배출기준·조례 확인)"
 *      · 주거·상업지역 등 : 미노출(공장/창고 옵션 자체를 1~2단계 신축 대안에 올리지 않는다)
 *
 *  ② 주차장 기준 — 「주차장법 시행령」 [별표 1](시행 2026.08.28 · 대통령령 제36623호)
 *      · 공장(아파트형 제외) : 시설면적 350㎡당 1대
 *      · 창고시설            : 시설면적 400㎡당 1대
 *      · 소수점 0.5 이상 올림 · 전체 1대 미만 → 0대 · 지자체 조례 ±50% 범위 강화·완화 가능
 *      · 비고 제9호: 화물차 등 승용차 외 차량 출입이 많으면 별도 구획 구분 설치(대수 산정은 승용차 기준)
 *
 *  ③ 건축비·매각가 표준 단가 — 한국부동산원 「2025년도 건물신축단가표 용도별 평균값」
 *      · 공장 1,053,375원/㎡ (≈348.2만원/평) · 창고 860,857원/㎡ (≈284.6만원/평)
 *      (앱의 근린생활시설 635만원/평 = 1,920,997원/㎡와 같은 표. 공장/창고 실거래 표본이 없으면
 *       이 표준 단가를 '참고 추정치'로 정직하게 표시한다 — 직방 상가 임대 호가는 쓰지 않는다.)
 *
 *  ④ 매각가 — 주변 공장·창고 실거래(핀테이트 INDUSTRIAL · 콘마켓 indu) 표본이 있으면 그 중앙값,
 *     없으면 ③ 표준 단가 기준 '참고 추정치'
 *  ⑤ 임대료 — 공장/창고 공개 임대 실거래·호가 자료 없음 → 실거래 기반 매각가 × 참고 환원율
 *     (SaleValueEstimator.REFERENCE_CAP_RATE_PCT 4.5% · OPEX_RATIO 20% 역산) '참고 추정치'
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var PY = 3.305785;

  /* [2027.01.01.18] .84 5번 — 법령 시행일·조문 번호 단일 출처 modules/law_texts.js(LawTexts) */
  var LT = (typeof root !== "undefined" && root && root.LawTexts) || null;
  var _LTZ = (LT && typeof LT.law === "function") ? LT.law("nationalPlanDecree") : null;
  var _LTP = (LT && typeof LT.law === "function") ? LT.law("parkingDecree") : null;
  var LAW_ZONE = {
    name: (_LTZ ? _LTZ.name : "국토의 계획 및 이용에 관한 법률 시행령") + " 제71조 · 별표 12~20",
    effective: (_LTZ ? _LTZ.effectiveShort : "2027.01.01 시행 · 대통령령 제37050호")
  };
  var LAW_PARK = {
    name: _LTP ? (_LTP.name + " " + _LTP.table) : "주차장법 시행령 [별표 1]",
    effective: _LTP ? _LTP.effective : "2026.08.28 시행 · 대통령령 제36623호",
    effectiveShort: _LTP ? _LTP.effectiveShort : "시행 2026.08.28 · 대통령령 제36623호",
    basis: _LTP ? _LTP.basis : "주차장법 시행령 별표 1 · 시행 2026.08.28 · 대통령령 제36623호",
    note: _LTP ? _LTP.note : "소수점 0.5 이상 올림 · 전체 1대 미만 0대 · 지자체 조례 ±50% 범위 강화·완화 가능 · 비고 제9호: 화물차 등 승용차 외 차량 출입이 많으면 별도 구획 구분 설치(대수 산정은 승용차 기준)"
  };
  var COND_TEXT = "첨단·식품·지산 등 조례 허용 업종만 가능 (배출기준·조례 확인)";

  /* 한국부동산원 「2025년도 건물신축단가표 용도별 평균값」 — 근린생활시설 1,920,997원/㎡(635만원/평)와 같은 표 */
  var OFFICIAL_BUILD = {
    factory: { label: "공장", wonPerM2: 1053375, manPerPyeong: 348.2 },
    warehouse: { label: "창고", wonPerM2: 860857, manPerPyeong: 284.6 }
  };

  /* 사업성 분석 신축 대안 정의 — deck_ui.js USE_DEFS 에 병합된다(단일 출처) */
  var USE_DEFS = {
    factory: {
      key: "factory", name: "공장", label: "공장(제조업소 등)", floorUse: "공장",
      bcrFactor: 1.0, farFactor: 1.0, costFactor: 1.0, saleFactor: 1.0, rentFactor: 1.0, floorsMax: 20,
      industrial: true, parkDivisor: 350, parkLabel: "공장(아파트형 제외)",
      standardCostManPy: OFFICIAL_BUILD.factory.manPerPyeong
    },
    warehouse: {
      key: "warehouse", name: "창고", label: "창고시설", floorUse: "창고",
      bcrFactor: 1.0, farFactor: 1.0, costFactor: 1.0, saleFactor: 1.0, rentFactor: 1.0, floorsMax: 20,
      industrial: true, parkDivisor: 400, parkLabel: "창고시설",
      standardCostManPy: OFFICIAL_BUILD.warehouse.manPerPyeong
    }
  };
  var KEYS = ["factory", "warehouse"];

  function isIndustrialUse(key) { return KEYS.indexOf(String(key || "")) >= 0; }
  /* [2027.01.01.18] .84 2번 — 공장/창고 단독 모드의 층별 용도 단일 출처(상가·주거 혼합 용도를 쓰지 않는다) */
  function floorUseFor(key) { return String(key || "") === "warehouse" ? "창고" : "공장"; }
  /* 층별 표기 배지 — 예: `공장 · 350㎡/1대` · `창고 · 400㎡/1대` (주차장법 시행령 별표 1) */
  function floorUseBadge(key) {
    var r = parkRuleFor(key);
    return floorUseFor(key) + " · " + (r ? r.divisor : (String(key || "") === "warehouse" ? 400 : 350)) + "㎡/1대";
  }

  /* ── ① 용도지역 허용 게이트 ─────────────────────────────────────────────── */
  function zoneClass(zone) {
    var z = String(zone == null ? "" : zone).replace(/\s+/g, "");
    if (!z) return null;
    if (/전용공업|일반공업|준공업/.test(z)) {
      var limited = /전용공업|준공업/.test(z);
      var bylawI = /전용공업/.test(z) ? "별표 12" : (/일반공업/.test(z) ? "별표 13" : "별표 14");
      return {
        kind: "allowed", bylaw: bylawI, zone: z,
        reason: z + " — 공장·창고 허용(국토계획법 시행령 " + bylawI + ")" + (limited ? " · 일부 업종·규모 제한은 조례·세부 기준 확인" : "")
      };
    }
    if (/자연녹지/.test(z)) return { kind: "conditional", bylaw: "별표 17 제2호 차목·카목", zone: z, reason: z + " — 조건부: " + COND_TEXT + " (국토계획법 시행령 별표 17 제2호 차목·카목)" };
    if (/생산녹지/.test(z)) return { kind: "conditional", bylaw: "별표 16", zone: z, reason: z + " — 조건부: " + COND_TEXT + " (국토계획법 시행령 별표 16)" };
    if (/생산관리/.test(z)) return { kind: "conditional", bylaw: "별표 19", zone: z, reason: z + " — 조건부: " + COND_TEXT + " (국토계획법 시행령 별표 19)" };
    if (/계획관리/.test(z)) return { kind: "conditional", bylaw: "별표 20", zone: z, reason: z + " — 조건부: " + COND_TEXT + " (국토계획법 시행령 별표 20)" };
    return null;
  }

  /* zoneAllowsUse 반환 형식과 동일: { ok, source, status, reason, condText, bylaw } — 미해당이면 null */
  function zoneAllowed(zone, key) {
    if (!isIndustrialUse(key)) return null;
    var zc = zoneClass(zone);
    var z = String(zone == null ? "" : zone).trim();
    if (!zc) {
      return { ok: false, source: "zone", reason: (z || "용도지역 미확인") + " — 공장/창고 건축 불가(공업지역 · 자연녹지·생산녹지·계획관리·생산관리지역만 가능 · 국토계획법 시행령 별표 12~20)" };
    }
    if (zc.kind === "allowed") return { ok: true, source: "zone", status: "allowed", reason: zc.reason, bylaw: zc.bylaw };
    return { ok: true, source: "zone", status: "conditional", reason: zc.reason, condText: COND_TEXT, bylaw: zc.bylaw };
  }

  /* 공장/창고 옵션을 노출할 용도지역인지 — 공업지역(허용) · 자연녹지·생산녹지·생산관리·계획관리(조건부)만 true */
  function industrialKeysForZone(zone) {
    return zoneClass(zone) ? KEYS.slice() : [];
  }

  /* ── ② 주차장 기준 ──────────────────────────────────────────────────────── */
  function parkRuleFor(nameOrKey) {
    var k = String(nameOrKey || "");
    if (k === "factory" || /공장/.test(k)) {
      return {
        key: "industrial_factory", divisor: 350, label: "공장(아파트형 제외)",
        basis: "시설면적 350㎡당 1대(" + LAW_PARK.basis + ")",
        note: LAW_PARK.name + "(" + LAW_PARK.effectiveShort + ") — " + LAW_PARK.note
      };
    }
    if (k === "warehouse" || /창고/.test(k)) {
      return {
        key: "industrial_warehouse", divisor: 400, label: "창고시설",
        basis: "시설면적 400㎡당 1대(" + LAW_PARK.basis + ")",
        note: LAW_PARK.name + "(" + LAW_PARK.effectiveShort + ") — " + LAW_PARK.note
      };
    }
    return null;
  }
  /* 소수점 0.5 이상 올림 · 전체 1대 미만 → 0대 */
  function countFromRaw(raw) {
    var v = Number(raw) || 0;
    if (!(v > 0)) return 0;
    return Math.floor(v + 0.5 + Math.abs(v) * 1e-12 + 1e-9);
  }
  function parkCount(gfaM2, key) {
    var rule = parkRuleFor(key);
    if (!rule) return null;
    var gfa = Math.max(0, Number(gfaM2) || 0);
    var raw = gfa / rule.divisor;
    return {
      count: countFromRaw(raw), raw: Math.round(raw * 100) / 100, divisor_m2: rule.divisor, key: rule.key,
      label: rule.label, basis: rule.basis, note: rule.note, approx: false, gfa_m2: Math.round(gfa * 10) / 10
    };
  }

  /* ── ③④⑤ 건축비·매각가·임대료 (실거래 → 없으면 표준 단가 참고 추정치) ───────── */
  function standardBuildUnit(useKey) {
    var k = useKey === "warehouse" ? "warehouse" : "factory";
    var b = OFFICIAL_BUILD[k];
    return {
      key: k, label: b.label, wonPerM2: b.wonPerM2, manPerPyeong: b.manPerPyeong,
      source: "한국부동산원 「2025년도 건물신축단가표 용도별 평균값」 " + b.label + " 평균 " + Math.round(b.wonPerM2).toLocaleString("en-US") + "원/㎡ (≈" + b.manPerPyeong + "만원/평)"
    };
  }

  /* 공장·창고 실거래 표본 — 추정시세 비교사례(D.exact · D.similar) 중 kind "공장·창고" 매매 + 평당가가 있는 것 */
  function saleSamplesOf(D) {
    D = D || {};
    var seen = {}, units = [], items = [];
    function add(arr) {
      (Array.isArray(arr) ? arr : []).forEach(function (t) {
        if (!t) return;
        if (String(t.kind || "") !== "공장·창고") return;
        if (t.dealType && String(t.dealType) !== "매매") return;
        var u = Number(t.unitManPy) || 0;
        if (!(u > 0)) return;
        var sig = [t.ym || t.dateText || "", t.title || "", t.amountMan || t.amount || 0, u].join("|");
        if (seen[sig]) return;
        seen[sig] = 1;
        units.push(u);
        items.push(t);
      });
    }
    add(D.exact); add(D.similar);
    if (!units.length) return { n: 0, unitManPy: 0, items: [] };
    var s = units.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(s.length / 2);
    var med = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
    return { n: units.length, unitManPy: Math.round(med * 10) / 10, items: items };
  }

  function sampleBrief(items) {
    var out = [];
    (items || []).slice(0, 3).forEach(function (t) {
      if (!t) return;
      var nm = String(t.title || t.name || "").trim();
      var ym = String(t.dateText || t.ym || "").trim();
      if (ym.length >= 7) ym = ym.slice(0, 7);
      var s = [nm, ym].filter(Boolean).join(" ");
      if (s) out.push(s);
    });
    if ((items || []).length > 3) out.push("외 " + (items.length - 3) + "건");
    return out.join(" · ");
  }
  /* 매각가 기준 평당가 — 실거래 표본 있으면 그 중앙값, 없으면 표준 단가(참고 추정치)
     · 핀테이트 공장·창고 실거래 항목의 area·unitManPy 는 대지면적 기준(area = land_extent)이다 → 대지 평당가로 다룬다. */
  function saleUnitBasis(D, useKey) {
    var s = saleSamplesOf(D);
    if (s.n > 0 && s.unitManPy > 0) {
      var br = sampleBrief(s.items);
      return { unitManPy: s.unitManPy, source: "trades", sampleN: s.n, assumption: false, basisArea: "land",
        label: "공장·창고 실거래 " + s.n + "건 대지 평당 중앙값 " + comma(s.unitManPy) + "만원/평 (핀테이트 주변 실거래" + (br ? " · " + br : "") + ")" };
    }
    var su = standardBuildUnit(useKey);
    return { unitManPy: su.manPerPyeong, source: "standard", sampleN: 0, assumption: true, basisArea: "building",
      label: "참고 추정치 — 공장·창고 실거래 표본 없음 · " + su.source + " 기준" };
  }
  /* 매각가 — 실거래 표본: 우리 대지면적 × 실거래 대지 평당 중앙값 · 표본 없음: 토지 추정가 + 연면적 × 표준 신축단가(참고 추정치) */
  function estimateSaleMan(D, useKey, gfaPyeong) {
    D = D || {};
    var py = Math.max(0, Number(gfaPyeong) || 0);
    var landPy = Math.max(0, Number(D.landAreaM2) || 0) / PY;
    var ub = saleUnitBasis(D, useKey);
    if (ub.source === "trades") {
      return { saleValueMan: Math.round(landPy * ub.unitManPy), unitManPy: ub.unitManPy, source: ub.source, basisArea: "land",
        sampleN: ub.sampleN, assumption: false, label: ub.label, landEstMan: 0, bldNewMan: 0, landAreaPyeong: Math.round(landPy * 10) / 10 };
    }
    var landEst = Number(D.landEstMan) || 0;
    if (!(landEst > 0) && Number(D.estTotalMan) > 0) landEst = Math.max(0, Number(D.estTotalMan) - (Number(D.bldEstMan) || 0));
    var bldNew = Math.round(py * ub.unitManPy);
    return { saleValueMan: Math.round(landEst + bldNew), unitManPy: ub.unitManPy, source: ub.source, basisArea: "building",
      sampleN: 0, assumption: true, label: ub.label, landEstMan: Math.round(landEst), bldNewMan: bldNew };
  }

  /* 참고 환원율 — SaleValueEstimator 상수(참고 환원율 4.5% · 운영비·공실 20%) 단일 출처 */
  function refCapRatePct() {
    var S = root.SaleValueEstimator;
    return (S && Number(S.REFERENCE_CAP_RATE_PCT) > 0) ? Number(S.REFERENCE_CAP_RATE_PCT) : 4.5;
  }
  function opexRatio() {
    var S = root.SaleValueEstimator;
    return (S && S.OPEX_RATIO != null) ? Number(S.OPEX_RATIO) : 0.2;
  }
  /* 공장/창고 임대료 — 공개 임대 실거래·호가 없음 → 실거래 기반 매각가 × 참고 환원율 4.5% ÷ (1−운영비 20%) ÷ 12 (참고 추정치) */
  function assumedMonthlyRentForGfa(D, useKey, gfaPyeong) {
    var py = Math.max(0, Number(gfaPyeong) || 0);
    if (!(py > 0)) return 0;
    var sale = estimateSaleMan(D, useKey, py);
    var noI = sale.saleValueMan * refCapRatePct() / 100;
    var annual = noI / Math.max(0.1, 1 - opexRatio());
    return Math.round(annual / 12);
  }
  function rentBasisText() {
    return "참고 추정치 — 공장·창고 임대 실거래·호가 표본 없음 · 실거래 기반 매각가 × 참고 환원율 " + refCapRatePct() + "% ÷ (1−운영비 " + Math.round(opexRatio() * 100) + "%) 역산";
  }

  function comma(n) { return String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  var IndustrialMode = {
    LAW_ZONE: LAW_ZONE, LAW_PARK: LAW_PARK, COND_TEXT: COND_TEXT, OFFICIAL_BUILD: OFFICIAL_BUILD,
    USE_DEFS: USE_DEFS, KEYS: KEYS, PY: PY,
    isIndustrialUse: isIndustrialUse, floorUseFor: floorUseFor, floorUseBadge: floorUseBadge, zoneClass: zoneClass, zoneAllowed: zoneAllowed,
    industrialKeysForZone: industrialKeysForZone,
    parkRuleFor: parkRuleFor, parkCount: parkCount, countFromRaw: countFromRaw,
    standardBuildUnit: standardBuildUnit, saleSamplesOf: saleSamplesOf, saleUnitBasis: saleUnitBasis,
    estimateSaleMan: estimateSaleMan, assumedMonthlyRentForGfa: assumedMonthlyRentForGfa, rentBasisText: rentBasisText
  };
  root.IndustrialMode = IndustrialMode;
  if (root.BibiShared) root.BibiShared.IndustrialMode = IndustrialMode;
  if (typeof module !== "undefined" && module.exports) module.exports = IndustrialMode;
})(typeof window !== "undefined" ? window : this);
