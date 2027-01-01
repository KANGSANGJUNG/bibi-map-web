/* ═══════════════════════════════════════════════════════════════════════════
 * modules/price_trend_chart.js — [2026.12.31.8] .54 4번 → [2027.01.01.6] .72 15번 복원
 *
 * PriceTrendChart — 토지 탭 「공시지가 추이」 카드 (map.js 에서 사용)
 *   · [2027.01.01.6] .72 15번 — 막대+꺾은선 겹침 스타일을 버리고 이전(.53) 공시지가 추이의
 *     깔끔한 영역(area) + 꺾은선(line) + 활성 점(dot) 스타일로 복원. 색상만 현재 팔레트(로열블루·슬레이트)로 바꿨다.
 *   · 호버/클릭 툴팁은 차트 위쪽 여백(.pt-chart-wrap padding-top)에 띄워 꼭대기 점을 가리지 않는다.
 *   · 상단 2칸 카드(「최근 공시지가」·「공시지가 총액」·전년 대비 배지)는 그대로 유지.
 *
 *   var html = PriceTrendChart.render(data, { pyeong: true });
 *   var chart = PriceTrendChart.mount(document.getElementById("landJigaTrend"), data, { pyeong: true });
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var PY = 3.305785;
  var VIEW_W = 340, VIEW_H = 146;
  var PAD_L = 14, PAD_R = 14, TOP_Y = 10, BASE_Y = 114, LABEL_Y = 136;

  function isNum(v) { return isFinite(Number(v)); }
  function round2(v) { return Math.round(Number(v) * 100) / 100; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function escText(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function comma(n) {
    var v = Math.round(Math.abs(Number(n) || 0));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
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

  function PriceTrendChart(opts) {
    opts = opts || {};
    this.pyeong = opts.pyeong !== false;
    this.py = Number(opts.py) || PY;
    this._bound = null;
    this._seq = 0;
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
    var yoys = trend.map(function (v, i) {
      if (i === 0) return null;
      var p = trend[i - 1];
      return p > 0 ? Math.round(((v - p) / p) * 1000) / 10 : null;
    });
    return { trend: trend, labels: labels, latestYear: latestYear, officialWon: officialWon, officialYm: String(data.officialYm || ""),
      landSqm: landSqm, totalWon: totalWon, latestMan: latestMan, yoyPct: yoyPct, yoys: yoys };
  };

  PriceTrendChart.prototype.unitText = function (wonM2) {
    var w = Number(wonM2) || 0;
    if (this.pyeong) return comma(Math.round(w * this.py)) + "원/평";
    return comma(Math.round(w)) + "원/㎡";
  };
  PriceTrendChart.prototype.tickText = function (manM2) {
    return this.unitText((Number(manM2) || 0) * 10000);
  };
  PriceTrendChart.prototype._unitLabel = function () { return this.pyeong ? "평당" : "㎡당"; };

  /* ── 상단 2칸 카드 + 증감 배지 (유지) ──────────────────────────────── */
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

  /* ── 차트 SVG — 이전(.53) 깔끔한 영역+꺾은선 스타일 복원(현재 팔레트) ───── */
  PriceTrendChart.prototype.svgHtml = function (n) {
    var trend = n.trend, labels = n.labels, len = trend.length;
    var plotW = VIEW_W - PAD_L - PAD_R;
    var plotH = BASE_Y - TOP_Y;
    var maxV = Math.max.apply(null, trend);
    var minV = Math.min.apply(null, trend) * 0.65;
    var denom = (maxV - minV) || 1;
    var pts = trend.map(function (v, i) {
      var x = len === 1 ? (PAD_L + plotW / 2) : (PAD_L + (i / (len - 1)) * plotW);
      var y = BASE_Y - ((Number(v) - minV) / denom) * plotH;
      return { x: round2(x), y: round2(Math.max(TOP_Y - 2, Math.min(BASE_Y, y))), v: Number(v), yr: labels[i] };
    });
    var lineD = pts.map(function (p, i) { return (i === 0 ? "M" : "L") + p.x + "," + p.y; }).join(" ");
    var areaD = lineD + " L" + pts[pts.length - 1].x + "," + BASE_Y + " L" + pts[0].x + "," + BASE_Y + " Z";
    var lastIdx = len - 1, last = pts[lastIdx];
    var gradId = "ptAreaGrad_" + (++this._seq);
    var stepX = len > 1 ? plotW / (len - 1) : plotW;

    /* 가로 기준선(3단) — 옅은 슬레이트 눈금 */
    var grid = "";
    for (var g = 1; g <= 3; g++) {
      var gy = round2(BASE_Y - plotH * g / 3);
      grid += '<line class="pt-grid" x1="' + PAD_L + '" x2="' + (VIEW_W - PAD_R) + '" y1="' + gy + '" y2="' + gy + '"/>';
    }

    /* X축 라벨 — 이전처럼 연도 두 자리('02 … '26), 최근 연도 강조 */
    var every = Math.max(1, Math.ceil(len / 16));
    var xLabels = pts.map(function (p, i) {
      var yr = String(p.yr || "");
      var txt = yr.length >= 2 ? "'" + yr.slice(-2) : yr;
      var visible = (i === lastIdx) || (i % every === 0);
      return '<text class="pt-xlabel' + (i === lastIdx ? " on" : "") + '" data-pt-xlabel="' + i + '" x="' + p.x + '" y="' + LABEL_Y + '" text-anchor="middle"' + (visible ? "" : ' style="opacity:0;"') + '>' + escText(txt) + '</text>';
    }).join("");

    /* 호버/터치 히트 영역 */
    var hits = pts.map(function (p, i) {
      var hx = i === 0 ? 0 : p.x - stepX / 2;
      var hw = (i === 0 || i === lastIdx) ? (stepX / 2 + PAD_L) : stepX;
      return '<rect class="pt-hit" data-pt-idx="' + i + '" data-x="' + p.x + '" data-y="' + p.y + '" data-yr="' + esc(p.yr) + '" data-val="' + p.v + '" x="' + Math.max(0, round2(hx)) + '" y="0" width="' + round2(Math.min(VIEW_W, hw)) + '" height="' + VIEW_H + '" fill="transparent"/>';
    }).join("");

    return '<svg class="pt-svg" viewBox="0 0 ' + VIEW_W + ' ' + VIEW_H + '" role="img" aria-label="연도별 개별공시지가 추이 영역·꺾은선 차트">' +
      '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" style="stop-color: var(--pt-line); stop-opacity: .24"/>' +
        '<stop offset="100%" style="stop-color: var(--pt-line); stop-opacity: .02"/>' +
      '</linearGradient></defs>' +
      grid +
      '<line class="pt-base" x1="' + PAD_L + '" x2="' + (VIEW_W - PAD_R) + '" y1="' + BASE_Y + '" y2="' + BASE_Y + '"/>' +
      '<path class="pt-area" d="' + areaD + '" fill="url(#' + gradId + ')"/>' +
      '<path class="pt-line" d="' + lineD + '"/>' +
      '<line class="pt-guide" data-pt-guide="1" x1="' + last.x + '" y1="' + last.y + '" x2="' + last.x + '" y2="' + BASE_Y + '"/>' +
      '<circle class="pt-dot" data-pt-dot="1" cx="' + last.x + '" cy="' + last.y + '" r="4"/>' +
      '<g class="pt-xlabels">' + xLabels + '</g>' +
      '<g class="pt-hits">' + hits + '</g>' +
    '</svg>';
  };

  /* ── 전체 HTML ───────────────────────────────────────────────────────── */
  PriceTrendChart.prototype.html = function (data) {
    var n = this.normalize(data);
    if (!n.trend.length) {
      var link = data && data.eumUrl
        ? '<button type="button" class="ext-link-btn vb-btn ext" data-ext-url="' + esc(data.eumUrl) + '" data-ext-label="토지이음 공시지가">토지이음에서 공시지가 확인하기 ↗</button>'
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
          '<div class="pt-tip" data-pt-tip="1" hidden></div>' +
          this.svgHtml(n) +
        '</div>' +
      '</div>' +
    '</div>';
  };

  /* ── 바인딩 — 호버/터치/클릭 시 툴팁(차트 위쪽 여백) + 활성 점·안내선 ───── */
  PriceTrendChart.prototype.bind = function (rootEl, data) {
    if (!rootEl) return null;
    var wrap = rootEl.querySelector("[data-pt-wrap]");
    if (!wrap) return null;
    var n = this.normalize(data);
    if (!n.trend.length) return null;
    var self = this;
    var tip = wrap.querySelector("[data-pt-tip]");
    var hits = wrap.querySelectorAll("[data-pt-idx]");
    var dot = wrap.querySelector("[data-pt-dot]");
    var guide = wrap.querySelector("[data-pt-guide]");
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
      var hit = hits[idx];
      if (hit) {
        if (dot) { dot.setAttribute("cx", hit.getAttribute("data-x")); dot.setAttribute("cy", hit.getAttribute("data-y")); }
        if (guide) {
          guide.setAttribute("x1", hit.getAttribute("data-x")); guide.setAttribute("x2", hit.getAttribute("data-x"));
          guide.setAttribute("y1", hit.getAttribute("data-y"));
        }
      }
      for (var x = 0; x < xlabels.length; x++) {
        var ti = Number(xlabels[x].getAttribute("data-pt-xlabel"));
        xlabels[x].classList.toggle("on", ti === idx);
        if (ti === idx) xlabels[x].style.opacity = "1";
      }
      if (!tip) return;
      if (showTip === false || !hit) { tip.hidden = true; return; }
      tip.innerHTML = tipHtmlFor(idx);
      tip.hidden = false;
      /* [2027.01.01.6] .72 15번 — 툴팁은 차트 위쪽 여백(top:0)에 띄운다: 점·선을 가리지 않음 */
      var pct = (Number(hit.getAttribute("data-x")) / VIEW_W) * 100;
      tip.style.left = pct + "%";
      tip.classList.toggle("pt-tip-l", pct < 22);
      tip.classList.toggle("pt-tip-r", pct > 78);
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

    active = -1;
    setActive(lastIdx, false);
    this._bound = { setActive: setActive, norm: n, el: rootEl };
    return this._bound;
  };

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
