/* ═══════════════════════════════════════════════════════════════════════════
 * modules/loan_defaults.js — [2026.12.31.10] .56
 *
 * LoanDefaults — 신축(철거·신축) · 리모델링·용도변경 '기본 대출 정책' 단일 출처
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
      },
      remodel: {
        loanRatio: DEFAULT_LTV_PCT,
        loanRate: cr,
      },
    };
  }

  var REBUILD_KEYS = ["landLoanLtv", "landLoanRate", "bldLoanRatio", "bldLoanRate"];
  var REMODEL_KEYS = ["loanRatio", "loanRate"];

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
    REBUILD_KEYS: REBUILD_KEYS,
    REMODEL_KEYS: REMODEL_KEYS,
    round2: round2,
    hasLiveBase: hasLiveBase,
    effectiveBaseRate: effectiveBaseRate,
    landRate: landRate,
    constRate: constRate,
    normalizeTarget: normalizeTarget,
    policyFor: policyFor,
    applyRebuild: applyRebuild,
    applyRemodel: applyRemodel,
    syncRebuild: syncRebuild,
    syncRemodel: syncRemodel,
  };

  root.LoanDefaults = LoanDefaults;
  if (root.BibiShared) root.BibiShared.LoanDefaults = LoanDefaults;
  if (typeof module !== "undefined" && module.exports) module.exports = LoanDefaults;
})(typeof window !== "undefined" ? window : this);
