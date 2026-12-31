/* ═══════════════════════════════════════════════════════════════════════════
 * modules/registry_loan_eval.js — [2026.12.31.12] .58 (1번)
 *
 * RegistryLoanEval — 등기부 OCR 요약(regCompact / S.regSummary)을 그대로 읽어
 *   주인(기존 소유자)의 기존 대출 원금(추정) · 추가 대출 가능 한도 · 권리 경고를 계산하는 단일 출처.
 *
 *  · 입력: 등기부 요약 { owner, owners, mortgages[], cautions[], other_rights[], max_claim_total, parsed, ... }
 *      - mortgages[] : { rank, creditor, max_claim(원), date, joint, cancelled }
 *      - cautions[]  : { type(압류·가압류·가처분·경매…), rank, date, cancelled }
 *  · 규칙
 *      1) 기존 대출 원금(추정) = 을구 유효(말소 안 된) 근저당권 채권최고액 합계 ÷ 1.2 (round)
 *         — 일반 1금융권은 채권최고액을 대출 원금의 약 120% 로 설정한다.
 *      2) 담보 한도 = 담보 감정가 × LTV(기본 70%)
 *      3) 추가 대출 가능 한도 = MAX(0, 담보 감정가 × 70% − 기존 대출 원금)
 *      4) 갑구·을구에 압류 · 가압류 · 가처분 · 경매개시결정이 말소 없이 살아 있으면
 *         hasPriorityBlock = true, blockBadgeText = "선순위 권리 말소 전 추가 대출 불가"
 *      5) 철거·신축(기존 건물 있음)에 근저당권이 있으면 rebuildNote 1줄 안내
 *  · 금액 단위는 모두 만원(계산부 규약). 등기부 채권최고액(원)만 ÷ 10000 해서 만원으로 바꾼다.
 *  · 등기부가 없으면 null 을 돌려준다 → 호출부(deck_ui)는 기존 기본 대출 로직을 그대로 쓴다(회귀 0).
 *  · 브라우저 전역(window.RegistryLoanEval)과 단위 테스트(quickjs)에서 같은 파일을 그대로 쓴다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var MAX_CLAIM_TO_PRINCIPAL = 1.2; /* 1금융권 근저당 채권최고액 = 원금 × 120% */
  var DEFAULT_LTV_PCT = 70;
  var BLOCK_TYPES = ["압류", "가압류", "가처분", "경매개시결정"];
  var BLOCK_BADGE_TEXT = "선순위 권리 말소 전 추가 대출 불가";
  var REBUILD_NOTE = "철거·신축 시 기존 건물 근저당권은 말소·대환이 필요합니다.";

  function toNum(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function liveList(arr) { return (Array.isArray(arr) ? arr : []).filter(function (x) { return x && !x.cancelled; }); }

  /* '경매' · '경매개시결정' · '임의경매' 등 → 경매개시결정 / '가압류'·'압류'·'가처분' 정규화 */
  function normCautionType(t) {
    var s = String(t || "").replace(/\s+/g, "");
    if (!s) return "";
    if (/경매/.test(s)) return "경매개시결정";
    if (/가압류/.test(s)) return "가압류";
    if (/가처분/.test(s)) return "가처분";
    if (/압류/.test(s)) return "압류";
    return s;
  }

  function evaluate(reg, opts) {
    opts = opts || {};
    if (!reg || typeof reg !== "object") return null;
    var mortgages = liveList(reg.mortgages);
    var cautions = liveList(reg.cautions);
    var others = liveList(reg.other_rights);
    var owner = reg.owner || {};
    var ownerName = String(owner.name || (Array.isArray(reg.owners) && reg.owners.length ? (reg.owners[reg.owners.length - 1] || {}).name : "") || "");
    var hasInfo = !!(reg.parsed || ownerName || mortgages.length || cautions.length || others.length || toNum(reg.max_claim_total) > 0);
    if (!hasInfo) return null;

    /* ① 을구 유효 근저당권 채권최고액 합계(원) → 기존 대출 원금(추정, 만원) = 합계 ÷ 1.2 */
    var claimWon = 0;
    var mortgageRows = [];
    mortgages.forEach(function (m) {
      var amt = Math.max(0, toNum(m.max_claim));
      claimWon += amt;
      mortgageRows.push({
        rank: String(m.rank || ""), creditor: String(m.creditor || ""),
        maxClaimWon: amt, maxClaimMan: Math.round(amt / 10000), date: String(m.date || ""), joint: !!m.joint,
      });
    });
    if (!claimWon && toNum(reg.max_claim_total) > 0) claimWon = Math.max(0, toNum(reg.max_claim_total));
    var claimTotalMan = Math.round(claimWon / 10000);
    var existingLoanMan = claimWon > 0 ? Math.round(claimWon / MAX_CLAIM_TO_PRINCIPAL / 10000) : 0;

    /* ② 압류 · 가압류 · 가처분 · 경매개시결정 — 말소 안 된 것만 (cautions + other_rights 둘 다 훑는다) */
    var blockedRights = [], seenBlock = {};
    cautions.concat(others).forEach(function (c) {
      var nm = normCautionType(c && c.type);
      if (BLOCK_TYPES.indexOf(nm) < 0) return;
      var key = nm + "|" + String((c && c.rank) || "") + "|" + String((c && c.date) || "");
      if (seenBlock[key]) return;
      seenBlock[key] = 1;
      blockedRights.push({ type: nm, rank: String((c && c.rank) || ""), date: String((c && c.date) || ""), detail: String((c && c.detail) || "").slice(0, 120) });
    });
    var hasPriorityBlock = blockedRights.length > 0;

    /* ③ 담보 감정가 × LTV − 기존 대출 원금 = 추가 대출 가능 한도 (압류 등 선순위 권리가 살아 있으면 0) */
    var collateralMan = Math.max(0, toNum(opts.collateralMan));
    var ltvPct = toNum(opts.ltvPct) > 0 ? toNum(opts.ltvPct) : DEFAULT_LTV_PCT;
    var limitTotalMan = Math.round(collateralMan * ltvPct / 100);
    var rawLimitMan = Math.max(0, limitTotalMan - existingLoanMan);
    var additionalLimitMan = hasPriorityBlock ? 0 : rawLimitMan;

    var hasExistingBuilding = !!opts.hasExistingBuilding;
    var rebuildNote = (hasExistingBuilding && mortgages.length > 0) ? REBUILD_NOTE : "";

    return {
      hasRegistry: true,
      parsed: !!reg.parsed,
      ownerName: ownerName,
      viewedAt: String(reg.viewed_at || ""),
      claimRatio: MAX_CLAIM_TO_PRINCIPAL,
      claimTotalMan: claimTotalMan,
      mortgageCount: mortgages.length,
      mortgages: mortgageRows,
      existingLoanMan: existingLoanMan,
      collateralMan: collateralMan,
      ltvPct: ltvPct,
      limitTotalMan: limitTotalMan,
      rawLimitMan: rawLimitMan,
      additionalLimitMan: additionalLimitMan,
      blockedRights: blockedRights,
      blockedTypes: blockedRights.map(function (x) { return x.type; }),
      hasPriorityBlock: hasPriorityBlock,
      blockBadgeText: BLOCK_BADGE_TEXT,
      cautionCount: cautions.length,
      hasExistingBuilding: hasExistingBuilding,
      rebuildNote: rebuildNote,
    };
  }

  var RegistryLoanEval = {
    MAX_CLAIM_TO_PRINCIPAL: MAX_CLAIM_TO_PRINCIPAL,
    DEFAULT_LTV_PCT: DEFAULT_LTV_PCT,
    BLOCK_TYPES: BLOCK_TYPES,
    BLOCK_BADGE_TEXT: BLOCK_BADGE_TEXT,
    REBUILD_NOTE: REBUILD_NOTE,
    normCautionType: normCautionType,
    evaluate: evaluate,
  };

  root.RegistryLoanEval = RegistryLoanEval;
  if (root.BibiShared) root.BibiShared.RegistryLoanEval = RegistryLoanEval;
  if (typeof module !== "undefined" && module.exports) module.exports = RegistryLoanEval;
})(typeof window !== "undefined" ? window : this);
