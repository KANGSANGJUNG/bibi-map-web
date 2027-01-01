/* ═══════════════════════════════════════════════════════════════════════════
 * modules/pilotis_capacity.js — [2026.12.31.6] .52 13번 · [2027.01.01.9] .75 HybridParking 추가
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

  /* ══ [2026.12.31.11] .57 — 부분 필로티(앞쪽 1층 상가 + 뒤쪽 필로티 주차장) 배치 — 단일 출처 ═════════════════
     전면 대로변과 후면 이면도로가 모두 확인되는 필로티 신축(상가/상가주택 등 1층 상가 가능 용도)에서
       ① 법정 주차 대수를 뒤쪽 띠(이면도로 직접 진입 · 진출입 통로 없음)에 건물 벽면 직각(0°/90°)으로 배치하고
       ② 남는 앞쪽(대로변) 면적은 1층 상가로 돌려준다.
     → calcRebuild(1층 상가 수익) · 3D 조감도 · 3D 층별 컷어웨이가 모두 이 helper 하나만 쓴다(DRY).
     반환: { applies, required, stallCount, stalls[], ang, depthM, widthM, frontDepthM,
             frontShopPoly, rearPilotisPoly, columnPoints, frontShopAreaM2, rearPilotisAreaM2, ... } */
  function _geom() {
    var SPP = root.SitePlacementPlanner;
    return (SPP && SPP.Geom) ? SPP.Geom : null;
  }
  function _round1(v) { return Math.round(Number(v) * 10) / 10; }
  function _round2(v) { return Math.round(Number(v) * 100) / 100; }
  /* ══ [2026.12.31.13] .59 6번 — RC 필로티 구조 기둥 대칭 그리드(단일 출처) ══
     · 한국 RC 필로티 실무: 주차 2대 단위(약 5.3~6.0m) 간격 — 양 끝 모서리 + 주차칸 사이 경계선
       (주차칸 한가운데를 피한다). 앞쪽 경계선(상가/필로티 분할선) ↔ 뒤쪽 이면도로 변을 같은 u 격자로 대칭 배치.
     · 꼭짓점 판정 허용오차 COL_TOL 0.05m (기존 1e-6 때문에 회전 필지 꼭짓점 1개가 누락되던 버그 수정) */
  var COL_TOL = 0.05, COL_MAX_SPACING = 6.0;
  function _columnGridUs(uMin, uMax, stalls, fr) {
    var us = (stalls || []).map(function (s) { return s.cx * fr.u[0] + s.cy * fr.u[1]; }).sort(function (a, b) { return a - b; });
    var cols = [uMin];
    /* 주차 2대 단위 경계 — us[1]|us[2], us[3]|us[4] … 사이 중간선(주차칸 중심이 아님) */
    for (var i = 2; i < us.length; i += 2) {
      var b = (us[i - 1] + us[i]) / 2;
      if (b - cols[cols.length - 1] > 0.5 && uMax - b > 0.5) cols.push(b);
    }
    cols.push(uMax);
    /* 간격이 6.0m를 넘는 구간은 주차칸 경계에 맞춰 보강 */
    var out = [cols[0]];
    for (var k = 1; k < cols.length; k++) {
      var a = out[out.length - 1], c = cols[k], span = c - a;
      if (span > COL_MAX_SPACING + COL_TOL) {
        var n = Math.ceil(span / COL_MAX_SPACING);
        for (var q = 1; q < n; q++) {
          var ideal = a + span * q / n, best = ideal, bd = 1e9;
          for (var j = 1; j < us.length; j++) {
            var cb = (us[j - 1] + us[j]) / 2;
            if (cb <= a + 0.5 || cb >= c - 0.5) continue;
            var dd = Math.abs(cb - ideal);
            if (dd < bd) { bd = dd; best = cb; }
          }
          out.push(best);
        }
      }
      out.push(c);
    }
    return out;
  }
  /* 로컬 (u,v) 프레임 — u = 건물 벽면 방향(도로와 직각에 가까운 쪽), v = 전면(대로변) 방향(+v 가 앞쪽) */
  function _partialFrame(foot, front) {
    var G = _geom();
    var a0 = G ? G.dominantEdgeAngle(foot) : 0;
    var u = [Math.cos(a0), Math.sin(a0)];
    var fx = Number(front && front[0]) || 0, fy = Number(front && front[1]) || -1;
    var perp = [-u[1], u[0]];
    if (Math.abs(u[0] * fx + u[1] * fy) > Math.abs(perp[0] * fx + perp[1] * fy)) u = perp;
    var v = [-u[1], u[0]];
    if (v[0] * fx + v[1] * fy < 0) { v = [-v[0], -v[1]]; u = [-u[0], -u[1]]; }
    return { ang: Math.atan2(u[1], u[0]), u: u, v: v };
  }
  function _toLocal(pts, fr) {
    return (pts || []).map(function (p) { return [p[0] * fr.u[0] + p[1] * fr.u[1], p[0] * fr.v[0] + p[1] * fr.v[1]]; });
  }
  function _toWorld(lp, fr) {
    return (lp || []).map(function (p) { return [p[0] * fr.u[0] + p[1] * fr.v[0], p[0] * fr.u[1] + p[1] * fr.v[1]]; });
  }
  /* Sutherland–Hodgman — 로컬 v 기준 반평면 자르기(keepBelow: v <= lim / false: v >= lim) */
  function _clipLocalV(lp, lim, keepBelow) {
    var out = [];
    var eps = 1e-9;
    var inside = function (p) { return keepBelow ? p[1] <= lim + eps : p[1] >= lim - eps; };
    for (var i = 0; i < lp.length; i++) {
      var a = lp[i], b = lp[(i + 1) % lp.length];
      var ain = inside(a), bin = inside(b);
      if (ain) out.push([a[0], a[1]]);
      if (ain !== bin) {
        var dv = b[1] - a[1];
        var t = Math.abs(dv) < 1e-12 ? 0 : (lim - a[1]) / dv;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        out.push([a[0] + (b[0] - a[0]) * t, lim]);
      }
    }
    var dedup = [];
    for (var k = 0; k < out.length; k++) {
      var p = out[k], q = dedup[dedup.length - 1];
      if (!q || Math.abs(p[0] - q[0]) > 1e-7 || Math.abs(p[1] - q[1]) > 1e-7) dedup.push(p);
    }
    if (dedup.length > 1) {
      var f = dedup[0], l = dedup[dedup.length - 1];
      if (Math.abs(f[0] - l[0]) < 1e-7 && Math.abs(f[1] - l[1]) < 1e-7) dedup.pop();
    }
    return dedup.length >= 3 ? dedup : [];
  }
  function _areaOfLocal(lp) {
    var s = 0;
    for (var i = 0; i < (lp || []).length; i++) { var a = lp[i], b = lp[(i + 1) % lp.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }
  /* 띠(band) 최소 깊이 탐색 — 뒤쪽에서부터 직각(2.5m 폭 × 5.0m 깊이) · 종렬(5.0m 폭 × 2.5m 깊이) 띠를 섞어
     법정 N대를 넣는 최소 깊이 조합을 고른다(이면도로 직접 진입이라 내부 차로 없음). maxDepth 를 주면 그 깊이까지만 쓴다. */
  function _bandPlan(W, stallW, stallD, required, maxDepth) {
    var gap = 0.15, eps = 1e-9;
    var nPerp = Math.max(0, Math.floor((W + gap + eps) / (stallW + gap)));
    var nPar = Math.max(0, Math.floor((W + gap + eps) / (stallD + gap)));
    var cands = [];
    if (nPerp > 0) cands.push({ bands: ["perp"], depth: stallD, count: nPerp });
    if (nPar > 0) cands.push({ bands: ["par"], depth: stallW, count: nPar });
    if (nPerp > 0 && nPar > 0) {
      cands.push({ bands: ["perp", "par"], depth: stallD + stallW, count: nPerp + nPar });
      cands.push({ bands: ["par", "perp"], depth: stallW + stallD, count: nPerp + nPar });
    }
    if (nPerp > 0) cands.push({ bands: ["perp", "perp"], depth: stallD * 2, count: nPerp * 2 });
    if (nPerp > 0 && nPar > 0) cands.push({ bands: ["perp", "perp", "par"], depth: stallD * 2 + stallW, count: nPerp * 2 + nPar });
    if (nPar > 0) cands.push({ bands: ["par", "par"], depth: stallW * 2, count: nPar * 2 });
    var ok = cands.filter(function (c) { return c.count >= required && (!(maxDepth > 0) || c.depth <= maxDepth + 1e-9); });
    if (!ok.length) return null;
    ok.sort(function (a, b) { return (a.depth - b.depth) || (a.bands.length - b.bands.length); });
    return ok[0];
  }
  /* 띠 배치 실행 헬퍼 — 앞 상가/뒤 필로티 분할(partialLayout)과 전체 필로티(pilotisLayout)가 같은 코드를 쓴다 */
  /* [2026.12.31.12] .58 8번 — maxCount(법정 대수)를 주면 plan.count 가 더 커도 법정 대수까지만 배치한다
     → 상단 배지 · 툴팁 · 1층 배지 · 3D · 사업비가 전부 같은 단일 주차대수를 표시한다 */
  function _runBands(fr, lp, W, plan, stallW, stallD, maxCount) {
    var gap = 0.15;
    var uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    lp.forEach(function (p) { if (p[0] < uMin) uMin = p[0]; if (p[0] > uMax) uMax = p[0]; if (p[1] < vMin) vMin = p[1]; if (p[1] > vMax) vMax = p[1]; });
    var stalls = [], bandsOut = [], vCur = vMin;
    var limit = Number(maxCount) > 0 ? Math.min(plan.count, Math.round(Number(maxCount))) : plan.count;
    var remaining = Math.max(1, limit);
    for (var bi = 0; bi < plan.bands.length && remaining > 0; bi++) {
      var kind = plan.bands[bi];
      var cellW = kind === "perp" ? stallW : stallD;
      var cellD = kind === "perp" ? stallD : stallW;
      var nFit = Math.max(0, Math.floor((W + gap + 1e-9) / (cellW + gap)));
      var nUse = Math.min(nFit, remaining);
      if (nUse > 0) {
        var totalW = nUse * cellW + (nUse - 1) * gap;
        var uFirst = (uMin + uMax) / 2 - totalW / 2 + cellW / 2;
        var vBand = vCur + cellD / 2;
        for (var si = 0; si < nUse; si++) {
          var uC = uFirst + si * (cellW + gap);
          var cx = uC * fr.u[0] + vBand * fr.v[0], cy = uC * fr.u[1] + vBand * fr.v[1];
          stalls.push({ cx: cx, cy: cy, ang: fr.ang, w: cellW, d: cellD, band: kind });
        }
        bandsOut.push({ kind: kind, v0: _round1(vCur), v1: _round1(vCur + cellD), count: nUse });
        remaining -= nUse;
      }
      vCur += cellD;
    }
    return { stalls: stalls, bands: bandsOut, uMin: uMin, uMax: uMax, vMin: vMin, vMax: vMax };
  }

  /* 전체 필로티(1층 전부 주차) — 뒤쪽 벽에서 띠를 깔고, 내부 차로(5.6m)를 띰
     · directEntry(뒤쪽 이면도로를 진입 차로로 공유)면 차로 없이 발자국 깊이까지
     · 아니면(전면 진입) 깊이 − 차로(5.6m)까지만 깔아 실제로 돌 수 있는 배치만 보여 준다 */
  PilotisCapacityCalculator.prototype.bandLayout = function (footPoly, opts) {
    opts = opts || {};
    var required = Math.max(1, Math.round(Number(opts.required) || 0));
    var foot = Array.isArray(footPoly) ? footPoly : [];
    if (foot.length < 3) return null;
    var front = opts.front || [0, -1];
    var fr = _partialFrame(foot, front);
    var lp = _toLocal(foot, fr);
    var uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    lp.forEach(function (p) { if (p[0] < uMin) uMin = p[0]; if (p[0] > uMax) uMax = p[0]; if (p[1] < vMin) vMin = p[1]; if (p[1] > vMax) vMax = p[1]; });
    var W = uMax - uMin, D = vMax - vMin;
    var aisle = opts.directEntry ? 0 : (opts.aisle == null ? this.aisle : Number(opts.aisle));
    var maxDepth = Math.max(0, D - aisle);
    var plan = _bandPlan(W, this.stallW, this.stallD, required, maxDepth);
    if (!plan) return null;
    var run = _runBands(fr, lp, W, plan, this.stallW, this.stallD, required);
    if (!run.stalls.length) return null;
    return { applies: true, required: required, stallCount: run.stalls.length, stalls: run.stalls, bands: run.bands,
      ang: fr.ang, u: fr.u, v: fr.v, depthM: _round1(plan.depth), widthM: _round1(W), footDepthM: _round1(D),
      aisleM: _round1(aisle), directEntry: !!opts.directEntry, reason: "주차 " + run.stalls.length + "대 · 벽면 직각 · 깊이 " + _round1(plan.depth) + "m" + (aisle > 0 ? " + 차로 " + _round1(aisle) + "m" : "") };
  };

  /* footPoly 안에 부분 필로티 배치 — 3D 조감도(foot) · 3D 층별 컷어웨이(층 폴리곤) · calcRebuild 공용 */
  PilotisCapacityCalculator.prototype.partialLayout = function (footPoly, opts) {
    opts = opts || {};
    var requiredRaw = Math.round(Number(opts.required) || 0);
    var required = Math.max(1, requiredRaw);
    var foot = Array.isArray(footPoly) ? footPoly : [];
    var geom = this.siteGeom;
    var parcel = (Array.isArray(opts.parcelPoly) && opts.parcelPoly.length >= 3) ? opts.parcelPoly : ((geom && geom.parcelPoly) || null);
    if (foot.length < 3 || !parcel) return { applies: false, required: required, reason: "필지·건축물 발자국 없음" };
    if (!(requiredRaw > 0)) return { applies: false, required: 0, reason: "법정 주차대수 0대 — 필로티 불필요" };
    var found = null;
    try { found = this.detectRearRoad(parcel); } catch (e) { found = null; }
    if (!found || !found.main || !found.rear) {
      return { applies: false, required: required, reason: "뒤쪽 이면도로 미확인 — 전체 필로티 유지" };
    }
    var fr = _partialFrame(foot, found.main.dir);
    var lp = _toLocal(foot, fr);
    var uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    lp.forEach(function (p) { if (p[0] < uMin) uMin = p[0]; if (p[0] > uMax) uMax = p[0]; if (p[1] < vMin) vMin = p[1]; if (p[1] > vMax) vMax = p[1]; });
    var W = uMax - uMin, D = vMax - vMin;
    var footArea = _areaOfLocal(lp);
    var plan = _bandPlan(W, this.stallW, this.stallD, required);
    if (!plan) return { applies: false, required: required, reason: "뒤쪽 필로티 띠 폭 부족 — 직각 1열 최대 " + Math.max(0, Math.floor((W + 0.15) / (this.stallW + 0.15))) + "대" };
    var depth = plan.depth;
    var frontDepth = D - depth;
    var splitV = vMin + depth;
    var rearLp = _clipLocalV(lp, splitV, true);
    var frontLp = _clipLocalV(lp, splitV, false);
    var rearArea = _areaOfLocal(rearLp), frontArea = _areaOfLocal(frontLp);
    /* 앞쪽 1층 상가로 쓸 실질 깊이·면적이 없으면 전체 필로티 유지 */
    var minShopDepth = Number(opts.minShopDepthM) > 0 ? Number(opts.minShopDepthM) : 3.0;
    if (!(frontDepth >= minShopDepth && frontArea >= Math.max(10, footArea * 0.15))) {
      return { applies: false, required: required, reason: "앞쪽 상가 깊이 " + _round1(Math.max(0, frontDepth)) + "m 부족 — 전체 필로티 유지" };
    }
    /* 주차칸 — 뒤쪽 띠부터 직각(폭 2.5 × 깊이 5.0) / 종렬(폭 5.0 × 깊이 2.5) 순서로 패킹, 벽면 각도 정렬
       (이면도로를 진입 차로로 공유하므로 내부 차로 없음 — bandLayout/_runBands 공통 코드) */
    var run = _runBands(fr, lp, W, plan, this.stallW, this.stallD, requiredRaw);
    var stalls = run.stalls, bandsOut = run.bands;
    if (!stalls.length) return { applies: false, required: required, reason: "뒤쪽 주차칸 배치 실패" };
    /* 구조 기둥 — 뒤쪽 띠 외곽 모서리 + 상가/필로티 경계선(분할선) */
    var colPts = [], seen = [];
    function addCol(u, v) {
      var p = [u * fr.u[0] + v * fr.v[0], u * fr.u[1] + v * fr.v[1]];
      for (var i = 0; i < seen.length; i++) if (Math.hypot(seen[i][0] - p[0], seen[i][1] - p[1]) < 0.6) return;
      seen.push(p); colPts.push(p);
    }
    /* [2026.12.31.13] .59 6번 — 앞쪽 경계선 ↔ 뒤쪽 이면도로 변 대칭 기둥 그리드(허용오차 COL_TOL 0.05m) */
    var boundaryU = [], rearU = [];
    rearLp.forEach(function (p) {
      if (Math.abs(p[1] - splitV) <= COL_TOL) boundaryU.push(p[0]);
    });
    /* 뒤쪽 이면도로 변 = 뒷쪽(최소 v)에 놓인 꼭지 간 선 — 미세하게 기울어진 변도 꼭짓점(선 거리 ≤ COL_TOL 0.05m)으로 판정
       (기존: |v-vMin| < 1e-6 으로 한 꼭짓점만 잡혀 기둥 1개가 누락되던 버그) */
    var rearEdge = null;
    for (var rei = 0; rei < rearLp.length; rei++) {
      var rpa = rearLp[rei], rpb = rearLp[(rei + 1) % rearLp.length];
      var rmV = (rpa[1] + rpb[1]) / 2;
      if (!rearEdge || rmV < rearEdge.midV) rearEdge = { a: rpa, b: rpb, midV: rmV };
    }
    if (rearEdge) {
      var eax = rearEdge.a[0], eay = rearEdge.a[1], ebx = rearEdge.b[0], eby = rearEdge.b[1];
      var elen = Math.hypot(ebx - eax, eby - eay) || 1;
      rearLp.forEach(function (p) {
        var dist = Math.abs((ebx - eax) * (eay - p[1]) - (eax - p[0]) * (eby - eay)) / elen;
        if (dist <= COL_TOL) rearU.push(p[0]);
      });
    }
    boundaryU.sort(function (a, b) { return a - b; });
    rearU.sort(function (a, b) { return a - b; });
    var colGrid = { front: [], rear: [] };
    if (boundaryU.length >= 2) {
      colGrid.front = _columnGridUs(boundaryU[0], boundaryU[boundaryU.length - 1], stalls, fr);
      colGrid.front.forEach(function (u) { addCol(u, splitV); });
    }
    if (rearU.length >= 2) {
      colGrid.rear = _columnGridUs(rearU[0], rearU[rearU.length - 1], stalls, fr);
      colGrid.rear.forEach(function (u) { addCol(u, vMin + 0.35); });
    }
    var frontShopPoly = _toWorld(frontLp, fr), rearPilotisPoly = _toWorld(rearLp, fr);
    return {
      applies: true, required: required, stallCount: stalls.length, stalls: stalls,
      ang: fr.ang, u: fr.u, v: fr.v, bands: bandsOut,
      depthM: _round1(depth), widthM: _round1(W), footDepthM: _round1(D), frontDepthM: _round1(frontDepth), splitV: _round1(splitV),
      frontShopPoly: frontShopPoly, rearPilotisPoly: rearPilotisPoly, columnPoints: colPts, columnGrid: colGrid,
      frontShopAreaM2: _round1(frontArea), rearPilotisAreaM2: _round1(rearArea), footprintAreaM2: _round1(footArea),
      frontShopRatio: footArea > 0 ? _round2(frontArea / footArea) : 0,
      mainRoad: { name: (found.main.r && found.main.r.name) || "대로변", widthM: _round1(found.main.r && found.main.r.width) },
      rearRoad: { name: (found.rear.r && found.rear.r.name) || "이면도로", widthM: _round1(found.rear.r && found.rear.r.width) },
      reason: "앞 상가 " + _round1(frontArea) + "㎡ + 뒤 필로티 주차 " + stalls.length + "대(깊이 " + _round1(depth) + "m · 이면도로 직접 진입)",
    };
  };

  root.PilotisCapacityCalculator = PilotisCapacityCalculator;
  if (root.BibiShared) root.BibiShared.PilotisCapacityCalculator = PilotisCapacityCalculator;

  /* ═══════════════════════════════════════════════════════════════════════════
   * HybridParking — [2027.01.01.9] .75 1번
   *
   * 1층 필로티 + 옥외 자주식 혼합 주차 공통 헬퍼 (다세대 · 다가구 · 상가주택 공용)
   *
   *  · 필로티 실배치 용량(건물 발자국 안)과 옥외 자주식 실배치 용량(발자국 밖 잔여 마당,
   *    일조·대지 안의 공지·차로 제외)은 서로 겹치지 않는다 → 겹치는 면적 이중 계산 없음.
   *  · 법정 K대를 필로티(1층)부터 채우고 남는 대수만 옥외 마당에 배치한다(pilotis + outdoor = K).
   *  · 옥외 단독·필로티 단독으로 각각 부족하고, 두 용량의 합이 K 이상일 때만 성립한다.
   *    잔여 마당이 없어 옥외 0대인 필지는 성립하지 않는다(필로티만) — 가짜 옥외 대수 금지.
   * ═══════════════════════════════════════════════════════════════════════════ */
  var HybridParking = {
    MODE: "hybrid",
    LABEL: "필로티+옥외 자주식",
    /* 필로티(1층) + 옥외 마당 — 필로티가 있는 모드인지(층수·용적률·1층 용도 처리를 공유) */
    isPilotisLike: function (mode) { return mode === "pilotis" || mode === "hybrid"; },
    /* 배지·3D 칩 표기: `필로티 N대 + 옥외 M대` */
    label: function (pilotisCount, outdoorCount) {
      return "필로티 " + Math.round(Number(pilotisCount) || 0) + "대 + 옥외 " + Math.round(Number(outdoorCount) || 0) + "대";
    },
    /* 법정 K대 → 필로티 우선 배치 → 남는 대수 옥외. 반환: { ok, legal, pilotis, outdoor, pilotisCap, outdoorCap, totalCap, short } */
    allocate: function (legalCount, pilotisCap, outdoorCap) {
      var k = Math.max(0, Math.round(Number(legalCount) || 0));
      var pc = Math.max(0, Math.round(Number(pilotisCap) || 0));
      var oc = Math.max(0, Math.round(Number(outdoorCap) || 0));
      var p = Math.min(pc, k);
      var o = Math.min(oc, Math.max(0, k - p));
      return { ok: k > 0 && p > 0 && o > 0 && (p + o) >= k, legal: k, pilotis: p, outdoor: o,
        pilotisCap: pc, outdoorCap: oc, totalCap: pc + oc, short: Math.max(0, k - p - o) };
    },
    summary: function (alloc) {
      if (!alloc) return "";
      return "법정 " + (Number(alloc.legal) || 0) + "대 · " + HybridParking.label(alloc.pilotis, alloc.outdoor);
    },
  };
  root.HybridParking = HybridParking;
  if (root.BibiShared) root.BibiShared.HybridParking = HybridParking;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = PilotisCapacityCalculator;
    module.exports.HybridParking = HybridParking;
  }
})(typeof window !== "undefined" ? window : this);
