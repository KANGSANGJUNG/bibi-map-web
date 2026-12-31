/* ═══════════════════════════════════════════════════════════════════════════
 * modules/alternative_comparer.js — [2026.12.31.6] .52 15번
 *
 * AlternativeComparer — 추천안·대안 비교표 데이터와 "추천 이유" 문장 생성기
 *
 *  · 분양형(다세대·오피스텔) 대응: `매각 / 분양가` · `예상 수익(매각/분양 기준)` ·
 *    `운영 / 분양 지표`(임대형=보증금/연월세·임대수익률, 분양형=N세대·세대당 ○억·분양 마진 %)
 *  · 적자 정직 표시: 개발이익(분양이익) < 0 인 안은 `추천안` 대신 `적자 · 손실 최소 안` / `사업성 미달`
 *    전 안 적자면 "현재 조건에선 신축보다 보유·리모델링 검토 권장" 배너
 *  · 추천 이유: 상태 나열 대신 실제 계산된 규제·규모 차이, 이익 격차(○억원), 수익률/마진,
 *    대안 선택 기준을 자연스러운 한국어 문장으로 생성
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

  function AlternativeComparer() {}

  /* cases: recommendCases 결과 · resultsByKey: { [key]: calcRebuild 결과 }
     opts: { currentKey, D } */
  AlternativeComparer.prototype.build = function (cases, resultsByKey, opts) {
    opts = opts || {};
    var D = opts.D || {};
    var list = Array.isArray(cases) ? cases : [];
    var rows = list.map(function (c) {
      var r = (resultsByKey && resultsByKey[c.key]) ? resultsByKey[c.key] : c;
      var hh = r.households || null;
      var isSaleType = (r.useKey === "dadase" || r.useKey === "officetel" || /다세대|오피스텔/.test(String(r.name || c.name || "")));
      var profit = (r.profitMan !== undefined && r.profitMan !== null) ? Number(r.profitMan) : null;
      var total = Number(r.totalProjectCostMan) || 0;
      var sale = Number(r.saleValueMan) || 0;
      var dep = Number(r.depositMan) || 0;
      var monthly = Number(r.monthlyRentMan) || 0;
      var annual = monthly * 12;
      var yoc = (r.yieldOnCostPct !== undefined && r.yieldOnCostPct !== null) ? Number(r.yieldOnCostPct) : (r.yocPct != null ? Number(r.yocPct) : null);
      var margin = (r.marginPct !== undefined && r.marginPct !== null) ? Number(r.marginPct) : null;
      return {
        key: c.key, tag: c.tag || "", name: r.name || c.name || "", useKey: r.useKey || c.useKey || "",
        floors: Number(r.floors) || c.floors || 0, gfaM2: Number(r.gfaM2) || c.gfaM2 || 0,
        farPct: r.farPct != null ? r.farPct : c.farPct, bcrPct: r.bcrPct != null ? r.bcrPct : c.bcrPct,
        totalProjectCostMan: total, saleValueMan: sale, profitMan: profit,
        depositMan: dep, monthlyRentMan: monthly, annualRentMan: annual,
        yieldOnCostPct: yoc, marginPct: margin, households: hh,
        isSaleType: isSaleType,
        saleLabel: isSaleType ? "총 분양가" : "예상 매각가",
        profitLabel: isSaleType ? "분양 기준" : "매각 기준",
        isDeficit: profit != null && profit < 0,
        statusLabel: "", statusCls: "",
      };
    });
    /* 최고 수익(흑자) / 최소 손실(적자) 판정 */
    var withProfit = rows.filter(function (x) { return x.profitMan != null; });
    var positives = withProfit.filter(function (x) { return x.profitMan >= 0; });
    var negatives = withProfit.filter(function (x) { return x.profitMan < 0; });
    var bestKey = null, leastLossKey = null;
    if (positives.length) {
      bestKey = positives.slice().sort(function (a, b) { return b.profitMan - a.profitMan; })[0].key;
    }
    if (negatives.length) {
      leastLossKey = negatives.slice().sort(function (a, b) { return b.profitMan - a.profitMan; })[0].key;
    }
    var allDeficit = withProfit.length > 0 && positives.length === 0;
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
    /* 표시용 태그: 적자 안은 '추천안' 대신 적자 배지를 단다 */
    rows.forEach(function (x) {
      if (x.isDeficit) {
        x.tagLabel = x.statusLabel;
      } else if (x.key === bestKey) {
        x.tagLabel = x.tag && /추천안/.test(x.tag) ? x.tag : ((x.tag || "대안") + " (" + x.statusLabel + ")");
      } else {
        x.tagLabel = x.tag || "대안";
      }
    });
    return {
      rows: rows, bestKey: bestKey, leastLossKey: leastLossKey, allDeficit: allDeficit,
      banner: allDeficit ? "현재 조건에선 신축보다 보유·리모델링 검토 권장" : "",
      guide: "장기 임대 수익을 노리면 상가·상가주택·다가구(임대형), 단기 분양 회수를 원하면 다세대·오피스텔(분양형)이 맞습니다.",
      zone: String(D.zone || ""), legalBcrPct: Number(D.bcrPct) || 0, legalFarPct: Number(D.farPct) || 0,
    };
  };

  /* 추천 이유 — 실제 계산값으로 자연스러운 한국어 문장 생성 */
  AlternativeComparer.prototype.reasons = function (comp, D) {
    D = D || {};
    var rows = (comp && comp.rows) || [];
    if (!rows.length) return [];
    var refKey = comp.bestKey || comp.leastLossKey || rows[0].key;
    var ref = rows.filter(function (x) { return x.key === refKey; })[0] || rows[0];
    var zone = String((comp && comp.zone) || D.zone || "해당 용도지역");
    return rows.map(function (x) {
      var s = [];
      var isRef = x.key === ref.key;
      /* ① 규제·규모 차이 */
      if (isRef) {
        s.push(x.tag + " " + x.name + "은 " + x.floors + "층 · 연면적 " + comma(x.gfaM2) + "㎡(용적률 " + pct(x.farPct) + ")로, " + zone + " 법정 기준(건폐율 " + pct(comp.legalBcrPct || D.bcrPct) + " · 용적률 " + pct(comp.legalFarPct || D.farPct) + ") 안에서 가능한 규모입니다.");
      } else {
        var dFl = x.floors - ref.floors, dArea = Math.round((x.gfaM2 - ref.gfaM2) * 10) / 10;
        var sizeTxt = "층수는 " + (dFl === 0 ? "같고" : (Math.abs(dFl) + "층 " + (dFl < 0 ? "낮고" : "높고"))) +
          " 연면적은 " + (dArea === 0 ? "같습니다" : (comma(Math.abs(dArea)) + "㎡ " + (dArea < 0 ? "작습니다" : "큽니다")));
        var why = "";
        if ((x.useKey === "dadase" || x.useKey === "dahouse" || /다세대|다가구/.test(x.name)) && dFl <= 0 && dArea <= 0) {
          why = " 「건축법 시행령」 별표 1(2026.11.12 시행)의 주택 상한(주택 4개 층 이하 · 1개 동 주택 바닥면적 1,000㎡ 미만) 때문에 " + ref.name + "보다 높이·면적을 늘릴 수 없습니다.";
        }
        s.push(x.name + "은 " + x.floors + "층 · " + comma(x.gfaM2) + "㎡로 " + ref.tag + "(" + ref.name + " · " + ref.floors + "층 · " + comma(ref.gfaM2) + "㎡)보다 " + sizeTxt + "." + why);
      }
      /* ② 이익 격차 */
      if (x.profitMan != null) {
        if (x.isDeficit) {
          if (x.saleValueMan > 0) {
            s.push("총사업비 " + eokText(x.totalProjectCostMan) + "보다 " + x.saleLabel + "가 " + eokText(x.saleValueMan) + "로 " + eokText(x.saleValueMan - x.totalProjectCostMan) + " 부족해 " + eokText(Math.abs(x.profitMan)) + " 적자입니다.");
          } else {
            s.push("예상 매각가 표본이 부족해 사업성을 산출하지 못했습니다.");
          }
        } else if (!isRef && ref.profitMan != null) {
          var diff = x.profitMan - ref.profitMan;
          s.push("예상 수익(" + x.profitLabel + ")은 " + eokText(x.profitMan) + "으로 " + ref.tag + "보다 " + eokText(Math.abs(diff)) + (diff >= 0 ? " 많습니다." : " 적습니다."));
        } else {
          s.push("예상 수익(" + x.profitLabel + ")은 " + eokText(x.profitMan) + "입니다.");
        }
      }
      /* ③ 수익률 / 분양 지표 */
      if (x.isSaleType) {
        var hh = x.households || {};
        var hhTxt = hh.total ? (hh.total + "세대 · 세대당 " + eokText(hh.perHouseholdSaleMan || 0)) : ("연면적 " + comma(Math.round(x.gfaM2 / 3.305785)) + "평");
        s.push("분양 지표는 " + hhTxt + " · 분양 마진 " + pct(x.marginPct) + "(분양 수익 " + eokText(x.profitMan || 0) + ")입니다.");
      } else {
        s.push("임대 지표는 보증금 " + eokText(x.depositMan) + " / 연 월세 " + eokText(x.annualRentMan) + " · 임대수익률 " + pct(x.yieldOnCostPct) + "입니다.");
      }
      if (isRef && x.isDeficit) {
        s.push("그래도 " + rows.length + "개 안 중 손실이 가장 작은 안이지만 적자이므로 신축을 밀어붙이기보다 보유·리모델링을 함께 검토하는 것이 안전합니다.");
      }
      return { key: x.key, tag: x.tagLabel, name: x.name, sentences: s };
    });
  };

  root.AlternativeComparer = AlternativeComparer;
  if (root.BibiShared) root.BibiShared.AlternativeComparer = AlternativeComparer;
  if (typeof module !== "undefined" && module.exports) module.exports = AlternativeComparer;
})(typeof window !== "undefined" ? window : this);
