/* ═══════════════════════════════════════════════════════════════════════════
 * modules/site_placement_planner.js — [2026.12.31.7] .53 7번 공통 모듈
 *
 * SitePlacementPlanner — 신축 3D 배치 정석화(법정 이격 → 정북일조권 우선 남측 배치 → 북측 마당 주차)
 *
 *   1) 법정 최소 경계 이격선 (법제처 law.go.kr 원문 확인 · 2026-12-31)
 *      · 인접 대지경계선·건축선 공지 최저 0.5m(조례 미확인 시) — 사법 조항 인용 없음
 *      · 「건축법」 제58조 · 「건축법 시행령」 제80조의2 [별표 2] (시행 2026.11.12)
 *        대지 안의 공지 — 지자체 건축조례가 정하는 거리(별표 2 범위 0.5m~6m) 이상
 *        → 조례 미확인 시 최소 0.5m 기본값 + 안내 문구
 *   2) 정북일조권 적용 지역(전용주거·일반주거)은 건물 발자국을 정북방향 인접대지에서
 *      최대한 멀리(남측 경계 + 이격선) 배치 → 「건축법」 제61조 제1항(2026.11.12 시행)
 *      10~17m → 5m 후퇴 구간의 상층부 손실을 최소화한다.
 *   3) 남겨진 실제 마당 형상(가로×세로)에 2.5m×5.0m 주차칸을 실제로 채워 보고
 *      법정 대수가 다 들어가면 `옥외 자주식`, 안 들어가면 deck_ui 가 필로티 → 기계식 → 지하로 전환한다.
 *
 *   var planner = new SitePlacementPlanner({ parcel, footprintArea, zone, heightM, roads });
 *   var plan = planner.plan();          // { foot, northGap, southGap, daylightRequiredM, rules[], note }
 *   var fit  = planner.outdoorLayout(requiredCount);   // { count, fits, stalls[], kind }
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var BUILDING_LAW = "「건축법」 제58조 · 시행령 제80조의2 [별표 2](시행 2026.11.12)";
  var DAYLIGHT_LAW = "「건축법」 제61조 제1항(시행 2026.11.12 · 법률 제21880호)";
  var NOTICE_MIN_M = 0.5;
  var CIVIL_MIN_M = 0.5; /* 공지 최저값(호환용) */
  var STALL_W = 2.5, STALL_D = 5.0, AISLE = 5.6, STALL_GAP = 0.15;

  /* ── 기하 헬퍼 (단일 출처 — deck_ui · 모듈 공용) ───────────────────────── */
  function polyArea(pts) {
    var s = 0;
    for (var i = 0; i < (pts || []).length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) / 2;
  }
  function polyCentroid(pts) {
    var x = 0, y = 0, n = (pts || []).length || 1;
    for (var i = 0; i < (pts || []).length; i++) { x += pts[i][0]; y += pts[i][1]; }
    return [x / n, y / n];
  }
  function polyBBox(poly) {
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    (poly || []).forEach(function (p) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
  }
  function scalePoly(pts, about, factor) {
    return (pts || []).map(function (p) { return [about[0] + (p[0] - about[0]) * factor, about[1] + (p[1] - about[1]) * factor]; });
  }
  function shiftPoly(pts, dx, dy) { return (pts || []).map(function (p) { return [p[0] + dx, p[1] + dy]; }); }
  function pointInPoly(x, y, poly) {
    var inside = false;
    for (var i = 0, j = (poly || []).length - 1; i < (poly || []).length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function rectCorners(cx, cy, ang, w, d) {
    var c = Math.cos(ang), s = Math.sin(ang), hw = w / 2, hd = d / 2;
    return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (p) { return [cx + p[0] * c - p[1] * s, cy + p[0] * s + p[1] * c]; });
  }
  function rectHitsPoly(cx, cy, ang, w, d, poly) {
    var cs = rectCorners(cx, cy, ang, w, d);
    for (var i = 0; i < cs.length; i++) if (pointInPoly(cs[i][0], cs[i][1], poly)) return true;
    var c = Math.cos(-ang), s = Math.sin(-ang);
    for (var j = 0; j < (poly || []).length; j++) {
      var dx = poly[j][0] - cx, dy = poly[j][1] - cy;
      var lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= d / 2) return true;
    }
    return false;
  }
  function obbOverlap(a, b) {
    var axes = [a.ang, a.ang + Math.PI / 2, b.ang, b.ang + Math.PI / 2];
    var ca = rectCorners(a.cx, a.cy, a.ang, a.w, a.d), cb = rectCorners(b.cx, b.cy, b.ang, b.w, b.d);
    for (var i = 0; i < axes.length; i++) {
      var ax0 = Math.cos(axes[i]), ax1 = Math.sin(axes[i]);
      var amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity, k, v;
      for (k = 0; k < 4; k++) { v = ca[k][0] * ax0 + ca[k][1] * ax1; if (v < amin) amin = v; if (v > amax) amax = v; }
      for (k = 0; k < 4; k++) { v = cb[k][0] * ax0 + cb[k][1] * ax1; if (v < bmin) bmin = v; if (v > bmax) bmax = v; }
      if (amax <= bmin + 1e-4 || bmax <= amin + 1e-4) return false;
    }
    return true;
  }
  function pointSegDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    var t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function pointToPolyDist(px, py, poly) {
    var best = Infinity;
    for (var i = 0; i < (poly || []).length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      var d = pointSegDist(px, py, a[0], a[1], b[0], b[1]);
      if (d < best) best = d;
    }
    return best;
  }
  /* [2026.12.31.9] .55 핫픽스 — 정북일조권 사선제한 클리핑(단일 출처)
     poly 를 북측 기준선 y = maxY 이남(p[1] <= maxY)으로 자른다 — Sutherland–Hodgman.
     deck_ui 의 층별 슬라브 후퇴(rebuildSlabPolys) · 3D 층별 컷어웨이(floorPolyForRow)가 공용. */
  function clipPolyNorth(poly, maxY) {
    var pts = Array.isArray(poly) ? poly : [];
    if (pts.length < 3) return pts.map(function (p) { return [p[0], p[1]]; });
    var lim = Number(maxY);
    if (!isFinite(lim)) return pts.map(function (p) { return [p[0], p[1]]; });
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var ain = a[1] <= lim, bin = b[1] <= lim;
      if (ain) out.push([a[0], a[1]]);
      if (ain !== bin) {
        var dy = b[1] - a[1];
        var t = Math.abs(dy) < 1e-12 ? 0 : (lim - a[1]) / dy;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        out.push([a[0] + (b[0] - a[0]) * t, lim]);
      }
    }
    /* 연속 중복 꼭짓점 제거(닫힌 중복 포함) */
    var dedup = [];
    for (var k = 0; k < out.length; k++) {
      var p = out[k], q = dedup[dedup.length - 1];
      if (!q || Math.abs(p[0] - q[0]) > 1e-9 || Math.abs(p[1] - q[1]) > 1e-9) dedup.push(p);
    }
    if (dedup.length > 1) {
      var f = dedup[0], l = dedup[dedup.length - 1];
      if (Math.abs(f[0] - l[0]) < 1e-9 && Math.abs(f[1] - l[1]) < 1e-9) dedup.pop();
    }
    return dedup;
  }
  /* [2026.12.31.11] .57 — 건물 발자국(foot)의 가장 긴 변 방향 각도(rad · (-π/2, π/2] 정규화)
     주차칸을 건물 벽면에 직각(0°/90°)으로 정렬할 때의 기준 각도 — 3D 조감도·3D 층별 컷어웨이·부분 필로티 공용(단일 출처).
     도로 방향(front 벡터)을 쓰면 벽면과 어긋나 주차칸이 대각선으로 돌아가던 문제를 없앤다. */
  function dominantEdgeAngle(poly) {
    var pts = Array.isArray(poly) ? poly : [];
    var best = 0, bestLen = -1;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
      if (len2 > bestLen) { bestLen = len2; best = Math.atan2(dy, dx); }
    }
    while (best > Math.PI / 2) best -= Math.PI;
    while (best < -Math.PI / 2) best += Math.PI;
    return best;
  }
  /* [2026.12.31.11] .57 — 주차칸 실배치 정렬 수정
     · 면적 폴리곤(areaPoly)의 실제 꼭짓점으로 u(벽면 방향)·v(벽면 직각) 범위를 구한다(예전 회전 필지의 축 고정 bbox → 대각선 이탈·수용량 손실).
     · 칸 폭(2.5m)은 u 방향으로 0.15m 간격 연속(피치 W+GAP), 깊이(5.0m)는 v 방향으로 차로 5.6m 포함 행 피치(D+aisle).
     · ang / ang+90° 두 방향 중 더 많이 들어가는 쪽을 고른다 → 건물 벽면 직각(0°/90°).
     → 옥외 자주식(자체 차로형)·필로티 내부 배치 공용 (deck_ui stallsInside 위임 대상) */
  function packStalls(areaPoly, blockedPoly, ang, maxCount, opts) {
    opts = opts || {};
    var W = Number(opts.stallW) || STALL_W, D = Number(opts.stallD) || STALL_D;
    var aisle = opts.aisle == null ? AISLE : Number(opts.aisle);
    var pts = Array.isArray(areaPoly) ? areaPoly : [];
    if (pts.length < 3) return [];
    var pitchU = W + STALL_GAP, pitchV = D + aisle;
    var maxNeed = Math.max(1, Math.round(Number(maxCount) || 1));
    var bCen = (blockedPoly && blockedPoly.length >= 3) ? polyCentroid(blockedPoly) : null;
    var anglesUsed = [ang, ang + Math.PI / 2];
    var best = [];
    for (var ai = 0; ai < anglesUsed.length; ai++) {
      var a0 = anglesUsed[ai];
      var cs0 = Math.cos(a0), sn0 = Math.sin(a0);
      var uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
      for (var vi = 0; vi < pts.length; vi++) {
        var uu0 = pts[vi][0] * cs0 + pts[vi][1] * sn0, vv0 = -pts[vi][0] * sn0 + pts[vi][1] * cs0;
        if (uu0 < uMin) uMin = uu0; if (uu0 > uMax) uMax = uu0; if (vv0 < vMin) vMin = vv0; if (vv0 > vMax) vMax = vv0;
      }
      var cands = [];
      /* [2026.12.31.11] .57 — 위상 4단계(피치의 0·¼·½·¾) — 회전·비정형 발자국에서도 벽면 끝까지 채워 수용량 손실을 없앤다 */
      for (var pv = 0; pv < 4; pv++) {
        for (var pu = 0; pu < 4; pu++) {
          var vStart = vMin + D / 2 + pv * pitchV / 4;
          for (var v = vStart; v <= vMax - D / 2 + 1e-6; v += pitchV) {
            var uStart = uMin + W / 2 + pu * pitchU / 4;
            for (var u = uStart; u <= uMax - W / 2 + 1e-6; u += pitchU) {
              var cx = u * cs0 - v * sn0, cy = u * sn0 + v * cs0;
              var c4 = rectCorners(cx, cy, a0, W, D);
              var ok = true;
              for (var k = 0; k < 4; k++) if (!pointInPoly(c4[k][0], c4[k][1], pts)) { ok = false; break; }
              if (!ok) continue;
              if (blockedPoly && rectHitsPoly(cx, cy, a0, W, D, blockedPoly)) continue;
              cands.push({ cx: cx, cy: cy, ang: a0, w: W, d: D });
              if (cands.length > 600) break;
            }
            if (cands.length > 600) break;
          }
          if (cands.length > 600) break;
        }
        if (cands.length > 600) break;
      }
      if (bCen) {
        cands.sort(function (p1, p2) {
          var d1 = Math.hypot(p1.cx - bCen[0], p1.cy - bCen[1]);
          var d2 = Math.hypot(p2.cx - bCen[0], p2.cy - bCen[1]);
          return d1 - d2;
        });
      }
      var acc = [];
      for (var c = 0; c < cands.length && acc.length < maxNeed; c++) {
        var cd = cands[c];
        var hit = false;
        for (var j = 0; j < acc.length; j++) if (obbOverlap(cd, acc[j])) { hit = true; break; }
        if (!hit) acc.push(cd);
      }
      if (acc.length > best.length) best = acc;
    }
    return best;
  }

  /* 전용·일반주거지역 판정 — BibiShared.Setback.zoneApplies 있으면 그것을 따른다(단일 출처) */
  function zoneAppliesDaylight(zone) {
    var S = root.BibiShared && root.BibiShared.Setback;
    if (S && typeof S.zoneApplies === "function") { try { return !!S.zoneApplies(zone); } catch (e) {} }
    return /전용주거|일반주거/.test(String(zone || ""));
  }
  function daylightRequiredM(heightM, zone, opts) {
    var S = root.BibiShared && root.BibiShared.Setback;
    if (S && typeof S.required === "function") { try { return Number(S.required(heightM, zone, opts).required_m) || 0; } catch (e) {} }
    var h = Number(heightM) || 0;
    if (h <= 0) return 0;
    if (h <= 10) return 1.5;
    if (h <= 17) return 5;
    return Math.round(h / 2 * 10) / 10;
  }

  function rectParcel(widthM, depthM, landAreaM2) {
    var w = Number(widthM) || 0, d = Number(depthM) || 0, a = Number(landAreaM2) || 0;
    if (!(w > 0) && !(d > 0)) {
      var side = Math.sqrt(Math.max(1, a || 100));
      w = side; d = side;
    }
    if (!(w > 0)) w = (a > 0) ? a / Math.max(1, d) : Math.max(1, d);
    if (!(d > 0)) d = (a > 0) ? a / Math.max(1, w) : Math.max(1, w);
    if (a > 0) {
      var k = Math.sqrt(a / (w * d));
      if (k > 0 && isFinite(k)) { w *= k; d *= k; }
    }
    return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  }

  /* ── SitePlacementPlanner ─────────────────────────────────────────────── */
  function SitePlacementPlanner(opts) {
    opts = opts || {};
    this.parcel = (Array.isArray(opts.parcel) && opts.parcel.length >= 3) ? opts.parcel : rectParcel(opts.widthM, opts.depthM, opts.landAreaM2);
    this.parcelApprox = !(Array.isArray(opts.parcel) && opts.parcel.length >= 3);
    this.footprintArea = Math.max(0, Number(opts.footprintArea) || 0);
    this.zone = String(opts.zone || "");
    this.heightM = Math.max(0, Number(opts.heightM) || 0);
    this.roads = Array.isArray(opts.roads) ? opts.roads : null;
    /* [2027.01.01.1] .67 B1·B2 — 대지 안의 공지를 인접 대지경계선·건축선(도로 경계)으로 구분해 지자체 조례에서 읽는다.
       단일 출처: BibiShared.BuildingOrdinance.noticeFor() (data/building_ordinances.json + national_fallback).
       조례 미확인 지역은 시행령 별표 2 최저 0.5m + '조례 미확인 지역(기본값)' 표시. */
    this.use = String(opts.use || opts.useKey || "");
    this.urbanType = !!opts.urbanType;
    this.areaM2 = Number(opts.areaM2) || 0;
    this.pnu = String(opts.pnu || "");
    this.address = String(opts.address || "");
    var BO = root.BibiShared && root.BibiShared.BuildingOrdinance;
    this.notice = (BO && typeof BO.noticeFor === "function") ? BO.noticeFor({
      use: this.use, zone: this.zone, urbanType: this.urbanType, areaM2: this.areaM2,
      pnu: this.pnu, address: this.address, region: opts.region || null, roadSides: opts.roadSides,
    }) : { boundaryM: NOTICE_MIN_M, buildingLineM: NOTICE_MIN_M, fallback: true, boundaryRule: "", buildingLineRule: "", label: "조례 미확인 지역(기본값)", ordinanceName: "", article: BUILDING_LAW, note: "조례 미확인 지역(기본값)" };
    this.boundaryGapM = Math.max(NOTICE_MIN_M, Number(this.notice.boundaryM) || NOTICE_MIN_M, Number(opts.boundaryGapM) || 0);
    this.buildingLineGapM = Math.max(NOTICE_MIN_M, Number(this.notice.buildingLineM) || NOTICE_MIN_M, Number(opts.buildingLineGapM) || 0);
    /* 예전 단일 gap 필드(호환) — 실제 배치는 변별 gapForEdge() 를 쓴다 */
    this.noticeGapM = this.boundaryGapM;
    this.civilGapM = this.boundaryGapM;
    this.gap = Math.max(this.boundaryGapM, this.buildingLineGapM);
    this._edgeRoad = null;
    this._edgeGaps = null;
    this.stallW = Number(opts.stallW) || STALL_W;
    this.stallD = Number(opts.stallD) || STALL_D;
    this.aisle = opts.aisle == null ? AISLE : Number(opts.aisle);
    this._plan = null;
  }

  /* 변별 공지 gap — 도로에 접한 변은 건축선(별표 2 제1호), 그 밖의 변은 인접 대지경계선(별표 2 제2호) 기준 */
  SitePlacementPlanner.prototype._ensureEdges = function () {
    if (this._edgeRoad) return;
    var n = this.parcel.length, er = [], eg = [];
    for (var i = 0; i < n; i++) {
      var rf = false;
      try { rf = !!this._edgeRoadFacing(i); } catch (e) { rf = false; }
      er.push(rf);
      eg.push(rf ? this.buildingLineGapM : this.boundaryGapM);
    }
    this._edgeRoad = er;
    this._edgeGaps = eg;
  };
  SitePlacementPlanner.prototype.gapForEdge = function (i) {
    this._ensureEdges();
    return this._edgeGaps[i] || this.boundaryGapM;
  };
  /* 폴리곤이 parcel 안에 있고 모든 꼭짓점·변 중점이 변별 공지 gap 이상 떨어졌는지 */
  SitePlacementPlanner.prototype._clearsAll = function (poly) {
    this._ensureEdges();
    var p = this.parcel, n = (poly || []).length;
    if (!n) return false;
    var pts = [];
    for (var i = 0; i < n; i++) { pts.push(poly[i]); pts.push([(poly[i][0] + poly[(i + 1) % n][0]) / 2, (poly[i][1] + poly[(i + 1) % n][1]) / 2]); }
    for (var k = 0; k < pts.length; k++) {
      var x = pts[k][0], y = pts[k][1];
      if (!pointInPoly(x, y, p)) return false;
      for (var e = 0; e < p.length; e++) {
        var a = p[e], b = p[(e + 1) % p.length];
        var d = pointSegDist(x, y, a[0], a[1], b[0], b[1]);
        if (d < this._edgeGaps[e] - 1e-6) return false;
      }
    }
    return true;
  };

  /* 폴리곤이 parcel 안에 있고 모든 꼭짓점·변 중점이 경계에서 gap 이상 떨어졌는지 */
  SitePlacementPlanner.prototype.clearanceOf = function (poly) {
    var minD = Infinity, n = (poly || []).length;
    if (!n) return -1;
    for (var i = 0; i < n; i++) {
      var v = poly[i];
      if (!pointInPoly(v[0], v[1], this.parcel)) return -1;
      var d = pointToPolyDist(v[0], v[1], this.parcel);
      if (d < minD) minD = d;
      var nx = poly[(i + 1) % n];
      var mx = (v[0] + nx[0]) / 2, my = (v[1] + nx[1]) / 2;
      if (!pointInPoly(mx, my, this.parcel)) return -1;
      var dm = pointToPolyDist(mx, my, this.parcel);
      if (dm < minD) minD = dm;
    }
    return minD;
  };

  /* foot 을 남쪽(-y)으로 가능한 한 많이 내린다(모든 변이 gap 이상 떨어지는 한) */
  SitePlacementPlanner.prototype._placeSouth = function (baseFoot) {
    var bbP = polyBBox(this.parcel);
    var maxRange = (bbP.h || 1) + 1;
    var gap = this.gap;
    function feasible(dy) {
      var f = shiftPoly(baseFoot, 0, -dy);
      return this._clearsAll(f);
    }
    if (feasible.call(this, 0) && !feasible.call(this, maxRange)) {
      var lo = 0, hi = maxRange;
      for (var it = 0; it < 28; it++) {
        var mid = (lo + hi) / 2;
        if (feasible.call(this, mid)) lo = mid; else hi = mid;
      }
      return { foot: shiftPoly(baseFoot, 0, -lo), shiftSouthM: lo };
    }
    if (feasible.call(this, 0)) return { foot: shiftPoly(baseFoot, 0, -maxRange), shiftSouthM: maxRange };
    return null;
  };

  SitePlacementPlanner.prototype.plan = function () {
    if (this._plan) return this._plan;
    var parcel = this.parcel;
    var areaParcel = polyArea(parcel);
    var areaTarget = this.footprintArea > 0 ? this.footprintArea : areaParcel * 0.6;
    var cen = polyCentroid(parcel);
    var f0 = Math.sqrt(Math.max(1e-6, areaTarget) / Math.max(1e-6, areaParcel));
    f0 = Math.max(0.05, Math.min(0.995, f0));
    var foot = null, shiftSouth = 0, factorUsed = f0;

    /* 목표 바닥면적 그대로 이격선 안에 들어가면 그대로, 아니면 이격선에 맞게 최소한으로 줄인다 */
    var attempt = this._placeSouth(scalePoly(parcel, cen, f0));
    if (attempt) { foot = attempt.foot; shiftSouth = attempt.shiftSouthM; factorUsed = f0; }
    else {
      var lo = 0.03, hi = f0;
      for (var it = 0; it < 26; it++) {
        var mid = (lo + hi) / 2;
        var a = this._placeSouth(scalePoly(parcel, cen, mid));
        if (a) lo = mid; else hi = mid;
      }
      attempt = this._placeSouth(scalePoly(parcel, cen, lo));
      if (attempt) { foot = attempt.foot; shiftSouth = attempt.shiftSouthM; factorUsed = lo; }
    }
    if (!foot) {
      /* 극단적 협소 필지 — 이격선을 지키기 어려우면 중심에 가장 작게(안전 폴백) */
      foot = scalePoly(parcel, cen, 0.05);
      shiftSouth = 0; factorUsed = 0.05;
    }
    var bbP = polyBBox(parcel), bbF = polyBBox(foot);
    var northGap = Math.max(0, bbP.maxY - bbF.maxY);
    var southGap = Math.max(0, bbF.minY - bbP.minY);
    var applies = zoneAppliesDaylight(this.zone);
    var reqM = (applies && this.heightM > 0) ? daylightRequiredM(this.heightM, this.zone, { pnu: this.pnu, address: this.address }) : 0;
    var clearance = this.clearanceOf(foot);
    this._ensureEdges();
    var gapDesc = "인접 대지경계선 " + this.boundaryGapM + "m · 건축선(도로) " + this.buildingLineGapM + "m";
    var ordLabel = this.notice.ordinanceName || this.notice.label || "";
    var ordCite = ordLabel && !this.notice.fallback ? (ordLabel + " " + (this.notice.article || "")) : "조례 미확인 지역(기본값)";
    var rules = [
      BUILDING_LAW + " — 대지 안의 공지: " + gapDesc + " (" + ordCite + ")",
      "「건축법」 제61조 제1항 — 정북일조권 적용 시 정북방향 인접대지에서 최대한 먼 남측 배치",
    ];
    var notes = [];
    if (this.parcelApprox) notes.push("필지 경계 폴리곤이 없어 가로×세로 직사각 근사로 배치했습니다.");
    notes.push("정북일조권 적용 지역 — 건물을 남측 경계에 붙여 배치해 북측 마당 " + (Math.round(northGap * 10) / 10) + "m 확보");
    notes.push("경계 이격 — 「건축법」 제58조·시행령 제80조의2 [별표 2] 대지 안의 공지: " + gapDesc + " (" + ordCite + ")" + (this.notice.fallback ? " · 조례 미확인 지역(기본값)" : ""));
    if (reqM > 0) notes.push("건물 높이 " + Math.round(this.heightM * 10) / 10 + "m → 「건축법」 제61조 제1항 필요 이격 " + reqM + "m");
    this._plan = {
      foot: foot, parcel: parcel, parcelAreaM2: Math.round(areaParcel * 10) / 10,
      footprintAreaM2: Math.round(polyArea(foot) * 10) / 10, targetAreaM2: Math.round(areaTarget * 10) / 10,
      factor: factorUsed, scaleFactor: factorUsed, shiftSouthM: Math.round(shiftSouth * 10) / 10,
      northGap: Math.round(northGap * 10) / 10, southGap: Math.round(southGap * 10) / 10,
      minClearanceM: Math.round(clearance * 10) / 10,
      gapM: this.gap, civilGapM: this.boundaryGapM, noticeGapM: this.boundaryGapM,
      boundaryGapM: this.boundaryGapM, buildingLineGapM: this.buildingLineGapM,
      edgeGaps: this._edgeGaps.slice(), edgeRoad: this._edgeRoad.slice(),
      noticeOrdinance: { applied: !this.notice.fallback, source: this.notice.source, label: this.notice.label, ordinanceName: this.notice.ordinanceName, article: this.notice.article,
        boundaryRule: this.notice.boundaryRule, buildingLineRule: this.notice.buildingLineRule, note: this.notice.note, boundaryFallback: !!this.notice.boundaryFallback, buildingLineFallback: !!this.notice.buildingLineFallback },
      zoneAppliesDaylight: applies, daylightRequiredM: reqM,
      bbox: bbF, northY: bbP.maxY, rules: rules, note: notes.join(" · "),
      parcelApprox: this.parcelApprox,
    };
    return this._plan;
  };

  /* 필지 변이 도로에 접하는지(도로 기하가 있으면), 없으면 북측 변을 고른다 */
  SitePlacementPlanner.prototype._edgeRoadFacing = function (edgeIdx) {
    var p = this.parcel, n = p.length;
    var a = p[edgeIdx], b = p[(edgeIdx + 1) % n];
    var mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    var cen = polyCentroid(p);
    var ex = b[0] - a[0], ey = b[1] - a[1], el = Math.hypot(ex, ey) || 1;
    var nx = ey / el, ny = -ex / el;
    if ((mid[0] - cen[0]) * nx + (mid[1] - cen[1]) * ny < 0) { nx = -nx; ny = -ny; }
    var roads = this.roads;
    if (roads && roads.length) {
      for (var r = 0; r < roads.length; r++) {
        var rd = roads[r];
        if (!rd) continue;
        var pts = rd.kind === "polygon" ? rd.ring : rd.path;
        if (!pts || pts.length < 2) continue;
        var minD = Infinity;
        if (rd.kind === "polygon") {
          for (var i = 0; i < pts.length; i++) {
            var q = pts[i], q2 = pts[(i + 1) % pts.length];
            var d = pointSegDist(mid[0], mid[1], q[0], q[1], q2[0], q2[1]);
            if (d < minD) minD = d;
          }
        } else {
          for (var j = 0; j < pts.length; j++) {
            var dq = Math.hypot(pts[j][0] - mid[0], pts[j][1] - mid[1]);
            if (dq < minD) minD = dq;
          }
        }
        if (minD <= 12) return true;
      }
      return false;
    }
    return ny > 0.5; /* 도로 기하 없음 → 북측 변을 도로 접면 마당으로 본다 */
  };

  /* 도로 접면 변을 진입 차로로 공유하는 직접 진입형 — 차로 없이 5.0m 깊이 한 줄(또는 2.5m 종렬) */
  SitePlacementPlanner.prototype._bandAlongEdge = function (edgeIdx, maxCount, plan) {
    var p = plan.parcel, n = p.length;
    var a = p[edgeIdx], b = p[(edgeIdx + 1) % n];
    var ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
    if (!(len > 0.5)) return [];
    var ux = ex / len, uy = ey / len;
    var cen = polyCentroid(p);
    var nx = -uy, ny = ux;
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if ((cen[0] - mx) * nx + (cen[1] - my) * ny < 0) { nx = -nx; ny = -ny; } /* 안쪽 법선 */
    var ang = Math.atan2(uy, ux); /* 로컬 x = 변 방향(폭), 로컬 y = 안쪽 깊이 */
    var out = [];
    var need = Math.max(1, Math.round(Number(maxCount) || 1));
    var variants = [
      { w: this.stallW, d: this.stallD }, /* 직각 주차 — 변을 따라 폭 2.5m, 안쪽 깊이 5.0m */
      { w: this.stallD, d: this.stallW }, /* 종렬 주차 — 변을 따라 폭 5.0m, 안쪽 깊이 2.5m */
    ];
    for (var vi = 0; vi < variants.length; vi++) {
      var W = variants[vi].w, D = variants[vi].d;
      var pitch = W + STALL_GAP;
      var acc = [];
      var tStart = 0.03;
      for (var t = tStart; t + W <= len - tStart + 1e-6; t += pitch) {
        var cx = a[0] + ux * (t + W / 2) + nx * (D / 2 + 0.03);
        var cy = a[1] + uy * (t + W / 2) + ny * (D / 2 + 0.03);
        var cs = rectCorners(cx, cy, ang, W, D);
        var ok = true;
        for (var k = 0; k < 4; k++) if (!pointInPoly(cs[k][0], cs[k][1], p)) { ok = false; break; }
        if (!ok) continue;
        if (rectHitsPoly(cx, cy, ang, W, D, plan.foot)) continue;
        acc.push({ cx: cx, cy: cy, ang: ang, w: W, d: D });
        if (acc.length >= need) break;
      }
      if (acc.length > out.length) out = acc;
    }
    return out;
  };

  /* 남는 실제 마당 형상에 주차칸이 들어가는지 — 도로 직접 진입형 + 내부 차로형 중 큰 값 */
  SitePlacementPlanner.prototype.outdoorLayout = function (required, footOverride) {
    var plan = this.plan();
    var foot = footOverride || plan.foot;
    var need = Math.max(1, Math.round(Number(required) || 1));
    var parcel = plan.parcel;
    var best = { count: 0, stalls: [], kind: "none", edgeIndex: -1 };
    /* ① 도로 접면 마당 직접 진입(도로를 진입 차로로 공유) */
    var n = parcel.length;
    for (var i = 0; i < n; i++) {
      if (!this._edgeRoadFacing(i)) continue;
      var band = this._bandAlongEdge(i, need, { parcel: parcel, foot: foot });
      if (band.length > best.count) best = { count: band.length, stalls: band, kind: "road_direct", edgeIndex: i };
    }
    if (best.count < need) {
      /* 도로 기하가 있지만 도로 접면 변에 마당이 없을 때 → 북측 마당(설계상 주차 마당)의 변도 시도 */
      var cen0 = polyCentroid(parcel);
      for (var ni = 0; ni < n; ni++) {
        var a0 = parcel[ni], b0 = parcel[(ni + 1) % n];
        var ex0 = b0[0] - a0[0], ey0 = b0[1] - a0[1], el0 = Math.hypot(ex0, ey0) || 1;
        var nx0 = ey0 / el0, ny0 = -ex0 / el0;
        var mx0 = (a0[0] + b0[0]) / 2, my0 = (a0[1] + b0[1]) / 2;
        if ((mx0 - cen0[0]) * nx0 + (my0 - cen0[1]) * ny0 < 0) { nx0 = -nx0; ny0 = -ny0; }
        if (ny0 < 0.3) continue;
        var bandN = this._bandAlongEdge(ni, need, { parcel: parcel, foot: foot });
        if (bandN.length > best.count) best = { count: bandN.length, stalls: bandN, kind: "road_direct", edgeIndex: ni };
      }
    }
    if (best.count >= need) return { count: best.count, fits: true, stalls: best.stalls.slice(0, need), kind: best.kind, edgeIndex: best.edgeIndex, required: need };
    /* ② 마당에 자체 차로(5.6m 피치)를 두는 옥외 자유 배치 */
    var bb = polyBBox(parcel);
    var angles = [0, Math.PI / 2];
    var longest = 0, la = 0;
    for (var e = 0; e < n; e++) {
      var q1 = parcel[e], q2 = parcel[(e + 1) % n];
      var el = Math.hypot(q2[0] - q1[0], q2[1] - q1[1]);
      if (el > longest) { longest = el; la = Math.atan2(q2[1] - q1[1], q2[0] - q1[0]); }
    }
    angles.push(la);
    for (var ai = 0; ai < angles.length; ai++) {
      var arr = packStalls(parcel, foot, angles[ai], need, { stallW: this.stallW, stallD: this.stallD, aisle: this.aisle });
      if (arr.length > best.count) best = { count: arr.length, stalls: arr, kind: "aisle", edgeIndex: -1 };
    }
    return {
      count: best.count, fits: best.count >= need, stalls: best.stalls.slice(0, Math.min(need, best.count)),
      kind: best.kind, edgeIndex: best.edgeIndex, required: need,
    };
  };

  /* 반환 객체를 JSON 친화적으로(과도한 stalls 좌표는 유지) */
  SitePlacementPlanner.Geom = {
    polyArea: polyArea, polyCentroid: polyCentroid, polyBBox: polyBBox, scalePoly: scalePoly, shiftPoly: shiftPoly,
    pointInPoly: pointInPoly, rectCorners: rectCorners, rectHitsPoly: rectHitsPoly, obbOverlap: obbOverlap,
    pointSegDist: pointSegDist, pointToPolyDist: pointToPolyDist, packStalls: packStalls, rectParcel: rectParcel,
    clipPolyNorth: clipPolyNorth, dominantEdgeAngle: dominantEdgeAngle,
  };
  SitePlacementPlanner.dominantEdgeAngle = dominantEdgeAngle;
  SitePlacementPlanner.clipPolyNorth = clipPolyNorth;
  SitePlacementPlanner.CIVIL_MIN_M = CIVIL_MIN_M;
  SitePlacementPlanner.NOTICE_MIN_M = NOTICE_MIN_M;
  SitePlacementPlanner.STALL_W = STALL_W;
  SitePlacementPlanner.STALL_D = STALL_D;
  SitePlacementPlanner.AISLE = AISLE;
  SitePlacementPlanner.LAWS = { BUILDING_LAW: BUILDING_LAW, DAYLIGHT_LAW: DAYLIGHT_LAW };
  SitePlacementPlanner.zoneAppliesDaylight = zoneAppliesDaylight;
  SitePlacementPlanner.daylightRequiredM = daylightRequiredM;

  root.SitePlacementPlanner = SitePlacementPlanner;
  if (root.BibiShared) root.BibiShared.SitePlacementPlanner = SitePlacementPlanner;
  if (typeof module !== "undefined" && module.exports) module.exports = SitePlacementPlanner;
})(typeof window !== "undefined" ? window : this);
