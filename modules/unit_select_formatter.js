/* ═══════════════════════════════════════════════════════════════════════════
 * modules/unit_select_formatter.js — [2026.12.31.9] .55 1번 공통 모듈
 *
 * UnitSelectFormatter — 매물 등록 '동 · 층 · 호실 선택' 드롭다운 문구·정렬·면적 병기 단일 출처
 *   · 여러 동  → [ 동 선택 (N개 동) ] → [ 층 선택 ] → [ 호실 선택 ] 3단 분리
 *   · 단일 동  → 동 드롭다운 숨김, [ 층 선택 (K개 층 · M호) ] → [ 호실 선택 ] 2단 유지
 *   · 동 정렬  : 자연 오름차순 (101동 → 102동 → … → 202동(상가) → 302동(상가))
 *   · 층 정렬  : 지하 아래→위(지하2 → 지하1) → 지상 오름차순(1층 → 2층 …), 층 미상은 맨 뒤
 *   · 드롭다운 첫 줄:
 *       동   → `동을 선택하세요 (N개 동 · M호)`
 *       층   → `층을 선택하세요 (K개 층 · m호)`  (K·m 은 선택한 동 안의 층 수·호 수)
 *       호실 → `호실을 선택하세요 (n호)`
 *   · 호실 옵션: `101호 · 공급 23.8평 / 전용 19.9평`  (㎡ 설정이면 `101호 · 공급 78.6㎡ / 전용 65.9㎡`)
 *              — [2027.01.02.8] .95 5번: 사용자가 고른 단위(평 또는 ㎡) 하나만 표시한다(평·㎡ 병기 제거).
 *              (공급면적이 없으면 `101호 · 전용 19.9평` 만)
 *   · 평 환산은 BibiShared.PY(3.305785) 를 그대로 쓴다(단일 출처).
 *   · 현재 단위 판정은 BibiShared.unitIsPyeong() 단일 출처(매물관리 STATE.areaUnit → localStorage bibi_area_unit_v1).
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var PY = (root.BibiShared && root.BibiShared.PY) || 3.305785;
  var UNKNOWN_FLOOR = "층 미상";

  function num1(v) {
    var n = Math.round((Number(v) || 0) * 10) / 10;
    if (!isFinite(n)) return "";
    var s = n.toFixed(1);
    if (s.slice(-2) === ".0") s = s.slice(0, -2);
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function pyeongText(sqm) {
    var n = Number(sqm) || 0;
    if (!(n > 0)) return "";
    return num1(n / PY) + "평";
  }
  function m2Text(sqm) {
    var n = Number(sqm) || 0;
    if (!(n > 0)) return "";
    return num1(n) + "㎡";
  }
  /* [2027.01.02.8] .95 5번 — 지금 설정된 면적 단위가 평인지(㎡인지). BibiShared.unitIsPyeong() 단일 출처. */
  function areaUnitIsPyeong() {
    try {
      if (root.BibiShared && typeof root.BibiShared.unitIsPyeong === "function") return !!root.BibiShared.unitIsPyeong();
    } catch (eU1) {}
    try { if (typeof STATE !== "undefined" && STATE && STATE.areaUnit) return STATE.areaUnit !== "sqm"; } catch (eU2) {}
    try { var uv = root.localStorage && root.localStorage.getItem("bibi_area_unit_v1"); if (uv === "sqm") return false; } catch (eU3) {}
    return true;
  }
  /* 면적 하나를 설정된 단위 하나로만: 평 모드 `23.8평` · ㎡ 모드 `78.6㎡` (평·㎡ 병기 금지) */
  function areaText(sqm) {
    var n = Number(sqm) || 0;
    if (!(n > 0)) return "";
    return areaUnitIsPyeong() ? pyeongText(n) : m2Text(n);
  }
  function hoText(ho) {
    var s = String(ho == null ? "" : ho).trim();
    if (!s) return "";
    return /호$/.test(s) ? s : s + "호";
  }
  /* 동 이름 표시: 이미 '동'이 들어 있으면(101동 · 302동(상가) · 1호동 · 상가동) 그대로, 숫자만 있으면 '동'을 붙인다 */
  function dongText(dong) {
    var s = String(dong == null ? "" : dong).trim();
    if (!s) return "";
    return /동/.test(s) ? s : s + "동";
  }

  /* ── 자연 정렬 (숫자 덩어리는 숫자값으로 비교) ──────────────────────────── */
  function naturalCompare(a, b) {
    var sa = String(a == null ? "" : a), sb = String(b == null ? "" : b);
    var ra = sa.match(/\d+|\D+/g) || [], rb = sb.match(/\d+|\D+/g) || [];
    var n = Math.max(ra.length, rb.length);
    for (var i = 0; i < n; i++) {
      if (ra[i] == null) return -1;
      if (rb[i] == null) return 1;
      var xa = ra[i], xb = rb[i];
      var na = /^\d+$/.test(xa), nb = /^\d+$/.test(xb);
      if (na && nb) {
        var d = parseInt(xa, 10) - parseInt(xb, 10);
        if (d !== 0) return d;
      } else if (xa !== xb) {
        return xa < xb ? -1 : 1;
      }
    }
    return 0;
  }
  function naturalSort(list) {
    return (Array.isArray(list) ? list.slice() : []).sort(naturalCompare);
  }

  /* ── 동 목록 ──────────────────────────────────────────────────────────── */
  function dongsOf(rooms) {
    var out = [];
    (Array.isArray(rooms) ? rooms : []).forEach(function (r) {
      var d = String((r && r.dong) || "").trim();
      if (d && out.indexOf(d) === -1) out.push(d);
    });
    out.sort(naturalCompare);
    return out;
  }
  function isMultiDong(rooms) { return dongsOf(rooms).length > 1; }
  function roomsInDong(rooms, dong) {
    var want = String(dong == null ? "" : dong).trim();
    if (!want) return Array.isArray(rooms) ? rooms.slice() : [];
    return (Array.isArray(rooms) ? rooms : []).filter(function (r) {
      return String((r && r.dong) || "").trim() === want;
    });
  }

  /* ── 층 정렬 — 지하 아래→위(음수) → 지상 오름차순, 층 미상은 맨 뒤 ─────── */
  function floorText(r) {
    var f = String((r && r.floor) || "").trim();
    return f || UNKNOWN_FLOOR;
  }
  function floorRank(f) {
    var s = String(f || "").trim().toUpperCase();
    var m;
    if ((m = s.match(/^B\s*(\d+)/)) || (m = s.match(/^지\s*하?\s*(\d+)/))) return -parseInt(m[1], 10);
    if ((m = s.match(/^(\d+)\s*층?$/))) return parseInt(m[1], 10);
    if ((m = s.match(/(\d+)/))) return parseInt(m[1], 10);
    return null;
  }
  function floorCompare(a, b) {
    var ra = floorRank(a), rb = floorRank(b);
    if (ra == null && rb == null) return naturalCompare(a, b);
    if (ra == null) return 1;
    if (rb == null) return -1;
    if (ra !== rb) return ra - rb;
    return naturalCompare(a, b);
  }
  function floorSort(list) {
    return (Array.isArray(list) ? list.slice() : []).sort(floorCompare);
  }
  /* dong 이 있으면 그 동만, 없으면 전체 방 기준 — 중복 없는 층 목록(정렬) */
  function floorsOf(rooms, dong) {
    var src = dong ? roomsInDong(rooms, dong) : (Array.isArray(rooms) ? rooms : []);
    var out = [];
    src.forEach(function (r) {
      var f = floorText(r);
      if (out.indexOf(f) === -1) out.push(f);
    });
    return floorSort(out);
  }
  /* dong · floor 에 맞는 호실 목록 — 원본 인덱스(i) 유지, 호수 자연 오름차순 */
  function roomsOf(rooms, dong, floor) {
    var all = Array.isArray(rooms) ? rooms : [];
    var wantDong = String(dong == null ? "" : dong).trim();
    var out = [];
    all.forEach(function (r, i) {
      if (wantDong && String((r && r.dong) || "").trim() !== wantDong) return;
      if (floor && floorText(r) !== floor) return;
      out.push({ r: r, i: i });
    });
    out.sort(function (a, b) { return naturalCompare(hoText(a.r && a.r.ho), hoText(b.r && b.r.ho)); });
    return out;
  }

  /* ── 옵션 문구 ─────────────────────────────────────────────────────────── */
  /* 호실 옵션 라벨: `[동 ]101호 · 공급 33평(109㎡) / 전용 25평(84㎡)` */
  function roomOptionLabel(room, opts) {
    opts = opts || {};
    var r = room || {};
    var head = (opts.multiDong && r.dong ? dongText(r.dong) + " " : "") + hoText(r.ho);
    var sup = Number(r.supply_m2 || 0);
    var ex = Number(r.exclusive_m2 || 0);
    var parts = [];
    if (sup > 0) parts.push("공급 " + areaText(sup));
    if (ex > 0) parts.push("전용 " + areaText(ex));
    if (!parts.length) return head;
    return head + " · " + parts.join(" / ");
  }
  /* 동 드롭다운 첫 줄 문구: `동을 선택하세요 (N개 동 · M호)` */
  function dongPlaceholder(info) {
    info = info || {};
    var dongs = Number(info.dongCount) || 0;
    var rooms = Number(info.roomCount) || 0;
    var head = "동을 선택하세요";
    if (dongs > 0) head += " (" + dongs + "개 동" + (rooms > 0 ? " · " + rooms + "호" : "") + ")";
    return head;
  }
  /* 층 드롭다운 첫 줄 문구: `층을 선택하세요 (K개 층 · M호)` — K·M 은 현재 동 기준 */
  function floorPlaceholder(info) {
    info = info || {};
    var floors = Number(info.floorCount) || 0;
    var rooms = Number(info.roomCount) || 0;
    var head = "층을 선택하세요";
    if (floors > 0) head += " (" + floors + "개 층" + (rooms > 0 ? " · " + rooms + "호" : "") + ")";
    return head;
  }
  function roomPlaceholder(count) {
    var n = Number(count) || 0;
    return "호실을 선택하세요" + (n > 0 ? " (" + n + "호)" : "");
  }
  /* 호환용 — rooms/floorKeys 로 동·층·호 수를 센다(.53 summarize) */
  function summarize(rooms, floorKeys, multiDong) {
    var r = Array.isArray(rooms) ? rooms : [];
    var dongs = dongsOf(r);
    var floorSet = [];
    (Array.isArray(floorKeys) ? floorKeys : []).forEach(function (key) {
      var parts = String(key).split("|");
      var f = parts.length > 1 ? parts[1] : parts[0];
      if (floorSet.indexOf(f) === -1) floorSet.push(f);
    });
    if (!floorSet.length) floorSet = floorsOf(r, "");
    return {
      dongCount: multiDong ? dongs.length : Math.max(1, dongs.length),
      floorCount: floorSet.length,
      roomCount: r.length,
    };
  }

  root.UnitSelectFormatter = {
    PY: PY, UNKNOWN_FLOOR: UNKNOWN_FLOOR,
    num1: num1, pyeongText: pyeongText, m2Text: m2Text, areaText: areaText, areaUnitIsPyeong: areaUnitIsPyeong,
    hoText: hoText, dongText: dongText,
    naturalCompare: naturalCompare, naturalSort: naturalSort,
    dongsOf: dongsOf, isMultiDong: isMultiDong, roomsInDong: roomsInDong,
    floorText: floorText, floorRank: floorRank, floorCompare: floorCompare, floorSort: floorSort,
    floorsOf: floorsOf, roomsOf: roomsOf,
    roomOptionLabel: roomOptionLabel, dongPlaceholder: dongPlaceholder,
    floorPlaceholder: floorPlaceholder, roomPlaceholder: roomPlaceholder,
    summarize: summarize,
  };
  if (root.BibiShared) root.BibiShared.UnitSelectFormatter = root.UnitSelectFormatter;
  if (typeof module !== "undefined" && module.exports) module.exports = root.UnitSelectFormatter;
})(typeof window !== "undefined" ? window : this);
