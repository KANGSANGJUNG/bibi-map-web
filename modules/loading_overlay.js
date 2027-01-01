/* ═══════════════════════════════════════════════════════════════════════════
 * modules/loading_overlay.js — [2026.12.31.7] .53 2번 공통 모듈
 *
 * LoadingOverlay — "조회 중" 차단 오버레이 창 (반투명 블러 + 스피너 + 진행 문구)
 *   · 버튼 글자를 '조회 중…'으로 바꾸지 않고, 창(호스트 요소) 위를 덮어 다른 입력·클릭을 막는다.
 *   · 조회 완료·실패·타임아웃(기본 15초 안전장치) 시 반드시 자동 해제된다.
 *   · CSS 는 모듈이 1회만 주입하므로 어느 화면에서든 같은 모습으로 재사용할 수 있다.
 *
 *   var ov = new LoadingOverlay({ hostSelector: "#formModal", message: "공적 자료 조회 중..." });
 *   ov.show();  ...  ov.hide();
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var STYLE_ID = "bibi-loading-overlay-style";
  var CSS = [
    ".bibi-loading-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;",
    "background:rgba(15,23,42,.38);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);",
    "z-index:4000;cursor:wait;overscroll-behavior:contain;animation:bibiLoadFade .15s ease-out;}",
    ".bibi-loading-overlay.bibi-loading-fixed{position:fixed;}",
    ".bibi-loading-box{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.97);",
    "border:1px solid #cbd5e1;border-radius:12px;padding:14px 18px;box-shadow:0 14px 40px rgba(0,0,0,.28);",
    "font-weight:700;font-size:var(--fs-body);color:#0f172a;letter-spacing:-.01em;max-width:86vw;",
    "font-family:'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,sans-serif;}",
    ".bibi-loading-spinner{flex:0 0 auto;width:18px;height:18px;border-radius:50%;border:2.5px solid #cbd5e1;",
    "border-top-color:#2563eb;animation:bibiLoadSpin .8s linear infinite;}",
    "@keyframes bibiLoadSpin{to{transform:rotate(360deg);}}",
    "@keyframes bibiLoadFade{from{opacity:0;}to{opacity:1;}}"
  ].join("");

  function ensureStyle() {
    if (typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function LoadingOverlay(opts) {
    opts = opts || {};
    this.host = opts.host || null;
    this.hostSelector = opts.hostSelector || null;
    this.message = opts.message || "공적 자료 조회 중...";
    this.timeoutMs = (opts.timeoutMs === 0) ? 0 : Number(opts.timeoutMs == null ? 15000 : opts.timeoutMs);
    this.onTimeout = opts.onTimeout || null;
    this.el = null;
    this.timer = null;
    this.visible = false;
    this._keyblock = null;
    this._prevOverflow = null;
  }

  LoadingOverlay.prototype._resolveHost = function () {
    if (this.host && this.host.nodeType) return this.host;
    if (this.hostSelector && typeof document !== "undefined") this.host = document.querySelector(this.hostSelector);
    if (!this.host && typeof document !== "undefined") this.host = document.body;
    return this.host;
  };

  LoadingOverlay.prototype.isVisible = function () { return !!this.visible; };

  LoadingOverlay.prototype._build = function () {
    if (this.el) return this.el;
    var el = document.createElement("div");
    el.className = "bibi-loading-overlay";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("aria-busy", "true");
    el.style.display = "none";
    el.innerHTML = '<div class="bibi-loading-box"><span class="bibi-loading-spinner" aria-hidden="true"></span><span class="bibi-loading-msg"></span></div>';
    this.el = el;
    return el;
  };

  LoadingOverlay.prototype.show = function (message) {
    if (typeof document === "undefined") return this;
    ensureStyle();
    var host = this._resolveHost();
    var el = this._build();
    if (message) this.message = message;
    var msgEl = el.querySelector(".bibi-loading-msg");
    if (msgEl) msgEl.textContent = this.message;
    if (el.parentNode !== host) host.appendChild(el);
    el.style.display = "flex";
    this.visible = true;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    var self = this;
    if (this.timeoutMs > 0) {
      this.timer = setTimeout(function () {
        self.timer = null;
        self.hide();
        if (typeof self.onTimeout === "function") { try { self.onTimeout(); } catch (e) {} }
      }, this.timeoutMs);
    }
    /* 오버레이가 떠 있는 동안 키보드(Enter·Tab 등)로 뒤쪽 버튼이 눌리지 않게 막는다 */
    if (!this._keyblock) {
      this._keyblock = function (ev) {
        if (!self.visible) return;
        if (ev.key === "F5" || ev.key === "F12") return;
        ev.stopPropagation();
        ev.preventDefault();
      };
      document.addEventListener("keydown", this._keyblock, true);
    }
    return this;
  };

  LoadingOverlay.prototype.hide = function () {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.visible = false;
    if (this.el) {
      try { this.el.style.display = "none"; } catch (e) {}
      try { if (this.el.parentNode) this.el.parentNode.removeChild(this.el); } catch (e2) {}
    }
    if (this._keyblock && typeof document !== "undefined") {
      try { document.removeEventListener("keydown", this._keyblock, true); } catch (e3) {}
      this._keyblock = null;
    }
    return this;
  };

  root.LoadingOverlay = LoadingOverlay;
  if (root.BibiShared) root.BibiShared.LoadingOverlay = LoadingOverlay;
  if (typeof module !== "undefined" && module.exports) module.exports = LoadingOverlay;
})(typeof window !== "undefined" ? window : this);
