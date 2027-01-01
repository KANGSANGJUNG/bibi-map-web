/* ═══════════════════════════════════════════════════════════════════════════
 * modules/parking_site_layout.js — [2027.01.01.11] .77 신규 공통 모듈
 *
 * ParkingSiteLayout — 1층 필로티 · 옥외 주차 "실제 배치" 의 단일 출처(항공 3D · 1층 컷어웨이 공용)
 *
 *   · 건물 발자국(foot) · 대지 경계(parcel) · 코어(계단·EL) · 기둥 · 필로티 주차칸 · 옥외 주차칸을
 *     한 번만 계산하고, 두 뷰어(항공 3D · 층별 3D 컷어웨이)가 같은 좌표를 그대로 그린다.
 *   · 모든 주차칸은 "기하 판정"을 통과한 것만 채택한다(경계 밖 · 건물 겹침 0건 보장).
 *       - 옥외 주차칸  : 대지 경계(parcel) 안쪽(LOT_MARGIN) · 건물 발자국(foot) 바깥(FOOT_CLEAR)
 *       - 필로티 주차칸: 건물 발자국(foot) 안쪽(WALL_MARGIN) · 코어(계단·EL) · 기둥 바깥
 *   · 기둥은 발자국 외곽 모서리 + 경간(≤COL_MAX_SPAN 6m) 지지대를 빠짐없이 세우고,
 *     주차칸이 기둥을 피해 배치되므로 기둥이 주차칸·차로 통행을 막지 않는다.
 *   · 차로(aisle 5.6m): 띠 배치는 법정 차로 폭을 남기는 방향·깊이만 고른다.
 *
 *   var L = new ParkingSiteLayout({ parcel, foot, front, mode, required, pilotisNeed, outdoorNeed, planner, stallW, stallD, aisle });
 *   var out = L.compute();   // { parcel, foot, frame, core, columns, pilotis:{stalls}, outdoor:{stalls,kind}, checks, ok }
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var STALL_W = 2.5, STALL_D = 5.0, AISLE = 5.6, STALL_GAP = 0.15;
  var COL_SIZE = 0.45, COL_INSET = 0.38, COL_MAX_SPAN = 6.0;
  var WALL_MARGIN = 0.22;   /* 주차칸 ↔ 발자국 외벽 여유(검증 기준) */
  var COL_CLEAR = COL_INSET + COL_SIZE / 2 + 0.06;   /* 주차칸 ↔ 외곽 기둥 줄 여유(0.665m) — 기둥은 벽에서 0.155~0.605m 띠 안에 선다 */
  var CORE_MARGIN = 0.15;   /* 주차칸 ↔ 코어 벽 여유 */
  var FOOT_CLEAR = 0.30;    /* 옥외 주차칸 ↔ 건물 발자국 여유 */
  var LOT_MARGIN = 0.02;    /* 주차칸 ↔ 대지 경계 최소 여유(경계 밖 0건 보장) */
  var EDGE_OFFSET = 0.06;   /* 대지 가장자리 띠 첫 칸의 경계 여유 */
  var CORE_INSET = 0.55;    /* 코어 ↔ 발자국 외벽 */

  function Geom() { return root.SitePlacementPlanner.Geom; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d || 0); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* ── 기하 술어(단일 출처) ───────────────────────────────────────────────── */

  /* 다각형 면적 중심(꼭짓점 평균이 아니라 면적 가중) — 회전·비정형 필지에서도 안쪽 점 보장 */
  function areaCentroid(pts) {
    var a = 0, cx = 0, cy = 0, n = (pts || []).length;
    if (n < 3) return [0, 0];
    for (var i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n], f = p[0] * q[1] - q[0] * p[1];
      a += f; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f;
    }
    if (Math.abs(a) < 1e-9) { var sx = 0, sy = 0; pts.forEach(function (t) { sx += t[0]; sy += t[1]; }); return [sx / n, sy / n]; }
    return [cx / (3 * a), cy / (3 * a)];
  }
  function polyPointDist(px, py, poly) { return Geom().pointToPolyDist(px, py, poly); }
  function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    function cross(ox, oy, ux, uy, vx, vy) { return (ux - ox) * (vy - oy) - (uy - oy) * (vx - ox); }
    var d1 = cross(cx, cy, dx, dy, ax, ay), d2 = cross(cx, cy, dx, dy, bx, by);
    var d3 = cross(ax, ay, bx, by, cx, cy), d4 = cross(ax, ay, bx, by, dx, dy);
    return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
  }
  function cornersOf(st) { return Geom().rectCorners(st.cx, st.cy, st.ang || 0, st.w, st.d); }

  /* 사각형(주차칸)이 다각형 안에 완전히 들어가는가 + 경계에서 margin 이상 떴는가 */
  function rectInsidePoly(st, poly, margin) {
    if (!poly || poly.length < 3) return false;
    var g = Geom(), cs = cornersOf(st), m = num(margin, 0);
    for (var i = 0; i < 4; i++) {
      var c = cs[i];
      if (!g.pointInPoly(c[0], c[1], poly)) return false;
      if (m > 0 && polyPointDist(c[0], c[1], poly) < m - 1e-6) return false;
    }
    /* 오목 다각형 대비 — 변 중점도 안쪽인지 */
    for (var k = 0; k < 4; k++) {
      var a = cs[k], b = cs[(k + 1) % 4];
      if (!g.pointInPoly((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, poly)) return false;
    }
    return true;
  }
  /* 사각형 ↔ 다각형 겹침(완전 판정: 꼭짓점 포함 · 변 교차) */
  function rectHitsPolyFull(st, poly) {
    if (!poly || poly.length < 3) return false;
    var g = Geom(), cs = cornersOf(st), n = poly.length;
    for (var i = 0; i < 4; i++) if (g.pointInPoly(cs[i][0], cs[i][1], poly)) return true;
    for (var j = 0; j < n; j++) {
      var pv = poly[j];
      var dx = pv[0] - st.cx, dy = pv[1] - st.cy, ca = Math.cos(-(st.ang || 0)), sa = Math.sin(-(st.ang || 0));
      var lx = dx * ca - dy * sa, ly = dx * sa + dy * ca;
      if (Math.abs(lx) <= st.w / 2 + 1e-9 && Math.abs(ly) <= st.d / 2 + 1e-9) return true;
    }
    for (var a = 0; a < 4; a++) {
      var c1 = cs[a], c2 = cs[(a + 1) % 4];
      for (var e = 0; e < n; e++) {
        var q1 = poly[e], q2 = poly[(e + 1) % n];
        if (segIntersect(c1[0], c1[1], c2[0], c2[1], q1[0], q1[1], q2[0], q2[1])) return true;
      }
    }
    return false;
  }
  /* 사각형 ↔ 다각형 최단 거리(겹치면 0) */
  function rectPolyClearance(st, poly) {
    if (rectHitsPolyFull(st, poly)) return 0;
    var g = Geom(), cs = cornersOf(st), best = Infinity, n = (poly || []).length;
    for (var i = 0; i < 4; i++) best = Math.min(best, g.pointToPolyDist(cs[i][0], cs[i][1], poly));
    var ca = Math.cos(-(st.ang || 0)), sa = Math.sin(-(st.ang || 0)), hw = st.w / 2, hd = st.d / 2;
    for (var j = 0; j < n; j++) {
      var dx = poly[j][0] - st.cx, dy = poly[j][1] - st.cy;
      var lx = dx * ca - dy * sa, ly = dx * sa + dy * ca;
      best = Math.min(best, Math.hypot(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(ly) - hd)));
    }
    return best;
  }
  function obbOf(st) { return { cx: st.cx, cy: st.cy, ang: st.ang || 0, w: st.w, d: st.d }; }
  function rectsOverlap(a, b) { return Geom().obbOverlap(obbOf(a), obbOf(b)); }

  /* ── ParkingSiteLayout ──────────────────────────────────────────────────── */
  function ParkingSiteLayout(opts) {
    opts = opts || {};
    this.parcel = (Array.isArray(opts.parcel) && opts.parcel.length >= 3) ? opts.parcel : null;
    this.foot = (Array.isArray(opts.foot) && opts.foot.length >= 3) ? opts.foot : null;
    this.front = (Array.isArray(opts.front) && opts.front.length >= 2) ? opts.front : [0, -1];
    this.mode = String(opts.mode || "");
    this.required = Math.max(0, Math.round(num(opts.required, 0)));
    this.pilotisNeed = Math.max(0, Math.round(num(opts.pilotisNeed, 0)));
    this.outdoorNeed = Math.max(0, Math.round(num(opts.outdoorNeed, 0)));
    this.planner = opts.planner || null;
    this.stallW = num(opts.stallW, STALL_W) || STALL_W;
    this.stallD = num(opts.stallD, STALL_D) || STALL_D;
    this.aisle = opts.aisle == null ? AISLE : num(opts.aisle, AISLE);
    this.colSize = num(opts.colSize, COL_SIZE) || COL_SIZE;
    this.colMaxSpan = num(opts.colMaxSpan, COL_MAX_SPAN) || COL_MAX_SPAN;
    this._out = null;
  }

  /* 도로(중심) → 전면 방향 벡터(가장 가까운 도로 쪽). 도로가 없으면 북측(+y)을 마당 쪽으로 본다 */
  ParkingSiteLayout.frontFromRoads = function (geom, parcel) {
    var g = Geom();
    var cen = areaCentroid(parcel);
    var best = null, bestD = Infinity;
    var lists = ((geom && geom.roads) || []).concat((geom && geom.roadLines) || []);
    lists.forEach(function (rd) {
      if (!rd) return;
      var pts = rd.kind === "polygon" ? rd.ring : rd.path;
      if (!pts || pts.length < 2) return;
      var c = g.polyCentroid(pts);
      var d = Math.hypot(c[0] - cen[0], c[1] - cen[1]);
      if (d < bestD) { bestD = d; best = [c[0] - cen[0], c[1] - cen[1]]; }
    });
    if (!best) return [0, 1];
    var l = Math.hypot(best[0], best[1]) || 1;
    return [best[0] / l, best[1] / l];
  };

  /* 프레임: u = 건물 최장변(긴 축) 방향, v = 그 직각(전면 쪽 +). ang = u 의 회전각 */
  ParkingSiteLayout.prototype._frame = function () {
    var g = Geom(), foot = this.foot;
    var a0 = g.dominantEdgeAngle(foot);
    var ux = Math.cos(a0), uy = Math.sin(a0);
    var vx = -uy, vy = ux;
    if (vx * this.front[0] + vy * this.front[1] < 0) { ux = -ux; uy = -uy; vx = -vx; vy = -vy; }
    var uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    foot.forEach(function (p) {
      var uu = p[0] * ux + p[1] * uy, vv = p[0] * vx + p[1] * vy;
      if (uu < uMin) uMin = uu; if (uu > uMax) uMax = uu; if (vv < vMin) vMin = vv; if (vv > vMax) vMax = vv;
    });
    return {
      ang: Math.atan2(uy, ux), u: [ux, uy], v: [vx, vy], uMin: uMin, uMax: uMax, vMin: vMin, vMax: vMax,
      w: uMax - uMin, h: vMax - vMin,
      toWorld: function (uu, vv) { return [uu * ux + vv * vx, uu * uy + vv * vy]; },
      toLocal: function (pt) { return [pt[0] * ux + pt[1] * uy, pt[0] * vx + pt[1] * vy]; },
    };
  };

  /* 코어(계단·EL): 전면(+v) 쪽 +u 끝 모서리. 발자국 밖으로 나가면 안쪽으로 밀어 넣는다 */
  ParkingSiteLayout.prototype._core = function (fr) {
    var g = Geom(), foot = this.foot;
    var cw = clamp(fr.w * 0.26, 2.2, 4.8), cd = clamp(fr.h * 0.30, 2.2, 4.2);
    var cands = [];
    for (var du = 0; du <= 6; du++) for (var dv = 0; dv <= 6; dv++) cands.push([CORE_INSET + du * 0.35, CORE_INSET + dv * 0.35]);
    for (var i = 0; i < cands.length; i++) {
      for (var shr = 0; shr < 6; shr++) {
        var ww = cw * (1 - shr * 0.08), dd = cd * (1 - shr * 0.08);
        var cu = fr.uMax - ww / 2 - cands[i][0], cv = fr.vMax - dd / 2 - cands[i][1];
        var c = fr.toWorld(cu, cv);
        var st = { cx: c[0], cy: c[1], ang: fr.ang, w: ww, d: dd };
        if (rectInsidePoly(st, foot, 0.12)) return { cx: st.cx, cy: st.cy, ang: st.ang, w: ww, d: dd, u: cu, v: cv, poly: cornersOf(st) };
      }
    }
    /* 극단 폴백 — 중심에 최소 크기 */
    var ctr = areaCentroid(foot), sz = Math.min(2.2, Math.sqrt(g.polyArea(foot)) * 0.25);
    var sc = { cx: ctr[0], cy: ctr[1], ang: fr.ang, w: sz, d: sz };
    return { cx: sc.cx, cy: sc.cy, ang: sc.ang, w: sz, d: sz, u: 0, v: 0, poly: cornersOf(sc) };
  };
  ParkingSiteLayout.prototype._coreObb = function (core, pad) {
    var p = num(pad, 0);
    return { cx: core.cx, cy: core.cy, ang: core.ang, w: core.w + 2 * p, d: core.d + 2 * p };
  };
  function obbRect(o) { return { cx: o.cx, cy: o.cy, ang: o.ang, w: o.w, d: o.d }; }

  /* 기둥: 발자국 외곽 모서리 전부 + 각 변 경간 지지(≤6m)
     · 위치는 항상 외벽에서 0.155~0.605m 띠 안(박스 반폭 0.225 · 중심 0.38) — 주차칸은 외벽에서 COL_CLEAR(0.665m) 이상
       떨어져 서므로 기둥이 주차칸을 막지 않는다(겹침 0건).
     · 코어(계단·EL)가 차지한 모서리는 코어 벽체가 그 모서리 지지대이므로 기둥을 겹쳐 세우지 않는다(coreCorners 로 기록)
     · 코어 안에 숨는 경간 기둥은 세우지 않는다 */
  ParkingSiteLayout.prototype._columns = function (fr, core) {
    var g = Geom(), foot = this.foot, n = foot.length;
    var cen = areaCentroid(foot);
    var out = [], cs = this.colSize, half = cs / 2, cornerInfo = [];
    var corePad = { cx: core.cx, cy: core.cy, ang: core.ang, w: core.w + 0.12, d: core.d + 0.12 };
    function insideP(x, y, margin) { return rectInsidePoly({ cx: x, cy: y, ang: fr.ang, w: cs, d: cs }, foot, margin); }
    function take(x, y, kind) {
      for (var i = 0; i < out.length; i++) if (Math.hypot(out[i].x - x, out[i].y - y) < 0.7) return "dup";
      if (!insideP(x, y, 0.02)) return "out";
      if (g.obbOverlap(obbRect({ cx: x, cy: y, ang: fr.ang, w: cs, d: cs }), obbRect(corePad))) return "core";
      out.push({ x: x, y: y, kind: kind, w: cs, d: cs, ang: fr.ang });
      return "ok";
    }
    /* 각 변의 안쪽 법선(다각형 중심 쪽) */
    var normals = [];
    for (var e = 0; e < n; e++) {
      var a = foot[e], b = foot[(e + 1) % n];
      var ex = b[0] - a[0], ey = b[1] - a[1], el = Math.hypot(ex, ey) || 1;
      var nx = -ey / el, ny = ex / el;
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if ((cen[0] - mx) * nx + (cen[1] - my) * ny < 0) { nx = -nx; ny = -ny; }
      normals.push([nx, ny]);
    }
    /* 모서리 기둥 — 꼭짓점마다. 두 변의 안쪽 법선 합(각의 이등분선) 방향으로 밀어 넣어 벽에서 half+0.04 이상 띄운다 */
    foot.forEach(function (p, vi) {
      var n1 = normals[(vi - 1 + n) % n], n2 = normals[vi];
      var bx = n1[0] + n2[0], by = n1[1] + n2[1], bl = Math.hypot(bx, by);
      if (bl < 1e-6) { bx = cen[0] - p[0]; by = cen[1] - p[1]; bl = Math.hypot(bx, by) || 1; }
      bx /= bl; by /= bl;
      var stC = "none";
      for (var t = half + 0.05; t <= half + 0.46; t += 0.03) {
        var cxT = p[0] + bx * t, cyT = p[1] + by * t;
        var rt = take(cxT, cyT, "corner");
        if (rt === "ok" || rt === "dup") { stC = "column"; break; }   /* dup = 바로 옆 기둥이 이 모서리를 함께 지지 */
        /* 코어에 막히면 더 밀지 않고 코어 지지로 기록(모서리 지지대 = 코어 벽체) */
        if (rt === "core") { stC = "core"; break; }
      }
      cornerInfo.push({ index: vi, x: p[0], y: p[1], status: stC });
    });
    /* 경간 지지 기둥 — 각 변을 ≤6m 간격으로 나눈 점에서 안쪽 법선으로 0.38m */
    for (var ei = 0; ei < n; ei++) {
      var a2 = foot[ei], b2 = foot[(ei + 1) % n];
      var len = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]);
      if (!(len > 1.2)) continue;
      var cnt = Math.max(0, Math.ceil(len / this.colMaxSpan) - 1);
      var nm = normals[ei], inset = COL_INSET;
      for (var i = 1; i <= cnt; i++) {
        var t2 = i / (cnt + 1);
        var px = a2[0] + (b2[0] - a2[0]) * t2 + nm[0] * inset;
        var py = a2[1] + (b2[1] - a2[1]) * t2 + nm[1] * inset;
        if (!take(px, py, "span")) {
          /* 벽에 너무 붙었다면 안쪽으로 조금 더(최대 0.605m 띠 안 → 0.38+0.2=0.58) */
          for (var d2 = 0.06; d2 <= 0.2; d2 += 0.07) {
            if (take(a2[0] + (b2[0] - a2[0]) * t2 + nm[0] * (inset + d2), a2[1] + (b2[1] - a2[1]) * t2 + nm[1] * (inset + d2), "span")) break;
          }
        }
      }
    }
    this._cornerInfo = cornerInfo;
    return out;
  };

  /* ── 필로티 주차칸: 벽면 띠 배치(직각/종렬) — 발자국·코어·기둥을 기하 판정으로 걸러 채택 ── */
  ParkingSiteLayout.prototype._validPilotis = function (st, foot, blocked) {
    if (!rectInsidePoly(st, foot, COL_CLEAR - 0.02)) return false;
    for (var i = 0; i < blocked.length; i++) if (rectsOverlap(st, blocked[i])) return false;
    return true;
  };
  ParkingSiteLayout.prototype._bandCells = function (fr, stackAxis, kind, vStart, foot, blocked) {
    var cellW = kind === "perp" ? this.stallW : this.stallD;
    var cellD = kind === "perp" ? this.stallD : this.stallW;
    var lo = stackAxis === "u" ? fr.uMin : fr.vMin, hi = stackAxis === "u" ? fr.uMax : fr.vMax;
    var clo = stackAxis === "u" ? fr.vMin : fr.uMin, chi = stackAxis === "u" ? fr.vMax : fr.uMax;
    var width = chi - clo;
    var nFit = Math.floor((width + STALL_GAP + 1e-9) / (cellW + STALL_GAP));
    if (nFit < 1) return { cells: [], end: vStart };
    var used = nFit * cellW + (nFit - 1) * STALL_GAP;
    var off = (width - used) / 2;
    var cells = [];
    for (var i = 0; i < nFit; i++) {
      var cc = clo + off + cellW / 2 + i * (cellW + STALL_GAP);
      var sc = vStart + cellD / 2;
      var w = stackAxis === "u" ? fr.toWorld(sc, cc) : fr.toWorld(cc, sc);
      var st = { cx: w[0], cy: w[1], ang: fr.ang, w: stackAxis === "u" ? cellD : cellW, d: stackAxis === "u" ? cellW : cellD, band: kind, mid: cc };
      if (this._validPilotis(st, foot, blocked)) cells.push(st);
    }
    return { cells: cells, end: vStart + cellD, mid: (clo + chi) / 2 };
  };
  ParkingSiteLayout.prototype._placePilotis = function (fr, core, columns) {
    var need = this.pilotisNeed;
    if (!(need > 0)) return [];
    var g = Geom(), foot = this.foot, self = this;
    var blocked = [this._coreObb(core, CORE_MARGIN)].concat(columns.map(function (c) {
      return { cx: c.x, cy: c.y, ang: c.ang, w: c.w + 0.04, d: c.d + 0.04 };
    }));
    var plans = allBandPlans();
    var best = [];
    ["u", "v"].forEach(function (axis) {
      var lo = axis === "u" ? fr.uMin : fr.vMin, hi = axis === "u" ? fr.uMax : fr.vMax;
      var avail = (hi - lo) - COL_CLEAR;
      for (var pi = 0; pi < plans.length; pi++) {
        var plan = plans[pi], depth = 0;
        plan.forEach(function (k) { depth += k === "perp" ? self.stallD : self.stallW; });
        /* 마지막 띠 앞에는 그 띠에 맞는 차로 폭 — 직각(5.0m 깊이)은 5.6m · 평행(2.5m 깊이, 종렬)은 3.6m */
        var aisleNeed = plan[plan.length - 1] === "perp" ? self.aisle : Math.min(self.aisle, 3.6);
        if (depth + aisleNeed > avail + 1e-6) continue;
        /* 시작 여유: 끝이 좁은(모서리 잘림 등) 발자국에서도 첫 띠가 비지 않도록 시작점을 조금씩 안쪽으로 민다 */
        var maxShift = Math.max(0, (hi - lo) - COL_CLEAR - depth - aisleNeed);
        for (var shift = 0; shift <= Math.min(maxShift, 3.2) + 1e-6; shift += 0.4) {
          var cur = lo + COL_CLEAR + shift, acc = [], midAll = null, filled = 0;
          for (var bi = 0; bi < plan.length && acc.length < need; bi++) {
            var res = self._bandCells(fr, axis, plan[bi], cur, foot, blocked);
            cur = res.end; if (midAll == null) midAll = res.mid;
            if (!res.cells.length) break;
            filled += 1;
            /* 띠 가운데에 가까운 칸부터 채택 */
            res.cells.sort(function (a, b) { return Math.abs(a.mid - midAll) - Math.abs(b.mid - midAll); });
            for (var ci = 0; ci < res.cells.length && acc.length < need; ci++) {
              var st = res.cells[ci], clash = false;
              for (var k = 0; k < acc.length; k++) if (rectsOverlap(st, acc[k])) { clash = true; break; }
              if (!clash) acc.push(st);
            }
          }
          if (acc.length > best.length) best = acc;
          if (best.length >= need) break;
        }
        if (best.length >= need) break;
      }
    });
    if (best.length < need) {
      /* 폴백 — 자유 패킹(코어·기둥 회피). 실패 칸은 버린다 */
      [fr.ang, fr.ang + Math.PI / 2].forEach(function (ang) {
        if (best.length >= need) return;
        var arr = g.packStalls(foot, core.poly, ang, need * 3, { stallW: self.stallW, stallD: self.stallD, aisle: self.aisle });
        var acc = [];
        arr.forEach(function (s) {
          if (acc.length >= need) return;
          var st = { cx: s.cx, cy: s.cy, ang: s.ang, w: s.w, d: s.d, band: "pack" };
          if (!self._validPilotis(st, foot, blocked)) return;
          for (var k = 0; k < acc.length; k++) if (rectsOverlap(st, acc[k])) return;
          acc.push(st);
        });
        if (acc.length > best.length) best = acc;
      });
    }
    return best.slice(0, need);
  };

  /* ── 옥외 주차칸: 대지 경계 안 · 건물 발자국 바깥(여유 0.3m) ── */
  ParkingSiteLayout.prototype._validOutdoor = function (st, placed) {
    if (!rectInsidePoly(st, this.parcel, LOT_MARGIN)) return false;
    if (rectHitsPolyFull(st, this.foot)) return false;
    if (rectPolyClearance(st, this.foot) < FOOT_CLEAR - 1e-6) return false;
    for (var i = 0; i < placed.length; i++) if (rectsOverlap(st, placed[i])) return false;
    return true;
  };
  ParkingSiteLayout.prototype._acceptStalls = function (list, need) {
    var acc = [];
    for (var i = 0; i < (list || []).length && acc.length < need; i++) {
      var s = list[i], st = { cx: s.cx, cy: s.cy, ang: s.ang, w: s.w, d: s.d };
      if (this._validOutdoor(st, acc)) acc.push(st);
    }
    return acc;
  };
  /* [2027.01.01.18] .84 3번 — packStalls 결과는 건물 벽에 딱 붙어(여유 0.3m 미만) 검증에서 떨어진다.
     건물 중심에서 바깥(마당) 방향으로 0.15m씩 밀어 최소 여유(FOOT_CLEAR)를 확보한 위치를 찾는다. */
  ParkingSiteLayout.prototype._nudgeOutdoor = function (list, need) {
    var self = this, fc = areaCentroid(this.foot || this.parcel), acc = [];
    (list || []).forEach(function (s) {
      if (acc.length >= need) return;
      var dx = s.cx - fc[0], dy = s.cy - fc[1], dl = Math.hypot(dx, dy) || 1;
      var ux = dx / dl, uy = dy / dl;
      for (var t = 0; t <= 2.4 + 1e-6; t += 0.15) {
        var st = { cx: s.cx + ux * t, cy: s.cy + uy * t, ang: s.ang, w: s.w, d: s.d };
        if (self._validOutdoor(st, acc)) { acc.push(st); break; }
      }
    });
    return acc;
  };
  /* 대지 가장자리 띠 — 도로 접면/북측 마당. 안쪽 법선은 양쪽을 다 시험해 실제로 안쪽인 쪽만 쓴다
     [2027.01.01.18] .84 3번 — 변을 따라 앞쪽 끝(모서리)부터 채우던 것을 건물(발자국) 중심을 변에 내린 지점에 가장 가까운 칸부터 채우도록 바꿨다.
     (합정동 52 5안 창고: 넓은 47m×47m 마당의 구석에 주차칸 2대가 생겨 3D에서 보이지 않던 문제) */
  ParkingSiteLayout.prototype._edgeBands = function (edges, need) {
    var out = [], self = this, p = this.parcel;
    var fc = areaCentroid(this.foot || p);
    (edges || []).forEach(function (ei) {
      var n = p.length, a = p[ei], b = p[(ei + 1) % n];
      var ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
      if (!(len > 1.5)) return;
      var ux = ex / len, uy = ey / len;
      var ang = Math.atan2(uy, ux);
      [-1, 1].forEach(function (sgn) {
        var nx = -uy * sgn, ny = ux * sgn;
        var pm = [(a[0] + b[0]) / 2 + nx * 1.2, (a[1] + b[1]) / 2 + ny * 1.2];
        if (!Geom().pointInPoly(pm[0], pm[1], p)) return;
        var proj = (fc[0] - a[0]) * ux + (fc[1] - a[1]) * uy;
        [{ w: self.stallW, d: self.stallD }, { w: self.stallD, d: self.stallW }].forEach(function (v) {
          var pitch = v.w + STALL_GAP, cells = [];
          for (var t = EDGE_OFFSET; t + v.w <= len - EDGE_OFFSET + 1e-6; t += pitch) {
            var cx = a[0] + ux * (t + v.w / 2) + nx * (v.d / 2 + EDGE_OFFSET);
            var cy = a[1] + uy * (t + v.w / 2) + ny * (v.d / 2 + EDGE_OFFSET);
            cells.push({ cx: cx, cy: cy, ang: ang, w: v.w, d: v.d, mid: t + v.w / 2 });
          }
          if (!cells.length) return;
          cells.sort(function (c1, c2) { return Math.abs(c1.mid - proj) - Math.abs(c2.mid - proj); });
          var acc = [];
          for (var ci = 0; ci < cells.length && acc.length < need; ci++) {
            var st = { cx: cells[ci].cx, cy: cells[ci].cy, ang: cells[ci].ang, w: cells[ci].w, d: cells[ci].d };
            if (self._validOutdoor(st, acc)) acc.push(st);
          }
          if (acc.length > out.length) out = acc;
        });
      });
    });
    return out;
  };
  /* 후보 배치 점수 — 건물(발자국) 경계에 가까울수록(마당 안쪽·건물 옆) 높고, 같으면 발자국 중심에 가까울수록 높다.
     3D 조감도에서 시선이 머무는 건물 바로 옆 마당에 주차칸이 놓이게 한다. */
  ParkingSiteLayout.prototype._outdoorScore = function (stalls) {
    if (!stalls || !stalls.length || !this.foot) return -Infinity;
    var fc = areaCentroid(this.foot), sumC = 0, sumD = 0;
    for (var i = 0; i < stalls.length; i++) {
      sumC += rectPolyClearance(stalls[i], this.foot);
      sumD += Math.hypot(stalls[i].cx - fc[0], stalls[i].cy - fc[1]);
    }
    return -(sumC / stalls.length) - (sumD / stalls.length) * 0.02;
  };
  ParkingSiteLayout.prototype._placeOutdoor = function (fr) {
    var need = this.outdoorNeed;
    if (!(need > 0)) return { stalls: [], kind: "none" };
    var g = Geom(), self = this, cands = [];
    function consider(list, kind) {
      var acc = self._acceptStalls(list, need);
      if (acc.length) cands.push({ stalls: acc, kind: kind });
      return acc.length >= need;
    }
    var best = { stalls: [], kind: "none" };
    /* ① SitePlacementPlanner 실배치(도로 접면 직접 진입 → 북측 마당 → 차로형) — 검증 통과분만 */
    if (this.planner && typeof this.planner.outdoorLayout === "function") {
      var pl = null;
      try { pl = this.planner.outdoorLayout(need, this.foot); } catch (e) { pl = null; }
      if (pl && pl.stalls && pl.stalls.length) consider(pl.stalls, pl.kind || "planner");
    }
    /* ② 대지 가장자리 띠 — 도로 접면 변 우선, 다음 북측(마당) 변. 모든 변을 후보로 모은다(하나가 차도 즉시 반환하지 않음) */
    var n = this.parcel.length, roadIdx = [], northIdx = [], otherIdx = [];
    var cen = areaCentroid(this.parcel);
    for (var i = 0; i < n; i++) {
      var a = this.parcel[i], b = this.parcel[(i + 1) % n];
      var ex = b[0] - a[0], ey = b[1] - a[1], el = Math.hypot(ex, ey) || 1;
      var nx = ey / el, ny = -ex / el, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if ((mx - cen[0]) * nx + (my - cen[1]) * ny < 0) { nx = -nx; ny = -ny; }
      var isRoad = false;
      try { isRoad = !!(this.planner && this.planner._edgeRoadFacing && this.planner._edgeRoadFacing(i)); } catch (e2) { isRoad = false; }
      if (isRoad) roadIdx.push(i); else if (ny > 0.3) northIdx.push(i); else otherIdx.push(i);
    }
    var edgeTry = [roadIdx, northIdx, otherIdx];
    for (var ei = 0; ei < edgeTry.length; ei++) {
      if (!edgeTry[ei].length) continue;
      consider(this._edgeBands(edgeTry[ei], need), "edge_band");
    }
    /* ③ 마당 자체 차로형(5.6m 피치) — 건물 바로 옆 마당에 놓이는 가장 자연스러운 배치 후보 */
    var angles = [fr.ang, fr.ang + Math.PI / 2];
    for (var ai = 0; ai < angles.length; ai++) {
      var arr = g.packStalls(this.parcel, this.foot, angles[ai], need * 3, { stallW: this.stallW, stallD: this.stallD, aisle: this.aisle });
      if (arr.length) consider(this._nudgeOutdoor(arr, need), "aisle");
      var arr2 = g.packStalls(this.parcel, this.foot, angles[ai], need * 3, { stallW: this.stallW, stallD: this.stallD, aisle: 0 });
      if (arr2.length) consider(this._nudgeOutdoor(arr2, need), "yard");
    }
    /* ④ 후보 중 need 대수를 채운 것 우선 → 그중 건물 경계에 가장 가까운(마당 안쪽) 배치 선택 */
    var full = cands.filter(function (c) { return c.stalls.length >= need; });
    var pool = full.length ? full : cands;
    var bestScore = -Infinity;
    for (var pi = 0; pi < pool.length; pi++) {
      var sc = this._outdoorScore(pool[pi].stalls) + pool[pi].stalls.length * 1000;
      if (sc > bestScore) { bestScore = sc; best = pool[pi]; }
    }
    return { stalls: (best.stalls || []).slice(0, need), kind: best.kind || "none" };
  };

  /* 띠 조합(최소 깊이 순) — perp: 직각(폭 W × 깊이 D) · par: 종렬(폭 D × 깊이 W) */
  var _PLANS = null;
  function allBandPlans() {
    if (_PLANS) return _PLANS;
    var out = [];
    for (var len = 1; len <= 4; len++) {
      for (var mask = 0; mask < (1 << len); mask++) {
        var plan = [];
        for (var i = 0; i < len; i++) plan.push((mask >> i) & 1 ? "par" : "perp");
        out.push(plan);
      }
    }
    _PLANS = out;
    return out;
  }

  ParkingSiteLayout.prototype.compute = function () {
    if (this._out) return this._out;
    var out = { parcel: this.parcel, foot: this.foot, mode: this.mode, frame: null, core: null, columns: [],
      pilotis: { stalls: [], need: this.pilotisNeed }, outdoor: { stalls: [], kind: "none", need: this.outdoorNeed }, checks: {}, ok: true };
    if (!this.foot || this.foot.length < 3) { this._out = out; return out; }
    var fr = this._frame();
    out.frame = fr;
    out.core = this._core(fr);
    out.columns = this._columns(fr, out.core);
    out.cornerInfo = this._cornerInfo || [];
    out.pilotis.stalls = this._placePilotis(fr, out.core, out.columns);
    out.outdoor = this._placeOutdoor(fr);
    out.checks = ParkingSiteLayout.audit(out);
    out.ok = ParkingSiteLayout.passed(out.checks);
    this._out = out;
    return out;
  };

  /* ── 기하 감사(테스트·검증 공용) ─────────────────────────────────────────── */
  ParkingSiteLayout.audit = function (lay) {
    var foot = lay.foot || [], parcel = lay.parcel || [], core = lay.core, cols = lay.columns || [];
    var pil = (lay.pilotis && lay.pilotis.stalls) || [], outs = (lay.outdoor && lay.outdoor.stalls) || [];
    var ci = lay.cornerInfo || [];
    var chk = { pilotis: pil.length, outdoor: outs.length, columns: cols.length,
      cornerColumns: cols.filter(function (c) { return c.kind === "corner"; }).length,
      spanColumns: cols.filter(function (c) { return c.kind === "span"; }).length,
      coreCorners: ci.filter(function (c) { return c.status === "core"; }).length,
      unsupportedCorners: ci.filter(function (c) { return c.status !== "core" && c.status !== "column"; }).length,
      pilotisOutsideFoot: 0, pilotisCoreHits: 0, pilotisColumnHits: 0, pilotisOverlaps: 0,
      outdoorOutsideParcel: 0, outdoorFootHits: 0, outdoorClearanceMin: null, outdoorOverlaps: 0,
      columnsOutsideFoot: 0, columnsInCore: 0, coreOutsideFoot: 0 };
    pil.forEach(function (st) {
      if (!rectInsidePoly(st, foot, WALL_MARGIN - 0.01)) chk.pilotisOutsideFoot += 1;
      if (core && rectsOverlap(st, { cx: core.cx, cy: core.cy, ang: core.ang, w: core.w + 2 * CORE_MARGIN - 0.02, d: core.d + 2 * CORE_MARGIN - 0.02 })) chk.pilotisCoreHits += 1;
      cols.forEach(function (c) { if (rectsOverlap(st, { cx: c.x, cy: c.y, ang: c.ang, w: c.w + 0.04, d: c.d + 0.04 })) chk.pilotisColumnHits += 1; });
    });
    for (var i = 0; i < pil.length; i++) for (var j = i + 1; j < pil.length; j++) if (rectsOverlap(pil[i], pil[j])) chk.pilotisOverlaps += 1;
    var minCl = null;
    outs.forEach(function (st) {
      if (!rectInsidePoly(st, parcel, LOT_MARGIN - 0.01)) chk.outdoorOutsideParcel += 1;
      var cl = rectPolyClearance(st, foot);
      if (cl <= 0) chk.outdoorFootHits += 1;
      if (minCl == null || cl < minCl) minCl = cl;
    });
    for (var a = 0; a < outs.length; a++) for (var b = a + 1; b < outs.length; b++) if (rectsOverlap(outs[a], outs[b])) chk.outdoorOverlaps += 1;
    chk.outdoorClearanceMin = minCl == null ? null : Math.round(minCl * 100) / 100;
    cols.forEach(function (c) {
      var box = { cx: c.x, cy: c.y, ang: c.ang, w: c.w, d: c.d };
      if (!rectInsidePoly(box, foot, 0)) chk.columnsOutsideFoot += 1;
      if (core) { var cp = { cx: core.cx, cy: core.cy, ang: core.ang, w: core.w, d: core.d }; if (rectsOverlap(box, cp)) chk.columnsInCore += 1; }
    });
    if (core && !rectInsidePoly({ cx: core.cx, cy: core.cy, ang: core.ang, w: core.w, d: core.d }, foot, 0)) chk.coreOutsideFoot = 1;
    return chk;
  };
  ParkingSiteLayout.passed = function (c) {
    if (!c) return false;
    return c.pilotisOutsideFoot === 0 && c.pilotisCoreHits === 0 && c.pilotisColumnHits === 0 && c.pilotisOverlaps === 0 && c.unsupportedCorners === 0 &&
      c.outdoorOutsideParcel === 0 && c.outdoorFootHits === 0 && c.outdoorOverlaps === 0 &&
      c.columnsOutsideFoot === 0 && c.columnsInCore === 0 && c.coreOutsideFoot === 0;
  };

  ParkingSiteLayout.Geom = { rectInsidePoly: rectInsidePoly, rectHitsPolyFull: rectHitsPolyFull, rectPolyClearance: rectPolyClearance, areaCentroid: areaCentroid, cornersOf: cornersOf };
  ParkingSiteLayout.CONST = { STALL_W: STALL_W, STALL_D: STALL_D, AISLE: AISLE, STALL_GAP: STALL_GAP, COL_SIZE: COL_SIZE, COL_INSET: COL_INSET, COL_CLEAR: COL_CLEAR,
    COL_MAX_SPAN: COL_MAX_SPAN, WALL_MARGIN: WALL_MARGIN, CORE_MARGIN: CORE_MARGIN, FOOT_CLEAR: FOOT_CLEAR, LOT_MARGIN: LOT_MARGIN, CORE_INSET: CORE_INSET };

  root.ParkingSiteLayout = ParkingSiteLayout;
  if (root.BibiShared) root.BibiShared.ParkingSiteLayout = ParkingSiteLayout;
  if (typeof module !== "undefined" && module.exports) module.exports = ParkingSiteLayout;
})(typeof window !== "undefined" ? window : this);
