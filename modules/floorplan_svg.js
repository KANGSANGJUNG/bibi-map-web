/* ════════════════════════════════════════════════════════════════════════════
   [2027.01.02.11] .98 3번 — 층별 개략 평면도 파라메트릭 SVG 자동 생성 (modules/floorplan_svg.js)
   · 외부 CAD·평면도 데이터 없이 이미 가진 값(필지 폴리곤 · 건물 외곽 가로×세로(발자국) ·
     층별 용도/세대 수 · 세대별 전용면적)만으로 2D SVG 개략 평면도를 만든다.
   · 화면(층별 평면 탭)과 1인칭 실내 둘러보기(interior_walk.js)가 **같은 좌표계**를 공유한다:
       평면 좌표계(plan) = 건물 NW 모서리가 (0,0) · x = 동쪽, y = 남쪽 (단위 m)
       walls[].kind = "wall" | "window" | "door" (문·창은 벽 대신 구간으로 표시 — 실내 3D 에서
       벽을 2.7m 박스로 세울 때 문은 0~2.1m 빈 틈, 창은 0.9~2.1m 유리로 그대로 재사용)
   · 템플릿: ~30㎡ 원룸 / ~50㎡ 투룸 / ~90㎡ 쓰리룸(안방 · 방 · 욕실 · 거실·주방 + 가구 윤곽 + 창문)
     상가 층 = 근린생활시설 · 필로티 층 = 필로티 주차칸 · 공장/창고 = 통짜 공간
   ════════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var VERSION = "2027.01.02.11";
  var WALL_H_M = 2.7;                       /* 실내 벽 높이 */
  var DOOR_H_M = 2.1;                       /* 문 높이 */
  var WIN_SILL_M = 0.9, WIN_TOP_M = 2.1;    /* 창 하단·상단 */

  /* 세대 면적대별 템플릿 — fractional rects (x,y,w,h ∈ 0..1 unit box) */
  function templateFor(exclM2) {
    var a = Number(exclM2) || 0;
    if (a <= 0) return "studio";
    if (a <= 40) return "studio";     /* ~30㎡ 원룸 */
    if (a <= 70) return "tworoom";    /* ~50㎡ 투룸 */
    return "threeroom";               /* ~90㎡ 쓰리룸 */
  }
  var TEMPLATE_LABEL = { studio: "~30㎡ 원룸", tworoom: "~50㎡ 투룸", threeroom: "~90㎡ 쓰리룸" };
  var TEMPLATE_ROOMS = {
    studio: [
      { kind: "bed", label: "안방", x: 0.00, y: 0.00, w: 0.64, h: 0.58 },
      { kind: "bath", label: "욕실", x: 0.64, y: 0.00, w: 0.36, h: 0.34 },
      { kind: "entry", label: "현관", x: 0.64, y: 0.34, w: 0.36, h: 0.24 },
      { kind: "living", label: "거실·주방", x: 0.00, y: 0.58, w: 1.00, h: 0.42 }
    ],
    tworoom: [
      { kind: "bed", label: "안방", x: 0.00, y: 0.00, w: 0.52, h: 0.52 },
      { kind: "bed2", label: "방", x: 0.00, y: 0.52, w: 0.44, h: 0.48 },
      { kind: "bath", label: "욕실", x: 0.52, y: 0.00, w: 0.26, h: 0.30 },
      { kind: "entry", label: "현관", x: 0.78, y: 0.00, w: 0.22, h: 0.30 },
      { kind: "living", label: "거실·주방", x: 0.52, y: 0.30, w: 0.48, h: 0.70 }
    ],
    threeroom: [
      { kind: "bed", label: "안방", x: 0.00, y: 0.00, w: 0.46, h: 0.50 },
      { kind: "bed2", label: "방", x: 0.00, y: 0.50, w: 0.46, h: 0.50 },
      { kind: "bed2", label: "방", x: 0.46, y: 0.00, w: 0.30, h: 0.40 },
      { kind: "bath", label: "욕실", x: 0.76, y: 0.00, w: 0.24, h: 0.30 },
      { kind: "entry", label: "현관", x: 0.76, y: 0.30, w: 0.24, h: 0.18 },
      { kind: "living", label: "거실·주방", x: 0.46, y: 0.40, w: 0.54, h: 0.60 }
    ]
  };

  function r1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function rect(x, y, w, h) { return { x: x, y: y, w: w, h: h }; }

  /* ── 평면 좌표 빌더 ─────────────────────────────────────────────── */
  function PlanBuilder(W, D) {
    this.W = W; this.D = D;
    this.walls = []; this.rooms = []; this.furniture = []; this.labels = [];
    this.windows = []; this.units = []; this.core = null;
  }
  PlanBuilder.prototype.wall = function (x1, y1, x2, y2, kind) {
    var ax = r2(x1), ay = r2(y1), bx = r2(x2), by = r2(y2);
    if (Math.abs(ax - bx) < 0.02 && Math.abs(ay - by) < 0.02) return;
    this.walls.push({ x1: ax, y1: ay, x2: bx, y2: by, kind: kind || "wall" });
  };
  PlanBuilder.prototype.room = function (x, y, w, h, label, kind) {
    if (!(w > 0.05) || !(h > 0.05)) return null;
    var rm = { x: r2(x), y: r2(y), w: r2(w), h: r2(h), label: label || "", kind: kind || "room" };
    this.rooms.push(rm); return rm;
  };
  PlanBuilder.prototype.furn = function (x, y, w, h, kind) {
    if (!(w > 0.05) || !(h > 0.05)) return;
    this.furniture.push({ x: r2(x), y: r2(y), w: r2(w), h: r2(h), kind: kind || "box" });
  };
  PlanBuilder.prototype.label = function (x, y, text, cls) {
    this.labels.push({ x: r2(x), y: r2(y), text: String(text || ""), cls: cls || "fp-txt" });
  };

  /* ── 벽 정리: 개구부(door·window)와 겹치는 벽 구간을 잘라내고 중복 제거 ─────
     kind 우선순위: door > window > wall */
  var KIND_PRI = { door: 3, window: 2, wall: 1 };
  function normKey(seg) {
    var a = [seg.x1, seg.y1], b = [seg.x2, seg.y2];
    if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) { var t = a; a = b; b = t; }
    return seg.kind + "|" + r2(a[0]) + "," + r2(a[1]) + "|" + r2(b[0]) + "," + r2(b[1]);
  }
  function normalizeWalls(raw) {
    /* 1) 같은 직선(수평/수직) 변끼리 겹치면 높은 우선순위(개구부)를 남기고 낮은 쪽을 잘라낸다 */
    var sorted = raw.slice().sort(function (a, b) { return KIND_PRI[b.kind] - KIND_PRI[a.kind]; });
    var kept = [];
    function subtract(solid, cut) {
      /* collinear overlap only (수평/수직 축 정렬) */
      var sh = Math.abs(solid.y1 - solid.y2) < 0.01, ch = Math.abs(cut.y1 - cut.y2) < 0.01;
      var sv = Math.abs(solid.x1 - solid.x2) < 0.01, cv = Math.abs(cut.x1 - cut.x2) < 0.01;
      if (sh && ch && Math.abs(solid.y1 - cut.y1) < 0.02) {
        var a1 = Math.min(solid.x1, solid.x2), a2 = Math.max(solid.x1, solid.x2);
        var b1 = Math.min(cut.x1, cut.x2), b2 = Math.max(cut.x1, cut.x2);
        if (b2 <= a1 + 0.02 || b1 >= a2 - 0.02) return [solid];
        var out = [];
        if (b1 > a1 + 0.02) out.push({ x1: a1, y1: solid.y1, x2: b1, y2: solid.y1, kind: solid.kind });
        if (b2 < a2 - 0.02) out.push({ x1: b2, y1: solid.y1, x2: a2, y2: solid.y1, kind: solid.kind });
        return out;
      }
      if (sv && cv && Math.abs(solid.x1 - cut.x1) < 0.02) {
        var c1 = Math.min(solid.y1, solid.y2), c2 = Math.max(solid.y1, solid.y2);
        var d1 = Math.min(cut.y1, cut.y2), d2 = Math.max(cut.y1, cut.y2);
        if (d2 <= c1 + 0.02 || d1 >= c2 - 0.02) return [solid];
        var out2 = [];
        if (d1 > c1 + 0.02) out2.push({ x1: solid.x1, y1: c1, x2: solid.x1, y2: d1, kind: solid.kind });
        if (d2 < c2 - 0.02) out2.push({ x1: solid.x1, y1: d2, x2: solid.x1, y2: c2, kind: solid.kind });
        return out2;
      }
      return [solid];
    }
    for (var i = 0; i < sorted.length; i++) {
      var seg = sorted[i];
      var pieces = [seg];
      for (var k = 0; k < kept.length && pieces.length; k++) {
        var hi = kept[k];
        if (KIND_PRI[hi.kind] <= KIND_PRI[seg.kind]) continue; /* kept 는 우선순위 높거나 같은 것만 상대 */
        var next = [];
        for (var p = 0; p < pieces.length; p++) next = next.concat(subtract(pieces[p], hi));
        pieces = next;
      }
      for (var q = 0; q < pieces.length; q++) kept.push(pieces[q]);
    }
    /* 2) 완전 중복 제거 */
    var seen = {}, out = [];
    for (var j = 0; j < kept.length; j++) {
      var key = normKey(kept[j]);
      if (seen[key]) continue;
      seen[key] = 1; out.push(kept[j]);
    }
    return out;
  }

  function insideRect(px, py, rc, eps) {
    eps = eps || 0.05;
    return px >= rc.x - eps && px <= rc.x + rc.w + eps && py >= rc.y - eps && py <= rc.y + rc.h + eps;
  }

  /* 방 하나에 가구 윤곽 */
  function furnishRoom(b, room, kind) {
    var x = room.x, y = room.y, w = room.w, h = room.h;
    if (kind === "bed" || kind === "bed2") {
      var bw = Math.min(w * 0.52, 1.9), bh = Math.min(h * 0.42, 2.1);
      b.furn(x + (w - bw) / 2, y + Math.min(0.5, (h - bh) * 0.35), bw, bh, "bed"); /* 침대 */
      var cw = Math.min(w * 0.55, 1.6), ch = Math.min(h * 0.14, 0.55);
      b.furn(x + Math.max(0.25, w * 0.18), y + h - ch - 0.25, cw, ch, "cab"); /* 옷장 */
    } else if (kind === "living") {
      var sw = Math.min(w * 0.42, 2.2), sh = Math.min(h * 0.26, 0.9);
      b.furn(x + 0.35, y + h * 0.45, sw, sh, "sofa"); /* 소파 */
      var tw = Math.min(w * 0.34, 1.3), th = Math.min(h * 0.22, 0.75);
      b.furn(x + w - tw - 0.45, y + 0.45, tw, th, "table"); /* 테이블 */
      var kw = Math.min(w * 0.62, 2.8), kh = Math.min(h * 0.15, 0.65);
      b.furn(x + w - kw - 0.2, y + h - kh - 0.1, kw, kh, "counter"); /* 주방 카운터 */
    } else if (kind === "bath") {
      var t = Math.min(w * 0.30, 0.5), t2 = Math.min(h * 0.26, 0.55);
      b.furn(x + 0.12, y + 0.18, t, t2, "toilet"); /* 변기 */
      b.furn(x + w - Math.min(w * 0.45, 0.8) - 0.12, y + 0.25, Math.min(w * 0.45, 0.8), Math.min(t2, 0.45), "sink"); /* 세면대 */
    }
  }

  /* 세대 하나 그리기 — unit rect 안에 템플릿 방 배치 + 가구 + 창문 + 현관문.
     opt: { exterior(x1,y1,x2,y2) -> boolean : 건물 외벽인지, doorSide:"W"|"N"|"E"|"S" } */
  function drawUnit(b, rectIn, unit, opt) {
    opt = opt || {};
    var x = rectIn.x, y = rectIn.y, w = rectIn.w, h = rectIn.h;
    var tplKey = templateFor(unit.exclM2);
    var rooms = TEMPLATE_ROOMS[tplKey] || TEMPLATE_ROOMS.studio;
    var isExterior = opt.exterior || function () { return false; };
    var roomRects = [];
    for (var i = 0; i < rooms.length; i++) {
      var rm = rooms[i];
      var rr = rect(r2(x + rm.x * w), r2(y + rm.y * h), r2(rm.w * w), r2(rm.h * h));
      roomRects.push({ kind: rm.kind, label: rm.label, r: rr });
      b.room(rr.x, rr.y, rr.w, rr.h, rm.label, rm.kind);
      furnishRoom(b, rr, rm.kind);
    }
    /* 현관 문 구간 — 세대 경계(코어 쪽) 변 가운데 1.0m */
    var doorSide = opt.doorSide || "W";
    var doorSpan = null;
    if (doorSide === "W") { var my = y + h * 0.5; doorSpan = { x1: x, y1: my - 0.5, x2: x, y2: my + 0.5 }; }
    else if (doorSide === "E") { var myE = y + h * 0.5; doorSpan = { x1: x + w, y1: myE - 0.5, x2: x + w, y2: myE + 0.5 }; }
    else if (doorSide === "N") { var mxN = x + w * 0.5; doorSpan = { x1: mxN - 0.5, y1: y, x2: mxN + 0.5, y2: y }; }
    else { var mxS = x + w * 0.5; doorSpan = { x1: mxS - 0.5, y1: y + h, x2: mxS + 0.5, y2: y + h }; }
    /* 방마다 4변 — 외벽이면 창(window), 현관 문 구간이면 door, 나머지 칸막이 벽(wall) */
    for (var k = 0; k < roomRects.length; k++) {
      var rc = roomRects[k].r;
      var edges = [
        { x1: rc.x, y1: rc.y, x2: rc.x + rc.w, y2: rc.y },
        { x1: rc.x, y1: rc.y + rc.h, x2: rc.x + rc.w, y2: rc.y + rc.h },
        { x1: rc.x, y1: rc.y, x2: rc.x, y2: rc.y + rc.h },
        { x1: rc.x + rc.w, y1: rc.y, x2: rc.x + rc.w, y2: rc.y + rc.h }
      ];
      for (var e = 0; e < edges.length; e++) {
        var ed = edges[e];
        if (isExterior(ed.x1, ed.y1, ed.x2, ed.y2)) { b.wall(ed.x1, ed.y1, ed.x2, ed.y2, "window"); continue; }
        /* 현관 문 구간과 같은 직선이면 문은 doorSpan 한 번만 등록하고 벽은 문 바깥쪽만 남긴다 */
        if (doorSpan) {
          var hor = Math.abs(ed.y1 - ed.y2) < 0.01, dHor = Math.abs(doorSpan.y1 - doorSpan.y2) < 0.01;
          var sameLine = false;
          if (hor && dHor && Math.abs(ed.y1 - doorSpan.y1) < 0.02) {
            var a1 = Math.min(ed.x1, ed.x2), a2 = Math.max(ed.x1, ed.x2);
            if (doorSpan.x1 >= a1 - 0.02 && doorSpan.x2 <= a2 + 0.02) {
              sameLine = true;
              if (a1 < doorSpan.x1 - 0.02) b.wall(a1, ed.y1, doorSpan.x1, ed.y1, "wall");
              if (a2 > doorSpan.x2 + 0.02) b.wall(doorSpan.x2, ed.y1, a2, ed.y1, "wall");
            }
          } else if (!hor && !dHor && Math.abs(ed.x1 - doorSpan.x1) < 0.02) {
            var c1 = Math.min(ed.y1, ed.y2), c2 = Math.max(ed.y1, ed.y2);
            if (doorSpan.y1 >= c1 - 0.02 && doorSpan.y2 <= c2 + 0.02) {
              sameLine = true;
              if (c1 < doorSpan.y1 - 0.02) b.wall(ed.x1, c1, ed.x1, doorSpan.y1, "wall");
              if (c2 > doorSpan.y2 + 0.02) b.wall(ed.x1, doorSpan.y2, ed.x1, c2, "wall");
            }
          }
          if (sameLine) continue;
        }
        b.wall(ed.x1, ed.y1, ed.x2, ed.y2, "wall");
      }
    }
    if (doorSpan) b.wall(doorSpan.x1, doorSpan.y1, doorSpan.x2, doorSpan.y2, "door");
    b.units.push({ ho: unit.ho, label: unit.label, areaM2: unit.areaM2, exclM2: unit.exclM2, tpl: tplKey, rect: rectIn });
  }

  /* 코어(계단·엘리베이터) — 공용 고정 블록 */
  function drawCore(b, x, y, w, h, opt) {
    opt = opt || {};
    var c = b.room(x, y, w, h, "", "core");
    b.core = rect(r2(x), r2(y), r2(w), r2(h));
    var stairH = opt.elevator ? h * 0.58 : h;
    b.room(x + 0.12, y + 0.12, w - 0.24, stairH - 0.3, "계단", "stair");
    var n = Math.max(4, Math.round((stairH - 0.5) / 0.55));
    for (var i = 1; i < n; i++) {
      var yy = y + 0.32 + (stairH - 0.55) * i / n;
      b.furn(x + 0.28, yy, w - 0.56, 0.04, "step");
    }
    if (opt.elevator) b.room(x + 0.2, y + stairH + 0.12, w - 0.4, h - stairH - 0.32, "엘리베이터", "elev");
    b.wall(x, y, x + w, y, "wall"); b.wall(x, y + h, x + w, y + h, "wall");
    b.wall(x, y, x, y + h, "wall"); b.wall(x + w, y, x + w, y + h, "wall");
    return c;
  }

  /* 필로티(주차) 층 — 건물 안 주차칸 + 기둥 + 코어 */
  function drawPilotis(b, floor, spec) {
    var W = b.W, D = b.D;
    b.room(0, 0, W, D, "", "pilotis");
    var coreW = Math.min(2.6, W * 0.28);
    drawCore(b, 0, 0, coreW, Math.min(D, 5.2), { elevator: (spec.maxFloors || 1) >= 3 });
    var stallRects = [];
    var mm = spec.toPlan || null;
    if (mm && Array.isArray(spec.parkStalls) && spec.parkStalls.length) {
      for (var i = 0; i < spec.parkStalls.length; i++) {
        var st = spec.parkStalls[i];
        var c = mm(st.cx, st.cy, st.ang, st.w || 2.5, st.d || 5.0);
        if (c && c.w > 0.5 && c.h > 0.5) stallRects.push(c);
      }
    }
    if (!stallRects.length) {
      var sw = 2.5, sd = 5.0, gx = coreW + 0.6, gy = 0.5;
      while (gy + sd <= D + 0.01) {
        while (gx + sw <= W - 0.3) { stallRects.push(rect(gx, gy, sw, sd)); gx += sw + 0.15; }
        gx = coreW + 0.6; gy += sd + 0.9;
      }
    }
    for (var k = 0; k < stallRects.length; k++) {
      var sr = stallRects[k];
      b.furn(sr.x, sr.y, sr.w, sr.h, "stall");
      b.label(sr.x + sr.w / 2, sr.y + sr.h / 2, "P", "fp-park");
    }
    var pc = (spec.columns || []).length || stallRects.length;
    b.units.push({ ho: "P", label: "필로티 주차", areaM2: floor.areaM2, exclM2: 0, tpl: "pilotis", rect: rect(0, 0, W, D) });
    b.label(W / 2 + coreW / 2, D - 0.45, "필로티 주차 " + (floor.parkStalls || stallRects.length) + "대", "fp-area");
    b.wall(0, 0, W, 0, "window"); b.wall(W, 0, W, D, "window"); b.wall(0, D, W, D, "window"); b.wall(0, 0, 0, D, "window");
    return stallRects;
  }

  /* 상가·근린생활시설 층 — 영업 공간 + 코어(계단·엘리베이터) */
  function drawShopFloor(b, floor, spec) {
    var W = b.W, D = b.D;
    var coreW = Math.min(2.8, W * 0.26), coreH = Math.min(D * 0.55, 5.6);
    var cx = 0, cy = Math.max(0, D / 2 - coreH / 2);
    drawCore(b, cx, cy, coreW, coreH, { elevator: (spec.maxFloors || 1) >= 3 });
    var rx = coreW, rw = W - rx;
    b.room(rx, 0, rw, D, "근린생활시설", "shop");
    b.furn(rx + 0.5, 0.5, Math.min(1.4, rw * 0.3), Math.min(D - 1, 3.0), "counter");
    b.furn(rx + rw - Math.min(1.8, rw * 0.34), D - 3.0, Math.min(1.2, rw * 0.24), Math.min(1.5, D * 0.28), "table");
    var doorX = rx + Math.max(1.2, rw * 0.42);
    /* 외곽 벽 + 창문 + 남쪽 출입문 구간 */
    b.wall(0, 0, W, 0, "window"); b.wall(W, 0, W, D, "window");
    b.wall(0, D, doorX - 0.9, D, "window");
    b.wall(doorX - 0.9, D, doorX + 0.9, D, "door");
    b.wall(doorX + 0.9, D, W, D, "window");
    b.wall(0, 0, 0, cy, "window"); b.wall(0, cy + coreH, 0, D, "window");
    b.units.push({ ho: "상가", label: floor.use || "상가", areaM2: floor.areaM2, exclM2: floor.exclM2, tpl: "shop", rect: rect(rx, 0, rw, D) });
    b.label(rx + rw / 2, D / 2 + 0.9, r1(floor.areaM2) + "㎡", "fp-sub");
  }

  /* 공장·창고 — 통짜 공간 */
  function drawIndustrial(b, floor) {
    var W = b.W, D = b.D;
    var coreW = Math.min(3.0, W * 0.24), coreH = Math.min(3.6, D * 0.4);
    drawCore(b, W - coreW, D - coreH, coreW, coreH, { elevator: false });
    b.room(0, 0, W - coreW, D, floor.use || "공장", "shop");
    b.wall(0, 0, W, 0, "window"); b.wall(0, 0, 0, D, "window"); b.wall(W, 0, W, D - coreH, "window"); b.wall(0, D, W, D, "window");
    b.furn(1.0, 1.0, Math.min(4.0, W * 0.4), 2.0, "counter");
    b.units.push({ ho: "창고", label: floor.use || "공장", areaM2: floor.areaM2, exclM2: floor.exclM2, tpl: "industrial", rect: rect(0, 0, W, D) });
    b.label((W - coreW) / 2, D / 2, floor.use || "공장", "fp-area");
  }

  function isPilotisUse(u) { var s = String(u || ""); return s === "필로티" || s === "주차장"; }
  function isShopUse(u) { var s = String(u || ""); return s === "상가" || s === "근린생활시설" || /소매|음식|휴게|사무소|학원|의원|판매|숙박|운동|기타 근생/.test(s); }
  function isIndustrialUse(u) { var s = String(u || ""); return s === "공장" || s === "창고"; }

  /* ── layout(spec, floorIndex) ────────────────────────────────────────
     spec: { footprint:{minX,maxX,minY,maxY} (local m), floors:[...], parkStalls:[], columns:[], toPlan:fn, maxFloors } */
  function layout(spec, floorIdx) {
    spec = spec || {};
    var floors = Array.isArray(spec.floors) ? spec.floors : [];
    var fl = null;
    for (var i = 0; i < floors.length; i++) if (Number(floors[i].index) === Number(floorIdx)) fl = floors[i];
    if (!fl) fl = floors[0] || { index: 0, label: "1층", use: "주택", areaM2: 84 };
    var bb = spec.footprint || { minX: 0, maxX: 10, minY: 0, maxY: 12 };
    var W = Math.max(3, r1(Number(bb.maxX) - Number(bb.minX)));
    var D = Math.max(3, r1(Number(bb.maxY) - Number(bb.minY)));
    var b = new PlanBuilder(W, D);
    var use = String(fl.use || "주택");
    var flNumber = Math.max(1, Number(fl.index) + 1);
    var hh = Math.max(0, Math.round(Number(fl.households) || 0));
    var exclFloor = Number(fl.exclM2) || Number(fl.areaM2) * 0.72;
    var unitExcl = Number(fl.householdExclM2) || (hh > 0 ? exclFloor / hh : exclFloor);
    var tpl = "multi";

    if (isPilotisUse(use)) {
      drawPilotis(b, fl, spec); tpl = "pilotis";
    } else if (isShopUse(use)) {
      drawShopFloor(b, fl, spec); tpl = "shop";
    } else if (isIndustrialUse(use)) {
      drawIndustrial(b, fl); tpl = "industrial";
    } else {
      var nUnits = hh > 0 ? hh : 1;
      var coreW = Math.min(2.6, W * 0.28);
      var coreH = Math.min(D * 0.52, 5.4);
      var coreY = Math.max(0, (D - coreH) / 2);
      drawCore(b, 0, coreY, coreW, coreH, { elevator: (spec.maxFloors || flNumber) >= 3 || nUnits >= 2 });
      var ux = coreW, uw = W - ux;
      var baseNo = flNumber * 100;
      var isUnder = /지하/.test(String(fl.label || ""));
      var exterior = function (x1, y1, x2, y2) {
        if (Math.abs(y1 - 0) < 0.02 && Math.abs(y2 - 0) < 0.02) return true;
        if (Math.abs(y1 - D) < 0.02 && Math.abs(y2 - D) < 0.02) return true;
        if (Math.abs(x1 - 0) < 0.02 && Math.abs(x2 - 0) < 0.02) return true;
        if (Math.abs(x1 - W) < 0.02 && Math.abs(x2 - W) < 0.02) return true;
        return false;
      };
      for (var k = 0; k < nUnits; k++) {
        var uh = D / nUnits;
        var uy = k * uh;
        var hoLabel = (isUnder ? "지하" : "") + (baseNo + k + 1) + "호";
        var uArea = r1((Number(fl.areaM2) || 0) / nUnits);
        drawUnit(b, rect(ux, uy, uw, uh), { ho: hoLabel, label: hoLabel + " " + uArea + "㎡", areaM2: uArea, exclM2: unitExcl },
          { exterior: exterior, doorSide: "W" });
        b.label(ux + uw / 2, uy + uh * 0.5, hoLabel + " " + uArea + "㎡", "fp-area");
      }
      tpl = nUnits > 1 ? "multi" : templateFor(unitExcl);
    }
    var walls = normalizeWalls(b.walls);
    return { W: W, D: D, floor: fl, use: use, walls: walls, rooms: b.rooms, furniture: b.furniture, labels: b.labels,
      windows: b.windows, units: b.units, core: b.core, tpl: tpl, wallHeightM: WALL_H_M };
  }

  /* ── SVG 렌더 ────────────────────────────────────────────────────────
     opts: { parcel:[[x,y]..local], roads:[{ring|path,kind,width}], footprint:{minX,maxX,minY,maxY} } */
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  function renderSvg(lay, opts) {
    opts = opts || {};
    var W = lay.W, D = lay.D;
    var pad = 3.6;
    var bb = opts.footprint || { minX: 0, maxX: W, minY: 0, maxY: D };
    var toPlan = function (x, y) { return [Number(x) - Number(bb.minX), Number(bb.maxY) - Number(y)]; };
    var xs = [0, W], ys = [0, D];
    function accRing(ring) {
      if (!Array.isArray(ring)) return;
      ring.forEach(function (p) { if (!p || p.length < 2) return; var q = toPlan(p[0], p[1]); if (isFinite(q[0]) && isFinite(q[1])) { xs.push(q[0]); ys.push(q[1]); } });
    }
    if (Array.isArray(opts.parcel)) accRing(opts.parcel);
    (opts.roads || []).forEach(function (rd) { if (!rd) return; if (rd.ring) accRing(rd.ring); if (rd.path) accRing(rd.path); });
    var minX = Math.min.apply(null, xs) - pad, maxX = Math.max.apply(null, xs) + pad;
    var minY = Math.min.apply(null, ys) - pad, maxY = Math.max.apply(null, ys) + pad;
    var vbW = Math.max(10, maxX - minX), vbH = Math.max(10, maxY - minY);
    var viewBox = [minX, minY, vbW, vbH].map(function (v) { return Math.round(v * 100) / 100; }).join(" ");
    var swBase = Math.max(0.12, Math.max(vbW, vbH) / 420); /* 스트로크 두께 — viewBox 크기에 비례 */
    var out = [];
    out.push('<svg class="fp-svg" xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc((lay.floor && lay.floor.label) || "") + ' 개략 평면도" style="--fp-sw:' + r2(swBase) + '">');
    out.push('<rect class="fp-bg" x="' + minX + '" y="' + minY + '" width="' + vbW + '" height="' + vbH + '"></rect>');
    (opts.roads || []).slice(0, 6).forEach(function (rd) {
      if (!rd) return;
      if (rd.kind === "polygon" && rd.ring && rd.ring.length >= 3) {
        var pts = rd.ring.map(function (p) { var q = toPlan(p[0], p[1]); return q[0].toFixed(2) + "," + q[1].toFixed(2); }).join(" ");
        out.push('<polygon class="fp-road" points="' + pts + '"></polygon>');
      } else if (rd.kind === "line" && rd.path && rd.path.length >= 2) {
        var d = rd.path.map(function (p, i) { var q = toPlan(p[0], p[1]); return (i ? "L" : "M") + q[0].toFixed(2) + " " + q[1].toFixed(2); }).join(" ");
        out.push('<path class="fp-road" d="' + d + '" fill="none" stroke-width="' + Math.max(3, Math.min(14, Number(rd.width) || 7)) + '"></path>');
      }
    });
    if (Array.isArray(opts.parcel) && opts.parcel.length >= 3) {
      var pp = opts.parcel.map(function (p) { var q = toPlan(p[0], p[1]); return q[0].toFixed(2) + "," + q[1].toFixed(2); }).join(" ");
      out.push('<polygon class="fp-parcel" points="' + pp + '"></polygon>');
    }
    out.push('<rect class="fp-bldg" x="0" y="0" width="' + W + '" height="' + D + '"></rect>');
    lay.rooms.forEach(function (rm) {
      out.push('<rect class="fp-room fp-room-' + rm.kind + '" x="' + rm.x + '" y="' + rm.y + '" width="' + rm.w + '" height="' + rm.h + '"></rect>');
    });
    lay.furniture.forEach(function (fu) {
      out.push('<rect class="fp-furn fp-furn-' + fu.kind + '" x="' + fu.x + '" y="' + fu.y + '" width="' + fu.w + '" height="' + fu.h + '"></rect>');
    });
    /* 건물 외곽선은 벽·창문보다 먼저 그려 파란 창 띠가 덮히지 않게 한다 */
    out.push('<rect class="fp-bldg-line" x="0" y="0" width="' + W + '" height="' + D + '"></rect>');
    /* 벽(검정) → 창문(파랑) → 문(휰 틈) 순서로 그려 개구부가 항상 벽 위에 보이게 */
    lay.walls.forEach(function (wl) {
      if (wl.kind !== "wall") return;
      out.push('<line class="fp-wall" x1="' + wl.x1 + '" y1="' + wl.y1 + '" x2="' + wl.x2 + '" y2="' + wl.y2 + '"></line>');
    });
    lay.walls.forEach(function (wl) {
      if (wl.kind !== "window") return;
      out.push('<line class="fp-window" x1="' + wl.x1 + '" y1="' + wl.y1 + '" x2="' + wl.x2 + '" y2="' + wl.y2 + '"></line>');
    });
    lay.walls.forEach(function (wl) {
      if (wl.kind !== "door") return;
      out.push('<line class="fp-door" x1="' + wl.x1 + '" y1="' + wl.y1 + '" x2="' + wl.x2 + '" y2="' + wl.y2 + '"></line>');
    });
    lay.rooms.forEach(function (rm) {
      if (rm.label && rm.kind !== "stair" && rm.kind !== "elev" && rm.kind !== "core") {
        out.push('<text class="fp-room-txt" x="' + (rm.x + rm.w / 2).toFixed(2) + '" y="' + (rm.y + rm.h / 2).toFixed(2) + '" text-anchor="middle" dominant-baseline="central">' + esc(rm.label) + '</text>');
      }
    });
    if (lay.core) {
      out.push('<text class="fp-core-txt" x="' + (lay.core.x + lay.core.w / 2).toFixed(2) + '" y="' + (lay.core.y + Math.min(lay.core.h * 0.3, 1.6)).toFixed(2) + '" text-anchor="middle" dominant-baseline="central">계단</text>');
    }
    lay.labels.forEach(function (lb) {
      out.push('<text class="' + lb.cls + '" x="' + lb.x + '" y="' + lb.y + '" text-anchor="middle" dominant-baseline="central">' + esc(lb.text) + '</text>');
    });
    out.push('</svg>');
    return out.join("");
  }

  root.FloorplanSVG = {
    VERSION: VERSION,
    WALL_H_M: WALL_H_M, DOOR_H_M: DOOR_H_M, WIN_SILL_M: WIN_SILL_M, WIN_TOP_M: WIN_TOP_M,
    TEMPLATE_LABEL: TEMPLATE_LABEL, TEMPLATE_ROOMS: TEMPLATE_ROOMS,
    templateFor: templateFor, layout: layout, renderSvg: renderSvg
  };
})(typeof window !== "undefined" ? window : this);
