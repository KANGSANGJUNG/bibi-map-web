/* 비비맵 다국어(i18n) 공용 스크립트 — 한국어(ko) · English(en) · 中文(zh) · 日本語(ja)
 * - 번역 사전: locales/{ko,en,zh,ja}.json  (키 = 한국어 원문, 값 = 번역)
 * - 선택 언어: localStorage["bibi_lang_v1"]
 * - 새로고침 없이 즉시 전환. 법정서식(#legalPrintArea/.lform/#legalFormBody)과 입력값(value)은 건드리지 않는다.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "bibi_lang_v1";
  var LANGS = [
    { code: "ko", label: "한국어", short: "KO" },
    { code: "en", label: "English", short: "EN" },
    { code: "zh", label: "中文", short: "ZH" },
    { code: "ja", label: "日本語", short: "JA" }
  ];
  var DEFAULT_LANG = "ko";
  var ATTRS = ["placeholder", "title", "aria-label", "alt"];

  // 번역하지 않는 영역: 법정서식 원본/편집폼, 코드·스타일, 사용자 편집 영역, 언어 선택기 자신
  var SKIP_SELECTOR =
    "#legalPrintArea, .lform, #legalFormBody, #bibiLangWrap, .bibi-lang, [data-no-i18n], .no-i18n, " +
    "script, style, noscript, textarea, code, pre, svg, canvas, [contenteditable='true']";

  var cur = DEFAULT_LANG;
  var dict = {};            // 한국어 원문(공백 정규화) -> 번역
  var patterns = [];        // [[RegExp, replacement]]
  var dictCache = {};       // lang -> { strings, patterns }
  var ready = false;
  var loading = null;

  var nodeOrig = new WeakMap();     // Text -> 한국어 원문
  var nodeApplied = new WeakMap();  // Text -> 이 스크립트가 마지막으로 쓴 값
  var attrOrig = new WeakMap();     // Element -> { attr: 원문 }
  var attrApplied = new WeakMap();  // Element -> { attr: 마지막으로 쓴 값 }

  var observer = null;
  var queue = [];
  var flushTimer = null;

  function logErr(e) { try { console && console.warn && console.warn("[i18n]", e); } catch (_) {} }

  function normKey(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }

  function getSavedLang() {
    try {
      var v = localStorage.getItem(STORAGE_KEY);
      if (v && isSupported(v)) return v;
    } catch (e) {}
    return DEFAULT_LANG;
  }

  function isSupported(code) {
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i].code === code) return true;
    return false;
  }

  function langMeta(code) {
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i].code === code) return LANGS[i];
    return LANGS[0];
  }

  /* ── 번역 사전 로딩 ─────────────────────────────────────────── */
  function localeUrl(lang) {
    // 페이지 주소(/manager, /map, /admin 등) 기준 상대 경로 → /locales/<lang>.json
    return "locales/" + encodeURIComponent(lang) + ".json";
  }

  function loadLocale(lang) {
    if (lang === "ko") return Promise.resolve({ strings: {}, patterns: [] });
    if (dictCache[lang]) return Promise.resolve(dictCache[lang]);
    return fetch(localeUrl(lang), { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("locale " + lang + " " + r.status); return r.json(); })
      .then(function (data) {
        var strings = {};
        var raw = (data && data.strings) || {};
        Object.keys(raw).forEach(function (k) {
          var v = raw[k];
          if (typeof v !== "string" || !v) return;
          var nk = normKey(k);
          if (nk && v !== nk) strings[nk] = v;
        });
        var pats = [];
        ((data && data.patterns) || []).forEach(function (p) {
          if (!Array.isArray(p) || p.length < 2) return;
          try { pats.push([new RegExp(p[0]), String(p[1])]); } catch (e) {}
        });
        var out = { strings: strings, patterns: pats };
        dictCache[lang] = out;
        return out;
      });
  }

  function applyDict(lang) {
    if (lang === "ko") { dict = {}; patterns = []; }
    else {
      var d = dictCache[lang] || { strings: {}, patterns: [] };
      dict = d.strings; patterns = d.patterns;
    }
  }

  /* ── 문자열 번역 ─────────────────────────────────────────────── */
  function translatePart(core) {
    var v = dict[core];
    if (v != null) return v;
    for (var i = 0; i < patterns.length; i++) {
      var re = patterns[i][0];
      if (re.test(core)) {
        var out = core.replace(re, patterns[i][1]);
        if (out !== core) return out;
      }
    }
    return core;
  }

  function translateCore(core) {
    if (!core) return core;
    var v = dict[core];
    if (v != null) return v;
    for (var i = 0; i < patterns.length; i++) {
      var re = patterns[i][0];
      if (re.test(core)) {
        var out = core.replace(re, patterns[i][1]);
        if (out !== core) return out;
      }
    }
    // "상가 · 매매", "전용 30평 · 1층" 처럼 ' · '로 이어진 조합은 조각별로 번역
    if (core.indexOf(" · ") >= 0) {
      var parts = core.split(" · ");
      var changed = false;
      var mapped = parts.map(function (p) {
        var t = p.trim();
        if (!t) return p;
        var r = translatePart(normKey(t));
        if (r !== normKey(t)) changed = true;
        return r;
      });
      if (changed) return mapped.join(" · ");
    }
    return core;
  }

  function translateText(s) {
    if (cur === "ko" || !s) return s;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    if (!m) return s;
    var core = normKey(m[2]);
    if (!core) return s;
    var out = translateCore(core);
    if (out === core) return s;
    return m[1] + out + m[3];
  }

  function translatePlain(s) {
    if (cur === "ko" || typeof s !== "string" || !s) return s;
    var core = normKey(s);
    if (!core) return s;
    var out = translateCore(core);
    return out === core ? s : out;
  }

  /* ── DOM 적용 ──────────────────────────────────────────────── */
  function isSkipped(el) {
    if (!el || el.nodeType !== 1) return false;
    try { return !!el.closest(SKIP_SELECTOR); } catch (e) { return false; }
  }

  function processTextNode(node) {
    var parent = node.parentElement;
    if (!parent || isSkipped(parent)) return;
    var val = node.nodeValue;
    if (val == null) return;
    var hasLast = nodeApplied.has(node);
    var last = hasLast ? nodeApplied.get(node) : undefined;

    if (cur === "ko") {
      if (nodeOrig.has(node)) {
        var o0 = nodeOrig.get(node);
        if (val !== o0) node.nodeValue = o0;
        nodeApplied.delete(node);
      }
      return;
    }

    var orig;
    if (hasLast && val === last) orig = nodeOrig.get(node);
    else orig = val;  // 새 노드이거나 JS가 값을 새로 쓴 경우
    if (orig == null) return;

    var out = translateText(orig);
    if (out === orig) {
      if (hasLast) { nodeApplied.delete(node); nodeOrig.delete(node); }
      return;
    }
    nodeOrig.set(node, orig);
    nodeApplied.set(node, out);
    if (val !== out) node.nodeValue = out;
  }

  function processAttr(el, attr) {
    if (!el || el.nodeType !== 1 || isSkipped(el)) return;
    var val = el.getAttribute(attr);
    if (val == null) return;
    var om = attrOrig.get(el), am = attrApplied.get(el);
    var hasLast = !!(am && Object.prototype.hasOwnProperty.call(am, attr));
    var last = hasLast ? am[attr] : undefined;

    if (cur === "ko") {
      if (om && Object.prototype.hasOwnProperty.call(om, attr)) {
        var o0 = om[attr];
        if (val !== o0) el.setAttribute(attr, o0);
        if (am) delete am[attr];
      }
      return;
    }

    var orig = (hasLast && val === last) ? om[attr] : val;
    if (orig == null) return;
    var out = translateText(orig);
    if (out === orig) {
      if (am) delete am[attr];
      return;
    }
    if (!om) { om = {}; attrOrig.set(el, om); }
    if (!am) { am = {}; attrApplied.set(el, am); }
    om[attr] = orig; am[attr] = out;
    if (val !== out) el.setAttribute(attr, out);
  }

  function processElementAttrs(root) {
    var list;
    if (root.nodeType === 1) {
      list = root.querySelectorAll("[placeholder],[title],[aria-label],[alt]");
      // root 자신도 포함
      for (var a = 0; a < ATTRS.length; a++) if (root.hasAttribute(ATTRS[a])) processAttr(root, ATTRS[a]);
    } else if (root.querySelectorAll) {
      list = root.querySelectorAll("[placeholder],[title],[aria-label],[alt]");
    }
    if (!list) return;
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      for (var j = 0; j < ATTRS.length; j++) if (el.hasAttribute(ATTRS[j])) processAttr(el, ATTRS[j]);
    }
  }

  function walkRoot(root) {
    if (!root) return;
    if (root.nodeType === 3) { processTextNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1 && isSkipped(root)) return;
    processElementAttrs(root);
    var doc = root.nodeType === 9 ? root : root.ownerDocument || document;
    var walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n, batch = [];
    while ((n = walker.nextNode())) {
      batch.push(n);
      if (batch.length >= 400) { for (var i = 0; i < batch.length; i++) processTextNode(batch[i]); batch.length = 0; }
    }
    for (var k = 0; k < batch.length; k++) processTextNode(batch[k]);
  }

  function sweepAll() {
    if (document.documentElement) {
      walkRoot(document.documentElement);
    }
  }

  /* ── MutationObserver (동적 렌더링 대응) ───────────────────────── */
  function flush() {
    flushTimer = null;
    var list = queue; queue = [];
    if (!ready) return;
    if (list.length > 4000) { sweepAll(); return; }
    for (var i = 0; i < list.length; i++) {
      try { walkRoot(list[i]); } catch (e) { logErr(e); }
    }
  }

  function schedule(nodes) {
    if (!nodes || !nodes.length) return;
    for (var i = 0; i < nodes.length; i++) queue.push(nodes[i]);
    if (!flushTimer) flushTimer = setTimeout(flush, 30);
  }

  function onMutations(muts) {
    if (!ready) return;
    var added = [];
    for (var i = 0; i < muts.length; i++) {
      var m = muts[i];
      if (m.type === "childList") {
        for (var j = 0; j < m.addedNodes.length; j++) added.push(m.addedNodes[j]);
      } else if (m.type === "characterData") {
        added.push(m.target);
      } else if (m.type === "attributes") {
        try { processAttr(m.target, m.attributeName); } catch (e) { logErr(e); }
      }
    }
    if (added.length) schedule(added);
  }

  function startObserver() {
    if (observer || typeof MutationObserver === "undefined" || !document.documentElement) return;
    observer = new MutationObserver(onMutations);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  /* ── 언어 전환 ─────────────────────────────────────────────── */
  function setDocumentLang(lang) {
    try { document.documentElement.setAttribute("lang", lang === "zh" ? "zh-CN" : (lang === "ja" ? "ja" : (lang === "en" ? "en" : "ko"))); } catch (e) {}
  }

  function updateUI() {
    var meta = langMeta(cur);
    var wraps = document.querySelectorAll("[data-bibi-lang]");
    for (var i = 0; i < wraps.length; i++) {
      var w = wraps[i];
      var b = w.querySelector(".bibi-lang-cur");
      if (b) b.textContent = meta.short;
      var btn = w.querySelector(".bibi-lang-btn");
      if (btn) {
        btn.setAttribute("aria-label", cur === "ko" ? "언어 선택" : (cur === "en" ? "Select language" : (cur === "zh" ? "选择语言" : "言語を選択")));
        btn.setAttribute("title", cur === "ko" ? "언어 선택" : (cur === "en" ? "Language" : (cur === "zh" ? "语言" : "言語")));
      }
      var opts = w.querySelectorAll(".bibi-lang-opt");
      for (var j = 0; j < opts.length; j++) {
        var on = opts[j].getAttribute("data-lang") === cur;
        opts[j].setAttribute("aria-selected", on ? "true" : "false");
      }
    }
  }

  function closeMenus() {
    var menus = document.querySelectorAll(".bibi-lang-menu");
    for (var i = 0; i < menus.length; i++) menus[i].hidden = true;
    var btns = document.querySelectorAll(".bibi-lang-btn");
    for (var j = 0; j < btns.length; j++) btns[j].setAttribute("aria-expanded", "false");
  }

  function setLanguage(lang, opts) {
    if (!isSupported(lang)) lang = DEFAULT_LANG;
    opts = opts || {};
    var p = (lang === "ko") ? Promise.resolve() : loadLocale(lang);
    return p.then(function () {
      cur = lang;
      try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
      setDocumentLang(lang);
      if (ready) {
        applyDict(lang);
        sweepAll();
      }
      updateUI();
      closeMenus();
      if (!opts.silent) {
        try { window.dispatchEvent(new CustomEvent("bibi:langchange", { detail: { lang: lang } })); } catch (e) {}
      }
    }).catch(function (e) {
      logErr(e);
    });
  }

  /* ── 드롭다운 UI ───────────────────────────────────────────── */
  var CSS = [
    ".bibi-lang{position:relative;display:inline-flex;align-items:center;flex:0 0 auto;line-height:1}",
    ".bibi-lang-btn{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 9px;border:1px solid var(--border,#334155);border-radius:999px;background:var(--surface-alt,var(--card,#172033));color:var(--ink,#f8fafc);font:700 11.5px/1 -apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Pretendard','Malgun Gothic',sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto;-webkit-tap-highlight-color:transparent;transition:border-color .15s,background .15s}",
    ".bibi-lang-btn:hover{border-color:var(--accent,#2563eb)}",
    ".bibi-lang-ico{font-size:12px;line-height:1}",
    ".bibi-lang-cur{letter-spacing:.02em}",
    ".bibi-lang-caret{font-size:9px;opacity:.75;margin-left:-1px}",
    ".bibi-lang-menu{position:absolute;top:calc(100% + 6px);right:0;min-width:172px;background:var(--panel,#111827);border:1px solid var(--border,#334155);border-radius:10px;padding:4px;box-shadow:0 12px 30px rgba(0,0,0,.35);z-index:4000;display:flex;flex-direction:column;gap:2px}",
    ".bibi-lang-menu[hidden]{display:none}",
    ".bibi-lang-opt{display:flex;align-items:center;gap:8px;padding:8px 10px;border:0;border-radius:7px;background:transparent;color:var(--ink,#f8fafc);font:600 12.5px/1.2 -apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Pretendard','Malgun Gothic',sans-serif;cursor:pointer;text-align:left;white-space:nowrap;width:100%}",
    ".bibi-lang-opt:hover{background:var(--card-hover,#223047)}",
    ".bibi-lang-opt[aria-selected='true']{color:var(--accent-text,#60a5fa);font-weight:800}",
    ".bibi-lang-check{display:inline-block;width:12px;text-align:center;opacity:0;flex:0 0 auto}",
    ".bibi-lang-opt[aria-selected='true'] .bibi-lang-check{opacity:1}",
    ".bibi-lang-code{margin-left:auto;font-size:10.5px;opacity:.55;font-weight:700}",
    ".bibi-lang-auth{position:absolute;top:12px;right:12px;z-index:5}",
    ".auth-card{position:relative}",
    ".bibi-lang-mount-header{margin-left:auto}",
    ".bibi-lang-fixed{position:fixed;top:10px;right:10px;z-index:3500}",
    "@media (max-width:860px){.bibi-lang-caret{display:none}.bibi-lang-btn{padding:0 8px;gap:3px}.bibi-lang-auth{top:10px;right:10px}}",
    "html[data-theme='light'] .bibi-lang-btn{background:#f1f5f9;color:#0f172a;border-color:#cbd5e1}",
    "html[data-theme='light'] .bibi-lang-menu{background:#ffffff;border-color:#cbd5e1;box-shadow:0 12px 30px rgba(15,23,42,.18)}",
    "html[data-theme='light'] .bibi-lang-opt{color:#0f172a}",
    "html[data-theme='light'] .bibi-lang-opt:hover{background:#f1f5f9}",
    "html[data-theme='light'] .bibi-lang-opt[aria-selected='true']{color:#2563eb}"
  ].join("\n");

  function injectCSS() {
    if (document.getElementById("bibiLangCss")) return;
    var st = document.createElement("style");
    st.id = "bibiLangCss";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function buildDropdown(extraClass) {
    var wrap = document.createElement("div");
    wrap.className = "bibi-lang" + (extraClass ? " " + extraClass : "");
    wrap.setAttribute("data-bibi-lang", "1");
    wrap.setAttribute("data-no-i18n", "1");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bibi-lang-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("data-no-i18n", "1");
    var ico = document.createElement("span"); ico.className = "bibi-lang-ico"; ico.textContent = "🌐";
    var curEl = document.createElement("span"); curEl.className = "bibi-lang-cur"; curEl.textContent = langMeta(cur).short;
    var caret = document.createElement("span"); caret.className = "bibi-lang-caret"; caret.textContent = "▾";
    btn.appendChild(ico); btn.appendChild(curEl); btn.appendChild(caret);
    var menu = document.createElement("div");
    menu.className = "bibi-lang-menu";
    menu.setAttribute("role", "listbox");
    menu.hidden = true;
    LANGS.forEach(function (l) {
      var o = document.createElement("button");
      o.type = "button";
      o.className = "bibi-lang-opt";
      o.setAttribute("role", "option");
      o.setAttribute("data-lang", l.code);
      o.setAttribute("aria-selected", l.code === cur ? "true" : "false");
      var chk = document.createElement("span"); chk.className = "bibi-lang-check"; chk.textContent = "✓";
      var nm = document.createElement("span"); nm.className = "bibi-lang-name"; nm.textContent = l.label;
      var cd = document.createElement("span"); cd.className = "bibi-lang-code"; cd.textContent = l.short;
      o.appendChild(chk); o.appendChild(nm); o.appendChild(cd);
      o.addEventListener("click", function (ev) {
        ev.stopPropagation();
        setLanguage(l.code);
      });
      menu.appendChild(o);
    });
    btn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var willOpen = menu.hidden;
      closeMenus();
      if (willOpen) {
        menu.hidden = false;
        btn.setAttribute("aria-expanded", "true");
      }
    });
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    return wrap;
  }

  function mountDropdowns() {
    if (!document.body) return;
    var placed = [];

    // 1) 매물관리: 상단 ⚙️ 설정 버튼 바로 왼쪽
    var settingsBtn = document.getElementById("btnSettings");
    if (settingsBtn && settingsBtn.parentElement) {
      var dd1 = buildDropdown();
      settingsBtn.parentElement.insertBefore(dd1, settingsBtn);
      placed.push(dd1);
    }

    // 2) 관리자: 헤더의 매물관리 링크 앞
    var adminLink = document.querySelector("header.topbar a[href='manager'], header.topbar a[href='manager.html']");
    if (adminLink && adminLink.parentElement) {
      var dd2 = buildDropdown();
      adminLink.parentElement.insertBefore(dd2, adminLink);
      placed.push(dd2);
    }

    // 3) 매물분석: 상단 헤더 오른쪽 끝
    var cmHeader = document.querySelector(".cm-header");
    if (cmHeader) {
      var dd3 = buildDropdown("bibi-lang-mount-header");
      cmHeader.appendChild(dd3);
      placed.push(dd3);
    }

    // 4) 로그인 화면: 로그인 카드 우측 상단
    var authCard = document.querySelector("#authOverlay .auth-card");
    if (authCard) {
      var dd4 = buildDropdown("bibi-lang-auth");
      authCard.appendChild(dd4);
      placed.push(dd4);
    }

    // 5) 어디에도 못 붙였으면 화면 우측 상단 고정
    if (!placed.length) {
      var dd5 = buildDropdown("bibi-lang-fixed");
      document.body.appendChild(dd5);
    }

    // 바깥 클릭·ESC로 닫기
    document.addEventListener("click", function (ev) {
      var t = ev.target;
      if (t && t.closest && t.closest("[data-bibi-lang]")) return;
      closeMenus();
    }, true);
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") closeMenus();
    });

    updateUI();
  }

  /* ── alert/confirm 메시지도 번역 ─────────────────────────────── */
  function patchDialogs() {
    try {
      if (window.__bibiI18nDialogsPatched) return;
      window.__bibiI18nDialogsPatched = true;
      var _alert = window.alert, _confirm = window.confirm;
      window.alert = function (msg) { return _alert.call(window, translatePlain(String(msg == null ? "" : msg))); };
      window.confirm = function (msg) { return _confirm.call(window, translatePlain(String(msg == null ? "" : msg))); };
    } catch (e) {}
  }

  /* ── 초기화 ─────────────────────────────────────────────────── */
  function init() {
    injectCSS();
    cur = getSavedLang();
    setDocumentLang(cur);
    patchDialogs();
    mountDropdowns();
    startObserver();

    // 다른 탭에서 언어를 바꾸면 이 탭도 바로 따라간다
    window.addEventListener("storage", function (ev) {
      if (ev && ev.key === STORAGE_KEY && ev.newValue && isSupported(ev.newValue) && ev.newValue !== cur) {
        setLanguage(ev.newValue, { silent: true });
      }
    });

    var p = (cur === "ko") ? Promise.resolve() : loadLocale(cur);
    loading = p.then(function () {
      applyDict(cur);
      ready = true;
      if (cur !== "ko") sweepAll();
      updateUI();
    }).catch(function (e) { logErr(e); ready = true; });
    return loading;
  }

  window.BibiI18n = {
    languages: LANGS,
    get lang() { return cur; },
    get ready() { return loading || Promise.resolve(); },
    setLanguage: setLanguage,
    t: function (s) { return translateText(s); },
    sweep: function () { if (ready) sweepAll(); }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
