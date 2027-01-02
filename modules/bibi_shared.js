/* ═══════════════════════════════════════════════════════════════════════════
 * modules/bibi_shared.js — [2026.12.31.6] .52 공통 모듈 (매물분석 · 매물관리 · 사업성 분석 공용)
 *
 *  · 숫자/금액/면적 포맷터 단일 출처 — comma · commaFixed · fmtMan · fmtManWon · fmtWon · fmtEokShort
 *  · Setback  — 「건축법」 제61조 제1항(법률 제21880호 · 2026.11.12 시행) 정북 일조권 사선제한
 *               (10m 이하 1.5m / 10~17m 5m / 17m 초과 H÷2)
 *  · BuildingLedger — 건축물대장 지상·지하층수·건축면적 파싱 단일 출처
 *  · SummaryBar — 사업성 분석 `합계` 4칸 요약(신축·리모델링 공용) 렌더러
 *  · TooltipResizer — `?` 풍선도움말 resize: both · 항목별 localStorage(가로+세로) · 외부 클릭 닫힘 가드
 *
 * 브라우저 전역(window.BibiShared)과 테스트(Node/quickjs)에서 같은 파일을 그대로 쓴다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var BS = root.BibiShared || {};
  var PY = 3.305785;

  /* ── 1) 숫자 · 금액 · 면적 포맷터 (단일 출처) ─────────────────────────── */
  function comma(n) {
    var v = Math.round(Math.abs(Number(n) || 0));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  /* 소수 자릿수를 유지하면서 천 단위 쉼표: 9997.3 → "9,997.3" */
  function commaFixed(v, digits) {
    var d = (digits == null) ? 1 : digits;
    var n = Number(v);
    if (!isFinite(n)) return "-";
    var neg = n < 0;
    var s = Math.abs(n).toFixed(d);
    var parts = s.split(".");
    var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + intPart + (parts[1] ? "." + parts[1] : "");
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
  /* 원 단위 큰 금액 → "9,997.3억" / "8,500만" (천 단위 쉼표 포함) */
  function fmtEokShort(won) {
    var n = Number(won) || 0;
    if (n <= 0) return "-";
    var eok = n / 1e8;
    if (eok >= 1) return commaFixed(eok, 1) + "억";
    return comma(Math.round(n / 1e4)) + "만";
  }
  /* 평 환산 표기 (천 단위 쉼표 포함) — 21317.8㎡ → "6,449.2평" */
  function fmtPyeong(m2, digits) {
    var n = Number(m2) || 0;
    if (!(n > 0)) return "-";
    return commaFixed(n / PY, digits == null ? 1 : digits) + "평";
  }

  /* ── 1-1) [2026.12.31.14] .60 7번 — 면적 단위 표시 단일 출처 ────────────────────
     · 평 모드 = 평 먼저 / ㎡ 모드 = ㎡ 먼저. 화면·모듈·리포트가 모두 이 함수만 쓴다.
     · unitIsPyeong(): map.js 의 isPyeongUnit() → appState.unit → localStorage(bibi_area_unit_v1) → 기본 평.
     · legalArea(m2) 만 ㎡ 고정(법령 원문 인용, 예: 「건축법 시행령」 1,000㎡ 미만). */
  function unitIsPyeong() {
    try { if (typeof root.isPyeongUnit === "function") return !!root.isPyeongUnit(); } catch (eU1) {}
    try { if (root.appState && typeof root.appState.unit === "string") return root.appState.unit !== "sqm"; } catch (eU2) {}
    try { var uv = root.localStorage && root.localStorage.getItem("bibi_area_unit_v1"); if (uv === "sqm") return false; } catch (eU3) {}
    return true;
  }
  /* ㎡ 표기 하나 — 정수 면적은 그대로, 소수(예: 대지 226.5㎡)는 소수 첫째자리까지 유지(반올림 227㎡ 방지) */
  function areaSqm(m2) {
    var sq = Number(m2) || 0;
    return (Math.abs(sq - Math.round(sq)) < 0.05 ? comma(Math.round(sq)) : commaFixed(sq, 1)) + "㎡";
  }
  /* 평 표기 하나 — 21317.8㎡ → "6,449.2평" */
  function areaPyeong(m2, digits) {
    var sq = Number(m2) || 0, d = digits == null ? 1 : digits;
    return commaFixed(sq / PY, d) + "평";
  }
  /* 면적 하나만 (선택 단위) — 평 모드: "24.1평" · ㎡ 모드: "80㎡" */
  function areaOne(m2) {
    return unitIsPyeong() ? areaPyeong(m2, 1) : areaSqm(m2);
  }
  /* 면적 쌍 — 평 모드: "41.1평(136㎡)" · ㎡ 모드: "136㎡(41.1평)"
     [2026.12.31.16] .62 1번 — 괄호 안은 항상 «다른 단위»다. 예전에는 areaOne() 을 재사용해 평 모드에서
     `39.1평(39.1평)` 처럼 같은 단위가 중복됐다. 두 표기가 같아지면 괄호를 붙이지 않는다(단일 표기).
     [2027.01.02.8] .95 5번 호출부 점검 — areaPair/areaPairDot 은 사업성 분석·3D 요약(연면적·바닥면적 기준값)의
     기준 면적을 평·㎡ 양 단위로 보여 주는 기존 설계를 그대로 둔다(사용자 요청은 매물관리 호실 드롭다운·면적 힌트의
     `단위 설정 하나만` 표시였고, 이쪽은 설정 단위를 앞에 두고 다른 단위를 괄호/점으로 병기하는 의도된 표기다).
     호실 드롭다운은 unit_select_formatter.js areaText → areaOne(단일 단위) 를 쓰고, 면적 힌트는 manager.js updateAreaHints 가 단일 단위다. */
  function areaPair(m2, digits) {
    var pyT = areaPyeong(m2, digits == null ? 1 : digits), smT = areaSqm(m2);
    var main = unitIsPyeong() ? pyT : smT, sub = unitIsPyeong() ? smT : pyT;
    if (!sub || sub === main) return main;
    return main + "(" + sub + ")";
  }
  /* 면적 두 항목 나열 — 평 모드: "246.7평 · 815㎡" · ㎡ 모드: "815㎡ · 246.7평" · 같으면 하나만 */
  function areaPairDot(m2) {
    var pyT = areaPyeong(m2, 1), smT = areaSqm(m2);
    if (pyT === smT) return pyT;
    return unitIsPyeong() ? (pyT + " · " + smT) : (smT + " · " + pyT);
  }
  /* 라벨 + 면적 — "연면적 246.7평" · "대지 68.5평" (선택 단위 하나만) */
  function areaLabeled(label, m2) {
    return (label ? (label + " ") : "") + areaOne(m2);
  }
  /* 법령 원문 인용용 — 단위 토글과 무관하게 ㎡ 고정 */
  function legalArea(m2) { return comma(m2) + "㎡"; }

  /* 한국어 조사 선택 — 받침 유무로 "으로/로", "이/가", "은/는", "을/를" */
  function hasBatchim(word) {
    var s = String(word == null ? "" : word).replace(/\s+$/, "");
    if (!s) return false;
    var ch = s.charAt(s.length - 1);
    var code = ch.charCodeAt(0);
    if (code < 0xac00 || code > 0xd7a3) return false;
    return ((code - 0xac00) % 28) !== 0;
  }
  /* josa("11억 8,416만원", "으로/로") → "로" (받침 없음: 원→ㄴ 받침 있음! → "으로") */
  function josa(word, pair) {
    var parts = String(pair || "").split("/");
    if (parts.length < 2) return parts[0] || "";
    var withB = parts[0], noB = parts[1];
    return hasBatchim(word) ? withB : noB;
  }

  /* ── 1-2) [2027.01.01.1] .67 — 지자체 건축 조례 단일 출처 (data/building_ordinances.json) ──────────
     · 대지 안의 공지(건축법 제58조·시행령 제80조의2 [별표 2] + 지자체 조례 별표 4)
     · 일조권 거리(건축법 제61조 제1항 + 지자체 조례) 및 공동주택 일조 높이·동간 거리(시행령 제86조 제3항)
     · 파일에 없는 지역은 national_fallback(법정 최소 기준) + '조례 미확인 지역(기본값)' 표시.
     · deck_ui 가 fetch 한 JSON 을 setData 로 넣는다 — 모듈 자체는 네트워크를 쓰지 않는다(단위 테스트 동일). */
  var BuildingOrdinance = {
    data: null,
    setData: function (json) {
      if (json && json.regions) { BuildingOrdinance.data = json; return true; }
      return false;
    },
    getData: function () { return BuildingOrdinance.data; },
    _prefixes: { "서울": "11", "부산": "26", "대구": "27", "인천": "28", "광주": "29", "대전": "30", "울산": "31", "세종": "36", "경기": "41", "강원": "42", "충북": "43", "충남": "44", "전북": "45", "전남": "46", "경북": "47", "경남": "48", "제주": "50" },
    regionByKey: function (key) {
      var k = String(key == null ? "" : key).trim();
      if (!k) return null;
      var d = BuildingOrdinance.data;
      if (!d || !d.regions) return null;
      if (d.regions[k]) return d.regions[k];
      if (k.length >= 2 && d.regions[k.slice(0, 2)]) return d.regions[k.slice(0, 2)];
      for (var nm in BuildingOrdinance._prefixes) {
        if (k.indexOf(nm) === 0 && d.regions[BuildingOrdinance._prefixes[nm]]) return d.regions[BuildingOrdinance._prefixes[nm]];
      }
      return null;
    },
    /* opts: region 객체 · pnu · regionKey · address 중 아무거나 */
    resolveRegion: function (opts) {
      if (!opts) return null;
      if (typeof opts === "string") return BuildingOrdinance.regionByKey(opts);
      if (opts.region && typeof opts.region === "object") return opts.region;
      if (opts.pnu) { var r1 = BuildingOrdinance.regionByKey(opts.pnu); if (r1) return r1; }
      if (opts.regionKey) { var r2 = BuildingOrdinance.regionByKey(opts.regionKey); if (r2) return r2; }
      if (opts.address) { var r3 = BuildingOrdinance.regionByKey(opts.address); if (r3) return r3; }
      return null;
    },
    normalizeUse: function (u) {
      /* [2027.01.01.2] .68 — 대구·대전·제주 조례는 '다가구주택(또는 다중주택)'과 '단독주택'의 공지 거리를 따로 정한다
         (예: 대구 별표 3 제2호 바목 다가구주택 1m · 대전 별표 3 제2호 사목(1) 다가구주택 1m · 제주 별표 6 바목 다중·다가구주택 1m).
         → 다가구주택을 단독주택과 분리해 정규화한다. 부산 조례 전용주거 비공동주택 행은 두 토큰을 모두 담고 있어 기존 결과 그대로. */
      var s = String(u == null ? "" : u);
      if (/아파트|apartment/i.test(s)) return "아파트";
      if (/연립/.test(s)) return "연립주택";
      if (/다세대|dadase/i.test(s)) return "다세대주택";
      if (/다가구|dahouse/i.test(s)) return "다가구주택";
      if (/단독|detached/i.test(s)) return "단독주택";
      if (/오피스텔|officetel/i.test(s)) return "오피스텔";
      if (/상가주택|shophouse|근린|근생|상가|neighborhood/i.test(s)) return "근린생활시설";
      return "";
    },
    /* 대지 안의 공지 — 인접 대지경계선(boundary)과 건축선(도로 경계, buildingLine)을 구분해 돌려준다.
       opts = { use, zone, urbanType, areaM2, roadSides, pnu, regionKey, address, region } */
    noticeFor: function (opts) {
      opts = opts || {};
      var reg = BuildingOrdinance.resolveRegion(opts);
      var use = opts.useNorm || BuildingOrdinance.normalizeUse(opts.use);
      var z = String(opts.zone || "").replace(/\s+/g, "");
      var notice = (reg && reg.notice) || null;
      var res = {
        boundaryM: 0.5, buildingLineM: 0.5, fallback: true, boundaryFallback: true, buildingLineFallback: true,
        source: "national_fallback", label: "조례 미확인 지역(기본값)", ordinanceName: "", article: "「건축법 시행령」 제80조의2 [별표 2]",
        use: use, zone: z, boundaryRule: "조례 미확인 지역(기본값) — 시행령 별표 2 최저 0.5m", buildingLineRule: "조례 미확인 지역(기본값) — 시행령 별표 2 최저 0.5m",
        note: "조례 미확인 지역(기본값) — 관할 지자체 건축조례 별표 4 확인 필요",
      };
      if (reg && notice) {
        res.source = reg.region_key; res.label = reg.ordinance_name || reg.region_name || ""; res.ordinanceName = res.label; res.article = notice.article || "";
        res.fallback = false;
      }
      function pick(secName) {
        if (!notice) return null;
        var sec = notice[secName];
        if (!sec || !Array.isArray(sec.rows)) return null;
        var area = Number(opts.areaM2) || 0;
        for (var i = 0; i < sec.rows.length; i++) {
          var row = sec.rows[i];
          if (row.uses && row.uses.indexOf(use) < 0) continue;
          if (row.zone && z.indexOf(row.zone) < 0) continue;
          if (row.exclude_zone && z.indexOf(row.exclude_zone) >= 0) continue;
          if (row.min_area_m2 && area < row.min_area_m2) continue;
          var m = Number(row.m) || 0;
          if (row.urban_m != null && opts.urbanType) m = Number(row.urban_m);
          if (row.junkongup_m != null && /준공업/.test(z)) m = Number(row.junkongup_m);
          if (row.road3_m != null && Number(opts.roadSides) >= 3) m = Number(row.road3_m);
          return { m: m, row: row };
        }
        if (sec.residual_m != null) return { m: Number(sec.residual_m), row: { key: "residual", text: secName + " 잔여 기준" } };
        return null;
      }
      if (notice) {
        var b = pick("boundary"), bl = pick("buildingLine");
        if (b) { res.boundaryM = Math.max(0.5, Number(b.m) || 0.5); res.boundaryRule = b.row.text || ""; res.boundaryFallback = false; }
        else { res.boundaryM = 0.5; res.boundaryRule = "조례 정함 없음 — 「건축법 시행령」 별표 2 최저 0.5m 적용"; res.boundaryFallback = true; }
        if (bl) { res.buildingLineM = Math.max(0.5, Number(bl.m) || 0.5); res.buildingLineRule = bl.row.text || ""; res.buildingLineFallback = false; }
        else { res.buildingLineM = 0.5; res.buildingLineRule = "조례 정함 없음 — 「건축법 시행령」 별표 2 최저 0.5m 적용"; res.buildingLineFallback = true; }
        if (res.boundaryFallback || res.buildingLineFallback) res.note = "조례 정함 없는 용도/지역 — 시행령 별표 2 최저 0.5m 적용(관할 구청 확인 필요)";
        else res.note = "";
      }
      return res;
    },
  };

  /* ── 2) 일조권 사선제한 — 「건축법」 제61조 제1항 (법률 제21880호 · 2026.11.12 시행) ──
     · 10m 이하 부분       : 정북 경계선에서 1.5m 이상
     · 10m 초과 17m 이하   : 5m 이상 (2026.11.12 신설 구간)
     · 17m 초과 부분       : 높이의 1/2 이상
     전용주거·일반주거지역에만 적용한다.
     [2027.01.01.1] .67 A3 — 법문은 '조례로 정하는 거리' 이상이므로 지자체 조례 거리(부산 제43조:
       10m 이하 1.5m · 10m 초과 H÷2)와 비교해 max(법 제61조① 각 호 최소, 조례 거리)를 적용한다.
       opts = { pnu, regionKey, address, region } — 없으면 조례 미확인(법정 최소) 표시. */
  var Setback = {
    ARTICLE: "「건축법」 제61조 제1항",
    LAW: "법률 제21880호 · 2026.11.12 시행",
    RULE_TEXT: "10m 이하 1.5m / 10~17m 5m / 17m 초과 H÷2",
    SHORT_BADGE: "제61조 제1항",
    threshold: { lowM: 1.5, midM: 5, midTopH: 17, lowTopH: 10 },
    zoneApplies: function (zone) {
      var z = String(zone || "").replace(/\s+/g, "");
      if (!z) return false;
      if (/준주거/.test(z)) return false;
      if (/상업|공업|관리|농림|자연녹지|자연환경|보전|생산/.test(z)) return false;
      return /전용주거|일반주거/.test(z);
    },
    lawMinimum: function (h) {
      h = Number(h) || 0;
      if (h <= 0) return 0;
      if (h <= 10) return 1.5;
      if (h <= 17) return 5;
      return Math.round(h * 50) / 100;
    },
    /* 조례 일조 거리 — 규칙 구조: low_le_10m · mid_10_17m · over_10m_factor · over_17m_factor */
    ordinanceDistance: function (h, opts) {
      var reg = BuildingOrdinance.resolveRegion(opts);
      var dl = reg && reg.daylight;
      if (!dl) return null;
      h = Number(h) || 0;
      var low = Number(dl.low_le_10m);
      if (h <= 10) return isFinite(low) && low > 0 ? low : null;
      if (dl.over_10m_factor != null) return Math.round(h * Number(dl.over_10m_factor) * 100) / 100;
      if (h <= 17 && dl.mid_10_17m != null) return Number(dl.mid_10_17m);
      if (dl.over_17m_factor != null) return Math.round(h * Number(dl.over_17m_factor) * 100) / 100;
      return null;
    },
    /* 높이 h(m)인 부분이 정북 대지경계선에서 띄어야 하는 최소 거리(m) */
    required: function (heightM, zone, opts) {
      var h = Number(heightM) || 0;
      var reg = BuildingOrdinance.resolveRegion(opts);
      var ordName = reg ? (reg.ordinance_name || reg.region_name || "") : "";
      var ordArt = reg && reg.daylight ? (reg.daylight.article || "") : "";
      var cite = Setback.ARTICLE + (reg && ordArt ? " · " + ordName + " " + ordArt : "");
      if (!Setback.zoneApplies(zone)) {
        return { applies: false, required_m: 0, law_min_m: 0, ordinance_m: null, region: reg ? reg.region_name : "", ordinance_name: ordName, ordinance_article: ordArt, source: reg ? reg.region_key : "national_fallback", cite: cite,
          rule: "전용·일반주거지역이 아니어서 「건축법」 제61조 제1항 미적용" };
      }
      if (h <= 0) return { applies: true, required_m: 0, law_min_m: 0, ordinance_m: null, region: reg ? reg.region_name : "", ordinance_name: ordName, ordinance_article: ordArt, source: reg ? reg.region_key : "national_fallback", cite: cite, rule: "높이 없음" };
      var lawM = Setback.lawMinimum(h);
      var ordM = Setback.ordinanceDistance(h, opts);
      var req = lawM;
      if (ordM != null && ordM > req) req = Math.round(ordM * 100) / 100;
      var rule;
      if (h <= 10) rule = "높이 10m 이하 부분 → " + req + "m 이상";
      else if (h <= 17) rule = "높이 10m 초과 17m 이하 부분 → " + req + "m 이상" + (ordM != null && ordM > lawM ? " (조례 " + ordM + "m > 법정 최소 " + lawM + "m)" : "");
      else rule = "높이 17m 초과 부분 → 높이의 1/2 (" + req + "m) 이상";
      if (ordM != null) rule += " [" + cite + "]";
      else rule += " [" + Setback.ARTICLE + " 법정 최소 · 조례 미확인 지역(기본값)]";
      return { applies: true, required_m: req, law_min_m: lawM, ordinance_m: ordM, region: reg ? reg.region_name : "", ordinance_name: ordName, ordinance_article: ordArt,
        source: reg ? reg.region_key : "national_fallback", unknownOrdinance: !reg, cite: cite, rule: rule };
    },
    /* 정북 경계선에서 d(m) 떨어진 위치에서 허용되는 최대 높이(m) — required() 단조함수를 역산(조례 반영) */
    maxHeightAtDistance: function (d, zone, opts) {
      var x = Number(d) || 0;
      if (!Setback.zoneApplies(zone)) return Infinity;
      if (x < 1.5) return 0;
      var lo = 0, hi = 600;
      for (var i = 0; i < 80; i++) {
        var mid = (lo + hi) / 2;
        if (Setback.required(mid, zone, opts).required_m <= x + 1e-7) lo = mid; else hi = mid;
      }
      if (lo <= 10 + 1e-4) return Math.round(lo * 100) / 100;
      if (Math.abs(lo - 17) < 0.05 && Setback.ordinanceDistance(17, opts) == null) return 17;
      return Math.floor(lo * 100) / 100;
    },
    ruleLine: function (opts) {
      var reg = BuildingOrdinance.resolveRegion(opts);
      if (reg && reg.daylight) {
        var dl = reg.daylight;
        var rt = dl.over_10m_factor != null
          ? ("높이 10m 이하 " + dl.low_le_10m + "m · 10m 초과 높이의 " + dl.over_10m_factor + "배(H÷2)")
          : ("높이 10m 이하 " + dl.low_le_10m + "m · 10~17m " + (dl.mid_10_17m || 5) + "m · 17m 초과 높이의 1/2");
        return rt + " (" + Setback.ARTICLE + " · " + (reg.ordinance_name || reg.region_name) + " " + (dl.article || "") + " — 법정 최소와 조례 중 큰 값)";
      }
      return "높이 10m 이하 1.5m · 10~17m 5m · 17m 초과 높이의 1/2 (" + Setback.ARTICLE + " · " + Setback.LAW + ") · 조례 미확인 지역(기본값)";
    },
  };

  /* ── 2-1) [2027.01.01.1] .67 A4 — 공동주택 일조 높이·동간 거리 검증 헬퍼 (「건축법」 제61조 제2항 · 시행령 제86조 제3항) ──
     · 제1호: 공동주택 각 부분 높이 ≤ 채광창 벽면에서 인접 경계까지 수평거리 × 2배(근린상업·준주거 4배)
              단서 — 다세대주택은 수평거리 1m 이상 + 조례 거리 이상이면 제1호 미적용(부산 조례 제43조② 1m → 1m+1m)
     · 제2호 같은 대지 두 동 사이 — 가목/나목/다목/라목/마목 (부산 조례 제43조③ 가목·나목 1배, 정비사업 0.8배) */
  var DaylightCheck = {
    _same: function (opts) {
      var reg = BuildingOrdinance.resolveRegion(opts);
      var ss = (reg && reg.daylight && reg.daylight.same_site) || {};
      var fb = (BuildingOrdinance.data && BuildingOrdinance.data.national_fallback && BuildingOrdinance.data.national_fallback.daylight && BuildingOrdinance.data.national_fallback.daylight.same_site) || {};
      function pick(k, dflt) { var v = ss[k]; if (v == null) v = fb[k]; if (v == null) v = dflt; return Number(v); }
      function pickOrd(k, dflt) { var v = ss[k]; if (v == null || v === "") return dflt; return Number(v); }
      return { reg: reg, pick: pick, pickOrd: pickOrd };
    },
    coHousingHeight: function (o) {
      o = o || {};
      var zone = String(o.zone || "").replace(/\s+/g, "");
      var dist = Math.max(0, Number(o.distanceM) || 0);
      var h = Math.max(0, Number(o.heightM) || 0);
      var isDadase = o.isDadase != null ? !!o.isDadase : /다세대/.test(String(o.use || ""));
      var factor = /근린상업|준주거/.test(zone) ? 4 : 2;
      var ordEx = DaylightCheck._same(o.opts || o).pick("dadase_exception_ordinance_m", 1.0);
      var exceptNeed = Math.max(1.0, ordEx);
      var exempt = isDadase && dist >= exceptNeed - 1e-9;
      var maxH = Math.round(dist * factor * 100) / 100;
      var ok = exempt || h <= maxH + 1e-6;
      var rule = exempt
        ? "다세대주택 단서 — 채광창 벽면 수평거리 " + dist + "m ≥ " + exceptNeed + "m(법 1m + 조례 " + ordEx + "m) → 제1호 높이 제한 미적용"
        : (ok
          ? "공동주택 높이 " + h + "m ≤ 수평거리 " + dist + "m × " + factor + "배 = " + maxH + "m — 기준 충족"
          : "공동주택 높이 " + h + "m > 수평거리 " + dist + "m × " + factor + "배 = " + maxH + "m — 기준 초과(높이를 낮추거나 이격을 늘려야 함)");
      return { applies: true, ok: ok, exempt: exempt, isDadase: isDadase, factor: factor, distanceM: dist, heightM: h, maxHeightM: maxH,
        exceptDistanceM: exceptNeed, article: "「건축법」 제61조 제2항·시행령 제86조 제3항 제1호", rule: rule };
    },
    sameSite: function (o) {
      o = o || {};
      var kind = String(o.kind || "facing");
      var h = Math.max(0, Number(o.lowerHeightM) || 0);
      var cx = DaylightCheck._same(o.opts || o);
      var isUrban = !!o.isUrban, imp = !!o.improvement;
      var minM = 0, rule = "";
      if (kind === "facing") {
        /* 법정 최소: 0.5배(도시형 0.25배) — 조례 거리: 부산 1배(정비사업 0.8배). 조례 미확인은 법정 최소와 같게 본다 */
        var lawF = isUrban ? 0.25 : 0.5;
        var ordF = imp ? cx.pickOrd("facing_improvement_factor", lawF) : cx.pickOrd("facing_factor", lawF);
        if (isUrban) ordF = ordF * 1.0; /* 도시형은 법 0.25배 최소가 적용 */
        minM = Math.round(Math.max(h * lawF, h * ordF) * 100) / 100;
        rule = "같은 대지 두 동 서로 마주보는 벽면(가목) — 낮은 건축물 높이 " + h + "m × " + Math.max(lawF, ordF) + "배 = " + minM + "m 이상(법정 최소 " + lawF + "배 · 조례 " + ordF + "배" + (imp ? " · 정비사업 0.8배" : "") + ")";
      } else if (kind === "mainOpening") {
        var lawO = isUrban ? 0.25 : 0.5;
        var ordO = imp ? cx.pickOrd("main_opening_improvement_factor", lawO) : cx.pickOrd("main_opening_factor", lawO);
        minM = Math.round(Math.max(10, h * lawO, h * ordO) * 100) / 100;
        rule = "주된 개구부가 낮은 건축물을 향하는 경우(나목) — max(10m, 높이 " + h + "m × " + Math.max(lawO, ordO) + "배) = " + minM + "m 이상";
      } else if (kind === "annex") {
        minM = Math.round(h * cx.pick("annex_factor", 1.0) * 100) / 100;
        rule = "부대시설·복리시설이 서로 마주보는 경우(다목) — 높이 " + h + "m × 1배 = " + minM + "m 이상";
      } else if (kind === "blankWall") {
        minM = cx.pick("blank_wall_m", 8.0);
        rule = "채광창(0.5제곱미터 이상) 없는 벽면과 측벽이 마주보는 경우(라목) — " + minM + "m 이상";
      } else if (kind === "sideWall") {
        minM = cx.pick("side_wall_m", 4.0);
        rule = "측벽과 측벽이 마주보는 경우(마목) — " + minM + "m 이상";
      }
      return { kind: kind, minM: minM, lowerHeightM: h, rule: rule, article: "「건축법 시행령」 제86조 제3항 제2호" };
    },
    sameSiteAll: function (lowerHeightM, o) {
      o = o || {};
      var base = { lowerHeightM: lowerHeightM, isUrban: !!o.isUrban, improvement: !!o.improvement, opts: o.opts || o };
      return ["facing", "mainOpening", "annex", "blankWall", "sideWall"].map(function (k) {
        var x = Object.assign({}, base, { kind: k }); return DaylightCheck.sameSite(x);
      });
    },
  };

  /* ── 3) 건축물대장 지상·지하 층수 · 건축면적 파싱 (단일 출처) ─────────────
     우선순위(지상): grndFlrCnt · floorsAbove · grnd_flr_cnt · floors_above · grndFlr · grnd_flr · 층별 데이터 지상층
     우선순위(지하): ugrndFlrCnt · floorsBelow · ugrnd_flr_cnt · floors_below · ugrndFlr · ugrnd_flr · 층별 데이터 지하층
     건축면적(대지면적과 구분): archArea · arch_area (없으면 연면적 ÷ 총층수로 근사 — 대지면적을 쓰지 않는다) */
  function firstNum(vals, minVal) {
    for (var i = 0; i < vals.length; i++) {
      var v = vals[i];
      if (v === null || v === undefined || v === "") continue;
      var n = Number(v);
      if (isFinite(n) && n >= (minVal == null ? 0 : minVal)) return n;
    }
    return null;
  }
  /* 0으로 채워진 미사용 필드(예: ugrndFlrCnt: 0)가 실제 값(ugrndFlr: 1)을 가리지 않도록 양수 최댓값을 먼저 찾는다 */
  function maxPos(vals) {
    var m = 0;
    for (var i = 0; i < vals.length; i++) {
      var v = vals[i];
      if (v === null || v === undefined || v === "") continue;
      var n = Number(v);
      if (isFinite(n) && n > m) m = n;
    }
    return m;
  }
  function floorRowIsUnder(r) {
    if (!r) return false;
    var gb = String(r.flrGb || r.flr_gb || r.flrKind || "").trim();
    var nm = String(r.flrNoNm || r.flr_name || r.name || r.floor || "").trim();
    var no = Number(r.flrNo != null ? r.flrNo : (r.floorNo != null ? r.floorNo : NaN));
    if (/지하/.test(gb) || /^지하/.test(nm) || /^지\s*\d/.test(nm) || /^B\s*\d/i.test(nm)) return true;
    if (isFinite(no) && no < 0) return true;
    return false;
  }
  function floorRowNo(r, isUnder) {
    var no = Number(r.flrNo != null ? r.flrNo : (r.floorNo != null ? r.floorNo : NaN));
    if (isFinite(no) && no !== 0) return Math.abs(no);
    var nm = String(r.flrNoNm || r.flr_name || r.name || r.floor || "");
    var m = /(\d+)/.exec(nm);
    return m ? Number(m[1]) : 0;
  }
  var BuildingLedger = {
    parse: function (b, floorRows) {
      b = b || {};
      var rows = Array.isArray(floorRows) ? floorRows : (Array.isArray(b.floorRows) ? b.floorRows : []);
      var groundAreas = {}, underAreas = {};
      var maxGroundRow = 0, maxUnderRow = 0, groundRowCount = 0, underRowCount = 0;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!r) continue;
        var isUnder = floorRowIsUnder(r);
        var no = floorRowNo(r, isUnder);
        var area = Number(r.area != null ? r.area : (r.areaM2 != null ? r.areaM2 : r.area_sqm)) || 0;
        if (isUnder) {
          underRowCount += 1;
          if (no > 0) { maxUnderRow = Math.max(maxUnderRow, no); if (!(underAreas[no] > 0) && area > 0) underAreas[no] = area; }
        } else {
          var gb = String(r.flrGb || r.flr_gb || "").trim();
          var nm = String(r.flrNoNm || r.flr_name || r.name || r.floor || "").trim();
          if (/옥탑|옥상/.test(gb) || /옥탑/.test(nm)) continue;
          groundRowCount += 1;
          if (no > 0) { maxGroundRow = Math.max(maxGroundRow, no); if (!(groundAreas[no] > 0) && area > 0) groundAreas[no] = area; }
        }
      }
      var groundFromRows = maxGroundRow || groundRowCount;
      var underFromRows = maxUnderRow || underRowCount;
      var gPos = maxPos([b.grndFlrCnt, b.grnd_flr_cnt, b.floorsAbove, b.floors_above, b.grndFlr, b.grnd_flr, b.groundFloors, groundFromRows]);
      var uPos = maxPos([b.ugrndFlrCnt, b.ugrnd_flr_cnt, b.floorsBelow, b.floors_below, b.ugrndFlr, b.ugrnd_flr, b.basementFloors, underFromRows]);
      var groundFloors = gPos > 0 ? gPos : 0;
      var basementFloors = uPos;
      groundFloors = Math.max(0, Math.min(80, Math.round(groundFloors)));
      basementFloors = Math.max(0, Math.min(15, Math.round(basementFloors)));
      var totArea = Number(b.totArea != null ? b.totArea : (b.tot_area != null ? b.tot_area : 0)) || 0;
      var archArea = Number(b.archArea != null ? b.archArea : (b.arch_area != null ? b.arch_area : 0)) || 0;
      var totalFloors = groundFloors + basementFloors;
      /* 층별 면적이 일부라도 있으면 그 값을, 없으면 연면적을 총층수로 균등 배분 */
      var fallbackArea = totalFloors > 0 ? totArea / totalFloors : 0;
      var g = groundFloors > 0 ? groundFloors : 1;
      var groundList = [];
      for (var gf = 1; gf <= g; gf++) groundList.push(groundAreas[gf] > 0 ? groundAreas[gf] : fallbackArea);
      var underList = [];
      for (var bf = 1; bf <= basementFloors; bf++) underList.push(underAreas[bf] > 0 ? underAreas[bf] : fallbackArea);
      var groundAreaSum = 0, underAreaSum = 0;
      groundList.forEach(function (x) { groundAreaSum += x; });
      underList.forEach(function (x) { underAreaSum += x; });
      /* 건축면적(건폐율 분모 아님): archArea → 없으면 1층 바닥면적/층평균 (대지면적은 절대 쓰지 않는다) */
      var footprintM2 = archArea > 0 ? archArea : (groundList[0] > 0 ? groundList[0] : fallbackArea);
      return {
        groundFloors: groundFloors || (g ? 1 : 1), basementFloors: basementFloors,
        totalFloors: totalFloors > 0 ? totalFloors : (groundFloors || 1),
        archAreaM2: archArea > 0 ? archArea : footprintM2,
        footprintM2: footprintM2,
        totalAreaM2: totArea > 0 ? totArea : (groundAreaSum + underAreaSum),
        groundAreaM2: groundAreaSum, basementAreaM2: underAreaSum,
        groundAreas: groundList, underAreas: underList,
        fromRows: rows.length > 0,
      };
    },
    isUnderRow: floorRowIsUnder,
    rowNo: floorRowNo,
  };

  /* ── 4) `합계` 4칸 요약 — 신축 · 리모델링 공용 렌더러 ─────────────────────
     spec = {
       isRemodel, floors, existingFloors, addFloors, totalHeightM,
       gfaM2, b1AreaSum, exclGroundM2, exclUnderM2,
       depositMan, monthlyMan, saleTotalMan, hideRent, hideSale, monthlyOnly
     } */
  function fmtPyeongFixed(m2) { return commaFixed((Number(m2) || 0) / PY, 1) + "평"; }
  var SummaryBar = {
    build: function (spec) {
      spec = spec || {};
      /* [2026.12.31.12] .58 8번 — pyeong:true 면 면적을 `246.7평 · 815㎡`(평 먼저), 아니면 `815㎡ · 246.7평` */
      var pyFirst = (spec.pyeong !== false);
      var areaLead = function (m2, d) {
        var sq = Number(m2) || 0, dd = d == null ? 1 : d;
        var pyT = commaFixed(sq / PY, dd) + "평", smT = comma(sq) + "㎡";
        return pyFirst ? (pyT + " · " + smT) : (smT + " · " + pyT);
      };
      var isRm = !!spec.isRemodel;
      var floors = Math.max(0, Number(spec.floors) || 0);
      var existing = Number(spec.existingFloors) || 0, add = Number(spec.addFloors) || 0;
      var height = Number(spec.totalHeightM) || 0;
      var gfa = Number(spec.gfaM2) || 0;
      var b1 = Number(spec.b1AreaSum) || 0;
      var exG = Number(spec.exclGroundM2) || 0, exU = Number(spec.exclUnderM2) || 0;
      var cells = [];
      /* ① 층수 · 높이 */
      var flTxt;
      if (isRm) flTxt = "총 " + (existing + add) + "개 층 (기존 " + existing + " · 증축 " + add + ")";
      else flTxt = floors + "개 층";
      cells.push({ k: "floors", label: "층수 · 높이", value: flTxt + " · " + height + "m", sub: "" });
      /* ② 연면적 (지하 별도) */
      cells.push({
        k: "gfa", label: "연면적",
        value: areaLead(gfa),
        sub: b1 > 0 ? "지하 " + areaLead(b1) + " 별도" : "",
      });
      /* ③ 전용 (지하 별도) */
      cells.push({
        k: "excl", label: "전용",
        value: areaLead(exG),
        sub: exU > 0 ? "지하 " + areaLead(exU) + " 별도" : (b1 > 0 ? "지하 주차·공용 제외" : ""),
      });
      /* [2027.01.01.6] .72 10번 — 대지면적(평/㎡ 모드 연동) · 건폐율(적용 % / 법정 %) · 용적률(적용 % / 법정 %) 라이브 셀 */
      var landS = Number(spec.landAreaM2) || 0;
      if (landS > 0) cells.push({ k: "land", label: "대지면적", value: areaLead(landS), sub: "" });
      var bcrApp = Number(spec.bcrPct) || 0, bcrLeg = Number(spec.legalBcrPct) || 0;
      if (bcrApp > 0 || bcrLeg > 0) {
        cells.push({ k: "bcr", label: "건폐율", value: (bcrApp > 0 ? bcrApp.toFixed(1) : "-") + "%" + (bcrLeg > 0 ? " / " + bcrLeg + "%" : ""), sub: "적용 / 법정" });
      }
      var farApp = Number(spec.farPct) || 0, farLeg = Number(spec.legalFarPct) || 0;
      if (farApp > 0 || farLeg > 0) {
        cells.push({ k: "far", label: "용적률", value: (farApp > 0 ? farApp.toFixed(1) : "-") + "%" + (farLeg > 0 ? " / " + farLeg + "%" : ""), sub: "적용 / 법정" });
      }
      /* ④ 보증금 · 월세 (또는 분양가) — [2026.12.31.13] .59 9번: 리모델링도 신축과 100% 같은 `보증금 · 월세` 병기 */
      var moneyCell;
      if (spec.hideRent) {
        moneyCell = {
          k: "money", label: "예상 분양가",
          value: (Number(spec.saleTotalMan) > 0 ? fmtMan(spec.saleTotalMan) + "원" : "-"),
          sub: "구분분양 합계",
        };
      } else {
        var parts = "보증금 " + fmtMan(spec.depositMan) + " / 월세 " + fmtMan(spec.monthlyMan);
        var sub = isRm ? "리모델링 후 층별 합계" : "";
        if (!isRm && !spec.hideSale && Number(spec.saleTotalMan) > 0) sub = "분양가 " + fmtMan(spec.saleTotalMan) + "원";
        moneyCell = { k: "money", label: "보증금 · 월세", value: parts, sub: sub };
      }
      cells.push(moneyCell);
      return { cells: cells, text: cells.map(function (c) { return c.label + " " + c.value + (c.sub ? " (" + c.sub + ")" : ""); }).join(" · ") };
    },
    render: function (spec) {
      var out = SummaryBar.build(spec);
      return '<span class="deck-fs-sum-grid n' + out.cells.length + '">' + out.cells.map(function (c) {
        return '<span class="deck-fs-sum-cell" data-sum="' + c.k + '"><span class="deck-fs-sum-lbl">' + escapeHtml(c.label) + '</span>' +
          '<b class="deck-fs-sum-val">' + escapeHtml(c.value) + '</b>' +
          (c.sub ? '<span class="deck-fs-sum-sub">' + escapeHtml(c.sub) + '</span>' : '') + '</span>';
      }).join("") + '</span>';
    },
  };
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }

  /* ── 5) `?` 풍선도움말 리사이저 — resize: both(가로+세로) · 항목별 저장 · 닫힘 가드 ──
     map.js · manager.js · deck_ui.js 3곳이 같은 로직을 쓰도록 단일 모듈로 통합. */
  function TooltipResizer(opts) {
    opts = opts || {};
    this.isNarrow = opts.isNarrow || function () { return false; };
    this.minW = opts.minW || 280;
    this.maxW = opts.maxW || 680;
    this.minH = opts.minH || 90;
    this.storeKey = opts.storeKey || "bibi_tip_size_v1";
    this.onEnd = opts.onEnd || null;
    this.resizing = false;
    this.lastEndAt = 0;
  }
  TooltipResizer.prototype._store = function () {
    try {
      var raw = (root.localStorage && root.localStorage.getItem(this.storeKey)) || "{}";
      var o = JSON.parse(raw);
      return (o && typeof o === "object") ? o : {};
    } catch (e) { return {}; }
  };
  TooltipResizer.prototype.get = function (key) {
    if (!key) return null;
    var o = this._store();
    var v = o[key];
    if (!v) return null;
    if (typeof v === "number") return { w: v, h: 0 };
    return { w: Number(v.w) || 0, h: Number(v.h) || 0 };
  };
  TooltipResizer.prototype.save = function (key, w, h) {
    if (!key) return;
    try {
      var o = this._store();
      var rec = {};
      if (w >= this.minW) rec.w = Math.max(this.minW, Math.min(this.maxW, Math.round(w)));
      if (h >= this.minH) rec.h = Math.max(this.minH, Math.min(Math.round((root.innerHeight || 900) * 0.85), Math.round(h)));
      if (rec.w || rec.h) o[key] = rec; else delete o[key];
      root.localStorage.setItem(this.storeKey, JSON.stringify(o));
    } catch (e) {}
  };
  TooltipResizer.prototype.apply = function (el, key) {
    if (!el) return;
    if (this.isNarrow()) {
      el.style.width = "92vw"; el.style.maxWidth = "92vw"; el.style.minWidth = "0";
      el.style.height = ""; el.style.maxHeight = "";
      return;
    }
    var rec = this.get(key) || { w: 0, h: 0 };
    el.style.minWidth = this.minW + "px";
    if (rec.w >= this.minW) {
      el.style.maxWidth = "min(" + this.maxW + "px, 92vw)";
      el.style.width = Math.min(this.maxW, rec.w) + "px";
    } else {
      el.style.maxWidth = "min(460px, 90vw)";
      el.style.width = "";
    }
    if (rec.h >= this.minH) {
      el.style.height = rec.h + "px";
      el.style.maxHeight = "min(80vh, 640px)";
    } else {
      el.style.height = "";
      el.style.maxHeight = "";
    }
  };
  TooltipResizer.prototype.start = function (el, ev) {
    if (!el || this.isNarrow()) return false;
    var r = el.getBoundingClientRect();
    var cx = (ev && ev.clientX != null ? ev.clientX : (ev && ev.touches && ev.touches[0] ? ev.touches[0].clientX : -1));
    var cy = (ev && ev.clientY != null ? ev.clientY : (ev && ev.touches && ev.touches[0] ? ev.touches[0].clientY : -1));
    if (cx < 0 || cy < 0) { this.resizing = false; return false; }
    /* 오른쪽-아래 모서리 20px 이내에서 시작하면 리사이즈 드래그로 간주 */
    if (cx >= r.right - 20 && cy >= r.bottom - 20) {
      this.resizing = true;
      el.style.maxWidth = "min(" + this.maxW + "px, 92vw)";
      el.style.maxHeight = "80vh";
      return true;
    }
    this.resizing = false;
    return false;
  };
  TooltipResizer.prototype.end = function (el, key) {
    if (!el || this.isNarrow()) { this.resizing = false; return; }
    if (this.resizing && key) {
      var r = el.getBoundingClientRect();
      this.save(key, r.width, r.height);
      this.apply(el, key);
    }
    if (this.resizing) this.lastEndAt = Date.now();
    this.resizing = false;
    if (this.onEnd) { try { this.onEnd(el, key); } catch (e) {} }
  };
  /* 리사이즈 드래그 직후(마우스 뗀 직후) 발생하는 document click 으로 툴팁이 닫히지 않게 */
  TooltipResizer.prototype.guard = function () {
    return this.resizing || (Date.now() - this.lastEndAt) < 450;
  };

  /* ── 6) [2026.12.31.7] .53 — 한국 전화번호 하이픈 포맷터 (단일 출처) ────────────
     기존 manager.js #sOfficePhone 전용 formatPhoneKr 를 공통 모듈로 옮겨
     매도(임대인) 정보 연락처(#fOwnerPhone)·사무소 연락처(#sOfficePhone)가 같은 규칙을 쓴다.
     · 15xx~18xx 대표번호 4-4 · 050x 4-4-4 · 02 2/3/4-4 · 01x 3-4-4 · 그 외 지역번호 3-3-4 */
  function formatPhoneKr(raw) {
    var d = String(raw == null ? "" : raw).replace(/\D/g, "");
    if (!d) return "";
    d = d.slice(0, 12);
    if (/^1[5-8]\d{2}/.test(d)) {
      if (d.length <= 4) return d;
      return d.slice(0, 4) + "-" + d.slice(4, 8);
    }
    if (/^050\d/.test(d)) {
      if (d.length <= 4) return d;
      if (d.length <= 8) return d.slice(0, 4) + "-" + d.slice(4);
      return d.slice(0, 4) + "-" + d.slice(4, 8) + "-" + d.slice(8, 12);
    }
    if (d.indexOf("02") === 0) {
      if (d.length <= 2) return d;
      if (d.length <= 5) return "02-" + d.slice(2);
      if (d.length <= 9) return "02-" + d.slice(2, 5) + "-" + d.slice(5, 9);
      return "02-" + d.slice(2, 6) + "-" + d.slice(6, 10);
    }
    if (/^01\d/.test(d)) {
      if (d.length <= 3) return d;
      if (d.length <= 7) return d.slice(0, 3) + "-" + d.slice(3, 7);
      return d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7, 11);
    }
    if (d.length <= 3) return d;
    if (d.length <= 6) return d.slice(0, 3) + "-" + d.slice(3);
    if (d.length <= 10) return d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6, 10);
    return d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7, 11);
  }
  /* 입력 중 커서 위치를 유지하며 하이픈을 자동으로 넣는다(blur 시 최종 정리) */
  function bindPhoneInput(el, opts) {
    if (!el) return;
    opts = opts || {};
    if (opts.live !== false) {
      el.addEventListener("input", function () {
        var before = el.value;
        var pos = el.selectionStart == null ? before.length : el.selectionStart;
        var digitsBefore = String(before).slice(0, pos).replace(/\D/g, "").length;
        var formatted = formatPhoneKr(before);
        if (formatted !== before) {
          el.value = formatted;
          var cnt = 0, idx = formatted.length;
          for (var i = 0; i < formatted.length; i++) {
            if (/\d/.test(formatted[i])) cnt++;
            if (cnt >= digitsBefore) { idx = i + 1; break; }
          }
          try { el.setSelectionRange(idx, idx); } catch (e) {}
        }
      });
    }
    el.addEventListener("blur", function () { el.value = formatPhoneKr(el.value); });
  }
  var Phone = { formatKr: formatPhoneKr, bind: bindPhoneInput };

  /* ══ [2027.01.01.5] .71 — 취득가액 미입력(0원) 자동 추정 단일 헬퍼 ═══════════════════════════
     · acqMan > 0(사용자 입력·등기부 거래가액) → 항상 그 값이 최우선(mode: "user")
     · 증여·상속 → 등기원인일 연도 개별공시지가(만원/㎡) × 대지면적 × 지분 (mode: "gongsi")
     · 매매·보존·기타·미상 → 환산취득가액 = 양도가액 × 취득 당시 기준시가 ÷ 양도 당시 기준시가 (mode: "hwanSan")
         · 1990-01-01 이전 취득은 1990-01-01 의제취득일 기준(소득세법 제97조②·시행령 제163조)
         · 공시지가 이력(최근 25년) 범위 밖이면 보유 중 가장 오래된 공시지가 사용 + 안내 문구
     · 공시지가 이력 자체가 없으면 mode: "unknown" (조용히 0원으로 과세하지 않도록 화면에 경고 표시)
     입력: { acqMan, saleMan, cause, acquireDate, saleDate, trend[만원/㎡], trendLabels, areaM2, shareFrac } */
  var DEEMED_DATE = "1990-01-01";
  function acqValueEstimate(o) {
    o = o || {};
    var acq = Math.max(0, Number(o.acqMan) || 0);
    var sale = Math.max(0, Number(o.saleMan) || 0);
    var trend = Array.isArray(o.trend) ? o.trend : [];
    var labels = Array.isArray(o.trendLabels) ? o.trendLabels : [];
    var n = Math.min(trend.length, labels.length);
    var pts = [];
    for (var i = 0; i < n; i++) {
      var p = Number(trend[i]); var y = String(labels[i] || "").slice(0, 4);
      if (isFinite(p) && p > 0 && y) pts.push({ y: y, p: p });
    }
    pts.sort(function (a, b) { return a.y < b.y ? -1 : (a.y > b.y ? 1 : 0); });
    if (acq > 0) return { mode: "user", costMan: acq, estimated: false, label: "직접 입력", note: "", atYear: "", usedYear: "", deemedDate: "" };
    function priceFor(year) {
      if (!pts.length || !year) return null;
      var exact = null, nearest = null;
      for (var k = 0; k < pts.length; k++) {
        if (pts[k].y === year) exact = pts[k];
        if (pts[k].y <= year) nearest = pts[k];
      }
      if (exact) return { price: exact.p, usedYear: exact.y, exact: true, oldest: false };
      if (!nearest) return { price: pts[0].p, usedYear: pts[0].y, exact: false, oldest: true };
      return { price: nearest.p, usedYear: nearest.y, exact: false, oldest: false };
    }
    if (!pts.length) {
      return { mode: "unknown", costMan: 0, estimated: false, label: "취득가액 미확인", note: "공시지가 이력이 없어 자동 추정할 수 없습니다 — 취득가액을 직접 입력하세요.", atYear: "", usedYear: "", deemedDate: "" };
    }
    var cause = String(o.cause || "");
    var acqDate = String(o.acquireDate || "").slice(0, 10);
    var saleDate = String(o.saleDate || "").slice(0, 10);
    var salePt = priceFor(saleDate.slice(0, 4) || pts[pts.length - 1].y) || pts[pts.length - 1];
    if (!saleDate) salePt = pts[pts.length - 1];
    if (cause === "증여" || cause === "상속") {
      var area = Math.max(0, Number(o.areaM2) || 0);
      var frac = (o.shareFrac != null && isFinite(Number(o.shareFrac)) && Number(o.shareFrac) > 0) ? Number(o.shareFrac) : 1;
      var ay = acqDate ? acqDate.slice(0, 4) : "";
      var apt = priceFor(ay);
      if (area <= 0 || !(apt && apt.price > 0)) {
        return { mode: "unknown", costMan: 0, estimated: false, label: cause + " 취득가 추정 불가", note: "취득일 또는 대지면적을 확인할 수 없어 " + cause + "일 공시지가로 추정하지 못했습니다 — 취득가액을 직접 입력하세요.", atYear: ay, usedYear: "", deemedDate: "" };
      }
      var ap = apt.price;
      var costG = Math.round(ap * area * frac);
      var noteG = "참고: " + cause + "일 공시지가 추정 (신고 평가액 있으면 직접 수정)";
      if (!apt.exact) noteG += " · " + (apt.oldest ? (ay + "년 이력 없음 → 가장 오래된 " + apt.usedYear + "년 공시지가 사용") : (ay + "년 이력 없음 → " + apt.usedYear + "년 공시지가 사용"));
      return {
        mode: "gongsi", costMan: costG, estimated: true, label: cause + " 취득가 공시지가 추정", note: noteG,
        atYear: ay, usedYear: apt.usedYear, deemedDate: "", exact: !!apt.exact,
        priceAcqManPerM2: ap, areaM2: area, shareFrac: frac,
        basisText: ap + "만원/㎡ × " + area + "㎡ × 지분 " + Math.round(frac * 10000) / 100 + "%",
      };
    }
    /* 매매·보존·기타·미상 → 환산취득가액 */
    var deemed = "";
    var acqYear = acqDate ? acqDate.slice(0, 4) : "";
    if (acqDate && acqDate < DEEMED_DATE) { deemed = DEEMED_DATE; acqYear = "1990"; }
    var acqPt = priceFor(acqYear);
    if (!(acqPt && acqPt.price > 0) || !(sale > 0) || !(salePt && salePt.price > 0)) {
      return { mode: "unknown", costMan: 0, estimated: false, label: "취득가액 미확인", note: "취득일을 확인할 수 없어 환산취득가액을 산출하지 못했습니다 — 취득가액을 직접 입력하세요.", atYear: acqYear, usedYear: "", deemedDate: deemed };
    }
    var costH = Math.round(sale * acqPt.price / salePt.price);
    var noteH = "환산취득가액 = 양도가액 " + fmtMan(sale) + "원 × 취득 당시 기준시가 ÷ 양도 당시 기준시가";
    if (deemed) noteH += " · " + DEEMED_DATE + " 의제취득일 기준";
    if (!acqPt.exact) {
      noteH += " · " + (acqPt.oldest && deemed ? "※ 의제취득일 공시지가 미확인 — " : "※ " + acqYear + "년 공시지가 이력 없음 — ") + "가장 오래된 " + acqPt.usedYear + "년 공시지가 사용";
    }
    return {
      mode: "hwanSan", costMan: costH, estimated: true, label: "환산취득가액", note: noteH,
      atYear: acqYear, usedYear: acqPt.usedYear, deemedDate: deemed, exact: !!acqPt.exact,
      priceAcqManPerM2: acqPt.price, priceSaleManPerM2: salePt.price,
      basisText: "양도가액 " + fmtMan(sale) + "원 × " + acqPt.price + "만원/㎡(" + acqPt.usedYear + ") ÷ " + salePt.price + "만원/㎡(" + salePt.usedYear + ")" + (deemed ? " · 의제취득일 " + DEEMED_DATE : ""),
    };
  }
  function apyValid(v) { return !!(v && v.price > 0); }
  BS.acqValueEstimate = acqValueEstimate;
  BS.DEEMED_ACQ_DATE = DEEMED_DATE;

  BS.comma = comma;
  BS.commaFixed = commaFixed;
  BS.Phone = Phone;
  BS.fmtMan = fmtMan;
  BS.fmtManWon = fmtManWon;
  BS.fmtWon = fmtWon;
  BS.fmtEokShort = fmtEokShort;
  BS.fmtPyeong = fmtPyeong;
  BS.PY = PY;
  /* [2026.12.31.14] .60 7번 — 면적 단위·조사 공통 헬퍼 단일 출처 */
  BS.unitIsPyeong = unitIsPyeong;
  BS.areaOne = areaOne;
  BS.areaSqm = areaSqm;
  BS.areaPyeong = areaPyeong;
  BS.areaPair = areaPair;
  BS.areaPairDot = areaPairDot;
  BS.areaLabeled = areaLabeled;
  BS.areaLabel = areaLabeled;
  BS.legalArea = legalArea;
  BS.hasBatchim = hasBatchim;
  BS.josa = josa;
  /* [2026.12.31.14] .60 9번 — 매각가 / 분양가 라벨 단일 출처 */
  BS.salePriceLabel = function (isSaleType) { return isSaleType ? "분양가" : "매각가"; };
  BS.saleBasisLabel = function (isSaleType) { return isSaleType ? "분양가 기준" : "매각가 기준"; };
  BS.escapeHtml = escapeHtml;
  BS.Setback = Setback;
  BS.BuildingOrdinance = BuildingOrdinance;
  BS.DaylightCheck = DaylightCheck;
  BS.BuildingLedger = BuildingLedger;
  BS.SummaryBar = SummaryBar;
  BS.TooltipResizer = TooltipResizer;
  root.BibiShared = BS;
  if (typeof module !== "undefined" && module.exports) module.exports = BS;
})(typeof window !== "undefined" ? window : this);
