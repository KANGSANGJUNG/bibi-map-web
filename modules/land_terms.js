/* ═══════════════════════════════════════════════════════════════════════════
 * modules/land_terms.js — [2027.01.01.19] .85 5번
 *
 * LandTerms — 토지이용계획 '지역 · 지구 · 구역' 칩의 쉬운 한국어 설명 · 판단 요약 단일 출처(window.LandTerms)
 *
 *   · map.js 토지 탭 `지역 · 지구 · 구역` 카드에서 쓴다.
 *   · 칩(예: 광로3류(폭 40~50m)(접합) · 제3종일반주거지역 · 제1종지구단위계획구역)에
 *     마우스를 올리거나(모바일 탭) 공용 툴팁(helpTipHtml)으로 쉬운 설명을 띄운다.
 *   · 카드 상단 1줄 판단 요약 배너:
 *       (저촉) 1건 이상 → warn(주의) · 그 외 주요 규제 → note(참고) · 일반 용도지역·(접합)만 → ok(안심)
 *   · 순수 ES5 — quickjs 단위 테스트에서 그대로 로드 가능.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var VERSION = "2027.01.02.11";

  /* 주요 규제(참고 배너 대상) 키워드 — 개발제한·가축사육제한·군사·문화재·학교환경·토지거래허가 등 */
  var RESTRICT_RE = /개발제한|가축사육|군사|군작전|국방|문화재|문화유산|학교환경|교육환경|토지거래|상수원|자연공원|농업진흥|보전산지|보안림|산지보전|고도지구|방화지구|미관지구|풍치지구|시설보호|비행안전|가로구역별|특별보호|생태|경관|야생생물|환경보전|수도용지|하천|철도|전력|가스|유류|폐기물|장애물|위험물|습지|보호구역|제한구역|허가구역|정화구역|보존지구|보호지구|특별관리|재해|위험지구|취락지구|수산자원|공원|녹지지구|단지조성|택지개발|산업단지|유통단지|관광특구|경제자유/;

  /* 쉬운 한국어 용어 사전 — 위에서부터 먼저 맞는 항목 사용 */
  var GLOSSARY = [
    { re: /개발제한구역/, title: "개발제한구역 (그린벨트)", desc: "도시 주변을 보존하기 위해 건축·개발을 크게 제한하는 구역이에요. 건물을 짓거나 땅을 바꾸려면 별도 허가가 필요해요." },
    { re: /가축사육제한/, title: "가축사육제한구역", desc: "일정 거리 안에서 가축을 키우는 것이 제한되는 구역이에요. 축사·농장 계획이 있다면 꼭 확인하세요." },
    { re: /군사|군작전|국방|비행안전/, title: "군사 관련 보호구역", desc: "군사 시설을 보호하기 위해 건물 높이·용도가 제한되는 구역이에요." },
    { re: /문화재|문화유산/, title: "문화재 보호구역", desc: "문화재 주변의 건축·개발이 제한되는 구역이에요. 현상변경 허가가 필요한지 확인하세요." },
    { re: /학교환경|교육환경|정화구역/, title: "학교 환경 정화구역", desc: "학교 주변에서 유해한 시설이 들어오지 못하도록 제한하는 구역이에요." },
    { re: /토지거래/, title: "토지거래계약허가구역", desc: "일정 면적 이상의 땅을 거래할 때 시장·군수·구청장의 허가가 필요한 구역이에요." },
    { re: /상수원|수도용지|수변구역/, title: "상수원 보호구역", desc: "깨끗한 물을 지키기 위해 오염 우려 시설·건축이 제한되는 구역이에요." },
    { re: /자연공원|도립공원|국립공원/, title: "자연공원 구역", desc: "공원으로 지정된 곳으로, 건축·개발에 공원계획에 따른 제한이 있어요." },
    { re: /가로구역별\s*최고높이/, title: "가로구역별 최고높이 제한지역", desc: "큰길을 따라 건물 높이의 상한이 정해진 곳이에요. 표시된 최고높이(예: 48m)를 넘겨 지을 수 없어요." },
    { re: /지구단위계획구역|지구단위계획/, title: "", desc: "구역 안 건물의 용도·층수·높이·배치를 도시계획으로 미리 정해 둔 곳이에요. 계획 내용에 맞게 지어야 해요." },
    { re: /제\s*1\s*종\s*일반\s*주거\s*지역/, title: "제1종일반주거지역", desc: "주로 단독주택을 짓는 낮은 밀도의 주거지역이에요. 법정 상한은 건폐율 50%·용적률 100%예요." },
    { re: /제\s*2\s*종\s*일반\s*주거\s*지역/, title: "제2종일반주거지역", desc: "다세대·연립 등 중층 주택이 중심인 주거지역이에요. 법정 상한은 건폐율 60%·용적률 150%예요." },
    { re: /제\s*3\s*종\s*일반\s*주거\s*지역/, title: "제3종일반주거지역", desc: "아파트 등 고층 주택이 중심인 주거지역이에요. 법정 상한은 건폐율 50%·용적률 250%예요." },
    { re: /준\s*주거\s*지역/, title: "준주거지역", desc: "주거와 상업·업무 기능이 함께 있는 지역이에요. 법정 상한은 건폐율 70%·용적률 400%예요." },
    { re: /제\s*1\s*종\s*전용\s*주거\s*지역/, title: "제1종전용주거지역", desc: "단독주택만 짓는 전용 주거지역이에요. 법정 상한은 건폐율 50%·용적률 100%예요." },
    { re: /제\s*2\s*종\s*전용\s*주거\s*지역/, title: "제2종전용주거지역", desc: "공동주택 위주의 전용 주거지역이에요. 법정 상한은 건폐율 50%·용적률 150%예요." },
    { re: /중심\s*상업\s*지역/, title: "중심상업지역", desc: "도심 한복판의 상업·업무 중심 지역이에요. 법정 상한은 건폐율 90%·용적률 1,500%예요." },
    { re: /일반\s*상업\s*지역/, title: "일반상업지역", desc: "상업·업무 기능이 중심인 지역이에요. 법정 상한은 건폐율 80%·용적률 1,300%예요." },
    { re: /근린\s*상업\s*지역/, title: "근린상업지역", desc: "동네 생활을 돕는 상업 지역이에요. 법정 상한은 건폐율 70%·용적률 900%예요." },
    { re: /유통\s*상업\s*지역/, title: "유통상업지역", desc: "물류·유통 시설 중심의 상업 지역이에요. 법정 상한은 건폐율 80%·용적률 1,100%예요." },
    { re: /전용\s*공업\s*지역/, title: "전용공업지역", desc: "공장만 짓는 공업 전용 지역이에요. 법정 상한은 건폐율 70%·용적률 300%예요." },
    { re: /일반\s*공업\s*지역/, title: "일반공업지역", desc: "공장 중심의 공업 지역이에요. 법정 상한은 건폐율 70%·용적률 350%예요." },
    { re: /준\s*공업\s*지역/, title: "준공업지역", desc: "공장과 주거·상업이 섞인 지역이에요. 법정 상한은 건폐율 70%·용적률 400%예요." },
    { re: /보전\s*녹지\s*지역/, title: "보전녹지지역", desc: "녹지를 보존하기 위한 지역이에요. 법정 상한은 건폐율 20%·용적률 80%예요." },
    { re: /생산\s*녹지\s*지역/, title: "생산녹지지역", desc: "농업·생산 활동을 위한 녹지 지역이에요. 법정 상한은 건폐율 20%·용적률 100%예요." },
    { re: /자연\s*녹지\s*지역/, title: "자연녹지지역", desc: "자연을 지키며 제한적으로 쓰는 녹지 지역이에요. 법정 상한은 건폐율 20%·용적률 100%예요." },
    { re: /보전\s*관리\s*지역/, title: "보전관리지역", desc: "자연환경·생태계를 보전하는 관리 지역이에요. 법정 상한은 건폐율 20%·용적률 80%예요." },
    { re: /생산\s*관리\s*지역/, title: "생산관리지역", desc: "농업·임업·생산 활동을 위한 관리 지역이에요. 법정 상한은 건폐율 20%·용적률 100%예요." },
    { re: /계획\s*관리\s*지역/, title: "계획관리지역", desc: "계획적으로 개발할 수 있는 관리 지역이에요. 법정 상한은 건폐율 40%·용적률 100%예요." },
    { re: /농림\s*지역/, title: "농림지역", desc: "농업·임업을 위해 관리하는 지역이에요. 법정 상한은 건폐율 20%·용적률 80%예요." },
    { re: /자연환경\s*보전\s*지역/, title: "자연환경보전지역", desc: "자연환경을 그대로 지키는 지역이에요. 법정 상한은 건폐율 20%·용적률 80%예요." },
    { re: /취락\s*지구/, title: "취락지구", desc: "흩어져 있는 마을(취락)을 정비하기 위해 지정한 구역이에요." },
    { re: /농업\s*진흥\s*구역/, title: "농업진흥구역", desc: "농업을 꾸준히 키우기 위해 보전하는 구역이에요. 농업 외 용도로 쓰기 어려워요." },
    { re: /보전\s*산지/, title: "보전산지", desc: "산림을 보호하기 위해 지정한 산지예요. 개발하려면 별도 절차와 허가가 필요해요." },
    { re: /상대\s*정비\s*구역|정비\s*구역|재개발\s*구역|재건축\s*구역/, title: "정비구역", desc: "재개발·재건축 등 정비사업을 위해 지정한 구역이에요." },
    { re: /토지거래계약\s*허가/, title: "토지거래계약허가구역", desc: "일정 면적 이상 토지를 거래할 때 허가가 필요한 구역이에요." },
    { re: /에너지\s*이용\s*효율/, title: "에너지이용 효율화구역", desc: "건물 에너지 사용을 줄이기 위한 계획을 함께 세워야 하는 구역이에요." }
  ];

  /* [2027.01.02.7] .94 5번 — 가로구역별 최고높이 제한지역은 같은 이름이 두 줄(기준높이 105m · 최고높이 145m)로
     내려올 수 있어, 칩 라벨과 툴팁에 어느 높이인지(`(기준 105m)` / `(최고 145m)`)를 함께 보여 구분되게 한다. */
  var HEIGHT_RE = /^(가로구역별\s*최고높이\s*제한지역)\s*\(\s*(기준높이|최고높이)\s*([0-9]+(?:\.[0-9]+)?)\s*m\s*\)/;
  function heightInfo(text) {
    var m = HEIGHT_RE.exec(String(text == null ? "" : text));
    if (!m) return null;
    return { name: normalizeDup(m[1]), kind: (m[2].indexOf("기준") === 0 ? "기준" : "최고"), kindFull: m[2], m: m[3] };
  }
  /* 칩 표시용 이름 — 높이 구분이 있으면 `(기준 105m)` / `(최고 145m)` 로 짧게 붙인다 */
  function displayLabel(text) {
    var p = splitLaw(text);
    var label = normalizeDup(p.label);
    var hi = heightInfo(label);
    if (!hi) return label;
    return hi.name + " (" + hi.kind + " " + hi.m + "m)";
  }

  var ROAD_RE = /^(광로|대로|중로|소로)\s*(\d)\s*류/;
  var ROAD_KIND = { "광로": "아주 큰길", "대로": "큰길", "중로": "중간 길", "소로": "작은 길" };

  function splitLaw(text) {
    var raw = String(text == null ? "" : text);
    var m = raw.match(/<([^<>]+)>\s*$/);
    var law = m ? m[1].trim() : "";
    var label = m ? raw.slice(0, m.index).trim() : raw;
    return { label: label, law: law };
  }
  function normalizeDup(label) {
    return String(label || "")
      .replace(/(\(\s*접합\s*\)\s*){2,}/g, "(접합)")
      .replace(/(\(\s*저촉\s*\)\s*){2,}/g, "(저촉)")
      .replace(/\s+/g, " ").trim();
  }
  function isOver(text) { return /\(\s*저촉\s*\)/.test(String(text || "")); }
  function isAdj(text) { return /\(\s*접합\s*\)/.test(String(text || "")); }
  function isRestricted(text) { return RESTRICT_RE.test(String(text || "")); }
  function stripMarks(label) {
    return normalizeDup(String(label || "").replace(/\(\s*접합\s*\)/g, "").replace(/\(\s*저촉\s*\)/g, ""));
  }
  /* 표시용 짧은 이름 — 꼬리표 <법령> · 꼬리 괄호(일자·높이 등)를 떼고 이름만 */
  function shortName(text) {
    var p = splitLaw(text);
    var s = p.label;
    var prev = null;
    while (s !== prev) { prev = s; s = s.replace(/\s*\([^()]*\)\s*$/, "").trim(); }
    return stripMarks(s || p.label).trim();
  }
  function uniq(arr) {
    var out = [], seen = {};
    (arr || []).forEach(function (t) {
      var k = normalizeDup(t);
      if (!k || seen[k]) return;
      seen[k] = 1; out.push(t);
    });
    return out;
  }

  /* 칩 하나의 쉬운 설명 — { title, lines: [문장...] } */
  function describe(text, lawOverride) {
    var p = splitLaw(text);
    var label = normalizeDup(p.label);
    var law = lawOverride || p.law || "";
    var base = stripMarks(label) || label;
    var adj = isAdj(label), over = isOver(label);
    var title = base, desc = "";
    var hi = heightInfo(label);
    var g = null;
    if (hi) {
      title = hi.name + " (" + hi.kind + " " + hi.m + "m)";
      desc = (hi.kind === "최고")
        ? "가로구역에서 지을 수 있는 건물의 최고높이는 " + hi.m + "m예요. 이 높이를 넘겨 지을 수 없어요."
        : "가로구역별 최고높이를 정할 때 기준이 되는 높이(기준높이)가 " + hi.m + "m인 곳이에요. 이 구역의 최고높이는 따로 고시된 값을 함께 확인하세요.";
    } else {
      for (var i = 0; i < GLOSSARY.length; i++) {
        if (GLOSSARY[i].re.test(base) || GLOSSARY[i].re.test(label)) { g = GLOSSARY[i]; break; }
      }
      if (g) { title = g.title || base; desc = g.desc; }
    }
    var mr = ROAD_RE.exec(base);
    if (!g && mr) {
      var series = mr[1], kind = ROAD_KIND[series] || "도로";
      var mw = base.match(/폭\s*([\d.]+)\s*m?\s*[~～\-]\s*([\d.]+)\s*m/);
      var widthTxt = mw ? ("폭 " + mw[1].replace(/\.0$/, "") + "~" + mw[2].replace(/\.0$/, "") + "m") : "";
      title = base + (widthTxt ? " — " + widthTxt + " " + kind : " — " + kind);
      desc = (widthTxt ? widthTxt + " " + kind + "이에요. " : "") + series + "는 도로의 폭과 역할로 나눈 도로 등급이에요. 땅이 이 도로에 맞닿아 있으면(접합) 맹지(길 없는 땅)가 아니에요.";
    }
    if (!desc) {
      desc = "토지이용계획확인서에 표시되는 지역·지구·구역이에요. 자세한 내용은 토지이음 토지이용계획 원문에서 확인하세요.";
    }
    var lines = ["· " + desc];
    if (adj) lines.push("· (접합) 땅이 도로·시설에 맞닿아 있음 — 맹지 아님");
    if (over) lines.push("· (저촉) 땅 일부가 도로·시설 예정지에 걸림 — 면적·보상 확인 필요");
    if (law) lines.push("· 근거 법령: " + law);
    return { title: title, lines: lines, adj: adj, over: over, law: law };
  }

  /* 카드 상단 1줄 판단 요약 — { level: "warn"|"note"|"ok", count, name, text, items } */
  function verdict(plan) {
    plan = plan || {};
    var zones = Array.isArray(plan.land_use_zones) ? plan.land_use_zones : [];
    var others = Array.isArray(plan.other_laws) ? plan.other_laws : [];
    var ez = Array.isArray(plan.ez_items) ? plan.ez_items : [];
    var all = uniq([].concat(zones, others, ez));
    var over = all.filter(isOver);
    if (over.length) {
      return {
        level: "warn", count: over.length, name: shortName(over[0]), items: over,
        text: "⚠ 땅 일부가 도로·시설에 걸쳐 있어요(저촉) — 실제 건축 가능 면적·보상 여부를 확인하세요."
      };
    }
    var notes = uniq([].concat(others, ez, zones.filter(isRestricted))).filter(function (t) { return !isOver(t); });
    if (notes.length) {
      var nm = shortName(notes[0]);
      return {
        level: "note", count: notes.length, name: nm, items: notes,
        text: "참고: " + nm + " 등 확인이 필요한 규제가 " + notes.length + "건 있어요."
      };
    }
    return { level: "ok", count: 0, name: "", items: [],
      text: "✅ 특이 제한 사항 없음 (도로 접합 포함)" };
  }

  var LandTerms = {
    VERSION: VERSION,
    GLOSSARY: GLOSSARY,
    splitLaw: splitLaw, normalizeDup: normalizeDup, isOver: isOver, isAdj: isAdj, isRestricted: isRestricted,
    shortName: shortName, heightInfo: heightInfo, displayLabel: displayLabel, describe: describe, verdict: verdict
  };
  root.LandTerms = LandTerms;
  if (root.BibiShared) root.BibiShared.LandTerms = LandTerms;
  if (typeof module !== "undefined" && module.exports) module.exports = LandTerms;
})(typeof window !== "undefined" ? window : this);
