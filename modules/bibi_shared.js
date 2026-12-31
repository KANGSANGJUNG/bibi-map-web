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
     `39.1평(39.1평)` 처럼 같은 단위가 중복됐다. 두 표기가 같아지면 괄호를 붙이지 않는다(단일 표기). */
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

  /* ── 2) 일조권 사선제한 — 「건축법」 제61조 제1항 (법률 제21880호 · 2026.11.12 시행) ──
     · 10m 이하 부분       : 정북 경계선에서 1.5m 이상
     · 10m 초과 17m 이하   : 5m 이상 (2026.11.12 신설 구간)
     · 17m 초과 부분       : 높이의 1/2 이상
     전용주거·일반주거지역에만 적용한다. */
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
    /* 높이 h(m)인 부분이 정북 대지경계선에서 띄어야 하는 최소 거리(m) */
    required: function (heightM, zone) {
      var h = Number(heightM) || 0;
      if (!Setback.zoneApplies(zone)) {
        return { applies: false, required_m: 0, rule: "전용·일반주거지역이 아니어서 「건축법」 제61조 제1항 미적용" };
      }
      if (h <= 0) return { applies: true, required_m: 0, rule: "높이 없음" };
      if (h <= 10) return { applies: true, required_m: 1.5, rule: "높이 10m 이하 부분 → 1.5m 이상" };
      if (h <= 17) return { applies: true, required_m: 5, rule: "높이 10m 초과 17m 이하 부분 → 5m 이상" };
      return { applies: true, required_m: Math.round(h * 50) / 100, rule: "높이 17m 초과 부분 → 높이의 1/2 (" + (Math.round(h * 50) / 100) + "m) 이상" };
    },
    /* 정북 경계선에서 d(m) 떨어진 위치에서 허용되는 최대 높이(m) */
    maxHeightAtDistance: function (d, zone) {
      var x = Number(d) || 0;
      if (!Setback.zoneApplies(zone)) return Infinity;
      if (x < 1.5) return 0;
      if (x < 5) return 10;
      if (x < 8.5) return 17;
      return 2 * x;
    },
    ruleLine: function () {
      return "높이 10m 이하 1.5m · 10~17m 5m · 17m 초과 높이의 1/2 (" + Setback.ARTICLE + " · " + Setback.LAW + ")";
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
      return '<span class="deck-fs-sum-grid">' + out.cells.map(function (c) {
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
  BS.BuildingLedger = BuildingLedger;
  BS.SummaryBar = SummaryBar;
  BS.TooltipResizer = TooltipResizer;
  root.BibiShared = BS;
  if (typeof module !== "undefined" && module.exports) module.exports = BS;
})(typeof window !== "undefined" ? window : this);
