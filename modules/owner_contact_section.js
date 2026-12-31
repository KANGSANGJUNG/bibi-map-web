/* ═══════════════════════════════════════════════════════════════════════════
 * modules/owner_contact_section.js — [2026.12.31.9] .55 3번 공통 모듈
 *
 * OwnerContactSection — `🔒 매도(임대인) 정보` · `🔒 매수(임차인) 정보` 구조화 섹션(공용)
 *   · 항목: 성명(name) · 연락처(phone, 한국 전화번호 자동 하이픈) · [구분(type)]
 *   · 매도(임대인) 구분: 소유주 · 대리인 · 공동명의  (세입자는 새 선택 목록에서 제외 —
 *       예전에 '세입자'로 저장된 값만 하위 호환으로 임시 옵션(legacy)으로 유지)
 *   · 저장 위치: listings.extra_json 의 `owner_info`(매도인) / `buyer_tenant_info`(매수·임차인)
 *       — 인스턴스 옵션 extraKey 로 고른다. DB 스키마 변경 없음(JSONB/텍스트 그대로).
 *   · 매수(임차인) 섹션은 typeEl 없이 만든다(성명 · 연락처만).
 *   · 보안 원칙: 광고 문구 · 공개 링크 · 외부 공유 카드 · 매물 요약 내보내기에 절대 넣지 않는다.
 *       → stripExtra(extra) / PRIVATE_KEYS 로 내보내기 직전에 두 키를 모두 제거한다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var ALLOWED_TYPES = ["소유주", "대리인", "공동명의"];
  var LEGACY_TYPES = ["세입자"];
  var SELECTABLE_TYPES = ALLOWED_TYPES.slice();
  var EXTRA_KEY = "owner_info";
  var BUYER_EXTRA_KEY = "buyer_tenant_info";
  var PRIVATE_KEYS = [EXTRA_KEY, BUYER_EXTRA_KEY];

  function fmtPhone(raw) {
    var P = root.BibiShared && root.BibiShared.Phone;
    return (P && typeof P.formatKr === "function") ? P.formatKr(raw) : String(raw == null ? "" : raw).trim();
  }
  /* 새 선택 목록(소유주·대리인·공동명의) 또는 예전 저장값(세입자)만 허용 */
  function cleanType(t) {
    var s = String(t == null ? "" : t).trim();
    return (ALLOWED_TYPES.indexOf(s) >= 0 || LEGACY_TYPES.indexOf(s) >= 0) ? s : "";
  }
  function isLegacyType(t) { return LEGACY_TYPES.indexOf(String(t == null ? "" : t).trim()) >= 0; }
  /* 어디로 내보내든(광고·공유·백업 요약) 매도(임대인) · 매수(임차인) 정보를 뺀 사본 */
  function stripExtra(extra) {
    if (!extra || typeof extra !== "object") return {};
    var out = {};
    Object.keys(extra).forEach(function (k) { if (PRIVATE_KEYS.indexOf(k) === -1) out[k] = extra[k]; });
    return out;
  }
  function sanitize(obj) {
    obj = obj || {};
    return { name: String(obj.name == null ? "" : obj.name).trim(), phone: fmtPhone(obj.phone), type: cleanType(obj.type) };
  }
  function sanitizeContact(obj) {
    var s = sanitize(obj);
    return { name: s.name, phone: s.phone };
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
    this.extraKey = opts.extraKey || EXTRA_KEY;
    this.withType = !!this.typeEl;
    if (this.phoneEl && root.BibiShared && root.BibiShared.Phone) {
      root.BibiShared.Phone.bind(this.phoneEl, { live: true });
    }
    /* 예전 '세입자' 임시 옵션은 사용자가 다른 구분을 고르면 즉시 지운다 */
    if (this.typeEl) {
      var self = this;
      this.typeEl.addEventListener("change", function () {
        if (!isLegacyType(self.typeEl.value)) self._dropLegacyOption();
      });
    }
  }

  OwnerContactSection.prototype._dropLegacyOption = function () {
    if (!this.typeEl) return;
    Array.prototype.slice.call(this.typeEl.querySelectorAll("option[data-legacy]")).forEach(function (o) {
      if (o.parentNode) o.parentNode.removeChild(o);
    });
  };
  OwnerContactSection.prototype._ensureLegacyOption = function (t) {
    if (!this.typeEl || !isLegacyType(t)) return;
    var has = Array.prototype.slice.call(this.typeEl.options).some(function (o) { return o.value === t; });
    if (has) return;
    var o = document.createElement("option");
    o.value = t;
    o.textContent = t;
    o.setAttribute("data-legacy", "1");
    this.typeEl.appendChild(o);
  };

  OwnerContactSection.prototype.getValue = function () {
    var v = sanitize({
      name: this.nameEl ? this.nameEl.value : "",
      phone: this.phoneEl ? this.phoneEl.value : "",
      type: this.typeEl ? this.typeEl.value : "",
    });
    if (!this.withType) return { name: v.name, phone: v.phone };
    return v;
  };

  OwnerContactSection.prototype.setValue = function (obj) {
    var s = sanitize(obj || {});
    if (this.nameEl) this.nameEl.value = s.name;
    if (this.phoneEl) this.phoneEl.value = s.phone;
    if (this.typeEl) {
      this._dropLegacyOption();
      if (isLegacyType(s.type)) this._ensureLegacyOption(s.type);
      this.typeEl.value = s.type;
    }
    return this.withType ? s : { name: s.name, phone: s.phone };
  };

  OwnerContactSection.prototype.clear = function () { return this.setValue({}); };

  /* extra_json 에 실을 때: 비어 있으면 이 섹션의 키를 지우고, 있으면 extraKey(owner_info · buyer_tenant_info)로 저장 */
  OwnerContactSection.prototype.applyToExtra = function (extra) {
    var ex = (extra && typeof extra === "object") ? extra : {};
    var v = this.getValue();
    if (isEmpty(v)) delete ex[this.extraKey];
    else ex[this.extraKey] = v;
    return ex;
  };

  OwnerContactSection.EXTRA_KEY = EXTRA_KEY;
  OwnerContactSection.BUYER_EXTRA_KEY = BUYER_EXTRA_KEY;
  OwnerContactSection.PRIVATE_KEYS = PRIVATE_KEYS;
  OwnerContactSection.ALLOWED_TYPES = ALLOWED_TYPES;
  OwnerContactSection.SELECTABLE_TYPES = SELECTABLE_TYPES;
  OwnerContactSection.LEGACY_TYPES = LEGACY_TYPES;
  OwnerContactSection.sanitize = sanitize;
  OwnerContactSection.sanitizeContact = sanitizeContact;
  OwnerContactSection.isEmpty = isEmpty;
  OwnerContactSection.stripExtra = stripExtra;
  OwnerContactSection.formatPhone = fmtPhone;
  OwnerContactSection.isLegacyType = isLegacyType;

  root.OwnerContactSection = OwnerContactSection;
  if (root.BibiShared) root.BibiShared.OwnerContactSection = root.OwnerContactSection;
  if (typeof module !== "undefined" && module.exports) module.exports = root.OwnerContactSection;
})(typeof window !== "undefined" ? window : this);
