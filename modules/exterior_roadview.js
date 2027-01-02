/* ═══════════════════════════════════════════════════════════════════════════
 * modules/exterior_roadview.js — [2027.01.02.2] .89 3번 → [2027.01.02.6] .92 1·2번
 *
 * ExteriorRoadview — 카카오 실시간 로드뷰 위젯 단일 구현(캡처·저장 없음, 위젯으로만 표시).
 *   · 매물관리 `매물 상세`의 외관 로드뷰, 매물분석 `건물` 탭 맨 위 외관 로드뷰,
 *     매물분석 지도 로드뷰 창이 모두 이 한 곳을 쓴다(비슷한 로직 한 곳 정의).
 *   · [.92 1번] 방향(시야각)은 카카오 Roadview 의 `init` 이벤트를 단일 기준으로 잡는다.
 *     setPanoId 직후 첫 viewpoint_changed 에서 방위각을 계산해 잠그면 아직 실제 파노라마
 *     좌표가 확정되기 전(또는 카카오 기본 pan 으로 덮어쓰이기 전)에 엉뚱한 방향이 잠겨
 *     반대편·다른 건물을 보여 주는 문제가 있었다. 이제 init 완료 후 확정된
 *     rv.getPosition()(실제 도로 위 파노라마 좌표)에서 targetLat/targetLng 로의 방위각을
 *     계산해 setViewpoint({ pan, tilt: 0, zoom: 0 }) 로 고정하고, 초기화 직후 기본 pan
 *     덮어쓰기에 밀리지 않게 한 번 더 고정한다.
 *     사용자가 직접 드래그·휠·터치로 돌린 뒤에는 다시 강제로 돌리지 않는다.
 *     position_changed 로 다른 파노라마로 옮겨 다녀도 미니맵 카메라·시야각 부채꼴은 동기화된다.
 *   · [.92 2번] 정문·큰길 우선 탐색 — 넓은 단지의 한가운데(필지 중심) 대신 주출입구·도로 쪽
 *     기준점에서 먼저 getNearestPanoId 를 찾는다. 우선순위(단일 경로):
 *       ① frontLat/frontLng (호출부가 이미 아는 주출입구 좌표)
 *       ② candidates [{lat,lng}] (서버·캐시가 준 도로 쪽 기준점, 순서대로)
 *       ③ roadAddr 도로명주소 → 브라우저에 이미 로드된 kakao.maps.services.Geocoder 로 좌표
 *          변환(비차단·병렬, 서버 호출 0). 결과가 없거나 너무 느리면 바로 다음으로.
 *       ④ 필지 중심점(lat, lng) 120m 폴백 — 예전과 같은 동작.
 *     기준점은 대상 필지 중심에서 MAX_ROAD_DIST_M(180m) 안일 때만 쓴다(너무 먼 로드뷰 방지).
 *     바라볼 대상(aimTarget)은 언제나 대상 건물/필지 중심(targetLat, targetLng)이다.
 *
 * 사용:
 *   var res = ExteriorRoadview.mount(box, msgEl, lat, lng, {
 *     targetLat: lat, targetLng: lng,
 *     roadAddr: "부산광역시 동래구 사직로 13",   // 도로명주소(선택)
 *     frontLat: null, frontLng: null,            // 주출입구 좌표(선택)
 *     candidates: [{ lat: 0, lng: 0 }],          // 도로 쪽 기준점 후보(선택)
 *     roadHint: "",                              // 기준 도로 설명(선택, 안내·진단용)
 *     minimapEl: el, minimapLabel: "매물 핀 · 시야각",
 *     onViewpoint: function (vp, rv) {},         // 시야각이 바뀔 때
 *     onPosition: function (pos, rv) {},         // 로드뷰 위치가 정해질 때
 *     onPano: function (panoId, rv, info) {}     // 파노라마가 정해질 때(info.via: front|road|roadaddr|center)
 *   });
 *   → { ok: true, rv, client, minimap, dispose } | { ok: false, reason: "sdk" | "error" }
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  if (root.ExteriorRoadview) return;

  var VERSION = "2027.01.02.10";
  var DEFAULT_EMPTY_TEXT = "이 위치 주변 로드뷰가 없어요";
  var SEARCH_RADIUS_M = 120;      // ④ 필지 중심점 폴백 탐색 반경
  var CANDIDATE_RADIUS_M = 90;    // ①~③ 정문·도로 기준점 주변 탐색 반경
  var MAX_ROAD_DIST_M = 180;      // 대상 필지 중심에서 정문·도로 기준점까지 허용 거리
  var GEOCODE_WAIT_MS = 800;      // 도로명주소 좌표 변환 최대 대기(넘으면 중심점 폴백)
  var AIM_RETRY_MS = 320;         // setPanoId 뒤 init 이 늦거나 안 왔을 때 안전 재시도 1회
  var AIM_SETTLE_MS = 320;        // init 직후 기본 pan 덮어쓰기에 밀리지 않게 한 번 더 고정
  var DEFAULT_TILT = 0;
  var DEFAULT_ZOOM = 0;
  /* [2027.01.02.7] .94 3번 — 미니맵 자동 맞춤(setBounds): 매물 핀과 로드뷰 카메라를 모두 담고 가장자리 여백을 둔다.
     너무 가까울 때는 과확대(레벨 1~2)를 막고, 너무 멀어도 이보다 더 축소하지 않는다. */
  var MINI_FIT_PAD_PX = 14;
  var MINI_MIN_LEVEL = 3;
  var MINI_MAX_LEVEL = 6;

  function isNum(v) {
    return v !== null && v !== undefined && v !== "" && isFinite(Number(v));
  }
  function toRad(d) { return Number(d) * Math.PI / 180; }

  function sdkReady() {
    return !!(root.kakao && root.kakao.maps &&
      typeof root.kakao.maps.Roadview === "function" &&
      typeof root.kakao.maps.RoadviewClient === "function");
  }

  /* 도로(로드뷰 위치) → 대상 지점 방위각. 카카오 로드뷰 pan 기준(북=0°, 동=90°, 남=180°, 서=270°). */
  function bearingDeg(lat1, lng1, lat2, lng2) {
    var p1 = toRad(lat1), p2 = toRad(lat2), dl = toRad(Number(lng2) - Number(lng1));
    var y = Math.sin(dl) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    var deg = Math.atan2(y, x) * 180 / Math.PI;
    return Math.round(((deg + 360) % 360) * 10) / 10;
  }

  /* 두 좌표 사이 거리(m, 하버사인) — 정문·도로 기준점 거리 상한 가드에 쓴다. */
  function distanceM(lat1, lng1, lat2, lng2) {
    var R = 6371000;
    var p1 = toRad(lat1), p2 = toRad(lat2);
    var dp = toRad(Number(lat2) - Number(lat1));
    var dl = toRad(Number(lng2) - Number(lng1));
    var a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  /* 정문·도로 기준점 후보 목록(우선순위 순) — frontLat/frontLng → candidates.
     대상 필지 중심(lat,lng)에서 MAX_ROAD_DIST_M 를 넘는 좌표는 버린다. */
  function roadCandidates(lat, lng, opts) {
    opts = opts || {};
    var cLat = Number(lat), cLng = Number(lng);
    var out = [], seen = {};
    function add(latV, lngV, via, label) {
      if (!isNum(latV) || !isNum(lngV)) return;
      var a = Number(latV), o = Number(lngV);
      if (a === 0 || o === 0) return;
      var d = distanceM(cLat, cLng, a, o);
      if (!(d <= MAX_ROAD_DIST_M)) return;
      var key = a.toFixed(6) + "," + o.toFixed(6);
      if (seen[key]) return;
      seen[key] = true;
      out.push({ lat: a, lng: o, via: via, label: label || "", dist: Math.round(d) });
    }
    add(opts.frontLat, opts.frontLng, "front", "주출입구");
    var list = Array.isArray(opts.candidates) ? opts.candidates : [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c) continue;
      add(c.lat, c.lng, c.via || "road", c.label || "도로");
    }
    return out;
  }

  /* 도로명주소 → 좌표(브라우저에 이미 로드된 카카오 Geocoder). 서버 호출 없음.
     Geocoder 가 없으면 cb(null, null) 를 바로 부르고 false 를 돌려준다. */
  function geocodeRoadAddr(kakao, roadAddr, cb) {
    var addr = String(roadAddr || "").trim();
    if (!addr) { cb(null, null); return false; }
    var svc = kakao && kakao.maps && kakao.maps.services;
    if (!svc || typeof svc.Geocoder !== "function") { cb(null, null); return false; }
    try {
      var geo = new svc.Geocoder();
      geo.addressSearch(addr, function (result, status) {
        var okStatus = (status === "OK" || status === 0 || status === undefined ||
          (svc.Status && status === svc.Status.OK));
        var first = (okStatus && result && result.length) ? result[0] : null;
        if (!first) { cb(null, null); return; }
        var a = Number(first.y !== undefined ? first.y : first.lat);
        var o = Number(first.x !== undefined ? first.x : first.lng);
        if (!isFinite(a) || !isFinite(o) || (a === 0 && o === 0)) { cb(null, null); return; }
        cb(a, o);
      });
      return true;
    } catch (e) { cb(null, null); return false; }
  }

  function emptyHtml(text) {
    return '<div style="display:flex;align-items:center;justify-content:center;height:100%;min-height:140px;' +
      'padding:0 12px;text-align:center;color:#cbd5e1;font-size:var(--fs-body);font-weight:700;">' +
      String(text || DEFAULT_EMPTY_TEXT) + '</div>';
  }

  /* ── 공용 미니맵(매물 빨간 핀 + 카메라 + 실시간 회전하는 파란 시야각 부채꼴) ───────────
   * [2027.01.02.4] .91 2번 — 매물관리 `매물 상세`와 매물분석 `건물` 탭 맨 위 `외관 로드뷰`가
   * 같은 코드(이 헬퍼)로 미니맵·방향 부채꼴을 표시한다(비슷한 로직 한 곳 정의).
   *   var mini = ExteriorRoadview.attachMinimap(miniEl, targetLat, targetLng, { label });
   *   mini.update(rv);         // 로드뷰 위치·시야각 반영(회전)
   *   mini.hideCamera();       // 로드뷰가 없을 때 카메라·부채꼴 숨김
   *   mini.relayout(); mini.destroy();
   */
  function attachMinimap(miniEl, targetLat, targetLng, opts) {
    opts = opts || {};
    if (!miniEl) return null;
    if (!(root.kakao && root.kakao.maps && typeof root.kakao.maps.Map === "function")) return null;
    var kakao = root.kakao;
    try {
      if (miniEl.__bibiMini && typeof miniEl.__bibiMini.destroy === "function") {
        try { miniEl.__bibiMini.destroy(); } catch (e) {}
      }
      miniEl.innerHTML = "";
      miniEl.classList.add("rv-mini");
      if (opts.className) miniEl.classList.add(opts.className);
      miniEl.style.display = "block";
      var tLat = Number(targetLat), tLng = Number(targetLng);
      var center = new kakao.maps.LatLng(tLat, tLng);
      var map = new kakao.maps.Map(miniEl, { center: center, level: 3 });
      /* 카카오 지도 SDK(및 테스트 가짜 SDK)가 컨테이너에 인라인 position:relative 를 넣는 경우가 있어
         절대 위치 오버레이(미니맵)가 문서 흐름으로 밀리지 않게 인라인으로 다시 고정한다. */
      try { miniEl.style.position = opts.position || "absolute"; } catch (ePos) {}
      setTimeout(function () {
        try { map.relayout(); map.setCenter(new kakao.maps.LatLng(tLat, tLng)); } catch (e) {}
      }, 60);
      var pinEl = document.createElement("div");
      pinEl.className = "rv-mini-pin";
      var pin = new kakao.maps.CustomOverlay({
        position: center, content: pinEl, xAnchor: 0.5, yAnchor: 0.95, zIndex: 4, clickable: false
      });
      pin.setMap(map);
      var camEl = document.createElement("div");
      camEl.className = "rv-mini-cam";
      var cam = new kakao.maps.CustomOverlay({
        position: center, content: camEl, xAnchor: 0.5, yAnchor: 0.5, zIndex: 5, clickable: false
      });
      var coneEl = document.createElement("div");
      coneEl.className = "rv-mini-cone";
      coneEl.innerHTML = '<svg viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M36 36 L20 10 A30 30 0 0 1 52 10 Z" fill="rgba(37,99,235,.38)" stroke="#2563eb" stroke-width="2.5"/><circle cx="36" cy="36" r="5.5" fill="#2563eb" stroke="#ffffff" stroke-width="2"/></svg>';
      var cone = new kakao.maps.CustomOverlay({
        position: center, content: coneEl, xAnchor: 0.5, yAnchor: 0.5, zIndex: 6, clickable: false
      });
      var lbl = document.createElement("div");
      lbl.className = "rv-mini-label";
      lbl.textContent = opts.label || "매물 핀 · 시야각";
      miniEl.appendChild(lbl);
      var ctl = {
        map: map, pin: pin, cam: cam, camEl: camEl, cone: cone, coneEl: coneEl, el: miniEl, alive: true,
        camPos: null, fitKey: "",
        /* [2027.01.02.7] .94 3번 — 빨간 매물 핀 + 로드뷰 카메라 중 한쪽이 미니맵 밖으로 나가던 문제:
           둘을 모두 포함하는 경계로 setBounds(여백 14px)하고, 너무 가까우면 레벨 3까지당기고
           너무 멀면 레벨 6 아래로는 더 축소하지 않는다. 카메라가 움직였을 때만 다시 맞춘다. */
        fit: function () {
          try {
            if (!ctl.alive || !ctl.map || !ctl.camPos) return;
            var p = ctl.camPos;
            var cLat = Number(typeof p.getLat === "function" ? p.getLat() : p.lat);
            var cLng = Number(typeof p.getLng === "function" ? p.getLng() : p.lng);
            if (!isFinite(cLat) || !isFinite(cLng)) return;
            var fk = cLat.toFixed(5) + "," + cLng.toFixed(5) + "," + tLat.toFixed(5) + "," + tLng.toFixed(5);
            if (fk === ctl.fitKey) return;
            ctl.fitKey = fk;
            if (typeof kakao.maps.LatLngBounds !== "function" || typeof ctl.map.setBounds !== "function") return;
            var b = new kakao.maps.LatLngBounds(
              new kakao.maps.LatLng(Math.min(tLat, cLat), Math.min(tLng, cLng)),
              new kakao.maps.LatLng(Math.max(tLat, cLat), Math.max(tLng, cLng))
            );
            try { ctl.map.setBounds(b, MINI_FIT_PAD_PX, MINI_FIT_PAD_PX, MINI_FIT_PAD_PX, MINI_FIT_PAD_PX); } catch (e1) {}
            var lv = Number(typeof ctl.map.getLevel === "function" ? ctl.map.getLevel() : 0);
            if (lv) {
              if (lv < MINI_MIN_LEVEL) { try { ctl.map.setLevel(MINI_MIN_LEVEL); } catch (e2) {} }
              else if (lv > MINI_MAX_LEVEL) { try { ctl.map.setLevel(MINI_MAX_LEVEL); } catch (e3) {} }
            }
          } catch (e) {}
        },
        update: function (rv, vp) {
          try {
            if (!ctl.alive || !rv || !ctl.map) return;
            var p = (typeof rv.getPosition === "function") ? rv.getPosition() : null;
            if (!p) return;
            var v = vp || ((typeof rv.getViewpoint === "function") ? rv.getViewpoint() : null);
            var pan = (v && v.pan !== undefined && v.pan !== null) ? Number(v.pan) : 0;
            ctl.camPos = p;
            ctl.cam.setPosition(p); ctl.cam.setMap(ctl.map);
            ctl.cone.setPosition(p); ctl.cone.setMap(ctl.map);
            if (ctl.coneEl) ctl.coneEl.style.transform = "rotate(" + pan + "deg)";
            ctl.fit();
          } catch (e) {}
        },
        hideCamera: function () {
          try { ctl.cam.setMap(null); ctl.cone.setMap(null); } catch (e) {}
        },
        relayout: function () {
          try { if (ctl.map) { ctl.map.relayout(); ctl.fitKey = ""; ctl.fit(); } } catch (e) {}
        },
        destroy: function () {
          ctl.alive = false;
          try { [ctl.cone, ctl.cam, ctl.pin].forEach(function (o) { if (o) o.setMap(null); }); } catch (e) {}
          try { miniEl.innerHTML = ""; miniEl.style.display = "none"; } catch (e) {}
          if (miniEl.__bibiMini === ctl) miniEl.__bibiMini = null;
        }
      };
      miniEl.__bibiMini = ctl;
      return ctl;
    } catch (e) {
      try { miniEl.style.display = "none"; } catch (e2) {}
      return null;
    }
  }

  function mount(box, msgEl, lat, lng, opts) {
    opts = opts || {};
    if (!box) return { ok: false, reason: "error" };
    if (!sdkReady()) {
      if (msgEl) msgEl.textContent = "카카오 지도를 불러온 뒤 로드뷰를 볼 수 있어요.";
      return { ok: false, reason: "sdk" };
    }
    /* 같은 상자에 다시 마운트하면 이전 위젯의 타이머·입력 리스너를 반드시 정리한다 */
    if (typeof box.__bibiRvDispose === "function") {
      try { box.__bibiRvDispose(); } catch (e0) {}
    }
    try {
      var kakao = root.kakao;
      var cLat = Number(lat), cLng = Number(lng);
      var pos = new kakao.maps.LatLng(cLat, cLng);
      var client = new kakao.maps.RoadviewClient();
      box.innerHTML = "";
      var rv = new kakao.maps.Roadview(box);
      var aimTarget = (isNum(opts.targetLat) && isNum(opts.targetLng))
        ? { lat: Number(opts.targetLat), lng: Number(opts.targetLng) } : null;
      var roadAddr = String(opts.roadAddr || "").trim();
      var roadHint = String(opts.roadHint || "").trim();
      /* 공용 미니맵 — opts.minimapEl 이 있으면 로드뷰와 같은 위치·시야각을 실시간으로 그린다 */
      var mini = null;
      if (opts.minimapEl) {
        var mLat = aimTarget ? aimTarget.lat : cLat;
        var mLng = aimTarget ? aimTarget.lng : cLng;
        mini = attachMinimap(opts.minimapEl, mLat, mLng, { label: opts.minimapLabel, className: opts.minimapClass });
      }

      var st = {
        alive: true, initSeen: false, aimed: false, userTurned: false,
        via: "", bearing: null, timers: [], cleanups: [], geo: null
      };
      function later(fn, ms) {
        var t = setTimeout(function () { if (st.alive) fn(); }, ms);
        st.timers.push(t);
        return t;
      }
      function clearTimers() {
        while (st.timers.length) { try { clearTimeout(st.timers.pop()); } catch (e) {} }
      }
      function emitViewpoint(vp) {
        try {
          var v = vp || ((typeof rv.getViewpoint === "function") ? rv.getViewpoint() : null);
          if (mini) mini.update(rv, v);
          if (typeof opts.onViewpoint === "function") opts.onViewpoint(v, rv);
        } catch (e) {}
      }
      function emitPosition() {
        try {
          var p = (typeof rv.getPosition === "function") ? rv.getPosition() : null;
          if (mini) mini.update(rv, null);
          if (p && typeof opts.onPosition === "function") opts.onPosition(p, rv);
        } catch (e) {}
      }
      /* 실제 파노라마 좌표(rv.getPosition) → 대상 중심(targetLat, targetLng) 방위각으로 시야각 고정.
         사용자가 직접 로드뷰를 돌린 뒤(userTurned)에는 다시 강제로 돌리지 않는다. */
      function aimAtTarget() {
        if (!st.alive || !aimTarget || st.userTurned) return false;
        try {
          var p = (typeof rv.getPosition === "function") ? rv.getPosition() : null;
          if (!p || typeof p.getLat !== "function" || typeof p.getLng !== "function") return false;
          var bearing = bearingDeg(p.getLat(), p.getLng(), aimTarget.lat, aimTarget.lng);
          if (!isFinite(bearing)) return false;
          rv.setViewpoint({ pan: bearing, tilt: DEFAULT_TILT, zoom: DEFAULT_ZOOM });
          st.aimed = true; st.bearing = bearing;
          return true;
        } catch (e) { return false; }
      }
      /* 초기화 직후 카카오 기본 pan 덮어쓰기에 밀리지 않게 한 번 더 정확히 고정 */
      function settleAim(ms) {
        later(function () {
          if (!st.alive || st.userTurned) return;
          aimAtTarget();
          emitPosition();
        }, ms == null ? AIM_SETTLE_MS : ms);
      }
      /* [.92 1번] 카카오 Roadview `init` 이벤트 — 파노라마 로드·초기화가 끝나 getPosition 이
         실제 도로 위 좌표로 확정된 시점. 여기서 방위각을 계산해야 반대 방향·다른 건물이 안 나온다. */
      function onInit() {
        if (!st.alive) return;
        st.initSeen = true; st.aimed = false;
        if (aimAtTarget()) settleAim();
        emitPosition();
      }
      function onViewpointChanged() { emitViewpoint(); }
      function onPositionChanged() {
        if (!st.alive) return;
        /* 사용자가 다른 파노라마로 옮겨 다녀도 미니맵 카메라·시야각 부채꼴은 따라 움직인다 */
        emitPosition();
      }
      /* 사용자가 로드뷰를 직접 드래그·휠·터치로 돌렸다는 신호 — 이후 자동 회전 금지 */
      function markUserTurn() { if (st.alive) st.userTurned = true; }
      if (kakao.maps.event && kakao.maps.event.addListener) {
        kakao.maps.event.addListener(rv, "init", onInit);
        kakao.maps.event.addListener(rv, "viewpoint_changed", onViewpointChanged);
        kakao.maps.event.addListener(rv, "position_changed", onPositionChanged);
      }
      ["mousedown", "touchstart", "pointerdown"].forEach(function (evt) {
        try {
          box.addEventListener(evt, markUserTurn, false);
          st.cleanups.push(function () { box.removeEventListener(evt, markUserTurn, false); });
        } catch (e) {}
      });
      try {
        box.addEventListener("wheel", markUserTurn, { passive: true });
        st.cleanups.push(function () { box.removeEventListener("wheel", markUserTurn, false); });
      } catch (e2) {}

      function showEmpty() {
        var t = opts.noPanoText || DEFAULT_EMPTY_TEXT;
        box.innerHTML = emptyHtml(t);
        if (msgEl) msgEl.textContent = t;
        if (mini) mini.hideCamera();
        if (typeof opts.onEmpty === "function") { try { opts.onEmpty(); } catch (e) {} }
      }
      function showPano(panoId, at, via) {
        if (!st.alive) return;
        st.via = via || "";
        st.initSeen = false; st.aimed = false;
        try { rv.setPanoId(panoId, at || pos); } catch (e) {}
        if (msgEl) msgEl.textContent = "";
        if (typeof opts.onPano === "function") {
          try { opts.onPano(panoId, rv, { via: st.via, roadAddr: roadAddr, roadHint: roadHint }); } catch (e) {}
        }
        emitPosition();
        if (aimTarget) {
          /* init 이 늦거나 안 오는 환경용 안전 재시도 1회. init 이 나중에 오면 onInit 이 다시 정확히 고정. */
          later(function () {
            if (!st.initSeen && !st.userTurned && !st.aimed) aimAtTarget();
            emitPosition();
          }, AIM_RETRY_MS);
        }
      }

      /* ── 정문·큰길 우선 탐색(단일 경로) → 없거나 실패하면 중심점 폴백 ── */
      var finished = false;
      var geoCalled = false;
      var geoT0 = (typeof Date !== "undefined" && Date.now) ? Date.now() : 0;
      var geoWaiters = [];
      var geo = { done: false, lat: null, lng: null };
      st.geo = geo;
      function geoFlush() {
        geo.done = true;
        while (geoWaiters.length) { try { geoWaiters.shift()(); } catch (e) {} }
      }
      function searchCenter() {
        if (!st.alive || finished) return;
        try {
          client.getNearestPanoId(pos, SEARCH_RADIUS_M, function (panoId) {
            if (!st.alive || finished) return;
            if (panoId) { finished = true; showPano(panoId, pos, "center"); }
            else { finished = true; showEmpty(); }
          });
        } catch (e) { finished = true; showEmpty(); }
      }
      function tryRoadPoint(a, o, via) {
        if (!st.alive || finished) return;
        try {
          var ll = new kakao.maps.LatLng(a, o);
          client.getNearestPanoId(ll, CANDIDATE_RADIUS_M, function (panoId) {
            if (!st.alive || finished) return;
            if (panoId) { finished = true; showPano(panoId, ll, via); }
            else useGeoOrCenter();
          });
        } catch (e) { useGeoOrCenter(); }
      }
      function useGeo() {
        if (!st.alive || finished) return;
        if (!isNum(geo.lat) || !isNum(geo.lng)) { searchCenter(); return; }
        var a = Number(geo.lat), o = Number(geo.lng);
        if (distanceM(cLat, cLng, a, o) > MAX_ROAD_DIST_M) { searchCenter(); return; }
        tryRoadPoint(a, o, "roadaddr");
      }
      function useGeoOrCenter() {
        if (!st.alive || finished) return;
        if (!geoCalled) { searchCenter(); return; }
        if (geo.done) { useGeo(); return; }
        var elapsed = ((typeof Date !== "undefined" && Date.now) ? Date.now() : 0) - geoT0;
        var remain = GEOCODE_WAIT_MS - elapsed;
        if (!(remain > 0)) { searchCenter(); return; }
        var fired = false;
        var timer = later(function () {
          if (fired) return; fired = true;
          if (!finished) searchCenter();
        }, remain);
        geoWaiters.push(function () {
          if (fired) return; fired = true;
          try { clearTimeout(timer); } catch (e) {}
          if (!finished) useGeo();
        });
      }
      function tryCandidates(list, idx) {
        if (!st.alive || finished) return;
        if (idx >= list.length) { useGeoOrCenter(); return; }
        var c = list[idx];
        try {
          var ll = new kakao.maps.LatLng(c.lat, c.lng);
          client.getNearestPanoId(ll, CANDIDATE_RADIUS_M, function (panoId) {
            if (!st.alive || finished) return;
            if (panoId) { finished = true; showPano(panoId, ll, c.via); return; }
            tryCandidates(list, idx + 1);
          });
        } catch (e) { tryCandidates(list, idx + 1); }
      }

      var pool = roadCandidates(cLat, cLng, opts);
      /* 도로명주소 좌표 변환은 브라우저에 이미 로드된 카카오 Geocoder 로만, 비차단·병렬로 시작한다.
         서버 호출은 없다(첫 조회 속도 영향 없음). Geocoder 가 없으면 곧바로 중심점 폴백. */
      if (roadAddr) {
        geoCalled = geocodeRoadAddr(kakao, roadAddr, function (a, o) {
          geo.lat = a; geo.lng = o;
          geoFlush();
        });
      }
      if (pool.length) tryCandidates(pool, 0);
      else useGeoOrCenter();

      function dispose() {
        st.alive = false;
        clearTimers();
        while (st.cleanups.length) { try { st.cleanups.pop()(); } catch (e) {} }
        try { if (mini && typeof mini.destroy === "function") mini.destroy(); } catch (e) {}
        if (box.__bibiRvDispose === dispose) box.__bibiRvDispose = null;
      }
      box.__bibiRvDispose = dispose;
      return { ok: true, rv: rv, client: client, minimap: mini, dispose: dispose };
    } catch (e) {
      if (msgEl) msgEl.textContent = "이 위치 주변 로드뷰를 불러오지 못했어요.";
      return { ok: false, reason: "error" };
    }
  }

  root.ExteriorRoadview = {
    VERSION: VERSION,
    mount: mount,
    attachMinimap: attachMinimap,
    bearingDeg: bearingDeg,
    distanceM: distanceM,
    roadCandidates: roadCandidates,
    geocodeRoadAddr: geocodeRoadAddr,
    sdkReady: sdkReady,
    DEFAULT_EMPTY_TEXT: DEFAULT_EMPTY_TEXT,
    SEARCH_RADIUS_M: SEARCH_RADIUS_M,
    CANDIDATE_RADIUS_M: CANDIDATE_RADIUS_M,
    MAX_ROAD_DIST_M: MAX_ROAD_DIST_M,
    GEOCODE_WAIT_MS: GEOCODE_WAIT_MS,
    DEFAULT_VIEWPOINT: { tilt: DEFAULT_TILT, zoom: DEFAULT_ZOOM }
  };
})(typeof window !== "undefined" ? window : this);
