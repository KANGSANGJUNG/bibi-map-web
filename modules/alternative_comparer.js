/* ═══════════════════════════════════════════════════════════════════════════
 * modules/alternative_comparer.js — [2026.12.31.6] .52 15번
 *
 * AlternativeComparer — 추천안·대안 비교표 데이터 생성기
 *  · [2026.12.31.14] .60 12번 — 별도 설명 문장 생성기 삭제(사용자 지시: 표를 보고 사람이 판단)
 *
 *  · 분양형(다세대·오피스텔) 대응: `매각 / 분양가` · `예상 수익(매각/분양 기준)` ·
 *    `운영 / 분양 지표`(임대형=보증금/연월세·임대수익률, 분양형=N세대·세대당 ○억·분양 마진 %)
 *  · [2027.01.01.14] .80 1번 — 경고 배너는 처분 손익·보유 순수익률(holdPct) 둘 다 손실일 때만. 처분 −·보유 + 면 `처분보다 신축 후 보유(임대)가 유리합니다`,
 *    매수인 나대지(!hasExistingBuilding)에는 `리모델링` 문구 금지(매수 보류 안내)
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  function BS() { return root.BibiShared || {}; }
  function fmtMan(v) {
    var b = BS();
    if (b.fmtMan) return b.fmtMan(v);
    return String(Math.round(Number(v) || 0)) + "만";
  }
  function comma(n) {
    var b = BS();
    if (b.comma) return b.comma(n);
    return String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function eokText(man) {
    /* 만원 → "○억 ○○○만원" (음수 부호 유지) */
    var n = Math.round(Number(man) || 0);
    var sign = n < 0 ? "-" : "";
    n = Math.abs(n);
    var eok = Math.floor(n / 10000), rest = Math.round(n % 10000);
    if (eok && rest) return sign + comma(eok) + "억 " + comma(rest) + "만원";
    if (eok) return sign + comma(eok) + "억원";
    return sign + comma(rest) + "만원";
  }
  function pct(v) {
    return (v === null || v === undefined || !isFinite(Number(v))) ? "-" : (Math.round(Number(v) * 10) / 10) + "%";
  }
  /* [2026.12.31.14] .60 7번 — 면적 단위·조사는 BibiShared 단일 출처 */
  function areaOne(m2) {
    var b = BS();
    if (b.areaOne) return b.areaOne(m2);
    return comma(m2) + "㎡";
  }
  function josa(word, pair) {
    var b = BS();
    if (b.josa) return b.josa(word, pair);
    return String(pair || "").split("/")[1] || "";
  }
  function saleLabelOf(isSaleType) {
    var b = BS();
    if (b.salePriceLabel) return b.salePriceLabel(isSaleType);
    return isSaleType ? "분양가" : "매각가";
  }
  function saleBasisLabelOf(isSaleType) {
    var b = BS();
    if (b.saleBasisLabel) return b.saleBasisLabel(isSaleType);
    return isSaleType ? "분양가 기준" : "매각가 기준";
  }

  function AlternativeComparer() {}

  /* cases: recommendCases 결과 · resultsByKey: { [key]: calcRebuild 결과 }
     opts: { currentKey, D } */
  AlternativeComparer.prototype.build = function (cases, resultsByKey, opts) {
    opts = opts || {};
    var D = opts.D || {};
    var list = Array.isArray(cases) ? cases : [];
    /* [2027.01.01.14] .80 1번 — 기존 건물 유무(나대지 판별) — 매수인 나대지에 '리모델링' 문구 금지 */
    var hasExistingBuilding = !!(D && D.bld && D.bld.exists);
    var rows = list.map(function (c) {
      var r = (resultsByKey && resultsByKey[c.key]) ? resultsByKey[c.key] : c;
      var hh = r.households || null;
      var isSaleType = (r.useKey === "dadase" || r.useKey === "officetel" || /다세대|오피스텔/.test(String(r.name || c.name || "")));
      var profit = (r.profitMan !== undefined && r.profitMan !== null) ? Number(r.profitMan) : null;
      /* [2027.01.01.3] .69 — 주인(!includeLand)은 profitMan 이 '회수 현금'이라 적자 판정은 compareDiffMan(실제 순이익)으로 */
      var owner = (r.includeLand === false);
      var cmpDiff = (r.compareDiffMan !== undefined && r.compareDiffMan !== null) ? Number(r.compareDiffMan) : null;
      var deficitBase = (owner && cmpDiff != null) ? cmpDiff : profit;
      var total = Number(r.totalProjectCostMan) || 0;
      var sale = Number(r.saleValueMan) || 0;
      var dep = Number(r.depositMan) || 0;
      var monthly = Number(r.monthlyRentMan) || 0;
      var annual = monthly * 12;
      var yoc = (r.yieldOnCostPct !== undefined && r.yieldOnCostPct !== null) ? Number(r.yieldOnCostPct) : (r.yocPct != null ? Number(r.yocPct) : null);
      var margin = (r.marginPct !== undefined && r.marginPct !== null) ? Number(r.marginPct) : null;
      /* [2027.01.01.4] .70 — 땅값 반영 실제 순이익·마진·ROE·임대 실제 순수익률은 deck_ui 의 rebuildRealMetrics 단일 헬퍼를 그대로 쓴다 */
      var mfn = (root.BibiShared || {}).rebuildRealMetrics;
      var mt = null;
      if (typeof mfn === "function" && r.includeLand !== undefined) { try { mt = mfn(r); } catch (eM70) { mt = null; } }
      return {
        key: c.key, tag: c.tag || "", name: r.name || c.name || "", useKey: r.useKey || c.useKey || "",
        floors: Number(r.floors) || c.floors || 0, gfaM2: Number(r.gfaM2) || c.gfaM2 || 0,
        farPct: r.farPct != null ? r.farPct : c.farPct, bcrPct: r.bcrPct != null ? r.bcrPct : c.bcrPct,
        totalProjectCostMan: total, saleValueMan: sale, profitMan: profit,
        includeLand: !owner, isOwner: owner, compareDiffMan: cmpDiff, sellNowMan: (r.sellNowMan != null ? Number(r.sellNowMan) : null),
        /* [2027.01.01.3] .69 — 흑자/적자 판정 기준값: 주인=실제 순이익(compareDiffMan) · 매수인=개발이익(profitMan) */
        deficitBasis: deficitBase,
        depositMan: dep, monthlyRentMan: monthly, annualRentMan: annual,
        /* [2027.01.01.4] .70 — 단일 헬퍼 값(주인: 실제 순이익·마진·ROE·임대 실제 순수익률 / 매수인: 개발이익·마진·ROE·임대 실제 순수익률) */
        realNetProfitMan: mt ? mt.realNetProfitMan : cmpDiff, landValMan: mt ? mt.landValMan : null,
        marginPct: mt ? mt.marginPct : margin, roePct: mt ? mt.roePct : null, rentYieldPct: mt ? mt.rentYieldPct : null,
        /* [2027.01.01.14] .80 1번 — 보유 순수익률(세전, rebuildRealMetrics 단일 헬퍼)을 같은 이름으로 노출 — 처분 손익과 함께 배너 판정 */
        holdPct: mt ? mt.rentYieldPct : null, realHoldYieldPct: mt ? mt.rentYieldPct : null,
        yieldOnCostPct: owner ? null : yoc,
        equityMan: Number(r.equityMan) || 0, loanTotalMan: Number(r.loanTotalMan) || 0,
        /* [2027.01.01.6] .72 2번 — 실제 투입 현금(자기자본 + 대환 한도 초과 자기자금 상환분) */
        cashInvestedMan: mt ? mt.cashInvestedMan : (Number(r.cashInvestedMan != null ? r.cashInvestedMan : r.equityMan) || 0),
        refiMonthlyInterestMan: Number(r.refiMonthlyInterestMan != null ? r.refiMonthlyInterestMan : (r.refi && r.refi.monthlyInterestMan)) || 0,
        refiExcessMan: Number(r.refiExcessMan != null ? r.refiExcessMan : (r.refi && r.refi.excessMan)) || 0,
        households: hh,
        isSaleType: isSaleType,
        saleLabel: saleLabelOf(isSaleType),
        profitLabel: saleBasisLabelOf(isSaleType),
        isDeficit: deficitBase != null && deficitBase < 0,
        statusLabel: "", statusCls: "",
      };
    });
    /* 최고 수익(흑자) / 최소 손실(적자) 판정 — 주인 모드는 실제 순이익(compareDiffMan) 기준 */
    var withProfit = rows.filter(function (x) { return x.deficitBasis != null; });
    var positives = withProfit.filter(function (x) { return x.deficitBasis >= 0; });
    var negatives = withProfit.filter(function (x) { return x.deficitBasis < 0; });
    var bestKey = null, leastLossKey = null;
    if (positives.length) {
      bestKey = positives.slice().sort(function (a, b) { return b.deficitBasis - a.deficitBasis; })[0].key;
    }
    if (negatives.length) {
      leastLossKey = negatives.slice().sort(function (a, b) { return b.deficitBasis - a.deficitBasis; })[0].key;
    }
    /* [2027.01.01.14] .80 1번 — 적자 배너 판정 단일 조건:
       · 각 안의 처분 손익(deficitBasis)과 보유 순수익률(holdPct)을 모두 확인해, 처분·보유 둘 다 손실(<= 0)일 때만 경고 배너.
       · 처분은 −지만 보유 수익률이 +인 안이 있으면 적자 경고 대신 `처분보다 신축 후 보유(임대)가 유리합니다` 안내.
       · 매수인 나대지(!hasExistingBuilding)에는 `리모델링` 문구를 쓰지 않는다. */
    var disposePositive = function (x) { return x.deficitBasis != null && isFinite(Number(x.deficitBasis)) && Number(x.deficitBasis) > 0; };
    var holdPositive = function (x) { return x.holdPct != null && isFinite(Number(x.holdPct)) && Number(x.holdPct) > 0; };
    var evaluated = rows.filter(function (x) {
      return (x.deficitBasis != null && isFinite(Number(x.deficitBasis))) || (x.holdPct != null && isFinite(Number(x.holdPct)));
    });
    var anyDisposePos = evaluated.some(disposePositive);
    var anyHoldPos = evaluated.some(holdPositive);
    var allDeficit = evaluated.length > 0 && !anyDisposePos && !anyHoldPos;
    var holdBetter = !allDeficit && !anyDisposePos && anyHoldPos;
    var allOwner = rows.length > 0 && rows.every(function (x) { return x.isOwner; });
    var banner = "", bannerKind = "";
    if (allDeficit) {
      bannerKind = "deficit";
      if (allOwner) banner = "현재 조건에선 신축보다 지금 매도·보유 검토가 유리합니다";
      else if (hasExistingBuilding) banner = "현재 조건에선 신축보다 보유·리모델링 검토 권장";
      else banner = "현재 조건에선 매수 보류 · 다른 조건(층수·용도 등) 검토 권장";
    } else if (holdBetter) {
      bannerKind = "hold";
      banner = "처분보다 신축 후 보유(임대)가 유리합니다";
    }
    rows.forEach(function (x, idx) {
      if (x.isDeficit) {
        x.statusLabel = (x.key === leastLossKey) ? "적자 · 손실 최소 안" : "사업성 미달";
        x.statusCls = "deficit";
      } else if (x.key === bestKey) {
        x.statusLabel = "추천안";
        x.statusCls = "recommend";
      } else {
        x.statusLabel = (idx === 0 && bestKey == null) ? (x.tag || "추천안") : "대안";
        x.statusCls = "alt";
      }
      x.isBest = x.key === bestKey;
    });
    /* [2026.12.31.14] .60 7번 — 이중 라벨 정리: 태그는 `1안`·`2안`만, 상태는 배지 하나(`추천안`/`대안`/`적자 · 손실 최소 안`)만 */
    rows.forEach(function (x) {
      var shortTag = String(x.tag || "").replace(/^추천안\s+/, "").replace(/^대안\s+/, "").trim() || "대안";
      x.tagLabel = shortTag;
      x.shortTag = shortTag;
      x.tagFull = shortTag + ((x.statusLabel && x.statusLabel !== "대안") ? " (" + x.statusLabel + ")" : "");
    });
    return {
      rows: rows, bestKey: bestKey, leastLossKey: leastLossKey, allDeficit: allDeficit,
      holdBetter: holdBetter, hasExistingBuilding: hasExistingBuilding,
      banner: banner, bannerKind: bannerKind,
      zone: String(D.zone || ""), legalBcrPct: Number(D.bcrPct) || 0, legalFarPct: Number(D.farPct) || 0,
    };
  };

  root.AlternativeComparer = AlternativeComparer;
  if (root.BibiShared) root.BibiShared.AlternativeComparer = AlternativeComparer;
  if (typeof module !== "undefined" && module.exports) module.exports = AlternativeComparer;
})(typeof window !== "undefined" ? window : this);
