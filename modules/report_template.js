/* ══════════════════════════════════════════════════════════════════════════
 * [2027.01.02.10] .97 1~8·17·18번 — 공용 사업성 분석 리포트 엔진 v2 (A4 세로 제안서)
 *
 *   · report_v2 확정 디자인(딥 네이비 표지 · KPI 카드 · 표 · 푸터)을 그대로 쓰는 단일 엔진.
 *   · 케이스별 하드코딩 금지 — 모델(M)만 넘기면 표지 + 선택한 목적의 섹션만 자동 조립한다.
 *       M = { dateDot, dateDash, office:{name, brokerLabel, phone, addr, regNo}, jibun, shortJibun,
 *             cover:{ titleMain, titleNo, subLine, basedLine, chips:[{t,gold}], kpis:[{label,value,subHtml,tone}],
 *                     conclusionHtml, conds:[{k,v}], bulletsHtml:[..], index:[{n,t,s}] },
 *             sections:[ { title, rightHtml, bodyHtml, footMid } ],
 *             foot:{ left, mid } }
 *   · 섹션은 위에서부터 01, 02, … 로 번호를 매기고 페이지 번호(0N / 0N)도 자동 계산한다.
 *   · 선택하지 않은 목적(또는 해당 없는 블록)은 모델에 섹션이 없으므로 빈 페이지 없이 빠진다.
 *   · CSS 는 deck_ui.css 끝(`.rpt-page` 범위)에 있다. 글자 크기는 전부 pt(인쇄 조판).
 * ══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var VERSION = "2027.01.02.11";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function num(v, d) { var x = Number(v); return isFinite(x) ? x : (d == null ? 0 : d); }

  /* ── 공용 조판 빌더 ── */
  function stitle(title, smallHtml) {
    return '<div class="stitle"><span class="dot"></span>' + esc(title) + (smallHtml ? '<small>' + smallHtml + '</small>' : '') + '</div>';
  }
  function card(innerHtml, cls) {
    return '<div class="card' + (cls ? ' ' + cls : '') + '">' + innerHtml + '</div>';
  }
  function table(o) {
    o = o || {};
    var cls = "tb" + (o.sm ? " sm" : "") + (o.cls ? " " + o.cls : "");
    return '<table class="' + cls + '">' + (o.head ? '<thead>' + o.head + '</thead>' : '') + '<tbody>' + (o.rows || []).join("") + '</tbody></table>';
  }
  function fig(innerHtml, capHtml, cls) {
    return '<div class="fig' + (cls ? ' ' + cls : '') + '">' + innerHtml + '</div>' + (capHtml ? '<div class="cap">' + capHtml + '</div>' : '');
  }
  function kvrow(k, vHtml) {
    return '<div class="kvrow"><span class="k">' + esc(k) + '</span><span class="v">' + vHtml + '</span></div>';
  }

  /* ── 개별공시지가 추이 SVG (만원/㎡) — 연도 라벨 · 최고점 · 최근값 ── */
  function trendSvg(trend, labels) {
    var vals = (trend || []).map(function (v) { return num(v); });
    if (vals.length < 2) return "";
    var yrs = (labels || []).map(function (x) { return String(x); });
    var W = 320, H = 110, x0 = 26, x1 = 314, y0 = 14, y1 = 84;
    var vmax0 = Math.max.apply(null, vals), vmin0 = Math.min.apply(null, vals);
    var padV = (vmax0 - vmin0) * 0.18 || vmax0 * 0.08 || 1;
    var vmin = Math.max(0, vmin0 - padV), vmax = vmax0 + padV;
    function px(i) { return x0 + i * (x1 - x0) / (vals.length - 1); }
    function py(v) { return y1 - (v - vmin) / (vmax - vmin) * (y1 - y0); }
    var pts = vals.map(function (v, i) { return [px(i), py(v)]; });
    var line = pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
    var area = "M" + pts[0][0].toFixed(1) + "," + pts[0][1].toFixed(1) + " " + pts.slice(1).map(function (p) { return "L" + p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ") + " L" + pts[pts.length - 1][0].toFixed(1) + "," + y1 + " L" + pts[0][0].toFixed(1) + "," + y1 + " Z";
    var dots = pts.slice(0, pts.length - 1).map(function (p) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.1" fill="#fff" stroke="#163E63" stroke-width="1.4"/>'; }).join("");
    var gmid = vmin + (vmax - vmin) * 0.5;
    var grid = [gmid, vmin0].map(function (g) {
      return '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + py(g).toFixed(1) + '" y2="' + py(g).toFixed(1) + '" stroke="#E3EAF1" stroke-width="0.8"/>' +
        '<text x="' + (x0 - 4) + '" y="' + (py(g) + 3).toFixed(1) + '" text-anchor="end" font-size="7.6" fill="#94A5B7">' + (Math.round(g * 10) / 10) + '</text>';
    }).join("");
    var imax = 0; vals.forEach(function (v, i) { if (v > vals[imax]) imax = i; });
    var last = pts[pts.length - 1];
    var peakTxt = imax !== vals.length - 1 ? ('<text x="' + (pts[imax][0] - 5).toFixed(1) + '" y="' + (pts[imax][1] - 2.5).toFixed(1) + '" text-anchor="' + (imax > vals.length / 2 ? "end" : "start") + '" font-size="8.2" fill="#163E63">최고 ' + (Math.round(vals[imax] * 10) / 10) + (yrs[imax] ? " (" + esc(yrs[imax].slice(2)) + ")" : "") + '</text>') : "";
    var xl = pts.map(function (p, i) {
      if (vals.length > 9 && i % 2 === 1 && i !== vals.length - 1) return "";
      return '<text x="' + p[0].toFixed(1) + '" y="100" text-anchor="middle" font-size="8.6" fill="#65798D">' + (yrs[i] ? esc(String(yrs[i]).slice(2)) : "") + '</text>';
    }).join("");
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:21.5mm;display:block" role="img" aria-label="연도별 개별공시지가 추이">' +
      '<defs><linearGradient id="rptPgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2C6AA0" stop-opacity=".26"/><stop offset="100%" stop-color="#2C6AA0" stop-opacity=".02"/></linearGradient></defs>' +
      grid + '<path d="' + area + '" fill="url(#rptPgg)"/>' +
      '<path d="M' + line.replace(/ /g, " L") + '" fill="none" stroke="#163E63" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3.3" fill="#C09B2E"/>' +
      '<text x="' + last[0].toFixed(1) + '" y="' + (Math.min(y1 - 2, last[1] + 19)).toFixed(1) + '" text-anchor="end" font-size="8.4" font-weight="700" fill="#8C6F16">' + (Math.round(vals[vals.length - 1] * 10) / 10) + '만원/㎡' + (yrs[yrs.length - 1] ? " (" + esc(yrs[yrs.length - 1]) + ")" : "") + '</text>' +
      peakTxt + xl +
      '<text x="' + (x0 - 4) + '" y="' + (y0 + 2) + '" text-anchor="end" font-size="7.2" fill="#94A5B7">만원/㎡</text></svg>';
  }

  /* ── 표지 ── */
  function coverPage(M, total) {
    var c = M.cover || {}, off = M.office || {};
    var kpis = (c.kpis || []).map(function (k, i) {
      return '<div class="kpi k' + (k.tone || (i + 1)) + '"><div class="kl">' + esc(k.label) + '</div>' +
        '<div class="kv">' + esc(k.value) + '</div>' +
        (k.subHtml ? '<div class="ks">' + k.subHtml + '</div>' : '') + '</div>';
    }).join("");
    var conds = (c.conds || []).map(function (r) { return kvrow(r.k, r.vHtml); }).join("");
    var bul = (c.bulletsHtml || []).map(function (b) { return '<li>' + b + '</li>'; }).join("");
    var index = (c.index || []).map(function (x) {
      return '<div class="idx"><div class="n">' + esc(x.n) + '</div><div class="t">' + esc(x.t) + '</div><div class="s">' + esc(x.s) + '</div></div>';
    }).join("");
    var chips = (c.chips || []).map(function (ch) {
      return '<span class="chip' + (ch.gold ? " gold" : "") + '">' + esc(ch.t) + '</span>';
    }).join("");
    /* 19번 — 표지 푸터에는 사무소명을 빼고 지번·리포트명만(사무소명은 헤더 1번 + 마지막 쪽 서명란 1번) */
    var footLeft = '<span><b>' + esc(M.shortJibun || M.jibun || "") + '</b> — 사업성 분석 리포트</span>';
    return '<section class="deck-slide rpt-page cover" data-deck-slide="1" data-rpt-page="1" data-rpt-cover="1">' +
      '<div class="hero"><div class="deco"></div><div class="deco2"></div>' +
      '<div class="hi">' +
        /* [2027.01.02.10] .97 19번 — 표지 헤더에 사무소명 딱 1번(로고 박스에 앞글자 반복 금지 · 깔끔한 타이포그래피) */
        '<div class="brandbar">' +
          '<div class="brand"><div><div class="t1">' + esc(off.name || "중개사무소") + '</div><div class="t2">' + esc(off.subLine || "사업성 분석 리포트") + '</div></div></div>' +
          '<div class="based">' + esc(M.dateDot || "") + ' 기준<br><b>' + esc(c.basedLine || "공공·민간 연동 데이터") + '</b></div>' +
        '</div>' +
        '<div class="eyebrow">FEASIBILITY STUDY REPORT</div>' +
        '<h1>' + esc(c.titleMain || "") + (c.titleNo ? ' <span>' + esc(c.titleNo) + '</span>' : "") + '</h1>' +
        '<div class="sub">' + esc(c.subLine || "") + '</div>' +
        '<div class="chips">' + chips + '</div>' +
      '</div></div>' +
      '<div class="p1body">' +
        '<div class="exsum"><span class="lab">EXECUTIVE SUMMARY</span><span class="rule"></span></div>' +
        (c.conclusionHtml ? '<div class="conclusion" id="rptConclusion">' + c.conclusionHtml + '</div>' : '') +
        '<div class="kpis">' + kpis + '</div>' +
        '<div class="p1cols">' +
          '<div class="panel"><h4><em>01</em>기본 분석 조건</h4>' + conds + '</div>' +
          '<div class="panel"><h4><em>02</em>핵심 요약</h4><ul class="bul">' + bul + '</ul></div>' +
        '</div>' +
        (index ? '<div class="p1idx">' + index + '</div>' : '') +
      '</div>' +
      '<div class="foot">' + footLeft +
        '<span>자료: ' + esc(M.dateDash || "") + ' 조회 · 수치는 모두 만원 단위 반올림</span>' +
        '<span class="pg">01 / ' + pad2(total) + '</span></div>' +
      '</section>';
  }

  /* ── 본문 섹션(01…) ── */
  function sectionPage(M, sec, no, pgNo, total) {
    /* 19번 — 중간 페이지 푸터는 지번·리포트명 + 페이지 번호 중심(사무소명 도배 금지) */
    var footLeft = '<span><b>' + esc(M.shortJibun || M.jibun || "") + '</b> — 사업성 분석 리포트</span>';
    return '<section class="deck-slide rpt-page" data-deck-slide="' + pgNo + '" data-rpt-page="' + pgNo + '" data-rpt-sec="' + no + '">' +
      '<div class="pad">' +
        '<div class="phead"><div class="hl"><span class="num">' + no + '</span><h2>' + esc(sec.title || "") + '</h2></div>' +
        '<div class="right">' + (sec.rightHtml || "") + '</div></div>' +
        '<div class="rpt-body" data-rpt-body="1">' + (sec.bodyHtml || "") + '</div>' +
      '</div>' +
      '<div class="foot">' + footLeft +
        '<span>' + esc(sec.footMid || (M.foot && M.foot.mid) || "") + '</span>' +
        '<span class="pg">' + pgNo + ' / ' + pad2(total) + '</span></div>' +
      '</section>';
  }

  function render(M) {
    M = M || {};
    var secs = (M.sections || []).filter(function (s) { return s && (s.bodyHtml || "").trim(); });
    var total = 1 + secs.length;
    var html = [coverPage(M, total)];
    secs.forEach(function (sec, i) {
      html.push(sectionPage(M, sec, pad2(i + 1), pad2(i + 2), total));
    });
    return { html: html.join(""), pages: total, sections: secs.map(function (s) { return s.title || ""; }) };
  }

  root.ReportTemplate = {
    VERSION: VERSION,
    render: render,
    trendSvg: trendSvg,
    stitle: stitle, card: card, table: table, fig: fig, kvrow: kvrow, esc: esc
  };
})(typeof window !== "undefined" ? window : this);
