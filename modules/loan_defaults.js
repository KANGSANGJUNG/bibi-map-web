/* ═══════════════════════════════════════════════════════════════════════════
 * modules/loan_defaults.js — [2026.12.31.10] .56 → [2026.12.31.13] .59
 *
 * LoanDefaults — 신축(철거·신축) · 리모델링·용도변경 '기본 대출 정책 · 공사기간 이자 · 준공 후 대환' 단일 출처
 *
 *  · 상수(단일 출처)
 *      DEFAULT_LTV_PCT = 70   토지·매입 대출 · 건축·공사비 대출 공통 기본 대출비율(%)
 *      LAND_SPREAD_PP  = 1.0  토지·매입 담보대출 실무 가산금리(%p)
 *      CONST_SPREAD_PP = 1.5  건축·리모델링 공사비 대출 실무 가산금리(%p)
 *      FALLBACK_BASE_RATE = 4.9  금감원 주담대 평균 금리를 못 받았을 때의 기본 참고 금리
 *  · 기준 금리(baseRate) = 금감원 금융상품통합비교공시(금융상품한눈에) 주택담보대출 평균 금리
 *      (/api/mortgage_rates → summary.avg, map.js getRatesAvg). 실패·미수신이면 폴백 금리.
 *  · 대상자별 기본 정책 (2026.12.31.12 .58 9번 — 주인·매수인 공통 토지 70% + 건축 70%)
 *      주인(owner)  : 토지·매입 대출 70%, base + 1.0%p · 건축·공사비 대출 70%, base + 1.5%p
 *                     (등기부 업로드 시 담보 감정가 × 70% − 기존 근저당 원금(채권최고액 ÷ 1.2)로 자동 차감)
 *      매수인(buyer): 토지·매입 대출 70%, base + 1.0%p · 건축·공사비 대출 70%, base + 1.5%p
 *      리모델링     : (주인·매수인 공통) 공사비 대출 70%, base + 1.5%p
 *  · ══ [2026.12.31.13] .59 1번 — 공사기간 1개 입력 → 내부 단계 분리(단일 출처) ══
 *      입력은 `공사기간` 1개(개월). 내부에서 3단계로 나눈다:
 *        인허가 STAGE_SHARES.permit 20% · 철거·시공 STAGE_SHARES.build 70% · 사용승인 STAGE_SHARES.approval 10%
 *      (각 단계 최소 1개월, 합계는 입력 개월과 정확히 일치 — constructionStages)
 *      · 토지대출: 전체 기간(인허가 + 철거·시공 + 사용승인) 100% 적용
 *      · 건축대출: 인허가 제외 실제 시공기간(철거·시공)만 · 기성고 평균 BUILD_PROGRESS_AVG(50%) 적용
 *  · ══ [2026.12.31.13] .59 2번 — 준공 후 대환(refinance) ══
 *      준공 후 토지·건축대출(또는 리모델링 대출) 합계를 장기 주택담보대출로 갈아탄다.
 *      기본 금리 = 기준 금리(baseRate, 가산 없음) · 기본 대환 LTV = DEFAULT_LTV_PCT(70%)
 *      대환 한도 = MAX(0, 담보가치(신축 = 예상 매각가, 리모델링 = 리모델링 후 가치) × LTV%)
 *      대환금액 = MIN(대출 합계, 대환 한도) · 준공 후 월 대출이자 = 대환금액 × 금리 ÷ 12
 *      월 순수익 = 월 임대수익 − 준공 후 월 대출이자
 *  · 반올림 round2(x, 2) — 부동소수(6.380000000000001) 방지
 *  · 사용자 수동 수정 존중 — ins._touched[k] 가 있는 값은 apply 시 보존
 *  · 금리 도착 동기화 — 기본값으로 채운 입력(ins._loanBase)은 기준금리가 바뀌면
 *      손대지 않은 금리·비율만 다시 채운다(syncRebuild / syncRemodel)
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var DEFAULT_LTV_PCT = 70;
  var LAND_SPREAD_PP = 1.0;
  var CONST_SPREAD_PP = 1.5;
  var FALLBACK_BASE_RATE = 4.9;
  /* .59 1번 — 공사기간 단계 분리(비중) · 건축대출 기성고 평균 */
  var STAGE_SHARES = { permit: 0.20, build: 0.70, approval: 0.10 };
  var BUILD_PROGRESS_AVG = 0.5;

  /* 부동소수 오차(예: 4.88 + 1.5 = 6.380000000000001) 방지 — 소수 둘째 자리 반올림 */
  function round2(n) {
    var v = Number(n);
    if (!isFinite(v)) return 0;
    return Math.round((v + 1e-9) * 100) / 100;
  }
  function hasLiveBase(baseRate) {
    var b = Number(baseRate);
    return isFinite(b) && b > 0;
  }
  function effectiveBaseRate(baseRate) {
    return hasLiveBase(baseRate) ? round2(baseRate) : FALLBACK_BASE_RATE;
  }
  function landRate(baseRate) { return round2(effectiveBaseRate(baseRate) + LAND_SPREAD_PP); }
  function constRate(baseRate) { return round2(effectiveBaseRate(baseRate) + CONST_SPREAD_PP); }
  function normalizeTarget(target) { return String(target || "") === "owner" ? "owner" : "buyer"; }

  /* 대상자(target) · 기준 금리(baseRate) → 적용할 기본 대출 정책 */
  function policyFor(target, baseRate) {
    var t = normalizeTarget(target);
    var base = effectiveBaseRate(baseRate);
    var live = hasLiveBase(baseRate);
    var lr = round2(base + LAND_SPREAD_PP);
    var cr = round2(base + CONST_SPREAD_PP);
    return {
      target: t,
      baseRate: base,
      liveBase: live,
      ltvPct: DEFAULT_LTV_PCT,
      landSpreadPp: LAND_SPREAD_PP,
      constSpreadPp: CONST_SPREAD_PP,
      rebuild: {
        /* [2026.12.31.12] .58 9번 — 주인도 매수인과 동일하게 토지담보대출 기본 70% (기존 0% 폐기) */
        landLoanLtv: DEFAULT_LTV_PCT,
        landLoanRate: lr,
        bldLoanRatio: DEFAULT_LTV_PCT,
        bldLoanRate: cr,
        /* [2026.12.31.13] .59 2번 — 준공 후 대환 기본값(금감원 주담대 평균 금리 · LTV 70%) */
        refiRate: base,
        refiLtv: DEFAULT_LTV_PCT,
      },
      remodel: {
        loanRatio: DEFAULT_LTV_PCT,
        loanRate: cr,
        /* [2026.12.31.13] .59 2번(확장) — 리모델링도 준공 후 대환 동일 기본값 */
        refiRate: base,
        refiLtv: DEFAULT_LTV_PCT,
      },
    };
  }

  var REBUILD_KEYS = ["landLoanLtv", "landLoanRate", "bldLoanRatio", "bldLoanRate", "refiRate", "refiLtv"];
  var REMODEL_KEYS = ["loanRatio", "loanRate", "refiRate", "refiLtv"];

  /* ══ .59 1번 — 공사기간(개월) → 인허가 / 철거·시공 / 사용승인 단계 분리(단일 출처) ══
     각 단계 최소 1개월 · 합계는 입력 개월과 정확히 일치(반올림 잔여는 철거·시공에). */
  function constructionStages(totalMonths) {
    var t = Math.max(1, Math.round(Number(totalMonths) || 0));
    var permit = Math.round(t * STAGE_SHARES.permit);
    var approval = Math.round(t * STAGE_SHARES.approval);
    if (t >= 3) { permit = Math.max(1, permit); approval = Math.max(1, approval); }
    else { permit = (t >= 2) ? 1 : 0; approval = 0; }
    var build = Math.max(0, t - permit - approval);
    return { total: t, permit: permit, build: build, approval: approval, shares: STAGE_SHARES };
  }
  /* 철거·신축 건설기간 이자 — 토지대출 전체 기간 100% · 건축대출 실제 시공기간만 × 기성고 평균 50% */
  function rebuildInterest(opts) {
    opts = opts || {};
    var st = constructionStages(opts.months);
    var landLoan = Math.max(0, Number(opts.landLoanMan) || 0);
    var bldLoan = Math.max(0, Number(opts.bldLoanMan) || 0);
    var lr = Math.max(0, Number(opts.landRatePct) || 0);
    var br = Math.max(0, Number(opts.bldRatePct) || 0);
    var landRaw = landLoan * lr / 100 * st.total / 12;
    var bldRaw = bldLoan * br / 100 * st.build / 12 * BUILD_PROGRESS_AVG;
    /* [2027.01.01.8] .74 — 합계 이자 = 표시되는 토지 이자(반올림) + 건축 이자(반올림): 합계와 각 줄의 합이 1만원 어긋나지 않게 */
    var landIntM = Math.round(landRaw), bldIntM = Math.round(bldRaw);
    return {
      stages: st,
      landInterestMan: landIntM,
      bldInterestMan: bldIntM,
      interestMan: landIntM + bldIntM,
      buildProgressAvg: BUILD_PROGRESS_AVG,
    };
  }
  /* ══ .59 2번 — 준공 후 대환: 대출 합계 → 장기 주택담보대출(금리·LTV 수정 가능) ══
     · 대환 한도 = MAX(0, 담보가치 × LTV%) · 대환금액 = MIN(대출 합계, 한도)
     · 준공 후 월 대출이자 = 대환금액 × 연 금리 ÷ 12 (원금 상환 없는 이자 기준 — 월 순수익 계산용) */
  function refinance(opts) {
    opts = opts || {};
    var loanTotal = Math.max(0, Number(opts.loanMan) || 0);
    var collateral = Math.max(0, Number(opts.collateralMan) || 0);
    var rate = Math.max(0, Number(opts.ratePct) || 0);
    var ltv = Math.max(0, Math.min(100, Number(opts.ltvPct) || 0));
    var limit = Math.round(collateral * ltv / 100);
    var refiLoan = collateral > 0 ? Math.min(Math.round(loanTotal), limit) : Math.round(loanTotal);
    var monthlyInterest = Math.round(refiLoan * rate / 100 / 12);
    return {
      loanTotalMan: Math.round(loanTotal), collateralMan: Math.round(collateral),
      limitMan: limit, loanMan: refiLoan, capped: refiLoan < Math.round(loanTotal),
      excessMan: Math.max(0, Math.round(loanTotal) - refiLoan),
      ratePct: rate, ltvPct: ltv, monthlyInterestMan: monthlyInterest,
    };
  }

  function touchedOf(ins) {
    return (ins && ins._touched && typeof ins._touched === "object") ? ins._touched : {};
  }
  function applyPolicy(ins, keys, values, baseRate, opts) {
    ins = ins || {};
    var touched = (opts && opts.force) ? {} : touchedOf(ins);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!touched[k]) ins[k] = values[k];
    }
    ins._loanBase = effectiveBaseRate(baseRate);
    ins._loanLiveBase = hasLiveBase(baseRate);
    return ins;
  }
  /* 철거·신축 입력에 기본 정책 적용 — 사용자가 직접 고친 필드(_touched)는 보존 */
  function applyRebuild(ins, target, baseRate, opts) {
    var pol = policyFor(target, baseRate);
    return applyPolicy(ins, REBUILD_KEYS, pol.rebuild, baseRate, opts);
  }
  /* 리모델링·용도변경 입력에 기본 정책 적용 — 사용자가 직접 고친 필드는 보존 */
  function applyRemodel(ins, target, baseRate, opts) {
    var pol = policyFor(target, baseRate);
    return applyPolicy(ins, REMODEL_KEYS, pol.remodel, baseRate, opts);
  }
  /* 금감원 주담대 금리가 늦게 도착했을 때 — 기본값으로 채운 입력(_loanBase 있음)에서
     손대지 않은 금리·비율만 새 기준금리로 다시 채운다. 바뀌면 true */
  function syncRebuild(ins, target, baseRate) {
    if (!ins || ins._loanBase === undefined || ins._loanBase === null) return false;
    var pol = policyFor(target, baseRate);
    if (Number(ins._loanBase) === pol.baseRate) { ins._loanLiveBase = pol.liveBase; return false; }
    applyRebuild(ins, target, baseRate);
    return true;
  }
  function syncRemodel(ins, target, baseRate) {
    if (!ins || ins._loanBase === undefined || ins._loanBase === null) return false;
    var pol = policyFor(target, baseRate);
    if (Number(ins._loanBase) === pol.baseRate) { ins._loanLiveBase = pol.liveBase; return false; }
    applyRemodel(ins, target, baseRate);
    return true;
  }

  var LoanDefaults = {
    DEFAULT_LTV_PCT: DEFAULT_LTV_PCT,
    LAND_SPREAD_PP: LAND_SPREAD_PP,
    CONST_SPREAD_PP: CONST_SPREAD_PP,
    FALLBACK_BASE_RATE: FALLBACK_BASE_RATE,
    STAGE_SHARES: STAGE_SHARES,
    BUILD_PROGRESS_AVG: BUILD_PROGRESS_AVG,
    REBUILD_KEYS: REBUILD_KEYS,
    REMODEL_KEYS: REMODEL_KEYS,
    round2: round2,
    hasLiveBase: hasLiveBase,
    effectiveBaseRate: effectiveBaseRate,
    landRate: landRate,
    constRate: constRate,
    normalizeTarget: normalizeTarget,
    policyFor: policyFor,
    constructionStages: constructionStages,
    rebuildInterest: rebuildInterest,
    refinance: refinance,
    applyRebuild: applyRebuild,
    applyRemodel: applyRemodel,
    syncRebuild: syncRebuild,
    syncRemodel: syncRemodel,
  };

  root.LoanDefaults = LoanDefaults;
  if (root.BibiShared) root.BibiShared.LoanDefaults = LoanDefaults;
  if (typeof module !== "undefined" && module.exports) module.exports = LoanDefaults;
})(typeof window !== "undefined" ? window : this);
