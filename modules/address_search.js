/* ═══════════════════════════════════════════════════════════════════════════
 * modules/address_search.js — [2027.01.02.4] .91 4번
 *
 * AddressSearch — 매물관리 자체 주소 검색 창(카카오 다음 우편번호 위젯 대체).
 *   · 서버 /api/address_search(카카오 로컬 REST 서버사이드 호출)로 도로명·지번·건물명을 검색하고,
 *     결과를 고르면 도로명주소 + 지번주소 + 우편번호(5자리 zonecode) + 건물명을 돌려준다.
 *   · 돌려주는 객체 모양은 기존 daum.Postcode oncomplete 와 같다:
 *       { roadAddress, jibunAddress, zonecode, buildingName, userSelectedType, address, lat, lng, ... }
 *   · 테마·글자 크기는 공통 CSS 변수(--fs-*, --bg, --surface, --ink, --border, --accent)만 쓴다.
 *
 * 사용:
 *   var h = AddressSearch.open({
 *     box: document.getElementById("postcodeEmbed"),
 *     query: "사직동 98-8",
 *     onSelect: function (data) { ... },
 *     onClose: function () {}
 *   });
 *   AddressSearch.close(h);
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  if (root.AddressSearch) return;

  var DEBOUNCE_MS = 280;
  var MIN_QUERY = 2;
  var MAX_RESULTS = 12;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function typeLabel(r) {
    if (r.type === "place") return "건물명";
    if (r.type === "jibun") return "지번";
    return "도로명";
  }

  function pickData(r) {
    /* daum.Postcode oncomplete 와 같은 모양 — 도로명 + 지번 + 우편번호(zonecode) + 건물명 */
    var road = String(r.roadAddress || r.road || "").trim();
    var jibun = String(r.jibunAddress || r.jibun || "").trim();
    var zone = String(r.zonecode || "").trim();
    var bname = String(r.buildingName || "").trim();
    var useJibun = String(r.userSelectedType || "") === "J" || (!road && jibun);
    var base = useJibun ? (jibun || road) : (road || jibun);
    var full = base + (bname && base.indexOf(bname) === -1 ? " (" + bname + ")" : "");
    return {
      roadAddress: road,
      jibunAddress: jibun,
      zonecode: zone,
      zone_no: zone,
      buildingName: bname,
      userSelectedType: useJibun ? "J" : "R",
      address: road || jibun,
      addressType: r.type === "place" ? "PLACE" : (useJibun ? "JIBUN" : "ROAD"),
      jibunNo: "",
      autoJibunAddress: jibun,
      autoRoadAddress: road,
      placeName: String(r.placeName || "").trim(),
      lat: r.lat, lng: r.lng,
      displayAddress: full,
      raw: r
    };
  }

  function create(box, opts) {
    opts = opts || {};
    var st = {
      box: box, opts: opts, seq: 0, timer: 0, results: [], active: -1, lastQ: "",
      root: null, input: null, list: null, status: null, busy: false, destroyed: false
    };

    box.innerHTML =
      '<div class="addr-search" id="addrSearchRoot">' +
        '<form class="addr-search-form" id="addrSearchForm" role="search" autocomplete="off">' +
          '<input type="text" class="addr-search-input" id="addrSearchInput" placeholder="도로명 · 지번 · 건물명으로 검색" ' +
            'aria-label="주소 검색어" autocomplete="off" spellcheck="false">' +
          '<button type="submit" class="btn btn-primary addr-search-btn" id="addrSearchBtn">검색</button>' +
        '</form>' +
        '<div class="addr-search-status" id="addrSearchStatus" role="status" aria-live="polite"></div>' +
        '<ul class="addr-search-list" id="addrSearchList" role="listbox" aria-label="주소 검색 결과"></ul>' +
        '<div class="addr-search-foot">도로명 + 건물번호, 지번(예: 사직동 98-8), 건물명으로 찾을 수 있어요. 결과를 누르면 주소가 입력됩니다.</div>' +
      '</div>';
    st.root = box.querySelector("#addrSearchRoot");
    st.input = box.querySelector("#addrSearchInput");
    st.list = box.querySelector("#addrSearchList");
    st.status = box.querySelector("#addrSearchStatus");
    var form = box.querySelector("#addrSearchForm");

    function setStatus(text, kind) {
      st.status.textContent = text || "";
      st.status.className = "addr-search-status" + (kind ? " " + kind : "");
    }

    function renderResults() {
      st.list.innerHTML = st.results.map(function (r, i) {
        var road = String(r.roadAddress || r.road || "").trim();
        var jibun = String(r.jibunAddress || r.jibun || "").trim();
        var bname = String(r.buildingName || "").trim();
        var zone = String(r.zonecode || "").trim();
        var main = road || jibun;
        var sub = [];
        if (jibun && jibun !== main) sub.push("지번 " + jibun);
        if (bname && main.indexOf(bname) === -1) sub.push(bname);
        var tag = typeLabel(r);
        return '<li class="addr-item' + (i === st.active ? " on" : "") + '" role="option" aria-selected="' + (i === st.active ? "true" : "false") + '" data-addr-idx="' + i + '">' +
          '<div class="addr-item-top">' +
            '<span class="addr-item-type">' + esc(tag) + '</span>' +
            '<span class="addr-item-main">' + esc(main) + '</span>' +
            (zone ? '<span class="addr-item-zone">우편번호 ' + esc(zone) + '</span>' : '') +
          '</div>' +
          (sub.length ? '<div class="addr-item-sub">' + esc(sub.join(" · ")) + '</div>' : '') +
        '</li>';
      }).join("");
      st.list.style.display = st.results.length ? "" : "none";
    }

    function renderEmpty(q) {
      st.results = []; st.active = -1;
      st.list.innerHTML = "";
      st.list.style.display = "none";
      st.status.innerHTML =
        '<span class="addr-search-empty">‘' + esc(q) + '’에 맞는 주소를 찾지 못했어요.<br>' +
        '도로명과 건물번호, 지번, 건물명을 바꿔 다시 검색해 보세요.</span>' +
        '<button type="button" class="addr-search-retry" data-addr-retry="1">다시 검색</button>';
      st.status.className = "addr-search-status empty";
      var rb = st.status.querySelector("[data-addr-retry]");
      if (rb) rb.addEventListener("click", function () { runSearch(st.input.value, true); });
    }

    function renderError() {
      st.results = []; st.active = -1;
      st.list.innerHTML = "";
      st.list.style.display = "none";
      st.status.innerHTML =
        '<span class="addr-search-empty">주소 검색 서비스에 연결하지 못했어요.<br>잠시 후 다시 시도해 주세요.</span>' +
        '<button type="button" class="addr-search-retry" data-addr-retry="1">다시 검색</button>';
      st.status.className = "addr-search-status error";
      var rb = st.status.querySelector("[data-addr-retry]");
      if (rb) rb.addEventListener("click", function () { runSearch(st.input.value, true); });
    }

    function pick(idx) {
      var r = st.results[idx];
      if (!r) return;
      var data = pickData(r);
      if (typeof st.opts.onSelect === "function") st.opts.onSelect(data, r);
    }

    function runSearch(q, force) {
      q = String(q == null ? "" : q).replace(/\s+/g, " ").trim();
      if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
      if (q.length < MIN_QUERY) {
        st.seq++;
        st.results = []; st.active = -1; st.lastQ = "";
        st.list.innerHTML = ""; st.list.style.display = "none";
        setStatus(q.length ? "주소를 " + MIN_QUERY + "글자 이상 입력해 주세요." : "도로명 · 지번 · 건물명을 입력해 주세요.", "");
        return;
      }
      if (!force && q === st.lastQ && st.results.length) return;
      st.lastQ = q;
      var seq = ++st.seq;
      st.busy = true;
      setStatus("주소를 찾는 중…", "loading");
      var url = "/api/address_search?q=" + encodeURIComponent(q);
      var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var abortTimer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 9000) : null;
      fetch(url, { credentials: "same-origin", signal: ctl ? ctl.signal : undefined })
        .then(function (res) { return res.json().then(function (j) { return { status: res.status, j: j }; }); })
        .then(function (out) {
          if (abortTimer) clearTimeout(abortTimer);
          if (st.destroyed || seq !== st.seq) return;
          st.busy = false;
          var j = out && out.j;
          if (!j || j.ok === false) { renderError(); return; }
          var rs = Array.isArray(j.results) ? j.results.slice(0, MAX_RESULTS) : [];
          st.results = rs; st.active = rs.length ? 0 : -1;
          if (!rs.length) { renderEmpty(q); return; }
          setStatus(rs.length + "건을 찾았어요. 결과를 누르면 주소가 입력됩니다.", "ok");
          renderResults();
        })
        .catch(function () {
          if (abortTimer) clearTimeout(abortTimer);
          if (st.destroyed || seq !== st.seq) return;
          st.busy = false;
          renderError();
        });
    }
    st.runSearch = runSearch;

    st.input.addEventListener("input", function () {
      if (st.timer) clearTimeout(st.timer);
      var v = st.input.value;
      st.timer = setTimeout(function () { runSearch(v, false); }, DEBOUNCE_MS);
    });
    st.input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!st.results.length) return;
        e.preventDefault();
        var n = st.results.length;
        st.active = (st.active + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
        renderResults();
      } else if (e.key === "Enter" && st.results.length && st.active >= 0) {
        e.preventDefault();
        pick(st.active);
      }
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (st.results.length && st.active >= 0 && st.input.value.trim() === st.lastQ) { pick(st.active); return; }
      runSearch(st.input.value, true);
    });
    st.list.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-addr-idx]") : null;
      if (!t) return;
      pick(Number(t.getAttribute("data-addr-idx")));
    });
    st.list.addEventListener("mousemove", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-addr-idx]") : null;
      if (!t) return;
      var idx = Number(t.getAttribute("data-addr-idx"));
      if (idx !== st.active) { st.active = idx; renderResults(); }
    });

    var startQ = String(opts.query || "").trim();
    if (startQ) {
      st.input.value = startQ;
      runSearch(startQ, true);
    } else {
      setStatus("도로명 · 지번 · 건물명을 입력해 주세요.", "");
    }
    setTimeout(function () { try { st.input.focus(); st.input.select(); } catch (e) {} }, 30);

    st.destroy = function () {
      st.destroyed = true;
      st.seq++;
      if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
      try { box.innerHTML = ""; } catch (e) {}
    };
    return st;
  }

  root.AddressSearch = {
    open: function (opts) {
      opts = opts || {};
      var box = opts.box;
      if (!box) return null;
      if (root.AddressSearch._cur && root.AddressSearch._cur.destroy) {
        try { root.AddressSearch._cur.destroy(); } catch (e) {}
      }
      var st = create(box, opts);
      root.AddressSearch._cur = st;
      return st;
    },
    close: function (st) {
      var cur = st || root.AddressSearch._cur;
      if (cur && cur.destroy) { try { cur.destroy(); } catch (e) {} }
      if (root.AddressSearch._cur === cur) root.AddressSearch._cur = null;
    },
    pickData: pickData
  };
})(typeof window !== "undefined" ? window : this);
