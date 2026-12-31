/* ═══════════════════════════════════════════════════════════════════════════
 * modules/remodel_model.js — [2026.12.31.6] .52 14번
 *
 * RemodelModel — 리모델링·용도변경의 기존 건물(건축물대장) 해석 단일 출처
 *
 *  · 지상 층수: grndFlrCnt / floorsAbove → grndFlr → 층별 데이터 지상층 순으로 읽는다
 *               (기존 `totArea ÷ platArea` 폴백이 6층 건물을 9층으로 오판하던 버그 수정)
 *  · 지하 층수: ugrndFlrCnt / floorsBelow → ugrndFlr → 층별 데이터 지하층
 *  · 건축면적(건폐율): archArea 사용 — 대지면적(plat_area)을 쓰며 100.0% 가짜 경고가 뜨던 문제 수정
 *  · 층별 면적: 건축물대장 층별현황(groundAreas/underAreas) → 없으면 연면적 ÷ (지상+지하) 균등 배분
 *               (493㎡ ÷ 3층 = 164㎡ 부풀림 수정)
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

  var RemodelModel = {
    parse: function (D) { return ledgerOf(D || {}); },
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
