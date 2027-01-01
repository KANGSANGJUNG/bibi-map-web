/* ═══════════════════════════════════════════════════════════════════════════
 * modules/floor_use_classifier.js — [2027.01.01.4] .70 (리모델링 층별 용도 A안)
 *
 * FloorUseClassifier — 리모델링 층별 "세부 용도" 단일 출처
 *  · 건축물대장 층별개요 주용도/기타용도 → 세부 용도(소매점·일반음식점·휴게음식점·사무소·학원·의원·판매·숙박·운동시설·기타 근생)
 *  · 건물 안 같은 용도 바닥면적 합계 + 지역 주차 조례 → 「건축법 시행령」 별표 1(시행 2027-01-01) 법정 분류
 *      (사무소 30㎡ 미만=제1종근린생활시설, 30~500㎡ 미만=제2종근린생활시설, 500㎡ 이상=업무시설(일반업무시설))
 *    와 「주차장법 시행령」 별표 1(시행 2026-08-28) 주차 기준면적(조례 확인 지역은 조례 별표)을 한 곳에서 계산한다.
 *  · 화면 배지 · 주차대수 계산 · 근거 문구가 모두 이 모듈의 같은 분류 결과를 쓴다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  /* display order = brief A안 순서 */
  var USES = [
    { k: "소매점", nm: "소매점", cat: "상가", pats: [/소매점/, /상점/] },
    { k: "일반음식점", nm: "일반음식점", cat: "상가", pats: [/일반음식/] },
    { k: "휴게음식점", nm: "휴게음식점", cat: "상가", pats: [/휴게음식/, /제과점/] },
    { k: "사무소", nm: "사무소", cat: "상가", pats: [/사무소/, /사무실/] },
    { k: "학원", nm: "학원", cat: "상가", pats: [/학원/, /교습소/, /교육연구/] },
    { k: "의원", nm: "의원", cat: "상가", pats: [/의원/, /의료시설/] },
    { k: "판매", nm: "판매", cat: "상가", pats: [/판매시설/] },
    { k: "숙박", nm: "숙박", cat: "상가", pats: [/숙박/] },
    { k: "운동시설", nm: "운동시설", cat: "상가", pats: [/운동시설/, /체육시설/] },
    { k: "기타 근생", nm: "기타 근생", cat: "상가", pats: [/근린생활/] },
    /* [2027.01.01.21] .87 6번 — 공장/정비공장 · 창고 계열(대장 용도가 정비공장 · 창고시설인 건물의 기본 용도)
       · 「건축법 시행령」 별표 1(시행 2027.01.01): 공장 제17호 · 창고시설 제18호 · 자동차 관련 시설(정비공장) 제20호바목 */
    { k: "공장", nm: "공장·정비공장", cat: "공장", pats: [/공장/, /정비공장/, /검사장/, /자동차\s*관련\s*시설/] },
    { k: "창고", nm: "창고", cat: "창고", pats: [/창고/] },
  ];
  var BY_KEY = {};
  USES.forEach(function (u) { BY_KEY[u.k] = u; });

  /* 주차장법 시행령 별표 1 호(號)별 기준 그룹 — 지역 조례 rules 키와 같다 */
  var RULE_LABEL = {
    neighborhood: "제3호(제1·2종 근린생활시설·숙박) 200㎡당 1대",
    office: "제2호(판매·운송·의료·운동·업무시설 등) 150㎡당 1대",
    other: "제11호(그 밖의 건축물) 300㎡당 1대",
    factory: "공장(아파트형 제외) 350㎡당 1대",
    warehouse: "창고시설 400㎡당 1대",
  };
  var NATIONAL_DIVISOR = { neighborhood: 200, office: 150, other: 300, factory: 350, warehouse: 400 };

  function defOf(k) { return BY_KEY[String(k || "")] || null; }
  function isDetailUse(k) { return !!BY_KEY[String(k || "")]; }
  /* 세부 용도 → 계산용 큰 분류(상가/주택/오피스텔/필로티) */
  function categoryOf(k) {
    var d = defOf(k);
    if (d) return d.cat;
    return String(k || "");
  }
  function names() { return USES.map(function (u) { return u.k; }); }

  /* 건축물대장 주용도·기타용도 → 세부 용도 (없으면 "")
     [2027.01.01.21] .87 6번 — 공장·정비공장·창고 계열을 사무소보다 먼저(대장 주용도 우선) 매칭한다.
       · 대장 주용도가 `정비공장`(별표 1 제20호바목 자동차 관련 시설)이면 기타용도에 `사무실`이 섞여 있어도 `공장`(공장·정비공장).
       · 대장 주용도가 `창고시설`/`창고`이면 `창고`. */
  function ledgerToUse(mainPurps, etcPurps) {
    var m = String(mainPurps || "").trim(), e = String(etcPurps || "").trim();
    var txt = (m + " " + e).trim();
    if (!txt) return "";
    if (/오피스텔/.test(txt)) return "";
    /* 대장 주용도가 공장/정비공장/창고 계열이면 기타용도와 무관하게 그 계열로 */
    if (/정비공장|검사장|자동차\s*관련\s*시설/.test(m) || /공장/.test(m)) return "공장";
    if (/창고/.test(m)) return "창고";
    if (/정비공장|검사장|자동차\s*관련\s*시설/.test(txt) || /공장/.test(txt)) return "공장";
    if (/창고/.test(txt)) return "창고";
    if (/소매점|판매하는\s*소매점/.test(txt)) return "소매점";
    if (/휴게음식|제과점/.test(txt)) return "휴게음식점";
    if (/일반음식점/.test(txt)) return "일반음식점";
    if (/사무소|사무실/.test(txt)) return "사무소";
    if (/학원|교습소|교육연구/.test(txt)) return "학원";
    if (/의원/.test(txt)) return "의원";
    if (/판매시설|도매시장|소매시장|백화점|쇼핑센터/.test(txt)) return "판매";
    if (/숙박|호텔|모텔/.test(txt)) return "숙박";
    if (/운동시설|체육관|체력단련|골프연습|수영장/.test(txt)) return "운동시설";
    if (/근린생활|근생|제1종|제2종/.test(txt)) return "기타 근생";
    return "";
  }

  function _c(clsKey, clsShort, clsLabel, article, ruleKey) {
    return { clsKey: clsKey, clsShort: clsShort, clsLabel: clsLabel, article: article, ruleKey: ruleKey };
  }
  /* 「건축법 시행령」 별표 1(개정 2026.11.10 · 시행 2027.01.01) — 같은 건축물 안 해당 용도 바닥면적 합계 기준 */
  function classify(use, sameUseAreaM2) {
    var a = Math.max(0, Number(sameUseAreaM2) || 0);
    var u = String(use || "");
    if (u === "소매점") {
      return a >= 1000
        ? _c("판매시설", "판매시설", "판매시설", "제7호다목", "office")
        : _c("1종근생", "1종근생", "제1종근린생활시설", "제3호가목", "neighborhood");
    }
    if (u === "휴게음식점") {
      return a >= 300
        ? _c("2종근생", "2종근생", "제2종근린생활시설", "제4호아목", "neighborhood")
        : _c("1종근생", "1종근생", "제1종근린생활시설", "제3호나목", "neighborhood");
    }
    if (u === "일반음식점") return _c("2종근생", "2종근생", "제2종근린생활시설", "제4호자목", "neighborhood");
    if (u === "사무소") {
      if (a < 30) return _c("1종근생", "1종근생", "제1종근린생활시설", "제3호자목", "neighborhood");
      if (a < 500) return _c("2종근생", "2종근생", "제2종근린생활시설", "제4호하목", "neighborhood");
      return _c("일반업무시설", "일반업무시설", "업무시설(일반업무시설)", "제14호나목1)", "office");
    }
    if (u === "학원") {
      return a >= 500
        ? _c("교육연구시설", "교육연구시설", "교육연구시설", "제10호라목", "other")
        : _c("2종근생", "2종근생", "제2종근린생활시설", "제4호카목", "neighborhood");
    }
    if (u === "의원") return _c("1종근생", "1종근생", "제1종근린생활시설", "제3호라목", "neighborhood");
    if (u === "판매") return _c("판매시설", "판매시설", "판매시설", "제7호다목", "office");
    if (u === "숙박") return _c("숙박시설", "숙박시설", "숙박시설", "제15호", "neighborhood");
    if (u === "운동시설") {
      return a >= 500
        ? _c("운동시설", "운동시설", "운동시설", "제13호", "office")
        : _c("2종근생", "2종근생", "제2종근린생활시설", "제4호파목", "neighborhood");
    }
    if (u === "기타 근생") return _c("2종근생", "2종근생", "제2종근린생활시설", "제4호", "neighborhood");
    /* [2027.01.01.21] .87 6번 — 공장(정비공장은 자동차 관련 시설) · 창고시설 */
    if (u === "공장") return _c("공장", "공장", "공장(정비공장은 자동차 관련 시설)", "제17호 · 정비공장은 제20호바목", "factory");
    if (u === "창고") return _c("창고시설", "창고", "창고시설", "제18호", "warehouse");
    return null;
  }

  /* 지역 주차 조례(data/parking_ordinances.json) → 기준면적. 조례 미확인 지역은 시행령 별표 1 기본값 */
  function parkingRule(ruleKey, ord) {
    var rk = ruleKey || "neighborhood";
    /* [2027.01.01.21] .87 6번 — 공장 350㎡/1대 · 창고 400㎡/1대(주차장법 시행령 별표 1 시행 2026.08.28)는
       IndustrialMode.parkRuleFor 단일 출처를 그대로 쓴다 */
    var IM = root.IndustrialMode;
    if ((rk === "factory" || rk === "warehouse") && IM && typeof IM.parkRuleFor === "function") {
      var pr0 = IM.parkRuleFor(rk);
      if (pr0) return { ruleKey: rk, divisorM2: pr0.divisor, applied: false, ordinanceName: "주차장법 시행령 별표 1", sourceLabel: pr0.basis };
    }
    var dv = Number(NATIONAL_DIVISOR[rk]) || 200;
    var applied = false, ordName = "주차장법 시행령 별표 1";
    if (ord && ord.rules && ord.rules[rk] && Number(ord.rules[rk].divisor_m2) > 0) {
      dv = Number(ord.rules[rk].divisor_m2);
      applied = true;
      ordName = ord.ordinance_name || "지역 조례";
    }
    return { ruleKey: rk, divisorM2: dv, applied: applied, ordinanceName: ordName,
      sourceLabel: applied ? (ordName + (ord.table_label ? " " + ord.table_label : "")) : "주차장법 시행령 별표 1 기본" };
  }

  /* 층별 용도(세부 용도 포함) + 면적 목록 → 같은 용도 합계 · 층별 분류 · 주차 기준
     rows: [{ use, areaM2 }]  (지상·증축·지하 모두 포함) */
  function classifyFloors(rows, ord) {
    rows = rows || [];
    var totals = {};
    rows.forEach(function (r) {
      if (!r || !isDetailUse(r.use)) return;
      var a = Math.max(0, Number(r.areaM2) || 0);
      totals[r.use] = (totals[r.use] || 0) + a;
    });
    Object.keys(totals).forEach(function (k) { totals[k] = Math.round(totals[k] * 10) / 10; });
    var items = rows.map(function (r) {
      if (!r || !isDetailUse(r.use)) return null;
      var total = totals[r.use] || 0;
      var c = classify(r.use, total);
      if (!c) return null;
      var pr = parkingRule(c.ruleKey, ord);
      var badge = c.clsShort + " · " + pr.divisorM2 + "㎡/1대";
      var title = "「건축법 시행령」 별표 1 " + c.article + "(시행 2027.01.01) — 건물 안 '" + r.use + "' 바닥면적 합계 "
        + comma1(total) + "㎡ → " + c.clsLabel
        + " · 「주차장법 시행령」 별표 1 " + RULE_LABEL[c.ruleKey]
        + " → " + pr.sourceLabel + " 기준 " + pr.divisorM2 + "㎡당 1대";
      return { use: r.use, totalM2: total, clsKey: c.clsKey, clsShort: c.clsShort, clsLabel: c.clsLabel,
        article: c.article, ruleKey: c.ruleKey, divisorM2: pr.divisorM2, badge: badge, title: title, sourceLabel: pr.sourceLabel };
    });
    return { totals: totals, items: items, ordinanceApplied: !!(ord && ord.rules) };
  }

  function comma1(v) {
    var n = Math.round((Number(v) || 0) * 10) / 10;
    var s = String(n).split(".");
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return s.join(".");
  }

  var FloorUseClassifier = {
    USES: USES, RULE_LABEL: RULE_LABEL, NATIONAL_DIVISOR: NATIONAL_DIVISOR,
    defOf: defOf, isDetailUse: isDetailUse, categoryOf: categoryOf, names: names,
    ledgerToUse: ledgerToUse, classify: classify, parkingRule: parkingRule, classifyFloors: classifyFloors,
  };
  root.FloorUseClassifier = FloorUseClassifier;
  if (root.BibiShared) root.BibiShared.FloorUseClassifier = FloorUseClassifier;
})(typeof window !== "undefined" ? window : this);
