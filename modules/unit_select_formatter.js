/* ═══════════════════════════════════════════════════════════════════════════
 * modules/unit_select_formatter.js — [2026.12.31.7] .53 3번 공통 모듈
 *
 * UnitSelectFormatter — 매물 등록 '층 · 호실 선택' 드롭다운 문구·면적 병기 단일 출처
 *   · 층 드롭다운 첫 줄:
 *       여러 동  → `동·층을 선택하세요 (N개 동 · M호)`
 *       단일 동  → `층을 선택하세요 (K개 층 · M호)`   (동 정보가 없어도 단일 동으로 본다)
 *   · 호실 드롭다운 첫 줄: `호실을 선택하세요 (n호)`
 *   · 호실 옵션: `101호 · 공급 33평(109㎡) / 전용 25평(84㎡)`
 *              (공급면적이 없으면 `101호 · 전용 25평(84㎡)`만)
 *   · 평 환산은 BibiShared.PY(3.305785) 를 그대로 쓴다(단일 출처).
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var PY = (root.BibiShared && root.BibiShared.PY) || 3.305785;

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
  /* 면적 하나를 `33평(109㎡)` 꼴로 */
  function areaText(sqm) {
    var n = Number(sqm) || 0;
    if (!(n > 0)) return "";
    return pyeongText(n) + "(" + m2Text(n) + ")";
  }
  function hoText(ho) {
    var s = String(ho == null ? "" : ho).trim();
    if (!s) return "";
    return /호$/.test(s) ? s : s + "호";
  }
  /* 호실 옵션 라벨: `[동 ]101호 · 공급 33평(109㎡) / 전용 25평(84㎡)` */
  function roomOptionLabel(room, opts) {
    opts = opts || {};
    var r = room || {};
    var head = (opts.multiDong && r.dong ? String(r.dong).trim() + " " : "") + hoText(r.ho);
    var sup = Number(r.supply_m2 || 0);
    var ex = Number(r.exclusive_m2 || 0);
    var parts = [];
    if (sup > 0) parts.push("공급 " + areaText(sup));
    if (ex > 0) parts.push("전용 " + areaText(ex));
    if (!parts.length) return head;
    return head + " · " + parts.join(" / ");
  }
  /* 층 드롭다운 첫 줄 문구 */
  function floorPlaceholder(info) {
    info = info || {};
    var dongs = Number(info.dongCount) || 0;
    var floors = Number(info.floorCount) || 0;
    var rooms = Number(info.roomCount) || 0;
    var head;
    if (dongs > 1) head = "동·층을 선택하세요 (" + dongs + "개 동 · " + rooms + "호)";
    else head = "층을 선택하세요 (" + floors + "개 층 · " + rooms + "호)";
    return head;
  }
  function roomPlaceholder(count) {
    var n = Number(count) || 0;
    return "호실을 선택하세요" + (n > 0 ? " (" + n + "호)" : "");
  }
  /* 층 키 목록 + rooms 로 동 개수·층 개수·총 호수를 센다 */
  function summarize(rooms, floorKeys, multiDong) {
    var r = Array.isArray(rooms) ? rooms : [];
    var dongSet = [];
    r.forEach(function (x) {
      var d = String((x && x.dong) || "").trim();
      if (d && dongSet.indexOf(d) === -1) dongSet.push(d);
    });
    var floorSet = [];
    (Array.isArray(floorKeys) ? floorKeys : []).forEach(function (key) {
      var parts = String(key).split("|");
      var f = parts.length > 1 ? parts[1] : parts[0];
      if (floorSet.indexOf(f) === -1) floorSet.push(f);
    });
    if (!floorSet.length) {
      r.forEach(function (x) {
        var f = String((x && x.floor) || "").trim() || "층 미상";
        if (floorSet.indexOf(f) === -1) floorSet.push(f);
      });
    }
    return {
      dongCount: multiDong ? dongSet.length : (dongSet.length > 1 ? dongSet.length : 1),
      floorCount: floorSet.length,
      roomCount: r.length,
    };
  }

  root.UnitSelectFormatter = {
    PY: PY, num1: num1, pyeongText: pyeongText, m2Text: m2Text, areaText: areaText,
    hoText: hoText, roomOptionLabel: roomOptionLabel, floorPlaceholder: floorPlaceholder,
    roomPlaceholder: roomPlaceholder, summarize: summarize,
  };
  if (root.BibiShared) root.BibiShared.UnitSelectFormatter = root.UnitSelectFormatter;
  if (typeof module !== "undefined" && module.exports) module.exports = root.UnitSelectFormatter;
})(typeof window !== "undefined" ? window : this);
