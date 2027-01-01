/* ═══════════════════════════════════════════════════════════════════════════
 * modules/exterior_roadview.js — [2027.01.02.2] .89 3번
 *
 * ExteriorRoadview — 카카오 실시간 로드뷰 위젯 단일 구현(캡처·저장 없음, 위젯으로만 표시).
 *   · 매물관리 `매물 상세`의 외관 로드뷰, 매물분석 `건물` 탭 맨 위 외관 로드뷰,
 *     매물분석 지도 로드뷰 창이 모두 이 한 곳을 쓴다(비슷한 로직 한 곳 정의).
 *   · 가장 가까운 로드뷰(반경 120m)를 자동 탐색해 띄우고, 로드뷰가 없으면
 *     깔끔한 미제공 안내(`이 위치 주변 로드뷰가 없어요`)를 보여 준다.
 *   · targetLat/targetLng 를 주면 도로(로드뷰 위치)에서 그 지점(매물)을 바라보게 자동 회전한다.
 *
 * 사용:
 *   var res = ExteriorRoadview.mount(box, msgEl, lat, lng, {
 *     targetLat: lat, targetLng: lng,
 *     onViewpoint: function (vp, rv) {},   // 시야각이 바뀔 때
 *     onPosition: function (pos, rv) {}    // 로드뷰 위치가 정해질 때
 *   });
 *   → { ok: true, rv, client } | { ok: false, reason: "sdk" | "error" }
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  if (root.ExteriorRoadview) return;

  var DEFAULT_EMPTY_TEXT = "이 위치 주변 로드뷰가 없어요";
  var SEARCH_RADIUS_M = 120;

  function sdkReady() {
    return !!(root.kakao && root.kakao.maps &&
      typeof root.kakao.maps.Roadview === "function" &&
      typeof root.kakao.maps.RoadviewClient === "function");
  }

  /* 도로(로드뷰 위치) → 대상 지점 방위각. 카카오 로드뷰 pan 기준(북=0°, 시계방향)과 같다. */
  function bearingDeg(lat1, lng1, lat2, lng2) {
    var toRad = function (d) { return d * Math.PI / 180; };
    var p1 = toRad(Number(lat1)), p2 = toRad(Number(lat2)), dl = toRad(Number(lng2) - Number(lng1));
    var y = Math.sin(dl) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    var deg = Math.atan2(y, x) * 180 / Math.PI;
    return Math.round(((deg + 360) % 360) * 10) / 10;
  }

  function emptyHtml(text) {
    return '<div style="display:flex;align-items:center;justify-content:center;height:100%;min-height:140px;' +
      'padding:0 12px;text-align:center;color:#cbd5e1;font-size:var(--fs-body);font-weight:700;">' +
      String(text || DEFAULT_EMPTY_TEXT) + '</div>';
  }

  function mount(box, msgEl, lat, lng, opts) {
    opts = opts || {};
    if (!box) return { ok: false, reason: "error" };
    if (!sdkReady()) {
      if (msgEl) msgEl.textContent = "카카오 지도를 불러온 뒤 로드뷰를 볼 수 있어요.";
      return { ok: false, reason: "sdk" };
    }
    try {
      var kakao = root.kakao;
      var pos = new kakao.maps.LatLng(Number(lat), Number(lng));
      var client = new kakao.maps.RoadviewClient();
      box.innerHTML = "";
      var rv = new kakao.maps.Roadview(box);
      var aimTarget = (opts.targetLat != null && opts.targetLng != null &&
        isFinite(Number(opts.targetLat)) && isFinite(Number(opts.targetLng)))
        ? { lat: Number(opts.targetLat), lng: Number(opts.targetLng) } : null;
      var aimed = false;
      var aimAtTarget = function () {
        if (!aimTarget) return false;
        try {
          var p = (typeof rv.getPosition === "function") ? rv.getPosition() : null;
          if (!p) return false;
          var bearing = bearingDeg(p.getLat(), p.getLng(), aimTarget.lat, aimTarget.lng);
          rv.setViewpoint({ pan: bearing, tilt: 0, zoom: 0 });
          return true;
        } catch (e) { return false; }
      };
      var emitViewpoint = function () {
        try {
          var vp = (typeof rv.getViewpoint === "function") ? rv.getViewpoint() : null;
          if (typeof opts.onViewpoint === "function") opts.onViewpoint(vp, rv);
        } catch (e) {}
        try {
          var p = (typeof rv.getPosition === "function") ? rv.getPosition() : null;
          if (p && typeof opts.onPosition === "function") opts.onPosition(p, rv);
        } catch (e2) {}
        if (!aimed && aimTarget) aimed = aimAtTarget();
      };
      var emitPosition = function () {
        try {
          var p = (typeof rv.getPosition === "function") ? rv.getPosition() : null;
          if (p && typeof opts.onPosition === "function") opts.onPosition(p, rv);
        } catch (e) {}
      };
      if (!rv.__bibiBound && kakao.maps.event && kakao.maps.event.addListener) {
        rv.__bibiBound = true;
        kakao.maps.event.addListener(rv, "viewpoint_changed", emitViewpoint);
        kakao.maps.event.addListener(rv, "position_changed", emitPosition);
      }
      client.getNearestPanoId(pos, SEARCH_RADIUS_M, function (panoId) {
        if (!panoId) {
          var t = opts.noPanoText || DEFAULT_EMPTY_TEXT;
          box.innerHTML = emptyHtml(t);
          if (msgEl) msgEl.textContent = t;
          if (typeof opts.onEmpty === "function") { try { opts.onEmpty(); } catch (e) {} }
          return;
        }
        try { rv.setPanoId(panoId, pos); } catch (e) {}
        if (msgEl) msgEl.textContent = "";
        if (typeof opts.onPano === "function") { try { opts.onPano(panoId, rv); } catch (e) {} }
        emitPosition();
        if (aimTarget) {
          // setPanoId 직후엔 위치가 아직 없을 수 있어 첫 viewpoint_changed 에서 자동 회전, 안 오면 320ms 뒤 재시도
          setTimeout(function () {
            if (!aimed) aimed = aimAtTarget();
            emitPosition();
          }, 320);
        }
      });
      return { ok: true, rv: rv, client: client };
    } catch (e) {
      if (msgEl) msgEl.textContent = "이 위치 주변 로드뷰를 불러오지 못했어요.";
      return { ok: false, reason: "error" };
    }
  }

  root.ExteriorRoadview = {
    mount: mount,
    bearingDeg: bearingDeg,
    sdkReady: sdkReady,
    DEFAULT_EMPTY_TEXT: DEFAULT_EMPTY_TEXT
  };
})(typeof window !== "undefined" ? window : this);
