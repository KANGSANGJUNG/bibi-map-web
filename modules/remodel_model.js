/* ═══════════════════════════════════════════════════════════════════════════
 * modules/remodel_model.js — [2026.12.31.6] .52 14번 → [2026.12.31.14] .60 1번
 *
 * RemodelModel — 리모델링·용도변경의 기존 건물(건축물대장) 해석 단일 출처
 *
 *  · 지상 층수: grndFlrCnt / floorsAbove → grndFlr → 층별 데이터 지상층 순으로 읽는다
 *               (기존 `totArea ÷ platArea` 폴백이 6층 건물을 9층으로 오판하던 버그 수정)
 *  · 지하 층수: ugrndFlrCnt / floorsBelow → ugrndFlr → 층별 데이터 지하층
 *  · 건축면적(건폐율): archArea 사용 — 대지면적(plat_area)을 쓰며 100.0% 가짜 경고가 뜨던 문제 수정
 *  · 층별 면적: 건축물대장 층별현황(groundAreas/underAreas) → 없으면 연면적 ÷ (지상+지하) 균등 배분
 *               (493㎡ ÷ 3층 = 164㎡ 부풀림 수정)
 *  · ══ [2026.12.31.14] .60 1번 — existingProgram(D, stores) ══
 *      건축물대장 층별개요(지하층 포함)의 mainPurps(주용도) · etcPurps(기타용도) · 층별 면적을 읽어
 *      각 층의 용도(상가/주택/오피스텔)와 참고 라벨(입점 상호)을 돌려주는 단일 출처.
 *      → 리모델링 최초 진입 시 층별 프로그램(용도·면적) 자동 세팅에 쓴다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var PY = 3.305785;

  function ledgerOf(D) {
    var BS = root.BibiShared;
    var b = (D && D.bld) || {};
    var rows = (D && Array.isArray(D.floorRows)) ? D.floorRows : (Array.isArray(b.floorRows) ? b.floorRows : []);
    if (BS && BS.BuildingLedger) return BS.BuildingLedger.parse(b, rows);
    /* 폴백(모듈 없이 단독 로드된 경우 최소 파싱) */
    var gf = Number(b.grndFlr || b.grndFlrCnt || b.floorsAbove || 0) || 0;
    var uf = Number(b.ugrndFlr || b.ugrndFlrCnt || b.floorsBelow || 0) || 0;
    var tot = Number(b.totArea || 0) || 0;
    var arch = Number(b.archArea || 0) || 0;
    var tf = gf + uf;
    var per = tf > 0 ? tot / tf : 0;
    var gList = [], uList = [];
    for (var i = 0; i < (gf || 1); i++) gList.push(per);
    for (var j = 0; j < uf; j++) uList.push(per);
    return {
      groundFloors: gf || 1, basementFloors: uf, totalFloors: tf || 1,
      archAreaM2: arch || per, footprintM2: arch || per,
      totalAreaM2: tot || per * (tf || 1), groundAreaM2: per * (gf || 1), basementAreaM2: per * uf,
      groundAreas: gList, underAreas: uList, fromRows: false,
    };
  }

  /* ══ [2026.12.31.14] .60 1번 — 층별개요 용도 분류(상가/주택/오피스텔) 단일 출처 ══ */
  function purpsUse(mainPurps, etcPurps) {
    var txt = String(mainPurps || "") + " " + String(etcPurps || "");
    if (!txt.trim()) return "";
    if (/오피스텔/.test(txt)) return "오피스텔";
    if (/주택|아파트|연립|다세대|다가구|공동주거|단독/.test(txt)) return "주택";
    if (/근린생활|상가|소매|음식|사무소|사무실|판매|업무|숙박|의원|학원|근생|창고|공장|제1종|제2종/.test(txt)) return "상가";
    return "";
  }
  function floorKeyOfStore(s) {
    var raw = String((s && (s.floor || s.flrNoNm || s.floorNm)) || "").trim();
    if (!raw) return "";
    if (/지하|^지\s*\d|^B\s*\d/i.test(raw)) {
      var mb = /(\d+)/.exec(raw);
      return "b" + (mb ? Number(mb[1]) : 1);
    }
    var m = /(\d+)/.exec(raw);
    return m ? String(Number(m[1])) : "";
  }
  function storeNameOf(s) {
    return String((s && (s.bizesNm || s.name || s.storeName)) || "").trim();
  }
  /* 건축물대장 층별개요(지하 포함) → 층별 프로그램
     반환: { ground:[{floor,label,mainPurps,etcPurps,use,areaM2,tenants}], under:[...], hasRows, groundFloors, basementFloors, groundUses, underUses } */
  function existingProgram(D, stores) {
    D = D || {};
    var b = D.bld || {};
    var rows = Array.isArray(D.floorRows) && D.floorRows.length ? D.floorRows : (Array.isArray(b.floorRows) ? b.floorRows : []);
    var BS = root.BibiShared || {};
    var isUnder = (BS.BuildingLedger && BS.BuildingLedger.isUnderRow) ? BS.BuildingLedger.isUnderRow : function (r) {
      var gb = String((r && (r.flrGb || r.flr_gb)) || "");
      var nm = String((r && (r.flrNoNm || r.flr_name)) || "");
      return /지하/.test(gb) || /^지하/.test(nm) || /^지\s*\d/.test(nm);
    };
    var rowNo = (BS.BuildingLedger && BS.BuildingLedger.rowNo) ? BS.BuildingLedger.rowNo : function (r) {
      var n = Number(r && r.flrNo);
      if (isFinite(n) && n !== 0) return Math.abs(n);
      var m = /(\d+)/.exec(String((r && (r.flrNoNm || r.flr_name)) || ""));
      return m ? Number(m[1]) : 0;
    };
    var byKey = {};
    rows.forEach(function (r) {
      if (!r) return;
      var under = isUnder(r);
      var no = rowNo(r, under);
      if (!(no > 0)) return;
      var key = (under ? "b" : "") + no;
      var mainP = String(r.mainPurps || r.main_purps || r.use || r.purps || "").trim();
      var etcP = String(r.etcPurps || r.etc_purps || "").trim();
      var area = Number(r.area != null ? r.area : (r.areaM2 != null ? r.areaM2 : r.area_sqm)) || 0;
      var use = purpsUse(mainP, etcP) || (etcP ? purpsUse(etcP, "") : "");
      var cur = byKey[key];
      /* 같은 층에 여러 행(구분소유 등)이 있으면 큰 면적 행을 대표로 */
      if (!cur || area > cur.areaM2) {
        byKey[key] = { floor: no, under: under, floorKey: key, label: under ? ("지하" + no + "층") : (no + "층"),
          mainPurps: mainP, etcPurps: etcP, use: use, areaM2: Math.round(area * 100) / 100, tenants: cur ? cur.tenants : [] };
      }
    });
    var stList = Array.isArray(stores) ? stores : (Array.isArray(D.stores) ? D.stores : []);
    stList.forEach(function (s) {
      var fk = floorKeyOfStore(s), nm = storeNameOf(s);
      if (!fk || !nm) return;
      if (byKey[fk] && byKey[fk].tenants.indexOf(nm) < 0) byKey[fk].tenants.push(nm);
    });
    var ground = [], under = [];
    Object.keys(byKey).forEach(function (k) {
      if (k.charAt(0) === "b") under.push(byKey[k]); else ground.push(byKey[k]);
    });
    ground.sort(function (a, c) { return a.floor - c.floor; });
    under.sort(function (a, c) { return a.floor - c.floor; });
    return {
      ground: ground, under: under, hasRows: ground.length > 0 || under.length > 0,
      groundFloors: ground.length ? ground[ground.length - 1].floor : 0,
      basementFloors: under.length ? under[under.length - 1].floor : 0,
      groundUses: ground.map(function (g) { return g.use || ""; }),
      underUses: (function () { var o = {}; under.forEach(function (u) { o["b" + u.floor] = u.use || ""; }); return o; })(),
    };
  }

  var RemodelModel = {
    parse: function (D) { return ledgerOf(D || {}); },
    /* [2026.12.31.14] .60 1번 — 층별개요 기반 층별 프로그램(용도·기타용도·면적·입점 상호) */
    useFromPurps: purpsUse,
    existingProgram: existingProgram,
    /* 기존 지상 층수 — 최소 1층, 최대 60층 */
    existingFloors: function (D) {
      var L = ledgerOf(D || {});
      var f = Math.round(Number(L.groundFloors) || 0);
      if (f > 0) return Math.max(1, Math.min(60, f));
      return 3;
    },
    existingBasementFloors: function (D) {
      var L = ledgerOf(D || {});
      return Math.max(0, Math.min(10, Math.round(Number(L.basementFloors) || 0)));
    },
    /* 건폐율·잔여 용적률 계산용 건축면적(대지면적 아님) */
    footprintM2: function (D) {
      var L = ledgerOf(D || {});
      var fp = Number(L.footprintM2) || 0;
      if (fp > 0) return fp;
      var tf = Math.max(1, Number(L.totalFloors) || 1);
      return (Number(L.totalAreaM2) || 0) / tf;
    },
    /* 리모델링 층별 면적(㎡) — 지상/지하 각 층 실제 면적 */
    floorAreas: function (D) {
      var L = ledgerOf(D || {});
      return {
        ledger: L,
        ground: L.groundAreas || [],
        under: L.underAreas || [],
        groundM2: Number(L.groundAreaM2) || 0,
        underM2: Number(L.basementAreaM2) || 0,
        totalM2: Number(L.totalAreaM2) || 0,
        groundFloors: Math.max(1, Math.round(Number(L.groundFloors) || 1)),
        basementFloors: Math.max(0, Math.round(Number(L.basementFloors) || 0)),
        PY: PY,
      };
    },
  };

  root.RemodelModel = RemodelModel;
  if (root.BibiShared) root.BibiShared.RemodelModel = RemodelModel;
  if (typeof module !== "undefined" && module.exports) module.exports = RemodelModel;
})(typeof window !== "undefined" ? window : this);
