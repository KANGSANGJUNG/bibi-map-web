/* ═══════════════════════════════════════════════════════════════════════════
 * modules/movein_selector.js — [2026.12.31.7] .53 4번 공통 모듈
 *
 * MoveInSelector — `입주가능일` 칩 3개([즉시] [협의] [날짜 지정]) + 조건부 달력
 *   · 칩 선택값(저장값):  즉시 → "즉시 입주"  /  협의 → "협의 가능"
 *   · 날짜 지정 → 오른쪽 <input type="date"> 활성화 + `이후` 표시, 저장값 "YYYY-MM-DD 이후"
 *   · 예전 자유 텍스트 저장값("2027-01 중순" 등)은 `기존: …` 칩으로 하위 호환 로딩한다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var VAL_IMMEDIATE = "즉시 입주";
  var VAL_NEGOTIABLE = "협의 가능";
  var DATE_RE = /^(\d{4}-\d{2}-\d{2})\s*(?:이후|부터)?$/;

  function parse(raw) {
    var s = String(raw == null ? "" : raw).trim();
    if (!s) return { mode: "", value: "", date: "" };
    var m = s.match(DATE_RE);
    if (m) return { mode: "date", value: m[1] + " 이후", date: m[1] };
    if (s.indexOf("즉시") >= 0) return { mode: "immediate", value: VAL_IMMEDIATE, date: "" };
    if (s.indexOf("협의") >= 0) return { mode: "negotiable", value: VAL_NEGOTIABLE, date: "" };
    return { mode: "legacy", value: s, date: "" };
  }

  function MoveInSelector(opts) {
    opts = opts || {};
    this.chipsEl = opts.chipsEl || null;
    this.dateWrapEl = opts.dateWrapEl || null;
    this.dateEl = opts.dateEl || null;
    this.hiddenEl = opts.hiddenEl || null;
    this.onChange = opts.onChange || null;
    this.legacyEl = null;
    this.mode = "";
    this.legacyText = "";
    this._bind();
  }

  MoveInSelector.prototype._emit = function () {
    if (typeof this.onChange === "function") { try { this.onChange(this.getValue()); } catch (e) {} }
  };

  MoveInSelector.prototype._setActive = function (mode) {
    this.mode = mode || "";
    if (!this.chipsEl) return;
    var chips = this.chipsEl.querySelectorAll(".chip[data-movein]");
    for (var i = 0; i < chips.length; i++) {
      var c = chips[i];
      var isLegacy = c.getAttribute("data-movein") === "legacy";
      c.classList.toggle("active", c.getAttribute("data-movein") === this.mode);
      if (isLegacy) c.style.display = (this.mode === "legacy") ? "" : "none";
    }
  };

  MoveInSelector.prototype._showDate = function (on, dateVal) {
    if (this.dateWrapEl) this.dateWrapEl.hidden = !on;
    if (this.dateEl) {
      this.dateEl.disabled = !on;
      if (on && dateVal) { try { this.dateEl.value = dateVal; } catch (e) {} }
      if (!on) { try { this.dateEl.value = ""; } catch (e2) {} }
    }
  };

  MoveInSelector.prototype._setHidden = function (v) {
    if (this.hiddenEl) this.hiddenEl.value = v == null ? "" : String(v);
  };

  MoveInSelector.prototype._ensureLegacyChip = function (text) {
    if (!this.chipsEl) return null;
    if (!this.legacyEl) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip movein-legacy";
      b.setAttribute("data-movein", "legacy");
      this.legacyEl = b;
      this.chipsEl.appendChild(b);
    }
    this.legacyEl.textContent = "기존: " + text;
    this.legacyEl.setAttribute("aria-label", "이전에 입력한 입주가능일: " + text);
    return this.legacyEl;
  };

  MoveInSelector.prototype.setValue = function (raw) {
    var p = parse(raw);
    this.legacyText = p.mode === "legacy" ? p.value : "";
    if (p.mode === "legacy") this._ensureLegacyChip(p.value);
    this._setHidden(p.value);
    this._setActive(p.mode);
    this._showDate(p.mode === "date", p.date);
    return p;
  };

  MoveInSelector.prototype.getValue = function () {
    return this.hiddenEl ? String(this.hiddenEl.value || "").trim() : "";
  };

  MoveInSelector.prototype.clear = function () {
    this.legacyText = "";
    this._setHidden("");
    this._setActive("");
    this._showDate(false, "");
    if (this.legacyEl) this.legacyEl.style.display = "none";
  };

  MoveInSelector.prototype._bind = function () {
    var self = this;
    if (this.chipsEl) {
      this.chipsEl.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest(".chip[data-movein]") : null;
        if (!btn) return;
        var m = btn.getAttribute("data-movein");
        if (m === "immediate") {
          self._setHidden(VAL_IMMEDIATE);
          self._setActive("immediate");
          self._showDate(false, "");
          self._emit();
        } else if (m === "negotiable") {
          self._setHidden(VAL_NEGOTIABLE);
          self._setActive("negotiable");
          self._showDate(false, "");
          self._emit();
        } else if (m === "date") {
          self._setActive("date");
          self._showDate(true, self.dateEl ? self.dateEl.value : "");
          if (self.dateEl && self.dateEl.value) self._setHidden(self.dateEl.value + " 이후");
          else self._setHidden("");
          if (self.dateEl) { try { self.dateEl.focus(); } catch (e) {} }
          self._emit();
        } else if (m === "legacy") {
          self._setHidden(self.legacyText || "");
          self._setActive("legacy");
          self._showDate(false, "");
          self._emit();
        }
      });
    }
    if (this.dateEl) {
      var onDate = function () {
        if (self.mode !== "date") return;
        var v = String(self.dateEl.value || "").trim();
        self._setHidden(v ? v + " 이후" : "");
        self._emit();
      };
      this.dateEl.addEventListener("change", onDate);
      this.dateEl.addEventListener("input", onDate);
    }
  };

  MoveInSelector.VAL_IMMEDIATE = VAL_IMMEDIATE;
  MoveInSelector.VAL_NEGOTIABLE = VAL_NEGOTIABLE;
  MoveInSelector.parse = parse;

  root.MoveInSelector = MoveInSelector;
  if (root.BibiShared) root.BibiShared.MoveInSelector = MoveInSelector;
  if (typeof module !== "undefined" && module.exports) module.exports = MoveInSelector;
})(typeof window !== "undefined" ? window : this);
