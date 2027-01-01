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

  /* ══ [2027.01.01.18] .84 6번 — 통건물 다동(2동 이상) 단일 헬퍼 ══
     · dongsOf(D): 실데이터가 있는 동 목록 · isMulti(D): 2동 이상
     · 다동이면 연면적·건축면적·층별 면적을 모든 동 합계(층별로 합산)로 돌려준다 */
  function dongsOf(D) {
    var b = (D && D.bld) || {};
    var arr = Array.isArray(b.dongs) ? b.dongs : [];
    return arr.filter(function (x) {
      return x && ((Number(x.total_area) || 0) + (Number(x.arch_area) || 0) + (Number(x.grnd_flr) || 0) + (Number(x.ugrnd_flr) || 0) > 0);
    });
  }
  function isMulti(D) { return dongsOf(D).length >= 2; }
  /* 다동 층별 면적 합계 — 각 동의 층별현황(floors[])을 층 번호로 합산(없으면 그 동 연면적을 지상층수로 균등 배분) */
  function multiFloorAreas(D) {
    var dongs = dongsOf(D);
    var gf = 0, uf = 0;
    dongs.forEach(function (d) {
      gf = Math.max(gf, Math.round(Number(d.grnd_flr) || 0));
      uf = Math.max(uf, Math.round(Number(d.ugrnd_flr) || 0));
    });
    var g = [], u = [];
    for (var i = 0; i < Math.max(gf, 1); i++) g.push(0);
    for (var j = 0; j < uf; j++) u.push(0);
    dongs.forEach(function (d) {
      var dgf = Math.max(1, Math.round(Number(d.grnd_flr) || 1));
      var duf = Math.max(0, Math.round(Number(d.ugrnd_flr) || 0));
      var tot = Number(d.total_area) || 0;
      var fls = Array.isArray(d.floors) ? d.floors : [];
      var per = tot > 0 ? tot / Math.max(1, dgf + duf) : 0;
      var used = 0;
      if (fls.length) {
        fls.forEach(function (f) {
          if (!f) return;
          var nm = String(f.flrNoNm || f.name || "");
          var gb = String(f.flrGb || "");
          var no = Math.abs(Number(f.flrNo) || 0);
          if (!no) { var mm = /(\d+)/.exec(nm); no = mm ? Number(mm[1]) : 0; }
          var a = Number(f.area) || 0;
          if (!(no > 0) || !(a > 0)) return;
          if (/지하/.test(gb) || /^지하/.test(nm) || /^지\s*\d/.test(nm)) { if (no - 1 < u.length) { u[no - 1] += a; used += a; } }
          else if (/옥탑/.test(gb) || /옥탑/.test(nm)) { /* 옥탑은 지상 층수에 넣지 않음(면적은 총 연면적에 이미 포함) */ }
          else if (no - 1 < g.length) { g[no - 1] += a; used += a; }
        });
      }
      /* 층별현황이 없거나 모자라면 남은 면적을 지상층에 균등 보충 */
      var rem = tot - used;
      if (rem > 0.01) {
        var each = rem / Math.max(1, dgf + duf);
        for (var k = 0; k < dgf && k < g.length; k++) g[k] += each;
        for (var m = 0; m < duf && m < u.length; m++) u[m] += each;
      }
    });
    return { ground: g, under: u, groundFloors: gf, basementFloors: uf };
  }

  function ledgerOf(D) {
    var BS = root.BibiShared;
    var b = (D && D.bld) || {};
    if (isMulti(D)) {
      var mf = multiFloorAreas(D);
      var dlist = dongsOf(D);
      var totM = dlist.reduce(function (s, d) { return s + (Number(d.total_area) || 0); }, 0);
      var archM = dlist.reduce(function (s, d) { return s + (Number(d.arch_area) || 0); }, 0);
      var gM = Math.max(1, mf.groundFloors), uM = mf.basementFloors;
      var gArr = mf.ground.map(function (v) { return Math.round(v * 100) / 100; });
      var uArr = mf.under.map(function (v) { return Math.round(v * 100) / 100; });
      var gSum = gArr.reduce(function (a, c) { return a + c; }, 0);
      var uSum = uArr.reduce(function (a, c) { return a + c; }, 0);
      return {
        groundFloors: gM, basementFloors: uM, totalFloors: gM + uM,
        archAreaM2: archM, footprintM2: archM,
        totalAreaM2: totM, groundAreaM2: gSum, basementAreaM2: uSum,
        groundAreas: gArr, underAreas: uArr, fromRows: true, multiDong: true, dongCount: dlist.length,
      };
    }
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
    /* [2027.01.01.18] .84 6번 — 다동이면 모든 동의 층별현황을 층별로 합산해 대장 라벨을 만든다 */
    if (isMulti(D)) {
      var byF = {};
      dongsOf(D).forEach(function (d) {
        (Array.isArray(d.floors) ? d.floors : []).forEach(function (f) {
          if (!f) return;
          var nm = String(f.flrNoNm || f.name || "");
          var gb = String(f.flrGb || "");
          var under = /지하/.test(gb) || /^지하/.test(nm) || /^지\s*\d/.test(nm);
          var no = Math.abs(Number(f.flrNo) || 0);
          if (!no) { var mm = /(\d+)/.exec(nm); no = mm ? Number(mm[1]) : 0; }
          if (!(no > 0)) return;
          var key = (under ? "b" : "") + no;
          var cur = byF[key] || (byF[key] = { flrGb: under ? "지하" : "지상", flrNoNm: nm || ((under ? "지하" : "") + no + "층"), flrNo: no, mainPurps: [], etcPurps: [], area: 0 });
          if (f.mainPurps && cur.mainPurps.indexOf(f.mainPurps) < 0) cur.mainPurps.push(f.mainPurps);
          if (f.etcPurps && cur.etcPurps.indexOf(f.etcPurps) < 0) cur.etcPurps.push(f.etcPurps);
          cur.area += Number(f.area) || 0;
        });
      });
      rows = Object.keys(byF).map(function (k) {
        var r = byF[k];
        return { flrGb: r.flrGb, flrNoNm: r.flrNoNm, flrNo: r.flrNo, mainPurps: r.mainPurps.join(" · "), etcPurps: r.etcPurps.join(" · "), area: r.area };
      });
    }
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
    /* [2027.01.01.18] .84 6번 — 통건물 다동 헬퍼(단일 출처) */
    dongsOf: dongsOf, isMulti: isMulti, multiFloorAreas: multiFloorAreas,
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
