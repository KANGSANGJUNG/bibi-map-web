/* ════════════════════════════════════════════════════════════════════════════
   [2027.01.02.11] .98 3번 — 3D 일조·태양 궤적 뷰어 (modules/sun_study_3d.js)
   · 필지 폴리곤 + 접도 도로 + 신축 건물(층별 분리 · 창문 · 발코니 · 필로티) + 주변 건물 반투명 덩어리
   · 실제 위도·경도(필지 좌표) 기반 태양 고도·방위각 (KST 표준경선 135°E 남중 시각 보정)
   · 노란 해 길 곡선 + 해 뜸/가장 높을 때/해 짐 라벨 + DirectionalLight 실시간 그림자
   · 오버레이: 해 길 · 땅에 해 드는 시간(간이 일조 히트맵) · 시각별 그림자 · 북쪽으로 띄우는 거리
   · 오른쪽 층 필터(전체/5층..1층) · 하단 시점 프리셋(기본·눈높이·조감도·뒷면·윗면) · 하루 재생
   · 겉모습: 하얀 모형(기본) · 회색 매스 · 층별 색상
   ════════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var VERSION = "2027.01.02.11";
  var RAD = Math.PI / 180;

  /* ── 태양 계산 ─────────────────────────────────────────────────────── */
  function declForDayOfYear(n) { return 23.44 * Math.sin(2 * Math.PI * (284 + n) / 365); }
  function declForDate(d) {
    var start = Date.UTC(d.getFullYear(), 0, 0);
    var doy = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000);
    return declForDayOfYear(doy);
  }
  function sunTimes(lat, lng, declDeg) {
    var phi = lat * RAD, decl = declDeg * RAD;
    var cosH0 = -Math.tan(phi) * Math.tan(decl);
    var H0 = cosH0 <= -1 ? Math.PI : (cosH0 >= 1 ? 0 : Math.acos(cosH0));
    var noon = 12 + (135 - lng) / 15; /* KST 표준경선 135°E 기준 남중 시각 */
    return { sunrise: noon - H0 * 12 / Math.PI, sunset: noon + H0 * 12 / Math.PI, noon: noon, half: H0 * 12 / Math.PI };
  }
  function sunPos(lat, lng, declDeg, hour) {
    var t = sunTimes(lat, lng, declDeg);
    var phi = lat * RAD, decl = declDeg * RAD;
    var H = (hour - t.noon) * 15 * RAD;
    var sinEl = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H);
    var el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
    var az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) + Math.PI;
    var azDeg = ((az / RAD) % 360 + 360) % 360;
    var elDeg = el / RAD;
    var ce = Math.cos(el);
    return { elDeg: elDeg, azDeg: azDeg, dir: { x: Math.sin(az) * ce, y: Math.sin(el), z: -Math.cos(az) * ce }, times: t };
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function hourKor(h, withMin) {
    var tot = Math.round((Number(h) || 0) * 60);
    var H = Math.floor(tot / 60) % 24, M = tot % 60;
    var ap = H < 5 ? "새벽" : (H < 12 ? "오전" : (H === 12 ? "낮" : "오후"));
    var h12 = H % 12 === 0 ? 12 : H % 12;
    if (M === 0 && !withMin) return ap + " " + h12 + "시";
    return ap + " " + h12 + "시" + (M ? " " + M + "분" : (withMin ? " 정각" : ""));
  }
  var SEASON = {
    winter: { decl: -23.44, label: "동지" },
    equinox: { decl: 0, label: "춘·추분" },
    summer: { decl: 23.44, label: "하지" }
  };

  /* ── 기하 헬퍼 ─────────────────────────────────────────────────────── */
  function polyArea(pts) { var a = 0; for (var i = 0; i < pts.length; i++) { var p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; }
  function polyCentroid(pts) { var x = 0, y = 0, n = pts.length || 1; pts.forEach(function (p) { x += p[0]; y += p[1]; }); return [x / n, y / n]; }
  function pointInPoly(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function bbox(pts) { var b = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9 }; pts.forEach(function (p) { b.minX = Math.min(b.minX, p[0]); b.maxX = Math.max(b.maxX, p[0]); b.minY = Math.min(b.minY, p[1]); b.maxY = Math.max(b.maxY, p[1]); }); return b; }

  /* 2D 광선(px,py) + t·(dx,dy) → 다각형 프리즘(0..h) 첫 진입 거리. 막히면 true */
  function rayBlockedByPrism(px, py, dx, dy, tanEl, poly, h) {
    if (pointInPoly(px, py, poly)) return true;
    var ts = [], n = poly.length;
    for (var i = 0; i < n; i++) {
      var ax = poly[i][0], ay = poly[i][1], bx = poly[(i + 1) % n][0], by = poly[(i + 1) % n][1];
      var ex = bx - ax, ey = by - ay;
      var den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      var qx = ax - px, qy = ay - py;
      var t = (qx * ey - qy * ex) / den;
      var u = (qx * dy - qy * dx) / den;
      if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9) ts.push(t);
    }
    if (!ts.length) return false;
    ts.sort(function (a, b) { return a - b; });
    for (var k = 0; k < ts.length; k++) {
      var t2 = ts[k], mx = px + dx * (t2 + 0.01), my = py + dy * (t2 + 0.01);
      if (pointInPoly(mx, my, poly)) {
        /* 진입 지점 t2 에서 광선 높이 = t2 * tanEl — 건물 높이보다 낮으면 그림자 */
        return t2 * tanEl < h;
      }
    }
    return false;
  }

  function polyShape(THREE, poly) {
    var sh = new THREE.Shape();
    for (var i = 0; i < poly.length; i++) { if (i === 0) sh.moveTo(poly[i][0], poly[i][1]); else sh.lineTo(poly[i][0], poly[i][1]); }
    sh.closePath(); return sh;
  }
  /* local(x east, y north) → world(x, y up, -y north) */
  function extrudeLocal(THREE, poly, z0, z1) {
    var g = new THREE.ExtrudeGeometry(polyShape(THREE, poly), { depth: Math.max(0.02, z1 - z0), bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.translate(0, z0, 0);
    return g;
  }

  /* 글자 알약 스프라이트(항상 앞에 보임) */
  function pillSprite(THREE, text, opt) {
    opt = opt || {};
    try {
      var cv = document.createElement("canvas");
      var c2 = cv.getContext("2d"); if (!c2) return null;
      var fs = 34;
      c2.font = "800 " + fs + "px Pretendard, 'Noto Sans KR', sans-serif";
      var lines = String(text).split("\n");
      var tw = 0; lines.forEach(function (ln) { tw = Math.max(tw, c2.measureText(ln).width); });
      cv.width = Math.ceil(tw + 44); cv.height = Math.ceil(lines.length * (fs + 10) + 22);
      var g = cv.getContext("2d");
      g.font = "800 " + fs + "px Pretendard, 'Noto Sans KR', sans-serif";
      g.fillStyle = opt.bg || "rgba(255,255,255,0.95)";
      var r = 16, w = cv.width, h = cv.height;
      g.beginPath(); g.moveTo(r, 0); g.lineTo(w - r, 0); g.quadraticCurveTo(w, 0, w, r); g.lineTo(w, h - r); g.quadraticCurveTo(w, h, w - r, h);
      g.lineTo(r, h); g.quadraticCurveTo(0, h, 0, h - r); g.lineTo(0, r); g.quadraticCurveTo(0, 0, r, 0); g.closePath(); g.fill();
      if (opt.border) { g.strokeStyle = opt.border; g.lineWidth = 3; g.stroke(); }
      g.fillStyle = opt.color || "#0f172a"; g.textAlign = "center"; g.textBaseline = "middle";
      lines.forEach(function (ln, i) { g.fillText(ln, w / 2, 11 + (i + 0.5) * (fs + 10)); });
      var tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter;
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
      var hM = opt.hM || 2.2, wM = hM * cv.width / cv.height;
      sp.scale.set(wM, hM, 1); sp.renderOrder = 20;
      return sp;
    } catch (e) { return null; }
  }

  /* ── 인스턴스 생성 ─────────────────────────────────────────────────── */
  function create(conf) {
    var THREE = conf.THREE;
    var canvas = conf.canvas, stage = conf.stage;
    var onSunInfo = typeof conf.onSunInfo === "function" ? conf.onSunInfo : function () {};
    var onHour = typeof conf.onHour === "function" ? conf.onHour : function () {};
    var onPlayState = typeof conf.onPlayState === "function" ? conf.onPlayState : function () {};

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (THREE.ColorManagement && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

    var scene = new THREE.Scene();
    scene.background = null;
    var camera = new THREE.PerspectiveCamera(38, 1, 0.3, 900);

    var hemi = new THREE.HemisphereLight(0xffffff, 0xb4bfcc, 1.05); scene.add(hemi);
    var amb = new THREE.AmbientLight(0xffffff, 0.42); scene.add(amb);
    var sunLight = new THREE.DirectionalLight(0xfff6e2, 1.45);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.left = -60; sunLight.shadow.camera.right = 60;
    sunLight.shadow.camera.top = 60; sunLight.shadow.camera.bottom = -60;
    sunLight.shadow.camera.near = 1; sunLight.shadow.camera.far = 320;
    sunLight.shadow.bias = -0.0006;
    scene.add(sunLight); scene.add(sunLight.target);

    var groundMat = new THREE.MeshLambertMaterial({ color: 0xe9edf2 });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04; ground.receiveShadow = true; scene.add(ground);

    var gParcel = new THREE.Group(), gRoads = new THREE.Group(), gSurround = new THREE.Group();
    var gBuilding = new THREE.Group(), gParking = new THREE.Group(), gNorthArrow = new THREE.Group();
    scene.add(gParcel); scene.add(gRoads); scene.add(gSurround); scene.add(gBuilding); scene.add(gParking); scene.add(gNorthArrow);
    var gSunPath = new THREE.Group(); scene.add(gSunPath);
    var gHeat = new THREE.Group(); scene.add(gHeat);
    var gShadows = new THREE.Group(); scene.add(gShadows);
    var gNorthGuide = new THREE.Group(); scene.add(gNorthGuide);
    var gSun = new THREE.Group(); scene.add(gSun);

    var st = {
      spec: null, lat: 35.2, lng: 129.0,
      az: 28, el: 24, dist: 88, targetY: 0,
      floorK: null, appearance: "white",
      sunMode: "winter", decl: -23.44, hour: 12, playSpeed: null,
      overlays: { path: true, heat: false, shadows: false, north: false },
      dirty: true, destroyed: false, raf: 0, ro: null
    };
    var floorGroups = []; /* [{index, group, mats:[], lines:[], kind, use}] */
    var sunMarkers = [];
    var buildingH = 12, center2 = [0, 0], parcelBB = null, sunPathR = 40;
    var heatCanvas = null, heatMesh = null;
    var playLast = 0;
    var sunNow = null;

    function clearGroup(g) {
      while (g.children.length) {
        var c = g.children.pop();
        if (c.traverse) c.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
        else { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }
      }
    }

    /* ── 장면 구성 ── */
    function buildAll() {
      var sp = st.spec; if (!sp) return;
      clearGroup(gParcel); clearGroup(gRoads); clearGroup(gSurround); clearGroup(gBuilding); clearGroup(gParking); clearGroup(gNorthArrow);
      floorGroups = [];
      var parcel = sp.parcel && sp.parcel.length >= 3 ? sp.parcel : [[-8, -8], [8, -8], [8, 8], [-8, 8]];
      parcelBB = bbox(parcel); center2 = polyCentroid(parcel);
      var pr = Math.max(parcelBB.maxX - parcelBB.minX, parcelBB.maxY - parcelBB.minY);
      sunPathR = Math.max(26, Math.min(60, pr * 2.6));
      buildingH = 0;
      (sp.floors || []).forEach(function (f) { buildingH = Math.max(buildingH, Number(f.z1) || 0); });
      st.targetY = Math.max(2, buildingH * 0.42);

      /* 필지 */
      var pg = extrudeLocal(THREE, parcel, 0, 0.1);
      var pm = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: sp.parcelColor || 0xf3ead2 }));
      pm.receiveShadow = true; pm.castShadow = false; gParcel.add(pm);
      var pl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(parcel.concat([parcel[0]]).map(function (p) { return new THREE.Vector3(p[0], 0.14, -p[1]); })), new THREE.LineBasicMaterial({ color: 0xb08d3c }));
      gParcel.add(pl);

      /* 도로 */
      (sp.roads || []).forEach(function (rd) {
        if (!rd) return;
        try {
          if (rd.kind === "polygon" && rd.ring && rd.ring.length >= 3) {
            var g = extrudeLocal(THREE, rd.ring, 0.0, 0.05);
            var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xb9c0c9 })); m.receiveShadow = true; gRoads.add(m);
          } else if (rd.kind === "line" && rd.path && rd.path.length >= 2) {
            var hw = Math.max(1, (rd.width || 7)) / 2;
            var pos = [], idx = [];
            for (var i = 0; i < rd.path.length; i++) {
              var a = rd.path[Math.max(0, i - 1)], bb = rd.path[Math.min(rd.path.length - 1, i + 1)];
              var dx = bb[0] - a[0], dy = bb[1] - a[1], ln = Math.hypot(dx, dy) || 1;
              var nx = -dy / ln * hw, ny = dx / ln * hw, px = rd.path[i][0], py = rd.path[i][1];
              pos.push(px + nx, 0.04, -(py + ny), px - nx, 0.04, -(py - ny));
              if (i < rd.path.length - 1) { var k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
            }
            var rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); rg.computeVertexNormals();
            var rm = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ color: 0xb9c0c9, side: THREE.DoubleSide })); rm.receiveShadow = true; gRoads.add(rm);
          }
        } catch (e) {}
      });

      /* 주변 건물 — 반투명 덩어리 + 얇은 외곽선 (가까운 60m 안으로 제한해 보기 깔끔하게) */
      (sp.surroundings || []).forEach(function (b) {
        if (!b || !b.ring || b.ring.length < 3 || !(b.height > 0.5)) return;
        try {
          var bc = polyCentroid(b.ring);
          if (Math.hypot(bc[0] - center2[0], bc[1] - center2[1]) > (sp.surroundRangeM || 62)) return;
          var g2 = extrudeLocal(THREE, b.ring, 0, b.height);
          var m2 = new THREE.Mesh(g2, new THREE.MeshLambertMaterial({ color: 0xcfd6de, transparent: true, opacity: 0.26, depthWrite: false }));
          gSurround.add(m2);
          var ed = new THREE.LineSegments(new THREE.EdgesGeometry(g2), new THREE.LineBasicMaterial({ color: 0x8b96a3, transparent: true, opacity: 0.42 }));
          gSurround.add(ed);
        } catch (e) {}
      });

      /* 신축 건물 — 층별 그룹(창문·발코니·필로티) */
      (sp.floors || []).forEach(function (f, fi) {
        var grp = new THREE.Group();
        var mats = [], lines = [];
        var use = String(f.use || "주택");
        var isPil = f.isPilotis || use === "필로티" || use === "주차장";
        var isShop = use === "상가" || use === "근린생활시설" || /소매|음식|휴게|사무소|학원|의원|판매|숙박|운동|기타 근생/.test(use);
        var isRes = /주택|오피스텔/.test(use);
        var colW = st.appearance === "gray" ? 0xd9dde3 : (st.appearance === "color" ? (isPil ? 0x94a3b8 : (isShop ? 0x60a5fa : (use === "오피스텔" ? 0xa78bfa : 0x5eead4))) : 0xfcfbf8);
        var colTop = st.appearance === "color" ? colW : (st.appearance === "gray" ? 0xc4cad2 : 0xffffff);
        var z0 = Number(f.z0) || 0, z1 = Number(f.z1) || z0 + 3;
        var poly = (f.poly && f.poly.length >= 3) ? f.poly : parcel;

        if (isPil) {
          /* 1층 필로티 — 바닥 판 + 기둥 (열린 공간) */
          try {
            var fb = extrudeLocal(THREE, poly, z0, z0 + 0.14);
            var fbm = new THREE.Mesh(fb, new THREE.MeshLambertMaterial({ color: 0xcfd5dc })); fbm.receiveShadow = true; fbm.castShadow = true; grp.add(fbm);
            mats.push(fbm.material);
          } catch (e) {}
          var cols = (sp.parking && sp.parking.columns && sp.parking.columns.length) ? sp.parking.columns : poly;
          cols.forEach(function (cp) {
            var px = Array.isArray(cp) ? cp[0] : cp.x, py = Array.isArray(cp) ? cp[1] : cp.y;
            var col = new THREE.Mesh(new THREE.BoxGeometry(0.5, z1 - z0 - 0.14, 0.5), new THREE.MeshLambertMaterial({ color: 0xd7dbe1 }));
            col.position.set(px, z0 + 0.14 + (z1 - z0 - 0.14) / 2, -py); col.castShadow = true; col.receiveShadow = true; grp.add(col); mats.push(col.material);
          });
        } else {
          /* 층 벽체(층별 분리) */
          try {
            var wg = extrudeLocal(THREE, poly, z0 + 0.04, z1 - 0.04);
            var wmat = new THREE.MeshLambertMaterial({ color: colW });
            var wm = new THREE.Mesh(wg, wmat); wm.castShadow = true; wm.receiveShadow = true; grp.add(wm); mats.push(wmat);
            var topS = extrudeLocal(THREE, poly, z1 - 0.14, z1);
            var tmat = new THREE.MeshLambertMaterial({ color: colTop });
            var tm = new THREE.Mesh(topS, tmat); tm.receiveShadow = true; tm.castShadow = true; grp.add(tm); mats.push(tmat);
            var ed = new THREE.LineSegments(new THREE.EdgesGeometry(wg), new THREE.LineBasicMaterial({ color: 0x55606e, transparent: true, opacity: 0.55 }));
            grp.add(ed); lines.push(ed);
          } catch (e) {}
          /* 창문 — 외벽 변마다 일정 간격 유리 패널 (상가는 큰 쇼윈도) */
          var wMat = new THREE.MeshLambertMaterial({ color: 0x4b5b6e });
          var wMat2 = new THREE.MeshLambertMaterial({ color: 0x8fa3b8 });
          var winH = isShop ? Math.min(2.4, (z1 - z0) * 0.58) : Math.min(1.25, (z1 - z0) * 0.42);
          var sill = isShop ? z0 + 0.35 : z0 + 1.0;
          var n = poly.length;
          for (var i = 0; i < n; i++) {
            var A = poly[i], B = poly[(i + 1) % n];
            var len = Math.hypot(B[0] - A[0], B[1] - A[1]);
            if (len < 2.4) continue;
            var ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
            var ux = Math.cos(ang), uy = Math.sin(ang);
            var nx = uy, ny = -ux; /* 바깥 노멀(근사) */
            var nWin = Math.max(1, Math.floor(len / (isShop ? 2.6 : 2.3)));
            var step = len / nWin;
            for (var k = 0; k < nWin; k++) {
              var c = step * (k + 0.5), mid = [A[0] + ux * c + nx * 0.06, A[1] + uy * c + ny * 0.06];
              var ww = Math.min(step * (isShop ? 0.8 : 0.56), isShop ? 2.2 : 1.35);
              var pane = new THREE.Mesh(new THREE.BoxGeometry(ww, winH, 0.06), (k % 2 === 0 ? wMat : wMat2));
              pane.position.set(mid[0], sill + winH / 2, -mid[1]);
              pane.rotation.y = -ang;
              grp.add(pane); mats.push(pane.material);
            }
          }
          /* 발코니 — 주거 층 남쪽(가장 낮은 y 변)에 얇은 난간 */
          if (isRes) {
            var southEdge = null, minY = 1e9;
            for (var s = 0; s < n; s++) { var A2 = poly[s], B2 = poly[(s + 1) % n]; if (A2[1] < minY) { minY = A2[1]; southEdge = [A2, B2]; } }
            if (southEdge) {
              var eA = southEdge[0], eB = southEdge[1];
              var el = Math.hypot(eB[0] - eA[0], eB[1] - eA[1]);
              var bm = new THREE.Mesh(new THREE.BoxGeometry(el * 0.86, 0.08, 0.9), new THREE.MeshLambertMaterial({ color: colTop }));
              bm.position.set((eA[0] + eB[0]) / 2, z0 + 0.28, -(minY - 0.48)); bm.rotation.y = -Math.atan2(eB[1] - eA[1], eB[0] - eA[0]); bm.castShadow = true; grp.add(bm); mats.push(bm.material);
              var rail = new THREE.Mesh(new THREE.BoxGeometry(el * 0.86, 0.9, 0.05), new THREE.MeshLambertMaterial({ color: 0xe5e9ee, transparent: true, opacity: 0.8 }));
              rail.position.set((eA[0] + eB[0]) / 2, z0 + 0.78, -(minY - 0.9)); rail.rotation.y = bm.rotation.y; grp.add(rail); mats.push(rail.material);
            }
          }
        }
        gBuilding.add(grp);
        floorGroups.push({ index: Number(f.index), group: grp, mats: mats, lines: lines, baseOp: mats.map(function (m) { return m.opacity; }), baseCol: mats.map(function (m) { return m.color ? m.color.getHex() : 0; }) });
        /* 주차칸 구획선(필로티·옥외) */
        if (fi === 0 && sp.parking) {
          var lpts = [];
          (sp.parking.stalls || []).concat(sp.parking.outdoorStalls || []).forEach(function (stl) {
            if (!stl) return;
            var cs = rectCorners(stl.cx, stl.cy, stl.ang || 0, stl.w || 2.5, stl.d || 5.0);
            for (var q = 0; q < 4; q++) { var a = cs[q], bb2 = cs[(q + 1) % 4]; lpts.push(new THREE.Vector3(a[0], 0.2, -a[1]), new THREE.Vector3(bb2[0], 0.2, -bb2[1])); }
          });
          if (lpts.length) gParking.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lpts), new THREE.LineBasicMaterial({ color: 0xffffff })));
        }
      });
      /* 옥상 파라펫 */
      if ((sp.floors || []).length) {
        try {
          var tf = sp.floors[sp.floors.length - 1];
          var pbar = extrudeLocal(THREE, tf.poly, tf.z1, tf.z1 + 0.35);
          gBuilding.add(new THREE.LineSegments(new THREE.EdgesGeometry(pbar), new THREE.LineBasicMaterial({ color: 0x4b5563 })));
        } catch (e) {}
      }
      /* 북쪽 화살표 */
      try {
        var nx0 = center2[0], ny0 = (sp.northY != null ? sp.northY : parcelBB.maxY) + 1.5;
        var arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(nx0, 0.4, -ny0), 4.2, 0xb91c1c, 1.4, 0.9);
        gNorthArrow.add(arrow);
        var ns = pillSprite(THREE, "N", { bg: "rgba(185,28,28,0.95)", color: "#fff", hM: 2.0 }); if (ns) { ns.position.set(nx0, 5.6, -(ny0 + 4.6)); gNorthArrow.add(ns); }
      } catch (e) {}
      applyFloorFilter();
      rebuildSunPath();
      rebuildHeat();
      rebuildShadows();
      rebuildNorthGuide();
      st.dirty = true;
    }

    function rectCorners(cx, cy, ang, w, d) {
      var c = Math.cos(ang || 0), s = Math.sin(ang || 0), pts = [];
      [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].forEach(function (p) { pts.push([cx + p[0] * c - p[1] * s, cy + p[0] * s + p[1] * c]); });
      return pts;
    }

    /* ── 층 필터 ── */
    function applyFloorFilter() {
      floorGroups.forEach(function (fg) {
        var sel = st.floorK;
        if (sel == null) { fg.group.visible = true; setGroupAlpha(fg, 1); return; }
        if (fg.index > sel) { fg.group.visible = false; return; }
        fg.group.visible = true;
        setGroupAlpha(fg, fg.index === sel ? 1 : 0.22);
      });
      st.dirty = true;
    }
    function setGroupAlpha(fg, a) {
      fg.mats.forEach(function (m, i) {
        m.transparent = a < 1;
        m.opacity = a < 1 ? Math.min(a, fg.baseOp[i] == null ? 1 : fg.baseOp[i]) : (fg.baseOp[i] == null ? 1 : fg.baseOp[i]);
        m.depthWrite = a > 0.6;
        m.needsUpdate = true;
      });
    }

    /* ── 태양 상태 ── */
    function currentDecl() {
      if (st.sunMode === "custom" && st.customDate) return declForDate(st.customDate);
      var s = SEASON[st.sunMode] || SEASON.winter;
      return s.decl;
    }
    function modeLabel() {
      if (st.sunMode === "off") return "햇빛 끔";
      if (st.sunMode === "custom" && st.customDate) return (st.customDate.getMonth() + 1) + "월 " + st.customDate.getDate() + "일";
      return (SEASON[st.sunMode] || SEASON.winter).label;
    }
    function computeInfo() {
      var decl = currentDecl();
      var v = sunPos(st.lat, st.lng, decl, st.hour);
      var t = v.times;
      var off = st.sunMode === "off";
      return {
        mode: st.sunMode, modeLabel: modeLabel(), hour: st.hour, decl: decl,
        sunrise: t.sunrise, sunset: t.sunset, noon: t.noon, dayLenH: t.sunset - t.sunrise,
        elevationDeg: Math.round(v.elDeg * 10) / 10, azimuthDeg: Math.round(v.azDeg * 10) / 10,
        elevationNow: off ? 0 : Math.max(0, Math.round(v.elDeg * 10) / 10),
        dir: v.dir, isDay: !off && v.elDeg > 0,
        riseLabel: hourKor(t.sunrise, true), setLabel: hourKor(t.sunset, true), noonLabel: hourKor(t.noon, true),
        noonElevDeg: Math.round((90 - Math.abs(st.lat - decl)) * 10) / 10
      };
    }

    /* ── 해 길 곡선 + 라벨 ── */
    function rebuildSunPath() {
      clearGroup(gSunPath); sunMarkers = [];
      if (st.sunMode === "off") { st.dirty = true; return; }
      var decl = currentDecl();
      var t = sunTimes(st.lat, st.lng, decl);
      var pts = [];
      var steps = 60;
      /* world 좌표: local(x east, y north) → world(x, up, -y). dir 은 이미 world(x east, y up, z south) */
      for (var j = 0; j <= steps; j++) {
        var h2 = t.sunrise + (t.sunset - t.sunrise) * j / steps;
        var s2 = sunPos(st.lat, st.lng, decl, h2);
        if (s2.elDeg < -2) continue;
        pts.push(new THREE.Vector3(center2[0] + s2.dir.x * sunPathR, Math.max(0.2, s2.dir.y * sunPathR), -center2[1] + s2.dir.z * sunPathR));
      }
      if (pts.length >= 2) {
        try {
          var curve = new THREE.CatmullRomCurve3(pts);
          var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.22, 8, false), new THREE.MeshBasicMaterial({ color: 0xffb300 }));
          tube.renderOrder = 5; gSunPath.add(tube);
        } catch (e) {}
        /* 지평선 기준선(동-서) — 해 길 아래 얇은 노란 실선 */
        try {
          var hy = 0.25;
          var hl = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(center2[0] - sunPathR, hy, -center2[1]), new THREE.Vector3(center2[0] + sunPathR, hy, -center2[1])]), new THREE.LineBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.55 }));
          gSunPath.add(hl);
        } catch (e) {}
      }
      /* 주요 시각 마커 + 라벨: 해 뜸 · 가장 높을 때(고도 °) · 해 짐 */
      var marks = [
        { hr: t.sunrise, key: "rise", txt: "해 뜸\n" + hourKor(t.sunrise, true) },
        { hr: t.noon, key: "noon", txt: "가장 높을 때\n" + hourKor(t.noon, true) + " · " + Math.round(90 - Math.abs(st.lat - decl)) + "도" },
        { hr: t.sunset, key: "set", txt: "해 짐\n" + hourKor(t.sunset, true) }
      ];
      marks.forEach(function (mk) {
        var sp = sunPos(st.lat, st.lng, decl, mk.hr);
        var px = center2[0] + sp.dir.x * sunPathR, py = Math.max(0.6, sp.dir.y * sunPathR), pz = -center2[1] + sp.dir.z * sunPathR;
        var dot = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffb300 }));
        dot.position.set(px, py, pz); gSunPath.add(dot);
        var lab = pillSprite(THREE, mk.txt, { bg: "rgba(255,255,255,0.96)", border: "rgba(245,158,11,0.9)", color: "#0f172a", hM: 2.6 });
        if (lab) { lab.position.set(px, py + 2.6, pz); gSunPath.add(lab); }
        sunMarkers.push({ key: mk.key, pos: [px, py, pz] });
      });
      st.dirty = true;
    }

    /* ── 현재 태양(구·광원) 갱신 ── */
    function updateSun() {
      var info = computeInfo();
      sunNow = info;
      clearGroup(gSun);
      var off = st.sunMode === "off";
      if (off) {
        sunLight.intensity = 0.35; sunLight.castShadow = false;
        sunLight.position.set(center2[0] + 20, 120, -center2[1] + 30); sunLight.target.position.set(center2[0], 0, -center2[1]);
        hemi.intensity = 1.05; amb.intensity = 0.45;
        onSunInfo(info); st.dirty = true; return;
      }
      var dir = info.dir;
      var el = Math.max(0.06, dir.y);
      if (info.elevationDeg > 0) {
        sunLight.castShadow = true;
        sunLight.intensity = Math.max(0.8, Math.min(2.1, 1.05 + el * 1.1));
        sunLight.position.set(center2[0] + dir.x * 120, el * 120 + 4, -center2[1] + dir.z * 120);
        sunLight.target.position.set(center2[0], 0, -center2[1]);
        hemi.intensity = 0.95; amb.intensity = 0.4;
        try {
          var sunBall = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 16), new THREE.MeshBasicMaterial({ color: 0xffc400 }));
          sunBall.position.set(center2[0] + dir.x * sunPathR, Math.max(0.8, dir.y * sunPathR), -center2[1] + dir.z * sunPathR);
          gSun.add(sunBall);
        } catch (e) {}
      } else {
        sunLight.castShadow = false; sunLight.intensity = 0.3; hemi.intensity = 0.85; amb.intensity = 0.3;
      }
      onSunInfo(info); st.dirty = true;
    }

    /* ── 땅에 해 드는 시간(간이 일조 히트맵) ── */
    function rebuildHeat() {
      clearGroup(gHeat); heatMesh = null; heatCanvas = null;
      if (!st.overlays.heat || !st.spec) { st.dirty = true; return; }
      var sp = st.spec, parcel = sp.parcel && sp.parcel.length >= 3 ? sp.parcel : null; if (!parcel) return;
      var decl = st.sunMode === "off" ? -23.44 : currentDecl();
      var t = sunTimes(st.lat, st.lng, decl);
      var bb = bbox(parcel);
      var spanX = bb.maxX - bb.minX, spanY = bb.maxY - bb.minY;
      var nX = Math.max(10, Math.min(26, Math.round(spanX / 1.2))), nY = Math.max(10, Math.min(26, Math.round(spanY / 1.2)));
      var prisms = [];
      (sp.floors || []).forEach(function (f) { if (f.poly && f.poly.length >= 3) prisms.push({ poly: f.poly, h: Number(f.z1) || 3 }); });
      (sp.surroundings || []).forEach(function (b) { if (b && b.ring && b.ring.length >= 3 && b.height > 0.5) prisms.push({ poly: b.ring, h: b.height }); });
      var stepH = 15 / 60, samples = 0;
      for (var hh = t.sunrise; hh <= t.sunset; hh += stepH) {
        var pos = sunPos(st.lat, st.lng, decl, hh);
        if (pos.elDeg > 2) samples++;
      }
      var cv = document.createElement("canvas"); cv.width = nX; cv.height = nY;
      var c2 = cv.getContext("2d");
      var hours = new Float32Array(nX * nY);
      var minH = 99, maxH = 0;
      for (var iy = 0; iy < nY; iy++) {
        var py = bb.maxY - (iy + 0.5) / nY * spanY; /* canvas 위 = 북쪽 */
        for (var ix = 0; ix < nX; ix++) {
          var px = bb.minX + (ix + 0.5) / nX * spanX;
          var lit = 0;
          if (pointInPoly(px, py, parcel)) {
            for (var hh2 = t.sunrise; hh2 <= t.sunset; hh2 += stepH) {
              var sp2 = sunPos(st.lat, st.lng, decl, hh2);
              if (sp2.elDeg <= 2) continue;
              var hx = sp2.dir.x, hy = -sp2.dir.z; /* local north = -world z */
              var hl = Math.hypot(hx, hy) || 1;
              var tanEl = Math.tan(sp2.elDeg * RAD);
              var blocked = false;
              for (var pi = 0; pi < prisms.length; pi++) {
                if (rayBlockedByPrism(px, py, hx / hl, hy / hl, tanEl, prisms[pi].poly, prisms[pi].h)) { blocked = true; break; }
              }
              if (!blocked) lit += stepH;
            }
          } else lit = -1;
          hours[iy * nX + ix] = lit;
          if (lit >= 0) { if (lit < minH) minH = lit; if (lit > maxH) maxH = lit; }
          if (lit < 0) { c2.fillStyle = "rgba(0,0,0,0)"; c2.clearRect(ix, iy, 1, 1); continue; }
          c2.fillStyle = heatColor(lit, t.sunset - t.sunrise);
          c2.fillRect(ix, iy, 1, 1);
        }
      }
      var tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(spanX, spanY), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.78, depthWrite: false }));
      plane.rotation.x = -Math.PI / 2;
      plane.position.set((bb.minX + bb.maxX) / 2, 0.16, -(bb.minY + bb.maxY) / 2);
      gHeat.add(plane); heatMesh = plane; heatCanvas = cv;
      st.heatInfo = { dayLenH: Math.round((t.sunset - t.sunrise) * 10) / 10, minH: Math.round(minH * 10) / 10, maxH: Math.round(maxH * 10) / 10, nX: nX, nY: nY };
      st.dirty = true;
    }
    function heatColor(h, dayLen) {
      var f = Math.max(0, Math.min(1, h / Math.max(1, dayLen)));
      /* 0h 파랑 → 4h 청록 → 6h 초록 → 8h 노랑 → 10h 주황 → 최대 빨강 */
      var stops = [[0, [49, 54, 149]], [0.35, [69, 117, 180]], [0.55, [116, 196, 118]], [0.72, [254, 224, 139]], [0.86, [253, 174, 97]], [1, [215, 48, 39]]];
      for (var i = 0; i < stops.length - 1; i++) {
        if (f >= stops[i][0] && f <= stops[i + 1][0]) {
          var t = (f - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
          var a = stops[i][1], b = stops[i + 1][1];
          return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * t) + "," + Math.round(a[1] + (b[1] - a[1]) * t) + "," + Math.round(a[2] + (b[2] - a[2]) * t) + ")";
        }
      }
      return "rgb(215,48,39)";
    }

    /* ── 시각별 그림자(건물 윗면을 지면에 투영) ── */
    function rebuildShadows() {
      clearGroup(gShadows);
      if (!st.overlays.shadows || !st.spec || st.sunMode === "off") { st.dirty = true; return; }
      var sp = st.spec, decl = currentDecl();
      var t = sunTimes(st.lat, st.lng, decl);
      var top = null; (sp.floors || []).forEach(function (f) { if (f.poly && f.poly.length >= 3) top = f; });
      if (!top) return;
      var H = Number(top.z1) || 10;
      var hours = [];
      [9, 11, 12, 14, 16].forEach(function (h) { if (h > t.sunrise + 0.2 && h < t.sunset - 0.2) hours.push(h); });
      if (!hours.length) { hours.push(t.noon); }
      hours.forEach(function (hr) {
        var pos = sunPos(st.lat, st.lng, decl, hr);
        if (pos.elDeg < 5) return;
        var dxz = [pos.dir.x, -pos.dir.z]; /* world x,z horizontal of sun dir (toward sun) */
        var tanEl = Math.tan(pos.elDeg * RAD);
        /* 지면 그림자 = 윗면 꼭짓점에서 태양 반대 방향으로 H/tanEl 만큼 이동한 폴리곤 + 건물 발자국 */
        var offX = -dxz[0] / tanEl * H, offZ = -dxz[1] / tanEl * H;
        var pts = top.poly.map(function (p) { return new THREE.Vector3(p[0] + offX, 0.07, -(p[1]) + offZ); });
        var shp = new THREE.Shape();
        pts.forEach(function (v, i) { if (i === 0) shp.moveTo(v.x, v.z); else shp.lineTo(v.x, v.z); });
        shp.closePath();
        var mesh = new THREE.Mesh(new THREE.ShapeGeometry(shp), new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
        mesh.rotation.x = Math.PI / 2; mesh.position.y = 0.07;
        gShadows.add(mesh);
        /* 발자국(건물 밑동)도 합쳐 보이게 */
        var fpShp = new THREE.Shape();
        top.poly.forEach(function (p, i) { if (i === 0) fpShp.moveTo(p[0], -p[1]); else fpShp.lineTo(p[0], -p[1]); });
        fpShp.closePath();
        var fpMesh = new THREE.Mesh(new THREE.ShapeGeometry(fpShp), new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
        fpMesh.rotation.x = Math.PI / 2; fpMesh.position.y = 0.065; gShadows.add(fpMesh);
        var cen = polyCentroid(top.poly.map(function (p) { return [p[0] + offX, p[1] + offZ]; }));
        var lab = pillSprite(THREE, hr + "시", { bg: "rgba(30,41,59,0.9)", color: "#fff", hM: 1.9 });
        if (lab) { lab.position.set(cen[0], 0.6, -(cen[1])); gShadows.add(lab); }
      });
      st.dirty = true;
    }

    /* ── 북쪽으로 띄우는 거리 가이드 ── */
    function rebuildNorthGuide() {
      clearGroup(gNorthGuide);
      if (!st.overlays.north || !st.spec) { st.dirty = true; return; }
      var sp = st.spec;
      var bb = bbox(sp.parcel && sp.parcel.length >= 3 ? sp.parcel : [[-8, -8], [8, 8]]);
      var northY = sp.northY != null ? Number(sp.northY) : bb.maxY;
      var bY = bb.maxY;
      var needs = Number(sp.setbackRequiredM) || 0;
      var gap = Math.max(0, northY - bY);
      var ok = gap + 0.05 >= needs;
      var col = ok ? 0xdc2626 : 0xdc2626;
      try {
        /* 북쪽 경계선 */
        gNorthGuide.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(bb.minX, 0.22, -northY), new THREE.Vector3(bb.maxX, 0.22, -northY)]), new THREE.LineBasicMaterial({ color: col })));
        /* 필요 후퇴선(경계에서 needs 만큼 남쪽) */
        var reqY = northY - needs;
        var segs = [];
        for (var x = bb.minX; x < bb.maxX; x += 1.2) segs.push(new THREE.Vector3(x, 0.26, -reqY), new THREE.Vector3(Math.min(bb.maxX, x + 0.6), 0.26, -reqY));
        gNorthGuide.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segs), new THREE.LineBasicMaterial({ color: 0xdc2626 })));
        /* 건물 북쪽 면 */
        gNorthGuide.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(bb.minX, 0.3, -bY), new THREE.Vector3(bb.maxX, 0.3, -bY)]), new THREE.LineBasicMaterial({ color: 0x2563eb })));
        var lab = pillSprite(THREE, "북쪽 " + (needs ? needs + "m 띄움" : "제한 없음") + (needs ? (ok ? " ✓ (" + Math.round(gap * 10) / 10 + "m)" : " ⚠ (" + Math.round(gap * 10) / 10 + "m)") : ""), { bg: "rgba(255,255,255,0.96)", border: "rgba(220,38,38,0.85)", color: "#b91c1c", hM: 2.4 });
        if (lab) { lab.position.set((bb.minX + bb.maxX) / 2, 1.6, -(northY + 0.8)); gNorthGuide.add(lab); }
      } catch (e) {}
      st.dirty = true;
    }

    /* ── 카메라 ── */
    function applyCamera() {
      var azr = st.az * RAD, elr = st.el * RAD;
      var ty = st.targetY;
      camera.position.set(Math.sin(azr) * Math.cos(elr) * st.dist + center2[0], ty + Math.sin(elr) * st.dist, Math.cos(azr) * Math.cos(elr) * st.dist - center2[1]);
      camera.lookAt(center2[0], ty, -center2[1]);
    }
    function render() {
      try { applyCamera(); renderer.render(scene, camera); } catch (e) {}
    }
    function resize() {
      var w = (stage && stage.clientWidth) || 480, h = (stage && stage.clientHeight) || 320;
      if (w < 10 || h < 10) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      st.dirty = true;
    }

    /* ── 컨트롤(드래그 회전 · 휠/핀치 줌) ── */
    var drag = null, pinch = null;
    if (stage) {
      stage.addEventListener("pointerdown", function (e) {
        if (e.target && e.target.closest && e.target.closest("button, input, select, label")) return;
        try { stage.setPointerCapture(e.pointerId); } catch (er) {}
        drag = { x: e.clientX, y: e.clientY, az: st.az, el: st.el };
      });
      stage.addEventListener("pointermove", function (e) {
        if (!drag) return;
        st.az = drag.az - (e.clientX - drag.x) * 0.45;
        st.el = Math.max(2, Math.min(88, drag.el + (e.clientY - drag.y) * 0.32));
        st.dirty = true;
      });
      var endDrag = function (e) { drag = null; try { if (e && e.pointerId != null) stage.releasePointerCapture(e.pointerId); } catch (er) {} };
      stage.addEventListener("pointerup", endDrag);
      stage.addEventListener("pointercancel", endDrag);
      stage.addEventListener("wheel", function (e) {
        e.preventDefault();
        st.dist = Math.max(14, Math.min(180, st.dist * (e.deltaY > 0 ? 1.09 : 0.92)));
        st.dirty = true;
      }, { passive: false });
      stage.addEventListener("touchstart", function (e) {
        if (e.touches && e.touches.length === 2) {
          var dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
          pinch = { d: Math.hypot(dx, dy), dist: st.dist }; drag = null;
        }
      }, { passive: true });
      stage.addEventListener("touchmove", function (e) {
        if (pinch && e.touches && e.touches.length === 2) {
          e.preventDefault();
          var dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
          var d = Math.hypot(dx, dy);
          if (d > 4) { st.dist = Math.max(14, Math.min(180, pinch.dist * (pinch.d / d))); st.dirty = true; }
        }
      }, { passive: false });
      stage.addEventListener("touchend", function () { pinch = null; }, { passive: true });
    }

    /* ── 메인 루프 ── */
    var lastTs = 0;
    function loop(ts) {
      if (st.destroyed) return;
      var now = (ts || 0) / 1000, dt = Math.min(0.1, now - (lastTs || now)); lastTs = now;
      if (st.playSpeed && st.sunMode !== "off") {
        var day = Math.max(2, (sunTimes(st.lat, st.lng, currentDecl())).sunset - (sunTimes(st.lat, st.lng, currentDecl())).sunrise);
        var dur = st.playSpeed === "slow" ? 42 : (st.playSpeed === "fast" ? 10 : 22);
        var t = sunTimes(st.lat, st.lng, currentDecl());
        var h = st.hour + dt * day / dur;
        if (h > t.sunset) h = t.sunrise + (h - t.sunset);
        st.hour = Math.max(0, Math.min(24, h));
        onHour(st.hour);
        updateSun();
      }
      if (st.dirty && !st.destroyed) { st.dirty = false; render(); }
      st.raf = root.requestAnimationFrame(loop);
    }

    /* ── 공개 API ── */
    var inst = {
      _state: st,
      setSpec: function (spec) {
        st.spec = spec || null;
        if (spec) { st.lat = Number(spec.lat) || st.lat; st.lng = Number(spec.lng) || st.lng; }
        buildAll(); updateSun(); resize();
      },
      setFloorFilter: function (k) { st.floorK = (k == null || k === "") ? null : Number(k); applyFloorFilter(); },
      setAppearance: function (a) { st.appearance = a || "white"; buildAll(); },
      setView: function (preset) {
        if (preset === "eye") { st.az = 0; st.el = 4; st.dist = Math.max(26, Math.min(70, buildingH * 3.2)); st.targetY = 1.3; }
        else if (preset === "aerial") { st.az = 36; st.el = 52; st.dist = Math.max(70, buildingH * 5.4); st.targetY = Math.max(2, buildingH * 0.3); }
        else if (preset === "back") { st.az = 180; st.el = 22; st.dist = 88; st.targetY = Math.max(2, buildingH * 0.42); }
        else if (preset === "top") { st.az = 0; st.el = 86; st.dist = 100; st.targetY = 0; }
        else { st.az = 28; st.el = 24; st.dist = 88; st.targetY = Math.max(2, buildingH * 0.42); }
        st.dirty = true;
      },
      setSunMode: function (mode) {
        st.sunMode = mode === "off" || mode === "equinox" || mode === "summer" || mode === "custom" ? mode : "winter";
        st.decl = currentDecl();
        rebuildSunPath(); rebuildHeat(); rebuildShadows(); updateSun();
      },
      setCustomDate: function (dateStr) {
        st.customDate = dateStr ? new Date(dateStr + "T12:00:00") : null;
        if (isNaN(st.customDate && st.customDate.getTime())) st.customDate = null;
        st.sunMode = "custom"; st.decl = currentDecl();
        rebuildSunPath(); rebuildHeat(); rebuildShadows(); updateSun();
      },
      setHour: function (h) { st.hour = Math.max(0, Math.min(24, Number(h) || 0)); updateSun(); },
      setPlay: function (speed) {
        st.playSpeed = (speed === "slow" || speed === "fast" || speed === "normal") ? speed : null;
        onPlayState(!!st.playSpeed);
        st.dirty = true;
      },
      setOverlay: function (name, on) {
        st.overlays[name] = !!on;
        if (name === "heat") rebuildHeat();
        if (name === "shadows") rebuildShadows();
        if (name === "north") rebuildNorthGuide();
        if (name === "path") gSunPath.visible = !!on;
        st.dirty = true;
      },
      getSunInfo: function () { return sunNow || computeInfo(); },
      getHeatInfo: function () { return st.heatInfo || null; },
      resize: resize,
      render: function () { st.dirty = true; },
      capture: function () {
        resize();
        var prevBg = scene.background;
        try { scene.background = new THREE.Color(0xf5f8fc); } catch (e) {}
        render();
        var url = null;
        try { url = canvas.toDataURL("image/png"); } catch (e) {}
        scene.background = prevBg; st.dirty = true;
        return url;
      },
      destroy: function () {
        st.destroyed = true;
        try { root.cancelAnimationFrame(st.raf); } catch (e) {}
        try { if (st.ro) st.ro.disconnect(); } catch (e) {}
        try { renderer.dispose(); } catch (e) {}
      }
    };
    if (root.ResizeObserver && stage) { st.ro = new root.ResizeObserver(function () { resize(); }); st.ro.observe(stage); }
    resize();
    st.raf = root.requestAnimationFrame(loop);
    return inst;
  }

  root.SunStudy3D = {
    VERSION: VERSION,
    create: create,
    sunTimes: sunTimes, sunPos: sunPos, declForDate: declForDate, declForDayOfYear: declForDayOfYear,
    hourKor: hourKor, SEASON: SEASON
  };
})(typeof window !== "undefined" ? window : this);
