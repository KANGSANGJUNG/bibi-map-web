/* ═══════════════════════════════════════════════════════════════════════════
 * modules/pilotis_capacity.js — [2026.12.31.6] .52 13번
 *
 * PilotisCapacityCalculator — 1층 필로티 주차칸 실배치 수용량 계산 모듈
 *
 *  · internalCapacity() : 건물 내부에 2.5m×5.0m 주차칸 + 5.6m 차로 피치를 모두 넣는
 *                         기존(자체 완결형) 배치 용량 (0°/90° 두 방향 중 큰 값)
 *  · rearRoadCapacity() : 건물 뒤쪽 이면도로를 진입 차로로 공유하는 "직각/종렬 직접 진입형"
 *                         필로티 — 코어를 제외한 전폭×깊이 기준 (내부 차로 불필요)
 *                         (사직동 98-13 · 98-8 실증 사례 반영)
 *  · capacity()         : 이면도로 접면이 확인되면 두 배치의 최대값
 *
 * 지형 고도(DEM) 데이터가 없어 앞뒤 땅 높낮이 단차(경사지)는 추정하지 않는다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var STALL_W = 2.5, STALL_D = 5.0, AISLE = 5.6;

  function rectsOverlap(a, b) {
    return a.x0 < b.x1 - 1e-6 && a.x1 > b.x0 + 1e-6 && a.y0 < b.y1 - 1e-6 && a.y1 > b.y0 + 1e-6;
  }
  function polyArea(pts) {
    var a = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = pts[(i + 1) % pts.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return Math.abs(a) / 2;
  }
  function polyPerim(pts) {
    var s = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = pts[(i + 1) % pts.length];
      s += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    return s;
  }
  function polyCentroid(pts) {
    var x = 0, y = 0;
    for (var i = 0; i < pts.length; i++) { x += pts[i][0]; y += pts[i][1]; }
    var n = Math.max(1, pts.length);
    return [x / n, y / n];
  }
  function pointSegDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var len2 = dx * dx + dy * dy;
    var t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function pointToPolyDist(px, py, poly) {
    var best = Infinity;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      var d = pointSegDist(px, py, a[0], a[1], b[0], b[1]);
      if (d < best) best = d;
    }
    return best;
  }
  function roadWidthOf(rd) {
    if (!rd) return 0;
    if (rd.kind === "polygon" && rd.ring && rd.ring.length >= 3) {
      var a = polyArea(rd.ring), per = polyPerim(rd.ring);
      return per > 0 ? (2 * a / per) : 0;
    }
    return Number(rd.width) || Number(rd.width_m) || 0;
  }

  /* 건물 뒤쪽(깊이 0)에서 앞쪽으로 띠(band)를 쌓아 전폭×깊이를 빽빽이 채운다 — 내부 차로 없음.
     띠는 ① 직각(폭 2.5m × 깊이 5.0m) ② 종렬(폭 5.0m × 깊이 2.5m) 두 가지를 섞어 최대값을 고른다.
     코어(계단·EL)는 출입구 반대(앞쪽) 모서리 직사각형으로 보고 겹치는 칸을 뺀다. */
  function bandPacking(a, b, stallW, stallD, coreRect, limit) {
    var memo = {};
    limit = Math.max(1, Math.min(60, Math.round(limit) || 1));
    function bandCells(y0, depth, cellW) {
      var n = 0;
      for (var i = 0; i < 40; i++) {
        var x0 = -a / 2 + i * cellW;
        if (x0 + cellW > a / 2 + 1e-6) break;
        var r = { x0: x0, x1: x0 + cellW, y0: y0, y1: y0 + depth };
        if (coreRect && rectsOverlap(r, coreRect)) continue;
        n += 1;
      }
      return n;
    }
    function bestAt(y0) {
      var key = Math.round(y0 * 100);
      if (memo[key] != null) return memo[key];
      var best = 0;
      if (y0 + stallD <= b + 1e-6) best = Math.max(best, bandCells(y0, stallD, stallW) + bestAt(y0 + stallD));
      if (y0 + stallW <= b + 1e-6) best = Math.max(best, bandCells(y0, stallW, stallD) + bestAt(y0 + stallW));
      memo[key] = best;
      return best;
    }
    /* y 는 후면(-b/2)부터 앞쪽(+b/2)으로 진행 */
    var raw = bestAt(-b / 2);
    return Math.min(limit, raw);
  }

  function PilotisCapacityCalculator(opts) {
    opts = opts || {};
    this.opts = opts;
    this.siteW = Math.max(0, Number(opts.siteWidthM) || 0);
    this.siteD = Math.max(0, Number(opts.siteDepthM) || 0);
    this.footprintM2 = Math.max(0, Number(opts.footprintM2) || 0);
    this.want = Math.max(1, Math.round(Number(opts.want) || 1));
    this.siteGeom = opts.siteGeom || null;
    this.stallW = opts.stallW || STALL_W;
    this.stallD = opts.stallD || STALL_D;
    this.aisle = opts.aisle == null ? AISLE : Number(opts.aisle);
    /* 건축물 발자국 직사각 근사(대지 가로×세로에 바닥면적 비율 확대, 안쪽 0.94 축소) */
    var land = this.siteW * this.siteD;
    if (this.siteW > 0 && this.siteD > 0 && land > 0 && this.footprintM2 > 0) {
      var f = Math.min(0.98, Math.sqrt(this.footprintM2 / land)) * 0.94;
      this.pw = this.siteW * f;
      this.pd = this.siteD * f;
    } else {
      var side = Math.sqrt(Math.max(1, this.footprintM2));
      this.pw = side; this.pd = side;
    }
  }

  /* 기존(자체 완결형) — 내부 차로 5.6m 피치 포함 */
  PilotisCapacityCalculator.prototype.internalCapacity = function () {
    var W = this.stallW, SD = this.stallD, aisle = this.aisle, limit = this.want;
    function capFor(a, b) {
      var pitchX = W + 0.15, pitchY = SD + aisle, best = 0;
      for (var px = 0; px < 2; px++) for (var py = 0; py < 2; py++) {
        var acc = [];
        var x0 = -a / 2 + W / 2 + px * pitchX / 2;
        for (var i = 0; i < 80; i++) {
          var cx = x0 + i * pitchX;
          if (cx + W / 2 > a / 2 + 1e-6) break;
          var y0 = -b / 2 + SD / 2 + py * pitchY / 2;
          for (var j = 0; j < 80; j++) {
            var cy = y0 + j * pitchY;
            if (cy + SD / 2 > b / 2 + 1e-6) break;
            var r = { x0: cx - W / 2, x1: cx + W / 2, y0: cy - SD / 2, y1: cy + SD / 2 };
            var hit = false;
            for (var s = 0; s < acc.length; s++) if (rectsOverlap(r, acc[s])) { hit = true; break; }
            if (hit) continue;
            acc.push(r);
            if (acc.length > best) best = acc.length;
            if (best >= limit) return best;
          }
        }
      }
      return best;
    }
    return Math.max(capFor(this.pw, this.pd), capFor(this.pd, this.pw));
  };

  /* 도로 기하에서 ① 가장 넓은 도로(대로변) 방향 ② 그 반대편(이면도로·후면) 접면 도로를 찾는다 */
  PilotisCapacityCalculator.prototype.detectRearRoad = function (parcelPoly) {
    var geom = this.siteGeom;
    if (!geom || !Array.isArray(parcelPoly) || parcelPoly.length < 3) return null;
    var cen = polyCentroid(parcelPoly);
    var roads = [];
    (geom.roads || []).forEach(function (rd) {
      if (!rd) return;
      var pts = rd.kind === "polygon" ? rd.ring : rd.path;
      var w = roadWidthOf(rd);
      if (!pts || pts.length < 2 || !(w > 0)) return;
      roads.push({ rd: rd, pts: pts, width: w, name: rd.name || "" });
    });
    if (!roads.length) {
      (geom.roadLines || []).forEach(function (ln) {
        if (!ln || !Array.isArray(ln.path) || ln.path.length < 2) return;
        var w = Number(ln.width) || Number(ln.width_m) || 0;
        if (w > 0) roads.push({ rd: ln, pts: ln.path, width: w, name: ln.name || "" });
      });
    }
    if (!roads.length) return null;
    /* 각 도로가 어느 필지 변에 접하는지(가장 가까운 변) → 그 변의 바깥쪽 법선을 도로 방향으로 쓴다.
       (중심→코너 방향을 쓰면 길쭉한 필지에서 대로·이면도로가 같은 부호가 되는 문제가 있어 변 법선 기준으로 판정) */
    var nV = parcelPoly.length;
    function outwardNormalOfEdge(ei) {
      var a = parcelPoly[ei], b = parcelPoly[(ei + 1) % nV];
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      var ex = b[0] - a[0], ey = b[1] - a[1];
      var nx = ey, ny = -ex;
      var nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      if ((mx - cen[0]) * nx + (my - cen[1]) * ny < 0) { nx = -nx; ny = -ny; }
      return [nx, ny];
    }
    var infos = roads.map(function (r) {
      /* 도로 점들 → 각 필지 변까지 거리 합이 가장 작은 변을 접면 변으로 본다
         (도로 양 끝점이 코너에 걸려 최소거리만 쓰면 엉뚱한 변이 잡히는 문제 방지) */
      var edgeDist = Infinity, edgeIdx = -1;
      for (var ei = 0; ei < nV; ei++) {
        var a = parcelPoly[ei], b = parcelPoly[(ei + 1) % nV];
        var sum = 0, minD = Infinity;
        for (var pi = 0; pi < r.pts.length; pi++) {
          var d = pointSegDist(r.pts[pi][0], r.pts[pi][1], a[0], a[1], b[0], b[1]);
          sum += d; if (d < minD) minD = d;
        }
        var avg = sum / Math.max(1, r.pts.length);
        if (avg < edgeDist) { edgeDist = avg; edgeIdx = ei; }
      }
      var dir = edgeIdx >= 0 ? outwardNormalOfEdge(edgeIdx) : [0, 0];
      return { r: r, dir: dir, edgeIdx: edgeIdx, edgeDist: edgeDist };
    });
    /* 대로변 = 폭이 가장 넓은 접면 도로 */
    var main = infos.slice().sort(function (a, b) { return b.r.width - a.r.width; })[0];
    var mainDir = main ? main.dir : null;
    /* 뒤쪽 이면도로 = 접면(경계에서 10m 이내) + 대로변 반대편(dot < 0.2) + 가장자리 도로 폭 2~14m */
    var rear = null;
    if (mainDir) {
      infos.forEach(function (info) {
        if (info === main) return;
        if (!(info.edgeDist <= 10)) return;
        var dot = info.dir[0] * mainDir[0] + info.dir[1] * mainDir[1];
        if (dot < 0.2) {
          if (!rear || info.r.width > rear.r.width) rear = info;
        }
      });
    }
    return { main: main || null, rear: rear || null };
  };

  /* 뒤쪽 이면도로 직접 진입형 — 도로를 진입 차로로 공유(내부 차로 없음), 코어 제외 전폭×깊이 */
  PilotisCapacityCalculator.prototype.rearRoadCapacity = function (parcelPoly) {
    var found = this.detectRearRoad(parcelPoly);
    if (!found || !found.rear) return { count: 0, ok: false, rear: null };
    var a = this.pw, b = this.pd;
    /* 코어(계단·EL)는 출입구 반대(앞쪽) 모서리에 있는 것으로 보고 직각 배치에서 코어 자리를 뺀다 */
    var cw = Math.max(2.2, Math.min(4.8, Math.min(a, b) * 0.26));
    var cd = Math.max(2.2, Math.min(4.2, Math.min(a, b) * 0.30));
    /* 후면(깊이 0)에서 앞쪽으로 5m 깊이 주차칸 · 폭은 전폭 */
    var coreFront = { x0: a / 2 - cw, x1: a / 2, y0: b / 2 - cd, y1: b / 2 };
    var count = bandPacking(a, b, this.stallW, this.stallD, coreFront, this.want);
    return {
      count: count, ok: count > 0, rear: found.rear, main: found.main,
      layout: "perp_parallel_mix",
      roadName: found.rear.r.name || "", roadWidthM: Math.round(found.rear.r.width * 10) / 10,
    };
  };

  PilotisCapacityCalculator.prototype.capacity = function (parcelPoly) {
    var internal = this.internalCapacity();
    var rear = null;
    try { rear = this.rearRoadCapacity(parcelPoly); } catch (e) { rear = null; }
    var rearCount = rear && rear.ok ? rear.count : 0;
    return Math.max(internal, rearCount);
  };

  PilotisCapacityCalculator.prototype.details = function (parcelPoly) {
    var internal = this.internalCapacity();
    var rear = null;
    try { rear = this.rearRoadCapacity(parcelPoly); } catch (e) { rear = null; }
    var rearCount = rear && rear.ok ? rear.count : 0;
    return {
      internal: internal, rear: rearCount, rearInfo: rear,
      count: Math.max(internal, rearCount),
      mode: rearCount > internal ? "rear_alley" : "internal",
    };
  };

  root.PilotisCapacityCalculator = PilotisCapacityCalculator;
  if (root.BibiShared) root.BibiShared.PilotisCapacityCalculator = PilotisCapacityCalculator;
  if (typeof module !== "undefined" && module.exports) module.exports = PilotisCapacityCalculator;
})(typeof window !== "undefined" ? window : this);
