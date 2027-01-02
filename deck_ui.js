/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.29.5] deck_ui.js — 매물분석 '분석 · 사업성 · 리포트' 통합 모듈
 *   · .27: 같은 단계 스크롤 유지 · 금액 우정렬/날짜 달력 · 매도 필요경비 자동 · 현실 층고(1층 4.2m) · 3D 가리는 건물만 반투명 ·\n *          도로 중앙 점선/도로명 라벨 · 옥상 파라펫 · 주차장법 별표1 법정 주차대수 + 옥외/필로티/지하/기계식 3D 설계 · 다크 3D 바닥\n *   · .26: 3D 좌표계(+X 동 · -Z 북) · 카메라 거울 반전 · 태양 방향 · 방위표 N · 실제 도로(VWorld) · 다크모드 KPI 카드
 *   · .25: [2026.12.29.2] 통합 모듈
 *   1단계 목적 2×3 + 🧭 잘 모르겠어요 3칸 비교 + 대상자
 *   2단계 6종 목적별 시뮬레이션 (+ 매도 상세) — 실데이터 자동 초기값 · 실시간 재계산
 *        철거·신축: 무료 3D 신축 매스 뷰어(Three.js 로컬 번들 + 2D 아이소메트릭 폴백),
 *                   「건축법」 제61조 제1항(법률 제21880호 · 2026.11.12 시행) 정북 일조권 사선제한, 추천안/대안 3안
 *   3단계 제안서급 PPT 리포트(미리보기/인쇄/PDF) — A4 가로 고정 · 자동 페이지 분할 · SVG 차트
 *   · 30일 임시 보관함 탭 유지(불러오기·삭제·매물 등록 연결)
 *   · 공동중개 대상은 연락처·비공개 메모·등기부·소유 정보 완전 제외
 *   · 순수 계산부(DeckCalc)는 document 없이도 동작 — 단위 테스트용
 * ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  "use strict";
  /* ══ [2027.01.01.18] .84 5번 — 법령 시행일·조문 번호 단일 출처 modules/law_texts.js(LawTexts) ══
     · zone_floor_rules.js · industrial_mode.js 와 같은 LawTexts 를 읽는다.
     · LawTexts 없이(quickjs 단위 테스트) 로드되면 각 호출부의 기존 문구를 그대로 쓴다. */
  function lawText(key) {
    var LT = global.LawTexts;
    if (LT && typeof LT.law === "function") return LT.law(key) || null;
    return null;
  }
  function lawEffDot(key, fallback) {
    var l = lawText(key);
    return (l && l.effectiveDot) ? l.effectiveDot : ((l && l.effective) ? l.effective : fallback);
  }

  /* ══════════════════════════ DeckCalc — 순수 계산 ══════════════════════════ */
  var PY = 3.305785;
  var FLOOR_H = 3.3;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }
  function num(v, d) {
    if (v === "" || v == null) return d == null ? 0 : d;
    var n = Number(String(v).replace(/,/g, "").trim());
    return isFinite(n) ? n : (d == null ? 0 : d);
  }
  function round1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
  /* [2027.01.01.6] .72 — 법정 상한 클램프용 버림(소수 첫째 자리): 반올림으로 200.1%처럼 상한을 넘는 표시가 생기지 않게 내린다 */
  function floor1(n) { return Math.floor((Number(n) || 0) * 10 + 1e-6) / 10; }
  /* 법정 건폐율·용적률(%) 이하로 m²를 버림 클램프 — 표시 소수 첫째 자리(round1) 기준으로도 적용% ≤ 법정% 보장 */
  function clampBelowLegalPct(m2, land, legalPct) {
    var v = floor1(m2);
    var L = Number(land) || 0, P = Number(legalPct) || 0;
    if (!(L > 0) || !(P > 0)) return v;
    var guard = 0;
    while (v > 0 && round1(v / L * 100) > P + 1e-9 && guard < 400) { v = floor1(v - 0.1); guard += 1; }
    return v;
  }
  /* [2027.01.01.4] .70 — 면적 소수 첫째자리까지 쉼표 표기(예: 268.2) */
  function comma1(v) { var n = Math.round((Number(v) || 0) * 10) / 10; var sp = String(n).split("."); sp[0] = sp[0].replace(/\B(?=(\d{3})+(?!\d))/g, ","); return sp.join("."); }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, Number(n) || 0)); }
  function comma(n) { return String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  /* ══ [2026.12.31.12] .58 8번 — 면적 단위 표시 단일 출처(평 모드 = 평 먼저, ㎡ 모드 = ㎡ 먼저) ══
     [2026.12.31.14] .60 7번 — 실제 구현은 modules/bibi_shared.js(BibiShared.unitIsPyeong·areaOne·areaPair·areaPairDot) 단일 출처로 이동.
     모듈 없이 단독 로드되는 단위 테스트용 최소 폴백만 여기 둔다. */
  function unitIsPyeong() {
    var bs = global.BibiShared;
    if (bs && typeof bs.unitIsPyeong === "function") return bs.unitIsPyeong();
    try { if (typeof global.isPyeongUnit === "function") return !!global.isPyeongUnit(); } catch (eU1) {}
    try { if (global.appState && typeof global.appState.unit === "string") return global.appState.unit !== "sqm"; } catch (eU2) {}
    try { var uv = global.localStorage && global.localStorage.getItem("bibi_area_unit_v1"); if (uv === "sqm") return false; } catch (eU3) {}
    return true;
  }
  function commaFixed(v, d) {
    var bs = global.BibiShared;
    if (bs && typeof bs.commaFixed === "function") return bs.commaFixed(v, d == null ? 1 : d);
    var n = Number(v); if (!isFinite(n)) return "-";
    var s = Math.abs(n).toFixed(d == null ? 1 : d).split(".");
    return (n < 0 ? "-" : "") + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (s[1] ? "." + s[1] : "");
  }
  /* 면적 쌍 — 평 모드: "41.1평(136㎡)" · ㎡ 모드: "136㎡(41.1평)" · 괄호 안은 항상 다른 단위(같으면 생략) */
  function areaPair(m2, digits) {
    var bs = global.BibiShared;
    if (bs && typeof bs.areaPair === "function") return bs.areaPair(m2, digits);
    var sq = Number(m2) || 0, d = digits == null ? 1 : digits;
    var pyT = commaFixed(sq / PY, d) + "평", smT = comma(sq) + "㎡";
    var main = unitIsPyeong() ? pyT : smT, sub = unitIsPyeong() ? smT : pyT;
    if (!sub || sub === main) return main;
    return main + "(" + sub + ")";
  }
  /* 면적 두 항목 나열 — 평 모드: "246.7평 · 815㎡" · ㎡ 모드: "815㎡ · 246.7평" · 같으면 하나만 */
  function areaPairDot(m2) {
    var bs = global.BibiShared;
    if (bs && typeof bs.areaPairDot === "function") return bs.areaPairDot(m2);
    var sq = Number(m2) || 0;
    var pyT = commaFixed(sq / PY, 1) + "평", smT = comma(sq) + "㎡";
    if (pyT === smT) return pyT;
    return unitIsPyeong() ? (pyT + " · " + smT) : (smT + " · " + pyT);
  }
  /* 면적 하나만 (단위 토글 반영) — 평 모드: "24.1평" · ㎡ 모드: "80㎡" */
  function areaOne(m2) {
    var bs = global.BibiShared;
    if (bs && typeof bs.areaOne === "function") return bs.areaOne(m2);
    var sq = Number(m2) || 0;
    if (unitIsPyeong()) return commaFixed(sq / PY, 1) + "평";
    return (Math.abs(sq - Math.round(sq)) < 0.05 ? comma(Math.round(sq)) : commaFixed(sq, 1)) + "㎡";
  }
  /* [2026.12.31.14] .60 7번 — 라벨 + 면적(선택 단위) — "연면적 246.7평" · "대지 68.5평" */
  function areaLabel(label, m2) { var bs = global.BibiShared; if (bs && typeof bs.areaLabeled === "function") return bs.areaLabeled(label, m2); return (label ? label + " " : "") + areaOne(m2); }
  /* 법령 원문 인용 전용 — 단위 토글과 무관하게 ㎡ 고정 (「건축법 시행령」 1,000㎡ 미만 등) */
  function legalArea(m2) { return comma(m2) + "㎡"; }
  /* [2026.12.31.14] .60 9번 — 매각가 / 분양가 기준 라벨 단일 출처(공통 헬퍼) */
  function salePriceLabel(isSaleType) { var bs = global.BibiShared; return (bs && bs.salePriceLabel) ? bs.salePriceLabel(isSaleType) : (isSaleType ? "분양가" : "매각가"); }
  function saleBasisLabel(isSaleType) { var bs = global.BibiShared; return (bs && bs.saleBasisLabel) ? bs.saleBasisLabel(isSaleType) : (isSaleType ? "분양가 기준" : "매각가 기준"); }
  /* ══ [2027.01.01.4] .70 — 주인(기존 소유) 수익·수익률 단일 헬퍼(rebuildRealMetrics) ═══════════
   * 땅값(매도 정산 추정시세 r.sellNowMan — compareDiffMan 과 같은 기준값)을 0원으로 치던
   * 뻥튀기 수치(분양 마진 12.9% · 임대수익률 5.7%/3.8%)를 없애고, 모든 화면(KPI · 추천안·대안 비교 ·
   * 리포트 · 요약 문장 · AlternativeComparer)이 이 한 곳의 지표만 쓰게 한다.
   *   주인(!r.includeLand)
   *     · 땅값(landValMan) = 매도 정산 추정시세 r.sellNowMan
   *     · 매각/분양 시 실제 순이익(realNetProfitMan) = 매각가 − (땅값 + 총사업비)  ( = compareDiffMan )
   *     · 매각/분양 마진(marginPct) = 실제 순이익 ÷ (땅값 + 총사업비) × 100
   *     · ROE(roePct) = 실제 순이익 ÷ (땅값 + 자기자본) × 100
   *     · 임대 실제 순수익률(세전)(rentYieldPct) = (연 임대료 − 준공 후 연 대출이자) ÷ (땅값 + 실제 투입 현금 − 보증금) × 100
   *         실제 투입 현금 = 공사 중 자기자본(equityMan) + 준공 후 대환 한도 초과 자기자금 상환분(refiExcessMan)
   *   매수인(r.includeLand)
   *     · 개발이익(profitMan) · marginPct · roePct 는 기존 계산식 그대로
   *     · 임대 실제 순수익률(세전) = (연 임대료 − 준공 후 연 대출이자) ÷ (총사업비 − 대출원금 − 보증금) × 100
   *   ※ 세금·공실·관리비 전 기준. 분모가 0 이하이면 null("-").
   * 총사업비·예상 매각가·대출 계산식은 건드리지 않는 표시·지표 헬퍼다. */
  function rebuildRealMetrics(r) {
    r = r || {};
    var owner = !r.includeLand;
    var total = Number(r.totalProjectCostMan) || 0;
    var sale = Number(r.saleValueMan) || 0;
    var equity = Number(r.equityMan) || 0;
    var landVal = Number((r.sellNowMan != null && isFinite(Number(r.sellNowMan))) ? r.sellNowMan : r.landEstMan) || 0;
    var annual = Number(r.annualRentMan != null ? r.annualRentMan : (Number(r.monthlyRentMan) || 0) * 12) || 0;
    var deposit = Number(r.depositMan) || 0;
    var monthlyInt = Number(r.refiMonthlyInterestMan != null ? r.refiMonthlyInterestMan : (r.refi && r.refi.monthlyInterestMan)) || 0;
    var annualInt = Math.round(monthlyInt * 12);
    var excess = Number(r.refiExcessMan != null ? r.refiExcessMan : (r.refi && r.refi.excessMan)) || 0;
    var loanTotal = Number(r.loanTotalMan) || 0;
    var realNet = null, margin = null, roe = null, denomRent = null, rentYield = null, annualNetRent = null;
    if (owner) {
      if (r.compareDiffMan != null && isFinite(Number(r.compareDiffMan))) realNet = Math.round(Number(r.compareDiffMan));
      else if (sale > 0) realNet = Math.round(sale - (landVal + total));
      if (realNet != null) {
        margin = (landVal + total) > 0 ? round1(realNet / (landVal + total) * 100) : null;
        roe = (landVal + equity) > 0 ? round1(realNet / (landVal + equity) * 100) : null;
      }
      denomRent = landVal + equity + excess - deposit;
    } else {
      realNet = (r.profitMan != null && isFinite(Number(r.profitMan))) ? Math.round(Number(r.profitMan)) : (sale > 0 ? Math.round(sale - total) : null);
      margin = (r.marginPct != null) ? round1(Number(r.marginPct)) : (realNet != null && total > 0 ? round1(realNet / total * 100) : null);
      roe = (r.roePct != null) ? round1(Number(r.roePct)) : (realNet != null && equity > 0 ? round1(realNet / equity * 100) : null);
      /* [2027.01.01.6] .72 2번 — 실제 투입 현금 = 공사 중 자기자본 + 준공 후 대환 한도 초과 자기자금 상환분
         (기존: 대환 한도 초과 상환분을 빠뜨려 보유 순수익률이 17.6%처럼 착시) */
      denomRent = total - loanTotal + excess - deposit;
    }
    if (denomRent > 0 && (annual > 0 || annualInt > 0)) {
      annualNetRent = annual - annualInt;
      rentYield = round1(annualNetRent / denomRent * 100);
    }
    return {
      owner: owner, landValMan: owner ? landVal : 0, totalInvestedMan: (owner ? landVal : 0) + total,
      cashInvestedMan: (owner ? landVal : 0) + equity + excess,
      realNetProfitMan: realNet, marginPct: margin, roePct: roe,
      annualRentMan: annual, annualInterestMan: annualInt, annualNetRentMan: annualNetRent,
      rentYieldDenomMan: denomRent, rentYieldPct: rentYield, realNetYieldPct: rentYield,
      paybackYearsNet: (annualNetRent != null && annualNetRent > 0 && denomRent > 0) ? round1(denomRent / annualNetRent) : null,
      rentYieldBasis: owner
        ? "분모 = 땅값(매도 정산 추정시세) + 실제 투입 현금(공사 중 자기자본 + 준공 후 대환 한도 초과 자기자금 상환분) − 보증금"
        : "분모 = 실제 투입 현금(공사 중 자기자본 + 준공 후 대환 한도 초과 자기자금 상환분) − 보증금",
    };
  }
  try { if (global.BibiShared) global.BibiShared.rebuildRealMetrics = rebuildRealMetrics; } catch (eBRM) {}
  /* ══ [2027.01.01.4] .70 — 손익 표기 단일 헬퍼(rebuildProfitLabels) — rebuildRealMetrics 값을 그대로 싣는다 ══
   * 주인(!r.includeLand)은 총사업비에서 토지가를 빼므로 r.profitMan(= 매각가 − 총사업비)은 '회수 현금'(땅값 차감 전)이고,
   * 실제 손익은 r.compareDiffMan = 매각/분양 시 실제 순이익(땅값 차감)이다.
   * 매수인(r.includeLand)은 기존 '개발이익' 표기를 그대로 쓴다. */
  function rebuildProfitLabels(r, isSale) {
    r = r || {};
    var sale = !!isSale;
    var m = rebuildRealMetrics(r);
    var owner = m.owner;
    var saleLbl = salePriceLabel(sale);
    var profit = (r.profitMan != null) ? Number(r.profitMan) : null;
    var diff = (r.compareDiffMan != null) ? Number(r.compareDiffMan) : null;
    var realNet = m.realNetProfitMan;
    var signedTxt = function (v) { return v != null ? ((v > 0 ? "+" : "") + fmtMan(v) + "원") : "-"; };
    var profitTxt = profit != null ? fmtMan(profit) + "원" : "-";
    var diffTxt = signedTxt(diff);
    var realTxt = signedTxt(realNet);
    var diffCls = (diff != null && diff < 0) ? "neg" : "acc";
    var realCls = (realNet != null && realNet < 0) ? "neg" : "acc";
    var sellNowTxt = fmtMan(r.sellNowMan) + "원";
    var ownerName = sale ? "분양 후 회수 현금" : "매각 후 회수 현금";
    var ownerRow = ownerName + " (" + saleLbl + " − 총사업비, 땅값 차감 전)";
    var realTitle = sale ? "분양 시 실제 순이익" : "매각 시 실제 순이익";
    var out = {
      owner: owner, isSale: sale, saleLbl: saleLbl, hasDiff: owner,
      /* .70 — 단일 지표(rebuildRealMetrics) */
      metrics: m, landValMan: m.landValMan, realNetProfitMan: realNet, realTxt: realTxt, realCls: realCls,
      marginPct: m.marginPct, roePct: m.roePct, rentYieldPct: m.rentYieldPct, realNetYieldPct: m.realNetYieldPct, annualInterestMan: m.annualInterestMan,
      annualNetRentMan: m.annualNetRentMan, paybackYearsNet: m.paybackYearsNet,
      profitMan: profit, diffMan: diff, profitTxt: profitTxt, diffTxt: diffTxt, diffCls: diffCls, sellNowTxt: sellNowTxt,
      profitCls: owner ? realCls : ((profit != null && profit < 0) ? "neg" : "acc"),
      profitName: owner ? ownerName : "개발이익",
      /* KPI·비교표 머리·폰 카드 제목 — 주인은 '매각 시 실제 순이익' / 분양형은 '분양 시 실제 순이익' */
      profitKpi: owner ? realTitle : (sale ? "예상 분양 수익" : "개발이익"),
      profitKpiSub: "",
      profitRow: owner ? ownerRow : ((sale ? "분양이익" : "개발이익") + " (" + saleLbl + " − 총사업비)"),
      realRow: owner ? (realTitle + " (" + saleLbl + " − 총사업비 − 땅값)") : "",
      marginRow: owner ? ((sale ? "분양" : "매각") + " 마진 (실제 순이익 ÷ (땅값 + 총사업비))") : "",
      roeRow: owner ? "ROE (실제 순이익 ÷ (땅값 + 자기자본))" : "",
      diffName: "실제 순이익",
      diffRow: "실제 순이익 (회수 현금 − 매도 정산 추정시세)",
      compareText: "", compareLineHtml: "",
      conclusionName: owner ? "철거·신축 회수 현금" : "철거·신축 개발이익",
      conclusionNameReal: owner ? ("철거·신축 " + realTitle) : "철거·신축 개발이익",
      chartLabel: owner ? realTitle : "신축 개발이익",
      waterfallTitle: "예상 매각가 → 사업비·땅값 차감 → " + (owner ? realTitle : "개발이익"),
      waterfallEnd: owner ? realTitle : "개발이익",
    };
    if (owner) {
      out.profitKpiSub = "회수 현금(땅값 차감 전) " + (profit != null ? profitTxt : "-");
      var tail = diff != null ? " → 실제 순이익 " + diffTxt : "";
      out.compareText = "참고 비교: 지금 매도 정산(토지가) " + sellNowTxt + " vs 직접 신축 후 회수 현금 " + (profit != null ? profitTxt : "매각가 입력 필요") + tail;
      out.compareLineHtml = "참고 비교: <b>지금 매도 정산(토지가) " + sellNowTxt + "</b><br>vs <b>직접 신축 후 회수 현금 " + (profit != null ? profitTxt : "매각가 입력 필요") + "</b>" + (diff != null ? " → <b>실제 순이익 " + diffTxt + "</b>" : "");
    }
    return out;
  }
  /* 분양형(다세대·분양형 KPI) 판정 — 계산 결과 r 하나로 라벨 모드를 정한다 */
  function rebuildSaleLabelMode(r) {
    return !!(r && (r.useKey === "dadase" || r.useKey === "officetel" || /다세대|오피스텔/.test(String(r.name || ""))));
  }
  /* 주인·분양형 KPI(4장 개편) 모드 — 세대수가 실제로 있는 다세대 */
  function rebuildSaleKpiMode(r) {
    return !!(r && String(r.useKey || "") === "dadase" && r.households && r.households.total > 0);
  }
  /* [2026.12.31.14] .60 7번 — 조사(으로/로)는 BibiShared.josa 단일 출처 */
  function josaWord(word, pair) { var bs = global.BibiShared; return (bs && bs.josa) ? bs.josa(word, pair) : (String(pair || "").split("/")[1] || ""); }
  /* 평당 단가 표기 — 평 모드: "평당 단가 700만원" · ㎡ 모드: "㎡당 단가 212만원" */
  function unitCostText(manPerPyeong) {
    var v = Number(manPerPyeong) || 0;
    if (unitIsPyeong()) return "평당 단가 " + comma(v) + "만원";
    return "㎡당 단가 " + comma(v / PY) + "만원";
  }

  /* ══ [2026.12.31.10] .56 — 신축·리모델링 기본 대출 정책 = 공통 모듈 LoanDefaults 단일 출처 ══
     · 상수(DEFAULT_LTV_PCT 70 · LAND_SPREAD_PP 1.0 · CONST_SPREAD_PP 1.5)와 대상자별 기본값은
       modules/loan_defaults.js 에만 있다. index.html 이 deck_ui.js 보다 먼저 로드한다.
     · 모듈 없이 단독 로드되는 단위 테스트 하네스용 최소 폴백만 여기 둔다(같은 상수). */
  var LOAN_DEFAULTS_SHIM = null;
  function loanDefaults() {
    if (global.LoanDefaults && typeof global.LoanDefaults.policyFor === "function") return global.LoanDefaults;
    if (LOAN_DEFAULTS_SHIM) return LOAN_DEFAULTS_SHIM;
    var LTV = 70, LAND_PP = 1.0, CONST_PP = 1.5, FALLBACK = 4.9;
    var r2 = function (n) { var v = Number(n); return isFinite(v) ? Math.round((v + 1e-9) * 100) / 100 : 0; };
    var eff = function (b) { var v = Number(b); return (isFinite(v) && v > 0) ? r2(v) : FALLBACK; };
    var pol = function (t, b) {
      var own = String(t || "") === "owner", base = eff(b), live = isFinite(Number(b)) && Number(b) > 0;
      return { target: own ? "owner" : "buyer", baseRate: base, liveBase: live, ltvPct: LTV, landSpreadPp: LAND_PP, constSpreadPp: CONST_PP,
        /* [2026.12.31.12] .58 9번 — 주인·매수인 공통 토지 70% + 건축 70% (공통 LoanDefaults 와 같은 값)
           [2026.12.31.13] .59 2번 — 준공 후 대환 기본값(기준 금리 · LTV 70%) */
        rebuild: { landLoanLtv: LTV, landLoanRate: r2(base + LAND_PP), bldLoanRatio: LTV, bldLoanRate: r2(base + CONST_PP), refiRate: base, refiLtv: LTV },
        remodel: { loanRatio: LTV, loanRate: r2(base + CONST_PP), refiRate: base, refiLtv: LTV } };
    };
    /* [2026.12.31.13] .59 1·2번 — 공통 LoanDefaults 와 같은 식(모듈 미로드 시 최소 폴백) */
    var STAGE_SH = { permit: 0.20, build: 0.70, approval: 0.10 }, BPD = 0.5;
    var stages = function (m) { var t = Math.max(1, Math.round(Number(m) || 0)); var pm = Math.round(t * STAGE_SH.permit), ap = Math.round(t * STAGE_SH.approval); if (t >= 3) { pm = Math.max(1, pm); ap = Math.max(1, ap); } else { pm = (t >= 2) ? 1 : 0; ap = 0; } return { total: t, permit: pm, build: Math.max(0, t - pm - ap), approval: ap, shares: STAGE_SH }; };
    var rbInt = function (o) { o = o || {}; var st = stages(o.months); var lr = Math.max(0, Number(o.landLoanMan) || 0) * Math.max(0, Number(o.landRatePct) || 0) / 100 * st.total / 12; var br = Math.max(0, Number(o.bldLoanMan) || 0) * Math.max(0, Number(o.bldRatePct) || 0) / 100 * st.build / 12 * BPD; var liM = Math.round(lr), biM = Math.round(br); return { stages: st, landInterestMan: liM, bldInterestMan: biM, interestMan: liM + biM, buildProgressAvg: BPD }; };
    var refi = function (o) { o = o || {}; var lt = Math.max(0, Number(o.loanMan) || 0), col = Math.max(0, Number(o.collateralMan) || 0), rt = Math.max(0, Number(o.ratePct) || 0), ltv = Math.max(0, Math.min(100, Number(o.ltvPct) || 0)); var lim = Math.round(col * ltv / 100); var rl = col > 0 ? Math.min(Math.round(lt), lim) : Math.round(lt); return { loanTotalMan: Math.round(lt), collateralMan: Math.round(col), limitMan: lim, loanMan: rl, capped: rl < Math.round(lt), excessMan: Math.max(0, Math.round(lt) - rl), ratePct: rt, ltvPct: ltv, monthlyInterestMan: Math.round(rl * rt / 100 / 12) }; }; 
    var apply = function (ins, keys, vals, b, opts) {
      ins = ins || {}; var tc = (opts && opts.force) ? {} : ((ins._touched && typeof ins._touched === "object") ? ins._touched : {});
      for (var i = 0; i < keys.length; i++) if (!tc[keys[i]]) ins[keys[i]] = vals[keys[i]];
      ins._loanBase = eff(b); ins._loanLiveBase = isFinite(Number(b)) && Number(b) > 0; return ins;
    };
    LOAN_DEFAULTS_SHIM = {
      DEFAULT_LTV_PCT: LTV, LAND_SPREAD_PP: LAND_PP, CONST_SPREAD_PP: CONST_PP, FALLBACK_BASE_RATE: FALLBACK,
      round2: r2, policyFor: pol,
      STAGE_SHARES: STAGE_SH, BUILD_PROGRESS_AVG: BPD, constructionStages: stages, rebuildInterest: rbInt, refinance: refi,
      applyRebuild: function (ins, t, b, o) { return apply(ins, ["landLoanLtv", "landLoanRate", "bldLoanRatio", "bldLoanRate", "refiRate", "refiLtv"], pol(t, b).rebuild, b, o); },
      applyRemodel: function (ins, t, b, o) { return apply(ins, ["loanRatio", "loanRate", "refiRate", "refiLtv"], pol(t, b).remodel, b, o); },
      syncRebuild: function (ins, t, b) { if (!ins || ins._loanBase == null) return false; var p = pol(t, b); if (Number(ins._loanBase) === p.baseRate) { ins._loanLiveBase = p.liveBase; return false; } this.applyRebuild(ins, t, b); return true; },
      syncRemodel: function (ins, t, b) { if (!ins || ins._loanBase == null) return false; var p = pol(t, b); if (Number(ins._loanBase) === p.baseRate) { ins._loanLiveBase = p.liveBase; return false; } this.applyRemodel(ins, t, b); return true; },
    };
    return LOAN_DEFAULTS_SHIM;
  }
  /* 만원 단위 금액 → "1억 2,345만" */
  function fmtMan(v) {
    var n = Number(v) || 0;
    var sign = n < 0 ? "-" : "";
    n = Math.abs(n);
    if (n < 1 && n > 0) return sign + (Math.round(n * 100) / 100) + "만";
    var eok = Math.floor(n / 10000), man = Math.round(n % 10000);
    if (man >= 10000) { eok += 1; man = 0; }
    var parts = [];
    if (eok) parts.push(comma(eok) + "억");
    if (man || !parts.length) parts.push(comma(man) + "만");
    return sign + parts.join(" ");
  }
  function fmtManWon(v) { return fmtMan(v) + "원"; }
  function fmtWon(v) {
    var n = Math.round(Number(v) || 0);
    var sign = n < 0 ? "-" : "";
    n = Math.abs(n);
    var eok = Math.floor(n / 1e8), man = Math.floor((n % 1e8) / 1e4), won = n % 1e4;
    var parts = [];
    if (eok) parts.push(comma(eok) + "억");
    if (man) parts.push(comma(man) + "만");
    if (won || !parts.length) parts.push(comma(won) + "원");
    else parts.push("원");
    return sign + parts.join(" ").replace(" 원", "원");
  }
  function fmtPct(v, digits) {
    if (v === null || v === undefined || !isFinite(Number(v))) return "-";
    var d = digits == null ? 1 : digits;
    return (Number(v) > 0 ? "+" : "") + Number(v).toFixed(d) + "%";
  }
  function fmtPctPlain(v, digits) {
    if (v === null || v === undefined || !isFinite(Number(v))) return "-";
    return Number(v).toFixed(digits == null ? 1 : digits) + "%";
  }
  function todayIso() {
    var d = new Date();
    var z = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
  }
  function isoMinusMonths(months, baseIso) {
    var d = baseIso ? new Date(baseIso + "T00:00:00") : new Date();
    if (isNaN(d.getTime())) d = new Date();
    d.setMonth(d.getMonth() - Math.max(0, Math.round(Number(months) || 0)));
    var z = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
  }

  /* ── [2026.12.31.6] .52 1번 — 「건축법」 제61조 제1항(법률 제21880호 · 2026.11.12 시행) 정북 일조권 사선제한
     · 공통 모듈 BibiShared.Setback 이 단일 출처(10m 이하 1.5m / 10~17m 5m / 17m 초과 H÷2)
     · [2027.01.01.1] .67 A3 — 지자체 조례 거리(data/building_ordinances.json)를 반영해 max(법정 최소, 조례) 로 계산 */
  var _BS_SETBACK = global.BibiShared.Setback;
  function _ordOptsFromD(D) {
    if (!D) return null;
    if (D.zone !== undefined || D.pnu !== undefined) return { pnu: D.pnu || "", address: D.address || "", regionKey: D.regionKey || "", region: D._buildOrdRegion || null };
    return D; /* 이미 opts 객체 ({pnu, regionKey, address, region}) */
  }
  function zoneAppliesSetback(zone) { return _BS_SETBACK.zoneApplies(zone); }
  /* 높이 h(m)인 건축물 부분이 정북 대지경계선에서 띄어야 하는 최소 거리(m) — D 또는 opts 전달 가능 */
  function setbackRequired(heightM, zone, opts) { return _BS_SETBACK.required(heightM, zone, _ordOptsFromD(opts)); }
  /* 정북 경계선에서 d(m) 떨어진 위치에서 허용되는 최대 높이(m) — 조례 반영 */
  function maxHeightAtNorthDistance(d, zone, opts) { return _BS_SETBACK.maxHeightAtDistance(d, zone, _ordOptsFromD(opts)); }
  /* 건축 조례 지역 조회 (data/building_ordinances.json → BibiShared.BuildingOrdinance) */
  var BUILD_ORD_LOADED = false;
  var BUILD_ORD_PROMISE = null;
  function loadBuildingOrdinances() {
    if (BUILD_ORD_PROMISE) return BUILD_ORD_PROMISE;
    try {
      BUILD_ORD_PROMISE = fetch("data/building_ordinances.json", { cache: "no-store" })
        .then(function (r) { return (r && r.ok) ? r.json() : null; })
        .then(function (d) {
          if (d && d.regions && global.BibiShared && global.BibiShared.BuildingOrdinance) {
            global.BibiShared.BuildingOrdinance.setData(d); BUILD_ORD_LOADED = true;
            try { if (typeof S !== "undefined" && S && S.open && typeof refreshData === "function") refreshData(); } catch (e) {}
          }
          return d;
        })
        .catch(function () { return null; });
    } catch (e) { BUILD_ORD_PROMISE = null; }
    return BUILD_ORD_PROMISE;
  }
  function buildingOrdinanceFor(D) {
    var BO = global.BibiShared && global.BibiShared.BuildingOrdinance;
    if (!BO) return null;
    return BO.resolveRegion({ pnu: D && D.pnu, address: D && D.address, regionKey: D && D.regionKey });
  }
  function buildingOrdinanceLabel(D) {
    var r = buildingOrdinanceFor(D);
    return r ? (r.ordinance_name || r.region_name || "") : "조례 미확인 지역(기본값)";
  }
  function noticeForUse(D, useKey, zone) {
    var BO = global.BibiShared && global.BibiShared.BuildingOrdinance;
    if (!BO) return null;
    return BO.noticeFor({ use: useKey || "", zone: zone, pnu: D && D.pnu, address: D && D.address });
  }
  /* [2027.01.01.1] .67 A4 — 공동주택(아파트·연립·다세대) 일조 높이 제한 검증(단일 출처 BibiShared.DaylightCheck) */
  function daylightCohousingCheck(D, heightM, opts) {
    D = D || {}; opts = opts || {};
    var DC = global.BibiShared && global.BibiShared.DaylightCheck;
    if (!DC) return null;
    var useKey = opts.useKey || D._useKey || "";
    var def = USE_DEFS[useKey];
    var useName = opts.use || (def ? def.name : "") || useKey;
    var isCommon = /아파트|연립|다세대/.test(String(useName)) || useKey === "dadase";
    if (!isCommon) return null;
    var dist = (opts.distanceM != null && isFinite(Number(opts.distanceM))) ? Number(opts.distanceM) : null;
    if (dist == null) {
      try {
        var spl = _sitePlanner(D, opts.footprintM2 || Number(D.maxFootprintM2) || 0, { useKey: useKey, heightM: heightM });
        if (spl) { var pl = spl.plan(); if (pl && pl.northGap != null) dist = Number(pl.northGap); }
      } catch (e) {}
      if (dist == null) dist = 1.5;
    }
    var res = DC.coHousingHeight({ heightM: heightM, distanceM: dist, zone: D.zone, use: useName, isDadase: useKey === "dadase" || /다세대/.test(String(useName)), opts: { pnu: D.pnu, address: D.address } });
    res.zone = D.zone; res.use = useName || useKey;
    return res;
  }
  function sameSiteDaylight(lowerHeightM, opts) {
    var DC = global.BibiShared && global.BibiShared.DaylightCheck;
    if (!DC) return null;
    return DC.sameSiteAll(lowerHeightM, opts || {});
  }
  /* ══ [2026.12.30.9] .44 — 2번: 조례(법정) 건폐율·용적률 기준 최대 용적률 고정 방식 ══════════
     · 기본 추천 층수 = ceil(법정 용적률 ÷ 법정 건폐율)  (유형별 floorsMax 안전 범위 안에서)
     · 층수 N 조절 시: 최대 바닥면적 = 대지면적 × 법정 건폐율
                      총 지상 연면적 = min(대지면적 × 법정 용적률, N층 × 최대 바닥면적)
                      층당 바닥면적 = 총 지상 연면적 ÷ N층
     · 일조권 사선제한(제61조 제1항)으로 정북 후퇴가 걸리는 층은 후퇴한 만큼 그 층 바닥면적을 줄여
       합계 연면적·적용 건폐율·용적률·달성 비율이 화면 숫자와 정확히 일치하도록 맞춘다. */
  /* ══ [2027.01.01.1] .67 E6 — 건폐율·용적률 미확인 시 임의값(50/200) 제거 ══════════════
     · D.bcrPct/farPct(또는 base)가 있으면 그것을 쓰고,
     · 없으면 용도지역별 「국토의 계획 및 이용에 관한 법률 시행령」 제84·85조 상한표(app.py ZONE_LAW_LIMITS 와 동일)로 대체
       → '조례 확인 전 참고 상한'으로 표시.
     · 용도지역조차 모르면 계산 보류(bcr=far=0, pending) — 임의 상한을 쓰지 않는다. */
  var ZONE_LAW_LIMITS = {
    "제1종전용주거지역": [50, 100], "제2종전용주거지역": [50, 150], "제1종일반주거지역": [60, 200],
    "제2종일반주거지역": [60, 250], "제3종일반주거지역": [50, 300], "준주거지역": [70, 500],
    "중심상업지역": [90, 1500], "일반상업지역": [80, 1300], "근린상업지역": [70, 900], "유통상업지역": [80, 1100],
    "전용공업지역": [70, 300], "일반공업지역": [70, 350], "준공업지역": [70, 400],
    "보전녹지지역": [20, 80], "생산녹지지역": [20, 100], "자연녹지지역": [20, 100],
    "보전관리지역": [20, 80], "생산관리지역": [20, 80], "계획관리지역": [40, 100],
    "농림지역": [20, 80], "자연환경보전지역": [20, 80],
  };
  var _lndL = lawText("nationalPlanDecree");
  var ZONE_LAW_SOURCE = (_lndL && _lndL.limitsSource) ? _lndL.limitsSource : "「국토의 계획 및 이용에 관한 법률 시행령」 제84조·제85조 제1항(시행 2026-12-03) 상한";
  function zoneLawLimitFor(zone) {
    var z = String(zone || "").replace(/\s+/g, "");
    if (!z) return null;
    if (ZONE_LAW_LIMITS[z]) return { zone: z, bcr: ZONE_LAW_LIMITS[z][0], far: ZONE_LAW_LIMITS[z][1] };
    if (ZONE_LAW_LIMITS[z + "지역"]) return { zone: z + "지역", bcr: ZONE_LAW_LIMITS[z + "지역"][0], far: ZONE_LAW_LIMITS[z + "지역"][1] };
    for (var k in ZONE_LAW_LIMITS) {
      if (z.length >= 4 && (k.indexOf(z) === 0 || z.indexOf(k) === 0)) return { zone: k, bcr: ZONE_LAW_LIMITS[k][0], far: ZONE_LAW_LIMITS[k][1] };
    }
    return null;
  }
  /* ══ [2027.01.01.16] .82 1번 — 용도지역별 법정 층수 상한 단일 출처: 공통 모듈 ZoneFloorRules ══
     · 「국토의 계획 및 이용에 관한 법률 시행령」 제71조·별표 2~22 (2027.01.01 시행 · 대통령령 제37050호)
     · 자연녹지·보전/생산녹지·보전/생산/계획관리·제1종일반주거 = 4층 이하(필로티 포함 · 법제처 25-0061)
     · 나머지 용도지역은 별표 원문에 층수 상한 없음 → null(조례·일조권·용적률 따름) */
  function zoneFloorRules() {
    var Z = global.ZoneFloorRules;
    if (Z && typeof Z.maxFloorsFor === "function") return Z;
    return null;
  }
  function zoneFloorInfo(zone, useKey, opts) {
    var Z = zoneFloorRules();
    if (!Z) return null;
    return Z.infoFor(zone, useKey, opts);
  }
  /* 용도지역 법정 최대 층수(지상) — 제한 없음·미확인이면 null */
  function zoneMaxFloors(zone, useKey, opts) {
    var Z = zoneFloorRules();
    if (!Z) return null;
    return Z.maxFloorsFor(zone, useKey, opts);
  }
  /* 용도지역 상한 적용 시 최대 층수 — 상한이 없으면 null */
  function zoneCapText(zone, useKey) {
    var zi = zoneFloorInfo(zone, useKey);
    return zi ? zi.badge : "";
  }
  function legalLimitInfo(D, base) {
    D = D || {}; base = base || {};
    var vb = Number(D && D.bcrPct) || 0, vf = Number(D && D.farPct) || 0;
    var bb = Number(base && base.bcrPct) || 0, bf = Number(base && base.farPct) || 0;
    var bcr = vb > 0 ? vb : bb, far = vf > 0 ? vf : bf;
    if (bcr > 0 && far > 0) return { bcr: bcr, far: far, source: "input", reference: false, pending: false, note: "토지이용계획·조례 확인값" };
    var zl = zoneLawLimitFor(D.zone);
    if (zl) return { bcr: bcr > 0 ? bcr : zl.bcr, far: far > 0 ? far : zl.far, source: "zone_law_reference", reference: true, pending: false,
      note: "조례 확인 전 참고 상한 — " + ZONE_LAW_SOURCE + " (" + zl.zone + ")" };
    return { bcr: bcr, far: far, source: "unknown", reference: false, pending: !(bcr > 0 && far > 0), note: "용도지역 미확인 — 건폐율·용적률 계산 보류(조례·토지이용계획 확인 필요)" };
  }
  function legalBcrOf(D, base) {
    return legalLimitInfo(D, base).bcr;
  }
  function legalFarOf(D, base) {
    return legalLimitInfo(D, base).far;
  }
  function rebuildPlate(D, floors, base) {
    D = D || {};
    var land = Math.max(1, Number(D.landAreaM2 || 0) || 1);
    var lim = legalLimitInfo(D, base);
    var bcr = lim.bcr, far = lim.far;
    var n = Math.max(1, Math.min(20, Math.round(Number(floors) || 1)));
    if (!(bcr > 0) || !(far > 0)) {
      return {
        land: land, floors: n, legalBcrPct: bcr, legalFarPct: far, pending: true, limitNote: lim.note, limitSource: lim.source,
        maxFootprintM2: 0, maxGfaM2: 0, gfaM2: 0, floorAreaM2: 0, floorAreaRaw: 0, gfaRaw: 0,
        appliedBcrPct: 0, appliedFarPct: 0, bcrRatioPct: null, farRatioPct: null,
      };
    }
    var maxFoot = land * bcr / 100;
    var maxGfa = land * far / 100;
    /* [2027.01.01.6] .72 — 자동 설계 반올림으로 적용 용적률·건폐율이 법정 상한을 넘지 않게(200.1% > 200% 방지)
       최대 바닥·연면적을 소수 첫째 자리로 버림(floor1)하고, 표시% 기준으로도 법정% 이하가 되게 클램프한다 */
    var maxFootLim = clampBelowLegalPct(maxFoot, land, bcr);
    var maxGfaLim = clampBelowLegalPct(maxGfa, land, far);
    var gfa = Math.min(maxGfaLim, n * maxFootLim);
    var floorArea = Math.min(maxFootLim, gfa / n);
    gfa = floorArea * n;
    var appBcr = floorArea / land * 100;
    var appFar = gfa / land * 100;
    return {
      land: land, floors: n, legalBcrPct: bcr, legalFarPct: far, pending: false, limitNote: lim.note, limitSource: lim.source, limitReference: !!lim.reference,
      maxFootprintM2: maxFootLim, maxGfaM2: maxGfaLim,
      gfaM2: round1(gfa), floorAreaM2: round1(floorArea), floorAreaRaw: floorArea, gfaRaw: gfa,
      appliedBcrPct: round1(appBcr), appliedFarPct: round1(appFar),
      bcrRatioPct: bcr > 0 ? round1(appBcr / bcr * 100) : null,
      farRatioPct: far > 0 ? round1(appFar / far * 100) : null,
    };
  }
  /* [2027.01.01.1] .67 E3 — 필로티(주차) 면적을 용적률 산정 연면적에서 제외하고 남는 용적을 다른 층에 재배분(단일 계산식)
     · 「건축법 시행령」 제119조 제1항 제3호 다목·제4호 나목 — 필로티·지상층 주차용 면적은 바닥면적·용적률 산정에서 제외
     · opts.full=true: 1층 전체 필로티 → 거주·영업 층수 = n-1, 층당 바닥 = min(maxFoot, maxGfa/(n-1))
     · opts.rearM2>0: 부분 필로티 → 1층 중 뒤쪽 주차 면적(rearM2) 제외, 층당 바닥 = min(maxFoot, (maxGfa+rearM2)/n) */
  function rebuildPlatePilotis(D, floors, base, opts) {
    opts = opts || {};
    var plate = rebuildPlate(D, floors, base);
    if (plate.pending) return plate;
    var n = Math.max(1, plate.floors);
    var maxFoot = plate.maxFootprintM2, maxGfa = plate.maxGfaM2, land = plate.land;
    var per = plate.floorAreaRaw, counted = plate.gfaRaw;
    if (opts.full && n > 1) {
      var cf = n - 1;
      counted = Math.min(maxGfa, maxFoot * cf);
      per = Math.min(maxFoot, counted / cf);
      counted = per * cf;
    } else if (opts.rearM2 > 0) {
      counted = Math.min(maxGfa, Math.max(0, maxFoot * n - opts.rearM2));
      per = Math.min(maxFoot, (counted + opts.rearM2) / n);
      counted = Math.max(0, per * n - opts.rearM2);
    } else return plate;
    /* [2027.01.01.6] .72 — 표시% 기준으로도 법정 상한 이하 유지 */
    counted = clampBelowLegalPct(counted, land, plate.legalFarPct);
    per = Math.min(per, clampBelowLegalPct(per, land, plate.legalBcrPct));
    var appBcr = per / land * 100, appFar = counted / land * 100;
    return {
      land: land, floors: n, legalBcrPct: plate.legalBcrPct, legalFarPct: plate.legalFarPct, pending: false, limitNote: plate.limitNote, limitSource: plate.limitSource, limitReference: plate.limitReference,
      maxFootprintM2: plate.maxFootprintM2, maxGfaM2: plate.maxGfaM2,
      gfaM2: round1(counted), floorAreaM2: round1(per), floorAreaRaw: per, gfaRaw: counted,
      appliedBcrPct: round1(appBcr), appliedFarPct: round1(appFar),
      bcrRatioPct: plate.legalBcrPct > 0 ? round1(appBcr / plate.legalBcrPct * 100) : null,
      farRatioPct: plate.legalFarPct > 0 ? round1(appFar / plate.legalFarPct * 100) : null,
      pilotisExcluded: true,
    };
  }
  /* [2027.01.01.7] .53 7번 — SitePlacementPlanner 공통 모듈 연결(단일 출처)
     신축 배치: 법정 경계 이격(건축법 제58조·시행령 제80조의2 [별표 2] 대지 안의 공지, 지자체 조례) →
     정북일조권 우선 남측 배치 → 남는 북측 마당에 2.5m×5.0m 주차칸 실배치.
     opts.usePolygon === false 이면 가로×세로 직사각 근사(스냅샷·숫자 계산용), true/미지정이면 D._siteGeom 폴리곤. */
  function _sitePlanner(D, footprintM2, opts) {
    opts = opts || {};
    var SPP = global.SitePlacementPlanner;
    if (typeof SPP !== "function") return null;
    try {
      D = D || {};
      var dims = siteDims(D);
      var parcel = Array.isArray(opts.parcel) && opts.parcel.length >= 3 ? opts.parcel : null;
      var geom = opts.usePolygon === false ? null : (D._siteGeom || null);
      if (!parcel && geom && Array.isArray(geom.parcelPoly) && geom.parcelPoly.length >= 3) parcel = geom.parcelPoly;
      var roads = opts.roads || null;
      if (!roads && geom) roads = (geom.roads || []).concat(geom.roadLines || []);
      var landArg = parcel ? dims.land : (dims.width * dims.depth);
      return new SPP({
        parcel: parcel, widthM: dims.width, depthM: dims.depth, landAreaM2: landArg,
        footprintArea: Math.max(0, Number(footprintM2) || 0),
        zone: opts.zone != null ? opts.zone : D.zone,
        heightM: Number(opts.heightM) || 0,
        roads: roads,
        stallW: PARKING_STALL_W, stallD: PARKING_STALL_D, aisle: 5.6,
        /* .67 B1·B2 — 조례 공지 이격용 맥락 */
        use: opts.useKey || D._useKey || D.useKey || "", urbanType: !!opts.urbanType,
        pnu: D.pnu || "", address: D.address || "", areaM2: Number(D.landAreaM2) || 0,
      });
    } catch (e) { return null; }
  }
  function setbackPlateAreas(D, floorAreaM2, heights, applySetback, opts) {
    opts = opts || {};
    D = D || {};
    if (!(Number(floorAreaM2) > 0)) return (heights || []).map(function (h, i) { return { index: i, z1: 0, setbackM: 0, northGapM: 0, fullAreaM2: 0, areaRaw: 0, areaM2: 0 }; });
    var dims = siteDims(D);
    var rectArea = Math.max(1, dims.width * dims.depth);
    var full = Math.max(1, Number(floorAreaM2) || 1);
    var f = Math.sqrt(full / rectArea);
    f = Math.max(0.05, Math.min(0.98, f));
    var wRect = dims.width * f, dRect = dims.depth * f;
    var fullEff = full, northGap = 1.5;
    /* [2026.12.31.7] .53 7번 — 남측 우선 배치(정북일조권 우선)로 확보한 실제 북측 마당 폭을 기준으로 사선 후퇴 면적을 계산 */
    try {
      var spl0 = _sitePlanner({ landAreaM2: rectArea, siteWidthM: dims.width, siteDepthM: dims.depth, zone: D.zone, pnu: D.pnu, address: D.address }, full, { usePolygon: false, heightM: 0, useKey: opts.useKey || D._useKey || D.useKey || "" });
      if (spl0) {
        var pl0 = spl0.plan();
        if (pl0 && pl0.bbox) {
          wRect = pl0.bbox.w; dRect = pl0.bbox.h;
          northGap = Number(pl0.northGap) || 0;
          if (pl0.footprintAreaM2 > 0) fullEff = pl0.footprintAreaM2;
        }
      }
    } catch (eSp) {}
    var out = [], z = 0;
    var dOpts = { pnu: D.pnu, address: D.address, regionKey: D.regionKey || "", region: D._buildOrdRegion || null };
    for (var i = 0; i < (heights || []).length; i++) {
      var h = Number(heights[i]) || FLOOR_H;
      z += h;
      var sb = 0;
      if (applySetback) sb = Math.max(0, round2(setbackRequired(z, D.zone, dOpts).required_m - northGap));
      var raw = fullEff;
      if (sb > 0) raw = Math.max(0, wRect * Math.max(0, dRect - Math.min(sb, dRect)));
      out.push({ index: i, z1: round2(z), setbackM: sb, northGapM: round1(northGap), fullAreaM2: round1(fullEff), areaRaw: raw, areaM2: round1(raw) });
    }
    return out;
  }
  function sumPlateAreas(seq) {
    var t = 0;
    for (var i = 0; i < (seq || []).length; i++) t += Math.max(0, Number(seq[i].areaRaw != null ? seq[i].areaRaw : seq[i].areaM2) || 0);
    return round1(t);
  }
  /* 용적률 산정 연면적 합계 — 필로티 등 제외 면적(gfaRaw)이 있으면 그 값으로 합산 */
  function sumGfaAreas(seq) {
    var t = 0;
    for (var i = 0; i < (seq || []).length; i++) {
      var v = seq[i].gfaRaw != null ? seq[i].gfaRaw : (seq[i].areaRaw != null ? seq[i].areaRaw : seq[i].areaM2);
      t += Math.max(0, Number(v) || 0);
    }
    return round1(t);
  }
  /* 층별 슬래브가 정북 사선에 맞춰 안쪽으로 들어와야 하는 거리(건물 북쪽 면이 경계에서 baseGap 만큼 떨어져 있다고 가정) */
  function slabCutForFloor(floorIndex, floorHeight, zone, baseGapM, opts) {
    var hTop = (Number(floorIndex) + 1) * (Number(floorHeight) || FLOOR_H);
    var req = setbackRequired(hTop, zone, opts);
    var gap = baseGapM == null ? 1.5 : Number(baseGapM);
    if (!req.applies) return { hTop_m: round2(hTop), required_m: 0, extraCut_m: 0, removed: false };
    var extra = Math.max(0, req.required_m - gap);
    return { hTop_m: round2(hTop), required_m: req.required_m, extraCut_m: round2(extra), removed: false };
  }

  /* ── 태양 위치(동지·하지, 09~15시) — 한국 위도 기준 근사 ── */
  function sunPosition(lat, season, hour) {
    var phi = (Number(lat) || 35.2) * Math.PI / 180;
    var declDeg = season === "summer" ? 23.44 : -23.44;
    var decl = declDeg * Math.PI / 180;
    var solarNoon = 12.25; /* 한국 표준시 기준 남중 ≈ 12:15~12:30 (동경 129°) */
    var H = ((Number(hour) || 12) - solarNoon) * 15 * Math.PI / 180;
    var sinEl = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H);
    var el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
    var az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) + Math.PI;
    var elDeg = el * 180 / Math.PI;
    var azDeg = ((az * 180 / Math.PI) % 360 + 360) % 360;
    /* 로컬 좌표: x=동, y=북, z=위 */
    var cosEl = Math.cos(el);
    return {
      elevationDeg: round1(elDeg), azimuthDeg: round1(azDeg),
      vector: [Math.sin(az) * cosEl, Math.cos(az) * cosEl, Math.max(0.05, Math.sin(el))],
    };
  }

  /* ── 취득세 · 양도소득세 계산 (세금 계산 모듈과 같은 법령 식) ─────────────── */
  function isHouseKind(kind) {
    return ["아파트", "연립·다세대", "단독주택", "단독/다가구", "연립/다세대"].indexOf(String(kind || "")) >= 0;
  }
  function calcAcquisitionWon(priceWon, kind, opts) {
    var o = opts || {};
    var price = Math.max(0, Math.round(Number(priceWon) || 0));
    var house = isHouseKind(kind);
    var jimok = String(o.jimok || "").trim();
    var acqRate = 0, eduRate = 0, ruralRate = 0;
    var houseCount = Math.max(1, Number(o.houseCount) || 1);
    var adjusted = !!o.adjusted, over85 = !!o.over85, surcharge = false;
    if (house) {
      /* [2027.01.01.1] .67 H2 — 「지방세법」 제13조의2 제1항: 1세대 4주택 이상(조정대상지역 외) = 표준세율+중과기준세율 400% = 12%
         (종전에는 주택수≥3 비조정을 모두 8%로 계산) */
      if (houseCount >= 4) { acqRate = 12; surcharge = true; }
      else if (houseCount >= 3) { acqRate = adjusted ? 12 : 8; surcharge = true; }
      else if (houseCount === 2 && adjusted) { acqRate = 8; surcharge = true; }
      else {
        var eok = price / 1e8;
        if (eok <= 6) acqRate = 1;
        else if (eok <= 9) acqRate = Math.round((eok * 2 / 3 - 3) * 10000) / 10000;
        else acqRate = 3;
      }
      eduRate = surcharge ? 0.4 : Math.round(acqRate * 0.1 * 10000) / 10000;
      if (over85) ruralRate = acqRate >= 12 ? 1.0 : (acqRate >= 8 ? 0.6 : 0.2);
    } else {
      var farm = ["전", "답", "과"].indexOf(jimok) >= 0;
      acqRate = farm ? 3 : 4;
      eduRate = Math.round((acqRate - 2) * 0.2 * 10000) / 10000;
      ruralRate = 0.2;
    }
    acqRate = Math.round(acqRate * 10000) / 10000;
    var acqTax = Math.floor(price * acqRate / 100);
    var eduTax = Math.floor(price * eduRate / 100);
    var ruralTax = Math.floor(price * ruralRate / 100);
    return { price: price, house: house, acqRate: acqRate, eduRate: eduRate, ruralRate: ruralRate, acqTax: acqTax, eduTax: eduTax, ruralTax: ruralTax, totalTax: acqTax + eduTax + ruralTax };
  }
  function parseDateUtc(s) {
    var str = String(s == null ? "" : s).trim();
    if (!str) return null;
    var m = str.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]?\s*(\d{1,2})?/) || str.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m) return null;
    var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3] || 1)));
    return isNaN(d.getTime()) ? null : d;
  }
  function monthsBetween(a, b) {
    var d1 = parseDateUtc(a), d2 = parseDateUtc(b);
    if (!d1 || !d2 || d2 <= d1) return 0;
    var mo = (d2.getUTCFullYear() - d1.getUTCFullYear()) * 12 + (d2.getUTCMonth() - d1.getUTCMonth());
    if (d2.getUTCDate() < d1.getUTCDate()) mo -= 1;
    return Math.max(0, mo);
  }
  function ltcgRate(years) {
    var y = Math.max(0, Math.floor(Number(years) || 0));
    if (y < 3) return 0;
    if (y >= 15) return 30;
    return y * 2;
  }
  var TAX_BRACKETS = [
    { upto: 14000000, rate: 6, ded: 0 }, { upto: 50000000, rate: 15, ded: 1260000 },
    { upto: 88000000, rate: 24, ded: 5760000 }, { upto: 150000000, rate: 35, ded: 15440000 },
    { upto: 300000000, rate: 38, ded: 19940000 }, { upto: 500000000, rate: 40, ded: 25940000 },
    { upto: 1000000000, rate: 42, ded: 35940000 }, { upto: Infinity, rate: 45, ded: 65940000 },
  ];
  function bracketOf(taxable) {
    for (var i = 0; i < TAX_BRACKETS.length; i++) if (taxable <= TAX_BRACKETS[i].upto) return TAX_BRACKETS[i];
    return TAX_BRACKETS[TAX_BRACKETS.length - 1];
  }
  /* 양도소득세 — 단일 소유자 기준. salePriceWon·acquisitionCostWon·expenseWon 은 원 단위.
     [2027.01.01.5] .71 — 2027-01-01 시행 소득세법 반영: 조정대상지역 다주택 중과 한시 완화(제104조⑧)·
     중과 대상 장특공제 배제(제95조②)·1세대 1주택 장기거주 기본공제 2,500만원(제103조① 단서) */
  function calcTransferTax(o) {
    o = o || {};
    var saleDate = o.saleDate || todayIso();
    var totalSale = Math.max(0, Math.round(Number(o.salePriceWon) || 0));
    var cost = Math.max(0, Math.round(Number(o.acquisitionCostWon) || 0));
    var expense = Math.max(0, Math.round(Number(o.expenseWon) || 0));
    var hasDate = !!parseDateUtc(o.acquireDate);
    var months = hasDate ? monthsBetween(o.acquireDate, saleDate) : 0;
    var years = Math.floor(months / 12);
    var gain = totalSale - cost - expense;
    var houseCount = Math.max(1, Number(o.houseCount) || 1);
    var adjusted = !!o.adjusted;
    var surchargePct = (o.surchargePct != null) ? Math.max(0, Number(o.surchargePct) || 0) : 0;
    if (o.surchargePct == null && o.isHouse && adjusted && houseCount >= 2) {
      var yy = String(saleDate).slice(0, 4), three = houseCount >= 3;
      surchargePct = yy === "2027" ? (three ? 10 : 5) : (yy === "2028" ? (three ? 15 : 10) : (three ? 30 : 20));
    }
    var longRes = !!(o.isHouse && houseCount === 1 && (Number(o.resideYears) || 0) >= 10 && totalSale <= 3000000000);
    var ratePct = (hasDate && !(surchargePct > 0)) ? ltcgRate(years) : 0;
    var ltcg = gain > 0 ? Math.floor(gain * ratePct / 100) : 0;
    var income = gain - ltcg;
    var basicCap = longRes ? 25000000 : 2500000;
    var basic = Math.min(basicCap, Math.max(0, income));
    var taxable = Math.max(0, income - basic);
    var shortTermRate = 0;
    if (hasDate && years < 1) shortTermRate = o.isHouse ? 70 : 50;
    else if (hasDate && years < 2) shortTermRate = o.isHouse ? 60 : 40;
    var tax = 0, marginal = 0, ded = 0;
    if (taxable > 0) {
      if (shortTermRate) {
        tax = Math.round(taxable * shortTermRate / 100); marginal = shortTermRate;
        if (surchargePct > 0) {
          var b0 = bracketOf(taxable);
          var sc0 = Math.max(0, Math.round(taxable * (b0.rate + surchargePct) / 100 - b0.ded));
          if (sc0 > tax) { tax = sc0; marginal = b0.rate + surchargePct; ded = b0.ded; }
        }
      } else { var b = bracketOf(taxable); marginal = b.rate + surchargePct; ded = b.ded; tax = Math.max(0, Math.round(taxable * marginal / 100 - b.ded)); }
    }
    var localTax = Math.round(tax * 0.1);
    return {
      salePrice: totalSale, acquisitionCost: cost, expense: expense, gain: gain, hasDate: hasDate,
      years: years, months: months, ltcgRatePct: ratePct, ltcg: ltcg, income: income, basic: basic, taxable: taxable,
      shortTermRatePct: shortTermRate, marginalRatePct: marginal, deduction: ded, tax: tax, localTax: localTax,
      totalTax: tax + localTax, afterTax: totalSale - (tax + localTax),
      surchargePct: surchargePct, longResident: longRes, houseCount: houseCount, adjusted: adjusted, ltcgExcluded: surchargePct > 0,
    };
  }

  /* ── 중개보수 상한 (공인중개사법 시행규칙 제20조·별표 + 시·도 조례) ─────
     [2027.01.01.5] .71 — 주택 중개보수는 시·도 조례(물건지 ≠ 사무소지면 사무소 소재지 시·도 조례 — 시행규칙 제20조③).
     data/broker_fee_ordinances.json(법제처 현행 시행본)을 읽어 해당 시·도 요율을 쓰고, 데이터가 없으면 시행규칙 별표 1을 쓴다. */
  var BROKER_TABLE = {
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
  var BROKER_FEE_DATA = null;
  var BROKER_FEE_PROMISE = null;
  var CURRENT_BROKER_REGION = "";
  var BROKER_REGION_BY_SIDO = {
    "서울특별시": "11", "부산광역시": "26", "대구광역시": "27", "인천광역시": "28",
    "광주광역시": "29", "전라남도": "46", "전남광주통합특별시": "29", "대전광역시": "30", "울산광역시": "31",
    "세종특별자치시": "36", "경기도": "41", "강원특별자치도": "42", "강원도": "42",
    "충청북도": "43", "충청남도": "44", "전북특별자치도": "45", "전라북도": "45",
    "경상북도": "47", "경상남도": "48", "제주특별자치도": "50", "제주도": "50"
  };
  function brokerRegionKeyOf(o) {
    o = o || {};
    var explicit = String(o.regionKey || o.officeRegion || "").replace(/\s+/g, "");
    if (explicit) return BROKER_REGION_BY_SIDO[explicit] || explicit;
    var addr = String(o.address || "").replace(/\s+/g, "");
    if (addr) {
      var names = Object.keys(BROKER_REGION_BY_SIDO).sort(function (a, b) { return b.length - a.length; });
      for (var i = 0; i < names.length; i++) if (addr.indexOf(names[i]) === 0) return BROKER_REGION_BY_SIDO[names[i]];
    }
    var pnu = String(o.pnu || "").replace(/\D/g, "");
    if (pnu.length >= 2) return pnu.slice(0, 2);
    return CURRENT_BROKER_REGION || "";
  }
  function loadBrokerFeeOrdinances() {
    if (BROKER_FEE_PROMISE) return BROKER_FEE_PROMISE;
    try {
      BROKER_FEE_PROMISE = fetch("data/broker_fee_ordinances.json", { cache: "no-store" })
        .then(function (r) { return (r && r.ok) ? r.json() : null; })
        .then(function (d) {
          if (d && d.regions) { BROKER_FEE_DATA = d; try { if (typeof S !== "undefined" && S && S.open && typeof refreshData === "function") refreshData(); } catch (e) {} }
          return d;
        })
        .catch(function () { return null; });
    } catch (e) { BROKER_FEE_PROMISE = null; }
    return BROKER_FEE_PROMISE;
  }
  function brokerRateTableFromData(data) {
    if (!data) return null;
    function conv(rows) {
      return (rows || []).map(function (r) { return { limit: (r.limit_man == null ? Infinity : Number(r.limit_man)), rate: Number(r.rate_pct), cap: Number(r.cap_man) || 0 }; });
    }
    return { sale: conv(data.sale), rent: conv(data.rent) };
  }
  /* 해당 시·도 조례 요율표 + 근거 정보 — 데이터 없으면 시행규칙 별표 1 기본값 */
  function brokerOrdinanceFor(regionKey) {
    var d = BROKER_FEE_DATA;
    var fb = (d && d.national_fallback) || null;
    var reg = (d && d.regions && regionKey) ? d.regions[regionKey] : null;
    if (reg) {
      var tables = brokerRateTableFromData(reg);
      if (tables && tables.sale.length && tables.rent.length) {
        return {
          regionKey: regionKey, regionName: reg.region_name || "", ordinanceName: reg.ordinance_name || "", basis: reg.basis || "",
          effectiveDate: reg.effective_date || "", mst: reg.mst || "", tableLabel: reg.table_label || "",
          tables: { sale: tables.sale, rent: tables.rent }, source: "ordinance",
          rateSrcText: (reg.ordinance_name || (reg.region_name + " 조례")) + " " + (reg.table_label || "별표") + " (시행 " + (reg.effective_date || "-") + ")",
        };
      }
    }
    var fbt = fb ? brokerRateTableFromData(fb) : null;
    return {
      regionKey: regionKey || "", regionName: "", ordinanceName: (fb && fb.ordinance_name) || "공인중개사법 시행규칙 별표 1", basis: "",
      effectiveDate: (fb && fb.effective_date) || "2026-08-28", mst: (fb && fb.mst) || "288753", tableLabel: "별표 1",
      tables: fbt || BROKER_TABLE, source: "national_fallback",
      rateSrcText: ((fb && fb.ordinance_name) || "공인중개사법 시행규칙 별표 1") + " (시행 " + ((fb && fb.effective_date) || "2026-08-28") + ")",
    };
  }
  function calcBrokerFee(o) {
    o = o || {};
    var deal = o.deal === "rent" ? "rent" : "sale";
    var prop = (o.prop === "officetel" || o.prop === "other") ? o.prop : "house";
    var priceMan = Math.max(0, Number(o.priceMan) || 0);
    var depositMan = Math.max(0, Number(o.depositMan) || 0);
    var rentMan = Math.max(0, Number(o.rentMan) || 0);
    var res = { ok: false, rate: 0, capMan: 0, rawFeeWon: 0, feeWon: 0, vatWon: 0, totalWon: 0, capApplied: false };
    var amountMan = 0;
    if (deal === "rent") {
      if (depositMan + rentMan <= 0) return res;
      var conv = depositMan + rentMan * 100;
      amountMan = conv < 5000 ? depositMan + rentMan * 70 : conv;
    } else {
      if (priceMan <= 0) return res;
      amountMan = priceMan;
    }
    if (prop === "house") {
      /* [2027.01.01.5] .71 — 해당 시·도 조례(물건지 ≠ 사무소지면 사무소 소재지 시·도 — o.officeRegion 우선) 요율 구간 */
      var ord = brokerOrdinanceFor(brokerRegionKeyOf(o));
      var table = deal === "rent" ? ord.tables.rent : ord.tables.sale;
      var band = table[table.length - 1];
      for (var i = 0; i < table.length; i++) { if (amountMan < table[i].limit) { band = table[i]; break; } }
      res.rate = band.rate; res.capMan = band.cap || 0;
      res.ordinanceName = ord.ordinanceName; res.ordinanceDate = ord.effectiveDate; res.ordinanceRegion = ord.regionName;
      res.ordinanceRegionKey = ord.regionKey; res.ordinanceBasis = ord.basis; res.rateSource = ord.source;
      res.rateSrcText = ord.rateSrcText;
    } else if (prop === "officetel") {
      /* [2027.01.01.1] .67 H4 — 오피스텔 0.5%/0.4%는 전용 85제곱미터 이하 + 전용입식 부엌·전용수세식 화장실·목욕시설을 모두 갖춘 경우만
         (공인중개사법 시행규칙 제20조 제4항 제1호). 조건 미충족(officetelEligible===false)이면 주택 외 0.9%. */
      if (o.officetelEligible === false) { res.rate = 0.9; res.officetelCondition = false; res.conditionNote = "오피스텔 요건 미충족 — 「공인중개사법 시행규칙」 제20조 제4항 제1호(전용 85제곱미터 이하 + 전용입식 부엌·전용수세식 화장실·목욕시설) 미해당으로 주택 외 요율 0.9% 적용"; }
      else {
        res.rate = deal === "rent" ? 0.4 : 0.5; res.officetelCondition = o.officetelEligible === true ? true : null;
        res.conditionNote = "오피스텔 " + res.rate + "% 상한요율은 전용면적 85제곱미터 이하 + 상·하수도 시설이 갖추어진 전용입식 부엌, 전용수세식 화장실 및 목욕시설을 모두 갖춘 경우만 적용(「공인중개사법 시행규칙」 제20조 제4항 제1호)" + (o.officetelEligible === true ? " — 요건 충족 확인" : " — 요건 충족 여부 확인 필요(미충족 시 주택 외 0.9%)");
      }
    }
    else { res.rate = 0.9; }
    res.rawFeeWon = Math.round(amountMan * res.rate / 100 * 10000);
    var capWon = res.capMan * 10000;
    res.capApplied = capWon > 0 && res.rawFeeWon > capWon;
    res.feeWon = res.capApplied ? capWon : res.rawFeeWon;
    res.vatWon = Math.round(res.feeWon * 0.1);
    res.totalWon = res.feeWon + res.vatWon;
    res.ok = true;
    return res;
  }
  function brokerPropOf(propKind) {
    var k = String(propKind || "");
    if (k === "오피스텔") return "officetel";
    if (["아파트", "단독/다가구", "연립/다세대", "연립·다세대", "단독주택"].indexOf(k) >= 0) return "house";
    return "other";
  }
  function taxKindOf(propKind, jimok) {
    var k = String(propKind || "");
    if (k === "아파트" || k === "오피스텔") return k;
    if (k === "연립·다세대" || k === "연립/다세대") return "연립·다세대";
    if (k === "단독/다가구" || k === "단독주택") return "단독주택";
    if (k === "상업·업무" || k === "상가") return "상업·업무";
    if (k === "토지") return "토지";
    if (k === "공장·창고") return "공장·창고";
    if (["대", "전", "답", "임", "잡", "대지", "공장용지"].indexOf(String(jimok || "")) >= 0) return "토지";
    return "상업·업무";
  }

  /* ── 데이터 정규화 (매물분석 parcel + 토지이용계획 상세 → 계산용 D) ───── */
  function normalizeData(parcel, plan, extra) {
    parcel = parcel || {};
    plan = plan || {};
    extra = extra || {};
    var val = parcel.valuation || {};
    var split = val.split || {};
    var bld = parcel.building || extra.building || null;
    var buildable = plan.buildable || {};
    var bc = buildable.build_cost || {};
    var ry = buildable.rent_yield || {};
    var biz = buildable.business || {};
    var single = biz.single || {};
    var divided = biz.divided || {};
    var lim = plan.limits || {};
    var bcrPct = Number(buildable.bcr_pct || (lim.bcr && lim.bcr.pct) || 0);
    var farPct = Number(buildable.far_pct || (lim.far && lim.far.pct) || 0);
    var landArea = Number(buildable.land_area_m2 || parcel.landSqm || plan.area || 0);
    var estTotalWon = Number(val.est_total || 0);
    var estTotalMan = Math.round(estTotalWon / 10000);
    var landEstMan = split.land_est ? Math.round(Number(split.land_est) / 10000) : 0;
    var bldEstMan = split.bld_est ? Math.round(Number(split.bld_est) / 10000) : 0;
    var costLow = Number(bc.total_low_man || 0), costHigh = Number(bc.total_high_man || 0);
    var costMid = (costLow + costHigh) / 2;
    var gfaPyeong = Number(bc.gfa_pyeong || (buildable.max_gfa_pyeong || 0) || (Number(buildable.max_gfa_m2 || 0) / PY));
    var rentMarket = parcel.rentMarket || extra.rentMarket || null;
    var rmMonthlyRentMan = 0, rmMonthlyDepositMan = 0, rmJeonseMan = 0, rmAvailable = false;
    if (rentMarket && typeof rentMarket === "object" && rentMarket.available) {
      rmAvailable = true;
      if (rentMarket.monthly) { rmMonthlyRentMan = Number(rentMarket.monthly.rent_man || 0); rmMonthlyDepositMan = Number(rentMarket.monthly.deposit_man || 0); }
      if (rentMarket.jeonse) rmJeonseMan = Math.round(Number(rentMarket.jeonse.amount || 0) / 10000);
    }
    var trend = Array.isArray(parcel.trend) ? parcel.trend.slice() : (Array.isArray(plan.trend) ? plan.trend.slice() : []);
    var trendLabels = Array.isArray(parcel.trendLabels) ? parcel.trendLabels.slice() : (Array.isArray(plan.trend_labels) ? plan.trend_labels.slice() : []);
    var exact = parcel.exactTradeItems || extra.exactTrades || [];
    var similar = parcel.similarItems || extra.similarTrades || [];
    var actItems = parcel.actItems || extra.actItems || [];
    var reg = parcel.registrySummary || extra.registry || null;
    var rates = parcel.ratesAvg || extra.ratesAvg || 0;
    var office = extra.office || {};
    var d = {
      address: parcel.jibun || parcel.address || plan.loc || "",
      roadAddress: parcel.road || "",
      pnu: parcel.pnu || plan.pnu || "",
      propKind: parcel.propKind || extra.propKind || "",
      jimok: parcel.jimok || plan.jimok || "",
      zone: parcel.zone || plan.zone || (lim.zone || ""),
      roadCond: parcel.roadCond || "",
      landAreaM2: landArea,
      landAreaPyeong: round1(landArea / PY),
      bld: bld ? {
        exists: true, name: bld.bld_nm || "", mainPurps: bld.main_purps || "", strct: bld.strct || "",
        approval: bld.use_apr_day || bld.approval || "", grndFlr: Number(bld.grnd_flr || 0), ugrndFlr: Number(bld.ugrnd_flr || 0),
        /* [2026.12.31.6] .52 14번 — 리모델링 모델(RemodelModel)이 읽는 건축물대장 원본 필드 */
        grndFlrCnt: Number(bld.grnd_flr_cnt || bld.grndFlrCnt || 0), ugrndFlrCnt: Number(bld.ugrnd_flr_cnt || bld.ugrndFlrCnt || 0),
        floorsAbove: Number(bld.floors_above || bld.floorsAbove || 0), floorsBelow: Number(bld.floors_below || bld.floorsBelow || 0),
        archArea: Number(bld.arch_area || bld.archArea || bld.archAreaM2 || bld.arch_area_m2 || 0),
        totArea: Number(bld.tot_area || 0), platArea: Number(bld.plat_area || bld.arch_area || 0),
        bcRat: Number(bld.bc_rat || 0), vlRat: Number(bld.vl_rat || 0), ageYears: split.bld_age_years != null ? Number(split.bld_age_years) : null,
        regstrKind: String(bld.regstr_kind || bld.regstrKind || bld.ledgerKind || "").trim(),
        /* [2026.12.31.14] .60 2번 — 건축물대장 부설주차장 대수(노후 건물은 대장상 0대일 수 있음 — 그대로 솔직히 표시) */
        parkingCnt: Number(bld.parking_cnt != null ? bld.parking_cnt : (bld.parkingCnt != null ? bld.parkingCnt : (bld.total_parking_cnt != null ? bld.total_parking_cnt : 0))) || 0,
        hhldCnt: Number(bld.hhld_cnt != null ? bld.hhld_cnt : (bld.hhldCnt != null ? bld.hhldCnt : (bld.householdCount != null ? bld.householdCount : (bld.total_house_cnt != null ? bld.total_house_cnt : 0)))) || 0,
        /* ══ [2027.01.01.18] .84 6번 — 통건물 다동(2동 이상): 모든 동 목록 + 필지 전체 합산 ══
           (대표 1동 호환 필드 archArea·totArea·grndFlr 등은 그대로 두고, 합산은 totalAreaSum·archAreaSum에 따로 담는다) */
        dongs: Array.isArray(bld.dongs) ? bld.dongs : [],
        totalAreaSum: Number(bld.total_area_sum || 0),
        archAreaSum: Number(bld.arch_area_sum || 0),
      } : { exists: false, name: "", mainPurps: "", strct: "", approval: "", grndFlr: 0, ugrndFlr: 0, grndFlrCnt: 0, ugrndFlrCnt: 0, floorsAbove: 0, floorsBelow: 0, archArea: 0, totArea: 0, platArea: 0, bcRat: 0, vlRat: 0, ageYears: null, regstrKind: "", parkingCnt: 0, hhldCnt: 0, dongs: [], totalAreaSum: 0, archAreaSum: 0 },
      /* [2026.12.31.5] .51 — 4번: 기존 건물 층별 구조(건축물대장 층별현황) — 상가/상가주택 기본 층별 용도 추천에 사용 */
      floorRows: Array.isArray(parcel.floorRows) ? parcel.floorRows : [],
      /* [2026.12.31.14] .60 1번 — 입점 상호(상가업소 색인) 참고 라벨용 */
      stores: Array.isArray(parcel.stores) ? parcel.stores : [],
      /* [2026.12.30.2] 37번 — 구분상가(집합건축물 전유부) 판별용 */
      collective: (function () {
        var ep = parcel.exclusiveParts;
        if (ep && ((Array.isArray(ep.rooms) && ep.rooms.length > 0) || Number(ep.room_count) > 0)) return true;
        var dd = parcel.dongData;
        if (dd && dd.available && Array.isArray(dd.dongs) && dd.dongs.length > 1) return true;
        var rk = String((bld && (bld.regstr_kind || bld.regstrKind || bld.ledgerKind)) || "");
        if (/집합/.test(rk)) return true;
        return false;
      })(),
      estTotalMan: estTotalMan,
      estLowMan: val.est_low ? Math.round(Number(val.est_low) / 10000) : 0,
      estHighMan: val.est_high ? Math.round(Number(val.est_high) / 10000) : 0,
      estPyeongWon: Number(val.est_pyeong || 0),
      landEstMan: landEstMan,
      bldEstMan: bldEstMan,
      landSharePct: Number(split.land_share_pct || 0),
      bldSharePct: Number(split.bld_share_pct || 0),
      officialWonPerM2: Number(parcel.officialWon || parcel.official_won || 0),
      officialYm: parcel.officialYm || "",
      trend: trend, trendLabels: trendLabels,
      bcrPct: bcrPct, farPct: farPct, limitsFallback: !!lim.fallback,
      maxFootprintM2: Number(buildable.max_footprint_m2 || (landArea * bcrPct / 100)),
      maxGfaM2: Number(buildable.max_gfa_m2 || (landArea * farPct / 100)),
      maxHeightM: Number((buildable.max_height && buildable.max_height.meters) || 0),
      maxHeightText: String((buildable.max_height && buildable.max_height.text) || ""),
      floorRatio: Number(buildable.floor_ratio || (bcrPct > 0 ? farPct / bcrPct : 0)),
      estFloorRound: Number(buildable.est_floor_round || (bcrPct > 0 ? Math.round(farPct / bcrPct) : 0)),
      costLowMan: costLow, costHighMan: costHigh, costMidMan: costMid, gfaPyeong: gfaPyeong,
      costUnitPyLow: Number(bc.low || 0), costUnitPyHigh: Number(bc.high || 0),
      costUnitOfficialPy: Number((bc.official && bc.official.man_per_pyeong) || 0),
      costBasis: bc.as_of || "", costNote: bc.note || "",
      /* [2027.01.01.17] .83 2번 — rent_yield(주변 상가·주거 임대 시세)는 상가·주거 대안 계산용 그대로 두고,
         공장/창고 대안(factory·warehouse)은 이 값을 쓰지 않는다(IndustrialMode 단일 계산 — 직방 상가 호가 미적용) */
      rentYield: {
        available: !!ry.available, unitRentManPy: Number(ry.unit_rent_man_py || 0), unitDepositManPy: Number(ry.unit_deposit_man_py || 0),
        estMonthlyMan: Number(ry.est_monthly_man || 0), estAnnualMan: Number(ry.est_annual_man || 0), yieldPct: ry.yield_pct != null ? Number(ry.yield_pct) : null,
        gfaPyeong: Number(ry.gfa_pyeong || gfaPyeong), basis: ry.basis || ry.market || "", note: ry.note || "", sampleN: Number(ry.sampleN || 0),
      },
      rsrc: {
        saleTotalMan: Number(single.sale_total_man || 0), saleLowMan: Number(single.sale_total_low_man || 0), saleHighMan: Number(single.sale_total_high_man || 0),
        saleUnitManPy: Number(single.sale_unit_man_py || 0), saleBasis: single.sale_basis || "", saleNote: single.sale_note || "",
        /* [2027.01.01.13] .79 3번 — 분양 평당가 표본(연립·다세대 전용면적 실거래) 내역·연식 범위·건수 */
        saleSamples: Array.isArray(single.sale_samples) ? single.sale_samples : [],
        saleSampleN: Number(single.sale_sample_n || (Array.isArray(single.sale_samples) ? single.sale_samples.length : 0)) || 0,
        saleYearMin: Number(single.sale_year_min || 0) || null, saleYearMax: Number(single.sale_year_max || 0) || null,
      },
      divided: {
        floors: Array.isArray(divided.floors) ? divided.floors : [], floorCount: Number(divided.floor_count || 0),
        depositTotalMan: Number(divided.deposit_total_man || 0), rentTotalMan: Number(divided.rent_total_man || 0), annualRentMan: Number(divided.annual_rent_man || 0),
        model: divided.model || "", note: divided.note || "",
      },
      rentMarket: { available: rmAvailable, monthlyRentMan: rmMonthlyRentMan, monthlyDepositMan: rmMonthlyDepositMan, jeonseMan: rmJeonseMan, source: (rentMarket && rentMarket.source) || "" },
      /* [2026.12.29.9] 32번 — 직방 인근 층별 실호가(p.floorRent)를 층별 보증금·월세 배분에 직접 연동 */
      floorRent: (function (fr) {
        if (!fr || typeof fr !== "object" || !fr.available) return null;
        var frows = [];
        (Array.isArray(fr.rows) ? fr.rows : []).forEach(function (r0) {
          if (!r0) return;
          var g0 = String(r0.floor || "");
          if (["지하", "1층", "2층", "3층이상"].indexOf(g0) < 0) return;
          var n0 = Number(r0.sampleN || 0);
          var dp0 = Number(r0.depositPerPyeong), rp0 = Number(r0.rentPerPyeong);
          var hasDep0 = n0 > 0 && isFinite(dp0) && dp0 > 0;
          var hasRent0 = n0 > 0 && isFinite(rp0) && rp0 > 0;
          frows.push({
            floor: g0, label: r0.label || g0, sampleN: n0, noSample: !!r0.noSample,
            /* [2027.01.01.6] .72 4번 — 건물 탭 직방 층별 실호가(예상 보증금·월세)를 그래도 보관해 리모델링 '전'과 단일 출처로 쓴다 */
            areaM2: Number(r0.areaM2) || 0, pyeong: Number(r0.pyeong) || 0,
            estDeposit: Number(r0.estDeposit) || 0, estRent: Number(r0.estRent) || 0,
            depositPerPyeong: hasDep0 ? dp0 : 0, rentPerPyeong: hasRent0 ? rp0 : 0,
            depositPerM2: hasDep0 ? round2(dp0 / PY) : 0, rentPerM2: hasRent0 ? round2(rp0 / PY) : 0,
          });
        });
      /* [2027.01.01.6] .72 4번 — 건물 탭 floors: available 判定에 noSample 여부도 포함하기 위해 rows 가 있는지로 */
        return { available: true, mode: fr.mode || "", source: fr.source || "직방 상가·점포 임대 호가", basisTime: fr.basisTime || "", radius: Number(fr.radius || 0), rows: frows };
      })(parcel.floorRent || extra.floorRent || null),
      tradeCount: exact.length, similarCount: similar.length, actCount: actItems.length,
      baseRate: Number(rates || 0),
      office: { officeName: office.officeName || "", brokerName: office.brokerName || "", regNo: office.regNo || "", addr: office.addr || "", phone: office.phone || "" },
    };
    return d;
  }

  /* ══ [2027.01.01.18] .84 6번 — 통건물 다동(2동 이상) 단일 헬퍼 ══
     · bldDongs(D): 실데이터가 있는 동 목록(주건축물 + 부속건축물)
     · isMultiDong(D): 2동 이상
     · bldTotArea(D)/bldArchArea(D): 다동이면 필지 전체 합산(연면적·건축면적), 단동이면 기존 대표 1동 값 그대로
     (옛 캐시 응답처럼 합산 필드가 없으면 dongs 목록에서 직접 더한다) */
  function bldDongs(D) {
    var b = (D && D.bld) || {};
    var arr = Array.isArray(b.dongs) ? b.dongs : [];
    return arr.filter(function (x) {
      if (!x) return false;
      return (Number(x.total_area) || 0) + (Number(x.arch_area) || 0) + (Number(x.grnd_flr) || 0) + (Number(x.ugrnd_flr) || 0) > 0;
    });
  }
  function isMultiDong(D) { return bldDongs(D).length >= 2; }
  function bldTotArea(D) {
    var b = (D && D.bld) || {};
    if (isMultiDong(D)) {
      var s = Number(b.totalAreaSum) || 0;
      if (s > 0) return round2(s);
      var ss = 0; bldDongs(D).forEach(function (x) { ss += Number(x.total_area) || 0; });
      if (ss > 0) return round2(ss);
    }
    return Number(b.totArea) || 0;
  }
  function bldArchArea(D) {
    var b = (D && D.bld) || {};
    if (isMultiDong(D)) {
      var s = Number(b.archAreaSum) || 0;
      if (s > 0) return round2(s);
      var ss = 0; bldDongs(D).forEach(function (x) { ss += Number(x.arch_area) || 0; });
      if (ss > 0) return round2(ss);
    }
    return Number(b.archArea) || 0;
  }
  function demolitionCostMan(D) {
    var b = (D && D.bld) || {};
    if (!b.exists) return 0;
    var area = bldTotArea(D);
    if (!(area > 0)) return 0;
    return Math.round(area * demolitionUnitFor(b));
  }
  function demolitionUnitFor(bld) {
    if (!bld || !bld.exists || !((bld.totArea > 0) || (Number(bld.totalAreaSum) > 0))) return 0;
    var s = String(bld.strct || "");
    if (/철골/.test(s)) return 15;
    if (/철근|RC|SRC|콘크리트/.test(s)) return 12;
    if (/벽돌|조적/.test(s)) return 9;
    if (/목/.test(s)) return 6;
    return 10;
  }

  /* ── [2026.12.29.5] 용도지역 · 토지이음 행위제한 기반 건축 가능 용도 판별 ───────────────
     「건축법 시행령」 별표 1(시행 2026. 10. 6.) 용도 명칭 그대로 — 다가구주택(단독·통임대) /
     다세대주택(공동·분양 가능) / 오피스텔(업무시설·분양 가능)을 하나로 묶지 않는다. */
  var USE_DEFS = {
    neighborhood: { key: "neighborhood", name: "근린생활시설", label: "근린생활시설", floorUse: "상가", bcrFactor: 1.0, farFactor: 1.0, costFactor: 1.0, saleFactor: 1.0, rentFactor: 1.0, floorsMax: 8 },
    /* [2026.12.31.13] .59 5번 — 상가/상가주택 법정 용적률 상한 해제: farFactor 0.8 → 1.0, floorsMax 5 → 20 */
    shophouse:    { key: "shophouse",    name: "상가/상가주택", label: "상가/상가주택",  floorUse: "상가", bcrFactor: 1.0, farFactor: 1.0, costFactor: 1.04, saleFactor: 0.94, rentFactor: 1.0, floorsMax: 20 },
    dahouse:      { key: "dahouse",      name: "다가구주택",     label: "다가구주택(단독·통임대)", floorUse: "주택", bcrFactor: 1.0, farFactor: 1.0, costFactor: 1.06, saleFactor: 1.0, rentFactor: 1.0, floorsMax: 5 },
    dadase:       { key: "dadase",       name: "다세대주택",     label: "다세대주택(공동·분양 가능)", floorUse: "주택", bcrFactor: 1.0, farFactor: 1.0, costFactor: 1.06, saleFactor: 1.02, rentFactor: 1.0, floorsMax: 5 },
    officetel:    { key: "officetel",    name: "오피스텔",       label: "오피스텔(업무시설·분양 가능)", floorUse: "오피스텔", bcrFactor: 1.0, farFactor: 1.0, costFactor: 1.08, saleFactor: 1.02, rentFactor: 0.95, floorsMax: 20 },
    detached:     { key: "detached",     name: "단독주택",       label: "단독주택",       floorUse: "주택", bcrFactor: 1.0, farFactor: 0.7, costFactor: 1.0, saleFactor: 0.9, rentFactor: 1.0, floorsMax: 3 },
  };
  /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 배타 모드 단일 출처 모듈(modules/industrial_mode.js) ══
     · USE_DEFS.factory(공장 · 주차 350㎡당 1대) / USE_DEFS.warehouse(창고 · 주차 400㎡당 1대) 를 병합한다
     · 용도지역 게이트(공업=허용 · 자연녹지·생산녹지·계획관리·생산관리=조건부) · 주차기준 · 표준 단가를 모듈 하나에 둔다 */
  function indMod() { return global.IndustrialMode || null; }
  (function () {
    var IM = indMod();
    if (IM && IM.USE_DEFS) Object.keys(IM.USE_DEFS).forEach(function (k) { if (!USE_DEFS[k]) USE_DEFS[k] = IM.USE_DEFS[k]; });
  })();
  function isIndustrialUseKey(k) { var IM = indMod(); return !!(IM && IM.isIndustrialUse(k)); }
  var USE_ACT_PATTERNS = {
    neighborhood: [/근린생활시설/, /근린생활/],
    shophouse: [/근린생활시설/, /근린생활/, /단독주택/],
    dahouse: [/단독주택/, /다가구주택/],
    dadase: [/공동주택/, /다세대주택/, /연립주택/],
    /* [2026.12.30.4] .39 — 종전 /업무시설/ 은 일반 업무시설(사무소·금융업소)만 가능한 필지에서도 오피스텔을 걸어 들어가게 했다.
       오피스텔은 토지이음 항목 이름이 '오피스텔'인 것만 정확 매칭한다. */
    officetel: [/오피스텔/],
    detached: [/단독주택/],
  };
  function actItemsOf(D) { return (D && Array.isArray(D.actItems)) ? D.actItems : []; }
  function actNormStatus(s) {
    s = String(s || "").toLowerCase();
    if (s === "allowed" || s === "가능" || s === "o") return "allowed";
    if (s === "conditional" || s === "조건부") return "conditional";
    if (s === "blocked" || s === "불가" || s === "x") return "blocked";
    return "";
  }
  function actMatchesFor(actItems, patterns) {
    var out = [];
    (actItems || []).forEach(function (a) {
      if (!a) return;
      var nm = String(a.name || ""), cat = String(a.category || "");
      var hit = (patterns || []).some(function (re) { return re.test(nm) || re.test(cat); });
      if (!hit) return;
      var s = actNormStatus(a.status);
      if (s) out.push({ name: nm, status: s, text: String(a.text || "") });
    });
    return out;
  }
  function actStatusFor(actItems, patterns) {
    var ms = actMatchesFor(actItems, patterns);
    if (!ms.length) return "";
    if (ms.some(function (x) { return x.status === "allowed"; })) return "allowed";
    if (ms.some(function (x) { return x.status === "conditional"; })) return "conditional";
    return "blocked";
  }
  /* 용도지역 폴백 규칙 — 토지이음 행위제한 자료가 없거나 매칭 항목이 없을 때
     [2026.12.30.4] .39 — 법제처 「국토의 계획 및 이용에 관한 법률 시행령」 별표 4·5·6(시행 2026. 12. 3.) 기준:
       · 제1종일반주거(별표 4 제2호자목): 오피스텔 = 도시·군계획조례가 정하는 바에 의하여 4층 이하·바닥면적 합계 3,000㎡ 미만 → '조례 조건부'
       · 제2종일반주거(별표 5 제2호아목): 오피스텔·금융업소·사무소 = 조례 조건부 · 바닥면적 합계 3,000㎡ 미만
       · 제3종일반주거(별표 6 제2호아목): 업무시설 = 조례 조건부 · 바닥면적 합계 3,000㎡ 이하
       · 준주거·상업지역은 별표 7('건축할 수 없는 건축물')에 오피스텔 제한이 없다 → 원칙 허용 */
  function zoneAllowsUse(zone, key) {
    var z = String(zone || "").replace(/\s+/g, "");
    /* [2027.01.01.17] .83 2번 — 공장/창고: 공업지역(허용) · 자연녹지·생산녹지·계획관리·생산관리(조건부)만, 주거·상업지역 등은 불가(미노출) */
    var IMz = indMod();
    if (IMz && IMz.isIndustrialUse(key)) return IMz.zoneAllowed(zone, key);
    if (!z) return { ok: true, source: "zone_unknown", reason: "용도지역 미확인 — 관할 구청 확인 필요" };
    var isResOnly = /제1종전용주거|제2종전용주거/.test(z);
    var isGeneral1 = /제1종일반주거/.test(z);
    var isGeneral2 = /제2종일반주거/.test(z);
    var isGeneral3 = /제3종일반주거/.test(z);
    var isJun = /준주거/.test(z);
    var isComm = /일반상업|근린상업|중심상업|유통상업/.test(z);
    var isIndustrial = /전용공업|일반공업|준공업/.test(z);
    var isGreen = /보전관리|생산관리|계획관리|농림|자연녹지|자연환경/.test(z);
    if (isComm || isJun) {
      if (key === "officetel" || key === "neighborhood" || key === "shophouse") return { ok: true, source: "zone", reason: z + " — 업무·상업·근린생활 용도 허용" };
      return { ok: true, source: "zone", reason: z + " — 주거·상업 복합 용도 허용" };
    }
    if (isIndustrial) {
      if (key === "neighborhood" || key === "shophouse") return { ok: true, source: "zone", reason: z + " — 근린생활 등 일부 허용(세부 제한 확인)" };
      return { ok: false, source: "zone", reason: z + " — 주거·업무 용도 제한(조례·세부 기준 확인)" };
    }
    /* [2027.01.01.1] .67 E7 — 국토계획법 시행령 별표 20(계획관리지역): 4층 이하 건축물·단독주택·다세대(아파트 제외)·제1종근생 등 건축 가능,
       건축할 수 없는 건축물 = 4층 초과·아파트·업무시설(오피스텔 포함) 등. 종전에는 주거 전체를 차단하는 오차단이었다. */
    if (/계획관리지역/.test(z)) {
      if (key === "officetel") return { ok: false, source: "zone", reason: z + " — 업무시설(오피스텔) 불가(국토계획법 시행령 별표 20)" };
      if (key === "neighborhood" || key === "shophouse" || key === "detached" || key === "dahouse" || key === "dadase")
        return { ok: true, source: "zone", status: "conditional", reason: z + " — 4층 이하 주택·다세대·제1종근린생활 허용(아파트·업무시설 불가 · 국토계획법 시행령 별표 20 — 조례 확인)" };
      return { ok: true, source: "zone", status: "conditional", reason: z + " — 4층 이하 건축물 허용(별표 20 · 조례 확인)" };
    }
    if (isGreen) {
      if (key === "neighborhood" || key === "detached" || key === "dahouse") return { ok: true, source: "zone", status: "conditional", reason: z + " — 일부 허용 가능(국토계획법 시행령 별표 21·조례 확인)" };
      return { ok: false, source: "zone", reason: z + " — 원칙 제한(국토계획법 시행령 별표 21·조례 확인)" };
    }
    if (isResOnly) {
      /* [2027.01.01.1] .67 E7 — 전용주거지역 다가구·연립·다세대는 국토계획법 시행령 별표 2·3 '도시·군계획조례가 정하는 바에 의하여 건축할 수 있는 건축물' → 조례 조건부 */
      if (key === "dahouse" || key === "detached" || key === "dadase") return { ok: true, source: "zone", status: "conditional", reason: z + " — 조례 조건부: 도시·군계획조례가 정하는 바에 의하여 건축 가능(국토계획법 시행령 별표 2·3)" };
      return { ok: false, source: "zone", reason: z + " — 상업·업무·근린생활 불가(전용주거지역)" };
    }
    if (isGeneral1) {
      if (key === "dahouse" || key === "detached" || key === "dadase") return { ok: true, source: "zone", reason: z + " — 단독·공동주택 허용" };
      if (key === "shophouse" || key === "neighborhood") return { ok: true, source: "zone", reason: z + " — 근린생활 일부 허용(조건부)" };
      if (key === "officetel") return { ok: true, source: "zone", status: "conditional", reason: z + " — 조례 조건부: 4층 이하·바닥면적 합계 3,000㎡ 미만 오피스텔(국토계획법 시행령 별표 4 제2호자목)" };
      return { ok: false, source: "zone", reason: z + " — 상업·업무 용도 불가" };
    }
    if (isGeneral2) {
      if (key === "officetel") return { ok: true, source: "zone", status: "conditional", reason: z + " — 조례 조건부: 바닥면적 합계 3,000㎡ 미만 오피스텔(국토계획법 시행령 별표 5 제2호아목)" };
      return { ok: true, source: "zone", reason: z + " — " + USE_DEFS[key].name + " 허용" };
    }
    if (isGeneral3) {
      if (key === "officetel") return { ok: true, source: "zone", status: "conditional", reason: z + " — 조례 조건부: 바닥면적 합계 3,000㎡ 이하 업무시설(국토계획법 시행령 별표 6 제2호아목)" };
      return { ok: true, source: "zone", reason: z + " — " + USE_DEFS[key].name + " 허용" };
    }
    return { ok: true, source: "zone", reason: z + " — 상업·주거 용도 허용(조례 확인)" };
  }
  function useAllowed(D, key) {
    var def = USE_DEFS[key];
    if (!def) return { ok: false, reason: "알 수 없는 용도", source: "none" };
    var zone = (D && D.zone) || "";
    var acts = actMatchesFor(actItemsOf(D), USE_ACT_PATTERNS[key] || []);
    var st = "";
    if (acts.length) {
      if (acts.some(function (x) { return x.status === "allowed"; })) st = "allowed";
      else if (acts.some(function (x) { return x.status === "conditional"; })) st = "conditional";
      else st = "blocked";
    }
    if (st === "blocked") return { ok: false, source: "act", status: st, acts: acts, reason: "토지이음 행위제한 — " + def.name + " 불가" };
    if (st === "allowed") return { ok: true, source: "act", status: st, acts: acts, reason: "토지이음 행위제한 가능 · " + zone };
    if (st === "conditional") {
      /* [2026.12.30.4] .39 — △(조건부)는 조건부 배지 + 제한 사유를 대안에 명시한다
         [2026.12.30.5] .40 — 요약 문구(reason)에는 condText 를 붙이지 않고 [자세히 보기] 목록으로만 보여 준다 */
      var condTxt = acts.map(function (x) { return x.text || (x.name + " 조건부"); }).join(" / ");
      return { ok: true, source: "act", status: st, acts: acts, condText: condTxt, reason: "토지이음 행위제한 조건부(△) · " + zone };
    }
    var zr = zoneAllowsUse(zone, key);
    return { ok: zr.ok, source: zr.source, status: zr.status || "", reason: zr.reason };
  }
  /* [2026.12.30.5] .40 — 토지이음 △(조건부) 항목을 대안별·항목별 목록으로 정리. 화면에는 '조건부 N개 · 자세히 보기' 토글만 보이고 클릭해야 목록이 열린다 */
  function condItemsOf(c) {
    var out = [];
    var acts = (c && c.allowed && Array.isArray(c.allowed.acts)) ? c.allowed.acts : [];
    acts.forEach(function (a) {
      if (!a || String(a.status || "") !== "conditional") return;
      var nm = String(a.name || "").trim(), tx = String(a.text || "").trim();
      if (tx === "조건부") tx = "";
      if (nm && tx) out.push(nm + " — " + tx);
      else if (nm || tx) out.push(nm || tx);
    });
    /* [2027.01.01.17] .83 2번 — 용도지역 조건부(공장/창고 등)는 actItems 항목이 없어 condText를 그대로 목록으로 보여 준다 */
    if (!out.length) {
      var ct0 = String((c && c.condText) || (c && c.allowed && c.allowed.condText) || "").trim();
      if (ct0) out.push(ct0);
    }
    return out;
  }
  /* [2026.12.30.4] .39 — 오피스텔 실무 추천 하한(2026-12-30 전국 1,402동·용도지역 250동 실조사 기반 사용자 확정)
     용도지역: 상업·준주거(준공업 예외 허용) / 예상 층수: 지상 10층 이상 / 대지면적: 500㎡ 이상 */
  function officetelFloor(D) {
    var D2 = D || {};
    var zone = String(D2.zone || "").replace(/\s+/g, "");
    var zoneOk = /일반상업|근린상업|중심상업|유통상업|상업지역|준주거|준공업/.test(zone);
    var floorsPlanned = Math.max(1, Math.round(Number(D2.estFloorRound || D2.floorRatio || 3)));
    var floorsOk = floorsPlanned >= 10;
    var landOk = Number(D2.landAreaM2 || 0) >= 500;
    var reasons = [];
    if (!zoneOk) reasons.push("용도지역 " + (zone || "미확인") + " — 상업·준주거(준공업 예외) 아님");
    if (!floorsOk) reasons.push("예상 " + floorsPlanned + "층 — 10층 이상 아님");
    if (!landOk) reasons.push("대지 " + (Number(D2.landAreaM2 || 0)) + "㎡ — 500㎡ 미만");
    return { ok: zoneOk && floorsOk && landOk, zoneOk: zoneOk, floorsOk: floorsOk, landOk: landOk, floorsPlanned: floorsPlanned, reasons: reasons };
  }

  /* ══ [2026.12.30.7] .42 — 지하1층 상가·근생 조건부 추천 (법제처 원문 기준) ══════════════
     · 「건축법」 제53조 제2항(신설 2023.12.26 · 현행 시행 2026.11.12) — 단독·공동주택 지하층 거실(반지하) 원칙 금지(조례 예외 있음) → 다가구·다세대 지하 주거는 추천 제외
     · 「건축법 시행령」 제119조 제1항 제4호·제9호(2026.11.12) — 지하층은 용적률·층수 산입 제외
     · 「건축법 시행령」 제34조 제2항 제5호 — 지하 거실 바닥면적 200㎡ 이상 → 직통계단 2개소 이상 의무(공사비 반영)
     · 「건축법 시행령」 제35조 — 5층 이상·지하 2층 이하 층은 피난계단·특별피난계단 설치 의무(일부 예외). 본 앱은 리스크 안내상 지하 2층 이상 기본 추천 제외
     실무: 상업·준주거지역(또는 토지이음 근생 허용) 필지에서 지하1층 상가·근생을 옵션(추천)으로 올린다.
     굴착·방수 공사비는 지상 대비 약 1.2~1.3배 가산, 임대료는 floorRent 지하 계수(0.35) 연동. */
  var B1_SHOP_COST_FACTOR = 1.25;
  var B1_SHOP_RENT_COEF = 0.35;
  var B1_STAIR_COST_MAN = 3000;
  var B1_HEIGHT_M = 3.6;
  var B1_STAIR_AREA_M2 = 200;
  function basementShopAllowed(D) {
    D = D || {};
    var z = String(D.zone || "").replace(/\s+/g, "");
    var zoneOk = /일반상업|근린상업|중심상업|유통상업|상업지역|준주거|준공업/.test(z);
    var actOk = false;
    try { actOk = !!(useAllowed(D, "neighborhood").ok || useAllowed(D, "shophouse").ok); } catch (e) { actOk = false; }
    return { ok: !!(zoneOk || actOk), zoneOk: zoneOk, actOk: actOk,
      reason: zoneOk ? "상업·준주거(준공업) 지역 — 지하 상가·근생 허용" : (actOk ? "토지이음 행위제한 — 근린생활 허용" : "상업·준주거 지역이 아니어서 지하 상가·근생 기본 추천 제외") };
  }
  function basementRentFor(D, b1AreaM2, b1AreaPy, rentFactor) {
    var fr = (D && D.floorRent && D.floorRent.available) ? D.floorRent : null;
    var row = null;
    if (fr && Array.isArray(fr.rows)) row = fr.rows.filter(function (r) { return r && String(r.floor) === "지하"; })[0] || null;
    var rent = 0, dep = 0, basis = "";
    if (row && Number(row.sampleN || 0) > 0 && Number(row.rentPerPyeong || 0) > 0) {
      rent = Math.round(Number(row.rentPerPyeong) * b1AreaPy);
      dep = Number(row.depositPerPyeong || 0) > 0 ? Math.round(Number(row.depositPerPyeong) * b1AreaPy) : 0;
      basis = "직방 인근 지하층 실호가(표본 " + row.sampleN + "건) 연동";
    } else {
      var ry = (D && D.rentYield) || {};
      if (ry.available && Number(ry.unitRentManPy) > 0) rent = Math.round(Number(ry.unitRentManPy) * b1AreaPy * (rentFactor || 1) * B1_SHOP_RENT_COEF);
      if (ry.available && Number(ry.unitDepositManPy) > 0) dep = Math.round(Number(ry.unitDepositManPy) * b1AreaPy * (rentFactor || 1) * B1_SHOP_RENT_COEF);
      basis = "상가 지하 임대료 계수 " + B1_SHOP_RENT_COEF + " 적용(직방 지하층 실호가 표본 없음)";
    }
    return { rentMan: rent, depositMan: dep, basis: basis, sampleRow: !!row };
  }

  /* ── 철거·신축 추천안 1안 + 대안 2~4안 (건축 가능 용도만) ─────────────── */
  /* [2026.12.30.9] .44 — 2번: 기본 추천 층수 = ceil(법정 용적률 ÷ 법정 건폐율) (유형별 floorsMax 안전 범위·일조권 후퇴 안에서)
     [2026.12.31.13] .59 5번 — 상가/상가주택도 floorsMax 20 · farFactor 1.0 → 용도지역 법정 용적률까지 정상 설계
     [2026.12.31.20] .66 — 다가구·다세대 floorsMax 5 = 주거 4개 층 + 1층 필로티(「건축법 시행령」 별표 1 단서로 주택 층수에서 제외) */
  /* [2027.01.01.1] .67 C4 — 다가구·다세대 필로티(주차) 확정 가능 시 추천 상한 = HOUSE_FLOOR_CAP+1(지상 5층 = 필로티 1 + 주거 4)
     · 「건축법 시행령」 별표 1 단서(2026.11.12 시행): 1층 전부·일부를 필로티로 해 주차장으로 쓰고 나머지를 주택 외 용도로 쓰면 그 층은 주택 층수에서 제외.
     · 대지 100㎡ 이상·폭 7m 이상에서 1층 필로티 실배치가 1대 이상 가능하면 필로티 설계를 전제로 5층을 추천한다. */
  function housePilotisRecommendable(D, def) {
    var key = String((def && def.key) || "");
    if (key !== "dahouse" && key !== "dadase") return false;
    /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(예: 제1종일반·자연녹지 4층 이하)이 있으면
       필로티 1층도 층수에 포함(법제처 25-0061) → 필로티+주거 4층(지상 5층) 추천 불가 */
    var zCap = zoneMaxFloors(D && D.zone, key);
    if (zCap != null && zCap < HOUSE_FLOOR_CAP + 1) return false;
    var dims = siteDims(D || {});
    if (!(dims.land >= 100) || !(dims.short >= 7)) return false;
    var bcr = legalBcrOf(D, def);
    if (!(bcr > 0)) return false;
    var fp = dims.land * bcr / 100;
    try {
      var det = pilotisCapacityDetails(D, fp, 8);
      if (!(det && Number(det.count) >= 1)) return false;
      /* 5층(필로티 1 + 주거 4)이 실제로 필로티 모드로 유지되는지 확인 — 주차·층수 제한으로 4층으로 되돌아가면 5층을 추천하지 않는다 */
      var prof = floorProfileFor(def.name);
      var stub = { key: def.key, useKey: def.key, name: def.name, label: def.label, floorHeightM: prof.typical, firstFloorH: prof.first, floors: HOUSE_FLOOR_CAP + 1, floorsMax: def.floorsMax };
      var pp = parkingPlan(D, stub, { floors: HOUSE_FLOOR_CAP + 1, setbackOn: true, floorUses: null, basementShop: false });
      return !!(pp && Number(pp.floors) === HOUSE_FLOOR_CAP + 1 && isPilotisMode(pp.mode));
    } catch (e) { return false; }
  }
  function recommendedFloors(D, def, ratioFloors) {
    D = D || {}; def = def || {};
    /* [2027.01.01.16] .82 1번 — 유형별 상한과 용도지역 법정 층수 상한 중 더 엄격한 값 */
    var zCapR = zoneMaxFloors(D.zone, def.key);
    var maxDef = def.floorsMax || 20;
    if (zCapR != null) maxDef = Math.min(maxDef, zCapR);
    var fl = Math.max(2, Math.min(Math.max(ratioFloors, 2), maxDef));
    /* C4 — 필로티 확정 가능한 다가구·다세대는 ratioFloors ≥ 4면 주거 4개 층 + 필로티 1층 = 지상 5층 추천
       (용도지역 상한이 4층 이하면 housePilotisRecommendable 이 false → 4층 유지) */
    if ((def.key === "dahouse" || def.key === "dadase") && ratioFloors >= HOUSE_FLOOR_CAP && housePilotisRecommendable(D, def)) {
      fl = Math.min(Math.max(fl, HOUSE_FLOOR_CAP + 1), def.floorsMax || (HOUSE_FLOOR_CAP + 1));
      if (!zoneAppliesSetback(D.zone)) return fl;
    }
    if (!zoneAppliesSetback(D.zone)) return fl;
    var prof = floorProfileFor(def.name);
    for (var n = fl; n > 2; n--) {
      var plate = rebuildPlate(D, n, def);
      if (plate.pending) return n;
      var hs = [];
      for (var i = 0; i < n; i++) hs.push(i === 0 ? prof.first : prof.typical);
      var seq = setbackPlateAreas(D, plate.floorAreaRaw, hs, true, { useKey: def.key });
      var top = seq[seq.length - 1];
      if (top && top.areaRaw >= 0.25 * plate.floorAreaRaw) return n;
    }
    return 2;
  }
  /* ══ [2027.01.01.13] .79 1번 — 최적 층수 자동 설계 + 신축 대안 입력 단일 출처 ══════════════════
     · .74: 법정 가능 층수 범위(2층 ~ 법정 최대층 · 다가구/다세대는 「건축법 시행령」 별표 1 상한 4층(필로티 시 5층))을
       스캔해 가장 수익률이 높은 층수(임대형 = 실제 보유 순수익률, 분양형 = 분양 마진)를 기본 설계로 쓴다.
     · .79: 스캔이 실제 화면에서 사용자가 [ − ] [ ＋ ] 로 층수를 바꿨을 때와 완전히 같은 경로·입력
       (buildRebuildCase → rebuildFloorInput → calcRebuild)을 쓰도록 단일 출처화했다.
     · 사용자는 언제든 [ − ] [ ＋ ] 로 층수를 수동 변경할 수 있다(이 스캔은 초기 기본값에만 관여). */
  var _optFloorMemo = { sig: "", map: {} };
  function _optFloorSig(D, def, tgt) {
    var ry = (D && D.rentYield) || {}, rs = (D && D.rsrc) || {}, bld = (D && D.bld) || {};
    /* 대상(target) · 유형(def.key) · 건폐율/용적률 · 추정시세 · 실거래/임대 시그니처를 모두 포함 — 낡은 캐시가 섞이지 않는다 */
    return [D && D.pnu, D && D.landAreaM2, D && D.zone, D && D.bcrPct, D && D.farPct, D && D.estTotalMan, D && D.landEstMan,
      D && D.costMidMan, D && D.costUnitPyLow, D && D.costUnitPyHigh, D && D.baseRate,
      ry.unitRentManPy, ry.unitDepositManPy, ry.available ? 1 : 0, ry.gfaPyeong, ry.yieldPct, ry.sampleN,
      rs.saleTotalMan, rs.saleUnitManPy, rs.saleSampleN, rs.saleBasis,
      bld.exists ? 1 : 0, bld.totArea, bld.strct,
      (def && def.key), (def && def.costFactor), (def && def.saleFactor), (def && def.rentFactor), (def && def.floorsMax),
      tgt].join("|");
  }
  /* 신축 대안 객체 생성 공통 컨텍스트 — recommendCases 와 optimalFloorCurve(검증·테스트)가 공유 */
  function rebuildCaseContext(D) {
    D = D || {};
    return {
      D: D,
      zone: String(D.zone || ""),
      land: Number(D.landAreaM2 || 0) || 1,
      unitCostMid: (D.costMidMan > 0 && D.gfaPyeong > 0) ? D.costMidMan / D.gfaPyeong : ((D.costUnitPyLow + D.costUnitPyHigh) / 2 || 675),
      rentUnit: D.rentYield && D.rentYield.available ? D.rentYield.unitRentManPy : 0,
      depUnit: D.rentYield && D.rentYield.available ? D.rentYield.unitDepositManPy : 0,
      landMan: Number(D.landEstMan || 0) || Math.round(Number(D.estTotalMan || 0) * 0.8),
      /* [2026.12.31.10] .56 — 대안 카드의 대출 개요도 공통 LoanDefaults 정책(기본 70% · base+1.0/+1.5%p) 단일 출처 */
      lpol: loanDefaults().policyFor("buyer", D.baseRate),
      demoMan: demolitionCostMan(D),   /* [2027.01.01.18] .84 6번 — 다동이면 모든 동 연면적 합계 기준 */
      pilotisCache: {},
    };
  }
  /* 카드의 기본 설계로 실제 주차 방식이 필로티로 잡히는지 미리 계산 — 필로티 면(전체·부분) 연면적 제외(E3)를 카드에도 같은 식으로 적용 */
  function cardPilotisFor(ctx, def, floors, prof) {
    var D = ctx.D;
    var ck = def.key + "|" + floors;
    if (ctx.pilotisCache[ck]) return ctx.pilotisCache[ck];
    var out = { mode: "none", rearM2: 0 };
    try {
      var stub = { key: def.key, useKey: def.key, name: def.name, label: def.label, floorHeightM: prof.typical, firstFloorH: prof.first, floors: floors, bcrPct: 0, farPct: 0, floorsMax: def.floorsMax };
      /* rebuildDefaults 와 같은 기본 입력(지하1층 상가·근생 자동 ON — 상가·상가주택·오피스텔)으로 계산해야 카드와 실제 선택 값이 일치 */
      var defIns = { floors: floors, setbackOn: true, floorUses: null,
        basementShop: !!(basementShopAllowed(D).ok && (def.key === "shophouse" || def.key === "officetel")) };
      var pp = parkingPlan(D, stub, defIns);
      if (pp && isPilotisMode(pp.mode)) {
        if (pp.partialPilotis && pp.partialPilotis.applies) out = { mode: "partial", rearM2: Number(pp.partialPilotis.rearPilotisAreaM2) || 0, pp: pp };
        else out = { mode: "full", rearM2: 0, pp: pp };
      }
    } catch (e) { out = { mode: "none", rearM2: 0 }; }
    ctx.pilotisCache[ck] = out;
    return out;
  }
  function applyCardExclusionTo(seq, pxi) {
    if (!seq || !seq.length) return 0;
    var ex0 = 0;
    if (pxi.mode === "full") ex0 = Number(seq[0].areaRaw) || 0;
    else if (pxi.mode === "partial") ex0 = Math.min(pxi.rearM2, Number(seq[0].areaRaw) || 0);
    seq[0].excludedRaw = ex0; seq[0].gfaRaw = Math.max(0, (Number(seq[0].areaRaw) || 0) - ex0);
    for (var i = 1; i < seq.length; i++) { seq[i].excludedRaw = 0; seq[i].gfaRaw = Number(seq[i].areaRaw) || 0; }
    return ex0;
  }
  /* 신축 대안 객체 생성 단일 출처 — old recommendCases 내부 mk 와 동일 계산식을 그대로 옮긴 것 */
  function buildRebuildCase(ctx, def, key, tag, reason, floors) {
    var D = ctx.D, zone = ctx.zone, land = ctx.land, unitCostMid = ctx.unitCostMid, lpol = ctx.lpol, demoMan = ctx.demoMan;
    var rentUnit = ctx.rentUnit, depUnit = ctx.depUnit, landMan = ctx.landMan;
    var costFactor = def.costFactor || 1, saleFactor = def.saleFactor || 1, rentFactor = def.rentFactor || 1;
    floors = Math.max(1, Math.round(floors));
    /* [2026.12.30.9] .44 — 2번: 최대 용적률 고정 방식(법정 건폐율·용적률) + 일조권 후퇴 면적 반영
       [2027.01.01.1] .67 E3 — 카드의 주차 방식이 필로티(전체·부분)면 필로티 면적을 용적률 산정 연면적에서 제외 */
    var prof = floorProfileFor(def.name);
    var pxi = cardPilotisFor(ctx, def, floors, prof);
    var plate;
    if (pxi.mode === "full" && floors > 1) plate = rebuildPlatePilotis(D, floors, def, { full: true });
    else if (pxi.mode === "partial" && pxi.rearM2 > 0) plate = rebuildPlatePilotis(D, floors, def, { rearM2: pxi.rearM2 });
    else plate = rebuildPlate(D, floors, def);
    var hs = [];
    for (var hi0 = 0; hi0 < floors; hi0++) hs.push(hi0 === 0 ? prof.first : prof.typical);
    var seq0 = setbackPlateAreas(D, plate.floorAreaRaw, hs, zoneAppliesSetback(zone), { useKey: def.key });
    var cardExcl = applyCardExclusionTo(seq0, pxi);
    var gfa = pxi.mode === "none" ? sumPlateAreas(seq0) : sumGfaAreas(seq0);
    if (!(gfa > 0)) gfa = plate.gfaM2;
    var footprint = seq0.length ? round1(seq0[0].areaRaw) : plate.floorAreaM2;
    /* 카드 계산을 기본 입력의 실제 parkingPlan 결과(층고·일조 후퇴 포함)와 일치시킨다 */
    if (pxi.mode !== "none" && pxi.pp) {
      if (Number(pxi.pp.gfaM2) > 0) gfa = Number(pxi.pp.gfaM2);
      if (Number(pxi.pp.footprintM2) > 0) footprint = Number(pxi.pp.footprintM2);
      if (pxi.pp.envelope && pxi.pp.envelope.floors && pxi.pp.envelope.floors.length === floors) seq0 = pxi.pp.envelope.floors.slice();
      cardExcl = Number(pxi.pp.envelope && pxi.pp.envelope.pilotisExcludedM2) || cardExcl;
    }
    var bcrPct = round1(footprint / land * 100);
    var farPct = round1(gfa / land * 100);
    var gfaPy = gfa / PY;
    /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 모드: 건축비는 한국부동산원 「2025년도 건물신축단가표」 공장 348.2만원/평 · 창고 284.6만원/평
       (참고 추정치 — 공장·창고 실거래 건축비 표본 없음). 상가·주택 기본 단가(600~750만원/평)나 직방 상가 호가는 쓰지 않는다. ══ */
    var isIndCase = !!(def.industrial && indMod());
    var unitCostUse = isIndCase ? Number(def.standardCostManPy) || unitCostMid : (unitCostMid * costFactor);
    var cc = Math.round(gfaPy * unitCostUse);
    var design = Math.round(cc * 0.055);
    var contingency = Math.round(cc * 0.03);
    var months = floors <= 3 ? 10 : (floors <= 5 ? 14 : (floors <= 7 ? 18 : 24));
    var landLoan = Math.round(landMan * lpol.rebuild.landLoanLtv / 100);
    var bldLoan = Math.round(cc * lpol.rebuild.bldLoanRatio / 100);
    var interest = Math.round(landLoan * lpol.rebuild.landLoanRate / 100 * months / 12 + bldLoan * lpol.rebuild.bldLoanRate / 100 * months / 12 * 0.5);
    var total = landMan + cc + demoMan + design + contingency + interest;
    /* 공장/창고 임대료 — 공개 임대 실거래·호가 없음 → 실거래 기반 매각가 × 참고 환원율 4.5% 역산 '참고 추정치'(IndustrialMode 단일 출처) */
    var monthly = isIndCase ? indMod().assumedMonthlyRentForGfa(D, def.key, gfaPy) : (rentUnit > 0 ? Math.round(rentUnit * gfaPy * rentFactor) : 0);
    var deposit = isIndCase ? 0 : (depUnit > 0 ? Math.round(depUnit * gfaPy * rentFactor) : 0);
    /* [2026.12.31.6] .52 15번 — 대안 카드 매각가도 SaleValueEstimator 단일 출처(×0.75·구축 단순 비례식 삭제) */
    var saleEstMk = new global.SaleValueEstimator(D).estimate({
      useKey: def.key, name: def.name, floors: floors, gfaM2: gfa, gfaPyeong: gfaPy,
      floorUses: null, floorAreasM2: seq0.map(function (x) { return Number(x.gfaRaw != null ? x.gfaRaw : (x.areaRaw != null ? x.areaRaw : x.areaM2)) || 0; }),
      monthlyRentMan: monthly, depositMan: deposit, households: null,
    });
    var sale = Math.round(Number(saleEstMk.saleValueMan) || 0);
    var annual = monthly * 12;
    var profit = sale > 0 ? sale - total : null;
    var equity = total - landLoan - bldLoan;
    return {
      key: key, useKey: def.key, name: def.name, nameLabel: def.label, tag: tag, reason: reason, bcrPct: bcrPct, farPct: farPct, floors: floors,
      pilotisExcludedM2: round1(cardExcl), pilotisMode: pxi.mode,
      legalBcrPct: plate.legalBcrPct, legalFarPct: plate.legalFarPct,
      bcrRatioPct: plate.legalBcrPct > 0 ? round1(bcrPct / plate.legalBcrPct * 100) : null,
      farRatioPct: plate.legalFarPct > 0 ? round1(farPct / plate.legalFarPct * 100) : null,
      floorAreaM2: round1(plate.floorAreaRaw), maxFootprintM2: plate.maxFootprintM2, maxGfaM2: plate.maxGfaM2,
      costFactor: costFactor, rentFactor: rentFactor, baseUnitManPy: Math.round(isIndCase ? unitCostUse : unitCostMid),
      floorHeightM: prof.typical, firstFloorH: prof.first, heightM: buildingHeight(def.name, prof.typical, floors),
      footprintM2: footprint, gfaM2: gfa, gfaPyeong: round1(gfaPy),
      costUnitManPy: Math.round(unitCostUse), industrial: isIndCase,
      constructionMan: cc, demolitionMan: demoMan, designMan: design, contingencyMan: contingency,
      periodMonths: months, landLoanMan: landLoan, bldLoanMan: bldLoan, interestMan: interest,
      totalProjectCostMan: total, equityMan: Math.max(0, equity),
      saleValueMan: sale, monthlyRentMan: monthly, depositMan: deposit, annualRentMan: annual,
      profitMan: profit, marginPct: profit != null && total > 0 ? round1(profit / total * 100) : null,
      RoePct: profit != null && equity > 0 ? round1(profit / equity * 100) : null,
      yocPct: annual > 0 && total > 0 ? round1(annual / total * 100) : null,
      paybackYears: annual > 0 ? round1(total / annual) : null,
    };
  }
  /* 추천 층수 스캔이 올라갈 수 있는 최대 층수 — 화면 [ ＋ ] 버튼(층별 정보 컨트롤)과 같은 기준 */
  function rebuildScanMaxFloors(D, def) {
    var hInfo = null;
    try { hInfo = houseLegalInfo(D || {}, def || {}); } catch (eH) { hInfo = null; }
    /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(모듈 ZoneFloorRules)을 스캔 상한에도 적용 */
    var zCapS = zoneMaxFloors(D && D.zone, def && def.key);
    if (hInfo && hInfo.active) {
      var hMax = Math.max(2, Math.min(20, HOUSE_FLOOR_CAP + (housePilotisRecommendable(D || {}, def || {}) ? 1 : 0)));
      return zCapS != null ? Math.max(1, Math.min(hMax, zCapS)) : hMax;
    }
    var bcr = 0, far = 0;
    try { bcr = Number(legalBcrOf(D || {}, def || {})) || 0; far = Number(legalFarOf(D || {}, def || {})) || 0; } catch (eL) { bcr = 0; far = 0; }
    if (!(bcr > 0)) bcr = Number(D && D.bcrPct) || 0;
    if (!(far > 0)) far = Number(D && D.farPct) || 0;
    var maxLegal = Math.max(1, Math.ceil(far / Math.max(1, bcr) - 1e-9));
    var maxF = Math.max(2, Math.min(20, maxLegal + 2));
    if (zCapS != null) maxF = Math.max(1, Math.min(maxF, zCapS));
    return maxF;
  }
  /* 신축 대안 기본 입력 단일 출처 — 화면 대안 전환·층수 ± 버튼·추천 층수 스캔이 모두 이 함수를 쓴다 */
  function rebuildCaseInput(D, c, target) {
    var tgt = (target === "owner") ? "owner" : "buyer";
    var ins = rebuildDefaults(D, [c], { target: tgt });
    ins._target = tgt; ins.caseKey = c.key; ins.floors = c.floors;
    ins.demolitionMan = c.demolitionMan; ins.constructionMan = c.constructionMan;
    ins.months = c.periodMonths; ins.saleValueMan = c.saleValueMan; ins.monthlyRentMan = c.monthlyRentMan; ins.depositMan = c.depositMan;
    ins.floorHeightM = c.floorHeightM; ins.floorUses = null; ins.floorFacilities = null; ins._touched = {};
    return ins;
  }
  /* 층수 변경 사이드이펙트 — 연면적·신축비·매각가·월세 자동값을 같은 식으로 다시 계산(사용자 직접 수정값은 유지) */
  function applyRebuildFloorSideEffects(D, cases, ins, c) {
    var changed = [];
    if (!D || !ins || !c) return changed;
    if (!ins._touched) ins._touched = {};
    var touched = ins._touched;
    ensureFloorUses(D, cases || [c], ins);
    var floors = clamp(Math.round(Number(ins.floors) || c.floors || 1), 1, 20);
    var gfa = rebuildGfaFor(D, c, ins, floors);
    var gfaPy = gfa / PY;
    if (!touched.constructionMan) {
      ins.constructionMan = Math.round(gfaPy * (Number(c.costUnitManPy) || 0));
      changed.push("constructionMan");
    }
    /* [2027.01.01.17] .83 2번 — 공장/창고: 층수 변경 시 매각가·임대료도 같은 기준(실거래 표본 → 없으면 표준 단가 참고 추정치)으로 다시 계산 */
    var IMfs = indMod();
    if (IMfs && IMfs.isIndustrialUse(c.useKey)) {
      if (!touched.saleValueMan) {
        ins.saleValueMan = IMfs.estimateSaleMan(D, c.useKey, gfaPy).saleValueMan;
        changed.push("saleValueMan");
      }
      if (!touched.monthlyRentMan) {
        ins.monthlyRentMan = IMfs.assumedMonthlyRentForGfa(D, c.useKey, gfaPy);
        changed.push("monthlyRentMan");
      }
      if (!touched.depositMan) { ins.depositMan = 0; changed.push("depositMan"); }
      return changed;
    }
    if (!touched.saleValueMan && D.rsrc && Number(D.rsrc.saleTotalMan) > 0 && D.rentYield && Number(D.rentYield.gfaPyeong) > 0) {
      ins.saleValueMan = Math.round(Number(D.rsrc.saleTotalMan) * (gfaPy / Number(D.rentYield.gfaPyeong)));
      changed.push("saleValueMan");
    }
    if (!touched.monthlyRentMan && D.rentYield && D.rentYield.available) {
      ins.monthlyRentMan = Math.round(Number(D.rentYield.unitRentManPy) * gfaPy);
      changed.push("monthlyRentMan");
    }
    return changed;
  }
  function rebuildFloorInput(D, cases, c, floors, target) {
    var ins = rebuildCaseInput(D, c, target);
    ins.floors = clamp(Math.round(Number(floors) || c.floors || 1), 1, 20);
    ins._touched = { floors: true };
    applyRebuildFloorSideEffects(D, cases || [c], ins, c);
    return ins;
  }
  function scanOptimalFloors(D, def, baseFl, tgt, tag) {
    /* 실제 화면 층수 변경과 같은 경로(rebuildFloorInput → calcRebuild)로 2..maxF 를 평가한다 */
    var maxF = rebuildScanMaxFloors(D, def);
    var ctx = rebuildCaseContext(D);
    var bestF = baseFl, bestScore = null, tried = 0, pts = [];
    for (var f = 2; f <= maxF; f++) {
      try {
        var cf = buildRebuildCase(ctx, def, "cx", tag || "", "", f);
        var casesCf = [cf];
        var ins = rebuildFloorInput(D, casesCf, cf, f, tgt);
        var r = calcRebuild(ins, D, casesCf);
        if (!r || Number(r.floors) !== f) continue;   /* 축소·불가 층(기계식 불가 등)은 후보 제외 */
        var isSale = rebuildSaleLabelMode(r);
        var pl = rebuildProfitLabels(r, isSale);
        var score = isSale ? pl.marginPct : pl.realNetYieldPct;
        if (score == null || !isFinite(Number(score))) continue;
        tried += 1;
        pts.push({ f: f, floors: r.floors, isSale: !!isSale, score: Number(score), marginPct: pl.marginPct, realNetYieldPct: pl.realNetYieldPct,
          profitMan: r.profitMan, realNetProfitMan: pl.realNetProfitMan, saleValueMan: r.saleValueMan, totalProjectCostMan: r.totalProjectCostMan,
          gfaM2: r.gfaM2, bcrPct: r.bcrPct, farPct: r.farPct, households: (r.households && r.households.total) || null,
          monthlyRentMan: r.monthlyRentMan, depositMan: r.depositMan, roePct: pl.roePct });
        if (bestScore == null || Number(score) > bestScore + 1e-9) { bestScore = Number(score); bestF = f; }
      } catch (eScan) { /* 후보 계산 실패는 건너뛴다 */ }
    }
    return { maxF: maxF, baseFl: baseFl, bestF: tried ? bestF : baseFl, bestScore: bestScore, tried: tried, points: pts };
  }
  function optimalFloorsFor(D, def, baseFl, ratioFloors, mkFn, tag, tgt) {
    var sig = _optFloorSig(D, def, tgt);
    if (_optFloorMemo.sig !== sig) _optFloorMemo = { sig: sig, map: {} };
    var ck = String((def && def.key) || "");
    if (_optFloorMemo.map[ck] != null) return _optFloorMemo.map[ck];
    var outF = scanOptimalFloors(D, def, baseFl, tgt, tag).bestF;
    _optFloorMemo.map[ck] = outF;
    return outF;
  }
  /* 검증·테스트용 — recommendCases 기본값과 완전히 같은 경로(스캔 자체, 캐시 없음)의 2..maxF 곡선 */
  function optimalFloorCurve(D, defKey, tgt) {
    var def = USE_DEFS[defKey];
    if (!def) return null;
    var t = (tgt === "owner") ? "owner" : "buyer";
    var limInfo = legalLimitInfo(D, null);
    var bcr = limInfo.bcr, far = limInfo.far;
    var pendingLimits = !!limInfo.pending || !(bcr > 0) || !(far > 0);
    var ratioFloors = pendingLimits ? 1 : Math.max(1, Math.ceil(far / bcr - 1e-9));
    var baseFl = recommendedFloors(D, def, ratioFloors);
    return scanOptimalFloors(D, def, baseFl, t, "");
  }
  function recommendCases(D, opts) {
    D = D || {};
    var _rcTarget = ((opts && opts.target) === "owner") ? "owner" : "buyer";
    var zone = String(D.zone || "");
    var land = Number(D.landAreaM2 || 0) || 1;
    var limInfo = legalLimitInfo(D, null);
    var bcr = limInfo.bcr;
    var far = limInfo.far;
    var pendingLimits = !!limInfo.pending || !(bcr > 0) || !(far > 0);
    var ratioFloors = pendingLimits ? 1 : Math.max(1, Math.ceil(far / bcr - 1e-9));
    var unitCostMid = (D.costMidMan > 0 && D.gfaPyeong > 0) ? D.costMidMan / D.gfaPyeong
      : ((D.costUnitPyLow + D.costUnitPyHigh) / 2 || 675);
    var singleTotal = D.rsrc ? D.rsrc.saleTotalMan : 0;
    var singleGfaPy = D.rentYield && D.rentYield.gfaPyeong ? D.rentYield.gfaPyeong : D.gfaPyeong;
    var saleUnit = D.rsrc ? D.rsrc.saleUnitManPy : 0;
    var rentUnit = D.rentYield && D.rentYield.available ? D.rentYield.unitRentManPy : 0;
    var depUnit = D.rentYield && D.rentYield.available ? D.rentYield.unitDepositManPy : 0;
    var isResidential = /주거지역/.test(zone) && !/준주거/.test(zone);
    var isCommercial = /상업|준주거|업무/.test(zone) || !zone;
    var landMan = Number(D.landEstMan || 0) || Math.round(Number(D.estTotalMan || 0) * 0.8);
    /* [2026.12.31.10] .56 — 대안 카드의 대출 개요도 공통 LoanDefaults 정책(기본 70% · base+1.0/+1.5%p) 단일 출처 */
    var lpol = loanDefaults().policyFor("buyer", D.baseRate);
    var demoUnit = demolitionUnitFor(D.bld);
    var demoMan = demolitionCostMan(D);   /* [2027.01.01.18] .84 6번 — 다동이면 모든 동 연면적 합계 기준 */

    var _rcCtx = rebuildCaseContext(D);
    function mk(key, def, tag, reason, bcrPct, farPct, floors, costFactor, saleFactor, rentFactor) {
      return buildRebuildCase(_rcCtx, def, key, tag, reason, floors);
    }

    var order;
    /* [2026.12.30.5] .40 — 근린생활시설(neighborhood) 대안을 상가/상가주택(shophouse) 하나로 통합.
       전 층 상가로 두면 곧 근생 빌딩이므로 주거지역·상업지역 모두 별도 근린생활시설 대안을 두지 않는다(중복 제거). */
    if (isResidential) order = ["shophouse", "dahouse", "dadase", "officetel"];
    else if (isCommercial) order = ["shophouse", "officetel", "dadase", "dahouse"];
    else order = ["shophouse", "dahouse", "detached"];
    var allowed = order.filter(function (k) { return useAllowed(D, k).ok; });
    /* [2026.12.30.4] .39 — 오피스텔 실무 추천 하한: 상업·준주거(준공업 예외) + 예상 10층 이상 + 대지 500㎡ 이상만 대안에 올린다.
       일반주거·저층·소규모 필지는 오피스텔을 빼고 상가/상가주택·다가구·다세대 위주로 추천한다. */
    var oft = officetelFloor(D);
    if (!oft.ok) allowed = allowed.filter(function (k) { return k !== "officetel"; });
    if (!allowed.length) allowed = [order[0]];
    var picked = allowed.slice(0, 4);
    /* [2027.01.01.17] .83 2번 — 공장/창고 건축 가능 지역(공업지역 · 자연녹지·생산녹지·계획관리·생산관리)에서만
       신축 대안에 `공장` · `창고`를 자동 노출한다(주거·상업지역 등 불가 지역은 미노출 — IndustrialMode 단일 게이트) */
    var IMrc = indMod();
    var indKeysRc = IMrc ? IMrc.industrialKeysForZone(zone) : [];
    indKeysRc.forEach(function (k) { if (picked.indexOf(k) < 0) picked.push(k); });
    /* [2027.01.01.6] .72 14번 — `추천안 1안`/`대안 2안` 2줄 표기 → `1안` 한 줄(카드에서 이름과 한 줄로: `1안 상가/상가주택`) */
    var tags = ["1안", "2안", "3안", "4안", "5안", "6안"];
    return picked.map(function (k, idx) {
      var def = USE_DEFS[k];
      /* [2026.12.30.9] .44 — 2번: 조례(법정) 건폐율·용적률 기준 기본 추천 층수 = ceil(법정 용적률 ÷ 법정 건폐율)
         [2027.01.01.8] .74 1번 — 그 범위(2층~법정/필로티 가능 최대층) 안에서 가장 수익률이 높은 층수를 기본 설계로 스캔 */
      var fl = recommendedFloors(D, def, ratioFloors);
      if (!pendingLimits) { try { fl = optimalFloorsFor(D, def, fl, ratioFloors, mk, tags[idx], _rcTarget); } catch (eOpt) {} }
      var prof0 = floorProfileFor(def.name);
      var pxi0 = cardPilotisFor(_rcCtx, def, fl, prof0);
      var plate0;
      if (pxi0.mode === "full" && fl > 1) plate0 = rebuildPlatePilotis(D, fl, def, { full: true });
      else if (pxi0.mode === "partial" && pxi0.rearM2 > 0) plate0 = rebuildPlatePilotis(D, fl, def, { rearM2: pxi0.rearM2 });
      else plate0 = rebuildPlate(D, fl, def);
      var hs0 = [];
      for (var hi1 = 0; hi1 < fl; hi1++) hs0.push(hi1 === 0 ? prof0.first : prof0.typical);
      var seq0 = pendingLimits ? [] : setbackPlateAreas(D, plate0.floorAreaRaw, hs0, zoneAppliesSetback(zone), { useKey: def.key });
      if (!pendingLimits) applyCardExclusionTo(seq0, pxi0);
      var gfa0 = pxi0.mode === "none" ? sumPlateAreas(seq0) : sumGfaAreas(seq0);
      if (!(gfa0 > 0)) gfa0 = plate0.gfaM2;
      var footUse0 = seq0.length ? seq0[0].areaRaw : plate0.floorAreaRaw;
      if (pxi0.mode !== "none" && pxi0.pp) { if (Number(pxi0.pp.gfaM2) > 0) gfa0 = Number(pxi0.pp.gfaM2); if (Number(pxi0.pp.footprintM2) > 0) footUse0 = Number(pxi0.pp.footprintM2); }
      var farUse = round1(gfa0 / land * 100);
      var bcrUse = round1(footUse0 / land * 100);
      var ap = useAllowed(D, k);
      var reason = (idx === 0 ? "추천안 — " : "") + def.label + " · " + def.name + " " + fl + "층 — " + ap.reason + " · 건폐율 " + bcrUse + "%·용적률 " + farUse + "% (법정 " + bcr + "%·" + far + "% 기준)";
      if (pendingLimits) reason = (idx === 0 ? "추천안 — " : "") + def.label + " · " + def.name + " " + fl + "층 — " + limInfo.note;
      else if (limInfo.reference) reason += " · " + limInfo.note;
      /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한 근거를 대안 이유에 명시 */
      var zCapCase = zoneMaxFloors(D.zone, k);
      var zInfoCase = zoneFloorInfo(D.zone, k);
      if (zCapCase != null) reason += " · 법정 층수 상한 " + zCapCase + "층 이하(" + (zInfoCase && zInfoCase.clause ? zInfoCase.clause : "용도지역") + ")";
      if ((k === "dahouse" || k === "dadase") && fl >= HOUSE_FLOOR_CAP + 1) reason += " · 1층 필로티 + 주거 " + HOUSE_FLOOR_CAP + "층 = 지상 " + fl + "층(「건축법 시행령」 별표 1 단서)";
      var c = mk("c" + (idx + 1), def, tags[idx], reason, bcrUse, farUse, fl, def.costFactor, def.saleFactor, def.rentFactor);
      c.pendingLimits = pendingLimits; c.limitReference = !!limInfo.reference; c.limitNote = limInfo.note; c.limitSource = limInfo.source;
      c.zoneFloorCap = zCapCase != null ? zCapCase : 0; c.zoneFloorInfo = zInfoCase; c.zoneCapCapped = !!(zCapCase != null && fl >= zCapCase);
      c.allowed = ap;
      c.conditional = (ap.status === "conditional");
      c.condText = c.conditional ? (ap.condText || ap.reason || "") : "";
      if (k === "officetel") c.officetelFloorRule = oft;
      return c;
    });
  }

  /* ── 철거·신축 계산 ─────────────────────────────────────────────────── */
  function rebuildDefaults(D, cases, opts) {
    var target = (opts && opts.target) || "buyer";
    cases = cases || recommendCases(D, { target: target });
    var c = cases[0];
    /* [2026.12.31.10] .56 — 대상자별 기본 대출 정책(공통 LoanDefaults 단일 출처):
       주인 = 토지대출 OFF(0%) + 건축대출 70%, 매수인 = 토지 70% + 건축 70%,
       금리 = 금감원 주담대 평균(baseRate) + 토지·매입 1.0%p / 건축·공사비 1.5%p */
    var LD = loanDefaults();
    var pol = LD.policyFor(target, D.baseRate);
    var landEst0 = Number(D.landEstMan || 0) || Math.round(Number(D.estTotalMan || 0) * 0.8);
    return {
      caseKey: c.key, floors: c.floors, floorHeightM: c.floorHeightM,
      /* [2026.12.30.7] .42 — 2번: 토지비 토글 제거 — 주인은 항상 제외(false), 매수인은 항상 포함(true) */
      includeLand: !(target === "owner"),
      /* [2026.12.30.7] .42 — 10번: 지하1층 상가·근생은 상업·준주거(또는 근생 허용) 필지에서 기본 추천(true) */
      /* [2026.12.31.5] .51 — 9번: 다가구주택은 지하1층 상가·근생 미적용(상가 복합은 상가/상가주택에서만) */
      /* [2026.12.31.6] .52 15번 — 지하1층 상가·근생은 상가·상가주택·오피스텔 전용(공동주택인 다가구·다세대는
         「건축법」 제53조 제2항 지하층 거실 제한 취지로 제외 — 다세대 총사업비가 상가보다 커지던 역전 원인) */
      basementShop: basementShopAllowed(D).ok && ["shophouse", "officetel"].indexOf(String((c && c.useKey) || "")) >= 0,
      floorUses: null,
      parkingMode: "auto", underParkingUnitMan: PARKING_UNIT_COST.underground, mechParkingUnitMan: PARKING_UNIT_COST.mechanical,
      demolitionMan: c.demolitionMan, constructionMan: c.constructionMan,
      designPct: 5.5, contingencyPct: 3.0, months: c.periodMonths,
      landLoanLtv: pol.rebuild.landLoanLtv, landLoanRate: pol.rebuild.landLoanRate,
      landLoanMan: Math.round(Math.max(0, landEst0) * pol.rebuild.landLoanLtv / 100),
      bldLoanRatio: pol.rebuild.bldLoanRatio, bldLoanRate: pol.rebuild.bldLoanRate,
      bldLoanMan: Math.round(Math.max(0, Number(c.constructionMan) || 0) * pol.rebuild.bldLoanRatio / 100),
      saleValueMan: c.saleValueMan, monthlyRentMan: c.monthlyRentMan, depositMan: c.depositMan,
      setbackOn: true, _touched: {}, _loanBase: pol.baseRate, _loanLiveBase: pol.liveBase,
    };
  }
  /* ══ [2026.12.31.13] .59 3번 — 1층 전체 필로티 전환 시 사라지는 1층 임대 몫(비율) ══
     · 부분 필로티(앞 상가 유지)가 아니고, 자동 주차 방식이 1층 전체 필로티(is full pilotis)일 때만 계산한다.
     · 같은 floorRentPlan(D, 기본 용도 배열)으로 1층이 상가일 때의 가중치 비중을 구해 그 몫만큼 전체 월세·보증금을 줄인다
       → 1층이 주차장이 되면 2·3층 월세는 자기 몫 그대로 유지(기존: 1층 몫을 윗층에 재배분해 2·3층 월세가 약 2배 뻗뀜). */
  function lostGroundRentShare(D, base, inputs, pp) {
    if (!pp || !isPilotisMode(pp.mode) || !pp.floorUses || pp.floorUses[0] !== "필로티") return null;
    if (pp.partialPilotis && pp.partialPilotis.applies) return null;
    var floors = Math.max(1, Math.round(Number(pp.floors) || 0));
    var usesAll = normalizedFloorUses(D, base, inputs, floors, inputs._ctxBuildings);
    if (!usesAll || !usesAll.length || usesAll[0] === "필로티") return null;
    var fr = floorRentPlan(D, usesAll);
    var env = (pp.envelope && pp.envelope.floors) ? pp.envelope.floors : [];
    var defArea = Number(pp.floorAreaM2) || 0;
    var wR0 = 0, wR = 0, wD0 = 0, wD = 0;
    for (var i = 0; i < usesAll.length; i++) {
      var a = env[i] ? Number(env[i].areaRaw != null ? env[i].areaRaw : env[i].areaM2) || 0 : defArea;
      var wr = (fr.rent[i] || 0) * a, wd = (fr.dep[i] || 0) * a;
      wR += wr; wD += wd;
      if (i === 0) { wR0 = wr; wD0 = wd; }
    }
    if (!(wR > 0) && !(wD > 0)) return null;
    return {
      rentFrac: wR > 0 ? Math.max(0, Math.min(1, 1 - wR0 / wR)) : 1,
      depFrac: wD > 0 ? Math.max(0, Math.min(1, 1 - wD0 / wD)) : 1,
    };
  }
  /* ══ [2027.01.02.9] .96 4번 — 1단계 주인 호가(선택)를 2·3단계 계산 전체에 일관되게 반영하는 단일 헬퍼 ══
     · inputs._askMan 이 있으면 그 값(리포트는 opts.askMan 으로 덮어씀), 없으면 S.askMan.
     · 호가가 비어 있으면(0) 기존 계산과 100% 동일 — 비비맵 추정시세 기본값 그대로.
     · 사용자가 그 가격 입력칸을 직접 고친 경우(_touched[key])에는 그 값을 우선한다. */
  function askManOf(inputs) {
    if (inputs && Object.prototype.hasOwnProperty.call(inputs, "_askMan")) return Math.max(0, Number(inputs._askMan) || 0);
    return Math.max(0, Number((typeof S !== "undefined" && S && S.askMan)) || 0);
  }
  function fieldTouched(inputs, key) {
    return !!(inputs && inputs._touched && inputs._touched[key]);
  }
  function askOverrides(inputs, key, askMan) {
    return askMan > 0 && !fieldTouched(inputs, key);
  }
  function calcRebuild(inputs, D, cases) {
    inputs = inputs || {};
    cases = cases || recommendCases(D, { target: (inputs && inputs._target) === "owner" ? "owner" : "buyer" });
    var base = null;
    for (var i = 0; i < cases.length; i++) if (cases[i].key === inputs.caseKey) base = cases[i];
    if (!base) base = cases[0];
    var floors = clamp(Math.round(num(inputs.floors, base.floors)), 1, 20);
    var land = Number(D.landAreaM2 || 0) || 1;
    var footprint = round1(rebuildPlate(D, floors, base).floorAreaM2);
    /* [2026.12.30.7] .42 — 10번: 지하1층 상가·근생은 상업·준주거(또는 근생 허용) + 지하주차장이 아닐 때만 추천
       지하 2층 이상은 「건축법 시행령」 제35조(5층 이상·지하 2층 이하 피난계단 설치 의무 — 일부 예외)를 고려해 본 앱 정책상 기본 추천 제외(지하1층만) */
    /* [2026.12.31.14] .60 10번 — 지하1층 상가·근생 허용 = 지역 허용 + 유형 허용(상가·상가주택·오피스텔만, 다가구·다세대 제외) */
    var b1Allowed = basementShopPolicy(D, base);
    /* [2026.12.30.10] .45 — 8번: 지하1층 상가·근생(별도 키 b1Facility)은 parkingPlan 안에서 반영되므로 여기서는 결과만 읽는다 */
    var pp = parkingPlan(D, base, inputs);
    /* [2026.12.31.11] .57 — 부분 필로티(앞쪽 1층 상가 + 뒤쪽 필로티 주차장): 살아난 1층 상가 면적·임대 수익을 사업성에 반영 */
    var partial = (pp.partialPilotis && pp.partialPilotis.applies) ? pp.partialPilotis : null;
    /* ══ [2026.12.31.14] .60 10번 — 지하1층 상가·근생 표시 단일 조건 ══ */
    var b1Requested = basementShopActive(inputs, D, base, pp);
    var pp0 = pp, b1Probe = null;
    var gfa = pp.gfaM2;
    footprint = pp.footprintM2;
    var gfaPy = gfa / PY;
    var construction = Math.max(0, num(inputs.constructionMan, base.constructionMan));
    var demolition = Math.max(0, num(inputs.demolitionMan, base.demolitionMan));
    var designPct = clamp(num(inputs.designPct, 5.5), 0, 30);
    var contingencyPct = clamp(num(inputs.contingencyPct, 3.0), 0, 30);
    var months = clamp(num(inputs.months, base.periodMonths), 1, 60);
    var design = Math.round(construction * designPct / 100);
    var contingency = Math.round(construction * contingencyPct / 100);
    var landEst = Number(D.landEstMan || 0) || Math.round(Number(D.estTotalMan || 0) * 0.8);
    /* [2026.12.29.5] 4번 — 대상자별 토지비 포함(매수·투자) / 제외(매도인·기존 소유)
       [2026.12.30.4] .39 — 대상자가 주인이면 토지비 포함 옵션을 숨기고 계산도 항상 토지 매입비 제외 */
    var includeLand = (inputs._target === "owner") ? false : true;
    /* [2027.01.02.9] .96 4번 — 1단계에서 입력한 주인 호가를 토지가(매입비)에 반영한다(토지비 포함 대상자).
       → 토지대출 한도 · 건설기간 이자 · 총사업비 · 자기자본 · 개발이익·ROE·손익분기까지 같은 값으로 연동.
       주인(토지비 제외)은 기존처럼 토지가를 빼고 보유 토지 담보대출만 추정시세 기준으로 둔다. */
    var askMan = askManOf(inputs);
    var landAskApplied = !!(includeLand && askMan > 0);
    if (landAskApplied) landEst = askMan;
    /* [2026.12.30.6] .41 — 대출은 금액 직접 입력 대신 비율(%) 기준 자동 산정:
       · 토지대출 = 반영 토지가(토지 추정시세 또는 주인 호가) × 대출비율 landLoanLtv%
       · 건축대출 = 신축비 × 대출비율 bldLoanRatio%
       [2026.12.31.10] .56 — 기본값(대출비율 70% · 대상자별 토지대출 ON/OFF · 금리 가산)은 공통 LoanDefaults 단일 출처
       토지가·호가·신축비·층수·대안이 바뀌면 매번 다시 계산된다 */
    var _lpol = loanDefaults().policyFor(inputs._target || "buyer", D.baseRate);
    var landLoanLtv = clamp(num(inputs.landLoanLtv, _lpol.rebuild.landLoanLtv), 0, 100);
    var bldLoanRatio = clamp(num(inputs.bldLoanRatio, _lpol.rebuild.bldLoanRatio), 0, 100);
    /* [2026.12.30.9] .44 — 1번: 주인(토지비 제외)도 보유 토지를 담보로 토지대출(기본 LTV 50%)을 일으킨다.
       토지 취득비(landCostIn)는 주인이면 총사업비에서 그대로 제외하되, 보유 토지 담보대출은 건축자금 조달
       (대출 합계·건설기간 이자·자기자본)에 매수인과 똑같이 연결한다. 조달 필요액(총사업비 − 건축대출)을
       넘으면 필요액까지만 적용해 자기자본이 음수가 되거나 대출이 사업비를 초과하지 않게 한다. */
    var landLoanMax = Math.round(Math.max(0, landEst) * landLoanLtv / 100);
    /* ══ [2026.12.31.12] .58 1번 — 주인 등기부 OCR 연동: 기존 근저당 원금(채권최고액 ÷ 1.2) 차감 · 권리 경고 ══
       · 담보 감정가 = 추정시세(토지 + 기존 건물). 추가 대출 가능 한도 = MAX(0, 감정가 × 70% − 기존 대출 원금).
       · 압류·가압류·가처분·경매개시결정이 말소 없이 살아 있으면 추가 대출 불가(한도 0) + 빨간 경고 배지.
       · 등기부가 없으면 RegistryLoanEval 이 null → 기존 기본 대출 로직 그대로(회귀 0). */
    var landLoanRegCapped = false;
    var _regEval = null;
    try {
      if (D && D.registrySummary && global.RegistryLoanEval && typeof global.RegistryLoanEval.evaluate === "function") {
        var _collatMan = Number(D.estTotalMan || 0) || Math.round((Number(D.landEstMan) || 0) + (Number(D.bldEstMan) || 0));
        var _bldExistsNow = !!(D.bld && D.bld.exists && Number(D.bld.totArea) > 0);
        _regEval = global.RegistryLoanEval.evaluate(D.registrySummary, { collateralMan: _collatMan, ltvPct: _lpol.ltvPct || 70, hasExistingBuilding: _bldExistsNow });
      }
    } catch (eRegEval) { _regEval = null; }
    var registryLoan = null;
    if (_regEval && inputs._target === "owner") {
      registryLoan = _regEval;
      /* 추가 대출 가능 한도 = MAX(0, 담보 감정가 × 70% − 기존 대출 원금). 압류 등이 살아 있으면 0 */
      if (Number(landLoanLtv) > 0) {
        var _regCap = _regEval.hasPriorityBlock ? 0 : _regEval.additionalLimitMan;
        if (_regCap < landLoanMax) { landLoanMax = Math.max(0, _regCap); landLoanRegCapped = true; }
      }
    }
    var bldLoan = Math.round(Math.max(0, construction) * bldLoanRatio / 100);
    var landRate = Math.max(0, num(inputs.landLoanRate, _lpol.rebuild.landLoanRate));
    var bldRate = Math.max(0, num(inputs.bldLoanRate, _lpol.rebuild.bldLoanRate));
    var parkingCost = pp.costMan;
    var landCostIn = includeLand ? landEst : 0;
    /* [2026.12.30.7] .42 — 10번: 지하1층 상가·근생 공사비(굴착·방수 지상 대비 1.25배) + 200㎡ 이상 직통계단 2개소 의무 비용 */
    var basementAreaM2 = b1Requested ? round1(pp.floorAreaM2 || (gfa / Math.max(1, floors))) : 0;
    var basementAreaPy = basementAreaM2 / PY;
    var basementUnitManPy = Math.round(Number(base.costUnitManPy) || 0);
    var basementMan = b1Requested ? Math.round(basementAreaPy * basementUnitManPy * B1_SHOP_COST_FACTOR) : 0;
    var basementStairMan = (b1Requested && basementAreaM2 >= B1_STAIR_AREA_M2) ? B1_STAIR_COST_MAN : 0;
    var basementRent = b1Requested ? basementRentFor(D, basementAreaM2, basementAreaPy, base.rentFactor) : { rentMan: 0, depositMan: 0, basis: "" };
    /* [2026.12.31.11] .57 — 부분 필로티로 살아난 앞쪽 1층 상가 임대 수익(월세·보증금) */
    var partialShopRent = partial ? partialShopRentFor(D, partial.frontShopAreaM2, base.rentFactor) : { rentMan: 0, depositMan: 0, basis: "" };
    var coreCost = Math.round(landCostIn + construction + demolition + design + contingency + parkingCost + basementMan + basementStairMan);
    var landLoanNeed = Math.max(0, coreCost - bldLoan);
    var landLoan = Math.min(landLoanMax, landLoanNeed);
    var landLoanCapped = landLoanMax > landLoan + 0.5;
    var landLoanEff = landLoan;
    /* [2026.12.31.13] .59 1번 — 건설기간 이자 분리(공통 LoanDefaults 단일 출처):
       토지대출 = 전체 기간(인허가+철거·시공+사용승인) 100% · 건축대출 = 인허가 제외 실제 시공기간만 × 기성고 평균 50% */
    var _intRes = loanDefaults().rebuildInterest({ landLoanMan: landLoanEff, landRatePct: landRate, bldLoanMan: bldLoan, bldRatePct: bldRate, months: months });
    var interest = _intRes.interestMan;
    var total = Math.round(coreCost + interest);
    var equity = Math.max(0, total - landLoanEff - bldLoan);
    var monthlyBase = Math.max(0, num(inputs.monthlyRentMan, base.monthlyRentMan));
    var depositBase = Math.max(0, num(inputs.depositMan, base.depositMan));
    /* ══ [2026.12.31.13] .59 3번 — 1층 전체 필로티 전환 시 1층 임대 몫은 사라진다(윗층 재배분 금지: 2·3층 월세 뻗뀜 원천 제거) ══ */
    var _lostShare = lostGroundRentShare(D, base, inputs, pp);
    if (_lostShare) {
      monthlyBase = Math.round(monthlyBase * _lostShare.rentFrac);
      depositBase = Math.round(depositBase * _lostShare.depFrac);
    }
    var monthly = monthlyBase + basementRent.rentMan + partialShopRent.rentMan;
    var deposit = depositBase + basementRent.depositMan + partialShopRent.depositMan;
    /* ══ [2026.12.31.5] .51 — 10번: 수익 자동 연동 — 다세대=세대별 분양가 합계(총분양가·분양수익), 다가구=가구별 보증금·월세 합계(총 임대수익) ══ */
    var hh = pp.households || null;
    var hhActive = !!(hh && hh.active && Number(hh.total) > 0);
    var effFloors = Number(pp.floors) || floors;
    if (hhActive) {
      /* ══ [2027.01.01.6] .72 2번 — 분양가·월세·대환 단일 기준(세대수 × 세대당 공급면적) ══
         · 다세대도 다가구와 같은 세대 기준으로 월세·보증금을 산정해 4세대면 월세도 4세대(× 전용/공급면적) 기준으로 일관된다.
         · 기존: 다세대는 세대수와 무관한 연면적 전체(gfa × 평당 임대료)로 월세를 계산해 분양가(세대수 기준)와 어긋났다. */
      var _supplyPy = Number(hh.supplyM2 || (hh.exclM2 / HOUSE_EXCL_RATIO)) / PY;
      var _ru = (D.rentYield && D.rentYield.available) ? Number(D.rentYield.unitRentManPy) || 0 : 0;
      var _du = (D.rentYield && D.rentYield.available) ? Number(D.rentYield.unitDepositManPy) || 0 : 0;
      var _rfh = Number(base.rentFactor) || 1;
      var _perHHRent = _ru > 0 ? Math.round(_ru * _rfh * _supplyPy) : 0;
      var _perHHDep = _du > 0 ? Math.round(_du * _rfh * _supplyPy) : 0;
      if (_perHHRent > 0) monthly = _perHHRent * Number(hh.total);
      if (_perHHDep > 0) deposit = _perHHDep * Number(hh.total);
      hh.perHouseholdRentMan = _perHHRent;
      hh.perHouseholdDepositMan = _perHHDep;
      hh.rentBasisSupplyM2 = Number(hh.supplyM2 || (hh.exclM2 / HOUSE_EXCL_RATIO));
      hh.rentBasisTotal = Number(hh.total);
    }
    /* [2026.12.31.6] .52 15번 — 예상 매각가·총분양가 엔진을 매물분석 메인 추정가와 통일(SaleValueEstimator 단일 출처)
       · 임대형 = 메인 추정가 엔진 신축(경과연수 0년): 토지 추정가 + 신축 건물 가치(+수익환원 교차검증)
       · 분양형 = 주변 최근 10년 이내 동종 실거래 평당가 × 공급면적 × 세대수 (임의 ×0.75 할인 삭제) */
    /* [2026.12.31.11] .57 — 부분 필로티면 예상 매각가(신축 건물 가치)에 1층 앞 상가 면적만 반영(뒤쪽 필로티 주차 면적은 제외) */
    var _saleUses = (pp.floorUses && pp.floorUses.length) ? pp.floorUses.slice() : null;
    var _saleAreas = (pp.envelope && pp.envelope.floors) ? pp.envelope.floors.map(function (f) { return Number(f.areaRaw != null ? f.areaRaw : f.areaM2) || 0; }) : null;
    if (partial && _saleUses && _saleAreas && _saleAreas.length) { _saleUses[0] = "상가"; _saleAreas[0] = Number(partial.frontShopAreaM2) || 0; }
    /* ══ [2026.12.31.13] .59 3번 — 지하1층 상가·근생 면적을 예상 매각가(신축 건물 가치)에 반영(기존 0원 누락) ══ */
    if (b1Requested && basementAreaM2 > 0 && _saleUses && _saleAreas && _saleUses.length) {
      _saleUses.push("상가"); _saleAreas.push(basementAreaM2);
    }
    var _saleEst = new global.SaleValueEstimator(D).estimate({
      useKey: base.useKey || "", name: base.name, floors: effFloors, gfaM2: gfa, gfaPyeong: gfaPy,
      floorUses: _saleUses,
      floorAreasM2: _saleAreas,
      basementAreaM2: b1Requested ? basementAreaM2 : 0,
      monthlyRentMan: monthly, depositMan: deposit, households: hhActive ? hh : null,
    });
    var sale = Math.round(Number(_saleEst.saleValueMan) || 0);
    if (inputs._touched && inputs._touched.saleValueMan) sale = Math.max(0, num(inputs.saleValueMan, sale));
    if (hhActive) {
      hh.saleUnitManPy = round1(Number(_saleEst.unitManPy) || 0);
      if (hh.isDadase) {
        hh.perHouseholdSaleMan = Math.round(Number(_saleEst.perHouseholdSaleMan) || 0);
        hh.totalSaleMan = sale;
      }
    }
    var annual = monthly * 12;
    var profit = sale > 0 ? sale - total : null;
    /* ══ [2026.12.31.13] .59 2번 — 준공 후 대환: 토지·건축대출 합계를 장기 주담대로 갈아탄 뒤 월 이자·월 순수익 ══
       대환 한도 = 담보가치(예상 매각가, 없으면 총사업비) × LTV% · 금리·LTV 기본값은 LoanDefaults, 수정 가능 */
    var refiRate = Math.max(0, num(inputs.refiRate, _lpol.rebuild.refiRate));
    var refiLtv = clamp(num(inputs.refiLtv, _lpol.rebuild.refiLtv), 0, 100);
    var refi = loanDefaults().refinance({ loanMan: landLoanEff + bldLoan, collateralMan: sale > 0 ? sale : total, ratePct: refiRate, ltvPct: refiLtv });
    var monthlyNetIncomeMan = Math.round(monthly - refi.monthlyInterestMan);
    /* [2026.12.31.5] .51 — 9번: 1개 동 주택 바닥면적(필로티 층 제외) 1,000㎡ 미만 판정 */
    var _firstAreaM2 = (pp.envelope && pp.envelope.floors && pp.envelope.floors[0]) ? (Number(pp.envelope.floors[0].areaRaw) || 0) : (Number(pp.floorAreaM2) || 0);
    var _houseAreaM2 = hhActive ? round1(Number(pp.gfaM2 || gfa)) : 0; /* .67 E3 — pp.gfaM2 가 이미 필로티 층 제외 용적률 산정 연면적 */
    var _overHouseAreaLimit = !!(hhActive && _houseAreaM2 >= HOUSE_AREA_LIMIT_M2);
    var floorH = pp.floorHeightM;
    /* 참고 비교 — 지금 매도 정산(현재 추정시세) vs 직접 신축 후 매각 순이익 */
    var sellNowMan = Number(D.estTotalMan || 0) > 0 ? Number(D.estTotalMan) : landEst;
    /* [2026.12.29.5] 5번 — 철거비 · 신축비 평당 단가 · 예상 매각가 근거 1줄 */
    /* [2027.01.01.18] .84 6번 — 철거비는 필지 안 모든 동 연면적 합계 기준(합정동 52: A동 962.76 + B동 127.1 = 1,089.86㎡) */
    var bldEx = !!(D.bld && D.bld.exists && bldTotArea(D) > 0);
    var demoUnit = demolitionUnitFor(D.bld);
    var strct = String((D.bld && D.bld.strct) || "");
    var strctCat = /철골/.test(strct) ? "철골조" : (/철근|RC|SRC|콘크리트/.test(strct) ? "철근콘크리트조" : (/벽돌|조적/.test(strct) ? "벽돌·조적조" : (/목/.test(strct) ? "목조" : "구조 미확인")));
    var _demoDongs = bldDongs(D);
    var basisDemolition = bldEx
      ? areaLabel(isMultiDong(D) ? "기존 연면적(전체 " + _demoDongs.length + "동 합계)" : "기존 연면적", bldTotArea(D)) + " × 구조별 참고 단가 " + (unitIsPyeong() ? (commaFixed(demoUnit * PY, 1) + "만원/평") : (demoUnit + "만원/㎡")) + " (" + strctCat + " · RC 12 / 철골 15 / 벽돌 9 / 목조 6만원/㎡ 기준)"
      : "기존 건물 없음(나대지) — 철거비 없음";
    var unitPy = gfaPy > 0 ? Math.round(construction / gfaPy) : 0;
    var refLow = Number(D.costUnitPyLow || 0) || Math.round(unitPy * 0.85);
    var refHigh = Number(D.costUnitPyHigh || 0) || Math.round(unitPy * 1.15);
    /* [2026.12.30.4] .39 — 평당 단가가 왜 그 금액인지 산정 근거를 명시:
       기본 단가(참고 범위 600~750만원/평의 중간값) × 용도 계수(상가/상가주택 1.04 · 다가구/다세대 1.06 · 오피스텔 1.08 등) */
    var baseUnitPy = (D.costMidMan > 0 && D.gfaPyeong > 0) ? Math.round(D.costMidMan / D.gfaPyeong) : Math.round((Number(D.costUnitPyLow || 0) + Number(D.costUnitPyHigh || 0)) / 2) || 675;
    var useCostF = (base.costFactor != null) ? Number(base.costFactor) : 1;
    var unitExpl = "평당 " + comma(unitPy) + "만원 = 기본 단가 " + comma(baseUnitPy) + "만원/평 × 용도 계수 " + useCostF + "(" + (base.name || "용도") + ": 구조·마감·설비 차이) — 국토부·조달청/업계 참고 범위 " + comma(refLow) + "~" + comma(refHigh) + "만원/평은 용도 계수 반영 전 기준";
    /* [2027.01.01.17] .83 2번 — 공장/창고 신축비 근거: 한국부동산원 「2025년도 건물신축단가표」 공장 348.2 · 창고 284.6만원/평 (참고 추정치) */
    var IMuc = indMod();
    if (IMuc && IMuc.isIndustrialUse(base.useKey)) {
      var sbuU = IMuc.standardBuildUnit(base.useKey);
      unitExpl = "평당 " + comma(unitPy) + "만원 = " + sbuU.label + " 표준 신축단가 " + sbuU.manPerPyeong + "만원/평 (" + sbuU.source + " — 공장·창고 실거래 건축비 표본 없음·참고 추정치)";
    }
    if (inputs._touched && inputs._touched.constructionMan) unitExpl += " · 신축비를 직접 수정해 실제 평당 단가가 달라졌을 수 있음";
    var basisConstruction = "신축 연면적 " + round1(gfaPy) + "평 × " + unitExpl;
    var singleTotal = D.rsrc ? Number(D.rsrc.saleTotalMan || 0) : 0;
    var singleGfaPy = D.rentYield && D.rentYield.gfaPyeong ? Number(D.rentYield.gfaPyeong) : Number(D.gfaPyeong || 0);
    var saleUnitManPy = D.rsrc ? Number(D.rsrc.saleUnitManPy || 0) : 0;
    /* [2026.12.31.6] .52 15번 — 매각가 산정 근거 = SaleValueEstimator 의 투명 1줄 설명(적용 방식·환원율/평당가·표본) */
    var basisSale = (_saleEst && _saleEst.lines && _saleEst.lines.length) ? _saleEst.lines.join(" · ") : "표본 부족";
    var costBreakdown = [
      includeLand ? { label: "토지 추정시세", value: landEst, kind: "cost" } : { label: "토지가 제외 (기존 소유)", value: 0, kind: "excluded" },
      { label: "철거비", value: demolition, kind: "cost" },
      { label: "신축비", value: construction, kind: "cost" },
      { label: "설계·인허가", value: design, kind: "cost" },
      { label: "예비비", value: contingency, kind: "cost" },
      { label: "건설기간 이자", value: interest, kind: "cost" },
      { label: "주차 " + pp.modeLabel, value: parkingCost, kind: "cost" },
    ];
    if (b1Requested) {
      costBreakdown.push({ label: "지하1층 상가·근생", value: basementMan, kind: "cost" });
      if (basementStairMan > 0) costBreakdown.push({ label: "지하 직통계단 2개소", value: basementStairMan, kind: "cost" });
    }
    /* [2027.01.01.4] .70 — 주인 수익·수익률 단일 지표(rebuildRealMetrics) — KPI·비교표·리포트·요약 공용 */
    var _m70 = rebuildRealMetrics({
      includeLand: includeLand, sellNowMan: sellNowMan, landEstMan: landEst, saleValueMan: sale, totalProjectCostMan: total,
      equityMan: equity, annualRentMan: annual, depositMan: deposit, refiMonthlyInterestMan: refi.monthlyInterestMan,
      refiExcessMan: refi.excessMan, loanTotalMan: landLoanEff + bldLoan,
      compareDiffMan: profit != null ? Math.round(profit - sellNowMan) : null,
      profitMan: profit, marginPct: profit != null && total > 0 ? round1(profit / total * 100) : null,
      roePct: profit != null && equity > 0 ? round1(profit / equity * 100) : null,
    });
    return {
      caseKey: base.key, useKey: base.useKey || "", name: base.name, nameLabel: base.nameLabel || base.name, tag: base.tag, reason: base.reason,
      conditional: !!base.conditional, condText: base.condText || "",
      /* [2026.12.30.9] .44 — 2번: 적용 건폐율·용적률 = 실제 층당 바닥면적·총 연면적 ÷ 대지면적, 달성 비율(%)은 법정 대비 */
      bcrPct: round1(footprint / land * 100), farPct: round1(gfa / land * 100),
      legalBcrPct: Number(D.bcrPct) || legalBcrOf(D, base), legalFarPct: Number(D.farPct) || legalFarOf(D, base),
      bcrRatioPct: (Number(D.bcrPct) || legalBcrOf(D, base)) > 0 ? round1((footprint / land * 100) / (Number(D.bcrPct) || legalBcrOf(D, base)) * 100) : null,
      farRatioPct: (Number(D.farPct) || legalFarOf(D, base)) > 0 ? round1((gfa / land * 100) / (Number(D.farPct) || legalFarOf(D, base)) * 100) : null,
      maxFootprintM2: pp.envelope ? pp.envelope.maxFootprintM2 : round1(land * (Number(D.bcrPct) || 50) / 100),
      maxGfaM2: pp.envelope ? pp.envelope.maxGfaM2 : round1(land * (Number(D.farPct) || 200) / 100),
      floorAreaM2: round1(pp.floorAreaM2 || 0), setbackLossM2: pp.envelope ? pp.envelope.setbackLossM2 : 0,
      floors: effFloors, floorHeightM: floorH, firstFloorH: pp.firstFloorH, heightM: pp.heightM,
      floorHeights: pp.floorHeights || null, floorUses: pp.floorUses || null,
      footprintM2: footprint, gfaM2: gfa, gfaPyeong: round1(gfaPy),
      demolitionMan: demolition, constructionMan: construction, designMan: design, contingencyMan: contingency,
      months: months, interestMan: interest, landEstMan: landEst, landCostInMan: landCostIn, includeLand: includeLand, landAskApplied: landAskApplied, askMan: askMan,
      /* [2026.12.31.13] .59 1번 — 단계별 공사기간·이자 분리 */
      stages: _intRes.stages, landInterestMan: _intRes.landInterestMan, bldInterestMan: _intRes.bldInterestMan, buildProgressAvg: _intRes.buildProgressAvg,
      /* [2026.12.31.13] .59 2번 — 준공 후 대환·월 대출이자·월 순수익 */
      refi: refi, refiRate: refiRate, refiLtv: refiLtv, refiLimitMan: refi.limitMan, refiLoanMan: refi.loanMan, refiCapped: refi.capped, refiExcessMan: refi.excessMan,
      refiMonthlyInterestMan: refi.monthlyInterestMan, monthlyNetIncomeMan: monthlyNetIncomeMan,
      sellNowMan: sellNowMan, compareDiffMan: profit != null ? Math.round(profit - sellNowMan) : null,
      basisDemolition: basisDemolition, basisConstruction: basisConstruction, basisSale: basisSale,
      parkingCostMan: parkingCost, parking: pp,
      basementShop: b1Requested, basementAllowed: b1Allowed.ok, basementAllowedReason: b1Allowed.reason,
      /* [2026.12.31.11] .57 — 부분 필로티(앞쪽 1층 상가 + 뒤쪽 필로티 주차장) 수치 */
      partialPilotis: partial ? {
        applies: true, required: partial.required, stallCount: partial.stallCount, depthM: partial.depthM, widthM: partial.widthM, frontDepthM: partial.frontDepthM,
        frontShopAreaM2: partial.frontShopAreaM2, frontShopAreaPy: round1(Number(partial.frontShopAreaM2) / PY),
        frontShopExclM2: round1(Number(partial.frontShopAreaM2) * (FLOOR_USE_SPECS["상가"].excl || 0.85)),
        rearPilotisAreaM2: partial.rearPilotisAreaM2, frontShopRatio: partial.frontShopRatio,
        shopRentMan: partialShopRent.rentMan, shopDepositMan: partialShopRent.depositMan, shopRentBasis: partialShopRent.basis,
        mainRoadName: (partial.mainRoad && partial.mainRoad.name) || "대로변", rearRoadName: (partial.rearRoad && partial.rearRoad.name) || "이면도로",
        rearRoadWidthM: (partial.rearRoad && partial.rearRoad.widthM) || 0,
      } : null,
      partialShopAreaM2: partial ? Number(partial.frontShopAreaM2) || 0 : 0,
      partialShopExclM2: partial ? round1(Number(partial.frontShopAreaM2) * (FLOOR_USE_SPECS["상가"].excl || 0.85)) : 0,
      partialRearAreaM2: partial ? Number(partial.rearPilotisAreaM2) || 0 : 0,
      partialStallCount: partial ? Number(partial.stallCount) || 0 : 0,
      partialShopRentMan: partialShopRent.rentMan,
      partialShopDepositMan: partialShopRent.depositMan,
      partialShopRentBasis: partialShopRent.basis,
      basementAreaM2: basementAreaM2, basementAreaPy: round1(basementAreaPy), basementMan: basementMan, basementStairMan: basementStairMan,
      basementStairRequired: b1Requested && basementAreaM2 >= B1_STAIR_AREA_M2, basementHeightM: B1_HEIGHT_M,
      basementRentMan: basementRent.rentMan, basementDepositMan: basementRent.depositMan, basementRentBasis: basementRent.basis,
      basementCostFactor: B1_SHOP_COST_FACTOR, basementRentCoef: B1_SHOP_RENT_COEF,
      landLoanMan: landLoan, landLoanMaxMan: landLoanMax, landLoanCapped: landLoanCapped, landLoanEffMan: landLoanEff, bldLoanMan: bldLoan, landLoanLtv: landLoanLtv, bldLoanRatio: bldLoanRatio,
      /* [2026.12.31.12] .58 1번 — 주인 등기부 기반 기존 대출 원금(추정) · 추가 대출 가능 한도 · 권리 경고 */
      registryLoan: registryLoan, landLoanRegCapped: !!landLoanRegCapped,
      loanTotalMan: landLoanEff + bldLoan, equityMan: equity,
      /* [2027.01.01.6] .72 2번 — 실제 투입 현금 = 공사 중 자기자본 + 준공 후 대환 한도 초과 자기자금 상환분 */
      cashInvestedMan: equity + refi.excessMan,
      totalProjectCostMan: total, saleValueMan: sale, monthlyRentMan: monthly, depositMan: deposit, annualRentMan: annual,
      /* [2026.12.31.6] .52 15번 — 매각가 엔진(SaleValueEstimator) 결과를 ? 툴팁·검증용으로 노출 */
      saleMethod: _saleEst.method, saleMethodLabel: _saleEst.methodLabel, saleTooltipLines: _saleEst.lines,
      /* [2027.01.01.17] .83 2번 — 공장/창고 단독 모드: 실거래 표본 기반(assumption=false) 또는 표준 단가 참고 추정치(assumption=true) */
      industrial: !!base.industrial || isIndustrialUseKey(base.useKey || ""),
      saleAssumption: !!_saleEst.assumption, industrialSaleSource: _saleEst.industrialSource || "",
      rentAssumption: !!(IMuc && IMuc.isIndustrialUse(base.useKey)),
      saleCostValueMan: Number(_saleEst.costValueMan) || 0, saleCrossChecked: !!_saleEst.crossChecked, saleIncomeWeightPct: Number(_saleEst.incomeWeightPct) || 0,
      saleCapRateFrom: _saleEst.capRateFrom || "", saleCapRateSource: _saleEst.capRateSource || "",
      saleUnitManPy: Number(_saleEst.unitManPy) || 0, saleSampleN: Number(_saleEst.sampleN) || 0,
      saleSampleStats: _saleEst.sampleStats || null,
      saleSampleSummaryText: (function (st) {
        if (!st || !(Number(st.n) > 0) || !(Number(st.medianUnitManPy) > 0)) return "";
        return "표본 " + st.n + "건" + (st.yearRangeText ? " · 연식 " + st.yearRangeText : "") + " · 중앙값 " + comma(st.medianUnitManPy) + "만원/평";
      })(_saleEst.sampleStats || null),
      saleIncomeValueMan: Number(_saleEst.incomeValueMan) || 0, saleCapRatePct: Number(_saleEst.capRatePct) || 0,
      saleNoiMan: Number(_saleEst.noiMan) || 0, saleLandEstMan: Number(_saleEst.landEstMan) || 0,
      saleBldNewMan: Number(_saleEst.bldNewMan) || 0, saleIsSaleType: !!_saleEst.isSaleType,
      /* [2026.12.31.13] .59 3번 — 예상 매각가에 반영된 지하1층 상가 가치(면적) 노출 */
      saleBasementValueMan: Number(_saleEst.basementValueMan) || 0, saleBasementAreaM2: Number(_saleEst.basementAreaM2) || 0,
      /* [2026.12.31.5] .51 — 9·10번: 법정 상한·층당 호실·기계식 입출고구 제외 */
      households: hhActive ? hh : null,
      /* [2027.01.01.6] .72 1번 — 필로티 대신 옥외 자주식 안을 자동 채택한 경우의 기록(표시·검증용) */
      houseAltOutdoor: pp.houseAltOutdoor || null,
      legalFloorCap: Number(pp.legalFloorCap) || 0,
      legalCapApplied: !!pp.legalCapApplied,
      /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22) */
      zoneFloorCap: Number(pp.zoneFloorCap) || 0,
      zoneCapApplied: !!pp.zoneCapApplied,
      zoneFloorInfo: zoneFloorInfo(D && D.zone, base && base.useKey),
      mechEmbedded: !!pp.mechEmbedded,
      mechExclM2: Number(pp.mechExclM2) || 0,
      houseAreaM2: _houseAreaM2,
      overHouseAreaLimit: _overHouseAreaLimit,
      houseAreaLimitM2: HOUSE_AREA_LIMIT_M2,
      profitMan: profit, marginPct: _m70.marginPct, roePct: _m70.roePct,
      /* [2027.01.01.4] .70 — 주인은 공사비 대비 yieldOnCostPct(뻥튀기)를 없앴다(매수인만 유지) · 임대는 실제 순수익률(세전)로 통일 */
      yieldOnCostPct: includeLand ? (annual > 0 && total > 0 ? round1(annual / total * 100) : null) : null,
      rentYieldPct: _m70.rentYieldPct, realNetProfitMan: _m70.realNetProfitMan, landValMan: _m70.landValMan,
      annualInterestMan: _m70.annualInterestMan, paybackYearsNet: _m70.paybackYearsNet, rentYieldDenomMan: _m70.rentYieldDenomMan,
      paybackYears: annual > 0 ? round1(total / annual) : null,
      constructionUnitManPy: unitPy,
      costBreakdown: costBreakdown,
    };
  }

  /* ── 리모델링·용도변경 + [2026.12.29.7] 수직증축형 리모델링 법적 한도 ───── */
  var REMODEL_LAW = {
    housing: (function () { var hd = lawText("housingDecree"); return { law: hd ? hd.name : "주택법 시행령", article: hd ? hd.article : "제13조 제1항·제2항", effective: hd ? hd.effective : "시행 2026. 11. 24., 대통령령 제36860호" }; })(),
    building: { law: "건축법", article: "제61조 제1항", effective: "2026.11.12" },
  };
  function isCommonHousingKind(D) {
    var pk = String((D && D.propKind) || "");
    var purps = String((D && D.bld && D.bld.mainPurps) || "");
    if (/아파트|연립|다세대/.test(pk)) return true;
    if (/아파트|연립주택|다세대주택|공동주택/.test(purps)) return true;
    return false;
  }
  /* [2026.12.31.6] .52 14번 — 기존 지상 층수는 공통 모델 RemodelModel 이 단일 출처
     (grndFlrCnt / floorsAbove / grndFlr → 층별 데이터 지상층, totArea÷platArea 폴백 삭제 — 6층 건물 9층 오판 수정) */
  function remodelExistingFloors(D) {
    return global.RemodelModel.existingFloors(D || {});
  }
  function remodelBasementFloors(D) {
    return global.RemodelModel.existingBasementFloors(D || {});
  }
  function remodelFootprintM2(D) {
    return global.RemodelModel.footprintM2(D || {});
  }
  function remodelFloorUse(D) {
    var pk = String((D && D.propKind) || "");
    var purps = String((D && D.bld && D.bld.mainPurps) || "");
    if (/오피스텔/.test(pk) || /오피스텔|업무시설/.test(purps)) return "오피스텔";
    if (/아파트|연립|다세대|단독|다가구|주택/.test(pk) || /아파트|연립|다세대|단독|다가구/.test(purps)) return "주택";
    return "상가";
  }
  /* ══ [2026.12.31.14] .60 1번 — 건축물대장 층별개요(지하 포함) 프로그램 단일 출처 ══
     RemodelModel.existingProgram(D) — 지상·지하 층별 mainPurps · etcPurps · 면적 · 입점 상호 */
  function remodelProgram(D) {
    D = D || {};
    var prog = (global.RemodelModel && typeof global.RemodelModel.existingProgram === "function")
      ? global.RemodelModel.existingProgram(D, D.stores || [])
      : { ground: [], under: [], hasRows: false, groundUses: [], underUses: {} };
    /* [2027.01.01.4] .70 — 건축물대장 주용도·기타용도 → 세부 용도(소매점·일반음식점·사무소 …) */
    if (FUC) {
      (prog.ground || []).forEach(function (g) { g.detailUse = FUC.ledgerToUse(g.mainPurps, g.etcPurps); });
      (prog.under || []).forEach(function (u) { u.detailUse = FUC.ledgerToUse(u.mainPurps, u.etcPurps); });
    }
    return prog;
  }
  /* [2027.01.01.4] .70 — 상가 → 세부 용도 기본값: 대장 실제 용도(소매점·일반음식점·사무소 …), 없으면 기타 근생 */
  function detailDefaultOf(use, detail) {
    if (FUC && FUC.isDetailUse(detail)) return detail;
    if (use === "상가") return "기타 근생";
    return use;
  }
  function remodelFloorUseFor(D, floorIndex) {
    var prog = remodelProgram(D);
    var pg = prog.ground && prog.ground[floorIndex];
    if (pg && pg.detailUse && FUC && FUC.isDetailUse(pg.detailUse)) return pg.detailUse;
    if (pg && pg.use && FLOOR_USE_SPECS[pg.use]) return detailDefaultOf(pg.use, pg.detailUse);
    var pk = String((D && D.propKind) || "");
    var purps = String((D && D.bld && D.bld.mainPurps) || "");
    var shophouse = /상가주택/.test(pk) || (/근린생활|상가/.test(purps) && /주택|아파트/.test(purps));
    if (shophouse) return floorIndex === 0 ? "기타 근생" : "주택";
    return detailDefaultOf(remodelFloorUse(D), "");
  }
  /* 지하층 대장 용도(기본 상가·근생) — 대장에 지하층이 있으면 그 세부 용도, 없으면 기타 근생 */
  function remodelUnderUseFor(D, basementNo) {
    var prog = remodelProgram(D);
    var pu = prog.under && prog.under[(basementNo || 1) - 1];
    if (pu && pu.detailUse && FUC && FUC.isDetailUse(pu.detailUse)) return pu.detailUse;
    if (pu && pu.use && FLOOR_USE_SPECS[pu.use] && pu.use !== "필로티" && pu.use !== "주택") return detailDefaultOf(pu.use, pu.detailUse);
    return "기타 근생";
  }
  /* ══ [2026.12.31.20] .66 — 지하층 '주택'(거실) 금지 ══
     · 「건축법」 제53조 제2항(2026.11.12 시행): 단독주택·공동주택 등 대통령령으로 정하는 건축물의 지하층에는 거실을 설치할 수 없다.
     · 「건축법 시행령」 제63조의6: 그 건축물은 단독주택·공동주택뿐 — 업무시설인 오피스텔은 해당하지 않는다(지하층 오피스텔은 선택 가능).
     · 지하층 용도 선택지 = FLOOR_USE_CHOICES 에서 '주택'만 제외(상가·오피스텔). 이미 '주택'으로 저장된 값은
       remodelUseAt 이 대장 용도(소매점·근생 → 상가)로 되돌리고, remodelSnapshot 이 ins.underUses 도 그렇게 정리한다. */
  function basementUseAllowed(u) { return !!u && u !== "주택"; }
  function remodelUnderUseChoices() {
    return FLOOR_USE_CHOICES.filter(function (u) { return basementUseAllowed(u); });
  }
  function sanitizeRemodelUnderUses(D, inputs) {
    if (!inputs || !inputs.underUses || typeof inputs.underUses !== "object") return 0;
    var fixed = 0;
    Object.keys(inputs.underUses).forEach(function (k) {
      if (!/^b\d+$/.test(k)) return;
      if (!basementUseAllowed(inputs.underUses[k])) {
        var bn = Number(String(k).replace(/\D/g, "")) || 1;
        inputs.underUses[k] = remodelUnderUseFor(D, bn);
        fixed += 1;
      }
    });
    return fixed;
  }
  /* ══ [2026.12.31.14] .60 3번 — 건물 연수(년) — 건축물대장 경과연수(ageYears) 우선, 없으면 사용승인일 기준 ══ */
  function remodelAgeYears(D) {
    var b = (D && D.bld) || {};
    if (b.ageYears != null && isFinite(Number(b.ageYears)) && Number(b.ageYears) > 0) return Math.floor(Number(b.ageYears));
    var ap = String(b.approval || "").replace(/\D/g, "");
    if (ap.length >= 4) {
      var y = Number(ap.slice(0, 4));
      var nowY = new Date().getFullYear();
      if (y > 1900 && nowY >= y) return nowY - y;
    }
    return null;
  }
  /* ══ [2027.01.01.16] .82 2번 — 건축물 경과 연수(정밀) — 사용승인일로 연·월까지 계산(단일 출처) ══
     · 합정동 52(사용승인 2018.05.29) → 2027.01.01 기준 103개월 = 8년 7개월 → `준공 8년차`
     · 건축물대장 경과연수(ageYears)는 연도 차이(9)라 반올림이 크므로 사용승인일이 있으면 사용승인일을 우선한다.
     · 15년 미만 신축급 건물 안내(철거·신축 기본 해제 · 리모델링 배지)의 단일 판정 기준. */
  function pad2(n) { n = Number(n) || 0; return (n < 10 ? "0" : "") + n; }
  function buildingAgeInfo(D) {
    var b = (D && D.bld) || {};
    if (!(b.exists && Number(b.totArea) > 0)) return { known: false, years: null, months: null, ageText: "", approval: "", under15: false, yearsTo15: null };
    var ap = String(b.approval || "").replace(/\D/g, "");
    var now = new Date();
    var ny = now.getFullYear(), nm = now.getMonth() + 1, nd = now.getDate();
    if (ap.length >= 8) {
      var y = Number(ap.slice(0, 4)), m = Number(ap.slice(4, 6)), d = Number(ap.slice(6, 8));
      if (y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        var totM = (ny - y) * 12 + (nm - m) - (nd < d ? 1 : 0);
        if (totM >= 0) {
          var yrs = Math.floor(totM / 12);
          return { known: true, years: yrs, months: totM, remMonths: totM % 12, ageText: "준공 " + yrs + "년차", approval: y + "." + pad2(m) + "." + pad2(d), under15: yrs < 15, yearsTo15: Math.max(0, 15 - yrs) };
        }
      }
    }
    if (b.ageYears != null && isFinite(Number(b.ageYears)) && Number(b.ageYears) >= 0) {
      var yr = Math.floor(Number(b.ageYears));
      return { known: true, years: yr, months: yr * 12, remMonths: 0, ageText: "준공 " + yr + "년차", approval: ap.length >= 8 ? (ap.slice(0, 4) + "." + ap.slice(4, 6) + "." + ap.slice(6, 8)) : "", under15: yr < 15, yearsTo15: Math.max(0, 15 - yr) };
    }
    if (ap.length >= 4) {
      var y2 = Number(ap.slice(0, 4));
      if (y2 > 1900 && ny >= y2) {
        var yr2 = ny - y2;
        return { known: true, years: yr2, months: yr2 * 12, remMonths: 0, ageText: "준공 " + yr2 + "년차", approval: ap.slice(0, 4), under15: yr2 < 15, yearsTo15: Math.max(0, 15 - yr2) };
      }
    }
    return { known: false, years: null, months: null, remMonths: null, ageText: "", approval: "", under15: false, yearsTo15: null };
  }
  var FRESH_BUILDING_YEARS = 15;   /* 15년 미만 = 신축급 건물(B안 기준) */
  /* 15년 미만 신축급 통건물(유형 B · 건축물 있음)일 때만 연식 정보, 아니면 null */
  function freshBuildingUnder15(D) {
    if (!D || feasibilityTypeOf(D) !== "B") return null;
    var ai = buildingAgeInfo(D);
    if (!ai.known || !(ai.years < FRESH_BUILDING_YEARS)) return null;
    return ai;
  }
  /* 1단계 목적 카드 안 연식 안내 배지 — 철거·신축: 기본 해제 + '준공 N년차 · 철거 실익 낮음' / 리모델링: 비주택 '주로 용도변경 검토' · 공동주택 '주택법 15년 미만 제한' */
  /* [2027.01.01.17] .83 3번 — 연식 안내는 노란 알약 대신 공용 ? 버튼 + 툴팁(tipContentFor "age:<목적>")으로 통일.
     text = 툴팁 제목(한 줄 요약) · tip = 툴팁 본문(html) */
  /* [2027.01.01.18] .84 6번 — 동마다 준공일이 다르면 1단계 연식 ? 툴팁에 각 동 준공연차를 함께 표시 */
  function dongAgeFromYmd(ap) {
    var s8 = String(ap || "").replace(/\D/g, "");
    if (s8.length < 8) return null;
    var y = Number(s8.slice(0, 4)), m = Number(s8.slice(4, 6)), d = Number(s8.slice(6, 8));
    if (!(y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    var now = new Date(), totM = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m) - (now.getDate() < d ? 1 : 0);
    if (!(totM >= 0)) return null;
    var yrs = Math.floor(totM / 12);
    return { years: yrs, text: "준공 " + yrs + "년차", date: y + "." + pad2(m) + "." + pad2(d) };
  }
  function bldDongAgesText(D) {
    var ds = bldDongs(D);
    if (ds.length < 2) return "";
    var seen = {}, out = [], n = 0;
    ds.forEach(function (d0) {
      var ap = String(d0.use_apr_day || "").replace(/\D/g, "");
      if (ap.length < 8) return;
      n += 1;
      var info = dongAgeFromYmd(ap);
      if (!info) return;
      var key = ap + "|" + info.text;
      if (seen[ap]) return;   /* 같은 준공일 동은 한 번만 */
      seen[ap] = 1;
      out.push({ name: d0.name || "", text: info.text, date: info.date });
    });
    /* 동마다 준공일이 다를 때만(모두 같은 날이면 대표 동 연식과 같으므로 생략) */
    if (Object.keys(seen).length < 2) return "";
    return out.map(function (x) { return (x.name ? x.name + " " : "") + x.text + " (" + x.date + ")"; }).join(" · ");
  }
  function purposeAgeBadge(k, D) {
    var ai = freshBuildingUnder15(D);
    if (!ai) return null;
    var _dngTxt = bldDongAgesText(D);
    var _dngSfx = _dngTxt ? ("<br>· 동별 준공: " + esc(_dngTxt)) : "";
    if (k === "rebuild") {
      return { text: ai.ageText + " · 철거 실익 낮음", title: "사용승인일 " + (ai.approval || "") + " 기준 " + ai.ageText + " — " + FRESH_BUILDING_YEARS + "년 미만 신축급 건물이라 철거·신축을 기본 선택에서 풀었습니다. 필요하면 눌러 직접 선택할 수 있습니다.",
        tip: "사용승인일 <b>" + esc(ai.approval || "-") + "</b> 기준 <b>" + esc(ai.ageText) + "</b> — " + FRESH_BUILDING_YEARS + "년 미만 신축급 건물이라 철거·신축을 기본 선택에서 해제했습니다. 필요하면 직접 선택할 수 있습니다." + _dngSfx };
    }
    if (k === "remodel") {
      if (isCommonHousingKind(D)) {
        return { text: ai.ageText + " · 주택법 " + ((lawText("housingAct") && lawText("housingAct").remodelYears) || 15) + "년 미만 리모델링 제한", title: "「" + (lawText("housingAct") ? lawText("housingAct").name + "」 " + lawText("housingAct").article : "주택법」 제2조 제25호") + " — 공동주택은 사용검사일부터 " + ((lawText("housingAct") && lawText("housingAct").remodelYears) || 15) + "년이 지나야 리모델링(수직증축) 대상입니다(현재 " + ai.ageText + ").",
          tip: "「" + (lawText("housingAct") ? lawText("housingAct").name + "」 " + lawText("housingAct").article : "주택법」 제2조 제25호") + " — 공동주택은 사용검사일부터 <b>" + ((lawText("housingAct") && lawText("housingAct").remodelYears) || 15) + "년</b>이 지나야 리모델링(수직증축) 대상입니다(현재 " + esc(ai.ageText) + ")." + _dngSfx };
      }
      return { text: ai.ageText + " · 주로 용도변경 검토", title: "" + ai.ageText + " 신축급 건물 — 철거·신축보다 용도변경·보수 검토가 일반적입니다.",
        tip: "사용승인일 <b>" + esc(ai.approval || "-") + "</b> 기준 <b>" + esc(ai.ageText) + "</b> 신축급 건물 — 비주택은 연식 제한이 없고, 철거·신축보다 용도변경·보수 검토가 일반적입니다." + _dngSfx };
    }
    return null;
  }
  /* 유형 × 대상자별 기본 선택 목적 — 15년 미만 신축급 통건물은 철거·신축(rebuild)을 기본 해제(리모델링·매도 정산 유지) */
  function defaultPurposesFor(D, target) {
    var ft = feasibilityTypeOf(D || {});
    var list = purposesForTypeTarget(ft, target).slice();
    if (freshBuildingUnder15(D)) list = list.filter(function (k) { return k !== "rebuild"; });
    return list;
  }
  var REMODEL_OLD_AGE_YEARS = 30;   /* 노후 건물 기준 — 이 나이 이상이면 수직증축 실무 상한 +1층 */
  var REMODEL_OLD_PRACTICAL_ADD = 1;
  /* 수직증축 한도 — 공동주택: 「주택법 시행령」 제13조(14층 이하 2개층 · 15층 이상 3개층 · 신축 당시 구조도 보유)
     일반건물·상가·단독·다가구·오피스텔: 「건축법」 잔여 건폐율·용적률·높이·정북 일조권 사선제한(제61조 제1항) 안에서 산출
     [2026.12.31.14] .60 3번 — 30년 이상 노후 건물은 실무 상한 practicalMaxAdd = +1층(구조안전·추가 주차·피난·방화 한계) */
  function remodelLegalLimit(D) {
    D = D || {};
    var b = D.bld || {};
    var exists = !!(b.exists && Number(b.totArea) > 0);
    var floors = remodelExistingFloors(D);
    var common = isCommonHousingKind(D);
    var ageYears = remodelAgeYears(D);
    var oldBuilding = ageYears != null && ageYears >= REMODEL_OLD_AGE_YEARS;
    var out = {
      common: common, existingFloors: floors, maxAdd: 0, practicalMaxAdd: 0, oldBuilding: oldBuilding, ageYears: ageYears, practicalReason: "",
      limits: [], basis: [], shortBasis: "", structureDrawingRequired: common, canExtend: false, existingHeightM: 0,
      /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22) */
      zoneFloorCap: 0, zoneFloorLabel: "",
      law: common ? REMODEL_LAW.housing : REMODEL_LAW.building,
    };
    if (!exists) {
      out.basis.push("기존 건물 없음 — 수직증축 대상 아님(철거·신축 검토).");
      out.shortBasis = "기존 건물 없음 — 수직증축 불가";
      return out;
    }
    if (oldBuilding) {
      out.practicalReason = "30년 이상 노후 건물(" + (ageYears != null ? "경과 " + ageYears + "년" : "") + ") — 구조안전·추가 주차·피난·방화 실무 한계로 권장 상한 +" + REMODEL_OLD_PRACTICAL_ADD + "층";
      out.basis.push(out.practicalReason);
    }
    if (common) {
      /* [2027.01.01.1] .67 G2 — 「주택법」 제2조 제25호 나목·다목 검증:
         · 사용승인 후 15년 미만 공동주택은 수직증축 불가
         · 세대수 15% 이내 · 세대당 전용면적 30%(평균 85㎡ 미만 40%) 이내 */
      var MIN_AGE = 15;
      out.minAgeYears = MIN_AGE;
      out.ageEligible = ageYears == null ? null : (ageYears >= MIN_AGE);
      if (out.ageEligible === false) {
        out.maxAdd = 0; out.canExtend = false; out.practicalMaxAdd = 0;
        out.limits.push({ key: "age", floors: 0, label: "사용승인 후 15년", text: "경과 " + ageYears + "년 < 15년 — 「주택법」 제2조 제25호 나목: 사용검사일부터 15년이 지난 공동주택만 리모델링(수직증축) 가능 → 수직증축 불가" });
        out.basis.push("「주택법」 제2조 제25호 나목 — 사용검사일부터 15년이 지난 공동주택만 리모델링 가능(경과 " + ageYears + "년 < 15년) → 수직증축 불가");
        out.shortBasis = "「주택법」 제2조 제25호 — 사용승인 후 15년 미만(" + ageYears + "년) → 수직증축 불가";
        return out;
      }
      var lim = floors >= 15 ? 3 : 2;
      var structuralLim = lim;
      out.structuralMaxAdd = lim;
      if (ageYears == null) out.basis.push("사용승인일(경과연수) 미확인 — 「주택법」 제2조 제25호 나목의 15년 경과 요건을 인허가 전 반드시 확인해야 합니다.");
      /* 세대수 15% · 전용면적 30/40% 한도 */
      var nHh = Math.max(0, Math.round(Number((b && b.hhldCnt) || 0)));
      var footM2 = Number(remodelFootprintM2(D)) || (floors > 0 ? Number(b.totArea || 0) / floors : 0);
      var existingExcl = Number(b.totArea || 0) * 0.7; /* 전용면적 ≈ 연면적 × 70% 참고 */
      if (nHh > 0 && existingExcl > 0 && footM2 > 0) {
        var avgExcl = existingExcl / nHh;
        var addRatio = avgExcl < 85 ? 0.40 : 0.30;
        var allowedExclAdd = existingExcl * addRatio;
        var allowedHhAdd = nHh * 0.15;
        var addExclPerFloor = footM2 * 0.7;
        var maxByArea = allowedExclAdd > 0 ? Math.floor(allowedExclAdd / addExclPerFloor + 1e-6) : 0;
        var addedHhPerFloor = addExclPerFloor / avgExcl;
        var maxByHh = addedHhPerFloor > 0 ? Math.floor(allowedHhAdd / addedHhPerFloor + 1e-6) : 0;
        var needExclMax = addExclPerFloor * structuralLim, needHhMax = addedHhPerFloor * structuralLim;
        var hhOk = needHhMax <= allowedHhAdd + 1e-6, exOk = needExclMax <= allowedExclAdd + 1e-6;
        out.householdLimit = { existingHouseholds: nHh, maxAddedHouseholds: Math.round(allowedHhAdd * 100) / 100, avgExclusiveM2: round1(avgExcl), exclusiveRatioPct: Math.round(addRatio * 100), allowedExclusiveAddM2: round1(allowedExclAdd),
          maxAddByHouseholds: maxByHh, maxAddByExclusiveArea: maxByArea, neededHouseholdsForMaxAdd: round1(needHhMax), neededExclusiveForMaxAdd: round1(needExclMax), withinHouseholdLimit: hhOk, withinExclusiveLimit: exOk };
        out.limits.push({ key: "households", floors: maxByHh, ok: hhOk, label: "세대수 15% 한도", text: "기존 " + nHh + "세대 × 15% = " + round1(allowedHhAdd) + "세대 이내 — +" + structuralLim + "개층 증축 시 약 " + round1(needHhMax) + "세대(층당 약 " + round1(addedHhPerFloor) + "세대) → " + (hhOk ? "한도 이내" : "한도 초과 — 세대수 증가를 15% 이내로 조정하거나 세대수 증가 없는 증축 필요") });
        out.limits.push({ key: "exclusiveArea", floors: maxByArea, ok: exOk, label: "전용면적 " + Math.round(addRatio * 100) + "% 한도", text: "기존 전용면적 합계(연면적×70%) " + round1(existingExcl) + "㎡ × " + Math.round(addRatio * 100) + "% = " + round1(allowedExclAdd) + "㎡ (세대 평균 전용 " + round1(avgExcl) + "㎡ " + (avgExcl < 85 ? "< 85제곱미터 → 40%" : "≥ 85제곱미터 → 30%") + ") — +" + structuralLim + "개층 전용 " + round1(needExclMax) + "㎡ → " + (exOk ? "한도 이내" : "한도 초과 — 증축 면적을 한도 이내로 조정 필요") });
        out.maxAddByHouseholds = maxByHh; out.maxAddByExclusiveArea = maxByArea;
        if (!hhOk) out.basis.push("⚠ 「주택법」 제2조 제25호 다목 — +" + structuralLim + "개층 증축 시 약 " + round1(needHhMax) + "세대 증가로 기존 세대수 15%(" + round1(allowedHhAdd) + "세대) 한도를 넘습니다(한도 내 최대 " + maxByHh + "개층). 세대수 증가를 15% 이내로 조정해야 합니다.");
        if (!exOk) out.basis.push("⚠ 「주택법」 제2조 제25호 나목 — +" + structuralLim + "개층 전용면적 " + round1(needExclMax) + "㎡가 세대당 전용면적 " + Math.round(addRatio * 100) + "% 한도(" + round1(allowedExclAdd) + "㎡)를 넘습니다(한도 내 최대 " + maxByArea + "개층).");
      } else {
        out.householdLimit = null; out.limitsUnverified = true;
        out.basis.push("세대수·전용면적 자료 부족 — 「주택법」 제2조 제25호 다목(세대수 15% 이내)·나목(세대당 전용면적 30%, 85제곱미터 미만 40% 이내) 한도는 인허가 시 검증 필요");
      }
      /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22)도 함께 적용 */
      var zUseC = remodelFloorUse(D);
      var zCapC = zoneMaxFloors(D.zone, zUseC);
      var zInfC = zoneFloorInfo(D.zone, zUseC);
      if (zCapC != null) {
        var zAddC = Math.max(0, zCapC - floors);
        out.zoneFloorCap = zCapC; out.zoneFloorLabel = zInfC ? zInfC.badge : "";
        out.limits.push({ key: "zoneFloor", floors: zAddC, label: "용도지역 층수 상한",
          text: "용도지역 " + (D.zone || "") + " — 법정 " + zCapC + "층 이하(" + (zInfC && zInfC.clause ? zInfC.clause : "국토계획법 시행령") + ") · 기존 " + floors + "층 → 증축 최대 +" + zAddC + "개층" });
        if (zAddC < lim) {
          out.basis.push("「국토의 계획 및 이용에 관한 법률 시행령」 " + (zInfC && zInfC.clause ? zInfC.clause : "별표") + " — " + (D.zone || "용도지역") + "은 " + zCapC + "층 이하 건축물만 허용(필로티 포함 · 법제처 25-0061) → 기존 " + floors + "층에서 증축 최대 +" + zAddC + "개층");
          lim = Math.min(lim, zAddC);
        }
      }
      out.maxAdd = lim; out.canExtend = lim > 0;
      out.limits.push({ key: "housing", floors: structuralLim, label: "「주택법 시행령」 제13조 제1항",
        text: "기존 " + floors + "층(" + (floors >= 15 ? "15층 이상" : "14층 이하") + ") → 수직증축 최대 " + structuralLim + "개층" });
      out.basis.push("「" + (lawText("housingDecree") ? lawText("housingDecree").name + "」 " + lawText("housingDecree").article + "(" + lawText("housingDecree").effective + ")" : "주택법 시행령」 제13조 제1항(시행 2026. 11. 24., 대통령령 제36860호)") + " — 기존 건축물 " + floors + "층(" + (floors >= 15 ? "15층 이상" : "14층 이하") + ")은 수직증축 최대 " + structuralLim + "개층");
      out.basis.push("같은 조 제2항 — 수직증축형 리모델링은 신축 당시 구조도를 보유해야 합니다.");
      out.practicalMaxAdd = oldBuilding ? Math.min(lim, REMODEL_OLD_PRACTICAL_ADD) : lim;
      out.shortBasis = "「주택법 시행령」 제13조 제1항 — 기존 " + floors + "층(" + (floors >= 15 ? "15층 이상" : "14층 이하") + ") → 최대 " + lim + "개층"
        + (out.zoneFloorCap ? " · 용도지역 법정 " + out.zoneFloorCap + "층 이하(" + (zInfC && zInfC.bylaw ? "별표 " + zInfC.bylawNo : "국토계획법") + ")" : "")
        + (out.householdLimit ? " (세대수 15%·전용면적 " + out.householdLimit.exclusiveRatioPct + "% 한도 검증)" : " (세대수·전용면적 한도는 자료 부족으로 인허가 시 검증 필요)")
        + (oldBuilding ? " · 실무 권장 +" + out.practicalMaxAdd + "층" : "");
      return out;
    }
    /* 비주택 — 건축법 한도.
       [2026.12.31.6] .52 14번 — 건폐율·바닥면적에 대지면적(platArea) 대신 실제 건축면적(archArea) 사용
       (대지면적을 쓰면 가짜 '건폐율 100.0% 법정 상한 초과' 경고가 뜨던 버그 수정) */
    var land = Number(D.landAreaM2 || 0) || 0;
    var bcr = Number(D.bcrPct || 0) || 50, far = Number(D.farPct || 0) || 200;
    var footprint = Number(remodelFootprintM2(D)) || 0;
    if (!(footprint > 0) && floors > 0) footprint = Number(b.totArea || 0) / floors;
    var floorArea = footprint > 0 ? footprint : Math.max(1, land * bcr / 100);
    var existingFarPct = land > 0 ? Number(b.totArea || 0) / land * 100 : 0;
    var existingBcrPct = land > 0 ? footprint / land * 100 : 0;
    var residualFarM2 = Math.max(0, land * far / 100 - Number(b.totArea || 0));
    var byFar = Math.floor(residualFarM2 / floorArea + 1e-6);
    out.limits.push({ key: "far", floors: byFar, label: "용적률 잔여",
      text: "잔여 용적률 " + areaOne(residualFarM2) + " ÷ 층당 바닥 " + areaOne(floorArea) + " = " + byFar + "개층 (기존 용적률 " + round1(existingFarPct) + "% / 상한 " + far + "%)" });
    var byBcr = existingBcrPct > bcr + 0.01 ? 0 : 99;
    if (byBcr === 0) out.limits.push({ key: "bcr", floors: 0, label: "건폐율", text: "기존 건폐율 " + round1(existingBcrPct) + "% > 상한 " + bcr + "% — 증축 불가" });
    var useU = remodelFloorUse(D);
    var spU = FLOOR_USE_SPECS[useU] || FLOOR_USE_SPECS["주택"];
    var typicalH = spU.typicalH || 3.3;
    var existingH = (spU.firstH || 3.3) + Math.max(0, floors - 1) * typicalH;
    out.existingHeightM = round1(existingH);
    var byHeight = 99;
    if (Number(D.maxHeightM || 0) > 0) {
      byHeight = Math.max(0, Math.floor((Number(D.maxHeightM) - existingH) / typicalH + 1e-6));
      out.limits.push({ key: "height", floors: byHeight, label: "높이 제한", text: "가로구역별 최고높이 " + D.maxHeightM + "m − 기존 높이 " + round1(existingH) + "m = 잔여 " + round1(Math.max(0, D.maxHeightM - existingH)) + "m → " + byHeight + "개층" });
    }
    var bySetback = 99;
    if (zoneAppliesSetback(D.zone)) {
      var dims = siteDims(D);
      var depthN = Math.max(6, dims.short);
      /* [2026.12.31.6] .52 1번 — 현행 제61조 제1항 사선(10m 이하 1.5m / 10~17m 5m / 17m 초과 H÷2)으로 허용 높이 계산 */
      var maxHsb = maxHeightAtNorthDistance(1.5 + depthN, D.zone, D);
      if (!isFinite(maxHsb)) maxHsb = 999;
      bySetback = Math.max(0, Math.floor((maxHsb - existingH) / typicalH + 1e-6));
      out.limits.push({ key: "setback", floors: bySetback, label: "정북 일조권 사선(제61조 제1항)", text: "정북 이격 1.5m 기준·최대 후퇴 " + round1(depthN * 0.5) + "m 가정 → 허용 높이 " + round1(maxHsb) + "m(기존 " + round1(existingH) + "m) → " + bySetback + "개층" });
    }
    /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22)을 증축 한도에도 적용 */
    var zCapN = zoneMaxFloors(D.zone, useU);
    var zInfN = zoneFloorInfo(D.zone, useU);
    var byZone = 99;
    if (zCapN != null) {
      byZone = Math.max(0, zCapN - floors);
      out.zoneFloorCap = zCapN; out.zoneFloorLabel = zInfN ? zInfN.badge : "";
      out.limits.push({ key: "zoneFloor", floors: byZone, label: "용도지역 층수 상한",
        text: "용도지역 " + (D.zone || "") + " — 법정 " + zCapN + "층 이하(" + (zInfN && zInfN.clause ? zInfN.clause : "국토계획법 시행령") + ") · 기존 " + floors + "층 → 증축 최대 +" + byZone + "개층" });
    }
    var mx = Math.max(0, Math.min(byFar, byBcr, byHeight, bySetback, byZone));
    if (!isFinite(mx)) mx = 0;
    mx = Math.min(mx, 10);
    out.maxAdd = mx; out.canExtend = mx > 0;
    out.practicalMaxAdd = mx > 0 ? (oldBuilding ? Math.min(mx, REMODEL_OLD_PRACTICAL_ADD) : mx) : 0;
    out.basis.push("「건축법」 적용 — 용도지역 잔여 건폐율·용적률(" + bcr + "% / " + far + "%)" + (Number(D.maxHeightM || 0) > 0 ? "·높이(" + D.maxHeightM + "m)" : "") + (zoneAppliesSetback(D.zone) ? "·정북 일조권 사선제한(「건축법」 제61조 제1항(법률 제21880호 · 2026.11.12 시행))" : "") + " 안에서 최대 " + mx + "개층");
    if (zCapN != null) out.basis.push("「국토의 계획 및 이용에 관한 법률 시행령」 " + (zInfN && zInfN.clause ? zInfN.clause : "별표") + "(" + ((_lndL && _lndL.effectiveShort) || "2027.01.01 시행 · 대통령령 제37050호") + ") — " + (D.zone || "용도지역") + "은 " + zCapN + "층 이하 건축물만 허용(필로티 포함 · 법제처 25-0061) → 기존 " + floors + "층에서 증축 최대 +" + byZone + "개층");
    out.basis.push("구조안전진단 통과 및 관할 구청 건축심의·허가가 필요합니다.");
    out.shortBasis = "「건축법」 한도(잔여 용적률·높이·일조권) — 최대 " + mx + "개층" + (zCapN != null ? " · 용도지역 법정 " + zCapN + "층 이하(" + (zInfN && zInfN.bylaw ? zInfN.bylaw : "국토계획법") + ")" : "") + (oldBuilding ? " · 실무 권장 +" + out.practicalMaxAdd + "층" : "");
    return out;
  }
  /* ══ [2027.01.01.6] .72 4번 — 건물 탭 '층별 적정 보증금·월세'(직방 층별 실호가) 합계 단일 헬퍼 ══
     · 건물 탭은 서버가 계산한 층별 estRent·estDeposit을 그대로 보여 주고, 리모델링 '전' 보증금·월세는 이 헬퍼로 같은 값의 합계를 쓴다.
     · 건물형(층별 면적이 있는) 표본이 없으면 null → 호출부(remodelDefaults)는 기존 평당 임대시세 방식으로 폴백. */
  function buildingFloorRentTotals(D) {
    var fr = D && D.floorRent;
    if (!fr || !fr.available || !Array.isArray(fr.rows)) return null;
    var rent = 0, dep = 0, n = 0;
    fr.rows.forEach(function (r) {
      if (!r || r.noSample) return;
      var er = Number(r.estRent) || 0, ed = Number(r.estDeposit) || 0;
      if (er > 0 || ed > 0) { rent += er; dep += ed; n += 1; }
    });
    if (!n) return null;
    return { rentMan: Math.round(rent), depositMan: Math.round(dep), floorCount: n,
      source: "건물 탭 직방 층별 실호가 합계(" + n + "개 층)" };
  }
  function remodelDefaults(D, opts) {
    /* [2027.01.01.18] .84 6번 — 다동이면 모든 동 연면적 합계 기준(총 투자비·수리비·임대료·가치 변화 전체 합계) */
    var areaPyeong = (D.bld && D.bld.exists && bldTotArea(D) > 0) ? round1(bldTotArea(D) / PY) : round1(Math.max(1, D.landAreaM2 * 0.5 / PY));
    var rentUnit = D.rentYield && D.rentYield.available ? D.rentYield.unitRentManPy : 0;
    /* [2027.01.01.6] .72 4번 — 리모델링 '전' 보증금·월세 = 건물 탭 직방 층별 실호가 합계(단일 출처) → 없으면 평당 임대시세 휴리스틱 */
    var _bTot = buildingFloorRentTotals(D);
    var rentBefore = _bTot ? _bTot.rentMan : (rentUnit > 0 ? Math.round(rentUnit * areaPyeong) : (D.rentMarket && D.rentMarket.available ? D.rentMarket.monthlyRentMan : 0));
    /* [2026.12.31.10] .56 — 리모델링도 신축과 같은 공통 LoanDefaults 정책: 공사비 대출 기본 70% · 금리 주담대 평균 + 1.5%p */
    var pol = loanDefaults().policyFor((opts && opts.target) || "buyer", D.baseRate);
    var costPerPy = D.propKind === "상가" || D.propKind === "상업·업무" ? 75 : 85;
    var repair = Math.round(areaPyeong * costPerPy);
    var extUnit = (D.costMidMan > 0 && D.gfaPyeong > 0) ? Math.round(D.costMidMan / D.gfaPyeong) : Math.round(((Number(D.costUnitPyLow || 0) + Number(D.costUnitPyHigh || 0)) / 2) || 650);
    /* [2026.12.31.13] .59 9번 — 보증금(현재)도 신축과 같은 주변 임대시세 평당 보증금으로 자동 초기값 */
    var depBefore = _bTot ? _bTot.depositMan : ((D.rentYield && D.rentYield.available && Number(D.rentYield.unitDepositManPy) > 0) ? Math.round(Number(D.rentYield.unitDepositManPy) * areaPyeong) : 0);
    if (_bTot) rentBefore = Math.max(0, rentBefore);
    /* ══ [2026.12.31.14] .60 1번 — 건축물대장 층별개요(지하 포함)에서 실제 용도·면적을 읽어 각 층 프로그램 자동 세팅 ══
       지상 층: floorUses[0..] · 지하 층: underUses["b1"..] — 대장에 없는 층은 비워 두고 remodelUseAt 이 기본값으로 채운다. */
    var _prog = remodelProgram(D);
    var groundUses = [], underUses = {};
    if (_prog.hasRows) {
      var _gf = Math.max(remodelExistingFloors(D), _prog.ground.length);
      for (var _gi = 0; _gi < _gf; _gi++) {
        /* [2027.01.01.4] .70 — 대장 실제 세부 용도로 자동 세팅(예: 지하 소매점 · 1층 일반음식점 · 2·3층 사무소) */
        groundUses.push(remodelFloorUseFor(D, _gi));
      }
      (_prog.under || []).forEach(function (u) {
        /* [2026.12.31.20] .66 — 지하층은 '주택' 불가(「건축법」 제53조 제2항 · 시행령 제63조의6) → 대장 세부 용도 우선 */
        underUses["b" + u.floor] = remodelUnderUseFor(D, (u && u.floor) || 1);
      });
    }
    return {
      areaPyeong: areaPyeong, costPerPyeong: costPerPy, repairMan: repair,
      addFloors: 0, addCostPerPyeong: extUnit, structureDrawing: false,
      valueUpliftPct: 12, rentBeforeMan: rentBefore, depositBeforeMan: depBefore, rentUpliftPct: 15,
      months: 4, loanRatio: pol.remodel.loanRatio, loanRate: pol.remodel.loanRate,
      refiRate: pol.remodel.refiRate, refiLtv: pol.remodel.refiLtv,
      floorUses: groundUses.length ? groundUses : null, underUses: Object.keys(underUses).length ? underUses : null, floorFacilities: null,
      setbackOn: true, _touched: {}, _loanBase: pol.baseRate, _loanLiveBase: pol.liveBase,
    };
  }
  function calcRemodel(inputs, D) {
    inputs = inputs || {};
    var legal = remodelLegalLimit(D);
    var existingFloors = legal.existingFloors;
    var addFloors = legal.maxAdd > 0 ? clamp(Math.round(num(inputs.addFloors, 0)), 0, legal.maxAdd) : 0;
    var areaPy = Math.max(0, num(inputs.areaPyeong, 0));
    var costPerPy = Math.max(0, num(inputs.costPerPyeong, 75));
    var repair = Math.max(0, num(inputs.repairMan, Math.round(areaPy * costPerPy)));
    /* [2026.12.31.6] .52 14번 — 지하층 포함 실제 층별 면적(493㎡ ÷ 4층 ≈ 123.25㎡ · ×3층=164㎡ 부풀림 수정) */
    var _LA = global.RemodelModel.floorAreas(D || {});
    var basementFloors = Math.max(0, Math.min(10, Number(_LA.basementFloors) || 0));
    var totalExistingFloors = existingFloors + basementFloors;
    var _fallbackFl = totalExistingFloors > 0 ? areaPy / totalExistingFloors : areaPy;
    var groundAreaPy = 0;
    for (var _gi = 0; _gi < existingFloors; _gi++) {
      var _ga = (_LA.ground && _LA.ground[_gi] > 0) ? _LA.ground[_gi] / PY : _fallbackFl;
      groundAreaPy += _ga;
    }
    var underAreaPy = 0;
    for (var _bi = 0; _bi < basementFloors; _bi++) {
      var _ua = (_LA.under && _LA.under[_bi] > 0) ? _LA.under[_bi] / PY : _fallbackFl;
      underAreaPy += _ua;
    }
    var floorAreaPy = existingFloors > 0 ? groundAreaPy / existingFloors : areaPy;
    var addAreaPy = round1(floorAreaPy * addFloors);
    var addUnit = Math.max(0, num(inputs.addCostPerPyeong, 650));
    var extension = Math.round(addAreaPy * addUnit);
    var months = clamp(num(inputs.months, 4), 1, 36);
    /* [2026.12.30.7] .42 — 13번: 리모델링 대출은 대출비율(%) × (수리비+증축비)로 자동 계산
       [2026.12.31.10] .56 — 기본 대출비율 70% · 금리 주담대 평균 + 1.5%p (공통 LoanDefaults 단일 출처) */
    var _rpol = loanDefaults().policyFor(inputs._target || "buyer", D.baseRate);
    var loanRatio = clamp(num(inputs.loanRatio, _rpol.remodel.loanRatio), 0, 100);
    var loan = Math.round((repair + extension) * loanRatio / 100);
    var rate = Math.max(0, num(inputs.loanRate, _rpol.remodel.loanRate));
    var interest = Math.round(loan * rate / 100 * months / 12);
    var rentBefore = Math.max(0, num(inputs.rentBeforeMan, 0));
    var rentUpliftPct = num(inputs.rentUpliftPct, 0);
    var rentAfterExisting = Math.round(rentBefore * (1 + rentUpliftPct / 100));
    var rentPerPy = areaPy > 0 ? rentBefore / areaPy : 0;
    var addedRent = Math.round(rentPerPy * addAreaPy * (1 + rentUpliftPct / 100));
    var rentAfter = rentAfterExisting + addedRent;
    /* [2026.12.31.13] .59 9번 — 보증금도 월세와 같은 방식(기존 × 인상률 + 증축분)으로 리모델링 후 값 산정 */
    var depUnitPy = (D.rentYield && D.rentYield.available) ? Number(D.rentYield.unitDepositManPy) || 0 : 0;
    var depBefore = Math.max(0, num(inputs.depositBeforeMan, Math.round(depUnitPy * areaPy)));
    var depAfterExisting = Math.round(depBefore * (1 + rentUpliftPct / 100));
    var depPerPy = areaPy > 0 ? depBefore / areaPy : 0;
    var addedDep = Math.round(depPerPy * addAreaPy * (1 + rentUpliftPct / 100));
    var depositAfter = depAfterExisting + addedDep;
    var vacancyLoss = Math.round(rentBefore * months);
    var totalInvest = repair + extension + interest;
    var totalCost = totalInvest + vacancyLoss;
    var est = Number(D.estTotalMan || 0);
    var upliftPct = num(inputs.valueUpliftPct, 0);
    var valueUplift = Math.round(est * upliftPct / 100);
    var estPerPy = areaPy > 0 ? est / areaPy : 0;
    var addedValue = Math.round(estPerPy * addAreaPy);
    var valueAfterBase = est + valueUplift + addedValue;
    /* ══ [2026.12.31.14] .60 8번 — 리모델링 후 가치도 신축과 같은 SaleValueEstimator 교차검증(시세 기반 가치 + 수익환원법) ══
       · 시세 기반 가치 = 추정시세 × (1 + 가치 상승률) + 증축 가치
       · 수익환원법 = NOI(리모델링 후 연 월세 × 80%) ÷ 시장 환원율(SaleValueEstimator.capRateFor)
       · 최종 리모델링 후 가치 = 교차검증 가중평균(SaleValueEstimator.crossCheck — 신축·임대형과 같은 함수) */
    var _rmSve = global.SaleValueEstimator || null;
    var _rmCapInfo = (_rmSve && _rmSve.capRateFor) ? _rmSve.capRateFor(D) : { capRatePct: 4.5, from: "참고 환원율 4.5%", source: "reference" };
    var _rmNoi = Math.round(rentAfter * 12 * (1 - ((_rmSve && _rmSve.OPEX_RATIO != null) ? _rmSve.OPEX_RATIO : 0.2)));
    var _rmIncome = (_rmSve && _rmSve.incomeValue) ? _rmSve.incomeValue(_rmNoi, _rmCapInfo.capRatePct) : 0;
    var _rmW = (_rmSve && _rmSve.INCOME_WEIGHT != null) ? _rmSve.INCOME_WEIGHT : 0.3;
    var _rmCross = (_rmSve && _rmSve.crossCheck) ? _rmSve.crossCheck(valueAfterBase, _rmIncome) : { valueMan: valueAfterBase, costMan: valueAfterBase, incomeMan: _rmIncome, incomeApplied: false, incomeWeight: _rmW };
    var valueAfter = _rmCross.valueMan;
    /* ══ [2027.01.01.6] .72 5번 — 예상 가치 상승의 모순 제거: 모든 화면이 같은 한 값(교차검증 후 최종 가치 − 현재 추정시세)을 쓴다 ══ */
    var valueGain = valueAfter - est;
    /* ══ [2026.12.31.13] .59 2번(확장) — 리모델링도 준공 후 대환: 공사비 대출 → 장기 주담대, 월 이자·월 순수익(신축과 같은 LoanDefaults.refinance) ══ */
    var refiRate = Math.max(0, num(inputs.refiRate, _rpol.remodel.refiRate));
    var refiLtv = clamp(num(inputs.refiLtv, _rpol.remodel.refiLtv), 0, 100);
    var refi = loanDefaults().refinance({ loanMan: loan, collateralMan: valueAfter > 0 ? valueAfter : totalInvest, ratePct: refiRate, ltvPct: refiLtv });
    var monthlyNetIncomeMan = Math.round(rentAfter - refi.monthlyInterestMan);
    var annualAfter = rentAfter * 12;
    var annualDiff = (rentAfter - rentBefore) * 12;
    /* [2027.01.01.4] .70 — 연 임대료 전체 ÷ 총 투자비(뻥튀기) 삭제 → 월세 증가분(연) ÷ 총 투자비 */
    var rentIncreaseYieldPct = totalInvest > 0 ? round1(annualDiff / totalInvest * 100) : null;
    var paybackRentMonths = rentAfter > rentBefore ? round1(totalInvest / (rentAfter - rentBefore)) : null;
    var simpleRoi = totalInvest > 0 ? round1((valueGain + annualDiff) / totalInvest * 100) : null;
    var netGain = valueGain + annualDiff - totalCost;
    return {
      areaPyeong: areaPy, costPerPyeong: costPerPy, repairMan: repair, extensionMan: extension, addFloors: addFloors, addAreaPyeong: addAreaPy,
      addCostPerPyeong: addUnit, areaAfterPyeong: round1(groundAreaPy + addAreaPy + underAreaPy), existingFloors: existingFloors,
      basementFloors: basementFloors, groundFloors: existingFloors + addFloors,
      /* [2026.12.31.14] .60 5번 — 공사기간 · 단계 분리(LoanDefaults.constructionStages 단일 출처) */
      months: months, stages: loanDefaults().constructionStages(months),
      gfaM2: round1((groundAreaPy + addAreaPy) * PY), basementAreaM2: round1(underAreaPy * PY),
      floorAreaPyeong: round1(floorAreaPy), legal: legal, structureDrawing: !!inputs.structureDrawing,
      structureDrawingRequired: legal.structureDrawingRequired,
      structureDrawingMissing: !!(legal.common && !inputs.structureDrawing),
      loanMan: loan, loanRatio: loanRatio, loanRate: rate, equityMan: Math.max(0, totalInvest - loan),
      interestMan: interest, vacancyLossMan: vacancyLoss,
      totalInvestMan: totalInvest, totalCostMan: totalCost, estMan: est, valueUpliftPct: upliftPct,
      valueUpliftMan: valueUplift, addedValueMan: addedValue, valueAfterMan: valueAfter, valueGainMan: valueGain,
      valueGainTxt: (valueGain > 0 ? "+" : "") + fmtMan(valueGain) + "원",
      /* [2026.12.31.14] .60 8번 — 리모델링 후 가치 수익환원법 교차검증 값 */
      valueCostMan: _rmCross.costMan, valueIncomeMan: _rmCross.incomeMan || 0, valueIncomeApplied: !!_rmCross.incomeApplied, valueIncomeWeightPct: Math.round((_rmCross.incomeWeight || 0) * 100),
      valueNoiMan: _rmNoi, valueCapRatePct: Number(_rmCapInfo.capRatePct) || 0, valueCapFrom: _rmCapInfo.from || "",
      rentBeforeMan: rentBefore, rentAfterMan: rentAfter, rentAfterExistingMan: rentAfterExisting, addedRentMan: addedRent,
      rentUpliftPct: rentUpliftPct,
      /* [2026.12.31.13] .59 9번 — 리모델링 후 보증금(신축과 같은 `보증금 / 월세` 병기용) */
      depositBeforeMan: depBefore, depositAfterMan: depositAfter,
      /* [2026.12.31.13] .59 2번(확장) — 준공 후 대환·월 이자·월 순수익 */
      refi: refi, refiRate: refiRate, refiLtv: refiLtv, refiLimitMan: refi.limitMan, refiLoanMan: refi.loanMan, refiCapped: refi.capped, refiExcessMan: refi.excessMan,
      refiMonthlyInterestMan: refi.monthlyInterestMan, monthlyNetIncomeMan: monthlyNetIncomeMan,
      annualBeforeMan: rentBefore * 12, annualAfterMan: annualAfter,
      rentIncreaseYieldPct: rentIncreaseYieldPct, annualRentIncreaseMan: annualDiff, paybackRentMonths: paybackRentMonths, simpleRoiPct: simpleRoi, netGainMan: netGain,
    };
  }
  /* [2026.12.30.7] .42 — 13번: 층별 용도 드롭다운(상가/주택/오피스텔) + blocked 제외한 세부 시설 목록 */
  /* [2026.12.31.6] .52 14번 — 층별 용도 단일 출처.
     지상·증축 층: idx 숫자(0=1층) → inputs.floorUses[idx]
     지하층: idx "b1"·"b2" — inputs.underUses["b1"] (기본 상가·근생) */
  function remodelUseAt(D, inputs, idx) {
    var isUnder = (typeof idx === "string" && /^b\d+$/.test(idx)) || (typeof idx === "number" && idx < 0);
    if (isUnder) {
      var key = typeof idx === "string" ? idx : ("b" + Math.abs(idx));
      var uu = inputs && inputs.underUses && inputs.underUses[key];
      /* [2026.12.31.20] .66 — 지하층은 주택 불가(「건축법」 제53조 제2항 · 시행령 제63조의6): 저장값이 '주택'이면 대장 용도로 되돌려 계산한다 */
      if (uu === "상가") return remodelUnderUseFor(D, Number(String(key).replace(/\D/g, "")) || 1);   /* .70 — 옛 '상가' 저장값 → 대장 세부 용도 */
      if (uu && FLOOR_USE_SPECS[uu] && basementUseAllowed(uu)) return uu;
      return remodelUnderUseFor(D, Number(String(key).replace(/\D/g, "")) || 1);
    }
    var u0 = inputs && Array.isArray(inputs.floorUses) ? inputs.floorUses[idx] : null;
    if (u0 === "상가") return remodelFloorUseFor(D, idx);   /* .70 — 옛 '상가' 저장값 → 대장 세부 용도 */
    if (u0 && FLOOR_USE_SPECS[u0]) return u0;
    return remodelFloorUseFor(D, idx);
  }
  function sanitizeFacilities(D, arr) {
    if (!Array.isArray(arr)) return null;
    var out = arr.slice();
    var fo = floorFacilityOptions(D || {});
    var byK = {};
    (fo || []).forEach(function (f) { byK[f.k] = f; });
    for (var i = 0; i < out.length; i++) {
      var kk = out[i] || "auto";
      if (kk !== "auto" && (!byK[kk] || byK[kk].status === "blocked")) out[i] = "auto";
    }
    return out;
  }
  /* [2026.12.29.7] 리모델링 층별 정보(기존 층 + 수직증축 층) — 3D 컷어웨이·표·PPT 공용
     [2026.12.31.6] .52 14번 — 지하층(지1·floorsBelow)을 지면선 아래 행으로 포함, 실제 층별 면적 반영
       (493㎡ ÷ 4층 = 123.25㎡), 지하 전용·면적을 지상 합계와 분리 */
  /* ══ [2027.01.01.4] .70 — 리모델링 법정 주차: 층별 세부 용도별 기준면적(지역 조례) + 「주차장법 시행령」 별표 1 비고 4·6 합산 ══
     · 지상(기존+증축) 층만 설치기준 대상(지하 상가·근생 제외 — 기존 계산 범위 유지)
     · rows: remodelFloorProgram 층 행({ use, areaM2, added, isUnderground, index, label }) · clsRes: FloorUseClassifier.classifyFloors 결과(행과 같은 순서) */
  function remodelParkingEstimate(rows, clsRes, ord) {
    var byDv = {}, comm = 0, res = 0, rawComm = 0, commDetail = [], commParts = [];
    (rows || []).forEach(function (rw, ix) {
      if (rw.isUnderground || rw.use === "필로티" || rw.use === "주차장") return;
      var a = Math.max(0, Number(rw.areaM2) || 0);
      var it = (clsRes && clsRes.items) ? clsRes.items[ix] : null;
      if (FUC && FUC.isDetailUse(rw.use) && it) {
        comm += a;
        var dv = Number(it.divisorM2) || 200;
        if (!byDv[dv]) byDv[dv] = { area: 0, uses: [], cls: it.clsShort };
        byDv[dv].area += a;
        if (byDv[dv].uses.indexOf(it.use) < 0) byDv[dv].uses.push(it.use);
      } else res += a;
    });
    Object.keys(byDv).map(Number).sort(function (a, b) { return a - b; }).forEach(function (dv) {
      var g = byDv[dv], gv = round1(g.area), ex = gv / dv, fl = _parkFloor1(ex);
      rawComm += fl;
      commDetail.push(g.uses[0] + (g.uses.length > 1 ? " 외" : "") + " " + comma1(gv) + "㎡ ÷ " + dv + " = " + (Math.round(ex * 100) / 100).toFixed(2));
      commParts.push(g.uses.join("·") + "(" + g.cls + " · " + dv + "㎡당 1대)");
    });
    var rateInfoM = jugeongyuAreaRate(ord);
    var resExclTot = round1(res) * 0.7;
    var rawResExact = res > 0 ? resExclTot / rateInfoM.le85 : 0;
    var resCount = rawResExact > 1e-9 ? Math.ceil(rawResExact - 1e-9) : 0;
    var commCount = rawComm < 1e-9 ? 0 : Math.floor(rawComm + 0.5 + 1e-9 + Math.abs(rawComm) * 1e-12);
    var count = commCount + resCount;
    var basisTxt = (comm > 0 ? "상가 시설면적 " + comma1(round1(comm)) + "㎡ — " + commParts.join(" · ") + " → 소수 첫째자리 합 " + rawComm.toFixed(1) + " → 0.5 이상 올림 " + commCount + "대" : "")
      + (res > 0 ? (comm > 0 ? " + " : "") + "주택·오피스텔 바닥면적 " + comma1(round1(res)) + "㎡ × 전용률 70% = 전용면적 " + round1(resExclTot) + "㎡ ÷ " + rateInfoM.le85 + "㎡당 1대(" + rateInfoM.classLabel + " — 주건규 제27조 표) = " + rawResExact.toFixed(2) + " → 소수점 이하 끝수 올림 " + resCount + "대" : "")
      + (comm > 0 || res > 0 ? " → 합계 " + count + "대" : "");
    return {
      count: count, commCount: commCount, resCount: resCount,
      raw: Math.round((rawComm / 1 + rawResExact) * 100) / 100, sumRounded: Math.round((rawComm + resCount) * 10 + 1e-9) / 10,
      divisor_m2: 0, key: "remodel_mixed",
      label: (comm > 0 && res > 0) ? "상가/주택 복합(층별 세부 용도 기준)" : (comm > 0 ? "상가 — 층별 세부 용도 기준" : "다가구·공동주택·오피스텔"),
      basis: basisTxt, basisDetail: commDetail, approx: res > 0, gfa_m2: round1(comm + res), commM2: round1(comm), resM2: round1(res),
      facilityParts: commParts,
      note: "「주차장법 시행령」 별표 1 비고 4·6호(상가 — 용도별 소수 첫째자리 합산 후 0.5 이상 올림, 총 1대 미만 0대) · 층별 세부 용도의 법정 분류·기준면적은 「건축법 시행령」 별표 1(시행 2027.01.01)과 지역 주차장 조례 별표",
      local_note: parkingOrdMeta(ord, "mixed").basis_text,
      ordinance: parkingOrdMeta(ord, "mixed"),
    };
  }
  /* ══ [2027.01.01.4] .70 — 증축으로 추가 설치해야 하는 주차대수 — 「주차장법 시행령」 별표 1 비고 제5호 ══
     본문: 일반 시설물은 증축으로 면적이 증가하는 부분에만 설치기준 적용
     단서: 표 제5호 시설물(다가구·공동주택·오피스텔)은 증축 후 전체면적 기준 − 증축 전 면적 기준 차액
     비고 6: 먼저 증축하는 부분의 산정 수가 0.5 미만이면 나중 부분과 합산해 0.5 이상 올림 · 전체 총주차대수 1대 미만이면 0 */
  function remodelExtraParking(rows, clsRes, ord, parkAll) {
    rows = rows || [];
    var addedIdx = [];
    rows.forEach(function (rw, ix) { if (rw.added && !rw.isUnderground) addedIdx.push(ix); });
    /* 증축 전(기존) 법정 대수 — 참고값(툴팁) */
    var beforeRows = rows.filter(function (rw) { return !rw.added; });
    var beforeCls = FUC ? FUC.classifyFloors(beforeRows.map(function (rw) { return { use: rw.use, areaM2: rw.areaM2 }; }), ord) : null;
    var beforePark = remodelParkingEstimate(beforeRows, beforeCls, ord);
    var beforeCount = Number(beforePark.count) || 0;
    var afterCount = Number(parkAll && parkAll.count) || 0;
    if (!addedIdx.length) {
      return { need: 0, mode: "none", beforeCount: beforeCount, afterCount: afterCount,
        basis: "증축 0개층 — 증축으로 면적이 증가하는 부분이 없어 추가 주차 의무가 없습니다(「주차장법 시행령」 별표 1 비고 제5호)" };
    }
    var detailAll = addedIdx.every(function (ix) { return FUC && FUC.isDetailUse(rows[ix].use) && clsRes && clsRes.items[ix]; });
    if (detailAll) {
      var raws = [], parts = [];
      addedIdx.forEach(function (ix) {
        var it = clsRes.items[ix], area = round1(rows[ix].areaM2), raw = area / (Number(it.divisorM2) || 200);
        raws.push(raw);
        parts.push(rows[ix].label + " " + it.use + " " + comma1(area) + "㎡ ÷ " + it.divisorM2 + "㎡당 1대 = " + (Math.round(raw * 100) / 100).toFixed(2) + "대");
      });
      var needRaw;
      if (raws[0] >= 0.5) { needRaw = 0; raws.forEach(function (x) { needRaw += Math.floor(x + 0.5 + 1e-9); }); }
      else { var sumRaw = 0; raws.forEach(function (x) { sumRaw += x; }); needRaw = Math.floor(sumRaw + 0.5 + 1e-9); }
      if (afterCount < 1) needRaw = 0;   /* 비고 6 단서 — 시설물 전체 총주차대수가 1대 미만이면 0 */
      return { need: needRaw, mode: "addition_only", raws: raws, parts: parts, beforeCount: beforeCount, afterCount: afterCount,
        basis: "증축으로 면적이 증가하는 부분에만 설치기준을 적용(「주차장법 시행령」 별표 1 비고 제5호 본문) — " + parts.join(" · ") + " → " + needRaw + "대" };
    }
    /* 표 제5호 시설물(주택·오피스텔): 증축 후 전체 − 증축 전 차액 */
    var need = Math.max(0, afterCount - beforeCount);
    return { need: need, mode: "house_diff", beforeCount: beforeCount, afterCount: afterCount,
      basis: "표 제5호 시설물(주택·오피스텔) — 증축 후 전체 " + afterCount + "대 − 증축 전 " + beforeCount + "대 = " + need + "대 (「주차장법 시행령」 별표 1 비고 제5호 단서)" };
  }
  function remodelFloorProgram(D, inputs, r) {
    inputs = inputs || {}; r = r || {};
    var existingFloors = Math.max(1, Math.round(Number(r.existingFloors) || remodelExistingFloors(D)));
    var addFloors = Math.max(0, Math.round(Number(r.addFloors) || 0));
    var basementFloors = Math.max(0, Math.min(10, Number(r.basementFloors != null ? r.basementFloors : remodelBasementFloors(D)) || 0));
    var totalFloors = existingFloors + addFloors;
    var areaPy = Number(r.areaPyeong) || 0;
    var _LA = global.RemodelModel.floorAreas(D || {});
    var fallbackM2 = (areaPy * PY) / Math.max(1, existingFloors + basementFloors);
    var groundAreas = [];
    for (var gi = 0; gi < existingFloors; gi++) groundAreas.push(round1(_LA.ground && _LA.ground[gi] > 0 ? _LA.ground[gi] : fallbackM2));
    var underAreas = [];
    for (var bi = 0; bi < basementFloors; bi++) underAreas.push(round1(_LA.under && _LA.under[bi] > 0 ? _LA.under[bi] : fallbackM2));
    var addAreaM2 = round1(groundAreas[existingFloors - 1] || fallbackM2);
    var floorAreaM2 = addAreaM2;
    /* [2026.12.31.14] .60 1번 — 건축물대장 층별개요(지하 포함) 실제 용도·기타용도·면적·입점 상호
       [2026.12.31.14] .60 2번 — 노후 건물 주차는 대장상 기존 대수(0대)를 솔직히 표시 + 증축 추가 필요/여유 공간 */
    var _progFp = remodelProgram(D || {});
    var rows = [], uses = [], heights = [], z = 0, i;
    var applySetback = !!(inputs.setbackOn !== false && zoneAppliesSetback(D.zone));
    for (i = 0; i < existingFloors; i++) {
      var useI = remodelUseAt(D, inputs, i);
      var spI = FLOOR_USE_SPECS[useI] || FLOOR_USE_SPECS["주택"];
      var hI = i === 0 ? spI.firstH : spI.typicalH;
      var z0I = z; z += hI;
      var areaI = groundAreas[i];
      var pgI = _progFp.ground[i] || null;
      rows.push({ index: i, label: (i + 1) + "층", use: useI, floorHeightM: hI, areaM2: areaI,
        exclM2: round1(areaI * spI.excl), setbackM: 0, z0: round2(z0I), z1: round2(z),
        isUnderground: false, added: false, rentMan: 0, depositMan: 0, saleMan: 0, annualMan: 0,
        ledgerMainPurps: pgI ? pgI.mainPurps : "", ledgerEtcPurps: pgI ? pgI.etcPurps : "", ledgerUse: pgI ? pgI.use : "",
        ledgerAreaM2: pgI ? pgI.areaM2 : 0, tenants: pgI ? (pgI.tenants || []).slice() : [] });
      uses.push(useI); heights.push(hI);
    }
    for (i = 0; i < addFloors; i++) {
      var idx = existingFloors + i;
      var useAdd = remodelUseAt(D, inputs, idx);
      var spA = FLOOR_USE_SPECS[useAdd] || FLOOR_USE_SPECS["주택"];
      var hA = spA.typicalH;
      var z0A = z; z += hA;
      var setbackA = 0;
      if (applySetback && z > 10) {
        var reqA = setbackRequired(z, D.zone, D).required_m;
        setbackA = Math.max(0, round2(reqA - 1.5));
      }
      rows.push({ index: idx, label: (idx + 1) + "층", use: useAdd, floorHeightM: hA, areaM2: addAreaM2,
        exclM2: round1(addAreaM2 * spA.excl), setbackM: setbackA, z0: round2(z0A), z1: round2(z),
        isUnderground: false, added: true, rentMan: 0, depositMan: 0, saleMan: 0, annualMan: 0,
        ledgerMainPurps: "", ledgerEtcPurps: "", ledgerUse: "", ledgerAreaM2: 0, tenants: [] });
      uses.push(useAdd); heights.push(hA);
    }
    /* 지하층(지면선 아래) — 대장 지하층수를 그대로 반영, 용도 선택(대장 용도 → 없으면 상가·근생) */
    for (var ubi = 1; ubi <= basementFloors; ubi++) {
      var useU = remodelUseAt(D, inputs, "b" + ubi);
      var spU = FLOOR_USE_SPECS[useU] || FLOOR_USE_SPECS["상가"];
      var hU = 3.4;
      var z1U = -((ubi - 1) * hU); var z0U = z1U - hU;
      var areaU = underAreas[ubi - 1];
      var puU = (_progFp.under || [])[ubi - 1] || null;
      rows.push({ index: -ubi, label: "지하" + ubi + "층", use: useU, floorHeightM: hU, areaM2: areaU,
        exclM2: round1(areaU * (spU.excl || 0)), setbackM: 0, z0: round2(z0U), z1: round2(z1U),
        isUnderground: true, basement: true, basementNo: ubi, added: false,
        rentMan: 0, depositMan: 0, saleMan: 0, annualMan: 0,
        ledgerMainPurps: puU ? puU.mainPurps : "", ledgerEtcPurps: puU ? puU.etcPurps : "", ledgerUse: puU ? puU.use : "",
        ledgerAreaM2: puU ? puU.areaM2 : 0, tenants: puU ? (puU.tenants || []).slice() : [] });
    }
    var rentTotal = Math.max(0, Number(r.rentAfterMan) || 0);
    /* ══ [2027.01.01.14] .80 4번 — 리모델링 층별 월세(후)·보증금(후) 배분: 지하1층도 1~3층과 같은 floorRentPlan 목록에 넣어
       직방 `지하` 실호가(표본>0)를 같은 공통배율로 반영한다(표본 없는 필지에서만 지하 계수 0.35 폴백 — floorRentPlan 내부 단일 처리). ══ */
    var underRows = rows.filter(function (rwU) { return rwU.isUnderground; });
    var frPlanR = floorRentPlan(D, uses, underRows.map(function (rwU) { return rwU.use; }));
    var wRentR = [], wDepR = [], underSeq = 0;
    rows.forEach(function (row, k) {
      var wIdx = row.isUnderground ? (uses.length + underSeq++) : row.index;
      wRentR.push({ idx: k, w: (frPlanR.rent[wIdx] || 0) * (row.areaM2 || 0) });
      wDepR.push({ idx: k, w: (frPlanR.dep[wIdx] || 0) * (row.areaM2 || 0) });
    });
    allocateFloorWeights(rows, wRentR, rentTotal, "rentMan");
    /* [2026.12.31.13] .59 9번 — 보증금도 신축과 같은 방식(직방 층별 보증금 실호가 우선)으로 층별 배분 */
    var depositTotalR = Math.max(0, Number(r.depositAfterMan) || 0);
    allocateFloorWeights(rows, wDepR, depositTotalR, "depositMan");
    rows.forEach(function (row) { row.saleMan = 0; row.annualMan = (row.rentMan || 0) * 12; });
    var totExclGround = 0, totExclUnder = 0, groundAreaSum = 0, underAreaSum = 0;
    rows.forEach(function (rw2) {
      if (rw2.isUnderground) { totExclUnder += rw2.exclM2 || 0; underAreaSum += rw2.areaM2 || 0; }
      else { totExclGround += rw2.exclM2 || 0; groundAreaSum += rw2.areaM2 || 0; }
    });
    var totAreaExact = round1(groundAreaSum);
    var totAreaAll = round1(groundAreaSum + underAreaSum);
    /* ══ [2027.01.01.4] .70 — 층별 세부 용도 실시간 자동 판정(건축법 별표 1 분류 + 주차 기준) + 주차 대수 재계산 ══
       · 건물 안 같은 용도 바닥면적 합계 → 법정 분류(1종근생/2종근생/일반업무시설 …) 와 주차 기준면적(지역 조례)을 각 층 배지·주차 계산이 함께 쓴다 */
    var facRm = sanitizeFacilities(D, inputs.floorFacilities) || [];
    var _ordRm = parkingOrdinanceFor(D);
    var _clsRm = FUC ? FUC.classifyFloors(rows.map(function (rw) { return { use: rw.use, areaM2: rw.areaM2 }; }), _ordRm) : null;
    if (_clsRm) rows.forEach(function (rw, ix) { if (_clsRm.items[ix]) rw.classBadge = _clsRm.items[ix]; });
    var parkRm = remodelParkingEstimate(rows, _clsRm, _ordRm);
    /* ══ [2026.12.31.14] .60 2번 — 노후 건물 주차 정직 표시: 대장 기존 주차를 임의로 채우지 않는다 ══
       · 기존 주차 = 건축물대장 부설주차장 대수(D.bld.parkingCnt) — 40년 된 건물은 0대가 실제
       · 추가로 필요한 주차 = 법정 주차(증축 후 전체 기준) − 기존 주차 (최소 0)
       · 현장 여유 공간 = 건축면적을 뺀 나지(옥외)에 실제로 들어가는 주차칸 수(outdoorStallCapacity 단일 출처) */
    var existingParkCnt = Math.max(0, Math.round(Number(D && D.bld && D.bld.parkingCnt) || 0));
    var legalParkCnt = Number(parkRm.count) || 0;
    /* [2027.01.01.4] .70 — 비고 제5호: 증축으로 면적이 증가하는 부분만(일반 시설물) / 주택·오피스텔은 전체 차액 */
    var parkExtra = remodelExtraParking(rows, _clsRm, _ordRm, parkRm);
    var addParkNeed = Math.max(0, Number(parkExtra.need) || 0);
    var siteFreeStalls = 0, siteFreeM2 = 0;
    try {
      /* 현장 여유 공간 — 신축 주차와 같은 공통 판정(parkingFeasibility · SitePlacementPlanner)의 옥외 실제 배치 용량 */
      var _feasRm = parkingFeasibility(D || {}, Math.max(1, addParkNeed));
      siteFreeStalls = Number(_feasRm && _feasRm.outdoor && _feasRm.outdoor.geomCapacity) || 0;
      siteFreeM2 = Number(_feasRm && _feasRm.freeArea) || 0;
    } catch (eFree) { siteFreeStalls = 0; siteFreeM2 = 0; }
    var siteFreeShort = Math.max(0, addParkNeed - siteFreeStalls);
    var useBasisTxt = _progFp.hasRows
      ? ("건축물대장 층별개요 기준 — 지상 " + (existingFloors) + "층" + (basementFloors > 0 ? " · 지하 " + basementFloors + "층" : "") + " (용도·기타용도·면적 자동 세팅)")
      : "건축물대장 층별개요 없음 — 기본 용도로 세팅";
    return {
      floors: totalFloors, existingFloors: existingFloors, addFloors: addFloors,
      basementFloors: basementFloors, groundFloors: totalFloors,
      uses: uses, heights: heights, rows: rows,
      floorFacilities: facRm, parking: parkRm, parkingMode: "none", parkingModeLabel: "",
      /* [2026.12.31.14] .60 2번 — 기존 주차(대장) · 추가 필요 · 현장 여유 공간 */
      existingParkCnt: existingParkCnt, legalParkCnt: legalParkCnt, addParkNeed: addParkNeed, parkExtra: parkExtra, siteFreeStalls: siteFreeStalls, siteFreeShort: siteFreeShort, siteFreeM2: siteFreeM2,
      gfaM2: totAreaExact, floorAreaM2: floorAreaM2, totalAreaM2: totAreaAll,
      totalExclM2: round1(totExclGround), totalUnderExclM2: round1(totExclUnder), totalExclAllM2: round1(totExclGround + totExclUnder),
      basementAreaM2: round1(underAreaSum), totalHeightM: round1(z),
      monthlyTotalMan: rentTotal, depositTotalMan: depositTotalR, saleTotalMan: 0, annualTotalMan: rentTotal * 12,
      useBasis: useBasisTxt, useSource: "remodel", isShophouse: false, remodel: true,
      applySetback: applySetback,
      /* [2026.12.29.9] 32번 — 층별 월세(후) 배분 근거 */
      rentBasis: frPlanR.basis || "", rentMode: frPlanR.mode || "", rentGroups: frPlanR.groups || [],
    };
  }

  /* ══ [2027.01.01.18] .84 6번 — 리모델링 층별 정보 [동별] 보기 단일 헬퍼 ══
     · `[전체]` 보기는 remodelFloorProgram(모든 동 합산) 그대로, `[A동]` 등 특정 동 보기는 이 함수가
       그 동 건축물대장 층별현황(floors[])으로 층 행을 만든다(임대료·분양가는 전체 합계에서만 배분).
     · 각 동 행은 그 동 건축면적·연면적·층수·사용승인일을 함께 돌려준다. */
  function remodelDongSnap(D, inputs, r, dongIdx) {
    D = D || {}; inputs = inputs || {};
    var dongs = bldDongs(D);
    var d = dongs[dongIdx];
    if (!d) return null;
    var gf = Math.max(0, Math.round(Number(d.grnd_flr) || 0));
    var uf = Math.max(0, Math.round(Number(d.ugrnd_flr) || 0));
    if (!(gf > 0)) gf = 1;
    var ledger = Array.isArray(d.floors) ? d.floors : [];
    var gLed = {}, uLed = {};
    ledger.forEach(function (f) {
      if (!f) return;
      var nm = String(f.flrNoNm || f.name || ""), gb = String(f.flrGb || "");
      var under = /지하/.test(gb) || /^지하/.test(nm) || /^지\s*\d/.test(nm);
      var no = Math.abs(Number(f.flrNo) || 0);
      if (!no) { var mm = /(\d+)/.exec(nm); no = mm ? Number(mm[1]) : 0; }
      if (!(no > 0)) return;
      if (under) uLed[no] = f;
      else if (!(/옥탑/.test(gb) || /옥탑/.test(nm))) gLed[no] = f;
    });
    var totalM2 = Number(d.total_area) || 0;
    var perM2 = totalM2 > 0 ? totalM2 / Math.max(1, gf + uf) : 0;
    /* [2027.01.01.21] .87 6번 — 동별 보기 기본 용도는 '그 동 대장 층별개요'에서 단일 헬퍼로 매칭(전체 입력값 상속 X)
       · 예: B동 1층 대장 `정비공장 · (정비공장, 검사장)` → 공장(공장·정비공장). 대장이 없을 때만 전체 입력값으로 폴백 */
    function dongLedgerUse(lf, fb) {
      if (FUC && lf) {
        var lu0 = FUC.ledgerToUse(lf.mainPurps || "", lf.etcPurps || "");
        if (lu0 && FLOOR_USE_SPECS[lu0]) return lu0;
      }
      return fb;
    }
    var rows = [], uses = [], heights = [], z = 0, i;
    for (i = 0; i < gf; i++) {
      var lf = gLed[i + 1] || null;
      var useI = dongLedgerUse(lf, remodelUseAt(D, inputs, i));
      var spI = FLOOR_USE_SPECS[useI] || FLOOR_USE_SPECS["주택"];
      var hI = i === 0 ? spI.firstH : spI.typicalH;
      var z0I = z; z += hI;
      var areaI = lf ? (Number(lf.area) || perM2) : perM2;
      rows.push({ index: i, label: (i + 1) + "층", use: useI, floorHeightM: hI, areaM2: round1(areaI),
        exclM2: round1(areaI * spI.excl), setbackM: 0, z0: round2(z0I), z1: round2(z), isUnderground: false,
        added: false, rentMan: 0, depositMan: 0, saleMan: 0, annualMan: 0, dongOnly: true,
        ledgerMainPurps: lf ? (lf.mainPurps || "") : "", ledgerEtcPurps: lf ? (lf.etcPurps || "") : "",
        ledgerUse: "", ledgerAreaM2: lf ? (Number(lf.area) || 0) : 0, tenants: [] });
      uses.push(useI); heights.push(hI);
    }
    for (var ubi = 1; ubi <= uf; ubi++) {
      var lu = uLed[ubi] || null;
      var useU = dongLedgerUse(lu, remodelUseAt(D, inputs, "b" + ubi));
      var spU = FLOOR_USE_SPECS[useU] || FLOOR_USE_SPECS["상가"];
      var hU = 3.4;
      var z1U = -((ubi - 1) * hU), z0U = z1U - hU;
      var areaU = lu ? (Number(lu.area) || perM2) : perM2;
      rows.push({ index: -ubi, label: "지하" + ubi + "층", use: useU, floorHeightM: hU, areaM2: round1(areaU),
        exclM2: round1(areaU * (spU.excl || 0)), setbackM: 0, z0: round2(z0U), z1: round2(z1U),
        isUnderground: true, basement: true, basementNo: ubi, added: false, rentMan: 0, depositMan: 0, saleMan: 0, annualMan: 0, dongOnly: true,
        ledgerMainPurps: lu ? (lu.mainPurps || "") : "", ledgerEtcPurps: lu ? (lu.etcPurps || "") : "",
        ledgerUse: "", ledgerAreaM2: lu ? (Number(lu.area) || 0) : 0, tenants: [] });
    }
    var gfa = 0, excl = 0;
    rows.forEach(function (rw) { if (!rw.isUnderground) { gfa += rw.areaM2; excl += rw.exclM2; } });
    return {
      floors: gf, existingFloors: gf, addFloors: 0, basementFloors: uf, groundFloors: gf,
      uses: uses, heights: heights, rows: rows, floorFacilities: [],
      parking: null, parkingMode: "none", parkingModeLabel: "",
      existingParkCnt: Number(d.parking_cnt) || 0, legalParkCnt: 0, addParkNeed: 0, parkExtra: {},
      siteFreeStalls: 0, siteFreeShort: 0, siteFreeM2: 0,
      gfaM2: round1(gfa), floorAreaM2: round1(gfa), totalAreaM2: round1(gfa),
      totalExclM2: round1(excl), totalUnderExclM2: 0, totalExclAllM2: round1(excl), basementAreaM2: 0,
      totalHeightM: round1(z), monthlyTotalMan: 0, depositTotalMan: 0, saleTotalMan: 0, annualTotalMan: 0,
      useBasis: "", useSource: "remodel", isShophouse: false, remodel: true, applySetback: false,
      rentBasis: "", rentMode: "", rentGroups: [],
      dongOnly: true,
      dong: { name: d.name || "", mainAnnex: d.main_annex || "", mainPurps: d.main_purps || "", etcPurps: d.etc_purps || "",
        strct: d.strct || "", totalArea: totalM2, archArea: Number(d.arch_area) || 0, grndFlr: gf, ugrndFlr: uf,
        useAprDay: d.use_apr_day || "", approvalYear: d.approval_year || null, parkingCnt: Number(d.parking_cnt) || 0 },
    };
  }

  /* ── 매입·임대 보유 ─────────────────────────────────────────────────── */
  function monthlyPaymentWon(principalWon, ratePct, years) {
    var n = Math.max(1, Math.round(years * 12));
    var r = ratePct / 100 / 12;
    if (principalWon <= 0) return 0;
    if (r <= 0) return principalWon / n;
    return principalWon * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
  }
  function buyholdDefaults(D) {
    var price = D.estTotalMan || 0;
    var rentUnit = D.rentYield && D.rentYield.available ? D.rentYield.unitRentManPy : 0;
    var curPy = D.bld && D.bld.exists ? bldTotArea(D) / PY : D.landAreaM2 / PY;
    var monthlyRent = D.rentMarket && D.rentMarket.available ? D.rentMarket.monthlyRentMan : (rentUnit > 0 ? Math.round(rentUnit * curPy) : 0);
    var deposit = D.rentMarket && D.rentMarket.available ? D.rentMarket.monthlyDepositMan : 0;
    return {
      priceMan: price, ltvPct: 70, loanMan: Math.round(price * 0.7), loanRate: round2(Number(D.baseRate || 0) || 4.9), termYears: 30,
      depositMan: deposit, monthlyRentMan: monthlyRent, vacancyPct: 5, opexPct: 10, holdYears: 5,
      houseCount: 1, adjusted: false, over85: false, miscCostMan: 0,
    };
  }
  function calcBuyhold(inputs, D) {
    inputs = inputs || {};
    /* [2027.01.02.9] .96 4번 — 1단계 주인 호가를 매입가에 반영(직접 고친 경우 그 값 우선) → 취득세·중개보수·대출·수익률 연동 */
    var askMan = askManOf(inputs);
    var askApplied = askOverrides(inputs, "priceMan", askMan);
    var price = askApplied ? askMan : Math.max(0, num(inputs.priceMan, 0));
    var kind = taxKindOf(D.propKind, D.jimok);
    var acq = calcAcquisitionWon(price * 10000, kind, { jimok: D.jimok, houseCount: num(inputs.houseCount, 1), adjusted: !!inputs.adjusted, over85: !!inputs.over85 });
    var acqTaxMan = Math.round(acq.totalTax / 10000);
    var fee = calcBrokerFee({ deal: "sale", prop: brokerPropOf(D.propKind), priceMan: price });
    var buyFeeMan = Math.round(fee.totalWon / 10000);
    var miscMan = Math.max(0, num(inputs.miscCostMan, 0));
    /* 호가 반영으로 매입가가 바뀌면 기본 대출(매입가 × LTV%)도 같은 비율로 다시 잡는다 */
    var loanRaw = (askApplied && !fieldTouched(inputs, "loanMan")) ? Math.round(price * clamp(num(inputs.ltvPct, 70), 0, 100) / 100) : num(inputs.loanMan, 0);
    var loan = clamp(loanRaw, 0, price);
    var equity = Math.max(0, price + acqTaxMan + buyFeeMan + miscMan - loan);
    var monthlyRent = Math.max(0, num(inputs.monthlyRentMan, 0));
    var deposit = Math.max(0, num(inputs.depositMan, 0));
    var grossAnnual = monthlyRent * 12;
    var vacancyPct = clamp(num(inputs.vacancyPct, 0), 0, 100);
    var opexPct = clamp(num(inputs.opexPct, 0), 0, 100);
    var vacancyLoss = Math.round(grossAnnual * vacancyPct / 100);
    var opex = Math.round(grossAnnual * opexPct / 100);
    var noi = grossAnnual - vacancyLoss - opex;
    var rate = Math.max(0, num(inputs.loanRate, 0));
    var years = clamp(num(inputs.termYears, 30), 1, 50);
    var monthlyPay = monthlyPaymentWon(loan * 10000, rate, years) / 10000;
    var annualDebt = monthlyPay * 12;
    var annualCash = noi - annualDebt;
    var monthlyCash = annualCash / 12;
    var capRate = price > 0 ? noi / price * 100 : null;
    var coc = equity > 0 ? annualCash / equity * 100 : null;
    var dscr = annualDebt > 0 ? noi / annualDebt : null;
    return {
      priceMan: price, acqTaxMan: acqTaxMan, acqDetail: acq, buyFeeMan: buyFeeMan, miscMan: miscMan,
      loanMan: loan, equityMan: equity, totalCashInMan: equity,
      grossAnnualMan: grossAnnual, vacancyLossMan: vacancyLoss, opexMan: opex, noiMan: noi,
      monthlyPayMan: round1(monthlyPay), annualDebtMan: round1(annualDebt), annualCashFlowMan: round1(annualCash), monthlyCashFlowMan: round1(monthlyCash),
      capRatePct: capRate != null ? round1(capRate) : null, cashOnCashPct: coc != null ? round1(coc) : null,
      dscr: dscr != null ? round2(dscr) : null, leveragePct: (coc != null && capRate != null) ? round1(coc - capRate) : null,
      depositMan: deposit, monthlyRentMan: monthlyRent, holdYears: num(inputs.holdYears, 5),
      askMan: askMan, askApplied: askApplied,
    };
  }

  /* ── 단기 매입·매각 ─────────────────────────────────────────────────── */
  function flipDefaults(D) {
    var price = D.estTotalMan || 0;
    var rate = Number(D.baseRate || 0) || 4.9;
    return {
      buyPriceMan: price, sellPriceMan: Math.round(price * 1.08), holdMonths: 6,
      ltvPct: 70, loanMan: Math.round(price * 0.7), loanRate: round2(rate + 1.0),
      holdingCostMonthlyMan: Math.max(0, Math.round(price * 0.0007)), miscMan: 0,
      acqAssumed: true,
    };
  }
  function calcFlip(inputs, D, opts) {
    inputs = inputs || {};
    opts = opts || {};
    /* [2027.01.02.9] .96 4번 — 1단계 주인 호가를 매입가에 반영(직접 고친 경우 그 값 우선) */
    var askMan = askManOf(inputs);
    var askApplied = askOverrides(inputs, "buyPriceMan", askMan);
    var buy = askApplied ? askMan : Math.max(0, num(inputs.buyPriceMan, 0));
    var sell = Math.max(0, num(inputs.sellPriceMan, 0));
    var hold = clamp(num(inputs.holdMonths, 6), 1, 120);
    var kind = taxKindOf(D.propKind, D.jimok);
    var isHouse = isHouseKind(kind);
    var acq = calcAcquisitionWon(buy * 10000, kind, { jimok: D.jimok, houseCount: 1, adjusted: false, over85: false });
    var acqTaxMan = Math.round(acq.totalTax / 10000);
    var buyFee = calcBrokerFee({ deal: "sale", prop: brokerPropOf(D.propKind), priceMan: buy });
    var sellFee = calcBrokerFee({ deal: "sale", prop: brokerPropOf(D.propKind), priceMan: sell });
    var buyFeeMan = Math.round(buyFee.totalWon / 10000), sellFeeMan = Math.round(sellFee.totalWon / 10000);
    var loanRaw = (askApplied && !fieldTouched(inputs, "loanMan")) ? Math.round(buy * clamp(num(inputs.ltvPct, 70), 0, 100) / 100) : num(inputs.loanMan, 0);
    var loan = clamp(loanRaw, 0, buy);
    var rate = Math.max(0, num(inputs.loanRate, 0));
    var interest = Math.round(loan * rate / 100 * hold / 12);
    var holding = Math.round(Math.max(0, num(inputs.holdingCostMonthlyMan, 0)) * hold);
    var misc = Math.max(0, num(inputs.miscMan, 0));
    var saleDate = opts.saleDate || todayIso();
    var acqDate = isoMinusMonths(hold, saleDate);
    var tax = calcTransferTax({ salePriceWon: sell * 10000, acquisitionCostWon: buy * 10000, acquireDate: acqDate, saleDate: saleDate, isHouse: isHouse });
    var transferTaxMan = Math.round(tax.totalTax / 10000);
    var totalCosts = acqTaxMan + buyFeeMan + sellFeeMan + interest + holding + transferTaxMan + misc;
    var netProfit = sell - buy - totalCosts;
    var cashInvested = Math.max(0, buy - loan) + acqTaxMan + buyFeeMan + holding + misc;
    var roi = cashInvested > 0 ? netProfit / cashInvested * 100 : null;
    var annualRoi = roi != null ? roi * 12 / hold : null;
    /* 손익분기 매도가 — netProfit=0 이 되는 매도가 (양도세 재계산 반복) */
    function netAt(s) {
      var tx = calcTransferTax({ salePriceWon: s * 10000, acquisitionCostWon: buy * 10000, acquireDate: acqDate, saleDate: saleDate, isHouse: isHouse });
      var sf = calcBrokerFee({ deal: "sale", prop: brokerPropOf(D.propKind), priceMan: s });
      return s - buy - (acqTaxMan + buyFeeMan + Math.round(sf.totalWon / 10000) + interest + holding + Math.round(tx.totalTax / 10000) + misc);
    }
    var lo = buy * 0.5, hi = Math.max(sell * 1.6, buy * 1.5), be = null;
    if (netAt(lo) < 0 && netAt(hi) > 0) {
      for (var i = 0; i < 40; i++) {
        var mid = (lo + hi) / 2;
        if (netAt(mid) < 0) lo = mid; else hi = mid;
      }
      be = Math.round(hi);
    } else if (netAt(buy) >= 0) {
      be = buy;
    }
    var sensitivity = [-10, -5, 0, 5, 10].map(function (d) {
      var s = Math.round(sell * (1 + d / 100));
      var tx = calcTransferTax({ salePriceWon: s * 10000, acquisitionCostWon: buy * 10000, acquireDate: acqDate, saleDate: saleDate, isHouse: isHouse });
      var sf = calcBrokerFee({ deal: "sale", prop: brokerPropOf(D.propKind), priceMan: s });
      var c = acqTaxMan + buyFeeMan + Math.round(sf.totalWon / 10000) + interest + holding + Math.round(tx.totalTax / 10000) + misc;
      return { deltaPct: d, sellMan: s, netProfitMan: s - buy - c };
    });
    return {
      buyPriceMan: buy, sellPriceMan: sell, holdMonths: hold, acqTaxMan: acqTaxMan, buyFeeMan: buyFeeMan, sellFeeMan: sellFeeMan,
      interestMan: interest, holdingMan: holding, transferTaxMan: transferTaxMan, transferTaxDetail: tax, miscMan: misc,
      totalCostsMan: totalCosts, netProfitMan: netProfit, profitPctOfBuy: buy > 0 ? round1(netProfit / buy * 100) : null,
      cashInvestedMan: Math.round(cashInvested), roiPct: roi != null ? round1(roi) : null, annualRoiPct: annualRoi != null ? round1(annualRoi) : null,
      breakevenSaleMan: be, acqDateUsed: acqDate, saleDateUsed: saleDate, sensitivity: sensitivity, askMan: askMan, askApplied: askApplied,
      costBreakdown: [
        { label: "취득세", value: acqTaxMan, kind: "cost" },
        { label: "매수 중개보수", value: buyFeeMan, kind: "cost" },
        { label: "대출이자", value: interest, kind: "cost" },
        { label: "보유비용", value: holding, kind: "cost" },
        { label: "매도 중개보수", value: sellFeeMan, kind: "cost" },
        { label: "양도소득세", value: transferTaxMan, kind: "cost" },
        { label: "기타", value: misc, kind: "cost" },
      ],
    };
  }

  /* ── 실거주·내집마련 ────────────────────────────────────────────────── */
  function liveDefaults(D) {
    var price = D.estTotalMan || 0;
    var rate = Number(D.baseRate || 0) || 4.9;
    return {
      priceMan: price, equityPct: 30, loanMan: Math.round(price * 0.7), loanRate: round2(rate), termYears: 30,
      annualIncomeMan: 6000, existingMonthlyDebtMan: 0, ltvPct: 70, dsrPct: 40,
      acqKind: taxKindOf(D.propKind, D.jimok), houseCount: 1, adjusted: false, over85: false,
      legalFeeMan: Math.round(price * 0.005), brokerMan: Math.round(calcBrokerFee({ deal: "sale", prop: brokerPropOf(D.propKind), priceMan: price }).totalWon / 10000),
      movingRepairMan: 500, monthlyLivingCostMan: 25,
    };
  }
  function calcLive(inputs, D) {
    inputs = inputs || {};
    /* [2027.01.02.9] .96 4번 — 1단계 주인 호가를 매입가에 반영(직접 고친 경우 그 값 우선) → 취득세·부대비용·대출 한도 연동 */
    var askMan = askManOf(inputs);
    var askApplied = askOverrides(inputs, "priceMan", askMan);
    var price = askApplied ? askMan : Math.max(0, num(inputs.priceMan, 0));
    var acq = calcAcquisitionWon(price * 10000, inputs.acqKind || taxKindOf(D.propKind, D.jimok), { jimok: D.jimok, houseCount: num(inputs.houseCount, 1), adjusted: !!inputs.adjusted, over85: !!inputs.over85 });
    var acqTaxMan = Math.round(acq.totalTax / 10000);
    var brokerMan = (askApplied && !fieldTouched(inputs, "brokerMan")) ? Math.max(0, Math.round(calcBrokerFee({ deal: "sale", prop: brokerPropOf(D.propKind), priceMan: price }).totalWon / 10000)) : Math.max(0, num(inputs.brokerMan, 0));
    var legalMan = (askApplied && !fieldTouched(inputs, "legalFeeMan")) ? Math.max(0, Math.round(price * 0.005)) : Math.max(0, num(inputs.legalFeeMan, 0));
    var movingMan = Math.max(0, num(inputs.movingRepairMan, 0));
    var loanRaw = (askApplied && !fieldTouched(inputs, "loanMan")) ? Math.round(price * clamp(num(inputs.ltvPct, 70), 0, 100) / 100) : num(inputs.loanMan, 0);
    var loan = Math.max(0, loanRaw);
    var rate = Math.max(0, num(inputs.loanRate, 0));
    var years = clamp(num(inputs.termYears, 30), 1, 50);
    var monthlyPay = monthlyPaymentWon(loan * 10000, rate, years) / 10000;
    var living = Math.max(0, num(inputs.monthlyLivingCostMan, 0));
    var monthlyHousing = monthlyPay + living;
    var totalCash = price + acqTaxMan + brokerMan + legalMan + movingMan - loan;
    /* 한도: LTV 한도 + DSR 한도 */
    var ltvPct = clamp(num(inputs.ltvPct, 70), 0, 100);
    var ltvCapMan = Math.round(price * ltvPct / 100);
    var income = Math.max(0, num(inputs.annualIncomeMan, 0));
    var dsrPct = clamp(num(inputs.dsrPct, 40), 0, 100);
    var existing = Math.max(0, num(inputs.existingMonthlyDebtMan, 0));
    var maxMonthlyDebt = Math.max(0, income / 12 * dsrPct / 100 - existing);
    var r = rate / 100 / 12, n = Math.round(years * 12);
    var dsrCapMan = 0;
    if (maxMonthlyDebt > 0 && n > 0) {
      dsrCapMan = r > 0 ? Math.round(maxMonthlyDebt * (1 - Math.pow(1 + r, -n)) / r) : Math.round(maxMonthlyDebt * n);
    }
    var loanLimitMan = Math.min(ltvCapMan, dsrCapMan || ltvCapMan);
    return {
      priceMan: price, acqTaxMan: acqTaxMan, brokerMan: brokerMan, legalMan: legalMan, movingMan: movingMan,
      loanMan: loan, monthlyPayMan: round1(monthlyPay), livingMan: living, monthlyHousingMan: round1(monthlyHousing),
      totalCashMan: Math.round(totalCash), ltvCapMan: ltvCapMan, dsrCapMan: dsrCapMan, loanLimitMan: Math.round(loanLimitMan),
      dsrRatioPct: income > 0 ? round1((monthlyPay + existing) / (income / 12) * 100) : null,
      requiredEquityMan: Math.max(0, price + acqTaxMan + brokerMan + legalMan + movingMan - loan),
      totalAcqCostMan: acqTaxMan + brokerMan + legalMan + movingMan,
      totalInterestMan: Math.round(monthlyPay * n - loan),
      askMan: askMan, askApplied: askApplied,
    };
  }

  /* ── 상가 창업·입점 ─────────────────────────────────────────────────── */
  function startupDefaults(D) {
    var areaPy = (D.bld && D.bld.exists && bldTotArea(D) > 0) ? Math.round(bldTotArea(D) / PY) : 30;
    var monthlyRent = D.rentMarket && D.rentMarket.available ? D.rentMarket.monthlyRentMan : 150;
    return {
      areaPyeong: areaPy, depositMan: 3000, premiumMan: 0, interiorPerPyeongMan: 60,
      equipmentMan: 1000, reserveMonths: 3, monthlyRentMan: monthlyRent, mgmtMan: 30,
      laborMan: 450, utilitiesMan: 30, otherFixedMan: 20, cogsPct: 35, cardFeePct: 2.0,
      avgTicketMan: 4.5, openDays: 26, targetMonthlySalesMan: 0,
    };
  }
  function calcStartup(inputs, D) {
    inputs = inputs || {};
    var areaPy = Math.max(0, num(inputs.areaPyeong, 30));
    var deposit = Math.max(0, num(inputs.depositMan, 0));
    var premium = Math.max(0, num(inputs.premiumMan, 0));
    var interior = Math.max(0, num(inputs.interiorMan, Math.round(areaPy * num(inputs.interiorPerPyeongMan, 60))));
    var equipment = Math.max(0, num(inputs.equipmentMan, 0));
    var rent = Math.max(0, num(inputs.monthlyRentMan, 0));
    var mgmt = Math.max(0, num(inputs.mgmtMan, 0));
    var labor = Math.max(0, num(inputs.laborMan, 0));
    var util = Math.max(0, num(inputs.utilitiesMan, 0));
    var other = Math.max(0, num(inputs.otherFixedMan, 0));
    var fixed = rent + mgmt + labor + util + other;
    var reserveMonths = clamp(num(inputs.reserveMonths, 3), 0, 24);
    var reserve = Math.round(fixed * reserveMonths);
    var initial = deposit + premium + interior + equipment + reserve;
    var cogsPct = clamp(num(inputs.cogsPct, 35), 0, 95);
    var cardPct = clamp(num(inputs.cardFeePct, 2), 0, 10);
    var marginPct = Math.max(0.01, 100 - cogsPct - cardPct);
    var breakeven = fixed / (marginPct / 100);
    var openDays = Math.max(1, num(inputs.openDays, 26));
    var daily = breakeven / openDays;
    var avgTicket = Math.max(0.1, num(inputs.avgTicketMan, 4.5));
    var customers = daily / avgTicket;
    var target = Math.max(0, num(inputs.targetMonthlySalesMan, 0));
    var targetAuto = target > 0 ? target : Math.round(breakeven * 1.25);
    var monthlyProfit = targetAuto * marginPct / 100 - fixed;
    return {
      areaPyeong: areaPy, depositMan: deposit, premiumMan: premium, interiorMan: interior, equipmentMan: equipment,
      reserveMan: reserve, fixedMonthlyMan: Math.round(fixed), initialInvestMan: Math.round(initial),
      marginPct: round1(marginPct), breakevenMonthlyMan: Math.round(breakeven), breakevenDailyMan: round1(daily),
      breakevenCustomersDay: round1(customers), avgTicketMan: avgTicket, openDays: openDays,
      targetMonthlySalesMan: targetAuto, monthlyProfitMan: Math.round(monthlyProfit),
      marginOfSafetyPct: targetAuto > 0 ? round1((targetAuto - breakeven) / targetAuto * 100) : null,
      paybackMonths: monthlyProfit > 0 ? round1(initial / monthlyProfit) : null,
      annualRoiPct: initial > 0 ? round1(monthlyProfit * 12 / initial * 100) : null,
      monthlyCostItems: [
        { label: "월세", value: rent }, { label: "관리비", value: mgmt }, { label: "인건비", value: labor },
        { label: "공과금·기타", value: util + other },
      ],
    };
  }

  /* ── 매도 정산(비교 ① '매도 정산' 상세) ─────────────────────────────── */
  function sellDefaults(D, regOwners) {
    var est = D.estTotalMan || 0;
    var acqPrice = 0, acqDate = "", assumed = true;
    var owners = Array.isArray(regOwners) ? regOwners : [];
    var o0 = owners.length ? owners[0] : null;
    var cause0 = "", share0 = 1;
    if (o0) {
      var p = String(o0.acquisitionCost || o0.price || "").replace(/[^0-9.]/g, "");
      var pn = Number(p);
      if (pn > 0) {
        /* OCR 금액은 원/만원 혼재 — 1억 미만이면 만원 단위로 간주 */
        acqPrice = pn >= 100000000 ? Math.round(pn / 10000) : Math.round(pn);
        assumed = false;
      }
      if (o0.acquireDate || o0.changed_at) acqDate = String(o0.acquireDate || o0.changed_at).slice(0, 10);
      cause0 = String(o0.cause || "");
      if (o0.share) { var sf = String(o0.share); if (/^\d+\/\d+$/.test(sf)) { var ab = sf.split("/"); share0 = Number(ab[0]) / Number(ab[1]); } else if (/%$/.test(sf)) share0 = Number(sf.replace("%", "")) / 100; }
      if (owners.length > 1) share0 = 1;   /* 여러 명이면 1인분 기준으로 본다 */
    }
    if (!acqDate) acqDate = isoMinusMonths(60);
    /* ══ [2027.01.01.5] .71 — 취득가액 미입력(0원) 자동 처리: 공시지가 이력 연동(공통 헬퍼 BibiShared.acqValueEstimate) ══
       · 증여·상속 → 등기원인일 공시지가 × 대지면적 × 지분 / 매매·보존·기타 → 환산취득가액
       · 이력 없음(unknown)이면 예전처럼 추정시세 70% 가정(방식은 화면에 미확인으로 표시) */
    var acqMethod = "user", acqLabel = "등기부 거래가액", acqNote = "", acqEstimated = false, acqBasisText = "";
    if (!acqPrice) {
      var bs = global.BibiShared || {};
      var estF = (typeof bs.acqValueEstimate === "function") ? bs.acqValueEstimate({
        acqMan: 0, saleMan: est, cause: cause0, acquireDate: acqDate, saleDate: todayIso(),
        trend: D.trend || [], trendLabels: D.trendLabels || [], areaM2: Number(D.landAreaM2) || 0, shareFrac: share0,
      }) : { mode: "unknown", costMan: 0, label: "취득가액 미확인", note: "" };
      if (estF.mode === "gongsi" || estF.mode === "hwanSan") {
        acqPrice = Math.max(0, Math.round(Number(estF.costMan) || 0)); acqMethod = estF.mode; acqLabel = estF.label; acqNote = estF.note || "";
        acqBasisText = estF.basisText || ""; acqEstimated = true; assumed = false;
      } else {
        acqPrice = Math.round(est * 0.7); acqMethod = "assumed70"; acqLabel = "취득가 미확인 — 추정시세 70% 가정";
        acqNote = (estF && estF.note) || "공시지가 이력이 없어 자동 추정 못함 — 추정시세 70% 가정(직접 입력 권장)";
        assumed = true; acqEstimated = true;
      }
    }
    var maxClaim = Number(D.registryMaxClaimWon || 0);
    /* [2026.12.29.5] 취득가 확인 시 필요경비 자동 추정 — [.71] 자동 추정 취득가(공시지가·환산)도 추정 */
    var expEst = ((!assumed || acqMethod === "gongsi" || acqMethod === "hwanSan") && acqPrice > 0) ? estimateSellExpense(acqPrice, D) : null;
    return {
      salePriceMan: est, acqPriceMan: acqPrice, acqDate: acqDate, acqAssumed: assumed,
      acqMethod: acqMethod, acqLabel: acqLabel, acqNote: acqNote, acqEstimated: acqEstimated, acqBasisText: acqBasisText,
      /* [2027.01.01.7] .73 3번 — 환산취득가액 재산출용 취득원인·지분(매도가 변경 시 양도가액 비례로 다시 계산) */
      acqCause: cause0, acqShareFrac: share0,
      /* [2027.01.01.5] .71 — 매도 정산 양도세 개정 입력 기본값(1주택·비조정 → 중과 없음) */
      transferHouseCount: "1", transferAdjusted: "0", transferResideYears: "",
      expenseMan: expEst ? expEst.totalMan : 0, expenseAuto: !!expEst, expenseDetail: expEst || null,
      loanBalanceMan: Math.round(maxClaim / 10000), otherCostMan: 0, saleDate: todayIso(),
    };
  }
  function calcSell(inputs, D) {
    inputs = inputs || {};
    /* [2027.01.02.9] .96 4번 — 1단계 주인 호가가 있으면 매도가 기본값으로 반영(매도가를 직접 고친 경우 그 값 우선) */
    var askMan = askManOf(inputs);
    var askApplied = askOverrides(inputs, "salePriceMan", askMan);
    var sale = askApplied ? askMan : Math.max(0, num(inputs.salePriceMan, 0));
    var acqPrice = Math.max(0, num(inputs.acqPriceMan, 0));
    /* [2026.12.30.4] .39 — 세금 상세 계산 팝업 결과(_taxPopup.transfer / _taxPopup.acq)가 있으면 그 내역을 그대로 반영 */
    var txPop = (inputs._taxPopup && inputs._taxPopup.transfer) ? inputs._taxPopup.transfer : null;
    var acqPop = (inputs._taxPopup && inputs._taxPopup.acq) ? inputs._taxPopup.acq : null;
    var kind = taxKindOf(D.propKind, D.jimok);
    var tax, taxMan, expenseMan, gainMan;
    var acqMethod = inputs.acqMethod || (inputs.acqAssumed ? "assumed70" : "user");
    var acqLabel = inputs.acqLabel || (acqMethod === "user" ? "직접 입력·등기 거래가액" : "취득가 미확인 — 추정시세 70% 가정");
    var acqNote = inputs.acqNote || "", acqBasisText = inputs.acqBasisText || "", acqEstimated = !!inputs.acqEstimated;
    if (txPop) {
      if (Number(txPop.saleMan) > 0) sale = Math.max(0, Math.round(Number(txPop.saleMan)));
      if (Number(txPop.costMan) > 0) acqPrice = Math.max(0, Math.round(Number(txPop.costMan)));
      expenseMan = Math.max(0, Number(txPop.expenseMan) || 0);
      taxMan = Math.max(0, Math.round(Number(txPop.totalTaxMan) || 0));
      gainMan = (txPop.gainMan != null) ? Number(txPop.gainMan) : (sale - acqPrice);
      if (txPop.acqModeText) { acqLabel = txPop.acqModeText; }
      if (txPop.acqNote) acqNote = txPop.acqNote;
      if (txPop.acqMethod) acqMethod = txPop.acqMethod;
      if (askApplied && Math.abs(sale - askMan) >= 1) askApplied = false;
      tax = { totalTax: taxMan * 10000, incomeTax: Math.round((Number(txPop.incomeTaxMan) || 0) * 10000), localTax: Math.round((Number(txPop.localTaxMan) || 0) * 10000),
        months: txPop.months || 0, marginalRatePct: txPop.marginalRatePct || 0, ltcgRatePct: txPop.ltcgRatePct || 0,
        owners: txPop.owners || [], split: !!txPop.split, parts: txPop.parts || [], popup: true, nonTaxableNote: txPop.nonTaxableNote || "", saleDate: txPop.saleDate || "" };
    } else {
      expenseMan = Math.max(0, num(inputs.expenseMan, 0));
      tax = calcTransferTax({
        salePriceWon: sale * 10000, acquisitionCostWon: acqPrice * 10000, expenseWon: expenseMan * 10000,
        acquireDate: inputs.acqDate || "", saleDate: inputs.saleDate || todayIso(), isHouse: isHouseKind(kind),
        /* [2027.01.01.6] .72 21번 — 주택이 아닌 물건은 주택 수·조정대상지역·거주연수를 아예 적용하지 않는다(중과·거주공제 방어) */
        houseCount: isHouseKind(kind) ? Math.max(1, Number(inputs.transferHouseCount) || 1) : 1,
        adjusted: isHouseKind(kind) ? (String(inputs.transferAdjusted) === "1" || inputs.transferAdjusted === true) : false,
        resideYears: isHouseKind(kind) ? Math.max(0, Number(inputs.transferResideYears) || 0) : 0,
      });
      taxMan = Math.round(tax.totalTax / 10000);
      gainMan = sale - acqPrice;
    }
    var fee = calcBrokerFee({ deal: "sale", prop: brokerPropOf(D.propKind), priceMan: sale });
    var feeMan = Math.round(fee.totalWon / 10000);
    var loanBal = Math.max(0, num(inputs.loanBalanceMan, 0));
    var other = Math.max(0, num(inputs.otherCostMan, 0));
    var netCash = sale - taxMan - feeMan - loanBal - other;
    return {
      salePriceMan: sale, acqPriceMan: acqPrice, acqAssumed: !!inputs.acqAssumed, acqDate: inputs.acqDate || "", askApplied: askApplied, askMan: askMan,
      acqMethod: acqMethod, acqLabel: acqLabel, acqNote: acqNote, acqEstimated: acqEstimated, acqBasisText: acqBasisText,
      expenseMan: expenseMan, expenseAuto: !!inputs.expenseAuto, expenseDetail: inputs.expenseDetail || null,
      taxApplied: !!txPop, acqApplied: !!acqPop, acqPopup: txPop ? acqPop : acqPop, taxPopup: txPop,
      gainMan: gainMan, transferTaxMan: taxMan, transferTaxDetail: tax, brokerFeeMan: feeMan,
      /* [2026.12.31.14] .60 6번 — 중개보수 계산 내역(산식·요율·VAT) 노출 */
      brokerFeeDetail: { ok: !!fee.ok, rate: fee.rate, capMan: fee.capMan || 0, capApplied: !!fee.capApplied, propKind: brokerPropOf(D.propKind),
        rawMan: Math.round((fee.rawFeeWon || 0) / 10000), vatMan: Math.round((fee.vatWon || 0) / 10000), totalMan: feeMan,
        rateSrcText: fee.rateSrcText || "", ordinanceName: fee.ordinanceName || "", ordinanceDate: fee.ordinanceDate || "", ordinanceRegion: fee.ordinanceRegion || "", rateSource: fee.rateSource || "" },
      loanBalanceMan: loanBal, otherCostMan: other, totalDeductionMan: taxMan + feeMan + loanBal + other,
      netCashMan: netCash, takeHomePct: sale > 0 ? round1(netCash / sale * 100) : null,
      burdenPct: sale > 0 ? round1((taxMan + feeMan + other) / sale * 100) : null,
      costBreakdown: [
        { label: "양도소득세", value: taxMan, kind: "cost" },
        { label: "중개보수", value: feeMan, kind: "cost" },
        { label: "대출 상환", value: loanBal, kind: "cost" },
        { label: "기타 비용", value: other, kind: "cost" },
      ],
    };
  }

  /* ── 🧭 잘 모르겠어요 — 매도 vs 리모델링 vs 신축 3칸 비교 ──────────────── */
  function compare3(D, opts) {
    opts = opts || {};
    var cases = recommendCases(D, { target: opts.target || "buyer" });
    var sell = calcSell(sellDefaults(D, opts.regOwners), D);
    var remodel = calcRemodel(remodelDefaults(D), D);
    var rbIn = rebuildDefaults(D, cases, { target: opts.target || "buyer" });
    /* [2027.01.01.3] .69 — calcRebuild 는 inputs._target 으로 주인(토지 제외)·매수인(토지 포함)을 가른다.
       대상(옵션)만 넘기고 _target 을 빼먹으면 주인 비교에서도 토지 포함(매수인)으로 계산돼 어긋났다. */
    rbIn._target = normTarget(opts.target || "buyer");
    var rebuild = calcRebuild(rbIn, D, cases);
    /* [2027.01.01.3] .69 — 주인(!includeLand) ③철거·신축 카드: profitMan=회수 현금 · compareDiffMan=실제 순이익 */
    var rbPL = rebuildProfitLabels(rebuild, rebuildSaleLabelMode(rebuild));
    var cards = [
      {
        key: "sell", go: "sell", title: "① 매도 정산", icon: "🏷️", cls: "c1",
        headline: fmtMan(sell.netCashMan), unit: "원", bigCls: "",
        sub: "추정시세 " + fmtMan(sell.salePriceMan) + "원에서 양도세·중개보수·대출 상환을 뺀 실수령 현금",
        rows: [
          ["매도가(추정)", fmtMan(sell.salePriceMan) + "원"],
          ["양도세", "−" + fmtMan(sell.transferTaxMan) + "원"],
          ["중개보수", "−" + fmtMan(sell.brokerFeeMan) + "원"],
          ["실수령 비율", fmtPctPlain(sell.takeHomePct)],
        ],
        chart: sell.netCashMan,
      },
      {
        key: "remodel", go: "remodel", title: "② 리모델링·보유", icon: "🧰", cls: "c2",
        headline: fmtMan(remodel.netGainMan), unit: "원", bigCls: "acc",
        sub: "수리비 " + fmtMan(remodel.totalInvestMan) + "원 → 가치 변화 " + remodel.valueGainTxt + " · 월세 " + fmtMan(remodel.rentBeforeMan) + "→" + fmtMan(remodel.rentAfterMan) + "원",
        rows: [
          ["총 투자비", fmtMan(remodel.totalInvestMan) + "원"],
          [remodel.valueGainMan >= 0 ? "예상 가치 상승" : "예상 가치 변화", remodel.valueGainTxt],
          ["예상 월세", fmtMan(remodel.rentBeforeMan) + "→" + fmtMan(remodel.rentAfterMan) + "원"],
          ["회수기간(월세증가)", remodel.paybackRentMonths != null ? remodel.paybackRentMonths + "개월" : "-"],
        ],
        chart: remodel.netGainMan,
      },
      {
        key: "rebuild", go: "rebuild", title: "③ 철거·신축", icon: "🏗️", cls: "c3",
        /* [2027.01.01.4] .70 — 주인 카드: 큰 숫자 = 매각 시 실제 순이익 · 매수인: 기존 개발이익 · 임대는 실제 순수익률(세전) */
        headline: rbPL.owner ? (rbPL.realNetProfitMan != null ? fmtMan(rbPL.realNetProfitMan) : "-") : (rebuild.profitMan != null ? fmtMan(rebuild.profitMan) : fmtMan(rebuild.totalProjectCostMan)),
        unit: "원", bigCls: rbPL.owner ? rbPL.realCls : "gold",
        sub: rbPL.owner
          ? (rebuild.name + " " + rebuild.floors + "층 · " + areaLabel("연면적", rebuild.gfaM2) + " — " + rbPL.profitKpi + " " + rbPL.realTxt + " · 회수 현금 " + rbPL.profitTxt + "(땅값 차감 전)")
          : (rebuild.name + " " + rebuild.floors + "층 · " + areaLabel("연면적", rebuild.gfaM2) + " — 총사업비 " + fmtMan(rebuild.totalProjectCostMan) + "원"),
        rows: (rbPL.owner ? [
          ["총사업비 (토지 제외)", fmtMan(rebuild.totalProjectCostMan) + "원"],
          ["땅값 (매도 정산 추정시세)", fmtMan(rbPL.landValMan) + "원"],
          [rbPL.profitKpi, rbPL.realTxt],
          ["회수 현금 (땅값 차감 전)", rbPL.profitTxt],
        ] : [
          ["총사업비", fmtMan(rebuild.totalProjectCostMan) + "원"],
          ["예상 매각가", rebuild.saleValueMan > 0 ? fmtMan(rebuild.saleValueMan) + "원" : "표본 부족"],
          ["예상 월세", rebuild.monthlyRentMan > 0 ? fmtMan(rebuild.monthlyRentMan) + "원" : "-"],
          ["임대 실제 순수익률(세전)", rbPL.rentYieldPct != null ? rbPL.rentYieldPct + "%" : "-"],
        ]),
        chart: rebuild.profitMan != null ? (rbPL.owner && rbPL.diffMan != null ? rbPL.diffMan : rebuild.profitMan) : (rebuild.saleValueMan || 0),
      },
    ];
    return { cards: cards, rebuild: rebuild, remodel: remodel, sell: sell, cases: cases, chartValues: [sell.netCashMan, remodel.netGainMan, rebuild.profitMan != null ? (rbPL.owner && rbPL.diffMan != null ? rbPL.diffMan : rebuild.profitMan) : rebuild.saleValueMan], chartLabels: ["매도 정산 실수령", "리모델링 순이익", rbPL.chartLabel + (rbPL.owner ? " (땅값 차감)" : "")] };
  }

  /* ── 공동중개 마스킹 — 연락처·비밀메모·등기부·소유정보 제거 ────────────── */
  var CO_PRIVATE_KEY_RE = /^(registry|landOwnership|roadOwnership|land_ownership|road_ownership|private_memo|privateMemo|owners|owner|ownerName|owner_name|landlord|landlord_phone|landlordPhone|landlord_contact|contact|contact_phone|phone|mobile|email|tenantName|tenant_name)$/i;
  function sanitizeForCobroker(obj) {
    if (obj === null || obj === undefined) return obj;
    if (Array.isArray(obj)) return obj.map(sanitizeForCobroker);
    if (typeof obj !== "object") return obj;
    var out = {};
    Object.keys(obj).forEach(function (k) {
      if (CO_PRIVATE_KEY_RE.test(k)) return;
      out[k] = sanitizeForCobroker(obj[k]);
    });
    return out;
  }

  /* ── [2026.12.29.5] 매도 필요경비 자동 추정 (취득가 확인 시) ─────────────
     취득세(일반 4.6% · 농지 3.4% · 주택 1주택 1.1~3.5%) + 매수 중개보수(상한요금+VAT) + 등기비(법무사비 ~0.2%) */
  function estimateSellExpense(acqPriceMan, D) {
    var priceMan = Math.max(0, Number(acqPriceMan) || 0);
    if (!(priceMan > 0)) return { ok: false, totalMan: 0, acqTaxMan: 0, brokerFeeMan: 0, legalFeeMan: 0 };
    var D2 = D || {};
    var kind = taxKindOf(D2.propKind, D2.jimok);
    var acq = calcAcquisitionWon(priceMan * 10000, kind, { jimok: D2.jimok || "", houseCount: 1, adjusted: false, over85: false });
    var acqTaxMan = Math.round(acq.totalTax / 10000);
    var fee = calcBrokerFee({ deal: "sale", prop: brokerPropOf(D2.propKind), priceMan: priceMan });
    var feeMan = Math.round(fee.totalWon / 10000);
    var legalMan = Math.round(clamp(priceMan * 0.002, 30, 250));
    return {
      ok: true, acqTaxMan: acqTaxMan, brokerFeeMan: feeMan, legalFeeMan: legalMan,
      acqRatePct: round2(acq.acqRate + acq.eduRate + acq.ruralRate), totalMan: acqTaxMan + feeMan + legalMan,
    };
  }

  /* ── [2026.12.29.5] 용도별 현실 층고 — 1층(근생·상가) + 기준층 ───────────
     [2026.12.29.5] 11번 — 상가주택 층별 용도(상가/주택/오피스텔/필로티) 선택 시 용도별 층고 반영 */
  var FLOOR_PROFILES = {
    commercial: { first: 4.2, typical: 3.6 }, shophouse: { first: 4.2, typical: 3.3 },
    residential: { first: 3.2, typical: 3.2 }, default: { first: 3.3, typical: 3.3 },
  };
  var FLOOR_USE_SPECS = {
    "상가":    { firstH: 4.2, typicalH: 3.6, excl: 0.85, rentW: 1.0,  costF: 1.0,  color: "#2563eb" },
    "주택":    { firstH: 3.2, typicalH: 3.2, excl: 0.72, rentW: 0.78, costF: 0.95, color: "#0f766e" },
    "오피스텔": { firstH: 3.0, typicalH: 3.0, excl: 0.60, rentW: 0.95, costF: 1.08, color: "#7c3aed" },
    "필로티":  { firstH: 3.6, typicalH: 3.6, excl: 0.0,  rentW: 0.0,  costF: 0.0,  color: "#64748b" },
    "주차장":  { firstH: 3.4, typicalH: 3.4, excl: 0.0,  rentW: 0.0,  costF: 0.0,  color: "#94a3b8" },
    /* [2027.01.01.18] .84 2번 — 공장/창고 단독 모드 층별 용도(상가·주거 혼합 용도 대신 공장·창고만)
       · 층고·전용률은 기존 상가 기준과 같게 두어 계산 수치가 흔들리지 않게 한다 */
    "공장":   { firstH: 4.2, typicalH: 3.6, excl: 0.85, rentW: 1.0,  costF: 1.0,  color: "#b45309" },
    "창고":   { firstH: 4.2, typicalH: 3.6, excl: 0.85, rentW: 1.0,  costF: 1.0,  color: "#0891b2" },
  };
  /* [2026.12.30.5] .40 — 층별 용도 드롭다운에서 필로티 제거. 필로티는 [주차 배치 → 1층 필로티] 선택 시에만 1층에 자동 연동된다 */
  var FLOOR_USE_CHOICES = ["상가", "주택", "오피스텔"];
  /* ══ [2027.01.01.4] .70 — 리모델링 세부 용도(소매점·일반음식점·휴게음식점·사무소·학원·의원·판매·숙박·운동시설·기타 근생) ══
     · 단일 출처 = modules/floor_use_classifier.js (FloorUseClassifier) — 세부 용도는 상가와 같은 층고·전용률·색을 쓴다. */
  var FUC = global.FloorUseClassifier || null;
  if (FUC) FUC.USES.forEach(function (u) { if (!FLOOR_USE_SPECS[u.k]) FLOOR_USE_SPECS[u.k] = FLOOR_USE_SPECS["상가"]; });
  /* 용도 → 계산용 큰 분류(세부 상가 용도는 모두 "상가") */
  function floorUseCat(u) { return (FUC && FUC.isDetailUse(u)) ? "상가" : String(u || ""); }
  function isDetailFloorUse(u) { return !!(FUC && FUC.isDetailUse(u)); }
  /* 필지 용도지역(행위제한)상 가능한 세부 용도만 — 기존 floorFacilityOptions 와 같은 allowed/conditional/blocked 판정 재사용 */
  function remodelUseOptions(D) {
    var items = actItemsOf(D || {});
    var out = [];
    if (!FUC) return out;
    /* [2027.01.01.21] .87 6번 — 공장·창고는 행위제한 항목에 있을 때(공업·녹지·관리지역 등)만 보여 준다 */
    var IND_KEYS = { "공장": 1, "창고": 1 };
    var indZoneOk = [];
    try { indZoneOk = (global.IndustrialMode && IndustrialMode.industrialKeysForZone) ? (IndustrialMode.industrialKeysForZone((D || {}).zone) || []) : []; } catch (eIZ) { indZoneOk = []; }
    FUC.USES.forEach(function (u) {
      var st = "";
      var ms = items.length ? actMatchesFor(items, u.pats) : [];
      if (ms.length) {
        if (ms.some(function (x) { return x.status === "allowed"; })) st = "allowed";
        else if (ms.some(function (x) { return x.status === "conditional"; })) st = "conditional";
        else st = "blocked";
      }
      if (IND_KEYS[u.k] && !ms.length && !indZoneOk.length) return;
      if (st !== "blocked") out.push({ k: u.k, nm: u.nm, status: st });
    });
    return out;
  }
  /* ══ [2026.12.31.14] .60 2번 — 층별 용도 색상 단일 출처 ══
     기존에는 initFloorViewer 안에만 `fcolor` 가 있어서 3D 조감도(startThree)의 리모델링 분기에서
     `fcolor is not defined` 예외가 나 슬래브(1~4층 벽체)가 통째로 만들어지지 않았고 옥상 파라펫만 떴다.
     → 모듈 스코프로 올려 조감도·단면도가 같은 함수를 쓴다. */
  function floorUseColor(use) {
    var sp = FLOOR_USE_SPECS[use] || FLOOR_USE_SPECS["주택"];
    return sp.color;
  }
  /* [2026.12.30.4] .39 — 상가 층 세부 시설 선택 → 주차장법 시행령 별표 1(시행 2026. 8. 28.) 부설주차장 기준 자동 재계산
     · 제1·2종 근린생활시설·숙박: 시설면적 200㎡당 1대 (별표 1 제3호)
     · 의료시설·판매시설·업무시설(오피스텔 제외): 150㎡당 1대 (별표 1 제2호)
     · 학원(교육연구시설): 표에 없는 시설 → 그 밖의 건축물 300㎡당 1대 (별표 1 제11호) */
  /* ── [2026.12.31.2] .48 — 전국 시·도/시·군 주차장 조례 별표(data/parking_ordinances.json) ──────────────
     · 법제처 국가법령정보센터 자치법규 별표 원본(.hwp/.hwpx)을 rhwp export-tables 로 추출한 값만 싣는다.
     · 파일에 없는 지역(또는 PNU 없음)은 「주차장법 시행령」 별표 1 기본 기준을 적용하고 UI 에 정확히 표시한다. */
  var PARK_ORD = null;
  var PARK_ORD_PROMISE = null;
  /* 단위 테스트용 — 브라우저는 fetch 로 같은 JSON 을 넣는다 */
  function setParkingOrdinanceData(d) { if (d && d.regions) { PARK_ORD = d; return true; } return false; }
  function loadParkingOrdinances() {
    if (PARK_ORD_PROMISE) return PARK_ORD_PROMISE;    try {
      PARK_ORD_PROMISE = fetch("data/parking_ordinances.json", { cache: "no-store" })
        .then(function (r) { return (r && r.ok) ? r.json() : null; })
        .then(function (d) {
          if (d && d.regions) PARK_ORD = d;
          try { if (S && S.open && typeof refreshData === "function") refreshData(); } catch (e) {}
          return PARK_ORD;
        })
        .catch(function () { return null; });
    } catch (e) { PARK_ORD_PROMISE = null; }
    return PARK_ORD_PROMISE;
  }
  function parkingOrdinanceFor(D) {
    if (!PARK_ORD || !PARK_ORD.regions) return null;
    var pnu = String((D && D.pnu) || "").replace(/\D/g, "");
    if (pnu.length >= 5) {
      if (PARK_ORD.regions[pnu.slice(0, 5)]) return PARK_ORD.regions[pnu.slice(0, 5)];
      if (PARK_ORD.regions[pnu.slice(0, 2)]) return PARK_ORD.regions[pnu.slice(0, 2)];
    }
    return null;
  }
  function fmtOrdDate(t) {
    var m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(t || ""));
    return m ? (m[1] + "." + Number(m[2]) + "." + Number(m[3]) + ".") : String(t || "");
  }
  function parkingOrdinanceBasis(ord) {
    if (ord && ord.rules) {
      return "적용 기준: " + (ord.ordinance_name || "") + (ord.table_label ? " " + ord.table_label : "") + " (시행 " + fmtOrdDate(ord.effective_date) + ")";
    }
    return "미확인 지역 — 주차장법 시행령 별표 1 기본 기준 적용";
  }
  function parkingOrdMeta(ord, ruleKey) {
    var hasOrd = !!(ord && ord.rules);
    return {
      applied: hasOrd, region_key: ord ? (ord.region_key || "") : "", region_name: ord ? (ord.region_name || "") : "",
      ordinance_name: ord ? (ord.ordinance_name || "") : "주차장법 시행령 [별표 1]",
      table_label: ord ? (ord.table_label || "") : "[별표 1]",
      effective_date: ord ? (ord.effective_date || "") : "2026-08-28",
      parsed_from: ord ? (ord.parsed_from || "") : "national_fallback",
      source_url: ord ? (ord.source_url || "") : "", rule_key: ruleKey || "",
      basis_text: parkingOrdinanceBasis(hasOrd ? ord : null),
    };
  }
  function ordDivisorForFacility(f, ord) {
    var dv = Number(f && f.divisor) || 200;
    if (!(ord && ord.rules)) return dv;
    var k = String((f && f.k) || "auto");
    var rk = (k === "edu") ? "other" : ((k === "med" || k === "sale" || k === "office") ? "office" : "neighborhood");
    var r = ord.rules[rk];
    if (r && Number(r.divisor_m2) > 0) return Number(r.divisor_m2);
    return dv;
  }
  var FLOOR_FACILITIES = [
    { k: "auto", nm: "기본 — 제2종근생 기준(200㎡당 1대)", short: "기본", divisor: 200, pats: [] },
    { k: "c1", nm: "제1종근린생활시설 — 200㎡당 1대", short: "1종근생", divisor: 200, pats: [/제1종\s*근린생활/, /제1종근생/] },
    { k: "c2", nm: "제2종근린생활시설(사무소·음식점 등) — 200㎡당 1대", short: "2종근생", divisor: 200, pats: [/제2종\s*근린생활/, /제2종근생/, /사무소/] },
    { k: "edu", nm: "학원·교육연구시설 — 300㎡당 1대(그 밖의 건축물)", short: "학원", divisor: 300, pats: [/교육연구시설/, /학원/] },
    { k: "med", nm: "의원·의료시설 — 150㎡당 1대", short: "의원", divisor: 150, pats: [/의료시설/, /의원/] },
    { k: "sale", nm: "판매시설 — 150㎡당 1대", short: "판매", divisor: 150, pats: [/판매시설/] },
    { k: "office", nm: "업무시설(사무소) — 150㎡당 1대", short: "사무소", divisor: 150, pats: [/업무시설/] },
    { k: "stay", nm: "숙박시설 — 200㎡당 1대", short: "숙박", divisor: 200, pats: [/숙박시설/] },
  ];
  function facilityDef(k) {
    for (var i = 0; i < FLOOR_FACILITIES.length; i++) if (FLOOR_FACILITIES[i].k === k) return FLOOR_FACILITIES[i];
    return FLOOR_FACILITIES[0];
  }
  /* 토지이음 행위제한(allowed/conditional) 기반 필터 — 불가(X) 시설은 선택지에서 빼고 조건부(△)는 표시한다 */
  function floorFacilityOptions(D) {
    var items = actItemsOf(D);
    var ord = parkingOrdinanceFor(D);
    return FLOOR_FACILITIES.map(function (f) {
      var st = "";
      if (f.k !== "auto" && items.length) {
        var ms = actMatchesFor(items, f.pats);
        if (ms.length) {
          if (ms.some(function (x) { return x.status === "allowed"; })) st = "allowed";
          else if (ms.some(function (x) { return x.status === "conditional"; })) st = "conditional";
          else st = "blocked";
        }
      }
      /* [2026.12.31.2] .48 — 조례가 확인된 지역은 세부 시설 라벨·기준면적도 조례 숫자로 표시 */
      var dv = ordDivisorForFacility(f, ord);
      var nm = f.nm;
      if (ord && ord.rules && dv !== f.divisor) nm = nm.replace(/\d+(?:\.\d+)?㎡당 1대/, dv + "㎡당 1대");
      return { k: f.k, nm: nm, short: f.short, divisor: dv, status: st };
    });
  }
  var PARAPET_H = 1.5;
  function floorProfileFor(caseName) {
    var nm = String(caseName || "");
    if (/근린생활|근생|상업|업무|판매|의료|위락/.test(nm)) return { key: "commercial", first: FLOOR_PROFILES.commercial.first, typical: FLOOR_PROFILES.commercial.typical };
    if (/상가주택/.test(nm)) return { key: "shophouse", first: FLOOR_PROFILES.shophouse.first, typical: FLOOR_PROFILES.shophouse.typical };
    if (/다가구|다세대|오피스텔|단독주택|주택|아파트|연립/.test(nm)) return { key: "residential", first: FLOOR_PROFILES.residential.first, typical: FLOOR_PROFILES.residential.typical };
    return { key: "default", first: FLOOR_PROFILES.default.first, typical: FLOOR_PROFILES.default.typical };
  }
  function firstFloorHFor(caseName, typicalH) {
    var t = Number(typicalH) || 3.3;
    var nm = String(caseName || "");
    if (/근린생활|근생|상업|업무|판매|의료|위락/.test(nm)) return round2(t + 0.6);
    if (/상가주택/.test(nm)) return round2(t + 0.9);
    return round2(t);
  }
  function buildingHeight(caseName, typicalH, floors) {
    var n = Math.max(1, Math.round(Number(floors) || 1));
    var t = Number(typicalH) || 3.3;
    return round1(firstFloorHFor(caseName, t) + (n - 1) * t);
  }
  function isShophouseCase(name) { return /상가주택/.test(String(name || "")); }
  /* ══ [2026.12.31.5] .51 — 4번: 상가/상가주택 기본 층별 용도 추천 ══════════════════════════════
     · 기존 건물(상가)이 있는 필지 → 건축물대장 층별현황(D.floorRows)의 기존 층별 구조 그대로 추천.
     · 나대지(또는 기존 건물 정보 없음) → 주변 상가 건물 층별 구성을 참고해 가장 흔한 동일 구조로 추천.
     · 주변 정보도 없을 때만 전 층 상가 폴백. (개별 층 드롭다운 변경은 그대로 유지) */
  function floorUseFromPurps(txt) {
    var s = String(txt || "");
    if (!s) return "";
    if (/오피스텔/.test(s)) return "오피스텔";
    if (/주택|아파트|연립|다세대|다가구|공동주거|단독/.test(s)) return "주택";
    if (/근린생활|상가|소매|음식|사무소|판매|업무|숙박|의원|학원|근생|창고|공장/.test(s)) return "상가";
    return "";
  }
  function existingFloorUses(D) {
    var rows = (D && Array.isArray(D.floorRows)) ? D.floorRows : [];
    if (!rows.length) return null;
    var byFloor = {};
    rows.forEach(function (r) {
      if (!r) return;
      var gb = String(r.flrGb || r.flr_gb || "");
      var nm = String(r.flrNoNm || r.flr_name || "");
      if (/지하/.test(gb) || /^지\s*\d/.test(gb) || /^지하/.test(nm) || /^지\s*\d/.test(nm)) return;
      var fl = Number(r.flrNo || r.floor || 0) || 0;
      var m = /(\d+)\s*층/.exec(nm);
      if (!fl && m) fl = Number(m[1]);
      if (!(fl > 0)) return;
      var use = floorUseFromPurps(r.mainPurps || r.main_purps || r.etcPurps || r.etc_purps || r.use || r.purps || "");
      if (!use) return;
      var area = Number(r.area || r.areaM2 || 0) || 0;
      var cur = byFloor[fl];
      if (!cur || area > cur.area) byFloor[fl] = { use: use, area: area };
    });
    var keys = Object.keys(byFloor).map(Number).filter(function (n) { return n > 0; }).sort(function (a, b) { return a - b; });
    if (!keys.length) return null;
    var maxFl = Math.min(keys[keys.length - 1], 30);
    var seq = [];
    for (var fl = 1; fl <= maxFl; fl++) {
      if (byFloor[fl]) seq.push(byFloor[fl].use);
      else seq.push(seq.length ? seq[seq.length - 1] : "상가");
    }
    return seq;
  }
  function floorUsesSummaryText(uses) {
    var arr = Array.isArray(uses) ? uses : [];
    if (!arr.length) return "";
    var groups = [], i = 0;
    while (i < arr.length) {
      var u = arr[i], j = i;
      while (j + 1 < arr.length && arr[j + 1] === u) j++;
      groups.push((i === j ? (i + 1) + "층" : (i + 1) + "~" + (j + 1) + "층") + " " + (u === "필로티" ? "필로티(주차)" : u));
      i = j + 1;
    }
    return groups.join(" · ");
  }
  /* [2026.12.29.5] 11번 — 상가주택 기본 층별 용도를 기존 건물 층별 구조 → 주변 실제 건물(purps·floors) 순으로 추정 */
  function shophouseFloorUses(D, floors, buildings) {
    floors = Math.max(1, Math.round(Number(floors) || 1));
    /* [2026.12.31.5] .51 — 4번①: 기존 상가 건물(건축물대장 층별 구조)이 있으면 그 구조 그대로 추천.
       층수가 늘어나면 마지막 기존 층 용도를 이어 확장한다(예: 1층 상가·2~3층 주택 → 4~5층 주택). */
    var ex = existingFloorUses(D);
    var bldEx = !!(D && D.bld && D.bld.exists);
    if (ex && ex.length && bldEx && ex.some(function (u) { return u === "상가"; })) {
      var usesE = [];
      for (var ei = 0; ei < floors; ei++) usesE.push(ei < ex.length ? ex[ei] : ex[ex.length - 1]);
      return { uses: usesE, basis: "기존 건축물대장 층별 구조 그대로 → " + floorUsesSummaryText(usesE), source: "existing", commN: 0, resN: 0, total: ex.length, twoFloors: false };
    }
    var blds = Array.isArray(buildings) ? buildings : ((D && Array.isArray(D.contextBuildings)) ? D.contextBuildings : []);
    var commN = 0, resN = 0, avgF = 0, n = 0, tallComm = 0;
    (blds || []).forEach(function (b) {
      var p = String((b && b.purps) || "");
      var f = Number((b && b.floors) || 0);
      var name = String((b && b.name) || "");
      if (/근린생활|상가|판매|업무|상업/.test(p) || /상가|근린/.test(name)) { n += 1; commN += 1; if (f > 0) avgF += f; if (f >= 4.5) tallComm += 1; }
      else if (/주택|아파트|연립|다세대|오피스텔/.test(p) || /주택|아파트|빌라/.test(name)) { n += 1; resN += 1; }
      else if (p) { n += 1; }
    });
    /* [2026.12.31.5] .51 — 4번②: 나대지 — 주변 상가 건물 중 가장 흔한 구조(1~2층 상가형 vs 1층 상가형)를 고른다.
       주변 상가 건물이 없으면 전 층 상가로 폴백한다. */
    if (commN > 0) {
      var twoFloors = (tallComm * 2 >= commN) && floors >= 4;
      var uses = [];
      for (var i = 0; i < floors; i++) {
        if (i === 0) uses.push("상가");
        else if (i === 1 && twoFloors) uses.push("상가");
        else uses.push("주택");
      }
      var basis = "주변 상가 건물 " + commN + "동 중 " + (tallComm >= (commN + 1) / 2 ? tallComm : (commN - tallComm)) + "동이 " + (twoFloors ? "4층 이상(상가주택형)" : "단층·저층 상가형") + " → " + floorUsesSummaryText(uses);
      return { uses: uses, basis: basis, source: "context", commN: commN, resN: resN, total: n, twoFloors: twoFloors };
    }
    var usesAll = [];
    for (var ai = 0; ai < floors; ai++) usesAll.push("상가");
    var basisAll = "주변 건물 자료 없음 — 기본값 전 층 상가";
    return { uses: usesAll, basis: basisAll, source: "default", commN: 0, resN: 0, total: n, twoFloors: false };
  }
  function normalizedFloorUses(D, base, inputs, floors, contextBuildings) {
    floors = Math.max(1, Math.round(Number(floors) || 1));
    var name = String((base && base.name) || "");
    var arr = (inputs && Array.isArray(inputs.floorUses) && inputs.floorUses.length) ? inputs.floorUses.slice() : null;
    if (isShophouseCase(name)) {
      if (!arr || !arr.length) arr = shophouseFloorUses(D, floors, contextBuildings).uses;
      while (arr.length < floors) arr.push(arr[arr.length - 1] || "주택");
      return arr.slice(0, floors);
    }
    /* [2027.01.01.18] .84 2번 — 공장/창고 단독 모드: 층 용도는 공장 또는 창고 하나(상가·주거 혼합 없음) */
    var _ku0 = String((base && (base.useKey || base.key)) || "");
    if (isIndustrialUseKey(_ku0)) {
      var _iu = (indMod() && indMod().floorUseFor) ? indMod().floorUseFor(_ku0) : (String(_ku0) === "warehouse" ? "창고" : "공장");
      var _io = [];
      for (var _ii = 0; _ii < floors; _ii++) _io.push(_iu);
      return _io;
    }
    var use = /오피스텔/.test(name) ? "오피스텔" : (/다가구|다세대|단독|주택|아파트|연립/.test(name) ? "주택" : "상가");
    var out = [];
    for (var i = 0; i < floors; i++) out.push(use);
    return out;
  }
  function floorUseCostFactor(uses) {
    if (!uses || !uses.length) return 1;
    var sum = 0, n = 0;
    uses.forEach(function (u) { var sp = FLOOR_USE_SPECS[u] || FLOOR_USE_SPECS["주택"]; if (u !== "필로티") { sum += sp.costF; n += 1; } });
    return n > 0 ? sum / n : 1;
  }

  /* ── [2026.12.29.5] 주차장법 시행령 별표1(LawTexts parkingDecree · 시행 2026. 8. 28.) 기반 법정 주차대수 ── */
  var PARKING_MODES = [
    { v: "auto", l: "자동 추천" }, { v: "outdoor", l: "옥외 자주식" }, { v: "pilotis", l: "1층 필로티" },
    { v: "hybrid", l: "필로티+옥외 자주식" },
    { v: "underground", l: "지하주차장" }, { v: "mechanical", l: "기계식" },
  ];
  /* ══ [2027.01.01.9] .75 1번 — 1층 필로티 + 옥외 자주식 혼합(hybrid) 공통 헬퍼 (modules/pilotis_capacity.js 의 HybridParking) ══ */
  function hybridParking() {
    if (global.HybridParking) return global.HybridParking;
    /* 단위 테스트 하네스(quickjs)는 window 스텁과 전역이 달라 전역 HybridParking 도 본다 */
    try { if (typeof HybridParking !== "undefined" && HybridParking) return HybridParking; } catch (eH) {}
    return null;
  }
  function isPilotisMode(m) {
    var H = hybridParking();
    return H ? !!H.isPilotisLike(m) : (m === "pilotis" || m === "hybrid");
  }
  function hybridLabelOf(n, m) {
    var H = hybridParking();
    return H ? H.label(n, m) : ("필로티 " + Math.round(Number(n) || 0) + "대 + 옥외 " + Math.round(Number(m) || 0) + "대");
  }
  var PARKING_UNIT_COST = { underground: 3000, mechanical: 1800 }; /* 만원/대 참고 단가 */
  /* [2026.12.31.5] .51 — 5번: 기계식 주차타워(5.5m×5.5m) 건물 내 매립 시 1층 상가 입출고구 제외 면적 */
  var MECH_TOWER_SIZE = 5.5;
  var MECH_TOWER_EXCL_M2 = Math.round(MECH_TOWER_SIZE * MECH_TOWER_SIZE);
  var MECH_TOWER_EXCL_LABEL = "기계식 입출고구 " + MECH_TOWER_EXCL_M2 + "㎡ 제외";
  /* ══ [2027.01.01.7] .73 8번 — 기계식 주차타워 최소 면적 기준(공통 상수·헬퍼, 모든 유형 공용) ══
     · 타워 5.5m×5.5m(30.25㎡) + 출입구·회차 공간을 건물 안에 매립하려면 층 바닥면적 150㎡ 이상이 필요하다.
     · 대지면적이 타워·회차 공간(130㎡)에 못 미치면 설치 불가. */
  var MECH_MIN_FLOOR_AREA_M2 = 150;
  var MECH_MIN_LAND_M2 = 130;
  var MECH_SMALL_BLOCK_WARN = "⚠ 소규모 대지 기계식 불가 — 필로티 가능 층수·면적으로 축소 필요";
  function mechParkingFeasible(D, footprintM2) {
    var land = Number(D && (D.landAreaM2 != null ? D.landAreaM2 : D.land)) || 0;
    var fp = Number(footprintM2 != null ? footprintM2 : (D && D.maxFootprintM2)) || 0;
    if (!(land >= MECH_MIN_LAND_M2)) {
      return { ok: false, blockedLand: true, blockedSmall: false, reason: "대지 130㎡ 미만 — 기계식 주차타워·회차 공간 부족 (" + Math.round(land) + "㎡ < 130㎡)" };
    }
    if (!(fp >= MECH_MIN_FLOOR_AREA_M2)) {
      return { ok: false, blockedLand: false, blockedSmall: true, reason: "층 바닥면적 150㎡ 미만 — 기계식 타워(5.5m×5.5m)+출입·회차 공간 매립 불가 (" + round1(fp) + "㎡ < 150㎡)" };
    }
    return { ok: true, blockedLand: false, blockedSmall: false, reason: "" };
  }
  var PARKING_STALL_W = 2.5, PARKING_STALL_D = 5.0, PARKING_STALL_AREA = 27; /* 1면당 차로 여유 포함 실무 근사 25~30㎡ */
  function parkingModeLabel(m) {
    if (m === "none") return "법정 주차 충족 불가";
    for (var i = 0; i < PARKING_MODES.length; i++) if (PARKING_MODES[i].v === m) return PARKING_MODES[i].l;
    return m || "자동 추천";
  }
  function parkingRuleFor(caseName) {
    var nm = String(caseName || "");
    /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 모드 주차 기준: 주차장법 시행령 별표 1
       공장(아파트형 제외) 시설면적 350㎡당 1대 · 창고시설 시설면적 400㎡당 1대 (IndustrialMode 단일 출처) ══ */
    var IMp = indMod();
    var indRule = IMp ? IMp.parkRuleFor(nm) : null;
    if (indRule) { indRule.industrial = true; return indRule; }
    /* [2027.01.01.1] .67 D3 — 단독주택(다가구 제외)은 별표 1 제4호·조례 detached 공식 */
    if (/단독주택|detached/i.test(nm) && !/다가구|상가주택/.test(nm)) {
      return { key: "detached", divisor: 100, label: "단독주택(다가구 제외)", basis: "시설면적 50㎡ 초과 150㎡ 이하 1대 · 150㎡ 초과 100㎡당 1대(주차장법 시행령 별표 1 제4호)" };
    }
    /* [2027.01.01.1] .67 D4 — 오피스텔은 주건설기준 등에 관한 규정 제27조 제1항(지역별 면적당 표 + 호실당 하한)으로 별도 계산 */
    if (/오피스텔|officetel/i.test(nm)) {
      return { key: "officetel", divisor: 85, label: "오피스텔", basis: "주택건설기준 등에 관한 규정 제27조 제1항 — 지역별 면적당 표 + 호실당 하한(1대 · 전용 60㎡ 이하 0.7대)" };
    }
    if (/다가구|공동주택|아파트|연립|주택/.test(nm) && !/상가주택/.test(nm)) {
      return { key: "residential", divisor: 60, label: "다가구·공동주택", basis: "주택건설기준 등에 관한 규정 제27조 — 전용면적 기준", approx: true };
    }
    if (/위락/.test(nm)) return { key: "amusement", divisor: 100, label: "위락시설", basis: "시설면적 100㎡당 1대" };
    if (/숙박/.test(nm)) return { key: "neighborhood", divisor: 200, label: "근린생활시설(1·2종)·숙박", basis: "시설면적 200㎡당 1대" };
    if (/학원|교육연구/.test(nm)) return { key: "other", divisor: 300, label: "그 밖의 건축물", basis: "시설면적 300㎡당 1대(주차장법 시행령 별표 1 제11호)" };
    if (/근린생활|근생|상가주택|상가|판매|의료/.test(nm)) return { key: "neighborhood", divisor: 200, label: "근린생활시설(1·2종)·숙박", basis: "시설면적 200㎡당 1대" };
    if (/업무|상업|사무/.test(nm)) return { key: "business", divisor: 150, label: "업무·판매·의료시설", basis: "시설면적 150㎡당 1대" };
    return { key: "other", divisor: 300, label: "그 밖의 건축물", basis: "시설면적 300㎡당 1대(주차장법 시행령 별표 1 제11호)" };
  }
  /* ══ [2026.12.31.5] .51 — 9·10번: 다가구·다세대 법정 상한(「건축법 시행령」 별표 1 · 2026.11.12 시행 대통령령 제36817호) + 층당 호실 자동 설계 ══
     · 다가구주택: 주택 층수 4개 층 이하(1층 필로티 + 비주거 시 지상 5층) · 1개 동 주택 바닥면적 1,000㎡ 미만 · 19세대 이하
     · 다세대주택: 주택 층수 4개 층 이하(1층 필로티 + 비주거 시 지상 5층) · 1개 동 주택 바닥면적 1,000㎡ 미만(이상이면 연립주택) */
  var HOUSE_TYPES = [
    /* [2027.01.01.9] .75 2번 — `자동 맞춤 평형`: 주차 한도로 정해진 세대 수 안에서 남는 전용 면적을 세대당 전용면적으로 자동 확장 */
    { k: "auto", nm: "자동 맞춤 평형", excl: 23, auto: true },
    { k: "studio", nm: "원룸", excl: 23 },
    { k: "room15", nm: "1.5룸", excl: 33 },
    { k: "tworoom", nm: "투룸", excl: 45 },
    { k: "threeroom", nm: "쓰리룸", excl: 60 },
  ];
  var HOUSE_EXCL_RATIO = 0.82;   /* 전용면적 = 바닥면적 × 전용률 82% */
  /* [2027.01.01.9] .75 2번 — 층별 표(floorProgram) 주택 전용률 — 자동 맞춤 평형이 쓰는 실제 층별 전용면적 기준(단일 출처) */
  var HOUSE_FLOOR_EXCL_RATIO = FLOOR_USE_SPECS["주택"].excl;
  var HOUSE_DAHOUSE_MAX_HH = 19; /* 다가구주택 19세대 이하 */
  var HOUSE_AREA_LIMIT_M2 = 1000; /* 1개 동 주택 바닥면적 1,000㎡ 미만 */
  var HOUSE_FLOOR_CAP = 4;       /* 주택 층수 4개 층 이하 (1층 필로티+비주거 시 5층) */
  var _bdhL = lawText("buildingDecreeHouses");
  var HOUSE_LEGAL_LAW = (_bdhL && _bdhL.cite) ? _bdhL.cite : "「건축법 시행령」 별표 1(2026.11.12 시행 · 대통령령 제36817호)";
  function houseTypeFor(k) {
    var key = String(k || "auto");
    for (var i = 0; i < HOUSE_TYPES.length; i++) if (HOUSE_TYPES[i].k === key) return HOUSE_TYPES[i];
    return HOUSE_TYPES[0];
  }
  function houseLegalInfo(D, base) {
    var key = String((base && base.useKey) || "");
    var nm = String((base && base.name) || "");
    var isDahouse = key === "dahouse" || /다가구/.test(nm);
    var isDadase = key === "dadase" || /다세대/.test(nm);
    return { active: isDahouse || isDadase, isDahouse: isDahouse, isDadase: isDadase,
      floorCap: HOUSE_FLOOR_CAP, areaLimitM2: HOUSE_AREA_LIMIT_M2, maxHouseholds: isDahouse ? HOUSE_DAHOUSE_MAX_HH : 0 };
  }
  function houseAreaLimitText(isDahouse) {
    return isDahouse
      ? "주택 바닥면적 1,000㎡ 미만 · 19세대 이하(「건축법 시행령」 별표 1)"
      : "주택 바닥면적 1,000㎡ 미만 — 이상이면 연립주택 전환(「건축법 시행령」 별표 1)";
  }
  /* ══ [2027.01.01.1] .67 D4·D5·D6 — 주차 계산 정밀화 ══════════════════════════
     · D5: 조례 housing.sub·small_60·면적당(85/70㎡)·다가구 30㎡ 이하 0.75대 등 우선 적용
     · D6: national_fallback 을 주건규 제27조(면적당 표 + 세대당 1대/60㎡ 이하 0.7대)로 정정, 주택·오피스텔은 소수 끝수 올림(ceil)
     · D4: 오피스텔도 주건규 제27조 지역별 표 + 호실당 하한 반영(호실 수 추정: 평균 전용 30㎡)
     · D3: 단독주택은 조례 detached 행(없으면 별표 1 제4호) 공식 */
  var OFFICETEL_TYPICAL_EXCL_M2 = 30;
  var JUGEONGYU_AREA_RATE_DEFAULT = {
    "특별시": { le85: 75, gt85: 65 }, "광역시_특별자치시_수도권시": { le85: 85, gt85: 70 },
    "기타시_수도권군": { le85: 95, gt85: 75 }, "기타지역": { le85: 110, gt85: 85 }
  };
  function jugeongyuRegionClass(ord) {
    var k = String((ord && ord.region_key) || "");
    if (k === "11") return "특별시";
    if (["26", "27", "28", "29", "30", "31", "36"].indexOf(k) >= 0) return "광역시_특별자치시_수도권시";
    return "기타시_수도권군";
  }
  function jugeongyuAreaRate(ord) {
    var fb = (PARK_ORD && PARK_ORD.national_fallback && PARK_ORD.national_fallback.rules && PARK_ORD.national_fallback.rules.housing && PARK_ORD.national_fallback.rules.housing.area_rate_table) || JUGEONGYU_AREA_RATE_DEFAULT;
    var cls = jugeongyuRegionClass(ord);
    var row = fb[cls] || JUGEONGYU_AREA_RATE_DEFAULT[cls] || { le85: 95, gt85: 75 };
    var lbl = cls === "특별시" ? "특별시" : (cls.indexOf("광역시") === 0 ? "광역시·특별자치시·수도권 시지역" : (cls === "기타시_수도권군" ? "그 밖의 시지역·수도권 군지역" : "그 밖의 지역"));
    return { classKey: cls, classLabel: lbl, le85: Number(row.le85) || 95, gt85: Number(row.gt85) || 75 };
  }
  function jugeongyuRateForExcl(rate, exclM2) { return (Number(exclM2) || 0) <= 85 ? rate.le85 : rate.gt85; }
  function estimateParkingHouseholds(hh, ord) {
    var fbRules = (PARK_ORD && PARK_ORD.national_fallback && PARK_ORD.national_fallback.rules) || null;
    var rules = (ord && ord.rules) || fbRules || null;
    var rule = (rules && rules.housing) || { per_household: 1, small_60_per_household: 0.7, label: "다가구·공동주택·오피스텔(excl)" };
    var total = Math.max(0, Number(hh.total) || 0);
    var excl = Number(hh.exclM2) || 0;
    var sub = rule.sub || {};
    var isDahouse = !!hh.isDahouse, isDadase = !!hh.isDadase;
    var isUrbanType = !!hh.isUrbanType;
    var perH = Number(rule.per_household) || 1;
    var modes = [];
    function consider(v, label) { v = Math.max(0, Number(v) || 0); modes.push({ v: v, label: label }); return v; }
    /* ① 조례 세대당 기준 (우선순위: 도시형 → 다가구 30㎡ → 30㎡ 이하 → 공동주택·오피스텔 60㎡ → 60㎡ 이하 → 세대당) */
    var perRate = perH, perWhy = "세대당 " + perH + "대";
    if (isUrbanType && sub["도시형생활주택(원룸형)_세대당"] != null) {
      perRate = (sub["도시형생활주택(원룸형)_30㎡미만"] != null && excl < 30) ? Number(sub["도시형생활주택(원룸형)_30㎡미만"]) : Number(sub["도시형생활주택(원룸형)_세대당"]);
      perWhy = "도시형생활주택(원룸형) 세대당 " + perRate + "대";
    } else if (isDahouse && sub["다가구주택_30㎡이하"] != null && excl <= 30) {
      perRate = Number(sub["다가구주택_30㎡이하"]); perWhy = "다가구주택 전용 30㎡ 이하 세대당 " + perRate + "대";
    } else if (rule.small_30_per_household != null && excl <= 30) {
      perRate = Number(rule.small_30_per_household); perWhy = "전용 30㎡ 이하 세대당 " + perRate + "대";
    } else if (sub["공동주택·오피스텔_60㎡이하"] != null && excl <= 60) {
      perRate = Number(sub["공동주택·오피스텔_60㎡이하"]); perWhy = "공동주택·오피스텔 전용 60㎡ 이하 세대당 " + perRate + "대";
    } else if (rule.small_60_per_household != null && excl <= 60) {
      perRate = Number(rule.small_60_per_household); perWhy = "전용 60㎡ 이하 세대당 " + perRate + "대";
    }
    consider(total * perRate, perWhy);
    /* ② 면적당 기준(조례 또는 주건규 제27조 표) */
    var exclTotal = total * excl;
    var rateInfo = jugeongyuAreaRate(ord);
    if (sub["전용85㎡이하_면적당"] != null) {
      var dvs = excl <= 85 ? Number(sub["전용85㎡이하_면적당"]) : Number(sub["전용85㎡초과_면적당"] || sub["전용85㎡이하_면적당"]);
      consider(exclTotal / dvs, "전용면적 합계 " + round1(exclTotal) + "㎡ ÷ " + dvs + "㎡당 1대(세종 조례)");
    } else if (sub["다가구·다세대_150㎡이하"] != null && (isDahouse || isDadase)) {
      var sup = total * (Number(hh.supplyM2) || excl / HOUSE_EXCL_RATIO);
      var overDiv = Number(sub["다가구·다세대_150㎡초과_추가"]) || 65;
      consider(sup <= 150 ? 1 : 1 + (sup - 150) / overDiv, "다가구·다세대 시설면적 " + round1(sup) + "㎡ → 150㎡ 이하 1대·초과 " + overDiv + "㎡당 1대 추가(조례)");
    } else if (sub["공동주택_면적당"] != null && !isDahouse) {
      consider(exclTotal / Number(sub["공동주택_면적당"]), "공동주택 전용면적 합계 " + round1(exclTotal) + "㎡ ÷ " + Number(sub["공동주택_면적당"]) + "㎡당 1대(조례)");
    } else if (!(ord && ord.rules) || rule.area_rate_table) {
      var rt = jugeongyuRateForExcl(rateInfo, excl);
      consider(exclTotal / rt, "전용면적 합계 " + round1(exclTotal) + "㎡ ÷ " + rt + "㎡당 1대(" + rateInfo.classLabel + " — 주건규 제27조 표)");
      var minR = excl <= 60 ? 0.7 : 1.0;
      consider(total * minR, "세대당 하한 " + minR + "대(전용 " + (excl <= 60 ? "60㎡ 이하 0.7대" : "60㎡ 초과 1대") + ")");
    }
    var best = modes[0] || { v: 0, label: "" };
    for (var mi = 1; mi < modes.length; mi++) if (modes[mi].v > best.v + 1e-9) best = modes[mi];
    var rawExact = best.v;
    var count = rawExact > 1e-9 ? Math.ceil(rawExact - 1e-9) : 0; /* 주건규 제27조 — 소수점 이하 끝수는 한 대로 본다(올림) */
    var effPer = total > 0 ? rawExact / total : perRate;
    var label = (rule.label || "다가구·공동주택·오피스텔") + " — 세대당 기준";
    var basisTxt = "총 " + hh.total + "세대(" + hh.typeName + " " + areaLabel("전용", hh.exclM2) + " · 층당 " + hh.perFloor + "세대 × " + hh.usedFloors + "개층): " + best.label
      + " = " + rawExact.toFixed(2) + (Math.abs(rawExact - Math.round(rawExact)) > 1e-9 ? " → 소수점 이하 끝수 올림" : "") + " → 최종 " + count + "대";
    return {
      count: count, raw: round2(rawExact), sumRounded: round2(rawExact), divisor_m2: 0, key: "housing", label: label, basis: basisTxt, approx: false,
      gfa_m2: round1(total * (Number(hh.supplyM2) || excl / HOUSE_EXCL_RATIO)), perHousehold: Math.round(effPer * 1000) / 1000, households: total, householdType: hh.typeName, exclusiveM2: hh.exclM2,
      modes: modes, chosenMode: best.label,
      note: "「주택건설기준 등에 관한 규정」 제27조 제1항 — 소수점 이하 끝수는 한 대로 본다(올림) · 「주차장법 시행령」 별표 1 제5호·비고 6 적용 제외",
      local_note: parkingOrdMeta(ord, "housing").basis_text,
      ordinance: parkingOrdMeta(ord, "housing"),
    };
  }
  function estimateParking(caseName, gfaM2, ord, opts) {
    opts = opts || {};
    var gfa = Math.max(0, round1(Number(gfaM2) || 0));
    var rule = parkingRuleFor(caseName);
    var divisor = rule.divisor, label = rule.label, basis = rule.basis;
    var mapK = rule.key === "amusement" ? "amusement" : (rule.key === "business" ? "office" : (rule.key === "neighborhood" ? "neighborhood" : (rule.key === "other" ? "other" : "")));
    if (ord && ord.rules && mapK && ord.rules[mapK] && Number(ord.rules[mapK].divisor_m2) > 0) {
      /* [2026.12.31.2] .48 — 확인된 지자체 조례 별표의 설치기준(면적당 1대)을 적용 */
      divisor = Number(ord.rules[mapK].divisor_m2);
      label = ord.rules[mapK].label || rule.label;
      basis = label + " 시설면적 " + divisor + "㎡당 1대";
    }
    var om = parkingOrdMeta(ord, mapK || rule.key);
    if (rule.key === "detached") {
      /* D3 — 단독주택(다가구 제외): 조례 detached 행 우선, 없으면 별표 1 제4호 공식 */
      var d = (ord && ord.rules && ord.rules.detached) || (PARK_ORD && PARK_ORD.national_fallback && PARK_ORD.national_fallback.rules && PARK_ORD.national_fallback.rules.detached) || null;
      var smallOver = Number(d && d.small_over_m2) || 50, baseUp = Number(d && d.base_up_to_m2) || 150, baseCnt = Number(d && d.base_count) || 1, overDiv = Number(d && d.over_divisor_m2) || 100;
      var rawD = gfa <= smallOver ? 0 : (baseCnt + (gfa > baseUp ? (gfa - baseUp) / overDiv : 0));
      var sumD = _parkFloor1(rawD);
      var cntD = sumD < 1 ? 0 : Math.floor(sumD + 0.5 + 1e-9 + Math.abs(sumD) * 1e-12);
      return {
        count: cntD, raw: round2(rawD), sumRounded: sumD, divisor_m2: overDiv, key: "detached",
        label: (d && d.label) || "단독주택(다가구 제외)",
        basis: "시설면적 " + gfa + "㎡ — " + smallOver + "㎡ 초과 " + baseUp + "㎡ 이하 " + baseCnt + "대" + (gfa > baseUp ? " + 초과 " + round1(gfa - baseUp) + "㎡ ÷ " + overDiv + "㎡당 1대 = " + rawD.toFixed(2) : "") + " → 최종 " + cntD + "대",
        approx: false, gfa_m2: round1(gfa),
        note: "「주차장법 시행령」 별표 1 제4호(단독주택) + 비고 4·6호 — 소수 첫째자리 합산 후 0.5 이상 올림, 1대 미만 0대",
        local_note: om.basis_text, ordinance: om,
      };
    }
    if (rule.key === "officetel") {
      /* D4 — 오피스텔: 주건규 제27조 지역별 면적당 표 + 호실당 하한(1대·전용 60㎡ 이하 0.7대) */
      var exclTot = gfa * 0.7;
      var units = Math.max(1, Math.round(Number(opts.units) || (exclTot / OFFICETEL_TYPICAL_EXCL_M2)));
      var perExcl = exclTot / units;
      var rinfo = jugeongyuAreaRate(ord);
      var rateM = jugeongyuRateForExcl(rinfo, perExcl);
      var areaRaw = exclTot / rateM;
      var floorRaw = units * (perExcl <= 60 ? 0.7 : 1.0);
      var rawO = Math.max(areaRaw, floorRaw);
      var cntO = rawO > 1e-9 ? Math.ceil(rawO - 1e-9) : 0;
      return {
        count: cntO, raw: round2(rawO), sumRounded: round2(rawO), divisor_m2: rateM, key: "officetel", label: "오피스텔",
        basis: "전용면적 합계 " + round1(exclTot) + "㎡(연면적 " + gfa + "㎡ × 전용률 70%) ÷ " + rateM + "㎡당 1대(" + rinfo.classLabel + " — 주건규 제27조 표) = " + areaRaw.toFixed(2)
          + " / 호실 수 추정 " + units + "호(평균 전용 " + OFFICETEL_TYPICAL_EXCL_M2 + "제곱미터) × 하한 " + (perExcl <= 60 ? "0.7" : "1") + "대 = " + floorRaw.toFixed(2)
          + " → 큰 값 " + rawO.toFixed(2) + " → 소수점 이하 끝수 올림 " + cntO + "대",
        approx: true, gfa_m2: round1(gfa), unitsEst: units,
        note: "「주차장법 시행령」 별표 1 제5호 → 「주택건설기준 등에 관한 규정」 제27조 제1항(시행 2026.11.7) — 소수점 이하 끝수는 한 대로 본다(올림). 호실 수는 평균 전용 30㎡로 추정",
        local_note: om.basis_text, ordinance: om,
      };
    }
    var raw = rule.key === "residential" ? (gfa * 0.7) / divisor : gfa / divisor;
    /* [2026.12.31.2] .48 — 부동소수 오차(예: 3.3999999999999995 → 3.4)로 반올림이 내려가지 않게 보정 */
    var count = raw < 1 ? 0 : Math.floor(raw + 0.5 + Math.abs(raw) * 1e-12 + 1e-9);
    return {
      count: count, raw: round2(raw), sumRounded: _parkFloor1(raw), divisor_m2: divisor, key: rule.key, label: label, basis: basis,
      approx: !!rule.approx, gfa_m2: round1(gfa),
      note: rule.note || ((lawText("parkingDecree") ? (lawText("parkingDecree").name + " " + lawText("parkingDecree").article + "(" + lawText("parkingDecree").effectiveDot + ")") : "주차장법 시행령 제6조·별표 1(시행 2026. 8. 28.)") + " — 소수점 0.5 이상 올림, 1대 미만이면 0대"),
      local_note: om.basis_text, ordinance: om,
    };
  }
  /* [2026.12.30.10] .45 — 8번: 주차장법 시행령 별표1 비고 4·6호
     · 용도가 다른 시설물별 설치기준으로 산정한 주차대수의 “소수점 이하 첫째자리까지”를 합하여 산정
     · 소수점 이하 수가 0.5 이상이면 1로 올림, 해당 시설물 전체 총주차대수가 1대 미만이면 0대
     · 비고 2호: 주차를 위한 시설(1층 필로티·주차장)의 바닥면적은 시설면적에서 제외
     · 지하1층 상가·근생 면적은 한 번만(지하1층 행에서) 더한다 — 1층·지하1층 중복/누락 제거 */
  function _parkFloor1(x) {
    /* [2026.12.31.2] .48 — 소수 첫째자리까지 내림. 값 크기에 비례한 EPS 보정으로 3.3999999999999995 같은 오차가 3.3 으로 내려가지 않게 한다 */
    var v = Number(x) || 0;
    var eps = Math.max(1e-9, Math.abs(v) * 1e-12);
    return Math.floor(v * 10 + eps) / 10;
  }
  /* [2026.12.31.5] .51 — 6번: 주차 도움말 압축 — 같은 기준 층을 묶어 '지하1층 · 1~5층 동일 기준(기본 · 134㎡당 1대)'처럼 표시 */
  function groupFacilityLayers(layers) {
    var out = [], i = 0;
    while (i < layers.length) {
      var key = layers[i].short + "|" + layers[i].dv;
      var j = i;
      while (j + 1 < layers.length && (layers[j + 1].short + "|" + layers[j + 1].dv) === key && layers[j + 1].floor === layers[j].floor + 1) j++;
      var fl = layers.slice(i, j + 1).map(function (x) { return x.floor; });
      var hasB1 = fl.indexOf(0) >= 0;
      var top = fl.filter(function (x) { return x > 0; });
      var lbl;
      if (hasB1 && top.length) lbl = "지하1층 · " + (top.length === 1 ? top[0] + "층" : top[0] + "~" + top[top.length - 1] + "층");
      else if (hasB1) lbl = "지하1층";
      else lbl = top.length === 1 ? top[0] + "층" : top[0] + "~" + top[top.length - 1] + "층";
      out.push({ label: lbl, short: layers[i].short, dv: layers[i].dv, floors: fl });
      i = j + 1;
    }
    return out;
  }
  function estimateParkingMixed(uses, floorAreaM2, floors, facilities, extraB1, ord, opts) {
    var area = Math.max(0, Number(floorAreaM2) || 0);
    /* [2026.12.31.12] .58 8번 — 부분 필로티면 1층은 앞 상가 면적만 시설면적에 산입한다(뒤 필로티 주차장 제외).
       예: 2~6층 680㎡ ÷ 200 = 3.4 + 1층 앞 상가 80㎡ ÷ 134 = 0.5 = 3.9 → 반올림 4대 */
    var firstAreaOverride = (opts && Number(opts.firstFloorAreaM2) > 0) ? Number(opts.firstFloorAreaM2) : 0;
    var comm = 0, res = 0, resArea = 0;
    var commParts = [];
    var commLayers = [];
    var groups = {}; /* 같은 설치기준(면적)의 용도합산 → 용도별 소수첫째자리 합산 */
    (uses || []).forEach(function (u, i) {
      if (u === "필로티" || u === "주차장") return; /* 비고 2호 — 주차를 위한 시설의 바닥면적 제외 */
      var fArea = (i === 0 && firstAreaOverride > 0) ? firstAreaOverride : area;
      if (u === "상가") {
        comm += fArea;
        var f = facilityDef(facilities && facilities[i]);
        var dv = ordDivisorForFacility(f, ord); /* [2026.12.31.2] .48 — 조례 확인 지역은 조례 별표 기준면적 */
        groups[dv] = (groups[dv] || 0) + fArea;
        commLayers.push({ floor: i + 1, short: f.short, dv: dv });
      } else { res += area; resArea += area; } /* 주택·오피스텔 = 제5호 주건규 제27조 근사(전용률 70%·전용 60㎡당 1대) */
    });
    if (extraB1 && Number(extraB1.areaM2) > 0) {
      var b1a = Number(extraB1.areaM2);
      var f1 = facilityDef(extraB1.facilityKey);
      var dv1 = ordDivisorForFacility(f1, ord);
      comm += b1a;
      groups[dv1] = (groups[dv1] || 0) + b1a;
      commLayers.unshift({ floor: 0, short: f1.short, dv: dv1 });
    }
    /* [2026.12.31.5] .51 — 6번: 층별 나열 대신 같은 기준 층을 묶는다 */
    var commGroups = groupFacilityLayers(commLayers);
    var commAllSame = commGroups.length === 1;
    commParts = commGroups.map(function (g) {
      return commAllSame ? (g.label + " 동일 기준(" + g.short + " · " + g.dv + "㎡당 1대)") : (g.label + " " + g.short + "(" + g.dv + "㎡당 1대)");
    });
    var rawExactComm = 0, rawComm = 0, commDetail = [];
    Object.keys(groups).forEach(function (gk) {
      var dv = Number(gk) || 200;
      /* [2026.12.31.2] .48 — 합산 면적의 부동소수 오차(예: 135.99999999999997)를 round1 로 정리한 뒤 나눈다 */
      var gv = round1(groups[dv]);
      var ex = gv / dv;
      rawExactComm += ex;
      var fl = _parkFloor1(ex);
      rawComm += fl;
      commDetail.push(Math.round(gv) + "㎡÷" + dv + "=" + (Math.round(ex * 100) / 100) + "→" + fl.toFixed(1));
    });
    /* [2027.01.01.1] .67 D4·D6 — 주택·오피스텔 부분은 주건규 제27조 면적당 표(지역별)로 계산하고 소수 끝수 올림(ceil)으로 분리
       (비고 6 적용 제외). 상가 부분만 비고 4·6(소수 첫째자리 합산 후 0.5 이상 올림). */
    var rateInfoM = jugeongyuAreaRate(ord);
    var resExclTot = round1(resArea) * 0.7;
    var rawResExact = resArea > 0 ? resExclTot / rateInfoM.le85 : 0;
    var resCount = rawResExact > 1e-9 ? Math.ceil(rawResExact - 1e-9) : 0;
    var commSum = rawComm;
    var commCount = commSum < 1e-9 ? 0 : Math.floor(commSum + 0.5 + 1e-9 + Math.abs(commSum) * 1e-12);
    var count = commCount + resCount;
    var raw = Math.round((rawExactComm + rawResExact) * 100) / 100;
    var sumRounded = Math.round((commSum + resCount) * 10 + 1e-9) / 10;
    var isMixed = res > 0 && res < (comm + res);
    var basisTxt = (comm > 0 ? "상가 시설면적 " + Math.round(comm) + "㎡ — " + commParts.join(" · ") + " → 소수 첫째자리 합 " + commSum.toFixed(1) + " → 0.5 이상 올림 " + commCount + "대" : "")
      + (res > 0 ? (comm > 0 ? " + " : "") + "주택·오피스텔 바닥면적 " + Math.round(res) + "㎡ × 전용률 70% = 전용면적 " + round1(resExclTot) + "㎡ ÷ " + rateInfoM.le85 + "㎡당 1대(" + rateInfoM.classLabel + " — 주건규 제27조 표) = " + rawResExact.toFixed(2) + " → 소수점 이하 끝수 올림 " + resCount + "대" : "")
      + " → 합계 " + count + "대";
    return {
      count: count, commCount: commCount, resCount: resCount, raw: raw, sumRounded: sumRounded, divisor_m2: 200, key: "mixed",
      label: (comm > 0 && res > 0) ? "상가/상가주택 복합(상가 + 주택)" : (comm > 0 ? "상가 — 층별 세부 용도 기준" : "다가구·공동주택·오피스텔"),
      basis: basisTxt, basisDetail: commDetail, approx: res > 0, gfa_m2: round1(comm + res), commM2: round1(comm), resM2: round1(res), facilityParts: commParts, facilityGroups: commGroups,
      note: "주차장법 시행령 별표 1 비고 4·6호(상가 — 용도별 소수 첫째자리 합산 후 0.5 이상 올림) · 제5호 주택·오피스텔은 주건설기준 등에 관한 규정 제27조 제1항(소수점 이하 끝수는 한 대로 본다 — 올림). 주택 부분은 세대별 전용면적 미입력으로 85제곱미터 이하 기준 면적당 표만 적용",
      local_note: parkingOrdMeta(ord, "mixed").basis_text,
      ordinance: parkingOrdMeta(ord, "mixed"),
    };
  }
  /* ── [2026.12.29.5] 8번 — 주차 배치 방식 가능 여부 판별 (대지면적·폭·여유면적) ── */
  function siteDims(D) {
    var land = Math.max(0, Number((D && D.landAreaM2) || 0));
    var w = Number(D && D.siteWidthM) || 0, d = Number(D && D.siteDepthM) || 0;
    if (!(w > 0) && !(d > 0)) { w = Math.sqrt(Math.max(1, land)); d = Math.sqrt(Math.max(1, land)); }
    if (!(w > 0)) w = land / Math.max(1, d);
    if (!(d > 0)) d = land / Math.max(1, w);
    return { land: land, short: Math.min(w, d), long: Math.max(w, d), width: w, depth: d };
  }
  /* [2026.12.30.7] .42 — 옥외 자주식 주차칸 기하학적 실배치 용량 (순수 계산 · 필지 직사각 근사)
     필지(가로×세로) 안에 건물 바닥면적을 비율 확대한 직사각 외벽을 두고, 그 주변에 2.5×5.0m 주차칸을
     차로 5.6m 피치로 놓았을 때 실제로 들어가는 최대 대수를 센다(0°/90° 두 방향 중 큰 값). */
  function _rectOverlap(a, b) {
    return a.x0 < b.x1 - 1e-6 && a.x1 > b.x0 + 1e-6 && a.y0 < b.y1 - 1e-6 && a.y1 > b.y0 + 1e-6;
  }
  function outdoorStallCapacity(D, footprintM2, want) {
    var dims = siteDims(D || {});
    var w = dims.width, d = dims.depth, land = dims.land;
    var fp = Math.max(0, Number(footprintM2) || 0);
    if (!(fp > 0) || !(w > 0) || !(d > 0) || !(land > 0)) return 0;
    var f = Math.min(0.98, Math.sqrt(fp / Math.max(1, w * d)));
    var fpW = w * f, fpD = d * f;
    var W = PARKING_STALL_W, SD = PARKING_STALL_D;
    var limit = Math.max(1, Math.min(80, Math.round(Number(want) || 0) || 1));
    function capacityFor(pw, pd, fpPX, fpPY) {
      var fpr = { x0: -fpPX / 2, x1: fpPX / 2, y0: -fpPY / 2, y1: fpPY / 2 };
      var pitchX = W + 0.15, pitchY = SD + 5.6;
      var bestC = 0;
      for (var px = 0; px < 2; px++) {
        for (var py = 0; py < 2; py++) {
          var stalls = [];
          var x0 = -pw / 2 + W / 2 + px * pitchX / 2;
          for (var i = 0; i < 80; i++) {
            var cx = x0 + i * pitchX;
            if (cx + W / 2 > pw / 2 + 1e-6) break;
            var y0 = -pd / 2 + SD / 2 + py * pitchY / 2;
            for (var j = 0; j < 80; j++) {
              var cy = y0 + j * pitchY;
              if (cy + SD / 2 > pd / 2 + 1e-6) break;
              var r = { x0: cx - W / 2, x1: cx + W / 2, y0: cy - SD / 2, y1: cy + SD / 2 };
              if (_rectOverlap(r, fpr)) continue;
              var hit = false;
              for (var s = 0; s < stalls.length; s++) if (_rectOverlap(r, stalls[s])) { hit = true; break; }
              if (hit) continue;
              stalls.push(r);
              if (stalls.length > bestC) bestC = stalls.length;
              if (bestC >= limit) return bestC;
            }
          }
        }
      }
      return bestC;
    }
    return Math.max(capacityFor(w, d, fpW, fpD), capacityFor(d, w, fpD, fpW));
  }
  /* [2026.12.31.6] .52 13번 — 1층 필로티 주차 수용량 현실화 (PilotisCapacityCalculator 공통 모듈)
     · 기존: 건물 내부에 2.5×5.0m 주차칸 + 5.6m 차로 피치까지 전부 강제 → 소형 필지에서 억울하게 기계식 전환
     · 개선: VWorld 도로 중 대로변 반대편(뒤쪽 이면도로) 접면이 확인되면 도로를 진입 차로로 공유하는
             직각/종렬 직접 진입형 필로티(코어 제외 전폭×깊이) 수용량을 함께 계산해 큰 값을 쓴다.
     · DEM(지형 고도)이 없어 앞뒤 땅 높낮이(경사 단차)는 추정하지 않고 현장 확인 안내만 남긴다. */
  function _pilotisCalc(D, footprintM2, want) {
    var dims = siteDims(D || {});
    var land = dims.land;
    var fp = Math.max(0, Number(footprintM2) || 0);
    if (!(fp > 0) || !(dims.width > 0) || !(dims.depth > 0) || !(land > 0)) return null;
    var geom = (D && D._siteGeom) || null;
    return new global.PilotisCapacityCalculator({
      footprintM2: fp, siteWidthM: dims.width, siteDepthM: dims.depth,
      siteGeom: geom, want: want, stallW: PARKING_STALL_W, stallD: PARKING_STALL_D,
    });
  }
  function pilotisCapacityDetails(D, footprintM2, want) {
    var calc = _pilotisCalc(D, footprintM2, want);
    if (!calc) return { count: 0, internal: 0, rear: 0, mode: "internal", rearInfo: null };
    var geom = (D && D._siteGeom) || null;
    var poly = (geom && Array.isArray(geom.parcelPoly) && geom.parcelPoly.length >= 3) ? geom.parcelPoly : null;
    return calc.details(poly);
  }
  function pilotisStallCapacity(D, footprintM2, want) {
    return pilotisCapacityDetails(D, footprintM2, want).count;
  }
  /* ── [2026.12.31.11] .57 — 부분 필로티(앞쪽 1층 상가 + 뒤쪽 필로티 주차장) 계획 헬퍼 ──
     계산(calcRebuild·parkingPlan)·3D 조감도(layoutParking)·3D 층별 컷어웨이(F.rebuild)가 모두 같은
     PilotisCapacityCalculator.partialLayout 하나를 쓴다(단일 출처 · DRY). */
  function partialPilotisForPoly(D, poly, required) {
    var geom = (D && D._siteGeom) || null;
    if (!geom || !Array.isArray(geom.parcelPoly) || geom.parcelPoly.length < 3) return null;
    if (!Array.isArray(poly) || poly.length < 3) return null;
    var req = Math.max(1, Math.round(Number(required) || 0));
    if (!(req > 0)) return null;
    var dims = siteDims(D || {});
    if (!(dims.width > 0) || !(dims.depth > 0) || !(dims.land > 0)) return null;
    try {
      var calc = new global.PilotisCapacityCalculator({
        footprintM2: Math.max(1, polyArea(poly)), siteWidthM: dims.width, siteDepthM: dims.depth,
        siteGeom: geom, want: req, stallW: PARKING_STALL_W, stallD: PARKING_STALL_D,
      });
      return calc.partialLayout(poly, { parcelPoly: geom.parcelPoly, required: req });
    } catch (e) { return null; }
  }
  function _partialPilotisPlan(D, footprintM2, required, opts) {
    opts = opts || {};
    if (!(Number(required) > 0)) return null;
    var spl = _sitePlanner(D, footprintM2, { heightM: Number(opts.heightM) || 0, useKey: opts.useKey || "" });
    if (!spl) return null;
    var plan = null;
    try { plan = spl.plan(); } catch (e) { plan = null; }
    if (!plan || !plan.foot || plan.foot.length < 3) return null;
    var res = partialPilotisForPoly(D, plan.foot, required);
    if (res) res.foot = plan.foot;
    return res;
  }
  /* 부분 필로티로 살아난 앞쪽 1층 상가 임대 수익 — 직방 1층 실호가 우선, 없으면 주변 임대 평당 × 상가 1층 가중치(1.0) */
  function partialShopRentFor(D, areaM2, rentFactor) {
    var area = Math.max(0, Number(areaM2) || 0);
    var areaPy = area / PY;
    var fr = (D && D.floorRent && D.floorRent.available) ? D.floorRent : null;
    var row = null;
    if (fr && Array.isArray(fr.rows)) row = fr.rows.filter(function (r) { return r && String(r.floor) === "1층"; })[0] || null;
    var rent = 0, dep = 0, basis = "";
    if (row && Number(row.sampleN || 0) > 0 && Number(row.rentPerPyeong || 0) > 0) {
      rent = Math.round(Number(row.rentPerPyeong) * areaPy);
      dep = Number(row.depositPerPyeong || 0) > 0 ? Math.round(Number(row.depositPerPyeong) * areaPy) : 0;
      basis = "직방 인근 1층 상가 실호가(표본 " + row.sampleN + "건 · 월세 " + row.rentPerPyeong + "만원/평 · 보증금 " + round1(Number(row.depositPerPyeong) || 0) + "만원/평) × 앞 상가 " + round1(areaPy) + "평";
    } else {
      var ry = (D && D.rentYield) || {};
      if (ry.available && Number(ry.unitRentManPy) > 0) rent = Math.round(Number(ry.unitRentManPy) * areaPy * (Number(rentFactor) || 1) * (FLOOR_USE_SPECS["상가"].rentW || 1));
      if (ry.available && Number(ry.unitDepositManPy) > 0) dep = Math.round(Number(ry.unitDepositManPy) * areaPy * (Number(rentFactor) || 1) * (FLOOR_USE_SPECS["상가"].rentW || 1));
      basis = "상가 1층 임대 가중치 1.0 × 주변 상가 평당 임대료 × 앞 상가 " + round1(areaPy) + "평(직방 1층 실호가 표본 없음)";
    }
    return { rentMan: rent, depositMan: dep, basis: basis, areaM2: round1(area), areaPyeong: round1(areaPy) };
  }
  function parkingFeasibility(D, legalCount) {
    var dims = siteDims(D || {});
    var land = dims.land, short = dims.short;
    var footprint = Number((D && D.maxFootprintM2) || 0) || (land * (Number((D && D.bcrPct) || 50) / 100));
    var count = Math.max(0, Math.round(Number(legalCount) || 0));
    var freeArea = Math.max(0, land - footprint);
    var outNeed = count * 25;
    var out = {};
    /* [2026.12.30.7] .42 — 8번: 단순 면적 합계 대신 실제 2.5m × 5.0m 주차칸이 들어가는지로 판정.
       [2026.12.31.7] .53 7번 — SitePlacementPlanner: 남측 우선 배치 후 '남는 실제 마당 형상'에
       주차칸을 실제로 깔아 본 대수(도로 직접 진입형 + 차로형)로 옥외 가능 여부를 판정한다. */
    var outCap = outdoorStallCapacity(D, footprint, count);
    var outPlan = null;
    try {
      var splO = _sitePlanner(D, footprint, { heightM: 0 });
      if (splO) {
        outPlan = splO.outdoorLayout(count);
        if (outPlan && isFinite(outPlan.count)) outCap = count === 0 ? 0 : outPlan.count;
      }
    } catch (eOut) {}
    var outOk = count === 0 || outCap >= count;
    var outKindTxt = (outPlan && outPlan.kind === "road_direct") ? "도로 접면 마당 직접 진입" : (outPlan && outPlan.kind === "aisle" ? "마당 자체 차로(5.6m 피치)" : "외벽 주변");
    out.outdoor = {
      ok: outOk, needM2: outNeed, freeM2: Math.round(freeArea), geomCapacity: outCap,
      plan: outPlan ? { kind: outPlan.kind, edgeIndex: outPlan.edgeIndex } : null,
      reason: outOk
        ? (count === 0 ? "법정 주차대수 0대" : "정북일조권 우선 남측 배치 후 북측 마당 " + outKindTxt + " 실배치 " + outCap + "대 수용 ≥ 법정 " + count + "대 (2.5m×5.0m 주차칸)")
        : "주차칸 실배치 불가 — 남측 배치 후 남는 마당에 2.5m×5.0m 주차칸 " + outCap + "대만 들어감(법정 " + count + "대 · " + outKindTxt + ")",
    };
    /* [2026.12.30.10] .45 — 8번: 필로티도 실제 주차칸 배치 용량으로 판정 — M대 전부를 수용할 수 있을 때만 자동 선택 */
    var pilDet = pilotisCapacityDetails(D, footprint, count);
    var pilCap = pilDet.count;
    var pilRear = !!pilDet.rearInfo && pilDet.rearInfo.ok && pilDet.rear > 0 && pilDet.mode === "rear_alley";
    var pilOk = land >= 100 && short >= 7 && (count === 0 || pilCap >= count);
    var pilWhy = "";
    if (land < 100) pilWhy = "대지 100㎡ 미만";
    else if (short < 7) pilWhy = "필지 폭 7m 미만";
    else if (!(count === 0 || pilCap >= count)) pilWhy = "1층 필로티 실배치 " + pilCap + "대 < 법정 " + count + "대 (2.5m×5.0m 주차칸 실배치 기준" + (pilDet.rearInfo && pilDet.rearInfo.rear && pilDet.rear > 0 ? " · 뒤쪽 이면도로 직접 진입형 최대 " + pilDet.rear + "대" : "") + ")";
    var pilModeTxt = pilRear
      ? "뒤쪽 이면도로(" + esc(pilDet.rearInfo.roadName || "이면도로") + " " + pilDet.rearInfo.roadWidthM + "m)를 진입 차로로 공유하는 직각/종렬 직접 진입형 필로티 " + pilCap + "대 수용 ≥ 법정 " + count + "대"
      : "1층 필로티 " + pilCap + "대 수용 ≥ 법정 " + count + "대";
    out.pilotis = { ok: pilOk, cap: pilCap, mode: pilDet.mode, internalCap: pilDet.internal, rearCap: pilDet.rear,
      rearRoadWidthM: pilRear ? (Number(pilDet.rearInfo.roadWidthM) || 0) : 0,
      reason: pilOk ? (areaLabel("대지", land) + " · 폭 " + round1(short) + "m · " + pilModeTxt) : pilWhy };
    var ugOk = land >= 260 && short >= 14;
    var ugWhy = "";
    if (land < 260) ugWhy = "소형 필지 — 램프·회전반경 확보 불가 (대지 " + Math.round(land) + "㎡ < 260㎡)";
    else if (short < 14) ugWhy = "필지 폭 협소 — 램프·회전반경 확보 불가 (" + round1(short) + "m < 14m)";
    out.underground = { ok: ugOk, reason: ugOk ? areaLabel("대지", land) + " · 램프 15~20m + 회전반경 확보 가능" : ugWhy };
    var mechChk = mechParkingFeasible(D || {}, Number(D && D.maxFootprintM2) || footprint);
    var mechOk = mechChk.ok;
    out.mechanical = { ok: mechOk, blockedSmall: mechChk.blockedSmall, blockedLand: mechChk.blockedLand, cap: mechOk ? Math.max(2, Math.ceil(count / 2) * 2) : 0, reason: mechOk ? "대지 " + Math.round(land) + "㎡ · 기계식 주차타워 설치 가능(기계식 층당 2대 × " + Math.max(1, Math.ceil(count / 2)) + "층 = " + Math.max(2, Math.ceil(count / 2) * 2) + "대 수용 ≥ 법정 " + count + "대)" : mechChk.reason };
    /* ══ [2027.01.01.9] .75 1번 — 1층 필로티 + 옥외 자주식 혼합(hybrid) 공통 판정 (다세대·다가구·상가주택 공용) ══
       · 필로티 실배치 용량(건물 발자국 안) + 잔여 마당 옥외 자주식 실배치 용량(발자국 밖 · 일조·대지안의 공지·차로 제외) = 총 N+M대
       · 겹치는 면적 없음 — 필로티는 발자국 안, 옥외는 발자국 밖 마당(SitePlacementPlanner.outdoorLayout)에서만 센다.
       · 옥외 단독·필로티 단독으로 각각 부족할 때만 성립 — 잔여 마당이 없어 옥외 0대면 성립하지 않는다(필로티만). */
    var HYB = hybridParking();
    var hybAlloc = (HYB && count > 0 && !outOk && !pilOk && land >= 100 && short >= 7) ? HYB.allocate(count, pilCap, outCap) : null;
    var hybOk = !!(hybAlloc && hybAlloc.ok);
    out.hybrid = {
      ok: hybOk, pilotisCap: pilCap, outdoorCap: outCap, totalCap: pilCap + outCap,
      pilotis: hybAlloc ? hybAlloc.pilotis : 0, outdoor: hybAlloc ? hybAlloc.outdoor : 0, alloc: hybAlloc,
      reason: hybOk
        ? ("1층 필로티 실배치 " + pilCap + "대 + 잔여 마당 옥외 자주식 실배치 " + outCap + "대 = 총 " + (pilCap + outCap) + "대 수용 ≥ 법정 " + count + "대")
        : ((count > 0 && !outOk && !pilOk && land >= 100 && short >= 7 && (pilCap + outCap) < count)
          ? ("혼합 주차도 부족 — 필로티 " + pilCap + "대 + 옥외 " + outCap + "대 = " + (pilCap + outCap) + "대 < 법정 " + count + "대")
          : "혼합 조건 미충족 — 옥외·필로티 단독 충족 또는 잔여 마당 0대·기하 조건(대지 100㎡·폭 7m)"),
    };
    out.any = out.outdoor.ok || out.pilotis.ok || hybOk || out.underground.ok || out.mechanical.ok;
    out.count = count; out.freeArea = Math.round(freeArea); out.footprintM2 = round1(footprint); out.shortM = round1(short);
    out.noneReason = out.any ? "" : "법정 주차 충족 불가 — 인근 주차장 확보·감면 검토";
    return out;
  }
  function _autoParking(feas, count, opts) {
    opts = opts || {};
    if (count <= 0) return { mode: "outdoor", reason: "법정 주차대수 0대 — 옥외 자주식", auto: true, feas: feas };
    if (feas.outdoor.ok) return { mode: "outdoor", reason: "자동 추천 — " + feas.outdoor.reason, auto: true, feas: feas };
    if (feas.pilotis.ok) return { mode: "pilotis", reason: "자동 추천 — 옥외 불가(" + feas.outdoor.reason + ") → " + feas.pilotis.reason, auto: true, feas: feas };
    /* [2027.01.01.9] .75 — 옥외도 필로티도 단독으로 부족하면 1층 필로티 + 옥외 자주식 혼합 (opts.noHybrid 면 제외) */
    if (feas.hybrid && feas.hybrid.ok && !opts.noHybrid) {
      var H = hybridParking();
      var al = feas.hybrid.alloc || (H ? H.allocate(count, feas.hybrid.pilotisCap, feas.hybrid.outdoorCap) : null);
      return { mode: "hybrid", reason: "자동 추천 — 옥외 단독 불가(" + feas.outdoor.reason + ") · 필로티 단독 불가(" + feas.pilotis.reason + ") → " + feas.hybrid.reason,
        auto: true, feas: feas, hybrid: al, modeLabel: al ? hybridLabelOf(al.pilotis, al.outdoor) : "" };
    }
    if (feas.mechanical.ok) return { mode: "mechanical", reason: "자동 추천 — 옥외·필로티·혼합 불가 → " + feas.mechanical.reason, auto: true, feas: feas };
    if (feas.underground.ok) return { mode: "underground", reason: "자동 추천 — " + feas.underground.reason, auto: true, feas: feas };
    return { mode: "none", reason: feas.noneReason, auto: true, none: true, feas: feas };
  }
  function resolveParkingMode(mode, parking, D, opts) {
    opts = opts || {};
    var count = Math.max(0, Number(parking && parking.count) || 0);
    var feas = parkingFeasibility(D || {}, count);
    var requested = mode || "auto";
    if (requested !== "auto") {
      var rf = feas[requested];
      if (rf && rf.ok) {
        var ext = {};
        if (requested === "hybrid") {
          var H = hybridParking();
          ext.hybrid = rf.alloc || (H ? H.allocate(count, rf.pilotisCap, rf.outdoorCap) : null);
          ext.modeLabel = ext.hybrid ? hybridLabelOf(ext.hybrid.pilotis, ext.hybrid.outdoor) : "";
        }
        return { mode: requested, reason: parkingModeLabel(requested) + " 선택 · " + rf.reason, auto: false, feas: feas, hybrid: ext.hybrid, modeLabel: ext.modeLabel };
      }
      var fb = _autoParking(feas, count, opts);
      return { mode: fb.mode, reason: parkingModeLabel(requested) + " 불가(" + ((rf && rf.reason) || "면적 부족") + ") → " + fb.reason, auto: true, fellBack: true, feas: feas, none: !!fb.none, hybrid: fb.hybrid || null, modeLabel: fb.modeLabel || "" };
    }
    return _autoParking(feas, count, opts);
  }
  function parkingPlan(D, base, inputs, extraB1) {
    inputs = inputs || {};
    base = base || {};
    var land = Number(D.landAreaM2 || 0) || 1;
    var limInfo = legalLimitInfo(D, base);
    var legalBcr = limInfo.bcr, legalFar = limInfo.far;
    var floors = clamp(Math.round(num(inputs.floors, base.floors)), 1, 20);
    /* [2026.12.30.9] .44 — 2번: 최대 용적률 고정 방식(법정 건폐율·용적률)
       최대 바닥면적 = 대지면적 × 법정 건폐율 · 총 지상 연면적 = min(대지면적 × 법정 용적률, N층 × 최대 바닥면적) · 층당 바닥면적 = 총 지상 연면적 ÷ N층 */
    var plate = rebuildPlate(D, floors, base);
    var footprint = round1(plate.floorAreaM2);
    var gfa = round1(plate.gfaM2);
    var uses = null;
    var park;
    var usesAll = normalizedFloorUses(D, base, inputs, floors, inputs._ctxBuildings);
    var hasShop = false;
    (usesAll || []).forEach(function (u) { if (u === "상가") hasShop = true; });
    /* [2026.12.30.7] .42 — 세부 시설에서 불가(blocked)로 판정된 선택값은 자동 기본으로 안전 복귀 */
    var facIn = Array.isArray(inputs.floorFacilities) ? inputs.floorFacilities.slice() : null;
    if (facIn) {
      var fo = floorFacilityOptions(D);
      var byK = {};
      (fo || []).forEach(function (f) { byK[f.k] = f; });
      for (var fi = 0; fi < facIn.length; fi++) {
        var kk = facIn[fi] || "auto";
        if (kk !== "auto" && byK[kk] && byK[kk].status === "blocked") facIn[fi] = "auto";
      }
    }
    /* [2026.12.30.10] .45 — 8번: 지하1층 상가·근생은 parkingPlan 안에서 일관되게 반영(calcRebuild·rebuildSlabPolys·floorProgram 모두 같은 값)
       — 주차장법 시행령 별표1 비고4·6호 용도별 소수첫째자리 합산·최종 반올림 + 비고2 주차시설 면적 제외 + 1층 필로티 재산정 */
    var siteRef = { landAreaM2: land, maxFootprintM2: footprint, bcrPct: legalBcr, siteWidthM: D.siteWidthM, siteDepthM: D.siteDepthM, zone: D.zone, pnu: D.pnu || "", address: D.address || "", useKey: base.useKey || "", _siteGeom: D._siteGeom || null };
    var useMixed = isShophouseCase(base.name) || hasShop;
    /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 모드: 층 용도는 공장·창고 하나이고 주차는 별표 1 공장 350㎡·창고 400㎡당 1대
       (상가·주거 혼합 기준을 쓰지 않는다 — 공장/창고 단독 주차 기준만) ══ */
    var isIndPark = isIndustrialUseKey(base.useKey || base.key);
    if (isIndPark) { useMixed = false; uses = null; }
    if (useMixed) uses = usesAll;
    /* [2026.12.31.2] .48 — PNU 지역코드로 지자체 주차장 조례 별표를 찾는다(없으면 시행령 별표 1 기본) */
    var parkOrd = parkingOrdinanceFor(D);
    /* [2026.12.31.5] .51 — 9·10번: 다가구·다세대 법정 상한 + 층당 호실 자동 설계 */
    var hInfo = houseLegalInfo(D, base);
    /* [2027.01.01.9] .75 — 다세대·다가구도 층 용도 배열을 공통으로 쓴다(1층 필로티 → 주택×N) — 두 유형이 같은 식으로 계산되게 */
    if (hInfo.active) uses = usesAll;
    var hType = houseTypeFor(inputs.houseType);
    var households = null;
    /* ══ [2026.12.31.20] .66 — 다가구·다세대 주차 해법(사용자 선택 A안) + 필로티 층수 제외 ══
       · 「건축법 시행령」 별표 1 단서(2026.11.12 시행): 1층 전부 또는 일부를 필로티 구조로 해 주차장으로 쓰고 나머지를
         주택 외 용도로 쓰는 경우 그 층은 '주택의 층수'에서 제외 → 주거 4개 층 + 필로티 1층 = 지상 5층까지.
       · 법정 주차대수가 1층 필로티 실배치 용량을 넘으면 기계식으로 넘어가지 않고, 층당 호실 수(세대 수)를 줄여 필로티 안에서 맞춘다.
       · 층당 1세대(1호)로도 용량을 넘으면 그때만 경고 배지(parkCapShort) — 기계식 타워 매립·1층 면적 차감은 하지 않는다. */
    /* [2027.01.01.9] .75 1번 — 1층 필로티(전체) 설계의 실제 발자국(지상 1층 바닥면적) — 필로티를 용적률에서 제외하고 주거 층에 재배분한 값.
       혼합 주차 용량(필로티 N대 + 잔여 마당 옥외 M대)은 이 실제 발자국 기준으로 계산해야 한다(기존 5층 플레이트 128.2㎡를 쓰면 마당을 과대 산정). */
    function housePilotisFootprint() {
      try {
        var plP = rebuildPlatePilotis(D, floors, base, { full: true });
        if (plP && !plP.pending && Number(plP.floorAreaM2) > 0) return round1(plP.floorAreaM2);
      } catch (ePilF) {}
      return footprint;
    }
    var siteRefPil = null;
    function pilotisSiteRef() {
      if (!hInfo.active) return siteRef;
      if (!siteRefPil) {
        siteRefPil = {}; Object.keys(siteRef).forEach(function (k) { siteRefPil[k] = siteRef[k]; });
        siteRefPil.maxFootprintM2 = housePilotisFootprint();
      }
      return siteRefPil;
    }
    function housePilotisCapacity() {
      if (!(Number(land) >= 100)) return { ok: false, cap: 0, outCap: 0, hybridCap: 0, reason: "대지 100㎡ 미만" };
      var feasBig = null;
      try { feasBig = parkingFeasibility(pilotisSiteRef(), 999); } catch (e) { feasBig = null; }
      if (!feasBig) return { ok: false, cap: 0, outCap: 0, hybridCap: 0, reason: "" };
      if ((Number(feasBig.shortM) || 0) < 7) return { ok: false, cap: 0, outCap: 0, hybridCap: 0, reason: "필지 폭 7m 미만" };
      var cap = Number(feasBig.pilotis && feasBig.pilotis.cap) || 0;
      /* [2027.01.01.9] .75 1번 — 잔여 마당 옥외 자주식 실배치 용량(발자국 밖 · 일조·공지·차로 제외) — 필로티(발자국 안)와 겹치지 않는다 */
      var outCap = Number(feasBig.outdoor && feasBig.outdoor.geomCapacity) || 0;
      /* 주차 한도 = 필로티 N대 + 잔여 마당 옥외 M대 = N+M대 (옥외 0대면 필로티만) */
      var hybCap = (cap > 0 && outCap > 0) ? (cap + outCap) : cap;
      return { ok: cap > 0, cap: cap, outCap: outCap, hybridCap: hybCap, reason: cap > 0 ? "" : "1층 필로티 실배치 용량 0대" };
    }
    var hhParkCap = hInfo.active ? housePilotisCapacity() : { ok: false, cap: 0, outCap: 0, hybridCap: 0, reason: "" };
    function calcHouseholds(resFloors, opts) {
      opts = opts || {};
      var rf = Math.max(0, Math.round(Number(resFloors) || 0));
      if (!rf) return null;
      var fArea = round1(opts.floorAreaRaw || plate.floorAreaRaw || plate.floorAreaM2 || footprint);
      var usable = fArea * HOUSE_EXCL_RATIO;
      /* [2027.01.01.9] .75 2번 — `자동 맞춤 평형`(auto): 최소 평형(원룸) 기준으로 층당 세대 수를 잡고,
         주차 한도로 정해진 세대 수 안에서 남는 전용 면적을 세대당 전용면적으로 자동 확장한다(뒤 autoFitHouseholds). */
      var autoType = !!hType.auto;
      var per = Math.max(1, Math.floor(usable / hType.excl + 1e-9));
      var capApplied = false;
      if (hInfo.maxHouseholds > 0) {
        var maxPer = Math.floor(hInfo.maxHouseholds / rf);
        if (per > maxPer) { per = Math.max(1, maxPer); capApplied = true; }
      }
      /* [2026.12.31.20] .66 — 주차 기준 세대 수 상한(A안): 법정 주차대수 ≤ 주차 실배치 용량(parkCap) */
      var pCap = Math.max(0, Number(opts.parkCap) || 0);
      var parkCapApplied = false;
      function hhParkCount(perN) {
        var trial = { total: perN * rf, exclM2: hType.excl, typeName: hType.nm, typeKey: hType.k, perFloor: perN, usedFloors: rf,
          isDahouse: hInfo.isDahouse, isDadase: hInfo.isDadase, isUrbanType: !!inputs._urbanType,
          supplyM2: round2(hType.excl / HOUSE_EXCL_RATIO) };
        return Number((estimateParkingHouseholds(trial, parkOrd) || {}).count) || 0;
      }
      if (pCap > 0) {
        while (per > 1 && hhParkCount(per) > pCap) { per -= 1; parkCapApplied = true; }
      }
      /* [2027.01.01.6] .72 1번 — 옥외 자주식 후보: 옥외 실배치 용량(outdoorCap) 안에서 층당 세대수를 맞춘다 */
      var oCap = Math.max(0, Number(opts.outdoorCap) || 0);
      var outdoorCapApplied = false;
      if (pCap <= 0 && oCap > 0) {
        while (per > 1 && hhParkCount(per) > oCap) { per -= 1; outdoorCapApplied = true; }
      }
      var total = per * rf;
      var parkCapShort = !!(pCap > 0 && hhParkCount(per) > pCap);   /* 1세대/층으로도 용량 초과 — 경고 배지 */
      return { active: true, isDahouse: hInfo.isDahouse, isDadase: hInfo.isDadase, typeKey: hType.k, typeName: hType.nm, isUrbanType: !!inputs._urbanType,
        exclM2: hType.excl, supplyM2: round2(hType.excl / HOUSE_EXCL_RATIO), floorAreaM2: fArea, usableM2: round1(usable),
        perFloor: per, usedFloors: rf, total: total, capApplied: capApplied, maxHouseholds: hInfo.maxHouseholds,
        autoFit: autoType, minExclM2: hType.excl,
        parkCap: pCap, parkCapApplied: parkCapApplied, parkCapShort: parkCapShort, outdoorCap: oCap, outdoorCapApplied: outdoorCapApplied,
        floorCap: hInfo.floorCap, areaLimitM2: hInfo.areaLimitM2, exclRatio: HOUSE_EXCL_RATIO };
    }
    /* ══ [2027.01.01.9] .75 2번 — `자동 맞춤 평형`: 주차 한도로 정해진 세대 수(total)는 그대로 두고,
       실제 층별 전용면적 합계(필로티 층 제외 · 일조 후퇴 반영 = floorProgram exclM2 와 같은 기준)를
       세대 수로 나누어 세대당 전용면적을 최대한 확장한다(버려지는 전용 면적 최소화).
       단, 확장한 전용면적으로도 법정 주차대수 ≤ 주차 실배치 용량(필로티 N + 옥외 M)이어야 한다 — 아니면 한도 안 최대값. */
    function autoFitHouseholds(hh, seq) {
      if (!hh || !hh.autoFit || !(hh.total > 0)) return hh;
      var totExcl = 0;
      for (var i = 0; i < (seq || []).length; i++) {
        var a = Number(seq[i].gfaRaw != null ? seq[i].gfaRaw : (seq[i].areaRaw != null ? seq[i].areaRaw : seq[i].areaM2)) || 0;
        totExcl += Math.max(0, a) * HOUSE_FLOOR_EXCL_RATIO;
      }
      if (!(totExcl > 0)) return hh;
      var cap = Math.max(Number(hh.parkCap) || 0, Number(hh.outdoorCap) || 0);
      var minE = Math.max(1, Number(hh.minExclM2) || 23);
      /* [2027.01.01.9] .75 — 실제 층별 전용면적 합계를 세대 수로 나눈 값이 세대당 전용면적(버려지는 면적 0 목표).
         주차 한도(법정 대수 ≤ 주차 용량)를 넘으면 그 한도 안 최대값으로 낮춘다. */
      var fit = Math.max(minE, totExcl / hh.total);
      var kOf = function (excl) {
        var t = {}; Object.keys(hh).forEach(function (k) { t[k] = hh[k]; });
        t.exclM2 = excl; t.supplyM2 = round2(excl / HOUSE_EXCL_RATIO);
        return Number((estimateParkingHouseholds(t, parkOrd) || {}).count) || 0;
      };
      if (cap > 0 && kOf(fit) > cap) {
        if (kOf(minE) > cap) fit = minE;
        else {
          var lo = minE, hi = fit;
          for (var it = 0; it < 26; it++) {
            var mid = (lo + hi) / 2;
            if (kOf(mid) > cap) hi = mid; else lo = mid;
          }
          fit = Math.floor(lo * 10 + 1e-3) / 10;
          if (kOf(fit) > cap) fit = Math.max(minE, fit - 0.1);
        }
      }
      fit = round1(Math.max(minE, fit));
      hh.minExclFitM2 = hh.exclM2;
      hh.exclM2 = fit;
      hh.supplyM2 = round2(fit / HOUSE_EXCL_RATIO);
      hh.usedExclM2 = round1(fit * hh.total);
      hh.floorExclTotalM2 = round1(totExcl);
      hh.leftExclM2 = round1(Math.max(0, totExcl - fit * hh.total));
      hh.autoFitApplied = true;
      hh.autoFit = true;
      return hh;
    }
    /* ══ [2027.01.01.6] .72 1번 — 원룸/투룸 세대수 역전 해소 ══
       필로티 5층(주거 4개층)이 주차 한도 때문에 층당 세대수를 깎은(parkCapApplied) 경우,
       필로티 없이 같은 주거 층수를 옥외 자주식으로 푸는 '지상 (주거층수)층·옥외 자주식' 후보를 함께 계산해
       세대수가 더 많이 확보되고 법정 주차를 옥외 자주식으로 맞출 수 있으면 그 안을 자동 채택한다. */
    function houseOutdoorAltCandidate() {
      if (floors < 2) return null;
      var rf = Math.min(HOUSE_FLOOR_CAP, Math.max(1, floors - 1));
      var plateAlt = rebuildPlate(D, rf, base);
      if (plateAlt.pending) return null;
      var fAreaAlt = round1(plateAlt.floorAreaRaw || plateAlt.floorAreaM2 || 0);
      if (!(fAreaAlt > 0)) return null;
      var siteRefAlt = { landAreaM2: siteRef.landAreaM2, maxFootprintM2: round1(plateAlt.floorAreaM2), bcrPct: siteRef.bcrPct,
        siteWidthM: siteRef.siteWidthM, siteDepthM: siteRef.siteDepthM, zone: siteRef.zone, pnu: siteRef.pnu, address: siteRef.address, useKey: siteRef.useKey, _siteGeom: siteRef._siteGeom };
      /* 옥외 실배치 용량(대) — 이 안에서 세대수를 맞쪠 때만 옥외 자주식 후보가 성립한다 */
      var feasAlt = null;
      try { feasAlt = parkingFeasibility(siteRefAlt, 99); } catch (eFa) { feasAlt = null; }
      var outCap = Number(feasAlt && feasAlt.outdoor && feasAlt.outdoor.geomCapacity) || 0;
      if (!(outCap > 0)) return null;
      var hhAlt = calcHouseholds(rf, { floorAreaRaw: fAreaAlt, outdoorCap: outCap });
      if (!hhAlt || !(hhAlt.total > 0)) return null;
      var pkAlt = estimateParkingHouseholds(hhAlt, parkOrd);
      var rsAlt = resolveParkingMode("auto", pkAlt, siteRefAlt);
      if (rsAlt.mode !== "outdoor") return null;
      return { floors: rf, hh: hhAlt, pk: pkAlt, rs: rsAlt, floorAreaM2: fAreaAlt, outdoorCap: outCap };
    }
    function calcParkNow(eb1) {
      if (useMixed || eb1) return estimateParkingMixed(usesAll, footprint, floors, facIn, eb1 || null, parkOrd);
      return estimateParking(base.name, gfa, parkOrd);
    }
    var extraIn = extraB1 || null;
    var b1Auto = !!extraIn;
    /* [2027.01.01.9] .75 — 지하1층 상가·근생은 상가·상가주택·오피스텔 전용(.60 10번) — 다세대도 제외해 다세대·다가구가 같은 식으로 계산되게 한다 */
    if (!extraIn && !hInfo.isDahouse && basementShopTypeOk(base) && inputs.basementShop && basementShopAllowed(D).ok) {
      var pk0 = calcParkNow(null);
      var rs0 = resolveParkingMode("auto", pk0, siteRef);
      if (rs0.mode !== "underground") { extraIn = { areaM2: footprint, facilityKey: inputs.b1Facility || "auto" }; b1Auto = true; useMixed = true; if (!uses) uses = usesAll; }
    }
    var park;
    var resolved;
    if (hInfo.active) {
      /* [2026.12.31.5] .51 — 10번: 세대당 주차 조례 연동(전용 30㎡ 이하 0.5대/세대 · 초과 1대/세대)
         [2026.12.31.20] .66 — 1층 필로티(주차장 + 주택 외 용도)는 주택 층수에서 제외 → 거주 층수 = floors - 1 (최대 4개 층).
            법정 주차대수는 필로티 실배치 용량 안에서 세대 수(층당 호실)를 줄여 맞춘다(A안) — 기계식 전환 없음. */
      var hhPilotis = null, pkPilotis = null, rsPilotis = null;
      if (floors > 1 && hhParkCap.ok && !inputs._houseOutdoorPick) {
        /* [2027.01.01.9] .75 1번 — 주차 한도 = 1층 필로티 N대 + 잔여 마당 옥외 M대 = N+M대 (혼합). 잔여 마당 0대면 N대만 */
        var hhP1 = calcHouseholds(floors - 1, { parkCap: hhParkCap.hybridCap });
        if (hhP1 && hhP1.total > 0) {
          var pkH1 = estimateParkingHouseholds(hhP1, parkOrd);
          var rsH1 = resolveParkingMode("auto", pkH1, pilotisSiteRef());
          if (isPilotisMode(rsH1.mode)) { hhPilotis = hhP1; pkPilotis = pkH1; rsPilotis = rsH1; }
        }
      }
      if (rsPilotis) {
        households = hhPilotis; park = pkPilotis; resolved = rsPilotis;
      } else {
        var hhP0 = calcHouseholds(floors, inputs._houseOutdoorPick ? { outdoorCap: Number(inputs._houseOutdoorCap) || 0 } : null);
        var pkH0 = estimateParkingHouseholds(hhP0, parkOrd);
        /* [2027.01.01.9] .75 — 여기는 "1층 필로티 없음(floors 전체가 주거층)" 설계 판정 → 혼합(필로티) 제외 */
        var rsH0 = resolveParkingMode("auto", pkH0, siteRef, { noHybrid: true });
        households = hhP0; park = pkH0; resolved = rsH0;
        /* [2027.01.01.7] .73 8번 — 기계식이 막혀 rsH0.mode가 "none"·"underground"가 되어도
           기존처럼 필로티(세대수 상한 A안)로 내려앉게 조건을 "필로티·옥외가 아닐 때"로 넓힌다 */
        /* [2027.01.01.9] .75 — rsH0가 필로티형이면 hhP0(floors 전체를 주거층으로 본 계산)과 설계가 어긋난다(1층 필로티면 주거층은 floors-1)
           → 필로티/혼합 설계로 다시 맞춘다. 기계식·불가일 때도 필로티로 내려앉는 기존 .73 8번 규칙 유지. */
        if (rsH0.mode !== "outdoor" && hhParkCap.ok && floors > 1 && !inputs._houseOutdoorPick) {
          /* 다가구·다세대는 기계식으로 넘어가지 않는다 — 필로티가 기하적으로 가능하면 층당 1세대까지 줄인 필로티 설계를 유지
             (용량이 모자라면 parkCapShort 경고 배지로 알린다). */
          var hhP2 = calcHouseholds(floors - 1, { parkCap: hhParkCap.hybridCap });
          if (hhP2 && hhP2.total > 0) {
            var pkH2 = estimateParkingHouseholds(hhP2, parkOrd);
            var rsH2 = resolveParkingMode("auto", pkH2, pilotisSiteRef());
            households = hhP2; park = pkH2;
            if (isPilotisMode(rsH2.mode)) {
              resolved = rsH2;
            } else {
              /* [2027.01.01.9] .75 — rsH2가 옥외·기계식 등이어도 필로티(또는 혼합)로 내려앉을 때의 배치·문구 */
              var _H2 = hybridParking();
              var _hybAllocP2 = (hhParkCap.outCap > 0 && _H2) ? _H2.allocate(pkH2.count || 0, hhParkCap.cap, hhParkCap.outCap) : null;
              var _fitsHyb = !!(_hybAllocP2 && _hybAllocP2.ok);
              var _fitsPil = (Number(pkH2.count) || 0) <= hhParkCap.cap;
              var _shortP2 = !(_fitsHyb || _fitsPil);
              resolved = {
                mode: _fitsHyb ? "hybrid" : "pilotis",
                modeLabel: _fitsHyb ? hybridLabelOf(_hybAllocP2.pilotis, _hybAllocP2.outdoor) : parkingModeLabel("pilotis"),
                hybrid: _fitsHyb ? _hybAllocP2 : null, auto: true, feas: rsH2.feas, requested: "auto",
                shortCap: _shortP2,
                reason: _fitsHyb
                  ? ("1층 필로티 " + _hybAllocP2.pilotis + "대 + 옥외 " + _hybAllocP2.outdoor + "대 = " + (Number(pkH2.count) || 0) + "대 — 1층 필로티 + 잔여 마당 옥외 자주식 배치")
                  : (_fitsPil
                    ? ("1층 필로티(주차) — 법정 " + (Number(pkH2.count) || 0) + "대 ≤ 필로티 실배치 " + hhParkCap.cap + "대")
                    : ((hhParkCap.outCap > 0 ? "1층 필로티 " + hhParkCap.cap + "대 + 옥외 " + hhParkCap.outCap + "대" : "1층 필로티(주차)") + " — 주차 실배치 용량 " + hhParkCap.hybridCap + "대보다 법정 주차 " + (pkH2.count || 0) + "대가 많아 세대 수 조정이 필요합니다")),
              };
            }
          }
        }
      }
      if (resolved && resolved.mode === "pilotis" && households && households.parkCapApplied && !inputs._houseOutdoorPick) {
        /* [2027.01.01.6] .72 1번 — 필로티 설계가 주차 한도로 세대수를 깎았으면(parkCapApplied) 옥외 자주식 후보와 비교해
           세대수가 더 많은 옥외 자주식 안이 법정 주차를 맞출 수 있을 때만 자동 채택한다(기계식 전환·매립 금지 유지). */
        var altOut = null;
        try { altOut = houseOutdoorAltCandidate(); } catch (eAltC) { altOut = null; }
        if (altOut && altOut.hh.total > households.total) {
          var inAlt = {}; Object.keys(inputs).forEach(function (k0) { inAlt[k0] = inputs[k0]; });
          inAlt.floors = altOut.floors; inAlt._houseOutdoorPick = true; inAlt._houseOutdoorCap = altOut.outdoorCap;
          var ppAlt = null;
          try { ppAlt = parkingPlan(D, base, inAlt, extraB1); } catch (eAltP) { ppAlt = null; }
          if (ppAlt && ppAlt.mode === "outdoor" && ppAlt.households && Number(ppAlt.households.total) > Number(households.total)) {
            ppAlt.houseAltOutdoor = { fromFloors: floors, toFloors: altOut.floors, households: Number(ppAlt.households.total),
              pilotisHouseholds: Number(households.total), parkCount: Number(ppAlt.parking && ppAlt.parking.count) || 0,
              reason: "필로티 " + floors + "층은 주차 한도(" + hhParkCap.cap + "대)로 세대수가 " + households.total + "세대로 줄어 → 주차 한도가 없는 옥외 자주식 " + altOut.floors + "층(" + ppAlt.households.total + "세대 · " + (Number(ppAlt.parking && ppAlt.parking.count) || 0) + "대)을 자동 채택" };
            return ppAlt;
          }
        }
      }
    } else {
      /* [2026.12.30.6] .41 — 주차 배치 수동 선택 제거: 주차장법 시행령 별표1 법정대수와 대지면적·건폐율·용적률로
         가능한 최적 방식 1개를 항상 자동 선정한다(입력에 남은 parkingMode 값이 있어도 무시) */
      park = calcParkNow(extraIn);
      resolved = resolveParkingMode("auto", park, siteRef);
      if (b1Auto && resolved.mode === "underground") {
        extraIn = null; b1Auto = false;
        park = calcParkNow(null);
        resolved = resolveParkingMode("auto", park, siteRef);
      }
      /* ══ [2026.12.31.12] .58 8번 — 부분 필로티면 1층 앞 상가 면적까지 합산해 법정 대수를 다시 센다(단일 숫자) ══
         기존: 1층을 필로티로 보고 법정 대수 재산정 → 상단 배지 3대 / 부분 필로티 배지 4대 불일치.
         수정: 부분 필로티가 적용되면 1층 시설면적 = 앞 상가 면적(예: 80㎡ ÷ 134 = 0.5)을 더하고,
               상단 배지·? 툴팁·1층 배지·3D·사업비가 모두 이 값 하나를 쓴다. */
      var partialPre = null;
      if (resolved.mode === "pilotis" && usesAll && usesAll[0] === "상가" && !(inputs && inputs._noPartialPilotis)) {
        var ppProbeA = _partialPilotisPlan(D, footprint, park.count, { heightM: 0, useKey: base.useKey });
        if (ppProbeA && ppProbeA.applies) {
          var parkPa = estimateParkingMixed(usesAll, footprint, floors, facIn, extraIn || null, parkOrd, { firstFloorAreaM2: ppProbeA.frontShopAreaM2 });
          var resolvedPa = resolveParkingMode("auto", parkPa, siteRef);
          if (resolvedPa.mode === "pilotis") {
            var ppProbeB = _partialPilotisPlan(D, footprint, parkPa.count, { heightM: 0, useKey: base.useKey });
            if (ppProbeB && ppProbeB.applies) { park = parkPa; resolved = resolvedPa; partialPre = ppProbeB; }
          }
        }
      }
      if (!partialPre && isPilotisMode(resolved.mode) && usesAll && usesAll.length) {
        /* 1층 필로티 주차장(전체 필로티)은 주차를 위한 시설(별표1 비고 2) → 시설면적에서 제외하고 법정 대수 재산정 */
        var usesPil = usesAll.slice(); usesPil[0] = "필로티";
        var parkP = estimateParkingMixed(usesPil, footprint, floors, facIn, extraIn || null, parkOrd);
        var resolvedP = resolveParkingMode("auto", parkP, siteRef);
        if (isPilotisMode(resolvedP.mode)) { park = parkP; resolved = resolvedP; }
      }
    }
    /* ══ [2027.01.01.7] .73 8번 — 소규모 대지(층 바닥 150㎡ 미만) 기계식 불가 → 필로티 가능 범위 안에서 설계 유지 ══
       요청 층수에서 기계식이 막혀 아무 방식도 성립하지 않으면, 층수를 하나씩 줄여 필로티(또는 옥외)로
       맞을 수 있는 가장 큰 층수를 찾아 자동 축소하고 경고 배지(mechSmallBlocked)를 남긴다. */
    if (!hInfo.active && resolved.mode === "none" && resolved.feas && resolved.feas.mechanical && resolved.feas.mechanical.blockedSmall && !(inputs && inputs._mechSmallClamp)) {
      var shrinkTo = 0;
      for (var flTry = floors - 1; flTry >= 2; flTry--) {
        var inTry = {}; Object.keys(inputs).forEach(function (k0) { inTry[k0] = inputs[k0]; });
        inTry.floors = flTry; inTry._mechSmallClamp = true;
        var ppTry = null;
        try { ppTry = parkingPlan(D, base, inTry, extraB1); } catch (eTry) { ppTry = null; }
        if (ppTry && (isPilotisMode(ppTry.mode) || ppTry.mode === "outdoor")) { shrinkTo = flTry; break; }
      }
      if (shrinkTo > 0) {
        var inShrink = {}; Object.keys(inputs).forEach(function (k0) { inShrink[k0] = inputs[k0]; });
        inShrink.floors = shrinkTo; inShrink._mechSmallClamp = true;
        var ppShrink = parkingPlan(D, base, inShrink, extraB1);
        ppShrink.mechSmallBlocked = true;
        ppShrink.mechBlockedFromFloors = floors;
        ppShrink.mechShrinkFloors = shrinkTo;
        ppShrink.mechWarnText = MECH_SMALL_BLOCK_WARN;
        return ppShrink;
      }
    }
    /* ══ [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22) 강제 ══
       · 제1종일반주거·자연녹지·보전/생산녹지·보전/생산/계획관리 = 4층 이하(필로티 포함 · 법제처 25-0061)
       · 유형(상가·근생·다세대·다가구·오피스텔·리모델링)과 무관하게 지상 층수가 상한을 넘으면 상한층으로 되돌려 재계산 */
    var zCapP = zoneMaxFloors(D && D.zone, base && (base.useKey || base.key));
    if (zCapP != null && floors > zCapP && !(inputs && inputs._zoneFloorClamp)) {
      var inZClamp = {}; Object.keys(inputs).forEach(function (k0) { inZClamp[k0] = inputs[k0]; });
      inZClamp.floors = zCapP; inZClamp._zoneFloorClamp = true;
      var zClamped = parkingPlan(D, base, inZClamp, extraB1);
      zClamped.zoneFloorCap = zCapP;
      zClamped.zoneCapApplied = true;
      return zClamped;
    }
    /* [2026.12.31.5] .51 — 9번: 다가구·다세대 주택 층수 4개 층 이하(1층 필로티+비주거 시 지상 5층) 강제 — 초과 시 상한층으로 되돌려 재계산 */
    if (hInfo.active && !inputs._legalClamp) {
      var floorCapNow = isPilotisMode(resolved.mode) ? (HOUSE_FLOOR_CAP + 1) : HOUSE_FLOOR_CAP;
      if (floors > floorCapNow) {
        var inClamp = {}; Object.keys(inputs).forEach(function (k0) { inClamp[k0] = inputs[k0]; });
        inClamp.floors = floorCapNow; inClamp._legalClamp = true;
        var clamped = parkingPlan(D, base, inClamp, extraB1);
        clamped.legalFloorCap = floorCapNow;
        clamped.legalCapApplied = true;
        return clamped;
      }
    }
    var fh = num(inputs.floorHeightM, base.floorHeightM) || base.floorHeightM || FLOOR_H;
    /* [2026.12.31.11] .57 — 부분 필로티 사전 판정: 필로티 신축 + 1층 상가 가능 용도(상가/상가주택 등) + 전면 대로변·후면 이면도로 확인 시
       1층 전체를 필로티로 덮지 않고 앞쪽은 상가 매스·뒤쪽은 필로티 주차장으로 나눈다(uses[0] 상가 유지) */
    var partialProbe = null, partialApplies = false;
    if (resolved.mode === "pilotis" && usesAll && usesAll[0] === "상가" && !(inputs && inputs._noPartialPilotis)) {
      partialProbe = _partialPilotisPlan(D, footprint, park.count, { heightM: 0, useKey: base.useKey });
      partialApplies = !!(partialProbe && partialProbe.applies);
    }
    var firstH, heightM, perFloorH = null, hseq = [];
    if (uses) {
      uses = uses.slice();
      perFloorH = uses.map(function (u, i) {
        var sp = FLOOR_USE_SPECS[u] || FLOOR_USE_SPECS["주택"];
        return i === 0 ? sp.firstH : sp.typicalH;
      });
      firstH = perFloorH[0];
      hseq = perFloorH.slice();
    } else {
      firstH = round2(firstFloorHFor(base.name, fh) + (isPilotisMode(resolved.mode) ? 0.6 : 0));
      for (var h0 = 0; h0 < floors; h0++) hseq.push(h0 === 0 ? firstH : fh);
    }
    /* [2026.12.30.5] .40 — [주차 배치 → 1층 필로티] 선택 시 1층을 필로티 주차장으로 자동 연동
       [2026.12.31.11] .57 — 부분 필로티(앞 상가 + 뒤 필로티)면 1층을 필로티로 덮지 않는다 */
    if (isPilotisMode(resolved.mode) && uses && !partialApplies) {
      uses[0] = "필로티";
      perFloorH[0] = FLOOR_USE_SPECS["필로티"].firstH;
      hseq[0] = FLOOR_USE_SPECS["필로티"].firstH;
    }
    /* [2026.12.30.9] .44 — 2번: 일조권 사선제한(제61조 제1항)으로 정북 후퇴가 걸리는 층은 후퇴한 만큼 바닥면적을 줄여
       합계 연면적·적용 건폐율·용적률·달성 비율까지 화면 숫자가 모두 일치하게 맞춘다
       [2027.01.01.1] .67 E3 — 1층 필로티(전체·부분) 면적은 용적률 산정 연면적에서 제외하고 남는 용적을 다른 층에 재배분 */
    var applySetback = !!(inputs.setbackOn !== false && zoneAppliesSetback(D.zone));
    var areaSeq0 = setbackPlateAreas(D, plate.floorAreaRaw, hseq, applySetback, { useKey: base.useKey });
    var geoFootprint0 = areaSeq0.length ? round1(areaSeq0[0].areaRaw) : footprint;
    footprint = geoFootprint0;
    heightM = areaSeq0.length ? round1(areaSeq0[areaSeq0.length - 1].z1) : round1(firstH + (floors - 1) * fh);
    /* [2026.12.31.11] .57 — 최종 1층 바닥면적·높이로 부분 필로티(앞 상가 + 뒤 필로티 주차) 계획을 확정 */
    var partialPilotis = null;
    if (partialApplies) {
      partialPilotis = _partialPilotisPlan(D, footprint, park.count, { heightM: heightM, useKey: base.useKey });
      if (!partialPilotis || !partialPilotis.applies) {
        partialPilotis = null;
        if (uses) { uses[0] = "필로티"; if (perFloorH) perFloorH[0] = FLOOR_USE_SPECS["필로티"].firstH; hseq[0] = FLOOR_USE_SPECS["필로티"].firstH; }
        /* [2026.12.31.12] .58 8번 — 최종 깊이에서 부분 필로티가 안 되면 전체 필로티 기준으로 법정 대수 재산정 */
        if (usesAll && usesAll.length) {
          var usesPilF = usesAll.slice(); usesPilF[0] = "필로티";
          var parkF = estimateParkingMixed(usesPilF, footprint, floors, facIn, extraIn || null, parkOrd);
          var resolvedF = resolveParkingMode("auto", parkF, siteRef);
          if (resolvedF.mode === "pilotis") { park = parkF; resolved = resolvedF; }
        }
      }
    }
    var isFullPilotisNow = !partialPilotis && isPilotisMode(resolved.mode);
    var rearExclNow = partialPilotis ? Math.max(0, Number(partialPilotis.rearPilotisAreaM2) || 0) : 0;
    var plateEnv = plate;
    if (isFullPilotisNow && floors > 1) plateEnv = rebuildPlatePilotis(D, floors, base, { full: true });
    else if (partialPilotis && rearExclNow > 0) plateEnv = rebuildPlatePilotis(D, floors, base, { rearM2: rearExclNow });
    var areaSeq = setbackPlateAreas(D, plateEnv.floorAreaRaw, hseq, applySetback, { useKey: base.useKey });
    var pilotisExcludedM2 = 0;
    if (areaSeq.length) {
      var ex0 = 0;
      if (isFullPilotisNow) ex0 = Number(areaSeq[0].areaRaw) || 0;
      else if (partialPilotis) ex0 = Math.min(rearExclNow, Number(areaSeq[0].areaRaw) || 0);
      areaSeq[0].excludedRaw = ex0; areaSeq[0].gfaRaw = Math.max(0, (Number(areaSeq[0].areaRaw) || 0) - ex0);
      areaSeq[0].areaM2 = round1(areaSeq[0].areaRaw);
      pilotisExcludedM2 = round1(ex0);
      for (var aei = 1; aei < areaSeq.length; aei++) { areaSeq[aei].excludedRaw = 0; areaSeq[aei].gfaRaw = Number(areaSeq[aei].areaRaw) || 0; }
    }
    var gfaEff = sumGfaAreas(areaSeq);
    var maxGfaCap = Number(plateEnv.maxGfaM2) || gfa;
    /* [2027.01.01.6] .72 — 기존 +0.5 여유가 반올림과 겹쳐 적용 용적률이 법정 상한을 넘던 버그(200.1% > 200%) → 상한 이하로 버림 클램프 */
    if (maxGfaCap > 0) { var _gLim = clampBelowLegalPct(maxGfaCap, land, legalFar); if (gfaEff > _gLim) gfaEff = _gLim; }
    gfa = round1(gfaEff);
    var maxFootCap = Number(plateEnv.maxFootprintM2) || footprint;
    footprint = areaSeq.length ? round1(areaSeq[0].areaRaw) : footprint;
    if (maxFootCap > 0) { var _fLim = clampBelowLegalPct(maxFootCap, land, legalBcr); if (footprint > _fLim) footprint = _fLim; }
    heightM = areaSeq.length ? round1(areaSeq[areaSeq.length - 1].z1) : heightM;
    /* ══ [2027.01.01.9] .75 2번 — 자동 맞춤 평형: 실제 층별 전용면적(필로티 제외 · 일조 후퇴 반영)으로 세대당 전용면적을 확장 → 주차대수 재산정·모드 재판정 ══ */
    if (households && households.autoFit) {
      var _exclBefore = Number(households.exclM2) || 0;
      var _hhFit = autoFitHouseholds(households, areaSeq);
      if (Number(_hhFit.exclM2) !== _exclBefore) {
        var _pkFit = estimateParkingHouseholds(_hhFit, parkOrd);
        var _rsFit = resolveParkingMode("auto", _pkFit, isPilotisMode(resolved.mode) ? pilotisSiteRef() : siteRef);
        if (_rsFit.mode === resolved.mode || (isPilotisMode(_rsFit.mode) && isPilotisMode(resolved.mode))) {
          park = _pkFit; resolved = _rsFit;
        } else {
          /* 확장한 전용면적으로는 주차 방식이 성립하지 않음 → 최소 평형 전용면적 유지(확장 취소) */
          households.exclM2 = _exclBefore; households.supplyM2 = round2(_exclBefore / HOUSE_EXCL_RATIO);
          households.autoFitApplied = false;
          delete households.usedExclM2; delete households.floorExclTotalM2; delete households.leftExclM2;
        }
      }
    }
    var costMan = 0, detail = "";
    if (resolved.mode === "underground") {
      var u = Math.max(0, num(inputs.underParkingUnitMan, PARKING_UNIT_COST.underground));
      costMan = Math.round(park.count * u); detail = "지하주차장 " + park.count + "대 × " + comma(u) + "만원";
    } else if (resolved.mode === "mechanical") {
      var u2 = Math.max(0, num(inputs.mechParkingUnitMan, PARKING_UNIT_COST.mechanical));
      costMan = Math.round(park.count * u2); detail = "기계식 주차 " + park.count + "대 × " + comma(u2) + "만원";
    } else if (resolved.mode === "pilotis") detail = partialPilotis
      ? ("부분 필로티 주차 — 앞쪽 1층 상가 " + areaLabel("바닥", partialPilotis.frontShopAreaM2) + " + 뒤쪽 필로티 주차 " + partialPilotis.stallCount + "대 · 추가 시공비 없음(신축비 포함)")
      : "1층 필로티 주차 — 추가 시공비 없음(신축비 포함)";
    else if (resolved.mode === "hybrid") detail = "1층 필로티 " + (resolved.hybrid ? resolved.hybrid.pilotis : 0) + "대 + 옥외 자주식 " + (resolved.hybrid ? resolved.hybrid.outdoor : 0) + "대 — 추가 시공비 없음(신축비 포함)";
    else if (resolved.mode === "none") detail = resolved.reason;
    else detail = "옥외 자주식 — 추가 시공비 없음";
    var appBcrPct = round1(footprint / land * 100);
    var appFarPct = round1(gfa / land * 100);
    var _feasP = resolved.feas || (resolved.resolved && resolved.resolved.feas) || {};
    var _modeLabelOut = resolved.modeLabel || parkingModeLabel(resolved.mode);
    return {
      parking: park, resolved: resolved, mode: resolved.mode, modeLabel: _modeLabelOut, requested: "auto",
      hybrid: resolved.hybrid || null,
      floors: floors, gfaM2: gfa, footprintM2: footprint, floorHeightM: fh, firstFloorH: firstH, heightM: heightM,
      floorUses: uses, floorHeights: uses ? perFloorH : hseq,
      floorAreaM2: round1(plateEnv.floorAreaRaw),
      envelope: {
        floors: areaSeq, applySetback: applySetback,
        legalBcrPct: legalBcr, legalFarPct: legalFar,
        maxFootprintM2: plateEnv.maxFootprintM2, maxGfaM2: plateEnv.maxGfaM2,
        appliedBcrPct: appBcrPct, appliedFarPct: appFarPct,
        bcrRatioPct: legalBcr > 0 ? round1(appBcrPct / legalBcr * 100) : null,
        farRatioPct: legalFar > 0 ? round1(appFarPct / legalFar * 100) : null,
        setbackLossM2: round1(Math.max(0, (Number(plateEnv.gfaRaw) || gfa) - gfaEff)),
        pilotisExcludedM2: pilotisExcludedM2, countedGfaM2: gfa, totalFloorAreaM2: round1(gfa + pilotisExcludedM2),
        limitReference: !!limInfo.reference, limitPending: !!limInfo.pending, limitNote: limInfo.note || "", limitSource: limInfo.source || "",
      },
      costMan: costMan, costDetail: detail,
      pilotisNote: isPilotisMode(resolved.mode)
        ? (partialPilotis
          ? ("부분 필로티: 앞쪽(" + (partialPilotis.mainRoad && partialPilotis.mainRoad.name || "대로변") + ") 1층 상가 " + areaLabel("바닥", partialPilotis.frontShopAreaM2) + " + 뒤쪽 이면도로(" + (partialPilotis.rearRoad && partialPilotis.rearRoad.name || "이면도로") + " " + round1(partialPilotis.rearRoad && partialPilotis.rearRoad.widthM || 0) + "m) 진입 필로티 주차 " + partialPilotis.stallCount + "대(깊이 " + partialPilotis.depthM + "m · 벽면 직각 배치) · 필로티 주차장은 「건축법 시행령」 제119조에 따라 바닥면적·용적률에서 제외")
          : ("1층 필로티 주차: 거주·영업 층은 2층부터 시작하며, 필로티 주차장은 「건축법 시행령」 제119조에 따라 바닥면적·용적률에서 제외"
            + ((resolved.mode === "hybrid" && resolved.hybrid) ? (" · 옥외 마당 자주식 주차 " + resolved.hybrid.outdoor + "대 병행(필로티 " + resolved.hybrid.pilotis + "대 + 옥외 " + resolved.hybrid.outdoor + "대 = 법정 " + (park.count || 0) + "대 · 서로 겹치지 않는 면적)") : "")
            + ((_feasP.pilotis && _feasP.pilotis.mode === "rear_alley") ? " · 뒤쪽 이면도로 직접 진입형" : ""))) : "",
      /* [2026.12.31.11] .57 — 부분 필로티 계획(앞 상가 + 뒤 필로티 주차, 좌표 포함) — calcRebuild·3D 조감도·층별 컷어웨이 공용 */
      partialPilotis: partialPilotis || null,
      /* [2026.12.31.5] .51 — 9·10번: 층당 호실 자동 설계·법정 상한 + 5번: 기계식 타워 1층 매립 여부
         [2026.12.31.20] .66 — 기계식 타워 '건물 내 매립 + 1층 면적 차감'은 1층에 상가/근생(주택 외 용도)이 있는 유형
         (상가/상가주택·오피스텔 등)에만 적용한다. 다가구·다세대는 기계식이 잡혀도 매립·차감 없음(옥외 타워 배치도 하지 않음 — 안내만). */
      households: households,
      houseLegal: hInfo.active ? hInfo : null,
      legalFloorCap: hInfo.active ? (isPilotisMode(resolved.mode) ? (HOUSE_FLOOR_CAP + 1) : HOUSE_FLOOR_CAP) : 0,
      legalCapApplied: !!(inputs && inputs._legalClamp),
      /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(제한 없음이면 0) */
      zoneFloorCap: zCapP != null ? zCapP : 0,
      zoneCapApplied: !!(inputs && inputs._zoneFloorClamp),
      mechEmbedded: !hInfo.active && resolved.mode === "mechanical",
      mechExclM2: (!hInfo.active && resolved.mode === "mechanical") ? MECH_TOWER_EXCL_M2 : 0,
      /* [2027.01.01.7] .73 8번 — 소규모 대지 기계식 차단(요청 층수에서 불가·축소 여부) */
      mechSmallBlocked: !!(inputs && inputs._mechSmallClamp) || !!(resolved.mode === "none" && resolved.feas && resolved.feas.mechanical && resolved.feas.mechanical.blockedSmall),
      mechBlockedFromFloors: 0,
      mechShrinkFloors: 0,
      housePilotisCap: hInfo.active ? hhParkCap.cap : 0,
      houseOutdoorCap: hInfo.active ? hhParkCap.outCap : 0,
      houseParkCap: hInfo.active ? hhParkCap.hybridCap : 0,
      houseParkCapShort: !!(households && households.parkCapShort),
      houseAltOutdoor: null,
      daylightCohousing: daylightCohousingCheck(D, heightM, { useKey: base.useKey, footprintM2: footprint }),
    };
  }

  /* ── [2026.12.29.9] 32번 — 층별 임대료 배분: 직방 인근 층별 실호가(p.floorRent) 직접 연동 + 실무 가중치 폴백 ──
     · 상가 층: p.floorRent(직방 인근 상가 임대 호가) 행(1층·2층·3층이상)의 ㎡당 보증금·월세 실호가(sampleN>0) 비율을 그대로 사용
     · 표본 없는 상가 층 · 주택 · 오피스텔 층은 실무 가중치 폴백:
       상가 1층 1.00 / 2층 0.65 / 3층 0.50 / 4층+ 0.45 · 주택·오피스텔 1층 0.90 / 2~4층 1.00 / 5층+ 1.05
     · 필로티 · 주차장 층은 0(보증금·월세 0원) */
  var FLOOR_RENT_FALLBACK_TXT_SHOP = "상가 1층 1.0 / 2층 0.65 / 3층 0.5 / 4층+ 0.45";
  var FLOOR_RENT_FALLBACK_TXT_RES = "주택·오피스텔 1층 0.9 / 2~4층 1.0 / 5층+ 1.05";
  function floorRentGroupOf(fl) { return fl <= 0 ? "지하" : (fl === 1 ? "1층" : (fl === 2 ? "2층" : "3층이상")); }
  function floorRentFallbackWeight(use, fl) {
    var u = String(use || "");
    if (u === "상가") return fl <= 1 ? 1.00 : (fl === 2 ? 0.65 : (fl === 3 ? 0.50 : 0.45));
    if (u === "주택" || u === "오피스텔") return fl <= 1 ? 0.90 : (fl <= 4 ? 1.00 : 1.05);
    /* [2027.01.01.18] .84 2번 — 공장·창고 단독 모드: 층별 균등 배분(직방 상가 호가 미사용) */
    if (u === "공장" || u === "창고") return 1.00;
    return 0;
  }
  function floorRentPlan(D, uses, underUses) {
    uses = Array.isArray(uses) ? uses : [];
    underUses = Array.isArray(underUses) ? underUses : [];
    /* [2027.01.01.4] .70 — 리모델링 세부 용도(소매점·사무소 …)는 상가와 같은 임대 가중치를 쓴다(단일 매핑 floorUseCat) */
    uses = uses.map(function (x) { return floorUseCat(x); });
    underUses = underUses.map(function (x) { return floorUseCat(x); });
    var nG = uses.length;
    var n = nG + underUses.length;
    var fr = (D && D.floorRent && D.floorRent.available) ? D.floorRent : null;
    var byG = {};
    if (fr && Array.isArray(fr.rows)) fr.rows.forEach(function (r) { if (r && r.floor) byG[String(r.floor)] = r; });
    /* 폴백 가중치 = 실무 층별 가중치 × 기존 용도별 rentW(상가 1.0 · 주택 0.78 · 오피스텔 0.95 · 필로티 0) — 순수 한 용도 건물에서는 공통배율이 상쇄된다
       [2027.01.01.14] .80 4번 — 지하1층도 지상과 같은 목록에 넣어 직방 `지하` 실호가(표본>0)를 같은 공통배율로 반영하고,
       표본이 없을 때만 지하 상가 계수(0.35) 폴백을 쓴다(이전: 지하만 0.35 하드코딩으로 리모델링 후 월세가 하락). */
    var fb = [], famShop = false, famRes = false, famInd = false;
    for (var i = 0; i < nG; i++) {
      var u = uses[i], sp = FLOOR_USE_SPECS[u] || FLOOR_USE_SPECS["주택"];
      var fw = floorRentFallbackWeight(u, i + 1) * (sp.rentW || 0);
      fb.push(fw);
      if (fw > 0) { if (u === "상가") famShop = true; else if (u === "공장" || u === "창고") famInd = true; else famRes = true; }
    }
    for (var ui = 0; ui < underUses.length; ui++) {
      var spU = FLOOR_USE_SPECS[underUses[ui]] || FLOOR_USE_SPECS["상가"];
      var fwU = B1_SHOP_RENT_COEF * (spU.rentW || 0);
      fb.push(fwU);
      if (fwU > 0) { if (underUses[ui] === "상가") famShop = true; else famRes = true; }
    }
    /* [2027.01.01.18] .84 2번 — 공장·창고 단독 모드 근거(직방 상가 호가 미적용 · IndustrialMode 매각가 기준 균등 배분) */
    var famTxt = famInd ? "공장·창고 — 실거래/표준 단가 매각가 기준 층별 균등 배분 (직방 상가 호가 미적용)"
      : ((famShop && famRes) ? (FLOOR_RENT_FALLBACK_TXT_SHOP + " · " + FLOOR_RENT_FALLBACK_TXT_RES)
      : (famShop ? FLOOR_RENT_FALLBACK_TXT_SHOP : FLOOR_RENT_FALLBACK_TXT_RES));
    if (underUses.length) famTxt += " · 지하 " + B1_SHOP_RENT_COEF;
    function build(rateKey) {
      var raw = [], scales = [], groups = [], usedSample = false, usedFb = false;
      for (var j = 0; j < n; j++) {
        var isUnder = j >= nG;
        var uu = isUnder ? underUses[j - nG] : uses[j];
        var g = isUnder ? "지하" : floorRentGroupOf(j + 1);
        var row = byG[g];
        var fbW = fb[j];
        var okSample = uu === "상가" && !!row && Number(row.sampleN || 0) > 0 && Number(row[rateKey] || 0) > 0 && fbW > 0;
        if (okSample) {
          var v = Number(row[rateKey]);
          raw.push({ actual: v, fb: fbW });
          scales.push(v / fbW);
          if (groups.indexOf(g) < 0) groups.push(g);
          usedSample = true;
        } else {
          raw.push({ actual: 0, fb: fbW });
          if (fbW > 0) usedFb = true;
        }
      }
      /* 실호가와 폴백을 섞어 쓸 때는 한 공통배율 S 로 맞춘다 — 실호가 층끼리의 비율은 그대로 보존 */
      var S = 0;
      if (scales.length) { for (var s = 0; s < scales.length; s++) S += scales[s]; S = S / scales.length; }
      var out = [];
      for (var k = 0; k < raw.length; k++) out.push(raw[k].actual > 0 ? (S > 0 ? raw[k].actual / S : raw[k].actual) : raw[k].fb);
      return { w: out, groups: groups, usedSample: usedSample, usedFb: usedFb };
    }
    var bd = build("depositPerM2"), br = build("rentPerM2");
    var groups = br.groups.length ? br.groups : bd.groups;
    var anySample = br.usedSample || bd.usedSample;
    var anyFb = br.usedFb || bd.usedFb;
    var parts = [];
    if (anySample) parts.push("직방 인근 층별 실호가 기준 (" + groups.join("·") + ")");
    if (anyFb) parts.push((anySample ? "표본 없는 층 " : "") + "층별 실무 가중치 적용 (" + famTxt + ")");
    return { dep: bd.w, rent: br.w, groups: groups, depGroups: bd.groups, rentGroups: br.groups,
      mode: anySample ? (anyFb ? "mixed" : "actual") : "fallback", useActual: anySample, useFallback: anyFb, basis: parts.join(" · ") };
  }
  /* [2026.12.29.9] 32번 — 가중치 배분: 양수 가중치 층에만 배분(필로티·주차장 0원) ·
     단수 조정은 최대잔여 방식(내림 + 남은 금액을 소수 잔여가 큰 층부터 1만원씩) →
     합계 = 상단 KPI 정확히 일치하고, 마지막 층에 몰아줄 때 꼭대기 층만 1~2만원 커 보이는 왜곡이 생기지 않는다 */
  function allocateFloorWeights(rows, wts, total, field) {
    total = Math.max(0, Math.round(Number(total) || 0));
    var live = [];
    for (var i = 0; i < (wts || []).length; i++) if (wts[i] && wts[i].w > 0) live.push(wts[i]);
    if (!live.length) {
      for (var k = 0; k < rows.length; k++) if (!rows[k].isUnderground) live.push({ idx: k, w: 1 });
    }
    var sumW = 0;
    for (var a = 0; a < live.length; a++) sumW += live[a].w;
    if (!(sumW > 0)) { rows.forEach(function (rw) { rw[field] = 0; }); return 0; }
    var items = [], placed = 0;
    for (var li = 0; li < live.length; li++) {
      var q = total * live[li].w / sumW;
      var fl = Math.floor(q);
      items.push({ idx: live[li].idx, v: fl, rem: q - fl, ord: li });
      placed += fl;
    }
    var left = total - placed;
    if (left > 0) {
      items.slice().sort(function (x, y) { return (y.rem - x.rem) || (x.ord - y.ord); })
        .slice(0, left).forEach(function (x) { x.v += 1; });
    }
    for (var j = 0; j < items.length; j++) rows[items[j].idx][field] = items[j].v;
    return live.length;
  }

  /* ── [2026.12.29.5] 9·11번 — 층별 정보 표 + 3D 층별 컷어웨이 평면도용 층별 프로그램 ── */
  function floorProgram(D, base, inputs, r) {
    inputs = inputs || {};
    base = base || {};
    r = r || {};
    var floors = Math.max(1, Math.round(Number(r.floors) || num(inputs.floors, base.floors) || 1));
    var pp = r.parking || parkingPlan(D, base, inputs);
    var uses = (pp.floorUses && pp.floorUses.length === floors) ? pp.floorUses.slice() : normalizedFloorUses(D, base, inputs, floors, inputs._ctxBuildings);
    var heights = (pp.floorHeights && pp.floorHeights.length === floors)
      ? pp.floorHeights.slice()
      : uses.map(function (u, i) { return i === 0 ? pp.firstFloorH : pp.floorHeightM; });
    /* [2026.12.30.5] .40 — [주차 배치 → 1층 필로티] 선택 시에만 1층을 필로티 주차장으로 자동 연동(상가/상가주택 포함)
       [2026.12.31.11] .57 — 부분 필로티면 1층을 필로티로 덮지 않고 앞쪽 상가(면적은 아래에서 앞 상가 몫만)로 표시 */
    var partialP = (pp.partialPilotis && pp.partialPilotis.applies) ? pp.partialPilotis : null;
    if (pp.mode && isPilotisMode(pp.mode) && !partialP) {
      uses[0] = "필로티";
      if (heights.length) heights[0] = FLOOR_USE_SPECS["필로티"].firstH;
    }
    var applySetback = !!(inputs.setbackOn !== false && zoneAppliesSetback(D.zone));
    /* [2026.12.30.9] .44 — 2번: 층당 바닥면적·일조 후퇴는 parkingPlan 의 최대 용적률 고정 계산(rebuildPlate·setbackPlateAreas)과
       같은 값을 그대로 쓴다 — 단면도 합계 연면적·건폐율·용적률·달성 비율이 KPI·상단 요약과 일치 */
    var envSeq = (pp.envelope && pp.envelope.floors && pp.envelope.floors.length === floors) ? pp.envelope.floors : null;
    var gfa = Number(r.gfaM2) || pp.gfaM2 || 0;
    var floorArea = Number(pp.floorAreaM2) || (floors > 0 ? gfa / floors : 0);
    var rows = [], weights = [], z = 0;
    if (pp.mode === "underground") {
      var cnt = pp.parking ? pp.parking.count : 0;
      rows.push({
        index: -1, label: "지하1층", use: "주차장", useLocked: true, floorHeightM: 3.4, areaM2: round1(cnt * 30),
        exclM2: 0, setbackM: 0, z0: 0, z1: 3.4, isUnderground: true, rentMan: 0, depositMan: 0, saleMan: 0, annualMan: 0,
      });
    }
    for (var i = 0; i < floors; i++) {
      var u = uses[i];
      var sp = FLOOR_USE_SPECS[u] || FLOOR_USE_SPECS["주택"];
      var h = heights[i] || sp.typicalH;
      var z0 = z; z += h;
      var envF = envSeq ? envSeq[i] : null;
      var area = envF ? round1(envF.areaRaw != null ? envF.areaRaw : envF.areaM2) : round1(floorArea);
      var exclFromGfa = envF ? round1(Number(envF.excludedRaw) || 0) : 0;
      var excl = round1(area * sp.excl);
      var setback = envF ? (Number(envF.setbackM) || 0) : 0;
      if (!envF && applySetback) {
        var req = setbackRequired(z, D.zone, D).required_m;
        setback = Math.max(0, round2(req - 1.5));
      }
      /* [2026.12.31.5] .51 — 5번: 기계식 주차타워가 건물 내 매립되면 1층 상가 바닥·전용면적(과 가중치=보증금·월세)에서 입출고구 면적을 차감 */
      var fullArea0 = envF ? round1(envF.fullAreaM2) : area;
      var mechCut = (i === 0 && Number(r.mechExclM2) > 0 && u !== "필로티" && u !== "주차장") ? Number(r.mechExclM2) : 0;
      if (mechCut > 0) {
        area = round1(Math.max(0, area - mechCut));
        excl = round1(area * sp.excl);
      }
      /* [2026.12.31.11] .57 — 부분 필로티: 1층 바닥면적 중 앞쪽 상가 몫만 상가 면적으로 반영(전용률 곱하기 전) */
      var partialHere = (i === 0 && partialP) ? partialP : null;
      if (partialHere) {
        area = round1(Number(partialHere.frontShopAreaM2) || 0);
        excl = round1(area * sp.excl);
      }
      rows.push({
        index: i, label: (i + 1) + "층", use: u, useLocked: !isShophouseCase(base.name), floorHeightM: h,
        areaM2: area, fullAreaM2: fullArea0, exclM2: excl, setbackM: setback, z0: round2(z0), z1: round2(z), isUnderground: false,
        mechExclM2: mechCut, excludedM2: exclFromGfa, gfaAreaM2: round1(Math.max(0, area - exclFromGfa)),
        isPartialPilotis: !!partialHere,
        partialShopAreaM2: partialHere ? round1(Number(partialHere.frontShopAreaM2) || 0) : 0,
        partialRearAreaM2: partialHere ? round1(Number(partialHere.rearPilotisAreaM2) || 0) : 0,
        partialStallCount: partialHere ? Number(partialHere.stallCount) || 0 : 0,
        partialRequired: partialHere ? Number(partialHere.required) || 0 : 0,
        partialDepthM: partialHere ? Number(partialHere.depthM) || 0 : 0,
        rentMan: 0, depositMan: 0, saleMan: 0, annualMan: 0,
      });
      weights.push({ idx: rows.length - 1, area: area });
    }
    /* [2026.12.29.9] 32번 — 층별 보증금·월세 가중치: 직방 인근 층별 실호가(floorRent) 우선 → 실무 가중치 폴백 */
    var frPlan = floorRentPlan(D, uses);
    var wRent = [], wDep = [];
    for (var wi = 0; wi < weights.length; wi++) {
      wRent.push({ idx: weights[wi].idx, w: (frPlan.rent[wi] || 0) * weights[wi].area });
      wDep.push({ idx: weights[wi].idx, w: (frPlan.dep[wi] || 0) * weights[wi].area });
    }
    var monthlyTotal = Math.max(0, Number(r.monthlyRentMan) || 0);
    var depositTotal = Math.max(0, Number(r.depositMan) || 0);
    var saleTotal = Math.max(0, Number(r.saleValueMan) || 0);
    /* [2026.12.30.7] .42 — 10번: 지하1층 상가·근생 행(지면선 아래) — 임대료는 상가 지하 계수 0.35로 별도 배정,
       나머지 위층 배분은 (전체 − 지하1층) 금액 기준으로 맞춰 합계가 상단 KPI와 일치한다 */
    var hasB1Shop = !!r.basementShop && Number(r.basementAreaM2) > 0;
    var b1Rent = hasB1Shop ? Math.max(0, Number(r.basementRentMan) || 0) : 0;
    var b1Dep = hasB1Shop ? Math.max(0, Number(r.basementDepositMan) || 0) : 0;
    allocateFloorWeights(rows, wRent, Math.max(0, monthlyTotal - b1Rent), "rentMan");
    allocateFloorWeights(rows, wDep, Math.max(0, depositTotal - b1Dep), "depositMan");
    /* [2027.01.01.8] .74 17번 — 다세대 분양형은 층 면적이 아니라 `세대 수` 기준으로 층별 분양가를 배분
       (주차 한도로 세대 수가 줄어도 층마다 세대 수 × 세대당 분양가가 그대로 맞아 1세대 오해·면적 착시가 없다) */
    var hhSaleP = (r && r.households && r.households.active && r.households.isDadase && Number(r.households.perFloor) > 0) ? r.households : null;
    var saleAllocN = 0;
    if (hhSaleP) {
      var wSaleH = rows.map(function (rw2, k2) {
        var okRow = !rw2.isUnderground && rw2.use !== "필로티" && rw2.use !== "주차장" && floorUseCat(rw2.use) === "주택";
        return { idx: k2, w: okRow ? Number(hhSaleP.perFloor) : 0 };
      });
      saleAllocN = allocateFloorWeights(rows, wSaleH, saleTotal, "saleMan");
    }
    if (!saleAllocN) allocateFloorWeights(rows, wRent, saleTotal, "saleMan");
    rows.forEach(function (rw) { rw.annualMan = (rw.rentMan || 0) * 12; });
    if (hasB1Shop) {
      rows.push({
        index: -2, label: "지하1층", use: "상가", useLocked: false, isBasementShop: true, floorHeightM: B1_HEIGHT_M,
        areaM2: round1(Number(r.basementAreaM2) || 0), exclM2: round1((Number(r.basementAreaM2) || 0) * (FLOOR_USE_SPECS["상가"].excl || 0.85)),
        setbackM: 0, z0: -B1_HEIGHT_M, z1: 0, isUnderground: true, basement: true, added: false,
        rentMan: b1Rent, depositMan: b1Dep, saleMan: 0, annualMan: b1Rent * 12,
      });
    }
    var totArea = 0, totExcl = 0;
    rows.forEach(function (rw) { totArea += rw.areaM2 || 0; totExcl += rw.exclM2 || 0; });
    var useInfo = isShophouseCase(base.name)
      ? shophouseFloorUses(D, floors, inputs._ctxBuildings)
      : { basis: "", source: "case" };
    return {
      floors: floors, uses: uses, heights: heights, rows: rows, gfaM2: round1(gfa), floorAreaM2: round1(floorArea),
      pilotisExcludedM2: round1(Number(pp.envelope && pp.envelope.pilotisExcludedM2) || 0),
      totalFloorAreaM2: round1(gfa + (Number(pp.envelope && pp.envelope.pilotisExcludedM2) || 0)),
      /* [2026.12.30.4] .39 — 층별 표 용도별 열 구성(다가구=분양가 제외 · 다세대=보증금/월세 제외)용
         [2026.12.30.5] .40 — collective: 구분상가·다세대 등 집합건물 여부(상가/상가주택 분양가 표시 기준) */
      useKey: base.useKey || "", caseName: base.name || "", collective: !!(D && D.collective),
      floorFacilities: sanitizeFacilities(D, inputs && inputs.floorFacilities) || [],
      basementShop: hasB1Shop, basementAreaM2: round1(Number(r.basementAreaM2) || 0), basementHeightM: B1_HEIGHT_M,
      /* [2026.12.29.7] 합계 연면적 = gfa(추정시세·KPI 와 동일) — 층별 반올림 합과의 0.1~0.4㎡ 어긋남 제거 */
      totalAreaM2: round1(gfa), totalExclM2: round1(totExcl), totalHeightM: round1(z),
      monthlyTotalMan: monthlyTotal, depositTotalMan: depositTotal, saleTotalMan: saleTotal, annualTotalMan: monthlyTotal * 12,
      useBasis: useInfo.basis || "", useSource: useInfo.source || "", isShophouse: isShophouseCase(base.name),
      parkingMode: pp.mode, parkingModeLabel: pp.modeLabel, applySetback: applySetback,
      /* [2026.12.29.9] 32번 — 층별 보증금·월세 배분 근거(직방 실호가 / 실무 가중치) */
      rentBasis: frPlan.basis || "", rentMode: frPlan.mode || "", rentGroups: frPlan.groups || [],
    };
  }

  /* ── [2026.12.29.5] 14번 — 부동산 유형(propKind)별 가능한 분석 목적 ── */
  /* ── [2026.12.30.2] 37번 — 사업성 분석 대상 유형 판별(A 토지 · B 통건물 · C 호실형 · D 도로·학교·기타) ──
     map.js feasibilityTypeOf / app.py _feasibility_type 과 같은 기준. A·B 에만 사업성 분석을 연다. */
  function feasibilityTypeOf(D) {
    D = D || {};
    var jk = String(D.jimok || "").trim();
    if (jk === "도로" || jk === "도" || jk.indexOf("도로") === 0) return "D";
    var pk = String(D.propKind || "").trim();
    if (!pk || pk === "기타") return "D";
    if (pk === "토지") return "A";
    if (/아파트|오피스텔|연립|다세대/.test(pk)) return "C";
    if (/단독|다가구|상가|상업|업무|근린|근생|공장|창고/.test(pk)) {
      var b = D.bld || {};
      if (D.collective) return "C";
      if (/집합/.test(String(b.regstrKind || ""))) return "C";
      if (/공동주택|아파트|오피스텔/.test(String(b.mainPurps || ""))) return "C";
      return "B";
    }
    return "D";
  }
  /* 유형 × 대상자별 가능한 목적 전체(자동 전체 체크용) */
  function purposesForTypeTarget(type, target) {
    var t = (target === "owner") ? "owner" : "buyer";
    if (type === "A") return t === "owner" ? ["rebuild", "sell"] : ["rebuild"];
    if (type === "B") return t === "owner" ? ["rebuild", "remodel", "sell"] : ["rebuild", "remodel"];
    return [];
  }
  /* 유형별로 보여 주는 목적 타입(대상자와 무관한 합집합) */
  function purposesForType(type) {
    if (type === "A") return ["rebuild", "sell"];
    if (type === "B") return ["rebuild", "remodel", "sell"];
    return [];
  }
  function kindGroup(D) {
    var t = feasibilityTypeOf(D || {});
    if (t === "A") return "land";
    if (t === "B") return "house";
    return "multi";
  }
  function allowedPurposes(D) {
    var t = feasibilityTypeOf(D || {});
    return { purposes: purposesForType(t), compare: false, group: t === "A" ? "land" : (t === "B" ? "building" : "none"), land: t === "A", type: t };
  }
  function targetAllowedPurposes(D, target) {
    var t = feasibilityTypeOf(D || {});
    var tg = normTarget(target);
    return { purposes: purposesForTypeTarget(t, tg), compare: false, group: t === "A" ? "land" : (t === "B" ? "building" : "none"), land: t === "A", target: tg, type: t };
  }

  /* ── [2026.12.30.2] 37번 — 규칙 기반 임팩트 결론(헤드라인 1줄 + 근거 2~3줄). AI 호출 없음.
     실제 계산 수치 조건에 따라 물건·대상자·호가·선택 목적마다 문구가 달라진다. ── */
  /* [2026.12.30.5] .40 — 받침 유무에 맞는 조사 자동 선택('10억원은' · '1억 5,000만원은' · '3,000만원이'처럼 기계식 병기 조사 대신) */
  function hasBatchim(word) {
    var s = String(word == null ? "" : word).replace(/\s+/g, "");
    if (!s) return false;
    var ch = s.slice(-1), code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) return ((code - 0xAC00) % 28) !== 0;
    if (/[0-9]/.test(ch)) return "013678".indexOf(ch) >= 0;
    if (/[A-Za-z]/.test(ch)) return /[lmnr]/i.test(ch);
    return false;
  }
  function josa(word, pair) {
    var w = String(word == null ? "" : word);
    var b = hasBatchim(w);
    var p = String(pair || "은는");
    if (p === "은는") return w + (b ? "은" : "는");
    if (p === "이가") return w + (b ? "이" : "가");
    if (p === "을를") return w + (b ? "을" : "를");
    if (p === "과와") return w + (b ? "과" : "와");
    if (p === "으로로") return w + (b && !/ㄹ$/.test(w) ? "으로" : "로");
    return w;
  }
  function buildImpact(o) {
    o = o || {};
    var D = o.D || {};
    var list = (o.list || []).slice();
    var res = o.results || {};
    var ask = Math.max(0, Number(o.askMan || 0) || 0);
    var est = Math.max(0, Number(D.estTotalMan || 0) || 0);
    var rb = (list.indexOf("rebuild") >= 0 && res.rebuild) ? res.rebuild : null;
    /* [2027.01.01.3] .69 — 주인(!includeLand): profitMan→'회수 현금' · compareDiffMan→'실제 순이익'(단일 헬퍼) */
    var rbPL = rb ? rebuildProfitLabels(rb, rebuildSaleLabelMode(rb)) : null;
    var rm = (list.indexOf("remodel") >= 0 && res.remodel) ? res.remodel : null;
    var sl = (list.indexOf("sell") >= 0 && res.sell) ? res.sell : null;
    var W = function (v) { return fmtMan(v) + "원"; };
    var lines = [];
    var headline = "", tone = "neutral";
    var be = function (r) { return (r && r.profitMan != null && r.includeLand) ? (r.landEstMan + r.profitMan) : null; };

    if (ask > 0 && est > 0) {
      var diff = ask - est;
      var pct = Math.round(Math.abs(diff) / est * 1000) / 10;
      lines.push("주인 호가 " + josa(W(ask), "은는") + " 비비맵 추정시세 " + W(est) + " 대비 " + (diff >= 0 ? "+" : "−") + W(Math.abs(diff)) + "(" + (diff >= 0 ? "+" : "−") + pct + "%) 수준입니다.");
    }
    if (rb) {
      /* [2027.01.01.3] .69 — 주인은 개발이익 대신 회수 현금 + 실제 순이익(땅값 차감), 매수인은 기존 개발이익 그대로 */
      /* [2027.01.01.4] .70 — 주인: 매각/분양 시 실제 순이익(땅값 차감) · 마진 · ROE · 회수 현금(단일 헬퍼) */
      var rbProfitClause = rbPL.owner
        ? (rbPL.profitKpi + " " + (rbPL.realNetProfitMan != null ? W(rbPL.realNetProfitMan) : "-") + (rbPL.marginPct != null ? " (마진 " + rbPL.marginPct + "% · ROE " + (rbPL.roePct != null ? rbPL.roePct + "%" : "-") + ")" : "") + " · 회수 현금 " + (rb.profitMan != null ? W(rb.profitMan) : "-") + "(땅값 차감 전)")
        : ("개발이익 " + (rb.profitMan != null ? W(rb.profitMan) : "-") + (rb.roePct != null ? " (ROE " + rb.roePct + "%)" : ""));
      lines.push("철거·신축: 총사업비 " + W(rb.totalProjectCostMan) + (rbPL.owner ? "(토지 제외)" : "") + " · 예상 매각가 " + (rb.saleValueMan > 0 ? W(rb.saleValueMan) : "표본 부족") + " · " + rbProfitClause + (rb.landAskApplied ? " · 토지가에 주인 호가 " + W(ask) + " 반영" : ""));
      var beRb = be(rb);
      if (beRb != null) {
        /* [2026.12.30.5] .40 — 손익분기 매입가 ≤ 0원이면 마이너스 금액을 그대로 쓰지 않고 쉬운 한국어로 */
        if (beRb <= 0) lines.push("손익분기 매입가(토지 기준): 땅값이 0원이어도 건축비·금융비만으로 적자(약 " + W(Math.abs(beRb)) + ") — 매각가·규모 가정 점검 필요");
        else lines.push("손익분기 매입가(토지 기준) " + W(beRb) + (ask > 0 ? (ask > beRb ? " — 호가가 " + W(ask - beRb) + " 초과합니다" : " — 호가가 손익분기 이하입니다") : ""));
      }
    }
    if (rm) {
      lines.push("리모델링·용도변경: 총 투자비 " + W(rm.totalInvestMan) + " · 가치 변화 " + rm.valueGainTxt + " · 순이익 " + W(rm.netGainMan) + (rm.simpleRoiPct != null ? " (투자 대비 " + rm.simpleRoiPct + "%)" : "") + (rm.addFloors > 0 ? " · 수직증축 " + rm.addFloors + "개층" : ""));
    }
    if (sl) {
      lines.push("매도 정산: 매도가 " + W(sl.salePriceMan) + " · 취득가액 " + W(sl.acqPriceMan) + "(" + sl.acqLabel + (sl.acqNote ? ", " + sl.acqNote : "") + ") · 양도세 " + W(sl.transferTaxMan) + " · 실수령 " + W(sl.netCashMan) + (sl.takeHomePct != null ? " (매도가의 " + sl.takeHomePct + "%)" : "") + (sl.askApplied ? " · 주인 호가 반영" : ""));
    }

    var n = (rb ? 1 : 0) + (rm ? 1 : 0) + (sl ? 1 : 0);
    if (n >= 2) {
      var opts = [];
      if (rb && rb.profitMan != null) opts.push({ k: "rebuild", nm: rbPL.owner ? rbPL.conclusionNameReal : rbPL.conclusionName, v: rbPL.owner ? rbPL.realNetProfitMan : rb.profitMan });
      if (rm) opts.push({ k: "remodel", nm: "리모델링 순이익", v: rm.netGainMan });
      if (sl) opts.push({ k: "sell", nm: "현 상태 매도 실수령", v: sl.netCashMan });
      opts.sort(function (a, b) { return (b.v || -1e18) - (a.v || -1e18); });
      var top = opts[0], second = opts[1];
      if (top) {
        tone = top.k === "sell" ? "neutral" : (top.v >= 0 ? "good" : "bad");
        var vsSecond = second ? (" · " + second.nm + " " + W(second.v) + "보다 " + W(Math.abs(top.v - second.v)) + " " + (top.v >= second.v ? "유리" : "불리")) : "";
        if (top.k === "sell") headline = "지금 매도 실수령 " + josa(W(top.v), "이가") + " 가장 큽니다 — 공사 리스크를 지기보다 현 상태 매도가 실익" + vsSecond;
        else if (top.k === "rebuild") headline = top.nm + " " + josa(W(top.v), "이가") + " 가장 큽니다" + vsSecond;
        else headline = "리모델링 순이익 " + josa(W(top.v), "이가") + " 가장 큽니다" + vsSecond;
        if (top.v < 0 && opts[opts.length - 1].v < 0) {
          tone = "bad";
          headline = "어떤 목적도 수익이 나지 않습니다 — 매입·공사비 재협의가 필요 (최선 " + top.nm + " " + W(top.v) + ")";
        }
      }
    } else if (rb) {
      if (rb.profitMan == null) {
        tone = "neutral";
        headline = (rbPL.owner ? "예상 매각가 표본이 부족해 회수 현금을 산출하지 못했습니다" : "예상 매각가 표본이 부족해 개발이익을 산출하지 못했습니다") + " — 매각가를 직접 입력해 주세요";
      } else if (rbPL.owner) {
        /* [2027.01.01.3] .69 — 주인(기존 소유): 회수 현금이 아니라 '매도 정산 대비 실제 순이익'으로 결론 (3.7억 착시 제거) */
        var _od = rbPL.diffMan;
        if (_od == null) {
          tone = "neutral";
          headline = "직접 신축 후 회수 현금 " + W(rb.profitMan) + " — 매도 정산과 비교할 추정시세가 없어 실제 순이익은 계산하지 못했습니다";
        } else if (_od < 0) {
          tone = "bad";
          headline = rbPL.profitKpi + " " + W(_od) + "(땅값 차감) — 지금 매도 정산(" + W(rb.sellNowMan) + ")보다 " + W(Math.abs(_od)) + " 적습니다 · 회수 현금 " + W(rb.profitMan);
        } else {
          tone = "good";
          headline = rbPL.profitKpi + " +" + W(_od) + "(땅값 차감) — 지금 매도 정산(" + W(rb.sellNowMan) + ")보다 " + W(_od) + " 유리합니다 · 회수 현금 " + W(rb.profitMan);
        }
      } else if (rb.profitMan < 0) {
        tone = "bad";
        var beP = be(rb);
        if (ask > 0 && rb.includeLand && beP != null && beP > 0) headline = "호가 " + W(ask) + " 그대로는 " + W(Math.abs(rb.profitMan)) + " 적자 — " + W(beP) + " 이하 협의가 핵심입니다";
        else if (ask > 0 && rb.includeLand) headline = "호가 " + W(ask) + " 그대로는 " + W(Math.abs(rb.profitMan)) + " 적자 — 매각가·사업비 구조상 손익분기 매입가가 없습니다";
        else if (rb.includeLand) headline = "추정 매입가 " + W(rb.landEstMan) + " 기준 " + W(Math.abs(rb.profitMan)) + " 적자 — 매입가 협의 없이는 수익이 어렵습니다";
        else headline = "철거·신축 개발이익 " + W(Math.abs(rb.profitMan)) + " 적자 — 사업비·매각가 재검토가 필요합니다";
      } else {
        tone = "good";
        if (ask > 0 && rb.includeLand) headline = "호가 " + W(ask) + "에서도 개발이익 " + W(rb.profitMan) + (rb.roePct != null ? " (ROE " + rb.roePct + "%)" : "") + " — 수익권입니다";
        else if (rb.includeLand) headline = "추정 매입가 기준 개발이익 " + W(rb.profitMan) + (rb.roePct != null ? " (ROE " + rb.roePct + "%)" : "") + " — 신축 개발이 수익권입니다";
        else headline = "직접 철거·신축 개발이익 " + W(rb.profitMan) + (rb.roePct != null ? " (ROE " + rb.roePct + "%)" : "") + " — 추진 가치가 있습니다";
      }
    } else if (rm) {
      if (rm.netGainMan >= 0) {
        tone = "good";
        headline = "리모델링 순이익 " + W(rm.netGainMan) + (rm.simpleRoiPct != null ? " (투자 대비 " + rm.simpleRoiPct + "%)" : "") + " — 투자 가치가 있습니다";
      } else {
        tone = "bad";
        headline = "리모델링 순이익 " + W(Math.abs(rm.netGainMan)) + " 적자 — 투자비 회수가 어렵습니다";
      }
    } else if (sl) {
      tone = "neutral";
      headline = (ask > 0 ? "주인 호가 " + W(ask) + " 기준 " : "추정시세 " + W(sl.salePriceMan) + " 기준 ") + "매도 실수령 " + W(sl.netCashMan) + (sl.takeHomePct != null ? " (매도가의 " + sl.takeHomePct + "%)" : "") + " — 양도세·중개보수 차감";
    }
    return { headline: headline, lines: lines.slice(0, 4), tone: tone };
  }

  /* [2026.12.31.10] .56 — 대상자(주인↔매수인) 전환 시 기본 대출 정책 재세팅(공통 LoanDefaults).
     사용자가 직접 고친 필드(_touched)는 그대로 둔다. 대안별로 기억해 둔 입력(caseInputs)도 함께 갱신 */
  function applyTargetLoanDefaults(inputsMap, caseInputs, target, D) {
    var LD = loanDefaults();
    var base = (D && D.baseRate) || 0;
    inputsMap = inputsMap || {};
    if (inputsMap.rebuild) LD.applyRebuild(inputsMap.rebuild, target, base);
    if (inputsMap.remodel) LD.applyRemodel(inputsMap.remodel, target, base);
    if (caseInputs && typeof caseInputs === "object") {
      Object.keys(caseInputs).forEach(function (k) {
        var ci = caseInputs[k];
        if (ci && ci !== inputsMap.rebuild) LD.applyRebuild(ci, target, base);
      });
    }
    return inputsMap;
  }

  var DeckCalc = {
    PY: PY, FLOOR_H: FLOOR_H, PARAPET_H: PARAPET_H, FLOOR_PROFILES: FLOOR_PROFILES,
    floorProfileFor: floorProfileFor, firstFloorHFor: firstFloorHFor, buildingHeight: buildingHeight,
    estimateSellExpense: estimateSellExpense,
    PARKING_MODES: PARKING_MODES, PARKING_UNIT_COST: PARKING_UNIT_COST, PARKING_STALL_W: PARKING_STALL_W, PARKING_STALL_D: PARKING_STALL_D, PARKING_STALL_AREA: PARKING_STALL_AREA,
    parkingModeLabel: parkingModeLabel, parkingRuleFor: parkingRuleFor, estimateParking: estimateParking,
    /* [2027.01.01.7] .73 8번 — 기계식 최소 면적 기준(테스트·공용) */
    MECH_MIN_FLOOR_AREA_M2: MECH_MIN_FLOOR_AREA_M2, MECH_MIN_LAND_M2: MECH_MIN_LAND_M2, mechParkingFeasible: mechParkingFeasible, MECH_SMALL_BLOCK_WARN: MECH_SMALL_BLOCK_WARN,
    setParkingOrdinanceData: setParkingOrdinanceData, OFFICETEL_TYPICAL_EXCL_M2: OFFICETEL_TYPICAL_EXCL_M2,
    estimateParkingMixed: estimateParkingMixed, parkingFeasibility: parkingFeasibility, siteDims: siteDims,
    outdoorStallCapacity: outdoorStallCapacity, basementShopAllowed: basementShopAllowed, basementRentFor: basementRentFor,
    /* [2026.12.31.14] .60 10번 — 지하1층 표시 단일 조건(계산·3D 공용) */
    basementShopActive: basementShopActive, basementShopPolicy: basementShopPolicy, basementShopTypeOk: basementShopTypeOk, floorUseColor: floorUseColor,
    /* [2026.12.31.14] .60 1·3·7·9번 — 층별개요 프로그램·노후 연수·면적 포맷·라벨 헬퍼 */
    remodelProgram: remodelProgram, remodelUnderUseFor: remodelUnderUseFor, remodelAgeYears: remodelAgeYears,
    REMODEL_OLD_AGE_YEARS: REMODEL_OLD_AGE_YEARS, REMODEL_OLD_PRACTICAL_ADD: REMODEL_OLD_PRACTICAL_ADD,
    areaOne: areaOne, areaPair: areaPair, areaPairDot: areaPairDot, areaLabel: areaLabel, legalArea: legalArea,
    salePriceLabel: salePriceLabel, saleBasisLabel: saleBasisLabel, unitIsPyeong: unitIsPyeong,
    partialPilotisForPoly: partialPilotisForPoly, partialShopRentFor: partialShopRentFor,
    B1_SHOP_COST_FACTOR: B1_SHOP_COST_FACTOR, B1_SHOP_RENT_COEF: B1_SHOP_RENT_COEF, B1_STAIR_COST_MAN: B1_STAIR_COST_MAN, B1_HEIGHT_M: B1_HEIGHT_M,
    remodelUseAt: remodelUseAt, sanitizeFacilities: sanitizeFacilities,
    /* [2027.01.01.4] .70 — 리모델링 세부 용도·법정 분류·증축 주차(비고 제5호) 단일 출처 */
    remodelUseOptions: remodelUseOptions, floorUseCat: floorUseCat, isDetailFloorUse: isDetailFloorUse,
    remodelParkingEstimate: remodelParkingEstimate, remodelExtraParking: remodelExtraParking, FLOOR_USE_CLASSIFIER: FUC,
    resolveParkingMode: resolveParkingMode, parkingPlan: parkingPlan,
    estimateParkingHouseholds: estimateParkingHouseholds, houseLegalInfo: houseLegalInfo, houseTypeFor: houseTypeFor,
    HOUSE_TYPES: HOUSE_TYPES, HOUSE_FLOOR_CAP: HOUSE_FLOOR_CAP, HOUSE_AREA_LIMIT_M2: HOUSE_AREA_LIMIT_M2,
    HOUSE_EXCL_RATIO: HOUSE_EXCL_RATIO, HOUSE_DAHOUSE_MAX_HH: HOUSE_DAHOUSE_MAX_HH,
    /* [2027.01.01.9] .75 — 세대·전용면적·잔여 안내 공통 헬퍼(단위 테스트용 공개) */
    houseSupplyM2: houseSupplyM2, houseUnitAreaText: houseUnitAreaText, roomNumberText: roomNumberText, floorNoFromLabel: floorNoFromLabel, floorCutawayPlan: floorCutawayPlan,
    houseSumText: houseSumText, houseSumTitle: houseSumTitle,
    houseAreaSummary: houseAreaSummary, houseResidualNote: houseResidualNote, houseAreaLine: houseAreaLine,
    floorUsesSummaryText: floorUsesSummaryText, existingFloorUses: existingFloorUses,
    MECH_TOWER_SIZE: MECH_TOWER_SIZE, MECH_TOWER_EXCL_M2: MECH_TOWER_EXCL_M2, groupFacilityLayers: groupFacilityLayers,
    legalBcrOf: legalBcrOf, legalFarOf: legalFarOf, legalLimitInfo: legalLimitInfo, zoneLawLimitFor: zoneLawLimitFor, ZONE_LAW_LIMITS: ZONE_LAW_LIMITS,
    /* [2027.01.01.16] .82 1·2번 — 용도지역 법정 층수 상한(공통 모듈 ZoneFloorRules) · 15년 미만 연식 안내 단일 헬퍼 */
    zoneFloorRules: zoneFloorRules, zoneFloorInfo: zoneFloorInfo, zoneMaxFloors: zoneMaxFloors, zoneCapText: zoneCapText,
    buildingAgeInfo: buildingAgeInfo, freshBuildingUnder15: freshBuildingUnder15, purposeAgeBadge: purposeAgeBadge, defaultPurposesFor: defaultPurposesFor, FRESH_BUILDING_YEARS: FRESH_BUILDING_YEARS,
    rebuildPlate: rebuildPlate, rebuildPlatePilotis: rebuildPlatePilotis, setbackPlateAreas: setbackPlateAreas, sumPlateAreas: sumPlateAreas, sumGfaAreas: sumGfaAreas,
    buildingOrdinanceFor: buildingOrdinanceFor, buildingOrdinanceLabel: buildingOrdinanceLabel, loadBuildingOrdinances: loadBuildingOrdinances, noticeForUse: noticeForUse,
    ordinancesReady: function () { return !!(PARK_ORD && global.BibiShared && global.BibiShared.BuildingOrdinance && global.BibiShared.BuildingOrdinance.getData()); },
    daylightCohousingCheck: daylightCohousingCheck, sameSiteDaylight: sameSiteDaylight, jugeongyuAreaRate: jugeongyuAreaRate,
    housePilotisRecommendable: housePilotisRecommendable,
    recommendedFloors: recommendedFloors,
    /* [2027.01.01.13] .79 1번 — 신축 대안 입력·층수 변경·추천 층수 곡선 단일 출처(화면·비교표·테스트 공용) */
    rebuildCaseContext: rebuildCaseContext, buildRebuildCase: buildRebuildCase, rebuildCaseInput: rebuildCaseInput,
    applyRebuildFloorSideEffects: applyRebuildFloorSideEffects, rebuildFloorInput: rebuildFloorInput,
    rebuildScanMaxFloors: rebuildScanMaxFloors, scanOptimalFloors: scanOptimalFloors, optimalFloorCurve: optimalFloorCurve,
    /* [2027.01.01.13] .79 2번 — 종합 대안 비교 판정·표시 단일 헬퍼(화면·리포트·테스트 공용) */
    fmtManOverview: fmtManOverview, comprehensiveRowDecision: comprehensiveRowDecision, comprehensiveVerdictText: comprehensiveVerdictText,
    FLOOR_USE_SPECS: FLOOR_USE_SPECS, FLOOR_USE_CHOICES: FLOOR_USE_CHOICES,
    FLOOR_FACILITIES: FLOOR_FACILITIES, facilityDef: facilityDef, floorFacilityOptions: floorFacilityOptions,
    actMatchesFor: actMatchesFor, officetelFloor: officetelFloor,
    isShophouseCase: isShophouseCase, shophouseFloorUses: shophouseFloorUses, normalizedFloorUses: normalizedFloorUses,
    floorUseCostFactor: floorUseCostFactor, floorProgram: floorProgram,
    USE_DEFS: USE_DEFS, useAllowed: useAllowed, zoneAllowsUse: zoneAllowsUse, kindGroup: kindGroup, allowedPurposes: allowedPurposes, targetAllowedPurposes: targetAllowedPurposes,
    feasibilityTypeOf: feasibilityTypeOf, purposesForType: purposesForType, purposesForTypeTarget: purposesForTypeTarget, buildImpact: buildImpact,
    josa: josa, hasBatchim: hasBatchim, condItemsOf: condItemsOf,
    esc: esc, num: num, round1: round1, round2: round2, clamp: clamp, comma: comma,
    fmtMan: fmtMan, fmtManWon: fmtManWon, fmtWon: fmtWon, fmtPct: fmtPct, fmtPctPlain: fmtPctPlain,
    todayIso: todayIso, isoMinusMonths: isoMinusMonths,
    /* [2027.01.01.5] .71 — 시·도 주택 중개보수 조례 데이터(로드·조회) */
    loadBrokerFeeOrdinances: loadBrokerFeeOrdinances, setBrokerFeeData: function (d) { BROKER_FEE_DATA = d || null; }, brokerOrdinanceFor: brokerOrdinanceFor, brokerRegionKeyOf: brokerRegionKeyOf,
    zoneAppliesSetback: zoneAppliesSetback, setbackRequired: setbackRequired,
    maxHeightAtNorthDistance: maxHeightAtNorthDistance, slabCutForFloor: slabCutForFloor,
    sunPosition: sunPosition,
    isHouseKind: isHouseKind, calcAcquisitionWon: calcAcquisitionWon, calcTransferTax: calcTransferTax,
    calcBrokerFee: calcBrokerFee, brokerPropOf: brokerPropOf, taxKindOf: taxKindOf,
    monthlyPaymentWon: monthlyPaymentWon,
    normalizeData: normalizeData, recommendCases: recommendCases, demolitionUnitFor: demolitionUnitFor,
    /* [2027.01.01.18] .84 6번 — 통건물 다동 헬퍼(화면·리포트·테스트 공용) */
    bldDongs: bldDongs, isMultiDong: isMultiDong, bldTotArea: bldTotArea, bldArchArea: bldArchArea, demolitionCostMan: demolitionCostMan,
    rebuildDefaults: rebuildDefaults, calcRebuild: calcRebuild,
    /* [2027.01.01.4] .70 — 주인 수익·수익률 단일 헬퍼(테스트·다른 화면·AlternativeComparer 공용) */
    rebuildRealMetrics: rebuildRealMetrics, rebuildProfitLabels: rebuildProfitLabels, rebuildSaleLabelMode: rebuildSaleLabelMode, rebuildSaleKpiMode: rebuildSaleKpiMode,
    remodelDefaults: remodelDefaults, calcRemodel: calcRemodel,
    /* [2027.01.01.17] .83 4번 — 리모델링 상단 법정 기준 바 계산(건축면적 ÷ 대지면적) 단일 헬퍼를 테스트·리포트에서도 쓸 수 있게 내보냄 */
    remodelZoneCase: remodelZoneCase,
    buildingFloorRentTotals: buildingFloorRentTotals,
    applyTargetLoanDefaults: applyTargetLoanDefaults,
    isCommonHousingKind: isCommonHousingKind, remodelExistingFloors: remodelExistingFloors, remodelFloorUse: remodelFloorUse, remodelFloorUseFor: remodelFloorUseFor,
    /* [2026.12.31.20] .66 — 지하층 '주택' 금지(단일 출처) */
    basementUseAllowed: basementUseAllowed, remodelUnderUseChoices: remodelUnderUseChoices, sanitizeRemodelUnderUses: sanitizeRemodelUnderUses,
    remodelLegalLimit: remodelLegalLimit, remodelFloorProgram: remodelFloorProgram, remodelDongSnap: remodelDongSnap,
    buyholdDefaults: buyholdDefaults, calcBuyhold: calcBuyhold,
    flipDefaults: flipDefaults, calcFlip: calcFlip,
    liveDefaults: liveDefaults, calcLive: calcLive,
    startupDefaults: startupDefaults, calcStartup: calcStartup,
    sellDefaults: sellDefaults, calcSell: calcSell,
    compare3: compare3, sanitizeForCobroker: sanitizeForCobroker,
    _CO_PRIVATE_KEY_RE: CO_PRIVATE_KEY_RE,
  };
  global.DeckCalc = DeckCalc;
  try { loadParkingOrdinances(); } catch (eOrd0) {} /* [2026.12.31.2] .48 — 주차장 조례 별표 JSON 미리 받기 */
  try { loadBuildingOrdinances(); } catch (eOrd0b) {} /* [2027.01.01.1] .67 — 건축 조례(공지·일조) JSON 미리 받기 */
  try { loadBrokerFeeOrdinances(); } catch (eOrd0c) {} /* [2027.01.01.5] .71 — 시·도 주택 중개보수 조례 JSON 미리 받기 */

  if (typeof global.document === "undefined") return;

  /* ══════════════════════════ UI 상태 · 호스트 ══════════════════════════ */
  var H = {};
  var S = {
    open: false, p: null, step: 1, tab: "purpose", purpose: "", target: "buyer",
    purposes: [], askMan: null,
    compareShown: false, storageId: null, savedAt: 0, parcelKey: "",
    inputs: {}, cases: null, D: null, regSummary: null, regOwners: [],
    vault: { items: [], loading: false, err: "", loaded: false },
    preview: { busy: false, ready: false, slidesHtml: "", err: "", capture: null, floorCapture: null, pages: 0 },
    viewer: null, viewerKey: "", actLoading: false, actError: "",
    floorSel: null, floorViewer: null, rebuildView: "rent", fs: null, contextBuildings: null,
    /* [2026.12.29.6] 7번 전체 건물 보기(floorSel=null 기억) · 8번 아코디언 접힘 상태 기억 */
    floorAll: false, accOpen: {}, remodelView: "after",
    /* [2027.01.01.18] .84 6번 — 리모델링 층별 정보 동별 보기(전체 null / 동 index) */
    floorDong: null, floorDongPnu: "",
    /* [2026.12.30.4] .39 — 대안별 입력값 기억(caseKey→inputs) · 멀티 선택 대안 · 대안 전환 시 기본 접힘 */
    caseInputs: {}, selectedCases: [], accResetClosed: false,
  };

  var PURPOSES = [
    { k: "rebuild", icon: "🏗️", nm: "철거·신축", sub: "철거비·신축비·완공 후 가치·수익률" },
    { k: "remodel", icon: "🧰", nm: "리모델링·용도변경", sub: "수리비·수직증축 vs 임대료·가치 상승" },
    { k: "buyhold", icon: "🔑", nm: "매입 · 임대 보유", sub: "수익률·대출 레버리지·월 현금흐름" },
    { k: "flip", icon: "⚡", nm: "단기 매입 · 매각", sub: "취득세·보유세·이자·양도세·중개보수 차감 실수익·손익분기 매도가" },
    { k: "live", icon: "🏠", nm: "실거주 · 내집마련", sub: "총 필요 현금·대출 한도·월 원리금 상환액" },
    { k: "startup", icon: "🏪", nm: "상가 창업 · 입점", sub: "보증금·권리금·인테리어·월세/관리비 → 월 손익분기 매출" },
  ];
  var PURPOSE_MAP = {};
  PURPOSES.forEach(function (x) { PURPOSE_MAP[x.k] = x; });
  PURPOSE_MAP.sell = { k: "sell", icon: "🏷️", nm: "매도 정산", sub: "양도세·중개보수·대출 상환 후 실수령 현금" };
  /* [2026.12.30.2] 37번 — 대상자 2종(주인·매수인)만 유지 */
  var TARGETS = [
    { k: "owner", nm: "주인" }, { k: "buyer", nm: "매수인" },
  ];
  var TARGET_MAP = {};
  TARGETS.forEach(function (x) { TARGET_MAP[x.k] = x; });
  function normTarget(t) {
    /* 과거 보관함의 seller·landlord·cobroker → owner, self·tenant·미지정 → buyer */
    var k = String(t || "");
    if (k === "owner" || k === "seller" || k === "landlord" || k === "cobroker") return "owner";
    return "buyer";
  }

  function toast(msg) {
    if (typeof H.toast === "function") { try { H.toast(msg); return; } catch (e) {} }
    try { if (global.showBibiToast) global.showBibiToast(msg); } catch (e) {}
  }
  function confirmDlg(msg, opts) {
    if (typeof H.confirm === "function") { try { return Promise.resolve(H.confirm(msg, opts || {})); } catch (e) {} }
    return Promise.resolve(global.confirm ? global.confirm(msg) : true);
  }
  function apiJson(url, opts) {
    return fetch(url, opts || {}).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "응답 해석 실패" }; }).then(function (d) {
        d._status = r.status;
        if (r.status === 401) d.error = d.error || "login_required";
        return d;
      });
    }).catch(function () { return { ok: false, error: "네트워크 오류" }; });
  }
  function purposeName(k) { return (PURPOSE_MAP[k] || {}).nm || k || "분석"; }
  function purposeIcon(k) { return (PURPOSE_MAP[k] || {}).icon || "📊"; }
  /* 유형별 표시 이름 — 토지의 rebuild 는 '신축·개발' */
  function purposeLabel(k, D) {
    if (k === "rebuild" && feasibilityTypeOf(D || (S.D || {})) === "A") return "신축·개발";
    return purposeName(k);
  }
  function purposeSub(k, D) {
    if (k === "rebuild" && feasibilityTypeOf(D || (S.D || {})) === "A") return "나대지 — 철거 없이 신축비·완공 후 가치·수익률";
    if (k === "rebuild") return "철거비·신축비·완공 후 가치·수익률";
    if (k === "remodel") return "수리비·수직증축 vs 임대료·가치 상승";
    if (k === "sell") return "양도세·중개보수·대출 상환 후 실수령 현금";
    return (PURPOSE_MAP[k] || {}).sub || "";
  }
  function targetName(k) { return (TARGET_MAP[normTarget(k)] || {}).nm || "매수인"; }

  /* 호스트(맵)와 연결 */
  function configure(host) { H = host || {}; }

  function pnuOf() { return String((S.p && S.p.pnu) || "").trim(); }
  function parcelKeyOf(p) { return String((p && (p.pnu || p.jibun || p.id)) || ""); }

  function buildD() {
    var p = S.p || {};
    var pnu = pnuOf();
    var plan = null;
    if (typeof H.getLandPlan === "function") { try { plan = H.getLandPlan(pnu); } catch (e) {} }
    var reg = S.regSummary;
    var office = {};
    try { if (typeof H.getSettings === "function") office = H.getSettings() || {}; } catch (e) {}
    try {
      var u = (typeof H.getUser === "function" ? H.getUser() : null) || {};
      office = Object.assign({}, office, {
        officeName: office.officeName || office.office_name || u.office_name || "",
        brokerName: office.brokerName || office.broker_name || u.broker_name || u.name || "",
        regNo: office.regNo || office.reg_no || "",
        addr: office.addr || office.office_addr || "",
        phone: office.phone || office.office_phone || "",
      });
    } catch (e) {}
    var ratesAvg = 0;
    if (typeof H.getRatesAvg === "function") { try { ratesAvg = Number(H.getRatesAvg() || 0); } catch (e) {} }
    var building = p.building || null;
    var ex = p.extra_json && typeof p.extra_json === "object" ? p.extra_json : {};
    if (!building && p.hasBuilding === false) building = null;
    var exact = Array.isArray(p.exactTradeItems) ? p.exactTradeItems : [];
    var similar = Array.isArray(p.similarItems) ? p.similarItems : [];
    var actItems = [];
    if (typeof H.getActItems === "function") { try { actItems = H.getActItems(p) || []; } catch (e) {} }
    if (!actItems.length && Array.isArray(p.actItems)) actItems = p.actItems;
    var D = DeckCalc.normalizeData(p, plan, {
      building: building, rentMarket: p.rentMarket || null, propKind: p.propKind || "",
      registry: reg, ratesAvg: ratesAvg, office: office,
    });
    D.exact = exact.map(function (t) {
      return {
        ym: t.dealYm || "", dateText: t.dateText || "", title: t.title || t.name || "-", kind: t.kind || "",
        area: Number(t.areaSqm || 0), floor: t.floor || "", amountMan: Number(t.amountMan || 0),
        amountText: t.amountText || (t.amountMan ? fmtMan(t.amountMan) + "원" : "-"), dealType: t.dealType || "매매",
        unitManPy: Number(t.unitManPy || 0), distText: t.distText || "", source: t.source || "",
      };
    });
    D.similar = similar.map(function (t) {
      return {
        ym: t.dealYm || "", dateText: t.dateText || "", title: t.title || t.name || "-", kind: t.kind || "",
        area: Number(t.areaSqm || 0), floor: t.floor || "", amountMan: Number(t.amountMan || 0),
        amountText: t.amountText || (t.amountMan ? fmtMan(t.amountMan) + "원" : "-"), dealType: t.dealType || "매매",
        unitManPy: Number(t.unitManPy || 0), distText: t.distText || "", source: t.source || "",
      };
    });
    D.actItems = actItems.map(function (a) {
      if (typeof a === "string") return { category: "", name: a, status: "", text: "" };
      return { category: a.category || a.cat || "", name: a.name || a.facility || "", status: a.status || "", text: a.text || "" };
    });
    D.registrySummary = reg || null;
    D.registryMaxClaimWon = reg ? Number(reg.max_claim_total || 0) : 0;
    D.regOwners = S.regOwners || [];
    D.hasPlan = !!plan;
    D.planError = (typeof H.getLandPlanError === "function" ? (H.getLandPlanError(pnu) || "") : "");
    D.office = office;
    /* [2026.12.30.7] .42 — 8번: 옥외 주차 기하 판정용 실제 필지 가로×세로(m) — VWorld 필지 경계에서 계산 */
    try {
      var polysSite = (typeof H.getParcelPolygons === "function" ? H.getParcelPolygons(p) : null) || p.polygons || [];
      var ringSite = null;
      (polysSite || []).forEach(function (poly) {
        if (ringSite || !poly || !poly.length) return;
        var ring = Array.isArray(poly[0]) ? (Array.isArray(poly[0][0]) ? poly[0] : poly) : null;
        if (ring && ring.length >= 3 && Array.isArray(ring[0])) ringSite = ring;
      });
      if (ringSite) {
        var latS = 0; ringSite.forEach(function (q) { latS += Number(q[0]) || 0; }); latS = latS / ringSite.length;
        var kxS = 111320 * Math.cos(latS * Math.PI / 180), kyS = 110540;
        var xsS = ringSite.map(function (q) { return (Number(q[1]) || 0) * kxS; });
        var ysS = ringSite.map(function (q) { return (Number(q[0]) || 0) * kyS; });
        var wSite = Math.max.apply(null, xsS) - Math.min.apply(null, xsS);
        var dSite = Math.max.apply(null, ysS) - Math.min.apply(null, ysS);
        if (wSite > 1 && dSite > 1) { D.siteWidthM = round1(wSite); D.siteDepthM = round1(dSite); }
      }
    } catch (eSite) {}
    return D;
  }

  function ownersOfSummary(summary) {
    if (!summary) return [];
    var arr = Array.isArray(summary.owners) ? summary.owners.filter(function (o) { return o && (o.name || o.share || o.changed_at); }) : [];
    if (!arr.length && summary.owner && (summary.owner.name || summary.owner.changed_at)) arr = [summary.owner];
    return arr.map(function (o) {
      return {
        name: String(o.name || ""), share: String(o.share || ""), cause: String(o.cause || ""),
        acquireDate: String(o.changed_at || o.cause_date || "").slice(0, 10),
        acquisitionCost: o.price != null ? String(o.price) : "", expense: "",
      };
    });
  }

  /* ── 3단계 진입 시 목적별 입력 초기화 ── */
  /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 배타 모드 (단일 헬퍼) ═══════════════════════════
     · 공장/창고(USE_DEFS.factory·warehouse)와 상가·주거 대안은 배타 선택:
       공장/창고를 선택하면 상가·주거 대안 체크를 자동 해제하고 잠금(비교·리포트에서 배제),
       상가·주거 대안을 선택하면 공장/창고 선택을 자동 해제한다. */
  function caseByKey(k) { var cs = S.cases || []; for (var i = 0; i < cs.length; i++) if (cs[i].key === k) return cs[i]; return null; }
  function isIndustrialCase(c) { return !!(c && isIndustrialUseKey(c.useKey)); }
  function industrialCaseKeys() { return (S.cases || []).filter(isIndustrialCase).map(function (c) { return c.key; }); }
  function generalCaseKeys() { return (S.cases || []).filter(function (c) { return !isIndustrialCase(c); }).map(function (c) { return c.key; }); }
  function industrialSelected() { return (S.selectedCases || []).some(function (k) { return isIndustrialCase(caseByKey(k)); }); }
  function industrialCaseActive() { return isIndustrialCase(caseByKey((S.inputs && S.inputs.rebuild && S.inputs.rebuild.caseKey) || "")); }
  function defaultCaseSelection(cases) {
    var cs = cases || [];
    var gen = cs.filter(function (c) { return !isIndustrialCase(c); }).map(function (c) { return c.key; });
    return gen.length ? gen : cs.map(function (c) { return c.key; });
  }
  /* 대안 전환 시 배타 선택 강제 — 공장/창고 탭을 열면 상가·주거 체크 해제·잠금, 상가·주거 탭을 열면 공장/창고 자동 해제 */
  function applyCaseExclusivity(targetKey) {
    var indAll = industrialCaseKeys();
    if (!indAll.length) return;
    var tgt = caseByKey(targetKey);
    if (!tgt) return;
    var genKeys = generalCaseKeys();
    if (isIndustrialCase(tgt)) {
      var curGen = (S.selectedCases || []).filter(function (k) { return genKeys.indexOf(k) >= 0; });
      if (curGen.length) S._preIndSel = curGen;
      var curInd = (S.selectedCases || []).filter(function (k) { return indAll.indexOf(k) >= 0; });
      if (curInd.indexOf(targetKey) < 0) curInd.push(targetKey);
      S.selectedCases = (S.cases || []).map(function (c) { return c.key; }).filter(function (k) { return curInd.indexOf(k) >= 0; });
    } else {
      var restore = (S._preIndSel || []).filter(function (k) { return genKeys.indexOf(k) >= 0; });
      S.selectedCases = restore.length ? restore : genKeys.slice();
      S._preIndSel = null;
    }
  }
  /* [2027.01.01.17] .83 3번 — 1단계 목적 카드 선택/해제 단일 헬퍼(클릭·키보드 Enter/Space 공용).
     카드를 div[role=button] 로 바꿔 안에 ? 툴팁 버튼을 두었고, ? 클릭은 root 핸들러가 먼저 가로채 여기까지 오지 않는다. */
  function togglePurposeCard(pk) {
    if (!pk) return;
    if (!S.purposes) S.purposes = [];
    var ix = S.purposes.indexOf(pk);
    if (ix >= 0) S.purposes.splice(ix, 1); else S.purposes.push(pk);
    if (S.D) {
      var ord0 = DeckCalc.purposesForType(feasibilityTypeOf(S.D));
      S.purposes = ord0.filter(function (k) { return S.purposes.indexOf(k) >= 0; });
    }
    S._purposesTouched = true;
    markDraftEdited();
    if (S.step !== 1 || S.tab !== "purpose") { S.step = 1; S.tab = "purpose"; render(true); }
    else render();
  }
  function initPurpose(purpose) {
    if (!S.D) return;
    if (S.inputs[purpose]) return;
    var D = S.D;
    if (purpose === "rebuild") {
      S.cases = DeckCalc.recommendCases(D, { target: S.target });
      S.inputs.rebuild = DeckCalc.rebuildDefaults(D, S.cases, { target: S.target });
      S.inputs.rebuild._ctxBuildings = S.contextBuildings || null;
      S.caseInputs = S.caseInputs || {};
      S.caseInputs[S.inputs.rebuild.caseKey] = S.inputs.rebuild;
      var keys0 = (S.cases || []).map(function (c) { return c.key; });
      S.selectedCases = (Array.isArray(S.selectedCases) ? S.selectedCases : []).filter(function (k) { return keys0.indexOf(k) >= 0; });
      /* [2027.01.01.17] .83 2번 — 기본 선택은 상가·주거 대안만(공장/창고 옵션이 있어도 기본은 미체크 — 선택 시 배타 잠금) */
      if (!S.selectedCases.length) S.selectedCases = defaultCaseSelection(S.cases);
    } else if (purpose === "remodel") S.inputs.remodel = DeckCalc.remodelDefaults(D, { target: S.target });
    else if (purpose === "buyhold") S.inputs.buyhold = DeckCalc.buyholdDefaults(D);
    else if (purpose === "flip") S.inputs.flip = DeckCalc.flipDefaults(D);
    else if (purpose === "live") S.inputs.live = DeckCalc.liveDefaults(D);
    else if (purpose === "startup") S.inputs.startup = DeckCalc.startupDefaults(D);
    else if (purpose === "sell") S.inputs.sell = DeckCalc.sellDefaults(D, S.regOwners);
  }
  /* [2026.12.30.4] .39 — 선택 대안(caseKey)이 추천 목록에서 빠졌으면 추천 1안으로 되돌리고
     대안별 입력 기억(caseInputs)을 현재 대안과 동기화한다(추천 1안·선택 표시 불일치 방지) */
  function syncRebuildCaseState() {
    if (!S.cases || !S.cases.length) return;
    var keys = S.cases.map(function (c) { return c.key; });
    if (!S.caseInputs) S.caseInputs = {};
    var ins = S.inputs.rebuild;
    if (ins && keys.indexOf(ins.caseKey) < 0) { S.inputs.rebuild = null; ins = null; }
    if (!ins) {
      var k0 = keys[0];
      if (S.caseInputs[k0]) S.inputs.rebuild = S.caseInputs[k0];
      else {
        S.inputs.rebuild = DeckCalc.rebuildDefaults(S.D, S.cases, { target: S.target });
        S.caseInputs[S.inputs.rebuild.caseKey] = S.inputs.rebuild;
      }
      S.inputs.rebuild._ctxBuildings = S.contextBuildings || null;
    }
    S.caseInputs[S.inputs.rebuild.caseKey] = S.inputs.rebuild;
    S.selectedCases = (Array.isArray(S.selectedCases) ? S.selectedCases : []).filter(function (k) { return keys.indexOf(k) >= 0; });
    if (!S.selectedCases.length) S.selectedCases = defaultCaseSelection(S.cases);
  }
  function inp(purpose) {
    if (purpose === "rebuild" && !S.cases && S.D) S.cases = DeckCalc.recommendCases(S.D, { target: S.target });
    initPurpose(purpose);
    if (purpose === "rebuild") syncRebuildCaseState();
    var o = S.inputs[purpose] || {};
    /* [2026.12.30.2] 37번 — 공통 '주인 호가'를 모든 목적 입력에 즉시 동기화 */
    o._askMan = (S.askMan > 0) ? S.askMan : 0;
    o._target = normTarget(S.target);
    return o;
  }

  /* ══ [2026.12.31.12] .58 4번 — 상세 입력 자동 저장(서버 app_settings + 로컬 캐시 · 1초 디바운스) · 복원 · 기본값 초기화 ══ */
  var DRAFT_STATE = { timer: 0, pnu: "", saving: false };
  function draftStore() { return global.DeckDraftStore || null; }
  function setDraftStatus(txt, cls) {
    var st = document.getElementById("deckDraftStatus");
    if (!st) return;
    st.hidden = false; st.textContent = txt;
    st.className = "deck-draft-status" + (cls ? " " + cls : "");
  }
  function clearDraftStatus() {
    var st = document.getElementById("deckDraftStatus");
    if (st) { st.hidden = true; st.textContent = "저장됨"; st.className = "deck-draft-status"; }
  }
  function collectDraftPayload() {
    function clone(o) {
      try { var c = JSON.parse(JSON.stringify(o || {})); if (c && c._ctxBuildings) delete c._ctxBuildings; return c; } catch (e) { return {}; }
    }
    var inputs = {}, caseInputs = {};
    Object.keys(S.inputs || {}).forEach(function (k) { inputs[k] = clone(S.inputs[k]); });
    Object.keys(S.caseInputs || {}).forEach(function (k) { caseInputs[k] = clone(S.caseInputs[k]); });
    var payload = { v: 1, target: S.target, purposes: (S.purposes || []).slice(), askMan: S.askMan || null, purpose: S.purpose || "",
      inputs: inputs, caseInputs: caseInputs, selectedCases: (S.selectedCases || []).slice() };
    /* 너무 크면(64KB 초과) 대안별 중복 저장(caseInputs)을 빼고 저장한다 */
    try { if (JSON.stringify(payload).length > 48 * 1024) payload.caseInputs = {}; } catch (eSz) {}
    return payload;
  }
  function cancelDraftSave() { if (DRAFT_STATE.timer) { try { clearTimeout(DRAFT_STATE.timer); } catch (e) {} DRAFT_STATE.timer = 0; } }
  function scheduleDraftSave() {
    if (!S.open) return;
    if (!S._draftReady) return;
    var pnu = pnuOf();
    if (!/^\d{19}$/.test(pnu)) return;
    cancelDraftSave();
    DRAFT_STATE.pnu = pnu;
    setDraftStatus("저장 중…", "saving");
    DRAFT_STATE.timer = setTimeout(function () { DRAFT_STATE.timer = 0; flushDraftSave(); }, 1000);
  }
  function flushDraftSave() {
    cancelDraftSave();
    var pnu = DRAFT_STATE.pnu || pnuOf();
    if (!S.open || !/^\d{19}$/.test(pnu) || !S._draftReady) return;
    var ds = draftStore(); if (!ds) return;
    var payload = collectDraftPayload();
    DRAFT_STATE.saving = true;
    Promise.resolve(ds.save(pnu, { data: payload, saved_ts: Date.now(), updated_at: new Date().toISOString() })).then(function (r) {
      DRAFT_STATE.saving = false;
      if (r && r.ok) setDraftStatus("저장됨", "saved");
      else setDraftStatus("저장됨 (로컬)", "local");
    }).catch(function () { DRAFT_STATE.saving = false; setDraftStatus("저장됨 (로컬)", "local"); });
  }
  function markDraftEdited() {
    if (!S.open) return;
    S._draftDirty = true;
    scheduleDraftSave();
  }
  function applyDraftPayload(d) {
    if (!d || typeof d !== "object") return false;
    if (d.target) S.target = normTarget(d.target);
    if (Array.isArray(d.purposes) && d.purposes.length) S.purposes = d.purposes.filter(function (k) { return !!PURPOSE_MAP[k] || k === "rebuild" || k === "remodel"; });
    if (d.askMan != null) S.askMan = Number(d.askMan) > 0 ? Number(d.askMan) : null;
    S.inputs = {}; S.caseInputs = {};
    S.selectedCases = Array.isArray(d.selectedCases) ? d.selectedCases.slice() : [];
    if (d.inputs && typeof d.inputs === "object") Object.keys(d.inputs).forEach(function (k) { if (d.inputs[k] && typeof d.inputs[k] === "object") S.inputs[k] = d.inputs[k]; });
    if (d.caseInputs && typeof d.caseInputs === "object") Object.keys(d.caseInputs).forEach(function (k) { if (d.caseInputs[k] && typeof d.caseInputs[k] === "object") S.caseInputs[k] = d.caseInputs[k]; });
    S.cases = null;
    S._userEdited = true;
    if (S.D) {
      try { S.cases = DeckCalc.recommendCases(S.D, { target: S.target }); } catch (eC) { S.cases = null; }
      try { if (S.cases) syncRebuildCaseState(); } catch (eS) {}
    }
    if (typeof d.purpose === "string" && d.purpose && (S.purposes || []).indexOf(d.purpose) >= 0) S.purpose = d.purpose;
    else if ((S.purposes || []).length === 1) S.purpose = S.purposes[0];
    return true;
  }
  function restoreDraftForCurrent() {
    var pnu = pnuOf();
    S._draftDirty = false; S._draftSkipRestore = false;
    if (!/^\d{19}$/.test(pnu)) { S._draftReady = true; clearDraftStatus(); return; }
    S._draftReady = false;
    var ds = draftStore();
    if (!ds) { S._draftReady = true; return; }
    var keyAt = S.parcelKey;
    var done = false;
    function apply(rec) {
      done = true;
      if (!S.open || S.parcelKey !== keyAt) return;
      S._draftReady = true;
      if (!rec || !rec.data || S._draftSkipRestore) return;
      if (S._draftDirty) { scheduleDraftSave(); return; }
      var okA = applyDraftPayload(rec.data);
      if (!okA) return;
      setDraftStatus(rec.source === "server" ? "저장됨" : "저장됨 (로컬)", "saved");
      if (S.step === 1 || (S.step === 2 && S.purpose && S.inputs[S.purpose])) render();
    }
    try { Promise.resolve(ds.load(pnu)).then(apply).catch(function () { apply(null); }); } catch (eL) { apply(null); }
    try { setTimeout(function () { if (!done) { S._draftReady = true; } }, 2500); } catch (eT) {}
  }
  /* ↺ 기본값으로 — 저장된 상세 입력(서버·로컬) 삭제 + 현재 목적 입력을 자동 초기값으로 되돌린다 */
  function resetDraftToDefaults() {
    confirmDlg("저장된 상세 입력을 지우고 기본값으로 되돌릴까요?", { title: "기본값으로 초기화", okText: "되돌리기", cancelText: "취소", danger: true }).then(function (ok) {
      if (!ok) return;
      cancelDraftSave();
      var pnu = pnuOf();
      S.inputs = {}; S.caseInputs = {}; S.cases = null; S.selectedCases = [];
      S._userEdited = false; S._draftDirty = false; S._draftSkipRestore = true;
      if (pnu) { try { var ds = draftStore(); if (ds) ds.remove(pnu); } catch (eR) {} }
      clearDraftStatus();
      /* ══ [2027.01.01.6] .72 23번 — ↺ 기본값으로는 입력값뿐 아니라 이 필지의 등기부 요약·공유자(저장 슬롯 포함)와
         양도세 상세 계산 캐시도 함께 비운다. ══ */
      try { if (typeof H.forgetTaxCache === "function") H.forgetTaxCache(S.p); } catch (eFT) {}
      try { if (typeof H.forgetRegistry === "function") H.forgetRegistry(S.p); } catch (eFR) {}
      S.regSummary = null; S.regOwners = [];
      try { if (typeof H.getRegistry === "function") { var rvRst = H.getRegistry(S.p); S.regSummary = rvRst ? (rvRst.summary || rvRst) : null; } } catch (eGR) {}
      try { S.regOwners = ownersOfSummary(S.regSummary); } catch (eGO) { S.regOwners = []; }
      if (S.D) { S.D.regOwners = S.regOwners; S.D.registrySummary = S.regSummary; S.D.registryMaxClaimWon = 0; }
      try { if (S.parcelKey) S.draftClearedAfterReset = Date.now(); } catch (eDC) {}
      if (S.step === 2 && S.purpose) { try { initPurpose(S.purpose); } catch (eI) {} }
      render(true);
      toast("↺ 기본값으로 되돌렸어요.");
    });
  }

  /* ── 모달 열기/닫기 ── */
  function applyDeckChrome() {
    var card = document.querySelector("#infoModal .modal-card");
    var mx = document.getElementById("btnFeasMax");
    if (card) { card.classList.remove("feas-modal", "feas-max", "tax-modal", "rv-modal", "rv-max"); card.classList.add("deck-modal");
      /* ══ [2027.01.01.8] .74 9번 — 1단계(대상자·목적)는 원래 크기로 열고, `분석 시작 →`로 2단계(목적별 분석·통합 리포트)에 들어갈 때 자동 최대화 ══
         · .72 12번의 기본 최대화 해제 · 사용자가 `⤡ 원래 크기`로 직접 줄이면(_deckUserShrunk) 다음 리렌더에서도 억지로 다시 최대화하지 않는다. */
      card.classList.remove("deck-max"); S._deckUserShrunk = false; }
    var mc = document.getElementById("modalContent");
    if (mc) mc.classList.add("deck-hosting");
    if (mx) {
      mx.style.display = "";
      mx.textContent = card && card.classList.contains("deck-max") ? "⤡ 원래 크기" : "⤢ 최대화";
      mx.onclick = function () {
        if (!card) return;
        card.style.width = ""; card.style.height = ""; card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = "";
        var on = card.classList.toggle("deck-max");
        /* [2027.01.01.8] .74 9번 — 사용자가 직접 줄인 경우 표시(다음 리렌더에서 자동 최대화 금지) */
        S._deckUserShrunk = !on;
        mx.textContent = on ? "⤡ 원래 크기" : "⤢ 최대화";
        if (S.viewer && typeof S.viewer.resize === "function") { try { S.viewer.resize(); } catch (e) {} }
        /* [2026.12.30.3] 38번 — 모달 최대화/복원 시 미리보기 폭 맞춤·로드뷰 relayout 다시 계산 */
        try { scheduleDeckPreviewFit(80); } catch (eF) {}
      };
    }
    try { if (typeof global.syncInfoTourBtn === "function") global.syncInfoTourBtn(null); } catch (e) {}
    var tb = document.getElementById("btnInfoTour"); if (tb) tb.style.display = "none";
    /* [2026.12.31.12] .58 6번 — 모달 헤더 오른쪽(최대화·× 옆) `✨ 신규 분석` · `📁 보관함 N` 2개 버튼만 배치 */
    var nb = document.getElementById("btnDeckNew");
    if (nb) { nb.style.display = ""; nb.onclick = function () { startNewAnalysis(); }; }
    var hb = document.getElementById("btnDeckVault");
    if (hb) { hb.style.display = ""; hb.onclick = function () { toggleVaultTab(); }; }
    updateVaultCount();
    try { if (typeof global.appState !== "undefined") { global.appState.modalCloseLock = true; global.appState.feasibilityModalPnu = pnuOf() || null; } } catch (e) {}
  }
  /* [2026.12.31.12] .58 6번 — 헤더 `📁 보관함 N` 버튼 → 보관함 탭 전환(다시 누르면 대상자·목적) */
  function toggleVaultTab() {
    if (!S.open) return;
    S.step = 1;
    S.tab = (S.tab === "vault") ? "purpose" : "vault";
    render(true);
    try { updateVaultCount(); } catch (eUC) {}
  }
  /* [2026.12.31.12] .58 6번 — 헤더 `✨ 신규 분석` 버튼: 같은 필지에서 처음부터 새로 분석(저장된 자동 저장본은 건드리지 않고 이번 세션에는 자동 복원을 건너뛴다) */
  function startNewAnalysis() {
    if (!S.open) return;
    S.step = 1; S.tab = "purpose"; S.purpose = ""; S.compareShown = false;
    S.purposes = []; S.askMan = null; S.storageId = null; S.savedAt = 0;
    S.inputs = {}; S.cases = null; S.caseInputs = {}; S.selectedCases = [];
    S.floorSel = null; S.floorAll = true; S.accOpen = {}; S.rebuildView = "rent"; S.remodelView = "after";
    S.preview = { busy: false, ready: false, slidesHtml: "", err: "", capture: null, captureAfter: null, floorCapture: null, pages: 0 };
    S._draftSkipRestore = true; S._draftReady = true; S._draftDirty = false;
    try { cancelDraftSave(); } catch (eD) {}
    clearDraftStatus();
    if (S.D) {
      var ftN = feasibilityTypeOf(S.D);
      if (ftN === "A" || ftN === "B") S.purposes = DeckCalc.defaultPurposesFor(S.D, S.target);
    }
    destroyViewer();
    try { teardownDeckPreview(); } catch (eTd0) {}
    render(true);
    try { updateVaultCount(); } catch (eUC2) {}
    toast("✨ 새 분석을 시작합니다.");
  }

  function open(parcel) {
    var p = parcel || (typeof H.activeParcel === "function" ? H.activeParcel() : null);
    if (!p) return;
    var excl = null;
    try { excl = (typeof H.exclusionOf === "function" ? H.exclusionOf(p) : null) || p.feasibilityExcluded || null; } catch (e) {}
    if (excl && excl.text) {
      if (typeof H.openExcluded === "function") { H.openExcluded(p, excl); return; }
      toast(excl.text); return;
    }
    S.open = true; S.p = p; S.parcelKey = parcelKeyOf(p);
    S.step = 1; S.tab = "purpose"; S.purpose = ""; S.target = "buyer"; S.compareShown = false;
    S.purposes = []; S.askMan = null;
    S._prevStep = null; S._planReady = false;
    S.storageId = null; S.savedAt = 0; S.inputs = {}; S.cases = null; S.D = null;
    S.caseInputs = {}; S.selectedCases = []; S.accResetClosed = false; S._purposesTouched = false;
    S.floorSel = null; S.floorAll = true; S.accOpen = {}; S.rebuildView = "rent"; S.remodelView = "after"; S.fs = null; S.contextBuildings = null; S.floorViewer = null;
    S._ctxContextKey = null;
    S.preview = { busy: false, ready: false, slidesHtml: "", err: "", capture: null, floorCapture: null, pages: 0 };
    S.vault = { items: [], loading: false, err: "", loaded: false };
    S.actError = "";
    S.ratePop = null;
    destroyViewer();
    try { teardownDeckPreview(); } catch (eTd0) {}
    /* 레지스트리 요약 */
    S.regSummary = null; S.regOwners = [];
    try { var rv = (typeof H.getRegistry === "function" ? H.getRegistry(p) : null); S.regSummary = rv ? (rv.summary || rv) : null; } catch (e) {}
    S.regOwners = ownersOfSummary(S.regSummary);
    try { if (typeof H.ensureOffice === "function") H.ensureOffice(); } catch (e) {}
    try { if (typeof H.ensureMortgageRates === "function") H.ensureMortgageRates(); } catch (e) {}
    try { ensureActItems(); } catch (e) {}
    var pnu = pnuOf();
    if (cached_plan_exists(pnu)) S._planReady = true;
    /* [2026.12.29.11] 온디맨드 조회 뒤 — 📊 분석 · 리포트를 열 때 아직 안 받은 필수값(토지이용계획 · building의 floorRent · land)만 그때 보충.
       이미 연 탭/캐시는 재조회 0건. 보충 중에는 창 안에 가벼운 '데이터 불러오는 중…' 안내를 띄운다. */
    S._userEdited = false;
    var keyAtOpen = S.parcelKey;
    var needSup = false;
    try {
      needSup = (typeof H.deckNeedsSupplement === "function") ? !!H.deckNeedsSupplement(p, pnu) : !!(pnu && !cached_plan_exists(pnu));
    } catch (e2) { needSup = false; }
    S._dataLoading = needSup;
    S._suppReady = !needSup;
    var pr = null;
    if (typeof H.ensureDeckMissing === "function") {
      try { pr = H.ensureDeckMissing(p, pnu); } catch (e) {}
    } else if (pnu && typeof H.ensureLandPlan === "function") {
      /* [2026.12.29.5] LAND_PLAN 캐시 유무와 상관없이 buildD()를 즉시 1회 실행 —
         앞 화면(매물분석)의 추정시세·대지면적·건물정보·실거래가 바로 보이게 한다 */
      try { pr = H.ensureLandPlan(pnu, p); } catch (e) {}
    }
    if (pr && typeof pr.then === "function") {
      var onSupDone = function () {
        if (S.open && S.parcelKey === keyAtOpen) {
          S._dataLoading = false;
          try { refreshData(); } catch (e) {}
        }
      };
      pr.then(onSupDone).catch(onSupDone);
    }
    S.D = buildD();
    /* [2026.12.30.2] 37번 — A 토지 · B 통건물만 사업성 분석을 연다. 그 외(호실형·도로·학교·기타)는 안전 차단 */
    var ftype0 = feasibilityTypeOf(S.D || {});
    if (ftype0 !== "A" && ftype0 !== "B") {
      S.open = false;
      var exNot = { kind: "not_target", text: "사업성 분석 대상 필지가 아닙니다. 토지(A) · 통건물(B)만 사업성 분석을 제공합니다." };
      if (typeof H.openExcluded === "function") { try { H.openExcluded(p, exNot); return; } catch (e0) {} }
      toast(exNot.text);
      return;
    }
    /* 대상자(기본 매수인)에게 가능한 목적을 모두 자동 체크 — [2027.01.01.16] .82 2번: 15년 미만 신축급 통건물은 철거·신축 기본 해제 */
    S.purposes = DeckCalc.defaultPurposesFor(S.D, S.target);
    /* openModal 로 #infoModal 열기 — 제목 '📊 사업성 분석' */
    if (typeof H.openModal === "function") {
      H.openModal("📊 사업성 분석 · " + (p.jibun || ""), `<div class="deck-root" id="deckRoot"><div class="deck-loading">분석 자료를 불러오는 중…</div></div>`);
    }
    applyDeckChrome();
    render();
    /* [2026.12.31.12] .58 5번 — 헤더 `📁 보관함 N` 숫자용으로 현재 지번 보관함 개수를 미리 읽는다 */
    try { if (!S.vault.loaded && !S.vault.loading) loadVault(); } catch (eV0) {}
    /* [2026.12.31.12] .58 4번 — PC↔폰 자동 저장본 복원(서버 우선 → 로컬 캐시) */
    try { restoreDraftForCurrent(); } catch (eD0) {}
  }

  function onModalClose() {
    S.open = false;
    try { hideTipNow(); } catch (e) {}
    try { closeRatePop(); } catch (e) {}
    try { closeBasisPop(); } catch (e) {}
    try { closeDeckFullscreen(); } catch (e) {}
    try { teardownDeckPreview(); } catch (eTd) {}
    destroyFloorViewer();
    destroyViewer();
    deckPrintCleanup();
    var mc = document.getElementById("modalContent");
    if (mc) { mc.classList.remove("deck-hosting"); mc.innerHTML = ""; }
    var card = document.querySelector("#infoModal .modal-card");
    if (card) card.classList.remove("deck-modal", "deck-max", "deck-step1");
    var mx = document.getElementById("btnFeasMax");
    if (mx) { mx.style.display = "none"; mx.textContent = "⤢ 최대화"; mx.onclick = null; }
    var nbC = document.getElementById("btnDeckNew"); if (nbC) { nbC.style.display = "none"; nbC.onclick = null; }
    var hbC = document.getElementById("btnDeckVault"); if (hbC) { hbC.style.display = "none"; hbC.onclick = null; hbC.classList.remove("on"); }
    try { flushDraftSave(); } catch (eDF) {}
    try { if (typeof global.appState !== "undefined") global.appState.feasibilityModalPnu = null; } catch (e) {}
  }

  function cached_plan_exists(pnu) {
    if (!pnu) return false;
    var lp = null;
    try { lp = (typeof H.getLandPlan === "function" ? H.getLandPlan(pnu) : null); } catch (e) {}
    return !!lp;
  }

  /* [2026.12.31.10] .56 — 금감원 주담대 평균 금리(baseRate)가 바뀌면 기본 대출 정책으로 채운 입력의
     손대지 않은 금리·비율만 다시 채운다. 사용자가 직접 고친 값(_touched)은 유지. 바뀐 목적이 있으면 true */
  function syncLoanPolicyWithRates() {
    if (!S.D) return false;
    var LD = loanDefaults();
    var base = S.D.baseRate;
    var changed = false;
    if (S.inputs.rebuild && LD.syncRebuild(S.inputs.rebuild, S.target, base)) changed = true;
    if (S.inputs.remodel && LD.syncRemodel(S.inputs.remodel, S.target, base)) changed = true;
    if (S.caseInputs && typeof S.caseInputs === "object") {
      Object.keys(S.caseInputs).forEach(function (k) {
        var ci = S.caseInputs[k];
        if (ci && ci !== S.inputs.rebuild && LD.syncRebuild(ci, S.target, base)) changed = true;
      });
    }
    return changed;
  }
  function refreshData() {
    if (!S.open) return;
    try { var rv = (typeof H.getRegistry === "function" ? H.getRegistry(S.p) : null); S.regSummary = rv ? (rv.summary || rv) : null; S.regOwners = ownersOfSummary(S.regSummary); } catch (e) {}
    S.D = buildD();
    /* [2027.01.01.5] .71 — 현재 필지 시·도(물건지) 를 중개보수 조례 지역키로 설정 */
    try { CURRENT_BROKER_REGION = brokerRegionKeyOf({ address: (S.D && S.D.address) || "", pnu: (S.D && S.D.pnu) || "" }); } catch (eBRG) {}
    /* [2026.12.31.10] .56 — 금감원 주담대 평균 금리가 늦게 도착하거나 실패로 바뀌면 손대지 않은 대출 금리·비율을 새 기준금리로 다시 채운다 */
    try { syncLoanPolicyWithRates(); } catch (eLR) {}
    /* [2026.12.30.2] 37번 — 유형 판별이 뒤늦게 확정되면 가능한 목적 전체 자동 체크(사용자가 손대지 않은 경우만)
       [2027.01.01.16] .82 2번 — 15년 미만 신축급 통건물은 철거·신축을 기본 해제(리모델링·매도 정산 유지) */
    if (S.D && !S._purposesTouched && S.step === 1) {
      var ftR = feasibilityTypeOf(S.D);
      if (ftR === "A" || ftR === "B") {
        S.purposes = DeckCalc.defaultPurposesFor(S.D, normTarget(S.target));
      }
    }
    /* [2026.12.29.5] 토지이용계획이 뒤늦게 도착하면 그 전에 기본값으로 만들어진 입력 초기값을 버리고
       실데이터(건폐율·용적률·추천층수·추천안)로 다시 초기화한다(사용자가 이미 입력한 값은 유지) */
    if (S.D && S.D.hasPlan && !S._planReady) {
      S._planReady = true;
      if (!S._userEdited) { S.inputs = {}; S.cases = null; S.caseInputs = {}; S.selectedCases = []; }
      else {
        if (S.cases) { var fresh = DeckCalc.recommendCases(S.D, { target: S.target }); S.cases = fresh; try { syncRebuildCaseState(); } catch (eSync) {} }
        if (S.inputs.rebuild && !(S.inputs.rebuild._touched && Object.keys(S.inputs.rebuild._touched).length)) {
          S.inputs.rebuild = DeckCalc.rebuildDefaults(S.D, S.cases, { target: S.target });
          S.inputs.rebuild._ctxBuildings = S.contextBuildings || null;
          if (S.caseInputs) S.caseInputs[S.inputs.rebuild.caseKey] = S.inputs.rebuild;
        }
      }
    }
    /* [2026.12.29.11] 온디맨드 보충(건물 floorRent · 토지 · 토지이용계획) 완료 — 사용자가 아직 입력을 바꾸지 않았으면
       실제 데이터로 추천안·초기값을 다시 계산한다(입력값은 유지) */
    if (!S._dataLoading && S._suppReady === false) {
      S._suppReady = true;
      if (!S._userEdited) { S.inputs = {}; S.cases = null; S.caseInputs = {}; S.selectedCases = []; }
      else {
        if (S.cases) { try { S.cases = DeckCalc.recommendCases(S.D, { target: S.target }); } catch (e) {} try { syncRebuildCaseState(); } catch (eSync2) {} }
        if (S.inputs.rebuild && !(S.inputs.rebuild._touched && Object.keys(S.inputs.rebuild._touched).length)) {
          S.inputs.rebuild = DeckCalc.rebuildDefaults(S.D, S.cases, { target: S.target });
          S.inputs.rebuild._ctxBuildings = S.contextBuildings || null;
          if (S.caseInputs) S.caseInputs[S.inputs.rebuild.caseKey] = S.inputs.rebuild;
        }
      }
    }
    var dnEl = document.getElementById("deckDataNotice");
    if (dnEl && !S._dataLoading && dnEl.parentNode) { try { dnEl.parentNode.removeChild(dnEl); } catch (e) {} }
    if (S.step === 2 && S.purpose) {
      /* 아직 초기화되지 않은 목적 입력만 채운다(사용자가 입력한 값 유지) */
      if (S.D && !S.inputs[S.purpose] && (S.D.hasPlan || S.D.planError || !pnuOf())) initPurpose(S.purpose);
      render();
    } else if (S.step === 1) {
      if (S.tab === "purpose") renderStep1Patch();
      else renderVaultArea();
    }
    /* [2026.12.30.6] .41 — 금리 목록(금감원 API 응답)이 늦게 도착하면 열려 있는 금리 팝업·근거 팝업도 최신 값으로 갱신 */
    try { if (S.ratePop) renderRatePop(); } catch (eRp) {}
    try { var bpopR = document.getElementById("deckBasisPop"); if (bpopR && bpopR.classList.contains("open")) renderBasisPop(); } catch (eBp) {}
  }

  function ensureActItems() {
    var p = S.p; var pnu = pnuOf();
    if (!pnu || S.actLoading) return;
    var have = [];
    try { have = (typeof H.getActItems === "function" ? H.getActItems(p) : []) || []; } catch (e) {}
    if (have.length) return;
    if (typeof H.ensureAct === "function") {
      S.actLoading = true;
      Promise.resolve(H.ensureAct(pnu, p)).catch(function () {}).then(function () {
        S.actLoading = false;
        if (S.open) { S.D = buildD(); }
      });
      return;
    }
    S.actLoading = true;
    fetch("api/parcel_tab?tab=act&pnu=" + encodeURIComponent(pnu)).then(function (r) { return r.json(); }).then(function (d) {
      S.actLoading = false;
      if (d && d.ok && Array.isArray(d.items)) S._actItems = d.items;
      if (S.open) S.D = buildD();
    }).catch(function () { S.actLoading = false; });
  }

  /* ── 30일 임시 보관함 ── */
  function loadVault() {
    S.vault.loading = true; S.vault.err = "";
    renderVaultArea();
    /* [2026.12.31.12] .58 5번 — 사업성 분석 창 안 보관함은 항상 현재 지번(PNU) 리포트만 (이 필지만 보기 체크박스 제거) */
    var url = "api/analysis_reports";
    var pnu = pnuOf();
    if (pnu) url += "?pnu=" + encodeURIComponent(pnu);
    return apiJson(url).then(function (res) {
      S.vault.loading = false; S.vault.loaded = true;
      if (!res || !res.ok) {
        S.vault.err = res && res.error === "login_required" ? "로그인이 필요해요." : ((res && res.error) || "보관함을 불러오지 못했어요.");
        S.vault.items = [];
      } else S.vault.items = res.items || [];
      renderVaultArea();
      updateVaultCount();
    });
  }
  function vaultRemain(it) {
    if (!it.expires_at) return "영구 저장됨";
    var ms = Number(it.expires_at) * 1000 - Date.now();
    if (ms <= 0) return "만료됨";
    return "D-" + Math.max(0, Math.ceil(ms / 86400000));
  }
  function updateVaultCount() {
    var el = document.getElementById("deckVaultCnt");
    if (el) el.textContent = S.vault.loaded ? String(S.vault.items.length) : "";
    /* [2026.12.31.12] .58 6번 — 모달 헤더 오른쪽 `📁 보관함 N` 버튼 숫자 */
    var hb = document.getElementById("btnDeckVault");
    if (hb) {
      hb.textContent = "📁 보관함" + (S.vault.loaded && S.vault.items.length ? " " + S.vault.items.length : "");
      hb.classList.toggle("on", S.tab === "vault");
      hb.setAttribute("aria-pressed", S.tab === "vault" ? "true" : "false");
    }
  }
  function vaultItemPurpose(it) {
    var pl = it.payload || {};
    var k = pl.purpose || it.target_type || "";
    return k;
  }
  function vaultItemIsDeck(it) {
    var pl = it.payload || {};
    return pl.mode === "deck" || !!(pl.purpose && PURPOSE_MAP[pl.purpose]);
  }
  function vaultRowsHtml() {
    var v = S.vault;
    var html = "";
    if (v.loading) return '<div class="deck-loading">📁 보관함을 불러오는 중…</div>';
    if (v.err) return '<div class="deck-loading err">' + esc(v.err) + "</div>";
    if (!v.items.length) return '<div class="deck-loading">이 필지에 보관된 리포트가 없어요. 2단계에서 ‘임시저장’을 눌러 저장해 보세요.</div>';
    html += '<div class="deck-vault-list">';
    v.items.forEach(function (it) {
      var pl = it.payload || {};
      var k = vaultItemPurpose(it);
      var nm = PURPOSE_MAP[k] ? (PURPOSE_MAP[k].icon + " " + PURPOSE_MAP[k].nm) : (k ? k : "📊 리포트");
      var permanent = !it.expires_at;
      var saved = String(it.updated_at || it.created_at || "").slice(0, 10);
      var isDeck = vaultItemIsDeck(it);
      /* [2026.12.31.12] .58 6번 — 카드 안 중복 주소 삭제(제목 1곳만) → 핵심 배지만 */
      html += '<div class="deck-vault-row" data-vid="' + esc(it.id) + '">' +
        '<div class="deck-vault-main"><div class="deck-vault-meta"><span class="deck-badge blue">' + esc(nm) + "</span>" +
        (pl.target ? '<span class="deck-badge gray">' + esc(targetName(pl.target)) + "</span>" : "") +
        (isDeck ? "" : '<span class="deck-badge amber">이전 형식</span>') +
        '<span>' + esc(saved || "-") + "</span>" +
        '<span class="deck-badge ' + (permanent ? "green" : "amber") + '">' + esc(vaultRemain(it)) + "</span></div></div>" +
        '<div class="deck-vault-btns">' +
        '<button type="button" class="deck-btn sm primary" data-deck-vault-open="' + esc(it.id) + '">열기</button>' +
        (permanent ? "" : '<button type="button" class="deck-btn sm" data-deck-vault-perm="' + esc(it.id) + '">📌 영구 저장</button>') +
        '<button type="button" class="deck-btn sm danger" data-deck-vault-del="' + esc(it.id) + '">삭제</button>' +
        "</div></div>";
    });
    html += "</div>";
    return html;
  }
  function renderVaultArea() {
    var host = document.getElementById("deckVaultArea");
    if (!host) return;
    host.innerHTML = '<div class="deck-vault-tools">' +
      '<span>임시저장은 30일 뒤 자동 삭제 · 📌 영구 저장하면 계속 보관</span></div>' + vaultRowsHtml();
    host.querySelectorAll("[data-deck-vault-open]").forEach(function (b) { b.onclick = function () { openVaultItem(Number(b.dataset.deckVaultOpen)); }; });
    host.querySelectorAll("[data-deck-vault-perm]").forEach(function (b) { b.onclick = function () { saveVaultItemPermanent(Number(b.dataset.deckVaultPerm)); }; });
    host.querySelectorAll("[data-deck-vault-del]").forEach(function (b) { b.onclick = function () { deleteVaultItem(Number(b.dataset.deckVaultDel)); }; });
  }
  function openVaultItem(id) {
    var item = S.vault.items.filter(function (x) { return Number(x.id) === Number(id); })[0];
    if (!item) return;
    var pl = item.payload || {};
    if (!vaultItemIsDeck(item)) {
      /* 이전(.23) 분석 리포트 형식은 기존 ReportUI 모달로 연다 */
      if (global.ReportUI && pl.target && global.ReportUI.targets && global.ReportUI.targets[pl.target]) {
        try { onModalClose(); } catch (e) {}
        try {
          global.ReportUI.open({
            listing: Object.assign({ address: item.address || "", title: item.address || "", extra_json: {} }, pl.listing || {}),
            target: pl.target, inputs: pl.inputs || {}, storageId: item.id, pnu: item.pnu || pnuOf(), autoPreview: true, reg: pl.reg || null,
          });
          return;
        } catch (e) {}
      }
      toast("이전 형식의 리포트는 현재 창에서 열 수 없어요."); return;
    }
    S.purpose = pl.purpose || item.target_type || "";
    S.target = normTarget(pl.target);
    S.purposes = (Array.isArray(pl.purposes) && pl.purposes.length) ? pl.purposes.slice() : (S.purpose ? [S.purpose] : []);
    S.askMan = Number(pl.askMan) > 0 ? Number(pl.askMan) : null;
    S.inputs = {};
    if (pl.inputsMap && typeof pl.inputsMap === "object") { try { S.inputs = JSON.parse(JSON.stringify(pl.inputsMap)); } catch (eVM) { S.inputs = {}; } }
    if (S.purpose && !S.inputs[S.purpose]) S.inputs[S.purpose] = Object.assign({}, pl.inputs || {});
    S.storageId = item.id; S.savedAt = 0; S.tab = "purpose"; S.compareShown = false;
    S.preview = { busy: false, ready: false, slidesHtml: "", err: "", capture: null, pages: 0 };
    if (!S.D) { S.D = buildD(); }
    if (S.purpose && S.D && S.inputs[S.purpose]) {
      if (S.purpose === "rebuild" && S.cases == null) S.cases = DeckCalc.recommendCases(S.D, { target: S.target });
      S.step = 2;
    } else S.step = 1;
    destroyViewer();
    render(true);
    try { updateVaultCount(); } catch (eUV) {}
    toast("보관함에서 리포트를 불러왔어요.");
  }
  function registerVaultItem(id) {
    var item = S.vault.items.filter(function (x) { return Number(x.id) === Number(id); })[0];
    if (!item) return;
    var opts = { address: item.address || "", pnu: item.pnu || "", reportId: item.id, payload: item.payload || {} };
    if (typeof H.openAddListing === "function") { try { H.openAddListing(opts); return; } catch (e) {} }
    var qs = "manager?add=1&addr=" + encodeURIComponent(opts.address) + "&pnu=" + encodeURIComponent(opts.pnu) + "&report=" + encodeURIComponent(opts.reportId);
    var w = global.open(qs, "bibi_manager"); if (!w) { try { global.location.href = qs; } catch (e) {} }
  }
  /* [2026.12.31.12] .58 5번 — 📌 영구 저장: PATCH expires_at = NULL (만료 해제) → `영구 저장됨` 배지 */
  function saveVaultItemPermanent(id) {
    var item = null;
    (S.vault.items || []).forEach(function (x) { if (Number(x.id) === Number(id)) item = x; });
    if (!item) return;
    apiJson("api/analysis_reports/" + id, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expires_at: null }) }).then(function (res) {
      if (!res || !res.ok) { toast((res && res.error) || "영구 저장에 실패했어요."); return; }
      item.expires_at = null;
      if (res.report && typeof res.report === "object") { try { Object.assign(item, res.report); item.expires_at = null; } catch (e) {} }
      renderVaultArea();
      toast("📌 영구 저장했어요 — 만료 없이 계속 보관합니다.");
    });
  }
  function deleteVaultItem(id) {
    confirmDlg("이 리포트를 보관함에서 삭제할까요? 삭제하면 되돌릴 수 없어요.", { title: "리포트 삭제", okText: "삭제", cancelText: "취소", danger: true }).then(function (ok) {
      if (!ok) return;
      return apiJson("api/analysis_reports/" + id, { method: "DELETE" }).then(function (res) {
        if (!res || !res.ok) { toast((res && res.error) || "삭제에 실패했어요."); return; }
        if (Number(S.storageId) === Number(id)) { S.storageId = null; renderBar(); }
        toast("리포트를 보관함에서 삭제했어요.");
        return loadVault();
      });
    });
  }
  function snapshotListing() {
    var it = (typeof H.listingOf === "function" ? H.listingOf(S.p) : null) || {};
    return it;
  }
  function regCompact() {
    if (S.target === "cobroker" || !S.regSummary) return null;
    var r = S.regSummary;
    try {
      return JSON.parse(JSON.stringify({
        owner: r.owner || {}, owners: r.owners || [], cautions: (r.cautions || []).filter(function (c) { return c && !c.cancelled; }),
        mortgages: (r.mortgages || []).filter(function (m) { return m && !m.cancelled; }), max_claim_total: Number(r.max_claim_total || 0),
        viewed_at: r.viewed_at || "", property_kind: r.property_kind || "", warnings: r.warnings || [], parsed: !!r.parsed,
      }));
    } catch (e) { return null; }
  }
  function storeTemp() {
    if (!S.D) { toast("분석 자료를 불러오는 중이에요. 잠시 후 다시 시도해 주세요."); return; }
    if (!S.purpose) { toast("목적을 먼저 선택해 주세요."); return; }
    var pnu = pnuOf();
    if (!/^\d{19}$/.test(pnu)) { toast("임시저장할 수 없어요 — 필지번호(PNU)를 확인하지 못했어요."); return; }
    var pl = snapshotListing();
    if (S.target === "cobroker") pl = DeckCalc.sanitizeForCobroker(pl);
    var payload = {
      mode: "deck", purpose: S.purpose, target: S.target, purposes: (S.purposes || []).slice(), askMan: S.askMan || null,
      inputs: JSON.parse(JSON.stringify(S.inputs[S.purpose] || {})),
      inputsMap: (function () { var m = {}; (S.purposes || []).forEach(function (k) { if (S.inputs[k]) { try { m[k] = JSON.parse(JSON.stringify(S.inputs[k])); } catch (eS) {} } }); return m; })(),
      listing: pl, reg: regCompact(),
    };
    var body = {
      pnu: pnu, address: S.D.address || (S.p && S.p.jibun) || "", target_type: S.purpose,
      title: (S.D.address || "") + " · " + purposeName(S.purpose), payload: payload,
    };
    var url = S.storageId ? ("api/analysis_reports/" + S.storageId) : "api/analysis_reports";
    var method = S.storageId ? "PATCH" : "POST";
    apiJson(url, { method: method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (res) {
      if (!res || !res.ok || !res.report) { toast((res && res.error) || "임시저장에 실패했어요."); return; }
      S.storageId = res.report.id; S.savedAt = Date.now();
      renderBar();
      /* [2026.12.31.12] .58 5번 — 임시저장 직후 보관함 목록·헤더 `📁 보관함 N` 숫자 갱신 */
      try { loadVault(); } catch (eVL) {}
      /* [2026.12.31.12] .58 7번 — 완료 메시지는 한 줄로 통일(개발 용어 SQLite·Supabase·테이블 미생성 삭제) */
      toast("임시저장했어요 (30일 보관)");
    });
  }

  /* ── 1단계 렌더 ── */
  function parcelLineHtml() {
    var D = S.D;
    if (!D) {
      var p = S.p || {};
      return '<span class="pin">📍</span><span><b>' + esc(p.jibun || "") + '</b> <span class="muted">· ' + esc(p.propKind || "유형 확인 중") + ' · 자료를 불러오는 중…</span></span>';
    }
    var bits = [];
    if (D.propKind) bits.push(esc(D.propKind));
    if (D.landAreaM2 > 0) bits.push(areaLabel("대지", D.landAreaM2));
    if (D.zone) bits.push(esc(D.zone));
    if (D.estTotalMan > 0) bits.push("추정시세 <b>" + fmtMan(D.estTotalMan) + "원</b>");
    return '<span class="pin">📍</span><span><b>' + esc(D.address || (S.p && S.p.jibun) || "") + '</b>' + (bits.length ? ' <span class="sep">·</span> <span class="muted">' + bits.join(" · ") + "</span>" : "") + "</span>";
  }
  function stepbarHtml(active) {
    var st = function (n, label) {
      var cls = n === active ? "st on" : (n < active ? "st done" : "st");
      return '<span class="' + cls + '">' + (n < active ? "✓ " : n + " ") + label + "</span>";
    };
    return '<div class="deck-stepbar no-print">' + st(1, "대상자 · 목적") + '<span class="arrow">›</span>' + st(2, "목적별 분석") + '<span class="arrow">›</span>' + st(3, "통합 리포트") + "</div>";
  }
  function renderStep1() {
    var D = S.D;
    var ftype = D ? feasibilityTypeOf(D) : "";
    /* [2026.12.31.12] .58 6번 — 상단 중복 제거: 제목(모달 헤더 1곳) 밖의 주소·핀 요약 영역과 `대상자·목적` 탭 버튼 삭제.
       `✨ 신규 분석` · `📁 보관함 N` 두 버튼은 모달 헤더 오른쪽(최대화·× 옆)에 배치(applyDeckChrome). */
    var html = '<div class="deck-step" data-deck-step="1">';
    html += stepbarHtml(1);
    if (S.tab === "vault") {
      html += '<div id="deckVaultArea"></div></div>';
      return html;
    }
    /* [2026.12.30.2] 37번 — ① 대상자(주인/매수인) → ② 가능한 목적 전체 자동 체크 → 빼고 싶은 것만 해제 */
    html += '<div class="deck-sec-title" id="deckTargetTitle">① 누구에게 보여 줄까요? ' + tipBtnHtml("target", "대상자 설명") + '</div>';
    html += '<div class="deck-targets deck-targets-first" id="deckTargets">';
    TARGETS.forEach(function (t) {
      var on = normTarget(S.target) === t.k;
      html += '<button type="button" class="deck-pill' + (on ? " on" : "") + '" data-deck-target="' + t.k + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(t.nm) + '</button>';
    });
    html += '</div>';
    html += '<div class="deck-sec-title deck-sec-title-purpose" id="deckPurposeTitle">② 이 필지로 무엇을 하려는 건가요? ' + tipBtnHtml("purpose", "목적 선택 설명") + '</div>';
    var typeList = D ? DeckCalc.purposesForTypeTarget(ftype, normTarget(S.target)) : [];
    html += '<div class="deck-purpose-grid deck-purpose-grid-new" id="deckPurposeGrid">';
    typeList.forEach(function (k) {
      var p = PURPOSE_MAP[k] || { k: k, icon: "📊", nm: k };
      var on = (S.purposes || []).indexOf(k) >= 0;
      /* [2027.01.01.16] .82 2번 B안 — 15년 미만 신축급 건물 연식 안내 배지(철거·신축: 기본 해제 · 리모델링: 용도변경/주택법 제한) */
      var ageB = DeckCalc.purposeAgeBadge(k, D);
      /* [2027.01.01.17] .83 3번 — 큰 노란 알약 삭제 → 제목 옆 공용 ? 버튼(PC 호버·핀 고정·텍스트 복사, 모바일 탭)으로 통일.
         카드는 div[role=button] 으로 바꿔 안에 진짜 <button class=deck-tip-btn> 을 넣는다(중첩 button 금지).
         root 클릭 핸들러가 [data-deck-tip] 을 [data-deck-purpose] 보다 먼저 처리하고 return → ? 클릭으로 카드가 토글되지 않는다. */
      html += '<div role="button" tabindex="0" class="deck-purpose-btn' + (on ? " on" : "") + '" data-deck-purpose="' + k + '" aria-pressed="' + (on ? "true" : "false") + '">' +
        '<span class="chk">✓</span><span class="ico" aria-hidden="true">' + p.icon + '</span>' +
        '<span class="nm-row"><span class="nm">' + esc(purposeLabel(k, D)) + '</span>' +
        (ageB ? '<button type="button" class="deck-tip-btn deck-purpose-tip" data-age-tip="' + esc(k) + '" data-deck-tip="age:' + esc(k) + '" aria-label="' + esc(ageB.text) + '" aria-expanded="false">?</button>' : '') +
        '</span><span class="sub">' + esc(purposeSub(k, D)) + '</span></div>';
    });
    if (!D) html += '<div class="deck-loading">필지 유형을 확인하는 중…</div>';
    html += '</div>';
    if (D && (S.purposes || []).length === 0) html += '<div class="deck-note warn" id="deckPurposeMinNote">⚠ 최소 1개 이상 목적을 선택해 주세요.</div>';
    if (D) {
      /* [2027.01.01.6] .72 13번 — 1단계 목적 카드 아래 안내 요소 삭제 */
    }
    html += '</div>';
    return html;
  }
  function compareHtml() {
    if (!S.D) return '<div class="deck-loading">3가지 전략을 비교하려면 토지이용계획·추정시세 자료를 불러와야 해요. 잠시만 기다려 주세요…</div>';
    if (!S.D.hasPlan && pnuOf()) {
      return '<div class="deck-loading">토지이용계획(건폐율·용적률·신축비)을 불러오는 중…</div>';
    }
    var cmp;
    try { cmp = DeckCalc.compare3(S.D, { regOwners: S.regOwners, target: S.target }); } catch (e) { return '<div class="deck-loading err">비교 계산 중 오류: ' + esc(e.message || e) + "</div>"; }
    var html = '<div class="deck-cmp-grid">';
    cmp.cards.forEach(function (c) {
      html += '<div class="deck-cmp-card ' + c.cls + '" data-cmp-card="' + c.key + '">' +
        '<div class="deck-cmp-head"><span class="ico">' + c.icon + '</span>' + esc(c.title) + '</div>' +
        '<div class="deck-cmp-big ' + (c.bigCls || "") + '">' + esc(c.headline) + '<span class="u">' + esc(c.unit) + '</span></div>' +
        '<div class="deck-cmp-sub">' + esc(c.sub) + '</div>' +
        '<div class="deck-cmp-rows">' + c.rows.map(function (r) { return '<div class="r"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>'; }).join("") + '</div>' +
        '<button type="button" class="deck-btn sm primary go" data-deck-goto="' + c.go + '">이 안 자세히 보기 →</button>' +
        '</div>';
    });
    html += '</div>';
    /* 3칸 비교 막대 차트 */
    var vals = cmp.chartValues || [];
    var maxAbs = Math.max(1, Math.max.apply(null, vals.map(function (v) { return Math.abs(Number(v) || 0); })));
    var W = 760, H = 130, padL = 120, padR = 20, barH = 20, gap = 14;
    var rows = "";
    vals.forEach(function (v, i) {
      var y = 8 + i * (barH + gap);
      var w = Math.max(2, Math.round(Math.abs(Number(v) || 0) / maxAbs * (W - padL - padR - 70)));
      var col = ["#64748b", "#2563eb", "#c9a227"][i];
      rows += '<text x="0" y="' + (y + 14) + '" font-size="11" font-weight="800" fill="#334155">' + esc(cmp.chartLabels[i]) + '</text>' +
        '<rect x="' + padL + '" y="' + y + '" width="' + w + '" height="' + barH + '" rx="4" fill="' + col + '"/>' +
        '<text x="' + (padL + w + 6) + '" y="' + (y + 14) + '" font-size="11" font-weight="900" fill="#132a44">' + esc(fmtMan(v)) + '원</text>';
    });
    var _cmpPL = cmp.rebuild ? rebuildProfitLabels(cmp.rebuild, rebuildSaleLabelMode(cmp.rebuild)) : null;
    html += '<div class="deck-cmp-chart"><div class="t">한눈에 비교 — 실수령 현금 · 순이익 · ' + ((_cmpPL && _cmpPL.owner) ? "신축 회수 현금" : "개발이익") + ' (만원 기준 자동 계산) ' + tipBtnHtml("compareNote", "한눈에 비교 안내 보기") + '</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="매도·리모델링·신축 3칸 비교 막대 차트">' + rows + '</svg></div>';
    return html;
  }
  function renderStep1Patch() {
    var host = document.querySelector(".deck-root .deck-step[data-deck-step='1']");
    if (!host) { render(); return; }
    var cw = document.getElementById("deckCompareWrap"); if (cw) cw.innerHTML = (S.purpose === "compare" || S.compareShown) ? compareHtml() : "";
    /* [2026.12.31.9] .55 핫픽스 — 1단계 클릭·입력은 ensureGlobalBindings() 의 #infoModal 루트 위임으로 처리된다.
       (분리·개편 때 삭제된 1단계 전용 바인딩 호출이 남아 데이터 지연 도착 시 ReferenceError 가 났다) */
  }

  /* ── 2단계 입력 필드 정의 ── */
  var FIELD_DEFS = {
    rebuild: [
      { k: "floors", label: "층수", sub: "3D·연면적 반영", type: "num", step: 1, min: 1, max: 20 },
      { k: "floorHeightM", label: "기준층 층고", unit: "m", sub: "1층은 용도별 자동 +", type: "num", step: 0.1, min: 2.4, max: 6 },
      { k: "months", label: "공사기간", unit: "개월", type: "num", step: 1, min: 1, max: 60 },
      { k: "demolitionMan", label: "철거비", unit: "만원", sub: "기존 건물 연면적 기준", type: "money" },
      { k: "constructionMan", label: "신축비", unit: "만원", sub: "연면적 × 평당 단가", type: "money" },
      { k: "designPct", label: "설계·인허가", unit: "%", sub: "신축비 대비", type: "num", step: 0.1 },
      { k: "contingencyPct", label: "예비비", unit: "%", sub: "신축비 대비", type: "num", step: 0.1 },
      { k: "landLoanLtv", label: "토지대출 비율", unit: "%", sub: "토지 추정시세·반영 토지가 기준", type: "num", step: 1, min: 0, max: 100 },
      { k: "landLoanRate", label: "토지대출 금리", unit: "연 %", type: "num", step: 0.01 },
      { k: "bldLoanRatio", label: "건축대출 비율", unit: "%", sub: "신축비 기준", type: "num", step: 1, min: 0, max: 100 },
      { k: "bldLoanRate", label: "건축대출 금리", unit: "연 %", type: "num", step: 0.01 }, 
      { k: "saleValueMan", label: "예상 매각가", unit: "만원", sub: "완공 후 통매매", type: "money" },
      { k: "monthlyRentMan", label: "예상 월세", unit: "만원/월", sub: "완공 후 임대", type: "money" },
      { k: "depositMan", label: "예상 보증금", unit: "만원", type: "money" },
      { k: "parkingMode", label: "주차 배치", sub: "주차장법 별표1 법정대수", type: "select", options: PARKING_MODES },
      { k: "underParkingUnitMan", label: "지하주차 단가", unit: "만원/대", sub: "지하주차장 선택 시", type: "money" },
      { k: "mechParkingUnitMan", label: "기계식 주차 단가", unit: "만원/대", sub: "기계식 선택 시", type: "money" },
    ],
    remodel: [
      { k: "areaPyeong", label: "기존 연면적", unit: "평", sub: "기존 건물 연면적 — 증축 면적의 기준", type: "num", step: 0.1 },
      { k: "costPerPyeong", label: "기존 수리비 단가", unit: "만원/평", sub: "리모델링(수선) 참고 단가", type: "num", step: 1 },
      { k: "repairMan", label: "총 수리비", unit: "만원", sub: "직접 수정 가능", type: "money" },
      { k: "months", label: "공사기간", unit: "개월", type: "num", step: 1 },
      { k: "loanMan", label: "리모델링 대출", unit: "만원", sub: "수리비+증축비의 40% 자동(직접 수정 시 고정)", type: "money" },
      { k: "loanRate", label: "대출 금리", unit: "연 %", type: "num", step: 0.01 },
      { k: "valueUpliftPct", label: "가치 상승률", unit: "%", sub: "추정시세 대비(기존 면적)", type: "num", step: 0.1 },
      { k: "rentBeforeMan", label: "현재 월세", unit: "만원/월", sub: "주변 시세 기반", type: "money" },
      { k: "rentUpliftPct", label: "월세 인상률", unit: "%", type: "num", step: 0.1 },
    ],
    buyhold: [
      { k: "priceMan", label: "매입가", unit: "만원", sub: "기본 추정시세", type: "money" },
      { k: "ltvPct", label: "LTV", unit: "%", type: "num", step: 1 },
      { k: "loanMan", label: "대출금", unit: "만원", type: "money" },
      { k: "loanRate", label: "대출 금리", unit: "연 %", type: "num", step: 0.01 },
      { k: "termYears", label: "대출 기간", unit: "년", type: "num", step: 1 },
      { k: "depositMan", label: "임차 보증금", unit: "만원", type: "money" },
      { k: "monthlyRentMan", label: "월세", unit: "만원/월", type: "money" },
      { k: "vacancyPct", label: "공실률", unit: "%", type: "num", step: 0.1 },
      { k: "opexPct", label: "운영비율", unit: "%", sub: "수선·관리·세금", type: "num", step: 0.1 },
      { k: "holdYears", label: "보유 기간", unit: "년", type: "num", step: 1 },
      { k: "houseCount", label: "주택 수", sub: "취득세 주택 수", type: "select", options: [{ v: "1", l: "1주택" }, { v: "2", l: "2주택" }, { v: "3", l: "3주택 이상" }] },
      { k: "miscCostMan", label: "기타 취득비", unit: "만원", type: "money" },
    ],
    flip: [
      { k: "buyPriceMan", label: "매입가", unit: "만원", type: "money" },
      { k: "sellPriceMan", label: "매도가", unit: "만원", type: "money" },
      { k: "holdMonths", label: "보유 기간", unit: "개월", type: "num", step: 1 },
      { k: "ltvPct", label: "LTV", unit: "%", type: "num", step: 1 },
      { k: "loanMan", label: "대출금", unit: "만원", type: "money" },
      { k: "loanRate", label: "대출 금리", unit: "연 %", type: "num", step: 0.01 },
      { k: "holdingCostMonthlyMan", label: "월 보유비용", unit: "만원/월", sub: "보유세·유지비", type: "money" },
      { k: "miscMan", label: "기타 비용", unit: "만원", type: "money" },
    ],
    live: [
      { k: "priceMan", label: "매입가", unit: "만원", type: "money" },
      { k: "loanMan", label: "대출금", unit: "만원", type: "money" },
      { k: "loanRate", label: "대출 금리", unit: "연 %", type: "num", step: 0.01 },
      { k: "termYears", label: "상환 기간", unit: "년", type: "num", step: 1 },
      { k: "ltvPct", label: "LTV 한도", unit: "%", type: "num", step: 1 },
      { k: "annualIncomeMan", label: "연소득", unit: "만원", sub: "DSR 계산용", type: "money" },
      { k: "existingMonthlyDebtMan", label: "기존 월 상환액", unit: "만원/월", type: "money" },
      { k: "dsrPct", label: "DSR 한도", unit: "%", type: "num", step: 1 },
      { k: "acqKind", label: "부동산 유형", type: "select", options: [{ v: "아파트", l: "아파트" }, { v: "연립·다세대", l: "연립·다세대" }, { v: "단독주택", l: "단독주택" }, { v: "오피스텔", l: "오피스텔" }, { v: "상업·업무", l: "상업·업무" }, { v: "토지", l: "토지" }] },
      { k: "houseCount", label: "주택 수", type: "select", options: [{ v: "1", l: "1주택" }, { v: "2", l: "2주택" }, { v: "3", l: "3주택 이상" }] },
      { k: "legalFeeMan", label: "법무·인지세", unit: "만원", type: "money" },
      { k: "brokerMan", label: "중개보수", unit: "만원", type: "money" },
      { k: "movingRepairMan", label: "이사·수리비", unit: "만원", type: "money" },
      { k: "monthlyLivingCostMan", label: "월 주거비", unit: "만원/월", sub: "관리비·재산세 등", type: "money" },
    ],
    startup: [
      { k: "areaPyeong", label: "점포 면적", unit: "평", type: "num", step: 0.1 },
      { k: "depositMan", label: "보증금", unit: "만원", type: "money" },
      { k: "premiumMan", label: "권리금", unit: "만원", type: "money" },
      { k: "interiorPerPyeongMan", label: "인테리어 단가", unit: "만원/평", type: "num", step: 1 },
      { k: "equipmentMan", label: "시설·집기", unit: "만원", type: "money" },
      { k: "reserveMonths", label: "예비비", sub: "월 고정비 × 개월", type: "num", step: 1 },
      { k: "monthlyRentMan", label: "월세", unit: "만원/월", type: "money" },
      { k: "mgmtMan", label: "관리비", unit: "만원/월", type: "money" },
      { k: "laborMan", label: "인건비", unit: "만원/월", type: "money" },
      { k: "utilitiesMan", label: "공과금", unit: "만원/월", type: "money" },
      { k: "otherFixedMan", label: "기타 고정비", unit: "만원/월", type: "money" },
      { k: "cogsPct", label: "원가율", unit: "%", sub: "매출 대비", type: "num", step: 0.1 },
      { k: "cardFeePct", label: "카드 수수료율", unit: "%", type: "num", step: 0.1 },
      { k: "avgTicketMan", label: "평균 객단가", unit: "만원", type: "num", step: 0.1 },
      { k: "openDays", label: "월 영업일수", unit: "일", type: "num", step: 1 },
      { k: "targetMonthlySalesMan", label: "목표 월매출", unit: "만원", sub: "0 이면 손익분기×1.25", type: "money" },
    ],
    /* [2026.12.30.4] .39 — 취득가액·취득일·양도일·필요경비(양도세 전용) 입력 칸 제거 → [상세 계산] 세금 팝업(openTaxCalcModal)에서 계산해 반영 */
    sell: [
      { k: "salePriceMan", label: "매도가", unit: "만원", sub: "기본 추정시세 · 주인 호가 우선", type: "money" },
      { k: "loanBalanceMan", label: "대출 잔액", unit: "만원", sub: "매도 시 상환액", type: "money" },
      { k: "otherCostMan", label: "기타 비용", unit: "만원", type: "money" },
      /* [2027.01.01.5] .71 — 2027-01-01 시행 소득세법 양도세 개정 반영 입력값 */
      { k: "transferHouseCount", label: "양도 당시 주택 수", sub: "2027년 중과 완화 2주택 +5%p·3주택↑ +10%p", type: "select", options: [{ v: "1", l: "1주택" }, { v: "2", l: "2주택" }, { v: "3", l: "3주택 이상" }] },
      { k: "transferAdjusted", label: "조정대상지역 주택", type: "select", options: [{ v: "0", l: "아니오" }, { v: "1", l: "예" }] },
      { k: "transferResideYears", label: "1세대 1주택 거주연수", unit: "년", sub: "거주 10년↑·양도가액 30억 이하 → 기본공제 2,500만원", type: "num", step: 1, min: 0, max: 50 },
    ],
  };
  /* [2027.01.01.6] .72 21·22번 — 매도 정산 주택 전용 입력 3칸(주택일 때만): 한 줄 정렬 + 주택 수 라디오 세그먼트 + 조정대상지역 체크박스 */
  var SELL_HOUSE_TAX_KEYS = ["transferHouseCount", "transferAdjusted", "transferResideYears"];
  function sellHouseTaxRowHtml() {
    var cur = inp("sell");
    var hc = String(cur.transferHouseCount == null ? "1" : cur.transferHouseCount);
    var adj = (String(cur.transferAdjusted) === "1" || cur.transferAdjusted === true);
    var yrs = cur.transferResideYears != null ? cur.transferResideYears : "";
    var opts = [["1", "1주택"], ["2", "2주택"], ["3", "3주택 이상"]].map(function (o) {
      return '<label class="deck-seg-opt' + (hc === o[0] ? " on" : "") + '"><input type="radio" name="deckSellHouseCount" value="' + o[0] + '" data-deck-radio="transferHouseCount" data-pk="sell"' + (hc === o[0] ? " checked" : "") + '><span>' + o[1] + '</span></label>';
    }).join("");
    return '<div class="deck-sell-taxrow" id="deckSellTaxRow">' +
      '<div class="deck-sell-taxcell deck-sell-taxcell-count"><span class="deck-sell-taxlbl">양도 당시 주택 수</span><div class="deck-seg-radio" role="radiogroup" aria-label="양도 당시 주택 수">' + opts + '</div></div>' +
      '<label class="deck-sell-taxcell deck-sell-chk"><input type="checkbox" data-deck-check="transferAdjusted" data-pk="sell"' + (adj ? " checked" : "") + '><span>조정대상지역 주택</span></label>' +
      '<label class="deck-sell-taxcell deck-assump-cell"><span>1세대 1주택 거주연수 <small>(년)</small></span><input type="number" inputmode="numeric" step="1" min="0" max="50" data-deck-field="transferResideYears" data-pk="sell" data-fkind="num" id="deckSellResideYears" value="' + esc(String(yrs)) + '"></label>' +
      '<span class="deck-sell-taxnote">※ 주택에만 적용(2027년 기준) — 거주 10년↑·양도가액 30억 이하 1세대 1주택은 기본공제 2,500만원</span>' +
    '</div>';
  }

  function fieldValue(purpose, k) {
    var v = inp(purpose)[k];
    return v === undefined || v === null ? "" : v;
  }
  function fieldHtml(purpose, f) {
    var v = fieldValue(purpose, f.k);
    var label = '<span>' + esc(f.label) + (f.unit ? ' <small>' + esc(f.unit) + '</small>' : '') + (f.sub ? ' <small>· ' + esc(f.sub) + '</small>' : '') + '</span>';
    var ctrl;
    if (f.type === "select") {
      ctrl = '<select data-deck-field="' + esc(f.k) + '" data-pk="' + purpose + '" data-fkind="select">' + (f.options || []).map(function (o) {
        return '<option value="' + esc(o.v) + '"' + (String(v) === String(o.v) ? " selected" : "") + '>' + esc(o.l) + '</option>';
      }).join("") + '</select>';
    } else if (f.type === "date") {
      ctrl = '<input type="date" data-deck-field="' + esc(f.k) + '" data-pk="' + purpose + '" data-fkind="date" value="' + esc(String(v || "").slice(0, 10)) + '">';
    } else if (f.type === "money") {
      ctrl = '<input type="text" inputmode="numeric" autocomplete="off" data-deck-field="' + esc(f.k) + '" data-pk="' + purpose + '" data-fkind="money" value="' + esc(fmtCommaInput(v)) + '">';
    } else if (f.type === "num") {
      ctrl = '<input type="number" inputmode="decimal" step="' + (f.step || "any") + '" ' + (f.min != null ? 'min="' + f.min + '" ' : "") + (f.max != null ? 'max="' + f.max + '" ' : "") + 'data-deck-field="' + esc(f.k) + '" data-pk="' + purpose + '" data-fkind="num" value="' + esc(String(v)) + '">';
    } else {
      ctrl = '<input type="text" autocomplete="off" data-deck-field="' + esc(f.k) + '" data-pk="' + purpose + '" value="' + esc(String(v)) + '">';
    }
    return '<label class="deck-field' + (f.full ? " full" : "") + '">' + label + ctrl + '</label>';
  }
  function fmtCommaInput(v) {
    if (v === "" || v == null) return "";
    var s = String(v).replace(/,/g, "");
    var n = Number(s);
    if (!isFinite(n)) return s;
    var neg = n < 0; n = Math.abs(n);
    var parts = String(n).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + parts.join(".");
  }
  function fieldsHtml(purpose, defs) {
    return '<div class="deck-fields">' + (defs || FIELD_DEFS[purpose] || []).map(function (f) { return fieldHtml(purpose, f); }).join("") + '</div>';
  }

  function kpiHtml(items) {
    return '<div class="deck-kpis n' + (items || []).length + '">' + items.map(function (x) {
      return '<div class="deck-kpi"><div class="k">' + x.k + '</div><div class="v ' + (x.cls || "") + '">' + x.v + '</div>' + (x.s ? '<div class="s">' + x.s + '</div>' : "") + '</div>';
    }).join("") + '</div>';
  }
  function calcRows(items) {
    return '<div class="deck-calc-out">' + items.map(function (r) {
      if (r.sec) return '<div class="deck-calc-sec' + (r.secCls ? ' ' + r.secCls : '') + '">' + r.sec + '</div>';
      /* [2026.12.31.13] .59 7번 — basisInline: 보조 문구를 제목 바로 옆 같은 줄에 붙인다(아랫줄로 넘기지 않음) */
      var inlineBasis = (r.basisInline && r.basis) ? ' <span class="deck-cost-sub-inline">' + r.basis + '</span>' : '';
      return '<div class="deck-calc-row ' + (r.cls || "") + (inlineBasis ? " has-inline-basis" : "") + '"><span>' + r.k + inlineBasis + (r.tip ? ' ' + tipBtnHtml(r.tip, "산정 근거 보기") : '') + '</span><b class="v">' + r.v + '</b></div>' +
        ((r.basis && !r.basisInline) ? '<div class="deck-calc-basis"' + (r.basisId ? ' id="' + r.basisId + '"' : '') + '>' + r.basis + '</div>' : "");
    }).join("") + '</div>';
  }
  /* [2027.01.01.13] .79 1번 — 층수별 연면적 단일 출처(화면 층수 ± · 추천 층수 스캔 공용) */
  function rebuildGfaFor(D, c, ins, floors) {
    if (!c) return 0;
    /* [2026.12.30.9] .44 — 2번: 층수 조절 시 최대 용적률 고정 방식(법정 건폐율·용적률) + 일조권 후퇴를 반영한 실제 연면적.
       calcRebuild 와 같은 parkingPlan 계산을 써서 화면 숫자가 한 값으로 맞는다 */
    var insF = {};
    Object.keys(ins || {}).forEach(function (k) { insF[k] = ins[k]; });
    insF.floors = Math.max(1, Math.round(floors || c.floors));
    var pp = parkingPlan(D, c, insF);
    return pp && pp.gfaM2 ? pp.gfaM2 : 0;
  }
  function rebuildGfa(D, cases, caseKey, floors) {
    var c = null;
    for (var i = 0; i < (cases || []).length; i++) if (cases[i].key === caseKey) c = cases[i];
    if (!c) c = (cases || [])[0];
    var ins = (typeof S !== "undefined" && S.inputs && S.inputs.rebuild) ? S.inputs.rebuild : {};
    return rebuildGfaFor(D, c, ins, floors);
  }

  /* ── 목적별 출력 HTML ── */
  function outRebuild() {
    var D = S.D;
    var ins = inp("rebuild");
    var r = DeckCalc.calcRebuild(ins, D, S.cases);
    var isNbh = /근린생활|근생/.test(r.name || "");
    var isOwnerSide = (normTarget(S.target) === "owner");
    /* [2026.12.29.7] 나대지 — 기존 건물이 없으면 철거(비) 항목을 노출하지 않는다 */
    var hasBld = !!(D.bld && D.bld.exists && Number(D.bld.totArea) > 0);
    var costSub = hasBld ? "철거+신축+설계+예비비+이자" : "신축+설계+예비비+이자";
    /* [2026.12.30.7] .42 — 2번: 토지비 포함/제외 토글 통째로 제거 — 주인은 항상 제외, 매수인은 항상 포함 */
    var landToggle = '';
    /* [2026.12.30.10] .45 — 6번: 신축/철거·신축 KPI 카드 4개 순서·내용 변경
       총사업비 → 예상 매각가 → 개발이익 → 예상 보증금 / 월세 (예상 월세·개발이익 위치 교체 + 보증금/월세 함께 표시) */
    /* ══ [2026.12.31.5] .51 — 8번: 분양형(다세대주택 등 구분분양) KPI 4장 개편 ══
       분양형: 총사업비 · 예상 총분양가 · 예상 분양 수익(ROE·이익률) · 예상 세대수 / 평당 분양가
       임대형(다가구주택 · 통건물 상가): 총사업비 · 예상 매각가 · 개발이익 · 예상 보증금 / 월세 유지 */
    var _hhK = r.households || null;
    var _isSaleKpi = rebuildSaleKpiMode(r);
    /* [2027.01.01.3] .69 — 주인(!includeLand): profitMan='매각 후(분양 후) 회수 현금' · compareDiffMan='실제 순이익'(단일 헬퍼) */
    var _pl = rebuildProfitLabels(r, _isSaleKpi);
    /* [2027.01.01.4] .70 — #deckSellNowCompare(참고 비교 줄) 삭제 · KPI 3번째 카드 = 매각/분양 시 실제 순이익(주인) · 임대 = 실제 순수익률(세전) */
    var _kpiProfitVal = _pl.owner ? _pl.realNetProfitMan : r.profitMan;
    var rebuildKpis;
    if (_isSaleKpi) {
      var _saleUnitPy2 = Number(_hhK.saleUnitManPy) || (r.saleValueMan > 0 && r.gfaPyeong > 0 ? round1(r.saleValueMan / r.gfaPyeong) : 0);
      /* [2027.01.01.8] .74 17번 — 전체 전용 X평 중 세대에 배정된 Y평(N세대) 기준임을 부제에 병기 */
      var _hhAreaNote = "";
      try {
        var _fpH = DeckCalc.floorProgram(D, S.cases.filter(function (x) { return x.key === ins.caseKey; })[0] || S.cases[0], ins, r);
        if (Number(_hhK.exclM2) > 0) {
          var _hsK = houseAreaSummary(r, _fpH);
          if (_hsK && _hsK.totalExclM2 > 0) _hhAreaNote = " · 전체 전용 " + comma(_hsK.totalPyeong) + "평 중 " + comma(_hsK.usedPyeong) + "평(" + _hhK.total + "세대) 기준";
        }
      } catch (eHA) {}
      rebuildKpis = [
        { k: "총사업비", v: fmtMan(r.totalProjectCostMan) + '<span class="deck-kpi-unit">원</span>', s: "토지 " + (r.includeLand ? (r.landAskApplied ? "주인 호가 반영" : "포함") : "제외") + " · " + costSub, cls: "" },
        { k: "예상 총분양가", v: r.saleValueMan > 0 ? fmtMan(r.saleValueMan) + '<span class="deck-kpi-unit">원</span>' : "표본 부족",
          s: "세대별 분양가 합계 — " + _hhK.total + "세대 × 세대별 " + (_hhK.perHouseholdSaleMan > 0 ? fmtMan(_hhK.perHouseholdSaleMan) + "원" : "-") + " (세대당 " + houseUnitAreaText(_hhK) + " · " + (_hhK.autoFit ? "자동 맞춤 평형" : _hhK.typeName) + ")" + _hhAreaNote, cls: "gold" },
        { k: _pl.profitKpi, v: _kpiProfitVal != null ? fmtMan(_kpiProfitVal) + '<span class="deck-kpi-unit">원</span>' : "-", s: _pl.owner ? _pl.profitKpiSub : (r.roePct != null ? "ROE " + r.roePct + "% · 이익률 " + r.marginPct + "%" : "분양가 입력 시 산출"), cls: _pl.profitCls },
        { k: "예상 세대수 / 평당 분양가", v: _hhK.total + '세대 <span class="deck-kpi-slash">/</span> ' + comma(Math.round(_saleUnitPy2)) + '<span class="deck-kpi-unit">만원</span>',
          s: "층당 " + _hhK.perFloor + "세대 × " + _hhK.usedFloors + "개층 · 평당 " + comma(Math.round(_saleUnitPy2)) + "만원" + (r.saleSampleSummaryText ? (" · " + r.saleSampleSummaryText) : "") + (_hhK.capApplied ? " · 19세대 상한 자동 조정" : "") + (_hhK.parkCapApplied ? " · 주차 한도 자동 조정" : ""), cls: "acc" },
      ];
    } else {
      var _hhSubNote = "";
      if (_hhK && _hhK.active && _hhK.total > 0) {
        try {
          var _fpK2 = DeckCalc.floorProgram(D, S.cases.filter(function (x) { return x.key === ins.caseKey; })[0] || S.cases[0], ins, r);
          var _hsK2 = houseAreaSummary(r, _fpK2);
          if (_hsK2) _hhSubNote = " · " + _hhK.total + "세대(" + (_hhK.autoFit ? "자동 맞춤 평형" : _hhK.typeName) + " · 세대당 " + houseUnitAreaText(_hhK) + ") · 전체 전용 " + comma(_hsK2.totalPyeong) + "평 중 " + comma(_hsK2.usedPyeong) + "평 기준";
        } catch (eHK2) {}
      }
      rebuildKpis = [
        { k: "총사업비", v: fmtMan(r.totalProjectCostMan) + '<span class="deck-kpi-unit">원</span>', s: "토지 " + (r.includeLand ? (r.landAskApplied ? "주인 호가 반영" : "포함") : "제외") + " · " + costSub, cls: "" },
        /* [2026.12.31.2] .48 — 3번④: 예상 매각가 KPI 부제도 상단 요약 바·단면도 합계와 같은 연면적(gfaM2) 기준 산식 */
        { k: "예상 매각가", v: r.saleValueMan > 0 ? fmtMan(r.saleValueMan) + '<span class="deck-kpi-unit">원</span>' : "표본 부족", s: '연면적 <span id="deckKpiSaleGfa">' + areaPairDot(r.gfaM2) + '</span>' + esc(_hhSubNote), cls: "gold" },
        { k: _pl.profitKpi, v: _kpiProfitVal != null ? fmtMan(_kpiProfitVal) + '<span class="deck-kpi-unit">원</span>' : "-", s: _pl.owner ? _pl.profitKpiSub : (r.roePct != null ? "ROE " + r.roePct + "% · 이익률 " + r.marginPct + "%" : "매각가 입력 시 산출"), cls: _pl.profitCls },
        /* ══ [2027.01.01.5] .71 — 4번째 KPI 카드(임대형): 보유 시 순수익률(세전) — 3번째 카드와 대칭(큰 숫자 + 작은 부제) ══ */
        { k: "보유 시 순수익률(세전)", v: _pl.realNetYieldPct != null ? _pl.realNetYieldPct + '<span class="deck-kpi-unit">%</span>' : "-",
          s: (r.depositMan > 0 || r.monthlyRentMan > 0) ? ("예상 보증금 " + (r.depositMan > 0 ? fmtMan(r.depositMan) + "원" : "-") + " / 월세 " + (r.monthlyRentMan > 0 ? fmtMan(r.monthlyRentMan) + "원" : "-")) : "임대 표본 부족 — 보증금·월세 산출 불가",
          cls: _pl.realNetYieldPct != null && _pl.realNetYieldPct < 0 ? "neg" : "acc" },
      ];
    }
    var kpi;
    var viewTabs = "";
    /* [2027.01.01.4] .70 — KPI 위 [신축 판정 배너] #deckRebuildVerdict 삭제 */
    if (isNbh) {
      /* [2026.12.29.5] 7번 → [2026.12.29.6] 10번 — 대상자(매도인 · 건축주·임대인·매수인·공동중개)와 무관하게
         [ 임대 보유 ] [ 준공 후 매도 ] 탭을 항상 노출해 기존 소유자도 임대와 매각을 바로 비교한다(기본값 rent). */
      var view = S.rebuildView === "sale" ? "sale" : "rent";
      viewTabs = '<div class="deck-rebuild-views" id="deckRebuildViews" role="tablist" data-view="' + view + '">' +
        '<button type="button" role="tab" class="' + (view === "rent" ? "on" : "") + '" data-deck-rentview="rent" aria-selected="' + (view === "rent" ? "true" : "false") + '">임대 보유</button>' +
        '<button type="button" role="tab" class="' + (view === "sale" ? "on" : "") + '" data-deck-rentview="sale" aria-selected="' + (view === "sale" ? "true" : "false") + '">준공 후 매도</button>' +
        (isOwnerSide ? '<span class="vt-note">🏪 기존 소유(' + esc(targetName(S.target)) + ') — 임대 수익 vs 매각 비교</span>' : '') + '</div>';
    }
    kpi = kpiHtml(rebuildKpis);
    /* [2026.12.29.7] 사업비 행 — 나대지(기존 건물 없음)면 철거비 행 제외, 번호 재정렬 */
    var circN = ["①", "②", "③", "④", "⑤", "⑥", "⑦"];
    var costRows = [];
    var ci = 0;
    var cn = function () { var t = circN[ci] + " "; ci += 1; return t; };
    /* [2026.12.30.6] .41 — 긴 산정 근거 문구는 표 아래 나열 대신 항목별 ? 툴팁과 [ⓘ 자동 산정 근거 보기] 표로 옮겼다 */
    /* [2026.12.30.7] .42 — 4번: 제목 '사업비 · 자금 구조 · 수익' + 내부 3개 파트(사업비 / 자금 구조 / 수익 — 매각 시·임대 시) 소제목·구분선 */
    costRows.push({ sec: "1) 사업비" });
    costRows.push({ k: (r.includeLand ? (r.landAskApplied ? cn() + "토지가 — 주인 호가" : cn() + "토지 추정시세") : cn() + "토지가 — 제외 (기존 소유)"), v: r.includeLand ? fmtMan(r.landEstMan) + "원" : "제외", tip: "land" });
    if (hasBld) costRows.push({ k: cn() + "철거비", v: fmtMan(r.demolitionMan) + "원", tip: "demolition" });
    costRows.push({ k: cn() + "신축비", v: fmtMan(r.constructionMan) + "원", tip: "construction", basisInline: true,
      /* [2026.12.31.12] .58 2번 — 부제: `6층 · 연면적 246.7평 · 평당 단가 700만원` (단위 토글 연동) */
      basis: '<span class="deck-cost-sub" id="deckConstructionSub">' + r.floors + "층 · " + areaLabel("연면적", r.gfaM2) + " · " + unitCostText(r.constructionUnitManPy) + "</span>" });
    if (r.basementShop) costRows.push({ k: cn() + "지하1층 상가·근생 (" + r.basementAreaPy + "평 · 용적률 제외 · 공사비 " + r.basementCostFactor + "배)", v: fmtMan(r.basementMan) + "원", tip: "basement" });
    if (r.basementStairRequired) costRows.push({ k: cn() + "지하 직통계단 2개소 (지하 거실 " + round1(r.basementAreaM2) + "㎡ ≥ 200㎡)", v: fmtMan(r.basementStairMan) + "원", tip: "basement" });
    costRows.push({ k: cn() + "설계·인허가 + 예비비", v: fmtMan(r.designMan + r.contingencyMan) + "원", tip: "design" });
    costRows.push({ k: cn() + "건설기간 이자 (" + r.months + "개월)", v: fmtMan(r.interestMan) + "원", tip: "interest" });
    costRows.push({ k: cn() + "주차 — " + r.parking.modeLabel + " (법정 " + r.parking.parking.count + "대)", v: fmtMan(r.parkingCostMan) + "원", cls: r.parkingCostMan > 0 ? "" : "", tip: "parking" });
    costRows.push({ k: "총 사업비 (" + circN[0] + "~" + circN[ci - 1] + ")", v: fmtMan(r.totalProjectCostMan) + "원", cls: "total" });
    costRows.push({ sec: "2) 자금 구조" });
    costRows.push({ k: "대출 합계 (토지 " + fmtMan(r.landLoanEffMan) + " + 건축 " + fmtMan(r.bldLoanMan) + ")", v: fmtMan(r.loanTotalMan) + "원", tip: "loan" });
    costRows.push({ k: "자기자본 (총사업비 − 대출)", v: fmtMan(r.equityMan) + "원" });
    /* [2027.01.01.6] .72 2번 — 준공 후 대환 한도 초과 자기자금 상환이 있으면 실제 투입 현금을 함께 보여 준다 */
    if (Number(r.refiExcessMan) > 0) {
      costRows.push({ k: "준공 후 대환 한도 초과 자기자금 상환", v: "+" + fmtMan(r.refiExcessMan) + "원", tip: "refi" });
      costRows.push({ k: "실제 투입 현금 (자기자본 + 대환 초과 상환)", v: fmtMan(r.cashInvestedMan) + "원", cls: "total" });
    }
    /* [2026.12.31.14] .60 9번 — 매각가 / 분양가 라벨을 값 아래·행 이름에 공통 헬퍼로 통일 */
    var _saleLblK = salePriceLabel(_isSaleKpi);
    costRows.push({ sec: "3) 수익" });
    costRows.push({ sec: _isSaleKpi ? "분양 시" : "매각 시", secCls: "sub" });
    costRows.push({ k: "예상 " + _saleLblK, v: r.saleValueMan > 0 ? fmtMan(r.saleValueMan) + "원" : "표본 부족", tip: "sale" });
    /* ══ [2027.01.01.4] .70 — 주인(!includeLand): 실제 순이익(땅값 차감) · 마진 · ROE · 회수 현금(땅값 차감 전) — 단일 헬퍼 ══ */
    if (_pl.owner) {
      costRows.push({ k: _pl.realRow, v: _pl.realTxt, cls: _pl.realCls, tip: "realprofit" });
      costRows.push({ k: _pl.marginRow, v: _pl.marginPct != null ? _pl.marginPct + "%" : "-", cls: _pl.marginPct != null && _pl.marginPct < 0 ? "neg" : "acc", tip: "ownerMargin" });
      costRows.push({ k: _pl.roeRow, v: _pl.roePct != null ? _pl.roePct + "%" : "-", cls: _pl.roePct != null && _pl.roePct < 0 ? "neg" : "acc", tip: "ownerRoe" });
      costRows.push({ k: _pl.profitRow, v: _pl.profitTxt, cls: "acc", tip: "cashback" });
    } else {
      costRows.push({ k: _pl.profitRow, v: _pl.profitTxt, cls: _pl.profitCls });
    }
    /* ══ [2027.01.01.6] .72 2번 — 분양형(다세대·오피스텔)의 임대 시 영역은 `(참고) 미분양·임대 전환 시`로 낮추고 접기/축소 ══ */
    var _rentRefHtml = "";
    if (_isSaleKpi) {
      _rentRefHtml = saleRentRefHtml(r, _pl);
    } else {
      costRows.push({ sec: "임대 시", secCls: "sub" });
      /* ══ [2027.01.01.5] .71 — 임대료·대출이자·순수익을 연(월) 병기로 통일 (단일 포맷 헬퍼 annualMonthlyText + refiFlowRows) ══ */
      refiFlowRows(r, { k: "완공 후 임대료 (연/월)", v: annualMonthlyText(r.annualRentMan, r.monthlyRentMan), tip: "rent" }).forEach(function (x) { costRows.push(x); });
      /* [2027.01.01.4] .70 — 공사비 대비 뻥튀기 yieldOnCostPct 삭제 → 보유 시 순수익률(세전, 세금·공실·관리비 전 기준) */
      costRows.push({ k: "보유 시 순수익률(세전)", v: _pl.realNetYieldPct != null ? _pl.realNetYieldPct + "%" : "-", cls: _pl.realNetYieldPct != null && _pl.realNetYieldPct < 0 ? "neg" : "acc", tip: "rentYield" });
      costRows.push({ k: "회수기간 (실제 투입 현금 ÷ 연 순임대수익)", v: _pl.paybackYearsNet != null ? _pl.paybackYearsNet + "년" : "-", tip: "rentYield" });
    }
    /* [2027.01.01.7] .73 7번 — [ⓘ 자동 산정 근거 보기] 버튼 + 옆 ? 아이콘 삭제(.70 리모델링과 동일, 개별 항목 줄의 ? 툴팁은 유지) */
    var detail = '<div class="deck-panel" id="deckCostPanel" style="margin-top:9px;"><h4>🏗️ 사업비 · 자금 구조 · 수익</h4>' +
      calcRows(costRows) + _rentRefHtml + '</div>';
    return landToggle + viewTabs + kpi + detail;
  }
  /* ══ [2027.01.01.6] .72 2번 — 분양형(다세대·오피스텔)의 `(참고) 미분양·임대 전환 시` 접힌 참고 영역
     · 분양형은 분양가·분양 마진이 본선이고, 임대는 미분양 시 전환 시나리오이므로 접어서 축소 표시한다.
     · 분양가와 같은 세대수 기준(세대수 × 세대당 공급면적)의 월세·보증금을 그대로 싣는다. */
  function saleRentRefHtml(r, _pl) {
    var refRows = [];
    refiFlowRows(r, { k: "완공 후 임대료 (연/월)", v: annualMonthlyText(r.annualRentMan, r.monthlyRentMan), tip: "rent" }).forEach(function (x) { refRows.push(x); });
    refRows.push({ k: "보유 시 순수익률(세전)", v: _pl.realNetYieldPct != null ? _pl.realNetYieldPct + "%" : "-", cls: _pl.realNetYieldPct != null && _pl.realNetYieldPct < 0 ? "neg" : "acc", tip: "rentYield" });
    refRows.push({ k: "회수기간 (실제 투입 현금 ÷ 연 순임대수익)", v: _pl.paybackYearsNet != null ? _pl.paybackYearsNet + "년" : "-", tip: "rentYield" });
    return '<details class="deck-rent-ref" id="deckRentRef"><summary>(참고) 미분양·임대 전환 시 — 예상 월세 ' + fmtMan(r.monthlyRentMan) + '원 · 보증금 ' + fmtMan(r.depositMan) + '원</summary>' + calcRows(refRows) + '</details>';
  }
  /* ══ [2026.12.30.6] .41 — 사업성 분석 간소화: 대출 3줄(비율%) · 금리 팝업 · 자동 산정 근거 · ? 툴팁 ══ */
  var FINLIFE_SITE_URL = "https://finlife.fss.or.kr/finlife/ldng/houseMrtg/list.do?menuNo=700007";
  var BANK_BADGES = [
    [/KB|국민/, "KB", "#FFBC00", "#332600"], [/신한/, "신한", "#0046FF", "#ffffff"], [/하나/, "하나", "#008485", "#ffffff"],
    [/우리/, "우리", "#0067AC", "#ffffff"], [/NH|농협/, "NH", "#00904B", "#ffffff"], [/IBK|기업/, "IBK", "#0072BC", "#ffffff"],
    [/카카오/, "카카오", "#FEE500", "#191919"], [/토스/, "토스", "#1B64DA", "#ffffff"], [/케이뱅크|K뱅크/, "K", "#FF5A00", "#ffffff"],
    [/SC|제일/, "SC", "#0066B3", "#ffffff"], [/씨티|Citi/i, "Citi", "#003B70", "#ffffff"], [/수협/, "수협", "#1A4E9C", "#ffffff"],
    [/부산/, "BNK", "#0D5CAB", "#ffffff"], [/경남/, "BNK", "#0D5CAB", "#ffffff"], [/대구|iM/i, "iM", "#0067B3", "#ffffff"],
    [/광주/, "광주", "#0067B3", "#ffffff"], [/전북|JB/i, "JB", "#0067B3", "#ffffff"], [/제주/, "제주", "#0067B3", "#ffffff"],
    [/우체국/, "우체국", "#E60012", "#ffffff"],
  ];
  function bankBadgeInfo(name) {
    var s = String(name || "은행");
    for (var i = 0; i < BANK_BADGES.length; i++) if (BANK_BADGES[i][0].test(s)) return { ab: BANK_BADGES[i][1], bg: BANK_BADGES[i][2], fg: BANK_BADGES[i][3] };
    var pal = [["#2563eb", "#ffffff"], ["#0f766e", "#ffffff"], ["#7c3aed", "#ffffff"], ["#b45309", "#ffffff"], ["#be123c", "#ffffff"], ["#0369a1", "#ffffff"]];
    var h = 0; for (var k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) % 9973;
    var p = pal[h % pal.length];
    var ab = s.replace(/주식회사|저축은행|은행/g, "").trim().slice(0, 2) || "은행";
    return { ab: ab, bg: p[0], fg: p[1] };
  }
  function bankBadgeHtml(name) {
    var b = bankBadgeInfo(name);
    return '<span class="deck-bank-badge" aria-hidden="true" style="background:' + b.bg + ';color:' + b.fg + '">' + esc(b.ab) + '</span>';
  }
  function rateF2(v) { return (v === null || v === undefined || !isFinite(Number(v))) ? "-" : Number(v).toFixed(2); }
  function tipBtnHtml(key, aria) {
    return '<button type="button" class="deck-tip-btn" data-deck-tip="' + esc(key) + '" aria-label="' + esc(aria || "설명 보기") + '" aria-expanded="false">?</button>';
  }
  function rebuildFieldDefs(kind) {
    var defs = FIELD_DEFS.rebuild || [];
    var loanKeys = ["months", "landLoanLtv", "landLoanRate", "bldLoanRatio", "bldLoanRate"];
    var parkKeys = ["parkingMode", "underParkingUnitMan", "mechParkingUnitMan"];
    return defs.filter(function (f) {
      var isLoan = loanKeys.indexOf(f.k) >= 0, isPark = parkKeys.indexOf(f.k) >= 0;
      if (kind === "loan") return isLoan;
      if (kind === "parking") return isPark;
      return !isLoan && !isPark;
    });
  }
  function loanLandBaseText(r) {
    /* [2026.12.31.12] .58 9번 — 주인도 토지대출 기본 70%(매수인과 동일). 1번 — 등기부 기존 대출 차감 한도 표시 */
    if (!(Number(r.landLoanLtv) > 0)) return "토지대출 미사용 (대출비율 0%)";
    var base = (r.landAskApplied ? "주인 호가 " : "토지 추정시세 ") + fmtMan(r.landEstMan) + "원 × " + r.landLoanLtv + "%";
    if (r.registryLoan && r.landLoanRegCapped) {
      return base + (r.registryLoan.hasPriorityBlock
        ? " · 선순위 권리 말소 전 추가 대출 불가"
        : " · 등기부 기존 대출 차감 한도 " + fmtMan(r.registryLoan.additionalLimitMan) + "원까지 적용");
    }
    if (r.includeLand) return base;
    return base + " · 보유 토지 담보대출" + (r.landLoanCapped ? " (조달 필요액 " + fmtMan(r.landLoanMan) + "원까지 적용)" : "");
  }
  /* [2026.12.31.12] .58 1번 — 등기부 OCR 기반 기존 대출 원금(추정) · 추가 대출 가능 한도 · 권리 경고 박스 */
  function registryLoanBoxHtml(r) {
    var rl = r && r.registryLoan;
    if (!rl) return "";
    var html = '<div class="deck-regloan' + (rl.hasPriorityBlock ? ' is-block' : '') + '" id="deckRegLoanBox">';
    if (rl.hasPriorityBlock) {
      html += '<div class="deck-regloan-warn" role="alert">⚠ ' + esc(rl.blockBadgeText) + (rl.blockedTypes.length ? ' — ' + esc(rl.blockedTypes.join(' · ')) : '') + '</div>';
    }
    html += '<div class="deck-regloan-row"><span class="lbl">📄 등기부 반영</span><span>기존 대출 원금(추정) <b>' + fmtMan(rl.existingLoanMan) + '원</b> <small>(채권최고액 ' + fmtMan(rl.claimTotalMan) + '원 ÷ 1.2' + (rl.mortgageCount ? ' · 근저당 ' + rl.mortgageCount + '건' : '') + ')</small></span></div>' +
      '<div class="deck-regloan-row"><span class="lbl">추가 대출 가능 한도</span><span><b>' + fmtMan(rl.additionalLimitMan) + '원</b> <small>(담보 감정가 ' + fmtMan(rl.collateralMan) + '원 × ' + rl.ltvPct + '% − 기존 대출 원금)</small></span></div>';
    if (rl.rebuildNote) html += '<div class="deck-regloan-note">· ' + esc(rl.rebuildNote) + '</div>';
    html += '</div>';
    return html;
  }
  function loanBldBaseText(r) { return "신축비 " + fmtMan(r.constructionMan) + "원 × " + r.bldLoanRatio + "%"; }
  function loanBadgeText(r) {
    return (Number(r.landLoanLtv) > 0 ? "토지대출 " + r.landLoanLtv + "%" : "토지대출 0% (미사용)") + " · 건축대출 " + r.bldLoanRatio + "%";
  }
  function loanInterestBaseText(r, ins) {
    /* [2026.12.31.10] .56 — 금리 폴백도 공통 LoanDefaults 단일 출처 */
    var lpol = loanDefaults().policyFor((ins && ins._target) || S.target || "buyer", (S.D && S.D.baseRate) || 0);
    var lr = Math.max(0, num(ins && ins.landLoanRate, lpol.rebuild.landLoanRate));
    var br = Math.max(0, num(ins && ins.bldLoanRate, lpol.rebuild.bldLoanRate));
    /* [2026.12.31.13] .59 1번 — 토지대출 전체 기간 100% · 건축대출 실제 시공기간만 기성고 50% */
    var st = r.stages || loanDefaults().constructionStages(r.months);
    return "토지 " + fmtMan(r.landLoanEffMan) + "원 × " + lr + "% × " + st.total + "개월 + 건축 " + fmtMan(r.bldLoanMan) + "원 × " + br + "% × 시공 " + st.build + "개월(기성고 50%)";
  }
  /* ══ [2026.12.31.13] .59 1·2번 — 공통 렌더 헬퍼(신축·리모델링이 같은 함수를 쓴다 · 단일 출처) ══ */
  function constructionStageTableHtml(st) {
    st = st || {};
    function row(name, mon, rule) { return '<tr><td>' + esc(name) + '</td><td>' + esc(mon + "개월") + '</td><td>' + esc(rule) + '</td></tr>'; }
    return '<table class="deck-tip-table"><thead><tr><th>단계</th><th>기간</th><th>이자 적용</th></tr></thead><tbody>' +
      row("인허가", st.permit || 0, "토지대출만") +
      row("철거·시공", st.build || 0, "토지 100% · 건축 기성고 평균 50%") +
      row("사용승인", st.approval || 0, "토지대출만") + '</tbody></table>';
  }
  function refiBaseText(r) {
    var rf = r && r.refi;
    if (!rf) return "";
    if (!(rf.loanTotalMan > 0)) return "대출 없음 — 대환 대상 없음";
    return "대출 합계 " + fmtMan(rf.loanTotalMan) + "원 → 담보 " + fmtMan(rf.collateralMan) + "원 × LTV " + rf.ltvPct + "% 한도 " + fmtMan(rf.limitMan) + "원 · 월 이자 " + fmtMan(rf.monthlyInterestMan) + "원" + (rf.capped ? " · 한도 초과 " + fmtMan(rf.excessMan) + "원은 대환 제외" : "");
  }
  function refiRowHtml(pk, r, ins) {
    var isRm = pk === "remodel";
    var rate = (ins && ins.refiRate != null) ? ins.refiRate : r.refiRate;
    var ltv = (ins && ins.refiLtv != null) ? ins.refiLtv : r.refiLtv;
    var rateField = isRm ? "rmRefiRate" : "rbRefiRate";
    return '<div class="deck-loan-row deck-loan-refi" id="deckRefiRow">' +
      '<div class="deck-loan-label">준공 후 대환 ' + tipBtnHtml("refi", "준공 후 대환 설명") + '</div>' +
      '<label class="deck-loan-cell"><span>금리 <small>(%)</small></span><input type="number" inputmode="decimal" step="0.01" min="0" data-deck-field="refiRate" data-pk="' + pk + '" data-fkind="num" id="deckRefiRate" value="' + esc(String(rate)) + '"></label>' +
      '<button type="button" class="deck-rate-open" data-deck-rate-open="' + rateField + '" id="deckRefiRateBtn">금리 보기</button>' +
      '<label class="deck-loan-cell"><span>대환 LTV <small>(%)</small></span><input type="number" inputmode="decimal" step="1" min="0" max="100" data-deck-field="refiLtv" data-pk="' + pk + '" data-fkind="num" id="deckRefiLtv" value="' + esc(String(ltv)) + '"></label>' +
      '<div class="deck-loan-amount"><span class="lbl">대환금액 · 월 이자</span><b id="deckRefiAmt">' + fmtMan(r.refiLoanMan) + '원</b><span class="sub" id="deckRefiBase">' + esc(refiBaseText(r)) + '</span></div>' +
    '</div>';
  }
  /* 임대 시 영역 `회수기간` 바로 아래 — 신축·리모델링 공통 2줄 */
  /* 임대 시 영역 — [2027.01.01.5] .71: 임대료 → 준공 후 대출이자 → 순수익을 연(월) 병기로 통일(신축·리모델링 공통)
     예: 1억 44만원 (월 837만원) / 1억 392만원 (월 866만원) / -348만원 (월 -29만원) — 837 − 866 = -29 검증 가능 */
  function annualMonthlyText(annualMan, monthlyMan) {
    var a = Math.round(Number(annualMan) || 0);
    var m = (monthlyMan != null && isFinite(Number(monthlyMan))) ? Math.round(Number(monthlyMan)) : Math.round(a / 12);
    return fmtMan(a) + "원 (월 " + fmtMan(m) + "원)";
  }
  function refiFlowRows(r, rentRow) {
    var mi = (r && r.refiMonthlyInterestMan != null) ? Number(r.refiMonthlyInterestMan) : Number((r && r.refi && r.refi.monthlyInterestMan) || 0);
    var ai = Math.round(mi * 12);
    var hasLoan = !!(r && r.refi && Number(r.refi.loanMan) > 0);
    var rentA = Number(r && (r.annualRentMan != null ? r.annualRentMan : (r.annualAfterMan != null ? r.annualAfterMan : 0))) || 0;
    var rentM = Number(r && (r.monthlyRentMan != null ? r.monthlyRentMan : (r.rentAfterMan != null ? r.rentAfterMan : 0))) || 0;
    var netA = rentA - (hasLoan ? ai : 0), netM = rentM - (hasLoan ? Math.round(mi) : 0);
    return [
      rentRow,
      { k: "준공 후 대출이자 (연/월)", v: hasLoan ? annualMonthlyText(ai, mi) : "-", tip: "refi" },
      { k: "순수익 (임대료 − 대출이자)", v: hasLoan ? annualMonthlyText(netA, netM) : "-", cls: netA < 0 ? "neg" : "acc" },
    ];
  }
  function refiIncomeRows(r) {
    if (!r || !r.refi) return [];
    var mi = Number(r.refiMonthlyInterestMan) || 0;
    var net = r.monthlyNetIncomeMan;
    var annual = (r.annualRentMan != null ? Number(r.annualRentMan) : (r.annualAfterMan != null ? Number(r.annualAfterMan) : 0)) || 0;
    var annualInt = Math.round(mi * 12);
    var monthly = (r.monthlyRentMan != null ? Number(r.monthlyRentMan) : (r.rentAfterMan != null ? Number(r.rentAfterMan) : 0)) || 0;
    return [
      { k: "준공 후 대출이자 (연/월)", v: r.refiLoanMan > 0 ? annualMonthlyText(annualInt, mi) : "-", tip: "refi" },
      { k: "순수익 (임대료 − 대출이자)", v: net != null ? annualMonthlyText(annual - annualInt, net) : "-", cls: (net != null && net < 0) ? "neg" : "acc" },
    ];
  }
  function refiTipHtml(r, isRm) {
    if (!r || !r.refi) return "";
    var rf = r.refi;
    var rent = isRm ? Number(r.rentAfterMan) || 0 : Number(r.monthlyRentMan) || 0;
    var collatName = isRm ? "리모델링 후 가치" : "예상 매각가";
    var lines = [];
    lines.push("<b>준공 후 대환</b> — " + (isRm ? "리모델링 공사비 대출" : "토지·건축대출 합계") + " <b>" + fmtMan(rf.loanTotalMan) + "원</b>을 준공 후 장기 주택담보대출로 갈아탑니다.");
    lines.push("· 대환 금리 <b>연 " + rateF2(rf.ratePct) + "%</b> (기본: 금감원 주담대 평균 금리 — 화면에서 수정 가능)");
    lines.push("· 대환 한도 = " + collatName + " " + fmtMan(rf.collateralMan) + "원 × LTV " + rf.ltvPct + "% = <b>" + fmtMan(rf.limitMan) + "원</b> → 대환금액 <b>" + fmtMan(rf.loanMan) + "원</b>" + (rf.capped ? " (한도 초과 " + fmtMan(rf.excessMan) + "원은 자기자금 상환)" : ""));
    lines.push("· 준공 후 월 대출이자 = 대환금액 " + fmtMan(rf.loanMan) + "원 × " + rateF2(rf.ratePct) + "% ÷ 12 = <b>" + fmtMan(rf.monthlyInterestMan) + "원</b>");
    lines.push("· 월 순수익 = 월 임대수익 " + fmtMan(rent) + "원 − 월 대출이자 " + fmtMan(rf.monthlyInterestMan) + "원 = <b>" + fmtMan(rent - rf.monthlyInterestMan) + "원</b>");
    return lines.join("<br>");
  }
  function spreadPpText(v) { var n = Number(v); return (isFinite(n) ? n : 0).toFixed(1); }
  /* [2026.12.31.10] .56 — 신축·리모델링 대출 섹션 ? 툴팁(고정 핀) : 기준 금리 출처·실패, 실무 가산금리, 대출 비율 70%, 리모델링 안내 */
  function loanPolicyTipHtml() {
    var D = S.D || {};
    var LD = loanDefaults();
    var pol = LD.policyFor(S.target, D.baseRate);
    var isRm = (S.purpose === "remodel");
    var tgt = targetName(pol.target);
    var lines = [];
    var baseLine = pol.liveBase
      ? "금감원 주택담보대출 평균 금리 <b>" + rateF2(pol.baseRate) + "%</b> (금융감독원 금융상품통합비교공시 · 금융상품한눈에)"
      : "기본 참고 금리 <b>" + rateF2(pol.baseRate) + "%</b> — 금감원 주담대 금리를 불러오지 못해 기본값을 적용했습니다";
    lines.push("<b>기준 금리</b>: " + baseLine);
    lines.push("<b>실무 가산금리</b>: 토지·매입 <b>+" + spreadPpText(LD.LAND_SPREAD_PP) + "%p</b> · 건축·공사비 <b>+" + spreadPpText(LD.CONST_SPREAD_PP) + "%p</b> — 1금융권 대지·기성고 대출 실무 수준이며 직접 수정할 수 있습니다");
    lines.push("<b>대출 비율</b>: 기본 <b>" + LD.DEFAULT_LTV_PCT + "%</b> — " + (isRm ? "리모델링 수리비·증축비 공사비 대출" : "주인·매수인 공통: 토지·건축 각 70%") + ". 등기부를 올리면 기존 근저당 원금(채권최고액 ÷ 1.2)을 차감해 실제 추가 대출 한도를 적용합니다. 실제 1금융권 대지 LTV는 <b>40~60%</b>로 보수적일 수 있습니다");
    var curTxt;
    if (isRm) curTxt = "리모델링 대출 <b>" + pol.remodel.loanRatio + "%</b> · 연 <b>" + rateF2(pol.remodel.loanRate) + "%</b>";
    else curTxt = "토지대출 <b>" + pol.rebuild.landLoanLtv + "%</b> · 연 <b>" + rateF2(pol.rebuild.landLoanRate) + "%</b> · 건축대출 <b>" + pol.rebuild.bldLoanRatio + "%</b> · 연 <b>" + rateF2(pol.rebuild.bldLoanRate) + "%</b>";
    lines.push("<b>현재 기본값(" + (isRm ? "리모델링" : tgt) + ")</b>: " + curTxt + " — 화면에서 바꾸면 그 값이 우선합니다");
    lines.push("<span class=\"deck-tip-fine\">리모델링: 기존 건물 담보 추가대출(감정가 − 기존 대출)로 조달하면 건축대출보다 금리가 낮을 수 있어요.</span>");
    return lines.join("<br>");
  }
  function loanPanelHtml(inputs) {
    var D = S.D || {};
    var ins = inputs || {};
    var r = DeckCalc.calcRebuild(ins, D, S.cases || DeckCalc.recommendCases(D, { target: S.target }));
    var landRate = ins.landLoanRate != null ? ins.landLoanRate : "";
    var bldRate = ins.bldLoanRate != null ? ins.bldLoanRate : "";
    var monthsV = ins.months != null ? ins.months : r.months;
    /* [2026.12.30.9] .44 — 1번: 주인(토지비 제외)일 때도 토지대출 줄을 숨기지 않는다 */
    var landHidden = false;
    return '<div class="deck-loan-list" id="deckLoanList">' +
      '<span class="deck-badge blue" id="deckLoanBadge" style="align-self:flex-start;">' + loanBadgeText(r) + '</span>' +
      '<div id="deckRegLoanHost">' + registryLoanBoxHtml(r) + '</div>' +
      '<div class="deck-loan-row" id="deckLoanLandRow"' + (landHidden ? ' hidden' : '') + '>' +
        '<div class="deck-loan-label">토지대출 ' + tipBtnHtml("loanLand", "토지대출 설명") + '</div>' +
        '<label class="deck-loan-cell"><span>금리 <small>(%)</small></span><input type="number" inputmode="decimal" step="0.01" min="0" data-deck-field="landLoanRate" data-pk="rebuild" data-fkind="num" id="deckLandLoanRate" value="' + esc(String(landRate)) + '"></label>' +
        '<button type="button" class="deck-rate-open" data-deck-rate-open="landLoanRate" id="deckLandRateBtn">금리 보기</button>' +
        '<label class="deck-loan-cell"><span>대출비율 <small>(%)</small></span><input type="number" inputmode="decimal" step="1" min="0" max="100" data-deck-field="landLoanLtv" data-pk="rebuild" data-fkind="num" id="deckLandLoanLtv" value="' + esc(String(r.landLoanLtv)) + '"></label>' +
        '<div class="deck-loan-amount"><span class="lbl">대출금액</span><b id="deckLandLoanAmt">' + fmtMan(r.landLoanMan) + '원</b><span class="sub" id="deckLandLoanBase">' + esc(loanLandBaseText(r)) + '</span></div>' +
      '</div>' +
      '<div class="deck-loan-row" id="deckLoanBldRow">' +
        '<div class="deck-loan-label">건축대출 ' + tipBtnHtml("loanBld", "건축대출 설명") + '</div>' +
        '<label class="deck-loan-cell"><span>금리 <small>(%)</small></span><input type="number" inputmode="decimal" step="0.01" min="0" data-deck-field="bldLoanRate" data-pk="rebuild" data-fkind="num" id="deckBldLoanRate" value="' + esc(String(bldRate)) + '"></label>' +
        '<button type="button" class="deck-rate-open" data-deck-rate-open="bldLoanRate" id="deckBldRateBtn">금리 보기</button>' +
        '<label class="deck-loan-cell"><span>대출비율 <small>(%)</small></span><input type="number" inputmode="decimal" step="1" min="0" max="100" data-deck-field="bldLoanRatio" data-pk="rebuild" data-fkind="num" id="deckBldLoanRatio" value="' + esc(String(r.bldLoanRatio)) + '"></label>' +
        '<div class="deck-loan-amount"><span class="lbl">대출금액</span><b id="deckBldLoanAmt">' + fmtMan(r.bldLoanMan) + '원</b><span class="sub" id="deckBldLoanBase">' + esc(loanBldBaseText(r)) + '</span></div>' +
      '</div>' +
      /* [2026.12.31.13] .59 2번 — 3번째 줄: 준공 후 대환(금리·LTV 수정 가능) */
      refiRowHtml("rebuild", r, ins) +
      '<div class="deck-loan-row deck-loan-months" id="deckLoanMonthsRow">' +
        '<div class="deck-loan-label">공사기간 ' + tipBtnHtml("loanMonths", "공사기간 설명") + '</div>' +
        '<label class="deck-loan-cell"><span>기간 <small>(개월)</small></span><input type="number" inputmode="numeric" step="1" min="1" max="60" data-deck-field="months" data-pk="rebuild" data-fkind="num" id="deckLoanMonths" value="' + esc(String(monthsV)) + '"></label>' +
        '<div class="deck-loan-amount deck-loan-interest"><span class="lbl">건설기간 이자</span><b id="deckLoanInterestAmt">' + fmtMan(r.interestMan) + '원</b><span class="sub" id="deckLoanInterestBase">' + esc(loanInterestBaseText(r, ins)) + '</span></div>' +
      '</div>' +
    '</div>';
  }
  /* [2026.12.30.7] .42 — 13번: 리모델링 대출 · 금리 2줄(1줄 금리·[금리 보기]·대출비율% → 금액 자동 / 2줄 공사기간 → 이자 자동) */
  function remodelInterestBaseText(r, ins) {
    return "대출 " + fmtMan(r.loanMan) + "원 × 연 " + (ins && ins.loanRate != null ? ins.loanRate : r.loanRate) + "% × " + (ins && ins.months != null ? ins.months : r.months) + "개월 ÷ 12";
  }
  function remodelLoanPanelHtml(ins) {
    ins = ins || {};
    var r = DeckCalc.calcRemodel(ins, S.D || {});
    return '<div class="deck-loan-list" id="deckLoanList">' +
      '<div class="deck-loan-row" id="deckRmLoanRow">' +
        '<div class="deck-loan-label">리모델링 대출 ' + tipBtnHtml("rmLoan", "리모델링 대출 설명") + '</div>' +
        '<label class="deck-loan-cell"><span>금리 <small>(%)</small></span><input type="number" inputmode="decimal" step="0.01" min="0" data-deck-field="loanRate" data-pk="remodel" data-fkind="num" id="deckRmLoanRate" value="' + esc(String(ins.loanRate != null ? ins.loanRate : r.loanRate)) + '"></label>' +
        '<button type="button" class="deck-rate-open" data-deck-rate-open="rmLoanRate" id="deckRmRateBtn">금리 보기</button>' +
        '<label class="deck-loan-cell"><span>대출비율 <small>(%)</small></span><input type="number" inputmode="decimal" step="1" min="0" max="100" data-deck-field="loanRatio" data-pk="remodel" data-fkind="num" id="deckRmLoanRatio" value="' + esc(String(r.loanRatio)) + '"></label>' +
        '<div class="deck-loan-amount"><span class="lbl">대출금액</span><b id="deckRmLoanAmt">' + fmtMan(r.loanMan) + '원</b><span class="sub" id="deckRmLoanBase">(수리비 ' + fmtMan(r.repairMan) + ' + 증축비 ' + fmtMan(r.extensionMan) + ') × ' + r.loanRatio + '%</span></div>' +
      '</div>' +
      '<div class="deck-loan-row deck-loan-months" id="deckRmMonthsRow">' +
        '<div class="deck-loan-label">공사기간 ' + tipBtnHtml("rmMonths", "공사기간 설명") + '</div>' +
        '<label class="deck-loan-cell"><span>기간 <small>(개월)</small></span><input type="number" inputmode="numeric" step="1" min="1" max="36" data-deck-field="months" data-pk="remodel" data-fkind="num" id="deckRmMonths" value="' + esc(String(ins.months != null ? ins.months : r.months)) + '"></label>' +
        '<div class="deck-loan-amount deck-loan-interest"><span class="lbl">공사기간 이자</span><b id="deckRmInterestAmt">' + fmtMan(r.interestMan) + '원</b><span class="sub" id="deckRmInterestBase">' + esc(remodelInterestBaseText(r, ins)) + '</span></div>' +
      '</div>' +
      /* [2026.12.31.13] .59 2번(확장) — 리모델링도 신축과 같은 `준공 후 대환` 줄(같은 공통 헬퍼) */
      refiRowHtml("remodel", r, ins) +
    '</div>';
  }
  /* [2026.12.30.7] .42 — 13번: 리모델링 상단 용도지역 · 법정/적용 건폐율·용적률 (적용 = 기존 건폐율 · 증축 포함 용적률) */
  function remodelZoneCase(D, r) {
    var land = Number((D && D.landAreaM2) || 0) || 1;
    var bld = (D && D.bld) || {};
    /* [2027.01.01.18] .84 6번 — 통건물 다동(2동 이상)이면 적용 건폐율·용적률·연면적을 필지 전체 모든 동 합계 기준으로 계산
       (합정동 52: 건축면적 320.92+127.1=448.02㎡ ÷ 2,246㎡ = 19.9% · 연면적 962.76+127.1=1,089.86㎡ → 용적률 48.5%) */
    var _mTot = bldTotArea(D), _mArch = bldArchArea(D);
    var existingArea = Number(_mTot || 0) || (Number(r && r.areaPyeong) || 0) * PY;
    var addArea = Number(r && r.addAreaPyeong) || 0; addArea = addArea * PY;
    /* ══ [2027.01.01.17] .83 4번 — 리모델링 적용 건폐율 = 건축물대장 건축면적(archArea) ÷ 대지면적 × 100 ══
       · 그동안 D.bld.platArea(건축물대장 plat_area = 대지면적)를 건축면적으로 잘못 써서 합정동 52(건축면적 ÷ 대지면적 = 14.3%)가
         100%(= 대지면적 ÷ 대지면적)로 계산되고, 가짜 `⚠ 법정 상한 초과 — 건폐율 100% > 법정 20%` 경고가 떴다.
       · 순서: 건축물대장 건축면적 → 건축물대장 1층 바닥면적(D.floors 지상 1층 area) → (platArea 가 대지보다 작을 때만) platArea → 연면적 ÷ 층수 */
    var foot = Number(_mArch) > 0 ? Number(_mArch) : 0;
    if (!(foot > 0)) {
      var frows = Array.isArray(D && D.floors) ? D.floors : [];
      for (var fri = 0; fri < frows.length; fri++) {
        var frf = frows[fri] || {};
        var fno = Number(frf.flrNo || frf.floor || 0) || 0;
        var fgb = String(frf.flrGb || frf.flr_gb || frf.flrNoNm || "");
        if (fno === 1 && !/지하|옥탑/.test(fgb) && Number(frf.area) > 0) { foot = Number(frf.area); break; }
      }
    }
    if (!(foot > 0) && Number(bld.platArea) > 0 && Number(bld.platArea) < land) foot = Number(bld.platArea);
    if (!(foot > 0)) foot = existingArea / Math.max(1, Number(r && r.existingFloors) || 1);
    /* [2026.12.31.2] .48 — 3번: 상단 요약 바·단면도 합계와 같은 연면적·층수 값을 함께 돌려준다 */
    return { name: (D && D.propKind) || "건물", bcrPct: round1(foot / land * 100), farPct: round1((existingArea + addArea) / land * 100),
      footM2: round1(foot),
      gfaM2: round1(existingArea + addArea), floors: (Number(r && r.existingFloors) || 0) + (Number(r && r.addFloors) || 0) };
  }
  /* [2026.12.31.13] .59 2번 — 준공 후 대환 대환금액·근거 줄 갱신(신축·리모델링 공통) */
  function updateRefiUI(r) {
    var amt = document.getElementById("deckRefiAmt"); if (amt) amt.textContent = fmtMan(r.refiLoanMan) + "원";
    var base = document.getElementById("deckRefiBase"); if (base) base.textContent = refiBaseText(r);
  }
  function updateLoanPanelUI() {
    if (!S.D) return;
    if (S.purpose === "remodel") {
      var insRm = inp("remodel");
      var rRm = DeckCalc.calcRemodel(insRm, S.D);
      var rma = document.getElementById("deckRmLoanAmt"); if (rma) rma.textContent = fmtMan(rRm.loanMan) + "원";
      var rmb = document.getElementById("deckRmLoanBase"); if (rmb) rmb.textContent = "(수리비 " + fmtMan(rRm.repairMan) + " + 증축비 " + fmtMan(rRm.extensionMan) + ") × " + rRm.loanRatio + "%";
      var rmi = document.getElementById("deckRmInterestAmt"); if (rmi) rmi.textContent = fmtMan(rRm.interestMan) + "원";
      var rmb2 = document.getElementById("deckRmInterestBase"); if (rmb2) rmb2.textContent = remodelInterestBaseText(rRm, insRm);
      updateRefiUI(rRm);
      return;
    }
    if (S.purpose !== "rebuild") return;
    var ins = inp("rebuild");
    var r = DeckCalc.calcRebuild(ins, S.D, S.cases || DeckCalc.recommendCases(S.D, { target: S.target }));
    var landRow = document.getElementById("deckLoanLandRow");
    /* [2026.12.30.9] .44 — 1번: 주인(토지비 제외)도 보유 토지 담보대출 줄을 항상 표시한다 */
    if (landRow) landRow.hidden = false;
    var badge = document.getElementById("deckLoanBadge");
    if (badge) badge.textContent = loanBadgeText(r);
    var regHost = document.getElementById("deckRegLoanHost"); if (regHost) regHost.innerHTML = registryLoanBoxHtml(r);
    var la = document.getElementById("deckLandLoanAmt"); if (la) la.textContent = fmtMan(r.landLoanMan) + "원";
    var lb = document.getElementById("deckLandLoanBase"); if (lb) lb.textContent = loanLandBaseText(r);
    var ba = document.getElementById("deckBldLoanAmt"); if (ba) ba.textContent = fmtMan(r.bldLoanMan) + "원";
    var bb = document.getElementById("deckBldLoanBase"); if (bb) bb.textContent = loanBldBaseText(r);
    var ia = document.getElementById("deckLoanInterestAmt"); if (ia) ia.textContent = fmtMan(r.interestMan) + "원";
    var ib = document.getElementById("deckLoanInterestBase"); if (ib) ib.textContent = loanInterestBaseText(r, ins);
    updateRefiUI(r);
  }
  function rateProductItemHtml(pr, field) {
    var avg = Number(pr.lend_rate_avg);
    if (!isFinite(avg)) return "";
    var mn = pr.lend_rate_min != null ? rateF2(pr.lend_rate_min) : "";
    var mx = pr.lend_rate_max != null ? rateF2(pr.lend_rate_max) : "";
    var range = (mn && mx) ? mn + "~" + mx + "%" : "";
    var tags = [];
    if (pr.mrtg_type_nm) tags.push(esc(pr.mrtg_type_nm));
    if (pr.rpay_type_nm) tags.push(esc(pr.rpay_type_nm));
    if (pr.lend_rate_type_nm) tags.push(esc(pr.lend_rate_type_nm));
    return '<button type="button" class="deck-rate-item" data-deck-rate-apply="1" data-deck-rate-field="' + esc(field) + '" data-deck-rate-value="' + esc(String(Math.round(avg * 100) / 100)) + '">' +
      '<span class="deck-rate-item-bank">' + bankBadgeHtml(pr.kor_co_nm) + '<span class="deck-rate-item-bankname">' + esc(pr.kor_co_nm || "은행명 미상") + '</span></span>' +
      '<span class="deck-rate-item-main"><span class="deck-rate-prdt">' + esc(pr.fin_prdt_nm || "상품명 없음") + '</span>' + (tags.length ? '<span class="deck-rate-tags">' + tags.join(" · ") + '</span>' : '') + '</span>' +
      '<span class="deck-rate-val"><b>' + rateF2(avg) + '%</b>' + (range ? '<small>' + range + '</small>' : '') + '</span></button>';
  }
  function ratePopBodyHtml(rates, field, sort) {
    if (!rates) return '<div class="deck-loading">금감원 주담대 금리를 불러오는 중…</div>';
    if (!rates.ok) return '<div class="deck-loading err">' + esc(rates.error || "금감원 주담대 금리를 불러오지 못했어요. 금리는 직접 입력하세요.") + '</div>';
    var sm = rates.summary || {};
    var products = Array.isArray(rates.products) ? rates.products : [];
    var nProd = Number(rates.count || sm.product_count || products.length) || products.length;
    var html = '<div class="deck-rate-summary">평균 <b>' + rateF2(sm.avg) + '%</b> · 최저 ' + rateF2(sm.min) + '% ~ 최고 ' + rateF2(sm.max) + '% · 상품 <b>' + nProd + '개</b>' +
      (rates.fetched_at ? ' · ' + esc(String(rates.fetched_at).slice(0, 10)) + ' 기준' : '') + (rates.stale ? ' · 직전 캐시' : '') + '</div>' +
      '<div class="deck-rate-modes" role="tablist" aria-label="금리 목록 정렬">' +
      '<button type="button" role="tab" class="deck-rate-mode' + (sort === "rate" ? " on" : "") + '" data-deck-rate-sort="rate" aria-selected="' + (sort === "rate" ? "true" : "false") + '">낮은 금리순</button>' +
      '<button type="button" role="tab" class="deck-rate-mode' + (sort === "bank" ? " on" : "") + '" data-deck-rate-sort="bank" aria-selected="' + (sort === "bank" ? "true" : "false") + '">은행별</button></div>';
    var byAvg = function (a, b) { return (Number(a.lend_rate_avg) || 999) - (Number(b.lend_rate_avg) || 999) || String(a.kor_co_nm || "").localeCompare(String(b.kor_co_nm || "")); };
    var listHtml = "";
    if (sort === "bank") {
      var groups = {}, bankMeta = {};
      products.forEach(function (pr) { var nm = pr.kor_co_nm || "은행명 미상"; (groups[nm] = groups[nm] || []).push(pr); });
      (Array.isArray(rates.banks) ? rates.banks : []).forEach(function (b) { bankMeta[b.kor_co_nm] = b; });
      Object.keys(groups).sort(function (a, b) {
        var va = (bankMeta[a] && bankMeta[a].avg != null) ? Number(bankMeta[a].avg) : 999;
        var vb = (bankMeta[b] && bankMeta[b].avg != null) ? Number(bankMeta[b].avg) : 999;
        return va - vb || a.localeCompare(b);
      }).forEach(function (nm) {
        var items = groups[nm].slice().sort(byAvg);
        var bm = bankMeta[nm];
        listHtml += '<div class="deck-rate-bank-group" data-deck-rate-bank="' + esc(nm) + '"><div class="deck-rate-bank-head">' + bankBadgeHtml(nm) + '<b>' + esc(nm) + '</b>' +
          '<span>평균 ' + (bm && bm.avg != null ? rateF2(bm.avg) + '%' : "-") + ' · ' + items.length + '개</span></div>' +
          items.map(function (pr) { return rateProductItemHtml(pr, field); }).join("") + '</div>';
      });
    } else {
      listHtml = products.slice().sort(byAvg).map(function (pr) { return rateProductItemHtml(pr, field); }).join("");
    }
    if (!listHtml) listHtml = '<div class="deck-loading">표시할 금리 상품이 없어요.</div>';
    html += '<div class="deck-rate-list" id="deckRateList">' + listHtml + '</div>';
    return html;
  }
  /* ══ [2026.12.31.13] .59 2번 — 금리 [금리 보기] 적용 대상 단일 출처(준공 후 대환 추가) ══ */
  var RATE_TARGETS = {
    landLoanRate: { pk: "rebuild", key: "landLoanRate", label: "토지대출" },
    bldLoanRate: { pk: "rebuild", key: "bldLoanRate", label: "건축대출" },
    rbRefiRate: { pk: "rebuild", key: "refiRate", label: "준공 후 대환" },
    rmLoanRate: { pk: "remodel", key: "loanRate", label: "리모델링 대출" },
    rmRefiRate: { pk: "remodel", key: "refiRate", label: "준공 후 대환" },
  };
  function renderRatePop() {
    var el = document.getElementById("deckRatePop");
    if (!el || !S.ratePop) return;
    var field = RATE_TARGETS[S.ratePop.field] ? S.ratePop.field : "bldLoanRate";
    var label = RATE_TARGETS[field].label;
    var rates = null;
    try { rates = (typeof H.getMortgageRates === "function") ? H.getMortgageRates() : null; } catch (e) { rates = null; }
    var title = document.getElementById("deckRatePopTitle");
    if (title) title.innerHTML = '🏦 금감원 주담대 금리 <small>' + label + ' 금리 선택</small> ' + tipBtnHtml("rateSource", "금리 출처 안내 보기");
    var body = document.getElementById("deckRatePopBody");
    if (body) body.innerHTML = ratePopBodyHtml(rates, field, S.ratePop.sort === "bank" ? "bank" : "rate");
    var foot = document.getElementById("deckRatePopFoot");
    if (foot) foot.innerHTML = (rates && rates.fetched_at ? '<div class="deck-rate-src">기준 ' + esc(String(rates.fetched_at).slice(0, 10)) + ' ' + tipBtnHtml("rateSource", "금리 출처 안내 보기") + '</div>' : '') +
      '<a class="deck-rate-site" href="' + FINLIFE_SITE_URL + '" target="_blank" rel="noopener">금감원 금융상품한눈에 원본 사이트 ↗</a>';
  }
  function openRatePop(field) {
    if (!RATE_TARGETS[field]) field = "bldLoanRate";
    var prevSort = (S.ratePop && S.ratePop.sort === "bank") ? "bank" : "rate";
    S.ratePop = { field: field, sort: prevSort };
    try { if (typeof H.ensureMortgageRates === "function") H.ensureMortgageRates(); } catch (e) {}
    var el = document.getElementById("deckRatePop");
    if (!el) {
      el = document.createElement("div");
      el.id = "deckRatePop";
      el.className = "deck-pop-overlay";
      el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
      el.innerHTML = '<div class="deck-pop-card deck-rate-pop-card">' +
        '<div class="deck-pop-head"><h3 id="deckRatePopTitle"></h3><button type="button" class="deck-pop-x" data-deck-pop-close="rate" aria-label="닫기">×</button></div>' +
        '<div class="deck-pop-body" id="deckRatePopBody"></div><div class="deck-pop-foot" id="deckRatePopFoot"></div></div>';
      document.body.appendChild(el);
      el.addEventListener("click", function (e) {
        if (e.target === el) { closeRatePop(); return; }
        var xb = e.target.closest ? e.target.closest("[data-deck-pop-close]") : null;
        if (xb) { closeRatePop(); return; }
        var sb = e.target.closest ? e.target.closest("[data-deck-rate-sort]") : null;
        if (sb) { if (S.ratePop) { S.ratePop.sort = sb.getAttribute("data-deck-rate-sort") === "bank" ? "bank" : "rate"; renderRatePop(); } return; }
        var it = e.target.closest ? e.target.closest("[data-deck-rate-apply]") : null;
        if (it) { applyMortgageRate(it.getAttribute("data-deck-rate-field"), Number(it.getAttribute("data-deck-rate-value"))); }
      });
    }
    renderRatePop();
    el.classList.add("open");
    try { document.body.classList.add("deck-pop-open"); } catch (e) {}
  }
  function closeRatePop() {
    S.ratePop = null;
    var el = document.getElementById("deckRatePop"); if (el) el.classList.remove("open");
    try { if (!document.querySelector(".deck-pop-overlay.open")) document.body.classList.remove("deck-pop-open"); } catch (e) {}
  }
  function applyMortgageRate(field, value) {
    var tg = RATE_TARGETS[field];
    if (!tg || !isFinite(value)) return;
    var v = Math.round(Number(value) * 100) / 100;
    var ins = inp(tg.pk);
    ins[tg.key] = v;
    if (!ins._touched) ins._touched = {};
    ins._touched[tg.key] = true;
    setFieldValue(tg.pk, tg.key, v);
    S._userEdited = true;
    patchOutputs();
    markDraftEdited();
    closeRatePop();
    toast(tg.label + " 금리 " + v + "% 적용");
  }
  function rentBasisText(D, base, gfaPyeong, kind) {
    var ry = (D && D.rentYield) || {};
    var rf = Number(base && base.rentFactor != null ? base.rentFactor : 1);
    var unit = kind === "deposit" ? Number(ry.unitDepositManPy || 0) : Number(ry.unitRentManPy || 0);
    if (ry.available && unit > 0) return "주변 임대시세 평당 " + (kind === "deposit" ? "보증금 " : "월세 ") + comma(unit) + "만원 × 연면적 " + gfaPyeong + "평 × 용도 계수 " + rf + "(" + (base ? base.name : "") + ")";
    return "주변 임대시세 표본 부족 — 자동 0원";
  }
  function basisRowsFor(D, ins, cases) {
    var r = DeckCalc.calcRebuild(ins, D, cases);
    var base = null;
    for (var i = 0; i < cases.length; i++) if (cases[i].key === ins.caseKey) base = cases[i];
    if (!base) base = cases[0] || {};
    var zone = D.zone || "미확인";
    var legalBcr = Number(D.bcrPct) || 0, legalFar = Number(D.farPct) || 0;
    var overB = legalBcr > 0 && (Number(r.bcrPct) || 0) > legalBcr + 0.05;
    var overF = legalFar > 0 && (Number(r.farPct) || 0) > legalFar + 0.05;
    var def = USE_DEFS[base.useKey] || {};
    var designPct = clamp(num(ins.designPct, 5.5), 0, 30);
    var contingencyPct = clamp(num(ins.contingencyPct, 3.0), 0, 30);
    var rows = [];
    rows.push({ label: "층수", value: r.floors + "층", basis: "용도지역 " + zone + " 조례(법정) 용적률 " + legalFar + "% ÷ 건폐율 " + legalBcr + "% = 기본 " + Math.ceil(legalFar / Math.max(1, legalBcr) - 1e-9) + "층(올림) · " + (base.name || "") + "(" + (base.tag || "") + ") 기준 " + r.floors + "층 · 최대 용적률 고정 방식(총 연면적 = min(대지 × " + legalFar + "%, 층수 × 대지 × " + legalBcr + "%), 층당 바닥면적 = 총 연면적 ÷ 층수)" });
    rows.push({ label: "층고", value: "기준층 " + r.floorHeightM + "m · 1층 " + r.firstFloorH + "m", basis: (base.name || "용도") + " 용도별 층고 자동 적용 — 1층은 용도별 기준층고 + 필로티 +0.6m, 기준층은 용도별 층고 기준" });
    rows.push({ label: "건폐율·용적률", value: "조례(법정) " + legalBcr + "% · " + legalFar + "% → 적용 " + r.bcrPct + "% (" + (r.bcrRatioPct != null ? r.bcrRatioPct : "-") + "%) · " + r.farPct + "% (" + (r.farRatioPct != null ? r.farRatioPct : "-") + "%)", basis: "적용 건폐율 = " + areaLabel("1층 바닥", r.footprintM2) + " ÷ " + areaLabel("대지", D.landAreaM2) + " · 적용 용적률 = " + areaLabel("합계 연면적", r.gfaM2) + " ÷ " + areaLabel("대지", D.landAreaM2) + " (최대 바닥 " + areaOne(r.maxFootprintM2) + " · 최대 연면적 " + areaOne(r.maxGfaM2) + " · 일조권 후퇴 감소 " + areaLabel("바닥", r.setbackLossM2 || 0) + " 반영)" + ((overB || overF) ? " · ⚠ 법정 상한 초과" : "") });
    rows.push({ label: "철거비", value: fmtMan(r.demolitionMan) + "원", basis: r.basisDemolition });
    rows.push({ label: "신축비", value: fmtMan(r.constructionMan) + "원", basis: "신축 연면적 " + r.gfaPyeong + "평 × 기본 평당 단가 " + comma(base.baseUnitManPy || 0) + "만원 × 용도 계수 " + (base.costFactor != null ? base.costFactor : 1) + " → 평당 " + comma(r.constructionUnitManPy) + "만원. " + r.basisConstruction });
    /* [2026.12.30.7] .42 — 10번: 지하1층 상가·근생 추천 근거(법제처 기준) */
    rows.push({ label: "지하1층 상가·근생", value: r.basementShop ? (r.basementAreaPy + "평 · " + fmtMan(r.basementMan + r.basementStairMan) + "원") : (r.basementAllowed ? "미포함 (옵션 해제)" : "추천 제외 — " + r.basementAllowedReason),
      basis: "「건축법」 제53조 제2항(신설 2023.12.26 · 현행 시행 2026.11.12) — 단독·공동주택 지하층 거실(반지하) 원칙 금지(조례로 허용하는 경우 예외) → 다가구·다세대 지하 주거 추천 제외\n" +
        "「건축법 시행령」 제119조 제1항 제4호·제9호(2026. 11. 12.) — 지하층은 용적률·층수 산입 제외(지상 " + areaLabel("연면적", r.gfaM2) + "에 미포함)\n" +
        "「건축법 시행령」 제34조 제2항 제5호 — 지하 거실 바닥면적 200㎡ 이상 → 직통계단 2개소 이상 의무" + (r.basementStairRequired ? " (이 필지 " + areaLabel("지하 바닥", r.basementAreaM2) + " → 계단 2개소 추가 " + fmtMan(r.basementStairMan) + "원 반영)" : " (이 필지 " + areaLabel("지하 바닥", r.basementAreaM2) + " → 법정 200㎡ 미만으로 의무 아님)") + "\n" +
        "「건축법 시행령」 제35조 — 5층 이상 또는 지하 2층 이하 층은 피난계단·특별피난계단 설치 의무(일부 예외) → 본 앱은 리스크 안내상 지하 2층 이상 기본 추천 제외(지하1층만)\n" +
        "직방 인근 지하층 실호가(p.floorRent) 우선 연동 · 표본 없으면 상가 지하 임대료 계수 " + r.basementRentCoef + " 적용 — " + (r.basementRentBasis || "미적용") + " · 굴착·방수 공사비 지상 대비 " + r.basementCostFactor + "배 가산" });
    rows.push({ label: "설계·인허가", value: designPct.toFixed(1) + "% · " + fmtMan(r.designMan) + "원", basis: "신축비 " + fmtMan(r.constructionMan) + "원 × " + designPct.toFixed(1) + "% (기본 5.5%)" });
    rows.push({ label: "예비비", value: contingencyPct.toFixed(1) + "% · " + fmtMan(r.contingencyMan) + "원", basis: "신축비 " + fmtMan(r.constructionMan) + "원 × " + contingencyPct.toFixed(1) + "% (기본 3.0%)" });
    rows.push({ label: "예상 매각가", value: r.saleValueMan > 0 ? fmtMan(r.saleValueMan) + "원" : "표본 부족", basis: r.basisSale });
    rows.push({ label: "예상 보증금", value: r.depositMan > 0 ? fmtMan(r.depositMan) + "원" : "-", basis: rentBasisText(D, base, r.gfaPyeong, "deposit") });
    rows.push({ label: "예상 월세", value: r.monthlyRentMan > 0 ? fmtMan(r.monthlyRentMan) + "원" : "-", basis: rentBasisText(D, base, r.gfaPyeong, "rent") });
    var landPct = r.landLoanLtv, bldPct = r.bldLoanRatio;
    var landTxt = r.includeLand
      ? ((r.landAskApplied ? "주인 호가 " : "토지 추정시세 ") + fmtMan(r.landEstMan) + "원 × " + landPct + "%")
      : ("주인(토지 취득비 제외) · 보유 토지 추정시세 " + fmtMan(r.landEstMan) + "원 × " + landPct + "%" + (r.landLoanCapped ? " → 조달 필요액 " + fmtMan(r.landLoanMan) + "원까지 적용" : ""));
    var _bst = r.stages || loanDefaults().constructionStages(r.months);
    rows.push({ label: "대출 (비율 자동)", value: "토지 " + fmtMan(r.landLoanEffMan) + "원 + 건축 " + fmtMan(r.bldLoanMan) + "원 · 이자 " + fmtMan(r.interestMan) + "원", basis: landTxt + " · 건축 신축비 " + fmtMan(r.constructionMan) + "원 × " + bldPct + "% · 금리 연 " + (ins.landLoanRate != null ? ins.landLoanRate : loanDefaults().policyFor(ins._target || "buyer", D.baseRate).rebuild.landLoanRate) + "% / " + (ins.bldLoanRate != null ? ins.bldLoanRate : loanDefaults().policyFor(ins._target || "buyer", D.baseRate).rebuild.bldLoanRate) + "% · 공사기간 " + r.months + "개월 = 인허가 " + _bst.permit + " + 철거·시공 " + _bst.build + " + 사용승인 " + _bst.approval + " — 토지대출 전체 " + _bst.total + "개월 100% · 건축대출 시공 " + _bst.build + "개월만 기성고 평균 50%" });
    if (r.refi) rows.push({ label: "준공 후 대환", value: fmtMan(r.refiLoanMan) + "원 · 월 이자 " + fmtMan(r.refiMonthlyInterestMan) + "원", basis: refiBaseText(r) + " · 월 순수익 " + fmtMan(r.monthlyNetIncomeMan) + "원 (월 임대수익 " + fmtMan(r.monthlyRentMan) + "원 − 월 대출이자 " + fmtMan(r.refiMonthlyInterestMan) + "원)" });
    var pk = r.parking.parking;
    rows.push({ label: "주차 대수", value: "법정 " + pk.count + "대", basis: ((lawText("parkingDecree") ? ("주차장법 시행령 " + lawText("parkingDecree").table + "(" + lawText("parkingDecree").effectiveDot + ")") : "주차장법 시행령 [별표 1](시행 2026. 8. 28.)") + " — ") + pk.label + " " + pk.basis + (pk.approx ? " · 주거 유형은 전용률 70% 기준 참고치" : "") + ". " + pk.local_note });
    var feas = r.parking.resolved.feas || {};
    var feasTxt = ["outdoor", "pilotis", "mechanical", "underground"].map(function (k) {
      var f = feas[k] || {};
      return DeckCalc.parkingModeLabel(k) + (f.ok ? " 가능" : " 불가") + (f.reason ? "(" + f.reason + ")" : "");
    }).join(" · ");
    rows.push({ label: "주차 방식 (자동 선정)", value: r.parking.modeLabel + (r.parkingCostMan > 0 ? " · " + fmtMan(r.parkingCostMan) + "원" : " · 추가 시공비 없음"), basis: "자동 선정 이유 — " + r.parking.resolved.reason + " · " + r.parking.costDetail + "\n가능 방식 — " + feasTxt });
    return { rows: rows, r: r, base: base, zone: zone, legalBcr: legalBcr, legalFar: legalFar, overB: overB, overF: overF };
  }
  function basisTableHtml(info) {
    return '<div class="deck-basis-hint">아래 값은 공공 자료와 현재 대안·입력값으로 자동 계산되었습니다. 바꾸고 싶은 항목은 각 제목의 ? 도움말이나 [금리 보기]에서 확인하세요.</div>' +
      '<div class="deck-basis-wrap"><table class="deck-basis-table" id="deckBasisTable"><thead><tr><th>항목</th><th>적용값</th><th>산정 근거</th></tr></thead><tbody>' +
      info.rows.map(function (rw) {
        return '<tr><td class="deck-basis-k">' + esc(rw.label) + '</td><td class="deck-basis-v">' + esc(rw.value) + '</td><td class="deck-basis-r">' + esc(rw.basis).replace(/\n/g, "<br>") + '</td></tr>';
      }).join("") + '</tbody></table></div>';
  }
  /* [2026.12.30.7] .42 — 13번: 리모델링 · 용도변경 자동 산정 근거 표 */
  function remodelBasisRows(D, ins) {
    ins = ins || {};
    var r = DeckCalc.calcRemodel(ins, D);
    var lg = r.legal || {};
    var zone = D.zone || "미확인";
    var rows = [];
    rows.push({ label: isMultiDong(D) ? ("기존 연면적 (전체 " + bldDongs(D).length + "동 합계)") : "기존 연면적", value: areaOne(r.areaPyeong * PY), basis: "건축물대장 " + areaLabel("연면적", bldTotArea(D)) + (isMultiDong(D) ? " (" + bldDongs(D).length + "동 합계)" : "") + " (기존 " + r.existingFloors + "층 · 자동)" });
    rows.push({ label: "기존 수리비 단가", value: comma(r.costPerPyeong) + "만원/평", basis: "상가·상업·업무 75만원/평 · 주택 등 85만원/평 참고 단가 자동 적용(직접 수정 없음)" });
    rows.push({ label: "총 수리비", value: fmtMan(r.repairMan) + "원", basis: "기존 " + areaLabel("연면적", r.areaPyeong * PY) + " × " + r.costPerPyeong + "만원/평 = " + fmtMan(r.repairMan) + "원" });
    rows.push({ label: "증축 단가", value: comma(r.addCostPerPyeong) + "만원/평", basis: "신축비 참고 단가(기본 평당 단가 × 용도 계수) 자동 적용 — 신축뼈대+마감 기준" });
    rows.push({ label: "수직증축", value: r.addFloors + "개층 · " + fmtMan(r.extensionMan) + "원", basis: "층당 " + r.floorAreaPyeong + "평 × " + r.addFloors + "개층 × " + comma(r.addCostPerPyeong) + "만원/평 · 법적 한도 최대 " + (lg.maxAdd || 0) + "개층 — " + (lg.shortBasis || "") });
    rows.push({ label: "가치 상승률", value: fmtPct(r.valueUpliftPct, 0), basis: "추정시세 " + fmtMan(r.estMan) + "원 × " + r.valueUpliftPct + "% = +" + fmtMan(r.valueUpliftMan) + "원(기본 12% 자동)" + (r.addedValueMan ? " + 증축 가치 +" + fmtMan(r.addedValueMan) + "원" : "") + (r.valueIncomeApplied ? " → 수익환원 교차검증 후 최종 가치 " + fmtMan(r.valueAfterMan) + "원 (변화 " + r.valueGainTxt + ")" : "") });
    rows.push({ label: "현재 월세 · 인상률", value: fmtMan(r.rentBeforeMan) + "원 → " + fmtMan(r.rentAfterMan) + "원", basis: "주변 임대시세(직방·실거래) 자동 초기값 · 월세 인상률 " + r.rentUpliftPct + "% + 증축분, 층별 용도·세부시설·층고에 따른 층별 배분(직방 층별 실호가 우선)" });
    rows.push({ label: "대출 (비율 자동)", value: fmtMan(r.loanMan) + "원 · 이자 " + fmtMan(r.interestMan) + "원", basis: "(수리비 " + fmtMan(r.repairMan) + " + 증축비 " + fmtMan(r.extensionMan) + ") × 대출비율 " + r.loanRatio + "% · 금리 연 " + r.loanRate + "% × " + ins.months + "개월 ÷ 12" });
    if (r.refi) rows.push({ label: "준공 후 대환", value: fmtMan(r.refiLoanMan) + "원 · 월 이자 " + fmtMan(r.refiMonthlyInterestMan) + "원", basis: refiBaseText(r) + " · 월 순수익 " + fmtMan(r.monthlyNetIncomeMan) + "원 (월 임대수익 " + fmtMan(r.rentAfterMan) + "원 − 월 대출이자 " + fmtMan(r.refiMonthlyInterestMan) + "원)" });
    rows.push({ label: "층별 용도 · 주차", value: "법정 주차 " + ((r.parking && r.parking.count) || 0) + "대", basis: (r.parking && r.parking.basis) || "" });
    rows.push({ label: "법적 증축 한도", value: "최대 " + (lg.maxAdd || 0) + "개층", basis: (lg.basis || []).join("\n") });
    return { rows: rows, r: r, base: null, zone: zone, legalBcr: Number(D.bcrPct) || 0, legalFar: Number(D.farPct) || 0, overB: false, overF: false };
  }
  function renderBasisPop() {
    if (!S.D) return;
    var body = document.getElementById("deckBasisPopBody");
    var title = document.getElementById("deckBasisPopTitle");
    if (S.purpose === "rebuild") {
      var ins = inp("rebuild");
      var cases = S.cases || DeckCalc.recommendCases(S.D, { target: S.target });
      if (title) title.innerHTML = 'ⓘ 자동 산정 근거 <small>층수·층고·건폐율·철거비·신축비·지하1층 상가·설계·예비비·매각가·임대료·대출·주차</small>';
      if (body) body.innerHTML = basisTableHtml(basisRowsFor(S.D, ins, cases));
    } else if (S.purpose === "remodel") {
      var insRm = inp("remodel");
      if (title) title.innerHTML = 'ⓘ 자동 산정 근거 <small>기존 연면적·수리비 단가·총 수리비·증축 단가·가치 상승률·현재 월세·대출·주차</small>';
      if (body) body.innerHTML = basisTableHtml(remodelBasisRows(S.D, insRm));
    }
  }
  function openBasisPop() {
    if (!S.D || (S.purpose !== "rebuild" && S.purpose !== "remodel")) return;
    var el = document.getElementById("deckBasisPop");
    if (!el) {
      el = document.createElement("div");
      el.id = "deckBasisPop"; el.className = "deck-pop-overlay";
      el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
      el.innerHTML = '<div class="deck-pop-card deck-basis-pop-card">' +
        '<div class="deck-pop-head"><h3 id="deckBasisPopTitle">ⓘ 자동 산정 근거 ' + tipBtnHtml("basisFoot", "자동 산정 근거 안내 보기") + '</h3>' +
        '<button type="button" class="deck-pop-x" data-deck-pop-close="basis" aria-label="닫기">×</button></div>' +
        '<div class="deck-pop-body" id="deckBasisPopBody"></div>' +
        '<div class="deck-pop-foot"><button type="button" class="deck-btn primary" data-deck-pop-close="basis">닫기</button></div></div>';
      document.body.appendChild(el);
      el.addEventListener("click", function (e) {
        if (e.target === el) { closeBasisPop(); return; }
        var xb = e.target.closest ? e.target.closest("[data-deck-pop-close]") : null;
        if (xb) closeBasisPop();
      });
    }
    renderBasisPop();
    el.classList.add("open");
    try { document.body.classList.add("deck-pop-open"); } catch (e) {}
  }
  function closeBasisPop() {
    var el = document.getElementById("deckBasisPop"); if (el) el.classList.remove("open");
    try { if (!document.querySelector(".deck-pop-overlay.open")) document.body.classList.remove("deck-pop-open"); } catch (e) {}
  }

  /* [2026.12.30.2] 37번 — 추천안 비교표도 주인 호가(매수인 토지가)를 반영해 다시 계산
     [2026.12.30.4] .39 — 대안별 기억 입력(caseInputs[caseKey])이 있으면 그 입력값으로 계산한다 */
  function calcRebuildCaseWithAsk(c) {
    var D = S.D; if (!D || !c) return null;
    var saved = (S.caseInputs && S.caseInputs[c.key]) ? S.caseInputs[c.key] : null;
    if (saved) {
      saved._askMan = (S.askMan > 0) ? S.askMan : 0;
      saved._target = normTarget(S.target);
      return DeckCalc.calcRebuild(saved, D, S.cases || DeckCalc.recommendCases(D, { target: S.target }));
    }
    var base = inp("rebuild");
    var ins = {};
    Object.keys(base).forEach(function (k) { ins[k] = base[k]; });
    ins.caseKey = c.key; ins.floors = c.floors; ins.floorHeightM = c.floorHeightM;
    ins.demolitionMan = c.demolitionMan; ins.constructionMan = c.constructionMan; ins.months = c.periodMonths;
    ins.saleValueMan = c.saleValueMan;
    ins.monthlyRentMan = c.monthlyRentMan; ins.depositMan = c.depositMan; ins.floorUses = null;
    ins._touched = {}; ins._askMan = (S.askMan > 0) ? S.askMan : 0; ins._target = normTarget(S.target);
    return DeckCalc.calcRebuild(ins, D, S.cases || DeckCalc.recommendCases(D, { target: S.target }));
  }
  /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 분석 모드: `추천안 · 대안 비교` 표·카드 없이
     사업비 · 층수 · 주차 · 실거래 기반 매각가·임대료 수익성만 단일 카드로 깔끔하게 표시한다. ══ */
  /* 공장/창고 단독 카드·리포트 공용 데이터(단일 출처) — 화면 단독 카드와 3 통합 리포트가 같은 문장·숫자를 쓴다 */
  function industrialSummaryData(c) {
    var D = S.D;
    if (!c || !isIndustrialCase(c)) return null;
    var r = null; try { r = calcRebuildCaseWithAsk(c); } catch (eInd) { r = null; }
    if (!r) return null;
    var IM2 = indMod();
    var isSale = rebuildSaleLabelMode(r);
    var pl = rebuildProfitLabels(r, isSale);
    var pk = (r.parking && r.parking.parking) || {};
    var parkModeLbl = (r.parking && r.parking.modeLabel) || "";
    var zInfo = r.zoneFloorInfo || (DeckCalc.zoneFloorInfo ? DeckCalc.zoneFloorInfo(D.zone, r.useKey) : null);
    var zCapTxt = (zInfo && zInfo.hasLimit) ? ("법정 층수 상한 " + zInfo.maxFloors + "층 이하 (" + zInfo.bylaw + ")") : "법정 층수 상한 없음";
    var ruleP = IM2 ? IM2.parkRuleFor(r.useKey) : null;
    var parkLabel = pk.label || (ruleP ? ruleP.label : "");
    var parkDiv = Number(pk.divisor_m2 || (ruleP ? ruleP.divisor : 0)) || 0;
    var parkBasis = "시설면적 " + comma(parkDiv) + "㎡당 1대(" + parkLabel + ") — " + (Number(pk.raw) || 0).toFixed(2) + " → " + (Number(pk.count) || 0) + "대";
    var saleSub = r.saleAssumption
      ? ("참고 추정치 — 공장·창고 실거래 표본 없음 · 토지 추정가 + 연면적 × 공장/창고 표준 신축단가 " + comma(Number(r.saleUnitManPy) || 0) + "만원/평")
      : ("공장·창고 실거래 " + (Number(r.saleSampleN) || 0) + "건 대지 평당 중앙값 " + comma(Number(r.saleUnitManPy) || 0) + "만원/평 기준");
    var rentSub = "참고 추정치 — 공장·창고 임대 실거래·호가 없음 · 실거래 기반 매각가 × 참고 환원율 역산";
    var profitLbl = pl.owner ? pl.realRow : pl.profitRow;
    var profitVal = pl.owner ? pl.realTxt : pl.profitTxt;
    var profitCls = pl.owner ? pl.realCls : pl.profitCls;
    var rows = [
      { id: "indCardScale", k: "유형 · 규모", v: c.tag + " " + r.name + " " + r.floors + "층 · 연면적 " + areaPairDot(r.gfaM2), s: "건폐율 " + r.bcrPct + "% · 용적률 " + r.farPct + "% (법정 " + r.legalBcrPct + "% · " + r.legalFarPct + "%)" },
      { id: "indCardFloors", k: "층수 상한", v: zCapTxt, s: (zInfo && zInfo.hasLimit) ? ("「국토의 계획 및 이용에 관한 법률 시행령」 " + (zInfo.bylaw || "") + " — 필로티 포함") : "공업지역 등 — 법정 층수 제한 없음(조례·용적률에 따름)" },
      { id: "indCardCost", k: "총사업비", v: fmtMan(r.totalProjectCostMan) + "원", s: "토지 " + (r.includeLand ? "포함" : "제외") + " · 신축비 " + fmtMan(r.constructionMan) + "원(평당 " + comma(r.constructionUnitManPy) + "만원 · 공장/창고 표준 신축단가 참고 추정치) · 설계·예비비·이자 포함" },
      { id: "indCardParking", k: "주차", v: "법정 " + (Number(pk.count) || 0) + "대 · " + parkModeLbl, s: parkBasis + " · 소수점 0.5 이상 올림/1대 미만 0대 · 조례 ±50% 강화·완화 가능" },
      { id: "indCardSale", k: "예상 매각가", v: r.saleValueMan > 0 ? fmtMan(r.saleValueMan) + "원" : "표본 부족", s: saleSub },
      { id: "indCardRent", k: "임대 수익성", v: (r.monthlyRentMan > 0 ? ("월 " + fmtMan(r.monthlyRentMan) + "원") : "-") + (pl.realNetYieldPct != null ? (" · 보유 시 순수익률(세전) " + pl.realNetYieldPct + "%") : ""), s: rentSub },
      { id: "indCardProfit", k: profitLbl, v: profitVal, s: pl.owner ? pl.profitKpiSub : (pl.roePct != null ? ("ROE " + pl.roePct + "% · 마진 " + (pl.marginPct != null ? pl.marginPct + "%" : "-")) : ""), cls: profitCls }
    ];
    return { c: c, r: r, pl: pl, zInfo: zInfo, zCapTxt: zCapTxt, pk: pk, parkModeLbl: parkModeLbl, rows: rows };
  }
  function industrialCaseForSummary() {
    var cases = S.cases || [];
    var ins = S.inputs && S.inputs.rebuild ? S.inputs.rebuild : {};
    var c = caseByKey(ins.caseKey);
    if (isIndustrialCase(c)) return c;
    var selInd = (S.selectedCases || []).filter(function (k) { return isIndustrialCase(caseByKey(k)); });
    for (var j = 0; j < cases.length; j++) if (selInd.indexOf(cases[j].key) >= 0) return cases[j];
    return null;
  }
  function industrialSummaryHtml() {
    var data = industrialSummaryData(industrialCaseForSummary());
    if (!data) return "";
    var r = data.r;
    var grid = data.rows.map(function (x) {
      return '<div class="deck-ind-row" id="' + x.id + '"><div class="deck-ind-k">' + esc(x.k) + '</div><div class="deck-ind-v"><b class="' + (x.cls || "") + '">' + esc(x.v) + '</b><div class="deck-ind-s">' + esc(x.s) + '</div></div></div>';
    }).join("");
    /* [2027.01.01.17] .83 3번 — 공장/창고 카드의 조건부 안내는 배지·노트 박스 대신 같은 공용 ? 툴팁(data-deck-tip="indCond")으로 통일 */
    return '<div class="deck-panel deck-cases-panel deck-industrial-panel" id="deckIndustrialSummary">' +
      '<h4>🏭 공장/창고 단독 분석 <button type="button" class="deck-tip-btn deck-ind-cond-tip" id="deckIndustrialCondTip" data-deck-tip="indCond" aria-label="공장/창고 조건부 가능 안내" aria-expanded="false">?</button> <small>상가·주거 대안과 비교하지 않고 단독으로 분석합니다</small></h4>' +
      '<div class="deck-ind-grid" id="deckIndustrialGrid">' + grid + '</div>' +
      '<div class="deck-note" id="deckIndustrialFootNote">※ 공장·창고는 직방 상가 임대 호가·권리금을 적용하지 않습니다. 매매·임대 실거래 표본이 없을 때의 금액은 표준 단가 기준 <b>참고 추정치</b>입니다.</div>' +
      '</div>';
  }
  function rebuildCasesTable() {
    var D = S.D;
    var cases = S.cases || DeckCalc.recommendCases(D, { target: S.target });
    /* [2027.01.01.17] .83 2번 — 공장/창고 안을 보고 있으면 비교표 대신 단독 분석 카드만 표시(공장 vs 다세대 비교 원천 차단) */
    if (industrialCaseActive() || industrialSelected()) {
      var indHtml = industrialSummaryHtml();
      if (indHtml) return indHtml;
    }
    var curKey = inp("rebuild").caseKey;
    var selKeys = (S.selectedCases && S.selectedCases.length) ? S.selectedCases : cases.map(function (c) { return c.key; });
    var shown = cases.filter(function (c) { return selKeys.indexOf(c.key) >= 0; });
    if (!shown.length) shown = cases;
    /* ══ [2026.12.31.6] .52 15번 — 비교표 데이터를 AlternativeComparer 모듈로 통일 ══
       · 모든 안을 calcRebuild 로 실제 계산(주차비·세대수·분양지표·매각가 엔진까지 일치)
       · 분양형(다세대·오피스텔)은 매각가/분양가 · 예상 수익(매각가 / 분양가 기준) · N세대·분양 마진 컬럼으로 표시
       · 적자 안은 추천안 대신 `적자 · 손실 최소 안` / `사업성 미달` 배지 + 전 안 적자 배너 */
    var resultsByKey = {};
    shown.forEach(function (c) {
      try {
        var rc = calcRebuildCaseWithAsk(c);
        if (rc) resultsByKey[c.key] = rc;
      } catch (eC) {}
    });
    var comparer = new global.AlternativeComparer();
    var comp = comparer.build(shown, resultsByKey, { currentKey: curKey, D: D });
    /* ══ [2026.12.31.14] .60 7·9·11·12번 — 비교표 단일 데이터(items)로 PC 표·폰 카드 두 레이아웃 렌더
       · 7번: 규모 셀 = `7층 · 연면적 246.7평`(선택 단위) · 11번: 낱글자 줄바꿈 금지용 nowrap 숫자 토막
       · 9번: 매각가/분양가 라벨을 값 아래에도 명시 · 11번: 헤더 `매각가 / 분양가`
       · 12번: 별도 설명 영역 삭제(표·배지만 — 사람이 보고 판단) */
    var items = comp.rows.map(function (x) {
      var c = null;
      for (var i = 0; i < shown.length; i++) if (shown[i].key === x.key) c = shown[i];
      var badgeCls = x.statusCls === "deficit" ? "red" : (x.statusCls === "recommend" ? "blue" : "gray");
      var isSale = !!x.isSaleType;
      var saleLbl = salePriceLabel(isSale);
      var basisLbl = saleBasisLabel(isSale);
      var gfaTxt = "연면적 " + areaOne(x.gfaM2);
      /* [2027.01.01.8] .74 4번 — `규모` 칸 문구는 rebuildScaleParts 공통 헬퍼(종합 대안 비교·리포트와 단일 출처) */
      var hh = x.households || {};
      var _spX = rebuildScaleParts(x);
      var scaleTxt = _spX.main;
      var scaleSub = _spX.sub;
      /* [2027.01.01.4] .70 — 땅값 반영 실제 순이익·마진·임대 실제 순수익률(단일 헬퍼) */
      var pl = rebuildProfitLabels(x, isSale);
      /* ══ [2027.01.01.5] .71 — 마지막 칼럼(`운영 / 분양 지표`)을 4번째 KPI 카드와 같은 대칭 표현으로 통일 ══
         · 임대형: 큰 숫자 `보유 시 순수익률 -0.2%`(음수 neg·양수 acc) / 작은 부제 `보증금 … / 연 월세 …원`
         · 분양형: 큰 숫자 `분양 마진 -49.6%`(음수 neg·양수 acc) / 작은 부제 `N세대 · 세대당 …원` */
      var metricBig = "-", metricCls = "", metricSub = "";
      if (isSale) {
        if (pl.marginPct != null) { metricBig = "분양 마진 " + pl.marginPct + "%"; metricCls = Number(pl.marginPct) < 0 ? "neg" : "acc"; }
        metricSub = (hh.total ? (hh.total + "세대 · 세대당 " + fmtMan(hh.perHouseholdSaleMan || 0) + "원") : gfaTxt);
      } else {
        if (pl.realNetYieldPct != null) { metricBig = "보유 시 순수익률 " + pl.realNetYieldPct + "%"; metricCls = Number(pl.realNetYieldPct) < 0 ? "neg" : "acc"; }
        metricSub = (x.depositMan > 0 || x.annualRentMan > 0) ? ("보증금 " + fmtMan(x.depositMan) + "원 / 연 월세 " + fmtMan(x.annualRentMan) + "원") : "임대 표본 부족";
      }
      var metricHtml = '<b class="' + metricCls + '">' + esc(metricBig) + '</b><br><span class="deck-cc-sub">' + esc(metricSub) + '</span>';
      var saleTxt = x.saleValueMan > 0 ? fmtMan(x.saleValueMan) + "원" : "표본 부족";
      /* ══ [2027.01.01.4] .70 — 주인: 큰 숫자 = 매각/분양 시 실제 순이익(땅값 차감) · 부제 = 회수 현금 … · 땅값 차감 ══ */
      var profitTxt = pl.owner ? pl.realTxt : pl.profitTxt;
      var _pSign = pl.owner ? pl.realNetProfitMan : x.profitMan;
      var profitCls = profitTxt === "-" ? "" : ((_pSign != null && Number(_pSign) >= 0) ? "tx-acc" : "tx-neg");
      var profitTitle = pl.owner ? pl.profitKpi : "예상 수익";
      var profitLabel = pl.owner ? ("회수 현금 " + pl.profitTxt + " · 땅값 차감") : basisLbl;
      var cc = {
        key: x.key, sel: x.key === curKey, deficit: !!x.isDeficit, isSale: isSale,
        tag: x.tagLabel, status: x.statusLabel, badgeCls: badgeCls, name: x.name,
        extraBadges: (c && c.conditional ? ' <span class="deck-badge amber" title="' + esc(c.condText || "") + '">조건부</span>' : ''),
        scaleTxt: scaleTxt, scaleSub: scaleSub, totalTxt: fmtMan(x.totalProjectCostMan) + "원",
        saleLbl: saleLbl, saleTxt: saleTxt, basisLbl: basisLbl,
        profitTxt: profitTxt, profitCls: profitCls, profitTitle: profitTitle, profitLabel: profitLabel,
        owner: pl.owner, metricHtml: metricHtml,
      };
      return cc;
    });
    var rows = items.map(function (it) {
      return '<tr class="' + (it.sel ? "sel" : "") + (it.deficit ? " deficit" : "") + '"><td><b>' + esc(it.tag) + '</b> <span class="deck-badge ' + it.badgeCls + '">' + esc(it.status) + '</span>' +
        (it.sel ? ' <span class="deck-badge blue">✓ 선택</span>' : '') + it.extraBadges +
        '<br>' + esc(it.name) + '</td>' +
        '<td><span class="deck-nw">' + esc(it.scaleTxt) + '</span>' + (it.scaleSub ? '<br><span class="deck-cc-sub">' + esc(it.scaleSub) + '</span>' : '') + '</td>' +
        '<td class="r"><span class="deck-nw">' + esc(it.totalTxt) + '</span></td>' +
        '<td class="r"><span class="deck-nw">' + esc(it.saleTxt) + '</span><br><span class="deck-cc-sub">' + esc(it.saleLbl) + '</span></td>' +
        '<td class="r">' + (it.profitTxt !== "-" ? '<span class="deck-nw"><b class="' + it.profitCls + '">' + esc(it.profitTxt) + '</b></span><br><span class="deck-cc-sub">' + esc(it.profitLabel) + '</span>' : '-') + '</td>' +
        '<td class="r">' + it.metricHtml + '</td></tr>';
    }).join("");
    var cards = items.map(function (it) {
      return '<div class="deck-case-card' + (it.sel ? " sel" : "") + (it.deficit ? " deficit" : "") + '" data-case-key="' + esc(it.key) + '">' +
        '<div class="deck-cc-head"><b>' + esc(it.tag) + '</b> <span class="deck-badge ' + it.badgeCls + '">' + esc(it.status) + '</span>' +
          (it.sel ? ' <span class="deck-badge blue">✓ 선택</span>' : '') + it.extraBadges +
          '<div class="deck-cc-name">' + esc(it.name) + '</div></div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">규모</span><span class="deck-cc-v deck-nw">' + esc(it.scaleTxt) + (it.scaleSub ? '<br><span class="deck-cc-sub">' + esc(it.scaleSub) + '</span>' : '') + '</span></div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">총사업비</span><span class="deck-cc-v deck-nw">' + esc(it.totalTxt) + '</span></div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">' + esc(it.saleLbl) + '</span><span class="deck-cc-v deck-nw">' + esc(it.saleTxt) + '</span></div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">' + esc(it.profitTitle) + '<span class="deck-cc-sub"> (' + esc(it.profitLabel) + ')</span></span><span class="deck-cc-v">' + (it.profitTxt !== "-" ? '<b class="' + it.profitCls + '">' + esc(it.profitTxt) + '</b>' : '-') + '</span></div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">' + (it.isSale ? "분양 지표" : "운영 지표") + '</span><span class="deck-cc-v">' + it.metricHtml + '</span></div>' +
        '</div>';
    }).join("");
    /* [2027.01.01.4] .70 — 상단 빨간 줄 #deckCasesVerdict 삭제(노란 줄 #deckCasesDeficitBanner 만 유지) */
    var banner = comp.allDeficit
      ? '<div class="deck-note warn" id="deckCasesDeficitBanner">⚠ ' + esc(comp.banner) + '</div>'
      : (comp.banner ? '<div class="deck-note blue" id="deckCasesHoldBanner">' + esc(comp.banner) + '</div>' : "");
    var ownerMode = !!(items[0] && items[0].owner);
    var curIsSale = false;
    items.forEach(function (it) { if (it.sel) curIsSale = it.isSale; });
    var profitHead = ownerMode ? (curIsSale ? "분양 시 실제 순이익" : "매각 시 실제 순이익") : "예상 수익";
    /* [2026.12.31.15] .61 2번 — 컨테이너 쿼리(.deck-cases-panel ≤900px)로 카드 전환하는 비교 패널 */
    return '<div class="deck-panel deck-cases-panel" id="deckCases"><h4>📐 추천안 · 대안 비교</h4>' + banner +
      '<div class="deck-table-scroll deck-cases-table-wrap"><table class="deck-table" id="deckCasesTable"><thead><tr><th>안</th><th>규모</th><th class="r">총사업비</th><th class="r">매각가 / 분양가</th><th class="r">' + profitHead + '</th><th class="r">운영 / 분양 지표</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="deck-cases-cards" id="deckCasesCards">' + cards + '</div></div>';
  }

  /* ══ [2027.01.01.5] .71 — 2단계 목적 탭 전환(공통 헬퍼: 목적 탭 클릭·하단 종합 비교 행 클릭 공용) ══ */
  function switchPurposeTo(npk) {
    if (!npk || npk === S.purpose) return false;
    if (!S.purposes) S.purposes = [];
    if (S.purposes.indexOf(npk) < 0) {
      var ord = null;
      try { ord = DeckCalc.purposesForTypeTarget(feasibilityTypeOf(S.D), S.target); } catch (eO) {}
      if (ord && ord.indexOf(npk) >= 0) S.purposes = ord.filter(function (k) { return S.purposes.indexOf(k) >= 0 || k === npk; });
      else S.purposes.push(npk);
    }
    S.purpose = npk;
    if (S.D && (S.D.hasPlan || S.D.planError || !pnuOf())) initPurpose(npk);
    destroyViewer();
    S.floorSel = null; S.floorAll = true; S.accOpen = {}; S.accResetClosed = true;
    if (npk === "remodel") S.remodelView = "after";
    render(true);
    return true;
  }

  /* ══ [2027.01.01.8] .74 2~7번 — 화면 하단 고정 `종합 대안 비교` 개편(화면 2단계 · 3 통합 리포트 공용 '단일 데이터') ══
     · 표 순서: 대안 | 규모 | 추가 투입·투입 현금 | 처분 시 | 보유 시 (PC 표 + 모바일/폴드 카드형 동일)
     · 모든 칸 금액은 fmtManR(백만원 단위 반올림, 천만원 미만은 만원 그대로) · 처분 시·보유 시 모두 수익 양수 파랑 / 손실 빨강(tx-acc·tx-neg)
     · `매도 정산`: 처분 시 = 실수령 현금(부제 2줄), 보유 시 = —
     · 상단 1줄 결론 = comprehensiveVerdictText(rows, target)(정직·쉬운 말) — 리포트도 같은 함수를 그대로 쓴다. */
  /* ══ [2027.01.01.13] .79 — 종합 대안 비교 화면·카드형·3 통합 리포트 개요 금액 표시 단일 헬퍼(fmtManOverview) ══
     · |v| ≥ 1억(10,000만원): 천만원 단위 반올림 후 짧게 — `000만원` 생략 (14억 3,700만 → `14억 4천` · 천만 자리 0이면 `14억`)
     · 1,000만원 ≤ |v| < 1억: 천만원 단위 반올림 (`4,800만` → `5천만`, `3,000만` → `3천만`)
     · |v| < 1,000만원(월 순수익·월세 등 소액): 기존처럼 만원 단위 그대로 (`157만원`) · 음수 부호 유지
     · 내부 계산값은 건드리지 않고 표시 문자열에만 적용한다. */
  function fmtManOverview(v) {
    var n = Number(v) || 0;
    if (!isFinite(n)) return "-";
    var sign = n < 0 ? "-" : "";
    var a = Math.abs(n);
    if (a >= 10000) {
      var rounded = Math.round(a / 1000) * 1000;
      var eok = Math.floor(rounded / 10000);
      var cheon = Math.round((rounded % 10000) / 1000);
      if (cheon >= 10) { eok += 1; cheon = 0; }
      if (!eok) return sign + comma(cheon) + "천만";
      return sign + comma(eok) + "억" + (cheon ? " " + cheon + "천" : "");
    }
    if (a >= 1000) {
      var cheonOnly = Math.round(a / 1000);
      if (cheonOnly >= 10) return sign + "1억";
      return sign + comma(cheonOnly) + "천만";
    }
    return fmtMan(n) + "원";
  }
  /* 이전 이름 호환 — 표시 단일 출처는 fmtManOverview 하나뿐 */
  function fmtManR(v) { return fmtManOverview(v); }
  function signedManRWon(v) {
    if (v == null || !isFinite(Number(v))) return "-";
    var n = Number(v);
    return (n > 0 ? "+" : "") + fmtManOverview(n);
  }
  /* ══ [2027.01.01.14] .80 2·3번 → [2027.01.01.15] .81 3·4번 — 종합 대안 비교 칸(처분 시·보유 시) 단일 렌더 헬퍼 ══
     · PC 표 · 모바일/폴드 카드형 · 3 통합 리포트가 같은 헬퍼를 쓴다.
     · 값이 `—`(해당 없음) 이면 색·부제 없이 `—` 만 표시하고, 부제가 없으면 빈 줄을 만들지 않는다.
     · sub 안의 줄바꿈(`\n`)은 <br> 로 바꿔 두 줄 부제를 안전하게 그린다(esc 후). bigNote 는 큰 숫자 옆 작은 설명. */
  function overviewCellHtml(big, sub, tone, subOpen, bigNote) {
    var isDash = (big == null || big === "" || big === "—");
    if (isDash) return '<span class="deck-ov-dash">—</span>';
    var cls = tone === "neg" ? "tx-neg" : (tone === "acc" ? "tx-acc" : "");
    var out = '<b' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(big) + '</b>';
    if (bigNote) out += ' <span class="deck-ov-note">' + esc(bigNote) + '</span>';
    if (sub) {
      var open = subOpen || '<span class="deck-cc-sub">';
      var parts = String(sub).split("\n").filter(function (t) { return t !== ""; });
      out += '<br>' + parts.map(function (t) { return open + esc(t) + '</span>'; }).join('<br>');
    }
    return out;
  }
  /* 신축 안 `규모` 공통 헬퍼 — 기존 신축 비교표(`규모` 칸) · 종합 대안 비교 · 3 통합 리포트가 같은 문구를 쓴다 */
  function rebuildScaleParts(x) {
    x = x || {};
    var main = (Number(x.floors) || 0) + "층 · 연면적 " + areaOne(x.gfaM2);
    var hh = x.households || {};
    var sub = (hh.total > 0 && hh.perFloor > 0 && hh.usedFloors > 0) ? ("층당 " + hh.perFloor + "세대 × " + hh.usedFloors + "개층 = 총 " + hh.total + "세대") : "";
    var short = main + (hh.total > 0 ? " · " + hh.total + "세대" : "");
    return { main: main, sub: sub, short: short };
  }
  /* ── 종합 대안 비교 · 단일 데이터(화면·리포트 공용) ──
     신축 1·2·3안 → 리모델링(보유) → 매도 정산 순서 · purposesList(기본 S.purposes)에 든 목적만 */
  function comprehensiveRowsData(purposesList) {
    var D = S.D; if (!D) return null;
    var ps = Array.isArray(purposesList) ? purposesList : (Array.isArray(S.purposes) ? S.purposes : []);
    var tgt = normTarget(S.target);
    var showSell = ps.indexOf("sell") >= 0, showRemodel = ps.indexOf("remodel") >= 0, showRebuild = ps.indexOf("rebuild") >= 0;
    var rows = [];
    if (showRebuild) {
      var allCasesCmp = S.cases || [];
      /* [2027.01.01.17] .83 2번 — 공장/창고 단독 모드에서는 종합 대안 비교에도 공장/창고 안만 올린다(공장 vs 상가·주거 비교 금지) */
      var indModeCmp = industrialSelected() || industrialCaseActive();
      var cases = indModeCmp ? allCasesCmp.filter(isIndustrialCase) : allCasesCmp;
      if (!cases.length) cases = allCasesCmp;
      var curCaseKey = (S.inputs && S.inputs.rebuild && S.inputs.rebuild.caseKey) || "";
      cases.forEach(function (c) {
        var r = null; try { r = calcRebuildCaseWithAsk(c); } catch (eB) { r = null; }
        if (!r) return;
        var isSale = rebuildSaleLabelMode(r);
        var pl = rebuildProfitLabels(r, isSale);
        var hh = r.households || {};
        var netVal = pl.owner ? pl.realNetProfitMan : r.profitMan;
        var sp = rebuildScaleParts(r);
        var holdPct = pl.realNetYieldPct;
        var nmShort = shortUseName(r.name || c.name || "");
        /* ══ [2027.01.01.13] .79 2번 — 처분 시·보유 시 칼럼 정상화 ══
           · 분양형(다세대·오피스텔): 처분 시 = `분양 손익 ○○원` + 부제 `분양 마진 X% · N세대 · 세대당 분양가 ○○원`
           · 보유 시 = 모든 유형 공통 `보유 시 순수익률 X%` + 부제 `보증금 / 연 월세 · 월 순수익` (통임대·보유 기준 — 보유 시에 `분양 마진` 금지) */
        var disposeBig, disposeSub;
        if (isSale) {
          disposeBig = "분양 손익 " + signedManRWon(netVal);
          disposeSub = "분양 마진 " + (pl.marginPct != null ? (pl.marginPct + "%") : "-")
            + (hh.total ? (" · " + hh.total + "세대 · 세대당 분양가 " + fmtManOverview(hh.perHouseholdSaleMan || 0)) : "");
        } else {
          disposeBig = signedManRWon(netVal);
          disposeSub = pl.owner ? pl.profitKpi : "개발이익";
        }
        var holdBig = holdPct != null ? ("보유 시 순수익률 " + holdPct + "%") : "-";
        var holdSub = (r.depositMan > 0 || r.monthlyRentMan > 0)
          ? ("보증금 " + fmtManOverview(r.depositMan) + " / 연 월세 " + fmtManOverview((Number(r.monthlyRentMan) || 0) * 12) + (r.monthlyNetIncomeMan != null ? " · 월 순수익 " + fmtManOverview(r.monthlyNetIncomeMan) : ""))
          : "임대 표본 부족";
        /* [2027.01.01.13] .79 2번 — 처분 손익 > 0 이거나 보유 순수익률 > 0 이면 수익 나는 안(둘 다 양수일 필요 없음) */
        var disPos = (netVal != null && Number(netVal) > 0);
        var holdPos = (holdPct != null && Number(holdPct) > 0);
        var good = disPos || holdPos;
        rows.push({
          go: "rebuild", caseKey: c.key, tag: c.tag, name: nmShort, vName: (c.tag ? c.tag + " " : "") + nmShort,
          sel: S.purpose === "rebuild" && curCaseKey === c.key,
          scale: sp.short, scaleSub: sp.sub,
          investBig: "투입 현금 " + fmtManOverview(r.cashInvestedMan != null ? r.cashInvestedMan : r.equityMan),
          investSub: "총사업비 " + fmtManOverview(r.totalProjectCostMan) + " · 대출 " + fmtManOverview(r.loanTotalMan),
          disposeBig: disposeBig, disposeSub: disposeSub, disposeCls: (netVal != null && Number(netVal) < 0) ? "neg" : "acc",
          holdBig: holdBig, holdSub: holdSub, holdCls: (holdPct == null ? "" : (Number(holdPct) < 0 ? "neg" : "acc")),
          keyLine: disposeBig + " · " + holdBig,
          val: netVal, score: (holdPct != null ? Number(holdPct) : null),
          disposeVal: (netVal != null && isFinite(Number(netVal))) ? Number(netVal) : null,
          holdPct: (holdPct != null && isFinite(Number(holdPct))) ? Number(holdPct) : null,
          marginPct: (pl.marginPct != null && isFinite(Number(pl.marginPct))) ? Number(pl.marginPct) : null,
          annualNetRentMan: (pl.annualNetRentMan != null && isFinite(Number(pl.annualNetRentMan))) ? Number(pl.annualNetRentMan) : null,
          good: !!good, kind: "rebuild", isSale: isSale,
        });
      });
    }
    if (showRemodel) {
      var rm = null; try { rm = DeckCalc.calcRemodel(inp("remodel"), D); } catch (eR) { rm = null; }
      if (rm) {
        var rmAfterNet = (rm.monthlyNetIncomeMan != null) ? rm.monthlyNetIncomeMan : rm.rentAfterMan;
        var rmScale = "기존 " + (rm.existingFloors || 0) + "층" + (rm.addFloors > 0 ? (" + 증축 " + rm.addFloors + "층 = " + ((Number(rm.existingFloors) || 0) + Number(rm.addFloors)) + "층") : "") + " · 연면적 " + areaOne(rm.gfaM2);
        rows.push({
          go: "remodel", caseKey: "", tag: "", name: "리모델링(보유)", vName: "리모델링",
          sel: S.purpose === "remodel",
          scale: rmScale, scaleSub: rm.addFloors > 0 ? ("증축 " + rm.addFloors + "개층 포함") : "",
          investBig: "총 투자비 " + fmtManOverview(rm.totalInvestMan),
          investSub: "수리비 " + fmtManOverview(rm.repairMan) + " · 증축비 " + fmtManOverview(rm.extensionMan) + " · 이자 " + fmtManOverview(rm.interestMan),
          /* ══ [2027.01.01.15] .81 3번 — 리모델링(보유) `보유 시` 칼럼을 신축 1·2·3안과 대칭 통일:
             · 큰 숫자 = `보유 시 수익률 X%` (추가 투자 대비) + 수익률 양수 파랑(acc) / 음수 빨강(neg)
             · 부제 2줄 — 1줄 `월 순수익 615만원 → 671만원` · 2줄 `회수 123.6개월 · 가치 변화 -5천만` ══ */
          disposeBig: "—",
          disposeSub: "",
          disposeCls: "",
          holdBig: "보유 시 수익률 " + (rm.rentIncreaseYieldPct != null ? rm.rentIncreaseYieldPct + "%" : "-"),
          holdNote: "(추가 투자 대비)",
          holdSub: "월 순수익 " + fmtManOverview(rm.rentBeforeMan) + " → " + fmtManOverview(rmAfterNet)
            + "\n회수 " + (rm.paybackRentMonths != null ? rm.paybackRentMonths + "개월" : "-") + " · 가치 변화 " + signedManRWon(rm.valueGainMan),
          holdCls: (rm.rentIncreaseYieldPct == null ? "" : (Number(rm.rentIncreaseYieldPct) < 0 ? "neg" : "acc")),
          keyLine: "보유 시 수익률 " + (rm.rentIncreaseYieldPct != null ? rm.rentIncreaseYieldPct + "%" : "-") + " (추가 투자 대비) · 월 순수익 " + fmtManOverview(rm.rentBeforeMan) + " → " + fmtManOverview(rmAfterNet) + " · 회수 " + (rm.paybackRentMonths != null ? rm.paybackRentMonths + "개월" : "-") + " · 가치 변화 " + signedManRWon(rm.valueGainMan),
          val: rm.netGainMan, score: (rm.simpleRoiPct != null ? Number(rm.simpleRoiPct) : null),
          /* [2027.01.01.14] .80 5번 — 가치 변화가 −여도 보유 수익(월 순수익·월세 증가 수익률)이 +면 후보(good)로 남긴다 */
          good: (Number(rm.netGainMan) > 0 || Number(rmAfterNet) > 0 || Number(rm.rentIncreaseYieldPct) > 0), kind: "remodel",
          disposeVal: null,
          holdPct: (rm.rentIncreaseYieldPct != null && isFinite(Number(rm.rentIncreaseYieldPct))) ? Number(rm.rentIncreaseYieldPct) : null,
          holdNetMan: (rmAfterNet != null && isFinite(Number(rmAfterNet))) ? Number(rmAfterNet) : null,
          valueGainMan: (rm.valueGainMan != null && isFinite(Number(rm.valueGainMan))) ? Number(rm.valueGainMan) : null,
          annualNetRentMan: null,
        });
      }
    }
    if (showSell) {
      var sl = null; try { sl = DeckCalc.calcSell(inp("sell"), D); } catch (eS) { sl = null; }
      if (sl) {
        var slScale = "대지 " + areaOne(D.landAreaM2) + ((D.bld && D.bld.exists && D.bld.grndFlr) ? " · 지상 " + D.bld.grndFlr + "층" : "");
        var effRate = (Number(sl.salePriceMan) > 0 && sl.transferTaxMan != null) ? Math.round(Number(sl.transferTaxMan) / Number(sl.salePriceMan) * 1000) / 10 : null;
        rows.push({
          go: "sell", caseKey: "", tag: "", name: "매도 정산", vName: "매도 정산",
          sel: S.purpose === "sell",
          scale: slScale, scaleSub: "",
          investBig: "—", investSub: "지금 바로 매도",
          /* ══ [2027.01.01.15] .81 4·5번 — `매도 정산`(.81 명칭 통일): 처분 전용 — `처분 시` 한 칸에 큰 숫자 실수령액 + 부제 2줄,
             `보유 시` = — · 중개보수 문구는 계속 표시하지 않는다(계산식에서 차감 유지). ══ */
          disposeBig: fmtManOverview(sl.netCashMan),
          disposeSub: "세후 실수령액 · 실수령률 " + (sl.takeHomePct != null ? sl.takeHomePct + "%" : "-")
            + "\n양도세 약 " + fmtManOverview(sl.transferTaxMan) + " · 참고 매도가 " + fmtManOverview(sl.salePriceMan),
          disposeCls: Number(sl.netCashMan) >= 0 ? "acc" : "neg",
          holdBig: "—",
          holdSub: "",
          holdCls: "", keyLine: "",
          val: sl.netCashMan, score: null, good: false, kind: "sell",
          taxRatePct: effRate, takeHomePct: (sl.takeHomePct != null ? Number(sl.takeHomePct) : null),
        });
      }
    }
    if (!rows.length) return null;
    return { rows: rows, target: tgt, verdict: comprehensiveVerdictText(rows, tgt) };
  }
  /* ── 상단 1줄 결론(정직·쉬운 말) — 화면 종합 대안 비교 · 3 통합 리포트 공용 단일 헬퍼 ──
     [2027.01.01.13] .79 2번 — 처분 vs 보유 자동 판정(N년 회수기간) 단일 출처(comprehensiveRowDecision)
       · 한쪽만 + : +인 쪽 우선 — 예) 처분 −6.1억 · 보유 +9.4% → `1안 상가/상가주택(보유)이 가장 유리해요 — 보유 순수익률 9.4% (처분 시 −6억 1,300만원 · 보유로 손실 만회 약 N년)`
       · 둘 다 + : 회수기간 N년 = 세후 처분 순이익(개발이익) ÷ 연 순임대수익 → 5년 이내 보유 · 10년 이상 처분 · 5~10년 보유 기간에 따라 선택(`보유 N년이면 처분 이익 추월`)
       · 둘 다 − : 기존 정직 판정 유지(주인 양도세 15%↑ `그대로 보유` / 아니면 `매도 정산` · 매수인 `매수 보류 또는 다른 물건 검토`) */
  function comprehensiveRowDecision(x) {
    if (!x || x.kind === "sell" || !x.good) return null;
    var dVal = (x.disposeVal != null && isFinite(Number(x.disposeVal))) ? Number(x.disposeVal) : null;
    var hPct = (x.holdPct != null && isFinite(Number(x.holdPct))) ? Number(x.holdPct) : null;
    var annual = (x.annualNetRentMan != null && isFinite(Number(x.annualNetRentMan))) ? Number(x.annualNetRentMan) : 0;
    var disPos = dVal != null && dVal > 0;
    var holdPos = hPct != null && hPct > 0;
    var vName = x.vName || x.name || "";
    var marginRank = (x.marginPct != null && isFinite(Number(x.marginPct))) ? Number(x.marginPct) : 0;
    /* ══ [2027.01.01.14] .80 5번 — 리모델링(보유) 판정: 가치 변화가 −여도 보유 수익(월 순수익 > 0 · 월세 증가 수익률 > 0)이
       있으면 후보. 신축 보유 순수익률(holdPct)과 같은 % 눈금으로 비교해 사직동 98-8 처럼 적은 투자비로 큰 월 순수익을 내는
       리모델링이 1등이 된다. 단, 월 순수익이 0 이하거나 수익률이 0 이하이면 보유 후보에서 뺀다(가치 상승만 +인 경우만 예외). */
    if (x.kind === "remodel") {
      var holdNet = (x.holdNetMan != null && isFinite(Number(x.holdNetMan))) ? Number(x.holdNetMan) : null;
      var gainMan = (x.valueGainMan != null && isFinite(Number(x.valueGainMan))) ? Number(x.valueGainMan) : null;
      var netOk = (holdNet == null) ? true : (holdNet > 0);
      var incomePos = holdPos && netOk;
      var gainPos = gainMan != null && gainMan > 0;
      if (!incomePos && !gainPos) return null;
      return { side: "hold", rank: incomePos ? hPct : 0,
        text: "💡 " + DeckCalc.josa(vName, "이가") + " 가장 유리해요 — " + (x.keyLine || "") };
    }
    if (!disPos && !holdPos) return null;
    if (holdPos && !disPos) {
      /* 보유만 + → 보유 우선 + 처분 손실을 보유로 만회하는 데 걸리는 기간(연 순임대수익 기준) */
      var recYears = (annual > 0 && dVal != null && dVal < 0) ? Math.ceil(Math.abs(dVal) / annual - 1e-9) : null;
      var tailH = (dVal != null && dVal < 0)
        ? ("처분 시 " + fmtManOverview(dVal) + (recYears != null ? " · 보유로 손실 만회 약 " + recYears + "년" : ""))
        : (dVal === 0 ? "처분 손익 0원" : (x.disposeBig || ""));
      return { side: "hold", rank: hPct, text: "💡 " + vName + "(보유)이 가장 유리해요 — 보유 순수익률 " + hPct + "% (" + tailH + ")" };
    }
    if (disPos && !holdPos) {
      return { side: "dispose", rank: marginRank,
        text: "💡 " + vName + "(처분)이 가장 유리해요 — " + (x.disposeBig || "") + (x.disposeSub ? " (" + x.disposeSub + ")" : "") };
    }
    /* 둘 다 + → 회수기간 N년 = 세후 처분 순이익(개발이익) ÷ 연 순임대수익 */
    var payback = (annual > 0 && dVal != null && dVal > 0) ? (dVal / annual) : null;
    if (payback == null) {
      return { side: "hold", rank: hPct, text: "💡 " + vName + "(보유)이 가장 유리해요 — 보유 순수익률 " + hPct + "% (" + (x.disposeBig || "") + ")" };
    }
    var nY = Math.max(1, Math.ceil(payback - 1e-9));
    if (payback <= 5) {
      return { side: "hold", rank: hPct,
        text: "💡 " + vName + "(보유)이 가장 유리해요 — 보유 순수익률 " + hPct + "% · 회수기간 " + nY + "년(5년 이내)이라 보유가 유리해요 (처분 시 " + (x.disposeBig || "") + ")" };
    }
    if (payback >= 10) {
      return { side: "dispose", rank: marginRank,
        text: "💡 " + vName + "(처분)이 가장 유리해요 — " + (x.disposeBig || "") + " · 회수기간 " + nY + "년(10년 이상)이라 처분이 유리해요 (보유 시 순수익률 " + hPct + "%)" };
    }
    return { side: "flex", rank: hPct,
      text: "💡 " + DeckCalc.josa(vName, "은/는") + " 보유 기간에 따라 선택 — 회수기간 " + nY + "년(보유 " + nY + "년이면 처분 이익 추월) · 보유 순수익률 " + hPct + "% · " + (x.disposeBig || "") };
  }
  function comprehensiveVerdictText(rows, target) {
    rows = rows || [];
    var tgt = (target === "owner") ? "owner" : "buyer";
    var best = null, bestDec = null;
    rows.forEach(function (x) {
      var d = comprehensiveRowDecision(x);
      if (!d) return;
      if (!bestDec || (d.rank != null && (bestDec.rank == null || Number(d.rank) > Number(bestDec.rank) + 1e-9))) { best = x; bestDec = d; }
    });
    if (best && bestDec) return bestDec.text;
    if (tgt === "owner") {
      var sellRow = null;
      rows.forEach(function (x) { if (x && x.go === "sell") sellRow = x; });
      var heavyTax = !!(sellRow && ((sellRow.taxRatePct != null && Number(sellRow.taxRatePct) >= 15) || (sellRow.takeHomePct != null && Number(sellRow.takeHomePct) < 85)));
      if (heavyTax) return "💡 지금은 신축·리모델링·매도보다 그대로 보유하는 게 나아요.";
      return "💡 지금은 신축·리모델링보다 매도 정산하는 게 나아요.";
    }
    return "💡 현재 조건엔 수익 나는 안이 없어요 — 매수 보류 또는 다른 물건 검토를 권합니다.";
  }
  function comprehensiveCompareHtml() {
    var data = null; try { data = comprehensiveRowsData(); } catch (eC) { data = null; }
    if (!data || !data.rows || !data.rows.length) return "";
    var rows = data.rows;
    var headParts = [];
    var rbTags = rows.filter(function (x) { return x.go === "rebuild"; }).map(function (x) { return x.tag; });
    if (rbTags.length) headParts.push("신축 " + rbTags.join("·"));
    if (rows.some(function (x) { return x.go === "remodel"; })) headParts.push("리모델링");
    if (rows.some(function (x) { return x.go === "sell"; })) headParts.push("매도");
    var labelOf = function (x) { return (x.tag ? '<b>' + esc(x.tag) + '</b> ' : "") + esc(x.name) + (x.sel ? ' <span class="deck-badge blue">✓ 보고 있음</span>' : ""); };
    /* [2027.01.01.14] .80 2·3번 — PC 표·카드형·리포트가 같은 overviewCellHtml 하나로 처분 시·보유 시 칸을 그린다(— · 부제 없음 처리 통일) */
    var trs = rows.map(function (x) {
      return '<tr class="deck-all-row' + (x.sel ? " sel" : "") + '" data-cmp-go="' + esc(x.go) + '"' + (x.caseKey ? ' data-cmp-case="' + esc(x.caseKey) + '"' : '') + ' style="cursor:pointer;">' +
        '<td>' + labelOf(x) + '</td>' +
        '<td><span class="deck-nw">' + esc(x.scale) + '</span>' + (x.scaleSub ? '<br><span class="deck-cc-sub">' + esc(x.scaleSub) + '</span>' : '') + '</td>' +
        '<td class="r"><span class="deck-nw deck-ov-invest">' + esc(x.investBig) + '</span>' + (x.investSub ? '<br><span class="deck-cc-sub">' + esc(x.investSub) + '</span>' : '') + '</td>' +
        '<td class="r"><span class="deck-nw">' + overviewCellHtml(x.disposeBig, x.disposeSub, x.disposeCls, null, x.disposeNote) + '</span></td>' +
        '<td class="r">' + overviewCellHtml(x.holdBig, x.holdSub, x.holdCls, null, x.holdNote) + '</td></tr>';
    }).join("");
    var cards = rows.map(function (x) {
      return '<div class="deck-case-card' + (x.sel ? " sel" : "") + '" data-cmp-go="' + esc(x.go) + '"' + (x.caseKey ? ' data-cmp-case="' + esc(x.caseKey) + '"' : '') + ' style="cursor:pointer;">' +
        '<div class="deck-cc-head">' + labelOf(x) + '</div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">규모</span><span class="deck-cc-v deck-nw">' + esc(x.scale) + (x.scaleSub ? '<br><span class="deck-cc-sub">' + esc(x.scaleSub) + '</span>' : '') + '</span></div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">추가 투입·투입 현금</span><span class="deck-cc-v">' + esc(x.investBig) + (x.investSub ? '<br><span class="deck-cc-sub">' + esc(x.investSub) + '</span>' : '') + '</span></div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">처분 시</span><span class="deck-cc-v">' + overviewCellHtml(x.disposeBig, x.disposeSub, x.disposeCls, null, x.disposeNote) + '</span></div>' +
        '<div class="deck-cc-row"><span class="deck-cc-l">보유 시</span><span class="deck-cc-v">' + overviewCellHtml(x.holdBig, x.holdSub, x.holdCls, null, x.holdNote) + '</span></div></div>';
    }).join("");
    return '<div class="deck-panel deck-cases-panel deck-all-compare" id="deckAllCompare"><h4>⚖️ 종합 대안 비교 <small>' + esc(headParts.join(" · ")) + ' — 어느 목적 탭에서도 같은 기준</small></h4>' +
      '<div class="deck-note blue" id="deckAllCompareSummary">' + esc(data.verdict) + '</div>' +
      '<div class="deck-table-scroll deck-cases-table-wrap"><table class="deck-table" id="deckAllCompareTable"><thead><tr><th>대안</th><th>규모</th><th class="r">추가 투입·투입 현금</th><th class="r">처분 시</th><th class="r">보유 시</th></tr></thead><tbody>' + trs + '</tbody></table></div>' +
      '<div class="deck-cases-cards" id="deckAllCompareCards">' + cards + '</div></div>';
  }
  /* [2027.01.01.6] .72 14번 — 신축 안 이름의 부제(괄호 설명) 없이 짧게: `상가/상가주택` · `다세대주택` · `다가구주택` */
  function shortUseName(nm) {
    return String(nm || "").replace(/\s*\([^()]*\)\s*$/, "").trim();
  }
  function outRemodel() {
    var ins = inp("remodel");
    var r = DeckCalc.calcRemodel(ins, S.D);
    var kpi = kpiHtml([
      { k: "총 투자비", v: fmtMan(r.totalInvestMan) + '<span class="deck-kpi-unit">원</span>', s: "수리비 " + fmtMan(r.repairMan) + " + 증축비 " + fmtMan(r.extensionMan) + " + 이자 " + fmtMan(r.interestMan) },
      /* [2027.01.01.6] .72 5번 — 큰 숫자 = 교차검증 후 최종 가치 − 현재 추정시세(부제와 같은 기준·증가분만 표시) */
      { k: r.valueGainMan >= 0 ? "예상 가치 상승" : "예상 가치 변화", v: fmtMan(r.valueGainMan) + '<span class="deck-kpi-unit">원</span>', s: "추정시세 " + fmtMan(r.estMan) + " → " + fmtMan(r.valueAfterMan) + (r.addFloors > 0 ? " (증축 " + r.addFloors + "개층 포함)" : "") + (r.valueIncomeApplied ? " · 수익환원 교차검증" : ""), cls: r.valueGainMan < 0 ? "neg" : "acc" },
      { k: "예상 월세", v: fmtMan(r.rentAfterMan) + '<span class="deck-kpi-unit">원/월</span>', s: "현재 " + fmtMan(r.rentBeforeMan) + "원 → " + fmtPct(r.rentUpliftPct, 0) + (r.addFloors > 0 ? " · 증축분 +" + fmtMan(r.addedRentMan) + "원" : "") },
      { k: "순이익(가치+월세증가−비용)", v: fmtMan(r.netGainMan) + '<span class="deck-kpi-unit">원</span>', s: r.simpleRoiPct != null ? "투자 대비 " + r.simpleRoiPct + "%" : "", cls: r.netGainMan >= 0 ? "acc" : "neg" },
    ]);
    /* [2026.12.30.7] .42 — 13번: 신축과 같은 '투자비 · 자금 구조 · 수익' 3파트 + ⓘ 자동 산정 근거 보기 */
    var rows = [];
    rows.push({ sec: "1) 투자비" });
    rows.push({ k: "기존 수리비", v: fmtMan(r.repairMan) + "원", tip: "rmCost", basisInline: true,
      /* [2026.12.31.12] .58 2번 — 리모델링 공사비에도 연면적 · 평당 단가 병기 (단위 토글 연동) */
      basis: '<span class="deck-cost-sub" id="deckRemodelRepairSub">' + areaLabel("연면적", r.areaPyeong * PY) + " · " + unitCostText(r.costPerPyeong) + "</span>" });
    rows.push({ k: "수직증축 " + r.addFloors + "개층", v: r.addFloors > 0 ? fmtMan(r.extensionMan) + "원" : "0원 (증축 0개층)", tip: "rmCost", basisInline: true,
      basis: r.addFloors > 0 ? '<span class="deck-cost-sub" id="deckRemodelExtSub">' + r.addFloors + "개층 · " + areaLabel("연면적", r.addAreaPyeong * PY) + " · " + unitCostText(r.addCostPerPyeong) + "</span>" : "" });
    rows.push({ k: "총 투자비 (수리비+증축비)", v: fmtMan(r.repairMan + r.extensionMan) + "원", cls: "total" });
    rows.push({ sec: "2) 자금 구조" });
    rows.push({ k: "대출금액 (대출비율 " + r.loanRatio + "%)", v: fmtMan(r.loanMan) + "원", tip: "rmLoan" });
    rows.push({ k: "공사기간 이자 (" + ins.months + "개월)", v: fmtMan(r.interestMan) + "원", tip: "rmMonths" });
    rows.push({ k: "자기자본 (총 투자비 − 대출)", v: fmtMan(r.equityMan) + "원" });
    rows.push({ k: "총 투자비 (이자 포함)", v: fmtMan(r.totalInvestMan) + "원", cls: "total" });
    rows.push({ sec: "3) 수익" });
    /* [2027.01.01.4] .70 — 매각 섹션이 없는 리모델링의 '보유·임대 시' 소제목 삭제 */
    rows.push({ k: "가치 변화 (추정시세 → 리모델링 후 가치)", v: r.valueGainTxt, cls: r.valueGainMan < 0 ? "neg" : "acc", tip: "rmRent" });
    /* ══ [2027.01.01.5] .71 — 리모델링도 임대료·대출이자·순수익을 연(월) 병기로 통일 (신축과 같은 공통 헬퍼) ══ */
    refiFlowRows(r, { k: "임대료 (전 → 후) (연/월)", v: annualMonthlyText(r.annualBeforeMan, r.rentBeforeMan) + " → " + annualMonthlyText(r.annualAfterMan, r.rentAfterMan), tip: "rmRent" }).forEach(function (x) { rows.push(x); });
    /* [2027.01.01.4] .70 — 수익률 = (연 임대료 후 − 전) ÷ 총 투자비 (기존 연 임대료 전체/총투자비 뻥튀기 63.4% 제거) */
    rows.push({ k: "수익률 (월세 증가분 ÷ 총 투자비)", v: r.rentIncreaseYieldPct != null ? r.rentIncreaseYieldPct + "%" : "-", cls: r.rentIncreaseYieldPct != null && r.rentIncreaseYieldPct < 0 ? "neg" : "acc" });
    rows.push({ k: "회수기간 (월세 증가분 기준)", v: r.paybackRentMonths != null ? r.paybackRentMonths + "개월" : "-" });
    rows.push({ k: "순이익 (가치+월세증가−비용)", v: fmtMan(r.netGainMan) + "원", cls: r.netGainMan >= 0 ? "acc" : "neg" });
    /* [2027.01.01.4] .70 — [자동 산정 근거 보기] 버튼 + 옆 ? 아이콘 삭제(개별 항목 줄의 ? 툴팁은 유지) */
    var detail = '<div class="deck-panel" id="deckRemodelCostPanel" style="margin-top:9px;"><h4>🧰 투자비 · 자금 구조 · 수익</h4>' +
      calcRows(rows) + '</div>';
    return kpi + detail;
  }
  function outBuyhold() {
    var r = DeckCalc.calcBuyhold(inp("buyhold"), S.D);
    var kpi = kpiHtml([
      { k: "총 투입 현금", v: fmtMan(r.equityMan) + '<span class="deck-kpi-unit">원</span>', s: "매입가+취득세+중개보수−대출" },
      { k: "연 임대수익률 (Cap Rate)", v: r.capRatePct != null ? r.capRatePct + "%" : "-", s: "NOI " + fmtMan(r.noiMan) + "원 ÷ 매입가", cls: "acc" },
      { k: "자기자본 수익률", v: r.cashOnCashPct != null ? r.cashOnCashPct + "%" : "-", s: r.leveragePct != null ? "레버리지 " + fmtPct(r.leveragePct) : "월세 입력 시 산출", cls: r.cashOnCashPct != null && r.cashOnCashPct < 0 ? "neg" : "acc" },
      { k: "월 현금흐름", v: fmtMan(r.monthlyCashFlowMan) + '<span class="deck-kpi-unit">원/월</span>', s: "NOI/12 − 월 원리금 " + fmtMan(r.monthlyPayMan), cls: r.monthlyCashFlowMan < 0 ? "neg" : "gold" },
    ]);
    /* [2026.12.29.7] 주요 항목 근거 1줄 — 취득세율·중개보수 상한·원리금균등·공실/운영비 입력값 */
    var bhIn = inp("buyhold");
    var bhIsHouse = isHouseKind(taxKindOf(S.D.propKind, S.D.jimok));
    var bhAcqBasis = bhIsHouse
      ? "「지방세법」 제11조 — 주택 " + bhIn.houseCount + "주택" + (bhIn.adjusted ? " · 조정대상지역" : "") + " 취득세율 " + fmtPctPlain(r.acqDetail.acqRate, 2) + " + 지방교육세 " + fmtPctPlain(r.acqDetail.eduRate, 2) + (r.acqDetail.ruralRate > 0 ? " + 농어촌특별세 " + fmtPctPlain(r.acqDetail.ruralRate, 2) : "")
      : "「지방세법」 제11조 — 비주택(상가·오피스텔·토지) 취득세율 " + fmtPctPlain(r.acqDetail.acqRate, 2) + " + 지방교육세 " + fmtPctPlain(r.acqDetail.eduRate, 2) + (r.acqDetail.ruralRate > 0 ? " + 농어촌특별세 " + fmtPctPlain(r.acqDetail.ruralRate, 2) : "");
    var bhFee = calcBrokerFee({ deal: "sale", prop: brokerPropOf(S.D.propKind), priceMan: r.priceMan });
    var detail = '<div class="deck-panel" style="margin-top:9px;"><h4>🔑 매입·임대 손익</h4>' + calcRows([
      { k: "매입가", v: fmtMan(r.priceMan) + "원", basis: "추정시세·매입가 입력값 기준" },
      { k: "취득세 (" + fmtPctPlain(r.acqDetail.acqRate, 2) + " + 지방교육세 등)", v: fmtMan(r.acqTaxMan) + "원", basis: bhAcqBasis },
      { k: "매수 중개보수", v: fmtMan(r.buyFeeMan) + "원", basis: "「공인중개사법 시행규칙」 상한요율 " + (bhFee.rate || 0) + "% (VAT 포함) — 매매가 " + fmtMan(r.priceMan) + "원" + (bhFee.capApplied ? " · 상한 " + bhFee.capMan + "만원 적용" : "") + (bhFee.conditionNote ? " · " + bhFee.conditionNote : "") },
      { k: "총 투입 현금 (자기자본)", v: fmtMan(r.equityMan) + "원", cls: "total", basis: "매입가 + 취득세 + 중개보수 + 기타 − 대출 " + fmtMan(r.loanMan) + " (LTV " + bhIn.ltvPct + "%)" },
      { k: "연 임대수익 (월세×12)", v: fmtMan(r.grossAnnualMan) + "원", basis: "월세 " + fmtMan(r.monthlyRentMan) + "원 × 12개월" + (r.depositMan > 0 ? " · 보증금 " + fmtMan(r.depositMan) + "원" : "") },
      { k: "공실·운영비 차감", v: "−" + fmtMan(r.vacancyLossMan + r.opexMan) + "원", basis: "공실률 " + bhIn.vacancyPct + "% (" + fmtMan(r.vacancyLossMan) + "원) · 운영비율 " + bhIn.opexPct + "% (" + fmtMan(r.opexMan) + "원) — 입력값" },
      { k: "NOI (순영업소득)", v: fmtMan(r.noiMan) + "원", cls: "acc", basis: "연 임대수익 − 공실 − 운영비" },
      { k: "연 원리금 상환 (대출 " + fmtMan(r.loanMan) + ")", v: fmtMan(r.annualDebtMan) + "원", basis: "대출 " + fmtMan(r.loanMan) + "원 · 연 " + bhIn.loanRate + "% · " + bhIn.termYears + "년 원리금균등 (월 " + fmtMan(r.monthlyPayMan) + "원)" },
      { k: "연 순현금흐름", v: fmtMan(r.annualCashFlowMan) + "원", cls: r.annualCashFlowMan < 0 ? "neg" : "acc", basis: "NOI − 연 원리금 상환" },
      { k: "DSCR (NOI ÷ 연 원리금)", v: r.dscr != null ? r.dscr : "-", basis: "1.0 미만이면 임대수익으로 원리금 상환이 어렵습니다" },
    ]) + '</div>';
    return kpi + detail;
  }
  function outFlip() {
    var r = DeckCalc.calcFlip(inp("flip"), S.D);
    var kpi = kpiHtml([
      { k: "세후 순이익", v: fmtMan(r.netProfitMan) + '<span class="deck-kpi-unit">원</span>', s: "매도가 " + fmtMan(r.sellPriceMan) + " − 매입가 " + fmtMan(r.buyPriceMan) + " − 비용", cls: r.netProfitMan >= 0 ? "acc" : "neg" },
      { k: "투입 현금 수익률", v: r.roiPct != null ? fmtPct(r.roiPct) : "-", s: r.annualRoiPct != null ? "연환산 " + fmtPct(r.annualRoiPct) : "", cls: r.roiPct != null && r.roiPct < 0 ? "neg" : "gold" },
      { k: "손익분기 매도가", v: r.breakevenSaleMan != null ? fmtMan(r.breakevenSaleMan) + '<span class="deck-kpi-unit">원</span>' : "-", s: "이 가격 이하면 손실", cls: "" },
      { k: "총 차감 비용", v: fmtMan(r.totalCostsMan) + '<span class="deck-kpi-unit">원</span>', s: "취득세+중개보수+이자+보유+양도세" },
    ]);
    /* [2026.12.29.7] 비용 차감 구조 — 항목별 산식·법령 근거 1줄 */
    var flIn = inp("flip");
    var flKind = taxKindOf(S.D.propKind, S.D.jimok);
    var flIsHouse = isHouseKind(flKind);
    var flAcq = calcAcquisitionWon(r.buyPriceMan * 10000, flKind, { jimok: S.D.jimok, houseCount: 1, adjusted: false, over85: false });
    var flShortRate = flIsHouse ? "주택 1년 미만 70% · 1~2년 60%" : "비주택 1년 미만 50% · 1~2년 40%";
    var flFeeBuy = calcBrokerFee({ deal: "sale", prop: brokerPropOf(S.D.propKind), priceMan: r.buyPriceMan });
    var flFeeSell = calcBrokerFee({ deal: "sale", prop: brokerPropOf(S.D.propKind), priceMan: r.sellPriceMan });
    var detail = '<div class="deck-panel" style="margin-top:9px;"><h4>⚡ 비용 차감 구조 <small>보유 ' + r.holdMonths + '개월</small></h4>' + calcRows([
      { k: "매입가", v: fmtMan(r.buyPriceMan) + "원", basis: "추정시세·매입가 입력값 기준" },
      { k: "취득세", v: fmtMan(r.acqTaxMan) + "원", basis: "「지방세법」 제11조 — " + (flIsHouse ? "주택 1주택" : "비주택") + " 취득세율 " + fmtPctPlain(flAcq.acqRate, 2) + " + 지방교육세 " + fmtPctPlain(flAcq.eduRate, 2) + (flAcq.ruralRate > 0 ? " + 농어촌특별세 " + fmtPctPlain(flAcq.ruralRate, 2) : "") },
      { k: "매수 중개보수", v: fmtMan(r.buyFeeMan) + "원", basis: "「공인중개사법 시행규칙」 상한요율 " + (flFeeBuy.rate || 0) + "% (VAT 포함) — 매입가 " + fmtMan(r.buyPriceMan) + "원" + (flFeeBuy.conditionNote ? " · " + flFeeBuy.conditionNote : "") },
      { k: "대출이자", v: fmtMan(r.interestMan) + "원", basis: "대출 " + fmtMan(r.loanMan) + "원 × 연 " + flIn.loanRate + "% × " + r.holdMonths + "개월 ÷ 12" },
      { k: "보유비용 (" + r.holdMonths + "개월)", v: fmtMan(r.holdingMan) + "원", basis: "월 보유비용 " + fmtMan(flIn.holdingCostMonthlyMan) + "원 × " + r.holdMonths + "개월 (보유세·유지비 입력값)" },
      { k: "매도 중개보수", v: fmtMan(r.sellFeeMan) + "원", basis: "「공인중개사법 시행규칙」 상한요율 " + (flFeeSell.rate || 0) + "% (VAT 포함) — 매도가 " + fmtMan(r.sellPriceMan) + "원" + (flFeeSell.conditionNote ? " · " + flFeeSell.conditionNote : "") },
      { k: "양도소득세 (단기 " + r.transferTaxDetail.marginalRatePct + "%)", v: fmtMan(r.transferTaxMan) + "원", basis: "「소득세법」 제104조 — " + flShortRate + " (" + flIsHouse + " · 보유 " + r.transferTaxDetail.months + "개월) + 지방소득세 10% · 필요경비 " + fmtMan(r.transferTaxDetail.expense) + "원 반영" },
      { k: "총 차감 비용", v: fmtMan(r.totalCostsMan) + "원", cls: "total", basis: "취득세 + 중개보수(매수·매도) + 대출이자 + 보유비용 + 양도세 + 기타" },
      { k: "세후 순이익", v: fmtMan(r.netProfitMan) + "원", cls: r.netProfitMan >= 0 ? "acc" : "neg", basis: "매도가 − 매입가 − 총 차감 비용" },
    ]) + '</div>' +
    '<div class="deck-panel" style="margin-top:9px;"><h4>📈 매도가 민감도 (±5%, ±10%)</h4><div class="deck-table-scroll"><table class="deck-table"><thead><tr><th>매도가 변동</th><th class="r">매도가</th><th class="r">세후 순이익</th></tr></thead><tbody>' +
      r.sensitivity.map(function (s) { return '<tr' + (s.deltaPct === 0 ? ' class="sel"' : '') + '><td>' + (s.deltaPct > 0 ? '+' : '') + s.deltaPct + '%</td><td class="r">' + fmtMan(s.sellMan) + '원</td><td class="r"><b class="' + (s.netProfitMan >= 0 ? 'tx-acc' : 'tx-neg') + '">' + fmtMan(s.netProfitMan) + '원</b></td></tr>'; }).join("") + '</tbody></table></div></div>';
    return kpi + detail;
  }
  function outLive() {
    var r = DeckCalc.calcLive(inp("live"), S.D);
    var kpi = kpiHtml([
      { k: "총 필요 현금", v: fmtMan(r.totalCashMan) + '<span class="deck-kpi-unit">원</span>', s: "매입가+취득세+부대비용−대출", cls: "acc" },
      { k: "대출 한도 (LTV·DSR)", v: fmtMan(r.loanLimitMan) + '<span class="deck-kpi-unit">원</span>', s: "LTV " + fmtMan(r.ltvCapMan) + " · DSR " + (r.dsrCapMan ? fmtMan(r.dsrCapMan) : "-") },
      { k: "월 원리금", v: fmtMan(r.monthlyPayMan) + '<span class="deck-kpi-unit">원/월</span>', s: "연 " + inp("live").loanRate + "% · " + inp("live").termYears + "년 원리금균등", cls: "gold" },
      { k: "월 총 주거비", v: fmtMan(r.monthlyHousingMan) + '<span class="deck-kpi-unit">원/월</span>', s: "원리금 + 관리비·재산세 등 " + fmtMan(r.livingMan), cls: "" },
    ]);
    /* [2026.12.29.7] 자금 조달 구조 — 항목별 산식·근거 1줄 */
    var lvIn = inp("live");
    var lvAcq = calcAcquisitionWon(r.priceMan * 10000, lvIn.acqKind || taxKindOf(S.D.propKind, S.D.jimok), { jimok: S.D.jimok, houseCount: num(lvIn.houseCount, 1), adjusted: !!lvIn.adjusted, over85: !!lvIn.over85 });
    var lvIsHouse = isHouseKind(lvIn.acqKind || taxKindOf(S.D.propKind, S.D.jimok));
    var lvFee = calcBrokerFee({ deal: "sale", prop: brokerPropOf(S.D.propKind), priceMan: r.priceMan });
    var detail = '<div class="deck-panel" style="margin-top:9px;"><h4>🏠 자금 조달 구조</h4>' + calcRows([
      { k: "매입가", v: fmtMan(r.priceMan) + "원", basis: "추정시세·매입가 입력값 기준" },
      { k: "취득세", v: fmtMan(r.acqTaxMan) + "원", basis: "「지방세법」 제11조 — " + (lvIsHouse ? "주택 " + lvIn.houseCount + "주택" : "비주택") + " 취득세율 " + fmtPctPlain(lvAcq.acqRate, 2) + " + 지방교육세 " + fmtPctPlain(lvAcq.eduRate, 2) + (lvAcq.ruralRate > 0 ? " + 농어촌특별세 " + fmtPctPlain(lvAcq.ruralRate, 2) : "") },
      { k: "중개보수·법무·이사수리", v: fmtMan(r.brokerMan + r.legalMan + r.movingMan) + "원", basis: "중개보수 " + fmtMan(r.brokerMan) + "원(상한요율 " + (lvFee.rate || 0) + "%" + (lvFee.conditionNote ? " · " + lvFee.conditionNote : "") + ") · 법무·인지세 " + fmtMan(r.legalMan) + "원 · 이사·수리 " + fmtMan(r.movingMan) + "원" },
      { k: "대출금", v: "−" + fmtMan(r.loanMan) + "원", basis: "LTV 한도 " + fmtMan(r.ltvCapMan) + "원 (매입가 × " + lvIn.ltvPct + "%) · DSR 한도 " + (r.dsrCapMan ? fmtMan(r.dsrCapMan) + "원" : "연소득 미입력") + " → 적용 한도 " + fmtMan(r.loanLimitMan) + "원" },
      { k: "총 필요 현금", v: fmtMan(r.totalCashMan) + "원", cls: "total acc", basis: "매입가 + 취득세 + 부대비용 − 대출금" },
      { k: "DSR 비율 (현재 대출 기준)", v: r.dsrRatioPct != null ? fmtPctPlain(r.dsrRatioPct) + " / 한도 " + lvIn.dsrPct + "%" : "연소득 미입력", basis: "(월 원리금 + 기존 월 상환액) ÷ (연소득 ÷ 12) — 연소득 " + fmtMan(lvIn.annualIncomeMan) + "원" },
      { k: "총 이자 (전체 기간)", v: fmtMan(r.totalInterestMan) + "원", basis: "대출 " + fmtMan(r.loanMan) + "원 · 연 " + lvIn.loanRate + "% · " + lvIn.termYears + "년 원리금균등 총 상환액 − 원금" },
    ]) + '</div>';
    return kpi + detail;
  }
  function outStartup() {
    var r = DeckCalc.calcStartup(inp("startup"), S.D);
    var kpi = kpiHtml([
      { k: "초기 투자금", v: fmtMan(r.initialInvestMan) + '<span class="deck-kpi-unit">원</span>', s: "보증금+권리금+인테리어+시설+예비비" },
      { k: "월 고정비", v: fmtMan(r.fixedMonthlyMan) + '<span class="deck-kpi-unit">원/월</span>', s: "월세+관리비+인건비+공과금" },
      { k: "월 손익분기 매출", v: fmtMan(r.breakevenMonthlyMan) + '<span class="deck-kpi-unit">원</span>', s: "공헌이익률 " + r.marginPct + "% · 일 " + fmtMan(r.breakevenDailyMan) + "원 · 하루 " + r.breakevenCustomersDay + "명", cls: "acc" },
      { k: "목표 매출 시 월 이익", v: fmtMan(r.monthlyProfitMan) + '<span class="deck-kpi-unit">원</span>', s: r.paybackMonths != null ? "회수 " + r.paybackMonths + "개월 · 연 ROI " + r.annualRoiPct + "%" : "목표 매출을 입력하세요", cls: r.monthlyProfitMan >= 0 ? "gold" : "neg" },
    ]);
    /* [2026.12.29.7] 창업 손익 구조 — 항목별 산식 1줄 */
    var stIn = inp("startup");
    var detail = '<div class="deck-panel" style="margin-top:9px;"><h4>🏪 창업 손익 구조</h4>' + calcRows([
      { k: "보증금 + 권리금", v: fmtMan(r.depositMan + r.premiumMan) + "원", basis: "보증금 " + fmtMan(r.depositMan) + "원 + 권리금 " + fmtMan(r.premiumMan) + "원 (입력값)" },
      { k: "인테리어 (" + r.areaPyeong + "평)", v: fmtMan(r.interiorMan) + "원", basis: "점포 " + r.areaPyeong + "평 × 평당 " + stIn.interiorPerPyeongMan + "만원" },
      { k: "시설·집기", v: fmtMan(r.equipmentMan) + "원", basis: "주방·집기·간판 등 입력값" },
      { k: "예비비 (월 고정비×개월)", v: fmtMan(r.reserveMan) + "원", basis: "월 고정비 " + fmtMan(r.fixedMonthlyMan) + "원 × " + stIn.reserveMonths + "개월" },
      { k: "초기 투자금 합계", v: fmtMan(r.initialInvestMan) + "원", cls: "total", basis: "보증금 + 권리금 + 인테리어 + 시설·집기 + 예비비" },
      { k: "월 고정비", v: fmtMan(r.fixedMonthlyMan) + "원", basis: "월세 " + fmtMan(r.monthlyRentMan) + " + 관리비 " + fmtMan(stIn.mgmtMan) + " + 인건비 " + fmtMan(stIn.laborMan) + " + 공과금 " + fmtMan(stIn.utilitiesMan) + " + 기타 " + fmtMan(stIn.otherFixedMan) },
      { k: "공헌이익률 (100−원가−카드)", v: r.marginPct + "%", basis: "원가율 " + stIn.cogsPct + "% · 카드 수수료율 " + stIn.cardFeePct + "% 차감" },
      { k: "목표 월매출", v: fmtMan(r.targetMonthlySalesMan) + "원", basis: stIn.targetMonthlySalesMan > 0 ? "직접 입력값" : "손익분기 매출 × 1.25 (미입력 기본값)" },
      { k: "안전마진", v: r.marginOfSafetyPct != null ? r.marginOfSafetyPct + "%" : "-", basis: "(목표 매출 − 손익분기 매출) ÷ 목표 매출" },
    ]) + '</div>';
    return kpi + detail;
  }
  function taxCalcBtnHtml(kind) {
    var lbl = kind === "acq" ? "취득세 상세 계산" : "양도소득세 상세 계산";
    return '<button type="button" class="deck-tax-btn" data-deck-tax="' + kind + '" title="' + lbl + '">🧮 상세 계산</button>';
  }
  /* [2026.12.30.10] .45 — 12번: 매도 정산 개편 — 상단 KPI 1줄 · 중단 3칸 입력 바 · 하단 정산 명세표(중앙 1열 780px)
     · 취득가액(가정)/양도차익/필요경비 3줄 제거 · 가정·자동경비 안내 2줄 제거 */
  function outSellKpi() {
    var r = DeckCalc.calcSell(inp("sell"), S.D);
    return kpiHtml([
      { k: "예상 매도가", v: fmtMan(r.salePriceMan) + '<span class="deck-kpi-unit">원</span>', s: r.taxApplied ? "세금 팝업 양도가액 반영" : (r.acqMethod === "user" ? "등기부 취득가 반영" : r.acqLabel), cls: "gold" },
      { k: "총 차감 비용", v: fmtMan(r.totalDeductionMan) + '<span class="deck-kpi-unit">원</span>', s: "양도세 + 중개보수 + 대출 상환 + 기타", cls: "" },
      { k: "실수령 현금", v: fmtMan(r.netCashMan) + '<span class="deck-kpi-unit">원</span>', s: r.takeHomePct != null ? "매도가의 " + r.takeHomePct + "%" : "", cls: "acc" },
      { k: "중개보수 (VAT 포함)", v: fmtMan(r.brokerFeeMan) + '<span class="deck-kpi-unit">원</span>', s: "공인중개사법 상한 기준", cls: "" },
    ]);
  }
  function outSell() {
    var insS = inp("sell");
    var r = DeckCalc.calcSell(insS, S.D);
    var txd = r.transferTaxDetail || {};
    var owners = Array.isArray(txd.owners) ? txd.owners : [];
    /* [2027.01.01.5] .71 — 취득가액 산출 방식(사용자 입력·공시지가 추정·환산취득가액·미확인)을 정산 명세표에 분명하게 표시 */
    var acqBasis = "산출 방식: " + r.acqLabel + (r.acqNote ? " · " + r.acqNote : "") + (r.acqBasisText ? " · " + r.acqBasisText : "");
    var ruleNote = "";
    if (txd.surchargePct > 0) ruleNote = " \u00b7 조정대상지역 " + (txd.houseCount || 1) + "주택 중과 한시 세율 기본세율+" + txd.surchargePct + "%p · 장기보유특별공제 배제(소득세법 제104조⑧·제95조②)";
    else if (txd.longResident) ruleNote = " \u00b7 1세대 1주택 장기거주 기본공제 2,500만원(소득세법 제103조① 단서)";
    var rows = [
      { k: "매도가", v: fmtMan(r.salePriceMan) + "원" + (r.taxApplied ? ' <span class="deck-tax-applied">세금 팝업 반영</span>' : "") },
      { k: "취득가액 (양도세 계산용)", v: fmtMan(r.acqPriceMan) + "원", basis: esc(acqBasis) },
      { k: "양도소득세 + 지방소득세" + taxCalcBtnHtml("transfer"), v: "−" + fmtMan(r.transferTaxMan) + "원", basis: ruleNote ? esc(ruleNote.replace(/^ · /, "")) : "" },
      /* [2026.12.31.14] .60 6번 — 중개보수 ? 풍선도움말에 계산 내역(산식·요율·VAT) */
      { k: "중개보수 (VAT 포함)", v: "−" + fmtMan(r.brokerFeeMan) + "원", tip: "sellBroker" },
      { k: "대출 상환", v: "−" + fmtMan(r.loanBalanceMan) + "원" },
      { k: "기타 비용", v: "−" + fmtMan(r.otherCostMan) + "원" },
      { k: "실수령 현금", v: fmtMan(r.netCashMan) + "원", cls: "total acc" },
    ];
    var ownerNote = "";
    if (r.taxApplied && owners.length) {
      ownerNote = '<div class="deck-note blue" id="deckSellTaxPopupNote">※ 세금 상세 계산 팝업 결과 반영 — 양도가액 ' + fmtMan(r.taxPopup && r.taxPopup.saleMan || r.salePriceMan) + '원 · 양도차익 ' + fmtMan(r.gainMan) + '원 · 필요경비 ' + fmtMan(r.expenseMan) + '원' + (txd.split ? ' · 토지·건물 분리 합산' : '') + ' · ' + owners.length + '명 지분별 합산:<br>' + owners.map(function (o) { return esc((o.name || "소유자") + " " + (o.sharePct != null ? o.sharePct + "% " : "") + "세 " + fmtMan(o.totalTaxMan || 0) + "원"); }).join(" / ") + (txd.nonTaxableNote ? ' · ' + esc(txd.nonTaxableNote) : '') + '</div>';
    }
    /* ══ [2026.12.31.14] .60 6번 — `정산 명세` 제목 옆 긴 안내 문구·하단 4줄 안내는 전부 ? 풍선도움말(sellSettlement)로 이동 ══ */
    var detail = '<div class="deck-panel" style="margin-top:9px;"><h4>🏷️ 정산 명세 ' + tipBtnHtml("sellSettlement", "매도 정산 안내 보기") + '</h4>' + calcRows(rows) +
      ownerNote +
      (!r.taxApplied && r.askApplied ? '<div class="deck-note blue" id="deckSellAskNote">※ 주인 호가 ' + fmtMan(r.askMan) + '원이 예상 양도가에 반영되어<br>양도세·중개보수·실수령 현금이 즉시 다시 계산되었습니다.</div>' : '') +
      '</div>';
    return detail;
  }
  var OUT_FN = { rebuild: outRebuild, remodel: outRemodel, buyhold: outBuyhold, flip: outFlip, live: outLive, startup: outStartup, sell: outSell };
  function outHtml(purpose) { return (OUT_FN[purpose] || function () { return ""; })(purpose); }

  /* ── [2026.12.30.2] 37번 — 2단계 공통 상단: 목적 탭(2개 이상) + 주인 호가 입력(공통) ── */
  function askDiffHtml() {
    var est = S.D ? Number(S.D.estTotalMan || 0) : 0;
    if (!(S.askMan > 0)) return est > 0 ? '비어 있으면 추정시세 ' + fmtMan(est) + '원 기준' : '';
    if (!(est > 0)) return '주인 호가 ' + fmtMan(S.askMan) + '원 적용 중';
    var d = S.askMan - est;
    var pct = Math.round(Math.abs(d) / est * 1000) / 10;
    return '추정시세 ' + fmtMan(est) + '원 대비 ' + (d >= 0 ? '+' : '−') + fmtMan(Math.abs(d)) + '원 (' + (d >= 0 ? '+' : '−') + pct + '%)';
  }
  /* [2027.01.02.9] .96 4번 — 주인 호가(선택) 입력칸: 1단계 [분석 시작 →] 버튼 바로 위 한 곳(단일 입력)
     · 입력값은 S.askMan 에 저장되어 2단계 계산(토지·매입비·취득세·대출·총사업비·수익률)과 3단계 리포트 전체에 반영된다.
     · 비우면 기존처럼 비비맵 추정시세 기본값(결과 변동 0). 3단계에는 중복 입력칸을 두지 않는다. */
  function askRowHtml(extraCls) {
    var est = S.D ? Number(S.D.estTotalMan || 0) : 0;
    return '<div class="deck-ask-row' + (extraCls ? ' ' + extraCls : '') + '" id="deckAskRow">' +
      '<label class="deck-ask-label" for="deckAskInput">🏷️ 주인 호가(선택) <small>만원 · 비우면 비비맵 추정시세 기준 · 입력하면 2·3단계 사업비·대출·수익률·리포트에 바로 반영</small></label>' +
      '<span class="deck-ask-wrap"><input type="text" inputmode="numeric" autocomplete="off" id="deckAskInput" data-deck-ask="1" class="deck-ask-input" value="' + (S.askMan > 0 ? esc(fmtCommaInput(S.askMan)) : '') + '" placeholder="' + (est > 0 ? esc(fmtCommaInput(est)) + ' (추정시세)' : '예: 120,000') + '"><span class="deck-ask-unit">만원</span></span>' +
      '<span class="deck-ask-diff" id="deckAskDiff">' + askDiffHtml() + '</span>' +
    '</div>';
  }
  function step2CommonHtml() {
    var html = '';
    var plist = (S.purposes || []).slice();
    if (plist.length >= 2) {
      html += '<div class="deck-ptabs no-print" id="deckPurposeTabs" role="tablist" aria-label="선택한 목적">' +
        plist.map(function (k) {
          var on = k === S.purpose;
          return '<button type="button" role="tab" class="deck-ptab' + (on ? ' on' : '') + '" data-deck-ptab="' + esc(k) + '" aria-selected="' + (on ? 'true' : 'false') + '">' + (PURPOSE_MAP[k] ? PURPOSE_MAP[k].icon : '📊') + ' ' + esc(purposeLabel(k, S.D)) + '</button>';
        }).join('') + '</div>';
    }
    /* [2026.12.30.7] .42 — 16번: 상단 큰 '주인 호가' 바(#deckAskRow) 제거 — 2단계는 항상 비비맵 추정시세 기준,
       주인 호가(선택)는 리포트 생성·미리보기 단계에만 작게 배치(S.step === 3) */
    return html;
  }

  /* ── 2단계 렌더 ── */
  /* ══════════════════════════ [2026.12.29.6] 8번 — 2단계 각 구분 영역 제목 클릭 접기/펼치기 아코디언 ══════════════════════════ */
  function deckAccKeyOf(el, kind) {
    var t = "";
    var h = el.querySelector(kind === "panel" ? "h4" : ".deck-3d-title");
    if (h) t = String(h.textContent || "").replace(/\s+/g, " ").trim().replace(/[0-9]+(\.[0-9]+)?/g, "#").slice(0, 26);
    return (el.id || kind) + ":" + t;
  }
  function deckAccSummary(el, kind) {
    try {
      /* [2027.01.01.5] .71 — 리모델링 `대출 · 금리 설정` 헤더 오른쪽에 본문 textContent가 잘려 나오던 버그 → 빈 칸(요약 없음)
         [2027.01.01.18] .84 4번 — `리모델링 가정치 설정` 헤더에 가치 상승률·월세 인상률·※ 참고 가정치 문구가 잘려 나오던 문제 → 같은 방식으로 빈 칸(요약 없음) */
      if (kind === "panel" && (el.id === "deckLoanPanel" || el.id === "deckRemodelAssumpPanel") && !el.querySelector(".deck-badge")) return "";
      /* [2027.01.01.6] .72 19번 — 종합 대안 비교 헤더 요약은 내부 `✓ 보고 있음` 배지를 긁지 않고 표시 중인 행 수만 짧게 */
      if (kind === "panel" && el.id === "deckAllCompare") {
        var nRows = el.querySelectorAll("#deckAllCompareTable tbody tr").length;
        return nRows > 0 ? (nRows + "개 안 비교") : "";
      }
      if (kind !== "panel") {
        var chip = el.querySelector(".deck-3d-chip");
        if (chip && String(chip.textContent || "").trim()) return String(chip.textContent).replace(/\s+/g, " ").trim().slice(0, 60);
      }
      var tot = el.querySelector(".deck-calc-row.total .v, .deck-table tr.total td.r, .deck-kpi .v, .deck-badge");
      if (tot && String(tot.textContent || "").trim()) return String(tot.textContent).replace(/\s+/g, " ").trim().slice(0, 60);
      var txt = String((el.querySelector(".deck-acc-body") || el).textContent || "").replace(/\s+/g, " ").trim();
      return txt.slice(0, 48);
    } catch (e) { return ""; }
  }
  function deckAccSetState(host, btn, open) {
    if (!host || !btn) return;
    host.classList.toggle("deck-acc-collapsed", !open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    /* [2026.12.30.5] .40 — 헤더에는 '펼치기/접기' 글자 없이 위·아래 화살표(▸/▾)만 남긴다 */
    var ar = btn.querySelector(".deck-acc-arrow");
    if (ar) ar.textContent = open ? "▾" : "▸";
  }
  /* [2026.12.30.4] .39 — 대안 전환 시 기본 접힘 대상 패널(사업비·자금 구조 / 기본 입력 / 대출 / 주차 배치 / 층별 정보·3D 평면도) */
  function isDeckAccDefaultClosedText(t) {
    t = String(t || "");
    return /사업비\s*(·|ㆍ|\.)?\s*자금\s*구조|기본\s*입력|대출|주차\s*배치|층별\s*정보/.test(t);
  }
  function toggleDeckAcc(btn) {
    var key = btn.getAttribute("data-deck-acc");
    var host = btn.closest(".deck-acc");
    if (!key || !host) return;
    var willOpen = host.classList.contains("deck-acc-collapsed");
    S.accOpen = S.accOpen || {};
    S.accOpen[key] = willOpen;
    deckAccSetState(host, btn, willOpen);
    if (willOpen) {
      try { if (host.id === "deck3dBox" && S.viewer && S.viewer.resize) S.viewer.resize(); } catch (e) {}
      try { if (host.id === "deckFloorSec" && S.floorViewer && S.floorViewer.resize) S.floorViewer.resize(); } catch (e) {}
      try { if (S.viewer) S.viewer.dirty = true; if (S.floorViewer) S.floorViewer.dirty = true; } catch (e) {}
    }
  }
  function applyDeckAccordions(scope) {
    if (!S.open || S.step !== 2) return;
    var root = scope || document.getElementById("deckRoot") || document.getElementById("modalContent");
    if (!root) return;
    /* ① 패널(.deck-panel) — h4 제목을 버튼으로 바꿔 클릭 시 접기/펼치기 */
    Array.prototype.slice.call(root.querySelectorAll(".deck-panel")).forEach(function (panel) {
      if (panel.getAttribute("data-acc-ready") === "1") return;
      var h4 = null;
      for (var i = 0; i < panel.children.length; i++) if (panel.children[i].tagName === "H4") { h4 = panel.children[i]; break; }
      if (!h4) return;
      var key = deckAccKeyOf(panel, "panel");
      var titleTxt = String(h4.textContent || "");
      if (!S.accOpen) S.accOpen = {};
      if (S.accOpen[key] == null) S.accOpen[key] = !(S.accResetClosed && isDeckAccDefaultClosedText(titleTxt));
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "deck-acc-head";
      btn.setAttribute("data-deck-acc", key); btn.setAttribute("aria-expanded", "true");
      btn.innerHTML = '<span class="deck-acc-title">' + h4.innerHTML + '</span><span class="deck-acc-sum" data-acc-sum></span><span class="deck-acc-arrow" aria-hidden="true">▾</span>';
      var body = document.createElement("div"); body.className = "deck-acc-body";
      Array.prototype.slice.call(panel.children).forEach(function (c) { if (c !== h4) body.appendChild(c); });
      panel.replaceChild(btn, h4);
      panel.appendChild(body);
      panel.classList.add("deck-acc"); panel.setAttribute("data-acc-ready", "1");
      var sumEl = btn.querySelector(".deck-acc-sum");
      if (sumEl) sumEl.textContent = deckAccSummary(panel, "panel");
      deckAccSetState(panel, btn, S.accOpen[key] !== false);
    });
    /* ② 3D 신축 매스 · 층별 컷어웨이 — 제목 클릭 토글, 우측 도구 버튼은 그대로 */
    ["deck3dBox", "deckFloorSec"].forEach(function (id) {
      var box = document.getElementById(id);
      if (!box || box.getAttribute("data-acc-ready") === "1") return;
      var head = box.querySelector(".deck-3d-head");
      var title = head ? head.querySelector(".deck-3d-title") : null;
      if (!head || !title) return;
      var key = deckAccKeyOf(box, "box");
      var titleTxt2 = String(title.textContent || "");
      if (!S.accOpen) S.accOpen = {};
      if (S.accOpen[key] == null) S.accOpen[key] = !(S.accResetClosed && isDeckAccDefaultClosedText(titleTxt2));
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "deck-acc-head deck-acc-head-3d";
      btn.setAttribute("data-deck-acc", key); btn.setAttribute("aria-expanded", "true");
      btn.innerHTML = '<span class="deck-acc-title">' + title.innerHTML + '</span><span class="deck-acc-sum" data-acc-sum></span><span class="deck-acc-arrow" aria-hidden="true">▾</span>';
      title.parentNode.replaceChild(btn, title);
      var body = document.createElement("div"); body.className = "deck-acc-body deck-acc-body-3d";
      Array.prototype.slice.call(box.children).forEach(function (c) { if (c !== head) body.appendChild(c); });
      box.appendChild(body);
      box.classList.add("deck-acc"); box.setAttribute("data-acc-ready", "1");
      var sumEl = btn.querySelector(".deck-acc-sum");
      if (sumEl) sumEl.textContent = deckAccSummary(box, "box");
      deckAccSetState(box, btn, S.accOpen[key] !== false);
    });
  }

  /* ══ [2026.12.30.5] .40 — 조건부 안내 한 줄 + [자세히 보기] 토글(대안별·항목별 줄바꿈 목록) ══════ */
  function condToggleHtml(kind, count, listId) {
    return '<button type="button" class="deck-cond-toggle" data-deck-cond="' + kind + '" aria-expanded="false" aria-controls="' + listId + '">' +
      '<span class="deck-cond-warn" aria-hidden="true">⚠</span> 조건부 ' + count + '개 · <span class="deck-cond-lb">자세히 보기</span> <span class="deck-cond-caret" aria-hidden="true">▸</span></button>';
  }
  function condListInner(groups) {
    return (groups || []).map(function (g) {
      var items = (g && g.items) || [];
      if (!items.length) return "";
      return '<div class="deck-cond-grp"><div class="deck-cond-grp-h">' + esc(g.name || "") + '</div><ul class="deck-cond-ul">' +
        items.map(function (it) { return '<li>' + esc(it) + '</li>'; }).join("") + '</ul></div>';
    }).join("");
  }
  function caseCondGroups(cases) {
    var groups = [], total = 0;
    (cases || []).forEach(function (c) {
      if (!c || !c.conditional) return;
      var items = condItemsOf(c);
      if (!items.length) return;
      groups.push({ name: (c.tag || "") + " · " + (c.name || ""), items: items });
      total += items.length;
    });
    return { groups: groups, total: total };
  }
  /* [2026.12.31.8] .54 1번 — deck3dCaseNoteInner(중간 `추천안 — …` 요약 줄)는 삭제됨(요약 바·탭·층별 정보와 중복) */
  /* ══ [2026.12.30.6] .41 — ? 도움말 버튼 + 호버 유지 툴팁(마우스를 툴팁으로 옮겨도 유지, 텍스트 선택·복사 가능) ══ */
  /* ══ [2026.12.30.6] .41 → [2026.12.30.7] .42 — ? 도움말 툴팁: 호버 유지 + 오른쪽 위 📌 고정 핀 ══ */
  var TIP_STATE = { el: null, target: null, hideTimer: 0, pinned: false, key: "" };
  /* ══ [2026.12.31.6] .52 12번 — ? 풍선도움말 resize: both(가로+세로) · 항목별 localStorage · 외부 클릭 닫힘 가드
     → BibiShared.TooltipResizer 공통 모듈(map.js · manager.js 와 단일 출처)에 위임 ══ */
  var TIP_RESIZER = new global.BibiShared.TooltipResizer({
    isNarrow: function () { try { return (global.innerWidth || document.documentElement.clientWidth || 0) <= 640; } catch (e) { return false; } },
    storeKey: "bibi_tip_size_v1", minW: 280, maxW: 680, minH: 90,
    onEnd: function () { try { placeTip(TIP_STATE.target); } catch (e) {} },
  });
  function applyTipWidth(el, key) { TIP_RESIZER.apply(el, key); }
  function tipResizeStart(el, ev) { TIP_RESIZER.start(el, ev); TIP_STATE.resizing = TIP_RESIZER.resizing; }
  function tipResizeEnd(el) { TIP_RESIZER.end(el, TIP_STATE.key); TIP_STATE.resizing = false; }
  /* 드래그가 툴팁 밖에서 끝나도(pointerup 이 el 밖) 크기 저장·가드가 동작하도록 전역 리스너 */
  try {
    global.addEventListener("pointerup", function () { if (TIP_RESIZER.resizing && TIP_STATE.el) tipResizeEnd(TIP_STATE.el); });
    global.addEventListener("mouseup", function () { if (TIP_RESIZER.resizing && TIP_STATE.el) tipResizeEnd(TIP_STATE.el); });
  } catch (eG) {}
  function tipContentFor(key) {
    var D = S.D || {};
    var ins = null, r = null, cases = null, base = null;
    var rmIns = null, rmR = null;
    if (S.purpose === "rebuild" && D) {
      ins = (S.inputs && S.inputs.rebuild) ? S.inputs.rebuild : null;
      if (ins) {
        cases = S.cases || DeckCalc.recommendCases(D, { target: S.target });
        r = DeckCalc.calcRebuild(ins, D, cases);
        base = cases.filter(function (c) { return c.key === ins.caseKey; })[0] || cases[0] || {};
      }
    }
    if (S.purpose === "remodel" && D) {
      rmIns = (S.inputs && S.inputs.remodel) ? S.inputs.remodel : {};
      rmR = DeckCalc.calcRemodel(rmIns, D);
    }
    if (key === "target") return { title: "누구에게 보여 줄까요?", html: "주인 — 현재 소유자 관점(토지 매입비 제외 · 매도 비교)<br>매수인 — 매입·투자 관점(토지가 포함)<br>대상자를 바꾸면 가능한 목적이 자동으로 다시 선택됩니다." };
    if (key === "purpose") return { title: "② 무엇을 하려는 건가요?", html: "대상자를 고르면 이 필지에 가능한 목적이 모두 선택됩니다.<br>빼고 싶은 목적만 눌러 해제하세요." };
    /* [2027.01.01.17] .83 3번 — 1단계 목적 카드 연식 안내 ? 툴팁(노란 알약 대체) */
    if (key.indexOf("age:") === 0) {
      var ageK = key.slice(4);
      var ageB = DeckCalc.purposeAgeBadge(ageK, D);
      if (ageB) return { title: ageB.text, html: ageB.tip || esc(ageB.title || "") };
      return { title: "연식 안내", html: "" };
    }
    /* [2027.01.01.17] .83 2·3번 — 공장/창고 단독 카드 조건부 안내 ? 툴팁(배지 대신 같은 ? 버튼) */
    if (key === "indCond") {
      var IMt = indMod();
      var zcI = IMt ? IMt.zoneClass(D.zone) : null;
      var icI = industrialCaseForSummary();
      var parkTxt = (icI && icI.useKey === "warehouse") ? "창고시설 400㎡당 1대" : "공장(아파트형 제외) 350㎡당 1대";
      var zfI = null; try { zfI = zoneFloorInfo(D.zone || "", ""); } catch (eZI) { zfI = null; }
      var ztxt = zfI ? (zfI.hasLimit ? ("법정 층수 상한 " + zfI.maxFloors + "층 이하 (" + zfI.basis + ")") : "법정 층수 상한 없음") : "용도지역 확인 필요";
      var parkBasisTxt = (lawText("parkingDecree") && lawText("parkingDecree").basis) || "주차장법 시행령 별표 1 · 시행 2026.08.28 · 대통령령 제36623호";
      var parkLine = "주차: " + parkTxt + " — 소수점 0.5 이상 올림 · 1대 미만 0대 · 조례 ±50% 범위 강화·완화 가능 (" + parkBasisTxt + ")";
      if (zcI && zcI.kind === "allowed") {
        return { title: "공업지역 — 공장·창고 허용", html: esc(zcI.reason) + "<br>· 근거: 국토의 계획 및 이용에 관한 법률 시행령 " + esc(zcI.bylaw) + "<br>· " + esc(parkLine) + "<br>· 층수: " + esc(ztxt) + "<br>· 건축비·매각가는 공장·창고 실거래가 없을 때 한국부동산원 「2025년도 건물신축단가표」 기준 참고 추정치로 계산합니다." };
      }
      return { title: "조건부 가능 — " + ((zcI && zcI.zone) || D.zone || ""), html: "<b>" + esc((IMt && IMt.COND_TEXT) || "첨단·식품·지산 등 조례 허용 업종만 가능 (배출기준·조례 확인)") + "</b><br>· 근거: 국토의 계획 및 이용에 관한 법률 시행령 " + esc((zcI && zcI.bylaw) || "") + "<br>· 배출기준·허용 업종은 관할 지자체 조례로 확인해야 합니다.<br>· " + esc(parkLine) + "<br>· 층수: " + esc(ztxt) + "<br>· 건축비·매각가는 공장·창고 실거래가 없을 때 한국부동산원 「2025년도 건물신축단가표」 기준 참고 추정치로 계산합니다." };
    }
    if (key === "zone") {
      var zone = D.zone || "미확인";
      var lb = Number(D.bcrPct) || 0, lf = Number(D.farPct) || 0;
      var ab = 0, af = 0, nmZ = "";
      if (S.purpose === "remodel" && rmR) { var zc = remodelZoneCase(D, rmR); ab = zc.bcrPct; af = zc.farPct; nmZ = zc.name + " 기존+증축"; }
      else if (r && S.purpose === "rebuild") { ab = Number(r.bcrPct) || 0; af = Number(r.farPct) || 0; nmZ = (base && base.name) || "대안"; }
      else if (base) { ab = Number(base.bcrPct) || 0; af = Number(base.farPct) || 0; nmZ = base.name || "대안"; }
      var rb0 = lb > 0 ? round1(ab / lb * 100) : null, rf0 = lf > 0 ? round1(af / lf * 100) : null;
      var overTxt = ((lb > 0 && ab > lb + 0.05) || (lf > 0 && af > lf + 0.05)) ? "<br><b>⚠ 적용 건폐율·용적률이 법정 상한을 초과했습니다.</b>" : "";
      return { title: "용도지역 · 건폐율 · 용적률", html: "용도지역: <b>" + esc(zone) + "</b><br>조례(법정) 상한: 건폐율 <b>" + (lb > 0 ? lb + "%" : "미확인") + "</b> · 용적률 <b>" + (lf > 0 ? lf + "%" : "미확인") + "</b> (토지이음·지자체 건축조례 기준)" +
        (function () { var zt = zoneFloorInfo(zone, (S.inputs && S.inputs.rebuild && S.inputs.rebuild.useKey) || ""); return zt ? "<br><b>" + esc(zt.badge) + "</b><br>" + esc(zt.detail || zt.line) : ""; })() +
        (nmZ ? "<br>현재 적용 (" + esc(nmZ) + "): 건폐율 <b>" + ab + "%</b>" + (rb0 != null ? " (달성 " + rb0 + "%)" : "") + " · 용적률 <b>" + af + "%</b>" + (rf0 != null ? " (달성 " + rf0 + "%)" : "") : "") +
        (S.purpose === "rebuild" ? "<br><b>계산 방식</b> — 최대 바닥면적 = 대지면적 × 법정 건폐율, 총 지상 연면적 = min(대지면적 × 법정 용적률, 층수 × 최대 바닥면적), 층당 바닥면적 = 총 지상 연면적 ÷ 층수.<br>· 기본 추천 층수는 ceil(법정 용적률 ÷ 법정 건폐율)이며, 층수를 올리면 층당 바닥면적이 줄고 내리면 최대 바닥면적까지 늘어납니다.<br>· 일조권 사선제한(「건축법」 제61조 제1항(법률 제21880호 · 2026.11.12 시행))으로 후퇴하는 상층부는 그만큼 바닥면적을 줄여 합계·적용 비율에 반영합니다." : "") + overTxt };
    }
    if (key === "basement") {
      return { title: "지하1층 상가·근생 (조건부 추천)", html:
        "<b>· 「건축법」 제53조 제2항(신설 2023.12.26)</b> — 단독·공동주택 지하층 거실(반지하) 원칙 금지(조례로 허용하는 경우 예외)<br>→ 다가구·다세대 지하 주거는 추천에서 뺍니다.<br>" +
        "<b>· 「건축법 시행령」 제119조 제1항 제4호·제9호</b> — 지하층은 용적률·층수 산입 제외(지상 연면적에 미포함).<br>" +
        "<b>· 「건축법 시행령」 제34조 제2항 제5호</b> — 지하 거실 바닥면적 200㎡ 이상이면 직통계단 2개소 이상 의무(공사비 반영).<br>" +
        "<b>· 「건축법 시행령」 제35조</b> — 5층 이상 또는 지하 2층 이하 층은 피난계단·특별피난계단 설치 의무(일부 예외) → 본 앱은 리스크 안내상 <b>지하 2층 이상 기본 추천 제외</b>(지하1층만).<br>" +
        "· 굴착·방수 공사비는 지상 대비 약 <b>1.2~1.3배</b> 가산, 임대료는 직방 지하층 실호가(floorRent) 우선·없으면 상가 지하 계수 <b>0.35</b> 연동." };
    }
    if (S.purpose === "remodel" && rmR && /^rm/.test(key)) {
      var lgR = rmR.legal || {};
      if (key === "rmLegal") {
        /* ══ [2026.12.31.14] .60 4번 — `수직증축 층수 ?` 도움말 5줄 이내로 간결 개편(중복 문장 제거) ══ */
        var lgT = rmR.legal || {};
        var pAddT = (lgT.practicalMaxAdd != null) ? Number(lgT.practicalMaxAdd) : (lgT.maxAdd || 0);
        var oldT = !!lgT.oldBuilding;
        var rmLegalLines = [
          "<b>법적 한도</b>: " + (lgT.common ? (lawText("housingAct") ? ("「" + lawText("housingAct").name + "」 " + lawText("housingAct").article + "·" + (lawText("housingDecree") ? "시행령 제13조" : "시행령 제13조") + "(" + (lawText("housingAct").remodelYears || 15) + "년 경과·세대수 15%·전용 30/40%)") : "「주택법」 제2조 제25호·시행령 제13조(15년 경과·세대수 15%·전용 30/40%)") : "잔여 용적률·건폐율(" + (D.bcrPct || 0) + "%/" + (D.farPct || 0) + "%)·높이·일조권") + " 기준 최대 <b>+" + (lgT.maxAdd || 0) + "층</b>" + (lgT.zoneFloorCap ? " · 용도지역 법정 " + lgT.zoneFloorCap + "층 이하(국토계획법 시행령 별표) 포함" : ""),
          "<b>실무 권장</b>: " + (oldT ? (Number(lgT.ageYears) || 30) + "년 된 노후 건물 → <b>+" + pAddT + "층</b>까지 (구조안전·추가 주차·피난·방화 한계)" : "<b>+" + pAddT + "층</b>까지"),
          "<b>주의</b>: +2층 이상은 기초·기둥 보강비가 커 신축이 유리할 수 있어요",
          "<b>추가 의무</b>: 증축분 주차장(지역 조례 기준) · 승강기·피난·방화 기준 적용",
          "<b>인허가</b>: 구조안전진단 통과 · 구청 건축심의·허가 필요",
        ];
        return { title: "수직증축 층수 · 한도", html: rmLegalLines.join("<br>") };
      }
      if (key === "rmCost") return { title: "투자비 자동 산정", html: "· 기존 수리비 = 연면적 <b>" + rmR.areaPyeong + "평</b> × 수선 단가 <b>" + rmR.costPerPyeong + "만원/평</b><br>· 증축비 = 층당 " + rmR.floorAreaPyeong + "평 × " + rmR.addFloors + "개층 × <b>" + comma(rmR.addCostPerPyeong) + "만원/평</b>(신축 참고 단가)<br>· 가치 상승률 <b>" + rmR.valueUpliftPct + "%</b> · 월세 인상률 <b>" + rmR.rentUpliftPct + "%</b> 모두 자동 적용" };
      if (key === "rmLoan") {
        var _rmPol = loanDefaults().policyFor(S.target, D.baseRate);
        return { title: "리모델링 대출", html: "대출금액 = (수리비 <b>" + fmtMan(rmR.repairMan) + "원</b> + 증축비 <b>" + fmtMan(rmR.extensionMan) + "원</b>) × 대출비율 <b>" + rmR.loanRatio + "%</b> = <b>" + fmtMan(rmR.loanMan) + "원</b><br>기본값: 대출비율 <b>" + _rmPol.remodel.loanRatio + "%</b> · 금리 <b>연 " + rateF2(_rmPol.remodel.loanRate) + "%</b>(금감원 주담대 평균 + " + spreadPpText(loanDefaults().CONST_SPREAD_PP) + "%p) — 화면에서 직접 바꿀 수 있고, [금리 보기]에서 금감원 주담대 금리 상품을 골라 바로 적용할 수도 있습니다." };
      }
      if (key === "rmMonths") {
        /* ══ [2026.12.31.14] .60 5번 — 공사기간 개월 표시 버그 수정: 신축과 같은 공통 LoanDefaults.constructionStages 단일 출처 ══ */
        var _rmSt = loanDefaults().constructionStages(rmR.months || (rmIns && rmIns.months));
        return { title: "공사기간 · 단계별 기준(리모델링)", html:
          "입력은 <b>공사기간 1개(" + _rmSt.total + "개월)</b>이고, 신축과 같은 기준으로 3단계로 나눠 봅니다." +
          constructionStageTableHtml(_rmSt) +
          "· <b>공사비 대출 이자</b> = 대출 " + fmtMan(rmR.loanMan) + "원 × 연 " + rmR.loanRate + "% × " + _rmSt.total + "/12 = <b>" + fmtMan(rmR.interestMan) + "원</b>" +
          "<br>기간이 바뀌면 이자·총 투자비·자기자본이 바로 다시 계산됩니다." };
      }
      if (key === "rmRent") {
        /* [2027.01.01.6] .72 5번 — 단위 중복 표기 오타 수정 + 3~4줄로 압축 */
        var _rmIncPct = Number(rmR.valueIncomeWeightPct) || 0, _rmCostPct = 100 - _rmIncPct;
        var _rmTipLines = [];
        _rmTipLines.push("· <b>가치 변화</b>: 추정시세 " + fmtMan(rmR.estMan) + "원 → 리모델링 후 가치 <b>" + fmtMan(rmR.valueAfterMan) + "원</b> (변화 <b>" + rmR.valueGainTxt + "</b>)");
        _rmTipLines.push("· 시세 기반 = 추정시세 × 가치 상승률 " + rmR.valueUpliftPct + "%(" + (rmR.valueUpliftMan > 0 ? "+" : "") + fmtMan(rmR.valueUpliftMan) + ")" + (rmR.addedValueMan ? " + 증축 가치 +" + fmtMan(rmR.addedValueMan) : "") + (rmR.valueIncomeApplied ? " · 수익환원법: NOI " + fmtMan(rmR.valueNoiMan) + " ÷ 환원율 " + rmR.valueCapRatePct + "% = " + fmtMan(rmR.valueIncomeMan) + "(" + esc(rmR.valueCapFrom || "") + ")" : ""));
        if (rmR.valueIncomeApplied) _rmTipLines.push("· 최종 가치 = 시세 기반 " + fmtMan(rmR.valueCostMan) + " × " + _rmCostPct + "% + 수익환원 " + fmtMan(rmR.valueIncomeMan) + " × " + _rmIncPct + "%");
        _rmTipLines.push("· 연 임대료 " + fmtMan(rmR.annualBeforeMan) + " → " + fmtMan(rmR.annualAfterMan) + "원 · 수익률 = 월세 증가분 ÷ 총 투자비 · 회수기간 = 총 투자비 ÷ 월세 증가분");
        return { title: "수익 · 가치 변화", html: _rmTipLines.join("<br>") };
      }
    }
    if (key === "rmLegal" && rmR) return { title: "법적 증축 한도", html: esc((rmR.legal && rmR.legal.shortBasis) || "") };
    /* [2026.12.31.8] .54 2번 — 3D 조감도 ? 툴팁: 하단에 길게 떠 있던 출처 안내(예: VWorld GIS건물통합정보 실데이터(윤곽·높이·층수) 반경 80m)를 그대로 수납 */
    if (key === "view3dSource") {
      var srcNote = "";
      try { srcNote = (S.viewer && S.viewer.sourceNote) || ""; } catch (eSrc) { srcNote = ""; }
      var isRmTip = (S.purpose === "remodel");
      var vLines = [];
      vLines.push("<b>자료</b>: " + esc(srcNote || "VWorld GIS건물통합정보 실데이터(윤곽·높이·층수) 반경 80m"));
      vLines.push("<b>보기</b>: " + (isRmTip ? "기존 층(회색)과 수직증축 층(앰버)을 입체로 보여 줍니다. [리모델링 전]·[리모델링 후]로 비교할 수 있습니다." : "주변 건물 윤곽·높이와 신축 건물의 층별 슬래브를 입체로 보여 줍니다."));
      vLines.push("· 정면 · 항공 · 북측 · ↺ 버튼은 3D 화면 오른쪽 위에 있고, 드래그 회전 · 휠/핀치 줌을 쓸 수 있습니다.");
      vLines.push("※ 건축사 정식 설계 전 참고용 개략 3D 조감도입니다.");
      return { title: "3D 조감도 · 자료 안내", html: vLines.join("<br>") };
    }
    /* [2026.12.31.8] .54 1번 — 층수 스텝퍼 옆 ? 툴팁: 자동 추천 층수·최대 층수 기준(기존 한 줄 힌트) */
    if (key === "floorLimit") {
      if (S.purpose === "remodel" && rmR) {
        var lgF = rmR.legal || {};
        return { title: "수직증축 층수 한도", html: "현재 <b>" + (rmIns && rmIns.addFloors != null ? rmIns.addFloors : rmR.addFloors) + "층</b> 증축 · 최대 <b>" + (lgF.maxAdd || 0) + "개층</b> (" + (lgF.common ? "공동주택 · 「주택법 시행령」 제13조" : "일반건물 · 「건축법」 잔여 용적률·높이·일조권") + (lgF.zoneFloorCap ? " · 용도지역 법정 " + lgF.zoneFloorCap + "층 이하" : "") + ")" +
          (lgF.basis && lgF.basis.length ? "<br>" + lgF.basis.map(function (t) { return "· " + esc(t); }).join("<br>") : "") };
      }
      var snF = null;
      try { snF = rebuildSnapshot(); } catch (eFL) { snF = null; }
      if (snF && snF.r) {
        var Df = snF.D || D || {};
        var mfF = floorMaxFloors(Df, snF.base || {}, snF);
        return { title: "층수 자동 추천 기준", html: esc(houseCtlHintText(Df, snF.base || {}, snF, mfF)) +
          "<br>· 현재 <b>" + (snF.r.floors || 1) + "층</b> · 기본 추천 <b>" + mfF.maxLegal + "층</b> · 최대 <b>" + mfF.maxFloors + "층</b>" + (mfF.zoneFloorCap ? " (용도지역 법정 " + mfF.zoneFloorCap + "층 이하)" : " (기본 + 2층 여유)") + "<br>· 기본 추천 층수 = ceil(법정 용적률 ÷ 법정 건폐율)이며, 층수를 올리면 층당 바닥면적이 줄고 내리면 최대 바닥면적까지 늘어납니다." +
          (mfF.zoneFloorCap && mfF.zoneFloorInfo ? "<br>· " + esc(mfF.zoneFloorInfo.detail || mfF.zoneFloorInfo.line) : "") };
      }
      return { title: "층수 자동 추천 기준", html: "분석 값이 준비되면 추천 층수 기준을 보여 드립니다." };
    }
    /* [2026.12.31.10] .56 — 신축·리모델링 대출 섹션 제목 ? 툴팁(기준 금리·가산금리·70%·리모델링 안내) — 조기 반환보다 먼저 */
    if (key === "loanPolicy") return { title: "🏦 대출 · 금리 자동 설정 기준", html: loanPolicyTipHtml() };
    /* [2026.12.31.13] .59 2번 — 준공 후 대환 ? (신축·리모델링 공통) */
    if (key === "refi") {
      if (S.purpose === "remodel" && rmR) return { title: "준공 후 대환", html: refiTipHtml(rmR, true) };
      if (r) return { title: "준공 후 대환", html: refiTipHtml(r, false) };
    }
    /* ══ [2026.12.31.14] .60 6번 — 매도 정산 `?` 풍선도움말: 중개보수 계산 내역 · 정산 안내 4줄 ══ */
    if (key === "sellBroker") {
      var sInsB = (S.inputs && S.inputs.sell) ? S.inputs.sell : {};
      var sRB = DeckCalc.calcSell(sInsB, D || {});
      var bdB = sRB.brokerFeeDetail || {};
      var pkb = String(bdB.propKind || "other");
      var rateSrc = pkb === "house" ? ((bdB.rateSrcText ? (esc(bdB.rateSrcText) + " — 「공인중개사법 시행규칙」 제20조①·③: 주택 중개보수 한도는 시·도 조례로 정하고, 중개대상물 소재지와 중개사무소 소재지가 다르면 중개사무소 소재지 시·도 조례 적용") : "「공인중개사법 시행규칙」 제20조 — 주택 시·도 조례 상한요율"))
        : (pkb === "officetel" ? "「공인중개사법 시행규칙」 제20조 — 오피스텔 매매 상한요율 0.5%(전용면적 85제곱미터 이하 + 전용입식 부엌·전용수세식 화장실·목욕시설을 모두 갖춘 경우만 적용, 미충족 시 주택 외 0.9%)" : "「공인중개사법 시행규칙」 제20조 — 주택 외(상가·토지 등) 매매 상한요율 0.9%");
      var fRaw = Number(bdB.rawMan) || 0, fVat = Number(bdB.vatMan) || 0;
      var fLine1 = "매도가 <b>" + fmtMan(sRB.salePriceMan) + "원</b> × 상한요율 <b>" + (bdB.rate || 0) + "%</b> = " + fmtMan(fRaw) + "원";
      if (bdB.capApplied) fLine1 += " → 상한 " + fmtMan(bdB.capMan) + "원 적용";
      var fLine2 = "공급가액 <b>" + fmtMan(bdB.capApplied ? bdB.capMan : fRaw) + "원</b> + VAT 10% <b>" + fmtMan(fVat) + "원</b> = <b>" + fmtMan(sRB.brokerFeeMan) + "원</b> (VAT 포함)";
      return { title: "중개보수 (VAT 포함)", html: fLine1 + "<br>" + fLine2 + "<br>근거: " + esc(rateSrc) + "<br>※ 상한요율 기준이며 실제 보수는 매도인·중개사 협의로 정합니다." };
    }
    if (key === "sellSettlement") {
      return { title: "매도 정산 안내", html: [
        "<b>[🧮 상세 계산]</b>을 누르면 지도 화면의 세금 계산 팝업이 열립니다.",
        "팝업에서 등기부 갑구 자동 입력 · 1세대 1주택 비과세 · 지분별 합산 · 토지·건물 분리 · 취득세 탭을 다룹니다.",
        "세율·보유기간·지분을 바꾸면 같은 팝업에서 바로 다시 계산됩니다.",
        "계산 결과는 여기 KPI·명세표·리포트에 그대로 반영됩니다.",
        "※ 양도세는 " + (function () { try { var rs = DeckCalc.calcSell((S.inputs && S.inputs.sell) || {}, D || {}); return rs.taxApplied ? "세금 상세 계산 팝업 결과" : "「소득세법」 제95·104조 기준 추정 — [상세 계산]으로 정확히 반영"; } catch (eS) { return "「소득세법」 제95·104조 기준 추정"; } })() + "입니다.",
      ].join("<br>") };
    }
    /* [2026.12.30.9] .44 — 4번: floorSummary 툴팁은 신축·리모델링 둘 다라서 아래 조기 반환(!r || !base)을 건너뛴다 */
    if ((!r || !base) && key !== "floorSummary" && key !== "parkingBadge") return { title: "도움말", html: "분석 값이 준비되면 해당 항목의 산정 근거를 보여 드립니다." };
    if (key === "loanLand") {
      /* [2026.12.31.12] .58 9번 — 주인·매수인 공통 토지대출 70% · 1번 — 등기부 기존 대출 차감 한도 */
      if (!(Number(r.landLoanLtv) > 0)) return { title: "토지대출", html: "<b>토지대출 미사용 (대출비율 0%)</b> — 대출비율을 0%로 두었습니다.<br>토지를 담보로 대출을 일으키려면 대출비율을 직접 입력하세요." };
      var regLine = r.registryLoan
        ? "<br>📄 <b>등기부 반영</b>: 기존 대출 원금(추정) <b>" + fmtMan(r.registryLoan.existingLoanMan) + "원</b>(채권최고액 ÷ 1.2) 차감 → 추가 대출 가능 한도 <b>" + fmtMan(r.registryLoan.additionalLimitMan) + "원</b>(담보 감정가 " + fmtMan(r.registryLoan.collateralMan) + "원 × " + r.registryLoan.ltvPct + "% − 기존 대출)" + (r.registryLoan.hasPriorityBlock ? "<br><b>⚠ " + esc(r.registryLoan.blockBadgeText) + (r.registryLoan.blockedTypes.length ? " (" + esc(r.registryLoan.blockedTypes.join(" · ")) + ")" : "") + "</b>" : "")
        : "";
      if (r.includeLand) return { title: "토지대출", html: "대출금액 = " + esc(loanLandBaseText(r)) + " → <b>" + fmtMan(r.landLoanMan) + "원</b><br>토지 추정시세 × 대출비율(기본 " + loanDefaults().DEFAULT_LTV_PCT + "%)로 자동 계산합니다. 금리는 금감원 주담대 평균 + " + spreadPpText(loanDefaults().LAND_SPREAD_PP) + "%p(실무 가산) 기본값입니다." + regLine };
      return { title: "토지대출", html: "주인도 보유 토지를 담보로 토지대출(기본 " + loanDefaults().DEFAULT_LTV_PCT + "%)을 일으킵니다 — " + esc(loanLandBaseText(r)) + " → <b>" + fmtMan(r.landLoanMan) + "원</b><br>토지 취득비 자체는 총사업비에서 빼지만, 이 대출금은 건축자금 조달·대출 합계·건설기간 이자·자기자본에 매수인과 똑같이 반영합니다.<br>조달 필요액(총사업비 − 건축대출)을 넘으면 그 필요액까지만 적용합니다." + regLine };
    }
    if (key === "loanBld") return { title: "건축대출", html: "대출금액 = " + esc(loanBldBaseText(r)) + " → <b>" + fmtMan(r.bldLoanMan) + "원</b><br>신축비 × 대출비율(기본 " + loanDefaults().DEFAULT_LTV_PCT + "%)로 자동 계산하고,<br>건설기간 이자는 기성고 평균 50%를 적용합니다. 금리는 금감원 주담대 평균 + " + spreadPpText(loanDefaults().CONST_SPREAD_PP) + "%p(실무 가산) 기본값입니다." };
    if (key === "loanMonths") {
      /* ══ [2026.12.31.13] .59 1번 — 공사기간 ? 단계별 기준표: 입력은 1개, 내부에서 인허가 / 철거·시공 / 사용승인으로 나눠 이자 계산 ══ */
      var _mp = loanDefaults().policyFor((ins && ins._target) || S.target || "buyer", D.baseRate);
      var _st = r.stages || loanDefaults().constructionStages(r.months);
      var _lr = ins && ins.landLoanRate != null ? ins.landLoanRate : _mp.rebuild.landLoanRate;
      var _br = ins && ins.bldLoanRate != null ? ins.bldLoanRate : _mp.rebuild.bldLoanRate;
      return { title: "공사기간 · 단계별 이자 기준", html:
        "입력은 <b>공사기간 1개(" + _st.total + "개월)</b>이고, 내부에서 3단계로 나눠 이자를 계산합니다." +
        constructionStageTableHtml(_st) +
        "· <b>토지대출</b> — 전체 기간 <b>" + _st.total + "개월</b>(인허가+철거·시공+사용승인) × 100% = " + fmtMan(r.landLoanEffMan) + "원 × 연 " + _lr + "% × " + _st.total + "/12 = <b>" + fmtMan(r.landInterestMan) + "원</b>" +
        "<br>· <b>건축대출</b> — 인허가 제외 실제 시공기간 <b>" + _st.build + "개월</b>만 × 기성고 평균 50% = " + fmtMan(r.bldLoanMan) + "원 × 연 " + _br + "% × " + _st.build + "/12 × 0.5 = <b>" + fmtMan(r.bldInterestMan) + "원</b>" +
        "<br>합계 <b>" + fmtMan(r.interestMan) + "원</b> — 기간이 바뀌면 이자·총사업비·자기자본이 바로 다시 계산됩니다." };
    }
    if (key === "land") return { title: "토지가", html: (r.includeLand ? ("토지 추정시세 " + fmtMan(r.landEstMan) + "원이 반영됐습니다.") : "토지가 — 제외(기존 소유): 토지 매입비를 계산에서 뺍니다.") + "<br>매수인은 토지가(매입가)가 총사업비에 포함되고,<br>주인은 토지 매입비를 제외합니다." };
    if (key === "demolition") return { title: "철거비", html: esc(r.basisDemolition) };
    if (key === "construction") return { title: "신축비", html: esc(r.basisConstruction) };
    if (key === "design") return { title: "설계·인허가 · 예비비", html: "신축비 " + fmtMan(r.constructionMan) + "원 × 설계·인허가 " + clamp(num(ins.designPct, 5.5), 0, 30) + "%(기본 5.5%) + 예비비 " + clamp(num(ins.contingencyPct, 3.0), 0, 30) + "%(기본 3.0%)로 자동 계산합니다." };
    if (key === "interest") { var _iPol = loanDefaults().policyFor(ins._target || "buyer", D.baseRate); var _ist = r.stages || loanDefaults().constructionStages(r.months); return { title: "건설기간 이자", html: "토지 " + fmtMan(r.landLoanEffMan) + "원 × 연 " + (ins.landLoanRate != null ? ins.landLoanRate : _iPol.rebuild.landLoanRate) + "% × " + _ist.total + "개월 ÷ 12 = <b>" + fmtMan(r.landInterestMan) + "원</b><br>+ 건축 " + fmtMan(r.bldLoanMan) + "원 × 연 " + (ins.bldLoanRate != null ? ins.bldLoanRate : _iPol.rebuild.bldLoanRate) + "% × 시공 " + _ist.build + "개월 ÷ 12 × 기성고 50% = <b>" + fmtMan(r.bldInterestMan) + "원</b><br>합계 <b>" + fmtMan(r.interestMan) + "원</b> — 단계별 기준은 공사기간 ? 참조" }; }
    /* [2026.12.30.10] .45 — 11번: 🅿 주차 요약 배지 옆 ? 툴팁 — 자동 선정 이유·법령 기준·옥외/필로티/기계식/지하 가능 여부
       [2026.12.31.6] .52 12번 — 주차 도움말을 딱 5줄(기준 / 계산 / 배치 / 가능 / 비용) + 맨 아래 작고 흐린 1줄 규정 메모로 개편 */
    if (key === "parkingBadge") {
      /* ══ [2026.12.31.12] .58 3번 — 왼쪽 [층별 정보] 🅿 주차 ? 도움말: 정확히 5줄 + ※ 1줄 (단일 출처 parkingModel) ══ */
      var fineNote = '<span class="deck-tip-fine">※ 필로티 주차장은 바닥면적·용적률 제외(건축법 시행령 §119). 경사 단차만 현장 확인.</span>';
      if (S.purpose === "remodel" && rmR) {
        var fpB = DeckCalc.remodelFloorProgram(D, rmIns, rmR);
        var pkB = fpB.parking || {};
        var exB = Number(fpB.existingParkCnt) || 0, needB = Number(fpB.addParkNeed) || 0, freeB = Number(fpB.siteFreeStalls) || 0, shortB = Number(fpB.siteFreeShort) || 0;
        var linesRm = [];
        var peB = fpB.parkExtra || {};
        linesRm.push("기준: 증축 후 법정 " + (pkB.count || 0) + "대 (" + parkingOrdTitle(pkB) + " · " + String(pkB.label || "용도 기준").replace(/\s*—\s*/g, " · ") + ")");
        linesRm.push("계산: " + parkingCalcLine(pkB));
        linesRm.push("증축 추가 주차: " + needB + "대 — " + String(peB.basis || ""));
        linesRm.push("기존 건물법정 참고: 증축 전 " + (peB.beforeCount != null ? peB.beforeCount : "-") + "대 → 증축 후 " + (peB.afterCount != null ? peB.afterCount : (pkB.count || 0)) + "대 (층별 세부 용도·같은 용도 면적 합계 기준)");
        linesRm.push("기존 주차: 대장 " + exB + "대" + (exB === 0 ? " (노후 건물" + (rmR.legal && rmR.legal.ageYears ? " · 경과 " + rmR.legal.ageYears + "년" : "") + ")" : ""));
        linesRm.push("여유 공간: 현장 " + freeB + "대 가능" + (needB === 0 ? " (증축 0개층 — 추가 의무 없음)" : (shortB > 0 ? " → " + shortB + "대 부족 (기계식·지하주차장·임대차 주차 검토)" : " → 추가 주차 충족")));
        return { title: "🅿 법정 주차 · 리모델링", html: linesRm.map(function (x) { return esc(x); }).join("<br>") + "<br>" + fineNote };
      }
      if (!r || !r.parking) return { title: "", html: "" };
      var pm = parkingModel(r);
      return { title: "🅿 법정 주차 " + pm.count + "대 · " + (r.parking.modeLabel || ""), html: pm.lines.map(function (x) { return esc(x); }).join("<br>") + "<br>" + fineNote };
    }
    if (key === "parking") {
      /* ══ [2026.12.31.12] .58 3번 → [2027.01.01.8] .74 16번 보강 — 사업비 표의 `주차` ? 로 주차 공사비·설비비 안내를 옮겨 온다 ══ */
      var pm2 = parkingModel(r);
      return { title: "주차", html: "<b>" + esc(pm2.summary) + "</b><br>비용: " + esc(pm2.costLine) + "<br>주차 기준·계산·배치·가능 여부는 층별 정보 · 3D 단면도의 🅿 주차 ? 참조" };
    }
    if (key === "loan") return { title: "대출 합계 · 자기자본", html: "토지대출 " + fmtMan(r.landLoanEffMan) + "원(비율 " + r.landLoanLtv + "%) + 건축대출 " + fmtMan(r.bldLoanMan) + "원(비율 " + r.bldLoanRatio + "%) = <b>" + fmtMan(r.loanTotalMan) + "원</b><br>자기자본 = 총사업비 " + fmtMan(r.totalProjectCostMan) + "원 − 대출 " + fmtMan(r.loanTotalMan) + "원 = <b>" + fmtMan(r.equityMan) + "원</b>" };
    if (key === "sale") {
      /* [2026.12.31.6] .52 15번 — 적용 방식 · 환원율/평당가 · 표본 건수를 1줄씩 투명 표시 */
      var sLines = (r.saleTooltipLines && r.saleTooltipLines.length) ? r.saleTooltipLines.map(function (t) { return "· " + esc(t); }).join("<br>") : esc(r.basisSale);
      /* [2027.01.01.8] .74 17번 — 다세대 분양형: `전체 전용 X평 중 Y평(N세대) 기준` + 주차 한도로 인한 잔여 면적(미분양/설계 축소 여지) 안내 */
      var _hhTip = (r && r.households) || null;
      var _saleExtra = "";
      /* [2027.01.01.9] .75 2번 — 다세대·다가구 모두: 전체 전용 대비 배정 전용 + 잔여 면적 안내(자동 맞춤/직접 선택 공통 헬퍼) */
      if (_hhTip && _hhTip.active && Number(_hhTip.exclM2) > 0) {
        try {
          var _fpT = DeckCalc.floorProgram(D, base, ins, r);
          var _hsT = houseAreaSummary(r, _fpT);
          if (_hsT && _hsT.totalExclM2 > 0) {
            _saleExtra = "<br>· 면적 기준: 전체 전용 " + comma(_hsT.totalPyeong) + "평 중 " + comma(_hsT.usedPyeong) + "평(" + _hhTip.total + "세대 × 세대당 " + esc(houseUnitAreaText(_hhTip)) + (" · " + (_hhTip.autoFit ? "자동 맞춤 평형" : _hhTip.typeName)) + ") 기준" + (_hhTip.isDadase && Number(_hhTip.perHouseholdSaleMan) > 0 ? (" — " + _hhTip.total + "세대 × 세대당 " + fmtMan(_hhTip.perHouseholdSaleMan) + "원") : "");
            var _noteT = houseResidualNote(r, _fpT);
            if (_noteT) _saleExtra += "<br>· " + esc(_noteT);
          }
        } catch (eST) {}
      }
      return { title: "예상 매각가 · " + esc(r.saleMethodLabel || ""), html: sLines + _saleExtra };
    }
    if (key === "rent") {
      var _hhRentNote = "";
      try {
        var _hhr = (r && r.households) || null;
        if (_hhr && _hhr.active && _hhr.total > 0) {
          var _fpR = DeckCalc.floorProgram(D, base, ins, r);
          _hhRentNote = "<br>· 세대 기준: " + esc(houseAreaLine(r, _fpR)) + (_hhr.perHouseholdRentMan > 0 ? (" — 세대당 보증금 " + fmtMan(_hhr.perHouseholdDepositMan || 0) + "원 / 월세 " + fmtMan(_hhr.perHouseholdRentMan) + "원 × " + _hhr.total + "세대") : "");
          var _rnR = houseResidualNote(r, _fpR);
          if (_rnR) _hhRentNote += "<br>· " + esc(_rnR);
        }
      } catch (eHR) {}
      return { title: "완공 후 보증금·월세", html: "예상 보증금 " + (r.depositMan > 0 ? fmtMan(r.depositMan) + "원" : "-") + " — " + esc(rentBasisText(D, base, r.gfaPyeong, "deposit")) + "<br>예상 월세 " + (r.monthlyRentMan > 0 ? fmtMan(r.monthlyRentMan) + "원" : "-") + " — " + esc(basisRentFor(D, base, r)) + _hhRentNote };
    }
    /* ══ [2027.01.01.4] .70 — 주인 수익·수익률 단일 헬퍼(rebuildRealMetrics) 산정 근거 툴팁 ══ */
    if (key === "realprofit" || key === "ownerMargin" || key === "ownerRoe" || key === "cashback" || key === "rentYield") {
      var _tPL = rebuildProfitLabels(r || {}, rebuildSaleLabelMode(r));
      var _tm = _tPL.metrics || {};
      var _what = _tPL.isSale ? "분양가" : "매각가";
      if (key === "realprofit") return { title: "실제 순이익 (땅값 차감)", html: "<b>실제 순이익 = " + _what + " " + fmtMan(r.saleValueMan) + "원 − (땅값 " + fmtMan(_tPL.landValMan) + "원 + 총사업비 " + fmtMan(r.totalProjectCostMan) + "원) = " + _tPL.realTxt + "</b><br>땅값 = 지금 매도 정산했을 때의 추정시세(비비맵 추정시세 " + fmtMan(r.sellNowMan) + "원)입니다. 매도 정산보다 얼마가 남는지를 보여 줍니다." };
      if (key === "ownerMargin") return { title: "매각/분양 마진 (땅값 반영)", html: "실제 순이익 " + _tPL.realTxt + " ÷ (땅값 " + fmtMan(_tPL.landValMan) + "원 + 총사업비 " + fmtMan(r.totalProjectCostMan) + "원 = " + fmtMan((Number(_tPL.landValMan) || 0) + (Number(r.totalProjectCostMan) || 0)) + "원) × 100 = <b>" + (_tPL.marginPct != null ? _tPL.marginPct + "%" : "-") + "</b><br>총사업비만 분모로 쓰던 옛 '분양 마진'은 땅값을 0원으로 친 값이라 없앴습니다." };
      if (key === "ownerRoe") return { title: "ROE (내 현금 수익률)", html: "실제 순이익 " + _tPL.realTxt + " ÷ (땅값 " + fmtMan(_tPL.landValMan) + "원 + 자기자본 " + fmtMan(r.equityMan) + "원 = " + fmtMan((Number(_tPL.landValMan) || 0) + (Number(r.equityMan) || 0)) + "원) × 100 = <b>" + (_tPL.roePct != null ? _tPL.roePct + "%" : "-") + "</b><br>내 땅과 내 현금을 합친 자기자본 대비 수익률입니다." };
      if (key === "cashback") return { title: "회수 현금 (땅값 차감 전)", html: _what + " " + fmtMan(r.saleValueMan) + "원 − 총사업비 " + fmtMan(r.totalProjectCostMan) + "원(토지 제외) = <b>" + _tPL.profitTxt + "</b><br>신축에 들어간 현금을 되찾는 금액입니다. 여기엔 땅값이 아직 반영되지 않았으니 실제 손익은 위 '실제 순이익'으로 봅니다." };
      return { title: "보유 시 순수익률(세전)", html: "(연 임대료 " + fmtMan(_tm.annualRentMan) + "원 − 준공 후 연 대출이자 " + fmtMan(_tm.annualInterestMan) + "원 = 연 순임대수익 " + fmtMan(_tm.annualNetRentMan) + "원) ÷ " + fmtMan(_tm.rentYieldDenomMan) + "원 × 100 = <b>" + (_tPL.rentYieldPct != null ? _tPL.rentYieldPct + "%" : "-") + "</b><br>" + esc(_tm.rentYieldBasis || "") + "<br><b>세금·공실·관리비 전 기준</b>입니다. 분모가 0 이하면 산출하지 않습니다(-)." };
    }
    if (key === "cost") {
      /* [2027.01.01.3] .69 — 주인(!includeLand)은 3) 수익 항목명이 회수 현금·실제 순이익(단일 헬퍼) */
      var _costPL = rebuildProfitLabels(r || { includeLand: true }, rebuildSaleKpiMode(r));
      var _costSale = _costPL.isSale ? "분양" : "매각";
      var _costRowTxt = _costPL.owner
        ? ("· 3) 수익 — " + _costSale + " 시(예상 " + _costPL.saleLbl + "·" + _costPL.profitName + "·실제 순이익) / 임대 시(연 임대료·수익률·회수기간)")
        : "· 3) 수익 — 매각 시(예상 매각가·개발이익) / 임대 시(연 임대료·수익률·회수기간)";
      return { title: "사업비 · 자금 구조 · 수익", html: "각 항목의 산정 근거는 항목 옆 ? 버튼으로 확인할 수 있습니다.<br>· 1) 사업비 — 토지가 ~ 주차 → 총 사업비<br>· 2) 자금 구조 — 대출 합계 · 자기자본<br>" + _costRowTxt };
    }
    if (key === "inputs") return { title: "입력값", html: "공공 자료·시세로 자동 채운 초기값입니다. 값을 바꾸면 즉시 다시 계산됩니다." };
    /* [2026.12.30.9] .44 — 4번: 합계 아래 .deck-note 줄글을 합계 옆 ? 툴팁으로 이동 */
    if (key === "floorSummary") {
      /* [2026.12.31.5] .51 — 7번: 합계 ? 툴팁을 핵심 6~7줄로 압축 + 현재 실제 층별 용도와 동적 일치(고정 문구 제거) */
      var linesF = [];
      var snapF = null;
      try { snapF = rebuildSnapshot(); } catch (eFS) { snapF = null; }
      var fpF = (snapF && snapF.fp) ? snapF.fp : null;
      linesF.push("<b>단면도 사용</b> — 칸을 누르면 그 층이 3D 매스에서 강조되고 컷어웨이 평면도가 바뀝니다. [합계] 줄은 전체 건물 보기.");
      if (fpF) {
        var isRmF = !!snapF.remodel;
        if (isRmF && fpF.useBasis) linesF.push("<b>층별 용도·면적 자동 세팅</b> — " + esc(fpF.useBasis));
        var useKeyF = String(fpF.useKey || "");
        var isCollF = !!(snapF.D && snapF.D.collective);
        var hideSaleF = isRmF ? true : ((useKeyF === "dahouse") || (useKeyF === "shophouse" && !isCollF));
        var hideRentF = isRmF ? false : (useKeyF === "dadase");
        var hasShopF = false;
        (fpF.rows || []).forEach(function (r0) { if (r0.use === "상가") hasShopF = true; });
        /* 현재 층별 용도(동적) — 실제 fp.rows 에서 만든다 */
        var sortedRowsF = (fpF.rows || []).slice().sort(function (x, y) {
          var ix = x.isBasementShop ? -2 : (x.isUnderground ? -1 : x.index);
          var iy = y.isBasementShop ? -2 : (y.isUnderground ? -1 : y.index);
          return ix - iy;
        });
        var grpF = [];
        sortedRowsF.forEach(function (rw) {
          if (!rw || rw.use === "주차장") return;
          var uN = rw.use === "필로티" ? "필로티(주차)" : rw.use;
          var isB1 = !!(rw.isBasementShop || rw.basement);
          var lbl = isB1 ? "지하1층" : (rw.label || "");
          var last = grpF[grpF.length - 1];
          if (last && last.use === uN && !last.isB1 && !isB1) last.labels.push(lbl);
          else grpF.push({ use: uN, labels: [lbl], isB1: isB1 });
        });
        var compTxtF = grpF.map(function (g) {
          if (g.isB1) return "지하1층 " + g.use;
          if (g.labels.length === 1) return g.labels[0] + " " + g.use;
          return g.labels[0] + "~" + g.labels[g.labels.length - 1] + " " + g.use;
        }).join(" · ");
        if (compTxtF) linesF.push("<b>현재 층별 용도</b> — " + esc(compTxtF) + (isRmF || fpF.isShophouse ? " (층 용도 드롭다운으로 변경 가능)" : ""));
        var colNoteF = isRmF ? "" : (hideSaleF ? (useKeyF === "dahouse" ? " (분양가 열 제외 · 임대·보증금만)" : " (통건물 · 임대만)") : (hideRentF ? " (보증금/월세 열 제외 · 분양가만)" : ""));
        /* [2026.12.31.13] .59 9번 — `월세(후)` 어색한 표기 제거: 신축·리모델링 공통 `보증금·월세 층별 배분` */
        linesF.push("<b>보증금·월세 층별 배분</b> — " + esc(fpF.rentBasis || "") + (isRmF ? "" : esc(colNoteF)));
        if (hasShopF && !isRmF) linesF.push("<b>상가 층 세부 시설</b> — 바꾸면 법정 주차대수가 자동 재계산 (" + esc(parkingOrdinanceBasis(parkingOrdinanceFor(snapF.D || D || {}))) + ")");
        if (isRmF && fpF.parking) linesF.push("<b>법정 주차 " + fpF.parking.count + "대</b> — " + esc(fpF.parking.basis || ""));
        var rrF = snapF.r || {};
        linesF.push("<b>면적·비율</b> — 층당 바닥 = min(대지 × 용적률 " + (rrF.legalFarPct != null ? rrF.legalFarPct : "-") + "%, 층수 × 대지 × 건폐율 " + (rrF.legalBcrPct != null ? rrF.legalBcrPct : "-") + "%) ÷ 층수 · 일조 후퇴(제61조) 반영 → 적용 건폐율 " + rrF.bcrPct + "% · 용적률 " + rrF.farPct + "%");
        if (fpF.basementShop) linesF.push("<b>지하1층 상가·근생</b> — 용적률·층수 제외(지상 연면적 미포함) · 「건축법」 제53조 제2항에 따라 지하 주거는 미추천");
        if (Number(rrF.mechExclM2) > 0) linesF.push("<b>기계식 입출고구 " + areaLabel("바닥", rrF.mechExclM2) + "</b> — 1층 상가 바닥·전용면적과 보증금·월세에서 차감");
      }
      return { title: "합계 · 층별 단면도 안내", html: linesF.join("<br>") };
    }
    /* [2026.12.31.3] .49 — 1번: 사업성 분석(deck_ui.js) 출처·※·설명 줄을 ? 풍선도움말로 옮긴 내용 */
    if (key === "compareNote") return { title: "한눈에 비교 안내", html: "※ 위 3가지는 이 필지의 추정시세·공시지가·용적률·주변 시세로 자동 계산한 초기값 비교입니다.<br>각 칸의 ‘이 안 자세히 보기 →’에서 금액을 직접 바꿔 다시 계산할 수 있습니다." };
    if (key === "basisFoot") return { title: "자동 산정 근거 안내", html: "※ 법령·조례·시세는 바뀔 수 있으므로 계약 전 원본 자료를 확인하세요." };
    if (key === "rateSource") return { title: "금감원 주담대 금리 출처", html: "출처: 금융감독원 금융상품통합비교공시(금융상품한눈에)<br>상품을 누르면 해당 금리에 바로 적용되고 창이 닫힙니다." };
    if (key === "floor3dNote") return { title: "3D 배치도 안내", html: "※ 건축사 정식 설계 전 참고용 개략 3D 배치도<br>· 코어·칸막이·주차칸은 건물 긴 변 각도에 맞춰 정렬됩니다" };
    /* [2027.01.01.6] .72 13번 — 1단계 목적 안내 툴팁(문구·요소) 삭제 */
    if (key === "previewNote") return { title: "리포트 미리보기 · 인쇄 안내", html: "※ 미리보기는 화면용입니다.<br>인쇄/PDF 저장을 누르면 A4 가로(297×210mm, 여백 0)로 정확히 1장씩 출력되며, 인쇄가 끝나면 원래 화면으로 돌아옵니다." };
    return { title: "", html: "" };
  }
  function basisRentFor(D, base, r) {
    var t = rentBasisText(D, base, r.gfaPyeong, "rent");
    if (r && r.basementShop) t += " + 지하1층 상가·근생 " + fmtMan(r.basementRentMan) + "원(" + (r.basementRentBasis || "") + ")";
    return t;
  }
  function ensureTipEl() {
    if (TIP_STATE.el && document.body && document.body.contains(TIP_STATE.el)) return TIP_STATE.el;
    var el = document.getElementById("deckTipBox");
    if (!el) {
      el = document.createElement("div");
      el.id = "deckTipBox"; el.className = "deck-tip-box"; el.setAttribute("role", "tooltip");
      el.addEventListener("mouseenter", function () { if (TIP_STATE.hideTimer) { clearTimeout(TIP_STATE.hideTimer); TIP_STATE.hideTimer = 0; } });
      el.addEventListener("mouseleave", function () { if (!TIP_STATE.pinned) scheduleHideTip(200); });
      /* [2026.12.31.5] .51 — 6번: 모서리 드래그로 폭 조절 → 드래그 종료 시 그 항목(key) 폭 기억 */
      el.addEventListener("pointerdown", function (ev) { tipResizeStart(el, ev); });
      el.addEventListener("pointerup", function () { tipResizeEnd(el); });
      el.addEventListener("mouseup", function () { tipResizeEnd(el); });
      el.addEventListener("touchend", function () { tipResizeEnd(el); });
      /* [2026.12.30.7] .42 — 12번: 📌 핀 버튼 — 누르면 고정, 다시 누르면 닫힘 */
      el.addEventListener("click", function (ev) {
        var pb = ev.target && ev.target.closest ? ev.target.closest("[data-deck-tip-pin]") : null;
        if (!pb) return;
        try { ev.stopPropagation(); } catch (e0) {}
        if (TIP_STATE.pinned) { hideTipNow(); return; }
        TIP_STATE.pinned = true;
        el.classList.add("pinned");
        pb.setAttribute("aria-pressed", "true");
        if (TIP_STATE.hideTimer) { clearTimeout(TIP_STATE.hideTimer); TIP_STATE.hideTimer = 0; }
      });
      document.body.appendChild(el);
    }
    TIP_STATE.el = el;
    return el;
  }
  /* [2026.12.31.5] .51 — 6번: 창 폭이 바뀌면(폰↔PC) 열린 도움말 폭을 다시 적용 */
  try {
    global.addEventListener("resize", function () { if (TIP_STATE.el && TIP_STATE.el.classList.contains("open")) { applyTipWidth(TIP_STATE.el, TIP_STATE.key); try { placeTip(TIP_STATE.target); } catch (eR) {} } });
  } catch (eRW) {}
  function placeTip(btn) {
    var el = ensureTipEl();
    el.style.left = "0px"; el.style.top = "0px";
    var rect = btn.getBoundingClientRect();
    var vw = global.innerWidth || document.documentElement.clientWidth || 360;
    var vh = global.innerHeight || document.documentElement.clientHeight || 640;
    var tw = el.offsetWidth, th = el.offsetHeight, m = 8;
    var left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(m, Math.min(left, vw - tw - m));
    var top = rect.bottom + 8;
    if (top + th > vh - m) {
      var above = rect.top - th - 8;
      top = (above >= m) ? above : Math.max(m, vh - th - m);
    }
    el.style.left = Math.round(left) + "px";
    el.style.top = Math.round(top) + "px";
  }
  /* [2026.12.30.10] .45 — 2번: 핀 고정 툴팁이 스크롤·리사이즈를 따라 ? 버튼을 추적(뷰포트 밖이면 닫힘) */
  function followTipTarget() {
    if (!TIP_STATE.target || !TIP_STATE.el || !TIP_STATE.el.classList.contains("open")) return;
    if (!document.body.contains(TIP_STATE.target)) { hideTipNow(); return; }
    var rect = TIP_STATE.target.getBoundingClientRect();
    var vw = global.innerWidth || document.documentElement.clientWidth || 360;
    var vh = global.innerHeight || document.documentElement.clientHeight || 640;
    if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) { hideTipNow(); return; }
    placeTip(TIP_STATE.target);
  }
  function showTip(btn, pinned) {
    if (!btn) return;
    var c = tipContentFor(btn.getAttribute("data-deck-tip") || "");
    if (!c || (!c.title && !c.html)) return;
    var el = ensureTipEl();
    /* [2026.12.30.7] .42 — 12번: 툴팁 오른쪽 위 📌 고정 핀 버튼 */
    el.innerHTML = '<button type="button" class="deck-tip-pin" data-deck-tip-pin="1" aria-pressed="' + (pinned ? "true" : "false") + '" aria-label="도움말 고정" title="고정(핀)">📌</button>' +
      (c.title ? '<div class="deck-tip-title">' + esc(c.title) + '</div>' : '') + '<div class="deck-tip-body">' + c.html + '</div>';
    el.classList.add("open");
    el.classList.toggle("pinned", !!pinned);
    TIP_STATE.target = btn; TIP_STATE.pinned = !!pinned;
    TIP_STATE.key = btn.getAttribute("data-deck-tip") || "";
    applyTipWidth(el, TIP_STATE.key);
    if (TIP_STATE.hideTimer) { clearTimeout(TIP_STATE.hideTimer); TIP_STATE.hideTimer = 0; }
    try { btn.setAttribute("aria-expanded", "true"); } catch (e) {}
    placeTip(btn);
  }
  function scheduleHideTip(delay) {
    if (TIP_STATE.hideTimer) clearTimeout(TIP_STATE.hideTimer);
    TIP_STATE.hideTimer = setTimeout(function () {
      TIP_STATE.hideTimer = 0;
      if (!TIP_STATE.pinned) hideTipNow();
    }, delay == null ? 200 : delay);
  }
  function hideTipNow() {
    if (TIP_STATE.hideTimer) { clearTimeout(TIP_STATE.hideTimer); TIP_STATE.hideTimer = 0; }
    if (TIP_STATE.target) { try { TIP_STATE.target.setAttribute("aria-expanded", "false"); } catch (e) {} }
    if (TIP_STATE.el) { TIP_STATE.el.classList.remove("open"); TIP_STATE.el.classList.remove("pinned"); }
    TIP_STATE.target = null; TIP_STATE.pinned = false;
  }

  /* [2026.12.30.9] .44 — 2번: 2단계 상단에 조례(법정) → 현재 적용 → 달성 비율(%)을 함께 표시
     예: 건폐율 법정 60% → 적용 40.0% (66.7%) · 용적률 법정 200% → 적용 200.0% (100.0%) */
  function zoneRatioPair(app, legal) {
    var a = Number(app) || 0, l = Number(legal) || 0;
    var ratio = l > 0 ? round1(a / l * 100) : null;
    return { appTxt: a.toFixed(1) + "%", ratioTxt: ratio != null ? "(" + ratio.toFixed(1) + "%)" : "" };
  }
  function zoneSummaryHtml(D, baseCase) {
    D = D || {}; baseCase = baseCase || {};
    var zone = String(D.zone || "미확인");
    var legalBcr = Number(D.bcrPct) || 0, legalFar = Number(D.farPct) || 0;
    var appBcr = Number(baseCase.bcrPct) || 0, appFar = Number(baseCase.farPct) || 0;
    var overB = legalBcr > 0 && appBcr > legalBcr + 0.05;
    var overF = legalFar > 0 && appFar > legalFar + 0.05;
    var wB = zoneRatioPair(appBcr, legalBcr), wF = zoneRatioPair(appFar, legalFar);
    /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22)을 상단 법정 기준 바에 표시 */
    var zFl = zoneFloorInfo(zone, baseCase.useKey || "");
    var flNow = Number(baseCase.floors) || 0;
    var overZ = !!(zFl && zFl.hasLimit && flNow > zFl.maxFloors);
    var zFlHtml = zFl
      ? '<div class="deck-zone-item applied deck-zone-floor" id="deckZoneFloorItem" title="' + esc(zFl.line) + '"><span class="lbl">층수</span><b id="deckZoneFloorLimit"' + (overZ ? ' class="over"' : '') + '>' + esc(zFl.hasLimit ? ("법정 층수 상한: " + zFl.maxFloors + "층 이하") : "법정 층수 상한 없음") + '</b><span class="deck-zone-ratio" id="deckZoneFloorBasis">' + esc(zFl.basis) + '</span></div>'
      : '';
    /* [2026.12.31.2] .48 — 3번①: 상단 요약 바에 연면적(㎡·평) 추가 */
    var gfaVal = Number(baseCase.gfaM2) || 0, flVal = Number(baseCase.floors) || 0;
    var warn = "";
    if (overB || overF) {
      var bitsW = [];
      if (overB) bitsW.push("건폐율 " + appBcr + "% > 법정 " + legalBcr + "%");
      if (overF) bitsW.push("용적률 " + appFar + "% > 법정 " + legalFar + "%");
      warn = '<div class="deck-zone-warn" id="deckZoneWarn" role="alert">⚠ 법정 상한 초과 — ' + esc(bitsW.join(" · ")) + '</div>';
    }
    if (overZ) warn += '<div class="deck-zone-warn" id="deckZoneFloorWarn" role="alert">⚠ 용도지역 법정 층수 상한 초과 — ' + esc(flNow + "층 > " + zFl.maxFloors + "층 이하") + '</div>';
    return '<div class="deck-zone-summary' + ((overB || overF || overZ) ? " is-over" : "") + '" id="deckZoneSummary">' +
      '<div class="deck-zone-item"><span class="lbl">용도지역</span><b id="deckZoneName">' + esc(zone) + '</b></div>' +
      zFlHtml +
      '<div class="deck-zone-item applied deck-zone-rate" id="deckZoneBcrItem"><span class="lbl">건폐율</span>' +
        '<span class="deck-zone-flow"><span class="lbl">조례(법정)</span><b id="deckZoneLegalBcr">' + (legalBcr > 0 ? legalBcr + "%" : "미확인") + '</b></span>' +
        '<span class="deck-zone-arrow" aria-hidden="true">→</span>' +
        '<span class="deck-zone-flow"><span class="lbl">적용</span><b id="deckZoneApplyBcr"' + (overB ? ' class="over"' : '') + '>' + wB.appTxt + '</b><span class="deck-zone-ratio" id="deckZoneApplyBcrRatio">' + wB.ratioTxt + '</span></span>' +
      '</div>' +
      '<div class="deck-zone-item applied deck-zone-rate" id="deckZoneFarItem"><span class="lbl">용적률</span>' +
        '<span class="deck-zone-flow"><span class="lbl">조례(법정)</span><b id="deckZoneLegalFar">' + (legalFar > 0 ? legalFar + "%" : "미확인") + '</b></span>' +
        '<span class="deck-zone-arrow" aria-hidden="true">→</span>' +
        '<span class="deck-zone-flow"><span class="lbl">적용</span><b id="deckZoneApplyFar"' + (overF ? ' class="over"' : '') + '>' + wF.appTxt + '</b><span class="deck-zone-ratio" id="deckZoneApplyFarRatio">' + wF.ratioTxt + '</span></span>' +
      '</div>' +
      '<div class="deck-zone-item applied deck-zone-gfa" id="deckZoneGfaItem"><span class="lbl">연면적</span><b id="deckZoneGfa">' + (gfaVal > 0 ? areaPairDot(gfaVal) : '미확인') + '</b>' +
        '<span class="deck-zone-ratio" id="deckZoneFloors">' + (flVal > 0 ? flVal + '층' : '') + '</span></div>' +
      '<div class="deck-zone-item deck-zone-base"><span class="lbl">적용 기준</span><b>' + esc(baseCase.name || "대안") + '</b>' + tipBtnHtml("zone", "용도지역·건폐율·용적률 설명") + '</div>' + warn + '</div>';
  }
  function renderStep2() {
    var purpose = S.purpose;
    var D = S.D;
    var planLoading = !!(D && !D.hasPlan && pnuOf() && !D.planError && (typeof H.isLandPlanLoading === "function" ? H.isLandPlanLoading(pnuOf()) : true));
    if (!D) {
      return '<div class="deck-step" data-deck-step="2">' + stepbarHtml(2) + step2CommonHtml() +
        '<div class="deck-loading">토지이용계획(건폐율·용적률·신축비·임대시세)을 불러와 목적별 초기값을 채우는 중…</div></div>';
    }
    if (planLoading) {
      /* [2026.12.29.5] LAND_PLAN 도착 전에도 앞 화면의 추정시세·대지면적·건물·실거래는 먼저 보여 주고,
         가짜 3층(용도지역 미확인 폴백)이 뜨지 않게 토지이용계획 로딩 배지를 표시한다 */
      var bits = [];
      if (D.estTotalMan > 0) bits.push("추정시세 " + fmtMan(D.estTotalMan) + "원");
      if (D.landAreaM2 > 0) bits.push(areaLabel("대지", D.landAreaM2));
      if (D.bld && D.bld.exists) bits.push("건축물 " + (D.bld.mainPurps || "건축물") + " · " + D.bld.grndFlr + "층");
      if (D.tradeCount > 0) bits.push("실거래 " + D.tradeCount + "건");
      return '<div class="deck-step" data-deck-step="2">' + stepbarHtml(2) + step2CommonHtml() +
        '<div class="deck-panel" id="deckPlanLoadingCard"><h4>⏳ 토지이용계획 불러오는 중… <span class="deck-badge blue" id="deckPlanLoadingBadge">용도지역 · 건폐율 · 용적률 확인 중</span></h4>' +
        '<div class="deck-note deck-plan-loading-note">' + (bits.length ? esc(bits.join(" · ")) : "필지 정보를 불러오는 중입니다") + '</div>' +
        '<div class="deck-note">토지이용계획(용도지역·조례 상한)이 도착하면<br>추천 층수·건폐율·용적률·사업비를 실제 값으로 다시 계산합니다.</div></div></div>';
    }
    var defs = FIELD_DEFS[purpose] || [];
    var P = PURPOSE_MAP[purpose] || { icon: "📊", nm: purpose };
    inp(purpose);
    var pNm = purposeLabel(purpose, D);
    var pSub = purposeSub(purpose, D);
    var head = stepbarHtml(2) + step2CommonHtml() +
      '<div class="deck-p2-head"><div class="deck-p2-title"><span class="ico">' + P.icon + '</span><div><h3>' + esc(pNm) + '</h3><div class="sub">' + esc(pSub) + '</div></div></div>' +
      '<div class="deck-p2-badges"><span class="deck-badge blue">👥 ' + esc(targetName(S.target)) + '</span>' +
      '<span class="deck-badge green">✓ 실데이터 자동 채움</span>' +
      /* [2026.12.31.12] .58 4번 — 상단 자동 저장 상태 배지 + ↺ 기본값으로 초기화 버튼 1개 */
      '<span class="deck-draft-bar" id="deckDraftBar"><span class="deck-draft-status" id="deckDraftStatus" hidden>저장됨</span>' +
      '<button type="button" class="deck-draft-reset" id="deckDraftReset" data-deck-draft-reset="1">↺ 기본값으로</button></span></div></div>';
    var planFallbackNote = (!D.hasPlan && D.planError)
      ? '<div class="deck-note warn" id="deckPlanFallbackNote">※ 토지이용계획 상세를 불러오지 못했어요: ' + esc(D.planError) + ' — 용도지역 ' + esc(D.zone || "미확인") + ' 기본 상한(건폐율 ' + (D.bcrPct || 50) + '% · 용적률 ' + (D.farPct || 200) + '%)으로 계산합니다.<br>입력값을 직접 수정해 계속 진행할 수 있습니다.</div>'
      : ((!D.hasPlan && !pnuOf()) ? '<div class="deck-note warn" id="deckPlanFallbackNote">※ 필지번호(PNU)가 없어 토지이용계획 없이 용도지역 기본 상한으로 계산합니다.</div>' : '');
    var html = '<div class="deck-step" data-deck-step="2">' + head + planFallbackNote;
    if (purpose === "rebuild") {
      var cases = S.cases || DeckCalc.recommendCases(D, { target: S.target });
      S.cases = cases;
      ensureFloorUses(D, cases, S.inputs.rebuild);
      var curKey = S.inputs.rebuild.caseKey;
      var baseCase = cases.filter(function (c) { return c.key === curKey; })[0] || cases[0];
      /* [2026.12.30.9] .44 — 2번: 상단 요약 바의 적용 건폐율·용적률은 지금 계산값(calcRebuild)과 같은 값으로 그린다 */
      var rZoneNow = DeckCalc.calcRebuild(S.inputs.rebuild, D, cases);
      html += zoneSummaryHtml(D, { name: baseCase.name, bcrPct: rZoneNow.bcrPct, farPct: rZoneNow.farPct, gfaM2: rZoneNow.gfaM2, floors: rZoneNow.floors });
      var indSelNow = industrialSelected();
      var tabs = '<div class="deck-case-tabs" id="deckCaseTabs" role="tablist" aria-label="신축 추천안">' + cases.map(function (c) {
        var pickedC = (S.selectedCases || []).indexOf(c.key) >= 0;
        /* [2027.01.01.17] .83 2번 — 공장/창고가 선택되면 상가·주거 대안 체크는 자동 해제·잠금 */
        var cInd = isIndustrialCase(c);
        var lockedC = !cInd && indSelNow;
        return '<div class="deck-case-cell' + (c.key === curKey ? " on" : "") + (pickedC ? " picked" : "") + (cInd ? " industrial" : "") + (lockedC ? " locked" : "") + '">' +
          '<button type="button" role="tab" aria-selected="' + (c.key === curKey ? "true" : "false") + '" class="deck-case-tab' + (c.key === curKey ? " on" : "") + '" data-deck-case="' + c.key + '">' +
          /* [2026.12.30.7] .42 — 1번: 원형 ✓ 체크박스를 1안·2안·3안 버튼 안쪽으로 삽입(체크 클릭=비교 포함 토글, 나머지 클릭=탭 전환) */
          '<span class="deck-case-chk' + (lockedC ? " locked" : "") + '" role="checkbox" tabindex="' + (lockedC ? "-1" : "0") + '" aria-checked="' + (pickedC ? "true" : "false") + '" aria-disabled="' + (lockedC ? "true" : "false") + '" data-deck-casesel="' + c.key + '" data-deck-caselock="' + (lockedC ? "1" : "0") + '" title="' + (lockedC ? "공장/창고 단독 분석 중 — 상가·주거 대안은 잠금" : "비교·리포트에 포함") + '" aria-label="비교 포함">✓</span>' +
          /* [2026.12.31.2] .48 — 3번②: 선택된 안의 탭 버튼은 고정 초기값(c.gfaM2) 대신 현재 계산값으로 표시 */
          /* [2027.01.01.6] .72 14번 — `1안 상가/상가주택` 한 줄 표기(추천안/대안 문구 제거) */
          '<span class="deck-case-tab-line"><span class="tg">' + esc(c.tag) + (cInd ? ' <span class="deck-case-ind" title="공장/창고 단독 모드 — 상가·주거 대안과 배타 선택">단독</span>' : '') + (c.conditional ? ' <span class="deck-case-cond" title="토지이음 행위제한 조건부 — [자세히 보기]에서 항목 확인">조건부</span>' : '') + '</span><b>' + esc(c.name) + '</b></span><span class="rs">' + (c.key === curKey ? (rZoneNow.floors + '층 · ' + areaLabel('연면적', rZoneNow.gfaM2)) : (c.floors + '층 · ' + areaLabel('연면적', c.gfaM2))) + '</span></button></div>';
      }).join("") + '</div>';
      if (indSelNow || isIndustrialCase(baseCase)) {
        tabs += '<div class="deck-note blue" id="deckIndustrialModeNote">🏭 <b>공장/창고 단독 분석 모드</b> — 상가·주거 대안은 비교·리포트에서 자동 해제·잠금되었습니다. 상가·주거 대안을 다시 선택하려면 그 대안 탭을 누르세요.</div>';
      }
      /* [2026.12.30.5] .40 — 조건부 세부 항목 수십 개를 한 줄로 이어 붙이지 않고 '⚠ 조건부 N개 · 자세히 보기' 토글만 */
      var ccG = caseCondGroups(cases);
      if (ccG.total > 0) {
        tabs += '<div class="deck-note warn deck-cond-note" id="deckCaseCondNote">' + condToggleHtml("caseCond", ccG.total, "deckCaseCondList") + '</div>' +
          '<div class="deck-cond-list" id="deckCaseCondList" hidden>' + condListInner(ccG.groups) + '</div>';
      }
      /* [2026.12.30.6] .41 — 기본 입력 패널·주차 배치 수동 선택 패널 제거: 모든 기본값 자동 산정,
         근거는 사업비·자금 구조의 [ⓘ 자동 산정 근거 보기]와 ? 툴팁으로 확인 */
      html += '<div class="deck-p2-grid rebuild"><div class="deck-col-left">' + tabs +
        '<div id="deck3dHost"></div>' +
        /* [2026.12.31.8] .54 1번 — 중간 회색 요약 줄(`추천안 — …`) 완전 삭제: 탭·요약 바·층별 정보와 중복이고 입력을 바꾸면 바뀌는 문장이라 없앤다 */
        '<div id="deckFloorHost"></div>' +
        '</div><div class="deck-col-right">' +
        '<div data-deck-out="rebuild">' + outHtml("rebuild") + '</div>' +
        '<div class="deck-panel" id="deckLoanPanel" style="margin-top:9px;"><h4>🏦 대출 · 금리 설정 ' + tipInlineHtml("loanPolicy", "대출·금리 자동 설정 기준 설명") + '</h4><div id="deckLoanPanelBody">' + loanPanelHtml(S.inputs.rebuild) + '</div></div>' +
        '</div></div>' +
        '<div data-deck-out="rebuildCases" style="margin-top:10px;">' + rebuildCasesTable() + '</div>';
    } else if (purpose === "remodel") {
      /* [2026.12.30.7] .42 — 13번: 신축과 동일 구조 — 상단 용도지역 · 3D · 층별 단면도(수직증축 층수 스텝퍼) · 투자비/자금/수익 · 대출 2줄 */
      var insRm = inp("remodel");
      var rRmNow = DeckCalc.calcRemodel(insRm, D);
      html += zoneSummaryHtml(D, remodelZoneCase(D, rRmNow));
      html += '<div class="deck-p2-grid rebuild"><div class="deck-col-left">' +
        '<div id="deck3dHost"></div>' +
        '<div class="deck-note" id="deck3dCaseNote">' + esc(rRmNow.legal.shortBasis) + '<br>· 기존 ' + rRmNow.existingFloors + '층 → 리모델링 후 ' + (rRmNow.existingFloors + rRmNow.addFloors) + '층(증축 ' + rRmNow.addFloors + '개층)' + ' ' + tipBtnHtml("rmLegal", "법적 증축 한도 설명") + '</div>' +
        '<div id="deckFloorHost"></div>' +
        '</div><div class="deck-col-right">' +
        '<div data-deck-out="remodel">' + outHtml("remodel") + '</div>' +
        /* [2027.01.01.6] .72 7번 — `대출 · 금리 설정` 바로 위에 리모델링 가정치 설정 입력 박스(기본 가치 상승률 12% · 월세 인상률 15%, 바꾸면 즉시 재계산) */
        '<div class="deck-panel" id="deckRemodelAssumpPanel" style="margin-top:9px;"><h4>⚙️ 리모델링 가정치 설정 <small>기본값 — 바꾸면 즉시 재계산</small></h4>' +
        '<div class="deck-assump-grid">' +
          '<label class="deck-assump-cell"><span>가치 상승률 <small>(%)</small></span><input type="number" inputmode="decimal" step="0.1" data-deck-field="valueUpliftPct" data-pk="remodel" data-fkind="num" id="deckRmValueUpliftPct" value="' + esc(String(insRm.valueUpliftPct != null ? insRm.valueUpliftPct : rRmNow.valueUpliftPct)) + '"></label>' +
          '<label class="deck-assump-cell"><span>월세 인상률 <small>(%)</small></span><input type="number" inputmode="decimal" step="0.1" data-deck-field="rentUpliftPct" data-pk="remodel" data-fkind="num" id="deckRmRentUpliftPct" value="' + esc(String(insRm.rentUpliftPct != null ? insRm.rentUpliftPct : rRmNow.rentUpliftPct)) + '"></label>' +
          '<span class="deck-assump-note">※ 참고 가정치입니다 — 추정시세·수익환원 교차검증과 함께 참고용으로 보고, 값을 바꾸면 가치·월세·수익률이 바로 다시 계산됩니다.</span>' +
        '</div></div>' +
        '<div class="deck-panel" id="deckLoanPanel" style="margin-top:9px;"><h4>🏦 대출 · 금리 설정 ' + tipInlineHtml("loanPolicy", "대출·금리 자동 설정 기준 설명") + '</h4><div id="deckLoanPanelBody">' + remodelLoanPanelHtml(insRm) + '</div></div>' +
        '</div></div>';
    } else if (purpose === "sell") {
      /* [2026.12.30.10] .45 — 12번: 매도 정산 중앙 1열(780px) 명세서 — KPI 1줄 → 3칸 입력 바 → 정산 명세표 */
      /* [2027.01.01.6] .72 21·22번 — 주택 전용 양도세 입력 3칸은 주택일 때만 표시(상가·토지 등 비주택은 숨김), 주택이면 한 줄 입력 행으로 */
      var sellIsHouse = isHouseKind(taxKindOf(D.propKind, D.jimok));
      var sellDefs = defs.filter(function (f) { return sellIsHouse || SELL_HOUSE_TAX_KEYS.indexOf(f.k) < 0; });
      html += '<div class="deck-sell-wrap" id="deckSellWrap">' +
        '<div class="deck-sell-kpi" data-deck-out="sellKpi">' + outSellKpi() + '</div>' +
        '<div class="deck-sell-inputs" id="deckSellInputs">' +
          '<div class="deck-sell-inputs-head">✏️ 입력값 <small>매도가 · 대출 잔액 · 기타 비용 — 바꾸면 즉시 다시 계산</small></div>' +
          '<div class="deck-sell-bar">' + fieldsHtml("sell", sellDefs) + '</div>' +
          (sellIsHouse ? sellHouseTaxRowHtml() : '') +
        '</div>' +
        '<div data-deck-out="sell">' + outHtml("sell") + '</div>' +
      '</div>';
    } else {
      html += '<div class="deck-p2-grid"><div class="deck-col-left"><div class="deck-panel"><h4>✏️ 입력값 <small>실데이터 자동 초기값 · 바꾸면 즉시 재계산</small></h4>' + fieldsHtml(purpose, defs) + '</div></div><div class="deck-col-right"><div data-deck-out="' + esc(purpose) + '">' + outHtml(purpose) + '</div></div></div>';
    }
    html += '</div>';
    /* [2027.01.01.5] .71 — 어느 목적 탭에서도 하단에 보이는 종합 대안 비교 */
    try { html += comprehensiveCompareHtml(); } catch (eAllCmp) {}
    return html;
  }
  function parcelTopline() {
    return '<div class="deck-topline"><div class="deck-parcel-line" id="deckParcelLine">' + parcelLineHtml() + '</div></div>';
  }

  /* [2026.12.31.5] .51 — 5번: 3D 뷰어 우측 상단 섹션 요약(예: '추천안 1안 · 상가/상가주택 · 5층 ▾')을
     층수·대안 변경 즉시 현재 값으로 동기화한다(아코디언 헤더는 1회만 계산되므로). */
  function syncAccSummaries() {
    try {
      var boxes = document.querySelectorAll(".deck-acc[data-acc-ready='1']");
      for (var i = 0; i < boxes.length; i++) {
        var box = boxes[i];
        var head = box.querySelector(".deck-acc-head");
        var sumEl = head ? head.querySelector(".deck-acc-sum") : null;
        if (!sumEl) continue;
        /* [2027.01.01.5] .71 — 패널(.deck-panel)은 kind "panel" 로 계산한다(리모델링 대출 헤더 요약 빈 칸 유지) */
        var t = deckAccSummary(box, box.classList.contains("deck-panel") ? "panel" : "box");
        if (t && sumEl.textContent !== t) sumEl.textContent = t;
      }
    } catch (e) {}
  }
  function patchOutputs(opts) {
    opts = opts || {};
    var purpose = S.purpose;
    if (!purpose || !S.D) return;
    var host = document.querySelector('[data-deck-out="' + purpose + '"]');
    if (host) { host.innerHTML = outHtml(purpose); try { applyDeckAccordions(host); } catch (e) {} }
    if (purpose === "sell") {
      /* [2026.12.30.10] .45 — 12번: 매도 정산 KPI 호스트도 함께 갱신 */
      var kHostS = document.querySelector('[data-deck-out="sellKpi"]');
      if (kHostS) kHostS.innerHTML = outSellKpi();
    }
    if (purpose === "remodel") {
      var snapRm = remodelSnapshot();
      if (snapRm) {
        if (S.viewer && typeof S.viewer.updateProps === "function") S.viewer.updateProps();
        if (S.floorViewer && typeof S.floorViewer.update === "function") S.floorViewer.update(snapRm);
        updateLoanPanelUI();
        var noteRm = document.getElementById("deck3dCaseNote");
        if (noteRm) noteRm.innerHTML = esc(snapRm.r.legal.shortBasis) + " · 기존 " + snapRm.r.existingFloors + "층 → 리모델링 후 " + (snapRm.r.existingFloors + snapRm.r.addFloors) + "층(증축 " + snapRm.r.addFloors + "개층) " + tipBtnHtml("rmLegal", "법적 증축 한도 설명");
      }
    }
    if (purpose === "rebuild") {
      var host2 = document.querySelector('[data-deck-out="rebuildCases"]');
      if (host2) { host2.innerHTML = rebuildCasesTable(); try { applyDeckAccordions(host2); } catch (e) {} }
      /* [2026.12.30.6] .41 — 주차 배치 수동 패널 제거(항상 자동 선정), 대출 금액·이자 표시는 비율 기준으로 즉시 갱신 */
      ensureFloorUses(S.D, S.cases, inp("rebuild"));
      updateLoanPanelUI();
      var snap = rebuildSnapshot();
      if (snap) {
        if (S.viewer && typeof S.viewer.updateProps === "function") S.viewer.updateProps();
        if (S.floorViewer && typeof S.floorViewer.update === "function") S.floorViewer.update(snap);
      }
    }
    /* [2027.01.01.5] .71 — 하단 종합 대안 비교도 입력값 변경 즉시 다시 계산 */
    try {
      var allCmpHost = document.getElementById("deckAllCompare");
      if (allCmpHost && allCmpHost.parentNode) allCmpHost.outerHTML = comprehensiveCompareHtml();
    } catch (eAllCmp2) {}
    /* [2026.12.31.5] .51 — 5번: 3D·층별 단면도 섹션 헤더 요약(층수·대안) 동기화 */
    try { syncAccSummaries(); } catch (eSync) {}
  }

  /* ── 하단 고정 바 ── */
  function renderBarHtml() {
    if (S.step === 1) {
      /* [2026.12.31.12] .58 5번 — 보관함 탭에서는 하단 1단계 안내 문구(`목적 N개 선택 · [분석 시작]…`) 숨김 */
      if (S.tab === "vault") return "";
      var cntSel = (S.purposes || []).length;
      var can = cntSel >= 1;
      return '<span class="deck-bar-hint">' + (can ? "목적 " + cntSel + "개 선택 · [분석 시작]을 누르면 선택한 목적이 탭으로 열립니다." : "⚠ 최소 1개 이상 목적을 선택해 주세요.") + '</span>' +
        '<button type="button" class="deck-btn primary" id="btnDeckStart" data-deck-start="1"' + (can ? '' : ' disabled') + '>분석 시작 →</button>';
    }
    if (S.step === 2) {
      var pNameBar = purposeLabel(S.purpose, S.D);
      return '<span class="deck-bar-hint" id="deckBarHint">' + esc(purposeIcon(S.purpose) + " " + pNameBar) + ' · ' + esc(targetName(S.target)) + (S.storageId ? ' · 💾 저장됨' : '') + '</span>' +
        '<button type="button" class="deck-btn" data-deck-back1="1">← 목적 다시 고르기</button>' +
        '<button type="button" class="deck-btn" data-deck-store="1">💾 임시저장</button>' +
        '<button type="button" class="deck-btn primary" data-deck-report="1">📄 PPT PDF 리포트 뽑기 →</button>';
    }
    return '<span class="deck-bar-hint" id="deckBarHint">' + (S.preview.ready ? '미리보기 완료 · ' + S.preview.pages + '장 — 인쇄 창에서 ‘PDF로 저장’을 선택하세요.' : '리포트를 만드는 중…') + '</span>' +
      '<button type="button" class="deck-btn" data-deck-back2="1">← 시뮬레이션으로</button>' +
      '<button type="button" class="deck-btn" data-deck-store="1">💾 임시저장</button>' +
      '<button type="button" class="deck-btn gold" data-deck-print="1"' + (S.preview.ready ? '' : ' disabled') + '>🖨️ 인쇄 / PDF 저장</button>';
  }
  function renderBar() {
    var bar = document.getElementById("deckBar");
    if (bar) bar.innerHTML = renderBarHtml();
  }
  function render(forceTop) {
    if (!S.open) return;
    var root = document.getElementById("deckRoot");
    if (!root) root = document.getElementById("modalContent");
    if (!root) return;
    /* [2026.12.29.5] 같은 단계 내 재렌더(목적·대상자·대안 탭·입력 변경)에서는 스크롤 위치를 그대로 유지,
       실제 단계 전환(goStep2·back1·back2·report·보관함 탭 전환)에서만 맨 위로 이동 */
    var oldScr = document.getElementById("deckScroll");
    var prevScroll = oldScr ? oldScr.scrollTop : 0;
    var prevStep = S._prevStep;
    var sameStep = (prevStep === S.step);
    var inner;
    if (S.step === 1) inner = renderStep1();
    else if (S.step === 2) inner = renderStep2();
    else inner = renderStep3();
    /* [2026.12.29.11] 미수신 필수값 보충 중이면 창 안에 가벼운 안내 한 줄 */
    if (S._dataLoading) inner = '<div class="deck-data-loading" id="deckDataNotice" role="status" aria-live="polite" style="font-size:var(--fs-sub);font-weight:700;color:var(--ink-muted);margin:0 0 8px;padding:6px 10px;border-radius:8px;background:var(--surface-alt,#f1f5f9);">⏳ 데이터 불러오는 중…</div>' + inner;
    /* [2026.12.31.12] .58 5번 — 보관함 탭은 1단계 compact 스타일을 쓰지 않고 원래 창 높이·폭 그대로 유지 */
    var compactStep1 = (S.step === 1 && S.tab !== "vault");
    root.className = "deck-root" + (compactStep1 ? " deck-step1-compact" : "");
    try {
      var dCard = document.querySelector("#infoModal .modal-card");
      if (dCard && dCard.classList.contains("deck-modal")) dCard.classList.toggle("deck-step1", compactStep1);
    } catch (eCard) {}
    /* [2026.12.30.3] 38번 — 리포트 DOM 을 바꿀 때(다시 그리기·단계 이동) 기존 로드뷰 인스턴스·감시·타이머 정리 */
    if (S.step === 3 || S._prevStep === 3) { try { teardownDeckPreview(); } catch (eTd) {} }
    var barHtmlNow = renderBarHtml();
    /* [2027.01.02.9] .96 4번 — 1단계 [분석 시작 →] 버튼 바로 위에 주인 호가(선택) 입력줄을 둔다 */
    var askDockHtml = (S.step === 1 && S.tab !== 'vault') ? '<div class="deck-ask-dock no-print" id="deckAskDock">' + askRowHtml('deck-ask-step1') + '</div>' : '';
    root.innerHTML = '<div class="deck-scroll" id="deckScroll">' + inner + '</div>' + askDockHtml + '<div class="deck-bar no-print" id="deckBar"' + (barHtmlNow ? '' : ' hidden') + '>' + barHtmlNow + '</div>';
    try { hideTipNow(); } catch (eTip) {}
    /* 후처리 — 1단계 보관함, 3D 뷰어, 3단계 미리보기 */
    if (S.step === 1 && S.tab === "vault") {
      if (!S.vault.loaded && !S.vault.loading) loadVault(); else renderVaultArea();
    }
    if (S.step === 2 && (S.purpose === "rebuild" || S.purpose === "remodel")) {
      try { initViewer(); } catch (e) { show3dFallbackNote(e); }
      try { initFloorViewer(); } catch (e) {}
    } else {
      destroyFloorViewer();
    }
    if (S.step === 2) { try { applyDeckAccordions(); } catch (e) {} }
    var scr = document.getElementById("deckScroll");
    if (scr) {
      if (forceTop === true || !sameStep || S.step === 3) scr.scrollTop = 0;
      else scr.scrollTop = prevScroll;
    }
    S._prevStep = S.step;
    /* [2026.12.30.3] 38번 — 3단계 미리보기: 폰 폭 맞춤(scale) 계산 + 로드뷰 위젯 마운트 */
    if (S.step === 3 && S.preview && S.preview.ready) {
      try { observeDeckPreviewWidth(); } catch (eOb) {}
      try { scheduleDeckPreviewFit(); } catch (eSc) {}
    }
    /* [2027.01.01.8] .74 9번 — 2·3단계는 최대화 유지(사용자가 직접 줄이지 않은 경우만) */
    if (S.step >= 2) { try { deckAutoMaximize(); } catch (eMax2) {} }
  }

  /* ── 1단계·공통 클릭/입력 위임 ── */
  function ensureGlobalBindings() {
    if (ensureGlobalBindings._done) return;
    ensureGlobalBindings._done = true;
    var root = document.getElementById("infoModal");
    if (!root) return;
    /* [2026.12.29.5] 10번 — 폰 뒤로가기(popstate)로 전체 보기만 닫히고 분석 모달은 유지 */
    try {
      global.addEventListener("popstate", function () {
        if (S.open && S.fs) { try { closeDeckFullscreen(); } catch (e) {} }
      });
    } catch (e) {}
    /* [2026.12.30.6] .41 — ? 툴팁 호버 유지: 버튼/툴팁 어디에 있든 mouseenter 시 닫힘 타이머 취소, 벗어나면 200ms 뒤 닫힘 */
    root.addEventListener("mouseover", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-deck-tip]") : null;
      if (b) {
        if (TIP_STATE.hideTimer) { clearTimeout(TIP_STATE.hideTimer); TIP_STATE.hideTimer = 0; }
        /* [2026.12.30.7] .42 — 12번: 핀 풀림(기본)은 호버로 열림·벗어나면 200ms 뒤 닫힘 / 핀 고정 중 다른 ? 버튼을 열면 기존 고정은 닫힘 */
        if (TIP_STATE.target === b) return;
        if (TIP_STATE.pinned) hideTipNow();
        showTip(b, false);
        return;
      }
      if (TIP_STATE.el && e.target && TIP_STATE.el.contains(e.target) && TIP_STATE.hideTimer) { clearTimeout(TIP_STATE.hideTimer); TIP_STATE.hideTimer = 0; }
    });
    root.addEventListener("mouseout", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-deck-tip]") : null;
      if (!b) return;
      var rel = e.relatedTarget;
      if (rel && TIP_STATE.el && TIP_STATE.el.contains(rel)) return;
      if (rel && b.contains && b.contains(rel)) return;
      if (!TIP_STATE.pinned) scheduleHideTip(200);
    });
    /* 바깥 클릭·Esc 로 항상 닫히는 보조 리스너(툴팁 고정·금리/근거 팝업) */
    document.addEventListener("click", function (e) {
      /* [2026.12.31.6] .52 12번 — 리사이즈 드래그 직후 마우스를 떼며 생기는 click 으로 닫히지 않게 가드 */
      if (TIP_RESIZER.guard()) return;
      if (TIP_STATE.target && TIP_STATE.pinned) {
        var tt = e.target;
        var onBtn = tt && tt.closest ? tt.closest("[data-deck-tip]") : null;
        var inBox = TIP_STATE.el && tt && TIP_STATE.el.contains(tt);
        if (!onBtn && !inBox) hideTipNow();
      }
    });
    document.addEventListener("keydown", function (e) {
      var k = e.key || e.keyCode;
      if (k === "Escape" || k === "Esc" || k === 27) {
        /* [2027.01.01.12] .78 5번 — 전체 보기(3D 조감도·컷어웨이) 중이면 ESC 로 먼저 전체 보기만 닫는다(분석 창은 유지) */
        if (S.open && S.fs) { try { e.preventDefault(); } catch (eEsc) {} try { closeDeckFullscreen(); } catch (eEsc2) {} }
        if (TIP_STATE.target) hideTipNow();
        if (S.ratePop) closeRatePop();
        var bp = document.getElementById("deckBasisPop"); if (bp && bp.classList.contains("open")) closeBasisPop();
      }
    });
    /* [2026.12.30.10] .45 — 2번: 스크롤(어느 스크롤 컨테이너든 capture)·리사이즈 시 핀 고정 툴팁이 ? 버튼을 따라간다 */
    try { global.addEventListener("scroll", function () { followTipTarget(); }, { capture: true, passive: true }); } catch (eS) {}
    try { global.addEventListener("resize", function () { followTipTarget(); }); } catch (eR) {}
    try { root.addEventListener("scroll", function () { followTipTarget(); }, true); } catch (eR2) {}
    root.addEventListener("click", function (e) {
      if (!S.open) return;
      var t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      /* [2026.12.30.6] .41 — ? 툴팁 버튼: 탭/클릭으로 열기(고정), 이미 열린 버튼을 다시 누르면 닫기 */
      var tipB = t.closest("[data-deck-tip]");
      if (tipB) {
        if (TIP_STATE.target === tipB && TIP_STATE.pinned) hideTipNow(); else showTip(tipB, true);
        return;
      }
      /* [2026.12.30.6] .41 — [금리 보기] 팝업(전체 금감원 주담대 상품) */
      var rateOpenB = t.closest("[data-deck-rate-open]");
      if (rateOpenB && (S.purpose === "rebuild" || S.purpose === "remodel")) { openRatePop(rateOpenB.getAttribute("data-deck-rate-open")); return; }
      /* [2026.12.30.6] .41 — [ⓘ 자동 산정 근거 보기] 팝업 */
      if (t.closest("[data-deck-basis-open]") && (S.purpose === "rebuild" || S.purpose === "remodel")) { openBasisPop(); return; }
      /* [2026.12.29.6] 8번 — 아코디언 제목 클릭 접기/펼치기 */
      var accBtn = t.closest("[data-deck-acc]");
      if (accBtn) { toggleDeckAcc(accBtn); return; }
      /* [2026.12.30.5] .40 — 조건부 [자세히 보기] 토글: 클릭할 때만 대안별·항목별 줄바꿈 목록을 연다 */
      var condBtn = t.closest("[data-deck-cond]");
      if (condBtn) {
        var condKind = condBtn.dataset.deckCond || "";
        var condListId = condKind === "3dCond" ? "deck3dCondList" : "deckCaseCondList";
        var condListEl = document.getElementById(condListId);
        if (condListEl) {
          var willOpenC = condListEl.hidden;
          condListEl.hidden = !willOpenC;
          condBtn.setAttribute("aria-expanded", willOpenC ? "true" : "false");
          var condCaret = condBtn.querySelector(".deck-cond-caret");
          if (condCaret) condCaret.textContent = willOpenC ? "▾" : "▸";
        }
        return;
      }
      var tabBtn = t.closest("[data-deck-tab]");
      if (tabBtn) {
        var tb = tabBtn.dataset.deckTab;
        if (S.step === 1) {
          if (S.tab !== tb) { S.tab = tb; render(true); }
          else if (tb === "vault") render(true);
          if (tb === "vault") return;
          if (tb === "purpose") return;
        }
      }
      /* [2026.12.30.2] 37번 — 목적 체크/해제(가능한 목적 전체 자동 체크 → 빼고 싶은 것만 해제) */
      var pBtn = t.closest("[data-deck-purpose]");
      if (pBtn) { togglePurposeCard(pBtn.dataset.deckPurpose); return; }
      /* 2단계 목적 탭 전환 */
      var ptBtn = t.closest("[data-deck-ptab]");
      if (ptBtn && S.step === 2) {
        var npk = ptBtn.dataset.deckPtab;
        if (npk && npk !== S.purpose && (S.purposes || []).indexOf(npk) >= 0) switchPurposeTo(npk);
        return;
      }
      /* [2027.01.01.5] .71 — 하단 종합 대안 비교 행/카드 클릭 → 해당 목적 탭·신축안으로 바로 전환 */
      var cmpEl = t.closest("[data-cmp-go]");
      if (cmpEl && S.step === 2) {
        var cg = cmpEl.getAttribute("data-cmp-go"), cc = cmpEl.getAttribute("data-cmp-case") || "";
        if (cg && cg !== S.purpose) switchPurposeTo(cg);
        else if (cg === "rebuild" && !S.inputs.rebuild) { initPurpose("rebuild"); render(true); }
        if (cg === "rebuild" && cc) { try { switchRebuildCase(cc); } catch (eCS) {} }
        return;
      }
      var tBtn = t.closest("[data-deck-target]");
      if (tBtn) {
        S.target = normTarget(tBtn.dataset.deckTarget);
        S._purposesTouched = false;
        /* 대상자를 바꾸면 그 조합의 가능한 목적 전체를 다시 자동 체크 — [2027.01.01.16] .82 2번: 15년 미만 신축급 통건물은 철거·신축 기본 해제 */
        if (S.D) {
          S.purposes = DeckCalc.defaultPurposesFor(S.D, S.target);
        }
        /* [2026.12.29.5] 4번 — 토지비 포함/제외 기본값도 대상자 규칙으로 (손대지 않은 경우만) */
        var insT = S.inputs.rebuild;
        if (insT && !(insT._touched && insT._touched.includeLand)) {
          insT.includeLand = !(S.target === "owner");
        }
        if (S.target === "owner" && insT) insT.includeLand = false;
        /* [2026.12.31.10] .56 — 대상자를 바꾸면 신축·리모델링 기본 대출 정책을 다시 세팅(주인: 건축대출만 / 매수인: 토지+건축).
           사용자가 직접 수정한 비율·금리는 _touched 로 보존된다 */
        try { DeckCalc.applyTargetLoanDefaults(S.inputs, S.caseInputs, S.target, S.D); } catch (eTL) {}
        /* [2027.01.01.8] .74 1번 — 대상자(주인↔매수인)가 바뀌면 최적 층수 기준(실제 순수익률·분양 마진)도 달라지므로 추천안을 다시 스캔하고,
           사용자가 층수를 직접 만지지 않은 신축 입력만 새 최적 층수로 맞춘다 */
        if (S.D && S.cases) {
          try { S.cases = DeckCalc.recommendCases(S.D, { target: S.target }); } catch (eRO) {}
          try {
            if (insT && !(insT._touched && insT._touched.floors)) {
              var cOptT = null;
              for (var co = 0; co < S.cases.length; co++) if (S.cases[co].key === insT.caseKey) cOptT = S.cases[co];
              if (cOptT && Number(cOptT.floors) !== Number(insT.floors)) { insT.floors = cOptT.floors; handleFieldSideEffects("rebuild", "floors"); }
            }
          } catch (eOF) {}
        }
        markDraftEdited();
        render(); return;
      }
      var go = t.closest("[data-deck-goto]");
      if (go) { goStep2(go.dataset.deckGoto); return; }
      /* [2026.12.30.7] .42 — 1번: 1안·2안·3안 버튼 안쪽 원형 ✓ 체크박스 클릭 = 비교 포함 토글만(탭 전환 막음), 나머지 = 탭 전환 */
      var caseChk = t.closest("[data-deck-casesel]");
      if (caseChk && S.purpose === "rebuild") { toggleCaseSel(caseChk.getAttribute("data-deck-casesel")); return; }
      var caseBtn = t.closest("[data-deck-case]");
      if (caseBtn && S.purpose === "rebuild") { switchRebuildCase(caseBtn.dataset.deckCase); return; }
      /* [2026.12.30.7] .42 — 11번: 층수 − / ＋ 스텝퍼(최소 1층 ~ 법정 용적률 기준 상한+여유) → 전체 즉시 재계산 */
      var flStep = t.closest("[data-deck-floors]");
      if (flStep && S.purpose === "rebuild") {
        var insFl = inp("rebuild");
        var baseFl = (S.cases || []).filter(function (c) { return c.key === insFl.caseKey; })[0] || (S.cases || [])[0] || {};
        var snapFl0 = null; try { snapFl0 = rebuildSnapshot(); } catch (eSnF) {}
        var mfFl = floorMaxFloors(S.D, baseFl, snapFl0);
        var curFl = clamp(Math.round(num(insFl.floors, baseFl.floors || 1)), 1, 20);
        /* [2026.12.31.5] .51 — 9번: 다가구·다세대 법정 상한 초과 + 차단(상한 안내는 힌트 문구) */
        if (mfFl && mfFl.houseLegal && (Number(flStep.getAttribute("data-deck-floors")) || 0) > 0 && curFl >= mfFl.maxFloors) {
          toast("다가구·다세대주택은 「건축법 시행령」 별표 1 상한(" + mfFl.maxFloors + "층)까지입니다.");
          return;
        }
        var nextFl = clamp(curFl + (Number(flStep.getAttribute("data-deck-floors")) || 0), 1, mfFl.maxFloors);
        if (nextFl !== curFl) {
          insFl.floors = nextFl;
          if (!insFl._touched) insFl._touched = {};
          insFl._touched.floors = true;
          S._userEdited = true;
          handleFieldSideEffects("rebuild", "floors");
          patchOutputs();
          markDraftEdited();
        }
        return;
      }
      /* [2026.12.30.7] .42 — 13번: 리모델링 수직증축 층수 − / ＋ 스텝퍼(0 ~ 법적 상한) */
      var afStep = t.closest("[data-deck-addfloors]");
      if (afStep && S.purpose === "remodel") {
        var insAf = inp("remodel");
        var legAf = DeckCalc.remodelLegalLimit(S.D);
        var curAf = clamp(Math.round(num(insAf.addFloors, 0)), 0, legAf.maxAdd);
        var nextAf = clamp(curAf + (Number(afStep.getAttribute("data-deck-addfloors")) || 0), 0, legAf.maxAdd);
        if (nextAf !== curAf) {
          insAf.addFloors = nextAf;
          if (!insAf._touched) insAf._touched = {};
          insAf._touched.addFloors = true;
          S._userEdited = true;
          handleFieldSideEffects("remodel", "addFloors");
          patchOutputs();
          markDraftEdited();
        }
        return;
      }
      var landBtn = t.closest("[data-deck-land]");
      if (landBtn && S.purpose === "rebuild") {
        var insL = inp("rebuild");
        insL.includeLand = landBtn.dataset.deckLand === "1";
        if (!insL._touched) insL._touched = {};
        insL._touched.includeLand = true;
        patchOutputs();
        return;
      }
      var rvBtn = t.closest("[data-deck-rentview]");
      if (rvBtn && S.purpose === "rebuild") { S.rebuildView = rvBtn.dataset.deckRentview === "sale" ? "sale" : "rent"; patchOutputs(); return; }
      var rmBtn = t.closest("[data-deck-rmview]");
      if (rmBtn && S.purpose === "remodel") {
        S.remodelView = rmBtn.dataset.deckRmview === "before" ? "before" : "after";
        var rmWrap = document.getElementById("deckRemodelViews");
        if (rmWrap) Array.prototype.slice.call(rmWrap.querySelectorAll("[data-deck-rmview]")).forEach(function (b) {
          var onRm = b.dataset.deckRmview === S.remodelView;
          b.classList.toggle("on", onRm); b.setAttribute("aria-selected", onRm ? "true" : "false");
        });
        patchOutputs();
        return;
      }
      var fRow = t.closest("[data-deck-floorrow]");
      if (fRow && S.floorViewer && typeof S.floorViewer.setFloorK === "function") {
        if (t.closest("select")) return;
        /* [2026.12.29.6] 7번 — 합계 행 클릭 = 전체 건물 보기(floorSel=null) */
        if (fRow.dataset.deckFloorrow === "all") { S.floorViewer.setFloorK(null); return; }
        S.floorViewer.setFloorK(Number(fRow.dataset.deckFloorrow));
        return;
      }
      var fView = t.closest("[data-deck-floorview]");
      if (fView && S.floorViewer && typeof S.floorViewer.setMode === "function") { S.floorViewer.setMode(fView.dataset.deckFloorview); return; }
      var fsBtn = t.closest("[data-deck-fs]");
      if (fsBtn) { setDeckFullscreen(fsBtn.dataset.deckFs); return; }
      if (t.closest("[data-deck-fsclose]")) { closeDeckFullscreen(); return; }
      var rateBtn = t.closest("[data-deck-rate]");
      if (rateBtn && S.purpose === "rebuild") {
        var fkRate = rateBtn.dataset.deckRatefield;
        var rvRate = Number(rateBtn.dataset.deckRate);
        if (isFinite(rvRate) && (fkRate === "landLoanRate" || fkRate === "bldLoanRate")) {
          var insRt = inp("rebuild");
          insRt[fkRate] = Math.round(rvRate * 100) / 100;
          if (!insRt._touched) insRt._touched = {};
          insRt._touched[fkRate] = true;
          setFieldValue("rebuild", fkRate, insRt[fkRate]);
          patchOutputs();
          markDraftEdited();
          toast("금리 " + insRt[fkRate] + "% 적용");
        }
        return;
      }
      /* [2026.12.30.4] .39 — 사업성 분석 창 [상세 계산] → 지도 화면 세금 계산 팝업(openTaxCalcModal) → 결과를 분석 창·리포트에 반영 */
      var taxBtn = t.closest("[data-deck-tax]");
      if (taxBtn) {
        var taxKindB = taxBtn.dataset.deckTax === "acq" ? "acq" : "transfer";
        if (typeof H.openTaxCalcModal !== "function") { toast("세금 계산 팝업을 열 수 없어요."); return; }
        var insSellB = inp("sell");
        var dayB = todayIso();
        /* [2027.01.01.7] .73 3번 — 자동 추정 취득가액·필요경비는 팝업 소유자 칸에 '직접 입력'으로 굳지 않게 acqAuto·expenseAuto 로 표시해 넘긴다 */
        var acqAutoB = insSellB.acqMethod !== "user";
        var presetB = taxKindB === "acq"
          ? { acqMan: (insSellB.acqPriceMan || (S.D && S.D.estTotalMan ? Math.round(S.D.estTotalMan * 0.7) : 0)), acqKind: (S.D && S.D.propKind) || "", acqPriceMan: insSellB.acqPriceMan || 0, acqAuto: acqAutoB, acqDate: insSellB.acqDate || "" }
          : { saleMan: (S.askMan > 0 ? S.askMan : (insSellB.salePriceMan || (S.D && S.D.estTotalMan) || 0)), saleDate: dayB, acqPriceMan: insSellB.acqPriceMan || 0, acqAuto: acqAutoB, acqDate: insSellB.acqDate || "", expenseMan: insSellB.expenseMan || 0, expenseAuto: !!insSellB.expenseAuto };
        H.openTaxCalcModal({
          deck: true, tab: taxKindB, preset: presetB,
          onApply: function (out) {
            var cur = inp("sell");
            cur._taxPopup = cur._taxPopup || {};
            cur._taxPopup[out.kind] = out;
            if (!cur._touched) cur._touched = {};
            cur._touched._taxPopup = true;
            S._userEdited = true;
            patchOutputs();
            toast((out.kind === "acq" ? "취득세" : "양도소득세") + " 상세 계산 결과를 반영했어요.");
          }
        });
        return;
      }
      if (t.closest("[data-deck-start]")) {
        if (!S.purposes || !S.purposes.length) { toast("최소 1개 이상 목적을 선택해 주세요."); return; }
        goStep2(S.purposes[0]);
        return;
      }
      if (t.closest("[data-deck-back1]")) { S.step = 1; S.tab = "purpose"; destroyViewer(); S.preview = { busy: false, ready: false, slidesHtml: "", err: "", capture: null, captureBefore: null, floorCapture: null, pages: 0 }; render(true); return; }
      if (t.closest("[data-deck-back2]")) { goStep2(S.purpose); return; }
      if (t.closest("[data-deck-draft-reset]")) { resetDraftToDefaults(); return; }
      if (t.closest("[data-deck-store]")) { storeTemp(); return; }
      if (t.closest("[data-deck-report]")) { buildPreviewAndShow(); return; }
      if (t.closest("[data-deck-print]")) { deckPrint(); return; }
    });
    root.addEventListener("input", function (e) {
      if (!S.open) return;
      var el = e.target;
      /* [2026.12.30.2] 37번 — 공통 '주인 호가' 입력: 즉시 모든 목적에 반영·재계산 */
      if (el && el.id === "deckAskInput") {
        var adig = String(el.value || "").replace(/[^0-9]/g, "");
        var afmt = adig ? Number(adig).toLocaleString() : "";
        if (el.value !== afmt) {
          var aFromEnd = String(el.value).length - (el.selectionStart == null ? String(el.value).length : el.selectionStart);
          el.value = afmt;
          try { var aPos = Math.max(0, afmt.length - aFromEnd); el.setSelectionRange(aPos, aPos); } catch (aErr) {}
        }
        S.askMan = adig ? Number(adig) : null;
        Object.keys(S.inputs || {}).forEach(function (k) {
          if (S.inputs[k] && typeof S.inputs[k] === "object") S.inputs[k]._askMan = (S.askMan > 0) ? S.askMan : 0;
        });
        var aDiff = document.getElementById("deckAskDiff");
        if (aDiff) aDiff.innerHTML = askDiffHtml();
        S._userEdited = true;
        /* [2027.01.02.9] .96 4번 — 1단계에서는 호가만 저장하고(다음 단계에서 계산 반영), 3단계에 입력칸이 없으므로 1단계 전용 처리 */
        if (S.step === 3) { scheduleAskRebuild(); return; }
        if (S.step === 1) { markDraftEdited(); return; }
        patchOutputs();
        markDraftEdited();
        return;
      }
      if (!el || !el.matches || !el.matches("[data-deck-field]")) return;
      var pk = el.dataset.pk; var k = el.dataset.deckField; var kind = el.dataset.fkind;
      if (!pk || !k) return;
      if (!S.inputs[pk]) S.inputs[pk] = {};
      S._userEdited = true;
      var val = el.value;
      if (kind === "check") {
        S.inputs[pk][k] = !!el.checked;
      } else if (kind === "money") {
        var digits = String(val).replace(/[^0-9]/g, "");
        var fmt = digits ? Number(digits).toLocaleString() : "";
        if (el.value !== fmt) {
          var fromEnd = String(el.value).length - (el.selectionStart == null ? String(el.value).length : el.selectionStart);
          el.value = fmt;
          try { var pos = Math.max(0, fmt.length - fromEnd); el.setSelectionRange(pos, pos); } catch (er) {}
        }
        S.inputs[pk][k] = digits ? Number(digits) : 0;
      } else if (kind === "num") {
        S.inputs[pk][k] = val === "" ? "" : Number(val);
      } else {
        S.inputs[pk][k] = String(val).trim();
      }
      if (!S.inputs[pk]._touched) S.inputs[pk]._touched = {};
      S.inputs[pk]._touched[k] = true;
      handleFieldSideEffects(pk, k);
      patchOutputs();
      markDraftEdited();
    });
    root.addEventListener("change", function (e) {
      if (!S.open) return;
      var el = e.target;
      if (!el || !el.matches) return;
      /* [2027.01.01.6] .72 22번 — 매도 정산 주택 수 라디오 세그먼트 · 조정대상지역 주택 체크박스 */
      if (el.matches("[data-deck-radio]")) {
        var pkR = el.dataset.pk, kR = el.dataset.deckRadio;
        if (!pkR || !kR) return;
        if (!S.inputs[pkR]) S.inputs[pkR] = {};
        S.inputs[pkR][kR] = String(el.value);
        if (!S.inputs[pkR]._touched) S.inputs[pkR]._touched = {};
        S.inputs[pkR]._touched[kR] = true;
        S._userEdited = true;
        try {
          var grp = el.closest(".deck-seg-radio");
          if (grp) {
            var rads = grp.querySelectorAll("[data-deck-radio]");
            for (var ri = 0; ri < rads.length; ri++) {
              var lb = rads[ri].closest(".deck-seg-opt");
              if (lb) lb.classList.toggle("on", rads[ri].checked);
            }
          }
        } catch (erR) {}
        handleFieldSideEffects(pkR, kR);
        patchOutputs();
        markDraftEdited();
        return;
      }
      if (el.matches("[data-deck-check]")) {
        var pkC = el.dataset.pk, kC = el.dataset.deckCheck;
        if (!pkC || !kC) return;
        if (!S.inputs[pkC]) S.inputs[pkC] = {};
        S.inputs[pkC][kC] = el.checked ? "1" : "0";
        if (!S.inputs[pkC]._touched) S.inputs[pkC]._touched = {};
        S.inputs[pkC]._touched[kC] = true;
        S._userEdited = true;
        handleFieldSideEffects(pkC, kC);
        patchOutputs();
        markDraftEdited();
        return;
      }
      if (el.matches("[data-deck-field]")) {
        var pk = el.dataset.pk; var k = el.dataset.deckField;
        if (el.dataset.fkind === "select") {
          if (!S.inputs[pk]) S.inputs[pk] = {};
          S.inputs[pk][k] = String(el.value);
          if (!S.inputs[pk]._touched) S.inputs[pk]._touched = {};
          S.inputs[pk]._touched[k] = true;
          handleFieldSideEffects(pk, k);
          patchOutputs({ parking: pk === "rebuild" && k === "parkingMode" });
          markDraftEdited();
        }
      }
      if (el.matches("[data-deck-flooruse]")) {
        var rawK2 = String(el.dataset.deckFlooruse);
        var k2 = Number(rawK2);
        /* [2026.12.30.7] .42 — 13번: 리모델링은 층별 용도 드롭다운(상가/주택/오피스텔)을 ins.floorUses에 저장 → 월세·층고·주차·3D 즉시 재계산
           [2026.12.31.6] .52 14번 — 지하층 용도 선택(data-deck-flooruse="b1")은 ins.underUses["b1"] 에 저장 */
        if (S.purpose === "remodel") {
          var insRmU = inp("remodel");
          if (/^b\d+$/.test(rawK2)) {
            if (!insRmU.underUses || typeof insRmU.underUses !== "object") insRmU.underUses = {};
            insRmU.underUses[rawK2] = String(el.value);
            if (!insRmU._touched) insRmU._touched = {};
            insRmU._touched.floorUses = true;
            patchOutputs();
            markDraftEdited();
            return;
          }
          var rRmU = DeckCalc.calcRemodel(insRmU, S.D);
          var nRmF = (Number(rRmU.existingFloors) || 1) + (Number(rRmU.addFloors) || 0);
          if (!Array.isArray(insRmU.floorUses)) insRmU.floorUses = [];
          for (var ru = 0; ru < nRmF; ru++) if (!insRmU.floorUses[ru]) insRmU.floorUses[ru] = DeckCalc.remodelUseAt(S.D, insRmU, ru);
          insRmU.floorUses[k2] = String(el.value);
          if (String(el.value) !== "상가" && Array.isArray(insRmU.floorFacilities)) insRmU.floorFacilities[k2] = "";
          if (!insRmU._touched) insRmU._touched = {};
          insRmU._touched.floorUses = true;
          patchOutputs();
          markDraftEdited();
          return;
        }
        /* [2026.12.29.5] 11번 — 상가주택 층별 용도(상가/주택/오피스텔/필로티) 변경 즉시 재계산 */
        var insR3 = inp("rebuild");
        ensureFloorUses(S.D, S.cases, insR3);
        if (!Array.isArray(insR3.floorUses)) insR3.floorUses = [];
        insR3.floorUses[k2] = String(el.value);
        if (String(el.value) !== "상가" && Array.isArray(insR3.floorFacilities)) insR3.floorFacilities[k2] = "";
        if (!insR3._touched) insR3._touched = {};
        insR3._touched.floorUses = true;
        var baseC = null;
        for (var ci = 0; ci < (S.cases || []).length; ci++) if (S.cases[ci].key === insR3.caseKey) baseC = S.cases[ci];
        if (baseC && !(insR3._touched && insR3._touched.constructionMan)) {
          var floorsC = Math.max(1, Math.round(Number(insR3.floors) || baseC.floors));
          var gfaC = DeckCalc.parkingPlan(S.D, baseC, insR3).gfaM2;
          var initUses = DeckCalc.normalizedFloorUses(S.D, baseC, { floorUses: null }, floorsC, S.contextBuildings);
          var ratioC = DeckCalc.floorUseCostFactor(insR3.floorUses) / (DeckCalc.floorUseCostFactor(initUses) || 1);
          insR3.constructionMan = Math.round((gfaC / DeckCalc.PY) * baseC.costUnitManPy * ratioC);
          setFieldValue("rebuild", "constructionMan", insR3.constructionMan);
        }
        patchOutputs();
        markDraftEdited();
        return;
      }
      /* [2026.12.30.4] .39 — 상가 층 세부 시설(학원/사무소/의원/판매 등) 선택 → 주차대수 자동 재계산 */
      if (el.matches("[data-deck-floorfac]")) {
        var rawKF = el.dataset.deckFloorfac;
        var insF = S.purpose === "remodel" ? inp("remodel") : inp("rebuild");
        if (rawKF === "b1") {
          /* [2026.12.30.10] .45 — 8번: 지하1층 상가는 별도 키 b1Facility(층 인덱스와 분리) */
          insF.b1Facility = String(el.value);
        } else {
          if (!Array.isArray(insF.floorFacilities)) insF.floorFacilities = [];
          insF.floorFacilities[Number(rawKF)] = String(el.value);
        }
        if (!insF._touched) insF._touched = {};
        insF._touched.floorFacilities = true;
        patchOutputs({ parking: true });
        markDraftEdited();
        return;
      }
      /* [2026.12.31.5] .51 — 10번: 다가구·다세대 세대 타입 변경 → 층당 세대수·주차·수익 자동 재계산 */
      if (el.matches("[data-deck-housetype]")) {
        var insHT = inp("rebuild");
        insHT.houseType = String(el.value);
        if (!insHT._touched) insHT._touched = {};
        insHT._touched.houseType = true;
        S._userEdited = true;
        patchOutputs();
        markDraftEdited();
        return;
      }
      /* [2026.12.30.7] .42 — 10번: 지하1층 상가·근생 포함 토글 */
      if (el.matches("[data-deck-b1]")) {
        var insB = inp("rebuild");
        insB.basementShop = !!el.checked;
        if (!insB._touched) insB._touched = {};
        insB._touched.basementShop = true;
        patchOutputs();
        markDraftEdited();
        return;
      }
    });
    /* [2026.12.30.7] .42 — 1번: 원형 ✓ 체크박스 키보드(Enter/Space) 토글 */
    root.addEventListener("keydown", function (e) {
      if (!S.open) return;
      var k = e.key || "";
      if (k !== "Enter" && k !== " ") return;
      /* [2026.12.31.8] .54 2번 — 아코디언 헤더 안 inline ? 버튼(span[role=button]) 키보드 열기/닫기 */
      var ktip = e.target && e.target.closest ? e.target.closest("[data-deck-tip]" ) : null;
      if (ktip && ktip.tagName !== "BUTTON") {
        try { e.preventDefault(); e.stopPropagation(); } catch (eKT) {}
        if (TIP_STATE.target === ktip && TIP_STATE.pinned) hideTipNow(); else showTip(ktip, true);
        return;
      }
      var chk = e.target && e.target.closest ? e.target.closest("[data-deck-casesel]") : null;
      if (chk && S.purpose === "rebuild") { try { e.preventDefault(); } catch (eP) {} toggleCaseSel(chk.getAttribute("data-deck-casesel")); return; }
      /* [2027.01.01.17] .83 3번 — 1단계 목적 카드(div[role=button]) Enter/Space 토글 */
      var kpur = e.target && e.target.closest ? e.target.closest("[data-deck-purpose]") : null;
      if (kpur && S.step === 1) { try { e.preventDefault(); } catch (eKP) {} togglePurposeCard(kpur.getAttribute("data-deck-purpose")); return; }
      /* [2026.12.31.5] .51 — 7번: 합계 줄을 div(role=button)로 바꾸면서 Enter/Space 로도 전체 건물 보기 */
      var krow = e.target && e.target.closest ? e.target.closest(".deck-fs-total[data-deck-floorrow]") : null;
      if (krow && S.floorViewer && typeof S.floorViewer.setFloorK === "function") {
        try { e.preventDefault(); } catch (eP2) {}
        S.floorViewer.setFloorK(null);
        return;
      }
    });
  }

  function handleFieldSideEffects(pk, k) {
    if (!S.D) return;
    var ins = S.inputs[pk] || {};
    var touched = ins._touched || {};
    if (pk === "rebuild") {
      if (k === "floors") {
        /* [2027.01.01.13] .79 1번 — 층수 ± 버튼도 추천 층수 스캔·대안 전환과 같은 단일 헬퍼(applyRebuildFloorSideEffects)를 쓴다 */
        var c = null;
        for (var i = 0; i < (S.cases || []).length; i++) if (S.cases[i].key === ins.caseKey) c = S.cases[i];
        if (c) {
          var _chFl = applyRebuildFloorSideEffects(S.D, S.cases, ins, c);
          for (var _ci = 0; _ci < _chFl.length; _ci++) setFieldValue("rebuild", _chFl[_ci], ins[_chFl[_ci]]);
        }
      }
      if (k === "monthlyRentMan" && ins.monthlyRentMan != null) { /* 직접 입력 */ }
    }
    if (pk === "remodel") {
      if ((k === "areaPyeong" || k === "costPerPyeong") && !touched.repairMan) {
        ins.repairMan = Math.round((Number(ins.areaPyeong) || 0) * (Number(ins.costPerPyeong) || 0));
        setFieldValue("remodel", "repairMan", ins.repairMan);
      }
      if (k === "addFloors") {
        if (!(ins.addFloors === "" || ins.addFloors == null)) {
          var legalR = DeckCalc.remodelLegalLimit(S.D);
          var vAdd = clamp(Math.round(Number(ins.addFloors) || 0), 0, legalR.maxAdd);
          if (vAdd !== Number(ins.addFloors)) { ins.addFloors = vAdd; setFieldValue("remodel", "addFloors", vAdd); }
          /* [2026.12.30.7] .42 — 13번: 리모델링 대출은 대출비율(%)로 자동 계산(loanMan 직접 저장 없음) */
        }
      }
    }
    if (pk === "buyhold" && k === "ltvPct") {
      if (!touched.loanMan) {
        ins.loanMan = Math.round((Number(ins.priceMan) || 0) * (Number(ins.ltvPct) || 0) / 100);
        setFieldValue("buyhold", "loanMan", ins.loanMan);
      }
    }
    if (pk === "flip" && k === "ltvPct") {
      if (!touched.loanMan) {
        ins.loanMan = Math.round((Number(ins.buyPriceMan) || 0) * (Number(ins.ltvPct) || 0) / 100);
        setFieldValue("flip", "loanMan", ins.loanMan);
      }
    }
    if (pk === "startup" && (k === "areaPyeong" || k === "interiorPerPyeongMan")) {
      if (!touched.interiorMan) {
        /* interiorMan 은 산출값 — 화면 입력칸은 단가×면적 */
      }
    }
    if (pk === "sell") {
      /* [2026.12.29.5] 취득가 확인(!acqAssumed) 시 필요경비(취득세·중개보수·등기비) 자동 추정,
         사용자가 필요경비를 직접 수정하면 덮어쓰지 않는다. 취득가 미확인(가정치)이면 0원 유지 */
      /* [2027.01.01.7] .73 3번 — 환산취득가액은 양도가액에 비례한다. 매도가를 바꾸면 새 매도가 기준으로
         취득가액·필요경비(개산공제)를 즉시 다시 계산한다(공시지가 추정·직접 입력은 그대로 유지). */
      if (k === "salePriceMan") {
        if (ins.acqMethod === "hwanSan" && !touched.acqPriceMan) {
          var bsH = global.BibiShared || {};
          if (typeof bsH.acqValueEstimate === "function") {
            var estH = bsH.acqValueEstimate({
              acqMan: 0, saleMan: Number(ins.salePriceMan) || 0, cause: ins.acqCause || "",
              acquireDate: ins.acqDate || "", saleDate: ins.saleDate || todayIso(),
              trend: (S.D && S.D.trend) || [], trendLabels: (S.D && S.D.trendLabels) || [],
              areaM2: Number(S.D && S.D.landAreaM2) || 0, shareFrac: Number(ins.acqShareFrac) || 1
            });
            if (estH && estH.mode === "hwanSan") {
              ins.acqPriceMan = Math.max(0, Math.round(Number(estH.costMan) || 0));
              ins.acqNote = estH.note || ""; ins.acqBasisText = estH.basisText || "";
              if (estH.label) ins.acqLabel = estH.label;
              if (!touched.expenseMan && ins.expenseAuto !== false) {
                var exH = estimateSellExpense(ins.acqPriceMan, S.D);
                ins.expenseMan = exH.totalMan; ins.expenseAuto = exH.ok; ins.expenseDetail = exH;
                setFieldValue("sell", "expenseMan", ins.expenseMan);
              }
            }
          }
        }
      }
      if (k === "acqPriceMan") {
        if (ins.acqAssumed && Number(ins.acqPriceMan) > 0) ins.acqAssumed = false;
        if (!ins.acqAssumed && !touched.expenseMan) {
          var ex = DeckCalc.estimateSellExpense(Number(ins.acqPriceMan) || 0, S.D);
          ins.expenseMan = ex.totalMan; ins.expenseAuto = ex.ok; ins.expenseDetail = ex;
          setFieldValue("sell", "expenseMan", ins.expenseMan);
        }
      } else if (k === "expenseMan") {
        ins.expenseAuto = false;
      }
    }
  }
  function setFieldValue(pk, k, v) {
    var el = document.querySelector('[data-deck-field="' + k + '"]');
    if (!el) return;
    var kind = el.dataset.fkind;
    el.value = kind === "money" ? fmtCommaInput(v) : String(v == null ? "" : v);
  }
  function switchRebuildCase(caseKey) {
    if (!S.D) return;
    var cases = S.cases || DeckCalc.recommendCases(S.D, { target: S.target });
    var c = cases.filter(function (x) { return x.key === caseKey; })[0];
    if (!c) return;
    /* [2027.01.01.17] .83 2번 — 공장/창고 ↔ 상가·주거 배타 선택 강제(탭을 열면 반대쪽 체크 자동 해제·잠금) */
    applyCaseExclusivity(c.key);
    var prev = S.inputs.rebuild || {};
    S.caseInputs = S.caseInputs || {};
    /* [2026.12.30.4] .39 — 대안을 오가도 입력값이 사라지지 않게 대안별로 기억(caseInputs[caseKey]) */
    if (prev.caseKey) S.caseInputs[prev.caseKey] = prev;
    var def = S.caseInputs[caseKey];
    if (!def) {
      /* [2027.01.01.13] .79 1번 — 대안 기본 입력은 rebuildCaseInput 단일 출처(추천 층수 스캔과 같은 함수).
         지하1층 상가·근생(basementShop)은 유형별 기본값(상가·상가주택·오피스텔만 ON)을 그대로 쓴다 — 다른 유형에서 이어받지 않는다. */
      def = DeckCalc.rebuildCaseInput(S.D, c, S.target);
      /* 대안 공통 설정(토지비 포함·대출비율·금리 등)은 앞 대안에서 고른 값을 이어받는다(주차는 항상 자동 선정) */
      ["includeLand", "setbackOn", "landLoanLtv", "bldLoanRatio", "landLoanRate", "bldLoanRate", "designPct", "contingencyPct"].forEach(function (k) {
        if (prev[k] != null) def[k] = prev[k];
      });
      def._ctxBuildings = S.contextBuildings || null;
      S.caseInputs[caseKey] = def;
    }
    S.inputs.rebuild = def;
    S.floorSel = null;
    S.floorAll = true; /* 대안 전환 시 컷어웨이 첫 화면은 전체 건물 보기 */
    S.accOpen = {}; S.accResetClosed = true; /* 대안 전환 시 주요 패널은 기본 접힘 */
    if (S.viewer && typeof S.viewer.setCase === "function") { try { S.viewer.setCase(c); } catch (e) {} }
    markDraftEdited();
    render(true);
  }
  /* [2026.12.30.7] .42 — 1번: 원형 ✓ 체크박스로 비교·리포트 포함 대안 토글(최소 1개 유지) */
  function toggleCaseSel(key) {
    if (!key) return;
    var cs = S.cases || [];
    var cKey = caseByKey(key);
    var isIndKey = isIndustrialCase(cKey);
    var arrS = (S.selectedCases || []).slice();
    var ixS = arrS.indexOf(key);
    /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 배타 모드 ══
       · 공장/창고가 선택된 상태에서는 상가·주거 대안 체크를 잠금(클릭해도 변경되지 않는다)
       · 공장/창고 체크박스를 켜면 그 안으로 탭 전환 + 상가·주거 체크 자동 해제·잠금
       · 상가·주거 대안을 선택하면(탭 전환·체크) 공장/창고는 자동 해제된다 */
    if (!isIndKey && industrialSelected()) {
      toast("공장/창고 단독 분석 중에는 상가·주거 대안을 함께 비교할 수 없습니다. 상가·주거 대안 탭을 누르면 공장/창고 선택이 해제됩니다.");
      return;
    }
    if (isIndKey && ixS < 0) { switchRebuildCase(key); markDraftEdited(); return; }
    if (ixS >= 0) {
      if (arrS.length <= 1) { toast("최소 1개 대안은 비교에 포함해야 해요."); return; }
      arrS.splice(ixS, 1);
    } else {
      if (isIndKey) arrS = arrS.filter(function (k) { return isIndustrialCase(caseByKey(k)); });
      else arrS = arrS.filter(function (k) { return !isIndustrialCase(caseByKey(k)); });
      arrS.push(key);
    }
    var wasIndSel = industrialSelected();
    var ordKeysS = (S.cases || []).map(function (c) { return c.key; });
    S.selectedCases = ordKeysS.filter(function (k) { return arrS.indexOf(k) >= 0; });
    var on = S.selectedCases.indexOf(key) >= 0;
    var chks = document.querySelectorAll('[data-deck-casesel="' + key + '"]');
    Array.prototype.slice.call(chks).forEach(function (el) {
      el.setAttribute("aria-checked", on ? "true" : "false");
      var cell = el.closest(".deck-case-cell");
      if (cell) cell.classList.toggle("picked", on);
    });
    /* 잠금 상태가 바뀌면(공장/창고 선택 유무) 탭의 잠금 표시·단독 요약을 다시 렌더 */
    if (wasIndSel !== industrialSelected()) { render(true); }
    else { patchOutputs(); }
    markDraftEdited();
  }
  /* [2027.01.01.8] .74 9번 — 2단계(목적별 분석) 진입 시 자동 최대화. 사용자가 직접 줄인 뒤에는 다시 강제하지 않는다(단일 헬퍼) */
  function deckAutoMaximize() {
    if (S._deckUserShrunk) return false;
    var card = document.querySelector("#infoModal .modal-card");
    if (!card || !card.classList.contains("deck-modal")) return false;
    if (!card.classList.contains("deck-max")) card.classList.add("deck-max");
    var mx = document.getElementById("btnFeasMax");
    if (mx) mx.textContent = "⤡ 원래 크기";
    try { if (S.viewer && typeof S.viewer.resize === "function") S.viewer.resize(); } catch (e) {}
    try { scheduleDeckPreviewFit(80); } catch (eF) {}
    return true;
  }
  function goStep2(purpose) {
    if (!purpose) return;
    if (S.D) {
      var ftt2 = feasibilityTypeOf(S.D);
      var allow2 = DeckCalc.purposesForTypeTarget(ftt2, S.target);
      if (allow2.indexOf(purpose) < 0) {
        toast("이 필지·대상자에는 '" + purposeLabel(purpose, S.D) + "' 목적을 쓸 수 없습니다.");
        return;
      }
      if (!S.purposes || S.purposes.indexOf(purpose) < 0) S.purposes = allow2.slice();
      if (S.D.hasPlan || S.D.planError || !pnuOf()) (S.purposes || []).forEach(function (k) { try { initPurpose(k); } catch (e) {} });
    }
    S.purpose = purpose; S.step = 2; S.tab = "purpose";
    S.floorSel = null; S.floorAll = true; S.accOpen = {}; S.accResetClosed = true;
    if (purpose === "remodel") { S.remodelView = "after"; }
    S.preview = { busy: false, ready: false, slidesHtml: "", err: "", capture: null, captureBefore: null, floorCapture: null, pages: 0 };
    destroyViewer();
    render(true);
    try { deckAutoMaximize(); } catch (eMax) {}
  }

  /* ══════════════════════════ 3D 신축 매스 뷰어 ══════════════════════════ */
  var VIEW3D = { az: 28, el: 24, dist: 88 };

  /* ── [2026.12.31.8] .54 2·3번 — 3D 뷰어 공통 헬퍼(단일 출처) ──
     · stageToolsHtml: 3D 캔버스 안 오른쪽 위 오버레이 툴바 — 위(3D 조감도) · 아래(3D 컷어웨이) · 리모델링이 같은 클래스/모양을 쓴다.
     · tipInlineHtml: 아코디언 헤더(<button>) 안에 들어가는 ? 버튼 — 중첩 <button> 금지라 span[role=button]. */
  function stageToolsHtml(inner, aria) {
    return '<div class="deck-stage-tools" role="group" aria-label="' + esc(aria || "3D 보기 도구") + '">' + inner + '</div>';
  }
  function tipInlineHtml(key, aria) {
    return '<span class="deck-tip-btn deck-tip-inline" role="button" tabindex="0" data-deck-tip="' + esc(key) + '" aria-label="' + esc(aria || "설명 보기") + '" aria-expanded="false">?</span>';
  }
  /* [2026.12.31.8] .54 2번 — 신축·리모델링 제목을 업계 표준 명칭 `3D 조감도`로 통일(아이콘 유지 · Three.js 배지·층수/연면적 제거 · 출처는 ? 툴팁) */
  function viewerTitleText(isRm) { return (isRm ? '🧰' : '🏗️') + ' 3D 조감도'; }

  function viewerHtml(remodel) {
    var isRm = !!remodel;
    var rmToggle = isRm ? ('<div class="deck-rm-views" id="deckRemodelViews" role="tablist" aria-label="리모델링 전후 비교">' +
      '<button type="button" role="tab" class="deck-3d-tool' + (S.remodelView === "before" ? " on" : "") + '" data-deck-rmview="before" aria-selected="' + (S.remodelView === "before" ? "true" : "false") + '">리모델링 전</button>' +
      '<button type="button" role="tab" class="deck-3d-tool' + (S.remodelView !== "before" ? " on" : "") + '" data-deck-rmview="after" aria-selected="' + (S.remodelView !== "before" ? "true" : "false") + '">리모델링 후</button>' +
      '</div>') : '';
    var viewTools = rmToggle +
      '<button type="button" class="deck-3d-tool" data-deck-view="front">정면</button>' +
      '<button type="button" class="deck-3d-tool on" data-deck-view="aerial">항공</button>' +
      '<button type="button" class="deck-3d-tool" data-deck-view="north">북측</button>' +
      '<button type="button" class="deck-3d-tool" data-deck-view="reset" title="시점 초기화">↺</button>' +
      '<button type="button" class="deck-3d-tool" data-deck-fs="3d" id="deck3dFsBtn" title="화면 전체로 보기">⤢ 전체 보기</button>' +
      '<button type="button" class="deck-3d-tool deck-fs-close" data-deck-fsclose="3d" style="display:none;">✕ 닫기(원래대로)</button>';
    return '<div class="deck-3d' + (isRm ? ' deck-3d-rm' : '') + '" id="deck3dBox">' +
      '<div class="deck-3d-head">' +
        '<div class="deck-3d-title">' + viewerTitleText(isRm) + tipInlineHtml("view3dSource", "3D 조감도 자료·사용 안내") + '</div>' +
      '</div>' +
      '<div class="deck-3d-stage" id="deck3dStage">' +
        '<canvas id="deck3dCanvas"></canvas>' +
        '<svg class="deck-3d-fallback-svg" id="deck3dSvg" aria-hidden="true"></svg>' +
        '<div class="deck-3d-overlay">' +
          '<span class="deck-3d-chip acc" id="deck3dChipCase"></span>' +
          '<span class="deck-3d-chip" id="deck3dChipSource">주변 건물 불러오는 중…</span>' +
          '<span class="deck-3d-chip gold" id="deck3dChipSetback" style="display:none;"></span>' +
          '<span class="deck-3d-chip red" id="deck3dChipCut" style="display:none;"></span>' +
          '<span class="deck-3d-chip acc" id="deck3dChipParking" style="display:none;"></span>' +
        '</div>' +
        stageToolsHtml(viewTools, "3D 조감도 시점") +
        '<span class="deck-3d-hint">드래그 회전 · 휠/핀치 줌 · 두 손가락 회전</span>' +
      '</div>' +
      '<div class="deck-3d-controls">' +
        '<label><input type="checkbox" id="deckSetbackToggle" checked> 🛡 일조권 사선제한</label>' +
        '<span class="deck-badge gray" id="deckSetbackBadge">제61조 제1항</span>' +
        '<label>☀ 태양 <select id="deckSolarSeason"><option value="winter">동지</option><option value="summer">하지</option></select></label>' +
        '<input type="range" id="deckSolarHour" min="9" max="15" step="0.5" value="12" aria-label="태양 시간대">' +
        '<span id="deckSolarReadout">12:00</span>' +
      '</div>' +
    '</div>';
  }

  function ensureThreeLoaded() {
    if (global.THREE) return Promise.resolve(global.THREE);
    if (ensureThreeLoaded._p) return ensureThreeLoaded._p;
    ensureThreeLoaded._p = new Promise(function (resolve) {
      var s = document.createElement("script");
      s.src = "/vendor/three.min.js?v=2027.01.02.9";
      s.async = true;
      var done = false;
      var fin = function (ok) { if (done) return; done = true; resolve(ok && global.THREE ? global.THREE : null); };
      s.onload = function () { fin(true); };
      s.onerror = function () { fin(false); };
      setTimeout(function () { fin(!!global.THREE); }, 3500);
      try { document.head.appendChild(s); } catch (e) { fin(false); }
    });
    return ensureThreeLoaded._p;
  }

  function toLocal(lat, lng, clat, clng) {
    var x = (Number(lng) - clng) * 111320 * Math.cos(clat * Math.PI / 180);
    var y = (Number(lat) - clat) * 111320;
    return [x, y];
  }
  function ringToLocal(ring, clat, clng) {
    var out = [];
    for (var i = 0; i < (ring || []).length; i++) {
      var p = ring[i];
      if (!p || p.length < 2) continue;
      var ll = toLocal(p[0], p[1], clat, clng);
      if (!isFinite(ll[0]) || !isFinite(ll[1])) continue;
      /* [2027.01.02.2] .89 8번 — 연속 중복점 제거(3D 압출 삼각분할의 안쪽 삼각형 아티팩트 예방) */
      if (out.length) {
        var pv = out[out.length - 1];
        if (Math.abs(pv[0] - ll[0]) < 0.005 && Math.abs(pv[1] - ll[1]) < 0.005) continue;
      }
      out.push(ll);
    }
    if (out.length >= 2) {
      var a = out[0], b = out[out.length - 1];
      if (Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01) out.pop();
    }
    return out;
  }
  function polyArea(pts) { return global.SitePlacementPlanner.Geom.polyArea(pts); }
  function polyCentroid(pts) { return global.SitePlacementPlanner.Geom.polyCentroid(pts); }
  function scalePoly(pts, about, factor) { return global.SitePlacementPlanner.Geom.scalePoly(pts, about, factor); }
  function shiftPoly(pts, dx, dy) { return global.SitePlacementPlanner.Geom.shiftPoly(pts, dx, dy); }
  /* [2026.12.31.9] .55 핫픽스 — 정북일조권 클리핑(클리핑 함수는 SitePlacementPlanner.Geom 단일 출처) */
  function clipPolyNorth(poly, maxY) { return global.SitePlacementPlanner.Geom.clipPolyNorth(poly, maxY); }

  function approxBlocksClient(lat, lng, radius, seedText) {
    /* 서버 폴백과 같은 ‘개략 주변 매스’ — 실명·주소 없음 */
    var seed = 0; var s = String(seedText || (lat + "," + lng));
    for (var i = 0; i < s.length; i++) seed = (seed * 31 + s.charCodeAt(i)) % 2147483647;
    var rnd = function () { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    var out = [];
    var rEff = Math.max(40, radius || 80);
    for (var k = 0; k < 16; k++) {
      var ang = (k / 16) * Math.PI * 2 + (rnd() - 0.5) * 0.36;
      var dist = rEff * (0.30 + rnd() * 0.62);
      var cl = lat + (dist * Math.cos(ang)) / 111320;
      var cg = lng + (dist * Math.sin(ang)) / (111320 * Math.cos(lat * Math.PI / 180));
      var w = 7 + rnd() * 7, d = 7 + rnd() * 7, rot = (rnd() - 0.5) * 0.7;
      var h = [7, 10, 13, 16, 20, 24][Math.floor(rnd() * 6)] + (rnd() - 0.5) * 3;
      var corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
      var ring = corners.map(function (c) {
        var rx = c[0] * Math.cos(rot) - c[1] * Math.sin(rot), ry = c[0] * Math.sin(rot) + c[1] * Math.cos(rot);
        return [cl + ry / 111320, cg + rx / (111320 * Math.cos(cl * Math.PI / 180))];
      });
      out.push({ id: "ca-" + k, name: "", purps: "", height_m: Math.round(h * 10) / 10, height_source: "approx", floors: Math.max(1, Math.round(h / 3.3)), polygons: [[ring]], approx: true });
    }
    return out;
  }

  function rebuildSlabPolys(D, base, inputs) {
    /* 대상 필지 신축 건물의 층별 슬라브 폴리곤(로컬 m) — 건폐율×층수 + 일조권 사선제한
       [2026.12.29.5] 용도별 현실 층고(1층 4.2m + 기준층 3.6m 등) · 1층 필로티 +0.6m · 층별 실제 높이 반영 */
    var page = S.viewer && S.viewer.geom;
    if (!page) return { slabs: [], removed: 0, setbackApplies: false, totalH: 0, parking: null };
    var pp = DeckCalc.parkingPlan(D, base, inputs || {});
    var floors = pp.floors;
    var fh = pp.floorHeightM, firstH = pp.firstFloorH;
    var mode = pp.mode;
    /* [2026.12.30.9] .44 — 2번: 최대 용적률 고정 방식의 층당 바닥면적(1층)으로 3D 매스 확대 — 층수를 올리면 매스가 가늘어진다 */
    var targetArea = Number(pp.footprintM2 || base.footprintM2 || (D.maxFootprintM2 || 0)) || 0;
    var parcel = page.parcelPoly;
    var northY = page.northY;
    var foot;
    /* [2026.12.31.7] .53 7번 — SitePlacementPlanner 배치 정석화
       ① 건축법 제58조·시행령 제80조의2 [별표 2] 대지 안의 공지 이격(지자체 조례 — 인접 경계·건축선 구분)
       ② 정북일조권 우선 남측 배치(북측 경계에서 최대한 멀리) → 10~17m → 5m 후퇴 손실 최소화
       ③ 남는 실제 마당에 2.5m×5.0m 주차칸 실배치(옥외) → 안 되면 필로티 → 기계식 → 지하 자동 전환 */
    var splant = null, splanner = null;
    try {
      var estH = 0;
      for (var ei = 0; ei < floors; ei++) estH += (pp.floorHeights && pp.floorHeights[ei]) ? pp.floorHeights[ei] : (ei === 0 ? firstH : fh);
      splanner = _sitePlanner(D, targetArea, { parcel: parcel, roads: (page.roads || []).concat(page.roadLines || []), heightM: estH, useKey: base.useKey });
      if (splanner) splant = splanner.plan();
    } catch (ePlant) { splanner = null; splant = null; }
    if (splant && splant.foot && splant.foot.length >= 3) {
      foot = splant.foot;
    } else if (parcel && parcel.length >= 3) {
      var c = polyCentroid(parcel);
      var area = polyArea(parcel);
      var factor = targetArea > 0 && area > 0 ? Math.sqrt(targetArea / area) : 0.85;
      factor = Math.max(0.25, Math.min(0.98, factor));
      foot = scalePoly(parcel, c, factor);
      /* 건물 북쪽 면이 정북 경계에서 1.5m 이상 떠 있도록 살짝 남쪽으로 */
      var maxY = Math.max.apply(null, foot.map(function (p) { return p[1]; }));
      if (northY - maxY < 1.5) foot = shiftPoly(foot, 0, -(1.5 - (northY - maxY)));
    } else {
      var side = Math.max(4, Math.sqrt(Math.max(1, targetArea || 100)));
      foot = [[-side / 2, -side / 2], [side / 2, -side / 2], [side / 2, side / 2], [-side / 2, side / 2]];
      northY = side / 2 + 1.5;
    }
    var applySetback = !!inputs.setbackOn && DeckCalc.zoneAppliesSetback(D.zone);
    var slabs = [], removed = 0;
    var footNorth = Math.max.apply(null, foot.map(function (p) { return p[1]; }));
    var gap = Math.max(0, northY - footNorth);
    var z = 0;
    for (var i = 0; i < floors; i++) {
      var h = (pp.floorHeights && pp.floorHeights[i]) ? pp.floorHeights[i] : (i === 0 ? firstH : fh);
      var z0 = z, hTop = z + h;
      z = hTop;
      var poly = foot;
      if (applySetback) {
        var req = DeckCalc.setbackRequired(hTop, D.zone, D).required_m;
        var maxAllowedY = northY - req;
        poly = clipPolyNorth(foot, maxAllowedY);
        if (poly.length < 3 || polyArea(poly) < 0.5) { removed += 1; continue; }
      }
      slabs.push({ index: i, z0: z0, z1: hTop, poly: poly, height: h, setback: applySetback });
    }
    /* ══ [2026.12.31.14] .60 10번 — 지하1층 상가·근생은 지하가 있는 유형(상가·상가주택·오피스텔)에서만 ══
       계산(calcRebuild) · 3D 슬래브(rebuildSlabPolys) · 라벨이 모두 이 함수 하나만 본다.
       다가구·다세대 등 지하가 없는 유형이거나 체크가 해제된 경우 3D 지하 박스·라벨·주차 P 를 완전히 그리지 않는다. */
    if (pp && basementShopActive(inputs, D, base, pp)) {
      var b1h = DeckCalc.B1_HEIGHT_M || 3.6;
      slabs.unshift({ index: -2, z0: -b1h, z1: 0, poly: foot, height: b1h, setback: false, basement: true });
    }
    return {
      slabs: slabs, removed: removed, setbackApplies: DeckCalc.zoneAppliesSetback(D.zone), gap: gap,
      foot: foot, parcelPoly: parcel, totalH: z, floorHeightM: fh, firstFloorH: firstH,
      mode: mode, pilotis: isPilotisMode(mode), parking: pp,
      hybrid: (pp && pp.hybrid) || null,
      placement: splant, planner: splanner,
    };
  }

  /* ══ [2026.12.31.14] .60 10번 — 지하1층 상가·근생 표시 단일 조건 ══
     · 체크(inputs.basementShop) ON  ·  상업·준주거/근생 허용(basementShopAllowed)
     · 지하를 설계하는 유형(상가·상가주택·오피스텔 — 다가구·다세대 제외)  ·  지하주차장 모드가 아님 */
  function basementShopTypeOk(base) {
    var useKey = String((base && base.useKey) || "");
    return ["shophouse", "officetel"].indexOf(useKey) >= 0;
  }
  function basementShopPolicy(D, base) {
    var a = basementShopAllowed(D || {});
    if (!basementShopTypeOk(base)) {
      return { ok: false, zoneOk: a.zoneOk, actOk: a.actOk, reason: "다가구·다세대 등 주택 유형은 지하1층 상가·근생 미적용(상가·상가주택·오피스텔만)" };
    }
    return a;
  }
  function basementShopActive(inputs, D, base, pp) {
    if (!inputs || !inputs.basementShop) return false;
    if (!basementShopAllowed(D || {}).ok) return false;
    if (!basementShopTypeOk(base)) return false;
    if (pp && pp.mode === "underground") return false;
    return true;
  }
  /* ── [2026.12.29.7] 리모델링 · 수직증축 슬래브 (기존 층 + 증축 층) ── */
  function remodelSlabPolys(D, inputs) {
    var page = S.viewer && S.viewer.geom;
    if (!page) return { slabs: [], removed: 0, setbackApplies: false, totalH: 0, parking: null, remodel: true };
    var r = DeckCalc.calcRemodel(inputs || {}, D);
    var existingFloors = Math.max(1, r.existingFloors);
    var view = S.remodelView === "before" ? "before" : "after";
    var addFloors = view === "after" ? r.addFloors : 0;
    var parcel = page.parcelPoly;
    var northY = page.northY;
    var floorAreaM2 = (r.areaPyeong * PY) / existingFloors;
    var foot;
    /* 대상 건물이 주변 건물 데이터에 있으면 그 윤곽(필지 안에 중심이 있는 건물)을 기존 건물 발자국으로 사용 */
    var hitBld = null;
    var blds = (page.buildings || []);
    if (parcel && parcel.length >= 3) {
      for (var bi = 0; bi < blds.length; bi++) {
        var br = blds[bi] && blds[bi].ring;
        if (!br || br.length < 3) continue;
        var bc = polyCentroid(br);
        if (pointInPoly(bc[0], bc[1], parcel)) { hitBld = br; break; }
      }
    }
    if (hitBld) {
      foot = hitBld.slice();
    } else if (parcel && parcel.length >= 3) {
      var cen = polyCentroid(parcel);
      var area = polyArea(parcel);
      var factor = floorAreaM2 > 0 && area > 0 ? Math.sqrt(floorAreaM2 / area) : 0.6;
      factor = Math.max(0.25, Math.min(0.92, factor));
      foot = scalePoly(parcel, cen, factor);
      var maxY = Math.max.apply(null, foot.map(function (p) { return p[1]; }));
      if (northY - maxY < 1.5) foot = shiftPoly(foot, 0, -(1.5 - (northY - maxY)));
    } else {
      var side = Math.max(4, Math.sqrt(Math.max(1, floorAreaM2 || 100)));
      foot = [[-side / 2, -side / 2], [side / 2, -side / 2], [side / 2, side / 2], [-side / 2, side / 2]];
      northY = side / 2 + 1.5;
    }
    /* ══ [2027.01.01.4] .70 — 대상 건물만 건축물대장 실제 건축면적 비율로 스케일 보정(건폐율)
       · 주변 건물은 VWorld 실데이터 그대로 두고, 대상 건물 윤곽(또는 필지 축소본)을 건축면적(archArea)에 맞춘다.
       · 예: 사직동 98-8 건축면적 134.1㎡ ÷ 대지 226.5㎡ = 59.2% → 남는 공터 40.8%가 3D 화면에 보인다. */
    /* [2027.01.01.18] .84 6번 — 다동이면 모든 동 건축면적 합계로 대상 발자국 전체를 맞춘다 */
    var _archArea = bldArchArea(D);
    var _landArea = Number(D && D.landAreaM2) || 0;
    var _targetFoot = _archArea > 0 ? _archArea : (_landArea > 0 ? floorAreaM2 : 0);
    var _footArea = polyArea(foot);
    if (_targetFoot > 0 && _footArea > 0) {
      var _scale70 = Math.sqrt(_targetFoot / _footArea);
      _scale70 = Math.max(0.2, Math.min(1.2, _scale70));
      if (Math.abs(_scale70 - 1) > 0.005) {
        /* [2027.01.01.5] .71 — 중심 축소로 건물이 땅 한가운데 둥둥 떠 보이던 문제 → 도로변(남쪽·minY 엣지)을 기준점으로 축소.
           남쪽(전면)은 그 자리에 붙어 있고 줄어든 만큼의 공터(예: 40.8%)가 뒤쪽(북쪽)에 보인다. */
        var _minYF70 = Math.min.apply(null, foot.map(function (p) { return p[1]; }));
        var _maxYF70 = Math.max.apply(null, foot.map(function (p) { return p[1]; }));
        var _south70 = foot.filter(function (p) { return p[1] <= _minYF70 + Math.max(0.01, (_maxYF70 - _minYF70) * 0.2); });
        var _ax70 = 0, _ay70 = _minYF70;
        if (_south70.length) { _south70.forEach(function (p) { _ax70 += p[0]; }); _ax70 = _ax70 / _south70.length; }
        else { _ax70 = polyCentroid(foot)[0]; }
        foot = scalePoly(foot, [_ax70, _ay70], _scale70);
      }
    }
    if (parcel && parcel.length >= 3) {
      var _maxY70 = Math.max.apply(null, foot.map(function (p) { return p[1]; }));
      if (northY - _maxY70 < 1.5) foot = shiftPoly(foot, 0, -(1.5 - (northY - _maxY70)));
    }
    var applySetback = !(inputs && inputs.setbackOn === false) && DeckCalc.zoneAppliesSetback(D.zone);
    var slabs = [], removed = 0, z = 0;
    /* [2026.12.30.7] .42 — 13번: 층별 용도(상가/주택/오피스텔) 드롭다운 변경을 3D 층고·색에도 즉시 반영 */
    var spE = FLOOR_USE_SPECS[DeckCalc.remodelUseAt(D, inputs, 0)] || FLOOR_USE_SPECS["주택"];
    var useA = DeckCalc.remodelUseAt(D, inputs, existingFloors);
    var spA = FLOOR_USE_SPECS[useA] || FLOOR_USE_SPECS["주택"];
    /* ══ [2027.01.01.18] .84 6번 — 통건물 다동(2동 이상) 3D 조감도: 필지 안 모든 동을 표시 ══
       · 각 동 = 그 동 건축면적 비중만큼 발자국을 나눈 폴리곤 + 그 동 건축물대장 지상 층수만큼 층 쌓기
       · 합정동 52: A동 320.92㎡(71.6%) 3층 + B동 127.1㎡(28.4%) 1층 — 두 동을 함께 그린다 */
    var _mdDongs = bldDongs(D);
    var _multi3d = _mdDongs.length >= 2;
    var _dnPolys = [], _dnMetas = [], _dongsOut = [];
    /* ══ [2027.01.02.1] .88 5번 — 리모델링 3D(전·후): 대상 필지 건물의 실제 외곽 폴리곤(VWorld target_buildings)으로 그린다 ══
       · 위성사진상 실제 위치·모양(예: 합정동 52 서쪽 L자 A동 · 가운데 마당 · 동쪽 B동) 그대로, 수직증축 층은 그 외곽 위로 올린다.
       · 실제 외곽을 못 받은 필지(키 없음·자료 없음·동 수보다 외곽이 적음)만 기존 축소 도형으로 폴백한다. */
    var _realTb = ((page.targetBuildings || []).filter(function (t) { return t && t.ring && t.ring.length >= 3; })).slice()
      .sort(function (a, b) { return polyArea(b.ring) - polyArea(a.ring); });
    var _realNeed = _multi3d ? _mdDongs.length : 1;
    var _useReal = _realTb.length >= _realNeed;
    if (_useReal) {
      var _realPairs = [];
      if (_multi3d) {
        /* [2027.01.02.2] .89 8번 — 동 ↔ 실제 외곽 짝짓기: 큰 것끼리 순번대신 ‘건축면적과 가장 비슷한 외곽’을 고른다.
           (외곽이 한 동 더 많거나 작은 부속이 섞여도 A동·B동이 그 동 자리에 그대로 간다) */
        var _dOrder = _mdDongs.map(function (d, i) { return i; }).sort(function (a, b) {
          return ((Number(_mdDongs[b].arch_area) || Number(_mdDongs[b].total_area) || 0) - (Number(_mdDongs[a].arch_area) || Number(_mdDongs[a].total_area) || 0));
        });
        var _usedReal = {};
        for (var _ri = 0; _ri < _dOrder.length; _ri++) {
          var _ddi = _dOrder[_ri], _dd = _mdDongs[_ddi];
          var _wantA = Number(_dd.arch_area) || Number(_dd.total_area) || 0;
          var _bestJ = -1, _bestDiff = Infinity;
          for (var _cj = 0; _cj < _realTb.length; _cj++) {
            if (_usedReal[_cj]) continue;
            var _pa = polyArea(_realTb[_cj].ring);
            var _df = _wantA > 0 ? Math.abs(_pa - _wantA) / _wantA : _cj;
            if (_bestJ < 0 || _df < _bestDiff) { _bestJ = _cj; _bestDiff = _df; }
          }
          if (_bestJ < 0) _bestJ = Math.min(_ri, _realTb.length - 1);
          _usedReal[_bestJ] = 1;
          _realPairs.push({ dongIdx: _ddi, meta: { name: _dd.name || ((_ddi + 1) + "동"), mainPurps: _dd.main_purps || "", gf: Math.max(1, Math.round(Number(_dd.grnd_flr) || 1)), uf: Math.max(0, Math.round(Number(_dd.ugrnd_flr) || 0)), totalArea: Number(_dd.total_area) || 0, archArea: Number(_dd.arch_area) || 0 }, poly: _realTb[_bestJ].ring.slice() });
        }
      } else {
        _realPairs.push({ dongIdx: 0, meta: { name: (D && D.bld && D.bld.dong_name) || "", mainPurps: (D && D.bld && D.bld.mainPurps) || "", gf: existingFloors, uf: Number(D && D.bld && D.bld.ugrndFlr) || 0, totalArea: Number(D && D.bld && D.bld.totArea) || 0, archArea: Number(D && D.bld && D.bld.archArea) || 0 }, poly: _realTb[0].ring.slice() });
      }
      var _mainReal = _realPairs[0];
      var _zReal = 0, _zRealMain = 0;
      for (var _pi = 0; _pi < _realPairs.length; _pi++) {
        var _pr = _realPairs[_pi], _zD = 0;
        for (var _fi = 0; _fi < _pr.meta.gf; _fi++) {
          var _useR = DeckCalc.remodelUseAt(D, inputs, _fi);
          var _spR = FLOOR_USE_SPECS[_useR] || FLOOR_USE_SPECS["주택"];
          var _hR = _fi === 0 ? _spR.firstH : _spR.typicalH;
          var _z0R = _zD; _zD += _hR;
          slabs.push({ index: _fi, z0: _z0R, z1: _zD, poly: _pr.poly, height: _hR, added: false, setback: false, use: _useR, dongIdx: _pr.dongIdx, dongName: _pr.meta.name });
        }
        _dongsOut.push({ index: _pr.dongIdx, name: _pr.meta.name, mainPurps: _pr.meta.mainPurps, poly: _pr.poly, groundFloors: _pr.meta.gf, height: _zD, totalArea: _pr.meta.totalArea, archArea: _pr.meta.archArea, z1: _zD, real: true });
        if (_pr === _mainReal) _zRealMain = _zD;
        if (_zD > _zReal) _zReal = _zD;
      }
      /* 수직증축 층 — 주건축물의 실제 외곽 위로 층만 올린다 */
      var _zA = _zRealMain;
      for (var _aj = 0; _aj < addFloors; _aj++) {
        var _useAj0 = DeckCalc.remodelUseAt(D, inputs, existingFloors + _aj);
        var _spAj0 = FLOOR_USE_SPECS[_useAj0] || FLOOR_USE_SPECS["주택"];
        var _hAj0 = _spAj0.typicalH, _z0Aj0 = _zA, _z1Aj0 = _zA + _hAj0; _zA = _z1Aj0;
        var _polyAj0 = _mainReal.poly;
        if (applySetback) {
          var _reqAj0 = DeckCalc.setbackRequired(_z1Aj0, D.zone, D).required_m;
          var _clipAj0 = clipPolyNorth(_polyAj0, northY - _reqAj0);
          if (_clipAj0.length >= 3 && polyArea(_clipAj0) >= 0.5) _polyAj0 = _clipAj0; else { removed += 1; continue; }
          slabs.push({ index: existingFloors + _aj, z0: _z0Aj0, z1: _z1Aj0, poly: _polyAj0, height: _hAj0, added: true, setback: applySetback, use: _useAj0, dongIdx: _mainReal.dongIdx, dongName: _mainReal.meta.name });
        } else {
          slabs.push({ index: existingFloors + _aj, z0: _z0Aj0, z1: _z1Aj0, poly: _polyAj0, height: _hAj0, added: true, setback: applySetback, use: _useAj0, dongIdx: _mainReal.dongIdx, dongName: _mainReal.meta.name });
        }
      }
      if (_zA > _zReal) _zReal = _zA;
      z = _zReal;
      foot = _mainReal.poly;
      _dnPolys = _realPairs.map(function (x) { return x.poly; });
      _dnMetas = _realPairs.map(function (x) { return x.meta; });
      _dongsOut.sort(function (a, b) { return a.index - b.index; });
    } else if (_multi3d) {
      var _bbF = polyBBox(foot), _wF = _bbF.maxX - _bbF.minX;
      var _clipX = function (poly, x0, x1) {
        function clipOne(polyIn, keepMin) {
          var outp = [];
          for (var ci = 0; ci < polyIn.length; ci++) {
            var A = polyIn[ci], B = polyIn[(ci + 1) % polyIn.length];
            var ain = keepMin ? (A[0] >= x0 - 1e-9) : (A[0] <= x1 + 1e-9);
            var bin = keepMin ? (B[0] >= x0 - 1e-9) : (B[0] <= x1 + 1e-9);
            if (ain) outp.push(A);
            if (ain !== bin) {
              var xT = keepMin ? x0 : x1;
              var tt = (xT - A[0]) / ((B[0] - A[0]) || 1e-9);
              outp.push([xT, A[1] + (B[1] - A[1]) * tt]);
            }
          }
          return outp;
        }
        var p1 = clipOne(poly, true); if (p1.length < 3) return [];
        var p2 = clipOne(p1, false); return p2.length >= 3 ? p2 : [];
      };
      var _wSum = 0;
      _mdDongs.forEach(function (d0) { _wSum += (Number(d0.arch_area) || 0) > 0 ? Number(d0.arch_area) : (Number(d0.total_area) || 0); });
      var _accW = 0;
      for (var di = 0; di < _mdDongs.length; di++) {
        var dd0 = _mdDongs[di];
        var w0 = (Number(dd0.arch_area) || 0) > 0 ? Number(dd0.arch_area) : (Number(dd0.total_area) || 0);
        var xa = _bbF.minX + _wF * (_accW / (_wSum || 1)), xb = _bbF.minX + _wF * ((_accW + w0) / (_wSum || 1));
        _accW += w0;
        var pp0 = _clipX(foot, xa, xb);
        if (pp0.length < 3 || polyArea(pp0) < 1) {
          var _cy0 = foot.reduce(function (s1, p1) { return s1 + p1[1]; }, 0) / Math.max(1, foot.length);
          pp0 = scalePoly(foot, [xa + (xb - xa) / 2, _cy0], 0.9);
        }
        _dnPolys.push(pp0);
        _dnMetas.push({ name: dd0.name || ((di + 1) + "동"), mainPurps: dd0.main_purps || "", gf: Math.max(1, Math.round(Number(dd0.grnd_flr) || 1)), uf: Math.max(0, Math.round(Number(dd0.ugrnd_flr) || 0)), totalArea: Number(dd0.total_area) || 0, archArea: Number(dd0.arch_area) || 0 });
      }
      var _zMax = 0;
      for (var dk = 0; dk < _dnMetas.length; dk++) {
        var dm = _dnMetas[dk], zD = 0;
        for (var fi = 0; fi < dm.gf; fi++) {
          var useDi = DeckCalc.remodelUseAt(D, inputs, fi);
          var spDi = FLOOR_USE_SPECS[useDi] || FLOOR_USE_SPECS["주택"];
          var hDi = fi === 0 ? spDi.firstH : spDi.typicalH;
          var z0Di = zD; zD += hDi;
          slabs.push({ index: fi, z0: z0Di, z1: zD, poly: _dnPolys[dk], height: hDi, added: false, setback: false, use: useDi, dongIdx: dk, dongName: dm.name });
        }
        _dongsOut.push({ index: dk, name: dm.name, mainPurps: dm.mainPurps, poly: _dnPolys[dk], groundFloors: dm.gf, height: zD, totalArea: dm.totalArea, archArea: dm.archArea, z1: zD });
        if (zD > _zMax) _zMax = zD;
      }
      /* 증축 층은 대표 동(가장 큰 0번 동)에 얹는다 */
      var zA = _dongsOut[0].z1;
      for (var j = 0; j < addFloors; j++) {
        var useAj = DeckCalc.remodelUseAt(D, inputs, existingFloors + j);
        var spAj = FLOOR_USE_SPECS[useAj] || FLOOR_USE_SPECS["주택"];
        var hA = spAj.typicalH, z0A = zA, hTopA = zA + hA; zA = hTopA;
        var polyA0 = _dnPolys[0];
        if (applySetback) {
          var reqA0 = DeckCalc.setbackRequired(hTopA, D.zone, D).required_m;
          var clipped0 = clipPolyNorth(polyA0, northY - reqA0);
          if (clipped0.length >= 3 && polyArea(clipped0) >= 0.5) polyA0 = clipped0; else { removed += 1; continue; }
        }
        slabs.push({ index: existingFloors + j, z0: z0A, z1: hTopA, poly: polyA0, height: hA, added: true, setback: applySetback, use: useAj, dongIdx: 0, dongName: _dongsOut[0].name });
      }
      if (zA > _zMax) _zMax = zA;
      z = _zMax;
    } else {
      for (var i = 0; i < existingFloors; i++) {
        var useEi = DeckCalc.remodelUseAt(D, inputs, i);
        var spEi = FLOOR_USE_SPECS[useEi] || FLOOR_USE_SPECS["주택"];
        var hE = i === 0 ? spEi.firstH : spEi.typicalH;
        var z0E = z; z += hE;
        slabs.push({ index: i, z0: z0E, z1: z, poly: foot, height: hE, added: false, setback: false, use: useEi });
      }
      for (var j1 = 0; j1 < addFloors; j1++) {
        var useAj1 = DeckCalc.remodelUseAt(D, inputs, existingFloors + j1);
        var spAj1 = FLOOR_USE_SPECS[useAj1] || FLOOR_USE_SPECS["주택"];
        var hA1 = spAj1.typicalH;
        var z0A1 = z, hTopA1 = z + hA1;
        z = hTopA1;
        var polyA = foot;
        if (applySetback) {
          var reqA = DeckCalc.setbackRequired(hTopA1, D.zone, D).required_m;
          var maxAllowedY = northY - reqA;
          var clipped = clipPolyNorth(foot, maxAllowedY);
          if (clipped.length >= 3 && polyArea(clipped) >= 0.5) polyA = clipped;
          else { removed += 1; continue; }
        }
        slabs.push({ index: existingFloors + j1, z0: z0A1, z1: hTopA1, poly: polyA, height: hA1, added: true, setback: applySetback, use: useAj1 });
      }
      _dongsOut.push({ index: 0, name: (D && D.bld && D.bld.dong_name) || "", poly: foot, groundFloors: existingFloors, height: z, totalArea: Number(D && D.bld && D.bld.totArea) || 0, archArea: Number(D && D.bld && D.bld.archArea) || 0, z1: z });
    }
    return {
      slabs: slabs, removed: removed, setbackApplies: DeckCalc.zoneAppliesSetback(D.zone),
      gap: Math.max(0, northY - Math.max.apply(null, foot.map(function (p) { return p[1]; }))),
      foot: foot, parcelPoly: parcel, totalH: z, floorHeightM: spA.typicalH, firstFloorH: spE.firstH,
      mode: "none", pilotis: false, parking: null, remodel: true,
      existingFloors: existingFloors, addFloors: addFloors, view: view, r: r,
      multiDong: _multi3d, dongs: _dongsOut,
    };
  }

  /* ── [2026.12.29.5] 주차면 배치 기하 (로컬 m) — 옥외/필로티/지하/기계식 ── */
  function pointInPoly(x, y, poly) { return global.SitePlacementPlanner.Geom.pointInPoly(x, y, poly); }
  function rectCorners(cx, cy, ang, w, d) { return global.SitePlacementPlanner.Geom.rectCorners(cx, cy, ang, w, d); }
  function rectHitsPoly(cx, cy, ang, w, d, poly) { return global.SitePlacementPlanner.Geom.rectHitsPoly(cx, cy, ang, w, d, poly); }
  function polyBBox(poly) { return global.SitePlacementPlanner.Geom.polyBBox(poly); }
  /* [2026.12.30.4] .39 — 3D 컷어웨이 정렬용 기하 헬퍼: 건물(대지·건물 폴리곤)의 가장 긴 변 각도와 로컬 좌표(u=긴 변, v=직각) */
  /* [2026.12.31.11] .57 — 3D 조감도·층별 컷어웨이·부분 필로티 주차칸 정렬 각도 = SitePlacementPlanner.Geom.dominantEdgeAngle 단일 출처
     (예전 도로 방향(front) 벡터 기준 → 벽면과 어긋나 주차칸이 대각선으로 돌아가던 문제 수정) */
  function polyLongestEdgeAngle(poly) {
    return global.SitePlacementPlanner.Geom.dominantEdgeAngle(poly);
  }
  function polyLocalProject(poly, cen, ang) {
    var cs = Math.cos(ang), sn = Math.sin(ang);
    var uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    (poly || []).forEach(function (p) {
      var dx = p[0] - cen[0], dy = p[1] - cen[1];
      var u = dx * cs + dy * sn, v = -dx * sn + dy * cs;
      uMin = Math.min(uMin, u); uMax = Math.max(uMax, u); vMin = Math.min(vMin, v); vMax = Math.max(vMax, v);
    });
    return { uMin: uMin, uMax: uMax, vMin: vMin, vMax: vMax, w: uMax - uMin, h: vMax - vMin };
  }
  function localToWorld(cen, ang, u, v) {
    var cs = Math.cos(ang), sn = Math.sin(ang);
    return [cen[0] + u * cs - v * sn, cen[1] + u * sn + v * cs];
  }
  function localRectPoly(cen, ang, cu, cv, w, d) {
    return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(function (pt) {
      return localToWorld(cen, ang, cu + pt[0], cv + pt[1]);
    });
  }
  /* 용도별 간략 내부 단면 계획(건물 각도 정렬):
     상가 = 오픈 홀 + 기둥 + 코어/화장실 · 주택(다가구·다세대) = 세대 경계 칸막이 + 방/거실 구획 · 오피스텔 = 중앙 복도 + 소형 호실 칸막이 */
  /* [2027.01.01.12] .78 3번 — 컷어웨이 호실 번호 단일 헬퍼: 2층 1번째 → `201호`, 5층 → `501호` … 10호 이상은 그대로(2층 10번째 → `210호`) */
  function roomNumberText(floorNo, idx) {
    var n = idx + 1, fl = Math.max(0, Math.round(Number(floorNo) || 0));
    return String(fl) + (n < 10 ? "0" + n : String(n)) + "호";
  }
  function floorNoFromLabel(label) { var m = String(label == null ? "" : label).match(/(\d+)/); return m ? Number(m[1]) : 0; }
  /* [2027.01.01.12] .78 3번 — opts.units: 다세대·다가구 실제 층당 세대 수(households.perFloor)로 호실 칸을 나눈다.
     값이 없으면(상가주택 등) 기존 면적 휴리스틱 유지. opts.floorNo > 0 이면 호실 번호 라벨(roomLabels)을 만든다. */
  function floorCutawayPlan(poly, cen, ang, use, core, opts) {
    use = floorUseCat(use);   /* [2027.01.01.4] .70 — 세부 용도는 상가 배치 */
    var lp = polyLocalProject(poly, cen, ang);
    var plan = { lp: lp, walls: [], cols: [], boxes: [] };
    var u0 = lp.uMin, u1 = lp.uMax, v0 = lp.vMin, v1 = lp.vMax, W = lp.w, H = lp.h;
    var uC = (u0 + u1) / 2, vC = (v0 + v1) / 2;
    var inCore = function (u, v) { return Math.abs(u - core.u) < core.w / 2 + 0.35 && Math.abs(v - core.v) < core.d / 2 + 0.35; };
    if (use === "상가") {
      var step = 4.2;
      for (var uu = u0 + step * 0.5; uu <= u1; uu += step) {
        for (var vv = v0 + step * 0.5; vv <= v1; vv += step) {
          if (inCore(uu, vv)) continue;
          var wp = localToWorld(cen, ang, uu, vv);
          if (!pointInPoly(wp[0], wp[1], poly)) continue;
          plan.cols.push({ u: uu, v: vv, w: 0.42, d: 0.42, h: 2.2 });
        }
      }
      var bw = Math.min(2.6, W * 0.24), bd = Math.min(1.8, H * 0.22);
      var bu = core.u, bv = core.v - (core.d / 2 + bd / 2 + 0.25);
      if (bv - bd / 2 > v0 + 0.2) {
        var bp = localToWorld(cen, ang, bu, bv);
        if (pointInPoly(bp[0], bp[1], poly)) plan.boxes.push({ u: bu, v: bv, w: bw, d: bd, h: 2.05, kind: "restroom", label: "화장실" });
      }
    } else if (use === "주택") {
      var area = polyArea(poly);
      var hhUnits = (opts && Number(opts.units) > 0) ? Math.max(1, Math.min(20, Math.round(Number(opts.units)))) : 0;
      var units = hhUnits > 0 ? hhUnits : Math.max(2, Math.min(8, Math.round(area / 55)));
      for (var k = 1; k < units; k++) {
        var uD = u0 + W * k / units;
        plan.walls.push({ u0: uD, v0: v0 + 0.15, u1: uD, v1: v1 - 0.15, h: 1.4 });
      }
      for (var k2 = 0; k2 < units; k2++) {
        var uM = u0 + W * (k2 + 0.5) / units;
        if (inCore(uM, vC)) continue;
        plan.walls.push({ u0: uM, v0: vC, u1: uM, v1: v1 - 0.15, h: 1.1 });
      }
      plan.units = units;
      plan.unitSource = hhUnits > 0 ? "households" : "area";
      plan.roomLabels = [];
      if (hhUnits > 0 && opts && Number(opts.floorNo) > 0) {
        var flNo = Number(opts.floorNo);
        for (var k3 = 0; k3 < units; k3++) {
          var uM3 = u0 + W * (k3 + 0.5) / units;
          /* 호실 칸 중 실제 건물 안이면서 코어(계단·EL)를 피하는 자리 — 가운데 → 아래 → 위 → 좌우 미세 이동 */
          var cands = [[uM3, vC], [uM3, v0 + (vC - v0) * 0.5], [uM3, vC + (v1 - vC) * 0.5],
            [uM3 - (W / units) * 0.2, vC], [uM3 + (W / units) * 0.2, vC], [uM3, v0 + (v1 - v0) * 0.25], [uM3, v0 + (v1 - v0) * 0.72]];
          var chosen = null;
          for (var ci = 0; ci < cands.length; ci++) {
            var cq = cands[ci];
            var wp3 = localToWorld(cen, ang, cq[0], cq[1]);
            if (!pointInPoly(wp3[0], wp3[1], poly)) continue;
            if (inCore(cq[0], cq[1])) continue;
            chosen = cq; break;
          }
          if (chosen) plan.roomLabels.push({ index: k3, u: chosen[0], v: chosen[1], text: roomNumberText(flNo, k3) });
        }
      }
    } else if (use === "오피스텔") {
      var cw2 = 1.6;
      var vc0 = vC - cw2 / 2, vc1 = vC + cw2 / 2;
      plan.walls.push({ u0: u0 + 0.15, v0: vc0, u1: u1 - 0.15, v1: vc0, h: 1.35 });
      plan.walls.push({ u0: u0 + 0.15, v0: vc1, u1: u1 - 0.15, v1: vc1, h: 1.35 });
      var roomW = 3.4;
      for (var uR = u0 + roomW; uR < u1 - 0.3; uR += roomW) {
        if (!inCore(uR, vc0)) plan.walls.push({ u0: uR, v0: v0 + 0.15, u1: uR, v1: vc0, h: 1.2 });
        if (!inCore(uR, vc1)) plan.walls.push({ u0: uR, v0: vc1, u1: uR, v1: v1 - 0.15, h: 1.2 });
      }
      plan.corridorW = cw2;
    }
    return plan;
  }
  /* [2026.12.30.7] .42 — 8번: 회전 사각형 겹침(SAT) — 주차칸 후보끼리 실제로 겹치지 않게 */
  function obbOverlap(a, b) { return global.SitePlacementPlanner.Geom.obbOverlap(a, b); }
  /* [2026.12.30.7] .42 — 8번: 건물 외벽을 따라 최대한 주차칸 배치 — 0°/90° 두 방향 · 위상 2×2 · 건물 경계에 가까운 순 */
  function stallsInside(areaPoly, blockedPoly, ang, maxCount) {
    return global.SitePlacementPlanner.Geom.packStalls(areaPoly, blockedPoly, ang, maxCount, { stallW: PARKING_W(), stallD: PARKING_D(), aisle: 5.6 });
  }
  function PARKING_W() { return DeckCalc.PARKING_STALL_W; }
  function PARKING_D() { return DeckCalc.PARKING_STALL_D; }
  /* ══ [2027.01.01.11] .77 — 1층 필로티·옥외 주차 "실제 배치" 단일 출처(항공 3D · 1층 컷어웨이 공용) ══
     ParkingSiteLayout(modules/parking_site_layout.js) 에 단 한 번 계산을 맡기고 두 뷰어가 같은 좌표를 그린다. */
  function parkingFrontVector(V, parcel) {
    try { if (global.ParkingSiteLayout && global.ParkingSiteLayout.frontFromRoads) return global.ParkingSiteLayout.frontFromRoads(V && V.geom, parcel); } catch (e) {}
    return [0, 1];
  }
  function parkingSiteLayout(res, V) {
    if (!global.ParkingSiteLayout || !res || !res.foot || res.foot.length < 3) return null;
    var parcel = res.parcelPoly || (V && V.geom && V.geom.parcelPoly) || null;
    if (!parcel || parcel.length < 3) return null;
    var pl = res.parking || {};
    var mode = String(res.mode || "");
    if (mode !== "hybrid" && mode !== "outdoor" && !isPilotisMode(mode)) return null;   /* 기계식·지하 등은 기존 경로 */
    if (pl.partialPilotis && pl.partialPilotis.applies) return null;                    /* 부분 필로티는 기존 경로 */
    var required = (pl.parking && Number(pl.parking.count)) || 0;
    var hyb = (mode === "hybrid") ? ((pl.resolved && pl.resolved.hybrid) || pl.hybrid || null) : null;
    var pilotisNeed = 0, outdoorNeed = 0;
    if (mode === "hybrid") { pilotisNeed = hyb ? Math.max(0, Number(hyb.pilotis) || 0) : 0; outdoorNeed = hyb ? Math.max(0, Number(hyb.outdoor) || 0) : 0; }
    else if (isPilotisMode(mode)) pilotisNeed = required;
    else if (mode === "outdoor") outdoorNeed = required;
    if (!pilotisNeed && !outdoorNeed) return null;
    try {
      var L = new global.ParkingSiteLayout({
        parcel: parcel, foot: res.foot, front: parkingFrontVector(V, parcel), mode: mode, required: required,
        pilotisNeed: pilotisNeed, outdoorNeed: outdoorNeed, planner: res.planner || null,
        stallW: PARKING_STALL_W, stallD: PARKING_STALL_D, aisle: 5.6,
      });
      var out = L.compute();
      out.pilotisNeed = pilotisNeed; out.outdoorNeed = outdoorNeed;
      return out;
    } catch (e) { return null; }
  }
  function layoutParking(V, res) {
    /* 옥외/필로티 주차면 좌표 + 지하 램프 + 기계식 타워 — 3D·2D 공통 */
    var out = { stalls: [], outdoorStalls: [], hybrid: null, ramp: null, tower: null, columns: [], mode: res.mode, required: res.parking ? res.parking.parking.count : 0, partial: null };
    if (!V.geom || !res.foot) return out;
    var parcel = res.parcelPoly || V.geom.parcelPoly;
    var foot = res.foot;
    var cen = polyCentroid(parcel);
    /* 전면(도로 방향): 가장 가까운 도로의 방향 벡터 */
    var front = [0, -1];
    var bestD = Infinity;
    var roadGeoms = (V.geom.roads || []).concat(V.geom.roadLines || []);
    roadGeoms.forEach(function (rd) {
      var pts = rd.kind === "polygon" ? rd.ring : rd.path;
      if (!pts || !pts.length) return;
      var c = polyCentroid(pts);
      var d = Math.hypot(c[0] - cen[0], c[1] - cen[1]);
      if (d < bestD) { bestD = d; front = [c[0] - cen[0], c[1] - cen[1]]; }
    });
    var fl = Math.hypot(front[0], front[1]) || 1;
    front = [front[0] / fl, front[1] / fl];
    var ang = Math.atan2(front[1], front[0]);
    /* [2026.12.31.11] .57 — 주차칸은 도로(front) 방향이 아니라 건물 벽면(발자국 최장변) 직각(0°/90°)으로 정렬 */
    var angWall = polyLongestEdgeAngle(foot);
    res.front = front;
    /* [2027.01.01.11] .77 — 단일 배치(ParkingSiteLayout): 주차칸·기둥·코어 좌표를 항공 3D · 1층 컷어웨이가 공유 */
    var siteLayout = parkingSiteLayout(res, V);
    out.siteLayout = siteLayout || null;
    if (res.mode === "outdoor") {
      if (siteLayout) {
        /* [2027.01.01.11] .77 — 대지 경계 안쪽 · 건물 발자국 바깥 검증을 통과한 옥외 칸만 그린다 */
        out.stalls = siteLayout.outdoor.stalls.slice(0, out.required);
        out.capacity = out.stalls.length;
        out.layoutKind = siteLayout.outdoor.kind;
      } else {
      /* [2026.12.31.7] .53 7번 — SitePlacementPlanner 와 같은 배치·마당 계산으로 주차칸을 깐다(단일 출처) */
      var plOut = null;
      if (out.required > 0) {
        try {
          if (res.planner && typeof res.planner.outdoorLayout === "function") plOut = res.planner.outdoorLayout(out.required, foot);
        } catch (ePlO) { plOut = null; }
      }
      if (plOut && plOut.stalls && plOut.stalls.length) {
        out.stalls = plOut.stalls.slice(0, out.required);
        out.capacity = plOut.count;
        out.layoutKind = plOut.kind;
      } else if (out.required > 0) {
        var a1 = stallsInside(parcel, foot, angWall, out.required);
        var a2 = stallsInside(parcel, foot, angWall + Math.PI / 2, out.required);
        out.stalls = a1.length >= a2.length ? a1 : a2;
        out.capacity = out.stalls.length;
      }
      }
    } else if (isPilotisMode(res.mode)) {
      /* [2027.01.01.9] .75 1번 — 1층 필로티(전체·필로티+옥외 혼합) 안쪽 주차칸: 혼합이면 법정 K대가 아니라 필로티 배치 대수 N대만 그린다 */
      var _hybAlloc = (res.mode === "hybrid" && res.parking && res.parking.resolved && res.parking.resolved.hybrid) ? res.parking.resolved.hybrid : null;
      var pilotisNeed = _hybAlloc ? Math.max(0, Number(_hybAlloc.pilotis) || 0) : out.required;
      var partialPk = (res.parking && res.parking.partialPilotis && res.parking.partialPilotis.applies) ? res.parking.partialPilotis : null;
      if (partialPk) {
        /* [2026.12.31.11] .57 — 부분 필로티: 앞쪽은 1층 상가 매스 · 뒤쪽 띠에 이면도로 직접 진입 주차칸(벽면 직각) + 기둥 */
        out.stalls = (partialPk.stalls || []).slice(0, out.required || partialPk.required);
        out.capacity = partialPk.stallCount;
        out.partial = partialPk;
        out.columns = (partialPk.columnPoints || []).map(function (p) { return [p[0], p[1]]; });
      } else if (siteLayout) {
        /* [2027.01.01.11] .77 — 필로티 칸: 발자국 안쪽 · 코어/기둥 바깥 검증 통과분. 기둥은 모서리 + 경간(≤6m) 전부 */
        out.stalls = siteLayout.pilotis.stalls.slice(0, pilotisNeed);
        out.capacity = out.stalls.length;
        out.columns = siteLayout.columns.map(function (c) { return [c.x, c.y]; });
        out.columnsDetailed = siteLayout.columns;
        out.core = siteLayout.core;
      } else {
        /* 1층 필로티 바닥 — 벽면 직각(dominantEdgeAngle) 정렬. 뒤쪽 이면도로가 없으면 전면 진입이므로 내부 차로 5.6m 를 남긴다 */
        var fc = polyCentroid(foot);
        var bandFull = null;
        if (pilotisNeed > 0) {
          try {
            var pcFull = new global.PilotisCapacityCalculator({
              footprintM2: Math.max(1, polyArea(foot)), siteWidthM: 1, siteDepthM: 1, siteGeom: null,
              want: pilotisNeed, stallW: PARKING_STALL_W, stallD: PARKING_STALL_D,
            });
            bandFull = pcFull.bandLayout(foot, { required: pilotisNeed, front: front, directEntry: false });
          } catch (eBand) { bandFull = null; }
        }
        if (bandFull && bandFull.stalls.length) {
          out.stalls = bandFull.stalls.slice(0, pilotisNeed);
          out.capacity = bandFull.stallCount;
          out.band = { depthM: bandFull.depthM, aisleM: bandFull.aisleM, ang: bandFull.ang };
        } else if (pilotisNeed > 0) {
          var inner = scalePoly(foot, fc, 0.94);
          var p1 = stallsInside(inner, null, angWall, pilotisNeed);
          var p2 = stallsInside(inner, null, angWall + Math.PI / 2, pilotisNeed);
          out.stalls = p1.length >= p2.length ? p1 : p2;
          out.capacity = out.stalls.length;
        }
        var colPoly = scalePoly(foot, fc, 0.96);
        out.columns = colPoly.map(function (p) { return [p[0], p[1]]; });
        if (colPoly.length <= 4) {
          for (var i = 0; i < colPoly.length; i++) {
            var a = colPoly[i], b = colPoly[(i + 1) % colPoly.length];
            out.columns.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          }
        }
      }
      /* ══ [2027.01.01.9] .75 1번 — 혼합: 건물 바깥 잔여 마당의 옥외 자주식 주차칸 M대를 같은 planner 로 배치(필로티와 겹치지 않음) ══ */
      if (_hybAlloc && Number(_hybAlloc.outdoor) > 0) {
        var outNeed = Math.max(0, Number(_hybAlloc.outdoor) || 0);
        if (siteLayout) {
          /* [2027.01.01.11] .77 — 옥외 칸: 대지 경계 안쪽 · 건물 발자국 바깥 검증 통과분을 그대로 그린다 */
          out.outdoorStalls = siteLayout.outdoor.stalls.slice(0, outNeed);
          out.outdoorKind = siteLayout.outdoor.kind;
        } else {
        var plHyb = null;
        try { if (res.planner && typeof res.planner.outdoorLayout === "function") plHyb = res.planner.outdoorLayout(outNeed, foot); } catch (ePlH) { plHyb = null; }
        if (plHyb && plHyb.stalls && plHyb.stalls.length) {
          out.outdoorStalls = plHyb.stalls.slice(0, outNeed);
          out.outdoorKind = plHyb.kind;
        } else {
          var h1 = stallsInside(parcel, foot, angWall, outNeed);
          var h2 = stallsInside(parcel, foot, angWall + Math.PI / 2, outNeed);
          out.outdoorStalls = h1.length >= h2.length ? h1 : h2;
        }
        }
        out.hybrid = { pilotis: Number(_hybAlloc.pilotis) || 0, outdoor: outNeed, legal: out.required,
          pilotisCap: Number(_hybAlloc.pilotisCap) || 0, outdoorCap: Number(_hybAlloc.outdoorCap) || 0,
          pilotisDrawn: out.stalls.length, outdoorDrawn: (out.outdoorStalls || []).length };
      }
    } else if (res.mode === "underground") {
      /* 진출입 램프 입구 — 필지 전면 경계 안쪽 */
      var base = parcel.map(function (p) { return p[0] * front[0] + p[1] * front[1]; });
      var frontEdge = Math.max.apply(null, base);
      var cbase = cen[0] * front[0] + cen[1] * front[1];
      var perp = [-front[1], front[0]];
      var placed = null;
      [0, 4.5, -4.5, 9, -9].forEach(function (off) {
        if (placed) return;
        var proj = frontEdge - 5.2;
        var cx = front[0] * proj + perp[0] * (cen[0] * perp[0] + cen[1] * perp[1] + off);
        var cy = front[1] * proj + perp[1] * (cen[0] * perp[0] + cen[1] * perp[1] + off);
        var cs = rectCorners(cx, cy, ang, 3.2, 6.0);
        var ok = true;
        for (var k = 0; k < 4; k++) if (!pointInPoly(cs[k][0], cs[k][1], parcel)) { ok = false; break; }
        if (ok && !rectHitsPoly(cx, cy, ang, 3.2, 6.0, foot)) placed = { cx: cx, cy: cy, ang: ang, w: 3.2, d: 6.0 };
      });
      if (!placed) {
        var proj2 = frontEdge - 4.5;
        placed = { cx: front[0] * proj2, cy: front[1] * proj2, ang: ang, w: 3.2, d: 6.0 };
      }
      out.ramp = placed;
    } else if (res.mode === "mechanical") {
      /* [2026.12.31.5] .51 — 5번: 기계식 주차타워 — VWorld 실제 도로 중 가장 넓은 도로(대로변)에 면한 변을 피해
         반대편(건물 뒤쪽·이면도로 쪽)에 배치한다. 대지 밖으로 밀어내던 fallback(+2.0m)은 제거하고,
         대지 안에 빈 공간이 없으면 건물 내부 모서리에 매립한다(필지 경계 밖으로 절대 빠지지 않는다). */
      var widest = widestRoadInfo(V.geom, cen);
      var avoidDir = widest && widest.dir ? widest.dir : null;
      var avoidAngDeg = avoidDir ? Math.atan2(avoidDir[1], avoidDir[0]) * 180 / Math.PI : null;
      var placedT = null;
      [18, -18, 9, -9, 27, -27, 36, -36, 54, -54, 72, -72, 90, -90, 108, -108, 126, -126, 144, -144, 162, -162, 180].forEach(function (deg) {
        if (placedT) return;
        if (avoidAngDeg != null) {
          /* 대로변(가장 넓은 도로) 방향과 70° 이내로 마주보는 자리는 피한다 → 반대편(이면도로·건물 뒤쪽) 우선 */
          var candDeg = ang * 180 / Math.PI + deg;
          var da = Math.abs(((candDeg - avoidAngDeg + 540) % 360) - 180);
          if (da < 70) return;
        }
        var a2 = ang + deg * Math.PI / 180;
        var cx2 = fc2x(foot, 0) + Math.cos(a2) * (Math.sqrt(polyArea(foot)) * 0.5 + 3.2);
        var cy2 = fc2y(foot, 0) + Math.sin(a2) * (Math.sqrt(polyArea(foot)) * 0.5 + 3.2);
        var cs2 = rectCorners(cx2, cy2, ang, 5.5, 5.5);
        var ok2 = true;
        for (var k2 = 0; k2 < 4; k2++) if (!pointInPoly(cs2[k2][0], cs2[k2][1], parcel)) { ok2 = false; break; }
        if (ok2 && !rectHitsPoly(cx2, cy2, ang, 5.5, 5.5, foot)) placedT = { cx: cx2, cy: cy2, ang: ang, embedded: false, size: 5.5 };
      });
      if (!placedT) {
        /* 대지 안 빈 자리가 없으면 건물 내부 모서리(대로 반대편)에 매립 — 필지 경계 밖으로 나가지 않는다 */
        placedT = embedTowerCorner(foot, parcel, avoidDir, ang);
      }
      var levels = Math.max(2, Math.ceil(out.required / 2));
      out.tower = { cx: placedT.cx, cy: placedT.cy, ang: placedT.ang, size: placedT.size || 5.5, levels: levels, h: levels * 2.2,
        embedded: !!placedT.embedded, mainRoadWidthM: widest ? round1(widest.width) : 0, mainRoadName: (widest && widest.name) || "" };
    }
    V._siteLayout = out.siteLayout || null;
    return out;
  }
  /* [2026.12.31.5] .51 — 5번: VWorld 도로 폭·대로 방향 → 기계식 타워를 대로 반대편 건물 내부 모서리에 매립 */
  function roadWidthOf(rd) {
    if (!rd) return 0;
    if (rd.kind === "polygon" && rd.ring && rd.ring.length >= 3) {
      var a = polyArea(rd.ring), per = 0;
      for (var i = 0; i < rd.ring.length; i++) {
        var p0 = rd.ring[i], q0 = rd.ring[(i + 1) % rd.ring.length];
        per += Math.hypot(q0[0] - p0[0], q0[1] - p0[1]);
      }
      return per > 0 ? (2 * a / per) : 0;
    }
    return Number(rd.width) || Number(rd.width_m) || 0;
  }
  function widestRoadInfo(geom, cen) {
    var best = null;
    function consider(pts, w, name) {
      if (!pts || !pts.length || !(w > 0)) return;
      var near = null, nd = Infinity;
      pts.forEach(function (p) { var d = Math.hypot(p[0] - cen[0], p[1] - cen[1]); if (d < nd) { nd = d; near = p; } });
      if (!near) return;
      var dx = near[0] - cen[0], dy = near[1] - cen[1];
      var dl = Math.hypot(dx, dy) || 1;
      if (!best || w > best.width) best = { width: w, dir: [dx / dl, dy / dl], dist: nd, name: name || "" };
    }
    ((geom && geom.roads) || []).forEach(function (rd) {
      if (!rd) return;
      var pts = rd.kind === "polygon" ? rd.ring : rd.path;
      consider(pts, roadWidthOf(rd), rd.name || "");
    });
    if (!best) {
      ((geom && geom.roadLines) || []).forEach(function (ln) {
        if (!ln || !ln.path || ln.path.length < 2) return;
        consider(ln.path, Number(ln.width) || 0, ln.name || "");
      });
    }
    return best;
  }
  function embedTowerCorner(foot, parcel, avoidDir, ang) {
    var fc = polyCentroid(foot);
    var back = avoidDir ? [-avoidDir[0], -avoidDir[1]] : [Math.cos(ang + Math.PI), Math.sin(ang + Math.PI)];
    var bl = Math.hypot(back[0], back[1]) || 1;
    back = [back[0] / bl, back[1] / bl];
    var perp = [-back[1], back[0]];
    var pts = foot.slice().sort(function (a, b) {
      var da = (a[0] - fc[0]) * back[0] + (a[1] - fc[1]) * back[1];
      var db = (b[0] - fc[0]) * back[0] + (b[1] - fc[1]) * back[1];
      return db - da;
    });
    var sizes = [5.5, 5.0, 4.5, 4.0, 3.5, 3.0, 2.5];
    for (var si = 0; si < sizes.length; si++) {
      var sz = sizes[si], half = sz / 2;
      var cands = [];
      pts.slice(0, 2).forEach(function (c) {
        [1, -1].forEach(function (sgn) {
          cands.push({ cx: c[0] - back[0] * half + perp[0] * half * sgn, cy: c[1] - back[1] * half + perp[1] * half * sgn });
        });
      });
      cands.push({ cx: fc[0], cy: fc[1] });
      for (var i = 0; i < cands.length; i++) {
        var cx = cands[i].cx, cy = cands[i].cy;
        var cs = rectCorners(cx, cy, ang, sz, sz);
        var insideFoot = true, insideParcel = true;
        for (var k = 0; k < 4; k++) {
          if (!pointInPoly(cs[k][0], cs[k][1], foot)) { insideFoot = false; break; }
          if (!pointInPoly(cs[k][0], cs[k][1], parcel)) { insideParcel = false; break; }
        }
        if (insideFoot && insideParcel) return { cx: cx, cy: cy, ang: ang, embedded: true, size: sz };
      }
    }
    /* 극단적 협소 필지 — 건물 중심에 최소 크기로 매립(대지 밖은 절대 벗어나지 않는다) */
    return { cx: fc[0], cy: fc[1], ang: ang, embedded: true, size: 2.5 };
  }
  function fc2x(poly) { return polyCentroid(poly)[0]; }
  function fc2y(poly) { return polyCentroid(poly)[1]; }

  function destroyViewer() {
    if (S.viewer && typeof S.viewer.destroy === "function") { try { S.viewer.destroy(); } catch (e) {} }
    S.viewer = null;
  }

  function initViewer() {
    var host = document.getElementById("deck3dHost");
    if (!host) return;
    destroyViewer();
    var isRemodel = S.purpose === "remodel";
    host.innerHTML = viewerHtml(isRemodel);
    var D = S.D; if (!D) return;
    var p = S.p || {};
    var lat = Number(p.lat || (p.place && p.place.lat) || 35.1961) || 35.1961;
    var lng = Number(p.lng || (p.place && p.place.lng) || 129.0643) || 129.0643;
    var pnu = pnuOf();
    var inputs = isRemodel ? inp("remodel") : inp("rebuild");
    var base = null;
    if (isRemodel) {
      base = { key: "remodel", tag: "리모델링", name: (D.propKind || "건물"), floors: DeckCalc.remodelExistingFloors(D), bcrPct: 0, farPct: 0, nameLabel: "리모델링" };
    } else {
      for (var i = 0; i < (S.cases || []).length; i++) if (S.cases[i].key === inputs.caseKey) base = S.cases[i];
      if (!base) base = (S.cases || DeckCalc.recommendCases(D, { target: S.target }))[0];
    }

    var V = {
      D: D, base: base, inputs: inputs, lat: lat, lng: lng,
      center: [lat, lng], data: null, geom: null, mode: "none",
      az: VIEW3D.az, el: VIEW3D.el, dist: VIEW3D.dist, season: "winter", hour: 12,
      dirty: true, raf: 0, destroyed: false, ro: null,
      canvas: document.getElementById("deck3dCanvas"),
      stage: document.getElementById("deck3dStage"),
      svg: document.getElementById("deck3dSvg"),
    };
    S.viewer = V;

    /* 초기 geom — 대상 필지 경계(클라이언트 보유분) + 개략 블록 */
    function clientTargetPolys() {
      var polys = [];
      try { if (typeof H.getParcelPolygons === "function") polys = H.getParcelPolygons(p) || []; } catch (e) {}
      if ((!polys || !polys.length) && p.polygons) polys = p.polygons;
      return polys || [];
    }
    function setGeomFromData(data) {
      V.data = data;
      /* [2026.12.29.5] 11번 — 주변 실제 건물(purps·floors)을 상가주택 층별 용도 기본값 추정에 보관 */
      try {
        if (data && Array.isArray(data.buildings) && data.buildings.length) {
          S.contextBuildings = data.buildings.map(function (b) { return { purps: (b && b.purps) || "", floors: Number((b && b.floors) || 0), name: (b && b.name) || "" }; });
          var insRb = S.inputs && S.inputs.rebuild;
          if (insRb && S.cases) {
            var baseRb = null;
            for (var bi = 0; bi < S.cases.length; bi++) if (S.cases[bi].key === insRb.caseKey) baseRb = S.cases[bi];
            if (baseRb && DeckCalc.isShophouseCase(baseRb.name) && !(insRb._touched && insRb._touched.floorUses)) {
              insRb._ctxBuildings = S.contextBuildings;
              insRb.floorUses = DeckCalc.normalizedFloorUses(D, baseRb, insRb, Math.max(1, Math.round(Number(insRb.floors) || baseRb.floors)), S.contextBuildings);
              if (S.floorViewer && typeof S.floorViewer.update === "function") { try { S.floorViewer.update(rebuildSnapshot()); } catch (e) {} }
              if (V.rebuildGeometry) { try { V.rebuildGeometry(); } catch (e) {} }
            }
          }
        }
      } catch (e) {}
      var c = (data && data.center) || [lat, lng];
      V.center = [Number(c[0]), Number(c[1])];
      var targetPolys = (data && data.target && data.target.polygons) || [];
      if (!targetPolys.length) targetPolys = clientTargetPolys();
      /* targetPolys: [[ring...],...] (polygons = [[ring]] 또는 [[outer,hole]]) */
      var rings = [];
      (targetPolys || []).forEach(function (poly) {
        if (!poly) return;
        var ring = Array.isArray(poly[0]) ? poly[0] : poly;
        if (ring && ring.length >= 3 && Array.isArray(ring[0])) rings.push(ring);
      });
      var parcelLocal = null;
      if (rings.length) {
        /* 가장 큰 링을 대상 필지로 */
        var best = null, bestA = -1;
        rings.forEach(function (r) {
          var loc = ringToLocal(r, V.center[0], V.center[1]);
          var a = polyArea(loc);
          if (a > bestA) { bestA = a; best = loc; }
        });
        if (best && best.length >= 3) parcelLocal = best;
      }
      if (!parcelLocal) {
        var land = Number(D.landAreaM2 || 0);
        var side = Math.max(8, Math.sqrt(Math.max(land, 50)));
        parcelLocal = [[-side / 2, -side / 2], [side / 2, -side / 2], [side / 2, side / 2], [-side / 2, side / 2]];
      }
      var northY = Math.max.apply(null, parcelLocal.map(function (q) { return q[1]; }));
      var blds = [];
      ((data && data.buildings) || []).forEach(function (b) {
        if (!b || !Array.isArray(b.polygons) || !b.polygons.length) return;
        var polys = [];
        b.polygons.forEach(function (poly) {
          if (!poly) return;
          poly.forEach(function (ring, ri) {
            var loc = ringToLocal(ring, V.center[0], V.center[1]);
            if (loc.length >= 3) polys.push({ ring: loc, hole: ri > 0 });
          });
        });
        if (!polys.length) return;
        /* 가장 큰 외곽 링만 매스로 사용 */
        var outer = polys.filter(function (x) { return !x.hole; });
        if (!outer.length) outer = polys;
        outer.sort(function (a, b) { return polyArea(b.ring) - polyArea(a.ring); });
        var ring = outer[0].ring;
        var hm = sanitizeHeight(b.height_m);
        blds.push({ id: b.id || "", ring: ring, height: hm, approx: !!b.approx, source: b.height_source || "" });
      });
      if (!blds.length) {
        blds = approxBlocksClient(V.center[0], V.center[1], 80, pnu).map(function (b) {
          var loc = ringToLocal(b.polygons[0][0], V.center[0], V.center[1]);
          return { id: b.id, ring: loc, height: sanitizeHeight(b.height_m), approx: true, source: "approx" };
        });
      }
      /* [2026.12.29.3] 실제 도로 — 폴리곤(연속지적도 도로 필지) 또는 중심선 리본(LT_L_SPRD) */
      var roadsLocal = [];
      ((data && data.roads) || []).forEach(function (rd, ri) {
        if (!rd) return;
        if (rd.kind === "polygon" && Array.isArray(rd.polygons)) {
          rd.polygons.forEach(function (poly, pi) {
            if (!poly) return;
            var ringRaw = (Array.isArray(poly[0]) && Array.isArray(poly[0][0])) ? poly[0] : poly;
            var loc = ringToLocal(ringRaw, V.center[0], V.center[1]);
            if (loc.length >= 3) roadsLocal.push({ kind: "polygon", ring: loc, name: rd.name || "", id: rd.id || ("road-" + ri + "-" + pi) });
          });
        } else if (rd.kind === "line" && Array.isArray(rd.path)) {
          var pathLoc = ringToLocal(rd.path, V.center[0], V.center[1]);
          var wm = Math.max(2, Math.min(30, Number(rd.width_m) || 7));
          if (pathLoc.length >= 2) roadsLocal.push({ kind: "line", path: pathLoc, width: wm, name: rd.name || "", id: rd.id || ("road-l" + ri) });
        }
      });
      var roadCount = ((data && data.roads) || []).length;
      /* [2026.12.29.5] LT_L_SPRD 중심선 별도 목록 — 중앙 점선·도로명 라벨용 */
      var roadLinesLocal = [];
      ((data && data.road_lines) || []).forEach(function (ln, li) {
        if (!ln || !Array.isArray(ln.path)) return;
        var pathLoc2 = ringToLocal(ln.path, V.center[0], V.center[1]);
        if (pathLoc2.length >= 2) roadLinesLocal.push({ kind: "line", path: pathLoc2, width: Math.max(2, Math.min(30, Number(ln.width_m) || 7)), name: ln.name || "", id: ln.id || ("roadline-" + li) });
      });
      /* [2027.01.02.1] .88 5번 — 대상 필지 안 기존 건물의 실제 외곽(VWorld target_buildings)을 로컬 좌표로 보관(리모델링 3D 전용) */
      var targetBlds = [];
      ((data && data.target_buildings) || []).forEach(function (b) {
        if (!b || !Array.isArray(b.polygons) || !b.polygons.length) return;
        var outs = [];
        b.polygons.forEach(function (poly) {
          if (!poly) return;
          poly.forEach(function (ring, ri) {
            if (ri > 0) return;
            var loc = ringToLocal(ring, V.center[0], V.center[1]);
            if (loc.length >= 3) outs.push(loc);
          });
        });
        if (!outs.length) return;
        outs.sort(function (a, b2) { return polyArea(b2) - polyArea(a); });
        targetBlds.push({ id: b.id || "", ring: outs[0], height: sanitizeHeight(b.height_m), floors: Number(b.floors) || 0, name: b.name || "", purps: b.purps || "" });
      });
      V.geom = { parcelPoly: parcelLocal, northY: northY, buildings: blds, targetBuildings: targetBlds, roads: roadsLocal, roadLines: roadLinesLocal };
      /* [2026.12.31.6] .52 13번 — 뒤쪽 이면도로 직접 진입형 필로티 판정을 위해 필지·도로 로컬 기하를 D 에 전달
         · 실제 도로 지오메트리가 처음 들어올 때 한 번만 재계산(무한 루프 방지) */
      try {
        if (S.D && !(data && data.loading) && roadsLocal.length > 0) {
          var hadSiteGeom = !!(S.D._siteGeom && Array.isArray(S.D._siteGeom.roads) && S.D._siteGeom.roads.length);
          S.D._siteGeom = V.geom;
          if (!hadSiteGeom) {
            /* [2027.01.01.1] .67 E3 — 도로·필지 기하가 처음 들어오면 주차 방식(필로티)이 바뀔 수 있어 대안 카드를 같은 기하로 재계산 */
            try {
              if (Array.isArray(S.cases) && S.cases.length) {
                var _nc = DeckCalc.recommendCases(S.D, { target: S.target });
                if (_nc && _nc.length === S.cases.length) {
                  var _oldKeys = S.cases.map(function (c) { return c.key + ":" + c.useKey; }).join("|");
                  var _newKeys = _nc.map(function (c) { return c.key + ":" + c.useKey; }).join("|");
                  if (_oldKeys === _newKeys) S.cases = _nc;
                }
              }
            } catch (eCg) {}
            setTimeout(function () {
              try { if (S.open && S.step === 2 && S.purpose === "rebuild") patchOutputs(); } catch (eP) {}
            }, 0);
          }
        }
      } catch (eG) {}
      /* UI 칩·안내 */
      var chipSrc = document.getElementById("deck3dChipSource");
      if (chipSrc) {
        if (data && data.approximate) { chipSrc.textContent = "개략 주변 매스"; chipSrc.className = "deck-3d-chip gold"; }
        else { chipSrc.textContent = "주변 건물 " + blds.length + "동" + (roadCount > 0 ? " · 도로 " + roadCount + "개" : "") + " · 실데이터"; chipSrc.className = "deck-3d-chip"; }
      }
      /* [2026.12.31.8] .54 2번 — 하단 출처 줄 제거 → 제목 옆 ? 툴팁(view3dSource)으로 수납: 현재 출처 문구를 V.sourceNote 에 기억 */
      if (!(data && data.loading)) V.sourceNote = (data && data.note) ? String(data.note) : (isRemodel ? "무료 3D 매스 뷰어 — 기존 층(회색)과 수직증축 층(앰버)을 입체로 보여 줍니다." : "무료 3D 매스 뷰어 — 주변 건물 윤곽·높이와 신축 건물의 층별 슬래브를 입체로 보여 줍니다.");
      if (chipSrc && data && data.loading) chipSrc.textContent = "주변 건물 불러오는 중…";
    }
    function sanitizeHeight(h) {
      var n = Number(h);
      if (!isFinite(n) || n <= 0) return 12;
      return Math.max(3, Math.min(120, n));
    }

    /* 대상 필지 경계 클라이언트 보유분으로 미리 geom 구성 */
    setGeomFromData({ center: [lat, lng], target: { polygons: [] }, buildings: [], approximate: true, loading: true, note: "주변 건물 자료를 불러오는 중…" });

    /* 3D 데이터 불러오기 */
    var q = "api/parcel_3d_context?pnu=" + encodeURIComponent(pnu) + "&lat=" + lat + "&lng=" + lng + "&radius=80";
    V.dataPromise = fetch(q, { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      if (V.destroyed) return;
      if (d && d.ok) { setGeomFromData(d); }
      else { setGeomFromData({ center: [lat, lng], target: { polygons: [] }, buildings: [], approximate: true, loading: false, note: "주변 건물 자료를 불러오지 못해 개략 주변 매스로 표시합니다." }); }
      if (V.rebuildGeometry) V.rebuildGeometry();
      V.dirty = true;
    }).catch(function () {
      if (V.destroyed) return;
      setGeomFromData({ center: [lat, lng], target: { polygons: [] }, buildings: [], approximate: true, loading: false, note: "주변 건물 자료를 불러오지 못해 개략 주변 매스로 표시합니다." });
      if (V.rebuildGeometry) V.rebuildGeometry();
      V.dirty = true;
    });

    /* ── 엔진 선택: Three.js(로컬 번들) → 실패 시 Canvas 2D 아이소메트릭 ── */
    var startEngine = function (THREE) {
      if (V.destroyed) return;
      var useThree = false;
      if (THREE) {
        try {
          var renderer = new THREE.WebGLRenderer({ canvas: V.canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
          useThree = true;
          startThree(THREE, renderer);
        } catch (e) { useThree = false; }
      }
      if (!useThree) startCanvas2D();
    };

    function updateChips() {
      var caseChip = document.getElementById("deck3dChipCase");
      if (isRemodel) {
        var rRm = DeckCalc.calcRemodel(V.inputs, D);
        if (caseChip) caseChip.textContent = (S.remodelView === "before" ? "리모델링 전" : "리모델링 후") + " · 기존 " + rRm.existingFloors + "층" + (S.remodelView === "before" ? "" : (" → " + (rRm.existingFloors + rRm.addFloors) + "층" + (rRm.addFloors > 0 ? " (+" + rRm.addFloors + "층 증축)" : " (증축 0층)")));
      } else if (caseChip) {
        /* [2027.01.01.7] .73 8번 — 자동 축소(기계식 불가 → 필로티 가능 층수)된 경우 3D 가 실제로 그린 층수를 표시 */
        var flChip = Math.round(Number(V.inputs.floors) || base.floors);
        try { var rrChip = DeckCalc.calcRebuild(V.inputs, D, S.cases || []); if (rrChip && Number(rrChip.floors) > 0) flChip = Math.round(Number(rrChip.floors)); } catch (eChip) {}
        caseChip.textContent = base.tag + " · " + base.name + " · " + flChip + "층";
      }
      var sbChip = document.getElementById("deck3dChipSetback");
      var sbBadge = document.getElementById("deckSetbackBadge");
      var cutChip = document.getElementById("deck3dChipCut");
      var applies = DeckCalc.zoneAppliesSetback(D.zone);
      var on = !!V.inputs.setbackOn;
      var res = V.currentSlabs ? V.currentSlabs() : rebuildSlabPolys(D, base, V.inputs);
      if (!applies) {
        if (sbBadge) { sbBadge.textContent = "제61조 미적용 · " + (D.zone || "용도지역 미확인"); sbBadge.className = "deck-badge amber"; }
        if (sbChip) { sbChip.style.display = "none"; sbChip.textContent = ""; }
        var tg = document.getElementById("deckSetbackToggle"); if (tg) { tg.disabled = true; tg.checked = false; }
      } else {
        if (sbBadge) { sbBadge.textContent = "제61조 제1항 적용 · " + D.zone; sbBadge.className = "deck-badge green"; }
        var tg2 = document.getElementById("deckSetbackToggle"); if (tg2) { tg2.disabled = false; tg2.checked = on; }
        if (sbChip) {
          sbChip.style.display = on ? "" : "none";
          if (on) sbChip.textContent = "일조권 사선 적용 · 10m 이하 1.5m / 10~17m 5m / 17m 초과 H÷2";
        }
      }
      if (cutChip) {
        var cutAny = false, maxCut = 0;
        if (applies && on) {
          var gapN = Number(res.gap != null ? res.gap : 1.5);
          for (var fi = 0; fi < (res.slabs || []).length; fi++) {
            var reqN = DeckCalc.setbackRequired(res.slabs[fi].height ? res.slabs[fi].z1 : (fi + 1) * (res.floorHeightM || DeckCalc.FLOOR_H), D.zone, D).required_m;
            if (reqN > gapN + 0.01) { cutAny = true; maxCut = Math.max(maxCut, reqN - gapN); }
          }
        }
        if (applies && on && (res.removed > 0 || cutAny)) {
          cutChip.style.display = "";
          cutChip.textContent = res.removed > 0 ? ("상부 " + res.removed + "개 층 사선제한으로 제외") : ("사선제한으로 상부 층 매스 깎임 (최대 " + (Math.round(maxCut * 10) / 10) + "m)");
        } else cutChip.style.display = "none";
      }
      /* [2026.12.29.5] 주차 법정 대수·배치 칩 */
      var parkChip = document.getElementById("deck3dChipParking");
      if (parkChip && res.parking) {
        parkChip.style.display = "";
        /* [2027.01.01.8] .74 16번 — 3D 뷰어 주차 배지에서 추가 설비비 문구 제거(간결: 법정 N대 · 방식) */
        parkChip.textContent = "법정 주차 " + res.parking.parking.count + "대 · " + res.parking.modeLabel;
        parkChip.className = "deck-3d-chip acc";
        /* [2026.12.31.7] .53 7번 — 배치 안내(건축법 58조 대지 안의 공지 · 정북일조권 우선 남측 배치) */
        try { parkChip.title = (res.placement && res.placement.note) ? res.placement.note : ""; } catch (eCp) {}
      } else if (parkChip) { parkChip.style.display = "none"; parkChip.textContent = ""; }
      /* [2026.12.31.5] .51 — 5번: 층수 변경 시 3D 헤더 요약(층수) 즉시 동기화 */
      try { syncAccSummaries(); } catch (eSync2) {}
      return res;
    }
    V.updateChips = updateChips;
    V.currentSlabs = function () { return isRemodel ? remodelSlabPolys(D, V.inputs) : rebuildSlabPolys(D, base, V.inputs); };

    /* ── Three.js 경로 ── */
    function startThree(THREE, renderer) {
      V.mode = "three";
      renderer.setPixelRatio(Math.min(2, global.devicePixelRatio || 1));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (THREE.ColorManagement) renderer.outputColorSpace = THREE.SRGBColorSpace;
      var scene = new THREE.Scene();
      scene.background = null;
      var camera = new THREE.PerspectiveCamera(36, 1, 0.5, 800);
      var hemi = new THREE.HemisphereLight(0xffffff, 0x9aa7b8, 0.95);
      scene.add(hemi);
      var sun = new THREE.DirectionalLight(0xfff4dc, 1.15);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -70; sun.shadow.camera.right = 70; sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
      sun.shadow.camera.near = 1; sun.shadow.camera.far = 260;
      sun.shadow.bias = -0.0008;
      scene.add(sun); scene.add(sun.target);
      var groundDark = isDarkTheme();
      var groundMat = new THREE.MeshPhongMaterial({ color: groundDark ? 0x1e293b : 0xe7eef5, shininess: 0 });
      var ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundMat);
      ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true;
      scene.add(ground);
      /* [2026.12.29.5] 다크모드 바닥·격자도 어두운 슬레이트 톤(#1e293b / #334155)으로 통일 */
      var grid = new THREE.GridHelper(240, 48, groundDark ? 0x475569 : 0xcbd5e1, groundDark ? 0x334155 : 0xdde5ee);
      grid.position.y = -0.01; scene.add(grid);
      var parcelGroup = new THREE.Group(); scene.add(parcelGroup);
      var roadGroup = new THREE.Group(); scene.add(roadGroup);
      var bldGroup = new THREE.Group(); scene.add(bldGroup);
      var slabGroup = new THREE.Group(); scene.add(slabGroup);
      var cornerGroup = new THREE.Group(); scene.add(cornerGroup);
      var parkingGroup = new THREE.Group(); scene.add(parkingGroup);

      /* [2026.12.29.3] 표준 오른손 좌표계 — +X = 동(East), +Y = 위(Up), -Z = 북(North), +Z = 남(South)
         (카카오맵과 동일: 정면(az=0)에서 남쪽(+Z)이 카메라, 북쪽(-Z)이 화면 앞, 오른쪽 = 동(+X)) */
      function shapeFromPoly(poly) {
        var sh = new THREE.Shape();
        for (var i = 0; i < poly.length; i++) {
          var x = poly[i][0], y = poly[i][1];
          if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
        }
        sh.closePath();
        return sh;
      }
      function extrude(poly, z0, z1) {
        var geom = new THREE.ExtrudeGeometry(shapeFromPoly(poly), { depth: Math.max(0.1, z1 - z0), bevelEnabled: false });
        /* rotateX(-π/2): Shape(x, yNorth) → world(x, height, -yNorth) → 북쪽이 -Z */
        geom.rotateX(-Math.PI / 2);
        geom.translate(0, z0, 0);
        return geom;
      }
      function isDarkTheme() {
        try { return document.documentElement.getAttribute("data-theme") === "dark"; } catch (e) { return false; }
      }
      /* 중심선 도로(LineString) → width_m 폭의 바닥 리본(Quad Strip) */
      function ribbonGeometry(path, width, y) {
        var pos = [], idx = [], hw = Math.max(1, width) / 2;
        for (var i = 0; i < path.length; i++) {
          var a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
          var dx = b[0] - a[0], dy = b[1] - a[1];
          var len = Math.hypot(dx, dy) || 1;
          var nx = -dy / len, ny = dx / len;
          var px = path[i][0], py = path[i][1];
          pos.push(px + nx * hw, y, -(py + ny * hw));
          pos.push(px - nx * hw, y, -(py - ny * hw));
          if (i < path.length - 1) { var k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
      }
      /* 바닥 방위표 — 북쪽(-Z)에 작은 N 배지 */
      function northSprite(x, z, y) {
        try {
          var cv = document.createElement("canvas"); cv.width = 96; cv.height = 96;
          var c2 = cv.getContext("2d"); if (!c2) return null;
          c2.fillStyle = "rgba(185, 28, 28, 0.94)";
          c2.beginPath(); c2.arc(48, 48, 42, 0, Math.PI * 2); c2.fill();
          c2.fillStyle = "#ffffff"; c2.font = "900 54px sans-serif"; c2.textAlign = "center"; c2.textBaseline = "middle";
          c2.fillText("N", 48, 52);
          var tex = new THREE.CanvasTexture(cv);
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
          sp.position.set(x, (y != null ? Number(y) : 2.6), z);
          sp.scale.set(5.0, 5.0, 1);
          return sp;
        } catch (e) { return null; }
      }
      function roundRectPath(c2, x, y, w, h, r) {
        c2.beginPath(); c2.moveTo(x + r, y); c2.lineTo(x + w - r, y); c2.quadraticCurveTo(x + w, y, x + w, y + r);
        c2.lineTo(x + w, y + h - r); c2.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c2.lineTo(x + r, y + h);
        c2.quadraticCurveTo(x, y + h, x, y + h - r); c2.lineTo(x, y + r); c2.quadraticCurveTo(x, y, x + r, y); c2.closePath();
      }
      /* [2026.12.29.5] 도로명 알약 라벨 스프라이트 — 같은 이름은 가장 긴 선 중간에 1개만 */
      function roadLabelSprite(text, x, z) {
        try {
          var str = String(text || "").trim(); if (!str) return null;
          var cv = document.createElement("canvas");
          var c2 = cv.getContext("2d"); if (!c2) return null;
          c2.font = "800 30px Pretendard, sans-serif";
          var tw = Math.ceil(c2.measureText(str).width);
          cv.width = tw + 44; cv.height = 56;
          var g = cv.getContext("2d");
          g.font = "800 30px Pretendard, sans-serif";
          g.fillStyle = "rgba(15,23,42,0.88)";
          roundRectPath(g, 2, 4, cv.width - 4, 48, 24); g.fill();
          g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 2; roundRectPath(g, 2, 4, cv.width - 4, 48, 24); g.stroke();
          g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(str, cv.width / 2, 29);
          var tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter;
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
          var hM = 2.3, wM = hM * cv.width / cv.height;
          sp.position.set(x, 1.7, z); sp.scale.set(wM, hM, 1); sp.renderOrder = 8;
          return sp;
        } catch (e) { return null; }
      }
      function pSprite(x, y, z, size) {
        try {
          var cv = document.createElement("canvas"); cv.width = 64; cv.height = 64;
          var c2 = cv.getContext("2d"); if (!c2) return null;
          c2.fillStyle = "rgba(37,99,235,0.94)"; c2.beginPath(); c2.arc(32, 32, 28, 0, Math.PI * 2); c2.fill();
          c2.fillStyle = "#fff"; c2.font = "900 38px sans-serif"; c2.textAlign = "center"; c2.textBaseline = "middle"; c2.fillText("P", 32, 35);
          var tex = new THREE.CanvasTexture(cv);
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
          sp.position.set(x, y, z); sp.scale.set(size || 1.6, size || 1.6, 1); sp.renderOrder = 9;
          return sp;
        } catch (e) { return null; }
      }
      function pathLenLocal(pts) { var t = 0; for (var i = 0; i < pts.length - 1; i++) t += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); return t; }
      function pointAlongPathLocal(path, frac) {
        if (!path || !path.length) return [0, 0];
        var segs = [], tot = 0;
        for (var i = 0; i < path.length - 1; i++) { var d = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); segs.push(d); tot += d; }
        if (tot <= 0) return path[0];
        var target = tot * frac, acc = 0;
        for (var j = 0; j < segs.length; j++) {
          if (acc + segs[j] >= target) { var t = segs[j] > 0 ? (target - acc) / segs[j] : 0; return [path[j][0] + (path[j + 1][0] - path[j][0]) * t, path[j][1] + (path[j + 1][1] - path[j][1]) * t]; }
          acc += segs[j];
        }
        return path[path.length - 1];
      }
      function offsetPathLocal(path, off) {
        var out = [];
        for (var i = 0; i < path.length; i++) {
          var a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
          var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
          out.push([path[i][0] + (-dy / len) * off, path[i][1] + (dx / len) * off]);
        }
        return out;
      }
      function addRoadDashed(pts, y, col, opacity, dash, gap) {
        var cp = pts.map(function (pt) { return new THREE.Vector3(pt[0], y, -pt[1]); });
        var cl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(cp), new THREE.LineDashedMaterial({ color: col, dashSize: dash || 1.9, gapSize: gap || 1.3, transparent: true, opacity: opacity == null ? 0.95 : opacity }));
        try { cl.computeLineDistances(); } catch (e) {}
        roadGroup.add(cl); return cl;
      }
      function addRoadSolid(pts, y, col, opacity) {
        var cp = pts.map(function (pt) { return new THREE.Vector3(pt[0], y, -pt[1]); });
        var ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(cp), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: opacity == null ? 1 : opacity }));
        roadGroup.add(ln); return ln;
      }
      function addGroupLineSeg(group, pts2, y, col, opacity) {
        var cp = pts2.map(function (pt) { return new THREE.Vector3(pt[0], y, -pt[1]); });
        group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(cp), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: opacity == null ? 1 : opacity })));
      }
      function parapetMesh(poly, z0, h, col) {
        try {
          var c = polyCentroid(poly);
          var inner = scalePoly(poly, c, 0.9).slice().reverse();
          var sh = shapeFromPoly(poly);
          var hole = new THREE.Path();
          for (var i = 0; i < inner.length; i++) { if (i === 0) hole.moveTo(inner[i][0], inner[i][1]); else hole.lineTo(inner[i][0], inner[i][1]); }
          hole.closePath();
          sh.holes.push(hole);
          var g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
          g.rotateX(-Math.PI / 2); g.translate(0, z0, 0);
          var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: col }));
          m.castShadow = true; m.receiveShadow = false;
          return m;
        } catch (e) { return null; }
      }
      V.rebuildGeometry = function () {
        while (parcelGroup.children.length) { var c = parcelGroup.children.pop(); if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }
        while (roadGroup.children.length) { var rc = roadGroup.children.pop(); if (rc.geometry) rc.geometry.dispose(); if (rc.material) rc.material.dispose(); }
        while (bldGroup.children.length) { var b = bldGroup.children.pop(); if (b.geometry) b.geometry.dispose(); if (b.material) b.material.dispose(); }
        while (slabGroup.children.length) { var s = slabGroup.children.pop(); if (s.geometry) s.geometry.dispose(); if (s.material) s.material.dispose(); }
        while (cornerGroup.children.length) { var q2 = cornerGroup.children.pop(); if (q2.geometry) q2.geometry.dispose(); if (q2.material) q2.material.dispose(); }
        while (parkingGroup.children.length) { var pk0 = parkingGroup.children.pop(); if (pk0.geometry) pk0.geometry.dispose(); if (pk0.material) pk0.material.dispose(); }
        if (!V.geom) return;
        var capLight = !!V._captureLight;
        var darkNow = isDarkTheme() && !capLight;
        var parts = { parapet: false, door: false, pilotisCols: 0, stallLines: 0, dashedLines: 0, labels: 0, roadMeshes: 0, roadPolys: 0, shopMass: false };
        var roadCol = darkNow ? 0x334155 : 0x475569;
        var roadCenterCol = darkNow ? 0xfde68a : 0xfef9c3;
        var curbCol = darkNow ? 0xcbd5e1 : 0xe2e8f0;
        /* 실제 도로 — 폴리곤은 매끈한 단일 톤 아스팔트 면(지적 필지 외곽선 없음) */
        (V.geom.roads || []).forEach(function (rd) {
          try {
            if (rd.kind === "polygon" && rd.ring && rd.ring.length >= 3) {
              var rg = extrude(rd.ring, 0, 0.08);
              var rm = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ color: roadCol }));
              rm.receiveShadow = true; rm.castShadow = false;
              roadGroup.add(rm); parts.roadMeshes++; parts.roadPolys++;
            } else if (rd.kind === "line" && rd.path && rd.path.length >= 2) {
              var wg = ribbonGeometry(rd.path, rd.width || 7, 0.06);
              var wm = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ color: roadCol, side: THREE.DoubleSide }));
              wm.receiveShadow = true; wm.castShadow = false;
              roadGroup.add(wm); parts.roadMeshes++;
              var hw = Math.max(1, (rd.width || 7)) / 2 - 0.15;
              addRoadSolid(offsetPathLocal(rd.path, hw), 0.09, curbCol, 0.55);
              addRoadSolid(offsetPathLocal(rd.path, -hw), 0.09, curbCol, 0.55);
            }
          } catch (e) {}
        });
        /* LT_L_SPRD 중심선 — 중앙 점선 + 도로명 라벨(같은 이름 1개, 가장 긴 선 중간) */
        var linesForCenter = (V.geom.roadLines && V.geom.roadLines.length) ? V.geom.roadLines : (V.geom.roads || []).filter(function (rd) { return rd.kind === "line" && rd.path; });
        var nameBest = [];
        linesForCenter.forEach(function (ln) {
          try {
            if (!(ln.path && ln.path.length >= 2)) return;
            addRoadDashed(ln.path, 0.11, roadCenterCol, 0.95, 1.9, 1.3); parts.dashedLines++;
            if (ln.name) {
              var len = pathLenLocal(ln.path);
              var hit = null;
              for (var ni = 0; ni < nameBest.length; ni++) if (nameBest[ni].name === ln.name) hit = nameBest[ni];
              if (!hit) nameBest.push({ name: ln.name, len: len, path: ln.path });
              else if (len > hit.len) { hit.len = len; hit.path = ln.path; }
            }
          } catch (e) {}
        });
        var placedLabels = [];
        nameBest.forEach(function (u) {
          var mid = pointAlongPathLocal(u.path, 0.5);
          for (var li = 0; li < placedLabels.length; li++) if (Math.hypot(placedLabels[li][0] - mid[0], placedLabels[li][1] - mid[1]) < 12) return;
          placedLabels.push(mid);
          var sp = roadLabelSprite(u.name, mid[0], -mid[1]);
          if (sp) { roadGroup.add(sp); parts.labels++; }
        });
        /* 필지 판 */
        var parcel = V.geom.parcelPoly;
        /* [2026.12.30.7] .42 — 10번: 지하1층 상가가 있으면 지면·필지 판을 반투명으로 해 지하 슬래브가 비쳐 보이게 */
        var hasB1Slab = ((V.currentSlabs && V.currentSlabs()) || { slabs: [] }).slabs.some(function (s2) { return !!s2.basement; });
        try { groundMat.transparent = hasB1Slab; groundMat.opacity = hasB1Slab ? 0.55 : 1; groundMat.needsUpdate = true; } catch (eGm) {}
        if (parcel && parcel.length >= 3) {
          var pg = extrude(parcel, 0, 0.18);
          var pm = new THREE.Mesh(pg, new THREE.MeshPhongMaterial({ color: 0xd6e4d2, shininess: 0, transparent: true, opacity: hasB1Slab ? 0.55 : 0.96 }));
          pm.receiveShadow = true; parcelGroup.add(pm);
          var lineGeo = new THREE.BufferGeometry().setFromPoints(parcel.concat([parcel[0]]).map(function (pt) { return new THREE.Vector3(pt[0], 0.22, -pt[1]); }));
          parcelGroup.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x1e3a5f })));
        }
        /* 주변 건물 — 무광 회색 매스 + [2026.12.29.5] 가리는 앞쪽 건물만 자동 반투명(얇은 외곽선) */
        V._bldRecs = [];
        V.geom.buildings.forEach(function (b, i) {
          if (!b.ring || b.ring.length < 3) return;
          try {
            var g = extrude(b.ring, 0, b.height);
            var col = i % 3 === 0 ? 0x9ca3af : (i % 3 === 1 ? 0xa8b0bb : 0xcbd5e1);
            var mat = new THREE.MeshLambertMaterial({ color: col });
            var m = new THREE.Mesh(g, mat);
            m.castShadow = true; m.receiveShadow = true;
            bldGroup.add(m);
            var edg = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: darkNow ? 0x94a3b8 : 0x475569, transparent: true, opacity: 0.6 }));
            edg.visible = false;
            bldGroup.add(edg);
            var bb = polyBBox(b.ring);
            V._bldRecs.push({ mesh: m, mat: mat, edges: edg, occ: false, bbox: { minX: bb.minX, maxX: bb.maxX, minZ: -bb.maxY, maxZ: -bb.minY, h: b.height } });
          } catch (e) {}
        });
        /* 대상 신축 건물 — 층별 슬래브(1층 강조 · 층간 라인 · 옥상 파라펫 · 1층 필로티) */
        var res = V.currentSlabs();
        V._totalH = res.totalH || 0;
        var parkLayout = layoutParking(V, res);
        V.parking = { required: parkLayout.required, mode: parkLayout.mode, label: res.parking ? res.parking.modeLabel : "", stalls: parkLayout.stalls.length + (parkLayout.outdoorStalls || []).length,
          pilotisStalls: parkLayout.stalls.length, outdoorStalls: (parkLayout.outdoorStalls || []).length, hybrid: parkLayout.hybrid || null,
          costMan: res.parking ? res.parking.costMan : 0, capacity: parkLayout.capacity || 0, columns: parkLayout.columns.length,
          ramp: parkLayout.ramp, tower: parkLayout.tower,
          /* [2026.12.31.11] .57 — 부분 필로티 3D 검증용 요약 */
          partial: (parkLayout.partial && parkLayout.partial.applies) ? { applies: true, frontShopAreaM2: parkLayout.partial.frontShopAreaM2, rearPilotisAreaM2: parkLayout.partial.rearPilotisAreaM2,
            stallCount: parkLayout.partial.stallCount, required: parkLayout.partial.required, depthM: parkLayout.partial.depthM, widthM: parkLayout.partial.widthM, ang: parkLayout.partial.ang } : { applies: false } };
        V._stallLayout = parkLayout;
        res.slabs.forEach(function (sl) {
          try {
            /* [2026.12.30.7] .42 — 10번: 지하1층 상가·근생(지면선 아래) 반투명 슬래브 */
            if (sl.basement) {
              var gB1 = extrude(sl.poly, sl.z0 + 0.05, sl.z1 - 0.05);
              var mB1 = new THREE.Mesh(gB1, new THREE.MeshPhongMaterial({ color: 0x64748b, transparent: true, opacity: 0.6, shininess: 10, emissive: 0x334155, emissiveIntensity: 0.2 }));
              mB1.receiveShadow = false; slabGroup.add(mB1);
              slabGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(gB1), new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 })));
              return;
            }
            if (res.remodel) {
              var selFR = (typeof S.floorSel === "number" && S.floorSel >= 0) ? S.floorSel : null;
              var isSelR = selFR != null && sl.index === selFR;
              var isAboveR = selFR != null && sl.index > selFR;
              var isAddR = !!sl.added;
              /* ══ [2027.01.01.18] .84 6번 — 통건물 다동 3D: 전체 선택 = 모든 동 파란색 / 특정 동 선택 = 그 동만 진한 파란색, 나머지 연한 회색 ══ */
              var _selDong3d = (res.multiDong && typeof S.floorDong === "number") ? S.floorDong : null;
              var colR, opR, emR, emIR, edR, edOp;
              if (res.multiDong && _selDong3d != null) {
                var isSelD = (sl.dongIdx === _selDong3d);
                colR = isSelD ? (isSelR ? 0x1d4ed8 : 0x2563eb) : 0x94a3b8;
                opR = isSelD ? 1.0 : 0.28;
                emR = isSelD ? 0x1e3a8a : 0x334155; emIR = isSelD ? 0.3 : 0.02;
                edR = isSelD ? 0x1d4ed8 : 0x64748b; edOp = isSelD ? 0.95 : 0.35;
                isAboveR = false;
              } else if (res.multiDong) {
                colR = isAddR ? 0xd97706 : (isSelR ? 0x2563eb : 0x3b82f6);
                opR = isSelR ? 1.0 : (isAboveR ? 0.16 : (isAddR ? 0.62 : 0.92));
                emR = isSelR ? 0x1e3a8a : (isAddR ? 0x92400e : 0x0b2f6b); emIR = isSelR ? 0.35 : (isAddR ? 0.25 : 0.16);
                edR = isSelR ? 0x1d4ed8 : (isAddR ? 0xb45309 : 0x1e40af); edOp = isAboveR ? 0.18 : 0.85;
              } else {
                colR = isSelR ? 0x2563eb : new THREE.Color(floorUseColor(sl.use || "주택")).getHex();
                opR = isSelR ? 1.0 : (isAboveR ? 0.18 : (isAddR ? 0.62 : 0.95));
                emR = isSelR ? 0x1e3a8a : (isAddR ? 0x92400e : 0x0f172a); emIR = isSelR ? 0.35 : (isAddR ? 0.25 : 0.05);
                edR = isSelR ? 0x1d4ed8 : (isAddR ? 0xb45309 : 0x475569); edOp = isAboveR ? 0.2 : 0.85;
              }
              var gR = extrude(sl.poly, sl.z0 + (sl.z0 > 0 ? 0.06 : 0), sl.z1 - 0.06);
              var matR = new THREE.MeshPhongMaterial({ color: colR, transparent: true, opacity: opR, shininess: 30, emissive: emR, emissiveIntensity: emIR, depthWrite: isAboveR ? false : true });
              var mR = new THREE.Mesh(gR, matR);
              mR.castShadow = true; mR.receiveShadow = false;
              slabGroup.add(mR);
              slabGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(gR), new THREE.LineBasicMaterial({ color: edR, transparent: true, opacity: edOp })));
              return;
            }
            if (res.pilotis && sl.index === 0) {
              var pPart3 = parkLayout.partial;
              if (pPart3 && pPart3.applies && pPart3.frontShopPoly && pPart3.frontShopPoly.length >= 3) {
                /* [2026.12.31.11] .57 — 부분 필로티: 뒤쪽 필로티 주차 바닥(열린 공간) + 구조 기둥 / 앞쪽 1층 상가 매스(불투명 벽체) */
                var rearG = extrude(pPart3.rearPilotisPoly, 0, 0.16);
                var rearM = new THREE.Mesh(rearG, new THREE.MeshPhongMaterial({ color: darkNow ? 0x64748b : 0x94a3b8, shininess: 0 }));
                rearM.receiveShadow = true; slabGroup.add(rearM);
                slabGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(rearG), new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.6 })));
                parkLayout.columns.forEach(function (cp) {
                  var clm = new THREE.Mesh(new THREE.BoxGeometry(0.5, sl.z1 - 0.16, 0.5), new THREE.MeshLambertMaterial({ color: darkNow ? 0x94a3b8 : 0x64748b }));
                  clm.position.set(cp[0], 0.16 + (sl.z1 - 0.16) / 2, -cp[1]);
                  clm.castShadow = true; clm.receiveShadow = true; slabGroup.add(clm);
                });
                var shopG = extrude(pPart3.frontShopPoly, 0.06, sl.z1 - 0.06);
                var shopM = new THREE.Mesh(shopG, new THREE.MeshPhongMaterial({ color: 0x2563eb, transparent: true, opacity: 0.94, shininess: 30, emissive: 0x0b2f6b, emissiveIntensity: 0.2 }));
                shopM.castShadow = true; slabGroup.add(shopM);
                slabGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(shopG), new THREE.LineBasicMaterial({ color: 0x0b2f6b, transparent: true, opacity: 0.9 })));
                try {
                  var shpCen = polyCentroid(pPart3.frontShopPoly);
                  var lblShop = roadLabelSprite("1층 상가 " + areaOne(pPart3.frontShopAreaM2), shpCen[0], -shpCen[1]);
                  if (lblShop) { lblShop.position.y = Math.max(2.2, (sl.z1 || 4.2) * 0.62); slabGroup.add(lblShop); }
                  /* 뒤쪽 필로티는 `P N/M대` 하나로 표기 — 상가·주차 라벨이 한 곳에 몰려 겹치는 것을 막는다 */
                  var rpCenP = polyCentroid(pPart3.rearPilotisPoly);
                  var lblPil = pLabelSprite("P " + pPart3.stallCount + "/" + (pPart3.required || pPart3.stallCount) + "대");
                  if (lblPil) { lblPil.position.set(rpCenP[0], 1.3, -rpCenP[1]); slabGroup.add(lblPil); }
                } catch (eSL3) {}
                parts.pilotisCols = parkLayout.columns.length; parts.shopMass = true;
                return;
              }
              /* 1층 필로티 — 바닥 판 + 회색 구조 기둥(층 전체 열린 공간) */
              var pg1 = extrude(sl.poly, 0, 0.16);
              var pm1 = new THREE.Mesh(pg1, new THREE.MeshPhongMaterial({ color: 0x94a3b8, shininess: 0 }));
              pm1.receiveShadow = true; slabGroup.add(pm1);
              parkLayout.columns.forEach(function (cp) {
                var clm = new THREE.Mesh(new THREE.BoxGeometry(0.5, sl.z1 - 0.16, 0.5), new THREE.MeshLambertMaterial({ color: darkNow ? 0x94a3b8 : 0x64748b }));
                clm.position.set(cp[0], 0.16 + (sl.z1 - 0.16) / 2, -cp[1]);
                clm.castShadow = true; clm.receiveShadow = true; slabGroup.add(clm);
              });
              slabGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(pg1), new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.6 })));
              parts.pilotisCols = parkLayout.columns.length;
              return;
            }
            var isFirst = sl.index === 0;
            /* [2026.12.29.5] 9번 — 층별 표에서 선택한 층은 강조(노랑), 위층은 반투명 슬라이스 */
            var selF = (typeof S.floorSel === "number" && S.floorSel >= 0) ? S.floorSel : null;
            var isSelF = selF != null && sl.index === selF;
            var isAbove = selF != null && sl.index > selF;
            var g2 = extrude(sl.poly, sl.z0 + (sl.z0 > 0 ? 0.08 : 0), sl.z1 - 0.08);
            var mat2 = new THREE.MeshPhongMaterial({ color: isSelF ? 0xf59e0b : (isFirst ? 0x2563eb : 0x3b82f6), transparent: true, opacity: isSelF ? 1.0 : (isAbove ? 0.16 : (isFirst ? 0.9 : 0.84)), shininess: 40, emissive: isSelF ? 0x7c2d12 : (isFirst ? 0x0b2f6b : 0x082355), emissiveIntensity: isSelF ? 0.45 : (isFirst ? 0.28 : 0.16), depthWrite: isAbove ? false : true });
            var m2 = new THREE.Mesh(g2, mat2);
            m2.castShadow = true; m2.receiveShadow = false;
            slabGroup.add(m2);
            slabGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(g2), new THREE.LineBasicMaterial({ color: isSelF ? 0xb45309 : (isFirst ? 0x0b2f6b : 0x1e40af), transparent: true, opacity: isAbove ? 0.18 : (isSelF || isFirst ? 0.9 : 0.65) })));
            if (isFirst) {
              try {
                var bbF = polyBBox(sl.poly);
                var doorW = Math.min(bbF.w * 0.5, 8), doorH = Math.min(2.6, (sl.z1 - sl.z0) * 0.62);
                var door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.12), new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.55 }));
                door.position.set(bbF.cx, 0.25 + doorH / 2, -bbF.minY + 0.02);
                slabGroup.add(door); parts.door = true;
              } catch (e) {}
            }
          } catch (e) {}
        });
        /* [2026.12.30.7] .42 — 10번: 지하1층 상가·근생 라벨 표시 */
        if (hasB1Slab && parcel && parcel.length >= 3) {
          try {
            var bcB1 = polyCentroid(parcel);
            var b1lbl = roadLabelSprite("지하1층 상가·근생", bcB1[0], -bcB1[1]);
            if (b1lbl) parkingGroup.add(b1lbl);
          } catch (eB1l) {}
        }
        /* 옥상 파라펫 — 최상부 슬래브 테두리 난간 */
        if (res.slabs.length) {
          try {
            var top = res.slabs[res.slabs.length - 1];
            var para = parapetMesh(top.poly, top.z1 - 0.02, DeckCalc.PARAPET_H, darkNow ? 0x94a3b8 : 0xcbd5e1);
            if (para) { slabGroup.add(para); parts.parapet = true; }
          } catch (e) {}
        }
        /* 주차 — 옥외/필로티 주차면 흰색 구획선 + P 마킹 / 지하 램프 / 기계식 타워 */
        try {
          var stallCol = darkNow ? 0xf8fafc : 0xffffff;
          var stallY = isPilotisMode(res.mode) ? 0.2 : 0.225;
          /* [2027.01.01.9] .75 1번 — 혼합(필로티+옥외): 필로티 안쪽 N대 + 잔여 마당 옥외 M대를 둘 다 그린다 */
          var _outSl = (parkLayout.outdoorStalls || []);
          if (parkLayout.stalls.length || _outSl.length) {
            /* [2026.12.30.7] .42 — 8번: 옥외 자주식은 어두운 아스팔트 바닥 패드 + 선명한 흰색 구획선 + P 마킹(라이트·다크 모두 선명) */
            if (res.mode === "outdoor" || _outSl.length) {
              var padMat = new THREE.MeshLambertMaterial({ color: darkNow ? 0x0f172a : 0x1f2937 });
              (res.mode === "outdoor" ? parkLayout.stalls : _outSl).forEach(function (st) {
                var pad = new THREE.Mesh(new THREE.BoxGeometry(st.w + 0.14, 0.03, st.d + 0.14), padMat);
                pad.position.set(st.cx, 0.2, -st.cy); pad.rotation.y = st.ang; pad.receiveShadow = true;
                parkingGroup.add(pad);
              });
            }
            var lpts = [];
            parkLayout.stalls.concat(_outSl).forEach(function (st) {
              var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
              for (var k = 0; k < 4; k++) {
                var a = cs[k], b2 = cs[(k + 1) % 4];
                lpts.push(new THREE.Vector3(a[0], stallY, -a[1]), new THREE.Vector3(b2[0], stallY, -b2[1]));
              }
            });
            parkingGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lpts), new THREE.LineBasicMaterial({ color: stallCol, transparent: true, opacity: 1 })));
            parts.stallLines = parkLayout.stalls.length + _outSl.length;
            parts.pilotisStalls = parkLayout.stalls.length;
            parts.outdoorStalls = _outSl.length;
            for (var pi = 0; pi < Math.min(4, parkLayout.stalls.length); pi++) {
              var spP = pSprite(parkLayout.stalls[pi].cx, stallY + 1.0, -parkLayout.stalls[pi].cy, 1.6);
              if (spP) parkingGroup.add(spP);
            }
            for (var pj = 0; pj < Math.min(2, _outSl.length); pj++) {
              var spO = pSprite(_outSl[pj].cx, 1.0, -_outSl[pj].cy, 1.6);
              if (spO) parkingGroup.add(spO);
            }
          }
          if (res.mode === "underground" && parkLayout.ramp) {
            var rp = parkLayout.ramp;
            var rc = rectCorners(rp.cx, rp.cy, rp.ang, rp.w, rp.d);
            var rg2 = extrude(rc, 0.18, 0.28);
            var rmesh = new THREE.Mesh(rg2, new THREE.MeshLambertMaterial({ color: darkNow ? 0x0f172a : 0x334155 }));
            rmesh.receiveShadow = true; parkingGroup.add(rmesh);
            addGroupLineSeg(parkingGroup, rc.concat([rc[0]]), 0.32, 0xf8fafc, 0.95);
            var rsp = roadLabelSprite("P ▼ 지하주차장 진입로", rp.cx, -rp.cy);
            if (rsp) parkingGroup.add(rsp);
          }
          /* [2026.12.31.20] .66 — 다가구·다세대는 기계식 타워를 3D에 그리지 않는다(매립·옥외 타워 모두 금지 — 안내 문구만) */
          var _isHouse3d = !!(res.parking && res.parking.households && res.parking.households.active);
          if (res.mode === "mechanical" && parkLayout.tower && !_isHouse3d) {
            var tw = parkLayout.tower;
            var tring = rectCorners(tw.cx, tw.cy, tw.ang, tw.size, tw.size);
            var tg2 = extrude(tring, 0, tw.h);
            var tmesh = new THREE.Mesh(tg2, new THREE.MeshLambertMaterial({ color: darkNow ? 0x64748b : 0x6b7280 }));
            tmesh.castShadow = true; tmesh.receiveShadow = true; parkingGroup.add(tmesh);
            parkingGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(tg2), new THREE.LineBasicMaterial({ color: darkNow ? 0xcbd5e1 : 0x334155, transparent: true, opacity: 0.85 })));
            for (var lv = 1; lv <= tw.levels; lv++) addGroupLineSeg(parkingGroup, tring.concat([tring[0]]), lv * 2.2 + 0.01, darkNow ? 0xcbd5e1 : 0x334155, 0.75);
            var tsp = pSprite(tw.cx, tw.h + 1.4, -tw.cy, 2.2);
            if (tsp) parkingGroup.add(tsp);
          }
        } catch (e) {}
        /* 정북 표시 — 북쪽(-Z) 방향 화살표 + N 배지
           [2027.01.01.7] .73 8번 — 우측 하단 안내 문구('드래그 회전…')와 겹치지 않도록
           방위표를 필지 안쪽으로 당기고 배지를 위(높이 14)로 올린다 */
        try {
          if (V.geom.parcelPoly) {
            var nx = polyCentroid(V.geom.parcelPoly)[0], ny = V.geom.northY + 2.2;
            var pts = [new THREE.Vector3(nx, 0.3, -ny), new THREE.Vector3(nx, 0.3, -(ny + 3.2))];
            cornerGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xb91c1c })));
            var cone = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.4, 8), new THREE.MeshBasicMaterial({ color: 0xb91c1c }));
            cone.position.set(nx, 0.3, -(ny + 4.2)); cone.rotation.x = -Math.PI / 2; cornerGroup.add(cone);
            var nBadge = northSprite(nx, -(ny + 6.6), 14);
            if (nBadge) cornerGroup.add(nBadge);
          }
        } catch (e) {}
        V._parts = parts;
        if (V.updateOcclusion) { try { V.updateOcclusion(); } catch (e) {} }
      };
      V.applySun = function () {
        var sp = DeckCalc.sunPosition(V.lat, V.season, V.hour);
        var v = sp.vector; /* x=동, y=북, z=위 */
        /* [2026.12.29.3] world z = -north → 한국 정오(방위 180°, 남쪽)에는 +Z(남)에서 비춰 그림자가 -Z(북)로 뻗는다 */
        sun.position.set(v[0] * 120, v[2] * 120 + 10, -v[1] * 120);
        sun.target.position.set(0, 0, 0);
        sun.intensity = Math.max(0.25, Math.min(1.5, v[2] * 1.5 + 0.25));
        var rd = document.getElementById("deckSolarReadout");
        if (rd) rd.textContent = (V.season === "winter" ? "동지 " : "하지 ") + fmtHour(V.hour) + " · 고도 " + sp.elevationDeg + "° · 방위 " + sp.azimuthDeg + "°";
      };
      function projectRect(pts3, cam) {
        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, any = false;
        for (var i = 0; i < pts3.length; i++) {
          var v = pts3[i].clone().project(cam);
          if (!isFinite(v.x) || !isFinite(v.y) || v.z > 1) continue;
          any = true; minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
        }
        return any ? { minX: minX, maxX: maxX, minY: minY, maxY: maxY } : null;
      }
      /* [2026.12.29.5] 카메라 → 신축 건물을 가리는 앞쪽 건물만 자동 반투명(opacity 0.22) + 외곽선 */
      V.updateOcclusion = function () {
        if (!V._bldRecs || !V._bldRecs.length || !V.geom) return;
        var parcel = V.geom.parcelPoly;
        if (!parcel || parcel.length < 3) return;
        camera.updateMatrixWorld();
        var pb = polyBBox(parcel);
        var H = V._totalH || 12;
        var tpts = [];
        [pb.minX, pb.maxX].forEach(function (x) { [pb.minY, pb.maxY].forEach(function (y) { [0, H].forEach(function (h) { tpts.push(new THREE.Vector3(x, h, -y)); }); }); });
        var tRect = projectRect(tpts, camera);
        if (!tRect) return;
        var tArea = Math.max(1e-6, (tRect.maxX - tRect.minX) * (tRect.maxY - tRect.minY));
        var tCenter = new THREE.Vector3((pb.minX + pb.maxX) / 2, H / 2, -(pb.minY + pb.maxY) / 2);
        var tDist = camera.position.distanceTo(tCenter);
        var tDepth = -tCenter.clone().applyMatrix4(camera.matrixWorldInverse).z;
        var camPos = camera.position;
        V._bldRecs.forEach(function (rec) {
          var bb = rec.bbox;
          var bpts = [];
          [bb.minX, bb.maxX].forEach(function (x) { [bb.minZ, bb.maxZ].forEach(function (z) { [0, bb.h].forEach(function (y) { bpts.push(new THREE.Vector3(x, y, z)); }); }); });
          var r = projectRect(bpts, camera);
          var occ = false;
          if (r) {
            var ox = Math.min(r.maxX, tRect.maxX) - Math.max(r.minX, tRect.minX);
            var oy = Math.min(r.maxY, tRect.maxY) - Math.max(r.minY, tRect.minY);
            if (ox > 0 && oy > 0 && (ox * oy) / tArea > 0.015) {
              var bc = new THREE.Vector3((bb.minX + bb.maxX) / 2, bb.h / 2, (bb.minZ + bb.maxZ) / 2);
              var bDepth = -bc.clone().applyMatrix4(camera.matrixWorldInverse).z;
              /* 카메라에 더 가깝고 실제로 대상 앞을 가로막는 앞쪽 건물만 */
              if (bDepth > 0 && bDepth < tDepth - 0.5 && camPos.distanceTo(bc) < tDist - 1) occ = true;
            }
          }
          if (rec.occ !== occ) {
            rec.occ = occ;
            rec.mat.transparent = occ; rec.mat.opacity = occ ? 0.22 : 1; rec.mat.depthWrite = !occ; rec.mat.needsUpdate = true;
            rec.edges.visible = occ;
            rec.mesh.castShadow = !occ;
          }
        });
      };
      V.applyCamera = function () {
        var azr = V.az * Math.PI / 180, elr = V.el * Math.PI / 180;
        var totalH = V._totalH || (Number(V.inputs.floors) || base.floors) * (Number(V.inputs.floorHeightM) || DeckCalc.FLOOR_H);
        var tx = 0, ty = Math.max(4, totalH * 0.42), tz = 0;
        /* [2026.12.29.3] az=0(정면) → 남쪽(+Z)에서 북쪽(-Z)을 바라봄 · 화면 오른쪽 = 동(+X) */
        camera.position.set(Math.sin(azr) * Math.cos(elr) * V.dist, ty + Math.sin(elr) * V.dist, Math.cos(azr) * Math.cos(elr) * V.dist);
        camera.lookAt(tx, ty, tz);
        try { V.updateOcclusion(); } catch (e) {}
      };
      V.resize = function () {
        var w = (V.stage && V.stage.clientWidth) || 480, h = (V.stage && V.stage.clientHeight) || 320;
        if (w < 10 || h < 10) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
        V.dirty = true;
      };
      V.capture = function () {
        V.resize();
        var wasDark = isDarkTheme();
        /* [2026.12.29.5] 다크모드에서도 PPT 흰 종이에 어울리는 밝은 배경으로 캡처 */
        if (wasDark) V._captureLight = true;
        V.rebuildGeometry(); V.applySun(); V.applyCamera();
        var prevBg = scene.background;
        if (wasDark) { scene.background = new THREE.Color(0xf8fafc); ground.visible = false; grid.visible = false; }
        renderer.render(scene, camera);
        var url = null;
        try { url = V.canvas.toDataURL("image/png"); } catch (e) {}
        if (wasDark) {
          scene.background = prevBg; ground.visible = true; grid.visible = true; V._captureLight = false;
          try { V.rebuildGeometry(); V.applySun(); V.applyCamera(); renderer.render(scene, camera); } catch (e) {}
          V.dirty = true;
        }
        return url;
      };
      /* 내부 검증용 참조(읽기 전용) — 방향·태양·도로 그룹 확인 */
      V._three = { scene: scene, camera: camera, sun: sun, ground: ground, grid: grid, groups: { parcel: parcelGroup, road: roadGroup, bld: bldGroup, slab: slabGroup, corner: cornerGroup, parking: parkingGroup } };
      V.rebuildGeometry();
      updateChips();
      V.applySun();
      V.resize();
      if (global.ResizeObserver) { V.ro = new ResizeObserver(function () { V.resize(); }); V.ro.observe(V.stage); }
      var loop = function () {
        if (V.destroyed) return;
        if (V.dirty) { V.dirty = false; try { V.applyCamera(); renderer.render(scene, camera); } catch (e) {} }
        V.raf = global.requestAnimationFrame(loop);
      };
      loop();
      V.destroy = function () {
        V.destroyed = true;
        try { global.cancelAnimationFrame(V.raf); } catch (e) {}
        try { if (V.ro) V.ro.disconnect(); } catch (e) {}
        try { renderer.dispose(); } catch (e) {}
      };
      V.rebuildGeometry(); V.dirty = true;
    }

    /* ── Canvas 2D 아이소메트릭 폴백 ── */
    function RingAvg(ring, k) { return ring.reduce(function (s, p) { return s + p[k]; }, 0) / (ring.length || 1); }
    function startCanvas2D() {
      V.mode = "canvas2d";
      var ctx = V.canvas.getContext("2d");
      if (!ctx) {
        var svg = document.getElementById("deck3dSvg");
        if (svg) { svg.classList.add("show"); svg.innerHTML = '<text x="20" y="30" font-size="13" fill="#64748b">3D 엔진을 사용할 수 없어 간단한 도식으로 표시합니다.</text>'; }
        V.destroy = function () { V.destroyed = true; };
        return;
      }
      V.resize = function () {
        var w = (V.stage && V.stage.clientWidth) || 480, h = (V.stage && V.stage.clientHeight) || 320;
        var dpr = Math.min(2, global.devicePixelRatio || 1);
        V.canvas.width = Math.round(w * dpr); V.canvas.height = Math.round(h * dpr);
        V._w = w; V._h = h; V._dpr = dpr; V.dirty = true;
      };
      function project(pt, cam) {
        /* world: x=동, y=북, z=위 */
        var rel = [pt[0] - cam.pos[0], pt[1] - cam.pos[1], pt[2] - cam.pos[2]];
        var cx = rel[0] * cam.right[0] + rel[1] * cam.right[1] + rel[2] * cam.right[2];
        var cy = rel[0] * cam.up[0] + rel[1] * cam.up[1] + rel[2] * cam.up[2];
        var cz = rel[0] * cam.fwd[0] + rel[1] * cam.fwd[1] + rel[2] * cam.fwd[2];
        if (cz < 0.5) return null;
        return [cam.cx + cx * cam.f / cz, cam.cy - cy * cam.f / cz, cz];
      }
      function makeCam() {
        var azr = V.az * Math.PI / 180, elr = V.el * Math.PI / 180;
        var totalH2 = V._totalH || (Number(V.inputs.floors) || base.floors) * (Number(V.inputs.floorHeightM) || DeckCalc.FLOOR_H);
        var tz = Math.max(3, totalH2 * 0.42);
        var pos = [Math.sin(azr) * Math.cos(elr) * V.dist, -Math.cos(azr) * Math.cos(elr) * V.dist, tz + Math.sin(elr) * V.dist];
        var target = [0, 0, tz];
        var fwd = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]];
        var fl = Math.hypot(fwd[0], fwd[1], fwd[2]) || 1; fwd = [fwd[0] / fl, fwd[1] / fl, fwd[2] / fl];
        var right = [fwd[1], -fwd[0], 0]; /* fwd × up(0,0,1) → +X(동)이 화면 오른쪽 */
        var rl = Math.hypot(right[0], right[1], right[2]) || 1; right = [right[0] / rl, right[1] / rl, right[2] / rl];
        var up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
        if (up[2] < 0) up = [-up[0], -up[1], -up[2]];
        var w = V._w || 480, h = V._h || 320;
        var f = (h / 2) / Math.tan(19 * Math.PI / 180);
        return { pos: pos, fwd: fwd, right: right, up: up, f: f, cx: w / 2, cy: h / 2 };
      }
      V.capture = function () {
        V.resize(); V.renderNow();
        try { return V.canvas.toDataURL("image/png"); } catch (e) { return null; }
      };
      function segHitsBox2d(p0, p1, minX, maxX, minY, maxY, maxZ) {
        var lo = 0, hi = 0.999;
        var d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
        var mins = [minX, minY, 0], maxs = [maxX, maxY, maxZ];
        for (var i = 0; i < 3; i++) {
          if (Math.abs(d[i]) < 1e-9) { if (p0[i] < mins[i] || p0[i] > maxs[i]) return false; continue; }
          var t1 = (mins[i] - p0[i]) / d[i], t2 = (maxs[i] - p0[i]) / d[i];
          if (t1 > t2) { var tt = t1; t1 = t2; t2 = tt; }
          lo = Math.max(lo, t1); hi = Math.min(hi, t2);
          if (lo > hi) return false;
        }
        return lo > 0.001 && hi < 0.999 && lo < hi;
      }
      V.renderNow = function () {
        var w = V._w || 480, h = V._h || 320, dpr = V._dpr || 1;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        if (!V.geom) return;
        var cam = makeCam();
        var sp = DeckCalc.sunPosition(V.lat, V.season, V.hour);
        var sunV = sp.vector;
        var faces = [];
        /* [2026.12.29.5] 도로 — 매끈한 단일 톤 아스팔트 면(필지 외곽선 없음) + 중앙 점선 */
        var dark2d = false;
        try { dark2d = document.documentElement.getAttribute("data-theme") === "dark"; } catch (e) {}
        var roadFill2d = dark2d ? "#334155" : "#475569";
        (V.geom.roads || []).forEach(function (rd) {
          try {
            if (rd.kind === "polygon" && rd.ring && rd.ring.length >= 3) {
              var rp = rd.ring.map(function (q) { return project([q[0], q[1], 0.04], cam); });
              if (rp.some(function (q) { return !q; })) return;
              ctx.beginPath(); rp.forEach(function (q, i) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
              ctx.fillStyle = roadFill2d; ctx.globalAlpha = 0.96; ctx.fill(); ctx.globalAlpha = 1;
            } else if (rd.kind === "line" && rd.path && rd.path.length >= 2) {
              var lp2 = rd.path.map(function (q) { return project([q[0], q[1], 0.04], cam); });
              if (lp2.some(function (q) { return !q; })) return;
              var midP = rd.path[Math.floor(rd.path.length / 2)];
              var pa = project([midP[0], midP[1], 0.04], cam), pb = project([midP[0] + (rd.width || 7), midP[1], 0.04], cam);
              var pxW = (pa && pb) ? Math.max(2, Math.hypot(pb[0] - pa[0], pb[1] - pa[1])) : 6;
              ctx.strokeStyle = roadFill2d; ctx.lineWidth = pxW; ctx.lineJoin = "round"; ctx.lineCap = "butt";
              ctx.beginPath(); lp2.forEach(function (q, i) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.stroke();
            }
          } catch (e) {}
        });
        var centerLines2d = (V.geom.roadLines && V.geom.roadLines.length) ? V.geom.roadLines : (V.geom.roads || []).filter(function (rd) { return rd.kind === "line" && rd.path; });
        centerLines2d.forEach(function (ln) {
          try {
            var cp2 = ln.path.map(function (q) { return project([q[0], q[1], 0.11], cam); });
            if (cp2.some(function (q) { return !q; })) return;
            ctx.strokeStyle = dark2d ? "rgba(253,230,138,.9)" : "rgba(254,249,195,.9)";
            ctx.lineWidth = 1.2; ctx.setLineDash([6, 5]);
            ctx.beginPath(); cp2.forEach(function (q, i) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.stroke(); ctx.setLineDash([]);
          } catch (e) {}
        });
        /* 그림자 — 지면에 투영 */
        var drawShadowPoly = function (ring, heightM) {
          if (V.season === "winter" && sp.elevationDeg > 1) { /* 낮은 태양 */ }
          var k = Math.max(0.15, Math.min(6, heightM / Math.max(0.18, sunV[2])));
          var off = [-sunV[0] * k, -sunV[1] * k];
          var pts = ring.map(function (p) { return project([p[0] + off[0], p[1] + off[1], 0.02], cam); });
          if (pts.some(function (p) { return !p; })) return;
          ctx.beginPath(); pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
          ctx.closePath(); ctx.fillStyle = "rgba(15,23,42,.13)"; ctx.fill();
        };
        V.geom.buildings.forEach(function (b) { drawShadowPoly(b.ring, b.height); });
        var slabRes = V.currentSlabs();
        if (slabRes.slabs.length) drawShadowPoly(slabRes.slabs[slabRes.slabs.length - 1].poly, slabRes.slabs[slabRes.slabs.length - 1].z1);
        /* 지면 */
        var parcel = V.geom.parcelPoly;
        if (parcel) {
          var pp = parcel.map(function (p) { return project([p[0], p[1], 0.05], cam); });
          if (!pp.some(function (p) { return !p; })) {
            ctx.beginPath(); pp.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }); ctx.closePath();
            ctx.fillStyle = "#d6e4d2"; ctx.fill(); ctx.strokeStyle = "#1e3a5f"; ctx.lineWidth = 1.4; ctx.stroke();
          }
        }
        /* 면 만들기 */
        var addPrism = function (ring, z0, z1, baseCol, isSlab, alphaIn, strokeIn) {
          var n = ring.length; if (n < 3) return;
          var alphaV = alphaIn == null ? (isSlab ? 0.86 : 1) : alphaIn;
          var lit = function (nrm, base) {
            var d = nrm[0] * sunV[0] + nrm[1] * sunV[1] + nrm[2] * sunV[2];
            var b = Math.max(0.35, Math.min(1.15, 0.58 + 0.55 * Math.max(0, d)));
            return [Math.min(255, Math.round(base[0] * b)), Math.min(255, Math.round(base[1] * b)), Math.min(255, Math.round(base[2] * b))];
          };
          for (var i = 0; i < n; i++) {
            var A = ring[i], B = ring[(i + 1) % n];
            var dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy) || 1;
            var nrm = [dy / len, -dx / len, 0];
            var pts3 = [[A[0], A[1], z0], [B[0], B[1], z0], [B[0], B[1], z1], [A[0], A[1], z1]];
            var pr = pts3.map(function (p) { return project(p, cam); });
            if (pr.some(function (p) { return !p; })) continue;
            var depth = (pts3[0][0] + pts3[1][0] + pts3[2][0] + pts3[3][0]) / 4 * cam.fwd[0] + (pts3[0][1] + pts3[1][1] + pts3[2][1] + pts3[3][1]) / 4 * cam.fwd[1] + (pts3[0][2] + pts3[1][2] + pts3[2][2] + pts3[3][2]) / 4 * cam.fwd[2];
            var col = lit(nrm, baseCol);
            faces.push({ pts: pr, depth: depth, fill: "rgb(" + col[0] + "," + col[1] + "," + col[2] + ")", alpha: alphaV, stroke: strokeIn || (isSlab ? "rgba(29,64,175,.55)" : "rgba(71,85,105,.25)") });
          }
          var top = ring.map(function (p) { return project([p[0], p[1], z1], cam); });
          if (!top.some(function (p) { return !p; })) {
            var colT = lit([0, 0, 1], baseCol);
            var tz = RingAvg(ring, 2);
            var tx = RingAvg(ring, 0);
            var ty = RingAvg(ring, 1);
            faces.push({ pts: top, depth: tx * cam.fwd[0] + ty * cam.fwd[1] + tz * cam.fwd[2], fill: "rgb(" + colT[0] + "," + colT[1] + "," + colT[2] + ")", alpha: Math.min(1, alphaV + 0.04), stroke: strokeIn || (isSlab ? "rgba(29,64,175,.65)" : "rgba(71,85,105,.3)") });
          }
        };
        /* [2026.12.29.5] 가리는 앞쪽 건물만 자동 반투명 — 카메라→신축 건물 중심 선분 교차 판정 */
        var slabRes = V.currentSlabs();
        var tCen = polyCentroid(parcel || [[0, 0]]);
        var tPoint2 = [tCen[0], tCen[1], (slabRes.totalH || 10) * 0.5];
        var camPos2 = cam.pos;
        V.geom.buildings.forEach(function (b, i) {
          var baseCol = i % 2 === 0 ? [156, 163, 175] : [203, 213, 225];
          var bb2 = polyBBox(b.ring);
          var occ2 = segHitsBox2d(camPos2, tPoint2, bb2.minX, bb2.maxX, bb2.minY, bb2.maxY, b.height);
          if (occ2) addPrism(b.ring, 0, b.height, baseCol, false, 0.28, "rgba(71,85,105,.6)");
          else addPrism(b.ring, 0, b.height, baseCol, false);
        });
        var park2 = layoutParking(V, slabRes);
        V.parking = { required: park2.required, mode: park2.mode, label: slabRes.parking ? slabRes.parking.modeLabel : "", stalls: park2.stalls.length + (park2.outdoorStalls || []).length,
          pilotisStalls: park2.stalls.length, outdoorStalls: (park2.outdoorStalls || []).length, hybrid: park2.hybrid || null,
          costMan: slabRes.parking ? slabRes.parking.costMan : 0, capacity: park2.capacity || 0, columns: park2.columns.length,
          ramp: park2.ramp, tower: park2.tower,
          partial: (park2.partial && park2.partial.applies) ? { applies: true, frontShopAreaM2: park2.partial.frontShopAreaM2, rearPilotisAreaM2: park2.partial.rearPilotisAreaM2,
            stallCount: park2.partial.stallCount, required: park2.partial.required, depthM: park2.partial.depthM, widthM: park2.partial.widthM, ang: park2.partial.ang } : { applies: false } };
        V._parts2d = { pilotisCols: park2.columns.length, stallLines: park2.stalls.length + (park2.outdoorStalls || []).length, tower: !!park2.tower, ramp: !!park2.ramp, partial: !!(park2.partial && park2.partial.applies) };
        slabRes.slabs.forEach(function (sl) {
          if (sl.basement) { addPrism(sl.poly, sl.z0 + 0.05, sl.z1 - 0.05, [100, 116, 139], true, 0.45); return; }
          if (slabRes.remodel) {
            var selF2r = (typeof S.floorSel === "number" && S.floorSel >= 0) ? S.floorSel : null;
            var colR2 = [148, 163, 184];
            try { var hcR2 = String(floorUseColor(sl.use || "주택")).replace("#", ""); if (hcR2.length === 6) colR2 = [parseInt(hcR2.slice(0, 2), 16), parseInt(hcR2.slice(2, 4), 16), parseInt(hcR2.slice(4, 6), 16)]; } catch (eC2) {}
            if (selF2r != null && sl.index === selF2r) colR2 = [37, 99, 235];
            var alphaR2 = selF2r != null && sl.index > selF2r ? 0.2 : (sl.added ? 0.62 : 0.92);
            addPrism(sl.poly, sl.z0 + (sl.z0 > 0 ? 0.06 : 0), sl.z1 - 0.06, colR2, true, alphaR2);
            return;
          }
          if (slabRes.pilotis && sl.index === 0) {
            var pPart2 = park2.partial;
            if (pPart2 && pPart2.applies && pPart2.frontShopPoly && pPart2.frontShopPoly.length >= 3) {
              /* [2026.12.31.11] .57 — 2D 폴백 부분 필로티: 뒤쪽 주차 바닥 + 기둥 / 앞쪽 1층 상가 매스 */
              addPrism(pPart2.rearPilotisPoly, 0, 0.16, [148, 163, 184], false);
              park2.columns.forEach(function (cp3) {
                var sq = [[cp3[0] - 0.25, cp3[1] - 0.25], [cp3[0] + 0.25, cp3[1] - 0.25], [cp3[0] + 0.25, cp3[1] + 0.25], [cp3[0] - 0.25, cp3[1] + 0.25]];
                addPrism(sq, 0.16, sl.z1, [100, 116, 139], false);
              });
              addPrism(pPart2.frontShopPoly, 0.06, sl.z1 - 0.06, [37, 99, 235], false, 0.96);
              return;
            }
            addPrism(sl.poly, 0, 0.16, [148, 163, 184], false);
            park2.columns.forEach(function (cp3) {
              var sq = [[cp3[0] - 0.25, cp3[1] - 0.25], [cp3[0] + 0.25, cp3[1] - 0.25], [cp3[0] + 0.25, cp3[1] + 0.25], [cp3[0] - 0.25, cp3[1] + 0.25]];
              addPrism(sq, 0.16, sl.z1, [100, 116, 139], false);
            });
            return;
          }
          var colS = sl.index === 0 ? [37, 99, 235] : [59, 130, 246];
          var selF2 = (typeof S.floorSel === "number" && S.floorSel >= 0) ? S.floorSel : null;
          if (selF2 != null && sl.index === selF2) colS = [245, 158, 11];
          var alphaS = selF2 != null && sl.index > selF2 ? 0.16 : 0.86;
          addPrism(sl.poly, sl.z0 + (sl.z0 > 0 ? 0.08 : 0), sl.z1 - 0.08, colS, true, alphaS);
        });
        if (park2.tower) addPrism(rectCorners(park2.tower.cx, park2.tower.cy, park2.tower.ang, park2.tower.size, park2.tower.size), 0, park2.tower.h, [107, 114, 128], false);
        if (park2.ramp) addPrism(rectCorners(park2.ramp.cx, park2.ramp.cy, park2.ramp.ang, park2.ramp.w, park2.ramp.d), 0.18, 0.3, [51, 65, 85], false);
        faces.sort(function (a, b) { return b.depth - a.depth; });
        faces.forEach(function (f) {
          ctx.beginPath(); f.pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }); ctx.closePath();
          ctx.globalAlpha = f.alpha; ctx.fillStyle = f.fill; ctx.fill(); ctx.globalAlpha = 1;
          if (f.stroke) { ctx.strokeStyle = f.stroke; ctx.lineWidth = f.alpha < 0.5 ? 1.1 : 0.7; ctx.stroke(); }
        });
        /* [2026.12.29.5] 주차면 구획선(흰색) + P 마킹 — 2D 폴백도 표시 */
        try {
          var stY2 = isPilotisMode(slabRes.mode) ? 0.2 : 0.22;
          var _out2 = park2.outdoorStalls || [];
          /* [2026.12.30.7] .42 — 8번: 옥외 자주식 아스팔트 바닥 패드 ([2027.01.01.9] .75 혼합이면 마당 옥외분만) */
          if (slabRes.mode === "outdoor" || _out2.length) {
            (slabRes.mode === "outdoor" ? park2.stalls : _out2).forEach(function (st) {
              var pcs = rectCorners(st.cx, st.cy, st.ang, st.w + 0.14, st.d + 0.14).map(function (q) { return project([q[0], q[1], 0.2], cam); });
              if (pcs.some(function (q) { return !q; })) return;
              ctx.beginPath(); pcs.forEach(function (q, i) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
              ctx.fillStyle = dark2d ? "#0f172a" : "#1f2937"; ctx.globalAlpha = 0.92; ctx.fill(); ctx.globalAlpha = 1;
            });
          }
          ctx.strokeStyle = dark2d ? "#f8fafc" : "#ffffff"; ctx.lineWidth = 1.4;
          park2.stalls.concat(_out2).forEach(function (st) {
            var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d).map(function (q) { return project([q[0], q[1], stY2], cam); });
            if (cs.some(function (q) { return !q; })) return;
            ctx.beginPath(); cs.forEach(function (q, i) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath(); ctx.stroke();
          });
          if (park2.stalls.length) {
            var q0 = project([park2.stalls[0].cx, park2.stalls[0].cy, stY2 + 1.0], cam);
            if (q0) { ctx.fillStyle = "#2563eb"; ctx.beginPath(); ctx.arc(q0[0], q0[1], 7, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "900 10px sans-serif"; ctx.textAlign = "center"; ctx.fillText("P", q0[0], q0[1] + 3.5); ctx.textAlign = "left"; }
          }
        } catch (e) {}
        /* 북쪽 화살표 */
        try {
          var nb = project([polyCentroid(parcel || [[0, 0]])[0], V.geom.northY + 2.2, 0.2], cam);
          var nt = project([polyCentroid(parcel || [[0, 0]])[0], V.geom.northY + 5.4, 0.2], cam);
          if (nb && nt) {
            ctx.strokeStyle = "#b91c1c"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(nb[0], nb[1]); ctx.lineTo(nt[0], nt[1]); ctx.stroke();
            ctx.fillStyle = "#b91c1c"; ctx.font = "bold 11px sans-serif"; ctx.fillText("N", nt[0] - 4, nt[1] - 4);
          }
        } catch (e) {}
      };
      V.loadState = updateChips();
      V.resize();
      if (global.ResizeObserver) { V.ro = new ResizeObserver(function () { V.resize(); }); V.ro.observe(V.stage); }
      var loop2 = function () {
        if (V.destroyed) return;
        if (V.dirty) { V.dirty = false; try { V.renderNow(); } catch (e) {} }
        V.raf = global.requestAnimationFrame(loop2);
      };
      loop2();
      V.destroy = function () {
        V.destroyed = true;
        try { global.cancelAnimationFrame(V.raf); } catch (e) {}
        try { if (V.ro) V.ro.disconnect(); } catch (e) {}
      };
      V.dirty = true;
    }

    function fmtHour(h) {
      var hh = Math.floor(Number(h) || 0), mm = Math.round(((Number(h) || 0) - hh) * 60);
      return String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
    }

    function bindViewerControls(V, isThree) {
      var stage = V.stage;
      if (!stage) return;
      var drag = null, pinch = null;
      stage.addEventListener("pointerdown", function (e) {
        if (e.target && e.target.closest && e.target.closest("button")) return;
        try { stage.setPointerCapture(e.pointerId); } catch (er) {}
        drag = { x: e.clientX, y: e.clientY, az: V.az, el: V.el };
      });
      stage.addEventListener("pointermove", function (e) {
        if (!drag) return;
        V.az = drag.az - (e.clientX - drag.x) * 0.45;
        V.el = Math.max(6, Math.min(82, drag.el + (e.clientY - drag.y) * 0.32));
        V.dirty = true;
      });
      var endDrag = function (e) { drag = null; try { if (e && e.pointerId != null) stage.releasePointerCapture(e.pointerId); } catch (er) {} };
      stage.addEventListener("pointerup", endDrag);
      stage.addEventListener("pointercancel", endDrag);
      stage.addEventListener("wheel", function (e) {
        e.preventDefault();
        V.dist = Math.max(20, Math.min(170, V.dist * (e.deltaY > 0 ? 1.09 : 0.92)));
        V.dirty = true;
      }, { passive: false });
      stage.addEventListener("touchstart", function (e) {
        if (e.touches && e.touches.length === 2) {
          var dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
          pinch = { d: Math.hypot(dx, dy), dist: V.dist };
          drag = null;
        }
      }, { passive: true });
      stage.addEventListener("touchmove", function (e) {
        if (pinch && e.touches && e.touches.length === 2) {
          e.preventDefault();
          var dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
          var d = Math.hypot(dx, dy);
          if (d > 4) { V.dist = Math.max(20, Math.min(170, pinch.dist * (pinch.d / d))); V.dirty = true; }
        }
      }, { passive: false });
      stage.addEventListener("touchend", function () { pinch = null; }, { passive: true });
      /* 시점 버튼 */
      var box = document.getElementById("deck3dBox");
      if (box) {
        box.querySelectorAll("[data-deck-view]").forEach(function (b) {
          b.addEventListener("click", function () {
            var v = b.dataset.deckView;
            if (v === "front") { V.az = 0; V.el = 16; V.dist = 78; }
            else if (v === "aerial") { V.az = 38; V.el = 46; V.dist = 104; }
            else if (v === "north") { V.az = 180; V.el = 18; V.dist = 78; }
            else { V.az = VIEW3D.az; V.el = VIEW3D.el; V.dist = VIEW3D.dist; }
            box.querySelectorAll("[data-deck-view]").forEach(function (x) { x.classList.toggle("on", x === b && v !== "reset"); });
            V.dirty = true;
          });
        });
      }
      /* 일조권 토글 · 태양 */
      var tg = document.getElementById("deckSetbackToggle");
      if (tg) tg.addEventListener("change", function () {
        V.inputs.setbackOn = !!tg.checked;
        var pkSb = S.purpose === "remodel" ? "remodel" : "rebuild";
        if (S.inputs[pkSb]) S.inputs[pkSb].setbackOn = !!tg.checked;
        updateChips();
        if (V.rebuildGeometry) V.rebuildGeometry();
        V.dirty = true;
        patchOutputs();
      });
      var season = document.getElementById("deckSolarSeason");
      if (season) season.addEventListener("change", function () { V.season = season.value === "summer" ? "summer" : "winter"; applySunSafe(); });
      var hour = document.getElementById("deckSolarHour");
      if (hour) hour.addEventListener("input", function () { V.hour = Number(hour.value) || 12; applySunSafe(); });
      function applySunSafe() {
        if (V.mode === "three" && V.applySun) V.applySun();
        else {
          var sp = DeckCalc.sunPosition(V.lat, V.season, V.hour);
          var rd = document.getElementById("deckSolarReadout");
          if (rd) rd.textContent = (V.season === "winter" ? "동지 " : "하지 ") + fmtHour(V.hour) + " · 고도 " + sp.elevationDeg + "° · 방위 " + sp.azimuthDeg + "°";
        }
        V.dirty = true;
      }
      V.applySunSafe = applySunSafe;
      applySunSafe();
    }

    V.updateProps = function () {
      /* 입력값 변경 · 케이스 전환 후 3D 반영 */
      if (isRemodel) {
        V.inputs = inp("remodel");
        updateChips();
        if (V.rebuildGeometry) V.rebuildGeometry();
        V.dirty = true;
        return;
      }
      if (!S.cases) return;
      base = S.cases.filter(function (x) { return x.key === inp("rebuild").caseKey; })[0] || S.cases[0];
      V.base = base; V.inputs = inp("rebuild");
      updateChips();
      if (V.rebuildGeometry) V.rebuildGeometry();
      V.dirty = true;
    };
    V.setCase = function (c) { base = c; V.base = c; V.inputs = inp("rebuild"); updateChips(); if (V.rebuildGeometry) V.rebuildGeometry(); V.dirty = true; };
    V.setFloorSel = function (k) { S.floorSel = k; if (V.rebuildGeometry) { try { V.rebuildGeometry(); } catch (e) {} } V.dirty = true; };
    /* [2027.01.01.18] .84 6번 — 리모델링 동별 탭 선택 시 3D 강조(그 동만 진한 파란색 · 나머지 연한 회색) */
    V.setFloorDong = function (k) { S.floorDong = (k == null || k === "") ? null : Number(k); if (V.rebuildGeometry) { try { V.rebuildGeometry(); } catch (e) {} } V.dirty = true; };

    /* 초기 값 */
    updateChips();
    ensureThreeLoaded().then(function (THREE) { startEngine(THREE); });
    bindViewerControls(V, false);
  }
  function show3dFallbackNote(e) {
    var host = document.getElementById("deck3dHost");
    if (host) host.innerHTML = '<div class="deck-note">3D 뷰어를 초기화하지 못했어요: ' + esc((e && e.message) || e) + '</div>';
  }
  function fmtHour(h) {
    var hh = Math.floor(Number(h) || 0), mm = Math.round(((Number(h) || 0) - hh) * 60);
    return String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
  }
  function captureViewer() {
    if (!S.viewer) return null;
    try {
      if (S.viewer.dataPromise && !S.viewer.dataPromise._done) { /* 비동기 대기는 buildPreview 에서 */ }
      return S.viewer.capture ? S.viewer.capture() : null;
    } catch (e) { return null; }
  }

  /* ══════════════════════════ [2026.12.29.5] 9·11번 — 층별 정보 표 + 3D 층별 컷어웨이 평면도 ══════════════════════════ */
  /* UI 상태(S)가 없는 단위 테스트(quickjs)에서도 같은 기본 입력 계산이 돌도록 S 접근을 한 곳으로 */
  function deckContextBuildings() {
    try { return (typeof S !== "undefined" && S) ? (S.contextBuildings || null) : null; } catch (eCB) { return null; }
  }
  function ensureFloorUses(D, cases, ins) {
    if (!D || !ins) return;
    var c = null;
    for (var i = 0; i < (cases || []).length; i++) if (cases[i].key === ins.caseKey) c = cases[i];
    if (!c) c = (cases || [])[0];
    if (!c) return;
    ins._ctxBuildings = deckContextBuildings() || ins._ctxBuildings || null;
    if (DeckCalc.isShophouseCase(c.name)) {
      var floors = Math.max(1, Math.round(Number(ins.floors) || c.floors || 1));
      /* [2026.12.31.5] .51 — 4번: 사용자가 층 용도를 직접 바꾸지 않았으면 매번 자동 추천으로 다시 계산한다
         (기존 건물 층별현황이 늦게 도착해도 기존 구조·주변 구조로 바로 반영) */
      var userTouchedF = !!(ins._touched && ins._touched.floorUses);
      if (!userTouchedF) {
        var arrAuto = DeckCalc.normalizedFloorUses(D, c, { floorUses: null }, floors, deckContextBuildings());
        while (arrAuto.length < floors) arrAuto.push(arrAuto[arrAuto.length - 1] || "주택");
        ins.floorUses = arrAuto.slice(0, floors);
      } else if (!Array.isArray(ins.floorUses) || !ins.floorUses.length) {
        ins.floorUses = DeckCalc.normalizedFloorUses(D, c, ins, floors, deckContextBuildings());
      } else if (ins.floorUses.length < floors) {
        var arr = ins.floorUses.slice();
        while (arr.length < floors) arr.push(arr[arr.length - 1] || "주택");
        ins.floorUses = arr;
      } else if (ins.floorUses.length > floors) {
        ins.floorUses = ins.floorUses.slice(0, floors);
      }
    } else {
      ins.floorUses = null;
    }
  }
  function remodelSnapshot() {
    var D = S.D; if (!D) return null;
    var ins = inp("remodel");
    /* [2026.12.31.20] .66 — 지하층에 '주택'이 저장돼 있으면(리모델링 초기 자동 세팅 포함) 대장 용도로 되돌린다 */
    if (ins) { try { sanitizeRemodelUnderUses(D, ins); } catch (eRmU) {} }
    /* [2026.12.30.7] .42 — 7번: 불가(blocked) 세부 시설 선택값은 auto로 안전 복귀(저장값 포함) */
    if (ins && Array.isArray(ins.floorFacilities)) { var sfr = DeckCalc.sanitizeFacilities(D, ins.floorFacilities); for (var sri = 0; sri < sfr.length; sri++) ins.floorFacilities[sri] = sfr[sri]; }
    var r = DeckCalc.calcRemodel(ins, D);
    var fp = DeckCalc.remodelFloorProgram(D, ins, r);
    return { D: D, ins: ins, base: null, r: r, fp: fp, remodel: true };
  }
  function rebuildSnapshot() {
    var D = S.D; if (!D) return null;
    if (S.purpose === "remodel") return remodelSnapshot();
    var ins = inp("rebuild");
    /* [2026.12.30.7] .42 — 7번: 불가(blocked) 세부 시설 선택값은 auto로 안전 복귀(저장값 포함) */
    if (ins && Array.isArray(ins.floorFacilities)) { var sfb = DeckCalc.sanitizeFacilities(D, ins.floorFacilities); for (var sbi = 0; sbi < sfb.length; sbi++) ins.floorFacilities[sbi] = sfb[sbi]; }
    var cases = S.cases || DeckCalc.recommendCases(D, { target: S.target });
    S.cases = cases;
    ensureFloorUses(D, cases, ins);
    var base = cases.filter(function (x) { return x.key === ins.caseKey; })[0] || cases[0];
    var r = DeckCalc.calcRebuild(ins, D, cases);
    var fp = DeckCalc.floorProgram(D, base, ins, r);
    return { D: D, ins: ins, base: base, r: r, fp: fp };
  }
  /* [2026.12.30.7] .42 — 9번: 층별 정보 표 → 건물 단면도 스택(map.css .bld-section 본뜸) · 6번 합계 배지 제거 · 7번 blocked 세부 시설 제외 */
  function facilityOptionsUsable(D) {
    var facOpts = [];
    try { facOpts = DeckCalc.floorFacilityOptions(D || S.D || {}); } catch (e) { facOpts = []; }
    /* [2026.12.30.7] .42 — 7번: blocked(불가) 시설은 리스트에서 아예 제외 */
    return (facOpts || []).filter(function (f) { return f.status !== "blocked"; });
  }
  function floorUseSelectHtml(k, use, label) {
    /* [2026.12.30.10] .45 — 9번: 자동 주차로 1층이 필로티로 고정된 경우 활성 select 대신 비활성 고정 배지로 표시 */
    if (use === "필로티") return '<span class="deck-floor-use-fixed" data-use="필로티" data-floor-locked="1" aria-label="' + esc(label) + ' 용도 — 필로티(주차) 고정" aria-disabled="true">필로티(주차)</span>';
    /* [2026.12.31.20] .66 — 지하층(b1…) 용도 선택에서는 '주택'을 뺀다(「건축법」 제53조 제2항 · 시행령 제63조의6 — 오피스텔은 가능) */
    var isUnder = (typeof k === "string" && /^b\d+$/.test(k));
    var choices = isUnder ? DeckCalc.remodelUnderUseChoices() : DeckCalc.FLOOR_USE_CHOICES;
    var opts = choices.map(function (u) { return '<option value="' + esc(u) + '"' + (u === use ? " selected" : "") + '>' + esc(u) + '</option>'; }).join("");
    if (choices.indexOf(use) < 0) opts += '<option value="' + esc(use) + '" selected disabled>' + esc(use === "필로티" ? "필로티(주차)" : use) + '</option>';
    return '<select class="deck-floor-use" data-deck-flooruse="' + k + '"' + (isUnder ? ' data-basement-no-house="1" title="「건축법」 제53조 제2항 — 지하층에는 주택(거실)을 둘 수 없습니다(오피스텔은 가능)"' : '') + ' aria-label="' + esc(label) + ' 용도">' + opts + '</select>';
  }
  /* ══ [2027.01.01.4] .70 — 리모델링 층별 세부 용도 드롭다운(A안) — '1종근생 · 134㎡/1대' 고정 표기 없이 세부 용도 이름만 ══
     · 선택지 = 필지 용도지역(행위제한)상 가능한 세부 용도 + 주거(주택 · 오피스텔, 지하층은 주택 제외)
     · 법정 분류·주차 기준 배지는 고른 용도와 건물 안 같은 용도 면적 합계로 실시간 자동 판정(FloorUseClassifier) */
  function remodelUseSelectHtml(k, curUse, label, opts, isUnder) {
    var cur = String(curUse || "");
    var found = false;
    var optHtml = function (v, t) {
      var sel = (v === cur);
      if (sel) found = true;
      return '<option value="' + esc(v) + '"' + (sel ? " selected" : "") + '>' + esc(t) + '</option>';
    };
    var g1 = (opts || []).map(function (f) { return optHtml(f.k, f.nm + (f.status === "conditional" ? " △조건부" : "")); }).join("");
    var g2 = (isUnder ? "" : optHtml("주택", "주택")) + optHtml("오피스텔", "오피스텔");
    var html = (g1 ? '<optgroup label="상업·업무">' + g1 + '</optgroup>' : "") + (g2 ? '<optgroup label="주거">' + g2 + '</optgroup>' : "");
    if (!found && cur) html += '<option value="' + esc(cur) + '" selected disabled>' + esc(cur) + '</option>';
    return '<select class="deck-floor-use deck-floor-use-detail" data-deck-flooruse="' + k + '"' + (isUnder ? ' data-basement-no-house="1" title="「건축법」 제53조 제2항 — 지하층에는 주택(거실)을 둘 수 없습니다(오피스텔은 가능)"' : '') + ' aria-label="' + esc(label) + ' 용도">' + html + '</select>';
  }
  function floorFacSelectHtml(k, curRaw, facOpts, label) {
    var usable = facOpts || [];
    var cur = curRaw || "auto";
    /* [2026.12.30.7] .42 — 7번: 기존 선택값이 불가 상태이면 "auto"로 안전 복귀 */
    if (cur !== "auto" && !usable.some(function (f) { return f.k === cur; })) cur = "auto";
    var opts = usable.map(function (f) {
      var tag = f.status === "conditional" ? " △조건부" : "";
      return '<option value="' + esc(f.k) + '"' + (f.k === cur ? " selected" : "") + '>' + esc(f.short + " · " + f.divisor + "㎡/1대" + tag) + '</option>';
    }).join("");
    return '<select class="deck-floor-fac" data-deck-floorfac="' + k + '" aria-label="' + esc(label) + ' 세부 시설">' + opts + '</select>';
  }
  /* [2026.12.30.9] .44 — 3·4번: 매물분석 건물 탭과 같은 map.css .bld-section·.bld-roof·.bld-row 단면도 구조로 교체.
     합계 아래 설명 줄글(.deck-note)은 삭제하고 합계 옆 ? 📌 핀 툴팁(floorSummary)으로 옮겼다. */
  function floorStackHtml(snap, selK) {
    var fp = snap.fp;
    var isRemodel = !!snap.remodel;
    var isAll = (selK == null);
    var facUsable = facilityOptionsUsable(snap.D || S.D || {});
    /* [2027.01.01.4] .70 — 리모델링 세부 용도 선택지(필지 용도지역 행위제한상 가능한 용도만) */
    var useOptsRm = isRemodel ? remodelUseOptions(snap.D || S.D || {}) : null;
    var useKey = String(fp.useKey || "");
    var isCollectiveB = !!(snap.D && snap.D.collective);
    /* [2027.01.01.18] .84 6번 — 동별 보기([A동])는 그 동 층별 현황만: 임대료·분양가는 전체 합계에서만 배분하므로 숨긴다 */
    var hideSale = fp.dongOnly ? true : (isRemodel ? true : ((useKey === "dahouse") || (useKey === "shophouse" && !isCollectiveB)));
    var hideRent = fp.dongOnly ? true : (isRemodel ? false : (useKey === "dadase"));
    var hasShopRow = false;
    (fp.rows || []).forEach(function (r0) { if (r0.use === "상가") hasShopRow = true; });
    /* [2026.12.30.10] .45 — 7번: 단면도 층 칸의 창·문 작은 네모(.bld-winrow) 제거(외곽·옥상·지면·층 라벨은 유지) */
    /* [2027.01.01.12] .78 3번 — 다세대·다가구: 주거 층(지상 주택) 행에 실제 세대 수(층당 호실 수)를 표시 — 1층 필로티(주차) 제외 */
    var hhRow = (!isRemodel && snap.r && snap.r.households && snap.r.households.active && Number(snap.r.households.total) > 0) ? snap.r.households : null;
    function isHhFloorRow(row) { return !!(hhRow && row && !row.isUnderground && floorUseCat(row.use) === "주택" && Number(hhRow.perFloor) > 0); }
    function cellHtml(k, row) {
      var isSel = (!isAll && k === selK);
      var hhFloorRow = isHhFloorRow(row);
      var kind = row.isUnderground ? "base" : (Number(row.index) === 0 ? "ground" : "upper");
      var cls = "bld-row bld-kind-" + kind + " deck-fs-row" + (isSel ? " sel" : "") + (row.isUnderground ? " under" : "") + (row.added ? " added" : "") + ((row.isBasementShop || row.basement) ? " b1" : "");
      var tag = '<span class="bld-floor-tag">' + esc(row.label) + (isRemodel && row.added ? ' <span class="deck-floor-flag add">추가</span>' : '') +
        ((row.isBasementShop || (row.basement && floorUseCat(row.use) === "상가")) ? '<small>지하 상가·근생</small>' : '') + '</span>';
      var useCell;
      /* [2026.12.30.10] .45 — 8번: 층별 용도·세부 시설 인덱스는 행 순번이 아닌 층 인덱스(row.index)로 전달(지하주차장 행이 앞에 끼어도 어긋나지 않게)
         [2026.12.31.6] .52 14번 — 리모델링 지하층(지1 등)은 지면선 아래 층 행에서도 용도 선택(상가/주택/오피스텔) 가능 */
      /* [2027.01.01.4] .70 — 리모델링: 세부 용도 드롭다운 하나로 통합(별도 '세부 시설' 드롭다운 없음) */
      /* [2027.01.01.18] .84 6번 — 동별 보기는 그 동 층 현황 표시(용도 수정은 [전체] 보기에서) */
      if (isRemodel && fp.dongOnly) useCell = '<span class="deck-floor-use-tag deck-floor-use-dong" data-use="' + esc(row.use) + '">' + esc(row.use) + '</span>';
      else if (isRemodel && !row.isUnderground) useCell = remodelUseSelectHtml(row.index, row.use, row.label, useOptsRm, false);
      else if (isRemodel && row.isUnderground && row.use !== "주차장") useCell = remodelUseSelectHtml("b" + (row.basementNo || 1), row.use, row.label, useOptsRm, true);
      else if (!isRemodel && fp.isShophouse && !row.isUnderground && !row.isBasementShop) useCell = floorUseSelectHtml(row.index, row.use, row.label);
      /* [2027.01.01.18] .84 2번 — 공장/창고 단독 모드: `상가 · 200㎡/1대` 드롭다운 제거 → 공장 · 350㎡/1대 / 창고 · 400㎡/1대 단일 표기(IndustrialMode 단일 출처) */
      else if (!isRemodel && isIndustrialUseKey(fp.useKey)) useCell = '<span class="deck-floor-use-tag deck-floor-use-ind" data-use="' + esc(row.use) + '" data-ind-divisor="' + esc(String((indMod() && indMod().parkRuleFor && (indMod().parkRuleFor(fp.useKey) || {}).divisor) || (fp.useKey === "warehouse" ? 400 : 350))) + '">' + esc((indMod() && indMod().floorUseBadge) ? indMod().floorUseBadge(fp.useKey) : (row.use + " · " + (fp.useKey === "warehouse" ? 400 : 350) + "㎡/1대")) + '</span>';
      else useCell = '<span class="deck-floor-use-tag" data-use="' + esc(row.use) + '">' + esc(row.use === "필로티" ? "필로티(주차)" : (hhFloorRow ? row.use + " · " + hhRow.perFloor + "세대" : row.use)) + '</span>';
      var facCell = "";
      if (hasShopRow) {
        if (row.use === "상가") {
          /* [2026.12.30.10] .45 — 8번: 세부 시설 인덱스는 행 순번이 아닌 층 인덱스(row.index), 지하1층은 b1Facility 별도 키 */
          if (row.isBasementShop) facCell = floorFacSelectHtml("b1", (snap.ins && snap.ins.b1Facility) || "auto", facUsable, row.label);
          else if (isRemodel && row.isUnderground) facCell = '<span class="deck-fs-fac-na">-</span>';
          else facCell = floorFacSelectHtml(row.index, (fp.floorFacilities && row.index != null && fp.floorFacilities[row.index]) || "auto", facUsable, row.label);
        }
        else facCell = '<span class="deck-fs-fac-na">-</span>';
      }
      /* [2026.12.30.10] .45 — 10번: 1줄(왼쪽 용도·세부시설 | 오른쪽 바닥·전용·층고+배지) / 2줄(오른쪽 보증금·월세·분양가) */
      var meta1 = [];
      /* [2026.12.31.12] .58 8번 — 단위 토글 연동: 평 모드면 `바닥 41.1평(136㎡)` · ㎡ 모드면 `바닥 136㎡(41.1평)` */
      meta1.push("바닥 " + areaPair(row.areaM2));
      if (row.exclM2 > 0) meta1.push("전용 " + areaPair(row.exclM2));
      /* [2027.01.01.12] .78 2·3번 — 세대당 전용·공급(실무 기준)을 층 행에서도 바로 읽게 */
      if (hhFloorRow) meta1.push("세대당 " + houseUnitAreaText(hhRow));
      meta1.push("층고 " + round1(row.floorHeightM) + "m");
      var badges1 = [];
      if (row.setbackM > 0) badges1.push('<span class="deck-fs-badge">일조 후퇴 ' + row.setbackM + "m</span>");
      if (row.isBasementShop || row.basement) badges1.push('<span class="deck-fs-badge">용적률 제외</span>');
      /* ══ [2026.12.31.14] .60 1번 — 리모델링: 건축물대장 층별개요 실제 용도·기타용도 + 입점 상호(상가업소 색인) 참고 라벨 ══ */
      if (isRemodel && (row.ledgerMainPurps || row.ledgerEtcPurps)) {
        var _lpFull = [row.ledgerMainPurps, row.ledgerEtcPurps].filter(function (v, ix, ar) { return v && ar.indexOf(v) === ix; }).join(" · ");
        badges1.push('<span class="deck-fs-badge deck-fs-ref" title="건축물대장 층별개요 — 주용도 ' + esc(row.ledgerMainPurps || "-") + ' · 기타용도 ' + esc(row.ledgerEtcPurps || "-") + '">대장 ' + esc(shorten(_lpFull, 20)) + '</span>');
      }
      if (isRemodel && Array.isArray(row.tenants) && row.tenants.length) {
        var _tnTxt = row.tenants.slice(0, 2).join(" · ") + (row.tenants.length > 2 ? " 외 " + (row.tenants.length - 2) + "곳" : "");
        badges1.push('<span class="deck-fs-badge deck-fs-tenant" title="입점 상호(소상공인 상가정보 색인) — ' + esc(row.tenants.join(", ")) + '">🏪 ' + esc(shorten(_tnTxt, 22)) + '</span>');
      }
      /* ══ [2027.01.01.4] .70 — 실시간 자동 판정 배지: 건물 안 같은 용도 바닥면적 합계 → 법정 분류(1종근생/2종근생/일반업무시설…) + 주차 기준(134㎡/1대 등) ══ */
      if (isRemodel && row.classBadge) {
        badges1.push('<span class="deck-fs-badge deck-fs-class" data-class-badge="' + esc(row.classBadge.clsKey) + '" data-class-divisor="' + esc(row.classBadge.divisorM2) + '" title="' + esc(row.classBadge.title) + '">' + esc(row.classBadge.badge) + '</span>');
      }
      /* [2026.12.31.5] .51 — 5번: 기계식 타워 1층 매립 시 단면도 1층 줄에 제외 면적 표시 */
      if (Number(row.mechExclM2) > 0) badges1.push('<span class="deck-fs-badge deck-fs-badge-mech">기계식 입출고구 ' + areaLabel("바닥", row.mechExclM2) + " 제외</span>");
      /* [2026.12.31.11] .57 — 부분 필로티 1층 배지 — [2026.12.31.12] .58 8번: 왼쪽 용도 드롭다운 아래로 이동 + 평 먼저 */
      var partialBadge = row.isPartialPilotis
        ? '<span class="deck-fs-badge deck-fs-badge-partial">1층: 앞 상가 ' + areaOne(row.partialShopAreaM2 || row.areaM2) + " + 뒤 필로티 주차 " + (row.partialStallCount || 0) + "대</span>"
        : "";
      /* ══ [2026.12.31.13] .59 8·9번 — 신축·리모델링 공통 한 줄 포맷: `보증금 ○원 / 월세 ○원`
         (기존 단위 이중 표기 버그 수정 · 리모델링 `월세(후)` 제거) ══ */
      var money2 = [];
      if (!hideRent) money2.push("보증금 " + (row.depositMan > 0 ? fmtMan(row.depositMan) + "원" : "-") + " / 월세 " + (row.rentMan > 0 ? fmtMan(row.rentMan) + "원" : "-"));
      if (!hideSale) {
        /* [2027.01.01.8] .74 17번 — 층 분양가가 `N세대 합계`임을 병기(1세대로 오해하지 않게): 예) 예상 분양가 1억 5,606만원 (2세대 합계 · 세대당 약 7,800만원) */
        var _saleTxt = "예상 분양가 " + (row.saleMan > 0 ? fmtMan(row.saleMan) + "원" : "-");
        var _hhS = (snap.r && snap.r.households) || null;
        if (row.saleMan > 0 && _hhS && Number(_hhS.perHouseholdSaleMan) > 0) {
          var _nU2 = Math.max(1, Math.round(row.saleMan / _hhS.perHouseholdSaleMan));
          var _perH = Math.round(row.saleMan / _nU2);
          _saleTxt += " (" + _nU2 + "세대 합계 · 세대당 " + (_perH === Math.round(Number(_hhS.perHouseholdSaleMan)) ? "" : "약 ") + fmtMan(_perH) + "원)";
        }
        money2.push(_saleTxt);
      }
      /* ══ [2026.12.31.13] .59 8번 — 1층 초록 배지를 2번째 줄(보증금/월세 왼쪽)에 놓아 오른쪽 2줄(바닥/전용/층고 + 보증금/월세)과 같은 높이로 정리 ══ */
      /* [2027.01.01.12] .78 3번 — 우측 임대료·분양가 금액이 층 전체(세대 수 합계)임을 짧게 병기(이미 `세대 합계`가 있으면 중복 안 함) */
      var moneyTxt = money2.join(" · ");
      if (hhFloorRow && Number(hhRow.perFloor) > 1 && moneyTxt && moneyTxt.indexOf("세대 합계") < 0) moneyTxt += " (" + hhRow.perFloor + "세대 합계)";
      return '<div class="' + cls + '" data-deck-floorrow="' + k + '" role="button" tabindex="0"' + (isSel ? ' aria-selected="true"' : '') + '>' +
        '<div class="bld-cell">' + tag + '</div>' +
        '<div class="bld-content"><div class="floor-body">' +
          '<div class="floor-line floor-line1">' +
            '<div class="deck-fs-leftcol"><div class="floor-use deck-fs-use">' + useCell + facCell + '</div></div>' +
            '<div class="floor-meta deck-fs-meta">' + esc(meta1.join(" · ")) + badges1.join("") + '</div>' +
          '</div>' +
          '<div class="floor-line floor-line2' + (partialBadge ? ' has-partial' : '') + '">' +
            (partialBadge ? '<span class="deck-fs-partial-line">' + partialBadge + '</span>' : '') +
            '<div class="floor-money deck-fs-money">' + esc(moneyTxt) + '</div>' +
          '</div>' +
        '</div></div></div>';
    }
    var above = [], under = [];
    for (var i = 0; i < fp.rows.length; i++) { if (fp.rows[i].isUnderground) under.push(i); else above.push(i); }
    var html = '<div class="bld-section deck-floor-section" id="deckFloorStack">';
    if (fp.dongOnly && fp.dong) {
      var dg = fp.dong;
      var _aprTxt = dg.useAprDay && dg.useAprDay.length >= 8 ? (dg.useAprDay.slice(0, 4) + "." + dg.useAprDay.slice(4, 6) + "." + dg.useAprDay.slice(6, 8)) : "-";
      html += '<div class="deck-note" id="deckFloorDongNote" style="margin:0 0 6px;">🏢 <b>' + esc(dg.name) + '</b> · ' + esc(dg.mainPurps || "주용도 미상") + (dg.etcPurps ? " (" + esc(dg.etcPurps) + ")" : "") + ' · 연면적 ' + areaPair(dg.totalArea) + ' · 지상 ' + dg.grndFlr + '층' + (dg.ugrndFlr ? ' / 지하 ' + dg.ugrndFlr + '층' : '') + ' · 사용승인 ' + esc(_aprTxt) + ' · <b>증축 ' + (Number(snap.r && snap.r.addFloors) || 0) + '개층은 전체 합계에 반영</b></div>';
    }
    html += '<div class="bld-roof" aria-hidden="true"><span class="bld-roof-stair"></span><span class="bld-roof-tank"></span><span class="bld-roof-rail"></span><span class="bld-roof-label">옥상 · 파라펫</span></div>';
    for (var a = above.length - 1; a >= 0; a--) html += cellHtml(above[a], fp.rows[above[a]]);
    html += '<div class="bld-ground" aria-hidden="true"><span>지면</span></div>';
    for (var u = 0; u < under.length; u++) html += cellHtml(under[u], fp.rows[under[u]]);
    html += '<div class="bld-foundation" aria-hidden="true"></div>';
    /* [2026.12.31.6] .52 3번 — `합계` 바: 한 줄 긴 텍스트(가로 스크롤) → 4칸 요약(층수·높이 / 연면적(지하 별도) / 전용(지하 별도) / 보증금·월세)
       · 전용 합계에 지하층 면적이 섞이던 버그 분리(지상 전용 / 지하 전용 별도)
       · 신축·리모델링 공용 렌더러 BibiShared.SummaryBar (단일 출처) */
    /* [2027.01.01.21] .87 6번 — 합계 박스 일관성: 동별 보기는 그 동 연면적만(fp.gfaM2),
       전체 보기는 기존처럼 r.gfaM2(A+B 합계). 전용·건폐율·용적률도 같은 선택 기준으로 계산된다. */
    var gfaGround = fp.dongOnly
      ? (Number(fp.gfaM2) || Number(fp.totalAreaM2) || 0)
      : ((snap.r && Number(snap.r.gfaM2) > 0) ? Number(snap.r.gfaM2) : (Number(fp.gfaM2) || Number(fp.totalAreaM2) || 0));
    var b1AreaSum = 0, exclGround = 0, exclUnder = 0;
    (fp.rows || []).forEach(function (r0) {
      if (!r0) return;
      if (r0.isUnderground) { b1AreaSum += Number(r0.areaM2) || 0; exclUnder += Number(r0.exclM2) || 0; }
      else exclGround += Number(r0.exclM2) || 0;
    });
    /* [2027.01.01.6] .72 10번 — 합계 바에 대지면적·건폐율·용적률(적용/법정) 라이브 표시 */
    var sumLandM2 = Number((snap.D || S.D || {}).landAreaM2) || 0;
    var sumBcrPct = 0, sumFarPct = 0, sumLegalBcr = 0, sumLegalFar = 0;
    try {
      if (isRemodel) {
        if (fp.dongOnly && fp.dong) {
          var _landS = Number((snap.D || S.D || {}).landAreaM2) || 1;
          sumBcrPct = round1((Number(fp.dong.archArea) || 0) / _landS * 100);
          sumFarPct = round1((Number(fp.dong.totalArea) || 0) / _landS * 100);
        } else {
          var _zcSum = remodelZoneCase(snap.D || S.D || {}, snap.r || {});
          sumBcrPct = Number(_zcSum.bcrPct) || 0; sumFarPct = Number(_zcSum.farPct) || 0;
        }
      } else {
        sumBcrPct = Number(snap.r && snap.r.bcrPct) || 0; sumFarPct = Number(snap.r && snap.r.farPct) || 0;
      }
      var _Ds = snap.D || S.D || {};
      sumLegalBcr = Number(_Ds.bcrPct) || DeckCalc.legalBcrOf(_Ds, snap.base || {}) || 0;
      sumLegalFar = Number(_Ds.farPct) || DeckCalc.legalFarOf(_Ds, snap.base || {}) || 0;
    } catch (eSumL) {}
    var sumSpec = {
      isRemodel: isRemodel, floors: fp.floors, existingFloors: fp.existingFloors, addFloors: fp.addFloors,
      totalHeightM: fp.totalHeightM, gfaM2: gfaGround, b1AreaSum: b1AreaSum,
      exclGroundM2: exclGround, exclUnderM2: exclUnder,
      landAreaM2: sumLandM2, bcrPct: sumBcrPct, legalBcrPct: sumLegalBcr, farPct: sumFarPct, legalFarPct: sumLegalFar,
      depositMan: fp.depositTotalMan, monthlyMan: fp.monthlyTotalMan, saleTotalMan: fp.saleTotalMan,
      hideRent: hideRent, hideSale: hideSale,
      /* [2026.12.31.12] .58 8번 — 평 모드 = `246.7평 · 815㎡` (평 먼저) · ㎡ 모드 = `815㎡ · 246.7평` */
      pyeong: unitIsPyeong(),
    };
    html += '<div class="deck-fs-totalrow" id="deckFloorTotalRow">' +
      '<div class="deck-fs-total' + (isAll ? " all-on" : "") + '" role="button" tabindex="0" data-deck-floorrow="all" aria-selected="' + (isAll ? "true" : "false") + '" title="누르면 전체 건물 보기">' +
      '<span class="deck-fs-total-head"><span class="deck-fs-total-t">합계</span>' + tipBtnHtml("floorSummary", "단면도·합계 안내") + '</span>' +
      global.BibiShared.SummaryBar.render(sumSpec) + '</div></div>';
    html += '</div>';
    return html;
  }
  function remodelFloorTableHtml(snap, selK) { return floorStackHtml(snap, selK); }
  /* ══ [2027.01.01.18] .84 6번 — 리모델링 층별 정보 [전체] · [동별] 보기 ══
     · S.floorDong == null → 전체(모든 동 합산, 기존 그대로) · 숫자 → 그 동 건축물대장 층별현황 보기 */
  function floorViewSnap(snap) {
    if (!snap || !snap.remodel) return snap;
    /* [2027.01.01.21] .87 6번 — 이미 동별 스냅이면 그대로(중복 변환 방지) */
    if (snap.dongOnly && snap.fp && snap.fp.dongOnly) return snap;
    var D = snap.D || S.D || {};
    if (!DeckCalc.isMultiDong(D)) return snap;
    /* [2027.01.02.1] .88 6번 — `전체` 보기 삭제: 다동이면 기본 선택 = 주건축물 A동 */
    var _fd = ensureFloorDong(D);
    if (_fd == null) return snap;
    var ds = DeckCalc.remodelDongSnap(D, inp("remodel"), snap.r, Number(_fd));
    if (!ds) return snap;
    return { D: D, ins: snap.ins, base: null, r: snap.r, fp: ds, remodel: true, dongOnly: true };
  }
  /* [2027.01.01.21] .87 6번 — 3D 단면도·표·합계가 모두 보는 '효과 스냅'(동별 선택이면 그 동 스냅) 단일 헬퍼 */
  function floorEffSnap(snap) { return floorViewSnap(snap) || snap; }
  function floorTableHtml(snap, selK) {
    var vs = floorViewSnap(snap);
    if (vs !== snap) return floorStackHtml(vs, null);
    if (snap && snap.remodel) return remodelFloorTableHtml(snap, selK);
    return floorStackHtml(snap, selK);
  }
  /* [2026.12.30.7] .42 — 11·13번: 층수·수직증축 층수 [ − ] N [ ＋ ] 컨트롤(단면도 바로 위) + 지하1층 상가 옵션 */
  function floorMaxFloors(D, base, snap) {
    /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22 · 필로티 포함) */
    var zCapF = zoneMaxFloors(D && D.zone, base && (base.useKey || base.key));
    var zInfoF = zoneFloorInfo(D && D.zone, base && (base.useKey || base.key));
    var zTxtF = zCapF != null ? ("용도지역 " + ((D && D.zone) || "") + " — 법정 " + zCapF + "층 이하(" + (zInfoF && zInfoF.bylaw ? zInfoF.bylaw : "국토계획법") + ")") : "";
    /* [2026.12.31.5] .51 — 9번: 다가구·다세대는 「건축법 시행령」 별표 1 상한을 강제
       — 주택 4개 층 이하(1층 필로티+비주거 시 지상 5층) · 1개 동 주택 바닥면적 1,000㎡ 미만 */
    var hInfo = DeckCalc.houseLegalInfo(D || {}, base || {});
    if (hInfo.active) {
      var r0 = (snap && snap.r) || {};
      var pilotisNow = !!(r0.parking && isPilotisMode(r0.parking.mode));
      var cap = pilotisNow ? (DeckCalc.HOUSE_FLOOR_CAP + 1) : DeckCalc.HOUSE_FLOOR_CAP;
      var overArea = !!r0.overHouseAreaLimit;
      var curFl = Math.max(1, Math.round(Number(r0.floors) || 1));
      if (zCapF != null) cap = Math.min(cap, zCapF);
      return { maxLegal: cap, maxFloors: overArea ? curFl : cap, hardCap: cap, houseLegal: hInfo, pilotisNow: pilotisNow, overArea: overArea, zoneFloorCap: zCapF || 0, zoneFloorText: zTxtF, zoneFloorInfo: zInfoF };
    }
    /* [2026.12.30.9] .44 — 2번: 조례(법정) 용적률 ÷ 건폐율 기준 — 기본 추천 층수 = ceil(법정 용적률 ÷ 법정 건폐율), 최대 = 기본 + 2층 */
    var bcr = DeckCalc.legalBcrOf(D || {}, base || {});
    var legalFar = DeckCalc.legalFarOf(D || {}, base || {});
    var maxLegal = Math.max(1, Math.ceil(legalFar / Math.max(1, bcr) - 1e-9));
    if (!(maxLegal > 0)) maxLegal = 20;
    var maxF3 = Math.max(1, Math.min(20, maxLegal + 2));
    if (zCapF != null) maxF3 = Math.min(maxF3, zCapF);
    return { maxLegal: Math.min(maxLegal, maxF3), maxFloors: maxF3, zoneFloorCap: zCapF || 0, zoneFloorText: zTxtF, zoneFloorInfo: zInfoF };
  }
  function houseCtlHintText(D, base, snap, mf) {
    var hInfo = (mf && mf.houseLegal) || DeckCalc.houseLegalInfo(D || {}, base || {});
    var r0 = (snap && snap.r) || {};
    /* [2027.01.01.16] .82 1번 — 용도지역 법정 층수 상한(필로티 포함)이 있으면 함께 안내 */
    var zCapT = (mf && mf.zoneFloorCap) || 0;
    var zInfoT = (mf && mf.zoneFloorInfo) || zoneFloorInfo(D && D.zone, base && (base.useKey || base.key));
    var zLineT = zCapT ? (" · 용도지역 " + ((D && D.zone) || "") + " 법정 층수 상한 " + zCapT + "층 이하(" + (zInfoT && zInfoT.bylaw ? zInfoT.bylaw : "국토계획법") + " · 필로티 포함) → 지상 " + zCapT + "층까지") : "";
    if (hInfo.active) {
      var t = hInfo.isDahouse
        ? "「건축법 시행령」 별표 1 — 다가구주택: 주택 4개 층 이하(1층 필로티+비주거 시 5층) · 1개 동 주택 바닥면적 1,000㎡ 미만 · 19세대 이하"
        : "「건축법 시행령」 별표 1 — 다세대주택: 주택 4개 층 이하(1층 필로티+비주거 시 5층) · 1개 동 주택 바닥면적 1,000㎡ 미만(이상이면 연립주택 전환)";
      if (mf && mf.pilotisNow && !zCapT) t += " · 1층 필로티 → 지상 5층까지 허용";
      if (r0.overHouseAreaLimit) t += " · ⚠ 주택 " + areaLabel("바닥면적", Number(r0.houseAreaM2) || 0) + " ≥ 법정 1,000㎡" + (hInfo.isDadase ? " — 연립주택 전환 대상" : " — 상한 초과");
      return t + zLineT;
    }
    var legalFar = Number(D.farPct) || 0;
    return "법정 용적률 " + (legalFar ? legalFar + "%" : "미확인") + " ÷ 건폐율 " + DeckCalc.legalBcrOf(D || {}, base || {}) + "% → 기본 " + mf.maxLegal + "층 · 최대 " + mf.maxFloors + "층" + zLineT;
  }
  /* ══ [2027.01.01.9] .75 2번 — 다세대·다가구 세대·전용면적·잔여 면적 단일 헬퍼(화면 KPI·툴팁·세대 타입 줄·3 통합 리포트 공용) ══ */
  function houseAreaSummary(r, fp) {
    var hh = (r && r.households) || null;
    if (!hh || !hh.active || !(Number(hh.total) > 0)) return null;
    var totM2 = 0;
    try {
      if (fp && Array.isArray(fp.rows)) fp.rows.forEach(function (rw) { if (!rw || rw.isUnderground) return; totM2 += Number(rw.exclM2) || 0; });
    } catch (eHS) {}
    if (!(totM2 > 0)) totM2 = Number(hh.floorExclTotalM2) || 0;
    var usedM2 = Math.max(0, Number(hh.total) * (Number(hh.exclM2) || 0));
    var totPy = round1(totM2 / PY), usedPy = round1(usedM2 / PY), leftPy = round1(Math.max(0, totM2 - usedM2) / PY);
    return {
      hh: hh, total: hh.total, perFloor: hh.perFloor, usedFloors: hh.usedFloors, exclM2: hh.exclM2, typeName: hh.typeName,
      autoFit: !!hh.autoFit, isDadase: !!hh.isDadase, isDahouse: !!hh.isDahouse,
      totalExclM2: round1(totM2), usedExclM2: round1(usedM2), totalPyeong: totPy, usedPyeong: usedPy, leftPyeong: leftPy,
      hasResidual: totM2 > 0 && leftPy > 0.5,
    };
  }
  /* 잔여 면적 안내 1줄 — 자동 맞춤 평형이면 주차 한도로 확장이 멈춘 이유, 직접 선택이면 자동 맞춤 안내 */
  /* ══ [2027.01.01.12] .78 2번 — 전용·공급 한 줄 표기 단일 헬퍼(실무 기준: 몇 평 = 공급면적) ══
     · 공급면적 = 전용면적 ÷ 전용률(HOUSE_EXCL_RATIO 0.82, 계단·EL 코어 제외 주거 전용 기준)
     · 화면 한 줄 요약은 `전용 11.6평 · 공급 약 14.2평`으로 바로 읽히게 하고, 전용률 82%는 툴팁·리포트 산출 근거에만 남긴다. */
  function houseSupplyM2(exclM2) { return (Number(exclM2) || 0) / HOUSE_EXCL_RATIO; }
  function houseUnitAreaText(hh) {
    if (!hh || !(Number(hh.exclM2) > 0)) return "";
    return "전용 " + areaOne(hh.exclM2) + " · 공급 약 " + areaOne(houseSupplyM2(hh.exclM2));
  }
  /* 전용률 82%는 산출 근거이므로 ? 툴팁(title)로만 — 주차 한도 자동 조정 사유도 여기서 설명(화면 한 줄 요약 중복 제거) */
  function houseSumTitle(snap) {
    var hh = snap && snap.r && snap.r.households;
    if (!hh || !hh.total) return "";
    var t = "전용률 " + Math.round(HOUSE_EXCL_RATIO * 100) + "%(계단·EL 코어를 뺀 주거 전용 기준) — 공급면적 = 전용 ÷ " + HOUSE_EXCL_RATIO + " → 공급 약 " + areaOne(houseSupplyM2(hh.exclM2));
    if (hh.parkCapApplied) t += " · 1층 필로티·옥외 배치 한도(" + houseParkCapLabel(snap) + " 이하)에 맞춰 세대 수를 자동 조정";
    return t;
  }
  function houseResidualNote(r, fp) {
    var s = houseAreaSummary(r, fp);
    if (!s || !s.hasResidual) return "";
    if (s.autoFit) return "주차 한도로 세대 수·면적이 조정되어 전용 " + comma(s.leftPyeong) + "평은 세대에 배정되지 않았습니다 — 미분양 또는 설계 축소 여지";
    return "전체 전용 " + comma(s.totalPyeong) + "평 중 " + comma(s.usedPyeong) + "평(" + s.total + "세대)만 사용 — 전용 " + comma(s.leftPyeong) + "평 남음(자동 맞춤 평형으로 확장 가능)";
  }
  /* 세대 기준 1줄 — 전체 전용 대비 배정 전용 + 평형(자동 맞춤/직접 선택) */
  function houseAreaLine(r, fp) {
    var s = houseAreaSummary(r, fp);
    if (!s) return "";
    return "전체 전용 " + comma(s.totalPyeong) + "평 중 " + comma(s.usedPyeong) + "평(" + s.total + "세대 × 세대당 " + houseUnitAreaText(s) + (s.autoFit ? " · 자동 맞춤 평형" : " · " + s.typeName) + ") 기준";
  }
  function houseParkCapLabel(snap) {
    var p = snap && snap.r && snap.r.parking;
    if (p && p.mode === "hybrid" && p.resolved && p.resolved.hybrid) return hybridLabelOf(p.resolved.hybrid.pilotis, p.resolved.hybrid.outdoor);
    var hh = snap && snap.r && snap.r.households;
    return "1층 필로티 " + ((hh && hh.parkCap) || 0) + "대";
  }
  function houseCtlHtml(D, base, snap) {
    var hInfo = DeckCalc.houseLegalInfo(D || {}, base || {});
    if (!hInfo.active) return "";
    var hType = DeckCalc.houseTypeFor(snap.ins && snap.ins.houseType);
    var opts = (DeckCalc.HOUSE_TYPES || []).map(function (t) {
      var optTxt = t.auto ? t.nm : (t.nm + "(" + areaLabel("전용", t.excl) + ")");
      return '<option value="' + t.k + '"' + (t.k === hType.k ? " selected" : "") + '>' + esc(optTxt) + '</option>';
    }).join("");
    var _hpw = !!(snap && snap.r && snap.r.households && snap.r.households.parkCapShort);
    var _resNote = "";
    try { _resNote = houseResidualNote(snap && snap.r, snap && snap.fp); } catch (eRn) {}
    return '<span class="deck-house-ctl" id="deckHouseCtl"><label class="deck-ctl-lbl" for="deckHouseType">세대 타입</label>' +
      '<select id="deckHouseType" class="deck-house-sel" data-deck-housetype="1" aria-label="세대 타입">' + opts + '</select>' +
      '<span class="deck-house-sum" id="deckHouseSum" title="' + esc(houseSumTitle(snap)) + '">' + esc(houseSumText(snap)) + '</span>' +
      (_resNote ? '<span class="deck-house-sum deck-house-residual" id="deckHouseResidual">' + esc(_resNote) + '</span>' : '<span class="deck-house-sum deck-house-residual" id="deckHouseResidual" hidden></span>') +
      (_hpw ? '<span class="deck-badge amber deck-house-parkwarn" id="deckHouseParkWarn" role="alert" title="법정 주차대수를 1층 필로티·옥외 실배치 용량 안으로 맞추려면 층당 1세대(1호) 미만으로 줄여야 합니다 — 세대 타입을 바꾸거나 대지를 늘려야 합니다">⚠ 법정 주차 대수 초과 — 세대 수 조정 불가</span>' : '') + '</span>';
  }
  /* ══ [2027.01.01.12] .78 1·2번 — 상단 한 줄 요약: `· 주차 기준 자동 조정(… 이하)` 삭제(바로 위 🅿 법정 배지와 중복 · 두 줄 넘침)
     + `전용 11.6평 · 전용률 82%` → `세대당 전용 11.6평 · 공급 약 14.2평`(실무 기준 공급면적을 바로 읽게).
     전용률 82%·주차 한도 자동 조정 사유는 title 툴팁(houseSumTitle)에만 남긴다. */
  function houseSumText(snap) {
    var hh = snap && snap.r && snap.r.households;
    if (!hh || !hh.total) return "";
    return "층당 " + hh.perFloor + "세대 × " + hh.usedFloors + "개층 = " + hh.total + "세대 (세대당 " + houseUnitAreaText(hh) + (hh.autoFit ? " · 자동 맞춤 평형" : "") + ")"
      + (hh.capApplied ? " · 19세대 상한 자동 조정" : "")
      + (hh.parkCapShort ? " · ⚠ 법정 주차 대수 초과 — 세대 수 조정 불가" : "");
  }
  /* ══ [2026.12.31.14] .60 3번 — 실무 권장 상한 초과 경고 배지(막지 않고 사유 안내) ══ */
  function rmAddWarnHtml(lg, add) {
    lg = lg || {};
    var pMax = (lg.practicalMaxAdd != null) ? Number(lg.practicalMaxAdd) : Number(lg.maxAdd) || 0;
    if (!(Number(add) > pMax)) return "";
    var why = lg.oldBuilding
      ? "실무 권장 +" + pMax + "층 초과 — 30년 이상 노후 건물은 기초·기둥 보강·추가 주차·피난·방화 부담으로 신축이 유리할 수 있어요"
      : "실무 권장 +" + pMax + "층 초과";
    return '<span class="deck-badge amber deck-rm-warn" id="deckRmAddWarn" role="alert" title="' + esc(why) + '">⚠ ' + esc(why) + '</span>';
  }
  /* [2027.01.01.7] .73 8번 — 소규모 대지 기계식 불가 경고 배지(공통 헬퍼) */
  function mechSmallWarnHtml(snap) {
    var p = snap && snap.r && snap.r.parking;
    if (!p || !p.mechSmallBlocked) return "";
    var from = Number(p.mechBlockedFromFloors) || 0, to = Number(p.mechShrinkFloors) || 0;
    var why = "층 바닥면적 150㎡ 미만 — 기계식 주차타워(5.5m×5.5m)+출입·회차 공간을 건물 안에 매립할 수 없습니다"
      + (from && to ? " · 요청 " + from + "층 → 필로티 가능 " + to + "층으로 자동 축소" : " — 층수·면적을 줄여 필로티로 맞춰야 합니다");
    return '<span class="deck-badge amber deck-mech-small-warn" id="deckMechSmallWarn" role="alert" title="' + esc(why) + '">' + esc(MECH_SMALL_BLOCK_WARN) + '</span>';
  }
  function floorCtlHtml(snap) {
    var D = snap.D || S.D || {};
    /* [2026.12.31.8] .54 1번 — 층수 · 🅿 주차 · 지하1층 상가·근생을 한 줄 통합 스트립으로(모바일 wrap)
       기존 한 줄 힌트(`법정 용적률 … → 기본 N층 · 최대 M층`)는 ? 툴팁(floorLimit · rmLegal)으로 수납 */
    if (snap.remodel) {
      var lg = (snap.r && snap.r.legal) || {};
      var maxAdd = Number(lg.maxAdd) || 0;
      var add = clamp(Number(snap.ins.addFloors) || 0, 0, maxAdd);
      /* [2026.12.31.14] .60 3번 — 30년 이상 노후 건물 실무 상한 +1층 · 초과(+2층 이상) 시 경고 배지(막지 않고 사유 안내) */
      var pMax = (lg.practicalMaxAdd != null) ? Number(lg.practicalMaxAdd) : maxAdd;
      var rmPracLbl = lg.oldBuilding ? '<span class="deck-rm-prac" id="deckRmPracLbl">권장 +' + pMax + '층 · 법적 최대 +' + maxAdd + '층</span>' : '';
      var rmWarn = rmAddWarnHtml(lg, add);
      return '<div class="deck-floor-ctl" id="deckFloorCtl">' +
        '<span class="deck-ctl-seg deck-ctl-floors">' +
          '<span class="deck-ctl-lbl">수직증축 층수</span>' +
          '<button type="button" class="deck-ctl-btn" data-deck-addfloors="-1" aria-label="증축 층수 줄이기"' + (add <= 0 ? " disabled" : "") + '>−</button>' +
          '<span class="deck-ctl-val" id="deckFloorCtlVal">' + add + '층</span>' +
          '<button type="button" class="deck-ctl-btn" data-deck-addfloors="1" aria-label="증축 층수 늘리기"' + (add >= maxAdd ? " disabled" : "") + '>＋</button>' +
          tipBtnHtml("rmLegal", "법적 증축 한도 설명") + rmPracLbl +
        '</span>' +
        rmWarn +
        '<span class="deck-ctl-seg deck-ctl-park">' + parkingBadgeHtml(snap) + '</span>' +
        (lg.common ? '<span class="deck-ctl-seg deck-ctl-opts"><label class="deck-check" id="deckStructDrawingWrap"><input type="checkbox" data-deck-field="structureDrawing" data-pk="remodel" data-fkind="check" id="deckStructureDrawing"' + (snap.ins.structureDrawing ? " checked" : "") + '> <span>신축 당시 구조도 보유</span></label></span>' : '') +
        '</div>';
    }
    var base = snap.base || {};
    var mf = floorMaxFloors(D, base, snap);
    var floors = Math.max(1, Math.round(Number(snap.r.floors) || Number(snap.ins.floors) || 1));
    /* [2026.12.31.5] .51 — 9번: 다가구주택 선택 시 '지하1층 상가·근생 포함' 체크박스 숨김·미적용 */
    var hInfoC = DeckCalc.houseLegalInfo(D, base);
    /* [2026.12.31.14] .60 10번 — 체크박스도 같은 유형 조건(상가·상가주택·오피스텔만)에만 표시 */
    var b1ok = !!snap.r.basementAllowed && !hInfoC.isDahouse && ["shophouse", "officetel"].indexOf(String(base.useKey || "")) >= 0;
    var b1t = "";
    if (b1ok) {
      var disB1 = !!(snap.r.parking && snap.r.parking.mode === "underground");
      b1t = '<label class="deck-b1-toggle" id="deckB1Wrap" title="' + esc(snap.r.basementAllowedReason || "") + '"><input type="checkbox" data-deck-b1="1" id="deckB1Toggle"' + (snap.r.basementShop ? " checked" : "") + (disB1 ? " disabled" : "") + '> <span>지하1층 상가·근생</span> <span class="deck-b1-rec">추천</span>' + tipBtnHtml("basement", "지하1층 상가·근생 설명") + '</label>';
    }
    return '<div class="deck-floor-ctl" id="deckFloorCtl">' +
      '<span class="deck-ctl-seg deck-ctl-floors">' +
        '<span class="deck-ctl-lbl">층수</span>' +
        '<button type="button" class="deck-ctl-btn" data-deck-floors="-1" aria-label="층수 줄이기"' + (floors <= 1 ? " disabled" : "") + '>−</button>' +
        '<span class="deck-ctl-val" id="deckFloorCtlVal">' + floors + '층</span>' +
        '<button type="button" class="deck-ctl-btn" data-deck-floors="1" aria-label="층수 늘리기"' + (floors >= mf.maxFloors ? " disabled" : "") + '>＋</button>' +
        tipBtnHtml("floorLimit", "층수 자동 추천 기준 설명") +
      '</span>' +
      '<span class="deck-ctl-seg deck-ctl-park">' + parkingBadgeHtml(snap) + '</span>' +
      mechSmallWarnHtml(snap) +
      (b1t || houseCtlHtml(D, base, snap) ? '<span class="deck-ctl-seg deck-ctl-opts">' + b1t + houseCtlHtml(D, base, snap) + '</span>' : '') +
      '</div>';
  }
  function syncFloorCtl(snap) {
    if (!snap) return;
    var ctl = document.getElementById("deckFloorCtl");
    if (!ctl) return;
    var D = snap.D || S.D || {};
    var val = document.getElementById("deckFloorCtlVal");
    if (snap.remodel) {
      var lg = (snap.r && snap.r.legal) || {};
      var maxAdd = Number(lg.maxAdd) || 0;
      var add = clamp(Number(snap.ins.addFloors) || 0, 0, maxAdd);
      if (val) val.textContent = add + "층";
      var bm = ctl.querySelector('[data-deck-addfloors="-1"]'); if (bm) bm.disabled = add <= 0;
      var bp = ctl.querySelector('[data-deck-addfloors="1"]'); if (bp) bp.disabled = add >= maxAdd;
      var sd = document.getElementById("deckStructureDrawing"); if (sd) sd.checked = !!snap.ins.structureDrawing;
      /* [2026.12.31.14] .60 3번 — 경고 배지 동기화(실무 권장 상한 초과 시 표시) */
      var oldWarn = document.getElementById("deckRmAddWarn");
      var newWarnHtml = rmAddWarnHtml(lg, add);
      if (!newWarnHtml) { if (oldWarn && oldWarn.parentNode) oldWarn.parentNode.removeChild(oldWarn); }
      else if (oldWarn) oldWarn.outerHTML = newWarnHtml;
      else {
        var anchor = ctl.querySelector('.deck-ctl-floors');
        if (anchor && anchor.insertAdjacentHTML) anchor.insertAdjacentHTML('afterend', newWarnHtml);
      }
      var pb = document.getElementById("deckParkBadge");
      if (pb) {
        var fpS = snap.fp || {};
        var exS = Number(fpS.existingParkCnt) || 0, ndS = Number(fpS.addParkNeed) || 0;
        pb.setAttribute("data-park-existing", String(exS)); pb.setAttribute("data-park-addneed", String(ndS));
        pb.textContent = "🅿 기존 주차 " + exS + "대 · 증축 추가 주차 " + ndS + "대";
      }
      return;
    }
    var mf = floorMaxFloors(D, snap.base || {}, snap);
    var floors = Math.max(1, Math.round(Number(snap.r.floors) || 1));
    if (val) val.textContent = floors + "층";
    var fm = ctl.querySelector('[data-deck-floors="-1"]'); if (fm) fm.disabled = floors <= 1;
    var fp2 = ctl.querySelector('[data-deck-floors="1"]'); if (fp2) fp2.disabled = floors >= mf.maxFloors;
    var b1t = document.getElementById("deckB1Toggle");
    if (b1t) { b1t.checked = !!snap.r.basementShop; b1t.disabled = !!(snap.r.parking && snap.r.parking.mode === "underground"); }
    var hSum = document.getElementById("deckHouseSum");
    if (hSum) { hSum.textContent = houseSumText(snap); hSum.title = houseSumTitle(snap); }
    var hRes = document.getElementById("deckHouseResidual");
    if (hRes) {
      var _rnT = "";
      try { _rnT = houseResidualNote(snap.r, snap.fp); } catch (eRnS) {}
      hRes.textContent = _rnT; hRes.hidden = !_rnT;
    }
    var oldMW = document.getElementById("deckMechSmallWarn");
    var mwHtml = mechSmallWarnHtml(snap);
    if (!mwHtml) { if (oldMW && oldMW.parentNode) oldMW.parentNode.removeChild(oldMW); }
    else if (oldMW) oldMW.outerHTML = mwHtml;
    else {
      var anchorM = ctl.querySelector('.deck-ctl-park');
      if (anchorM && anchorM.insertAdjacentHTML) anchorM.insertAdjacentHTML('afterend', mwHtml);
    }
  }
  /* [2026.12.30.7] .42 — 11번: 상단 적용 건폐율·용적률(초과 경고)을 현재 층수 기준 실제값으로 갱신 */
  function syncZoneSummary(appBcr, appFar, gfaM2, floors) {
    var D = S.D || {};
    var el = document.getElementById("deckZoneSummary");
    if (!el) return;
    /* [2026.12.31.2] .48 — 3번①·②: 연면적(㎡·평) · 층수 · 활성 탭 버튼 규모를 현재 계산값으로 동기화 */
    var gfVal = Number(gfaM2) || 0, flVal = Math.round(Number(floors) || 0);
    var gfEl = document.getElementById("deckZoneGfa");
    if (gfEl && gfVal > 0) gfEl.textContent = areaPairDot(gfVal);
    var flEl = document.getElementById("deckZoneFloors");
    if (flEl && flVal > 0) flEl.textContent = flVal + "층";
    var tabRs = document.querySelector("#deckCaseTabs .deck-case-tab.on .rs");
    if (tabRs && S.purpose === "rebuild" && gfVal > 0) tabRs.textContent = flVal + "층 · " + areaLabel("연면적", gfVal);
    var legalBcr = Number(D.bcrPct) || 0, legalFar = Number(D.farPct) || 0;
    var overB = legalBcr > 0 && appBcr > legalBcr + 0.05;
    var overF = legalFar > 0 && appFar > legalFar + 0.05;
    var wB = zoneRatioPair(appBcr, legalBcr), wF = zoneRatioPair(appFar, legalFar);
    var ab = document.getElementById("deckZoneApplyBcr"); if (ab) { ab.textContent = wB.appTxt; ab.classList.toggle("over", overB); }
    var rb = document.getElementById("deckZoneApplyBcrRatio"); if (rb) rb.textContent = wB.ratioTxt;
    var af = document.getElementById("deckZoneApplyFar"); if (af) { af.textContent = wF.appTxt; af.classList.toggle("over", overF); }
    var rf = document.getElementById("deckZoneApplyFarRatio"); if (rf) rf.textContent = wF.ratioTxt;
    el.classList.toggle("is-over", overB || overF);
    var warn = document.getElementById("deckZoneWarn");
    if (overB || overF) {
      var bits = [];
      if (overB) bits.push("건폐율 " + round1(appBcr) + "% > 법정 " + legalBcr + "%");
      if (overF) bits.push("용적률 " + round1(appFar) + "% > 법정 " + legalFar + "%");
      if (!warn) { warn = document.createElement("div"); warn.id = "deckZoneWarn"; warn.className = "deck-zone-warn"; warn.setAttribute("role", "alert"); el.appendChild(warn); }
      warn.textContent = "⚠ 법정 상한 초과 — " + bits.join(" · ");
    } else if (warn && warn.parentNode) warn.parentNode.removeChild(warn);
  }
  /* ══ [2026.12.31.12] .58 3번 — 주차 ? 도움말 단일 출처(parkingModel) ══
     왼쪽 [층별 정보] 🅿 주차 ? = 5줄(기준·계산·배치·가능·비용) + ※ 1줄 · 사업비 쪽 주차 ? = 핵심 1줄 + 참조.
     같은 r(계산 결과)에서만 모든 수치를 읽으므로 상단 배지·1층 배지·3D·사업비·툴팁이 한 숫자로 맞는다. */
  function parkingOrdTitle(pk) {
    var od = (pk && pk.ordinance) ? pk.ordinance : null;
    var nm = (od && od.applied) ? ((od.ordinance_name || "") + " " + (od.table_label || "")) : "주차장법 시행령 별표 1";
    return String(nm).replace(/\s+/g, " ").trim();
  }
  function parkingCalcLine(pk) {
    if (!pk) return "";
    if (pk.key === "housing" && Number(pk.households) > 0) {
      return "총 " + pk.households + "세대 × " + pk.perHousehold + "대/세대 = " + (Number(pk.raw) || 0).toFixed(1) + " → 반올림 " + pk.count + "대";
    }
    var parts = Array.isArray(pk.basisDetail) ? pk.basisDetail : [];
    if (parts.length) {
      var terms = parts.map(function (t) {
        var m = /^([\d,]+)㎡÷(\d+)=([\d.]+)→([\d.]+)/.exec(String(t));
        return m ? (m[1] + "㎡ ÷ " + m[2] + " = " + m[4]) : String(t);
      });
      var sumTxt = (terms.length > 1 && pk.sumRounded != null) ? (" = " + Number(pk.sumRounded).toFixed(1)) : "";
      return terms.join(" + ") + sumTxt + " → 반올림 " + pk.count + "대";
    }
    var q = (pk.sumRounded != null) ? Number(pk.sumRounded).toFixed(1) : (Number(pk.raw) || 0).toFixed(1);
    var dv = Number(pk.divisor_m2) > 0 ? (" ÷ " + pk.divisor_m2) : "";
    var ar = pk.gfa_m2 != null ? ("시설면적 " + comma(pk.gfa_m2) + "㎡") : "";
    return ar + dv + (q ? (" = " + q) : "") + " → 반올림 " + pk.count + "대";
  }
  function parkingModel(r) {
    var pp = (r && r.parking) || {};
    var pk = pp.parking || {};
    var rs = pp.resolved || {};
    var fe = rs.feas || {};
    var mode = pp.mode || "";
    var cnt = Number(pk.count) || 0;
    var costMan = Number(r && r.parkingCostMan) || 0;
    var partial = (r && r.partialPilotis && r.partialPilotis.applies) ? r.partialPilotis : null;
    var lineBasis = "법정 " + cnt + "대 (" + parkingOrdTitle(pk) + " · " + String(pk.label || "용도 기준").replace(/\s*—\s*/g, " · ") + ")";
    var lineCalc = parkingCalcLine(pk);
    var linePlace;
    if (partial) linePlace = "부분 필로티 (앞 상가 " + areaOne(partial.frontShopAreaM2) + " · 뒤 " + round1(partial.rearRoadWidthM) + "m 이면도로 진입 · " + cnt + "대 수용)";
    else if (mode === "pilotis") {
      var rw = fe.pilotis && Number(fe.pilotis.rearRoadWidthM) > 0 ? round1(fe.pilotis.rearRoadWidthM) : 0;
      linePlace = "1층 필로티 (" + (rw ? "뒤 " + rw + "m 이면도로 진입 · " : "") + cnt + "대 수용)";
    }
    /* [2027.01.01.9] .75 1번 — 필로티+옥외 혼합 배치 나열 */
    else if (mode === "hybrid") {
      var hy = (pp.resolved && pp.resolved.hybrid) || pp.hybrid || {};
      linePlace = "1층 필로티 " + (Number(hy.pilotis) || 0) + "대(건물 안) + 옥외 자주식 " + (Number(hy.outdoor) || 0) + "대(잔여 마당 · 필로티와 겹치는 면적 없음) — 실배치 용량 필로티 " + (Number(hy.pilotisCap) || 0) + "대 + 옥외 " + (Number(hy.outdoorCap) || 0) + "대 = 총 " + (Number(hy.totalCap) || 0) + "대";
    }
    else if (mode === "outdoor") linePlace = "옥외 자주식 (" + cnt + "대 수용)";
    else if (mode === "mechanical") linePlace = "기계식 주차타워 (" + cnt + "대 수용" + (r && r.mechEmbedded ? " · 1층 매립" : "") + ")";
    else if (mode === "underground") linePlace = "지하주차장 (" + cnt + "대 수용 · 램프 진입)";
    else linePlace = "법정 주차 충족 불가";
    var linePossible = "옥외 " + (fe.outdoor && fe.outdoor.ok ? "✓" : "✕") + " · 필로티 " + (fe.pilotis && fe.pilotis.ok ? "✓" : "✕") + " · 기계식 " + (fe.mechanical && fe.mechanical.ok ? "✓" : "✕") + " · 지하 " + (fe.underground && fe.underground.ok ? "✓" : "✕");
    /* [2027.01.01.8] .74 16번 — 주차 배지·단면도 ? 도움말에서는 `추가 설비비 …` 문구와 비용 도움말을 빼고, 비용 근거는 사업비 표의 `주차` ? 쪽으로 옮긴다 */
    var costLine = costMan > 0
      ? ("추가 설비비 " + fmtMan(costMan) + "원 (" + String(pp.costDetail || "") + ")")
      : "추가 설비비 0원 (기계식·지하 비용 없음, 골조는 신축비 포함)";
    var summary = "법정 " + cnt + "대 · " + (partial ? "부분 필로티" : (pp.modeLabel || ""));
    return {
      count: cnt, summary: summary, costMan: costMan, costLine: costLine, costDetail: String(pp.costDetail || ""),
      lines: ["기준: " + lineBasis, "계산: " + lineCalc, "배치: " + linePlace, "가능: " + linePossible]
        .concat(pp.mechSmallBlocked ? ["기계식 불가: 층 바닥면적 150㎡ 미만 — 타워(5.5m×5.5m)+출입·회차 공간 매립 불가" + (Number(pp.mechShrinkFloors) > 0 ? " → 필로티 가능 " + pp.mechShrinkFloors + "층으로 자동 축소" : " — 필로티 가능 층수·면적으로 축소 필요")] : []),
      fine: "※ 필로티 주차장은 바닥면적·용적률 제외(건축법 시행령 §119). 경사 단차만 현장 확인.",
    };
  }
  function parkingBadgeHtml(snap) {
    /* [2026.12.30.10] .45 — 11번 → [2026.12.31.8] .54 1번: 🅿 법정 N대 · 방식 · 금액 배지 + ? 핀 툴팁 — 모든 대안(상가·다세대·다가구·오피스텔·리모델링) 상시 표시 */
    if (!snap) return "";
    var fp = snap.fp || {};
    var r = snap.r || {};
    var pk = (r.parking && r.parking.parking) ? r.parking.parking : (fp.parking || null);
    if (!pk) return "";
    var count = Number(pk.count) || 0;
    var isRem = !!snap.remodel;
    /* ══ [2026.12.31.14] .60 2·4번 — 리모델링 배지: 옛 오표기 문구 삭제 → 대장 기존 주차 대수 + 증축 추가 주차 대수 ══
       · 노후 건물 대장상 기존 주차 0대는 그대로 솔직히 표시(임의로 채우지 않는다) */
    var modeLbl, cost = "";
    if (isRem) {
      var exP = Number(fp.existingParkCnt != null ? fp.existingParkCnt : ((snap.D && snap.D.bld && snap.D.bld.parkingCnt) || 0)) || 0;
      var addNeedP = Number(fp.addParkNeed) || 0;
      modeLbl = "기존 주차 " + exP + "대 · 증축 추가 주차 " + addNeedP + "대";
    } else {
      modeLbl = r.parking ? r.parking.modeLabel : (fp.parkingModeLabel || "");
      cost = "";   /* [2027.01.01.8] .74 16번 — 배지에는 `추가 설비비 …`를 붙이지 않는다(예: 법정 6대 · 옥외 자주식). 비용 근거는 사업비 표 주차 ? 로 이동 */
    }
    return '<span class="deck-park-badge" id="deckParkBadge" data-park-count="' + count + '" data-park-mode="' + esc(isRem ? "remodel" : (r.parking ? r.parking.mode : "")) + '" data-park-existing="' + (isRem ? (Number(fp.existingParkCnt) || 0) : "") + '" data-park-addneed="' + (isRem ? (Number(fp.addParkNeed) || 0) : "") + '">🅿 ' + (isRem ? esc(modeLbl) : '법정 <b>' + count + '대</b> · ' + esc(modeLbl + cost)) + '</span>' + tipBtnHtml("parkingBadge", "법정 주차·배치 방식 설명");
  }
  /* ══ [2027.01.01.18] .84 6번 — 통건물 다동 [A동] · [B동] 탭 ══
     [2027.01.02.1] .88 6번 — `전체` 버튼 삭제, 다동이면 [A동]·[B동]만 표시(기본 선택: 주건축물 A동) */
  function floorDongMainIdx(ds) {
    var best = 0, bestScore = -1;
    for (var i = 0; i < (ds || []).length; i++) {
      var d = ds[i] || {};
      var isMain = !/부속/.test(String(d.main_annex || "")) || /주건축물/.test(String(d.main_annex || ""));
      var score = (isMain ? 1e12 : 0) + (Number(d.arch_area) || 0) * 1000 + (Number(d.total_area) || 0);
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
  }
  function ensureFloorDong(D) {
    var ds = DeckCalc.bldDongs(D);
    if (!ds.length) return null;
    var pnu = String((D && D.pnu) || "");
    if (S.floorDongPnu !== pnu) { S.floorDong = null; S.floorDongPnu = pnu; }
    if (!(typeof S.floorDong === "number" && ds[S.floorDong])) S.floorDong = floorDongMainIdx(ds);
    return S.floorDong;
  }
  /* 동 탭 짧은 이름 — `주건축물제A동` → `A동`, `주건축물제B동` → `B동`, `101동` 그대로 */
  function floorDongTabLabel(d) {
    var n = String((d && d.name) || "").trim();
    var m = /제?\s*([A-Za-z]\d*|\d+)\s*동/.exec(n);
    if (m && /주건축물|부속|제/.test(n)) return m[1] + "동";
    if (m) return /^\d+$/.test(m[1]) ? m[1] + "동" : m[1] + "동";
    return n || "동";
  }
  function floorDongTabsHtml(D) {
    if (!DeckCalc.isMultiDong(D)) return "";
    var ds = DeckCalc.bldDongs(D);
    var cur = ensureFloorDong(D);
    return '<div class="deck-dong-tabs" id="deckFloorDongTabs" role="tablist" aria-label="동별 보기">' +
      ds.map(function (d, i) {
        var sub = [d.main_purps || "", "지상 " + (Number(d.grnd_flr) || 0) + "층", Math.round(Number(d.total_area) || 0) + "㎡"].filter(Boolean).join(" · ");
        return '<button type="button" role="tab" class="deck-dong-tab' + (cur === i ? " on" : "") + '" aria-selected="' + (cur === i ? "true" : "false") + '" data-deck-floordong="' + i + '" title="' + esc(sub) + '">' + esc(floorDongTabLabel(d)) + '</button>';
      }).join("") + '</div>';
  }
  /* [2027.01.02.1] .88 6번 — 동별 보기에서도 대지 전체 법정 비율을 한 줄로 고정 표시(가짜 합체 단면도 없이) */
  function dongWholeSummaryHtml(snap) {
    if (!snap || !snap.remodel) return "";
    var D = snap.D || S.D || {};
    if (!DeckCalc.isMultiDong(D)) return "";
    var zc = remodelZoneCase(D, snap.r || {});
    var gfaPy = round1((Number(zc.gfaM2) || 0) / PY);
    return '<div class="deck-dong-whole-summary" id="deckDongWholeSummary">대지 전체: 연면적 ' + esc(String(gfaPy)) + '평 · 건폐율 ' + esc(String(round1(zc.bcrPct))) + '% · 용적률 ' + esc(String(round1(zc.farPct))) + '%</div>';
  }
  function floorSectionHtml(snap, selK) {
    var vsnap0 = floorViewSnap(snap);
    var dongView = vsnap0 !== snap;
    var fp = vsnap0.fp;
    var isAll = dongView ? true : (selK == null);
    var selRow = isAll ? null : (fp.rows[selK] || fp.rows[0] || { label: "1층", use: "상가", areaM2: fp.floorAreaM2 });
    var chipTxt = dongView ? ("동별 · " + ((fp.dong && fp.dong.name) || "") + " · " + fp.rows.length + "개 층")
      : (isAll ? ("전체 건물 · " + fp.rows.length + "개 층") : (selRow.label + " · " + selRow.use));
    var modeTxt = isAll ? "전체 3D 입체" : "3D 컷어웨이";
    var floorTools = '<button type="button" class="deck-3d-tool on" data-deck-floorview="3d">입체(3D)</button>' +
      '<button type="button" class="deck-3d-tool" data-deck-floorview="plan">평면(위에서 보기)</button>' +
      '<button type="button" class="deck-3d-tool" data-deck-fs="floor" id="deckFloorFsBtn" title="화면 전체로 보기">⤢ 전체 보기</button>' +
      '<button type="button" class="deck-3d-tool deck-fs-close" data-deck-fsclose="floor" style="display:none;">✕ 닫기(원래대로)</button>';
    return '<div class="deck-floor-sec" id="deckFloorSec">' +
      '<div class="deck-3d-head">' +
        /* [2026.12.31.8] .54 1번 — 제목 앞 중복 배지(`전체 건물 · N개 층 전체 보기`) 삭제 → 오른쪽 아코디언 요약 한 곳만 유지 */
        /* [2026.12.31.13] .59 4번 — 긴 제목을 신축·리모델링 공통 `층별 정보 · 3D 단면도`로 통일 */
        '<div class="deck-3d-title">📐 층별 정보 · 3D 단면도</div>' +
        (snap.remodel ? floorDongTabsHtml(snap.D || S.D || {}) : "") +
      '</div>' +
      dongWholeSummaryHtml(snap) +
      '<div class="deck-floor-grid">' +
        '<div class="deck-floor-table-wrap">' +
          '<div class="deck-ctl-row">' + floorCtlHtml(snap) + '</div>' +
          '<div id="deckFloorTableWrap">' + floorStackHtml(vsnap0, dongView ? null : selK) + '</div>' +
        '</div>' +
        '<div class="deck-floor-cutwrap">' +
          /* [2026.12.31.6] .52 2번 — `입체(3D) / 평면 / 전체 보기` 버튼을 상단 헤더에서 아래 3D 뷰어 영역으로 이동 */
          '<div class="deck-3d-stage deck-floor-stage" id="deckFloorStage">' +
            '<canvas id="deckFloorCanvas"></canvas>' +
            '<div class="deck-3d-overlay"><span class="deck-3d-chip acc" id="deckFloorChip">' + esc(chipTxt) + '</span><span class="deck-3d-chip" id="deckFloorChipMode">' + esc(modeTxt) + '</span>' +
              /* [2027.01.01.11] .77 — 주차 라벨을 주차칸 위 큰 스프라이트에서 이 상단 칩으로 옮겼다(주차칸·기둥을 가리지 않음) */
              '<span class="deck-3d-chip acc" id="deckFloorParkChip" hidden></span></div>' +
            /* [2026.12.31.8] .54 3번 — 위 3D 조감도와 같은 공통 오버레이 툴바(stageToolsHtml/deck-stage-tools) */
            stageToolsHtml(floorTools, "3D 보기 방식") +
            '<span class="deck-3d-hint">드래그 회전 · 휠/핀치 줌 · Shift(우클릭) 드래그 이동</span>' +
          '</div>' +
          '<div class="deck-floor-park-info" id="deckFloorParkInfo" hidden></div>' +
          '<div class="deck-note">3D 배치도 안내 ' + tipBtnHtml("floor3dNote", "3D 배치도 안내 보기") + '</div>' +
        '</div>' +
      '</div></div>';
  }
  function destroyFloorViewer() {
    if (S.floorViewer && typeof S.floorViewer.destroy === "function") { try { S.floorViewer.destroy(); } catch (e) {} }
    S.floorViewer = null;
  }
  function initFloorViewer() {
    var host = document.getElementById("deckFloorHost");
    if (!host) return;
    destroyFloorViewer();
    var snap = rebuildSnapshot();
    if (!snap || !snap.fp || !snap.fp.rows.length) { host.innerHTML = ""; return; }
    var fp = snap.fp;
    /* [2026.12.29.6] 7번 — 전체 건물 보기(S.floorSel=null·S.floorAll) 상태는 그대로 유지하고, 그 외에는 기존처럼 첫 유층 선택 */
    var wantAll = (S.floorSel == null && S.floorAll === true);
    if (!wantAll && (S.floorSel == null || !fp.rows[S.floorSel])) {
      var first = 0;
      for (var i = 0; i < fp.rows.length; i++) if (!fp.rows[i].isUnderground) { first = i; break; }
      S.floorSel = first; S.floorAll = false;
    }
    if (wantAll) S.floorSel = null;
    host.innerHTML = floorSectionHtml(snap, wantAll ? null : S.floorSel);
    /* [2027.01.01.21] .87 6번 — 동별 선택이면 3D 단면도도 그 동 스냅(그 동 층수·용도·면적)으로 그린다 */
    var effSnap0 = floorEffSnap(snap);
    var dongOnly0 = (effSnap0 !== snap);
    if (dongOnly0) { S.floorSel = null; S.floorAll = true; }
    /* 3D 컷어웨이·전체 입체도 F.snap(동별 스냅 또는 전체)을 그대로 쓴다 */
    /* [2027.01.01.18] .84 6번 — 리모델링 동별 탭([전체]·[A동]·[B동]) 클릭 → 그 동 층별 현황 표시 + 3D 선택 동 강조 */
    Array.prototype.slice.call(host.querySelectorAll("[data-deck-floordong]")).forEach(function (b) {
      b.addEventListener("click", function () {
        var v = b.getAttribute("data-deck-floordong");
        S.floorDong = (v === "" || v == null) ? null : Number(v);
        Array.prototype.slice.call(host.querySelectorAll("[data-deck-floordong]")).forEach(function (x) {
          var on = x.getAttribute("data-deck-floordong") === (S.floorDong == null ? "" : String(S.floorDong));
          x.classList.toggle("on", on); x.setAttribute("aria-selected", on ? "true" : "false");
        });
        /* [2027.01.01.21] .87 6번 — 동 선택 즉시 3D 단면도도 그 동 스냅으로 교체(라벨만 바뀌고 A동 매스가 남던 버그 수정) */
        var F0 = S.floorViewer;
        if (F0) {
          var baseD = F0.baseSnap || rebuildSnapshot();
          F0.baseSnap = baseD;
          F0.snap = floorEffSnap(baseD);
          F0.floorK = null;
          S.floorSel = null; S.floorAll = true;
          if (typeof F0.setFloorK === "function") F0.setFloorK(null);
          else {
            var twD = document.getElementById("deckFloorTableWrap");
            if (twD) twD.innerHTML = floorTableHtml(F0.snap, null);
            try { if (F0.rebuild) F0.rebuild(); } catch (eRBD) {}
            F0.dirty = true;
          }
        }
        try { if (S.viewer && S.viewer.setFloorDong) S.viewer.setFloorDong(S.floorDong); } catch (eFD) {}
        try { if (F0) F0.dirty = true; } catch (eFD2) {}
      });
    });
    var F = { snap: effSnap0, baseSnap: snap, floorK: dongOnly0 ? null : (wantAll ? null : S.floorSel), mode: "3d", az: 32, el: 34, dist: 46, panX: 0, panZ: 0,
      dirty: true, raf: 0, destroyed: false, ro: null, engine: "none",
      canvas: document.getElementById("deckFloorCanvas"), stage: document.getElementById("deckFloorStage") };
    S.floorViewer = F;

    function floorPolyForRow(row, fpp, sn) {
      var geom = null;
      try { geom = S.viewer && S.viewer.geom; } catch (e) {}
      var parcel = geom && geom.parcelPoly ? geom.parcelPoly : null;
      if (!parcel || parcel.length < 3) {
        var side = Math.max(8, Math.sqrt(Number(sn.D.landAreaM2 || 100)));
        parcel = [[-side / 2, -side / 2], [side / 2, -side / 2], [side / 2, side / 2], [-side / 2, side / 2]];
      }
      /* ══ [2027.01.01.11] .77 — 신축 컷어웨이도 항공 3D(rebuildSlabPolys)와 "같은" 층 폴리곤을 쓴다 ══
         · 예전: 대지 폴리곤을 중심 축소(scalePoly)해 만든 별도 폴리곤 → 항공 3D 의 남측 배치 발자국(planner.foot)과
           좌표가 어긋나 옥외 주차칸이 컷어웨이 건물 바닥 위로 겹쳐 보였다.
         · 지금: 같은 층 index·z0 의 슬래브 폴리곤(발자국 + 일조 후퇴 클립)을 그대로 쓴다(단일 출처). */
      if (!sn.remodel) {
        try {
          var _slabs = (S.viewer && typeof S.viewer.currentSlabs === "function") ? (S.viewer.currentSlabs() || {}).slabs : null;
          for (var _si = 0; _slabs && _si < _slabs.length; _si++) {
            var _sb = _slabs[_si];
            if (!_sb || _sb.basement || _sb.added) continue;
            if (Number(_sb.index) === Number(row.index) && Math.abs((Number(_sb.z0) || 0) - (Number(row.z0) || 0)) < 0.06) return { poly: _sb.poly, parcel: parcel };
          }
        } catch (eSlab) {}
      } else {
        /* [2027.01.02.2] .89 8번 — 리모델링 3D 단면도도 위 3D 조감도와 같은 ‘그 동의 실제 외곽(target_buildings)’을 쓴다.
           · S.floorDong 동의 슬래브 폴리곤(remodelSlabPolys) 중 같은 층 index 를 그대로 쓰므로 위·아래 3D가 1:1 일치한다.
           · 실제 외곽이 없어 축소 폴백한 필지도 같은 슬래브(축소 도형)를 쓰므로 1:1 일치한다. */
        try {
          var _slabsR = (S.viewer && typeof S.viewer.currentSlabs === "function") ? (S.viewer.currentSlabs() || {}).slabs : null;
          var _wantDong = (sn.dongOnly && typeof S.floorDong === "number") ? S.floorDong : null;
          var _hitR = null, _hitRz = null;
          for (var _sr = 0; _slabsR && _sr < _slabsR.length; _sr++) {
            var _s2 = _slabsR[_sr];
            if (!_s2 || _s2.basement) continue;
            if (!!_s2.added !== !!row.added) continue;
            if (_wantDong != null && Number(_s2.dongIdx) !== _wantDong) continue;
            if (Number(_s2.index) !== Number(row.index)) continue;
            if (Math.abs((Number(_s2.z0) || 0) - (Number(row.z0) || 0)) < 0.06) { _hitR = _s2; break; }
            if (!_hitRz) _hitRz = _s2;
          }
          if (!_hitR && _hitRz) _hitR = _hitRz;
          if (_hitR && _hitR.poly && _hitR.poly.length >= 3) return { poly: _hitR.poly, parcel: parcel };
        } catch (eRmSlab) {}
      }
      var cen = polyCentroid(parcel);
      var pa = polyArea(parcel);
      var targetArea = Math.max(1, Number(row.fullAreaM2 || row.areaM2 || sn.r.footprintM2 || 100));
      var factor = pa > 0 ? Math.sqrt(targetArea / pa) : 0.8;
      factor = Math.max(0.25, Math.min(0.95, factor));
      var poly = scalePoly(parcel, cen, factor);
      if (fpp.applySetback && !row.isUnderground) {
        var req = DeckCalc.setbackRequired(row.z1 || ((row.index + 1) * row.floorHeightM), sn.D.zone, sn.D).required_m;
        var northY = geom && geom.northY != null ? geom.northY : Math.max.apply(null, parcel.map(function (p) { return p[1]; }));
        var clipped = clipPolyNorth(poly, northY - req);
        if (clipped.length >= 3 && polyArea(clipped) > 1) poly = clipped;
      }
      return { poly: poly, parcel: parcel };
    }
    function floorGeometry() {
      var sn = F.snap; if (!sn) return null;
      var fpp = sn.fp;
      var k = F.floorK;
      var row = fpp.rows[k] || fpp.rows[0];
      var pr = floorPolyForRow(row, fpp, sn);
      return { poly: pr.poly, row: row, parcel: pr.parcel, fp: fpp, k: k, use: row.use };
    }
    function fcolor(use) { return floorUseColor(use); }
    /* ── Three.js 컷어웨이 ── */
    function startFloorThree(THREE) {
      F.engine = "three";
      var renderer;
      try { renderer = new THREE.WebGLRenderer({ canvas: F.canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); }
      catch (e) { startFloor2D(); return; }
      renderer.setPixelRatio(Math.min(2, global.devicePixelRatio || 1));
      if (THREE.ColorManagement) renderer.outputColorSpace = THREE.SRGBColorSpace;
      var scene = new THREE.Scene();
      scene.background = null;
      var camera = new THREE.PerspectiveCamera(38, 1, 0.2, 500);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa7b8, 1.0));
      var dir = new THREE.DirectionalLight(0xfff4dc, 1.15);
      dir.position.set(18, 36, 22); scene.add(dir);
      var group = new THREE.Group(); scene.add(group);
      function shapeFromPoly(poly) {
        var sh = new THREE.Shape();
        for (var i = 0; i < poly.length; i++) { if (i === 0) sh.moveTo(poly[i][0], poly[i][1]); else sh.lineTo(poly[i][0], poly[i][1]); }
        sh.closePath(); return sh;
      }
      function extrude(poly, z0, z1) {
        var g = new THREE.ExtrudeGeometry(shapeFromPoly(poly), { depth: Math.max(0.02, z1 - z0), bevelEnabled: false });
        g.rotateX(-Math.PI / 2); g.translate(0, z0, 0); return g;
      }
      function addBox(cx, cy, w, d, h, z0, color, opacity) {
        var g = new THREE.BoxGeometry(w, h, d);
        var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: color, transparent: opacity != null && opacity < 1, opacity: opacity == null ? 1 : opacity }));
        m.position.set(cx, z0 + h / 2, -cy); m.castShadow = true; m.receiveShadow = true; group.add(m);
        group.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.6 })).translateX(cx).translateY(z0 + h / 2).translateZ(-cy));
        return m;
      }
      function clearGroup() {
        while (group.children.length) { var c = group.children.pop(); if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }
      }
      function floorLabelSprite(text, x, z) {
        try {
          var cv = document.createElement("canvas"); var c2 = cv.getContext("2d"); if (!c2) return null;
          /* [2026.12.31.13] .59 6번 — 3D 컷어웨이 배지 살짝 컴팩트(28→24px · 여백 축소 · 스프라이트 2.2→2.0) */
          c2.font = "800 24px Pretendard, sans-serif";
          var tw = Math.ceil(c2.measureText(text).width);
          cv.width = tw + 28; cv.height = 44;
          var g2 = cv.getContext("2d"); g2.font = "800 24px Pretendard, sans-serif";
          g2.fillStyle = "rgba(15,23,42,0.86)"; g2.fillRect(2, 3, cv.width - 4, 37);
          g2.fillStyle = "#ffffff"; g2.textAlign = "center"; g2.textBaseline = "middle"; g2.fillText(text, cv.width / 2, 22);
          var tex = new THREE.CanvasTexture(cv);
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
          sp.position.set(x, 3.2, z); sp.scale.set(2.0 * cv.width / cv.height, 2.0, 1); sp.renderOrder = 9;
          return sp;
        } catch (e) { return null; }
      }
      /* [2027.01.01.12] .78 3번 — 컷어웨이 호실 칸 위 호실 번호 라벨(201호 · 202호 · 203호) — 층 라벨보다 작은 흰 바탕·파란 테두리 */
      function roomLabelSprite(text, x, z) {
        try {
          var cv = document.createElement("canvas"); var c2 = cv.getContext("2d"); if (!c2) return null;
          c2.font = "800 20px Pretendard, sans-serif";
          var tw = Math.ceil(c2.measureText(text).width);
          cv.width = tw + 26; cv.height = 38;
          var g2 = cv.getContext("2d"); g2.font = "800 20px Pretendard, sans-serif";
          g2.fillStyle = "rgba(255,255,255,0.95)";
          if (g2.roundRect) { g2.beginPath(); g2.roundRect(2, 2, cv.width - 4, cv.height - 4, 9); g2.fill(); g2.strokeStyle = "#2563eb"; g2.lineWidth = 2.5; g2.stroke(); }
          else g2.fillRect(2, 2, cv.width - 4, cv.height - 4);
          g2.fillStyle = "#1d4ed8"; g2.textAlign = "center"; g2.textBaseline = "middle"; g2.fillText(text, cv.width / 2, cv.height / 2);
          var tex = new THREE.CanvasTexture(cv);
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
          sp.position.set(x, 2.15, z); sp.scale.set(1.35 * cv.width / cv.height, 1.35, 1); sp.renderOrder = 10;
          return sp;
        } catch (e) { return null; }
      }
      /* ══ [2026.12.31.6] .52 4번 — 아래 3D 층별 컷어웨이에도 주차 구획 + `P` 라벨 표시 (필로티·주차층·기계식·옥외) ══ */
      function pLabelSprite(txt) {
        try {
          var cv = document.createElement("canvas"); var c2 = cv.getContext("2d"); if (!c2) return null;
          c2.font = "900 30px Pretendard, sans-serif";
          var tw = Math.ceil(c2.measureText(txt).width);
          cv.width = tw + 44; cv.height = 52;
          var g2 = cv.getContext("2d");
          g2.fillStyle = "#2563eb";
          if (g2.roundRect) { g2.beginPath(); g2.roundRect(2, 2, cv.width - 4, 48, 10); g2.fill(); }
          else g2.fillRect(2, 2, cv.width - 4, 48);
          g2.fillStyle = "#ffffff"; g2.font = "900 30px Pretendard, sans-serif"; g2.textAlign = "center"; g2.textBaseline = "middle";
          g2.fillText(txt, cv.width / 2, 28);
          var tex = new THREE.CanvasTexture(cv);
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
          sp.scale.set(1.9 * cv.width / cv.height, 1.9, 1); sp.renderOrder = 12;
          return sp;
        } catch (e) { return null; }
      }
      function _polyBBox(poly) {
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        (poly || []).forEach(function (pt) { x0 = Math.min(x0, pt[0]); x1 = Math.max(x1, pt[0]); y0 = Math.min(y0, pt[1]); y1 = Math.max(y1, pt[1]); });
        return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
      }
      /* poly(층 바닥 폴리곤) 위에 주차 구획선 + `P N/M대` 라벨을 그린다. 반환: 표시한 대수 */
      function parkingOverlay3D(poly, row, opts) {
        opts = opts || {};
        var sn = F.snap; if (!sn || !poly) return 0;
        var rp = (sn.r && sn.r.parking) ? sn.r.parking : null;
        var fpp = sn.fp || {};
        var pk = (fpp.parking && fpp.parking.parking) ? fpp.parking.parking : (rp && rp.parking ? rp.parking : null);
        var count = pk ? (Number(pk.count) || 0) : 0;
        var mode = rp ? rp.mode : (fpp.parkingMode || "");
        /* [2026.12.31.20] .66 — 다가구·다세대는 기계식 타워를 3D 단면도에 그리지 않는다(안내 문구만) */
        var _isHousePk = !!(sn.r && sn.r.households && sn.r.households.active);
        var isParkFloor = !!(row && (row.use === "필로티" || row.use === "주차장"));
        /* [2026.12.31.11] .57 — 부분 필로티 1층(상가 행): 실제 부분 배치 주차칸만 그린다(앞쪽은 상가 상면) */
        if (row && Number(row.index) === 0 && !isParkFloor && (mode === "pilotis" || count > 0)) {
          var pfPO = null;
          try { pfPO = DeckCalc.partialPilotisForPoly(sn.D, poly, count); } catch (ePFO) { pfPO = null; }
          if (pfPO && pfPO.applies) {
            var zL = opts.zLine != null ? opts.zLine : 0.22;
            var ptsPO = [];
            (pfPO.stalls || []).forEach(function (stO) {
              var csO = rectCorners(stO.cx, stO.cy, stO.ang, stO.w, stO.d);
              for (var qO = 0; qO < 4; qO++) { var aO = csO[qO], bO = csO[(qO + 1) % 4]; ptsPO.push(new THREE.Vector3(aO[0], zL, -aO[1]), new THREE.Vector3(bO[0], zL, -bO[1])); }
            });
            if (ptsPO.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ptsPO), new THREE.LineBasicMaterial({ color: 0xffffff })));
            var rpcPO = polyCentroid(pfPO.rearPilotisPoly);
            var plPO = pLabelSprite("P " + pfPO.stallCount + "/" + count + "대");
            if (plPO) { plPO.position.set(rpcPO[0], zL + 2.7, -rpcPO[1]); group.add(plPO); }
            return pfPO.stallCount;
          }
        }
        if (!count && !isParkFloor && !isPilotisMode(mode)) return 0;
        var cenP = polyCentroid(poly), angP = polyLongestEdgeAngle(poly);
        var lpP = polyLocalProject(poly, cenP, angP);
        var cwP = Math.max(2.2, Math.min(4.8, lpP.w * 0.26)), cdP = Math.max(2.2, Math.min(4.2, lpP.h * 0.30));
        var coreP = { u: lpP.uMax - cwP / 2 - 0.55, v: lpP.vMax - cdP / 2 - 0.55, w: cwP, d: cdP };
        var corePolyP = localRectPoly(cenP, angP, coreP.u, coreP.v, cwP, cdP);
        var zLine = opts.zLine != null ? opts.zLine : 0.22;
        var placed = 0;
        /* [2027.01.01.9] .75 1번 — 혼합(필로티+옥외)이면 건물 안에는 필로티 N대만, 옥외 M대는 바깥 마당 좌표로 그린다 */
        var _hybOv = (mode === "hybrid" && rp && rp.hybrid) ? rp.hybrid : null;
        if (isPilotisMode(mode) || isParkFloor || mode === "underground" || mode === "") {
          var want = _hybOv ? Math.max(0, Number(_hybOv.pilotis) || 0) : Math.max(1, count || 1);
          var areaP = scalePoly(poly, cenP, 0.94);
          var s1 = want > 0 ? stallsInside(areaP, corePolyP, angP, want) : [];
          var s2 = want > 0 ? stallsInside(areaP, corePolyP, angP + Math.PI / 2, want) : [];
          var stalls = s1.length >= s2.length ? s1 : s2;
          var pts = [];
          stalls.forEach(function (st) {
            var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
            for (var q = 0; q < 4; q++) { var a2 = cs[q], b2 = cs[(q + 1) % 4]; pts.push(new THREE.Vector3(a2[0], zLine, -a2[1]), new THREE.Vector3(b2[0], zLine, -b2[1])); }
          });
          if (pts.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff })));
          placed = stalls.length;
          var _plTxt = _hybOv ? ("P 필로티 " + placed + "대" + (Number(_hybOv.outdoor) > 0 ? " + 옥외 " + _hybOv.outdoor + "대" : "")) : ("P " + placed + "/" + count + "대");
          var pl = pLabelSprite(_plTxt);
          if (pl) { var pw3 = localToWorld(cenP, angP, coreP.u - cwP * 0.9, coreP.v + cdP * 0.35); pl.position.set(pw3[0], zLine + 2.7, -pw3[1]); group.add(pl); }
          /* 혼합: 옥외 마당 주차칸은 3D 조감도와 같은 좌표(S.viewer._stallLayout)를 그대로 그린다 */
          if (_hybOv && Number(_hybOv.outdoor) > 0) {
            var _outOv = (S.viewer && S.viewer._stallLayout && S.viewer._stallLayout.outdoorStalls) || [];
            if (_outOv.length) {
              var ptsOv = [];
              _outOv.forEach(function (st) {
                var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
                for (var q = 0; q < 4; q++) { var a3 = cs[q], b3 = cs[(q + 1) % 4]; ptsOv.push(new THREE.Vector3(a3[0], 0.12, -a3[1]), new THREE.Vector3(b3[0], 0.12, -b3[1])); }
              });
              if (ptsOv.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ptsOv), new THREE.LineBasicMaterial({ color: 0x2563eb })));
              placed += _outOv.length;
            }
          }
        } else if (mode === "mechanical" && !_isHousePk) {
          var tcx = localToWorld(cenP, angP, coreP.u - cwP * 1.2, coreP.v - cdP * 0.9);
          var floorsN = Math.max(2, Math.ceil((count || 2) / 2));
          var th = Math.min(12, floorsN * 3.0);
          addOBB(tcx[0], tcx[1], angP, 5.4, 5.4, th, 0.14, 0xf59e0b, 0.85, 0x92400e);
          var ml = pLabelSprite("P 기계식 " + count + "대");
          if (ml) { ml.position.set(tcx[0], 0.14 + th + 1.4, -tcx[1]); group.add(ml); }
          placed = count;
        } else if (mode === "outdoor") {
          var nShow = Math.min(8, count || 0);
          if (nShow > 0) {
            var bx = _polyBBox(poly);
            var sx = bx.x0 + 1.4, sy = bx.y0 - 3.4;
            var pts3 = [];
            for (var oi = 0; oi < nShow; oi++) {
              var ox = sx + oi * 2.7;
              var cs2 = rectCorners(ox + 1.25, sy, 0, 2.5, 5.0);
              for (var q2 = 0; q2 < 4; q2++) { var a4 = cs2[q2], b4 = cs2[(q2 + 1) % 4]; pts3.push(new THREE.Vector3(a4[0], 0.1, -a4[1]), new THREE.Vector3(b4[0], 0.1, -b4[1])); }
            }
            if (pts3.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts3), new THREE.LineBasicMaterial({ color: 0x2563eb })));
            var ol = pLabelSprite("P 옥외 " + count + "대");
            if (ol) { ol.position.set(sx + Math.min(nShow, 4) * 1.35, 2.3, -sy); group.add(ol); }
          }
          placed = count;
        }
        return placed;
      }
      function _groundRowAndPoly() {
        var snA = F.snap; if (!snA || !snA.fp) return null;
        var groundRow = null;
        (snA.fp.rows || []).forEach(function (rw) {
          if (!rw || rw.isUnderground) return;
          if (groundRow == null || Number(rw.index) < Number(groundRow.index)) groundRow = rw;
        });
        if (!groundRow) return null;
        try { return { row: groundRow, poly: floorPolyForRow(groundRow, snA.fp, snA).poly }; } catch (e) { return null; }
      }
      /* [2026.12.29.6] 7번 — 합계 행(전체 보기) 선택 시: 전체 층을 쌓은 3D 입체 보기(층별 용도 색·약간 투명) */
      function buildAllFloors() {
        var sn = F.snap; if (!sn) return;
        var fpp = sn.fp;
        fpp.rows.forEach(function (row) {
          var pr = floorPolyForRow(row, fpp, sn);
          var poly = pr.poly;
          var z0 = row.isBasementShop ? (row.z0 || -3.6) : (row.isUnderground ? 0 : (row.z0 || 0));
          var z1 = row.isBasementShop ? (row.z1 || 0) : (row.isUnderground ? (row.z1 || 3.4) : (row.z1 || (z0 + (row.floorHeightM || 3))));
          var h = Math.max(0.4, z1 - z0);
          /* [2026.12.30.7] .42 — 13번: 층별 용도 변경 즉시 색 반영(리모델링도 용도 색 사용) */
          var colHex = new THREE.Color(fcolor(row.use)).getHex();
          /* [2026.12.31.11] .57 — 전체 보기 1층 부분 필로티: 앞쪽 상가 매스 + 뒤쪽 필로티 주차 바닥 */
          var rowPartial = null;
          if (Number(row.index) === 0 && !row.isUnderground && row.use === "상가") {
            var cntR0 = (fpp.parking && fpp.parking.parking) ? (Number(fpp.parking.parking.count) || 0) : 0;
            try { rowPartial = DeckCalc.partialPilotisForPoly(sn.D, poly, cntR0); } catch (eRP) { rowPartial = null; }
            if (rowPartial && !rowPartial.applies) rowPartial = null;
          }
          if (rowPartial) {
            var gRearAll = extrude(rowPartial.rearPilotisPoly, z0 + 0.05, z1 - 0.05);
            var mRearAll = new THREE.Mesh(gRearAll, new THREE.MeshPhongMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.42, shininess: 10 }));
            group.add(mRearAll);
            group.add(new THREE.LineSegments(new THREE.EdgesGeometry(gRearAll), new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.55 })));
            var gShopAll = extrude(rowPartial.frontShopPoly, z0 + 0.05, z1 - 0.05);
            var colAll = new THREE.Color(fcolor("상가")).getHex();
            var mShopAll = new THREE.Mesh(gShopAll, new THREE.MeshPhongMaterial({ color: colAll, transparent: true, opacity: 0.72, shininess: 30, emissive: colAll, emissiveIntensity: 0.14 }));
            mShopAll.castShadow = true; group.add(mShopAll);
            group.add(new THREE.LineSegments(new THREE.EdgesGeometry(gShopAll), new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.55 })));
            var cenPAll = polyCentroid(rowPartial.frontShopPoly);
            /* [2026.12.31.13] .59 6번 — 3D 컷어웨이 배지 단위 통일(현재 단위: 평 모드 15.4평 · ㎡ 모드 51㎡) */
            var lblPAll = floorLabelSprite("1층 앞 상가 " + areaOne(rowPartial.frontShopAreaM2), cenPAll[0], -cenPAll[1]);
            if (lblPAll) { lblPAll.position.y = z0 + h * 0.55 + 0.9; lblPAll.scale.multiplyScalar(0.8); group.add(lblPAll); }
            return;
          }
          var g = extrude(poly, z0 + 0.05, z1 - 0.05);
          var m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: colHex, transparent: true, opacity: row.isUnderground ? 0.4 : 0.62, shininess: 30, emissive: colHex, emissiveIntensity: 0.14, depthWrite: true }));
          m.castShadow = true; group.add(m);
          group.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.55 })));
          var cen = polyCentroid(poly);
          /* [2027.01.01.12] .78 3번 — 전체 보기(3D 입체) 층 라벨에도 세대 수를 붙인다(다세대·다가구 주거 층) */
          var hhAllU = (!sn.remodel && sn.r && sn.r.households && sn.r.households.active && Number(sn.r.households.perFloor) > 0 && !row.isUnderground && floorUseCat(row.use) === "주택") ? Number(sn.r.households.perFloor) : 0;
          var lbl = floorLabelSprite(row.label + " · " + row.use + (hhAllU ? " · " + hhAllU + "세대" : ""), cen[0], -cen[1]);
          if (lbl) { lbl.position.y = z0 + h * 0.55 + 0.9; lbl.scale.multiplyScalar(0.8); group.add(lbl); }
        });
      }
      /* [2026.12.30.4] .39 — 회전(긴 변 각도) 박스: 건물 각도에 맞춰 코어·칸막이·기둥·주차칸을 정렬 */
      function addOBB(cx, cy, ang, w, d, h, z0, color, opacity, edgeCol) {
        var g = new THREE.BoxGeometry(w, h, d);
        var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: color, transparent: opacity != null && opacity < 1, opacity: opacity == null ? 1 : opacity }));
        m.position.set(cx, z0 + h / 2, -cy); m.rotation.y = ang; m.castShadow = true; m.receiveShadow = true; group.add(m);
        var e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: edgeCol != null ? edgeCol : 0x475569, transparent: true, opacity: 0.8 }));
        e.position.copy(m.position); e.rotation.y = ang; group.add(e);
        return m;
      }
      function showFloorParkInfo(placed, required, hide, txt) {
        var infoEl = document.getElementById("deckFloorParkInfo");
        if (!infoEl) return;
        if (hide) { infoEl.hidden = true; infoEl.textContent = ""; infoEl.classList.remove("short"); return; }
        infoEl.hidden = false;
        var lack = Math.max(0, (Number(required) || 0) - (Number(placed) || 0));
        infoEl.textContent = txt ? (txt + (lack > 0 ? " — 부족 " + lack + "대" : " — 법정 대수 충족")) : ("🅿 주차칸 실제 배치 " + placed + "대 / 법정 " + (required || 0) + "대" + (lack > 0 ? " — 부족 " + lack + "대 (지하주차장·기계식 주차 필요)" : " — 한 층에 법정 대수 충족"));
        infoEl.classList.toggle("short", lack > 0);
      }
      /* ══ [2027.01.01.11] .77 — 항공 3D 와 같은 단일 배치(ParkingSiteLayout)를 컷어웨이에 그린다 ══
         · 대지 경계선(lotPoly) 바닥면 + 뚜렷한 테두리(실선 + 점선) — 옥외 주차칸이 "허공"이 아니라 마당 위에 있음이 한눈에 보인다
         · 코어(계단·EL) · 외곽 기둥(모서리 + 경간) · 필로티 주차칸(흰 선) · 옥외 주차칸(파란 선) 모두 같은 좌표
         · 파란 `P 필로티 N대 + 옥외 M대` 큰 라벨은 주차칸을 가려서 없앴다 → 상단 HTML 칩(#deckFloorParkChip)과 하단 안내 줄로 이동 */
      function drawLotBoundary(parcel) {
        if (!parcel || parcel.length < 3) return false;
        try {
          var fillG = extrude(parcel, 0.012, 0.06);
          var fillM = new THREE.Mesh(fillG, new THREE.MeshLambertMaterial({ color: 0xe7e6d8, transparent: true, opacity: 0.96 }));
          fillM.receiveShadow = true; group.add(fillM);
          var ring = parcel.concat([parcel[0]]);
          var solid = ring.map(function (q) { return new THREE.Vector3(q[0], 0.085, -q[1]); });
          group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(solid), new THREE.LineBasicMaterial({ color: 0x1e3a5f })));
          var dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ring.map(function (q) { return new THREE.Vector3(q[0], 0.14, -q[1]); })),
            new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.85, gapSize: 0.5 }));
          try { dash.computeLineDistances(); } catch (eD) {}
          group.add(dash);
          return true;
        } catch (eLot) { return false; }
      }
      function floorParkChipText(SL, count) {
        if (!SL) return "";
        if (SL.mode === "hybrid") return "🅿 필로티 " + SL.pilotis.stalls.length + "대 + 옥외 " + SL.outdoor.stalls.length + "대";
        if (SL.mode === "outdoor") return "🅿 옥외 " + SL.outdoor.stalls.length + "대 / 법정 " + count + "대";
        return "🅿 필로티 " + SL.pilotis.stalls.length + "대 / 법정 " + count + "대";
      }
      /* 층별 스냅샷(fp) 또는 계산 결과(r) 어느 쪽에서든 법정 주차 대수 한 곳으로 읽는다 */
      function floorParkingCount(fpp) {
        var pk = (fpp && fpp.parking && fpp.parking.parking) ? fpp.parking.parking : ((F.snap && F.snap.r && F.snap.r.parking && F.snap.r.parking.parking) ? F.snap.r.parking.parking : null);
        return pk ? (Number(pk.count) || 0) : 0;
      }
      function setFloorParkChip(txt) {
        var el = document.getElementById("deckFloorParkChip");
        if (!el) return;
        if (!txt) { el.hidden = true; el.textContent = ""; return; }
        el.hidden = false; el.textContent = txt;
      }
      /* 코어(계단·EL) — 단일 배치의 core 좌표 그대로(외벽 박스 + EL 내부 박스 + 계단 3단) */
      function drawSharedCore(core) {
        if (!core) return;
        var cu = [Math.cos(core.ang), Math.sin(core.ang)], cv = [-Math.sin(core.ang), Math.cos(core.ang)];
        var at = function (du, dv) { return [core.cx + du * cu[0] + dv * cv[0], core.cy + du * cu[1] + dv * cv[1]]; };
        addOBB(core.cx, core.cy, core.ang, core.w, core.d, 2.25, 0.06, 0xdbeafe, 1.0, 0x1d4ed8);
        var ep = at(-core.w * 0.16, 0);
        addOBB(ep[0], ep[1], core.ang, Math.max(1.1, core.w * 0.4), Math.max(1.1, core.d * 0.56), 2.3, 0.06, 0x93c5fd, 1.0, 0x1d4ed8);
        for (var stI = 0; stI < 3; stI++) {
          var sp2 = at(core.w * 0.28, -core.d * 0.25 + stI * core.d * 0.25);
          addOBB(sp2[0], sp2[1], core.ang, Math.max(0.8, core.w * 0.3), 0.14, 0.55 + stI * 0.22, 0.06, 0x60a5fa, 1.0, 0x1d4ed8);
        }
        var cl = floorLabelSprite("계단·EL", core.cx, -core.cy);
        if (cl) { cl.position.y = 2.9; cl.scale.multiplyScalar(0.6); group.add(cl); }
      }
      /* 주차칸 선 — 필로티(흰색, 건물 안) · 옥외(파란색, 마당) */
      function drawSharedStalls(SL, zPilotis, zOutdoor) {
        var ptsP = [], ptsO = [];
        (SL.pilotis.stalls || []).forEach(function (st) {
          var cs2 = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
          for (var q = 0; q < 4; q++) { var a2 = cs2[q], b2 = cs2[(q + 1) % 4]; ptsP.push(new THREE.Vector3(a2[0], zPilotis, -a2[1]), new THREE.Vector3(b2[0], zPilotis, -b2[1])); }
        });
        (SL.outdoor.stalls || []).forEach(function (st) {
          var cs3 = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
          for (var q = 0; q < 4; q++) { var a3 = cs3[q], b3 = cs3[(q + 1) % 4]; ptsO.push(new THREE.Vector3(a3[0], zOutdoor, -a3[1]), new THREE.Vector3(b3[0], zOutdoor, -b3[1])); }
        });
        if (ptsP.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ptsP), new THREE.LineBasicMaterial({ color: 0xffffff })));
        if (ptsO.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ptsO), new THREE.LineBasicMaterial({ color: 0x2563eb })));
      }
      /* 1층 필로티 바닥 공통 그리기 — 코어 · 기둥 전부 · 주차칸 · 대지 경계선 */
      function drawSharedPilotisFloor(SL) {
        (SL.columns || []).forEach(function (c) { addOBB(c.x, c.y, c.ang, c.w, c.d, 2.2, 0.14, 0x64748b, 1, 0x334155); });
        drawSharedCore(SL.core);
        drawLotBoundary(SL.parcel);
        drawSharedStalls(SL, 0.24, 0.2);
      }
      F.rebuild = function () {
        clearGroup();
        if (F.floorK == null) {
          buildAllFloors();
          /* [2027.01.01.11] .77 — 전체 보기: 신축이면 단일 배치(ParkingSiteLayout)로 대지 경계선·주차칸을 그대로 그린다 */
          var placedAll = 0;
          var SLall = null;
          if (!F.snap.remodel) {
            try { SLall = parkingSiteLayout(S.viewer && S.viewer.currentSlabs ? S.viewer.currentSlabs() : null, S.viewer); } catch (eSLa) { SLall = null; }
          }
          if (SLall) {
            drawLotBoundary(SLall.parcel);
            drawSharedStalls(SLall, 0.24, 0.2);
            placedAll = SLall.pilotis.stalls.length + SLall.outdoor.stalls.length;
            F._siteLayout = SLall;
            F.parts = { use: "전체", all: 1, siteLayout: 1, lotBoundary: 1, cols: SLall.columns.length, stalls: placedAll,
              pilotisStalls: SLall.pilotis.stalls.length, outdoorStalls: SLall.outdoor.stalls.length, labelSprite: 0 };
            var cntAll = (F.snap.r && F.snap.r.parking && F.snap.r.parking.parking && Number(F.snap.r.parking.parking.count)) || 0;
            setFloorParkChip(floorParkChipText(SLall, cntAll));
          } else {
            /* [2026.12.31.6] .52 4번 — 전체 보기에서도 주차 구획 + P 라벨(리모델링 등 기존 경로) */
            var gp = _groundRowAndPoly();
            if (gp) { try { placedAll = parkingOverlay3D(gp.poly, gp.row, { zLine: 0.18 }); } catch (ePo) {} }
          }
          var infoAll = document.getElementById("deckFloorParkInfo");
          if (infoAll) {
            var snI = F.snap || {};
            var pkI = (snI.r && snI.r.parking && snI.r.parking.parking) ? snI.r.parking.parking : ((snI.fp && snI.fp.parking && snI.fp.parking.parking) || null);
            if (pkI && Number(pkI.count) > 0) {
              infoAll.hidden = false;
              infoAll.textContent = "🅿 주차 " + pkI.count + "대 · " + ((snI.r && snI.r.parking && snI.r.parking.modeLabel) || (snI.fp && snI.fp.parkingModeLabel) || "자동") + (placedAll > 0 ? " — 3D에 주차칸·P 라벨 표시" : "");
              infoAll.classList.remove("short");
            } else { infoAll.hidden = true; infoAll.textContent = ""; }
          }
          F.dirty = true; return;
        }
        var fg = floorGeometry(); if (!fg) return;
        var poly = fg.poly, row = fg.row, fpp = fg.fp;
        F._siteLayout = null;
        setFloorParkChip("");
        var cen = polyCentroid(poly);
        var col = new THREE.Color(fcolor(fg.use));
        var colHex = col.getHex();
        /* 바닥 슬래브 */
        var slab = new THREE.Mesh(extrude(poly, 0, 0.14), new THREE.MeshLambertMaterial({ color: colHex, transparent: true, opacity: 0.9 }));
        slab.receiveShadow = true; group.add(slab);
        /* [2026.12.31.2] .48 — 1번: 1층 필로티(열린 주차 층)는 전체 3D 매스 뷰어처럼 외벽·내부 전용 구역을 그리지 않고
           기둥 + 코어 + 주차칸만 보여 준다(2.2m 도넛 외벽이 둘러싸 필로티로 보이지 않던 문제). */
        var isPilotisFloor = (fg.use === "필로티");
        /* ══ [2027.01.01.11] .77 — 1층 필로티(전체·혼합): 항공 3D 와 "같은" 단일 배치(ParkingSiteLayout)로 코어·기둥·주차칸·대지 경계선 ══
           · 코어·기둥 좌표가 항공 3D 와 같고, 옥외 주차칸은 건물 바닥 바깥(대지 안)에만 놓인다 · 파란 큰 라벨은 상단 칩으로 이동 */
        if (isPilotisFloor && !F.snap.remodel) {
          var resCut = null;
          try { resCut = (S.viewer && typeof S.viewer.currentSlabs === "function") ? S.viewer.currentSlabs() : null; } catch (eCut) { resCut = null; }
          var SLcut = parkingSiteLayout(resCut, S.viewer);
          if (SLcut) {
            var countCut = floorParkingCount(fpp);
            drawSharedPilotisFloor(SLcut);
            var _nPilC = SLcut.pilotis.stalls.length, _nOutC = SLcut.outdoor.stalls.length;
            F._siteLayout = SLcut;
            F.parts = { use: fg.use, wall: 0, inner: 0, core: 1, cols: SLcut.columns.length, stalls: _nPilC + _nOutC,
              pilotisStalls: _nPilC, outdoorStalls: _nOutC, hybrid: SLcut.mode === "hybrid", parking: true, pilotisWallRemoved: 1,
              siteLayout: 1, lotBoundary: 1, labelSprite: 0 };
            setFloorParkChip(floorParkChipText(SLcut, countCut));
            showFloorParkInfo(_nPilC + _nOutC, countCut, false, SLcut.mode === "hybrid"
              ? ("🅿 주차칸 실제 배치 — 필로티 " + _nPilC + "대 + 옥외 " + _nOutC + "대 = " + (_nPilC + _nOutC) + "대 / 법정 " + countCut + "대")
              : (SLcut.mode === "outdoor" ? ("🅿 옥외 주차칸 실제 배치 — " + _nOutC + "대 / 법정 " + countCut + "대") : null));
            F.dirty = true;
            return;
          }
        }
        /* [2026.12.31.11] .57 — 부분 필로티 1층 컷어웨이: 앞쪽 1층 상가 매스(불투명 벽체) + 뒤쪽 필로티 주차칸(벽면 직각)·기둥·P 라벨 */
        var partialFloor = null;
        if (!isPilotisFloor && row && Number(row.index) === 0 && !row.isUnderground) {
          var cntPF = (fpp.parking && fpp.parking.parking) ? (Number(fpp.parking.parking.count) || 0) : ((F.snap.r && F.snap.r.parking && F.snap.r.parking.parking) ? (Number(F.snap.r.parking.parking.count) || 0) : 0);
          try { partialFloor = DeckCalc.partialPilotisForPoly(S.D, poly, cntPF); } catch (ePF) { partialFloor = null; }
          if (partialFloor && !partialFloor.applies) partialFloor = null;
          if (partialFloor) {
            var rearSlabPF = new THREE.Mesh(extrude(partialFloor.rearPilotisPoly, 0.14, 0.17), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
            rearSlabPF.receiveShadow = true; group.add(rearSlabPF);
            (partialFloor.columnPoints || []).forEach(function (cpF) { addOBB(cpF[0], cpF[1], partialFloor.ang, 0.45, 0.45, 2.2, 0.14, 0x64748b, 1, 0x334155); });
            var ptsPF = [];
            (partialFloor.stalls || []).forEach(function (stF) {
              var csF = rectCorners(stF.cx, stF.cy, stF.ang, stF.w, stF.d);
              for (var qF = 0; qF < 4; qF++) { var aF = csF[qF], bF = csF[(qF + 1) % 4]; ptsPF.push(new THREE.Vector3(aF[0], 0.21, -aF[1]), new THREE.Vector3(bF[0], 0.21, -bF[1])); }
            });
            if (ptsPF.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ptsPF), new THREE.LineBasicMaterial({ color: 0xffffff })));
            var rpcF = polyCentroid(partialFloor.rearPilotisPoly);
            var pLblF = pLabelSprite("P " + partialFloor.stallCount + "/" + cntPF + "대");
            if (pLblF) { pLblF.position.set(rpcF[0], 2.4, -rpcF[1]); group.add(pLblF); }
            var shopGeoF = extrude(partialFloor.frontShopPoly, 0.14, 2.2);
            var shopMeshF = new THREE.Mesh(shopGeoF, new THREE.MeshLambertMaterial({ color: 0x2563eb, transparent: true, opacity: 0.92 }));
            shopMeshF.castShadow = true; group.add(shopMeshF);
            group.add(new THREE.LineSegments(new THREE.EdgesGeometry(shopGeoF), new THREE.LineBasicMaterial({ color: 0x1e3a8a })));
            var scF = polyCentroid(partialFloor.frontShopPoly);
            var slF = floorLabelSprite("1층 앞 상가 " + areaOne(partialFloor.frontShopAreaM2), scF[0], -scF[1]);
            if (slF) { slF.position.y = 3.0; group.add(slF); }
            F.parts = { use: fg.use, wall: 0, inner: 0, core: 0, cols: (partialFloor.columnPoints || []).length, stalls: (partialFloor.stalls || []).length,
              parking: true, pilotisWallRemoved: 0, partialPilotis: 1,
              partial: { applies: true, frontShopAreaM2: partialFloor.frontShopAreaM2, rearPilotisAreaM2: partialFloor.rearPilotisAreaM2,
                stallCount: partialFloor.stallCount, depthM: partialFloor.depthM, ang: partialFloor.ang, shopMass: 1, stalls: (partialFloor.stalls || []).length } };
            showFloorParkInfo(partialFloor.stallCount, cntPF, false);
            F.dirty = true;
            return;
          }
        }
        if (!isPilotisFloor) {
          /* 내부 전용 구역 */
          var inner = scalePoly(poly, cen, 0.84);
          var innerMesh = new THREE.Mesh(extrude(inner, 0.14, 0.19), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 }));
          group.add(innerMesh);
          group.add(new THREE.LineSegments(new THREE.EdgesGeometry(extrude(inner, 0.14, 0.19)), new THREE.LineBasicMaterial({ color: colHex, transparent: true, opacity: 0.9 })));
          /* 낮은 외벽(컷어웨이 2.2m) — 도넛 형태 Shape + hole */
          try {
            var outer = shapeFromPoly(poly);
            var holeRing = scalePoly(poly, cen, 0.955).slice().reverse();
            var hole = new THREE.Path();
            for (var i = 0; i < holeRing.length; i++) { if (i === 0) hole.moveTo(holeRing[i][0], holeRing[i][1]); else hole.lineTo(holeRing[i][0], holeRing[i][1]); }
            hole.closePath(); outer.holes.push(hole);
            var wg = new THREE.ExtrudeGeometry(outer, { depth: 2.2, bevelEnabled: false });
            wg.rotateX(-Math.PI / 2); wg.translate(0, 0.14, 0);
            var wall = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ color: colHex, transparent: true, opacity: 0.88 }));
            wall.castShadow = true; group.add(wall);
            group.add(new THREE.LineSegments(new THREE.EdgesGeometry(wg), new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.65 })));
          } catch (e) {}
        }
        /* 건물 긴 변 각도 정렬 + 밝은 코어(계단·EL) — 예전 진회색 0x475569 를 각도 0도 고정으로 그려 삐뚤어 보이던 문제 해결 */
        var ang = polyLongestEdgeAngle(poly);
        var lp = polyLocalProject(poly, cen, ang);
        var cw = Math.max(2.2, Math.min(4.8, lp.w * 0.26)), cd = Math.max(2.2, Math.min(4.2, lp.h * 0.30));
        var core = { u: lp.uMax - cw / 2 - 0.55, v: lp.vMax - cd / 2 - 0.55, w: cw, d: cd };
        var corePoly = localRectPoly(cen, ang, core.u, core.v, cw, cd);
        var cp = localToWorld(cen, ang, core.u, core.v);
        addOBB(cp[0], cp[1], ang, cw, cd, 2.25, 0.14, 0xdbeafe, 1.0, 0x1d4ed8);
        var ep = localToWorld(cen, ang, core.u - cw * 0.16, core.v);
        addOBB(ep[0], ep[1], ang, Math.max(1.1, cw * 0.4), Math.max(1.1, cd * 0.56), 2.3, 0.14, 0x93c5fd, 1.0, 0x1d4ed8);
        for (var stI = 0; stI < 3; stI++) {
          var sp = localToWorld(cen, ang, core.u + cw * 0.28, core.v - cd * 0.25 + stI * cd * 0.25);
          addOBB(sp[0], sp[1], ang, Math.max(0.8, cw * 0.3), 0.14, 0.55 + stI * 0.22, 0.14, 0x60a5fa, 1.0, 0x1d4ed8);
        }
        var cl = floorLabelSprite("계단·EL", cp[0], -cp[1]);
        if (cl) { cl.position.y = 2.85; cl.scale.multiplyScalar(0.6); group.add(cl); }
        /* 용도별 간략 내부 단면(상가·주택·오피스텔) */
        /* [2027.01.01.12] .78 3번 — 다세대·다가구 주거 층: 실제 층당 세대 수로 칸을 나누고 호실 번호(201호…)를 띄운다 */
        var hhCutUnits = 0;
        try {
          var hhCutNow = (!F.snap.remodel && F.snap.r && F.snap.r.households && F.snap.r.households.active) ? F.snap.r.households : null;
          if (hhCutNow && Number(hhCutNow.perFloor) > 0 && row && !row.isUnderground && floorUseCat(fg.use) === "주택") hhCutUnits = Number(hhCutNow.perFloor);
        } catch (eHhCut) { hhCutUnits = 0; }
        var plan = floorCutawayPlan(poly, cen, ang, fg.use, core, { units: hhCutUnits, floorNo: hhCutUnits ? floorNoFromLabel(row.label) : 0 });
        plan.cols.forEach(function (cb) {
          var wp = localToWorld(cen, ang, cb.u, cb.v);
          addOBB(wp[0], wp[1], ang, cb.w, cb.d, cb.h, 0.14, 0x94a3b8, 1.0, 0x334155);
        });
        plan.boxes.forEach(function (bx) {
          var wp = localToWorld(cen, ang, bx.u, bx.v);
          addOBB(wp[0], wp[1], ang, bx.w, bx.d, bx.h, 0.14, 0xbfdbfe, 1.0, 0x1d4ed8);
          var bl = floorLabelSprite(bx.label || "화장실", wp[0], -wp[1]);
          if (bl) { bl.position.y = bx.h + 0.55; bl.scale.multiplyScalar(0.5); group.add(bl); }
        });
        plan.walls.forEach(function (wl) {
          var a = localToWorld(cen, ang, wl.u0, wl.v0), b = localToWorld(cen, ang, wl.u1, wl.v1);
          if (!pointInPoly(a[0], a[1], poly) && !pointInPoly(b[0], b[1], poly)) return;
          var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          var wa = Math.atan2(b[1] - a[1], b[0] - a[0]);
          addOBB(mx, my, wa, len, 0.16, wl.h || 1.2, 0.14, 0x94a3b8, 1.0, 0x475569);
        });
        /* 호실 번호 라벨 — 경계벽으로 나뉜 각 호실 칸 위에 201호 · 202호 · 203호 */
        var roomLabelsShown = [];
        (plan.roomLabels || []).forEach(function (rl) {
          var wpR = localToWorld(cen, ang, rl.u, rl.v);
          var spR = roomLabelSprite(rl.text, wpR[0], -wpR[1]);
          if (spR) { group.add(spR); roomLabelsShown.push(rl.text); }
        });
        /* 주차칸 — 필로티·지하주차장 층: 건물 각도 정렬 + 코어(blockedPoly) 회피, 실제 배치 N대 / 법정 M대 */
        if (fg.use === "필로티" || fg.use === "주차장") {
          var count = (fpp.parking && fpp.parking.parking) ? (fpp.parking.parking.count || 0) : ((F.snap.r.parking && F.snap.r.parking.parking) ? F.snap.r.parking.parking.count : 0);
          /* [2027.01.01.9] .75 1번 — 혼합(필로티+옥외)이면 건물 안에는 필로티 N대만, 옥외 M대는 바깥 마당 좌표로 함께 그린다 */
          var _hPk = F.snap.r && F.snap.r.parking;
          var _hybF = (_hPk && _hPk.mode === "hybrid" && _hPk.resolved && _hPk.resolved.hybrid) ? _hPk.resolved.hybrid : null;
          var _wantF = _hybF ? Math.max(0, Number(_hybF.pilotis) || 0) : Math.max(1, count);
          var areaP = scalePoly(poly, cen, 0.94);
          var s1 = _wantF > 0 ? stallsInside(areaP, corePoly, ang, _wantF) : [];
          var s2 = _wantF > 0 ? stallsInside(areaP, corePoly, ang + Math.PI / 2, _wantF) : [];
          var stalls = s1.length >= s2.length ? s1 : s2;
          var pts = [];
          stalls.forEach(function (st) {
            var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
            for (var q = 0; q < 4; q++) {
              var a2 = cs[q], b2 = cs[(q + 1) % 4];
              pts.push(new THREE.Vector3(a2[0], 0.22, -a2[1]), new THREE.Vector3(b2[0], 0.22, -b2[1]));
            }
          });
          if (pts.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff })));
          var _outF = [];
          if (_hybF && Number(_hybF.outdoor) > 0) {
            _outF = (S.viewer && S.viewer._stallLayout && S.viewer._stallLayout.outdoorStalls) || [];
            if (_outF.length) {
              var ptsF = [];
              _outF.forEach(function (st) {
                var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
                for (var q = 0; q < 4; q++) { var a4 = cs[q], b4 = cs[(q + 1) % 4]; ptsF.push(new THREE.Vector3(a4[0], 0.12, -a4[1]), new THREE.Vector3(b4[0], 0.12, -b4[1])); }
              });
              group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ptsF), new THREE.LineBasicMaterial({ color: 0x2563eb })));
            }
          }
          /* [2026.12.31.6] .52 4번 — 필로티·주차층에 `P` 라벨 스프라이트 */
          var _pLblTxt = _hybF ? ("P 필로티 " + stalls.length + "대" + (Number(_hybF.outdoor) > 0 ? " + 옥외 " + _hybF.outdoor + "대" : "")) : ("P " + stalls.length + "/" + count + "대");
          var pLbl = pLabelSprite(_pLblTxt);
          if (pLbl) { var pp3 = localToWorld(cen, ang, core.u - cw * 0.9, core.v + cd * 0.35); pLbl.position.set(pp3[0], 2.7, -pp3[1]); group.add(pLbl); }
          /* 기둥 */
          var pilCols = 0;
          [[lp.uMin + 0.6, lp.vMin + 0.6], [lp.uMax - 0.6, lp.vMin + 0.6], [lp.uMin + 0.6, lp.vMax - 0.6], [lp.uMax - 0.6, lp.vMax - 0.6]].forEach(function (cq) {
            var wp = localToWorld(cen, ang, cq[0], cq[1]);
            if (pointInPoly(wp[0], wp[1], poly)) { addOBB(wp[0], wp[1], ang, 0.45, 0.45, 2.2, 0.14, 0x64748b, 1, 0x334155); pilCols += 1; }
          });
          /* [2026.12.31.2] .48 — 1번: 필로티 층 구성 요소 계수(외벽 0 · 기둥 · 주차칸 · 코어) — 검증용 */
          F.parts = { use: fg.use, wall: isPilotisFloor ? 0 : 1, inner: isPilotisFloor ? 0 : 1, core: 1,
            cols: pilCols, stalls: stalls.length + _outF.length, pilotisStalls: stalls.length, outdoorStalls: _outF.length, hybrid: !!_hybF, parking: true, pilotisWallRemoved: isPilotisFloor ? 1 : 0 };
          showFloorParkInfo(stalls.length + _outF.length, count, false, _hybF ? ("🅿 주차칸 실제 배치 — 필로티 " + stalls.length + "대 + 옥외 " + _outF.length + "대 = " + (stalls.length + _outF.length) + "대 / 법정 " + count + "대") : null);
        } else {
          showFloorParkInfo(0, 0, true);
          F.parts = { use: fg.use, wall: isPilotisFloor ? 0 : 1, inner: isPilotisFloor ? 0 : 1, core: 1, cols: plan.cols.length, stalls: 0, parking: false, pilotisWallRemoved: isPilotisFloor ? 1 : 0 };
          /* ══ [2027.01.01.11] .77 — 필로티 없는 1층(옥외 자주식): 대지 경계선 + 옥외 주차칸을 항공 3D 와 같은 좌표로 ══ */
          if (!F.snap.remodel && row && Number(row.index) === 0 && !row.isUnderground) {
            var resO = null;
            try { resO = (S.viewer && typeof S.viewer.currentSlabs === "function") ? S.viewer.currentSlabs() : null; } catch (eOutO) { resO = null; }
            var SLo = parkingSiteLayout(resO, S.viewer);
            if (SLo && SLo.mode === "outdoor") {
              drawLotBoundary(SLo.parcel);
              drawSharedStalls(SLo, 0.24, 0.2);
              var cntO = floorParkingCount(fpp);
              var nOutO = SLo.outdoor.stalls.length;
              F._siteLayout = SLo;
              F.parts.siteLayout = 1; F.parts.lotBoundary = 1; F.parts.stalls = nOutO; F.parts.outdoorStalls = nOutO; F.parts.parking = true;
              setFloorParkChip(floorParkChipText(SLo, cntO));
              showFloorParkInfo(nOutO, cntO, false, "🅿 옥외 주차칸 실제 배치 — " + nOutO + "대 / 법정 " + cntO + "대");
            }
          }
        }
        /* 층 라벨 스프라이트 */
        /* [2027.01.01.12] .78 3번 — 검증용: F.parts 에 호실 수·호실 번호 라벨 기록 */
        if (F.parts) { F.parts.rooms = plan.units || 0; F.parts.unitSource = plan.unitSource || "area"; F.parts.roomLabels = roomLabelsShown; }
        /* 층 라벨 스프라이트 — [2027.01.01.12] .78 3번: 호실 번호 라벨(201호·202호·203호)이 있으면 가운데 큰 층 라벨과
           화면에서 겹치므로 생략한다(층·용도는 좌상단 칩 #deckFloorChip 에 이미 표시) */
        if (!roomLabelsShown.length) {
          var lbl = floorLabelSprite(row.label + " · " + row.use, cen[0], -cen[1]);
          if (lbl) group.add(lbl);
        }
        F.dirty = true;
      };
      F.applyCamera = function () {
        var azr = F.az * Math.PI / 180, elr = Math.max(3, Math.min(88, F.el)) * Math.PI / 180;
        /* [2026.12.29.6] 전체 보기 모드 — 건물 전체 높이에 맞춰 카메라 높이·거리 보정 */
        var allMode = (F.floorK == null);
        var totalH = allMode && F.snap ? (Number(F.snap.fp.totalHeightM) || 12) : 0;
        var ty = allMode ? Math.max(2.2, totalH * 0.48) : 0.8;
        var dist = allMode ? Math.max(F.dist, totalH * 1.85 + 14) : F.dist;
        camera.position.set(F.panX + Math.sin(azr) * Math.cos(elr) * dist, ty + Math.sin(elr) * dist, F.panZ + Math.cos(azr) * Math.cos(elr) * dist);
        camera.lookAt(F.panX, ty * (allMode ? 0.72 : 0.4), F.panZ);
      };
      F.resize = function () {
        var w = (F.stage && F.stage.clientWidth) || 420, h = (F.stage && F.stage.clientHeight) || 320;
        if (w < 10 || h < 10) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix(); F.dirty = true;
      };
      F.capture = function () {
        F.resize(); F.rebuild(); F.applyCamera();
        try { renderer.render(scene, camera); return F.canvas.toDataURL("image/png"); } catch (e) { return null; }
      };
      F.setFloor = function (k) { F.floorK = k; F.rebuild(); };
      F.resize();
      if (global.ResizeObserver) { F.ro = new ResizeObserver(function () { F.resize(); }); F.ro.observe(F.stage); }
      var loop = function () {
        if (F.destroyed) return;
        if (F.dirty) { F.dirty = false; try { F.applyCamera(); renderer.render(scene, camera); } catch (e) {} }
        F.raf = global.requestAnimationFrame(loop);
      };
      loop();
      F.destroy = function () {
        F.destroyed = true;
        try { global.cancelAnimationFrame(F.raf); } catch (e) {}
        try { if (F.ro) F.ro.disconnect(); } catch (e) {}
        try { renderer.dispose(); } catch (e) {}
      };
      F.rebuild();
    }
    /* ── WebGL 미지원 시 2D Canvas 폴백 (위에서 본 평면도) ── */
    function startFloor2D() {
      F.engine = "canvas2d";
      var ctx = F.canvas.getContext("2d");
      if (!ctx) { F.destroy = function () { F.destroyed = true; }; return; }
      F.resize = function () {
        var w = (F.stage && F.stage.clientWidth) || 420, h = (F.stage && F.stage.clientHeight) || 320;
        var dpr = Math.min(2, global.devicePixelRatio || 1);
        F.canvas.width = Math.round(w * dpr); F.canvas.height = Math.round(h * dpr);
        F._w = w; F._h = h; F._dpr = dpr; F.dirty = true;
      };
      F.rebuild = function () { F.dirty = true; };
      F.setFloor = function (k) { F.floorK = k; F.dirty = true; };
      F.draw = function () {
        var w = F._w || 420, h = F._h || 320, dpr = F._dpr || 1;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        /* [2026.12.29.6] 7번 — 전체 보기 모드(WebGL 미지원 폴백): 전체 층 윤곽을 겹쳐 간략 표시 */
        if (F.floorK == null && F.snap) {
          var fppA = F.snap.fp;
          fppA.rows.forEach(function (rowA, idxA) {
            var pA = floorPolyForRow(rowA, fppA, F.snap).poly;
            var bbA = polyBBox(pA); var scA = Math.min((w - 60) / Math.max(1, bbA.w), (h - 60) / Math.max(1, bbA.h)) * 0.9;
            var oxA = w / 2 - bbA.cx * scA, oyA = h / 2 + bbA.cy * scA;
            ctx.beginPath(); pA.forEach(function (pt, i) { var q = [oxA + pt[0] * scA, oyA - pt[1] * scA]; if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
            ctx.fillStyle = fcolor(rowA.use); ctx.globalAlpha = 0.22 + 0.55 * (idxA / Math.max(1, fppA.rows.length - 1)); ctx.fill(); ctx.globalAlpha = 1;
            ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1.2; ctx.stroke();
          });
          /* [2026.12.31.6] .52 4번 — 2D 폴백 전체 보기: 주차 대수·방식 + P 라벨 */
          var rpA = (F.snap.r && F.snap.r.parking) || null;
          var pkA = (fppA.parking && fppA.parking.parking) ? fppA.parking.parking : (rpA && rpA.parking ? rpA.parking : null);
          if (pkA && Number(pkA.count) > 0) {
            ctx.fillStyle = "#2563eb"; ctx.font = "800 12px Pretendard, sans-serif"; ctx.textAlign = "center";
            ctx.fillText("P 주차 " + pkA.count + "대 · " + ((rpA && rpA.modeLabel) || fppA.parkingModeLabel || ""), w / 2, 46);
          }
          ctx.fillStyle = "#0f172a"; ctx.font = "800 13px Pretendard, sans-serif"; ctx.textAlign = "center";
          ctx.fillText("전체 건물 · " + fppA.rows.length + "개 층", w / 2, 26);
          F._parts2d = { polygon: 4, all: true };
          return;
        }
        var fg = floorGeometry(); if (!fg) return;
        /* ══ [2027.01.01.11] .77 — 2D 폴백도 항공 3D 와 같은 단일 배치(ParkingSiteLayout)·대지 경계선을 그린다 ══ */
        var SL2 = null;
        try {
          if (!F.snap.remodel && (fg.use === "필로티" || (fg.row && Number(fg.row.index) === 0 && !fg.row.isUnderground))) {
            SL2 = parkingSiteLayout((S.viewer && typeof S.viewer.currentSlabs === "function") ? S.viewer.currentSlabs() : null, S.viewer);
          }
        } catch (eSL2) { SL2 = null; }
        F._siteLayout = SL2;
        if (SL2) setFloorParkChip(floorParkChipText(SL2, (function () { var pk2 = (fg.fp && fg.fp.parking && fg.fp.parking.parking) ? fg.fp.parking.parking : ((F.snap && F.snap.r && F.snap.r.parking && F.snap.r.parking.parking) || null); return pk2 ? (Number(pk2.count) || 0) : 0; })()));
        else setFloorParkChip("");
        var bb = polyBBox(SL2 ? SL2.parcel : fg.poly); var scale = Math.min((w - 60) / Math.max(1, bb.w), (h - 60) / Math.max(1, bb.h)) * 0.9;
        var ox = w / 2 - bb.cx * scale, oy = h / 2 + bb.cy * scale;
        function P(pt) { return [ox + pt[0] * scale, oy - pt[1] * scale]; }
        if (SL2 && SL2.parcel && SL2.parcel.length >= 3) {
          ctx.beginPath(); SL2.parcel.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
          ctx.fillStyle = "#e7e6d8"; ctx.fill();
          ctx.strokeStyle = "#1e3a5f"; ctx.lineWidth = 2; ctx.stroke();
          ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
        }
        var col = fcolor(fg.use);
        ctx.beginPath(); fg.poly.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
        ctx.fillStyle = col; ctx.globalAlpha = 0.8; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2; ctx.stroke();
        var inner = scalePoly(fg.poly, polyCentroid(fg.poly), 0.84);
        /* [2026.12.31.11] .57 — 2D 폴백 컷어웨이 부분 필로티 1층: 앞 상가 + 뒤 필로티 주차칸 */
        var partial2dF = null;
        if (fg.row && Number(fg.row.index) === 0 && !fg.row.isUnderground && fg.use === "상가") {
          var cnt2dF = (fg.fp && fg.fp.parking && fg.fp.parking.parking) ? (Number(fg.fp.parking.parking.count) || 0) : 0;
          try { partial2dF = DeckCalc.partialPilotisForPoly(S.D, fg.poly, cnt2dF); } catch (eP2F) { partial2dF = null; }
          if (partial2dF && !partial2dF.applies) partial2dF = null;
        }
        if (partial2dF) {
          ctx.beginPath(); partial2dF.rearPilotisPoly.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
          ctx.fillStyle = "#cbd5e1"; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = "#475569"; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.beginPath(); partial2dF.frontShopPoly.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
          ctx.fillStyle = fcolor("상가"); ctx.globalAlpha = 0.86; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = "#1e3a8a"; ctx.lineWidth = 2; ctx.stroke();
          (partial2dF.stalls || []).forEach(function (st) {
            var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
            ctx.beginPath(); cs.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.stroke();
          });
          (partial2dF.columnPoints || []).forEach(function (cp) { var q = P(cp); ctx.fillStyle = "#475569"; ctx.fillRect(q[0] - 3, q[1] - 3, 6, 6); });
          var rp2c = polyCentroid(partial2dF.rearPilotisPoly); var pc2b = P(rp2c);
          ctx.fillStyle = "#2563eb"; ctx.beginPath(); ctx.arc(pc2b[0], pc2b[1], 13, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#ffffff"; ctx.font = "900 15px Pretendard, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("P", pc2b[0], pc2b[1] + 1); ctx.textBaseline = "alphabetic";
          showFloorParkInfo(partial2dF.stallCount, cnt2dF, false);
          var sc2d = polyCentroid(partial2dF.frontShopPoly), sp2b = P(sc2d);
          ctx.fillStyle = "#0f172a"; ctx.font = "800 13px Pretendard, sans-serif"; ctx.textAlign = "center";
          ctx.fillText("1층 앞 상가 " + areaOne(partial2dF.frontShopAreaM2), sp2b[0], sp2b[1]);
          F._parts2d = { polygon: fg.poly.length, partialPilotis: 1, stalls: partial2dF.stallCount, shopMass: 1 };
          return;
        }
        ctx.beginPath(); inner.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
        ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.stroke();
        var cen = polyCentroid(fg.poly);
        /* [2026.12.30.4] .39 — 2D 폴백도 건물 긴 변 각도로 정렬(밝은 코어·용도별 칸막이·주차칸) */
        var ang2 = polyLongestEdgeAngle(fg.poly);
        var lp2 = polyLocalProject(fg.poly, cen, ang2);
        var cw2d = Math.max(2.2, Math.min(4.8, lp2.w * 0.26)), cd2d = Math.max(2.2, Math.min(4.2, lp2.h * 0.30));
        var core2 = { u: lp2.uMax - cw2d / 2 - 0.55, v: lp2.vMax - cd2d / 2 - 0.55, w: cw2d, d: cd2d };
        var corePoly2 = localRectPoly(cen, ang2, core2.u, core2.v, cw2d, cd2d);
        ctx.beginPath(); corePoly2.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
        ctx.fillStyle = "#dbeafe"; ctx.fill(); ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 1.5; ctx.stroke();
        var innerElev = localRectPoly(cen, ang2, core2.u - cw2d * 0.16, core2.v, Math.max(1.1, cw2d * 0.4), Math.max(1.1, cd2d * 0.56));
        ctx.beginPath(); innerElev.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath(); ctx.fillStyle = "#93c5fd"; ctx.fill(); ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 1; ctx.stroke();
        var plan2 = floorCutawayPlan(fg.poly, cen, ang2, fg.use, core2, (function () {
          /* [2027.01.01.12] .78 3번 — 2D 폴백도 실제 층당 세대 수로 호실 칸·호실 번호 라벨 */
          var hh2d = (!F.snap.remodel && F.snap.r && F.snap.r.households && F.snap.r.households.active && Number(F.snap.r.households.perFloor) > 0 && fg.row && !fg.row.isUnderground && floorUseCat(fg.use) === "주택") ? Number(F.snap.r.households.perFloor) : 0;
          return { units: hh2d, floorNo: hh2d ? floorNoFromLabel(fg.row.label) : 0 };
        })());
        plan2.cols.forEach(function (cb) {
          var wp = localToWorld(cen, ang2, cb.u, cb.v); var q = P(wp);
          ctx.fillStyle = "#64748b"; ctx.fillRect(q[0] - 2.5, q[1] - 2.5, 5, 5);
        });
        plan2.boxes.forEach(function (bx) {
          var bp2 = localRectPoly(cen, ang2, bx.u, bx.v, bx.w, bx.d);
          ctx.beginPath(); bp2.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
          ctx.fillStyle = "#bfdbfe"; ctx.fill(); ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 1; ctx.stroke();
        });
        plan2.walls.forEach(function (wl) {
          var a3 = P(localToWorld(cen, ang2, wl.u0, wl.v0)), b3 = P(localToWorld(cen, ang2, wl.u1, wl.v1));
          ctx.beginPath(); ctx.moveTo(a3[0], a3[1]); ctx.lineTo(b3[0], b3[1]); ctx.strokeStyle = "#475569"; ctx.lineWidth = 2; ctx.stroke();
        });
        /* [2027.01.01.12] .78 3번 — 2D 폴백 호실 번호 라벨 */
        (plan2.roomLabels || []).forEach(function (rl) {
          var wpR2 = localToWorld(cen, ang2, rl.u, rl.v); var qR2 = P(wpR2);
          ctx.font = "800 12px Pretendard, sans-serif"; var twR = ctx.measureText(rl.text).width;
          ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fillRect(qR2[0] - twR / 2 - 4, qR2[1] - 9, twR + 8, 17);
          ctx.strokeStyle = "#2563eb"; ctx.lineWidth = 1; ctx.strokeRect(qR2[0] - twR / 2 - 4, qR2[1] - 9, twR + 8, 17);
          ctx.fillStyle = "#1d4ed8"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(rl.text, qR2[0], qR2[1] + 1); ctx.textBaseline = "alphabetic";
        });
        if (SL2 && (fg.use === "필로티" || fg.use === "주차장")) {
          /* .77 — 단일 배치 그대로: 코어 · 기둥 전부 · 필로티/옥외 주차칸 (파란 P 원 라벨은 상단 칩으로 이동) */
          (SL2.columns || []).forEach(function (c) { var qc = P([c.x, c.y]); ctx.fillStyle = "#475569"; ctx.fillRect(qc[0] - 4, qc[1] - 4, 8, 8); });
          if (SL2.core) { var corePts2 = SL2.core.poly || rectCorners(SL2.core.cx, SL2.core.cy, SL2.core.ang, SL2.core.w, SL2.core.d);
            ctx.beginPath(); corePts2.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
            ctx.fillStyle = "#dbeafe"; ctx.fill(); ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 1.5; ctx.stroke(); }
          (SL2.pilotis.stalls || []).forEach(function (st) {
            var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
            ctx.beginPath(); cs.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.stroke();
          });
          (SL2.outdoor.stalls || []).forEach(function (st) {
            var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
            ctx.beginPath(); cs.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
            ctx.strokeStyle = "#2563eb"; ctx.lineWidth = 1.6; ctx.stroke();
          });
          var cnt2s = (fg.fp && fg.fp.parking && fg.fp.parking.parking) ? (Number(fg.fp.parking.parking.count) || 0) : 0;
          showFloorParkInfo(SL2.pilotis.stalls.length + SL2.outdoor.stalls.length, cnt2s, false);
          F._parts2d = { polygon: fg.poly.length, core: true, siteLayout: 1, lotBoundary: 1, stalls: SL2.pilotis.stalls.length + SL2.outdoor.stalls.length, cols: SL2.columns.length };
        } else if (fg.use === "필로티" || fg.use === "주차장") {
          var cnt2 = (fg.fp && fg.fp.parking && fg.fp.parking.parking) ? (fg.fp.parking.parking.count || 0) : 0;
          var st1 = stallsInside(scalePoly(fg.poly, cen, 0.94), corePoly2, ang2, Math.max(1, cnt2));
          var st2 = stallsInside(scalePoly(fg.poly, cen, 0.94), corePoly2, ang2 + Math.PI / 2, Math.max(1, cnt2));
          var stalls2 = st1.length >= st2.length ? st1 : st2;
          stalls2.forEach(function (st) {
            var cs = rectCorners(st.cx, st.cy, st.ang, st.w, st.d);
            ctx.beginPath(); cs.forEach(function (pt, i) { var q = P(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.closePath();
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.stroke();
          });
          /* [2026.12.31.6] .52 4번 — 2D 폴백에도 P 라벨 */
          var pc2 = P([cen[0], cen[1] - bb.h * 0.05]);
          ctx.fillStyle = "#2563eb"; ctx.beginPath(); ctx.arc(pc2[0], pc2[1], 13, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#ffffff"; ctx.font = "900 15px Pretendard, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("P", pc2[0], pc2[1] + 1); ctx.textBaseline = "alphabetic";
          showFloorParkInfo(stalls2.length, cnt2, false);
        } else showFloorParkInfo(0, 0, true);
        ctx.fillStyle = "#0f172a"; ctx.font = "800 13px Pretendard, sans-serif"; ctx.textAlign = "center";
        var cp = P([cen[0], cen[1] - bb.h * 0.28]);
        ctx.fillText(fg.row.label + " · " + fg.use + " · " + areaLabel("바닥", fg.row.areaM2), cp[0], cp[1]);
        F._parts2d = { polygon: fg.poly.length, core: true, rooms: plan2.units || 0, roomLabels: (plan2.roomLabels || []).map(function (x) { return x.text; }) };
      };
      F.capture = function () { F.resize(); F.draw(); try { return F.canvas.toDataURL("image/png"); } catch (e) { return null; } };
      F.resize();
      if (global.ResizeObserver) { F.ro = new ResizeObserver(function () { F.resize(); }); F.ro.observe(F.stage); }
      var loop2 = function () { if (F.destroyed) return; if (F.dirty) { F.dirty = false; try { F.draw(); } catch (e) {} } F.raf = global.requestAnimationFrame(loop2); };
      loop2();
      F.destroy = function () { F.destroyed = true; try { global.cancelAnimationFrame(F.raf); } catch (e) {} try { if (F.ro) F.ro.disconnect(); } catch (e) {} };
    }
    /* ── 컨트롤: 360° 회전 · 기울기 · 줌(휠/핀치) · 팬 · 평면/입체 전환 ── */
    function bindFloorControls() {
      var stage = F.stage;
      if (!stage) return;
      var drag = null, pinch = null;
      stage.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      stage.addEventListener("pointerdown", function (e) {
        if (e.target && e.target.closest && e.target.closest("button")) return;
        try { stage.setPointerCapture(e.pointerId); } catch (er) {}
        drag = { x: e.clientX, y: e.clientY, az: F.az, el: F.el, panX: F.panX, panZ: F.panZ, pan: e.button === 2 || e.shiftKey };
      });
      stage.addEventListener("pointermove", function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (drag.pan) {
          var k = F.dist * 0.0016;
          var ca = Math.cos(F.az * Math.PI / 180), sa = Math.sin(F.az * Math.PI / 180);
          F.panX = drag.panX - (dx * ca + dy * sa) * k;
          F.panZ = drag.panZ + (dx * sa - dy * ca) * k;
        } else {
          F.az = drag.az - dx * 0.45;
          F.el = Math.max(4, Math.min(88, drag.el + dy * 0.3));
        }
        F.dirty = true;
      });
      var endDrag = function (e) { drag = null; try { if (e && e.pointerId != null) stage.releasePointerCapture(e.pointerId); } catch (er) {} };
      stage.addEventListener("pointerup", endDrag);
      stage.addEventListener("pointercancel", endDrag);
      stage.addEventListener("wheel", function (e) {
        e.preventDefault();
        F.dist = Math.max(12, Math.min(140, F.dist * (e.deltaY > 0 ? 1.09 : 0.92)));
        F.dirty = true;
      }, { passive: false });
      stage.addEventListener("touchstart", function (e) {
        if (e.touches && e.touches.length === 2) {
          var dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
          pinch = { d: Math.hypot(dx, dy), dist: F.dist }; drag = null;
        }
      }, { passive: true });
      stage.addEventListener("touchmove", function (e) {
        if (pinch && e.touches && e.touches.length === 2) {
          e.preventDefault();
          var dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
          var d = Math.hypot(dx, dy);
          if (d > 4) { F.dist = Math.max(12, Math.min(140, pinch.dist * (pinch.d / d))); F.dirty = true; }
        }
      }, { passive: false });
      stage.addEventListener("touchend", function () { pinch = null; }, { passive: true });
    }
    F.setMode = function (m) {
      F.mode = m === "plan" ? "plan" : "3d";
      if (F.mode === "plan") { F.el = 88; F.az = 0; F.panX = 0; F.panZ = 0; }
      else { F.el = 34; F.az = 32; }
      var chip = document.getElementById("deckFloorChipMode");
      if (chip) chip.textContent = (F.floorK == null) ? "전체 3D 입체" : (F.mode === "plan" ? "평면(위에서 보기)" : "3D 컷어웨이");
      var sec = document.getElementById("deckFloorSec");
      if (sec) sec.querySelectorAll("[data-deck-floorview]").forEach(function (b) { b.classList.toggle("on", b.dataset.deckFloorview === F.mode); });
      F.dirty = true;
    };
    /* [2026.12.29.6] 7번 — k=null 이면 전체 건물 보기: 상단 3D 매스 하이라이트 해제 + 하단 전체 층 3D 입체 */
    /* [2027.01.01.21] .87 6번 — 칩 문구: 동별 스냅이면 `동별 · 그 동 · N개 층` */
    function floorAllChipTxt(sn) {
      if (!sn || !sn.fp) return "";
      if (sn.dongOnly && sn.fp.dongOnly) return "동별 · " + ((sn.fp.dong && sn.fp.dong.name) || "") + " · " + sn.fp.rows.length + "개 층";
      return "전체 건물 · " + sn.fp.rows.length + "개 층";
    }
    F.setFloorK = function (k) {
      var isAll = (k == null);
      if (!isAll && (!F.snap || !F.snap.fp.rows[k])) return;
      F.floorK = isAll ? null : Number(k); S.floorSel = F.floorK; S.floorAll = isAll;
      var chip = document.getElementById("deckFloorChip");
      var chipMode = document.getElementById("deckFloorChipMode");
      if (isAll) {
        var fpA = F.snap.fp;
        if (chip) chip.textContent = floorAllChipTxt(F.snap);
        if (chipMode) chipMode.textContent = "전체 3D 입체";
      } else {
        var row = F.snap.fp.rows[F.floorK];
        if (chip) chip.textContent = row.label + " · " + row.use;
        if (chipMode) chipMode.textContent = F.mode === "plan" ? "평면(위에서 보기)" : "3D 컷어웨이";
      }
      var tw = document.getElementById("deckFloorTableWrap");
      if (tw) { var keepTopK = tw.scrollTop; tw.innerHTML = floorTableHtml(F.snap, F.floorK); if (keepTopK > 0) tw.scrollTop = keepTopK; }
      syncFloorCtl(F.snap);
      if (F.setFloor) F.setFloor(F.floorK);
      if (S.viewer && typeof S.viewer.setFloorSel === "function") S.viewer.setFloorSel(F.floorK);
      try { syncAccSummaries(); } catch (eAS1) {}
      F.dirty = true;
    };
    F.update = function (snap2) {
      /* [2027.01.01.21] .87 6번 — 원본(전체) 스냅을 보관하고, 동 선택이면 그 동 스냅을 3D·표에 적용 */
      F.baseSnap = snap2;
      var eff2 = floorEffSnap(snap2);
      var changed = !F.snap || F.snap.fp.rows.length !== eff2.fp.rows.length || F.snap.fp.uses.join(",") !== eff2.fp.uses.join(",");
      F.snap = eff2;
      if (F.floorK != null && !eff2.fp.rows[F.floorK]) F.floorK = Math.max(0, Math.min(F.floorK, eff2.fp.rows.length - 1));
      S.floorSel = F.floorK;
      S.floorAll = (F.floorK == null);
      var tw = document.getElementById("deckFloorTableWrap");
      if (tw) { var keepTopU = tw.scrollTop; tw.innerHTML = floorTableHtml(snap2, F.floorK); if (keepTopU > 0) tw.scrollTop = keepTopU; }
      /* [2026.12.31.8] .54 1번 — 한 줄 통합 스트립(층수 · 주차 · 지하1층)을 통째로 다시 그린다 */
      var ctlRow = document.querySelector("#deckFloorSec .deck-ctl-row");
      if (ctlRow) ctlRow.innerHTML = floorCtlHtml(snap2);
      syncFloorCtl(snap2);
      try {
        var Ds = snap2.D || S.D || {};
        if (snap2.remodel) { var zc = remodelZoneCase(Ds, snap2.r); syncZoneSummary(zc.bcrPct, zc.farPct, zc.gfaM2, zc.floors); }
        else { syncZoneSummary(Number(snap2.r.bcrPct) || 0, Number(snap2.r.farPct) || 0, Number(snap2.r.gfaM2) || 0, snap2.r.floors); }
      } catch (eZs) {}
      var chip = document.getElementById("deckFloorChip");
      var chipMode = document.getElementById("deckFloorChipMode");
      if (F.floorK == null) {
        if (chip) chip.textContent = floorAllChipTxt(eff2);
        if (chipMode) chipMode.textContent = "전체 3D 입체";
      } else {
        var row = eff2.fp.rows[F.floorK];
        if (chip && row) chip.textContent = row.label + " · " + row.use;
        if (chipMode && row) chipMode.textContent = F.mode === "plan" ? "평면(위에서 보기)" : "3D 컷어웨이";
      }
      if (F.rebuild) F.rebuild();
      F.dirty = true;
    };
    F.resize = F.resize || function () {};
    ensureThreeLoaded().then(function (THREE) {
      if (F.destroyed) return;
      if (THREE) startFloorThree(THREE); else startFloor2D();
      bindFloorControls();
      F.dirty = true;
    });
    F._floorGeometry = floorGeometry;
  }
  /* ── [2026.12.29.5] 10번 — 두 영역(3D 신축 매스 · 층별 표+3D 평면도) 각각 ⤢ 전체 보기 ── */
  function closeDeckFullscreen() {
    ["deck3dBox", "deckFloorSec"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.classList.remove("deck-fs");
      var c = el.querySelector(".deck-fs-close"); if (c) c.style.display = "none";
      var o = el.querySelector("[data-deck-fs]"); if (o) o.style.display = "";
    });
    try { document.documentElement.classList.remove("deck-fs-active"); } catch (e) {}
    S.fs = null;
    try { if (S.viewer && S.viewer.resize) S.viewer.resize(); } catch (e) {}
    try { if (S.floorViewer && S.floorViewer.resize) S.floorViewer.resize(); } catch (e) {}
  }
  function setDeckFullscreen(kind) {
    if (S.fs === kind) { closeDeckFullscreen(); return; }
    closeDeckFullscreen();
    var box = kind === "floor" ? document.getElementById("deckFloorSec") : document.getElementById("deck3dBox");
    if (!box) return;
    box.classList.add("deck-fs");
    try { document.documentElement.classList.add("deck-fs-active"); } catch (e) {}
    var c = box.querySelector(".deck-fs-close"); if (c) c.style.display = "";
    var o = box.querySelector("[data-deck-fs]"); if (o) o.style.display = "none";
    S.fs = kind;
    try { if (global.history && global.history.pushState) global.history.pushState({ deckFs: kind }, ""); } catch (e) {}
    setTimeout(function () {
      try { if (kind === "floor" && S.floorViewer && S.floorViewer.resize) S.floorViewer.resize(); } catch (e) {}
      try { if (kind === "3d" && S.viewer && S.viewer.resize) S.viewer.resize(); } catch (e) {}
      try { if (S.floorViewer) S.floorViewer.dirty = true; } catch (e) {}
      try { if (S.viewer) S.viewer.dirty = true; } catch (e) {}
    }, 30);
  }

  /* ══════════════════════════ 3단계 — 제안서급 PPT 리포트 ══════════════════════════ */
  function pad2(n) { return String(n).padStart(2, "0"); }
  function todayDot() { var d = new Date(); return d.getFullYear() + "." + pad2(d.getMonth() + 1) + "." + pad2(d.getDate()); }
  function svgEsc(s) { return esc(s); }
  function shorten(s, n) { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; }

  /* ── SVG 차트 ── */
  function chartStackBox(title, lLabel, lVal, rLabel, rVal, lColor, rColor) {
    var l = Math.max(0, Number(lVal) || 0), r = Math.max(0, Number(rVal) || 0);
    var tot = l + r;
    if (tot <= 0) return '';
    var lPct = Math.round(l / tot * 1000) / 10, rPct = Math.round(1000 - lPct * 10) / 10;
    var lw = 720 * l / tot;
    return '<div class="deck-b-chart"><div class="ct">' + esc(title) + '<small>단위: 만원</small></div>' +
      '<svg viewBox="0 0 760 72" role="img" aria-label="' + esc(title) + '">' +
      '<rect x="10" y="8" width="740" height="24" rx="6" fill="#e2e8f0"/>' +
      (lw > 0 ? '<rect x="10" y="8" width="' + lw.toFixed(1) + '" height="24" rx="6" fill="' + lColor + '"/>' : '') +
      (lw < 740 && r > 0 ? '<rect x="' + (10 + lw).toFixed(1) + '" y="8" width="' + (740 - lw).toFixed(1) + '" height="24" rx="6" fill="' + rColor + '"/>' : '') +
      '<text x="14" y="57" font-size="12" font-weight="800" fill="#1e3a5f">' + esc(lLabel) + ' ' + esc(fmtMan(l)) + '원 (' + lPct + '%)</text>' +
      '<text x="750" y="57" text-anchor="end" font-size="12" font-weight="800" fill="#64748b">' + esc(rLabel) + ' ' + esc(fmtMan(r)) + '원 (' + rPct + '%)</text>' +
      '</svg></div>';
  }
  function chartTrend(trend, labels, title) {
    var arr = (trend || []).map(function (v) { return Number(v) || 0; });
    if (!arr.length) return '';
    var W = 760, H = 150, padL = 46, padR = 16, top = 12, base = 104;
    var maxV = Math.max.apply(null, arr), minV = Math.min.apply(null, arr) * 0.82;
    if (maxV <= minV) maxV = minV + 1;
    var n = arr.length, plotW = W - padL - padR;
    var step = n > 1 ? plotW / (n - 1) : plotW;
    var pts = arr.map(function (v, i) {
      var x = n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
      var y = base - ((v - minV) / (maxV - minV)) * (base - top);
      return { x: x, y: y, v: v, lbl: (labels && labels[i]) ? String(labels[i]) : String(2026 - (n - 1 - i)) };
    });
    var line = pts.map(function (p, i) { return (i === 0 ? "M" : "L") + p.x.toFixed(1) + "," + p.y.toFixed(1); }).join(" ");
    var bars = pts.map(function (p, i) {
      var bw = Math.min(34, Math.max(10, step * 0.38));
      var h = base - p.y;
      return '<rect x="' + (p.x - bw / 2).toFixed(1) + '" y="' + p.y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" rx="2" fill="' + (i === n - 1 ? "#c9a227" : "#94a3b8") + '" opacity="0.55"/>';
    }).join("");
    var dots = pts.map(function (p) { return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.6" fill="#fff" stroke="#1e3a5f" stroke-width="2"/>'; }).join("");
    var xl = pts.map(function (p) { return '<text x="' + p.x.toFixed(1) + '" y="128" text-anchor="middle" font-size="10" fill="#64748b">' + esc(shorten(String(p.lbl).replace(/\s+/g, ""), 10)) + '</text>'; }).join("");
    var vl = pts.map(function (p) { return '<text x="' + p.x.toFixed(1) + '" y="' + (Math.max(10, p.y - 7)).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1e3a5f">' + esc(shorten(fmtValueTick(p.v), 8)) + '</text>'; }).join("");
    return '<div class="deck-b-chart"><div class="ct">' + esc(title || "개별공시지가 추이") + '<small>단위: 만원/㎡</small></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title || "개별공시지가 추이") + '">' +
      '<line x1="' + padL + '" y1="' + base + '" x2="' + (W - padR) + '" y2="' + base + '" stroke="#cbd5e1"/>' +
      bars + '<path d="' + line + '" fill="none" stroke="#1e3a5f" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' + dots + vl + xl + '</svg></div>';
  }
  function fmtValueTick(v) {
    var n = Number(v) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1) + "억";
    return comma(Math.round(n));
  }
  function fmtCompactMan(v) {
    var n = Number(v) || 0, a = Math.abs(n);
    if (a >= 10000) { var e = n / 10000; return (Math.abs(e) >= 100 ? Math.round(e) : Math.round(e * 10) / 10) + "억"; }
    return comma(Math.round(n)) + "만";
  }
  /* 워터폴 — 시작값 → 증감 항목들 → 최종값 */
  function chartWaterfall(opts) {
    var start = opts.start || { label: "시작", value: 0 };
    var deltas = (opts.deltas || []).filter(function (d) { return Math.abs(Number(d.value) || 0) > 0.04; });
    var end = opts.end || { label: "결과", value: 0 };
    var items = [{ label: start.label, value: Number(start.value) || 0, kind: "start" }];
    deltas.forEach(function (d) { items.push({ label: d.label, value: Number(d.value) || 0, kind: (Number(d.value) >= 0 ? "up" : "down") }); });
    items.push({ label: end.label, value: Number(end.value) || 0, kind: "end" });
    var maxV = 0, minV = 0;
    items.forEach(function (it) {
      maxV = Math.max(maxV, it.kind === "start" || it.kind === "end" ? it.value : 0);
      minV = Math.min(minV, it.kind === "start" || it.kind === "end" ? it.value : it.value);
    });
    var run = 0;
    var levels = [];
    items.forEach(function (it, i) {
      if (it.kind === "start") { run = it.value; levels.push({ top: run, bottom: 0 }); }
      else if (it.kind === "end") { levels.push({ top: it.value, bottom: 0 }); }
      else { var next = run + it.value; levels.push({ top: Math.max(run, next), bottom: Math.min(run, next) }); run = next; }
    });
    levels.forEach(function (lv) { maxV = Math.max(maxV, lv.top); minV = Math.min(minV, lv.bottom); });
    if (maxV <= minV) maxV = minV + 1;
    var W = 760, H = 210, padL = 16, padR = 16, top = 26, base = 162;
    var n = items.length, slot = (W - padL - padR) / n, bw = Math.min(78, slot * 0.62);
    var scaleY = function (v) { return base - ((v - minV) / (maxV - minV)) * (base - top); };
    var bars = items.map(function (it, i) {
      var x = padL + i * slot + (slot - bw) / 2;
      var lv = levels[i];
      var y1 = scaleY(lv.top), y2 = scaleY(lv.bottom);
      var h = Math.max(2, Math.abs(y2 - y1));
      var col = it.kind === "start" ? "#1e3a5f" : (it.kind === "end" ? "#c9a227" : (it.kind === "up" ? "#2563eb" : "#dc2626"));
      var label = it.kind === "up" ? "+" + shorten(fmtCompactMan(it.value), 9) : (it.kind === "down" ? "−" + shorten(fmtCompactMan(Math.abs(it.value)), 9) : shorten(fmtCompactMan(it.value), 9));
      return '<rect x="' + x.toFixed(1) + '" y="' + Math.min(y1, y2).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="' + col + '"/>' +
        '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (Math.min(y1, y2) - 5).toFixed(1) + '" text-anchor="middle" font-size="11.5" font-weight="800" fill="#132a44">' + esc(label) + '</text>' +
        '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#475569">' + esc(shorten(it.label, 12)) + '</text>';
    }).join("");
    return '<div class="deck-b-chart"><div class="ct">' + esc(opts.title || "비용·수익 구조") + '<small>단위: 만원</small></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.title || "비용·수익 구조") + '">' +
      '<line x1="10" y1="' + base + '" x2="' + (W - 10) + '" y2="' + base + '" stroke="#cbd5e1"/>' + bars + '</svg></div>';
  }
  function chartBarsSimple(opts) {
    var labels = opts.labels || [], values = (opts.values || []).map(function (v) { return Number(v) || 0; });
    var colors = opts.colors || ["#64748b", "#2563eb", "#c9a227"];
    var n = values.length; if (!n) return "";
    var maxAbs = Math.max.apply(null, values.map(function (v) { return Math.abs(v); })) || 1;
    var W = 760, rowH = 34, H = 20 + n * rowH + 10, labelW = 150, barMax = W - labelW - 120;
    var rows = values.map(function (v, i) {
      var y = 14 + i * rowH;
      var w = Math.max(2, Math.abs(v) / maxAbs * barMax);
      return '<text x="0" y="' + (y + 16) + '" font-size="11.5" font-weight="800" fill="#334155">' + esc(shorten(labels[i] || "", 14)) + '</text>' +
        '<rect x="' + labelW + '" y="' + y + '" width="' + w.toFixed(1) + '" height="22" rx="4" fill="' + (colors[i % colors.length]) + '"/>' +
        '<text x="' + (labelW + w + 6).toFixed(1) + '" y="' + (y + 16) + '" font-size="11" font-weight="900" fill="#132a44">' + esc(fmtMan(v)) + '원</text>';
    }).join("");
    return '<div class="deck-b-chart"><div class="ct">' + esc(opts.title || "비교") + (opts.note ? '<small>' + esc(opts.note) + '</small>' : '') + '</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.title || "비교") + '">' + rows + '</svg></div>';
  }
  function chartBulletBars(items, title, unitNote) {
    var maxV = Math.max.apply(null, items.map(function (x) { return Number(x.value) || 0; }).concat([1]));
    var W = 760, H = 20 + items.length * 32 + 8, labelW = 170;
    var rows = items.map(function (it, i) {
      var y = 12 + i * 32;
      var w = Math.max(2, (Number(it.value) || 0) / maxV * (W - labelW - 110));
      return '<text x="0" y="' + (y + 15) + '" font-size="11" font-weight="700" fill="#475569">' + esc(it.label) + '</text>' +
        '<rect x="' + labelW + '" y="' + y + '" width="' + w.toFixed(1) + '" height="19" rx="4" fill="' + (it.color || "#2563eb") + '"/>' +
        '<text x="' + (labelW + w + 6).toFixed(1) + '" y="' + (y + 15) + '" font-size="10.5" font-weight="800" fill="#132a44">' + esc(it.text != null ? it.text : fmtMan(it.value) + "원") + '</text>';
    }).join("");
    return '<div class="deck-b-chart"><div class="ct">' + esc(title) + (unitNote ? '<small>' + esc(unitNote) + '</small>' : '') + '</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title) + '">' + rows + '</svg></div>';
  }

  /* ── 슬라이드 블록 도움 ── */
  function blkHtml(html, cls) { return { type: "html", html: '<div class="deck-blk' + (cls ? " " + cls : "") + '">' + html + '</div>' }; }
  function blkKpis(items) {
    return blkHtml('<div class="deck-b-kpis">' + items.map(function (x) {
      return '<div class="deck-b-kpi"><div class="k">' + x.k + '</div><div class="v ' + (x.cls || "") + '">' + x.v + '</div>' + (x.s ? '<div class="s">' + x.s + '</div>' : "") + '</div>';
    }).join("") + '</div>');
  }
  function blkTitle(t, small) { return blkHtml('<div class="deck-b-h">' + esc(t) + (small ? '<small>' + esc(small) + '</small>' : '') + '</div>'); }
  function blkText(html) { return blkHtml('<div class="deck-b-text">' + html + '</div>'); }
  function blkGrid2(a, b) { return blkHtml('<div class="deck-b-grid2">' + a + b + '</div>'); }
  function blkTable(title, headHtml, rows, opts) {
    return { type: "table", title: title || "", head: headHtml, rows: rows || [], cls: (opts && opts.cls) || "", widthNote: (opts && opts.note) || "" };
  }
  function tableBlockHtml(b, rows, cont) {
    return '<div class="deck-blk">' + (b.title && !cont ? '<div class="deck-b-h">' + esc(b.title) + (b.widthNote ? '<small>' + esc(b.widthNote) + '</small>' : '') + '</div>' : '') +
      '<table class="deck-b-table ' + (b.cls || "") + '"><thead>' + b.head + '</thead><tbody>' + rows.join("") + '</tbody></table>' +
      (cont ? '<div class="deck-b-h" style="margin-top:6px;"><small>↳ 이어서 · ' + esc(b.title || "목록") + '</small></div>' : '') + '</div>';
  }

  /* ── 측정 호스트 · 자동 페이지 분할 ── */
  function measureHost() {
    var host = document.createElement("div");
    host.className = "deck-slides-measure";
    host.id = "deckMeasureHost";
    host.innerHTML = '<div class="deck-slide"><div class="deck-slide-inner">' +
      '<div class="deck-slide-head"><div class="hl"><span class="deck-slide-kicker">KICKER</span><h2>측정용 제목</h2></div><div class="hr">00<span>/ 00</span></div></div>' +
      '<div class="deck-slide-body" id="deckMeasureBody"></div>' +
      '<div class="deck-slide-foot"><span>footer</span><span>page</span></div>' +
      '</div></div>';
    document.body.appendChild(host);
    return document.getElementById("deckMeasureBody");
  }
  function paginatePages(pageDefs, bodyEl) {
    var out = [];
    function fits(list) {
      bodyEl.innerHTML = list.join("");
      return bodyEl.scrollHeight <= bodyEl.clientHeight + 1;
    }
    function measureBlockHtml(b) {
      if (b.type === "table") return tableBlockHtml(b, b.rows, false);
      return b.html;
    }
    pageDefs.forEach(function (pd) {
      var current = [];
      var pages = [];
      var flush = function () { if (current.length) { pages.push(current); current = []; } };
      (pd.blocks || []).forEach(function (b) {
        if (b.type === "table") {
          var rows = b.rows || [];
          if (!rows.length) return;
          var idx = 0;
          var firstPart = true;
          while (idx < rows.length) {
            /* 가능한 만큼 행을 넣어 본다 */
            var remaining = rows.slice(idx);
            var whole = tableBlockHtml(b, remaining, !firstPart);
            if (fits(current.concat([whole]))) {
              current.push(whole); idx = rows.length; break;
            }
            /* 이진 탐색으로 큰 행 수 찾기 */
            var lo = 1, hi = remaining.length - 1, best = 0;
            while (lo <= hi) {
              var mid = Math.floor((lo + hi) / 2);
              var cand = tableBlockHtml(b, remaining.slice(0, mid), !firstPart);
              if (fits(current.concat([cand]))) { best = mid; lo = mid + 1; } else hi = mid - 1;
            }
            if (best === 0) {
              if (current.length) { flush(); firstPart = firstPart; continue; }
              best = 1; /* 빈 페이지에도 1행이 안 들어가는 극단 방지 */
            }
            current.push(tableBlockHtml(b, remaining.slice(0, best), !firstPart));
            idx += best;
            firstPart = false;
            if (idx < rows.length) flush();
          }
        } else {
          if (b.keepWithNext && current.length) {
            if (!fits(current.concat([b.html]))) { flush(); }
          }
          if (fits(current.concat([b.html]))) current.push(b.html);
          else {
            if (current.length) { flush(); if (fits([b.html])) current.push(b.html); else current.push(b.html); }
            else current.push(b.html);
          }
        }
      });
      flush();
      if (!pages.length) pages.push([]);
      pages.forEach(function (blocks) { out.push({ kicker: pd.kicker, title: pd.title, sub: pd.sub || "", blocks: blocks }); });
    });
    return out;
  }

  /* ── 목적별 계산 결과 + 슬라이드 재료 ── */
  function resultFor(purpose, inputs) {
    var D = S.D;
    if (purpose === "rebuild") return DeckCalc.calcRebuild(inputs, D, S.cases || DeckCalc.recommendCases(D, { target: S.target }));
    if (purpose === "remodel") return DeckCalc.calcRemodel(inputs, D);
    if (purpose === "buyhold") return DeckCalc.calcBuyhold(inputs, D);
    if (purpose === "flip") return DeckCalc.calcFlip(inputs, D);
    if (purpose === "live") return DeckCalc.calcLive(inputs, D);
    if (purpose === "startup") return DeckCalc.calcStartup(inputs, D);
    if (purpose === "sell") return DeckCalc.calcSell(inputs, D);
    return null;
  }
  function purposeKpis(purpose, r) {
    if (purpose === "rebuild") {
      var _psSale = rebuildSaleLabelMode(r);
      var _psLbl = salePriceLabel(_psSale);
      /* [2027.01.01.4] .70 — 주인: 셋째 KPI = 매각/분양 시 실제 순이익(+부제 회수 현금) · 임대 = 실제 순수익률(세전) · 매수인은 개발이익 유지 */
      var _psPL = rebuildProfitLabels(r, _psSale);
      var _psVal = _psPL.owner ? _psPL.realNetProfitMan : r.profitMan;
      return [
        { k: "총사업비", v: fmtMan(r.totalProjectCostMan) + "원", s: areaLabel("연면적", r.gfaM2) + " · " + r.floors + "층", cls: "" },
        { k: "예상 " + _psLbl, v: r.saleValueMan > 0 ? fmtMan(r.saleValueMan) + "원" : "표본 부족", s: r.name + " · " + saleBasisLabel(_psSale) + ((r.households && r.households.total) ? (" · " + r.households.total + "세대 · " + (r.households.autoFit ? "자동 맞춤 평형" : r.households.typeName)) : ""), cls: "gold" },
        { k: _psPL.profitKpi, v: _psVal != null ? fmtMan(_psVal) + "원" : "-", s: _psPL.owner ? _psPL.profitKpiSub : (r.roePct != null ? "ROE " + r.roePct + "%" : ""), cls: _psPL.profitCls },
        { k: "예상 월세", v: r.monthlyRentMan > 0 ? fmtMan(r.monthlyRentMan) + "원" : "-", s: _psPL.rentYieldPct != null ? "임대 실제 순수익률(세전) " + _psPL.rentYieldPct + "%" : "", cls: "acc" },
      ];
    }
    if (purpose === "remodel") return [
      { k: "총 투자비", v: fmtMan(r.totalInvestMan) + "원", s: r.areaPyeong + "평 수리" + (r.addFloors > 0 ? " + 수직증축 " + r.addFloors + "개층" : "") },
      { k: r.valueGainMan >= 0 ? "가치 상승" : "가치 변화", v: r.valueGainTxt, s: fmtMan(r.estMan) + " → " + fmtMan(r.valueAfterMan), cls: r.valueGainMan < 0 ? "neg" : "acc" },
      { k: "월세 변화", v: fmtMan(r.rentBeforeMan) + " → " + fmtMan(r.rentAfterMan) + "원", s: "인상률 " + fmtPct(r.rentUpliftPct, 0) + (r.addFloors > 0 ? " + 증축분 " + fmtMan(r.addedRentMan) + "원" : ""), cls: "gold" },
      { k: "순이익", v: fmtMan(r.netGainMan) + "원", s: r.simpleRoiPct != null ? "투자 대비 " + r.simpleRoiPct + "%" : "", cls: r.netGainMan >= 0 ? "acc" : "neg" },
    ];
    if (purpose === "buyhold") return [
      { k: "총 투입 현금", v: fmtMan(r.equityMan) + "원", s: "매입가 " + fmtMan(r.priceMan) },
      { k: "연 임대수익률", v: r.capRatePct != null ? r.capRatePct + "%" : "-", s: "NOI " + fmtMan(r.noiMan) + "원", cls: "acc" },
      { k: "자기자본 수익률", v: r.cashOnCashPct != null ? r.cashOnCashPct + "%" : "-", s: r.leveragePct != null ? "레버리지 " + fmtPct(r.leveragePct) : "", cls: "gold" },
      { k: "월 현금흐름", v: fmtMan(r.monthlyCashFlowMan) + "원/월", s: "월 원리금 " + fmtMan(r.monthlyPayMan), cls: r.monthlyCashFlowMan < 0 ? "neg" : "acc" },
    ];
    if (purpose === "flip") return [
      { k: "세후 순이익", v: fmtMan(r.netProfitMan) + "원", s: "보유 " + r.holdMonths + "개월", cls: r.netProfitMan >= 0 ? "acc" : "neg" },
      { k: "투입 현금 수익률", v: r.roiPct != null ? fmtPct(r.roiPct) : "-", s: r.annualRoiPct != null ? "연환산 " + fmtPct(r.annualRoiPct) : "", cls: "gold" },
      { k: "손익분기 매도가", v: r.breakevenSaleMan != null ? fmtMan(r.breakevenSaleMan) + "원" : "-", s: "양도세·중개보수 재계산" },
      { k: "총 차감 비용", v: fmtMan(r.totalCostsMan) + "원", s: "취득세·중개보수·이자·양도세" },
    ];
    if (purpose === "live") return [
      { k: "총 필요 현금", v: fmtMan(r.totalCashMan) + "원", s: "매입가 " + fmtMan(r.priceMan), cls: "acc" },
      { k: "대출 한도", v: fmtMan(r.loanLimitMan) + "원", s: "LTV·DSR " + inp("live").dsrPct + "%" },
      { k: "월 원리금", v: fmtMan(r.monthlyPayMan) + "원/월", s: "연 " + inp("live").loanRate + "% · " + inp("live").termYears + "년", cls: "gold" },
      { k: "월 총 주거비", v: fmtMan(r.monthlyHousingMan) + "원/월", s: "관리비·재산세 포함" },
    ];
    if (purpose === "startup") return [
      { k: "초기 투자금", v: fmtMan(r.initialInvestMan) + "원", s: "보증금·인테리어·시설·예비비" },
      { k: "월 고정비", v: fmtMan(r.fixedMonthlyMan) + "원/월", s: "월세·인건비·관리비" },
      { k: "월 손익분기 매출", v: fmtMan(r.breakevenMonthlyMan) + "원", s: "하루 " + r.breakevenCustomersDay + "명 · 객단가 " + r.avgTicketMan + "만원", cls: "acc" },
      { k: "목표 매출 시 월 이익", v: fmtMan(r.monthlyProfitMan) + "원", s: r.paybackMonths != null ? "회수 " + r.paybackMonths + "개월" : "", cls: r.monthlyProfitMan >= 0 ? "gold" : "neg" },
    ];
    if (purpose === "sell") return [
      { k: "실수령 현금", v: fmtMan(r.netCashMan) + "원", s: r.takeHomePct != null ? "매도가의 " + r.takeHomePct + "%" : "", cls: "acc" },
      { k: "매도가", v: fmtMan(r.salePriceMan) + "원", s: r.acqLabel, cls: "gold" },
      { k: "양도소득세", v: fmtMan(r.transferTaxMan) + "원", s: "세율 " + r.transferTaxDetail.marginalRatePct + "%" },
      { k: "중개보수", v: fmtMan(r.brokerFeeMan) + "원", s: "상한요율 기준" },
    ];
    return [];
  }
  function purposeWaterfall(purpose, r) {
    if (purpose === "rebuild") {
      /* [2027.01.01.4] .70 — 주인은 땅값(매도 정산 추정시세)까지 차감해 '매각/분양 시 실제 순이익'으로 끝난다(단일 헬퍼) */
      var _wfPL = rebuildProfitLabels(r, rebuildSaleLabelMode(r));
      var _wfDeltas = [];
      if (r.includeLand) _wfDeltas.push({ label: "토지", value: -r.landEstMan });
      _wfDeltas.push({ label: "철거비", value: -r.demolitionMan }, { label: "신축비", value: -r.constructionMan },
        { label: "설계·인허가", value: -r.designMan }, { label: "예비비", value: -r.contingencyMan },
        { label: "금융이자", value: -r.interestMan });
      if (_wfPL.owner) _wfDeltas.push({ label: "땅값(매도 정산)", value: -_wfPL.landValMan });
      return chartWaterfall({
        title: _wfPL.waterfallTitle, start: { label: salePriceLabel(_wfPL.isSale), value: r.saleValueMan },
        deltas: _wfDeltas, end: { label: _wfPL.waterfallEnd, value: _wfPL.owner ? (_wfPL.realNetProfitMan || 0) : (r.profitMan != null ? r.profitMan : 0) },
      });
    }
    if (purpose === "remodel") return chartWaterfall({
      title: "리모델링·수직증축 투자 → 가치 변화 (수리·증축비 차감 후)", start: { label: "현재 추정시세", value: r.estMan },
      deltas: [{ label: "수리비", value: -r.repairMan }, { label: "증축비", value: -r.extensionMan }, { label: "대출이자", value: -r.interestMan },
        { label: "가치 상승", value: r.valueUpliftMan }, { label: "증축 가치", value: r.addedValueMan }],
      end: { label: "투자 후 순가치", value: r.valueAfterMan - r.totalInvestMan },
    });
    if (purpose === "buyhold") return chartWaterfall({
      title: "월 현금흐름 (NOI → 원리금 차감)", start: { label: "NOI/12", value: r.noiMan / 12 },
      deltas: [{ label: "월 원리금", value: -r.monthlyPayMan }],
      end: { label: "월 순현금", value: r.monthlyCashFlowMan },
    });
    if (purpose === "flip") return chartWaterfall({
      title: "매도가 → 차감 항목 → 세후 순이익", start: { label: "매도가", value: r.sellPriceMan },
      deltas: [{ label: "매입가", value: -r.buyPriceMan }, { label: "취득세", value: -r.acqTaxMan }, { label: "중개보수", value: -(r.buyFeeMan + r.sellFeeMan) },
        { label: "대출이자", value: -r.interestMan }, { label: "보유비용", value: -r.holdingMan }, { label: "양도세", value: -r.transferTaxMan }],
      end: { label: "세후 순이익", value: r.netProfitMan },
    });
    if (purpose === "sell") return chartWaterfall({
      title: "매도가 → 양도세·중개보수·대출 상환 → 실수령", start: { label: "매도가", value: r.salePriceMan },
      deltas: [{ label: "양도세", value: -r.transferTaxMan }, { label: "중개보수", value: -r.brokerFeeMan }, { label: "대출 상환", value: -r.loanBalanceMan }, { label: "기타", value: -r.otherCostMan }],
      end: { label: "실수령 현금", value: r.netCashMan },
    });
    if (purpose === "live") return chartWaterfall({
      title: "매입가 + 취득비용 → 대출 차감 → 총 필요 현금", start: { label: "매입가", value: r.priceMan },
      deltas: [{ label: "취득세", value: r.acqTaxMan }, { label: "중개·법무·이사", value: r.brokerMan + r.legalMan + r.movingMan }, { label: "대출", value: -r.loanMan }],
      end: { label: "총 필요 현금", value: r.totalCashMan },
    });
    if (purpose === "startup") return chartBarsSimple({
      title: "월 고정비 vs 손익분기 매출 vs 목표 매출",
      labels: ["월 고정비", "월 손익분기 매출", "목표 월매출", "목표 매출 시 월 이익"],
      values: [r.fixedMonthlyMan, r.breakevenMonthlyMan, r.targetMonthlySalesMan, r.monthlyProfitMan],
      colors: ["#64748b", "#2563eb", "#c9a227", "#047857"],
    });
    return "";
  }

  function purposeDetailBlocks(purpose, r, ctx) {
    var D = ctx.D;
    var blocks = [];
    blocks.push(blkKpis(purposeKpis(purpose, r)));
    var wf = purposeWaterfall(purpose, r);
    if (purpose === "rebuild") {
      /* 3D 캡처 + 사업비 차트 */
      var cap = ctx.capture;
      var imgHtml = cap
        ? '<div class="deck-b-img"><img src="' + cap + '" alt="3D 조감도 캡처"><div class="cap">3D 조감도 시점 캡처 · ' + esc(r.name) + ' ' + r.floors + '층 · ' + (r.parking ? (r.parking.mode === "hybrid" ? ('주차 ' + esc(r.parking.modeLabel) + ' · ') : ('주차 ' + esc(r.parking.modeLabel) + ' ' + r.parking.parking.count + '대 · ')) : '') + (DeckCalc.zoneAppliesSetback(D.zone) ? "일조권 사선제한 적용" : "일조권 사선제한 미적용") + '</div></div>'
        : '<div class="deck-b-box tint"><div class="deck-b-text"><b>3D 조감도 도식</b> — ' + areaLabel("연면적", r.gfaM2) + ' · ' + r.floors + '층 · 높이 ' + r.heightM + 'm<br>' + esc(r.reason) + '</div></div>';
      blocks.push(blkGrid2(imgHtml, wf));
      if (S.cases && S.cases.length) {
        var curKey = inp("rebuild").caseKey;
        var _pdPL = rebuildProfitLabels(r, rebuildSaleLabelMode(r));
        /* [2027.01.01.8] .74 8번 — `추천안 1안 · 대안 2·3안 비교` 제거 → `1안 상가/상가주택` 한 줄 표기(카드·리포트 공통) · 층수/연면적은 실제 계산값 */
        blocks.push(blkTable("건축 가능 대안 비교 (1안·2안·3안)", '<tr><th>안</th><th>용도</th><th class="r">층수</th><th class="r">연면적</th><th class="r">총사업비</th><th class="r">매각가 / 분양가</th><th class="r">예상 월세</th><th class="r">' + (_pdPL.owner ? "매각 시 실제 순이익" : "개발이익") + '</th></tr>',
          S.cases.map(function (c) {
            var _cSaleT = (c.useKey === "dadase" || c.useKey === "officetel" || /다세대|오피스텔/.test(String(c.name || "")));
            var _rcT = null; try { _rcT = calcRebuildCaseWithAsk(c); } catch (eT70) {}
            var _plT = rebuildProfitLabels(_rcT || c, _cSaleT);
            var _pvT = _plT.owner ? _plT.realTxt : ((_rcT ? _rcT.profitMan : c.profitMan) != null ? fmtMan(_rcT ? _rcT.profitMan : c.profitMan) + '원' : '-');
            var _flT = _rcT ? _rcT.floors : c.floors;
            var _gfT = _rcT ? _rcT.gfaM2 : c.gfaM2;
            var _tvT = _rcT ? _rcT.totalProjectCostMan : c.totalProjectCostMan;
            var _svT = _rcT ? _rcT.saleValueMan : c.saleValueMan;
            var _rvT = _rcT ? _rcT.monthlyRentMan : c.monthlyRentMan;
            return '<tr' + (c.key === curKey ? ' class="sel"' : '') + '><td><b>' + esc(c.tag) + '</b> ' + esc(shortUseName(c.name)) + '</td><td>' + esc(shortUseName(c.name)) + '</td><td class="r">' + _flT + '층</td><td class="r">' + areaOne(_gfT) + '</td><td class="r">' + fmtMan(_tvT) + '원</td><td class="r">' + (_svT > 0 ? fmtMan(_svT) + '원<br><span style="color:#64748b;font-size:var(--fs-sub);">' + salePriceLabel(_cSaleT) + '</span>' : '표본 부족') + '</td><td class="r">' + (_rvT > 0 ? fmtMan(_rvT) + '원' : '-') + '</td><td class="r"><b>' + esc(_pvT) + '</b>' + (_plT.owner ? '<br><span style="color:#64748b;font-size:var(--fs-sub);">회수 현금 ' + esc(_plT.profitTxt) + '</span>' : '') + '</td></tr>';
          }), { widthNote: "같은 필지 · 용도·층수·비용·수익 구조" + (_pdPL.owner ? " · 실제 순이익 = 매각/분양가 − 총사업비 − 땅값" : "") }));
      }
      var hasBldP = !!(D.bld.exists && Number(D.bld.totArea) > 0);
      var costRowsP = ['<tr><td>① 토지 추정시세</td><td class="r">' + fmtMan(r.landEstMan) + '원</td><td>추정시세 토지 분리</td></tr>'];
      if (hasBldP) costRowsP.push('<tr><td>② 철거비</td><td class="r">' + fmtMan(r.demolitionMan) + '원</td><td>기존 ' + areaLabel(isMultiDong(D) ? ("연면적 (전체 " + bldDongs(D).length + "동 합계)") : "연면적", bldTotArea(D)) + '</td></tr>');
      costRowsP.push('<tr><td>' + (hasBldP ? '③' : '②') + ' 신축비</td><td class="r">' + fmtMan(r.constructionMan) + '원</td><td>' + r.gfaPyeong + '평 · ' + r.name + '</td></tr>');
      costRowsP.push('<tr><td>' + (hasBldP ? '④' : '③') + ' 설계·인허가 + 예비비</td><td class="r">' + fmtMan(r.designMan + r.contingencyMan) + '원</td><td>신축비의 ' + inp("rebuild").designPct + '% + ' + inp("rebuild").contingencyPct + '%</td></tr>');
      costRowsP.push('<tr><td>' + (hasBldP ? '⑤' : '④') + ' 건설기간 이자</td><td class="r">' + fmtMan(r.interestMan) + '원</td><td>토지 ' + fmtMan(r.landLoanMan) + ' · 건축 ' + fmtMan(r.bldLoanMan) + ' · ' + r.months + '개월</td></tr>');
      costRowsP.push('<tr><td>' + (hasBldP ? '⑥' : '⑤') + ' 주차 — ' + esc(r.parking.modeLabel) + '</td><td class="r">' + fmtMan(r.parkingCostMan) + '원</td><td>법정 ' + r.parking.parking.count + '대 · ' + esc(r.parking.parking.basis) + '</td></tr>');
      costRowsP.push('<tr class="total"><td>총 사업비</td><td class="r">' + fmtMan(r.totalProjectCostMan) + '원</td><td>자기자본 ' + fmtMan(r.equityMan) + '원</td></tr>');
      blocks.push(blkTable("사업비 · 자금 구조", '<tr><th>구분</th><th class="r">금액</th><th>비고</th></tr>', costRowsP, { note: "단위: 만원" }));
      var sbText;
      if (!DeckCalc.zoneAppliesSetback(D.zone)) {
        sbText = '<b>일조권 사선제한</b> — 용도지역(' + esc(D.zone || "미확인") + ')이 전용·일반주거지역이 아니어서 「건축법」 제61조 제1항(법률 제21880호 · 2026.11.12 시행)을 적용하지 않습니다.';
      } else {
        var topH = r.heightM || (r.floors * r.floorHeightM);
        var _sbReqR = DeckCalc.setbackRequired(topH, D.zone, D);
        sbText = '<b>일조권 사선제한(「건축법」 제61조 제1항 · 2026.11.12 시행' + (_sbReqR.ordinance_name ? ' · ' + esc(_sbReqR.ordinance_name) + ' ' + esc(_sbReqR.ordinance_article || '') : ' · 조례 미확인 지역(기본값)') + ')</b> — ' + esc(D.zone) + ' 적용<br>· ' + esc(_BS_SETBACK.ruleLine({ pnu: D.pnu, address: D.address })) + '<br>· 본 ' + r.floors + '층(' + topH.toFixed(1) + 'm)은 최상부 ' + _sbReqR.required_m + 'm 이격이 필요합니다' + (inp("rebuild").setbackOn ? ' (3D에 반영).' : ' (3D 토글 OFF 상태).');
        var _dcR = r.parking && r.parking.daylightCohousing;
        if (_dcR) sbText += '<br>· 공동주택 일조 높이(「건축법」 제61조 제2항·시행령 제86조 제3항): ' + esc(_dcR.rule) + (_dcR.ok ? '' : ' <b>⚠ 기준 초과 — 높이 또는 이격 조정 필요</b>');
      }
      blocks.push(blkText('<div class="deck-b-box gold">' + sbText + '<br>※ 부지 경계·도로·대지 형태에 따라 실제 인허가 기준과 달라질 수 있어<br>건축사·관할 구청 확인이 필요합니다.</div>'));
      if (r.parking) {
        blocks.push(blkText('<div class="deck-b-box tint"><b>주차 설계 — ' + (lawText("parkingDecree") ? (lawText("parkingDecree").name + " 별표1(" + lawText("parkingDecree").effectiveDot + ")") : "주차장법 시행령 별표1(시행 2026. 8. 28.)") + '</b> — ' + esc(r.parking.parking.label) + ' ' + esc(r.parking.parking.basis) + ' → 법정 <b>' + r.parking.parking.count + '대</b> · 배치 <b>' + esc(r.parking.modeLabel) + '</b> (' + esc(r.parking.resolved.reason) + ')' + (r.parkingCostMan > 0 ? ' · 설치비 ' + fmtMan(r.parkingCostMan) + '원 반영' : ' · 추가 설치비 없음') + '<br>' + esc(r.parking.parking.local_note) + (r.parking.pilotisNote ? '<br>' + esc(r.parking.pilotisNote) : '') + '</div>'));
      }
    } else {
      if (wf) blocks.push(blkHtml(wf));
      if (purpose === "remodel") {
        blocks.push(blkTable("리모델링 · 수직증축 손익", '<tr><th>구분</th><th class="r">금액</th><th>비고</th></tr>', [
          '<tr><td>기존 수리비</td><td class="r">' + fmtMan(r.repairMan) + '원</td><td>' + r.areaPyeong + '평 · 평당 ' + inp("remodel").costPerPyeong + '만원</td></tr>',
          '<tr><td>수직증축 (' + r.addFloors + '개층)</td><td class="r">' + fmtMan(r.extensionMan) + '원</td><td>' + r.addAreaPyeong + '평 · 평당 ' + comma(r.addCostPerPyeong) + '만원</td></tr>',
          '<tr><td>대출이자</td><td class="r">' + fmtMan(r.interestMan) + '원</td><td>' + fmtMan(r.loanMan) + ' · ' + inp("remodel").months + '개월</td></tr>',
          '<tr><td>가치 변화</td><td class="r">' + r.valueGainTxt + '</td><td>추정시세 → 리모델링 후 가치(수익환원 교차검증) · 시세 기반 ' + r.valueUpliftPct + '%(' + fmtMan(r.valueUpliftMan) + ') + 증축 가치 ' + fmtMan(r.addedValueMan) + '원</td></tr>',
          '<tr><td>월세 변화</td><td class="r">' + fmtMan(r.rentBeforeMan) + ' → ' + fmtMan(r.rentAfterMan) + '원</td><td>인상률 ' + r.rentUpliftPct + '%' + (r.addFloors > 0 ? ' + 증축분 ' + fmtMan(r.addedRentMan) + '원' : '') + '</td></tr>',
          '<tr class="total"><td>순이익</td><td class="r">' + fmtMan(r.netGainMan) + '원</td><td>투자 대비 ' + (r.simpleRoiPct != null ? r.simpleRoiPct + '%' : '-') + '</td></tr>',
        ]));
        var lgR = r.legal || {};
        blocks.push(blkText('<div class="deck-b-box gold"><b>📜 법적 증축 한도 — 최대 ' + (lgR.maxAdd || 0) + '개층</b> (' + (lgR.common ? "공동주택" : "일반건물") + ' · 기존 ' + (lgR.existingFloors || 0) + '층)<br>' + (lgR.basis || []).map(function (t) { return esc(t); }).join("<br>") + (lgR.limits && lgR.limits.length ? '<br>' + lgR.limits.map(function (x) { return esc(x.label) + " — " + esc(x.text); }).join("<br>") : "") + (r.structureDrawingRequired ? '<br>신축 당시 구조도 보유: ' + (r.structureDrawing ? '확인됨' : '미확인 — 수직증축 불가 요건') : '') + '</div>'));
      } else if (purpose === "buyhold") {
        blocks.push(blkTable("매입 · 임대 손익", '<tr><th>구분</th><th class="r">금액</th><th>비고</th></tr>', [
          '<tr><td>매입가</td><td class="r">' + fmtMan(r.priceMan) + '원</td><td>취득세 ' + fmtMan(r.acqTaxMan) + ' · 중개보수 ' + fmtMan(r.buyFeeMan) + '</td></tr>',
          '<tr><td>총 투입 현금</td><td class="r">' + fmtMan(r.equityMan) + '원</td><td>대출 ' + fmtMan(r.loanMan) + ' (LTV ' + inp("buyhold").ltvPct + '%)</td></tr>',
          '<tr><td>연 임대수익</td><td class="r">' + fmtMan(r.grossAnnualMan) + '원</td><td>월세 ' + fmtMan(r.monthlyRentMan) + '원 · 보증금 ' + fmtMan(r.depositMan) + '원</td></tr>',
          '<tr><td>NOI</td><td class="r">' + fmtMan(r.noiMan) + '원</td><td>공실 · 운영비 차감</td></tr>',
          '<tr><td>연 원리금</td><td class="r">' + fmtMan(r.annualDebtMan) + '원</td><td>월 ' + fmtMan(r.monthlyPayMan) + '원 · ' + inp("buyhold").termYears + '년</td></tr>',
          '<tr class="total"><td>월 순현금흐름</td><td class="r">' + fmtMan(r.monthlyCashFlowMan) + '원</td><td>Cap ' + (r.capRatePct != null ? r.capRatePct + '%' : '-') + ' · CoC ' + (r.cashOnCashPct != null ? r.cashOnCashPct + '%' : '-') + ' · DSCR ' + (r.dscr != null ? r.dscr : '-') + '</td></tr>',
        ], { note: "취득세 「지방세법」 제11조 · 중개보수 「공인중개사법 시행규칙」 상한요율(VAT 포함) · 대출 원리금균등" }));
      } else if (purpose === "flip") {
        blocks.push(blkTable("단기 매입·매각 비용 차감", '<tr><th>구분</th><th class="r">금액</th><th>비고</th></tr>', [
          '<tr><td>매입가</td><td class="r">' + fmtMan(r.buyPriceMan) + '원</td><td>—</td></tr>',
          '<tr><td>취득세</td><td class="r">' + fmtMan(r.acqTaxMan) + '원</td><td>지방세법 제11조</td></tr>',
          '<tr><td>매수 + 매도 중개보수</td><td class="r">' + fmtMan(r.buyFeeMan + r.sellFeeMan) + '원</td><td>상한요율 기준</td></tr>',
          '<tr><td>대출이자 + 보유비용</td><td class="r">' + fmtMan(r.interestMan + r.holdingMan) + '원</td><td>' + r.holdMonths + '개월</td></tr>',
          '<tr><td>양도소득세(지방세 포함)</td><td class="r">' + fmtMan(r.transferTaxMan) + '원</td><td>단기세율 ' + r.transferTaxDetail.marginalRatePct + '%</td></tr>',
          '<tr class="total"><td>세후 순이익</td><td class="r">' + fmtMan(r.netProfitMan) + '원</td><td>손익분기 매도가 ' + (r.breakevenSaleMan != null ? fmtMan(r.breakevenSaleMan) + '원' : '-') + '</td></tr>',
        ], { note: "양도세 「소득세법」 제104조 단기세율 + 지방소득세 10% · 중개보수 공인중개사법 상한요율(VAT 포함)" }));
        blocks.push(blkTable("매도가 민감도", '<tr><th>매도가 변동</th><th class="r">매도가</th><th class="r">세후 순이익</th><th class="r">수익률</th></tr>',
          r.sensitivity.map(function (s) {
            var roi = r.cashInvestedMan > 0 ? (s.netProfitMan / r.cashInvestedMan * 100) : null;
            return '<tr' + (s.deltaPct === 0 ? ' class="sel"' : '') + '><td>' + (s.deltaPct > 0 ? '+' : '') + s.deltaPct + '%</td><td class="r">' + fmtMan(s.sellMan) + '원</td><td class="r">' + fmtMan(s.netProfitMan) + '원</td><td class="r">' + (roi != null ? fmtPct(roi) : '-') + '</td></tr>';
          })));
      } else if (purpose === "live") {
        blocks.push(blkTable("자금 조달 구조", '<tr><th>구분</th><th class="r">금액</th><th>비고</th></tr>', [
          '<tr><td>매입가</td><td class="r">' + fmtMan(r.priceMan) + '원</td><td>—</td></tr>',
          '<tr><td>취득세</td><td class="r">' + fmtMan(r.acqTaxMan) + '원</td><td>주택 수 ' + inp("live").houseCount + '</td></tr>',
          '<tr><td>중개보수 · 법무 · 이사수리</td><td class="r">' + fmtMan(r.brokerMan + r.legalMan + r.movingMan) + '원</td><td>—</td></tr>',
          '<tr><td>대출금</td><td class="r">−' + fmtMan(r.loanMan) + '원</td><td>연 ' + inp("live").loanRate + '% · ' + inp("live").termYears + '년</td></tr>',
          '<tr class="total"><td>총 필요 현금</td><td class="r">' + fmtMan(r.totalCashMan) + '원</td><td>LTV 한도 ' + fmtMan(r.ltvCapMan) + ' · DSR 한도 ' + fmtMan(r.dsrCapMan || r.loanLimitMan) + '</td></tr>',
          '<tr class="total"><td>월 원리금 + 주거비</td><td class="r">' + fmtMan(r.monthlyHousingMan) + '원</td><td>DSR 비율 ' + (r.dsrRatioPct != null ? r.dsrRatioPct + '%' : '-') + '</td></tr>',
        ], { note: "취득세 「지방세법」 제11조 · 대출 한도 = min(LTV 한도, DSR 한도) · 원리금균등 상환" }));
      } else if (purpose === "startup") {
        blocks.push(blkTable("창업 손익 구조", '<tr><th>구분</th><th class="r">금액</th><th>비고</th></tr>', [
          '<tr><td>보증금 + 권리금</td><td class="r">' + fmtMan(r.depositMan + r.premiumMan) + '원</td><td>—</td></tr>',
          '<tr><td>인테리어 + 시설·집기</td><td class="r">' + fmtMan(r.interiorMan + r.equipmentMan) + '원</td><td>' + r.areaPyeong + '평</td></tr>',
          '<tr><td>예비비</td><td class="r">' + fmtMan(r.reserveMan) + '원</td><td>월 고정비 × ' + inp("startup").reserveMonths + '개월</td></tr>',
          '<tr class="total"><td>초기 투자금</td><td class="r">' + fmtMan(r.initialInvestMan) + '원</td><td>—</td></tr>',
          '<tr><td>월 고정비</td><td class="r">' + fmtMan(r.fixedMonthlyMan) + '원</td><td>월세 · 인건비 · 관리비 · 공과금</td></tr>',
          '<tr><td>공헌이익률</td><td class="r">' + r.marginPct + '%</td><td>원가율 ' + inp("startup").cogsPct + '% · 카드 ' + inp("startup").cardFeePct + '%</td></tr>',
          '<tr class="total"><td>월 손익분기 매출</td><td class="r">' + fmtMan(r.breakevenMonthlyMan) + '원</td><td>일 ' + fmtMan(r.breakevenDailyMan) + '원 · 하루 ' + r.breakevenCustomersDay + '명</td></tr>',
        ], { note: "손익분기 매출 = 월 고정비 ÷ 공헌이익률(100 − 원가율 − 카드 수수료율) · 회수기간 = 초기 투자금 ÷ 월 이익" }));
      } else if (purpose === "sell") {
        blocks.push(blkTable("매도 정산", '<tr><th>구분</th><th class="r">금액</th><th>비고</th></tr>', [
          '<tr><td>매도가</td><td class="r">' + fmtMan(r.salePriceMan) + '원</td><td>추정시세 기준</td></tr>',
          '<tr><td>취득가액</td><td class="r">' + fmtMan(r.acqPriceMan) + '원</td><td>' + (r.acqAssumed ? '취득가 미확인 → 추정시세 70% 가정' : (r.acqDate || '')) + '</td></tr>',
          '<tr><td>양도차익</td><td class="r">' + fmtMan(r.gainMan) + '원</td><td>양도세 ' + fmtMan(r.transferTaxMan) + '원</td></tr>',
          '<tr><td>중개보수 · 대출상환 · 기타</td><td class="r">' + fmtMan(r.brokerFeeMan + r.loanBalanceMan + r.otherCostMan) + '원</td><td>상한요율 기준</td></tr>',
          '<tr class="total"><td>실수령 현금</td><td class="r">' + fmtMan(r.netCashMan) + '원</td><td>매도가의 ' + (r.takeHomePct != null ? r.takeHomePct + '%' : '-') + '</td></tr>',
        ], { note: "양도세 「소득세법」 제95·104조 + 지방소득세 10% · 중개보수 공인중개사법 상한요율(VAT 포함)" }));
      }
    }
    return blocks;
  }

  /* ── 컨텍스트 · 슬라이드 전체 조립 [2026.12.29.5] 13번 — 핵심 요약형 5~6장 ── */
  function deckOfficeLine(ctx) {
    var o = ctx.office || {};
    var name = o.officeName || "비비맵";
    if (ctx.isCo) return name;
    return name + (o.brokerName ? " · 대표 " + o.brokerName : "");
  }
  function deckBasisBoxHtml(purpose, r, D, ins) {
    if (purpose !== "rebuild") return "";
    var lines = [];
    var hasBldB = !!(D && D.bld && D.bld.exists && Number(D.bld.totArea) > 0);
    if (hasBldB) lines.push("<b>철거비</b> — " + esc(r.basisDemolition));
    var zInfB = zoneFloorInfo(D && D.zone, "");
    if (zInfB) lines.push("<b>층수</b> — " + esc(zInfB.badge) + (zInfB.hasLimit ? " · 지상 " + zInfB.maxFloors + "층 이하(필로티 포함 · 법제처 25-0061)" : ""));
    lines.push("<b>신축비</b> — " + esc(r.basisConstruction));
    lines.push("<b>예상 매각가</b> — " + esc(r.basisSale));
    lines.push("<b>주차</b> — 법정 " + r.parking.parking.count + "대 (" + esc(r.parking.parking.label) + " · " + esc(r.parking.parking.basis) + ") · " + esc(r.parking.modeLabel) + " 배치" + (r.parking.mode === "hybrid" ? " — 겹치는 면적 없음(필로티는 건물 안 · 옥외는 잔여 마당)" : ""));
    lines.push("<b>대출</b> — 토지 " + fmtMan(r.landLoanEffMan) + "원(연 " + (ins.landLoanRate != null ? ins.landLoanRate : "-") + "%) + 건축 " + fmtMan(r.bldLoanMan) + "원(연 " + (ins.bldLoanRate != null ? ins.bldLoanRate : "-") + "%) · " + r.months + "개월 이자 " + fmtMan(r.interestMan) + "원" + (r.includeLand ? "" : " · 토지가 제외(보유 토지 담보대출 반영)"));
    return '<div class="deck-b-box tint"><b>📐 단가 · 근거</b><br>' + lines.join("<br>") + '</div>';
  }
  function deckFloorTableBlock(fp) {
    /* [2026.12.29.6] 9번 — PPT 층별 수익 표도 최상층 → 1층 역순, 맨 아래 합계 행
       [2026.12.30.4] .39 — 다가구주택은 분양가 열 제외 · 다세대주택은 보증금/월세 열 제외 · 상가 층은 선택한 세부 시설 표시 */
    var useKeyP = String(fp.useKey || "");
    /* [2027.01.01.8] .74 8번 — 합계 행 모순 제거: 지하1층 행이 있는데 지상 합계(면적)와 전용 합계(지하 포함)가 섞이지 않게 지상/지하를 분리 표기 */
    var _uAreaP = 0, _uExclP = 0, _gExclP = 0;
    (fp.rows || []).forEach(function (r0) { if (!r0) return; if (r0.isUnderground) { _uAreaP += Number(r0.areaM2) || 0; _uExclP += Number(r0.exclM2) || 0; } else _gExclP += Number(r0.exclM2) || 0; });
    /* [2026.12.30.5] .40 — 상가/상가주택은 집합건물(구분상가·다세대 포함)일 때만 분양가 열·값 표시, 통건물은 임대만 */
    var hideSaleP = (useKeyP === "dahouse") || (useKeyP === "shophouse" && !fp.collective);
    var hideRentP = (useKeyP === "dadase");
    var hasShopP = false;
    (fp.rows || []).forEach(function (r0) { if (!r0.isUnderground && r0.use === "상가") hasShopP = true; });
    var orderP = [];
    for (var oiP = fp.rows.length - 1; oiP >= 0; oiP--) if (!fp.rows[oiP].isUnderground) orderP.push(oiP);
    for (var ujP = 0; ujP < fp.rows.length; ujP++) if (fp.rows[ujP].isUnderground) orderP.push(ujP);
    var rows = orderP.map(function (kP) {
      var row = fp.rows[kP];
      var useTxtP = esc(row.use);
      if (hasShopP && row.use === "상가") {
        var fk = (fp.floorFacilities && fp.floorFacilities[kP]) || "auto";
        var fd = null;
        try { fd = DeckCalc.facilityDef(fk); } catch (eFd) {}
        if (fd && fk !== "auto") useTxtP += ' <span style="color:#64748b;font-size:var(--fs-sub);">(' + esc(fd.short + " · " + fd.divisor + "㎡당 1대") + ')</span>';
      }
      return '<tr><td>' + esc(row.label) + '</td><td>' + useTxtP + '</td><td class="r">' + areaOne(row.areaM2) + '</td><td class="r">' + (row.exclM2 > 0 ? areaOne(row.exclM2) : '-') + '</td><td class="r">' + round1(row.floorHeightM) + 'm</td><td class="r">' + (row.setbackM > 0 ? row.setbackM + 'm' : '-') + '</td>' +
        (hideRentP ? '' : '<td class="r">' + floorMoneyCellText(row) + '</td>') +
        (hideSaleP ? '' : '<td class="r">' + (row.saleMan > 0 ? fmtMan(row.saleMan) + '원' : '-') + '</td>') + '</tr>';
    });
    var _subU = function (v) { return '<br><span style="color:#64748b;font-size:var(--fs-sub);">지하 ' + areaOne(v) + ' 별도</span>'; };
    rows.push('<tr class="total"><td>합계</td><td>지상 ' + fp.floors + '개 층' + (_uAreaP > 0 ? ' · 지하 별도' : '') + '</td><td class="r">' + areaOne(fp.totalAreaM2) + (_uAreaP > 0 ? _subU(_uAreaP) : '') + '</td><td class="r">' + (_gExclP > 0 ? areaOne(round1(_gExclP)) + (_uExclP > 0 ? _subU(_uExclP) : '') : '-') + '</td><td class="r">' + fp.totalHeightM + 'm</td><td class="r">-</td>' +
      (hideRentP ? '' : '<td class="r">' + fmtMan(fp.depositTotalMan) + ' / ' + fmtMan(fp.monthlyTotalMan) + '</td>') +
      (hideSaleP ? '' : '<td class="r">' + (fp.saleTotalMan > 0 ? fmtMan(fp.saleTotalMan) + '원' : '-') + '</td>') + '</tr>');
    return blkTable("층별 정보 · 수익 요약", '<tr><th>층</th><th>용도</th><th class="r">바닥면적</th><th class="r">전용면적</th><th class="r">층고</th><th class="r">일조권 후퇴</th>' + (hideRentP ? '' : '<th class="r">보증금 / 월세</th>') + (hideSaleP ? '' : '<th class="r">분양가</th>') + '</tr>', rows,
      { note: "합계는 수익 KPI와 일치 · 층별 배분: " + (fp.rentBasis || "") + (hideSaleP && useKeyP === "dahouse" ? " · 다가구주택 — 분양가 열 제외" : (hideRentP ? " · 다세대주택 — 보증금/월세 열 제외" : "")) + (hasShopP ? " · 상가 세부 시설별 주차 기준: 주차장법 시행령 별표1" : ""), cls: "compact" });
  }
  /* ══ [2026.12.31.13] .59 9번 — 리모델링 리포트 층별 표도 신축과 같은 `보증금 / 월세` 포맷 ══ */
  function floorMoneyCellText(row) {
    return (row && (row.rentMan > 0 || row.depositMan > 0)) ? (fmtMan(row.depositMan) + " / " + fmtMan(row.rentMan)) : "-";
  }
  function remodelFloorTableBlock(fp) {
    var orderP = [];
    for (var oiP = fp.rows.length - 1; oiP >= 0; oiP--) orderP.push(oiP);
    var rows = orderP.map(function (kP) {
      var row = fp.rows[kP];
      return '<tr><td>' + esc(row.label) + '</td><td><b>' + (row.added ? "증축" : "기존") + '</b></td><td>' + esc(row.use) + '</td><td class="r">' + areaOne(row.areaM2) + '</td><td class="r">' + (row.exclM2 > 0 ? areaOne(row.exclM2) : '-') + '</td><td class="r">' + round1(row.floorHeightM) + 'm</td><td class="r">' + floorMoneyCellText(row) + '</td></tr>';
    });
    /* [2027.01.01.8] .74 8번 — 리모델링 합계: 바닥 합계(지하 포함)와 같은 범위로 전용 합계(지하 포함 totalExclAllM2)를 표시 */
    var _exclAllR = (fp.totalExclAllM2 != null && fp.totalExclAllM2 > 0) ? fp.totalExclAllM2 : fp.totalExclM2;
    rows.push('<tr class="total"><td>합계</td><td>기존 ' + fp.existingFloors + ' · 증축 ' + fp.addFloors + '</td><td>' + fp.floors + '개 층</td><td class="r">' + areaOne(fp.totalAreaM2) + '</td><td class="r">' + (_exclAllR > 0 ? areaOne(_exclAllR) : '-') + '</td><td class="r">' + fp.totalHeightM + 'm</td><td class="r">' + fmtMan(fp.depositTotalMan) + ' / ' + fmtMan(fp.monthlyTotalMan) + '</td></tr>');
    return blkTable("층별 정보 · 리모델링 후 보증금·월세", '<tr><th>층</th><th>구분</th><th>용도</th><th class="r">바닥면적</th><th class="r">전용면적</th><th class="r">층고</th><th class="r">보증금 / 월세</th></tr>', rows, { note: "합계 보증금·월세는 KPI와 일치 · 층별 배분: " + (fp.rentBasis || ""), cls: "compact" });
  }
  /* ── [2026.12.30.2] 37번 — 통합 리포트 조각: 물건 소개(지도+로드뷰) · 물건 개요 · 목적별 분석 · 비교 요약 · 임팩트 결론 ── */
  function introPageDef(D, opts) {
    opts = opts || {};
    var mapImg = opts.mapImage || null;
    var addr = esc(D.address || "");
    var mapHtml = mapImg
      ? '<div class="deck-b-img deck-intro-img" data-intro-map="img"><img src="' + mapImg + '" alt="위치 지도"><div class="cap">위치 지도 · ' + addr + ' 주변</div></div>'
      : '<div class="deck-intro-ph" data-intro-map="placeholder"><div class="ph-ico">🗺️</div><div class="ph-t">위치 지도</div><div class="ph-s">' + addr + '<br>지도 이미지를 불러오지 못했습니다.</div></div>';
    /* [2026.12.30.3] 38번 — 로드뷰는 캔버스 캡처(CORS 차단) 대신 카카오 로드뷰 위젯을 슬라이드에 직접 마운트한다.
       좌표가 있으면 위젯 슬롯(로딩 → 성공 또는 '미제공 필지' 폴백)을 넣고, 좌표가 없을 때만 처음부터 폴백을 보여 준다. */
    var rvPhInner = '<div class="ph-ico">📷</div><div class="ph-t">현장 로드뷰 미제공 필지</div><div class="ph-s">' + addr + ' 주변 도로에 로드뷰가 없습니다.</div>';
    var rvSlot;
    if (deckLatLng()) {
      rvSlot = '<div class="deck-rv-slot" data-intro-roadview="slot" data-rv-state="loading">' +
        '<div class="deck-b-img deck-intro-img deck-intro-rv" data-intro-roadview="widget">' +
          '<div class="deck-rv-stage" data-deck-rv-stage="1">' +
            '<div class="deck-rv-widget" data-deck-roadview-widget="1"></div>' +
            '<div class="deck-rv-state" data-deck-rv-msg="1">🛣️ 현장 로드뷰를 불러오는 중…</div>' +
          '</div>' +
          '<div class="cap">물건 외부 사진 · 카카오 로드뷰</div>' +
        '</div>' +
        '<div class="deck-intro-ph" data-intro-roadview="placeholder" hidden>' + rvPhInner + '</div>' +
      '</div>';
    } else {
      rvSlot = '<div class="deck-rv-slot" data-intro-roadview="slot" data-rv-state="none">' +
        '<div class="deck-intro-ph" data-intro-roadview="placeholder"><div class="ph-ico">📷</div><div class="ph-t">현장 로드뷰 미제공 필지</div><div class="ph-s">' + addr + ' 좌표가 없어 로드뷰를 표시할 수 없습니다.</div></div>' +
      '</div>';
    }
    var blocks = [];
    blocks.push(blkHtml('<div class="deck-intro-grid" data-deck-intro="1">' + mapHtml + rvSlot + '</div>'));
    var bits = [];
    if (D.propKind) bits.push("유형 " + esc(D.propKind) + " (" + (feasibilityTypeOf(D) === "A" ? "A 토지" : "B 통건물") + ")");
    if (D.landAreaM2 > 0) bits.push(areaLabel("대지", D.landAreaM2));
    if (D.zone) bits.push("용도지역 " + esc(D.zone));
    if (D.bld && D.bld.exists) bits.push("건축물 " + esc([D.bld.mainPurps, (D.bld.grndFlr ? "지상 " + D.bld.grndFlr + "층" : ""), (D.bld.approval ? String(D.bld.approval).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1.$2.$3") : "")].filter(Boolean).join(" · ")));
    if (D.estTotalMan > 0) bits.push("비비맵 추정시세 " + fmtMan(D.estTotalMan) + "원");
    if (S.askMan > 0) bits.push("주인 호가 " + fmtMan(S.askMan) + "원");
    blocks.push(blkText('<div class="deck-b-box tint"><b>' + addr + '</b>' + (D.roadAddress ? ' · ' + esc(D.roadAddress) : '') + '<br>' + bits.join(' · ') + '</div>'));
    return { kicker: "01 · 물건 소개", title: "물건 위치와 외부 전경", sub: D.address || "", blocks: blocks };
  }

  function ageNoticeReportBoxHtml(D) {
    var ai = freshBuildingUnder15(D);
    if (!ai) return "";
    if (isCommonHousingKind(D)) {
      return '<div class="deck-b-box gold" id="reportAgeNotice"><b>🏷️ ' + esc(ai.ageText) + ' — 15년 미만 신축급 건물</b> (사용승인 ' + esc(ai.approval || "-") + ')<br>「주택법」 제2조 제25호 — 공동주택은 사용검사일부터 15년이 지나야 리모델링(수직증축) 대상입니다. 1단계에서 철거·신축은 기본 선택에서 제외했고(원하면 직접 선택 가능), 리모델링은 15년 미만 제한을 안내합니다.</div>';
    }
    return '<div class="deck-b-box gold" id="reportAgeNotice"><b>🏷️ ' + esc(ai.ageText) + ' — 15년 미만 신축급 건물</b> (사용승인 ' + esc(ai.approval || "-") + ')<br>철거·신축 실익이 낮아 1단계 기본 선택에서 제외했습니다(원하면 직접 선택 가능). 리모델링은 주로 용도변경을 검토합니다.</div>';
  }
  /* ══ [2027.01.01.18] .84 6번 — 3 통합 리포트: 통건물 다동 현황 + 합계 건폐율·용적률·철거비 1:1 ══ */
  function reportMultiDongBlocks(D) {
    if (!isMultiDong(D) || !(D && D.bld && D.bld.exists)) return [];
    var ds = bldDongs(D);
    var land = Math.max(1, Number(D.landAreaM2) || 1);
    var tot = bldTotArea(D), arch = bldArchArea(D);
    var rows = [];
    ds.forEach(function (d0, i) {
      var apr = String(d0.use_apr_day || "").replace(/\D/g, "");
      var aprTxt = apr.length >= 8 ? (apr.slice(0, 4) + "." + apr.slice(4, 6) + "." + apr.slice(6, 8)) : "-";
      rows.push('<tr><td><b>' + esc(d0.name || ((i + 1) + "동")) + '</b>' + (d0.main_annex === "부속건축물" ? ' <span class="deck-nw">(부속)</span>' : '') + '</td><td>' + esc(d0.main_purps || "-") + (d0.etc_purps ? '<br><span class="deck-nw">' + esc(d0.etc_purps) + '</span>' : '') + '</td><td class="r">' + areaOne(Number(d0.total_area) || 0) + '</td><td class="r">' + areaOne(Number(d0.arch_area) || 0) + '</td><td class="r">' + '지상 ' + (Number(d0.grnd_flr) || 0) + '층' + ((Number(d0.ugrnd_flr) || 0) > 0 ? ' / 지하 ' + Number(d0.ugrnd_flr) + '층' : '') + '</td><td>' + esc(aprTxt) + '</td></tr>');
    });
    var demoUnit = demolitionUnitFor(D.bld);
    rows.push('<tr class="total"><td>합계 (' + ds.length + '동)</td><td>-</td><td class="r">' + areaOne(tot) + '</td><td class="r">' + areaOne(arch) + '</td><td>' + round1(arch / land * 100) + '% / ' + round1(tot / land * 100) + '%</td><td>철거비 ' + fmtMan(demolitionCostMan(D)) + '원</td></tr>');
    var note = "다동 합계 기준 — 건폐율 " + round1(arch / land * 100) + "% (건축면적 합계 " + areaOne(arch) + " ÷ 대지 " + areaOne(land) + ") · 용적률 " + round1(tot / land * 100) + "% (연면적 합계 " + areaOne(tot) + " ÷ 대지) · 철거비 " + areaLabel("연면적 합계", tot) + " × " + demoUnit + "만원/㎡";
    return [blkTable("통건물 다동 현황 — 전체 " + ds.length + "동", '<tr><th>동</th><th>주용도</th><th class="r">연면적</th><th class="r">건축면적</th><th class="r">층수</th><th>사용승인일</th></tr>', rows, { note: note, cls: "compact" })];
  }
  function deckObjBlocks(D) {
    /* ① 물건 개요 — 대지 · 용도지역 · 건폐율/용적률 · 추정시세 · 토지/건물 비율 */
    var objBlocks = [];
    /* [2027.01.01.16] .82 1·2번 — 용도지역 법정 층수 상한 · 15년 미만 연식 안내를 리포트에도 1:1 반영 */
    var zInfoRep = zoneFloorInfo(D.zone, "");
    var zS = D.bcrPct > 0 ? "건폐율 " + D.bcrPct + "% / 용적률 " + D.farPct + "%" : "토지이용계획 미확인";
    if (zInfoRep && zInfoRep.hasLimit) zS += " · " + zInfoRep.maxFloors + "층 이하(" + zInfoRep.bylaw + ")";
    objBlocks.push(blkKpis([
      { k: "비비맵 추정시세", v: D.estTotalMan > 0 ? fmtMan(D.estTotalMan) + "원" : "산정 전", s: D.estLowMan > 0 ? "범위 " + fmtMan(D.estLowMan) + " ~ " + fmtMan(D.estHighMan) : "공적자료 기준", cls: "acc" },
      { k: "개별공시지가", v: D.officialWonPerM2 > 0 ? comma(Math.round(D.officialWonPerM2 / 10000)) + "만원/㎡" : "-", s: D.officialYm ? "기준 " + D.officialYm : "" },
      { k: "대지면적", v: D.landAreaM2 > 0 ? areaOne(D.landAreaM2) : "-", s: (D.jimok || "지목 미상") },
      { k: "용도지역 · 상한", v: esc(D.zone || "-"), s: zS },
    ]));
    if (zInfoRep) objBlocks.push(blkText('<div class="deck-b-box gold" id="reportZoneFloorCap"><b>🏗️ ' + esc(zInfoRep.badge) + '</b><br>' + esc(zInfoRep.detail || zInfoRep.line) + '</div>'));
    var ageNoticeB = ageNoticeReportBoxHtml(D);
    if (ageNoticeB) objBlocks.push(blkText(ageNoticeB));
    objBlocks.push(blkTable("물건 개요", '<tr><th style="width:16%">구분</th><th>내용</th><th style="width:16%">구분</th><th>내용</th></tr>', [
      '<tr><td>소재지</td><td colspan="3">' + esc(D.address || "-") + (D.roadAddress ? ' · ' + esc(D.roadAddress) : '') + (D.pnu ? ' (PNU ' + esc(D.pnu) + ')' : '') + '</td></tr>',
      '<tr><td>부동산 유형</td><td>' + esc(D.propKind || "-") + '</td><td>지목</td><td>' + esc(D.jimok || "-") + '</td></tr>',
      '<tr><td>토지</td><td>' + areaLabel("대지", D.landAreaM2) + ' · ' + esc(D.zone || "-") + '</td><td>건축물</td><td>' + (D.bld.exists ? esc([D.bld.mainPurps, D.bld.strct].filter(Boolean).join(" · ") || "건축물") + (D.bld.approval ? ' · ' + esc(String(D.bld.approval).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1.$2.$3")) : '') : '건축물대장 없음') + '</td></tr>',
      '<tr><td>규모</td><td>' + (D.bld.exists ? (function () {
        if (isMultiDong(D)) {
          var _dsM = bldDongs(D), _gfM = 0, _ufM = 0;
          _dsM.forEach(function (x) { _gfM = Math.max(_gfM, Math.round(Number(x.grnd_flr) || 0)); _ufM = Math.max(_ufM, Math.round(Number(x.ugrnd_flr) || 0)); });
          return '전체 ' + _dsM.length + '동 합계 · 지상 최대 ' + _gfM + '층' + (_ufM ? ' / 지하 ' + _ufM + '층' : '') + ' · ' + areaLabel('연면적 합계', bldTotArea(D));
        }
        return '지상 ' + D.bld.grndFlr + '층' + (D.bld.ugrndFlr ? ' / 지하 ' + D.bld.ugrndFlr + '층' : '') + (D.bld.totArea > 0 ? ' · ' + areaLabel('연면적', D.bld.totArea) : '');
      })() : '-') + '</td><td>' + (isMultiDong(D) ? '합산 건폐율·용적률' : '대장 건폐율·용적률') + '</td><td>' + (isMultiDong(D) ? (round1(bldArchArea(D) / Math.max(1, Number(D.landAreaM2) || 1) * 100) + '% / ' + round1(bldTotArea(D) / Math.max(1, Number(D.landAreaM2) || 1) * 100) + '% (' + bldDongs(D).length + '동 합계)') : (D.bld.bcRat > 0 ? D.bld.bcRat + '% / ' + D.bld.vlRat + '%' : '미기재')) + '</td></tr>',
    ], { note: "공적자료 실데이터 기준" }));
    /* [2027.01.01.18] .84 6번 — 통건물 다동이면 동별 현황 + 합계 건폐율·용적률·철거비 표를 리포트에 1:1로 싣는다 */
    reportMultiDongBlocks(D).forEach(function (blk) { objBlocks.push(blk); });
    var landEst = D.landEstMan, bldEst = D.bldEstMan;
    if (!(landEst > 0 || bldEst > 0) && D.estTotalMan > 0) { landEst = Math.round(D.estTotalMan * 0.8); bldEst = D.estTotalMan - landEst; }
    if (landEst > 0 || bldEst > 0) objBlocks.push(blkHtml(chartStackBox("토지 vs 건물 가치 구성", "토지", landEst, "건물", bldEst, "#1e3a5f", "#c9a227")));
    return objBlocks;
  }

  /* [2026.12.30.4] .39 — D-2 고객용 제안서 톤: 내부 호칭(매수인/주인 리포트·대상자) 제거 */
  function reportTargetTone() {
    var t = normTarget(S.target);
    if (t === "owner") return "소유자 자산 활용 검토";
    if (t === "seller") return "매도 정산 검토";
    if (t === "buyer") return "매수·투자 검토";
    if (t === "cobroker") return "공동중개 검토";
    return "투자 검토";
  }
  function reportSubLine(purpose) {
    var t = reportTargetTone();
    if (purpose === "rebuild") return t + " · 철거·신축 개발 제안서";
    if (purpose === "remodel") return t + " · 리모델링·보유 제안서";
    if (purpose === "sell") return t + " · 매도 정산 제안서";
    return t + " · " + (purposeLabel(purpose, S.D) || "분석") + " 제안서";
  }
  function purposePagesDefs(purpose, inputs, opts, shared) {
    opts = opts || {};
    shared = shared || {};
    var D = shared.D || S.D;
    var isCo = !!shared.isCo;
    var office = shared.office || (D && D.office) || {};
    var targetTx = shared.targetTx || targetName(S.target);
    var r = resultFor(purpose, inputs);
    if (!r) return { pages: [], r: null, fp: null };
    var prevPurpose = S.purpose;
    var snapR = null, fp = null;
    try {
      S.purpose = purpose;
      snapR = (purpose === "rebuild" || purpose === "remodel") ? rebuildSnapshot() : null;
      fp = snapR ? snapR.fp : null;
    } finally { S.purpose = prevPurpose; }
    var capP = (opts.caps && opts.caps[purpose]) || {};
    var activeP = opts.activePurpose || S.purpose;
    var ctx = {
      D: D, r: r, purpose: purpose, inputs: inputs, isCo: isCo, office: office,
      capture: capP.capture || ((purpose === activeP && opts.capture) ? opts.capture : null),
      captureBefore: capP.captureBefore || ((purpose === activeP) ? (opts.captureBefore || null) : null),
      floorCapture: capP.floorCapture || ((purpose === activeP) ? (opts.floorCapture || null) : null),
      fp: fp, snap: snapR,
    };
    var pName = purposeLabel(purpose, D);
    var subLine = reportSubLine(purpose);
    var curCaseTxt = "";
    var pages = [];
    /* [2026.12.30.4] .39 — D-1: 별도 페이지로 쪼개지 않고 한 흐름으로 합쳐 밀도 있게 자동 분할(페이지 수 축소·글자 확대 여유) */
    var simBlocks = [];
    simBlocks.push(blkKpis(purposeKpis(purpose, r)));
    simBlocks.push(blkText('<div class="deck-b-box tint">' + esc(summarySentence(purpose, r, D)) + '</div>'));
    /* [2027.01.01.16] .82 1번 — 3 通合 리포트 목적별 페이지에도 용도지역 법정 층수 상한 1:1 표기 */
    if (purpose === "rebuild" || purpose === "remodel") {
      var zInfoRP = zoneFloorInfo(D && D.zone, (purpose === "rebuild" && inputs && inputs.useKey) || "");
      if (zInfoRP) simBlocks.push(blkText('<div class="deck-b-box gold" id="reportZoneFloorCapPurpose"><b>🏗️ ' + esc(zInfoRP.badge) + '</b><br>' + esc(zInfoRP.detail || zInfoRP.line) + '</div>'));
    }
    var rebuildCostBlocks = [];
    if (purpose === "rebuild") {
      var curKey = inputs.caseKey;
      var curCase = (S.cases || []).filter(function (c) { return c.key === curKey; })[0] || (S.cases || [])[0] || null;
      /* [2027.01.01.8] .74 8번 — 신축 안 표기 `1안 상가/상가주택 3층` 한 줄 통일 + 실제 달성 층수(r.floors, 자동 축소 반영) */
      curCaseTxt = curCase ? (curCase.tag + " " + shortUseName(curCase.name) + " " + r.floors + "층") : "";
      /* [2027.01.01.3] .69 — 주인(!includeLand): 대안 비교표·참고 비교 모두 단일 헬퍼 */
      var _repPL = rebuildProfitLabels(r, rebuildSaleLabelMode(r));
      if (S.cases && S.cases.length) {
        /* ══ [2027.01.01.17] .83 2번 — 공장/창고 단독 모드: 3 통합 리포트에서도 대안 비교표 대신 단독 요약표만(공장 vs 상가·주거 비교 금지) ══ */
        var indRepActive = industrialSelected() || isIndustrialCase(curCase);
        if (indRepActive) {
          var indRepCase = isIndustrialCase(curCase) ? curCase : industrialCaseForSummary();
          var indRepData = industrialSummaryData(indRepCase);
          if (indRepData) {
            var indRepR = indRepData.r;
            simBlocks.push(blkText('<div class="deck-b-box" id="reportIndustrialModeNote"><b>🏭 공장/창고 단독 분석 모드</b> — 공장/창고는 상가·주거 대안과 비교하지 않고 단독으로 분석합니다. 상가·주거 대안은 비교·리포트에서 제외됩니다.</div>'));
            simBlocks.push(blkTable("공장/창고 단독 분석 — " + (indRepCase.tag + " " + shortUseName(indRepCase.name) + " " + r.floors + "층"),
              '<tr><th style="width:18%">항목</th><th>내용</th></tr>',
              indRepData.rows.map(function (x) { return '<tr><td>' + esc(x.k) + '</td><td><b>' + esc(x.v) + '</b>' + (x.s ? '<br><span style="color:#64748b;font-size:var(--fs-sub);">' + esc(x.s) + '</span>' : '') + '</td></tr>'; }),
              { note: "공장·창고 실거래(핀테이트 INDUSTRIAL · 콘마켓 indu) 표본이 없으면 한국부동산원 「2025년도 건물신축단가표」 공장 348.2만원/평 · 창고 284.6만원/평 기준 참고 추정치 · 직방 상가 임대 호가 미적용" }));
            if (indRepR.conditional) simBlocks.push(blkText('<div class="deck-b-box gold" id="reportIndustrialCond"><b>⚠ 조건부 승인(△)</b> — ' + esc(indRepR.condText || "첨단·식품·지산 등 조례 허용 업종만 가능 (배출기준·조례 확인)") + '</div>'));
          }
        } else {
        /* D-3 — 비교 체크(멀티 선택)한 대안만 · 보증금+연 월세(환산보증금 병기) · 개발이익(매각가/분양가 기준) · ✓ 선택은 실제 계산된 케이스(r.caseKey)와 일치 */
        var selKeysR = (S.selectedCases && S.selectedCases.length) ? S.selectedCases : S.cases.map(function (c) { return c.key; });
        var shownR = S.cases.filter(function (c) { return selKeysR.indexOf(c.key) >= 0; });
        if (!shownR.length) shownR = S.cases;
        var calcKeyR = r.caseKey || curKey;
        simBlocks.push(blkTable("건축 가능 대안 비교 (선택 " + shownR.length + "개 / 전체 " + S.cases.length + "개)",
          '<tr><th>안</th><th>용도</th><th class="r">층수</th><th class="r">연면적</th><th class="r">총사업비</th><th class="r">매각가 / 분양가</th><th class="r">' + (_repPL.owner ? (_repPL.isSale ? "분양 시 실제 순이익" : "매각 시 실제 순이익") + '<br>(매각가 / 분양가 − 총사업비 − 땅값)' : "예상 수익<br>(매각가 / 분양가 기준)") + '</th><th class="r">보증금 / 연 월세<br>(환산보증금)</th><th class="r">임대 실제 순수익률<br>(세전)</th></tr>',
          shownR.map(function (c) {
            var rcC = null;
            try { rcC = calcRebuildCaseWithAsk(c); } catch (eC) {}
            var tvC = rcC ? rcC.totalProjectCostMan : c.totalProjectCostMan;
            var svC = rcC ? rcC.saleValueMan : c.saleValueMan;
            var rvC = rcC ? rcC.monthlyRentMan : c.monthlyRentMan;
            var dvC = rcC ? rcC.depositMan : c.depositMan;
            var isSaleC = rcC ? (rcC.useKey === "dadase" || rcC.useKey === "officetel") : (c.useKey === "dadase" || c.useKey === "officetel");
            /* ══ [2027.01.01.4] .70 — 대안별 값도 단일 헬퍼(rebuildProfitLabels)에서 그대로 ══ */
            var plC = rebuildProfitLabels(rcC || c, isSaleC);
            var pfCTxt = plC.owner ? plC.realTxt : (rcC ? rcC.profitMan : c.profitMan) != null ? fmtMan(rcC ? rcC.profitMan : c.profitMan) + '원' : '-';
            var hwanC = Math.round((Number(dvC) || 0) + (Number(rvC) || 0) * 12 / 0.05);
            var isSelR = (c.key === calcKeyR);
            /* [2027.01.01.8] .74 8번 — 층수·연면적은 실제 계산값(rcC: 자동 축소 반영)과 일치시킨다(카드 기본값 c.floors/gfaM2는 요청값) */
            var flC = rcC ? rcC.floors : c.floors;
            var gfaC = rcC ? rcC.gfaM2 : c.gfaM2;
            /* [2027.01.01.8] .74 8번 — 조건부 항목 전체(수십 개)를 표 칸에 붙여 A4 페이지가 넘치지 않게 칸에는 `조건부 · N개`만, 목록은 표 아래 별도 박스로 */
            var _condN = c.conditional ? (condItemsOf(c).length || 1) : 0;
            return '<tr' + (isSelR ? ' class="sel"' : '') + '><td><b>' + esc(c.tag) + '</b>' + (isSelR ? ' <span class="deck-b-tag">✓ 선택</span>' : '') + (c.conditional ? ' <span class="deck-b-tag gold">조건부</span>' : '') + '</td><td>' + esc(shortUseName(c.name)) + (c.conditional ? '<br><span style="color:#92700c;font-size:var(--fs-sub);">조건부 항목 ' + _condN + '개</span>' : '') + '</td><td class="r">' + flC + '층</td><td class="r">' + areaOne(gfaC) + '</td><td class="r">' + fmtMan(tvC) + '원</td><td class="r">' + (svC > 0 ? fmtMan(svC) + '원<br><span style="color:#64748b;font-size:var(--fs-sub);">' + salePriceLabel(isSaleC) + '</span>' : '표본 부족') + '</td>' +
              '<td class="r"><b>' + esc(pfCTxt) + '</b>' + (plC.owner ? '<br><span style="color:#64748b;font-size:var(--fs-sub);">회수 현금 ' + esc(plC.profitTxt) + ' · 땅값 차감</span>' : '') + '</td>' +
              '<td class="r">' + ((dvC > 0 || rvC > 0) ? (fmtMan(dvC) + ' / ' + fmtMan(rvC * 12) + '원<br><span style="color:#64748b">환산 ' + fmtMan(hwanC) + '원</span>') : '-') + '</td>' +
              '<td class="r">' + (plC.rentYieldPct != null ? plC.rentYieldPct + '%' : '-') + '</td></tr>';
          }),
          { note: (_repPL.owner
            ? "실제 순이익 = 매각가(분양형은 분양가) − 총사업비(토지 제외) − 땅값(매도 정산 추정시세) · 회수 현금 = 매각가 − 총사업비(땅값 차감 전) · 임대 실제 순수익률(세전) = (연 임대료 − 준공 후 연 대출이자) ÷ (땅값 + 실제 투입 현금 − 보증금) — 세금·공실·관리비 전 기준 · 환산보증금 = 보증금 + 연월세 ÷ 5%"
            : "개발이익 = 매각가 − 총사업비(매각가 기준 · 분양형은 분양가 기준) · 임대 실제 순수익률(세전) = (연 임대료 − 준공 후 연 대출이자) ÷ (총사업비 − 대출원금 − 보증금) — 세금·공실·관리비 전 기준 · 환산보증금 = 보증금 + 연월세 ÷ 5%") + (S.askMan > 0 && inputs.includeLand !== false ? " · 토지가에 주인 호가 " + fmtMan(S.askMan) + "원 반영" : "") }));
        /* [2027.01.01.8] .74 8번 — 조건부 승인 대안은 항목 전체를 표 칸이 아닌 표 아래 별도 박스에 정리(과도한 목록은 앞 12개 + 외 N개) */
        var _ccGRep = caseCondGroups(shownR);
        if (_ccGRep.total > 0) {
          var _ccLines = _ccGRep.groups.map(function (g) {
            var ix = g.items.slice(0, 12).join(" · ");
            return "<b>" + esc(g.name) + "</b> — 조건부 " + g.items.length + "개" + (g.items.length > 0 ? " (" + esc(ix) + (g.items.length > 12 ? " 외 " + (g.items.length - 12) + "개" : "") + ")" : "");
          }).join("<br>");
          simBlocks.push(blkText('<div class="deck-b-box gold"><b>⚠ 조건부 승인(△) 대안</b> — 토지이음 토지이용계획상 일부 용도가 조건부로만 허용됩니다. 관할 구청·건축사 확인이 필요합니다.<br>' + _ccLines + '</div>'));
        }
        }
      }
      if (fp && fp.isShophouse) simBlocks.push(blkText('<div class="deck-b-box"><b>상가/상가주택 층별 용도 구성</b> — ' + esc(fp.rows.map(function (x) { return x.label + " " + x.use; }).join(" · ")) + '<br><span style="color:#64748b;font-size:var(--fs-sub);">' + esc(fp.useBasis || "") + '</span></div>'));
      var hasBldC = !!(D.bld.exists && Number(D.bld.totArea) > 0);
      var rcRows = [r.includeLand ? '<tr><td>① ' + (r.landAskApplied ? '토지가 (주인 호가)' : '토지 추정시세') + '</td><td class="r">' + fmtMan(r.landEstMan) + '원</td><td>' + esc(targetTx) + (r.landAskApplied ? ' · 주인 호가 반영' : ' · 토지비 포함') + '</td></tr>' : '<tr><td>① 토지가</td><td class="r">제외</td><td>' + esc(targetTx) + ' 기존 소유 — 토지가 제외(보유 토지 담보대출 반영)' + (S.askMan > 0 ? ' (참고 호가 ' + fmtMan(S.askMan) + '원)' : '') + '</td></tr>'];
      if (hasBldC) rcRows.push('<tr><td>② 철거비</td><td class="r">' + fmtMan(r.demolitionMan) + '원</td><td>' + esc(r.basisDemolition) + '</td></tr>');
      rcRows.push('<tr><td>' + (hasBldC ? '③' : '②') + ' 신축비</td><td class="r">' + fmtMan(r.constructionMan) + '원</td><td>' + r.gfaPyeong + '평 · ' + esc(r.name) + ' · 평당 ' + comma(r.constructionUnitManPy) + '만원</td></tr>');
      rcRows.push('<tr><td>' + (hasBldC ? '④' : '③') + ' 설계·인허가 + 예비비</td><td class="r">' + fmtMan(r.designMan + r.contingencyMan) + '원</td><td>신축비의 ' + inputs.designPct + '% + ' + inputs.contingencyPct + '%</td></tr>');
      rcRows.push('<tr><td>' + (hasBldC ? '⑤' : '④') + ' 건설기간 이자</td><td class="r">' + fmtMan(r.interestMan) + '원</td><td>토지 ' + fmtMan(r.landLoanEffMan) + ' · 건축 ' + fmtMan(r.bldLoanMan) + ' · ' + r.months + '개월</td></tr>');
      rcRows.push('<tr><td>' + (hasBldC ? '⑥' : '⑤') + ' 주차 — ' + esc(r.parking.modeLabel) + '</td><td class="r">' + fmtMan(r.parkingCostMan) + '원</td><td>법정 ' + r.parking.parking.count + '대 · ' + esc(r.parking.parking.basis) + '</td></tr>');
      rcRows.push('<tr class="total"><td>총 사업비</td><td class="r">' + fmtMan(r.totalProjectCostMan) + '원</td><td>자기자본 ' + fmtMan(r.equityMan) + '원</td></tr>');
      rcRows.push('<tr><td>수익 요약</td><td class="r">' + (r.monthlyRentMan > 0 ? fmtMan(r.monthlyRentMan) + '원/월' : '-') + '</td><td>' + (_repPL.owner ? (_repPL.isSale ? '분양가' : '매각가') : '예상 매각가') + ' ' + (r.saleValueMan > 0 ? fmtMan(r.saleValueMan) + '원' : '표본 부족') + (_repPL.owner ? ' · ' + _repPL.profitKpi + ' ' + _repPL.realTxt + ' · 마진 ' + (_repPL.marginPct != null ? _repPL.marginPct + '%' : '-') + ' · ROE ' + (_repPL.roePct != null ? _repPL.roePct + '%' : '-') : '') + ' · 임대 실제 순수익률(세전) ' + (_repPL.rentYieldPct != null ? _repPL.rentYieldPct + '%' : '-') + ' · 회수기간 ' + (_repPL.paybackYearsNet != null ? _repPL.paybackYearsNet + '년' : '-') + '</td></tr>');
      /* D-4 — 어느 대안의 사업비·수익 구조인지 제목에 명시 + 평당 단가 산정 근거는 deckBasisBoxHtml 이어서 표시 */
      rebuildCostBlocks.push(blkTable("사업비 · 수익 요약 — " + (curCaseTxt || (r.name + " " + r.floors + "층")), '<tr><th>구분</th><th class="r">금액</th><th>비고</th></tr>', rcRows, { note: "단위: 원 · " + (curCaseTxt || "") + (r.conditional ? " · ⚠ 조건부 승인(△) 대안" : "") }));
      rebuildCostBlocks.push(blkText(deckBasisBoxHtml(purpose, r, D, inputs)));
      /* ══ [2027.01.01.9] .75 2·3번 — 세대 구성 · 자동 맞춤 평형 · 잔여 면적 · 혼합 주차를 3 통합 리포트에도 1:1 반영 ══ */
      if (r.households && r.households.active && Number(r.households.total) > 0) {
        var _hsRep = houseAreaSummary(r, fp);
        var _hhL = ["<b>세대 구성</b> — " + esc(r.households.autoFit ? "자동 맞춤 평형" : r.households.typeName) + " · 층당 " + r.households.perFloor + "세대 × " + r.households.usedFloors + "개층 = <b>" + r.households.total + "세대</b> · 세대당 " + esc(houseUnitAreaText(r.households)) + " (전용률 " + Math.round(HOUSE_EXCL_RATIO * 100) + "% 기준)" + (_hsRep && _hsRep.totalExclM2 > 0 ? (" · 전체 전용 " + comma(_hsRep.totalPyeong) + "평 중 " + comma(_hsRep.usedPyeong) + "평 배정" + (_hsRep.hasResidual ? (" (전용 " + comma(_hsRep.leftPyeong) + "평 남음)") : " — 남는 전용 면적 없음")) : "")];
        var _hhPay = "";
        if (r.households.isDadase && Number(r.households.perHouseholdSaleMan) > 0) _hhPay = "세대당 분양가 " + fmtMan(r.households.perHouseholdSaleMan) + "원 × " + r.households.total + "세대 = " + fmtMan(r.saleValueMan) + "원";
        if (r.households.isDahouse) _hhPay = "세대당 보증금 " + fmtMan(r.households.perHouseholdDepositMan || 0) + "원 / 월세 " + fmtMan(r.households.perHouseholdRentMan || 0) + "원 × " + r.households.total + "세대 = 월 " + fmtMan(r.monthlyRentMan) + "원";
        if (r.parking) _hhPay += (_hhPay ? " · " : "") + "주차 — 법정 " + r.parking.parking.count + "대 · " + esc(r.parking.modeLabel) + (r.households.parkCapApplied ? " (주차 기준 세대 수 자동 조정)" : "");
        if (_hhPay) _hhL.push(_hhPay);
        if (_hsRep && _hsRep.hasResidual) _hhL.push(esc(houseResidualNote(r, fp)));
        rebuildCostBlocks.push(blkText('<div class="deck-b-box tint" id="reportHouseSummary" style="padding:5px 9px;font-size:var(--fs-sub);line-height:1.42;">' + _hhL.join("<br>") + '</div>'));
      }
      rebuildCostBlocks.push(blkText('<div class="deck-b-box gold">' + (r.includeLand
        ? '<b>토지비 포함(매수인·투자자)</b> — 토지 추정시세 ' + fmtMan(r.landEstMan) + '원과 토지대출 이자를 총사업비에 포함했습니다.<br>대상자를 주인으로 바꾸면 토지가를 빼고 보유 토지 담보대출만 반영해 비교합니다.'
        : '<b>토지비 제외(주인·기존 소유)</b> — 기존 소유 토지가 ' + fmtMan(r.landEstMan) + '원은 총사업비에서 제외하되, 보유 토지를 담보로 한 토지대출 ' + fmtMan(r.landLoanEffMan) + '원(추정시세 × ' + r.landLoanLtv + '%)은 건축자금 조달·이자에 반영했습니다.<br>' + esc(_repPL.compareText) + '.</div>')))
    } else {
      var pd = purposeDetailBlocks(purpose, r, ctx);
      for (var pi = 1; pi < pd.length; pi++) simBlocks.push(pd[pi]);
    }
    /* [2026.12.30.4] .39 — 한 흐름(대안 비교 → 사업비·수익 → 단가 근거 → 3D·층별)을 합쳐 페이지를 밀도 있게 채운다 */
    var allBlocks = simBlocks;
    if (purpose === "rebuild" && rebuildCostBlocks.length) for (var rbI = 0; rbI < rebuildCostBlocks.length; rbI++) allBlocks.push(rebuildCostBlocks[rbI]);
    pages.push({ kicker: "02 · 목적별 핵심", title: pName + " — " + (curCaseTxt || "핵심 분석"), sub: subLine, blocks: allBlocks });

    /* ③ 3D 신축 매스 + 대표 층 3D 평면 컷어웨이 + 층별 정보·수익 요약표 (철거·신축) */
    if (purpose === "rebuild" && fp) {
      var blocks3 = [];
      var cap = ctx.capture, fcap = ctx.floorCapture;
      var baseC = (S.cases || []).filter(function (c) { return c.key === inputs.caseKey; })[0] || (S.cases || [])[0] || { name: r.name };
      var img3 = cap
        ? '<div class="deck-b-img sm"><img src="' + cap + '" alt="3D 조감도"><div class="cap">3D 조감도 · ' + esc(baseC.name) + ' ' + r.floors + '층 · ' + (DeckCalc.zoneAppliesSetback(D.zone) ? "일조권 사선제한 적용" : "일조권 사선제한 미적용") + '</div></div>'
        : '<div class="deck-b-box tint">3D 조감도 캡처 없음</div>';
      var fRow = fp.rows[S.floorSel || 0] || fp.rows[0];
      var imgF = fcap
        ? '<div class="deck-b-img sm"><img src="' + fcap + '" alt="층별 정보 · 3D 단면도"><div class="cap">3D 단면도 · ' + esc(fRow.label + " · " + fRow.use + " · " + areaLabel("바닥", fRow.areaM2)) + ' · ※ 건축사 정식 설계 전 참고용 개략 배치도</div></div>'
        : '<div class="deck-b-box tint">층별 평면 캡처 없음</div>';
      blocks3.push(blkGrid2(img3, imgF));
      blocks3.push(deckFloorTableBlock(fp));
      for (var b3i = 0; b3i < blocks3.length; b3i++) allBlocks.push(blocks3[b3i]);
    }
    /* [2026.12.29.7] 리모델링 — 리모델링 전·후 3D + 층별 요약 + 법적 한도 */
    if (purpose === "remodel" && fp) {
      var blocks3r = [];
      var capA = ctx.capture, capB = ctx.captureBefore, fcapR = ctx.floorCapture;
      var imgB = capB
        ? '<div class="deck-b-img sm"><img src="' + capB + '" alt="리모델링 전 3D 매스"><div class="cap">리모델링 전 · 기존 ' + fp.existingFloors + '층</div></div>'
        : '<div class="deck-b-box tint">리모델링 전 3D 캡처 없음</div>';
      var imgA = capA
        ? '<div class="deck-b-img sm"><img src="' + capA + '" alt="리모델링 후 3D 매스"><div class="cap">리모델링 후 · 기존 ' + fp.existingFloors + '층' + (fp.addFloors > 0 ? ' + 증축 ' + fp.addFloors + '층 = ' + fp.floors + '층' : ' (증축 0층)') + '</div></div>'
        : '<div class="deck-b-box tint">리모델링 후 3D 캡처 없음</div>';
      blocks3r.push(blkGrid2(imgB, imgA));
      var fRowR = fp.rows[S.floorSel || 0] || fp.rows[0];
      if (fcapR) blocks3r.push(blkHtml('<div class="deck-b-img sm" style="max-width:340px;"><img src="' + fcapR + '" alt="층별 정보 · 3D 단면도"><div class="cap">3D 단면도 · ' + esc(fRowR.label + ' · ' + fRowR.use + ' · ' + areaLabel('바닥', fRowR.areaM2)) + (fRowR.added ? ' · 수직증축 층' : ' · 기존 층') + '</div></div>'));
      blocks3r.push(remodelFloorTableBlock(fp));
      var lgS = (r.legal || {});
      blocks3r.push(blkText('<div class="deck-b-box"><b>📜 법적 증축 한도 — 최대 ' + (lgS.maxAdd || 0) + '개층</b> (' + (lgS.common ? "공동주택" : "일반건물") + ' · 기존 ' + (lgS.existingFloors || 0) + '층)<br>' + (lgS.basis || []).map(function (t) { return esc(t); }).join("<br>") + (lgS.limits && lgS.limits.length ? '<br>' + lgS.limits.map(function (x) { return esc(x.label) + " — " + esc(x.text); }).join("<br>") : "") + '</div>'));
      for (var b3ri = 0; b3ri < blocks3r.length; b3ri++) simBlocks.push(blocks3r[b3ri]);
    }
    return { pages: pages, r: r, fp: fp };
  }

  /* ══ [2027.01.01.8] .74 8번 — `3 통합 리포트` 비교 요약 = 화면 `2 목적별 분석` 하단 `종합 대안 비교`와 1:1 동일
     · 같은 단일 데이터(comprehensiveRowsData)로 대안 | 규모 | 추가 투입·투입 현금 | 처분 시 | 보유 시 · 백만원 단위 · 색상 규칙 · S.purposes 필터
     · 신축 1·2·3 → 리모델링 → 매도 순서 · 상단에 같은 정직한 1줄 결론(comprehensiveVerdictText) ══ */
  function compareSummaryPageDef(list, results, D) {
    var targetTx = targetName(S.target);
    var blocks = [];
    var data = null;
    try { data = comprehensiveRowsData(list); } catch (eCR) { data = null; }
    if (data && data.rows && data.rows.length) {
      blocks.push(blkText('<div class="deck-b-box tint" id="reportComprehensiveVerdict">' + esc(data.verdict) + '</div>'));
      var head = '<tr><th>대안</th><th>규모</th><th class="r">추가 투입·투입 현금</th><th class="r">처분 시</th><th class="r">보유 시</th></tr>';
      var rowsHtml = data.rows.map(function (x) {
        var lbl = (x.tag ? '<b>' + esc(x.tag) + '</b> ' : '') + esc(x.name);
        /* [2027.01.01.14] .80 2·3·6번 — 리포트도 화면과 같은 overviewCellHtml 사용 · 부제 12px 로 한 단계 축소 */
        var subCss = 'color:#64748b;font-size:var(--fs-sub);';
        /* [2027.01.01.8] .74 — 리포트 표는 칸이 좁아 nowrap 금지(줄바꿈으로 A4 가로 넘침 0) */
        var repSub = '<span style="' + subCss + '">';
        return '<tr' + (x.sel ? ' class="sel"' : '') + '><td>' + lbl + '</td>' +
          '<td>' + esc(x.scale) + (x.scaleSub ? '<br>' + repSub + esc(x.scaleSub) + '</span>' : '') + '</td>' +
          '<td class="r">' + esc(x.investBig) + (x.investSub ? '<br>' + repSub + esc(x.investSub) + '</span>' : '') + '</td>' +
          '<td class="r">' + overviewCellHtml(x.disposeBig, x.disposeSub, x.disposeCls, repSub, x.disposeNote) + '</td>' +
          '<td class="r">' + overviewCellHtml(x.holdBig, x.holdSub, x.holdCls, repSub, x.holdNote) + '</td></tr>';
      }).join("");
      blocks.push(blkTable("종합 대안 비교", head, [rowsHtml], {
        note: "금액은 1억 이상 천만원 단위 짧은 표기(14억 4천) · 1천만원 미만은 그대로(157만원) · 처분 시 = 매각/분양 시 실제 순이익(매도 정산은 세후 실수령액) · 보유 시 = 보유 순수익률 · 리모델링 보유 시 수익률은 추가 투자(월세 증가분 ÷ 총 투자비) 대비"
          + (S.askMan > 0 ? " · 주인 호가 " + fmtMan(S.askMan) + "원 반영" : ""), cls: "compact deck-cmp-overview" }));
    } else {
      /* 폴백(데이터 없음) — 기존 목적별 표 */
      var rows = [];
      list.forEach(function (k) {
        var r = results[k];
        if (!r) return;
        var invest = "—", benefit = "—", rate = "—";
        if (k === "rebuild") {
          var _csPL = rebuildProfitLabels(r, rebuildSaleLabelMode(r));
          invest = fmtMan(r.totalProjectCostMan) + "원";
          benefit = (_csPL.owner ? _csPL.realNetProfitMan : r.profitMan) != null
            ? (_csPL.owner ? (_csPL.realTxt + " (" + _csPL.profitKpi + ")" + (_csPL.profitMan != null ? " · 회수 현금 " + _csPL.profitTxt : "")) : (fmtMan(r.profitMan) + "원 (개발이익)"))
            : "매각가 표본 부족";
          rate = (_csPL.roePct != null ? "ROE " + _csPL.roePct + "%" : "-") + (_csPL.marginPct != null ? " · 마진 " + _csPL.marginPct + "%" : "") + (_csPL.rentYieldPct != null ? " · 임대 실제 순수익률(세전) " + _csPL.rentYieldPct + "%" : "");
        } else if (k === "remodel") {
          invest = fmtMan(r.totalInvestMan) + "원";
          benefit = fmtMan(r.netGainMan) + "원 (순이익)" + (r.addFloors > 0 ? " · 수직증축 " + r.addFloors + "개층" : "");
          rate = (r.simpleRoiPct != null ? "투자 대비 " + r.simpleRoiPct + "%" : "-");
        } else if (k === "sell") {
          invest = "—";
          benefit = fmtMan(r.netCashMan) + "원 (실수령)";
          rate = (r.takeHomePct != null ? "실수령률 " + r.takeHomePct + "%" : "-");
        }
        rows.push('<tr><td><b>' + esc(purposeLabel(k, D)) + '</b></td><td class="r">' + invest + '</td><td class="r">' + benefit + '</td><td class="r">' + rate + '</td></tr>');
      });
      blocks.push(blkTable("목적별 투자비 · 수익 비교", '<tr><th>목적</th><th class="r">투자비 · 사업비</th><th class="r">예상 수익 · 실수령</th><th class="r">수익률</th></tr>', rows,
        { note: "같은 필지 · 같은 주인 호가 기준" + (S.askMan > 0 ? " (호가 " + fmtMan(S.askMan) + "원)" : "") }));
    }
    var labels = [], vals = [], colors = ["#1e3a5f", "#2563eb", "#c9a227"];
    list.forEach(function (k) {
      var r = results[k];
      if (!r) return;
      var v = k === "rebuild" ? (r.profitMan != null ? ((!r.includeLand && r.compareDiffMan != null) ? r.compareDiffMan : r.profitMan) : r.saleValueMan) : (k === "remodel" ? r.netGainMan : r.netCashMan);
      labels.push(purposeLabel(k, D)); vals.push(v);
    });
    if (vals.length) blocks.push(blkHtml(chartBarsSimple({ title: "목적별 수익 · 실수령 비교", labels: labels, values: vals, colors: colors, note: "만원" })));
    return { kicker: "비교 · 요약", title: "종합 대안 비교", sub: reportTargetTone() + " · " + list.length + "개 목적", blocks: blocks };
  }

  function tailPageDef(D, list, results, office, isCo) {
    var ctx = { office: office || {}, isCo: !!isCo };
    var dateStr = todayDot();
    var tailBlocks = [];
    /* ④ 결론 · 확인 사항 · 면책 */
    var tailBlocks = [];
    list.forEach(function (k) {
      if (results[k]) tailBlocks.push(blkText('<div class="deck-b-box"><b>' + esc(purposeLabel(k, D)) + '</b> — ' + esc(summarySentence(k, results[k], D)) + '</div>'));
    });
    tailBlocks.push(blkHtml('<div class="deck-b-grid2">' +
      '<div class="deck-b-box"><div class="deck-b-h">꼭 확인하세요</div><ul class="deck-b-list">' +
      '<li>이 리포트는 공개 자료와 입력 값을 바탕으로 한 <b>참고용 분석</b>입니다. 계약·세무 결정의 근거로 단독 사용하지 마세요.</li>' +
      '<li>계약 전 최신 등기부등본·건축물대장·토지이용계획확인서와 현장을 반드시 확인하세요.</li>' +
      '<li>추정시세는 비교사례·공시지가 기반 통계적 추정으로 실제 거래가와 차이가 있을 수 있습니다.</li>' +
      '<li>세금·대출·건축비·임대료는 입력 가정에 따른 추정이며, 세무사·건축사·금융기관 확인이 필요합니다.</li>' +
      '</ul></div><div class="deck-b-box"><div class="deck-b-h">자료 출처</div><ul class="deck-b-list">' +
      '<li>국토교통부 건축HUB 건축물대장(표제부·층별현황·전유부)</li>' +
      '<li>토지이음 토지이용계획·개별공시지가 · 법제처 조례</li>' +
      '<li>국토교통부 실거래가 · 한국부동산원 / 핀테이트 / 콘마켓</li>' +
      '<li>브이월드 연속지적도 · GIS건물통합정보(LT_C_BLDGINFO / LT_C_SPBD)</li>' +
      '<li>금융감독원 금융상품통합비교공시 주담대 금리</li>' +
      '<li>인터넷등기소 등기부등본 PDF(첨부 시)</li></ul></div></div>'));
    tailBlocks.push(blkText('<div class="deck-b-box navy" style="display:flex;justify-content:space-between;gap:14px;align-items:center;"><div><b>' + esc(ctx.office.officeName || "비비맵") + '</b>' + (ctx.isCo ? '' : (ctx.office.brokerName ? ' · 대표 ' + esc(ctx.office.brokerName) : '')) + (ctx.isCo ? '' : (ctx.office.regNo ? ' · 등록번호 ' + esc(ctx.office.regNo) : '')) + '</div><div style="text-align:right;font-size:var(--fs-sub);color:#cbd5e1;">' + (ctx.isCo ? '공동중개용 · 민감정보 제외' : (ctx.office.phone ? '☎ ' + esc(ctx.office.phone) : '')) + '<br>작성일 ' + dateStr + '</div></div>'));
    return { kicker: "DISCLAIMER", title: "결론 요약 · 확인 사항 · 면책", sub: "", blocks: tailBlocks };
  }

  function impactPageDef(list, results, D, opts) {
    opts = opts || {};
    var targetTx = targetName(S.target);
    var imp = buildImpact({ D: D, list: list, results: results, askMan: opts.askMan, target: normTarget(S.target) });
    var blocks = [];
    blocks.push(blkHtml('<div class="deck-impact deck-impact-' + imp.tone + '" data-impact-tone="' + imp.tone + '"><div class="deck-impact-k">FINAL MESSAGE · 핵심 결론</div><div class="deck-impact-h" id="deckImpactHeadline">' + esc(imp.headline) + '</div><div class="deck-impact-lines" id="deckImpactLines">' + imp.lines.map(function (l) { return '<div class="ln">' + esc(l) + '</div>'; }).join("") + '</div></div>'));
    blocks.push(blkHtml('<div class="deck-b-kpis">' +
      '<div class="deck-b-kpi"><div class="k">검토 관점</div><div class="v" style="font-size:15px;">' + esc(reportTargetTone()) + '</div><div class="s">' + (normTarget(S.target) === "owner" ? "토지가 제외 · 보유 토지 담보대출 반영" : "토지가(매입가) 포함") + '</div></div>' +
      '<div class="deck-b-kpi"><div class="k">주인 호가</div><div class="v">' + (opts.askMan > 0 ? esc(fmtMan(opts.askMan)) + "원" : "미입력") + '</div><div class="s">' + (opts.askMan > 0 ? "입력값으로 즉시 재계산" : "비비맵 추정시세 기준") + '</div></div>' +
      '<div class="deck-b-kpi"><div class="k">선택 목적</div><div class="v" style="font-size:var(--fs-body);">' + esc(list.map(function (k) { return purposeLabel(k, D); }).join(" · ")) + '</div><div class="s">' + list.length + '개 목적 통합 분석</div></div>' +
      '</div>'));
    blocks.push(blkText('<div class="deck-b-box tint">※ 이 결론은 공개 자료와 입력값으로 계산한 참고용 분석입니다.<br>계약·세무 결정 전 최신 원본 서류 확인이 필요합니다.</div>'));
    return { kicker: "FINAL · 임팩트 결론", title: "핵심 결론", sub: reportTargetTone() + (opts.askMan > 0 ? " · 주인 호가 " + fmtMan(opts.askMan) + "원" : ""), blocks: blocks };
  }

  function buildDeckSlides(purpose, inputs, opts) {
    opts = opts || {};
    var D = S.D;
    if (!D) return { html: "", pages: 0 };
    var isCo = S.target === "cobroker";
    var office = D.office || {};
    var list = (opts.purposes && opts.purposes.length) ? opts.purposes.slice() : ((S.purposes && S.purposes.length) ? S.purposes.slice() : [purpose || S.purpose]);
    list = list.filter(function (k) { return !!k; });
    if (!list.length) return { html: "", pages: 0 };
    var inputsMap = opts.inputsMap || null;
    var wantAsk = (opts.askMan != null) ? Math.max(0, Number(opts.askMan) || 0) : Math.max(0, Number(S.askMan) || 0);
    function insOf(k) {
      var o = inputsMap ? (inputsMap[k] || {}) : ((k === purpose && inputs) ? inputs : inp(k));
      if (o && typeof o === "object") o._askMan = wantAsk;
      return o || {};
    }
    var targetTx = targetName(S.target);
    var dateStr = todayDot();
    var pagesDef = [];
    var results = {};

    /* 01 물건 소개 — 위치 지도 + 외부 사진(로드뷰) 나란히 */
    pagesDef.push(introPageDef(D, opts));
    /* 02 물건 개요 */
    pagesDef.push({ kicker: "02 · 물건 개요", title: "물건 한눈에 보기", sub: D.address || "", blocks: deckObjBlocks(D) });

    /* 목적별 핵심 분석 — 체크된 목적만 */
    var shared = { D: D, targetTx: targetTx, isCo: isCo, office: office };
    list.forEach(function (k) {
      var sec = purposePagesDefs(k, insOf(k), opts, shared);
      if (sec.r) results[k] = sec.r;
      sec.pages.forEach(function (pg) { pagesDef.push(pg); });
    });

    /* 복수 목적 비교 요약 (2개 이상) */
    if (list.length >= 2) pagesDef.push(compareSummaryPageDef(list, results, D));

    /* 결론 요약 · 확인 사항 · 면책 */
    pagesDef.push(tailPageDef(D, list, results, office, isCo));
    /* 마지막 페이지 — 임팩트 문구 */
    pagesDef.push(impactPageDef(list, results, D, { askMan: wantAsk }));

    /* 측정 → 자동 분할 */
    var momo = measureHost();
    var pages;
    try { pages = paginatePages(pagesDef, momo); } finally { try { var mh = document.getElementById("deckMeasureHost"); if (mh) mh.remove(); } catch (e) {} }
    var total = pages.length + 1; /* 표지 포함 */
    var footLeft = "비비맵 사업성 분석 리포트 · " + deckOfficeLine({ office: office, isCo: isCo }) + " · " + dateStr;
    var slideHtml = [];
    var badges = list.map(function (k) { return purposeIcon(k) + " " + purposeLabel(k, D); });
    var coverKpis = results[list[0]] ? purposeKpis(list[0], results[list[0]]) : [];
    var coverHeadline = coverKpis[0] ? (coverKpis[0].k + " " + coverKpis[0].v) : "";
    var coverLine = coverKpis.map(function (x) { return x.k + " " + x.v; }).join(" · ");
    slideHtml.push(coverSlideHtml({
      kicker: "비비맵 · 사업성 검토 제안서", date: dateStr, purpose: purposeLabel(list[0], D), pIcon: purposeIcon(list[0]), target: reportTargetTone(), isCo: isCo,
      badges: badges,
      address: D.address || "물건 분석 리포트", road: D.roadAddress || "",
      kpiLine: coverLine,
      meta: [
        { k: "물건 유형", v: (D.propKind || "-") + " · " + (feasibilityTypeOf(D) === "A" ? "A 토지" : "B 통건물") },
        { k: "대지 / 용도지역", v: areaLabel("대지", D.landAreaM2) + " · " + (D.zone || "-") },
        { k: "비비맵 추정시세", v: D.estTotalMan > 0 ? fmtMan(D.estTotalMan) + "원" : "산정 전" },
        { k: "주인 호가", v: wantAsk > 0 ? fmtMan(wantAsk) + "원" : "미입력 (추정시세 기준)" },
        { k: "선택 목적", v: list.map(function (k) { return purposeLabel(k, D); }).join(" · ") },
        { k: "검토 관점", v: reportTargetTone() },
      ],
      office: office, page: "01 / " + pad2(total), foot: footLeft,
    }));
    var n = 1;
    pages.forEach(function (pg) {
      n += 1;
      slideHtml.push('<section class="deck-slide" data-deck-slide="' + n + '"><div class="deck-slide-inner">' +
        '<div class="deck-slide-head"><div class="hl"><span class="deck-slide-kicker">' + esc(pg.kicker) + '</span><h2>' + esc(pg.title) + (pg.sub ? '<small>' + esc(shorten(pg.sub, 40)) + '</small>' : '') + '</h2></div>' +
        '<div class="hr">' + pad2(n) + '<span>/ ' + pad2(total) + '</span></div></div>' +
        '<div class="deck-slide-body">' + pg.blocks.join("") + '</div>' +
        '<div class="deck-slide-foot"><span>' + esc(footLeft) + '</span><span>' + esc("참고용 · 계약 전 원본 확인") + ' · ' + pad2(n) + ' / ' + pad2(total) + '</span></div>' +
        '</div></section>');
    });
    return { html: slideHtml.join(""), pages: total };
  }

  function summarySentence(purpose, r, D) {
    if (purpose === "rebuild") {
      /* [2027.01.01.3] .69 — 주인(!includeLand): 매각 후 회수 현금 + 실제 순이익(땅값 차감), 매수인: 기존 개발이익 문장 그대로 */
      var _ssPL = rebuildProfitLabels(r, rebuildSaleLabelMode(r));
      var _ssProfit = _ssPL.owner
        ? (r.profitMan != null ? ", " + _ssPL.profitKpi + " " + _ssPL.realTxt + "(땅값 차감, 매도 정산 " + _ssPL.sellNowTxt + " 대비)" + (_ssPL.marginPct != null ? ", 마진 " + _ssPL.marginPct + "% · ROE " + (_ssPL.roePct != null ? _ssPL.roePct + "%" : "-") : "") + ", 회수 현금 " + fmtMan(r.profitMan) + "원(땅값 차감 전)" : "")
        : (r.profitMan != null ? ", 개발이익 " + fmtMan(r.profitMan) + "원(ROE " + (_ssPL.roePct != null ? _ssPL.roePct + "%" : "-") + " · 마진 " + (_ssPL.marginPct != null ? _ssPL.marginPct + "%" : "-") + ")" : "");
      return D.address + " — " + r.name + " " + r.floors + "층(" + areaLabel("연면적", r.gfaM2) + ") 신축 시 총사업비 " + fmtMan(r.totalProjectCostMan) + "원" + (_ssPL.owner ? "(토지 제외)" : "") + ", 예상 매각가 " + (r.saleValueMan > 0 ? fmtMan(r.saleValueMan) + "원" : "표본 부족") + _ssProfit + "." + ((r.households && r.households.total) ? (" " + r.households.total + "세대(" + areaLabel("전용", r.households.exclM2) + " · " + (r.households.autoFit ? "자동 맞춤 평형" : r.households.typeName) + ").") : "") + (r.parking ? " 법정 주차 " + r.parking.parking.count + "대 · " + r.parking.modeLabel + " 배치." : "") + " 주변 시세·건축비 기본값으로 산정한 참고치입니다.";
    }
    if (purpose === "remodel") return D.address + " — 수리비 " + fmtMan(r.repairMan) + "원" + (r.addFloors > 0 ? " + 수직증축 " + r.addFloors + "개층 " + fmtMan(r.extensionMan) + "원" : "") + "(대출이자 포함 총 투자비 " + fmtMan(r.totalInvestMan) + "원) 투자 시 가치 변화 " + r.valueGainTxt + ", 월세 " + fmtMan(r.rentBeforeMan) + "→" + fmtMan(r.rentAfterMan) + "원, 순이익 " + fmtMan(r.netGainMan) + "원(투자 대비 " + (r.simpleRoiPct != null ? r.simpleRoiPct + "%" : "-") + "). 법적 증축 한도 최대 " + ((r.legal && r.legal.maxAdd) || 0) + "개층 — " + ((r.legal && r.legal.shortBasis) || "");
    if (purpose === "buyhold") return D.address + " — 매입가 " + fmtMan(r.priceMan) + "원 기준 총 투입 현금 " + fmtMan(r.equityMan) + "원, NOI " + fmtMan(r.noiMan) + "원, 연 임대수익률 " + (r.capRatePct != null ? r.capRatePct + "%" : "-") + ", 자기자본 수익률 " + (r.cashOnCashPct != null ? r.cashOnCashPct + "%" : "-") + ", 월 현금흐름 " + fmtMan(r.monthlyCashFlowMan) + "원입니다.";
    if (purpose === "flip") return D.address + " — 매입 " + fmtMan(r.buyPriceMan) + "원 → 매도 " + fmtMan(r.sellPriceMan) + "원(" + r.holdMonths + "개월) 시 취득세·중개보수·이자·양도세 등 " + fmtMan(r.totalCostsMan) + "원 차감 후 세후 순이익 " + fmtMan(r.netProfitMan) + "원(수익률 " + (r.roiPct != null ? r.roiPct + "%" : "-") + "), 손익분기 매도가 " + (r.breakevenSaleMan != null ? fmtMan(r.breakevenSaleMan) + "원" : "-") + "입니다.";
    if (purpose === "live") return D.address + " — 매입가 " + fmtMan(r.priceMan) + "원 기준 총 필요 현금 " + fmtMan(r.totalCashMan) + "원, 대출 한도 " + fmtMan(r.loanLimitMan) + "원(LTV·DSR), 월 원리금 " + fmtMan(r.monthlyPayMan) + "원, 월 총 주거비 " + fmtMan(r.monthlyHousingMan) + "원입니다.";
    if (purpose === "startup") return D.address + " — 초기 투자금 " + fmtMan(r.initialInvestMan) + "원, 월 고정비 " + fmtMan(r.fixedMonthlyMan) + "원 기준 월 손익분기 매출 " + fmtMan(r.breakevenMonthlyMan) + "원(하루 " + r.breakevenCustomersDay + "명 · 일 " + fmtMan(r.breakevenDailyMan) + "원), 목표 매출 시 월 이익 " + fmtMan(r.monthlyProfitMan) + "원입니다.";
    if (purpose === "sell") return D.address + " — 매도가 " + fmtMan(r.salePriceMan) + "원(취득가액 " + fmtMan(r.acqPriceMan) + "원 · " + r.acqLabel + (r.acqNote ? ", " + r.acqNote : "") + ")에서 양도세 " + fmtMan(r.transferTaxMan) + "원·중개보수 " + fmtMan(r.brokerFeeMan) + "원·대출 상환 " + fmtMan(r.loanBalanceMan) + "원 차감 후 실수령 현금 " + fmtMan(r.netCashMan) + "원(매도가의 " + (r.takeHomePct != null ? r.takeHomePct + "%" : "-") + ")입니다.";
    return "";
  }
  function coverSlideHtml(o) {
    var o2 = o || {};
    var off = o2.office || {};
    var meta = (o2.meta || []).map(function (m) {
      return '<div class="c"><div class="k">' + esc(m.k) + '</div><div class="v">' + esc(m.v) + '</div></div>';
    }).join("");
    return '<section class="deck-slide cover" data-deck-slide="1"><div class="deck-slide-inner">' +
      '<div class="deck-cover-top"><span class="brand"><i>BB</i> 비비맵 · 매물분석</span><span>' + esc(o2.kicker || "ANALYSIS REPORT") + ' · ' + esc(o2.page || "") + '</span></div>' +
      '<div class="deck-cover-badges">' + ((o2.badges && o2.badges.length) ? o2.badges.map(function (b) { return '<span class="deck-cover-badge gold">' + esc(b) + '</span>'; }).join("") : ('<span class="deck-cover-badge gold">' + esc(o2.pIcon + " " + o2.purpose) + '</span>')) +
      '<span class="deck-cover-badge">📌 ' + esc(o2.target) + '</span>' + (o2.isCo ? '<span class="deck-cover-badge">🔒 공동중개 · 민감정보 숨김</span>' : '') +
      '<span class="deck-cover-badge">📄 A4 가로 · 자동 페이지 분할</span></div>' +
      '<h1>' + esc(shorten(o2.address || "물건 분석 리포트", 46)) + '</h1>' +
      (o2.road ? '<div class="deck-cover-sub">' + esc(o2.road) + '</div>' : '') +
      (o2.kpiLine ? '<div class="deck-cover-kpi">' + esc(o2.kpiLine) + '</div>' : '') +
      '<div class="deck-cover-rule"></div><div class="deck-cover-grid">' + meta + '</div>' +
      '<div class="deck-cover-bottom"><div class="deck-cover-office"><b>' + esc(off.officeName || "비비맵") + '</b>' + (o2.isCo ? "" : (off.brokerName ? ' · 대표 ' + esc(off.brokerName) : '')) + (o2.isCo || !off.regNo ? '' : '<br>등록번호 ' + esc(off.regNo)) + (o2.isCo ? '' : (off.addr ? '<br>' + esc(off.addr) : '')) + (o2.isCo ? '' : (off.phone ? ' · ☎ ' + esc(off.phone) : '')) + '</div>' +
      '<div class="deck-cover-date">작성일<b>' + esc(o2.date || todayDot()) + '</b>참고용 · 계약 전 원본 확인</div></div></div></section>';
  }

  /* ── 3단계 미리보기 · 인쇄 ── */
  function renderStep3() {
    if (S.preview.busy) return '<div class="deck-step deck-preview-step" data-deck-step="3">' + stepbarHtml(3) + '<div class="deck-loading">📄 목적별 분석을 하나의 통합 사업성 분석 리포트로 묶는 중… 위치 지도·로드뷰·3D 매스 캡처와 차트를 넣고 페이지를 자동으로 나누고 있어요.</div></div>';
    if (S.preview.err) return '<div class="deck-step deck-preview-step" data-deck-step="3">' + stepbarHtml(3) + '<div class="deck-loading err">리포트를 만들지 못했어요: ' + esc(S.preview.err) + '</div></div>';
    var list = (S.purposes && S.purposes.length) ? S.purposes : [S.purpose];
    var names = list.map(function (k) { return purposeIcon(k) + " " + purposeLabel(k, S.D); }).join(" · ");
    return '<div class="deck-step deck-preview-step" data-deck-step="3">' +
      stepbarHtml(3) +
      '<div class="deck-preview-tools no-print">' +
        '<span class="deck-p2-title"><span class="ico">📊</span><div><h3>사업성 분석 통합 리포트 미리보기 ' + tipBtnHtml("previewNote", "미리보기·인쇄 안내 보기") + '</h3><div class="sub" id="deckPreviewSub">A4 가로 297×210mm · 총 ' + S.preview.pages + '장 · 자동 페이지 분할(넘침 0) · ' + esc(targetName(S.target)) + (S.askMan > 0 ? ' · 주인 호가 ' + fmtMan(S.askMan) + '원' : '') + '</div></div></span>' +
        '<span class="sp" style="margin-left:auto;"></span>' +
        '<span class="deck-badge blue">' + esc(names) + '</span>' +
        '<span class="deck-badge blue">Pretendard · 딥 네이비 컨설팅 덱</span>' +
      '</div>' +
      '<div class="deck-slides-scroll" id="deckSlidesScroll"><div class="deck-slides" id="deckSlides">' + S.preview.slidesHtml + '</div></div>' +
      '</div>';
  }

  /* ── [2026.12.30.2] 37번 — 리포트 물건 소개용 정적 지도(서버 프록시 → data URL) · 로드뷰 캡처 ── */
  function deckLatLng() {
    var p = S.p || {};
    var lat = Number(p.lat || (p.place && p.place.lat));
    var lng = Number(p.lng || (p.place && p.place.lng));
    if (!isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) return null;
    return { lat: lat, lng: lng };
  }
  function fetchStaticMapDataUrl() {
    var ll = deckLatLng();
    if (!ll) return Promise.resolve(null);
    var url = "/api/parcel_static_map?lat=" + encodeURIComponent(ll.lat) + "&lng=" + encodeURIComponent(ll.lng) + "&w=720&h=460&level=3&z=17" + (pnuOf() ? "&pnu=" + encodeURIComponent(pnuOf()) : "");
    return fetch(url, { credentials: "same-origin" }).then(function (r) {
      if (!r || !r.ok) return null;
      var ct = (r.headers.get("Content-Type") || "").toLowerCase();
      if (ct.indexOf("image") < 0) return null;
      return r.blob();
    }).then(function (b) {
      if (!b) return null;
      return new Promise(function (resolve) {
        try {
          var fr = new FileReader();
          fr.onload = function () { resolve(String(fr.result || "") || null); };
          fr.onerror = function () { resolve(null); };
          fr.readAsDataURL(b);
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  /* ── [2026.12.30.3] 38번 — 카카오 로드뷰 위젯을 '01 물건 소개' 슬라이드에 직접 마운트 ──
     이전 캔버스 캡처(canvas.toDataURL)는 외부 타일 CORS(SecurityError)로 항상 null 이 되어 '현장 로드뷰 미제공 필지'로 떨어졌다.
     이제 카카오 약관대로 캡처·저장 없이 위젯(new kakao.maps.Roadview)만 표시한다. */
  var RV_RADII = [150, 300, 600, 1000];
  function deckRoadviewSlot() {
    try { return document.querySelector("#deckSlides [data-intro-roadview=\"slot\"]"); } catch (e) { return null; }
  }
  function destroyDeckRoadview() {
    var rv = S._rv;
    S._rv = null;
    if (!rv) return;
    rv.dead = true;
    try { if (rv.timer) clearTimeout(rv.timer); } catch (e) {}
    try { if (rv.retry) clearTimeout(rv.retry); } catch (e) {}
    try { if (rv.ro) rv.ro.disconnect(); } catch (e) {}
    try { if (rv.widget) rv.widget.innerHTML = ""; } catch (e) {}
  }
  function deckRvSetState(slot, state, msg) {
    if (!slot) return;
    try { slot.dataset.rvState = state; } catch (e) {}
    var card = slot.querySelector("[data-intro-roadview=\"widget\"]");
    var ph = slot.querySelector("[data-intro-roadview=\"placeholder\"]");
    var msgEl = slot.querySelector("[data-deck-rv-msg=\"1\"]");
    if (state === "ok") {
      if (card) card.hidden = false;
      if (ph) ph.hidden = true;
      if (msgEl) msgEl.hidden = true;
    } else if (state === "none") {
      if (card) card.hidden = true;
      if (ph) ph.hidden = false;
      if (msgEl) msgEl.hidden = true;
    } else {
      if (card) card.hidden = false;
      if (ph) ph.hidden = true;
      if (msgEl) { msgEl.hidden = false; if (msg) msgEl.textContent = msg; }
    }
  }
  function mountDeckRoadview() {
    if (!S.open || S.step !== 3 || !S.preview || !S.preview.ready) return;
    var slot = deckRoadviewSlot();
    if (!slot) return;
    var widgetEl = slot.querySelector("[data-deck-roadview-widget=\"1\"]");
    if (!widgetEl) return;
    if (S._rv && S._rv.widget === widgetEl && !S._rv.dead) {
      try { if (S._rv.instance && typeof S._rv.instance.relayout === "function") S._rv.instance.relayout(); } catch (e0) {}
      return;
    }
    destroyDeckRoadview();
    var ll = deckLatLng();
    if (!ll) { deckRvSetState(slot, "none"); return; }
    var rvKey = ll.lat + "," + ll.lng;
    /* 같은 슬롯에서 이미 '없음/오류'로 끝난 좌표는 다시 탐색하지 않는다(재렌더가 아니면 슬롯 자체가 새로 생김) */
    if (slot.dataset.rvDone === rvKey) return;
    var markDone = function () { try { slot.dataset.rvDone = rvKey; } catch (eMd) {} };
    if (!(global.kakao && global.kakao.maps && typeof global.kakao.maps.Roadview === "function" && typeof global.kakao.maps.RoadviewClient === "function")) {
      markDone();
      deckRvSetState(slot, "error", "카카오 로드뷰를 불러오지 못했어요. 지도를 불러온 뒤 다시 열어 주세요.");
      return;
    }
    var rv = { dead: false, widget: widgetEl, instance: null, timer: null, retry: null, ro: null, panoId: null, radius: null };
    S._rv = rv;
    deckRvSetState(slot, "loading", "🛣️ 현장 로드뷰를 불러오는 중…");
    var pos, client;
    try {
      pos = new kakao.maps.LatLng(ll.lat, ll.lng);
      client = new kakao.maps.RoadviewClient();
    } catch (e1) { markDone(); deckRvSetState(slot, "error", "카카오 로드뷰를 불러오지 못했어요."); return; }
    var alive = function () {
      return !rv.dead && S._rv === rv && S.open && S.step === 3 && document.body.contains(widgetEl);
    };
    var finishErr = function () {
      if (!alive()) return;
      if (slot.dataset.rvState !== "loading") return;
      deckRvSetState(slot, "error", "로드뷰를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.");
      markDone();
      destroyDeckRoadview();
    };
    rv.timer = setTimeout(function () { finishErr(); }, 9000);
    var showPano = function (panoId, radius) {
      try { clearTimeout(rv.timer); } catch (e) {}
      if (!alive()) return;
      var inst;
      try {
        inst = new kakao.maps.Roadview(widgetEl);
        rv.instance = inst;
        rv.panoId = panoId; rv.radius = radius;
        try {
          if (global.kakao.maps.event && typeof kakao.maps.event.addListener === "function") {
            kakao.maps.event.addListener(inst, "init", function () { try { if (typeof inst.relayout === "function") inst.relayout(); } catch (eA) {} });
            kakao.maps.event.addListener(inst, "panoid_changed", function () { try { if (typeof inst.relayout === "function") inst.relayout(); } catch (eB) {} });
          }
        } catch (eEv) {}
        inst.setPanoId(panoId, pos);
      } catch (e3) { markDone(); deckRvSetState(slot, "error", "로드뷰를 표시하지 못했어요."); destroyDeckRoadview(); return; }
      deckRvSetState(slot, "ok");
      /* 슬라이드 transform: scale() 안에서도 캔버스가 컨테이너 크기에 맞도록 relayout 보정 + 크기 변화 감시 */
      try {
        var relayout = function () { try { if (rv.instance && typeof rv.instance.relayout === "function") rv.instance.relayout(); } catch (e) {} };
        if (global.ResizeObserver) {
          rv.ro = new ResizeObserver(function () { if (rv.retry) clearTimeout(rv.retry); rv.retry = setTimeout(relayout, 80); });
          rv.ro.observe(widgetEl);
        }
        rv.retry = setTimeout(relayout, 120);
      } catch (e4) {}
    };
    var tryRadius = function (idx) {
      if (!alive()) return;
      if (idx >= RV_RADII.length) {
        try { clearTimeout(rv.timer); } catch (e) {}
        if (alive()) { deckRvSetState(slot, "none"); markDone(); destroyDeckRoadview(); }
        return;
      }
      var called = false;
      var guard = setTimeout(function () { if (called) return; called = true; finishErr(); }, 5000);
      try {
        client.getNearestPanoId(pos, RV_RADII[idx], function (panoId) {
          if (called) return; called = true;
          try { clearTimeout(guard); } catch (e) {}
          if (!alive()) return;
          if (panoId) { showPano(panoId, RV_RADII[idx]); return; }
          tryRadius(idx + 1);
        });
      } catch (e2) { try { clearTimeout(guard); } catch (e3) {} finishErr(); }
    };
    tryRadius(0);
  }
  /* ── [2026.12.30.3] 38번 — 리포트 미리보기(화면 전용) 폰 폭 자동 맞춤 ──
     슬라이드는 A4 가로 1122×794px 고정. 화면 미리보기에서만 컨테이너 폭에 맞춰 transform: scale() 로 줄이고,
     래퍼 폭·음수 margin-bottom 으로 가로 스크롤 0 · 세로 간격 정상. 인쇄(@media print)는 CSS !important 로 원본 A4 유지. */
  var DECK_SLIDE_W = 1122, DECK_SLIDE_H = 794, DECK_SCALE_GAP = 14;
  function fitDeckSlides() {
    if (!S.open || S.step !== 3 || !S.preview || !S.preview.ready) return;
    var scroll = document.getElementById("deckSlidesScroll");
    var wrap = document.getElementById("deckSlides");
    if (!scroll || !wrap) return;
    var cs = null;
    try { cs = global.getComputedStyle(scroll); } catch (e) {}
    var padL = cs ? (parseFloat(cs.paddingLeft) || 0) : 0;
    var padR = cs ? (parseFloat(cs.paddingRight) || 0) : 0;
    var avail = scroll.clientWidth - padL - padR;
    if (!(avail > 0)) return;
    S._fitW = scroll.clientWidth;
    var scale = (avail >= DECK_SLIDE_W) ? 1 : (Math.floor((avail / DECK_SLIDE_W) * 10000) / 10000);
    if (!(scale > 0)) scale = 1;
    if (scale > 1) scale = 1;
    var slides = wrap.querySelectorAll(".deck-slide");
    try { wrap.style.setProperty("--deck-scale", String(scale)); } catch (e1) {}
    if (scale < 1) {
      wrap.style.width = Math.max(1, Math.floor(DECK_SLIDE_W * scale)) + "px";
      wrap.style.minWidth = "0";
      wrap.style.alignItems = "flex-start";
      wrap.style.gap = DECK_SCALE_GAP + "px";
    } else {
      wrap.style.width = "";
      wrap.style.minWidth = "";
      wrap.style.alignItems = "";
      wrap.style.gap = "";
    }
    var mb = (scale < 1) ? ((DECK_SLIDE_H * (scale - 1)).toFixed(2) + "px") : "0px";
    for (var i = 0; i < slides.length; i++) {
      var sl = slides[i];
      sl.style.transformOrigin = "top left";
      sl.style.transform = "scale(" + scale + ")";
      sl.style.marginBottom = mb;
    }
    S._fit = { scale: scale, avail: avail };
  }
  function scheduleDeckPreviewFit(delay) {
    if (!S.open || S.step !== 3) return;
    try { if (S._fitRaf && global.cancelAnimationFrame) global.cancelAnimationFrame(S._fitRaf); } catch (e) {}
    try { if (S._fitTimer) clearTimeout(S._fitTimer); } catch (e) {}
    S._fitRaf = 0;
    var run = function () {
      S._fitRaf = 0;
      try { fitDeckSlides(); } catch (e1) {}
      try { mountDeckRoadview(); } catch (e2) {}
    };
    try {
      if (global.requestAnimationFrame) S._fitRaf = global.requestAnimationFrame(run);
      else run();
    } catch (e3) { run(); }
    S._fitTimer = setTimeout(run, (delay == null ? 140 : delay));
  }
  function observeDeckPreviewWidth() {
    try {
      var sc = document.getElementById("deckSlidesScroll");
      if (S._previewRO) { try { S._previewRO.disconnect(); } catch (e0) {} S._previewRO = null; }
      if (sc && global.ResizeObserver) {
        S._previewRO = new ResizeObserver(function () {
          try {
            var sc2 = document.getElementById("deckSlidesScroll");
            if (sc2 && sc2.clientWidth !== S._fitW) scheduleDeckPreviewFit(0);
          } catch (e1) {}
        });
        S._previewRO.observe(sc);
      }
    } catch (e) {}
  }
  function teardownDeckPreview() {
    destroyDeckRoadview();
    try { if (S._previewRO) { S._previewRO.disconnect(); S._previewRO = null; } } catch (e) {}
    try { if (S._fitRaf && global.cancelAnimationFrame) global.cancelAnimationFrame(S._fitRaf); } catch (e) {}
    try { if (S._fitTimer) clearTimeout(S._fitTimer); } catch (e) {}
    S._fitRaf = 0; S._fitTimer = 0; S._fitW = 0; S._fit = null;
  }
  /* 3D 뷰어(현재 S.purpose) 캡처 — 데이터·엔진 준비를 잠깐 기다린 뒤 캡처. 로드뷰·지도와 병행한다 */
  function captureCurrent3D() {
    return new Promise(function (resolve) {
      var out = { capture: null, captureBefore: null, floorCapture: null };
      if (!S.viewer) { resolve(out); return; }
      var settled = false;
      var done = function () { if (settled) return; settled = true; resolve(out); };
      var afterReady = function () {
        try {
          if (S.purpose === "remodel") {
            var back = S.remodelView || "after";
            try { S.remodelView = "after"; if (S.viewer.updateProps) S.viewer.updateProps(); } catch (e1) {}
            setTimeout(function () {
              try { out.capture = captureViewer(); } catch (e2) {}
              try { S.remodelView = "before"; if (S.viewer.updateProps) S.viewer.updateProps(); } catch (e3) {}
              setTimeout(function () {
                try { out.captureBefore = captureViewer(); } catch (e4) {}
                try { S.remodelView = back; if (S.viewer.updateProps) S.viewer.updateProps(); } catch (e5) {}
                try { if (S.floorViewer && typeof S.floorViewer.capture === "function") out.floorCapture = S.floorViewer.capture(); } catch (e6) {}
                done();
              }, 260);
            }, 220);
          } else {
            setTimeout(function () {
              try { out.capture = captureViewer(); } catch (e7) {}
              try { if (S.floorViewer && typeof S.floorViewer.capture === "function") out.floorCapture = S.floorViewer.capture(); } catch (e8) {}
              done();
            }, 220);
          }
        } catch (e) { done(); }
      };
      try {
        Promise.resolve(S.viewer.dataPromise).then(function () {
          setTimeout(function () {
            try {
              var eng = ensureThreeLoaded();
              Promise.resolve(eng).then(function () { setTimeout(afterReady, 200); }).catch(function () { afterReady(); });
            } catch (e9) { afterReady(); }
            var fb = setTimeout(function () { if (!settled) afterReady(); }, 900);
          }, 160);
        }).catch(function () { setTimeout(afterReady, 220); });
      } catch (e) { setTimeout(afterReady, 220); }
      setTimeout(function () { if (!settled) done(); }, 3400);
    });
  }

  /* [2026.12.30.7] .42 — 16번: 3단계 주인 호가(선택) 변경 → 슬라이드 재조립(입력 포커스 유지) */
  function rebuildSlidesForAsk() {
    if (!S.D || !S.preview || !S.preview.ready) return;
    var list = (S.purposes && S.purposes.length) ? S.purposes.slice() : [S.purpose];
    var activePurpose = (list.indexOf(S.purpose) >= 0) ? S.purpose : list[0];
    try {
      var out = buildDeckSlides(activePurpose, S.inputs[activePurpose] || {}, {
        purposes: list, caps: S.preview.caps || {}, mapImage: (S.preview.introMedia && S.preview.introMedia.mapImage) || null,
        activePurpose: activePurpose, askMan: (S.askMan > 0 ? S.askMan : 0),
      });
      S.preview.slidesHtml = out.html; S.preview.pages = out.pages;
      var host = document.getElementById("deckSlides");
      if (host) host.innerHTML = out.html;
      try {
        var resMap = {};
        list.forEach(function (k) { resMap[k] = resultFor(k, inp(k)); });
        S.preview.impact = buildImpact({ D: S.D, list: list, results: resMap, askMan: S.askMan, target: normTarget(S.target) });
      } catch (eI) {}
      var sub = document.getElementById("deckPreviewSub");
      if (sub) sub.textContent = "A4 가로 297×210mm · 총 " + S.preview.pages + "장 · 자동 페이지 분할(넘침 0) · " + targetName(S.target) + (S.askMan > 0 ? " · 주인 호가 " + fmtMan(S.askMan) + "원" : "");
      postCheckSlides();
      try { scheduleDeckPreviewFit(); } catch (eF) {}
    } catch (e) {}
  }
  function scheduleAskRebuild() {
    if (!S.preview || !S.preview.ready) return;
    if (S._askTimer) clearTimeout(S._askTimer);
    S._askTimer = setTimeout(function () { S._askTimer = 0; rebuildSlidesForAsk(); }, 350);
  }

  function buildPreviewAndShow() {
    if (!S.D || !(S.purposes || []).length) return;
    var list = S.purposes.slice();
    var activePurpose = (list.indexOf(S.purpose) >= 0) ? S.purpose : list[0];
    /* [2026.12.30.3] 38번 — 로드뷰는 캡처하지 않고 슬라이드 렌더 뒤 위젯을 직접 마운트한다(정적 지도만 data URL) */
    var mediaP = fetchStaticMapDataUrl().then(function (u) {
      return { mapImage: u || null };
    }).catch(function () { return { mapImage: null }; });
    var capsP = (function () {
      var acc = {};
      var chain = Promise.resolve(acc);
      list.forEach(function (pp) {
        if (pp !== "rebuild" && pp !== "remodel") return;
        chain = chain.then(function () {
          S.purpose = pp;
          if (!S.inputs[pp] && S.D) { try { initPurpose(pp); } catch (eI) {} }
          try { render(); } catch (eR) {}
          return new Promise(function (res) { setTimeout(res, 90); }).then(function () {
            return captureCurrent3D();
          }).then(function (c) { acc[pp] = c || {}; return acc; });
        });
      });
      return chain;
    })();
    Promise.all([mediaP, capsP]).then(function (res) {
      var media = res[0] || {};
      var caps = res[1] || {};
      S.purpose = activePurpose;
      S.step = 3;
      S.preview = { busy: true, ready: false, slidesHtml: "", err: "", capture: null, captureBefore: null, floorCapture: null, pages: 0, introMedia: media, caps: caps };
      render(true);
      try {
        var out = buildDeckSlides(activePurpose, S.inputs[activePurpose] || {}, {
          purposes: list, caps: caps, mapImage: media.mapImage,
          activePurpose: activePurpose, askMan: (S.askMan > 0 ? S.askMan : 0),
        });
        S.preview.busy = false; S.preview.ready = true; S.preview.slidesHtml = out.html; S.preview.pages = out.pages;
        S.preview.impact = (function () {
          try {
            var resMap = {};
            list.forEach(function (k) { resMap[k] = resultFor(k, inp(k)); });
            return buildImpact({ D: S.D, list: list, results: resMap, askMan: S.askMan, target: normTarget(S.target) });
          } catch (eI2) { return null; }
        })();
        render();
        postCheckSlides();
      } catch (e) {
        S.preview.busy = false; S.preview.err = String((e && e.message) || e);
        render();
      }
    });
  }

  function postCheckSlides() {
    /* 안전 점검 — 분할 뒤 넘침이 있으면 콘솔 경고(테스트는 DOM 으로 어설션) */
    try {
      var slides = document.querySelectorAll("#deckSlides .deck-slide");
      var bad = [];
      slides.forEach(function (sl) {
        if (sl.scrollHeight > sl.clientHeight + 2) bad.push("slide " + sl.dataset.deckSlide);
        var body = sl.querySelector(".deck-slide-body");
        if (body && body.scrollHeight > body.clientHeight + 2) bad.push("body " + sl.dataset.deckSlide);
      });
      S.preview.overflow = bad;
      if (bad.length) { try { console.warn("[DeckUI] overflow", bad); } catch (e) {} }
    } catch (e) {}
  }

  function deckPrintEnsurePageStyle() {
    if (document.getElementById("deckPrintPageStyle")) return;
    var st = document.createElement("style");
    st.id = "deckPrintPageStyle";
    st.textContent = "@page { size: A4 landscape; margin: 0; }";
    document.head.appendChild(st);
  }
  function deckPrintCleanup() {
    try { document.documentElement.classList.remove("deck-print-mode"); } catch (e) {}
    try { var s = document.getElementById("deckPrintPageStyle"); if (s) s.remove(); } catch (e) {}
  }
  function deckPrint() {
    if (!S.preview.ready) return;
    var prevTitle = document.title;
    var safe = String((S.D && S.D.address) || "물건").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 40);
    var _fnPurp = ((S.purposes && S.purposes.length) ? S.purposes : [S.purpose]).map(function (k) { return purposeLabel(k, S.D); }).join("·").replace(/[\\/:*?"<>|]/g, "");
    document.title = "비비맵 사업성분석_" + _fnPurp + "_" + safe;
    try {
      document.documentElement.classList.remove("report-print-mode", "ledger-print-mode");
      deckPrintEnsurePageStyle();
      document.documentElement.classList.add("deck-print-mode");
    } catch (e) {}
    var cleaned = false;
    var cleanup = function () { if (cleaned) return; cleaned = true; deckPrintCleanup(); };
    try { window.addEventListener("afterprint", cleanup, { once: true }); } catch (e) {}
    try { window.print(); } catch (e) { cleanup(); }
    setTimeout(cleanup, 1500);
    setTimeout(function () { try { document.title = prevTitle; } catch (e) {} }, 800);
  }

  /* ── 초기화 ── */
  function init() {
    ensureGlobalBindings();
    /* [2026.12.30.3] 38번 — 창 리사이즈·기기 회전 시 미리보기 폭 맞춤 재계산 */
    try {
      if (global.addEventListener) {
        global.addEventListener("resize", function () { try { scheduleDeckPreviewFit(0); } catch (e) {} });
        global.addEventListener("orientationchange", function () { try { setTimeout(function () { scheduleDeckPreviewFit(0); }, 120); } catch (e) {} });
      }
    } catch (e) {}
  }
  /* [2026.12.29.5] 10번 — 폰 뒤로가기(popstate)로 전체 보기만 닫히고 분석 모달은 유지.
     common_modal.js 는 DOMContentLoaded 때 popstate 리스너를 등록하므로,
     그보다 먼저(스크립트 실행 시) 등록해 전체 보기 중이면 stopImmediatePropagation 으로 모달 닫힘을 막는다. */
  try {
    if (global.addEventListener) {
      global.addEventListener("popstate", function (e) {
        if (S.open && S.fs) {
          try { e.stopImmediatePropagation(); } catch (er) {}
          try { closeDeckFullscreen(); } catch (er) {}
        }
      });
    }
  } catch (e) {}

  global.DeckUI = {
    configure: configure, open: open, onModalClose: onModalClose, refreshData: refreshData,
    isOpen: function () { return !!S.open; },
    step: function () { return S.step; },
    state: function () { return S; },
    capture: function () { return captureViewer(); },
    buildSlides: function (purpose, inputs, opts) {
      if (opts && opts.ctx) {
        /* 단위·브라우저 테스트용 직접 주입은 state 로 */
      }
      return buildDeckSlides(purpose || S.purpose, inputs || (S.inputs[purpose || S.purpose] || {}), opts || {});
    },
    deckPrintCleanup: deckPrintCleanup,
    init: init,
    /* [2027.01.01.3] .69 — 단위 테스트용 렌더 훅(2단계 신축 화면 HTML · 추천안 비교표 HTML) */
    rebuildViewHtml: function () { return outRebuild(); },
    rebuildCasesHtml: function () { return rebuildCasesTable(); },
    /* [2027.01.01.13] .79 — 종합 대안 비교 단일 데이터·HTML 검증 훅(화면·3 통합 리포트 공용) */
    overviewRows: function (list) { return comprehensiveRowsData(list); },
    overviewHtml: function () { return comprehensiveCompareHtml(); },
    reportParts: function (purpose, r, D) { return { kpis: purposeKpis(purpose, r), sentence: summarySentence(purpose, r || {}, D || {}), waterfall: purposeWaterfall(purpose, r) }; },
  };

  try { if (global.document) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init(); } } catch (e) {}
})(typeof window !== "undefined" ? window : this);
