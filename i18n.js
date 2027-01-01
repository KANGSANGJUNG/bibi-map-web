/* 비비맵 다국어(i18n) 공용 스크립트 — 한국어(ko) · English(en) · 中文(zh) · 日本語(ja)
 * - 번역 사전: locales/{ko,en,zh,ja}.json  (키 = 한국어 원문, 값 = 번역)
 * - 선택 언어: localStorage["bibi_lang_v1"]
 * - 새로고침 없이 즉시 전환. 법정서식(#legalPrintArea/.lform/#legalFormBody)과 입력값(value)은 건드리지 않는다.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "bibi_lang_v1";
  // 국기 이모지(🇰🇷 등)는 Windows Chrome/Edge에서 KR/US 글자로 깨지므로
  // 모든 OS에서 똑같이 선명하게 보이는 인라인 SVG 국기(18×12px)로 그린다.
  var FLAG_SVG = {
    ko: '<svg viewBox="0 0 18 12" width="18" height="12" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect width="18" height="12" fill="#ffffff"/><g stroke="#1f2937" stroke-width="0.72" stroke-linecap="round"><path d="M1.5 2.7l2.3-1.35M1 3.8l2.3-1.35M0.5 4.9l2.3-1.35"/><path d="M14.2 8.65l2.3-1.35M13.7 9.75l2.3-1.35M13.2 10.85l2.3-1.35"/><path d="M14.2 2.7l2.3 1.35M14.7 3.8l2.3 1.35M15.2 4.9l2.3 1.35"/><path d="M1 8.65l2.3 1.35M1.5 9.75l2.3 1.35M0.5 7.55l2.3 1.35"/></g><circle cx="9" cy="6" r="3" fill="#cd2e3a"/><path d="M9 3a3 3 0 0 0 0 6a1.5 1.5 0 0 1 0-3a1.5 1.5 0 0 0 0-3z" fill="#0047a0"/></svg>',
    en: '<svg viewBox="0 0 18 12" width="18" height="12" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect width="18" height="12" fill="#ffffff"/><g fill="#b22234"><rect y="0" width="18" height="0.92"/><rect y="1.85" width="18" height="0.92"/><rect y="3.69" width="18" height="0.92"/><rect y="5.54" width="18" height="0.92"/><rect y="7.38" width="18" height="0.92"/><rect y="9.23" width="18" height="0.92"/><rect y="11.08" width="18" height="0.92"/></g><rect width="7.8" height="6.46" fill="#3c3b6e"/><g fill="#ffffff"><circle cx="1.4" cy="1.3" r="0.42"/><circle cx="3.2" cy="1.3" r="0.42"/><circle cx="5.0" cy="1.3" r="0.42"/><circle cx="6.6" cy="1.3" r="0.42"/><circle cx="2.3" cy="2.6" r="0.42"/><circle cx="4.1" cy="2.6" r="0.42"/><circle cx="5.9" cy="2.6" r="0.42"/><circle cx="1.4" cy="3.9" r="0.42"/><circle cx="3.2" cy="3.9" r="0.42"/><circle cx="5.0" cy="3.9" r="0.42"/><circle cx="6.6" cy="3.9" r="0.42"/><circle cx="2.3" cy="5.2" r="0.42"/><circle cx="4.1" cy="5.2" r="0.42"/><circle cx="5.9" cy="5.2" r="0.42"/></g></svg>',
    zh: '<svg viewBox="0 0 18 12" width="18" height="12" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect width="18" height="12" fill="#de2910"/><path d="M3.4 1.15L3.67 1.93L4.49 1.94L3.84 2.44L4.08 3.23L3.4 2.76L2.72 3.23L2.96 2.44L2.31 1.94L3.13 1.93Z" fill="#ffde00"/><g fill="#ffde00"><circle cx="5.8" cy="1.2" r="0.42"/><circle cx="6.7" cy="2.0" r="0.42"/><circle cx="6.7" cy="3.3" r="0.42"/><circle cx="5.8" cy="4.1" r="0.42"/></g></svg>',
    ja: '<svg viewBox="0 0 18 12" width="18" height="12" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect width="18" height="12" fill="#ffffff"/><circle cx="9" cy="6" r="3.4" fill="#bc002d"/></svg>'
  };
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

  /* [2027.01.01.19] .85 4번 — 매물관리(/) · 매물분석(/map) 이 같은 언어 설정을 공유한다.
     · 단일 저장 키 `bibi_lang_v1`: localStorage(같은 출처 공유 · 다른 탭 즉시 동기화) + 쿠키(같은 이름 · path=/)를 함께 쓴다.
     · 어느 한쪽에만 값이 있어도 읽히도록 localStorage → 쿠키 순서로 확인한다. */
  function readLangCookie() {
    try {
      var parts = String(document.cookie || "").split(/;\s*/);
      for (var i = 0; i < parts.length; i++) {
        var kv = parts[i].split("=");
        if (kv[0] === STORAGE_KEY && kv[1]) return decodeURIComponent(kv[1]);
      }
    } catch (e) {}
    return "";
  }
  function writeSavedLang(lang) {
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
    try { document.cookie = STORAGE_KEY + "=" + encodeURIComponent(lang) + "; path=/; max-age=31536000; SameSite=Lax"; } catch (e) {}
  }
  function getSavedLang() {
    try {
      var v = localStorage.getItem(STORAGE_KEY);
      if (v && isSupported(v)) return v;
    } catch (e) {}
    var c = readLangCookie();
    if (c && isSupported(c)) return c;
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
      var f = w.querySelector(".bibi-lang-ico");
      if (f) f.innerHTML = FLAG_SVG[meta.code] || "";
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
      writeSavedLang(lang);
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
    ".bibi-lang-btn{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 9px;border:1px solid var(--border,#334155);border-radius:999px;background:var(--surface-alt,var(--card,#172033));color:var(--ink,#f8fafc);font:700 var(--fs-sub)/1 'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto;-webkit-tap-highlight-color:transparent;transition:border-color .15s,background .15s}",
    ".bibi-lang-btn:hover{border-color:var(--accent,#2563eb)}",
    ".bibi-lang-ico{display:inline-flex;align-items:center;justify-content:center;width:18px;height:12px;line-height:0;flex:0 0 auto}",
    ".bibi-lang-flag{display:inline-flex;align-items:center;justify-content:center;width:18px;height:12px;line-height:0;flex:0 0 auto}",
    ".bibi-lang-ico svg,.bibi-lang-flag svg{display:block;width:18px;height:12px;border-radius:2px;box-shadow:0 0 0 1px rgba(148,163,184,.45)}",
    ".bibi-lang-cur{letter-spacing:.02em}",
    ".bibi-lang-caret{font-size:9px;opacity:.75;margin-left:-1px}",
    ".bibi-lang-menu{position:absolute;top:calc(100% + 6px);right:0;min-width:172px;background:var(--panel,#111827);border:1px solid var(--border,#334155);border-radius:10px;padding:4px;box-shadow:0 12px 30px rgba(0,0,0,.35);z-index:4000;display:flex;flex-direction:column;gap:2px}",
    ".bibi-lang-menu[hidden]{display:none}",
    ".bibi-lang-opt{display:flex;align-items:center;gap:8px;padding:8px 10px;border:0;border-radius:7px;background:transparent;color:var(--ink,#f8fafc);font:600 var(--fs-head)/1.2 'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;cursor:pointer;text-align:left;white-space:nowrap;width:100%}",
    ".bibi-lang-opt:hover{background:var(--card-hover,#223047)}",
    ".bibi-lang-opt[aria-selected='true']{color:var(--accent-text,#60a5fa);font-weight:800}",
    ".bibi-lang-check{display:inline-block;width:12px;text-align:center;opacity:0;flex:0 0 auto}",
    ".bibi-lang-opt[aria-selected='true'] .bibi-lang-check{opacity:1}",
    ".bibi-lang-code{margin-left:auto;font-size:var(--fs-sub);opacity:.55;font-weight:700}",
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
    var ico = document.createElement("span"); ico.className = "bibi-lang-ico"; ico.innerHTML = FLAG_SVG[cur] || "";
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
      var flg = document.createElement("span"); flg.className = "bibi-lang-flag"; flg.innerHTML = FLAG_SVG[l.code] || "";
      var nm = document.createElement("span"); nm.className = "bibi-lang-name"; nm.textContent = l.label;
      var cd = document.createElement("span"); cd.className = "bibi-lang-code"; cd.textContent = l.short;
      o.appendChild(chk); o.appendChild(flg); o.appendChild(nm); o.appendChild(cd);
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

    // 다국어 선택기는 매물관리(manager) 헤더에만 1개 둔다.
    // (매물분석·관리자·로그인 창 등 다른 화면에서는 드롭다운을 두지 않고 localStorage 값만 자동 적용)
    // 매물관리 헤더: `관리자` 버튼(#btnAdmin)과 자리를 서로 바꿔, 다국어 선택기가 #btnAdmin 자리(설정 왼쪽)에 온다.
    var settingsBtn = document.getElementById("btnSettings");
    if (settingsBtn && settingsBtn.parentElement) {
      var host = settingsBtn.parentElement;
      var dd1 = buildDropdown();
      var adminBtn = document.getElementById("btnAdmin");
      if (adminBtn && adminBtn.parentElement === host) host.insertBefore(dd1, adminBtn);
      else host.insertBefore(dd1, settingsBtn);
    }

    /* [2027.01.01.19] .85 4번 — 매물분석(/map) 헤더에도 매물관리와 같은 다국어 선택기를 둔다.
       · 위치: .cm-header-tools 맨 끝(폰/PC 보기 전환 버튼 오른쪽) — 매물관리의 설정 버튼 왼쪽 자리와 같은 순서
       · 같은 buildDropdown() · 같은 저장 키(bibi_lang_v1) → 페이지를 오가도 선택 언어가 그대로 유지된다 */
    var mapTools = document.querySelector(".cm-header-tools");
    if (mapTools && !mapTools.querySelector("[data-bibi-lang]") && !settingsBtn) {
      var dd2 = buildDropdown();
      var vmBtn = document.getElementById("viewModeSwitch");
      if (vmBtn && vmBtn.parentElement === mapTools) mapTools.insertBefore(dd2, vmBtn.nextSibling);
      else mapTools.appendChild(dd2);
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
