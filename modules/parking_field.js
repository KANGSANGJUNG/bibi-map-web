/* ═══════════════════════════════════════════════════════════════════════════
 * modules/parking_field.js — [2026.12.31.7] .53 5번 공통 모듈
 *
 * ParkingField — `주차대수` 콤보(불가 (0대) · 1대~10대 · 직접 입력) + 아파트·오피스텔 자동 채움
 *   · 빌라·다가구·상가·기타: `불가 (0대)` / `1대` ~ `10대` / `직접 입력`
 *   · 아파트·오피스텔: 건축물대장 총 주차대수(parking_cnt)와 세대수(hhld_cnt)가 있으면
 *       `총 N대 (세대당 X.XX대)` 를 첫 옵션으로 자동 선택(수정 가능)
 *   · 기존 저장값 호환: "0" · "불가" → `불가 (0대)`, "2대" → `2대`, 그 밖의 문구는 `직접 입력`으로 표시
 *   · 실제 저장값은 숨은 input(#fParking).value 에 들어간다(기존 저장 로직 무변경).
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var CUSTOM = "__custom__";
  var AUTO = "__auto__";
  var OPT_NONE = "불가 (0대)";

  function autoText(totalParking, households) {
    var t = Math.round(Number(totalParking) || 0);
    var h = Number(households) || 0;
    if (!(t > 0)) return "";
    if (h > 0) return "총 " + t + "대 (세대당 " + (t / h).toFixed(2) + "대)";
    return "총 " + t + "대";
  }
  /* ── [2026.12.31.9] .55 2번 — 주차대수·세대수 키 폴백 단일 출처 ─────────────
     건축물대장 원문 · 핀테이트 · 콘마켓 · 외부 요약 응답마다 키 이름이 달라
     총 주차대수(total_parking_cnt · parking_cnt · parkingTotal · parking) ·
     세대수(total_house_cnt · hhld_cnt · householdCount · household_cnt)를
     한 곳에서만 찾는다. (대소문자·구분자 무시, 0·빈 값은 건너뛰고 양수 우선) */
  var PARKING_KEYS = ["parking_cnt", "parkingTotal", "total_parking_cnt", "parking", "total_parking", "parking_count", "parkingCount"];
  var HOUSEHOLD_KEYS = ["hhld_cnt", "householdCount", "household_cnt", "total_house_cnt", "household_count", "hhldCount", "total_household_cnt"];
  function pickNumber(d, keys) {
    if (!d || typeof d !== "object") return 0;
    var i, v, n;
    for (i = 0; i < keys.length; i++) {
      v = d[keys[i]];
      if (v === null || v === undefined || v === "") continue;
      n = Number(String(v).replace(/,/g, "").trim());
      if (isFinite(n) && n > 0) return n;
    }
    return 0;
  }
  function pickParking(d) { return pickNumber(d, PARKING_KEYS); }
  function pickHouseholds(d) { return pickNumber(d, HOUSEHOLD_KEYS); }
  /* 응답 객체에서 주차·세대 정보를 꺼낸다 — 건물 dict, {building_parking:{…}}, {parking_info:{…}}, {building:{…}}, 탑상위 키 모두 허용 */
  function parkingInfo(obj) {
    var src = (obj && typeof obj === "object") ? obj : {};
    var b = src;
    if (src.building_parking && typeof src.building_parking === "object") b = src.building_parking;
    else if (src.parking_info && typeof src.parking_info === "object") b = src.parking_info;
    else if (src.building && typeof src.building === "object") b = src.building;
    var t = pickParking(b), h = pickHouseholds(b);
    if (!t) t = pickParking(src);
    if (!h) h = pickHouseholds(src);
    return { totalParking: t, households: h, text: autoText(t, h) };
  }
  function autoTextFromObject(obj) { return parkingInfo(obj).text; }
  /* "0" · "불가" · "가능 0대" → 불가 (0대) / "1"~"10" · "N대" → N대 / 그 밖 → null(직접 입력) */
  function matchPreset(raw) {
    var s = String(raw == null ? "" : raw).trim();
    if (!s) return "";
    if (s === OPT_NONE) return OPT_NONE;
    if (/^(불가|없음|주차\s*불가)(\s*\(?0대\)?)?$/.test(s)) return OPT_NONE;
    var m = s.match(/^(\d+)\s*대?$/);
    if (m) {
      var n = parseInt(m[1], 10);
      if (n === 0) return OPT_NONE;
      if (n >= 1 && n <= 10) return n + "대";
      return null;
    }
    if (/^(가능\s*)?([1-9]|10)\s*대$/.test(s)) {
      var k = parseInt(s.replace(/\D/g, ""), 10);
      if (k >= 1 && k <= 10) return k + "대";
    }
    return null;
  }

  function ParkingField(opts) {
    opts = opts || {};
    this.selectEl = opts.selectEl || null;
    this.customEl = opts.customEl || null;
    this.hiddenEl = opts.hiddenEl || null;
    this.variant = opts.variant || "general"; /* general | apt */
    this.autoValue = "";
    this.onChange = opts.onChange || null;
    this._bind();
    this.rebuild();
  }

  ParkingField.prototype._emit = function () {
    if (typeof this.onChange === "function") { try { this.onChange(this.getValue()); } catch (e) {} }
  };
  ParkingField.prototype.getValue = function () {
    return this.hiddenEl ? String(this.hiddenEl.value || "").trim() : "";
  };
  ParkingField.prototype._setHidden = function (v) {
    if (this.hiddenEl) this.hiddenEl.value = v == null ? "" : String(v);
  };

  ParkingField.prototype.rebuild = function () {
    if (!this.selectEl) return;
    var cur = this.getValue();
    var rows = ['<option value="">주차 대수 선택</option>'];
    if (this.autoValue) rows.push('<option value="' + AUTO + '">' + esc(this.autoValue) + "</option>");
    rows.push('<option value="' + esc(OPT_NONE) + '">' + esc(OPT_NONE) + "</option>");
    for (var i = 1; i <= 10; i++) {
      var t = i + "대";
      rows.push('<option value="' + t + '">' + t + "</option>");
    }
    rows.push('<option value="' + CUSTOM + '">직접 입력</option>');
    this.selectEl.innerHTML = rows.join("");
    this.setValue(cur, true);
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  ParkingField.prototype.setVariant = function (variant) {
    var v = variant === "apt" ? "apt" : "general";
    if (v === this.variant) return;
    this.variant = v;
    if (v !== "apt") this.autoValue = "";
    this.rebuild();
  };

  /* 아파트·오피스텔 건축물대장 자동값 설정(없으면 "") — 기존 사용자 입력은 덮어쓰지 않는다 */
  ParkingField.prototype.setAuto = function (text, opts2) {
    opts2 = opts2 || {};
    var t = String(text || "").trim();
    var prevAuto = this.autoValue;
    this.autoValue = this.variant === "apt" ? t : "";
    var cur = this.getValue();
    var shouldApply = !!this.autoValue && (opts2.force || !cur || cur === prevAuto);
    this.rebuild();
    if (shouldApply) this.setValue(this.autoValue, true);
  };

  ParkingField.prototype.setValue = function (raw, silent) {
    var s = String(raw == null ? "" : raw).trim();
    if (!this.selectEl) { this._setHidden(s); return; }
    if (!s) {
      this.selectEl.value = "";
      if (this.customEl) { this.customEl.value = ""; this.customEl.style.display = "none"; }
      this._setHidden("");
      if (!silent) this._emit();
      return;
    }
    if (this.autoValue && s === this.autoValue) {
      this.selectEl.value = AUTO;
      if (this.customEl) { this.customEl.value = ""; this.customEl.style.display = "none"; }
      this._setHidden(s);
      if (!silent) this._emit();
      return;
    }
    var preset = matchPreset(s);
    if (preset) {
      this.selectEl.value = preset;
      if (this.customEl) { this.customEl.value = ""; this.customEl.style.display = "none"; }
      this._setHidden(preset);
      if (!silent) this._emit();
      return;
    }
    this.selectEl.value = CUSTOM;
    if (this.customEl) { this.customEl.value = s; this.customEl.style.display = ""; }
    this._setHidden(s);
    if (!silent) this._emit();
  };

  ParkingField.prototype.clear = function () {
    if (this.selectEl) this.selectEl.value = "";
    if (this.customEl) { this.customEl.value = ""; this.customEl.style.display = "none"; }
    this._setHidden("");
  };

  ParkingField.prototype._bind = function () {
    var self = this;
    if (this.selectEl) {
      this.selectEl.addEventListener("change", function () {
        var v = self.selectEl.value;
        if (v === CUSTOM) {
          if (self.customEl) {
            self.customEl.style.display = "";
            self._setHidden(String(self.customEl.value || "").trim());
            try { self.customEl.focus(); } catch (e) {}
          }
        } else if (v === AUTO) {
          if (self.customEl) { self.customEl.value = ""; self.customEl.style.display = "none"; }
          self._setHidden(self.autoValue);
        } else {
          if (self.customEl) { self.customEl.value = ""; self.customEl.style.display = "none"; }
          self._setHidden(v);
        }
        self._emit();
      });
    }
    if (this.customEl) {
      this.customEl.addEventListener("input", function () {
        if (self.selectEl && self.selectEl.value !== CUSTOM) return;
        self._setHidden(String(self.customEl.value || "").trim());
        self._emit();
      });
    }
  };

  ParkingField.CUSTOM = CUSTOM;
  ParkingField.AUTO = AUTO;
  ParkingField.OPT_NONE = OPT_NONE;
  ParkingField.autoText = autoText;
  ParkingField.matchPreset = matchPreset;
  ParkingField.pickParking = pickParking;
  ParkingField.pickHouseholds = pickHouseholds;
  ParkingField.parkingInfo = parkingInfo;
  ParkingField.autoTextFromObject = autoTextFromObject;
  ParkingField.PARKING_KEYS = PARKING_KEYS;
  ParkingField.HOUSEHOLD_KEYS = HOUSEHOLD_KEYS;

  root.ParkingField = ParkingField;
  if (root.BibiShared) root.BibiShared.ParkingField = ParkingField;
  if (typeof module !== "undefined" && module.exports) module.exports = ParkingField;
})(typeof window !== "undefined" ? window : this);
