/* ═══════════════════════════════════════════════════════════════════════════
 * modules/standard_contract_forms.js — [2027.01.02.2] .89 6번
 *
 * StandardContractForms — 법무부 표준 임대차계약서(공식 PDF 원본) 서식 빌더
 *   · 주택임대차 표준계약서   (법무부 배포 · 2023. 10. 6. 개정, 원본: work/official-forms/contracts/housing_lease_2023.pdf)
 *   · 상가건물 임대차 표준계약서 (법무부 배포 · 2026. 5. 12. 개정, 원본: work/official-forms/contracts/commercial_lease_2026.pdf)
 *
 *   · 공식 PDF의 항목·순서·표 구조·특약·법적 고지문(별지)·서명란을 그대로 옮기고,
 *     편집(mode="edit")과 인쇄·미리보기(mode="print")가 같은 구조를 쓴다.
 *   · 입력칸은 data-lk(manager.js 의 _legalDraft["contract"] 자동 저장), 체크박스는
 *     data-lchk-field/token/single(manager.js 공통 체크박스 저장 로직)을 그대로 쓴다.
 *   · 매매계약서는 국가 표준 서식이 확인되지 않았으므로 기존 공인중개사법 시행령 제22조
 *     거래계약서 빌더(manager.js)를 그대로 유지한다.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  if (root.StandardContractForms) return;

  var CHECKS = {};
  var REV = {
    housing: "법무부 · 주택임대차 표준계약서 (개정 2023. 10. 6.)",
    commercial: "법무부 · 상가건물 임대차 표준계약서 (개정 2026. 5. 12.)",
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function token(g, o) { return g && g.label ? (g.label + " " + o) : String(o); }
  function parseChk(groups, raw) {
    var tokens = [], checked = {}, extra = [], i, j;
    for (i = 0; i < groups.length; i++) for (j = 0; j < groups[i].options.length; j++) tokens.push(token(groups[i], groups[i].options[j]));
    String(raw == null ? "" : raw).split(/[,·|\n]+|\s{2,}/).forEach(function (seg) {
      var t = String(seg || "").replace(/[□■☐☑▣✔]/g, "").replace(/\s+/g, " ").trim();
      if (!t) return;
      var hit = null;
      for (var q = 0; q < tokens.length; q++) { if (t === tokens[q] || t.slice(-tokens[q].length) === tokens[q]) { hit = tokens[q]; break; } }
      if (hit) checked[hit] = true;
      else if (extra.indexOf(t) === -1) extra.push(t);
    });
    return { checked: checked, extra: extra };
  }

  /* 리소스(manager.js) — kindOf(it) → "sale" | "housing" | "commercial" */
  function kindOf(it) {
    var deal = String((it && it.deal_type) || "");
    var rent = (deal === "월세" || deal === "전세" || deal === "단기임대");
    if (!rent) return "sale";
    var pt = String((it && it.prop_type) || "").trim();
    if (pt === "토지") return "sale";   /* 토지 임대차는 기존 시행령 제22조 빌더 유지 */
    var house = (pt === "아파트" || pt === "단독/다가구" || pt === "연립/다세대" || pt === "오피스텔");
    return house ? "housing" : "commercial";
  }

  function render(kind, mode, ctx) {
    ctx = ctx || {};
    var isEdit = (mode === "edit");
    var it = ctx.it || {};
    var s = ctx.s || {};
    var d = ctx.d || {};
    function vo(k) { return (d && d[k] != null) ? String(d[k]) : ""; }
    function E(v) { return esc(v); }
    function inTxt(k, ph, fallback) {
      if (isEdit) return '<input class="lin" data-lk="' + esc(k) + '" value="' + esc(vo(k)) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ">";
      var v = vo(k); if (!v && fallback != null) v = fallback;
      return esc(v);
    }
    function tx(k, rows, ph) {
      if (isEdit) return '<textarea class="lin" data-lk="' + esc(k) + '" rows="' + (rows || 2) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ">" + esc(vo(k)) + "</textarea>";
      return '<span class="pre">' + esc(vo(k)) + "</span>";
    }
    function dateInp(k) {
      if (isEdit) return '<span class="ldate-field"><input class="lin ldate-input" data-lk="' + esc(k) + '" data-ldate="' + esc(k) + '" value="' + esc(vo(k)) + '" placeholder="YYYY-MM-DD" autocomplete="off"><button type="button" class="lform-btn" data-ldate-open="' + esc(k) + '" aria-label="달력 열기">📅</button></span>';
      var v = String(vo(k) || "");
      var m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? (m[1] + "년 " + Number(m[2]) + "월 " + Number(m[3]) + "일") : (esc(v) || "&nbsp;&nbsp;&nbsp;&nbsp;년 &nbsp;&nbsp;월 &nbsp;&nbsp;일");
    }
    /* 체크박스 선택지 — 편집: 실제 <input type="checkbox">, 인쇄: ■/□ */
    function chk(k, groups, cls) {
      if (!CHECKS[k]) CHECKS[k] = groups;
      var gs = CHECKS[k];
      var raw = vo(k);
      var parsed = parseChk(gs, raw);
      if (isEdit) {
        return '<span class="lchk-inline ' + (cls || "") + '">' + gs.map(function (g) {
          var gl = g.label ? '<span class="lchk-glabel">' + esc(g.label) + "</span>" : "";
          return '<span class="lchk-inline-group">' + gl + g.options.map(function (o) {
            var tk = token(g, o);
            return '<label class="lchk-item"><input type="checkbox" data-lchk-field="' + esc(k) + '" data-lchk-token="' + esc(tk) + '" data-lchk-single="' + (g.single ? "1" : "0") + '"' + (parsed.checked[tk] ? " checked" : "") + "> " + esc(o) + "</label>";
          }).join("") + "</span>";
        }).join(" ") + "</span>";
      }
      return gs.map(function (g) {
        var gl = g.label ? "<b>" + esc(g.label) + "</b> " : "";
        return gl + g.options.map(function (o) {
          var tk = token(g, o);
          return '<span class="lform-chk">' + (parsed.checked[tk] ? "■" : "□") + " " + esc(o) + "</span>";
        }).join(" ");
      }).join(" &nbsp; ") + (parsed.extra.length ? ' <span class="lform-chk">' + esc(parsed.extra.join(", ")) + "</span>" : "");
    }
    function page(no, total, inner) {
      return '<section class="lform-page" data-lform-page="' + no + '"><div class="lform-page-head">(' + total + "쪽 중 제" + no + "쪽)</div>" + inner + "</section>";
    }
    function brokerSignTable(isComm) {
      var addr = s.office_addr || s.office_address || "";
      var col = function (tag, isFirst) {
        var ov = function (k) { return isFirst ? esc(vo(k) || "") : ""; };
        return '<td rowspan="6" class="sc-vlabel"><b>개<br>업<br>공<br>인<br>중<br>개<br>사</b></td>' +
          '<td>' + (isFirst ? "" : "") + "";
      };
      void col;
      function cell(v) { return esc(v || ""); }
      return '<table class="lform-tbl sc-sign">' +
        '<colgroup><col style="width:4.5%"><col style="width:11%"><col style="width:20%"><col style="width:11%"><col style="width:15%"><col style="width:9%"><col style="width:9%"><col style="width:13%"><col style="width:7.5%"></colgroup>' +
        '<tr><td rowspan="6" class="c"><b>개<br>업<br>공<br>인<br>중<br>개<br>사</b></td>' +
        '<th>사무소소재지</th><td colspan="3">' + cell(addr) + '</td><th>사무소소재지</th><td colspan="3">' + cell(vo("sc_agent2_addr")) + '</td></tr>' +
        '<tr><th>사무소명칭</th><td colspan="3">' + cell(s.office_name) + '</td><th>사무소명칭</th><td colspan="3">' + cell(vo("sc_agent2_name")) + '</td></tr>' +
        '<tr><th>대 표</th><td colspan="2">' + cell(s.broker_name) + ' <span class="sc-sig">서명 및 날인</span></td><th>대 표</th><td colspan="3">' + (isComm ? "" : "") + '<span class="sc-sig">서명 및 날인</span></td></tr>' +
        '<tr><th>등 록 번 호</th><td>' + cell(s.reg_no) + '</td><th>전화</th><td>' + cell(s.office_phone) + '</td><th>등 록 번 호</th><td colspan="3"><span class="sc-sig">서명 및 날인</span></td></tr>' +
        '<tr><th>소속공인중개사</th><td colspan="2"><span class="sc-sig">서명 및 날인</span></td><th>소속공인중개사</th><td colspan="3"><span class="sc-sig">서명 및 날인</span></td></tr>' +
        '</table>';
    }
    function partySignTable(isComm) {
      function party(label, pfx, isFirstParty) {
        var ps = isFirstParty ? "seller" : "buyer";
        var regLbl = isComm ? "주민등록번호<br>(법인등록번호)" : "주민등록번호";
        var nmLbl = isComm ? "성명<br>(회사명)" : "성 명";
        return '<tr><td rowspan="3" class="c"><b>' + label + '</b></td><th>주 &nbsp; 소</th><td colspan="6">' + inTxt(ps + "_addr", "주소") + '</td>' +
          '<td rowspan="3" class="c sc-sig">서명 또는<br>날인(인)</td></tr>' +
          '<tr><th>' + regLbl + '</th><td>' + inTxt(ps + "_birth", "주민등록번호") + '</td><th>전 &nbsp; 화</th><td>' + inTxt(ps + "_phone", "전화번호") + '</td><th>' + nmLbl + '</th><td colspan="2">' + inTxt(ps + "_name", "성명") + '</td></tr>' +
          '<tr><th>대 리 인</th><th>주 소</th><td>' + inTxt(pfx + "_agent_addr", "주소") + '</td><th>주민등록번호</th><td>' + inTxt(pfx + "_agent_regno", "주민등록번호") + '</td><th>성 명</th><td>' + inTxt(pfx + "_agent_name", "성명") + '</td></tr>';
      }
      return '<table class="lform-tbl sc-sign">' +
        '<colgroup><col style="width:5%"><col style="width:10%"><col style="width:11%"><col style="width:17%"><col style="width:10%"><col style="width:12%"><col style="width:13%"><col style="width:12%"><col style="width:10%"></colgroup>' +
        party("임<br>대<br>인", "sc_seller", true) +
        party("임<br>차<br>인", "sc_buyer", false) +
        '</table>' + brokerSignTable(isComm);
    }

    /* ───────────────────────── 주택임대차 표준계약서 ───────────────────────── */
    function housing() {
      var mgmtRows = [
        ["1. 일반관리비", "hl_mgmt_1", "2. 전기료", "hl_mgmt_2"],
        ["3. 수도료", "hl_mgmt_3", "4. 가스사용료", "hl_mgmt_4"],
        ["5. 난방비", "hl_mgmt_5", "6. 인터넷사용료", "hl_mgmt_6"],
        ["7. TV 사용료", "hl_mgmt_7", "8. 기타관리비", "hl_mgmt_8"],
      ];
      var p1 =
        '<div class="sc-notice">이 계약서는 법무부가 국토교통부·서울시 및 관련 전문가들과 함께 민법, 주택임대차보호법, 공인중개사법 등 관계법령에 근거하여 만들었습니다. 법의 보호를 받기 위해 【중요확인사항】(별지1)을 꼭 확인하시기 바랍니다.</div>' +
        '<div class="sc-title">주택임대차표준계약서</div>' +
        '<div class="sc-topcheck">' + chk("hl_deal_kind", [{ label: "", single: true, options: ["보증금 있는 월세", "전세", "월세"] }]) + "</div>" +
        '<div class="sc-partyline">임대인(이름 또는 법인명 기재)과 임차인(이름 또는 법인명 기재)은 아래와 같이 임대차 계약을 체결한다</div>' +
        '<div class="lform-sec">[임차주택의 표시]</div>' +
        '<table class="lform-tbl"><colgroup><col style="width:15%"><col style="width:15%"><col style="width:40%"><col style="width:12%"><col style="width:18%"></colgroup>' +
        '<tr><th>소 재 지</th><td colspan="4">' + inTxt("hl_addr", "도로명주소", it.road_address || it.address || "") + ' <span class="sc-sub">(도로명주소)</span></td></tr>' +
        '<tr><th>토 &nbsp; 지</th><th>지목</th><td>' + inTxt("jimok_pub", "지목") + ' &nbsp; 면적 ' + inTxt("hl_land_area", "㎡") + ' ㎡</td><td colspan="2" rowspan="2" class="c sc-sub">임차할부분 상세주소가<br>있는 경우 동·층·호 정확히 기재</td></tr>' +
        '<tr><th>건 &nbsp; 물</th><th>구조·용도</th><td>' + inTxt("structure", "구조") + " / " + inTxt("use_pub", "용도") + ' &nbsp; 면적 ' + inTxt("hl_bldg_area", "㎡") + ' ㎡</td></tr>' +
        '<tr><th>임차할부분</th><th>상세주소</th><td>' + inTxt("hl_part_addr", "동·층·호") + '</td><th>면 적</th><td>' + inTxt("hl_part_area", "㎡") + ' ㎡</td></tr>' +
        '</table>' +
        '<table class="lform-tbl"><colgroup><col style="width:15%"><col style="width:85%"></colgroup>' +
        '<tr><th>계약의종류</th><td>' + chk("hl_contract_kind", [{ label: "", single: true, options: ["신규 계약", "합의에 의한 재계약", "「주택임대차보호법」 제6조의3의 계약갱신요구권 행사에 의한 갱신계약"] }]) + '</td></tr>' +
        '<tr><th class="sc-sub">* 갱신 전<br>임대차계약<br>기간 및 금액</th><td class="sc-sub">계약 기간: ' + inTxt("hl_prev_period", "예: 2025.01.01 ~ 2026.12.31") + ' &nbsp; 보증금: ' + inTxt("hl_prev_deposit", "원") + ' 원, 차임: 월 ' + inTxt("hl_prev_rent", "원") + ' 원</td></tr>' +
        '</table>' +
        '<table class="lform-tbl"><colgroup><col style="width:15%"><col style="width:28.3%"><col style="width:28.3%"><col style="width:28.4%"></colgroup>' +
        '<tr><th>미납 국세·지방세</th><th>선순위 확정일자 현황</th><th colspan="2">확정일자 부여란</th></tr>' +
        '<tr><td>' + chk("hl_tax_arrears", [{ label: "", single: true, options: ["없음", "있음"] }]) + '<div class="sc-sub">(임대인 서명 또는 날인 &nbsp;&nbsp;&nbsp;&nbsp;)</div><div class="sc-sub">있음: 중개대상물 확인·설명서 제2쪽 Ⅱ. 개업공인중개사 세부 확인사항 ‘⑨ 실제 권리관계 또는 공시되지 않은 물건의 권리사항’에 기재</div></td>' +
        '<td>' + chk("hl_prior_confirm", [{ label: "", single: true, options: ["해당 없음", "해당 있음"] }]) + '<div class="sc-sub">(임대인 서명 또는 날인 &nbsp;&nbsp;&nbsp;&nbsp;)</div><div class="sc-sub">해당 있음: 중개대상물 확인·설명서 제2쪽 Ⅱ. 개업공인중개사 세부 확인사항 ‘⑨ 실제 권리관계 또는 공시되지 않은 물건의 권리사항’에 기재</div></td>' +
        '<td colspan="2" class="c sc-sub">주택임대차계약서를 제출하고 임대차 신고의 접수를 완료한 경우에는 별도로 확정일자 부여를 신청할 필요가 없습니다.</td></tr>' +
        '</table>' +
        '<div class="lform-sec">[계약내용]</div>' +
        '<div class="sc-article"><b class="t">제1조(보증금과 차임 및 관리비)</b> 위 부동산의 임대차에 관하여 임대인과 임차인은 합의에 의하여 보증금과 차임 및 관리비를 아래와 같이 지불하기로 한다.</div>' +
        '<table class="lform-tbl"><colgroup><col style="width:14%"><col style="width:86%"></colgroup>' +
        '<tr><th>보 증 금</th><td>금 ' + inTxt("deposit", "금액") + ' 원정(₩ ' + inTxt("hl_deposit_num", "숫자") + ' )</td></tr>' +
        '<tr><th>계 약 금</th><td>금 ' + inTxt("hl_deposit_contract", "금액") + ' 원정(₩ ' + inTxt("hl_deposit_contract_num", "숫자") + ')은 계약시에 지불하고 영수함. 영수자 (' + inTxt("hl_deposit_contract_rcv", "영수자") + ' 인)</td></tr>' +
        '<tr><th>중 도 금</th><td>금 ' + inTxt("hl_deposit_mid", "금액") + ' 원정(₩ ' + inTxt("hl_deposit_mid_num", "숫자") + ')은 ' + dateInp("hl_mid_date") + '에 지불하며</td></tr>' +
        '<tr><th>잔 &nbsp; 금</th><td>금 ' + inTxt("hl_deposit_balance", "금액") + ' 원정(₩ ' + inTxt("hl_deposit_balance_num", "숫자") + ')은 ' + dateInp("hl_balance_date") + '에 지불한다</td></tr>' +
        '<tr><th>차임(월세)</th><td>금 ' + inTxt("rent_pay_day", "월 차임 금액") + ' 원정은 매월 ' + inTxt("hl_rent_day", "일") + '일에 지불한다(입금계좌: ' + inTxt("hl_rent_account", "입금계좌") + ')</td></tr>' +
        '<tr><th rowspan="3">관 리 비</th><td><b>(정액인 경우)</b> 총액 금 ' + inTxt("hl_mgmt_total", "월 관리비 총액") + ' 원정(₩ ' + inTxt("hl_mgmt_total_num", "숫자") + ')<div class="sc-sub">월 10만원 이상인 경우 세부금액 기재</div>' +
        '<table class="lform-tbl sc-inner"><colgroup><col style="width:9%"><col style="width:20%"><col style="width:21%"><col style="width:9%"><col style="width:20%"><col style="width:21%"></colgroup>' +
        mgmtRows.map(function (r) { return '<tr><th>' + r[0] + '</th><td>금 ' + inTxt(r[1], "원") + ' 원정(₩ )</td><th>' + r[2] + '</th><td>금 ' + inTxt(r[3], "원") + ' 원정(₩ )</td></tr>'; }).join("") +
        '</table></td></tr>' +
        '<tr><td><b>(정액이 아닌 경우)</b><br>' + tx("hl_mgmt_note", 2, "관리비의 항목 및 산정방식을 기재(예: 세대별 사용량 비례, 세대수 비례)") + '</td></tr>' +
        '</table>' +
        '<div class="sc-footnote">이 계약서는 법무부가 국토교통부·서울시 및 관련 전문가들과 함께 민법, 주택임대차보호법, 공인중개사법 등 관계법령에 근거하여 만들었습니다. 법의 보호를 받기 위해 【중요확인사항】(별지1)을 꼭 확인하시기 바랍니다.</div>' +
        '<div class="sc-article"><b class="t">제2조(임대차기간)</b> 임대인은 임차주택을 임대차 목적대로 사용·수익할 수 있는 상태로 ' + dateInp("delivery_date") + '까지 임차인에게 인도하고, 임대차기간은 인도일로부터 ' + dateInp("hl_le_end") + '까지로 한다.</div>' +
        '<div class="sc-article"><b class="t">제3조(입주 전 수리)</b> 임대인과 임차인은 임차주택의 수리가 필요한 시설물 및 비용부담에 관하여 다음과 같이 합의한다.</div>' +
        '<table class="lform-tbl sc-dotted"><colgroup><col style="width:17%"><col style="width:83%"></colgroup>' +
        '<tr><th>수리 필요 시설</th><td>' + chk("hl_repair_need", [{ label: "", single: true, options: ["없음", "있음"] }]) + ' (수리할 내용: ' + inTxt("hl_repair_desc", "수리할 내용") + ')</td></tr>' +
        '<tr><th>수리 완료 시기</th><td>' + chk("hl_repair_when", [{ label: "", single: true, options: ["잔금지급 기일까지", "기타"] }]) + ' &nbsp; 잔금지급 기일: ' + dateInp("hl_repair_due") + ' &nbsp; 기타(' + inTxt("hl_repair_when_etc", "기타") + ')</td></tr>' +
        '<tr><th>약정한 수리 완료 시기까지 미 수리한 경우</th><td>' + chk("hl_repair_fail", [{ label: "", single: true, options: ["보증금 또는 차임에서 공제", "기타"] }]) + ' 기타(' + inTxt("hl_repair_fail_etc", "기타") + ')</td></tr>' +
        '</table>';

      var p2 =
        '<div class="sc-article"><b class="t">제4조(임차주택의 사용·관리·수선)</b> ① 임차인은 임대인의 동의 없이 임차주택의 구조변경 및 전대나 임차권 양도를 할 수 없으며, 임대차 목적인 주거 이외의 용도로 사용할 수 없다.<br>② 임대인은 계약 존속 중 임차주택을 사용·수익에 필요한 상태로 유지하여야 하고, 임차인은 임대인이 임차주택의 보존에 필요한 행위를 하는 때 이를 거절하지 못한다.<br>③ 임대인과 임차인은 계약 존속 중에 발생하는 임차주택의 수리 및 비용부담에 관하여 다음과 같이 합의한다. 다만, 합의되지 아니한 기타 수선비용에 관한 부담은 민법, 판례 기타 관습에 따른다.</div>' +
        '<table class="lform-tbl sc-dotted"><colgroup><col style="width:12%"><col style="width:88%"></colgroup>' +
        '<tr><th>임대인부담</th><td>' + tx("hl_landlord_burden", 2, "예: 난방, 상·하수도, 전기시설 등 주요설비 노후·불량 수선(민법 제623조)") + '</td></tr>' +
        '<tr><th>임차인부담</th><td>' + tx("hl_tenant_burden", 2, "예: 임차인의 고의·과실에 기한 파손, 전구 등 통상의 간단한 수선, 소모품 교체 비용") + '</td></tr>' +
        '</table>' +
        '<div class="sc-article">④ 임차인이 임대인의 부담에 속하는 수선비용을 지출한 때에는 임대인에게 그 상환을 청구할 수 있다.</div>' +
        '<div class="sc-article"><b class="t">제5조(계약의 해제)</b> 임차인이 임대인에게 중도금(중도금이 없을 때는 잔금)을 지급하기 전까지, 임대인은 계약금의 배액을 상환하고, 임차인은 계약금을 포기하고 이 계약을 해제할 수 있다.</div>' +
        '<div class="sc-article"><b class="t">제6조(채무불이행과 손해배상)</b> 당사자 일방이 채무를 이행하지 아니하는 때에는 상대방은 상당한 기간을 정하여 그 이행을 최고하고 계약을 해제할 수 있으며, 그로 인한 손해배상을 청구할 수 있다. 다만, 채무자가 미리 이행하지 아니할 의사를 표시한 경우의 계약해제는 최고를 요하지 아니한다.</div>' +
        '<div class="sc-article"><b class="t">제7조(계약의 해지)</b> ① 임차인은 본인의 과실 없이 임차주택의 일부가 멸실 기타 사유로 인하여 임대차의 목적대로 사용할 수 없는 경우에는 계약을 해지할 수 있다.<br>② 임대인은 임차인이 2기의 차임액에 달하도록 연체하거나, 제4조 제1항을 위반한 경우 계약을 해지할 수 있다.</div>' +
        '<div class="sc-article"><b class="t">제8조(갱신요구와 거절)</b> ① 임차인은 임대차기간이 끝나기 6개월 전부터 2개월 전까지의 기간에 계약갱신을 요구할 수 있다. 다만, 임대인은 자신 또는 그 직계존속·직계비속의 실거주 등 주택임대차보호법 제6조의3 제1항 각 호의 사유가 있는 경우에 한하여 계약갱신의 요구를 거절할 수 있다. ※ 별지2) 계약갱신거절통지서 양식 사용 가능<br>② 임대인이 주택임대차보호법 제6조의3 제1항 제8호에 따른 실거주를 사유로 갱신을 거절하였음에도 불구하고 갱신요구가 거절되지 아니하였더라면 갱신되었을 기간이 만료되기 전에 정당한 사유 없이 제3자에게 주택을 임대한 경우, 임대인은 갱신거절로 인하여 임차인이 입은 손해를 배상하여야 한다.<br>③ 제2항에 따른 손해배상액은 주택임대차보호법 제6조의3 제6항에 의한다.</div>' +
        '<div class="sc-article"><b class="t">제9조(계약의 종료)</b> 임대차계약이 종료된 경우에 임차인은 임차주택을 원래의 상태로 복구하여 임대인에게 반환하고, 이와 동시에 임대인은 보증금을 임차인에게 반환하여야 한다. 다만, 시설물의 노후화나 통상 생길 수 있는 파손 등은 임차인의 원상복구의무에 포함되지 아니한다.</div>' +
        '<div class="sc-article"><b class="t">제10조(비용의 정산)</b> ① 임차인은 계약종료 시 공과금과 관리비를 정산하여야 한다.<br>② 임차인은 이미 납부한 관리비 중 장기수선충당금을 임대인(소유자인 경우)에게 반환 청구할 수 있다. 다만, 관리사무소 등 관리주체가 장기수선충당금을 정산하는 경우에는 그 관리주체에게 청구할 수 있다.</div>' +
        '<div class="sc-article"><b class="t">제11조(분쟁의 해결)</b> 임대인과 임차인은 본 임대차계약과 관련한 분쟁이 발생하는 경우, 당사자 간의 협의 또는 주택임대차분쟁조정위원회의 조정을 통해 호혜적으로 해결하기 위해 노력한다.</div>' +
        '<div class="sc-article"><b class="t">제12조(중개보수 등)</b> 중개보수는 거래 가액의 ' + inTxt("hl_fee_rate", "%") + '%인 ' + inTxt("hl_fee_amount", "중개보수(원)") + ' 원(' + chk("hl_fee_vat", [{ label: "", single: true, options: ["부가가치세 포함", "불포함"] }]) + ')으로 임대인과 임차인이 각각 부담한다. 다만, 개업공인중개사의 고의 또는 과실로 인하여 중개의뢰인간의 거래행위가 무효·취소 또는 해제된 경우에는 그러하지 아니하다.</div>' +
        '<div class="sc-article"><b class="t">제13조(중개대상물 확인·설명서 교부)</b> 개업공인중개사는 중개대상물 확인·설명서를 작성하고 업무보증관계증서(공제증서등) 사본을 첨부하여 ' + dateInp("disc_issue_date") + ' 임대인과 임차인에게 각각 교부한다.</div>' +
        '<div class="lform-sec">[특약사항]</div>' +
        '<div class="sc-dotbox">' +
        '<div class="sc-p">· 주택을 인도받은 임차인은 ' + dateInp("hl_movein_reg_date") + '까지 주민등록(전입신고)과 주택임대차계약서상 확정일자를 받기로 하고, 임대인은 위 약정일자의 다음날까지 임차주택에 저당권 등 담보권을 설정할 수 없다.</div>' +
        '<div class="sc-p">· 임대인이 위 특약에 위반하여 임차주택에 저당권 등 담보권을 설정한 경우에는 임차인은 임대차계약을 해제 또는 해지할 수 있다. 이 경우 임대인은 임차인에게 위 특약 위반으로 인한 손해를 배상하여야 한다.</div>' +
        '<div class="sc-p">· 임대차계약을 체결한 임차인은 임대차계약 체결 시를 기준으로 임대인이 사전에 고지하지 않은 선순위 임대차 정보(주택임대차보호법 제3조의6 제3항)가 있거나 미납 또는 체납한 국세·지방세가 ' + inTxt("hl_arrears_limit", "원") + '원을 초과하는 것을 확인한 경우 임대차기간이 시작하는 날까지 제5조에도 불구하고 계약금 등의 명목으로 임대인에게 교부한 금전 기타 물건을 포기하지 않고 임대차계약을 해제할 수 있다.</div>' +
        '<div class="sc-p">· 주택임대차계약과 관련하여 분쟁이 있는 경우 임대인 또는 임차인은 법원에 소를 제기하기 전에 먼저 주택임대차분쟁조정위원회에 조정을 신청한다. (' + chk("hl_mediation", [{ label: "", single: true, options: ["동의", "미동의"] }]) + ')<br>&nbsp;&nbsp;※ 주택임대차분쟁조정위원회 조정을 통할 경우 60일(최대 90일) 이내 신속하게 조정 결과를 받아볼 수 있습니다.</div>' +
        '<div class="sc-p">· 주택의 철거 또는 재건축에 관한 구체적 계획 (' + chk("hl_rebuild_plan", [{ label: "", single: true, options: ["없음", "있음"] }]) + ' ※공사시기: ' + inTxt("hl_rebuild_when", "공사시기") + ' ※ 소요기간: ' + inTxt("hl_rebuild_months", "개월") + ' 개월)</div>' +
        '<div class="sc-p">· 상세주소가 없는 경우 임차인의 상세주소부여 신청에 대한 소유자 동의여부 (' + chk("hl_detail_addr_agree", [{ label: "", single: true, options: ["동의", "미동의"] }]) + ')</div>' +
        '<div class="sc-p"><b>그 밖의 특약사항</b><br>' + tx("special_terms", 4, "그 밖의 특약사항을 적어 주세요") + '</div>' +
        '</div>';

      var p3 =
        '<div class="sc-article">본 계약을 증명하기 위하여 계약 당사자가 이의 없음을 확인하고 각각 서명·날인 후 임대인, 임차인, 개업공인중개사는 매 장마다 간인하여, 각각 1통씩 보관한다. <span style="float:right">계약일: ' + dateInp("contract_date") + '</span></div>' +
        '<div class="lform-sec" style="border:0;background:#eef2f6;text-align:center;">※ 기 타</div>' +
        '<div class="sc-dotbox">' + tx("hl_etc", 2, "기타 사항") + '</div>' +
        partySignTable(false);

      var p4 =
        '<div class="sc-notice-big">법의 보호를 받기 위한 중요사항! 반드시 확인하세요</div>' +
        '<div class="sc-p">주택임대차 관련 분쟁은 전문가로 구성된 대한법률구조공단, 한국부동산원, 한국토지주택공사, 지방자치단체에 설치된 주택임대차분쟁조정위원회에서 신속하고 효율적으로 해결할 수 있습니다.</div>' +
        '<div class="sc-box"><h4>〈 계약 체결 시 꼭 확인하세요 〉</h4>' +
        '<div class="sc-p"><b>【대항력 및 우선변제권 확보】</b><br>① 임차인이 주택의 인도와 주민등록을 마친 때에는 그 다음날부터 제3자에게 임차권을 주장할 수 있고, 계약서에 확정일자까지 받으면 후순위권리자나 그 밖의 채권자에 우선하여 변제받을 수 있으며, 주택의 점유와 주민등록은 임대차 기간 중 계속 유지하고 있어야 합니다.<br>② 등기사항증명서, 미납국세·지방세, 다가구주택 확정일자 현황 등을 반드시 확인하여 선순위 권리자 및 금액을 확인하고 계약 체결여부를 결정하여야 보증금을 지킬 수 있습니다.<br>※ 임차인은 임대인의 동의를 받아 미납국세·지방세는 관할 세무서에서, 확정일자 현황은 관할 주민센터·등기소에서 확인할 수 있습니다.</div>' +
        '<div class="sc-p"><b>【임대차 신고의무 및 확정일자 부여 의제】</b><br>① 수도권 전역, 광역시, 세종시 및 도(道)의 시(市) 지역에서 보증금 6천만원 또는 월차임 30만원을 초과하여 주택임대차계약을 체결(금액의 변동이 있는 재계약·갱신계약 포함)한 경우, 임대인과 임차인은 계약체결일로부터 30일 이내에 시군구청에 해당 계약을 공동(계약서를 제출하는 경우 단독신고 가능)으로 신고하여야 합니다.<br>② 주택임대차계약서를 제출하고 임대차 신고의 접수를 완료한 경우, 임대차 신고필증상 접수완료일에 확정일자가 부여된 것으로 간주되므로, 별도로 확정일자 부여를 신청할 필요가 없습니다.</div>' +
        '</div>' +
        '<div class="sc-box"><h4>〈 계약기간 중 꼭 확인하세요 〉</h4>' +
        '<div class="sc-p"><b>【차임증액청구】</b><br>계약기간 중이나 임차인의 계약갱신요구권 행사로 인한 갱신 시 차임·보증금을 증액하는 경우에는 기존 차임·보증금의 5%를 초과하여 증액하지 못하고, 계약체결 또는 약정한 차임 등의 증액이 있은 후 1년 이내에는 하지 못합니다.</div>' +
        '<div class="sc-p"><b>【묵시적 갱신 등】</b><br>① 임대인은 임대차기간이 끝나기 6개월부터 2개월 전까지, 임차인은 2개월 전까지 각 상대방에게 계약을 종료하겠다거나 조건을 변경하여 재계약을 하겠다는 취지의 통지를 하지 않으면 종전 임대차와 동일한 조건으로 자동 갱신됩니다.<br>* 기존 규정은 1개월이고, ’20. 12. 10. 이후 최초로 체결되거나 갱신된 계약의 경우 2개월이 적용됩니다.<br>② 제1항에 따라 갱신된 임대차의 존속기간은 2년입니다. 이 경우, 임차인은 언제든지 계약을 해지할 수 있지만 임대인은 계약서 제7조의 사유 또는 임차인과의 합의가 있어야 계약을 해지할 수 있습니다.</div>' +
        '<div class="sc-p"><b>【계약갱신요구 등】</b><br>① 임차인이 임대차기간이 만료되기 6개월 전부터 2개월 전까지 사이에 계약갱신을 요구할 경우 임대인은 정당한 사유 없이 거절하지 못하고, 갱신거절 시 별지 2에 게재된 계약갱신 거절통지서 양식을 활용할 수 있습니다.<br>* 기존 규정은 1개월이고, ’20. 12. 10. 이후 최초로 체결되거나 갱신된 계약의 경우 2개월이 적용됩니다.<br>② 임차인은 계약갱신요구권을 1회에 한하여 행사할 수 있고, 이 경우 갱신되는 임대차의 존속기간은 2년, 나머지 조건은 전 임대차와 동일한 조건으로 다시 계약된 것으로 봅니다. 다만, 차임과 보증금의 증액은 청구 당시의 차임 또는 보증금 액수의 100분의 5를 초과하지 아니하는 범위에서만 가능합니다.<br>③ 묵시적 갱신이나 합의에 의한 재계약의 경우 임차인이 갱신요구권을 사용한 것으로 볼 수 없으므로, 임차인은 주택임대차보호법에 따라 임대기간 중 1회로 한정되어 인정되는 갱신요구권을 차후에 사용할 수 있습니다.</div>' +
        '</div>' +
        '<div class="sc-box"><h4>〈 계약종료 시 꼭 확인하세요 〉</h4>' +
        '<div class="sc-p"><b>【보증금액 증액시 확정일자 날인】</b><br>계약기간 중 보증금을 증액하거나, 재계약 또는 계약갱신 과정에서 보증금을 증액한 경우에는 증액된 보증금액에 대한 우선변제권을 확보하기 위하여 반드시 다시 확정일자를 받아야 합니다.</div>' +
        '</div>';

      var p5 =
        '<div class="sc-notice-big" style="background:#eef2f6;color:#111;border-color:#64748b;">별지2) 계약갱신 거절통지서</div>' +
        '<table class="lform-tbl sc-sign"><colgroup><col style="width:12%"><col style="width:38%"><col style="width:12%"><col style="width:38%"></colgroup>' +
        '<tr><th>임대인 성명</th><td>' + inTxt("gr_lessor_name", "성명") + '</td><th>임차인 성명</th><td>' + inTxt("gr_lessee_name", "성명") + '</td></tr>' +
        '<tr><th>주 소</th><td>' + inTxt("gr_lessor_addr", "주소") + '</td><th>주 소</th><td>' + inTxt("gr_lessee_addr", "주소") + '</td></tr>' +
        '<tr><th>연 락 처</th><td>' + inTxt("gr_lessor_phone", "연락처") + '</td><th>연 락 처</th><td>' + inTxt("gr_lessee_phone", "연락처") + '</td></tr>' +
        '<tr><th>임차목적물 주소</th><td colspan="3">' + inTxt("gr_property_addr", "주소", it.address || "") + '</td></tr>' +
        '<tr><th>임대차계약 기간</th><td colspan="3">' + inTxt("gr_lease_period", "예: 2025.01.01 ~ 2026.12.31") + '</td></tr>' +
        '</table>' +
        '<div class="sc-p">임대인(__________)은 임차인(__________)로부터 ____년 ____월 ____일 주택임대차계약의 갱신을 요구받았으나, 아래와 같은 법률상 사유로 위 임차인에게 갱신요구를 거절한다는 의사를 통지합니다.</div>' +
        '<table class="lform-tbl"><colgroup><col style="width:86%"><col style="width:14%"></colgroup>' +
        '<tr><th colspan="2">계약갱신거절 사유 (주택임대차보호법 제6조의3 제1항 각 호)</th></tr>' +
        [["1. 임차인이 2기의 차임액에 해당하는 금액에 이르도록 차임을 연체한 사실이 있는 경우", "gr_r1"],
         ["2. 임차인이 거짓이나 그 밖의 부정한 방법으로 임차한 경우", "gr_r2"],
         ["3. 서로 합의하여 임대인이 임차인에게 상당한 보상을 제공한 경우 (상당한 보상의 내용 : ", "gr_r3"],
         ["4. 임차인이 임대인의 동의 없이 목적 주택의 전부 또는 일부를 전대(轉貸)한 경우", "gr_r4"],
         ["5. 임차인이 임차한 주택의 전부 또는 일부를 고의나 중대한 과실로 파손한 경우", "gr_r5"],
         ["6. 임차한 주택의 전부 또는 일부가 멸실되어 임대차의 목적을 달성하지 못할 경우", "gr_r6"],
         ["7. 주택의 전부 또는 대부분을 철거·재건축하기 위하여 점유를 회복할 필요가 있는 경우", "gr_r7"],
         ["  7-1. 임대차계약 체결 당시 공사시기 및 소요기간 등을 포함한 철거 또는 재건축 계획을 임차인에게 구체적으로 고지하고 그 계획에 따르는 경우", "gr_r71"],
         ["  7-2. 건물이 노후·훼손 또는 일부 멸실되는 등 안전사고의 우려가 있는 경우", "gr_r72"],
         ["  7-3. 다른 법령에 따라 철거 또는 재건축이 이루어지는 경우", "gr_r73"],
         ["8. 임대인 또는 임대인의 직계존비속이 목적 주택에 실제 거주하려는 경우 (실거주자 성명: , 임대인과의 관계 : □ 본인 □ 직계존속 □ 직계비속)", "gr_r8"],
         ["9. 그 밖에 임차인이 임차인으로서의 의무를 현저히 위반하거나 임대차를 계속하기 어려운 중대한 사유가 있는 경우", "gr_r9"]].map(function (r) {
          return '<tr><td>' + r[0] + (r[0].slice(-4) === "내용 : " ? inTxt(r[1] + "_etc", "보상 내용") + ")" : "") + '</td><td class="c">' + chk(r[1], [{ label: "", single: true, options: ["해당"] }]) + '</td></tr>';
        }).join("") +
        '</table>' +
        '<div class="sc-p">* 위 계약갱신거절 사유를 보충설명하기 위한 구체적 사정<br>' + tx("gr_reason_detail", 2) + '</div>' +
        '<div class="sc-p">※ 선택하신 사유를 소명할 수 있는 문서 등 별도의 자료가 있는 경우, 해당 자료들을 본 통지서에 첨부하여 임차인에게 전달해 주시기 바랍니다.</div>' +
        '<div class="sc-p">작성일자 : ' + dateInp("gr_date") + ' &nbsp;&nbsp; 임대인 : ' + inTxt("gr_lessor_name2", "성명") + ' (서명 또는 날인)</div>' +
        '<div class="sc-footnote">* 거절통지의 효력은 위 계약갱신 거절통지서를 작성 및 발송한 후, 임차인에게 통지가 도달한 때에 발생합니다.</div>';

      return page(1, 4, p1) + page(2, 4, p2) + page(3, 4, p3) + page(4, 4, p4) + page(5, 4, p5);
    }

    /* ─────────────────────── 상가건물 임대차 표준계약서 ─────────────────────── */
    function commercial() {
      var mgmt = [
        ["1. 일반관리비", "cl_mgmt_1", "2. 청소비", "cl_mgmt_2"],
        ["3. 경비비", "cl_mgmt_3", "4. 소독비", "cl_mgmt_4"],
        ["5. 승강기유지비", "cl_mgmt_5", "6. 냉난방비·급탕비", "cl_mgmt_6"],
        ["7. 수선유지비", "cl_mgmt_7", "8. 위탁관리수수료", "cl_mgmt_8"],
        ["9. 전기료", "cl_mgmt_9", "10. 수도료", "cl_mgmt_10"],
        ["11. 가스사용료", "cl_mgmt_11", "12. 정화조수수료", "cl_mgmt_12"],
        ["13. 폐기물수수료", "cl_mgmt_13", "14. 건물보험료", "cl_mgmt_14"],
      ];
      var p1 =
        '<div class="sc-notice">이 계약서는 법무부에서 국토교통부·서울시·중소벤처기업부·소상공인진흥공단 등 유관 기관 및 학계 전문가와 함께 민법, 상가건물 임대차보호법, 공인중개사법 등 관계법령에 근거하여 만들었습니다. 법의 보호를 받기 위해 【중요확인사항】(별지)을 꼭 확인하시기 바랍니다.</div>' +
        '<div class="sc-title">상가건물 임대차 표준계약서</div>' +
        '<div class="sc-topcheck">' + chk("cl_deal_kind", [{ label: "", single: true, options: ["보증금 있는 월세", "전세", "월세"] }]) + '</div>' +
        '<div class="sc-partyline">임대인(이름 또는 법인명 기재)과 임차인(이름 또는 법인명 기재)은 아래와 같이 임대차 계약을 체결한다</div>' +
        '<div class="lform-sec">[임차 상가건물의 표시]</div>' +
        '<table class="lform-tbl"><colgroup><col style="width:15%"><col style="width:15%"><col style="width:40%"><col style="width:12%"><col style="width:18%"></colgroup>' +
        '<tr><th>소 재 지</th><td colspan="4">' + inTxt("cl_addr", "소재지", it.road_address || it.address || "") + '</td></tr>' +
        '<tr><th>토 &nbsp; 지</th><th>지목</th><td>' + inTxt("jimok_pub", "지목") + ' &nbsp; 면적 ' + inTxt("cl_land_area", "㎡") + ' ㎡</td><td colspan="2" class="sc-sub" rowspan="2">유의사항: 임차할 부분을 특정하기 위해서 도면을 첨부하는 것이 좋습니다.</td></tr>' +
        '<tr><th>건 &nbsp; 물</th><th>구조·용도</th><td>' + inTxt("structure", "구조") + " / " + inTxt("use_pub", "용도") + ' &nbsp; 면적 ' + inTxt("cl_bldg_area", "㎡") + ' ㎡</td></tr>' +
        '<tr><th>임차할부분</th><th>면 적</th><td>' + inTxt("cl_part_area", "㎡") + ' ㎡</td><td colspan="2" class="sc-sub">' + inTxt("cl_part_addr", "동·층·호(도면 첨부)") + '</td></tr>' +
        '</table>' +
        '<div class="lform-sec">[계약내용]</div>' +
        '<div class="sc-article"><b class="t">제1조(보증금과 차임 및 관리비)</b> 위 상가건물의 임대차에 관하여 임대인과 임차인은 합의에 의하여 보증금과 차임 및 관리비를 아래와 같이 지급하기로 한다.</div>' +
        '<table class="lform-tbl"><colgroup><col style="width:14%"><col style="width:86%"></colgroup>' +
        '<tr><th>보 증 금</th><td>금 ' + inTxt("deposit", "금액") + ' 원정(₩ ' + inTxt("cl_deposit_num", "숫자") + ' )</td></tr>' +
        '<tr><th>계 약 금</th><td>금 ' + inTxt("cl_deposit_contract", "금액") + ' 원정(₩ ' + inTxt("cl_deposit_contract_num", "숫자") + ')은 계약시에 지급하고 수령함. 수령인 (' + inTxt("cl_deposit_contract_rcv", "수령인") + ' 인)</td></tr>' +
        '<tr><th>중 도 금</th><td>금 ' + inTxt("cl_deposit_mid", "금액") + ' 원정(₩ ' + inTxt("cl_deposit_mid_num", "숫자") + ')은 ' + dateInp("cl_mid_date") + '에 지급하며</td></tr>' +
        '<tr><th>잔 &nbsp; 금</th><td>금 ' + inTxt("cl_deposit_balance", "금액") + ' 원정(₩ ' + inTxt("cl_deposit_balance_num", "숫자") + ')은 ' + dateInp("cl_balance_date") + '에 지급한다</td></tr>' +
        '<tr><th>차임(월세)</th><td>금 ' + inTxt("rent_pay_day", "월 차임 금액") + ' 원정(₩ )은 매월 ' + inTxt("cl_rent_day", "일") + '일에 지급한다. 부가세 ' + chk("cl_rent_vat", [{ label: "", single: true, options: ["불포함", "포함"] }]) + ' (입금계좌: ' + inTxt("cl_rent_account", "입금계좌") + ')</td></tr>' +
        '<tr><th>환산보증금</th><td>금 ' + inTxt("cl_converted_deposit", "금액") + ' 원정(₩ ' + inTxt("cl_converted_deposit_num", "숫자") + ')</td></tr>' +
        '<tr><th>관 리 비</th><td><b>(정액인 경우)</b> 총액 금 ' + inTxt("cl_mgmt_total", "월 관리비 총액") + ' 원정(₩ ' + inTxt("cl_mgmt_total_num", "숫자") + ')<div class="sc-sub">월 10만원 이상인 경우 세부금액 기재</div>' +
        '<table class="lform-tbl sc-inner"><colgroup><col style="width:11%"><col style="width:18%"><col style="width:21%"><col style="width:11%"><col style="width:18%"><col style="width:21%"></colgroup>' +
        mgmt.map(function (r) { return '<tr><th>' + r[0] + '</th><td>금 ' + inTxt(r[1], "원") + ' 원정(₩ )</td><th>' + r[2] + '</th><td>금 ' + inTxt(r[3], "원") + ' 원정(₩ )</td></tr>'; }).join("") +
        '</table>' +
        '<div class="sc-sub"><b>(정액이 아닌 경우)</b> 관리비의 항목 및 산정방식을 기재(예: 점포/호실별 사용량 비례, 점포/호실수 비례)</div>' + tx("cl_mgmt_note", 2) +
        '<div class="sc-sub"><b>(임차인이 직접 납부하는 공과금이 있는 경우)</b> 임차인이 직접 납부하는 공과금을 기재(예: 전기료, 수도료는 임차인이 별도로 직접 납부한다.)</div>' + tx("cl_utility_direct", 2) +
        '</td></tr>' +
        '</table>' +
        '<div class="sc-footnote">유의사항: ① 당해 계약이 환산보증금을 초과하는 임대차인 경우 확정일자를 부여받을 수 없고, 전세권 등을 설정할 수 있습니다. ② 보증금 보호를 위해 등기사항증명서, 미납국세, 상가건물 확정일자 현황 등을 확인하는 것이 좋습니다. ※ 미납국세·선순위확정일자 현황 확인방법은 "별지" 참조</div>' +
        '<div class="sc-footnote">이 계약서는 법무부에서 국토교통부·서울시·중소벤처기업부·소상공인진흥공단 등 유관 기관 및 학계 전문가와 함께 민법, 상가건물 임대차보호법, 공인중개사법 등 관계법령에 근거하여 만들었습니다. 법의 보호를 받기 위해 【중요확인사항】(별지)을 꼭 확인하시기 바랍니다.</div>' +
        '<div class="sc-article"><b class="t">제2조(임대차기간)</b> 임대인은 임차 상가건물을 임대차 목적대로 사용·수익할 수 있는 상태로 ' + dateInp("delivery_date") + '까지 임차인에게 인도하고, 임대차기간은 인도일로부터 ' + dateInp("cl_le_end") + '까지로 한다.</div>' +
        '<div class="sc-article"><b class="t">제3조(임차목적)</b> 임차인은 임차 상가건물을 ' + inTxt("cl_business_type", "업종") + ' (업종)을 위한 용도로 사용한다.</div>' +
        '<div class="sc-article"><b class="t">제4조(사용·관리·수선)</b> ① 임차인은 임대인의 동의 없이 임차 상가건물의 구조·용도 변경 및 전대나 임차권 양도를 할 수 없다.<br>② 임대인은 계약 존속 중 임차 상가건물을 사용·수익에 필요한 상태로 유지하여야 하고, 임차인은 임대인이 임차 상가건물의 보존에 필요한 행위를 하는 때 이를 거절하지 못한다.<br>③ 임차인이 임대인의 부담에 속하는 수선비용을 지출한 때에는 임대인에게 그 상환을 청구할 수 있다.</div>' +
        '<div class="sc-article"><b class="t">제5조(계약의 해제)</b> 임차인이 임대인에게 중도금(중도금이 없을 때는 잔금)을 지급하기 전까지, 임대인은 계약금의 배액을 상환하고, 임차인은 계약금을 포기하고 계약을 해제할 수 있다.</div>';

      var p2 =
        '<div class="sc-article"><b class="t">제6조(채무불이행과 손해배상)</b> 당사자 일방이 채무를 이행하지 아니하는 때에는 상대방은 상당한 기간을 정하여 그 이행을 최고하고 계약을 해제할 수 있으며, 그로 인한 손해배상을 청구할 수 있다. 다만, 채무자가 미리 이행하지 아니할 의사를 표시한 경우의 계약해제는 최고를 요하지 아니한다.</div>' +
        '<div class="sc-article"><b class="t">제7조(계약의 해지)</b> ① 임차인은 본인의 과실 없이 임차 상가건물의 일부가 멸실 기타 사유로 인하여 임대차의 목적대로 사용, 수익할 수 없는 때에는 임차인은 그 부분의 비율에 의한 차임의 감액을 청구할 수 있다. 이 경우에 그 잔존부분만으로 임차의 목적을 달성할 수 없는 때에는 임차인은 계약을 해지할 수 있다.<br>② 임대인은 임차인이 3기의 차임액에 달하도록 차임을 연체하거나, 제4조 제1항을 위반한 경우 계약을 해지할 수 있다.</div>' +
        '<div class="sc-article"><b class="t">제8조(계약의 종료와 권리금회수기회 보호)</b> ① 계약이 종료된 경우에 임차인은 임차 상가건물을 원상회복하여 임대인에게 반환하고, 이와 동시에 임대인은 보증금을 임차인에게 반환하여야 한다.<br>② 임대인은 임대차기간이 끝나기 6개월 전부터 임대차 종료 시까지 「상가건물임대차보호법」 제10조의4 제1항 각 호의 어느 하나에 해당하는 행위를 함으로써 권리금 계약에 따라 임차인이 주선한 신규임차인이 되려는 자로부터 권리금을 지급받는 것을 방해하여서는 아니 된다. 다만, 「상가건물임대차보호법」 제10조 제1항 각 호의 어느 하나에 해당하는 사유가 있는 경우에는 그러하지 아니하다.<br>③ 임대인이 제2항을 위반하여 임차인에게 손해를 발생하게 한 때에는 그 손해를 배상할 책임이 있다. 이 경우 그 손해배상액은 신규임차인이 임차인에게 지급하기로 한 권리금과 임대차 종료 당시의 권리금 중 낮은 금액을 넘지 못한다.<br>④ 임차인은 임대인에게 신규임차인이 되려는 자의 보증금 및 차임을 지급할 자력 또는 그 밖에 임차인으로서의 의무를 이행할 의사 및 능력에 관하여 자신이 알고 있는 정보를 제공하여야 한다.</div>' +
        '<div class="sc-article"><b class="t">제9조(재건축 등 계획과 갱신거절)</b> 임대인이 계약 체결 당시 공사시기 및 소요기간 등을 포함한 철거 또는 재건축 계획을 임차인에게 구체적으로 고지하고 그 계획에 따르는 경우, 임대인은 임차인이 상가건물임대차보호법 제10조 제1항 제7호에 따라 계약갱신을 요구하더라도 계약갱신의 요구를 거절할 수 있다.</div>' +
        '<div class="sc-article"><b class="t">제10조(비용의 정산)</b> ① 임차인은 계약이 종료된 경우 공과금과 관리비를 정산하여야 한다.<br>② 임차인이 장기수선충당금을 납부한 경우, 임차인은 이미 납부한 장기수선충당금을 소유자에게 반환 청구할 수 있다. 다만, 임차 상가건물에 관한 장기수선충당금을 정산하는 주체가 소유자가 아닌 경우에는 그 자에게 청구할 수 있다.</div>' +
        '<div class="sc-article"><b class="t">제11조(중개보수 등)</b> 중개보수는 거래 가액의 ' + inTxt("cl_fee_rate", "%") + '%인 ' + inTxt("cl_fee_amount", "중개보수(원)") + ' 원(부가세 ' + chk("cl_fee_vat", [{ label: "", single: true, options: ["불포함", "포함"] }]) + ')으로 임대인과 임차인이 각각 부담한다. 다만, 개업공인중개사의 고의 또는 과실로 인하여 중개의뢰인간의 거래행위가 무효·취소 또는 해제된 경우에는 그러하지 아니하다.</div>' +
        '<div class="sc-article"><b class="t">제12조(중개대상물 확인·설명서 교부)</b> 개업공인중개사는 중개대상물 확인·설명서를 작성하고 업무보증관계증서(공제증서 등) 사본을 첨부하여 ' + dateInp("disc_issue_date") + ' 임대인과 임차인에게 각각 교부한다.</div>' +
        '<div class="lform-sec">[특약사항]</div>' +
        '<div class="sc-dotbox">' +
        '<div class="sc-p"><b>※ 조정 관련 특약</b><br>① 상가 임대차 계약과 관련하여 분쟁이 있는 경우 임대인 또는 임차인은 법원에 소를 제기하기 전에 먼저 상가건물임대차분쟁조정위원회에 조정을 신청하여야 한다(' + chk("cl_adj_agree1", [{ label: "", single: true, options: ["동의", "부동의"] }]) + ').<br>② 임차인이 상가건물임대차분쟁조정위원회에 상가 임대차 계약과 관련한 조정을 신청한 경우, 임대인은 조정 절차에 성실하게 응해야 한다(' + chk("cl_adj_agree2", [{ label: "", single: true, options: ["동의", "부동의"] }]) + ').<br>○ 참고) 상가건물임대차분쟁조정위원회 조정을 통할 경우 60일(최대 90일) 이내 신속하게 조정 결과를 받아볼 수 있습니다.</div>' +
        '<div class="sc-p"><b>※ 해지권 특약</b><br>① 임차인은 「감염병의 예방 및 관리에 관한 법률」 제49조제1항제2호에 따른 집합 제한 또는 금지 조치를 3개월 이상 받음으로써 발생한 경제사정의 중대한 변동으로 인하여 폐업한 경우에는 임대차계약을 해지할 수 있다.<br>② 제1항에 따른 해지는 임대인이 계약해지의 통고를 받은 날부터 3개월이 지나면 효력이 발생한다(' + chk("cl_term_agree2", [{ label: "", single: true, options: ["동의", "부동의"] }]) + ').</div>' +
        '<div class="sc-p"><b>※ 연체 관련 특약</b><br>① 코로나19 또는 그에 준하는 감염병으로 임차인이 집합금지조치 또는 집합제한조치를 받은 경우 그 기간 동안 연체한 차임액은 제10조제1항제1호, 제10조의4제1항 단서 및 제10조의8의 적용에 있어서는 차임연체액으로 보지 아니한다.<br>② 전항에 따라 연체한 것으로 보지 아니하는 차임액은 6개월분을 초과할 수 없다(' + chk("cl_arrears_agree2", [{ label: "", single: true, options: ["동의", "부동의"] }]) + ').</div>' +
        '<div class="sc-p"><b>그 밖의 특약사항</b><br>' + tx("special_terms", 4, "그 밖의 특약사항을 적어 주세요") + '</div>' +
        '</div>' +
        '<div class="sc-article">본 계약을 증명하기 위하여 계약 당사자가 이의 없음을 확인하고 각각 서명·날인 후 임대인, 임차인, 개업공인중개사는 매 장마다 간인하여, 각각 1통씩 보관한다. <span style="float:right">계약일: ' + dateInp("contract_date") + '</span></div>';

      var p3 = partySignTable(true);

      var p4 =
        '<div class="sc-notice-big">법의 보호를 받기 위한 중요사항! 반드시 확인하세요</div>' +
        '<div class="sc-box"><h4>〈 계약 체결 시 꼭 확인하세요 〉</h4>' +
        '<div class="sc-p"><b>【대항력 및 우선변제권 확보】</b><br>임차인이 상가건물의 인도와 사업자등록을 마친 때에는 그 다음날부터 제3자에게 임차권을 주장할 수 있고, 환산보증금을 초과하지 않는 임대차의 경우 계약서에 확정일자까지 받으면, 후순위권리자나 그 밖의 채권자에 우선하여 변제받을 수 있습니다.<br>※ 임차인은 최대한 신속히 ① 사업자등록과 ② 확정일자를 받아야 하고, 상가건물의 점유와 사업자등록은 임대차 기간 중 계속 유지하고 있어야 합니다.</div>' +
        '</div>' +
        '<div class="sc-box"><h4>〈 계약기간 중 꼭 확인하세요 〉</h4>' +
        '<div class="sc-p"><b>【계약갱신요구】</b><br>① 임차인이 임대차기간이 만료되기 6개월 전부터 1개월 전까지 사이에 계약갱신을 요구할 경우 임대인은 정당한 사유(3기의 차임액 연체 등, 상가건물 임대차보호법 제10조제1항 참조) 없이 거절하지 못합니다.<br>② 임차인의 계약갱신요구권은 최초의 임대차기간을 포함한 전체 임대차기간이 10년을 초과하지 아니하는 범위에서만 행사할 수 있습니다.<br>③ 갱신되는 임대차는 전 임대차와 동일한 조건으로 다시 계약된 것으로 봅니다. 다만, 차임과 보증금은 청구 당시의 차임 또는 보증금의 100분의 5의 금액을 초과하지 아니하는 범위에서 증액할 수 있습니다.<br>※ 환산보증금을 초과하는 임대차의 계약갱신의 경우 상가건물에 관한 조세, 공과금, 주변 상가건물의 차임 및 보증금, 그 밖의 부담이나 경제사정의 변동 등을 고려하여 차임과 보증금의 증감을 청구할 수 있습니다.</div>' +
        '<div class="sc-p"><b>【차임 등의 증감청구권】</b><br>차임 또는 보증금이 임차건물에 관한 조세, 공과금, 그 밖의 부담의 증감이나 제1급감염병 등에 의한 경제사정의 변동으로 인하여 상당하지 아니하게 된 경우에는 당사자는 장래의 차임 또는 보증금에 대하여 증감을 청구할 수 있습니다. 그러나 증액의 경우에는 대통령령으로 정하는 기준에 따른 비율(5%)을 초과하지 못합니다.</div>' +
        '</div>' +
        '<div class="sc-box"><h4>〈 계약종료 시 꼭 확인하세요 〉</h4>' +
        '<div class="sc-p"><b>【보증금액 변경시 확정일자 날인】</b><br>계약기간 중 보증금을 증액하거나, 재계약을 하면서 보증금을 증액한 경우에는 증액된 보증금액에 대한 우선변제권을 확보하기 위하여 반드시 다시 확정일자를 받아야 합니다.</div>' +
        '</div>';

      return page(1, 4, p1) + page(2, 4, p2) + page(3, 4, p3) + page(4, 4, p4);
    }

    var inner = (kind === "commercial") ? commercial() : housing();
    return '<div class="lform sc-form">' +
      '<div class="lform-tag">' + esc(REV[kind] || "") + ' · 공인중개사법 시행령 제22조 필수 기재사항 포함</div>' +
      inner +
      '<div class="lform-foot">비비맵 - 매물관리 · ' + esc(REV[kind] || "") + ' 원문 기준</div>' +
      '</div>';
  }

  root.StandardContractForms = {
    kindOf: kindOf,
    render: render,
    CHECKS: CHECKS,
    REV: REV
  };
})(typeof window !== "undefined" ? window : this);
