/* ═══════════════════════════════════════════════════════════════════════════
 * modules/sale_value_estimator.js — [2026.12.31.6] .52 15번
 *
 * SaleValueEstimator — 사업성 분석 `예상 매각가 / 총분양가` 엔진을 매물분석 메인 추정가와 통일
 *
 *  · 임대형(상가 · 상가주택 · 다가구)
 *      ① 원가법 = 매물분석 메인 추정가 엔진의 "신축(경과연수 0년)" 동일 기준
 *         = 토지 추정가 + 신축 건물 가치(연면적 × 용도별 신축단가 — 상가 635만원/평 · 주택 687.6만원/평)
 *      ② 수익환원법 = NOI(연 월세 × 80%) ÷ 시장 환원율(capRateFor 단일 출처)
 *      ③ [2026.12.31.14] .60 8번 — ①②를 교차검증(crossCheck 가중평균)해 실제 예상 매각가에 반영
 *         [2026.12.31.16] .62 — 가중치를 원가법 70% : 수익환원법 30%(INCOME_WEIGHT 0.3)로 조정
 *         (원가법 단독이던 것을 보정 — 월세 3배 버는 상가가 다가구보다 낮게 평가되던 역전 해소)
 *      → 임의 ×0.75 할인·구축 실거래 단순 비례식 삭제
 *
 *  · 분양형(다세대 · 오피스텔)
 *      주변 최근 10년 이내 동종 실거래 평당가(중앙값) × 공급면적 × 세대수
 *      → 임의 할인 없음. 표본·평당가·적용 방식을 ? 툴팁에 1줄씩 표시
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var PY = 3.305785;
  /* ══ [2026.12.31.13] .59 3번 — 지하1층 상가·근생 가치 계수(지상 상가 신축단가 대비) ══
     지하 상가는 임대료 계수(0.35)와 같은 수준으로 건물 가치에 반영한다(0원 누락 방지). */
  var BASEMENT_VALUE_COEF = 0.35;
  /* ══ [2026.12.31.14] .60 8번 — 임대형 예상 매각가 = 원가법 · 수익환원법 교차검증 단일 출처 ══
     · OPEX_RATIO            : NOI 산정 시 운영비·공실 차감률(20%)
     · REFERENCE_CAP_RATE_PCT: 환원율을 못 구했을 때의 참고 환원율(4.5%)
     · MAX_CAP_RATE_PCT      : 환원율 상한 안전 범위(15%) — 넘으면 참고 환원율로 대체
     · INCOME_WEIGHT         : 교차검증에서 수익환원법에 주는 가중치(0.3 = 원가법 70% + 수익환원법 30%) */
  var OPEX_RATIO = 0.2;
  var REFERENCE_CAP_RATE_PCT = 4.5;
  var MAX_CAP_RATE_PCT = 15;
  var INCOME_WEIGHT = 0.3;
  function comma(n) {
    return String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function median(arr) {
    if (!arr || !arr.length) return 0;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }
  function yearOf(item) {
    if (!item) return 0;
    var s = String(item.ym || item.dealYm || item.dateText || item.dealDate || "");
    var m = /(\d{4})/.exec(s);
    if (m) return Number(m[1]);
    var d = new Date();
    return d.getFullYear(); /* 연도 표기가 없으면 최근 거래로 간주 */
  }

  function SaleValueEstimator(D) {
    this.D = D || {};
  }
  SaleValueEstimator.prototype.isSaleType = function (useKey, name) {
    var k = String(useKey || "");
    var n = String(name || "");
    return k === "dadase" || k === "officetel" || /다세대|오피스텔/.test(n);
  };
  /* [2027.01.01.17] .83 2번 — 공장/창고(단독 모드) 판정 — IndustrialMode 단일 출처 */
  SaleValueEstimator.prototype.isIndustrial = function (useKey, name) {
    var k = String(useKey || "");
    return k === "factory" || k === "warehouse";
  };
  /* ══ [2027.01.01.13] .79 3번 — 분양 평당가 표본 단일 출처 ═══════════════════════════════════════
     · 기존: 매물분석 비교사례(D.exact·D.similar)의 unitManPy 를 그대로 썼다.
       나대지(용이동 662-8)에서는 그 비교사례가 **토지 실거래**여서 토지 평당가(중앙값 641만원/평)가
       신축 다세대 분양 평당가로 둔갑했다(단위·도메인 버그). 상가 건물이 있는 필지도 상업·업무 건물 평당가가 섞였다.
     · 지금: 백엔드가 계산한 **연립·다세대 전용면적 실거래 표본(D.rsrc.saleSamples)** 만 쓴다.
       표본 목록이 없는 응답(구 캐시·외부 실패)은 같은 백엔드 요약 중앙값(D.rsrc.saleUnitManPy)을 단일 표본으로 쓴다.
       D.exact·D.similar(추정시세 비교사례)는 분양 평당가 근거로 절대 쓰지 않는다. */
  function recentUnitSamplesOf(D) {
    D = D || {};
    var rsrc = D.rsrc || {};
    var out = [];
    (Array.isArray(rsrc.saleSamples) ? rsrc.saleSamples : []).forEach(function (t) {
      var u = Number(t && (t.unitManPy != null ? t.unitManPy : 0));
      if (u > 0) out.push(u);
    });
    if (out.length) return out;
    var med = Number(rsrc.saleUnitManPy) || 0;
    if (med > 0) return [med];
    return [];
  }
  /* 표본 통계 — 건수 · 연식 범위(YYYY~YYYY년식) · 중앙값(만원/평). 화면 근거 줄·툴팁 공용 */
  function saleSampleStatsOf(D, samples) {
    D = D || {};
    var rsrc = D.rsrc || {};
    var list = Array.isArray(rsrc.saleSamples) ? rsrc.saleSamples : [];
    var units = (samples && samples.length) ? samples : recentUnitSamplesOf(D);
    var ys = [];
    list.forEach(function (t) { var y = Number(t && t.buildYear); if (y >= 1900 && y <= 2100) ys.push(y); });
    /* 연식 범위는 표본 전체의 건축연도를 확인했을 때만 표시한다(일부 확인값을 전체 범위로 오해하지 않게) */
    var allYears = list.length > 0 && ys.length === list.length;
    var yMin = allYears ? (Number(rsrc.saleYearMin || rsrc.sale_year_min) || Math.min.apply(null, ys)) : 0;
    var yMax = allYears ? (Number(rsrc.saleYearMax || rsrc.sale_year_max) || Math.max.apply(null, ys)) : 0;
    var n = list.length || Number(rsrc.saleSampleN || rsrc.sale_sample_n) || units.length;
    return {
      n: n, medianUnitManPy: units.length ? Math.round(median(units) * 10) / 10 : 0,
      minUnitManPy: units.length ? Math.round(Math.min.apply(null, units) * 10) / 10 : 0,
      maxUnitManPy: units.length ? Math.round(Math.max.apply(null, units) * 10) / 10 : 0,
      yearMin: yMin || null, yearMax: yMax || null, yearRangeText: (yMin && yMax) ? (yMin + "~" + yMax + "년식") : "",
    };
  }
  SaleValueEstimator.prototype.recentUnitSamples = function () {
    return recentUnitSamplesOf(this.D);
  };
  SaleValueEstimator.sampleStatsOf = saleSampleStatsOf;
  /* ══ [2026.12.31.14] .60 8번 — 시장 환원율(수익환원법 분모) 단일 출처 ══
     ① 기존 코드의 주변 임대수익률(D.rentYield.yieldPct) 이 0~15% 범위면 그대로 사용
     ② 그 값이 없거나 범위 밖이면 — 주변 실거래 매매 평당가(최근 10년 동종 실거래 중앙값, 없으면 메인 엔진 시세)
        와 주변 월세 평당가에서 역산: 세전 수익률 = 월세×12 ÷ 매매 평당가, 여기에 운영비·공실(20%) 차감
     ③ 둘 다 없으면 참고 환원율(4.5%) — 임의 변경은 이 파일의 상수 한 곳만 고친다 */
  SaleValueEstimator.capRateFor = function (D) {
    D = D || {};
    var ry = D.rentYield || {};
    var capRate = Number(ry.yieldPct);
    var from = "주변 임대수익률(" + (ry.basis || ry.market || "임대 표본") + ")";
    var src = "rent_yield";
    if (!(capRate > 0) || capRate > MAX_CAP_RATE_PCT) {
      var rentPy = Number(ry.unitRentManPy) || 0;
      var samples = recentUnitSamplesOf(D);
      var salePy = samples.length ? (Math.round(median(samples) * 10) / 10) : (Number(D.rsrc && D.rsrc.saleUnitManPy) || 0);
      var derived = (rentPy > 0 && salePy > 0) ? ((rentPy * 12 / salePy * 100) * (1 - OPEX_RATIO)) : 0;
      if (derived > 0 && derived <= MAX_CAP_RATE_PCT) {
        capRate = Math.round(derived * 100) / 100;
        from = "주변 실거래 매매 평당 " + comma(salePy) + "만원 ↔ 월세 " + comma(rentPy) + "만원/평 역산(운영비·공실 " + Math.round(OPEX_RATIO * 100) + "% 차감)";
        src = "market_derived";
      }
    }
    if (!(capRate > 0) || capRate > MAX_CAP_RATE_PCT) {
      capRate = REFERENCE_CAP_RATE_PCT;
      from = "참고 환원율 " + REFERENCE_CAP_RATE_PCT + "% (임대 표본 부족)";
      src = "reference";
    }
    return { capRatePct: Math.round(capRate * 100) / 100, from: from, source: src };
  };
  /* 수익환원법: NOI(만원) ÷ 환원율(%) */
  SaleValueEstimator.incomeValue = function (noiMan, capRatePct) {
    var noi = Number(noiMan) || 0, r = Number(capRatePct) || 0;
    if (!(noi > 0) || !(r > 0)) return 0;
    return Math.round(noi / (r / 100));
  };
  /* 교차검증: 원가법 value 와 수익환원법 value 를 가중평균(INCOME_WEIGHT)한다.
     · 둘 다 있으면 = 원가법 × (1−w) + 수익환원법 × w
     · 한쪽만 있으면 그 값 · 둘 다 없으면 0 */
  SaleValueEstimator.crossCheck = function (costMan, incomeMan, weight) {
    var c = Math.max(0, Math.round(Number(costMan) || 0));
    var i = Math.max(0, Math.round(Number(incomeMan) || 0));
    var w = (weight == null) ? INCOME_WEIGHT : Math.max(0, Math.min(1, Number(weight)));
    var val, applied = false;
    if (c > 0 && i > 0) { val = Math.round(c * (1 - w) + i * w); applied = true; }
    else if (c > 0) val = c;
    else if (i > 0) val = i;
    else val = 0;
    return { valueMan: val, costMan: c, incomeMan: i, incomeApplied: applied, incomeWeight: w };
  };
  /* 가중치 문구 — 하드코딩(50:50 · ÷2) 금지: 실제 INCOME_WEIGHT 에서 동적으로 만든다.
     예) 0.3 → "원가법 70% + 수익환원법 30%" */
  SaleValueEstimator.crossCheckWeightText = function (weight) {
    var w = (weight == null) ? INCOME_WEIGHT : Math.max(0, Math.min(1, Number(weight)));
    var inc = Math.round(w * 100), cost = 100 - inc;
    return "원가법 " + cost + "% + 수익환원법 " + inc + "%";
  };
  SaleValueEstimator.prototype._officialUnit = function (use) {
    var D = this.D;
    var comm = Number(D.costUnitOfficialPy) > 0 ? Number(D.costUnitOfficialPy) : 635;
    if (use === "주택" || use === "오피스텔") return 687.6;
    return comm;
  };
  /* 신축(경과연수 0년) 건물 가치(만원) — 적산법 원가법의 replacement_new 와 같은 기준
     [2026.12.31.11] .57 — 주차 전용 층(필로티·주차장)은 분양·임대 가능한 건물 면적이 아니므로 건물 가치에서 제외한다.
     → 전체 필로티(1층 주차) 대신 부분 필로티(앞쪽 1층 상가)가 되면 살아난 1층 상가 면적만큼 예상 매각가·개발이익·ROE 가 증가. */
  SaleValueEstimator.prototype.newBuildingValue = function (spec) {
    spec = spec || {};
    var D = this.D;
    var total = 0;
    var uses = Array.isArray(spec.floorUses) ? spec.floorUses : null;
    var areas = Array.isArray(spec.floorAreasM2) ? spec.floorAreasM2 : null;
    if (uses && areas && uses.length === areas.length && areas.length) {
      var counted = 0;
      for (var i = 0; i < uses.length; i++) {
        var u = String(uses[i] || "");
        if (u === "필로티" || u === "주차장") continue; /* 주차 전용 층 — 건물 가치 제외 */
        var a = Number(areas[i]) || 0;
        if (!(a > 0)) continue;
        total += (a / PY) * this._officialUnit(u);
        counted += a;
      }
      /* [2026.12.31.13] .59 3번 — 지하1층 상가·근생 면적을 건물 가치에 적정 반영(기존 0원 누락) */
      var bArea = Math.max(0, Number(spec.basementAreaM2) || 0);
      var bCoef = spec.basementCoef != null ? Number(spec.basementCoef) : BASEMENT_VALUE_COEF;
      if (bArea > 0 && bCoef > 0) total += (bArea / PY) * this._officialUnit("상가") * bCoef;
      if (total > 0 && counted > 0) return Math.round(total);
    }
    var gfaPyeong = Number(spec.gfaPyeong) || (Number(spec.gfaM2) || 0) / PY;
    var hasRes = uses && uses.indexOf("주택") >= 0 && uses.indexOf("상가") < 0;
    return Math.round(gfaPyeong * this._officialUnit(hasRes ? "주택" : "상가"));
  };
  SaleValueEstimator.prototype._landEstimate = function () {
    var D = this.D;
    var land = Number(D.landEstMan) || 0;
    if (land > 0) return land;
    var est = Number(D.estTotalMan) || 0;
    var bld = Number(D.bldEstMan) || 0;
    if (est > 0) return Math.max(0, est - bld);
    return 0;
  };

  /* spec = {
       useKey, name, floors, gfaM2, gfaPyeong, floorUses, floorAreasM2,
       monthlyRentMan, depositMan, households
     } */
  SaleValueEstimator.prototype.estimate = function (spec) {
    spec = spec || {};
    var D = this.D;
    var isSaleType = this.isSaleType(spec.useKey, spec.name);
    var gfaPyeong = Number(spec.gfaPyeong) || (Number(spec.gfaM2) || 0) / PY;
    var out = {
      saleValueMan: 0, method: "none", methodLabel: "표본 부족", lines: [],
      landEstMan: 0, bldNewMan: 0, incomeValueMan: 0, noiMan: 0, capRatePct: 0,
      unitManPy: 0, sampleN: 0, isSaleType: isSaleType,
      perHouseholdSaleMan: 0, supplyPyeong: 0, households: 0,
    };

    /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 매각가 (IndustrialMode 단일 출처) ══
       · 공장·창고 실거래(핀테이트 INDUSTRIAL · 콘마켓 indu) 표본이 있으면 그 중앙값 × 연면적
       · 표본이 없으면 한국부동산원 「2025년도 건물신축단가표」 공장 348.2만원/평 · 창고 284.6만원/평 기준 '참고 추정치'
       · 직방 상가 매매·임대 호가와 상업·업무 실거래(D.rsrc)는 쓰지 않는다 */
    if (this.isIndustrial(spec.useKey, spec.name)) {
      var IM = root.IndustrialMode || null;
      var indEst = IM ? IM.estimateSaleMan(D, spec.useKey, gfaPyeong) : null;
      if (indEst) {
        var saleInd = Math.round(Number(indEst.saleValueMan) || 0);
        out.saleValueMan = saleInd;
        out.method = indEst.source === "trades" ? "industrial_trades" : "industrial_standard";
        out.methodLabel = indEst.source === "trades" ? ("공장·창고 실거래 " + indEst.sampleN + "건 대지 평당 중앙값") : "참고 추정치(공장·창고 표준 단가)";
        out.unitManPy = indEst.unitManPy;
        out.sampleN = indEst.sampleN || 0;
        out.industrial = true;
        out.assumption = !!indEst.assumption;
        out.industrialSource = indEst.source;
        out.costValueMan = Math.round((Number(indEst.landEstMan) || 0) + (Number(indEst.bldNewMan) || 0));
        out.landEstMan = Number(indEst.landEstMan) || 0; out.bldNewMan = Number(indEst.bldNewMan) || 0;
        out.crossChecked = false; out.incomeWeightPct = 0;
        out.lines = [
          "적용 방식: 공장/창고 단독 — 공장·창고 실거래(핀테이트 INDUSTRIAL · 콘마켓 indu) 표본만 사용(상가·주거·상업·업무 실거래 섞지 않음)",
          indEst.source === "trades"
            ? ("매각가: 대지면적 " + comma(indEst.landAreaPyeong) + "평 × " + comma(indEst.unitManPy) + "만원/평 = " + comma(saleInd) + "만원 — " + indEst.label)
            : ("매각가(참고 추정치): 토지 추정가 " + comma(indEst.landEstMan) + "만원 + 연면적 " + comma(Math.round(gfaPyeong * 10) / 10) + "평 × 표준 신축단가 " + comma(indEst.unitManPy) + "만원/평 = " + comma(saleInd) + "만원 — " + indEst.label),
          "직방 상가 임대 호가(보증금·월세·권리금)는 공장·창고에 적용하지 않습니다."
        ];
        return out;
      }
    }
    if (isSaleType) {
      /* ── 분양형(다세대·오피스텔): 주변 최근 10년 이내 동종 실거래 × 공급면적 × 세대수 ── */
      var samples = this.recentUnitSamples();
      var stats = saleSampleStatsOf(D, samples);
      var unitPy = samples.length ? Math.round(median(samples) * 10) / 10 : 0;
      var sampleN = stats.n || samples.length;
      var unitFrom = "연립·다세대 전용면적 실거래";
      if (!(unitPy > 0)) {
        unitPy = Number(D.rsrc && D.rsrc.saleUnitManPy) || 0;
        var mN = /(\d+)\s*건/.exec(String((D.rsrc && D.rsrc.saleBasis) || ""));
        sampleN = mN ? Number(mN[1]) : sampleN;
        unitFrom = "메인 추정 엔진 주변 동종 실거래 중앙값";
      }
      var hh = spec.households || null;
      var hhTotal = hh && Number(hh.total) > 0 ? Number(hh.total) : 0;
      var supplyPyEach = hh && Number(hh.supplyM2) > 0 ? Number(hh.supplyM2) / PY : 0;
      var supplyPyeong = 0, perHH = 0, sale = 0;
      if (hhTotal > 0 && supplyPyEach > 0) {
        supplyPyeong = supplyPyEach * hhTotal;
        perHH = Math.round(unitPy * supplyPyEach);
        sale = perHH * hhTotal;
      } else if (unitPy > 0 && gfaPyeong > 0) {
        supplyPyeong = gfaPyeong;
        sale = Math.round(unitPy * gfaPyeong);
      }
      out.saleValueMan = Math.round(sale);
      out.method = sale > 0 ? "sale_trades" : "none";
      out.methodLabel = sale > 0 ? "주변 신축급 동종 실거래(분양)" : "표본 부족";
      out.unitManPy = unitPy;
      out.sampleN = sampleN;
      out.sampleStats = stats;
      out.supplyPyeong = Math.round(supplyPyeong * 10) / 10;
      out.perHouseholdSaleMan = perHH;
      out.households = hhTotal;
      var linesS = [];
      linesS.push("적용 방식: 분양형 — 주변 연립·다세대 전용면적 실거래 평당가 × 공급면적" + (hhTotal > 0 ? " × 세대수" : ""));
      linesS.push("평당 분양가: " + (unitPy > 0 ? comma(unitPy) + "만원/평" : "-") + " · 표본 " + sampleN + "건"
        + (stats.yearRangeText ? " · 연식 " + stats.yearRangeText : "")
        + " · 중앙값 " + comma(unitPy) + "만원/평 (" + unitFrom + ")" + (stats.minUnitManPy && stats.maxUnitManPy ? " · 범위 " + comma(stats.minUnitManPy) + "~" + comma(stats.maxUnitManPy) + "만원/평" : ""));
      if (hhTotal > 0) linesS.push("세대수: " + hhTotal + "세대 · 세대당 공급 " + (Math.round(supplyPyEach * 10) / 10) + "평 × " + comma(unitPy) + "만원 = 세대당 " + (perHH > 0 ? (Math.round(perHH / 100) / 100).toFixed(2) + "억" : "-") + " → 총 " + (sale > 0 ? comma(Math.round(sale * 100) / 100) + "만원" : "-"));
      else linesS.push("공급면적 합계 " + comma(Math.round(supplyPyeong)) + "평 × " + comma(unitPy) + "만원/평 = " + comma(sale) + "만원");
      linesS.push("임의 할인(×0.75) 없음 — 실거래 중앙값 그대로 적용");
      out.lines = linesS;
      return out;
    }

    /* ── 임대형(상가·상가주택·다가구): 원가법 + 수익환원법 교차검증 ── */
    var landEst = this._landEstimate();
    var bldNew = this.newBuildingValue({
      gfaM2: spec.gfaM2, gfaPyeong: gfaPyeong, floorUses: spec.floorUses, floorAreasM2: spec.floorAreasM2,
      basementAreaM2: spec.basementAreaM2, basementCoef: spec.basementCoef,
    });
    var bAreaOut = Math.max(0, Number(spec.basementAreaM2) || 0);
    var bCoefOut = spec.basementCoef != null ? Number(spec.basementCoef) : BASEMENT_VALUE_COEF;
    var basementValue = (bAreaOut > 0 && bCoefOut > 0) ? Math.round((bAreaOut / PY) * this._officialUnit("상가") * bCoefOut) : 0;
    var costValue = Math.round(landEst + bldNew); /* 원가법(신축 원가) */
    var monthly = Number(spec.monthlyRentMan) || 0;
    var annualRent = Math.round(monthly * 12);
    var noi = Math.round(annualRent * (1 - OPEX_RATIO)); /* 운영비·공실 20% 차감한 순영업소득 */
    var capInfo = SaleValueEstimator.capRateFor(D);
    var capRate = capInfo.capRatePct;
    var incomeValue = SaleValueEstimator.incomeValue(noi, capRate);
    var cross = SaleValueEstimator.crossCheck(costValue, incomeValue);
    var saleL = cross.valueMan;
    out.saleValueMan = saleL;
    out.costValueMan = costValue;
    out.crossChecked = cross.incomeApplied;
    out.incomeWeightPct = Math.round(cross.incomeWeight * 100);
    out.method = saleL > 0 ? (cross.incomeApplied ? "cross_check" : (costValue > 0 ? "new_build" : "income")) : "none";
    out.methodLabel = cross.incomeApplied ? "원가법 · 수익환원법 교차검증" : (costValue > 0 ? "신축(경과연수 0년) 기준" : (incomeValue > 0 ? "수익환원 기준" : "표본 부족"));
    out.landEstMan = landEst;
    out.bldNewMan = bldNew;
    out.basementAreaM2 = bAreaOut;
    out.basementValueMan = basementValue;
    out.noiMan = noi;
    out.capRatePct = capRate;
    out.capRateFrom = capInfo.from;
    out.capRateSource = capInfo.source;
    out.incomeValueMan = incomeValue;
    var linesL = [];
    if (cross.incomeApplied) {
      var _wInc = Math.round(cross.incomeWeight * 100), _wCost = 100 - _wInc;
      linesL.push("적용 방식: 임대형 — 원가법(토지 추정가 + 신축 건물 가치)과 수익환원법(NOI ÷ 시장 환원율)을 교차검증해 " + SaleValueEstimator.crossCheckWeightText(cross.incomeWeight) + " 가중평균");
      linesL.push("원가법: 토지 추정가 " + comma(landEst) + "만원 + 신축 건물 가치 " + comma(bldNew) + "만원 = " + comma(costValue) + "만원");
      if (basementValue > 0) linesL.push("지하1층 상가·근생 " + comma(Math.round(bAreaOut)) + "㎡(" + comma(Math.round(bAreaOut / PY * 10) / 10) + "평) × " + comma(this._officialUnit("상가")) + "만원/평 × 지하 가치 계수 " + bCoefOut + " = +" + comma(basementValue) + "만원 포함");
      linesL.push("수익환원법: NOI " + comma(noi) + "만원(연 월세 " + comma(annualRent) + "만원 × " + Math.round((1 - OPEX_RATIO) * 100) + "%) ÷ 환원율 " + capRate + "% = " + comma(incomeValue) + "만원 (" + capInfo.from + ")");
      linesL.push("예상 매각가 = 원가법 " + comma(costValue) + "만원 × " + _wCost + "% + 수익환원법 " + comma(incomeValue) + "만원 × " + _wInc + "% = " + comma(saleL) + "만원");
      linesL.push("임의 할인(×0.75) 없음 — 구축 실거래 단순 비례식 삭제");
    } else {
      linesL.push("적용 방식: 매물분석 추정가 엔진 신축(경과연수 0년) 기준 — 토지 추정가 + 신축 건물 가치");
      linesL.push("토지 추정가 " + comma(landEst) + "만원 + 신축 건물 가치 " + comma(bldNew) + "만원 = " + comma(costValue) + "만원");
      if (basementValue > 0) linesL.push("지하1층 상가·근생 " + comma(Math.round(bAreaOut)) + "㎡(" + comma(Math.round(bAreaOut / PY * 10) / 10) + "평) × " + comma(this._officialUnit("상가")) + "만원/평 × 지하 가치 계수 " + bCoefOut + " = +" + comma(basementValue) + "만원 포함");
      if (noi > 0) linesL.push("수익환원법 교차검증 불가 — 환원율 없음 (NOI " + comma(noi) + "만원)");
      else linesL.push("수익환원법 교차검증: 임대 표본 없음 (월세 0원)");
      linesL.push("임의 할인(×0.75) 없음 — 구축 실거래 단순 비례식 삭제");
    }
    out.lines = linesL;
    return out;
  };

  SaleValueEstimator.saleSampleStatsOf = saleSampleStatsOf;
  SaleValueEstimator.BASEMENT_VALUE_COEF = BASEMENT_VALUE_COEF;
  SaleValueEstimator.OPEX_RATIO = OPEX_RATIO;
  SaleValueEstimator.REFERENCE_CAP_RATE_PCT = REFERENCE_CAP_RATE_PCT;
  SaleValueEstimator.MAX_CAP_RATE_PCT = MAX_CAP_RATE_PCT;
  SaleValueEstimator.INCOME_WEIGHT = INCOME_WEIGHT;
  root.SaleValueEstimator = SaleValueEstimator;
  if (root.BibiShared) root.BibiShared.SaleValueEstimator = SaleValueEstimator;
  if (typeof module !== "undefined" && module.exports) module.exports = SaleValueEstimator;
})(typeof window !== "undefined" ? window : this);
