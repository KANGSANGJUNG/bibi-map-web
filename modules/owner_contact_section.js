/* ═══════════════════════════════════════════════════════════════════════════
 * modules/owner_contact_section.js — [2026.12.31.7] .53 6번 공통 모듈
 *
 * OwnerContactSection — `🔒 매도(임대인) 정보` 구조화 섹션
 *   · 항목: 성명(name) · 연락처(phone, 한국 전화번호 자동 하이픈) · 구분(소유주/대리인/세입자)
 *   · 저장 위치: listings.extra_json 의 `owner_info` (DB 스키마 변경 없음 · JSONB/텍스트 그대로)
 *   · 보안 원칙: 광고 문구 · 공개 링크 · 외부 공유 카드 · 매물 요약 내보내기에 절대 넣지 않는다.
 *       → stripExtra(extra) / stripFromPayload(payload) 로 내보내기 직전에 제거한다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var ALLOWED_TYPES = ["소유주", "대리인", "세입자"];
  var EXTRA_KEY = "owner_info";

  function fmtPhone(raw) {
    var P = root.BibiShared && root.BibiShared.Phone;
    return (P && typeof P.formatKr === "function") ? P.formatKr(raw) : String(raw == null ? "" : raw).trim();
  }
  function cleanType(t) {
    var s = String(t == null ? "" : t).trim();
    return ALLOWED_TYPES.indexOf(s) >= 0 ? s : "";
  }
  /* 어디로 내보내든(광고·공유·백업 요약) 매도(임대인) 정보를 뺀 사본 */
  function stripExtra(extra) {
    if (!extra || typeof extra !== "object") return {};
    var out = {};
    Object.keys(extra).forEach(function (k) { if (k !== EXTRA_KEY) out[k] = extra[k]; });
    return out;
  }
  function sanitize(obj) {
    obj = obj || {};
    return { name: String(obj.name == null ? "" : obj.name).trim(), phone: fmtPhone(obj.phone), type: cleanType(obj.type) };
  }
  function isEmpty(obj) {
    var s = sanitize(obj);
    return !s.name && !s.phone && !s.type;
  }

  function OwnerContactSection(opts) {
    opts = opts || {};
    this.nameEl = opts.nameEl || null;
    this.phoneEl = opts.phoneEl || null;
    this.typeEl = opts.typeEl || null;
    if (this.phoneEl && root.BibiShared && root.BibiShared.Phone) {
      root.BibiShared.Phone.bind(this.phoneEl, { live: true });
    }
  }

  OwnerContactSection.prototype.getValue = function () {
    return sanitize({
      name: this.nameEl ? this.nameEl.value : "",
      phone: this.phoneEl ? this.phoneEl.value : "",
      type: this.typeEl ? this.typeEl.value : "",
    });
  };

  OwnerContactSection.prototype.setValue = function (obj) {
    var s = sanitize(obj || {});
    if (this.nameEl) this.nameEl.value = s.name;
    if (this.phoneEl) this.phoneEl.value = s.phone;
    if (this.typeEl) this.typeEl.value = s.type;
    return s;
  };

  OwnerContactSection.prototype.clear = function () { return this.setValue({}); };

  /* extra_json 에 실을 때: 비어 있으면 키를 지우고, 있으면 owner_info 로 저장 */
  OwnerContactSection.prototype.applyToExtra = function (extra) {
    var ex = (extra && typeof extra === "object") ? extra : {};
    var v = this.getValue();
    if (isEmpty(v)) delete ex[EXTRA_KEY];
    else ex[EXTRA_KEY] = v;
    return ex;
  };

  OwnerContactSection.EXTRA_KEY = EXTRA_KEY;
  OwnerContactSection.ALLOWED_TYPES = ALLOWED_TYPES;
  OwnerContactSection.sanitize = sanitize;
  OwnerContactSection.isEmpty = isEmpty;
  OwnerContactSection.stripExtra = stripExtra;
  OwnerContactSection.formatPhone = fmtPhone;

  root.OwnerContactSection = OwnerContactSection;
  if (root.BibiShared) root.BibiShared.OwnerContactSection = OwnerContactSection;
  if (typeof module !== "undefined" && module.exports) module.exports = OwnerContactSection;
})(typeof window !== "undefined" ? window : this);
