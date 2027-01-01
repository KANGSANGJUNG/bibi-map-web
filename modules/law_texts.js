/* ═══════════════════════════════════════════════════════════════════════════
 * modules/law_texts.js — [2027.01.01.18] .84 5번
 *
 * LawTexts — 법령 시행일 · 조문 번호 · 공통 근거 문장 단일 출처(window.LawTexts)
 *
 *   화면 곳곳(zone_floor_rules.js · industrial_mode.js · deck_ui.js 핵심 툴팁/배지)에
 *   흩어져 하드코딩돼 있던 법령 시행일·조문 번호를 이 한 곳에 모은다.
 *   index.html 에서 zone_floor_rules.js · industrial_mode.js · deck_ui.js 보다 먼저 로드한다.
 *
 *   · 시행일 기준: 2027-01-01 현행 (국토계획법 시행령 2027.01.01 · 주차장법 시행령 2026.08.28 ·
 *     건축법 시행령 2027.01.01 타법개정 · 주택법 시행령 2026.11.24 · 소득세법 2027.01.01)
 *   · 모듈이 단독(quickjs 단위 테스트 등 LawTexts 없이) 로드될 때는 각 모듈의 기존 문구 폴백을 그대로 쓴다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var LAWS = {
    nationalPlanDecree: {
      key: "nationalPlanDecree",
      name: "국토의 계획 및 이용에 관한 법률 시행령",
      short: "국토계획법 시행령",
      article: "제71조 · 별표 2~22",
      clause: "제71조 · 별표 2~22",
      effectiveDate: "2027-01-01",
      decreeNo: "37050",
      promulgated: "2026.12.31",
      effective: "2027.01.01 시행 · 대통령령 제37050호 · 공포 2026.12.31",
      effectiveShort: "2027.01.01 시행 · 대통령령 제37050호",
      limitsArticle: "제84조·제85조 제1항",
      limitsEffective: "시행 2026-12-03",
      limitsSource: "「국토의 계획 및 이용에 관한 법률 시행령」 제84조·제85조 제1항(시행 2026-12-03) 상한",
      url: "https://www.law.go.kr/법령/국토의%20계획%20및%20이용에%20관한%20법률%20시행령/(20270101,37050,20261231)"
    },
    parkingDecree: {
      key: "parkingDecree",
      name: "주차장법 시행령",
      short: "주차장법 시행령",
      article: "제6조 · 별표 1",
      table: "[별표 1]",
      effectiveDate: "2026-08-28",
      decreeNo: "36623",
      effective: "2026.08.28 시행 · 대통령령 제36623호",
      effectiveShort: "시행 2026.08.28 · 대통령령 제36623호",
      effectiveDot: "시행 2026. 8. 28.",
      note: "소수점 0.5 이상 올림 · 전체 1대 미만 0대 · 지자체 조례 ±50% 범위 강화·완화 가능 · 비고 제9호: 화물차 등 승용차 외 차량 출입이 많으면 별도 구획 구분 설치(대수 산정은 승용차 기준)",
      basis: "주차장법 시행령 별표 1 · 시행 2026.08.28 · 대통령령 제36623호"
    },
    buildingDecree: {
      key: "buildingDecree",
      name: "건축법 시행령",
      short: "건축법 시행령",
      article: "제119조 · 제86조 · 제34조 · 제35조 · 별표 1",
      effectiveDate: "2027-01-01",
      lawId: "293829",
      effective: "2027.01.01 시행",
      note: "타법개정 (법령 293829)"
    },
    buildingDecreeHouses: {
      key: "buildingDecreeHouses",
      name: "건축법 시행령 별표 1",
      short: "건축법 시행령 별표 1",
      article: "별표 1",
      effectiveDate: "2026-11-12",
      decreeNo: "36817",
      effective: "2026.11.12 시행 · 대통령령 제36817호",
      cite: "「건축법 시행령」 별표 1(2026.11.12 시행 · 대통령령 제36817호)"
    },
    housingAct: {
      key: "housingAct",
      name: "주택법",
      short: "주택법",
      article: "제2조 제25호",
      remodelYears: 15,
      effectiveDate: "2026-09-08",
      effective: "시행 2026.09.08",
      remodelText: "「주택법」 제2조 제25호 — 공동주택은 사용검사일부터 15년이 지나야 리모델링(수직증축) 대상입니다"
    },
    housingDecree: {
      key: "housingDecree",
      name: "주택법 시행령",
      short: "주택법 시행령",
      article: "제13조 제1항·제2항",
      effectiveDate: "2026-11-24",
      decreeNo: "36860",
      effective: "시행 2026. 11. 24., 대통령령 제36860호"
    },
    incomeTaxAct: {
      key: "incomeTaxAct",
      name: "소득세법",
      short: "소득세법",
      article: "제55조 · 제95조 · 제104조",
      effectiveDate: "2027-01-01",
      lawId: "292829",
      effective: "2027.01.01 시행"
    },
    propertyTaxAct: {
      key: "propertyTaxAct",
      name: "종합부동산세법",
      short: "종합부동산세법",
      effectiveDate: "2027-01-01",
      effective: "2027.01.01 시행"
    },
    localTaxAct: {
      key: "localTaxAct",
      name: "지방세법",
      short: "지방세법",
      article: "제11조 · 제13조의2",
      effective: "현행"
    },
    brokerDecree: {
      key: "brokerDecree",
      name: "공인중개사법 시행령",
      short: "공인중개사법 시행령",
      article: "제21조",
      effectiveDate: "2026-08-28",
      effective: "2026.08.28 시행"
    },
    brokerRule: {
      key: "brokerRule",
      name: "공인중개사법 시행규칙",
      short: "공인중개사법 시행규칙",
      article: "제20조 · 별표 1",
      table: "별표 1",
      effectiveDate: "2026-08-28",
      effective: "시행 2026-08-28"
    }
  };

  var INTERP = {
    pilotis: {
      key: "pilotis",
      caseNo: "25-0061",
      date: "2025.05.20",
      title: "법제처 법령해석 25-0061",
      text: "필로티 1층도 층수에 포함(법제처 법령해석 25-0061 · 2025.05.20)",
      summary: "단지형 연립·단지형 다세대 요건에 맞지 않으면 필로티 1층을 층수에 포함"
    }
  };

  /* ══ [2027.01.01.19] .85 7번 — 세금 계산 팝업 '법령 근거' 칩의 법제처 국가법령정보센터 조문 직링크 단일 출처 ══
     · 형식: https://www.law.go.kr/법령/{법령명}/{조문}  (예: https://www.law.go.kr/법령/소득세법/제104조)
     · 칩 1개 = 대표 조문 1개. 취득세처럼 조문이 여럿 걸린 것도 가장 핵심 대표 1개(지방세법 제11조)만 링크한다.
     · 새 조문 링크가 필요하면 여기 TAX_ARTICLES 에만 추가하고 map.js 는 LawTexts.taxUrl(key) 로 읽는다. */
  var LAW_URL_BASE = "https://www.law.go.kr/법령/";
  var TAX_ARTICLES = {
    transferRate:     { law: "소득세법", article: "제104조" },       /* 양도소득세 세율 */
    multiHouseRule:   { law: "소득세법", article: "제104조" },       /* 다주택 중과·한시 완화 */
    ltcg:             { law: "소득세법", article: "제95조" },        /* 장기보유특별공제 */
    carryover:        { law: "소득세법", article: "제97조의2" },     /* 이월과세 */
    basicDeduction:   { law: "소득세법", article: "제103조" },       /* 양도소득 기본공제 */
    companyCar:       { law: "소득세법", article: "제33조" },        /* 업무용승용차 경비 한도 */
    localIncomeTax:   { law: "지방세법", article: "제103조의3" },    /* 지방소득세 */
    acquisitionTax:   { law: "지방세법", article: "제11조" },        /* 취득세 */
    localEducation:   { law: "지방세법", article: "제151조" },       /* 지방교육세 */
    ruralSpecialTax:  { law: "농어촌특별세법", article: "제5조" },   /* 농어촌특별세 */
    comprehensive:    { law: "종합부동산세법", article: "제8조" },   /* 종합부동산세 */
    rentCredit:       { law: "조세특례제한법", article: "제95조의2" }, /* 월세 세액공제 */
    seniorMove:       { law: "조세특례제한법", article: "제71조의3" }  /* 고령자 지방 이주 양도세 감면 */
  };
  function lawUrl(lawName, article) {
    var n = String(lawName || "").replace(/\s+/g, " ").trim();
    var a = String(article || "").trim();
    if (!n || !a) return "";
    return LAW_URL_BASE + n + "/" + a;
  }
  function taxUrl(key) {
    var e = TAX_ARTICLES[key];
    return e ? lawUrl(e.law, e.article) : "";
  }

  function law(key) { return LAWS[key] || null; }
  function interp(key) { return INTERP[key] || null; }
  function effective(key) { var l = LAWS[key]; return l ? (l.effective || "") : ""; }
  function cite(key) {
    var l = LAWS[key];
    if (!l) return "";
    return "「" + l.name + "」" + (l.article ? " " + l.article : "") + (l.effective ? "(" + l.effective + ")" : "");
  }
  function label(key, withEffective) {
    var l = LAWS[key];
    if (!l) return "";
    return "「" + l.name + "」" + (l.article ? " " + l.article : "") + (withEffective && l.effective ? "(" + l.effective + ")" : "");
  }

  var LawTexts = {
    VERSION: "2027.01.01.21",
    LAWS: LAWS, INTERP: INTERP,
    TAX_ARTICLES: TAX_ARTICLES, LAW_URL_BASE: LAW_URL_BASE,
    law: law, interp: interp, effective: effective, cite: cite, label: label,
    lawUrl: lawUrl, taxUrl: taxUrl,
    pilotis: INTERP.pilotis.text
  };
  root.LawTexts = LawTexts;
  if (root.BibiShared) root.BibiShared.LawTexts = LawTexts;
  if (typeof module !== "undefined" && module.exports) module.exports = LawTexts;
})(typeof window !== "undefined" ? window : this);
