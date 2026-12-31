/* ═══════════════════════════════════════════════════════════════════════════
 * modules/price_trend_chart.js — [2026.12.31.8] .54 4번 공시지가 추이 (비비맵 고유 디자인)
 *
 * PriceTrendChart — 토지 탭 「공시지가 추이」 카드 (map.js 에서 사용)
 *   · 비비맵 브랜드(네이비·로열블루·슬레이트) — 콘마켓식 주황 꺾은선/그라데이션/도넛 끝점 없음
 *   · 상단 2칸 카드: 「최근 공시지가 (평당/㎡당)」 · 「공시지가 총액」 + 「전년 대비 ±X.X%」 증감 배지
 *   · 차트: 슬림 연도별 막대(bar) + 부드러운 추세선(line) 혼합형
 *   · X축: 4~5년 간격 라벨('02 · '06 … '26), 호버/터치 시 해당 연도 금액 · 전년 대비 등락률 툴팁
 *   · 다크모드는 map.css 의 html[data-theme="dark"] 변수/규칙으로 연동 (색은 SVG 속성이 아니라 CSS class)
 *
 *   var html = PriceTrendChart.render(data, { pyeong: true });
 *   var chart = PriceTrendChart.mount(document.getElementById("landJigaTrend"), data, { pyeong: true });
 *   chart.setActive(idx);
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var PY = 3.305785;
  var VIEW_W = 340, VIEW_H = 152;
  var PAD_L = 8, PAD_R = 8, TOP_Y = 12, BASE_Y = 122, LABEL_Y = 143;

  function isNum(v) { return isFinite(Number(v)); }
  function round2(v) { return Math.round(Number(v) * 100) / 100; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  /* SVG text 안에서는 따옴표('26 등)를 그대로 둔다 */
  function escText(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function comma(n) {
    var v = Math.round(Math.abs(Number(n) || 0));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  /* 원 단위 큰 금액 → 만원 단위로 반올림한 짧은 표기: "7억 4,768만원" · "4,302억 3,156만원" (카드 폭에 맞게) */
  function fmtWonBig(won) {
    var n = Math.round((Number(won) || 0) / 1e4) * 1e4;
    if (n <= 0) return "-";
    var jo = Math.floor(n / 1e12), eok = Math.floor((n % 1e12) / 1e8), man = Math.round((n % 1e8) / 1e4);
    if (man >= 10000) { eok += 1; man = 0; }
    if (eok >= 10000) { jo += 1; eok = 0; }
    var parts = [];
    if (jo) parts.push(jo + "조");
    if (eok) parts.push(comma(eok) + "억");
    if (man || !parts.length) parts.push(comma(man) + "만원");
    var out = parts.join(" ");
    if (out.indexOf("만원") < 0) out += "원";
    return out;
  }

  /* ── 생성자 ──────────────────────────────────────────────────────────── */
  function PriceTrendChart(opts) {
    opts = opts || {};
    this.pyeong = opts.pyeong !== false;         /* true = 평당 표시(기본) */
    this.py = Number(opts.py) || PY;
    this._bound = null;
  }

  /* 데이터 정규화 — trend 는 만원/㎡ 배열, labels 는 연도 문자열 배열 */
  PriceTrendChart.prototype.normalize = function (data) {
    data = data || {};
    var trend = Array.isArray(data.trend) ? data.trend.map(function (v) { return Number(v) || 0; }) : [];
    var labels = (Array.isArray(data.labels) && data.labels.length === trend.length)
      ? data.labels.map(function (y) { return String(y); })
      : trend.map(function (_, i) { return String(2026 - (trend.length - 1 - i)); });
    var latestYear = labels.length ? labels[labels.length - 1] : "2026";
    var officialWon = Number(data.officialWon) || 0;
    if (!(officialWon > 0) && Number(data.officialPrice) > 0) officialWon = Math.round(Number(data.officialPrice) * 10000);
    if (!(officialWon > 0) && trend.length) officialWon = Math.round(trend[trend.length - 1] * 10000);
    var landSqm = Number(data.landSqm) || 0;
    var totalWon = (officialWon > 0 && landSqm > 0) ? Math.round(officialWon * landSqm) : 0;
    var n = trend.length;
    var latestMan = n ? trend[n - 1] : (officialWon / 10000);
    var prevMan = n > 1 ? trend[n - 2] : 0;
    var yoyPct = prevMan > 0 ? Math.round(((latestMan - prevMan) / prevMan) * 1000) / 10 : null;
    /* 연도별 전년 대비 등락률(%) */
    var yoys = trend.map(function (v, i) {
      if (i === 0) return null;
      var p = trend[i - 1];
      return p > 0 ? Math.round(((v - p) / p) * 1000) / 10 : null;
    });
    return { trend: trend, labels: labels, latestYear: latestYear, officialWon: officialWon, officialYm: String(data.officialYm || ""),
      landSqm: landSqm, totalWon: totalWon, latestMan: latestMan, yoyPct: yoyPct, yoys: yoys };
  };

  /* 원/㎡ 금액 → 현재 단위(평당/㎡당) 문자열 */
  PriceTrendChart.prototype.unitText = function (wonM2) {
    var w = Number(wonM2) || 0;
    if (this.pyeong) return comma(Math.round(w * this.py)) + "원/평";
    return comma(Math.round(w)) + "원/㎡";
  };

  /* 만원/㎡ 금액 → 현재 단위 문자열 */
  PriceTrendChart.prototype.tickText = function (manM2) {
    return this.unitText((Number(manM2) || 0) * 10000);
  };

  PriceTrendChart.prototype._unitLabel = function () { return this.pyeong ? "평당" : "㎡당"; };

  /* ── 상단 2칸 카드 + 증감 배지 ───────────────────────────────────────── */
  PriceTrendChart.prototype.cardsHtml = function (n) {
    var unitLbl = this._unitLabel();
    var mainVal, mainUnit, subOther = "";
    if (n.officialWon > 0) {
      mainVal = this.pyeong ? comma(Math.round(n.officialWon * this.py)) : comma(Math.round(n.officialWon));
      mainUnit = this.pyeong ? "원/평" : "원/㎡";
      subOther = this.pyeong
        ? "㎡당 " + comma(Math.round(n.officialWon)) + "원"
        : "평당 " + comma(Math.round(n.officialWon * this.py)) + "원";
    } else if (n.trend.length) {
      mainVal = comma(Math.round((this.pyeong ? n.latestMan * this.py : n.latestMan) * 10000));
      mainUnit = this.pyeong ? "원/평" : "원/㎡";
    } else {
      mainVal = "-"; mainUnit = "";
    }
    var ymTxt = n.officialYm ? (n.officialYm.replace(/^(\d{4})(\d{2})$/, "$1/$2").replace(/^(\d{4})(\d{2})(\d{2})$/, "$1/$2/$3")) : "";
    var basisTxt = (ymTxt ? ymTxt + " 기준" : "최근 기준") + (subOther ? " · " + subOther : "");
    var yoy = "";
    if (n.yoyPct != null) {
      var cls = n.yoyPct > 0 ? "up" : (n.yoyPct < 0 ? "down" : "flat");
      var arrow = n.yoyPct > 0 ? "▲" : (n.yoyPct < 0 ? "▼" : "—");
      yoy = '<span class="pt-yoy ' + cls + '" data-pt-yoy="' + n.yoyPct + '">전년 대비 ' + arrow + ' ' + Math.abs(n.yoyPct).toFixed(1) + '%</span>';
    }
    var totalVal = n.totalWon > 0 ? esc(fmtWonBig(n.totalWon)) : "-";
    var totalSub = n.landSqm > 0
      ? "대지 " + comma(n.landSqm) + "㎡ × 공시지가"
      : "대지면적 미확인";
    return '<div class="pt-cards">' +
      '<div class="pt-card pt-card-main">' +
        '<div class="pt-card-top"><span class="pt-card-k">최근 공시지가 <em>(' + unitLbl + ')</em></span>' + yoy + '</div>' +
        '<div class="pt-card-v" data-pt-main="1">' + esc(mainVal) + (mainUnit ? '<small>' + esc(mainUnit) + '</small>' : '') + '</div>' +
        '<div class="pt-card-s">' + esc(basisTxt) + '</div>' +
      '</div>' +
      '<div class="pt-card pt-card-total">' +
        '<div class="pt-card-top"><span class="pt-card-k">공시지가 총액</span></div>' +
        '<div class="pt-card-v" data-pt-total="1">' + totalVal + '</div>' +
        '<div class="pt-card-s">' + esc(totalSub) + '</div>' +
      '</div>' +
    '</div>';
  };

  /* ── 차트 SVG ────────────────────────────────────────────────────────── */
  PriceTrendChart.prototype.svgHtml = function (n) {
    var trend = n.trend, labels = n.labels, len = trend.length;
    var plotW = VIEW_W - PAD_L - PAD_R;
    var plotH = BASE_Y - TOP_Y;
    var step = plotW / len;
    var barW = Math.max(2.4, Math.min(9, step * 0.52));
    var maxV = Math.max.apply(null, trend);
    var yMax = maxV > 0 ? maxV * 1.08 : 1;

    var pts = trend.map(function (v, i) {
      var cx = PAD_L + (i + 0.5) * step;
      var h = Math.max(1.2, (Math.max(0, v) / yMax) * plotH);
      var y = BASE_Y - h;
      return { x: round2(cx), y: round2(y), h: round2(h), v: v, yr: labels[i] };
    });

    /* 가로 기준선(4단) — 옅은 슬레이트 눈금 */
    var grid = "";
    for (var g = 1; g <= 4; g++) {
      var gy = round2(BASE_Y - plotH * g / 4);
      grid += '<line class="pt-grid" x1="' + PAD_L + '" x2="' + (VIEW_W - PAD_R) + '" y1="' + gy + '" y2="' + gy + '"/>';
    }

    /* 슬림 연도별 막대 — 위 모서리만 둥글게 */
    var bars = pts.map(function (p, i) {
      var x = round2(p.x - barW / 2), w = round2(barW), r = round2(Math.min(1.8, w / 2, p.h / 2));
      var d = "M" + x + "," + round2(p.y + p.h) + " L" + x + "," + round2(p.y + r) +
        " Q" + x + "," + p.y + " " + round2(x + r) + "," + p.y +
        " L" + round2(x + w - r) + "," + p.y + " Q" + round2(x + w) + "," + p.y + " " + round2(x + w) + "," + round2(p.y + r) +
        " L" + round2(x + w) + "," + round2(p.y + p.h) + " Z";
      return '<path class="pt-bar" data-pt-bar="' + i + '" d="' + d + '"/>';
    }).join("");

    /* 부드러운 추세선 — 막대 윗변 중심을 지나는 3차 베지어 */
    var lineD = "";
    if (len >= 2) {
      lineD = "M" + pts[0].x + "," + pts[0].y;
      var t = 0.16;
      for (var i = 0; i < len - 1; i++) {
        var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        var c1x = round2(p1.x + (p2.x - p0.x) * t), c1y = round2(p1.y + (p2.y - p0.y) * t);
        var c2x = round2(p2.x - (p3.x - p1.x) * t), c2y = round2(p2.y - (p3.y - p1.y) * t);
        lineD += " C" + c1x + "," + c1y + " " + c2x + "," + c2y + " " + p2.x + "," + p2.y;
      }
    }
    var last = pts[len - 1];

    /* X축 라벨 — 마지막 연도 기준 4~5년 간격(최대 7개), 연도는 '26 형식 */
    var every = Math.max(1, Math.ceil(len / 7));
    var labelIdx = [];
    for (var k = len - 1; k >= 0; k -= every) labelIdx.push(k);
    if (labelIdx.length && labelIdx[labelIdx.length - 1] !== 0 && len - 1 - labelIdx[labelIdx.length - 1] > every) labelIdx.push(0);
    var xLabels = labelIdx.reverse().map(function (i) {
      var yr = String(labels[i] || "");
      var txt = yr.length >= 2 ? "'" + yr.slice(-2) : yr;
      return '<text class="pt-xlabel' + (i === len - 1 ? " on" : "") + '" data-pt-xlabel="' + i + '" x="' + pts[i].x + '" y="' + LABEL_Y + '" text-anchor="middle">' + escText(txt) + '</text>';
    }).join("");

    /* 호버/터치 영역 — 연도별 세로 열 */
    var hits = pts.map(function (p, i) {
      return '<rect class="pt-hit" data-pt-idx="' + i + '" data-x="' + p.x + '" data-y="' + p.y + '" data-yr="' + esc(p.yr) + '" data-val="' + p.v + '" x="' + round2(PAD_L + i * step) + '" y="0" width="' + round2(step + 0.4) + '" height="' + VIEW_H + '" fill="transparent"/>';
    }).join("");

    return '<svg class="pt-svg" viewBox="0 0 ' + VIEW_W + ' ' + VIEW_H + '" role="img" aria-label="연도별 개별공시지가 추이 막대·추세선 차트">' +
      grid +
      '<line class="pt-base" x1="' + PAD_L + '" x2="' + (VIEW_W - PAD_R) + '" y1="' + BASE_Y + '" y2="' + BASE_Y + '"/>' +
      '<g class="pt-bars">' + bars + '</g>' +
      (lineD ? '<path class="pt-line" d="' + lineD + '"/>' : '') +
      '<circle class="pt-dot" data-pt-dot="1" cx="' + last.x + '" cy="' + last.y + '" r="2.8"/>' +
      '<g class="pt-xlabels">' + xLabels + '</g>' +
      '<g class="pt-hits">' + hits + '</g>' +
    '</svg>';
  };

  /* ── 전체 HTML ───────────────────────────────────────────────────────── */
  PriceTrendChart.prototype.html = function (data) {
    var n = this.normalize(data);
    if (!n.trend.length) {
      var link = data && data.eumUrl
        ? '<button type="button" class="ext-link-btn" data-ext-url="' + esc(data.eumUrl) + '" data-ext-label="토지이음 공시지가" style="color:var(--accent);font-weight:700;">토지이음에서 공시지가 확인하기 ↗</button>'
        : "공시지가 데이터 없음";
      return '<div class="pt-wrap" data-price-trend="1"><div class="pt-empty">' + link + '</div></div>';
    }
    return '<div class="pt-wrap" data-price-trend="1" data-pt-count="' + n.trend.length + '">' +
      this.cardsHtml(n) +
      '<div class="pt-chart">' +
        '<div class="pt-chart-head">' +
          '<h3 class="pt-chart-title">연도별 공시지가 추이</h3>' +
          '<span class="pt-chart-unit">' + this._unitLabel() + ' · 원</span>' +
        '</div>' +
        '<div class="pt-chart-wrap" data-pt-wrap="1">' +
          this.svgHtml(n) +
          '<div class="pt-tip" data-pt-tip="1" hidden></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  };

  /* ── 바인딩 — 호버/터치/클릭 시 연도별 금액 · 전년 대비 등락률 툴팁 ───── */
  PriceTrendChart.prototype.bind = function (rootEl, data) {
    if (!rootEl) return null;
    var wrap = rootEl.querySelector("[data-pt-wrap]");
    if (!wrap) return null;
    var n = this.normalize(data);
    if (!n.trend.length) return null;
    var self = this;
    var tip = wrap.querySelector("[data-pt-tip]");
    var bars = wrap.querySelectorAll("[data-pt-bar]");
    var hits = wrap.querySelectorAll("[data-pt-idx]");
    var dot = wrap.querySelector("[data-pt-dot]");
    var xlabels = wrap.querySelectorAll("[data-pt-xlabel]");
    var lastIdx = n.trend.length - 1;
    var active = -1;

    function tipHtmlFor(i) {
      var val = n.trend[i];
      var yoy = n.yoys[i];
      var yoyHtml = "";
      if (yoy != null) {
        var cls = yoy > 0 ? "up" : (yoy < 0 ? "down" : "flat");
        var arrow = yoy > 0 ? "▲" : (yoy < 0 ? "▼" : "—");
        yoyHtml = '<em class="pt-tip-yoy ' + cls + '">전년 대비 ' + arrow + ' ' + Math.abs(yoy).toFixed(1) + '%</em>';
      } else {
        yoyHtml = '<em class="pt-tip-yoy flat">첫 공시 연도</em>';
      }
      return '<b>' + esc(n.labels[i]) + '년</b><span>' + esc(self.tickText(val)) + '</span>' + yoyHtml;
    }

    function setActive(idx, showTip) {
      idx = Math.max(0, Math.min(lastIdx, Number(idx)));
      active = idx;
      for (var b = 0; b < bars.length; b++) bars[b].classList.toggle("on", b === idx);
      var hit = hits[idx];
      if (hit && dot) {
        dot.setAttribute("cx", hit.getAttribute("data-x"));
        dot.setAttribute("cy", hit.getAttribute("data-y"));
      }
      for (var x = 0; x < xlabels.length; x++) {
        xlabels[x].classList.toggle("on", Number(xlabels[x].getAttribute("data-pt-xlabel")) === idx);
      }
      if (!tip) return;
      if (showTip === false) { tip.hidden = true; return; }
      tip.innerHTML = tipHtmlFor(idx);
      tip.hidden = false;
      var pct = (Number(hit.getAttribute("data-x")) / VIEW_W) * 100;
      tip.style.left = pct + "%";
      tip.classList.toggle("pt-tip-l", pct < 24);
      tip.classList.toggle("pt-tip-r", pct > 76);
    }

    for (var i = 0; i < hits.length; i++) {
      (function (h) {
        var idx = Number(h.getAttribute("data-pt-idx"));
        h.addEventListener("mouseenter", function () { setActive(idx, true); });
        h.addEventListener("click", function () { setActive(idx, true); });
        h.addEventListener("touchstart", function () { setActive(idx, true); }, { passive: true });
      })(hits[i]);
    }
    wrap.addEventListener("mouseleave", function () { setActive(lastIdx, false); });
    wrap.addEventListener("mouseenter", function () { if (active !== lastIdx) setActive(lastIdx, false); });

    /* 처음에는 마지막(최근) 연도를 강조 — 툴팁은 숨김 */
    active = -1;
    setActive(lastIdx, false);
    this._bound = { setActive: setActive, norm: n, el: rootEl };
    return this._bound;
  };

  /* ── 정적 편의 API ───────────────────────────────────────────────────── */
  PriceTrendChart.render = function (data, opts) {
    return new PriceTrendChart(opts).html(data || {});
  };
  PriceTrendChart.mount = function (rootEl, data, opts) {
    var c = new PriceTrendChart(opts);
    if (rootEl) rootEl.innerHTML = c.html(data || {});
    c.bind(rootEl, data || {});
    return c;
  };
  PriceTrendChart.PY = PY;

  root.PriceTrendChart = PriceTrendChart;
  if (root.BibiShared) root.BibiShared.PriceTrendChart = PriceTrendChart;
  if (typeof module !== "undefined" && module.exports) module.exports = PriceTrendChart;
})(typeof window !== "undefined" ? window : this);
