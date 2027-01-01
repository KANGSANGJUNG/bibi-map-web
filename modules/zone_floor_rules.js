/* ═══════════════════════════════════════════════════════════════════════════
 * modules/zone_floor_rules.js — [2027.01.01.16] .82 1번
 *
 * ZoneFloorRules — 용도지역별 '법정 층수 상한' 단일 출처
 *   「국토의 계획 및 이용에 관한 법률 시행령」 제71조(용도지역안에서의 건축제한) · 별표 2~22
 *   현행 시행 2027.01.01 · 대통령령 제37050호 (법제처 국가법령정보센터 원문, 2027-01-01 조회)
 *
 *  · 전체 21개 용도지역을 별표 2~22 원문 그대로 수록한다.
 *      - 별표 4  (제1종일반주거) : 4층 이하  (단지형 연립·단지형 다세대만 5층 이하 · 조례 하향 가능)
 *      - 별표 5  (제2종일반주거) : 법정 상한 없음 — 경관관리 등을 위해 조례가 층수를 정하면 그 이하
 *      - 별표 15 (보전녹지)      : 4층 이하 (조례 하향 가능)
 *      - 별표 16 (생산녹지)      : 4층 이하 (조례 하향 가능)
 *      - 별표 17 (자연녹지)      : 4층 이하 (조례 하향 가능)
 *      - 별표 18 (보전관리)      : 4층 이하 (조례 하향 가능)
 *      - 별표 19 (생산관리)      : 4층 이하 (조례 하향 가능)
 *      - 별표 20 (계획관리)      : 4층 이하 ('4층을 초과하는 모든 건축물' 건축 불가)
 *      - 별표 21 (농림) · 별표 22 (자연환경보전) : 원문에 층수 상한 조항 없음
 *      - 별표 2·3 (전용주거), 별표 6 (제3종일반), 별표 7~14 (준주거·상업 4종·공업 3종) : 층수 제한 조항 없음
 *
 *  · 필로티 1층은 용도지역 법정 층수에 포함한다.
 *      국토계획법 시행령 별표 4의 층수 제한은 '건축물 전체의 층수'에 대한 것이고, 필로티 층을
 *      층수에서 빼는 예외는 단지형 연립·단지형 다세대주택에만 있다(법제처 법령해석 25-0061,
 *      2025.05.20 회답 — 단지형 다세대 요건에 맞지 않으면 필로티 1층을 층수에 포함).
 *      「건축법 시행령」 별표 1 단서(다가구·다세대 정의의 '주택 층수'에서 필로티 제외)는
 *      건축물의 유형(다가구·다세대)을 정하는 규정일 뿐이라 용도지역의 '4층 이하 건축물' 층수에는 적용되지 않는다.
 *      → 용도지역 상한이 4층이면 필로티 + 주거 4층 = 지상 5층은 불가(필로티 포함 4층까지).
 *
 *  · 사용: ZoneFloorRules.maxFloorsFor(zone, useKey, opts)  → number(층) | null(제한 없음)
 *          ZoneFloorRules.infoFor(zone, useKey, opts)       → 표시용 라벨·근거·비고
 *          ZoneFloorRules.capFloors(floors, zone, ...)     → 상한 안으로 클램프
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  /* [2027.01.01.18] .84 5번 — 법령 시행일·조문 번호 단일 출처 modules/law_texts.js(LawTexts).
     LawTexts 없이 단독 로드(quickjs 단위 테스트)되면 기존 문구를 그대로 쓴다. */
  var LT = (typeof root !== "undefined" && root && root.LawTexts) || null;
  var _LTL = (LT && typeof LT.law === "function") ? LT.law("nationalPlanDecree") : null;
  var LAW = _LTL ? {
    name: _LTL.name, shortName: _LTL.short, article: _LTL.article, effective: _LTL.effective, url: _LTL.url
  } : {
    name: "국토의 계획 및 이용에 관한 법률 시행령",
    shortName: "국토계획법 시행령",
    article: "제71조 · 별표 2~22",
    effective: "2027.01.01 시행 · 대통령령 제37050호 · 공포 2026.12.31",
    url: "https://www.law.go.kr/법령/국토의%20계획%20및%20이용에%20관한%20법률%20시행령/(20270101,37050,20261231)"
  };
  var _LTI = (LT && typeof LT.interp === "function") ? LT.interp("pilotis") : null;
  var PILOTIS_NOTE = (_LTI && _LTI.text) ? _LTI.text : "필로티 1층도 층수에 포함(법제처 법령해석 25-0061 · 2025.05.20)";

  /* 21개 용도지역 — 별표 2~22 원문 대조표 (순서 = 제71조 제1항 제1~21호) */
  var ZONES = [
    { zone: "제1종전용주거지역", bylaw: 2, maxFloors: null, clause: "별표 2",
      note: "별표 2 원문에 층수 제한 조항 없음 — 건축 가능 용도와 조례·일조권·용적률에 따름" },
    { zone: "제2종전용주거지역", bylaw: 3, maxFloors: null, clause: "별표 3",
      note: "별표 3 원문에 층수 제한 조항 없음 — 건축 가능 용도와 조례·일조권·용적률에 따름" },
    { zone: "제1종일반주거지역", bylaw: 4, maxFloors: 4, ordinanceMayLower: true, clause: "별표 4 제1호·제2호",
      note: "4층 이하의 건축물만 허용(4층 이하 범위에서 도시·군계획조례로 더 낮게 정할 수 있음). 단지형 연립주택·단지형 다세대주택만 5층 이하(1층 필로티 부분 제외) — 일반 필지의 다세대·다가구·상가 등은 4층 이하이며 " + PILOTIS_NOTE },
    { zone: "제2종일반주거지역", bylaw: 5, maxFloors: null, clause: "별표 5",
      ordinanceMayLimit: true,
      note: "법정 층수 상한 없음 — 경관관리 등을 위하여 도시·군계획조례로 건축물의 층수를 제한하는 경우에는 그 층수 이하(별표 5)" },
    { zone: "제3종일반주거지역", bylaw: 6, maxFloors: null, clause: "별표 6",
      note: "별표 6 원문에 층수 제한 조항 없음 — 조례·일조권·용적률에 따름" },
    { zone: "준주거지역", bylaw: 7, maxFloors: null, clause: "별표 7",
      note: "별표 7(건축할 수 없는 건축물)에 층수 제한 조항 없음 — 조례·일조권·용적률에 따름" },
    { zone: "중심상업지역", bylaw: 8, maxFloors: null, clause: "별표 8",
      note: "별표 8에 층수 제한 조항 없음 — 조례·높이 제한·용적률에 따름" },
    { zone: "일반상업지역", bylaw: 9, maxFloors: null, clause: "별표 9",
      note: "별표 9에 층수 제한 조항 없음 — 조례·높이 제한·용적률에 따름" },
    { zone: "근린상업지역", bylaw: 10, maxFloors: null, clause: "별표 10",
      note: "별표 10에 층수 제한 조항 없음 — 조례·높이 제한·용적률에 따름" },
    { zone: "유통상업지역", bylaw: 11, maxFloors: null, clause: "별표 11",
      note: "별표 11에 층수 제한 조항 없음 — 조례·높이 제한·용적률에 따름" },
    { zone: "전용공업지역", bylaw: 12, maxFloors: null, clause: "별표 12",
      note: "별표 12 원문에 층수 제한 조항 없음 — 조례·용적률에 따름" },
    { zone: "일반공업지역", bylaw: 13, maxFloors: null, clause: "별표 13",
      note: "별표 13 원문에 층수 제한 조항 없음 — 조례·용적률에 따름" },
    { zone: "준공업지역", bylaw: 14, maxFloors: null, clause: "별표 14",
      note: "별표 14에 층수 제한 조항 없음 — 조례·용적률에 따름" },
    { zone: "보전녹지지역", bylaw: 15, maxFloors: 4, ordinanceMayLower: true, clause: "별표 15 제1호·제2호",
      note: "4층 이하의 건축물에 한함(4층 이하 범위에서 도시·군계획조례로 더 낮게 정할 수 있음) · " + PILOTIS_NOTE },
    { zone: "생산녹지지역", bylaw: 16, maxFloors: 4, ordinanceMayLower: true, clause: "별표 16 제1호·제2호",
      note: "4층 이하의 건축물에 한함(4층 이하 범위에서 도시·군계획조례로 더 낮게 정할 수 있음) · " + PILOTIS_NOTE },
    { zone: "자연녹지지역", bylaw: 17, maxFloors: 4, ordinanceMayLower: true, clause: "별표 17 제1호·제2호",
      note: "4층 이하의 건축물에 한함(4층 이하 범위에서 도시·군계획조례로 더 낮게 정할 수 있음) · " + PILOTIS_NOTE },
    { zone: "보전관리지역", bylaw: 18, maxFloors: 4, ordinanceMayLower: true, clause: "별표 18 제1호·제2호",
      note: "4층 이하의 건축물에 한함(4층 이하 범위에서 도시·군계획조례로 더 낮게 정할 수 있음) · " + PILOTIS_NOTE },
    { zone: "생산관리지역", bylaw: 19, maxFloors: 4, ordinanceMayLower: true, clause: "별표 19 제1호·제2호",
      note: "4층 이하의 건축물에 한함(4층 이하 범위에서 도시·군계획조례로 더 낮게 정할 수 있음) · " + PILOTIS_NOTE },
    { zone: "계획관리지역", bylaw: 20, maxFloors: 4, clause: "별표 20 제1호가목",
      note: "「4층을 초과하는 모든 건축물」은 건축할 수 없음(별표 20 제1호가목) · " + PILOTIS_NOTE },
    { zone: "농림지역", bylaw: 21, maxFloors: null, clause: "별표 21",
      note: "별표 21 원문에 층수 상한 조항 없음 — 허용 건축물 범위와 개별 법령(농지법·산지관리법·초지법)·조례에 따름" },
    { zone: "자연환경보전지역", bylaw: 22, maxFloors: null, clause: "별표 22",
      note: "별표 22 원문에 층수 상한 조항 없음 — 허용 건축물 범위와 조례(수질오염·경관 훼손 우려가 없는 지역)·개별 법령에 따름" }
  ];
  var BY_ZONE = {};
  ZONES.forEach(function (r) { BY_ZONE[r.zone] = r; });

  function normalizeZone(zone) {
    var z = String(zone == null ? "" : zone).replace(/\s+/g, "");
    if (!z) return "";
    if (BY_ZONE[z]) return z;
    if (BY_ZONE[z + "지역"]) return z + "지역";
    for (var i = 0; i < ZONES.length; i++) {
      var k = ZONES[i].zone;
      if (z.length >= 4 && (k.indexOf(z) === 0 || z.indexOf(k) === 0)) return k;
    }
    return "";
  }

  /* zone → 규칙 원본(내부용). 매칭 실패 시 null */
  function ruleFor(zone) {
    var k = normalizeZone(zone);
    return k ? BY_ZONE[k] : null;
  }

  /* 용도지역 법정 층수 상한(지상 층수) — 제한 없음/미확인이면 null.
     opts.pilotis 는 어떤 값이어도 상한을 늘리지 않는다(필로티도 층수에 포함). */
  function maxFloorsFor(zone, useKey, opts) {
    var r = ruleFor(zone);
    if (!r || r.maxFloors == null) return null;
    return r.maxFloors;
  }

  function capFloors(floors, zone, useKey, opts) {
    var n = Number(floors);
    if (!(n > 0)) n = 1;
    var m = maxFloorsFor(zone, useKey, opts);
    return (m != null) ? Math.min(n, m) : n;
  }

  /* 표시용 정보 — 화면 배지 · 툴팁 · 리포트가 모두 이 한 곳을 쓴다 */
  function infoFor(zone, useKey, opts) {
    var raw = String(zone == null ? "" : zone).replace(/\s+/g, "");
    var r = ruleFor(raw);
    if (!r) {
      return {
        zone: raw, known: false, hasLimit: false, maxFloors: null, bylaw: "", clause: "",
        label: "미확인", basis: "", badge: "법정 층수 상한 미확인",
        line: "법정 층수 상한 미확인 — 용도지역을 확인해야 합니다",
        /* [2027.01.01.17] .83 5번 — `법정 층수 상한: … — ` 접두어를 뺀 본문(툴팁·리포트에서 badge 와 겹치지 않게 1번만 표시) */
        detail: "용도지역을 확인해야 합니다",
        note: "용도지역 미확인 — 관할 구청(토지이용계획확인서) 확인 필요", pilotisNote: "", ordinanceMayLower: false, law: LAW
      };
    }
    var has = r.maxFloors != null;
    var n = has ? r.maxFloors : null;
    var badge = has
      ? ("법정 층수 상한: " + n + "층 이하 (" + LAW.shortName + " 별표 " + r.bylaw + ")")
      : ("법정 층수 상한 없음 (" + LAW.shortName + " 별표 " + r.bylaw + ")");
    /* [2027.01.01.17] .83 5번 — detail(본문)과 line(본문 + 접두어)을 나눠 툴팁에서 같은 문구가 두 번 찍히지 않게 한다.
       r.note 끝에 이미 PILOTIS_NOTE 가 붙어 있으므로 호출부에서 pilotisNote 를 또 붙이지 않는다. */
    var detail = "「" + LAW.name + "」 " + r.clause + "(" + LAW.effective + ") · " + r.note;
    var line = (has ? ("법정 층수 상한: " + n + "층 이하 — ") : "법정 층수 상한 없음 — ") + detail;
    return {
      zone: r.zone, known: true, hasLimit: has, maxFloors: n, bylaw: "별표 " + r.bylaw, bylawNo: r.bylaw, clause: r.clause,
      label: has ? (n + "층 이하") : "제한 없음",
      basis: has ? ("(국토계획법 시행령 별표 " + r.bylaw + ")") : ("(조례·일조권·용적률 따름)"),
      badge: badge, line: line, detail: detail, note: r.note,
      pilotisNote: has ? PILOTIS_NOTE : "",
      ordinanceMayLower: !!r.ordinanceMayLower, ordinanceMayLimit: !!r.ordinanceMayLimit,
      law: LAW
    };
  }

  function allZones() { return ZONES.map(function (r) { return { zone: r.zone, bylaw: r.bylaw, maxFloors: r.maxFloors, clause: r.clause, note: r.note }; }); }

  var ZoneFloorRules = {
    LAW: LAW, PILOTIS_NOTE: PILOTIS_NOTE, ZONES: ZONES,
    normalizeZone: normalizeZone, ruleFor: ruleFor,
    maxFloorsFor: maxFloorsFor, capFloors: capFloors, infoFor: infoFor, allZones: allZones
  };

  root.ZoneFloorRules = ZoneFloorRules;
  if (root.BibiShared) root.BibiShared.ZoneFloorRules = ZoneFloorRules;
  if (typeof module !== "undefined" && module.exports) module.exports = ZoneFloorRules;
})(typeof window !== "undefined" ? window : this);
