/* ════════════════════════════════════════════════════════════════════════════
   [2027.01.02.11] .98 3번 — 1인칭 실내 둘러보기 (modules/interior_walk.js)
   · FloorplanSVG.layout() 이 만든 2D 평면도 벽 좌표(walls)를 그대로 Three.js 로 올린다:
     벽 높이 2.7m · 바닥/천장 · 문(0~2.1m 빈 틈) · 창문(0.9~2.1m 유리) · 간단 가구 박스.
   · 카메라 눈높이 1.6m — 마우스 드래그 · 터치 드래그 · 방향키(←→ 회전 · ↑↓ 시선) ·
     화면 버튼(◀ ▶ ▲ ▼ · 앞으로/뒤로)으로 둘러본다. `밖으로 나가기` 버튼으로 3D 로 복귀.
   ════════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var VERSION = "2027.01.02.11";
  var WALL_H = 2.7, DOOR_H = 2.1, SILL = 0.9, WIN_TOP = 2.1, EYE_H = 1.6, WALL_T = 0.12;

  function create(host, layout, THREE, opts) {
    opts = opts || {};
    host.innerHTML = "";
    host.hidden = false;
    var wrap = document.createElement("div");
    wrap.className = "ss-iw-wrap";
    wrap.innerHTML =
      '<canvas class="ss-iw-canvas" aria-label="실내 둘러보기 화면"></canvas>' +
      '<div class="ss-iw-bar"><span class="ss-iw-title">🚶 실내 둘러보기 — 끌어서 둘러보기 · 방향키/버튼 이동</span>' +
      '<button type="button" class="ss-iw-exit" data-iw-exit="1">밖으로 나가기</button></div>' +
      '<div class="ss-iw-pad" role="group" aria-label="실내 둘러보기 조작">' +
      '<button type="button" data-iw-key="left" aria-label="왼쪽 보기">◀</button>' +
      '<button type="button" data-iw-key="up" aria-label="위 보기">▲</button>' +
      '<button type="button" data-iw-key="down" aria-label="아래 보기">▼</button>' +
      '<button type="button" data-iw-key="right" aria-label="오른쪽 보기">▶</button>' +
      '<button type="button" data-iw-key="fwd" aria-label="앞으로">앞</button>' +
      '<button type="button" data-iw-key="back" aria-label="뒤로">뒤</button>' +
      '</div>' +
      '<div class="ss-iw-tag" data-iw-tag="1"></div>';
    host.appendChild(wrap);
    var canvas = wrap.querySelector(".ss-iw-canvas");
    var tagEl = wrap.querySelector("[data-iw-tag]");

    var W = Number(layout.W) || 10, D = Number(layout.D) || 10;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
    } catch (e) {
      wrap.innerHTML = '<div class="deck-note">실내 3D 뷰어를 시작하지 못했어요.</div>';
      return { destroy: function () {}, resize: function () {} };
    }
    renderer.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
    if (THREE.ColorManagement && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdfe7f0);
    var camera = new THREE.PerspectiveCamera(78, 1, 0.05, 200);

    /* 조명 — 실내가 밝고 고르게 보이도록 (천장·벽 밝은 톤 유지) */
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd7dee6, 1.5));
    var amb = new THREE.AmbientLight(0xffffff, 1.5); scene.add(amb);
    var pt = new THREE.PointLight(0xfff6e5, 2.2, Math.max(W, D) * 4.0, 1.2); pt.position.set(W / 2, WALL_H - 0.25, D / 2); scene.add(pt);
    var pt2 = new THREE.PointLight(0xffffff, 1.4, Math.max(W, D) * 4.0, 1.2); pt2.position.set(W * 0.2, WALL_H - 0.25, D * 0.2); scene.add(pt2);
    var pt3 = new THREE.PointLight(0xffffff, 1.4, Math.max(W, D) * 4.0, 1.2); pt3.position.set(W * 0.8, WALL_H - 0.25, D * 0.8); scene.add(pt3);

    /* 바닥·천장 */
    var floorMat = new THREE.MeshLambertMaterial({ color: 0xd9bb8d });
    var floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
    floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.set(W / 2, 0, D / 2); scene.add(floorMesh);
    var ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ color: 0xfbfaf6 }));
    ceilMesh.rotation.x = Math.PI / 2; ceilMesh.position.set(W / 2, WALL_H, D / 2); scene.add(ceilMesh);
    /* 천장 조명(원형) — 방 찾기 표시 */
    try {
      var lamp = new THREE.Mesh(new THREE.CircleGeometry(0.3, 22), new THREE.MeshBasicMaterial({ color: 0xfff1bd }));
      lamp.rotation.x = Math.PI / 2; lamp.position.set(W / 2, WALL_H - 0.03, D / 2); scene.add(lamp);
    } catch (eL) {}

    var wallMat = new THREE.MeshLambertMaterial({ color: 0xf3f0ea });
    var wallMatSide = new THREE.MeshLambertMaterial({ color: 0xe8e2d6 });
    var glassMat = new THREE.MeshLambertMaterial({ color: 0x9ec5f0, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
    var frameMat = new THREE.MeshLambertMaterial({ color: 0x6b7280 });

    function addBoxSeg(x1, z1, x2, z2, y0, y1, mat, thick) {
      var len = Math.hypot(x2 - x1, z2 - z1);
      if (!(len > 0.01) || !(y1 > y0)) return null;
      var g = new THREE.BoxGeometry(len, y1 - y0, thick || WALL_T);
      var m = new THREE.Mesh(g, mat);
      m.position.set((x1 + x2) / 2, (y0 + y1) / 2, (z1 + z2) / 2);
      m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      scene.add(m); return m;
    }
    (layout.walls || []).forEach(function (wl) {
      var x1 = wl.x1, z1 = wl.y1, x2 = wl.x2, z2 = wl.y2;
      if (wl.kind === "door") {
        addBoxSeg(x1, z1, x2, z2, DOOR_H, WALL_H, wallMat);            /* 문 위 상인방만 */
        addBoxSeg(x1, z1, x2, z2, 0.02, DOOR_H, frameMat, 0.04);        /* 문틀 얇은 표시 */
        return;
      }
      if (wl.kind === "window") {
        addBoxSeg(x1, z1, x2, z2, 0, SILL, wallMat);                   /* 창 아래 벽 */
        addBoxSeg(x1, z1, x2, z2, WIN_TOP, WALL_H, wallMat);           /* 창 위 벽 */
        addBoxSeg(x1, z1, x2, z2, SILL, WIN_TOP, glassMat, 0.04);      /* 유리 */
        return;
      }
      addBoxSeg(x1, z1, x2, z2, 0, WALL_H, wallMat);
    });

    /* 가구 박스 — 윤곽 좌표 그대로 간단 입체 */
    var FURN_H = { bed: 0.45, cab: 1.8, sofa: 0.8, table: 0.72, counter: 0.9, toilet: 0.42, sink: 0.85 };
    var FURN_C = { bed: 0x8ea3c4, cab: 0xb08968, sofa: 0x6b7a90, table: 0xc49a6c, counter: 0xe5e7eb, toilet: 0xffffff, sink: 0xdbeafe };
    (layout.furniture || []).forEach(function (fu) {
      var h = FURN_H[fu.kind];
      if (h == null || fu.kind === "step" || fu.kind === "stall") return;
      var g = new THREE.BoxGeometry(Math.max(0.05, fu.w), h, Math.max(0.05, fu.h));
      var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: FURN_C[fu.kind] || 0xcfc6b8 }));
      m.position.set(fu.x + fu.w / 2, h / 2, fu.y + fu.h / 2); scene.add(m);
    });

    /* 시작 위치 — 가장 넓은 방(거실)의 안쪽 모서리에서 방 가운데를 향해 비스듬히 (벽에 너무 붙지 않게 0.9m 안으로) */
    var rooms = (layout.rooms || []).filter(function (r) { return r.kind !== "core" && r.w > 0.8 && r.h > 0.8; });
    var living = rooms.filter(function (r) { return r.kind === "living"; })[0];
    var startRoom = living || rooms.slice().sort(function (a, b) { return b.w * b.h - a.w * a.h; })[0] || { x: 0, y: 0, w: W, h: D };
    var unitRect = (layout.units && layout.units.length && layout.units[0].rect) ? layout.units[0].rect : { x: 0, y: 0, w: W, h: D };
    var tx0 = unitRect.x + unitRect.w / 2, tz0 = unitRect.y + unitRect.h / 2;
    /* 방 안쪽 모서리(세대 중심에서 먼 쪽)에서 출발해 방 가운데쯤을 바라보게 */
    var sx0 = startRoom.x + (tx0 > startRoom.x + startRoom.w / 2 ? 0.35 : startRoom.w - 0.35);
    var sz0 = startRoom.y + (tz0 > startRoom.y + startRoom.h / 2 ? 0.35 : startRoom.h - 0.35);
    var lx = startRoom.x + startRoom.w / 2, lz = startRoom.y + startRoom.h / 2;
    if (!living) { sx0 = lx; sz0 = lz; }
    /* 모서리 → 방 가운데 방향으로 0.9m 들어와 시야를 확보 */
    var ddx = lx - sx0, ddz = lz - sz0, ddl = Math.hypot(ddx, ddz);
    if (ddl > 1.2) { var kIn = Math.min(0.9, ddl * 0.35) / ddl; sx0 += ddx * kIn; sz0 += ddz * kIn; }
    var yaw0 = (Math.abs(lx - sx0) + Math.abs(lz - sz0) > 0.3) ? Math.atan2(lx - sx0, -(lz - sz0)) : Math.PI;
    var st = {
      x: sx0, z: sz0,
      yaw: yaw0, pitch: -0.03, /* yaw 0 = 북(-Z) */
      minX: startRoom.x + 0.25, maxX: startRoom.x + startRoom.w - 0.25,
      minZ: startRoom.y + 0.25, maxZ: startRoom.y + startRoom.h - 0.25,
    };
    if (startRoom.w < 1.0) { st.minX = 0.2; st.maxX = W - 0.2; }
    if (startRoom.h < 1.0) { st.minZ = 0.2; st.maxZ = D - 0.2; }
    var keys = {};

    function applyCam() {
      camera.position.set(st.x, EYE_H, st.z);
      var cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
      var dx = Math.sin(st.yaw) * cp, dy = sp, dz = -Math.cos(st.yaw) * cp;
      camera.lookAt(st.x + dx, EYE_H + dy, st.z + dz);
    }
    function render() { try { applyCam(); renderer.render(scene, camera); } catch (e) {} }
    function resize() {
      var w = wrap.clientWidth || 480, h = wrap.clientHeight || 340;
      if (w < 10 || h < 10) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      render();
    }
    function step(dt) {
      var turn = 1.8 * dt, mv = 2.4 * dt, moved = false;
      if (keys.left) { st.yaw -= turn; moved = true; }
      if (keys.right) { st.yaw += turn; moved = true; }
      if (keys.up) { st.pitch = Math.min(1.15, st.pitch + turn * 0.7); moved = true; }
      if (keys.down) { st.pitch = Math.max(-1.15, st.pitch - turn * 0.7); moved = true; }
      var fx = Math.sin(st.yaw), fz = -Math.cos(st.yaw);
      var rx = Math.cos(st.yaw), rz = Math.sin(st.yaw);
      var mx = 0, mz = 0;
      if (keys.fwd) { mx += fx; mz += fz; }
      if (keys.back) { mx -= fx; mz -= fz; }
      if (keys.sleft) { mx -= rx; mz -= rz; }
      if (keys.sright) { mx += rx; mz += rz; }
      if (mx || mz) {
        var ml = Math.hypot(mx, mz) || 1;
        st.x = Math.max(st.minX, Math.min(st.maxX, st.x + mx / ml * mv));
        st.z = Math.max(st.minZ, Math.min(st.maxZ, st.z + mz / ml * mv));
        moved = true;
      }
      if (moved) render();
    }

    /* 포인터 드래그(마우스·터치 공통) — 시선 회전 */
    var drag = null;
    canvas.addEventListener("pointerdown", function (e) {
      var el = e.target && e.target.closest ? e.target.closest("button") : null;
      if (el) return;
      drag = { x: e.clientX, y: e.clientY, yaw: st.yaw, pitch: st.pitch };
      try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drag) return;
      st.yaw = drag.yaw + (e.clientX - drag.x) * 0.006;
      st.pitch = Math.max(-1.15, Math.min(1.15, drag.pitch - (e.clientY - drag.y) * 0.005));
      render();
    });
    var endDrag = function (e) { drag = null; try { if (e && e.pointerId != null) canvas.releasePointerCapture(e.pointerId); } catch (er) {} };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    /* 화면 버튼(누르는 동안 계속) */
    wrap.querySelectorAll("[data-iw-key]").forEach(function (b) {
      var k = b.dataset.iwKey;
      var down = function (e) { e.preventDefault(); keys[k] = true; };
      var up = function () { keys[k] = false; };
      b.addEventListener("pointerdown", down);
      b.addEventListener("pointerup", up); b.addEventListener("pointerleave", up); b.addEventListener("pointercancel", up);
    });
    function onKey(e, isDown) {
      var map = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", KeyW: "fwd", KeyS: "back", KeyA: "sleft", KeyD: "sright" };
      var k = map[e.code];
      if (!k) return;
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName || "")) return;
      keys[k] = !!isDown;
      if (isDown) e.preventDefault();
    }
    var kd = function (e) { onKey(e, true); }, ku = function (e) { onKey(e, false); };
    root.addEventListener("keydown", kd); root.addEventListener("keyup", ku);

    var raf = 0, last = 0, destroyed = false;
    function loop(ts) {
      if (destroyed) return;
      var dt = Math.min(0.05, ((ts || 0) - last) / 1000 || 0.016); last = ts || 0;
      step(dt);
      raf = root.requestAnimationFrame(loop);
    }

    function destroy() {
      destroyed = true;
      try { root.cancelAnimationFrame(raf); } catch (e) {}
      root.removeEventListener("keydown", kd); root.removeEventListener("keyup", ku);
      try { if (ro) ro.disconnect(); } catch (e) {}
      try { renderer.dispose(); } catch (e) {}
      try { host.innerHTML = ""; host.hidden = true; } catch (e) {}
    }
    wrap.querySelector("[data-iw-exit]").addEventListener("click", function () {
      var cb = opts.onExit; destroy(); if (typeof cb === "function") try { cb(); } catch (e) {}
    });
    if (tagEl) tagEl.textContent = (layout.floor && layout.floor.label ? layout.floor.label + " · " : "") + (layout.use || "") + " 실내";
    var ro = null;
    if (root.ResizeObserver) { ro = new root.ResizeObserver(function () { resize(); }); ro.observe(wrap); }
    resize();
    raf = root.requestAnimationFrame(loop);
    return { destroy: destroy, resize: resize, _state: st, _render: render, _scene: scene, _camera: camera };
  }

  root.InteriorWalk = { VERSION: VERSION, EYE_H: EYE_H, WALL_H: WALL_H, create: create };
})(typeof window !== "undefined" ? window : this);
