#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""[2027.01.01.6] .72 6번 — 전 탭 자동 교차 검증 스크립트(영구 편입).

두 대표 필지(사직동 98-8 · 용이동 662-8)를 실제 브라우저(Playwright)로 열어
  (a) 자동 설계 자기 법정 상한 경고 0건 (모든 안 × 층수 2~10층, 적용 건폐율·용적률 ≤ 법정)
  (b) `건물` 탭 직방 층별 실호가 합계 ↔ `리모델링 전` 보증금·월세 일치 (단일 출처)
  (c) 분양가 · 월세 · 준공 후 대환 세대수·면적 일관성 (세대수 × 세대당 공급면적)
  (d) `예상 가치 상승/변화` 큰 숫자 == 리모델링 후 가치 − 현재 추정시세
  (e) JS 콘솔 오류 · 5xx · 가로 넘침 0건
  (+18) 나대지+매수인 종합 대안 비교에 매도·리모델링 행 0건
  (+21) 비주택 매도 정산에 주택 전용 세법 입력(주택 수·조정대상지역·거주연수) 0건
  (+.80-1~6) 그냥 매도/리모델링 칼럼 통합 · AlternativeComparer 배너 정상화 · 리모델링 1등 ·
              지하1층 직방 실호가 반영(>= 전) · 종합 대안 비교 글자 축소 수치
  (+.81-1~6) 상가 월세 탭 호실별 전용면적 반영 · 상가 매매 주변 실거래(ac.trades) 폴백 ·
              리모델링(보유) 보유 시 수익률·2줄 부제 · 매도 정산 처분 시 2줄 부제·중개보수 0건 ·
              명칭 통일(그냥 매도 0건) · 전 화면 글자 크기 CSS 변수(--fs-*, 15px 미만 고정값 0건)
  (+.82-1~4) 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22 · ZoneFloorRules) — 추천·계산·곡선 상한,
              상단 법정 기준 바·리포트 1:1 표기, 15년 미만 신축급 건물 연식 안내(철거·신축 기본 해제·배지)
  (+.86-1~3) 공장·창고 반경 확장(1km·2km·반경 표기) · --fs-badge 위계 실측 · 건축물대장 팝업 건축HUB 원본(합정동 52 A/B동·사직동 1041·폴백)
  (+.89-1~7) 유사거래 아파트 500m 일치(1041·93-8) · 매물 단지 내 상가 정리·500m 원(1041) · 건물 탭 맨 위 외관 로드뷰(98-8) ·
              팝업 최대화 버튼 다크·라이트 1개·대비 · 업데이트 이력 쉬운 문구 · 법무부 주택·상가 표준계약서(상가/아파트/매매 분기) ·
              확인·설명서 인라인 체크박스·입력 글자 크기(14/13px)
  (+.90-1~7) 공장·창고 신축단가 분리(공장 348.2·창고 284.6만원/평, 합정동 52) · 비정상 저가 토지 역산 차단(공시지가 1.0배 최소,
              토지+건물=총 추정) · 상업·업무 적산법 기존 값 유지(98-8) · 산정 기준 팝업 `📌 별도 항목` 3~4줄 요약(수식·콘마켓 0)
  (+.85-1~9) 평형별 최근 실거래 필터(사직동 93-8) · 부동산 유형 배지 앰버 원복 · ↻ 새로고침 = 🔍 조회 오른쪽 ·
              매물분석 헤더 다국어 선택기(공유 키 bibi_lang_v1) · 토지이용계획 판단 배너(주의·참고·안심)·용어 툴팁 ·
              전 화면 글자 크기 공통 변수 전수 감사 · 세금 계산 한 줄 정렬 · 법령 근거 조문 칩 · 중복 요약 줄 삭제 · 등기부 안내 1줄
  (+.93-1~5) 지도 클릭 필지 판정(브이월드 연속지적도 POINT 1순위 · 카카오 coord2address 폴백 · 2.2초 타임아웃 · 좌표 캐시) ·
              외관 로드뷰 헤더 문구 삭제(`카카오 실시간 · 캡처·저장 없음` 0건) · 토지대장 보기 즉시 로딩(ledgerLandSeq) ·
              토지대장·공유지연명부 정부24 발급본 대조(바탕체·균등 8칸·중복 행 0·주소/등록번호·성명 2칸 분리·행 잘림 0) ·
              건축물대장 1·2쪽 줄바꿈 0건 · ※주차장 `대 / ㎡` 배치
  (+.95-1~5) 토지대장·공유지연명부 고딕 글꼴·머리표 선 맞춤·긴 용도지역 칸 높이 억제 · 건물 탭 건물 기준시가(시가표준액 참고) 현재값+연도별 추이 ·
              매물 상세 전유부 선택 시 층/호실 선택 중복 숨김 · 층 좁게/호실 넓게 드롭다운 폭 + 폼 글꼴 공통 변수 · 면적 단위 하나만(평 또는 ㎡)
  (+.94-1~5) 지도 클릭 조회는 보던 축척 유지(검색창 조회만 500m 자동 맞춤) · 첫 화면 다크모드 깜빡임 제거(CSS 전 테마 선적용) ·
              외관 로드뷰 미니맵 핀+카메라 setBounds 자동 축소·레벨 3~6 클램프·왼쪽 위(+/- 버튼 안 가림) ·
              건축물대장 1쪽 고유번호 칸 여유·용도 괄호 자연 줄바꿈 · 공유지연명부 순번별 최신 1행 ·
              가로구역별 최고높이 칩 `(기준 105m)`/`(최고 145m)` 구분
를 자동으로 검사한다.

실행(로컬 서버 또는 라이브):
  BIBI_BASE_URL=http://127.0.0.1:5000 BIBI_TOKEN=<bibi_session 쿠키값> python3 tests/crosscheck_design.py
  (라이브 검증처럼 로그인 쿠키가 필요 없는 환경이면 BIBI_TOKEN 을 생략)
종료 코드: 실패 0건이면 0, 하나라도 실패면 1.
"""
import json, os, sys, time, urllib.parse

try:
    from playwright.sync_api import sync_playwright
except Exception as e:  # pragma: no cover
    print("Playwright 가 필요합니다:", e); sys.exit(2)

BASE = os.environ.get("BIBI_BASE_URL", "http://127.0.0.1:5000").rstrip("/")
TOKEN = os.environ.get("BIBI_TOKEN", "")
PARCELS = [("사직동 98-8", "부산광역시 동래구 사직동 98-8", "owner", ("building", "land")),
           ("용이동 662-8", "경기도 평택시 용이동 662-8", "buyer", ("land",))]
fails, passes = [], []

def ok(cond, msg, extra=""):
    print(("PASS " if cond else "FAIL ") + msg + ((" :: " + str(extra)[:500]) if (extra and not cond) else ""))
    (passes if cond else fails).append(msg)

def wait_lookup(page, timeout=90):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            st = page.evaluate("() => { const p=appState.customParcel; const btn=document.querySelector('#searchForm button[type=submit]'); const busy=!!document.getElementById('valLookupLoading'); return !!(p && p.valuation && btn && btn.textContent.trim() !== '조회 중' && !busy); }")
            if st:
                page.wait_for_timeout(400); return True
        except Exception:
            pass
        page.wait_for_timeout(400)
    return False

def open_deck(page, target):
    page.wait_for_function("() => window.DeckCalc && DeckCalc.ordinancesReady && DeckCalc.ordinancesReady()", timeout=30000)
    page.click(".d-tab[data-dtab='land']"); page.wait_for_timeout(400)
    page.click("#btnFeasibility"); page.wait_for_timeout(800)
    page.click("#deckTargets [data-deck-target='%s']" % target); page.wait_for_timeout(700)
    page.click("#btnDeckStart")
    for _ in range(80):
        st = page.evaluate("() => { const S=DeckUI.state(); return {step:S.step, cases:(S.cases||[]).length}; }")
        if st.get("step") == 2 and st.get("cases"): break
        page.wait_for_timeout(400)
    page.wait_for_timeout(1000)

def ptab(page, p):
    page.evaluate("(p) => { const b=document.querySelector('[data-deck-ptab=\"'+p+'\"]'); if (b && !b.classList.contains('on')) b.click(); }", p)
    page.wait_for_timeout(2000)

def check_parcel(browser, label, addr, target, tabs):
    console, errs = [], []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote(addr), wait_until="domcontentloaded")
    wait_lookup(page)
    if label == "사직동 98-8":
        ok(page.evaluate("() => Number((appState.customParcel.valuation||{}).comp_radius_m)") == 500,
           label + " (+.86-1b) 다른 유형(상업·업무) 비교사례 반경은 기존 500m 그대로(회귀 확인)")
    for t in tabs:
        try:
            page.evaluate("(t) => { const el=document.querySelector('.d-tab[data-dtab=\"'+t+'\"]'); if (el) el.click(); }", t)
            page.wait_for_timeout(2600)
        except Exception:
            pass
    page.wait_for_timeout(1000)
    open_deck(page, target)
    st = page.evaluate("() => { const S=DeckUI.state(); return {step:S.step, purposes:S.purposes||[], cases:(S.cases||[]).length}; }")
    ok(st["step"] == 2 and st["cases"] >= 2, label + " — 사업성 분석 2단계·신축안 로드", st)

    # (a) 자기 법정 상한 경고 0건 — 모든 안 × 2~10층 × (주택형이면 세대 타입)
    a = page.evaluate("""() => { const S=DeckUI.state(), C=DeckCalc; const over=[]; let n=0;
      (S.cases||[]).forEach(c => { for (let fl=2; fl<=10; fl++) { ['studio','room15','tworoom'].forEach(ht => {
        const ins=C.rebuildDefaults(S.D,S.cases,{target:S.target}); ins._target=S.target; ins.caseKey=c.key; ins.floors=fl; ins.houseType=ht;
        try { const r=C.calcRebuild(ins,S.D,S.cases); n++; if (r.farPct > r.legalFarPct+1e-9 || r.bcrPct > r.legalBcrPct+1e-9) over.push({k:c.key,fl,ht,far:r.farPct,lfar:r.legalFarPct,bcr:r.bcrPct,lbcr:r.legalBcrPct}); } catch(e) { over.push({err:String(e)}); }
      }); } });
      return {n, over, warn: /법정 상한 초과/.test(document.body.innerText)}; }""")
    ok(len(a["over"]) == 0 and not a["warn"], label + " (a) 자동 설계 자기 법정 상한 경고 0건 (%d건 계산)" % a["n"], a["over"][:4])

    # (c) 분양가·월세·대환 세대수·면적 일관성 (다세대·오피스텔 안)
    c = page.evaluate("""() => { const S=DeckUI.state(), C=DeckCalc; const out=[];
      (S.cases||[]).forEach(cc => { const ins=C.rebuildDefaults(S.D,S.cases,{target:S.target}); ins._target=S.target; ins.caseKey=cc.key; ins.floors=cc.floors; ins.houseType='studio';
        const r=C.calcRebuild(ins,S.D,S.cases); const hh=r.households;
        if (DeckCalc.rebuildSaleLabelMode(r) && hh && hh.total > 0) {
          const perSale = hh.perHouseholdSaleMan || 0;
          out.push({k:cc.key, total:hh.total, perHH:hh.perHouseholdRentMan, rent:r.monthlyRentMan, rentOk:(hh.perHouseholdRentMan>0 ? r.monthlyRentMan === hh.perHouseholdRentMan*hh.total : true),
            saleOk:(perSale>0 ? Math.abs(r.saleValueMan - perSale*hh.total) <= 1 : true), sale:r.saleValueMan, perSale, depOk:(hh.perHouseholdDepositMan>0 ? r.depositMan === hh.perHouseholdDepositMan*hh.total : true), dep:r.depositMan, cash:r.cashInvestedMan, equity:r.equityMan, excess:r.refiExcessMan});
        } }); return out; }""")
    ok(all(x["rentOk"] and x["saleOk"] and x["depOk"] and (x["excess"] <= 0 or x["cash"] == x["equity"] + x["excess"]) for x in c), label + " (c) 분양가·월세·대환 세대수·면적 일관성", c)

    # (d)(b) 리모델링이 가능한 목적이면
    if "remodel" in st["purposes"]:
        ptab(page, "remodel")
        d = page.evaluate("""() => { const S=DeckUI.state(), C=DeckCalc; const r=C.calcRemodel(S.inputs.remodel, S.D); const t=C.buildingFloorRentTotals(S.D);
          const out=document.querySelector('[data-deck-out="remodel"]'); const kpi = out ? [...out.querySelectorAll('.deck-kpi')].slice(0,2).map(x=>({k:x.querySelector('.k').textContent, v:x.querySelector('.v').textContent.trim(), s:(x.querySelector('.s')||{}).textContent||''})) : [];
          return {tot:t, rentBefore:r.rentBeforeMan, depBefore:r.depositBeforeMan, gain:r.valueGainMan, calc:r.valueAfterMan-r.estMan, after:r.valueAfterMan, est:r.estMan, kpi}; }""")
        ok(d["tot"] is None or (d["rentBefore"] == d["tot"]["rentMan"] and d["depBefore"] == d["tot"]["depositMan"]), label + " (b) 건물↔리모델링 전 보증금·월세 일치", d)
        ok(d["gain"] == d["calc"] and any(("%s" % format(abs(d["gain"]), ",")) in x["v"] or (d["gain"] < 0 and ("-" in x["v"])) for x in d["kpi"]), label + " (d) 예상 가치 변화 큰 숫자 == 후−전 차액", d)
    else:
        ok(True, label + " (b)(d) 리모델링 목적 없음 — 해당 없음(스킵)")

    # (+18) 나대지+매수인: 종합 비교에 매도·리모델링 없음
    if "sell" not in st["purposes"] and "remodel" not in st["purposes"]:
        ptab(page, "rebuild")
        rows = page.evaluate("() => { const el=document.getElementById('deckAllCompare'); return el ? [...el.querySelectorAll('#deckAllCompareTable tbody tr')].map(r=>r.innerText) : null; }")
        ok(bool(rows) and not any(("그냥 매도" in r or "매도 정산" in r or "리모델링" in r) for r in rows), label + " (+18) 종합 비교에 불가능한 목적(매도 정산·리모델링) 0건", rows)
    # (+21) 비주택이면 매도 정산 주택 세법 입력 없음
    if "sell" in st["purposes"]:
        ptab(page, "sell")
        s = page.evaluate("() => { const S=DeckUI.state(); const pk=String((S.D&&S.D.propKind)||''); return {propKind:pk, isHouse:/아파트|연립|다세대|단독주택|주택/.test(pk), row:!!document.getElementById('deckSellTaxRow')}; }")
        ok(s["row"] == s["isHouse"], label + " (+21) 매도 정산 주택 세법 입력 노출 규칙", s)

    # ══ [2027.01.01.13] .79 4번 — 전 조합(2~maxF층 × 유형 × 매수인/주인) 자동 대조 불변식(영구) ══
    inv = page.evaluate("""() => { const S=DeckUI.state(), C=DeckCalc, D=S.D; const out={curves:0, mism:[], gridMism:[], verdictBad:[], holdSale:0, saleNoBunyang:[], sellBad:[]};
      /* 1) 기본 선택 층수 === 2..maxF 실계산 곡선의 argmax (유형 × 매수인/주인) + 곡선 각 점을 rebuildFloorInput→calcRebuild 로 직접 재계산 대조 */
      ['buyer','owner'].forEach(tgt => {
        (C.recommendCases(D, {target: tgt}) || []).forEach(c => {
          const cv = C.optimalFloorCurve(D, c.useKey, tgt);
          if (!cv || !cv.points || !cv.points.length) return;
          out.curves++;
          const argmax = Math.max.apply(null, cv.points.map(p => Number(p.score)));
          const picked = cv.points.filter(p => p.f === Number(c.floors))[0];
          if (Number(c.floors) !== Number(cv.bestF) || !picked || Math.abs(Number(picked.score) - argmax) > 1e-6)
            out.mism.push({tgt, use:c.useKey, floors:c.floors, bestF:cv.bestF, argmax, picked: picked && picked.score});
          const def = C.USE_DEFS[c.useKey]; const ctx = C.rebuildCaseContext(D);
          for (let f = 2; f <= cv.maxF; f++) {
            const cf = C.buildRebuildCase(ctx, def, 'cx', '', '', f);
            const ins = C.rebuildFloorInput(D, [cf], cf, f, tgt);
            const r = C.calcRebuild(ins, D, [cf]);
            if (!r) continue;
            const pl = C.rebuildProfitLabels(r, C.rebuildSaleLabelMode(r));
            const score = C.rebuildSaleLabelMode(r) ? pl.marginPct : pl.realNetYieldPct;
            const pt = cv.points.filter(p => p.f === f)[0];
            if (Number(r.floors) === f && pt && Math.abs(Number(pt.score) - Number(score)) > 1e-6)
              out.gridMism.push({tgt, use:c.useKey, f, curve:pt.score, direct:score});
            /* 3) 보유 시 칼럼에 분양 마진 금지 · 다세대 처분 시 칼럼 = 분양 손익 */
            const isSale = C.rebuildSaleLabelMode(r);
            const row = {disposeBig: isSale ? ('분양 손익 ' + (Number(pl.owner ? pl.realNetProfitMan : r.profitMan) > 0 ? '+' : '') + C.fmtManOverview(pl.owner ? pl.realNetProfitMan : r.profitMan)) : '', holdBig: ('보유 시 순수익률 ' + pl.realNetYieldPct + '%')};
            if (/분양 마진/.test(row.holdBig)) out.holdSale++;
            if (isSale && !/분양/.test(row.disposeBig)) out.saleNoBunyang.push({tgt, use:c.useKey, f});
          }
        });
      });
      /* 2) 종합 대안 비교 — 처분>0 또는 보유>0 인데 '수익 나는 안이 없어요' 금지 · 칼럼/문구 불변식 · 그냥 매도 행 정리 */
      const data = DeckUI.overviewRows((S.purposes||[]).slice());
      if (data && data.rows) {
        const anyGood = data.rows.some(x => (x.kind === 'rebuild' || x.kind === 'remodel') && (Number(x.disposeVal) > 0 || Number(x.holdPct) > 0));
        if (anyGood && /수익 나는 안이 없어요/.test(data.verdict || '')) out.verdictBad.push(data.verdict);
        data.rows.forEach(x => {
          if (x.kind === 'rebuild') {
            if (/분양 마진/.test(x.holdBig || '')) out.holdSale++;
            if (x.isSale && !/분양/.test(x.disposeBig || '')) out.saleNoBunyang.push({use:x.name, disposeBig:x.disposeBig});
          }
          if (x.kind === 'sell') {
            const blob = [x.disposeBig, x.disposeSub, x.holdBig, x.holdSub].join(' ');
            if (/중개보수/.test(blob)) out.sellBad.push('중개보수:' + blob);
            if (!/실수령액/.test(blob) || !/양도세/.test(blob) || !/참고 매도가/.test(blob)) out.sellBad.push('3항목누락:' + blob);
          }
        });
        /* 4) 3 통합 리포트 ↔ 화면 1:1 — 같은 데이터·같은 결론 문구·같은 칼럼 문자열
           (리포트 종합 대안 비교 페이지는 목적이 2개 이상일 때만 생성된다 — 1개 목적이면 해당 없음) */
        out.repApplicable = ((S.purposes || []).length >= 2);
        try {
          const sl = DeckUI.buildSlides('rebuild', S.inputs.rebuild, {purposes: S.purposes});
          const h = (sl && sl.html) || '';
          if (out.repApplicable) {
            const m = /id="reportComprehensiveVerdict">([^<]*)</.exec(h);
            const repVerdict = m ? m[1] : '';
            out.repVerdictMatch = (repVerdict === (data.verdict || ''));
            out.repRowMissing = [];
            data.rows.forEach(x => { [x.disposeBig, x.holdBig].forEach(t => { if (t && h.indexOf(t.replace(/&/g, '&amp;').replace(/</g, '&lt;')) < 0) out.repRowMissing.push(t); }); });
            /* [.97] 새 리포트 엔진 — 종합 대안 비교 표는 .deck-cmp-overview 안 `tb compact` 표 */
            out.repTable = (h.indexOf('deck-cmp-overview') >= 0) && /class="tb compact"/.test(h);
          } else {
            out.repVerdictMatch = true; out.repRowMissing = []; out.repTable = true;
          }
        } catch (eR) { out.repErr = String(eR); }
        /* 금액 표기 불변식 — 종합 대안 비교 영역의 1,000만원 이상 금액은 천만원 단위(억 뒤 000만 금지 · 'N천'은 한 자리) */
        const el = document.getElementById('deckAllCompare');
        const txt = el ? el.innerText.replace(/\\s+/g, ' ') : '';
        out.amountBad = [];
        const reAmt = /-?[\\d,]+억(?:\\s*\\d+천)?(?:\\s*[\\d,]+만)?/g;
        (txt.match(reAmt) || []).forEach(t => { if (/[\\d,]+만/.test(t)) out.amountBad.push(t); });
        out.tableTxt = txt.slice(0, 60);
      }
      return out; }""")
    ok(inv.get("curves", 0) >= 4 and len(inv["mism"]) == 0, label + " (+.79-1) 기본 층수 === 2..maxF 실계산 곡선 argmax · 유형×주인/매수인 전 조합", inv["mism"])
    ok(len(inv["gridMism"]) == 0, label + " (+.79-2) 2~maxF 전 층 직접 재계산(rebuildFloorInput→calcRebuild) 값 == 최적 층수 곡선", inv["gridMism"][:5])
    ok(len(inv["verdictBad"]) == 0, label + " (+.79-3) 처분>0 또는 보유>0 인데 '수익 나는 안이 없어요' 출력 0건", inv["verdictBad"])
    ok(inv.get("holdSale", 0) == 0 and len(inv["saleNoBunyang"]) == 0, label + " (+.79-4) 보유 시 칼럼에 '분양 마진' 0건 · 다세대 처분 시 '분양 손익' 표시", inv["saleNoBunyang"][:5])
    ok(inv.get("repVerdictMatch") is True and inv.get("repRowMissing") == [] and inv.get("repTable") is True,
       label + " (+.79-5) 3 통합 리포트 ↔ 화면 종합 대안 비교 결론·칼럼·숫자 1:1 일치" + ("" if inv.get("repApplicable") else " (1개 목적 — 리포트 비교 페이지 해당 없음)"),
       (inv.get("repVerdictMatch"), inv.get("repRowMissing"), inv.get("repErr")))
    ok(len(inv.get("amountBad") or []) == 0, label + " (+.79-6) 종합 대안 비교 1,000만원 이상 금액은 천만원 단위(억 뒤 000만 없음)", inv.get("amountBad"))
    if any(x.get("kind") == "sell" for x in (page.evaluate("() => { const d = DeckUI.overviewRows(DeckUI.state().purposes.slice()); return d && d.rows ? d.rows.map(x => ({kind:x.kind})) : []; }") or [])):
        ok(len(inv.get("sellBad") or []) == 0, label + " (+.79-7) 그냥 매도 행 — 중개보수 문구 0건 · 실수령액·양도세·참고 매도가 표시", inv.get("sellBad"))

    # ══ [2027.01.01.14] .80 6건 — 경고 배너 정상화 · 매도/리모델링 칼럼 통합 · 지하1층 실호가 · 리모델링 1등 · 글자 축소 (영구) ══
    p80 = page.evaluate("""() => { const S=DeckUI.state(), C=DeckCalc, D=S.D; const out={};
      const data = DeckUI.overviewRows((S.purposes||[]).slice());
      out.rows = data && data.rows ? data.rows.map(x=>({go:x.go,kind:x.kind,disposeBig:x.disposeBig,disposeSub:x.disposeSub,holdBig:x.holdBig,holdSub:x.holdSub,holdNote:x.holdNote,holdCls:x.holdCls,good:x.good,holdPct:x.holdPct})) : [];
      out.verdict = data ? (data.verdict||'') : '';
      const sr = out.rows.find(x=>x.kind==='sell');
      out.sell = sr ? { noBroker: (((sr.disposeSub||'')+(sr.holdBig||'')+(sr.holdSub||'')).indexOf('중개보수')<0),
        has: ['세후 실수령액','실수령률','양도세 약','참고 매도가'].every(t=>((sr.disposeSub||'').indexOf(t)>=0)),
        holdDash: sr.holdBig==='—' && !(sr.holdSub||'') } : null;
      const rr = out.rows.find(x=>x.kind==='remodel');
      out.remodel = rr ? { disposeDash: rr.disposeBig==='—' && !(rr.disposeSub||''),
        holdOk: /^보유 시 수익률 -?[0-9.]+%$/.test(rr.holdBig||'') && rr.holdNote === '(추가 투자 대비)',
        subOk: ['월 순수익','→','회수','개월','가치 변화'].every(t=>((rr.holdSub||'').indexOf(t)>=0)) && (rr.holdSub||'').split('\\n').length === 2,
        clsOk: rr.holdCls === 'acc', good: !!rr.good } : null;
      out.remodelVerdict = !!(rr && /리모델링/.test(out.verdict) && /가장 유리해요/.test(out.verdict));
      try {
        const cases = C.recommendCases(D, {target: S.target}); const rb = {};
        const shown = cases.map(c=>{ const ins=C.rebuildDefaults(D,cases,{target:S.target}); ins._target=S.target; ins.caseKey=c.key; ins.floors=c.floors; ins._touched=ins._touched||{}; delete ins._touched.saleValueMan; rb[c.key]=C.calcRebuild(ins,D,cases); return {key:c.key,tag:c.tag,name:c.name,useKey:c.useKey,floors:c.floors,gfaM2:rb[c.key].gfaM2}; });
        const comp = new (window.AlternativeComparer)().build(shown, rb, {D});
        out.comp = {anyHold: comp.rows.some(x=>x.holdPct!=null && Number(x.holdPct)>0),
          anyDis: comp.rows.some(x=>x.deficitBasis!=null && Number(x.deficitBasis)>0),
          allDeficit: !!comp.allDeficit, banner: comp.banner||'', kind: comp.bannerKind||'', hasBld: !!(D.bld&&D.bld.exists), owner: S.target==='owner'};
      } catch(e) { out.compErr = String(e); }
      try {
        if ((S.purposes||[]).indexOf('remodel')>=0) {
          const insR = S.inputs.remodel || C.remodelDefaults(D, {target:S.target}); insR._target=S.target;
          const fp = C.remodelFloorProgram(D, insR, C.calcRemodel(insR, D));
          const fr = ((D.floorRent && D.floorRent.rows) || []).find(r=>r && String(r.floor)==='지하');
          const b1 = fp.rows.find(r=>r.isUnderground);
          const py = (Number(b1 && b1.areaM2)||0)/3.305785;
          const hasS = !!(fr && Number(fr.sampleN||0)>0 && Number(fr.rentPerPyeong||0)>0);
          const preDep = fr && fr.estDeposit>0 ? fr.estDeposit : (hasS ? Math.round((fr.depositPerPyeong||0)*py) : null);
          const preRent = fr && fr.estRent>0 ? fr.estRent : (hasS ? Math.round((fr.rentPerPyeong||0)*py) : null);
          out.b1 = {preDep, preRent, postDep: b1 && b1.depositMan, postRent: b1 && b1.rentMan, basis: fp.rentBasis||'', hasSample: hasS};
        }
      } catch(e) { out.b1Err = String(e); }
      const el = document.getElementById('deckAllCompare');
      const cs = (sel) => { const e = el ? el.querySelector(sel) : null; if (!e) return null; return parseFloat(getComputedStyle(e).fontSize); };
      out.font = {summary: cs('#deckAllCompareSummary'), th: cs('#deckAllCompareTable th'), td: cs('#deckAllCompareTable td'), b: cs('#deckAllCompareTable td b'), sub: cs('.deck-cc-sub')};
      return out; }""")
    if p80.get("sell"):
        ok(p80["sell"]["noBroker"] and p80["sell"]["has"] and p80["sell"]["holdDash"], label + " (+.80-1) 그냥 매도 — 처분 시 한 칸에 실수령액·실수령률·양도세·참고 매도가 · 보유 시 — · 중개보수 0건", p80["sell"])
    else:
        ok(True, label + " (+.80-1) 그냥 매도 행 없음 — 해당 없음(스킵)")
    if p80.get("remodel"):
        ok(p80["remodel"]["disposeDash"] and p80["remodel"]["holdOk"] and p80["remodel"]["subOk"] and p80["remodel"]["good"], label + " (+.80-2·.81) 리모델링(보유) — 처분 시 — · 보유 시 수익률 X% (추가 투자 대비) · 2줄 부제(월 순수익 → / 회수·가치 변화) · good", p80["remodel"])
    else:
        ok(True, label + " (+.80-2) 리모델링 행 없음 — 해당 없음(스킵)")
    cc = p80.get("comp") or {}
    ok_cc = (not p80.get("compErr")) and bool(cc)
    if cc:
        if cc.get("anyHold") and not cc.get("anyDis"):
            ok_cc = ok_cc and (not cc.get("allDeficit")) and cc.get("banner") == "처분보다 신축 후 보유(임대)가 유리합니다"
        elif not cc.get("anyHold") and not cc.get("anyDis"):
            want = "현재 조건에선 신축보다 지금 매도·보유 검토가 유리합니다" if cc.get("owner") else ("현재 조건에선 신축보다 보유·리모델링 검토 권장" if cc.get("hasBld") else "현재 조건에선 매수 보류 · 다른 조건(층수·용도 등) 검토 권장")
            ok_cc = ok_cc and cc.get("allDeficit") and cc.get("banner") == want
        else:
            ok_cc = ok_cc and (not cc.get("allDeficit")) and cc.get("banner") == ""
        if not cc.get("hasBld") and cc.get("banner"):
            ok_cc = ok_cc and ("리모델링" not in cc.get("banner"))
    ok(ok_cc, label + " (+.80-3) AlternativeComparer 배너 — 처분·보유 둘 다 손실일 때만 경고 · 보유 +면 보유 우선 안내 · 나대지 '리모델링' 0건", p80.get("comp") or p80.get("compErr"))
    if p80.get("remodel"):
        ok(p80.get("remodelVerdict") is True, label + " (+.80-4) 사직동 98-8 종합 대안 비교 1등 = 리모델링(보유)", p80.get("verdict"))
    else:
        ok(True, label + " (+.80-4) 리모델링 목적 없음 — 해당 없음(스킵)")
    b1q = p80.get("b1")
    if b1q and b1q.get("hasSample"):
        ok(b1q["postRent"] >= b1q["preRent"] and b1q["postDep"] >= b1q["preDep"] and "지하" in b1q.get("basis", ""),
           label + " (+.80-5) 지하1층 리모델링 후 보증금·월세 >= 전 (직방 지하 실호가 공통배율 반영)", b1q)
    f80 = p80.get("font") or {}
    ok(f80.get("summary") == 14 and f80.get("th") == 12.5 and f80.get("td") == 14 and f80.get("b") == 14.5 and f80.get("sub") == 12,
       label + " (+.80-6) 종합 대안 비교 글자 축소 — 결론 14 · 머리 12.5 · 본문 14 · 강조 14.5 · 부제 12px", f80)

    # ══ [2027.01.01.15] .81 6건 — 상가 호실별 월세 · 주변 매매 실거래 폴백 · 리모델링/매도 정산 칼럼 · 명칭 통일 · 글자 크기 CSS 변수 (영구) ══
    p81 = page.evaluate("""async () => { const out = {}; const S = DeckUI.state();
      /* 1) 상가 월세 탭 — 호실 전용면적 반영(shopFloorRentForRoom 단일 헬퍼 · 단면도/상세 카드 공용) */
      try {
        const fr = { available:true, rows:[
          {floor:"1층", label:"1층", areaM2:330.37, pyeong:99.9, sampleN:9, depositPerPyeong:133.3, rentPerPyeong:6.7, premiumPerPyeong:120, estDeposit:13322, estRent:670, estPremium:11993, noSample:false},
          {floor:"2층", label:"2층", areaM2:523.35, pyeong:158.3, sampleN:1, depositPerPyeong:52.6, rentPerPyeong:3.2, premiumPerPyeong:null, estDeposit:8327, estRent:507, estPremium:0, noSample:false} ] };
        const p = { pnu:"2626010900110410000", propKind:"아파트", aptCommercial:{ floor_rent:fr, direct_trades:[], listings:[], trades:[] }, floorRent:fr };
        const r101 = {ho:"101", floor:"1층", exclusive_m2:31.79}, r209 = {ho:"209", floor:"2층", exclusive_m2:96.8}, r212 = {ho:"212", floor:"2층", exclusive_m2:98.59};
        appState.shopRentTab = "monthly";
        const a = shopFloorRentForRoom(p, r101), b = shopFloorRentForRoom(p, r209), c = shopFloorRentForRoom(p, r212);
        out.mon = { a:{dep:a.deposit,rent:a.rent,prem:a.premium}, b:{dep:b.deposit,rent:b.rent,prem:b.premium}, c:{dep:c.deposit,rent:c.rent},
          sa: shopRoomEstShortHtml(p, r101), sb: shopRoomEstShortHtml(p, r209), sc: shopRoomEstShortHtml(p, r212),
          est101: renderShopRoomEstHtml(p, "201동", r101), area: shopFloorRentForRoom(p, {ho:"1",floor:"1층",exclusive_m2:0}).text };
      } catch(e) { out.monErr = String(e); }
      /* 2) 상가 매매 — 주변 상가 매매 실거래(ac.trades) 폴백 */
      try {
        const p2 = { pnu:"2626010900110410000", propKind:"아파트", aptCommercial:{ available:true, direct_trades:[], listings:[{tradeType:"월세", amount:6000, rent:210, areaM2:79.34}],
          trades:[{deal_amount:"58,000", deal_ym:"201106", deal_day:"29", area:466.95, kind:"상업·업무", jibun:"", umd_nm:"반경 164m", name:"사직동 127-1", unit_man_py:411},
                  {deal_amount:"50,000", deal_ym:"201304", deal_day:"01", area:398.77, kind:"상업·업무", jibun:"", umd_nm:"반경 173m", name:"사직동 127-11", unit_man_py:400}] } };
        appState.shopRentTab = "sale";
        const s = shopSaleSamples(p2), room = { ho:"101", floor:"1층", exclusive_m2:31.79 };
        out.sale = { unit:s.unitManPy, src:s.source, fromDirect:s.fromDirect, fromNearby:s.fromNearby, n:s.n,
          sum: shopRentSummaryText(p2, "sale"), short: shopRoomEstShortHtml(p2, room), est: renderShopRoomEstHtml(p2, "201동", room) };
        appState.shopRentTab = "monthly";
      } catch(e) { out.saleErr = String(e); }
      /* 3·4·5) 종합 대안 비교 — 리모델링(보유) · 매도 정산 · 명칭 통일 */
      const data = DeckUI.overviewRows((S.purposes||[]).slice());
      out.rows = data && data.rows ? data.rows.map(x=>({go:x.go,kind:x.kind,name:x.name,vName:x.vName,disposeBig:x.disposeBig,disposeSub:x.disposeSub,holdBig:x.holdBig,holdSub:x.holdSub,holdNote:x.holdNote,holdCls:x.holdCls})) : [];
      out.verdict = data ? (data.verdict||'') : '';
      out.oldNameHits = (document.body.innerText.match(/그냥 매도/g) || []).length;
      const el = document.getElementById('deckAllCompare');
      out.cmpText = el ? el.innerText.replace(/\\s+/g, ' ') : '';
      out.cmpOldName = (out.cmpText.match(/그냥 매도/g) || []).length;
      /* 6) 글자 크기 — CSS 변수 실측 + CSS 원문(15px 미만 고정값 0건) */
      const cs = (sel) => { const e = document.querySelector(sel); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
      out.vars = ['--fs-body','--fs-strong','--fs-head','--fs-sub','--fs-verdict'].map(k => getComputedStyle(document.documentElement).getPropertyValue(k).trim());
      out.font = { summary: cs('#deckAllCompareSummary'), th: cs('#deckAllCompareTable th'), td: cs('#deckAllCompareTable td'), b: cs('#deckAllCompareTable td b'),
        sub: cs('#deckAllCompareTable .deck-cc-sub'), dtab: cs('.d-tab') };
      out.css = {};
      try { for (const f of ['map.css','deck_ui.css','report_ui.css']) out.css[f] = await (await fetch('/' + f + '?x=' + Date.now())).text(); } catch(e) { out.cssErr = String(e); }
      return out; }""")
    if not p81.get("monErr"):
        m81 = p81.get("mon") or {}
        a81, b81, c81 = m81.get("a") or {}, m81.get("b") or {}, m81.get("c") or {}
        ok(a81.get("dep") == 1282 and a81.get("rent") == 64 and b81.get("dep") == 1540 and b81.get("rent") == 94 and c81.get("dep") == 1569 and c81.get("rent") == 95
           and a81.get("rent") != b81.get("rent") and b81.get("rent") != c81.get("rent") and m81.get("area") == "면적 없음"
           and m81.get("sa") != m81.get("sb") and m81.get("sb") != m81.get("sc"),
           label + " (+.81-1) 상가 월세 탭 호실별 전용면적 반영 — 101호 1,282만/64만 ≠ 209호 1,540만/94만 ≠ 212호 1,569만/95만 · 면적 없음 정직 표시", m81)
    else:
        ok(False, label + " (+.81-1) 상가 월세 탭 호실별 전용면적 반영", p81.get("monErr"))
    if not p81.get("saleErr"):
        s81 = p81.get("sale") or {}
        ok(s81.get("fromNearby") is True and s81.get("fromDirect") is False and s81.get("src") == "주변 상가 매매 실거래" and s81.get("unit") == 405.5 and s81.get("n") == 2
           and s81.get("sum") == "주변 상가 매매 실거래 2건 참고" and s81.get("short").startswith("주변 실거래 약 ")
           and "💰 매매(주변 실거래)" in (s81.get("est") or "") and "주변 상가 매매 실거래 2건)" in (s81.get("est") or ""),
           label + " (+.81-2) 상가 매매 — 이 필지·직방 매매 호가 없음 → 주변 상가 매매 실거래(ac.trades) 폴백 · 출처 표시", s81)
    else:
        ok(False, label + " (+.81-2) 상가 매매 — 주변 상가 매매 실거래 폴백", p81.get("saleErr"))
    r81 = [x for x in (p81.get("rows") or []) if x.get("kind") == "remodel"]
    if r81:
        x = r81[0]
        hs = (x.get("holdSub") or "").split("\n")
        ok(x.get("disposeBig") == "—" and not (x.get("disposeSub") or "") and x.get("holdBig") == "보유 시 수익률 9.7%" and x.get("holdNote") == "(추가 투자 대비)"
           and x.get("holdCls") == "acc" and len(hs) == 2 and hs[0].startswith("월 순수익 615만원 → ") and hs[0].endswith("만원")
           and hs[1].startswith("회수 ") and "개월" in hs[1] and "가치 변화" in hs[1] and "중개보수" not in (x.get("disposeSub") or ""),
           label + " (+.81-3) 리모델링(보유) 보유 시 — 큰 숫자 `보유 시 수익률 9.7%`(추가 투자 대비) · 부제 2줄(월 순수익 → / 회수·가치 변화) · acc", x)
    else:
        ok(True, label + " (+.81-3) 리모델링(보유) 행 없음 — 해당 없음(스킵)")
    s81r = [x for x in (p81.get("rows") or []) if x.get("kind") == "sell"]
    if s81r:
        x = s81r[0]
        ds = (x.get("disposeSub") or "").split("\n")
        blob = (x.get("disposeBig") or "") + (x.get("disposeSub") or "") + (x.get("holdBig") or "") + (x.get("holdSub") or "")
        ok(x.get("name") == "매도 정산" and x.get("vName") == "매도 정산" and len(ds) == 2 and ds[0].startswith("세후 실수령액 · 실수령률 ")
           and ds[1].startswith("양도세 약 ") and " · 참고 매도가 " in ds[1] and "중개보수" not in blob and x.get("holdBig") == "—" and not (x.get("holdSub") or "")
           and "매도 정산" in (p81.get("cmpText") or ""),
           label + " (+.81-4) 매도 정산 — 행 이름 통일 · 처분 시 부제 2줄(세후 실수령액·실수령률 / 양도세 약·참고 매도가) · 중개보수 0건 · 보유 시 —", x)
    else:
        ok(True, label + " (+.81-4) 매도 정산 행 없음(매수인·매도 불가 목적) — 해당 없음(스킵)")
    ok(p81.get("oldNameHits") == 0 and p81.get("cmpOldName") == 0 and "그냥 매도" not in (p81.get("verdict") or ""),
       label + " (+.81-5) 명칭 통일 — 화면 본문·종합 대안 비교·결론에 `그냥 매도` 0건", (p81.get("oldNameHits"), p81.get("cmpOldName")))
    f81 = p81.get("font") or {}
    v81 = p81.get("vars") or []
    ok(v81 == ["14px", "14.5px", "12.5px", "12px", "14px"] and f81.get("summary") == 14 and f81.get("th") == 12.5 and f81.get("td") == 14 and f81.get("b") == 14.5
       and f81.get("sub") == 12 and f81.get("dtab") == 14,
       label + " (+.81-6) 글자 크기 CSS 변수 — :root 14/14.5/12.5/12/14px 실측 · 종합 대안 비교 14/12.5/14/14.5/12 · 사이드바 탭 14", (v81, f81))
    css81 = p81.get("css") or {}
    bad_lit = []
    var_n = {}
    try:
        import re as _re81
        for fn, txt in css81.items():
            var_n[fn] = txt.count("var(--fs-")
            for mm in _re81.finditer(r"font-size\s*:\s*([0-9.]+)px", txt):
                if float(mm.group(1)) < 15: bad_lit.append((fn, mm.group(0)))
    except Exception as e:
        bad_lit.append(("err", str(e)))
    ok(len(css81) == 3 and bad_lit == [] and all(var_n.get(fn, 0) >= 20 for fn in ("map.css", "deck_ui.css", "report_ui.css")),
       label + " (+.81-6) 전 화면 글자 크기 통일 — map.css·deck_ui.css·report_ui.css 15px 미만 고정 font-size 0건 · 공통 변수 사용", (bad_lit[:6], var_n))

    # ══ [2027.01.01.16] .82 — 용도지역 법정 층수 상한(국토계획법 시행령 별표 2~22) · 15년 미만 연식 안내 (영구) ══
    if "rebuild" in st["purposes"]:
        ptab(page, "rebuild")  # 상단 법정 기준 바(zoneSummaryHtml)는 신축·리모델링 탭에만 렌더
    p82 = page.evaluate("""() => { const S=DeckUI.state(), C=DeckCalc, D=S.D; const out={};
      out.zone = D.zone; out.info = C.zoneFloorInfo(D.zone);
      out.cap = C.zoneMaxFloors(D.zone, 'shophouse');
      out.cases = (S.cases||[]).map(c=>({use:c.useKey, fl:c.floors, cap:c.zoneFloorCap}));
      out.calc = (S.cases||[]).map(c=>{ const ins=C.rebuildDefaults(D,S.cases,{target:S.target}); ins._target=S.target; ins.caseKey=c.key; ins.floors=10; const r=C.calcRebuild(ins,D,S.cases); return {use:c.useKey, fl:r.floors, cap:r.zoneFloorCap, applied:r.zoneCapApplied}; });
      out.curves = (S.cases||[]).map(c=>{ const cv=C.optimalFloorCurve(D,c.useKey,S.target); return {use:c.useKey, maxF:cv&&cv.maxF, bestF:cv&&cv.bestF, top: (cv&&cv.points&&cv.points.length)?Math.max.apply(null,cv.points.map(p=>p.f)):0}; });
      const zi = document.getElementById('deckZoneFloorLimit'); const zb = document.getElementById('deckZoneFloorItem');
      out.dom = zi ? { text: zi.innerText.trim(), basis: (document.getElementById('deckZoneFloorBasis')||{}).innerText||'', has: true, title: zb?zb.getAttribute('title'):'' } : {has:false};
      try { const pp = S.purpose || 'rebuild'; const sl = DeckUI.buildSlides(pp, (S.inputs&&S.inputs[pp])||{}, {purposes:S.purposes}); const h=(sl&&sl.html)||'';
        /* [.97] 새 리포트 엔진 — 01 입지 `층수 상한` 타일이 zoneFloorInfo.badge(법정 층수 상한: N층 이하 …)를 그대로 싣는다 */
        out.rep = { hasCap: h.indexOf('층수 상한') >= 0, hasBadge: out.info ? h.indexOf(out.info.badge.replace(/&/g,'&amp;').replace(/</g,'&lt;')) >= 0 : false, zoneCapTxt: (out.info&&out.info.hasLimit) ? (h.indexOf('법정 층수 상한: '+out.info.maxFloors+'층 이하')>=0) : (h.indexOf('법정 층수 상한 없음')>=0) };
      } catch(e) { out.rep = {err:String(e)}; }
      const D2 = JSON.parse(JSON.stringify(D)); D2.propKind='상업·업무'; D2.jimok='대'; D2.bld = Object.assign({}, D2.bld, {exists:true, totArea:900, approval:'20180529', mainPurps:'근린생활시설'});
      const ai = C.buildingAgeInfo(D2);
      out.age = { years: ai.years, text: ai.ageText, rb: (C.purposeAgeBadge('rebuild',D2)||{}).text, rm: (C.purposeAgeBadge('remodel',D2)||{}).text, defBuyer: C.defaultPurposesFor(D2,'buyer'), defOwner: C.defaultPurposesFor(D2,'owner'), full: C.purposesForTypeTarget('B','owner') };
      out.ageDom = { n: document.querySelectorAll('.deck-purpose-age').length };
      if (S.purposes.indexOf('remodel')>=0) { const L=C.remodelLegalLimit(D); out.rm = { maxAdd:L.maxAdd, cap:L.zoneFloorCap, existing:L.existingFloors, short:L.shortBasis }; }
      return out; }""")
    i82 = p82.get("info") or {}
    ok(i82.get("zone") == p82.get("zone") and i82.get("known") is True,
       label + " (+.82-1) 용도지역 분류 인식 — ZoneFloorRules(별표 2~22 21개 용도지역)", p82.get("info"))
    if i82.get("hasLimit"):
        cap82 = i82.get("maxFloors")
        ok(cap82 == 4 and all(c["fl"] <= cap82 and c["cap"] == cap82 for c in p82["cases"])
           and all(c["fl"] == cap82 and c["cap"] == cap82 and c["applied"] for c in p82["calc"])
           and all(c["maxF"] <= cap82 and c["top"] <= cap82 for c in p82["curves"]),
           label + " (+.82-1) 용도지역 법정 층수 상한 %d층 이하(%s, %s) — 추천·계산(10층 요청 클램프)·최적 층수 곡선 전부 상한 이하" % (cap82, i82.get("bylaw"), p82.get("zone")),
           (p82["cases"], p82["calc"], p82["curves"]))
        ok(p82["dom"].get("has") and p82["dom"].get("text") == "법정 층수 상한: %d층 이하" % cap82 and ("별표" in (p82["dom"].get("basis") or "")) and ("국토의 계획 및 이용에 관한 법률 시행령" in (p82["dom"].get("title") or "")) and ("25-0061" in (p82["dom"].get("title") or "")),
           label + " (+.82-2) 상단 법정 기준 바 — 법정 층수 상한: %d층 이하 (%s) · 필로티 포함 근거 툴팁" % (cap82, p82["dom"].get("basis")), p82["dom"])
    else:
        ok(all(c["cap"] == 0 for c in p82["cases"]) and all(c["cap"] == 0 for c in p82["calc"])
           and p82["dom"].get("has") and p82["dom"].get("text") == "법정 층수 상한 없음",
           label + " (+.82-1) 용도지역 %s — 별표 원문에 층수 상한 없음(null) · 상단 바 `법정 층수 상한 없음`" % p82.get("zone"), (p82["cases"], p82["dom"]))
        ok(True, label + " (+.82-2) 층수 상한 없는 용도지역 — 상단 바 제한 없음 표기 확인(스킵 없음)")
    rep82 = p82.get("rep") or {}
    ok(rep82.get("hasCap") is True and rep82.get("hasBadge") is True and rep82.get("zoneCapTxt") is True,
       label + " (+.82-3) 3 통합 리포트 1:1 — 물건 개요·목적 페이지에 용도지역 법정 층수 상한 표기", rep82)
    a82 = p82.get("age") or {}
    ok(a82.get("years") == 8 and a82.get("text") == "준공 8년차" and a82.get("rb") == "준공 8년차 · 철거 실익 낮음" and a82.get("rm") == "준공 8년차 · 주로 용도변경 검토"
       and a82.get("defBuyer") == ["remodel"] and a82.get("defOwner") == ["remodel", "sell"] and a82.get("full") == ["rebuild", "remodel", "sell"]
       and (p82.get("ageDom") or {}).get("n") == 0,
       label + " (+.82-4) 15년 미만(2018.05.29 준공 = 준공 8년차) 신축급 건물 — 철거·신축 기본 해제(매수인 리모델링만·주인 리모델링+매도 정산) · 배지 2종 · 15년 이상 필지는 배지 0건", (p82.get("age"), p82.get("ageDom")))
    rm82 = p82.get("rm") or {}
    if "remodel" in st["purposes"]:
        if i82.get("hasLimit"):
            ok(rm82.get("cap") == i82.get("maxFloors") and rm82.get("existing", 0) + rm82.get("maxAdd", 0) <= i82.get("maxFloors") and "4층 이하" in (rm82.get("short") or ""),
               label + " (+.82-4) 리모델링 수직증축 상한 — 용도지역 법정 %d층 이하(기존 %d층 + 증축 %d층) · shortBasis 근거" % (i82.get("maxFloors"), rm82.get("existing", 0), rm82.get("maxAdd", 0)), rm82)

    # (+.83) 공장/창고 단독 배타 모드 — 주거·상업지역(준주거·제1종일반주거)에는 공장/창고 옵션이 나오지 않고 기존 대안 100% 유지
    ind83 = page.evaluate("""() => { const S=DeckUI.state(), IM=window.IndustrialMode||{};
      const keys=(S.cases||[]).map(c=>c.useKey);
      let repInd=false;
      try { const pp=(S.purpose||'rebuild'); const sl=DeckUI.buildSlides(pp, (S.inputs&&S.inputs[pp])||{}, {purposes:S.purposes}); const h=(sl&&sl.html)||''; repInd = h.indexOf('reportIndustrialModeNote')>=0 || h.indexOf('공장/창고 단독 분석')>=0; } catch(e) {}
      return { keys, hasInd: keys.some(k=>k==='factory'||k==='warehouse'), indDom: document.querySelectorAll('.deck-case-ind').length,
        indCard: !!document.getElementById('deckIndustrialSummary'), zone: (S.D||{}).zone,
        nat: IM.zoneClass ? IM.zoneClass('자연녹지지역') : null, junju: IM.zoneClass ? IM.zoneClass('준주거지역') : null, j1: IM.zoneClass ? IM.zoneClass('제1종일반주거지역') : null,
        cond: IM.COND_TEXT||'', p350: IM.parkCount ? IM.parkCount(350,'factory').count : null, p400: IM.parkCount ? IM.parkCount(400,'warehouse').count : null,
        p100: IM.parkCount ? IM.parkCount(100,'factory').count : null, p174: IM.parkCount ? IM.parkCount(174,'factory').count : null,
        su: IM.standardBuildUnit ? IM.standardBuildUnit('factory').manPerPyeong : null, suw: IM.standardBuildUnit ? IM.standardBuildUnit('warehouse').manPerPyeong : null,
        repInd }; }""")
    ok(not ind83["hasInd"] and ind83["indDom"] == 0 and not ind83["indCard"] and not ind83["repInd"],
       label + " (+.83-1) 용도지역 %s — 공장/창고 옵션 미노출(탭·카드·리포트 0건) · 기존 대안 그대로" % (ind83.get("zone") or ""), ind83)
    want83 = ["shophouse", "dadase", "dahouse"] if label.startswith("사직동") else ["shophouse", "dahouse", "dadase"]
    ok(ind83["keys"] == want83, label + " (+.83-2) 추천 대안 100%% 유지 — %s (공장/창고 없음)" % want83, ind83["keys"])
    ok((ind83.get("nat") or {}).get("kind") == "conditional" and ind83.get("cond") == "첨단·식품·지산 등 조례 허용 업종만 가능 (배출기준·조례 확인)"
       and ind83.get("junju") is None and ind83.get("j1") is None
       and ind83.get("p350") == 1 and ind83.get("p400") == 1 and ind83.get("p100") == 0 and ind83.get("p174") == 0 and ind83.get("su") == 348.2 and ind83.get("suw") == 284.6,
       label + " (+.83-3) IndustrialMode — 자연녹지 조건부 · 주거/상업 미노출 · 주차 350/400㎡당 1대(1대 미만 0대) · 표준 신축단가 348.2/284.6만원/평", ind83)
    # (+.83-4) 용도지역 ? 툴팁 중복 정리 — 법정 층수 상한 문구 1번 · 필로티 안내 1번(중복 0) · 접두어 중복 0
    page.evaluate("() => { const b=document.querySelector('#deckZoneSummary [data-deck-tip=\"zone\"]'); if (b) b.click(); }")
    page.wait_for_timeout(500)
    zt83 = page.evaluate("""() => { const tb=document.getElementById('deckTipBox'); const t = tb ? ((tb.querySelector('.deck-tip-body')||{}).innerText||'').replace(/\\s+/g,' ').trim() : '';
      const cnt=(s)=>t.split(s).length-1;
      return { open: !!(tb && tb.classList.contains('open') && tb.getBoundingClientRect().width > 0), body: t.slice(0, 500), nCap: cnt('법정 층수 상한'), nPil: cnt('필로티 1층도 층수에 포함'), nDup: cnt('법정 층수 상한: 4층 이하 — 법정'), nNoLimit: cnt('법정 층수 상한 없음') }; }""")
    page.keyboard.press("Escape"); page.wait_for_timeout(250)
    ok(zt83["open"] is True and zt83["nCap"] <= 1 and zt83["nPil"] <= 1 and zt83["nDup"] == 0 and zt83["nNoLimit"] <= 1,
       label + " (+.83-4) 용도지역 ? 툴팁 — `법정 층수 상한 …` 문구·필로티 안내 각 1번(중복 0)", zt83)

    # ══ [2027.01.01.19] .85 — 유형 배지 앰버 · 새로고침 위치 · 다국어 공유 · 토지이용계획 배너/용어 툴팁 (영구) ══
    p85 = page.evaluate("""() => { const g=(id)=>{const e=document.getElementById(id);return e?e.innerText.replace(/\\s+/g,' ').trim():null;};
      const b=document.querySelector('.p-kind-badge'); const cs=b?getComputedStyle(b):null;
      const q=document.querySelector('#searchForm button[type=submit]'); const rf=document.getElementById('btnRefreshParcel');
      const qr=q?q.getBoundingClientRect():null, rr=rf?rf.getBoundingClientRect():null;
      const langWrap=document.querySelector('.cm-header-tools [data-bibi-lang]'); const langBtn=langWrap?langWrap.querySelector('.bibi-lang-btn'):null;
      const lr=langBtn?langBtn.getBoundingClientRect():null;
      return { kindTxt: b?b.innerText.replace(/\\s+/g,' ').trim():null, kindCls: b?b.className:'', color: cs?cs.color:'', bg: cs?cs.backgroundColor:'', border: cs?cs.borderTopColor:'',
        helpColor: (function(){const h=document.querySelector('.p-kind-help'); return h?getComputedStyle(h).color:'';})(),
        rfInForm: !!(rf && rf.closest('#searchForm')), rfAfterSubmit: !!(rf && q && q.nextElementSibling === rf), rfInSidebar: !!(rf && rf.closest('.sidebar-head-top')),
        rfGap: (qr && rr) ? Math.round(rr.left - qr.right) : null, rfSameRow: (qr && rr) ? Math.abs(qr.top - rr.top) < 2 : false,
        rfSize: rr ? [Math.round(rr.width), Math.round(rr.height)] : null,
        langHas: !!langWrap, langHost: langWrap && langWrap.parentElement ? langWrap.parentElement.className : '', langOpts: langWrap ? [...langWrap.querySelectorAll('.bibi-lang-opt')].map(o=>o.getAttribute('data-lang')) : [],
        langRect: lr ? [Math.round(lr.x), Math.round(lr.y), Math.round(lr.width), Math.round(lr.height)] : null,
        lsw: document.documentElement.scrollWidth, lcw: document.documentElement.clientWidth,
        landCard: !!document.getElementById('landMarksCard'), verdict: g('landPlanVerdict'), vlevel: (document.getElementById('landPlanVerdict')||{}).dataset ? (document.getElementById('landPlanVerdict')||{}).dataset.level : null,
        chips: [...document.querySelectorAll('#landMarksCard .lp-badge')].map(x=>({t:x.innerText.replace(/\\s+/g,' ').trim(), cls:x.className, dup:/\\(접합\\)\\s*접합|\\(저촉\\)\\s*저촉/.test(x.innerText.replace(/\\s+/g,' ')), isHelpBtn:x.classList.contains('val-help-btn')})),
        adjCnt: document.querySelectorAll('#landMarksCard .lp-badge.adj').length };
    }""")
    amber = (p85["kindCls"] or "").find("amber") >= 0
    ok(amber and p85["color"] not in ("rgb(37, 99, 235)", "") and (p85["bg"] or "").startswith("rgba(217, 119, 6") and p85["border"] == "rgb(217, 119, 6)" and p85["helpColor"] == p85["color"],
       label + " (+.85-2) 부동산 유형 배지 앰버 원복 — 배경 rgba(217,119,6,.14) · 테두리 #D97706 · 글씨 #B45309 · ! 버튼 같은 색", {"cls": p85["kindCls"], "color": p85["color"], "bg": p85["bg"], "border": p85["border"]})
    ok(p85["rfInForm"] and p85["rfAfterSubmit"] and not p85["rfInSidebar"] and p85["rfGap"] is not None and 0 <= p85["rfGap"] <= 12 and p85["rfSameRow"] and p85["rfSize"] == [30, 30],
       label + " (+.85-3) ↻ 새로고침 = `🔍 조회` 바로 오른쪽(검색 폼 안 · 간격 " + str(p85["rfGap"]) + "px · 같은 줄 · 30×30) · 사이드바 헤더 0건", p85)
    ok(p85["langHas"] and "cm-header-tools" in (p85["langHost"] or "") and p85["langOpts"] == ["ko", "en", "zh", "ja"] and p85["langRect"] and p85["langRect"][2] >= 40,
       label + " (+.85-4) 매물분석 헤더 다국어 선택기 — .cm-header-tools 안 · 한국어/English/中文/日本語 4개 · 같은 bibi_lang_v1 저장 키", {"host": p85["langHost"], "opts": p85["langOpts"], "rect": p85["langRect"]})
    ok(p85["landCard"] and p85["verdict"] and p85["vlevel"] in ("ok", "note") and p85["adjCnt"] == 0 and p85["chips"] and all(not c["dup"] for c in p85["chips"]) and all(c["isHelpBtn"] for c in p85["chips"]),
       label + " (+.85-5) 토지이용계획 지역·지구·구역 — 판단 요약 배너(" + str(p85["vlevel"]) + ": " + str(p85["verdict"]) + ") · (접합)/(저촉) 중복 0 · 파란 강조(adj) 0 · 모든 칩에 용어 툴팁 트리거",
       {"verdict": p85["verdict"], "chips": p85["chips"][:5], "adj": p85["adjCnt"]})
    # 칩 첫 번째에 마우스 올림(mouseover) → 공용 풍선(#bibiHelpTipBox)으로 쉬운 용어 설명
    # (사업성 분석 창이 열려 있어도 동작하도록 문서 위임 mouseover 이벤트를 칩에 직접 보낸다)
    try:
        tip85 = page.evaluate("""() => { const chip=document.querySelector('#landMarksCard .lp-badge.lp-term-btn');
          if(!chip) return null; chip.dispatchEvent(new MouseEvent('mouseover', {bubbles:true, cancelable:true, view:window}));
          const t=document.getElementById('bibiHelpTipBox'); return t && t.classList.contains('open') ? t.innerText.replace(/\\s+/g,' ').trim().slice(0,300) : null; }""")
        page.evaluate("() => { document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true})); }")
        page.wait_for_timeout(200)
    except Exception as e:
        tip85 = None
    ok(bool(tip85) and ("·" in tip85) and any(k in tip85 for k in ("지역이에요", "도로", "구역", "맞닿아", "제한")),
       label + " (+.85-5b) 지역·지구·구역 칩 호버 → 공용 툴팁에 쉬운 한국어 용어 설명", tip85)

    # (e) 콘솔 오류 · 5xx · 가로 넘침
    ov = page.evaluate("() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    ok(not console, label + " (e) JS 콘솔 오류 0건", console[:4])
    ok(not errs, label + " (e) 5xx 0건", errs[:4])
    ok(ov["sw"] <= ov["cw"] + 1, label + " (e) 가로 넘침 0건", ov)
    ctx.close()

def check_industrial(browser):
    """[2027.01.01.17] .83 1·2번 — 합정동 52(자연녹지 · 자동차관련시설 → 공장·창고) 실브라우저 검증.
      분류·건물 탭 안내·사업성 버튼 유지·공장/창고 조건부 옵션·배타 잠금·단독 카드·3 통합 리포트 1:1."""
    label = "합정동 52"
    console, errs = [], []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote("경기도 평택시 합정동 52"), wait_until="domcontentloaded")
    wait_lookup(page)
    parcel = page.evaluate("""() => { const p=appState.customParcel||{};
      const fb=document.getElementById('btnFeasibility');
      return { propKind: p.propKind, jimok: p.jimok, mainPurps: ((p.building||{}).main_purps)||p.bldgUse||'', floorRent: !!p.floorRent, hasFeas: !!fb && fb.style.display !== 'none' && !fb.disabled }; }""")
    ok(parcel["propKind"] == "공장·창고" and "자동차" in (parcel["mainPurps"] or "") and parcel["floorRent"] is False and parcel["hasFeas"],
       label + " (+.83-4) 자동차관련시설 → 공장·창고 분류 · 직방 상가 임대 호가(floorRent) 차단 · 사업성 분석 버튼 표시 유지", parcel)
    page.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"building\"]'); if (el) el.click(); }")
    page.wait_for_timeout(2400)
    bl = page.evaluate("""() => { const n=document.getElementById('floorRentNoOfferNote');
      return { note: n ? n.innerText.trim() : null, card: !!document.getElementById('floorRentCard'), body: document.body.innerText.indexOf('부동산 유형')>=0 }; }""")
    ok(bl["note"] == "공장·창고 유형은 직방 임대 호가·권리금이 제공되지 않습니다. (매매 실거래는 실거래/유사거래 탭 참고)" and bl["card"] is False,
       label + " (+.83-5) 건물 탭 — 직방 상가 호가·권리금 카드 0건 · 정직 안내 1줄 표시", bl)
    page.wait_for_function("() => window.DeckCalc && DeckCalc.ordinancesReady && DeckCalc.ordinancesReady()", timeout=30000)
    page.click(".d-tab[data-dtab='land']"); page.wait_for_timeout(400)
    page.click("#btnFeasibility"); page.wait_for_timeout(1200)
    page.click("#deckTargets [data-deck-target='owner']"); page.wait_for_timeout(900)
    s1 = page.evaluate("""() => { const S=DeckUI.state(); return { purposes:(S.purposes||[]).slice(), zone:(S.D||{}).zone }; }""")
    rb1 = page.evaluate("""() => { const b=document.querySelector('#deckPurposeGrid [data-deck-purpose="rebuild"]');
      const before=(DeckUI.state().purposes||[]).slice();
      const tip=b ? b.querySelector('.deck-purpose-tip') : null;
      const tipInfo = tip ? { key: tip.getAttribute('data-deck-tip'), label: tip.getAttribute('aria-label'), tag: tip.tagName } : null;
      return { before, btn: !!b, tag: b ? b.tagName : '', role: b ? b.getAttribute('role') : '', tipInfo,
        pills: document.querySelectorAll('.deck-purpose-age').length }; }""")
    page.wait_for_timeout(400)
    # ? 툴팁 클릭 → 카드 선택(✓) 토글 없이 툴팁만 열려야 한다
    page.click('#deckPurposeGrid [data-deck-purpose="rebuild"] .deck-purpose-tip')
    page.wait_for_timeout(500)
    tip1 = page.evaluate("""() => { const tb=document.getElementById('deckTipBox'); const S=DeckUI.state();
      return { open: !!(tb && tb.classList.contains('open') && tb.getBoundingClientRect().width > 0), title: tb ? ((tb.querySelector('.deck-tip-title')||{}).innerText||'') : '',
        body: tb ? ((tb.querySelector('.deck-tip-body')||{}).innerText||'').replace(/\\s+/g,' ').trim() : '', purposes:(S.purposes||[]).slice() }; }""")
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    page.evaluate("() => { const b=document.querySelector('#deckPurposeGrid [data-deck-purpose=\"rebuild\"]'); if (b && !b.classList.contains('on')) b.click(); }")
    page.wait_for_timeout(700)
    after1 = page.evaluate("() => (DeckUI.state().purposes||[]).slice()")
    ok(rb1["btn"] is True and rb1["tag"] == "DIV" and rb1["role"] == "button" and rb1["pills"] == 0        and bool(rb1["tipInfo"]) and rb1["tipInfo"]["key"] == "age:rebuild" and rb1["tipInfo"]["tag"] == "BUTTON"        and rb1["tipInfo"]["label"] == "준공 8년차 · 철거 실익 낮음"        and tip1["open"] is True and "준공 8년차 · 철거 실익 낮음" in (tip1["title"] + " " + tip1["body"]) and "2018.05.29" in tip1["body"]        and "rebuild" not in tip1["purposes"] and "rebuild" not in rb1["before"]        and "rebuild" in after1,
       label + " (+.83-6) 1단계 — 노란 알약 0개 · 철거·신축 카드 제목 옆 ? 버튼(age:rebuild) → 툴팁 `준공 8년차 · 철거 실익 낮음`(2018.05.29 기준) · ? 클릭으로 카드가 토글되지 않음 · 카드 클릭으로 직접 선택 가능",
       {"before": rb1["before"], "after": after1, "tip": rb1.get("tipInfo"), "tip1": tip1, "pills": rb1.get("pills")})
    page.click("#btnDeckStart")
    for _ in range(80):
        st = page.evaluate("() => { const S=DeckUI.state(); return {step:S.step, purpose:S.purpose, cases:(S.cases||[]).length}; }")
        if st.get("step") == 2 and st.get("cases"): break
        page.wait_for_timeout(400)
    page.wait_for_timeout(1400)
    s2 = page.evaluate("""() => { const S=DeckUI.state();
      return { keys:(S.cases||[]).map(c=>c.useKey), cur:(S.inputs.rebuild||{}).caseKey, sel:(S.selectedCases||[]).slice(),
        indCase:(S.cases||[]).filter(c=>c.useKey==='factory'||c.useKey==='warehouse').map(c=>({use:c.useKey, tag:c.tag, cond:c.conditional, cap:c.zoneFloorCap, fl:c.floors, condText:c.condText||''})) }; }""")
    ic = s2["indCase"]
    ok(len(ic) == 2 and ic[0]["use"] == "factory" and ic[1]["use"] == "warehouse" and all(x["cond"] and x["cap"] == 4 and x["fl"] <= 4 and "첨단·식품·지산" in x["condText"] for x in ic)
       and "factory" not in s2["sel"] and "warehouse" not in s2["sel"],
       label + " (+.83-7) 2단계 — 공장(4안)·창고(5안) 조건부 옵션 노출 · 4층 이하 상한 · 기본 선택은 상가·주거만", s2)
    # 공장 탭 클릭 → 배타 잠금 + 단독 카드
    page.click("#deckCaseTabs [data-deck-case='c4']"); page.wait_for_timeout(1500)
    s3 = page.evaluate("""() => { const S=DeckUI.state();
      const g=(id)=>{ const e=document.getElementById(id); return e ? e.innerText.replace(/\\s+/g,' ').trim() : null; };
      const tabs=[...document.querySelectorAll('#deckCaseTabs .deck-case-tab')].map(b=>({case:b.getAttribute('data-deck-case'), chk:(b.querySelector('.deck-case-chk')||{}).getAttribute('aria-checked'), dis:(b.querySelector('.deck-case-chk')||{}).getAttribute('aria-disabled')}));
      const r=DeckCalc.calcRebuild(S.inputs.rebuild, S.D, S.cases);
      return { sel:(S.selectedCases||[]).slice(), tabs, table: !!document.getElementById('deckCasesTable'), card: !!document.getElementById('deckIndustrialSummary'),
        note: g('deckIndustrialModeNote'), condTip: !!document.getElementById('deckIndustrialCondTip'), condNote: !!document.getElementById('deckIndustrialCondNote'), scale:g('indCardScale'), floors:g('indCardFloors'), cost:g('indCardCost'),
        parking:g('indCardParking'), sale:g('indCardSale'), rent:g('indCardRent'), profit:g('indCardProfit'),
        r:{ sale:r.saleValueMan, method:r.saleMethod, assump:r.saleAssumption, unit:r.constructionUnitManPy, parkN:r.parking.parking.count, parkDiv:r.parking.parking.divisor_m2, parkRaw:r.parking.parking.raw, cap:r.zoneFloorCap, dep:r.depositMan, rent:r.monthlyRentMan, gfa:r.gfaM2, floors:r.floors } }; }""")
    ok(s3["sel"] == ["c4"] and all(t["chk"] == "false" and t["dis"] == "true" for t in s3["tabs"] if t["case"] in ("c1", "c2", "c3"))
       and any(t["case"] == "c4" and t["chk"] == "true" for t in s3["tabs"]) and s3["table"] is False and s3["card"] is True and bool(s3["note"]),
       label + " (+.83-8) 공장 탭 선택 → 상가·주거 대안 체크 자동 해제·잠금 · 비교표 대신 단독 카드(#deckIndustrialSummary)", s3["tabs"])
    import math as _m
    exp_park = int(_m.floor(s3["r"]["gfa"] / 350.0 + 0.5 + 1e-9))
    page.click("#deckIndustrialCondTip"); page.wait_for_timeout(500)
    ctip = page.evaluate("""() => { const tb=document.getElementById('deckTipBox'); return { open: !!(tb && tb.classList.contains('open') && tb.getBoundingClientRect().width > 0), title: tb ? ((tb.querySelector('.deck-tip-title')||{}).innerText||'') : '', body: tb ? ((tb.querySelector('.deck-tip-body')||{}).innerText||'').replace(/\\s+/g,' ').trim() : '' }; }""")
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    ok(ctip["open"] is True and "조건부" in ctip["title"] and "첨단·식품·지산" in ctip["body"] and "별표 17" in ctip["body"] and "350㎡당 1대" in ctip["body"] and "4층 이하" in ctip["body"],
       label + " (+.83-9a) 공장/창고 단독 카드 조건부 안내 — 배지·노트 박스 대신 제목 옆 공용 ? 툴팁(indCond) · 조건부 문구·근거(별표 17)·주차 350㎡·4층 이하", ctip)
    ok(s3["condTip"] is True and "4층 이하" in (s3["floors"] or "") and "350㎡당 1대" in (s3["parking"] or "")
       and s3["r"]["unit"] == 348 and s3["r"]["parkDiv"] == 350 and s3["r"]["parkN"] == exp_park and s3["r"]["cap"] == 4 and s3["r"]["dep"] == 0
       and s3["r"]["floors"] <= 4
       and ("참고 추정치" in (s3["sale"] or "") or "실거래" in (s3["sale"] or "")) and "직방 상가" not in (s3["sale"] or "")
       and "참고 추정치" in (s3["rent"] or "") and bool(s3["cost"]) and "348" in (s3["cost"] or ""),
       label + " (+.83-9) 단독 카드 — 조건부 배지 · 층수 상한 4층 이하 · 주차 350㎡당 1대(공장 %d대 = %g㎡÷350) · 표준 신축단가 348만원/평 · 매각가 실거래/참고 추정치 · 임대 수익성 참고 추정치(직방 호가 미적용)" % (exp_park, s3["r"]["gfa"]),
       {"floors": s3["floors"], "parking": s3["parking"], "sale": s3["sale"], "rent": s3["rent"], "r": s3["r"]})
    rep = page.evaluate("""() => { const S=DeckUI.state();
      try { const sl=DeckUI.buildSlides('rebuild', S.inputs.rebuild||{}, {purposes:S.purposes}); const h=(sl&&sl.html)||'';
        return { note: h.indexOf('reportIndustrialModeNote')>=0, single: h.indexOf('공장/창고 단독 분석 —')>=0, condBox: h.indexOf('reportIndustrialCond')>=0,
                 altTable: h.indexOf('건축 가능 대안 비교')>=0, park: h.indexOf('350㎡당 1대')>=0, cap4: h.indexOf('4층 이하')>=0, ref: h.indexOf('참고 추정치')>=0 }; }
      catch(e) { return { err: String(e) }; } }""")
    ok(rep.get("note") is True and rep.get("single") is True and rep.get("condBox") is True and rep.get("altTable") is False
       and rep.get("park") is True and rep.get("cap4") is True and rep.get("ref") is True,
       label + " (+.83-10) 3 통합 리포트 1:1 — 공장/창고 단독 분석 표 · 조건부 박스 · 350㎡당 1대 · 4층 이하 · 참고 추정치 (대안 비교표 0건)", rep)
    # 상가·주거 탭 복귀 → 잠금 해제·비교표 복원
    page.click("#deckCaseTabs [data-deck-case='c1']"); page.wait_for_timeout(1300)
    s4 = page.evaluate("""() => { const S=DeckUI.state();
      const tabs=[...document.querySelectorAll('#deckCaseTabs .deck-case-tab')].map(b=>({case:b.getAttribute('data-deck-case'), chk:(b.querySelector('.deck-case-chk')||{}).getAttribute('aria-checked'), dis:(b.querySelector('.deck-case-chk')||{}).getAttribute('aria-disabled')}));
      return { sel:(S.selectedCases||[]).slice(), tabs, table: !!document.getElementById('deckCasesTable'), card: !!document.getElementById('deckIndustrialSummary') }; }""")
    ok(s4["table"] is True and s4["card"] is False and all(t["dis"] == "false" for t in s4["tabs"]) and "c4" not in s4["sel"] and "c5" not in s4["sel"] and len(s4["sel"]) >= 1,
       label + " (+.83-11) 상가·주거 탭 복귀 → 공장/창고 자동 해제 · 체크 잠금 해제 · 비교표 복원", s4)
    # (+.83-12) 리모델링 상단 법정 기준 바 — 적용 건폐율 = 건축물대장 건축면적(320.92㎡) ÷ 대지(2,246㎡) = 14.3% (≤ 법정 20%) · 가짜 초과 경고 0
    if "remodel" in s1["purposes"]:
        page.evaluate("() => { const b=document.querySelector('[data-deck-ptab=\"remodel\"]'); if (b && !b.classList.contains('on')) b.click(); }")
        page.wait_for_timeout(1800)
        rm83 = page.evaluate("""() => { const z=(id)=>{const e=document.getElementById(id);return e?e.innerText.trim():null;};
          const D=DeckUI.state().D, C=DeckCalc; const r=C.calcRemodel(DeckUI.state().inputs.remodel, D); const zc=C.remodelZoneCase ? C.remodelZoneCase(D, r) : null;
          return { bcr:z('deckZoneApplyBcr'), ratio:z('deckZoneApplyBcrRatio'), far:z('deckZoneApplyFar'), farRatio:z('deckZoneApplyFarRatio'),
            warn: !!document.getElementById('deckZoneWarn'), floorWarn: !!document.getElementById('deckZoneFloorWarn'), zc: zc,
            bar:(document.getElementById('deckZoneSummary')||{}).innerText.replace(/\\s+/g,' ').trim() }; }""")
        ok(rm83["bcr"] == "19.9%" and rm83.get("warn") is False and "법정 상한 초과" not in rm83["bar"]
           and rm83.get("far") and "48.5%" in rm83["far"] and (rm83.get("zc") or {}).get("bcrPct") == 19.9,
           label + " (+.83-12·.84) 리모델링 상단 법정 기준 바 — 다동 합산 적용 건폐율 19.9%(건축면적 448.02㎡ ÷ 대지 2,246㎡ · 달성 " + str(rm83.get("ratio") or "?") + ") ≤ 법정 20% · 가짜 `법정 상한 초과` 경고 0 · 용적률 48.5%",
           {"bcr": rm83.get("bcr"), "ratio": rm83.get("ratio"), "far": rm83.get("far"), "warn": rm83.get("warn"), "zc": rm83.get("zc"), "bar": (rm83.get("bar") or "")[:260]})
    # (+.83-13) 합정동 52 용도지역 ? 툴팁 중복 정리
    page.evaluate("() => { const b=document.querySelector('#deckZoneSummary [data-deck-tip=\"zone\"]'); if (b) b.click(); }")
    page.wait_for_timeout(500)
    zt83b = page.evaluate("""() => { const tb=document.getElementById('deckTipBox'); const t = tb ? ((tb.querySelector('.deck-tip-body')||{}).innerText||'').replace(/\\s+/g,' ').trim() : '';
      const cnt=(s)=>t.split(s).length-1;
      return { open: !!(tb && tb.classList.contains('open') && tb.getBoundingClientRect().width > 0), body: t.slice(0, 600), nCap: cnt('법정 층수 상한'), nPil: cnt('필로티 1층도 층수에 포함'), nDup: cnt('법정 층수 상한: 4층 이하 — 법정'),
        hasCur: t.indexOf('건폐율 19.9%') >= 0 || t.indexOf('건폐율 19.9') >= 0 || t.indexOf('19.9%') >= 0, over: t.indexOf('초과했습니다') >= 0 }; }""")
    page.keyboard.press("Escape"); page.wait_for_timeout(250)
    ok(zt83b["open"] is True and zt83b["nCap"] <= 1 and zt83b["nPil"] <= 1 and zt83b["nDup"] == 0 and zt83b["hasCur"] is True and zt83b["over"] is False,
       label + " (+.83-13) 용도지역 ? 툴팁 — 중복 문구 0 · 현재 적용 건폐율 19.9% 일치 · 가짜 초과 경고 0", zt83b)
    # ══ [2027.01.01.18] .84 — 오분류 제외 · 공장/창고 층별 용도 · 3D 주차칸 · 가정치 헤더 · LawTexts · 다동 · 보기 버튼 색 (영구) ══
    p84 = page.evaluate("""() => { const S=DeckUI.state(), C=DeckCalc, D=S.D||{};
      const cases=C.recommendCases(D,{target:S.target||'owner'});
      const wh=cases.filter(c=>c.useKey==='warehouse')[0], fc=cases.filter(c=>c.useKey==='factory')[0];
      let rw=null, fpw=null, fpf=null;
      try { const iw=C.rebuildCaseInput(D,wh,S.target||'owner'); rw=C.calcRebuild(iw,D,cases); fpw=C.floorProgram(D,wh,iw,rw);
            const ifc=C.rebuildCaseInput(D,fc,S.target||'owner'); fpf=C.floorProgram(D,fc,ifc,C.calcRebuild(ifc,D,cases)); } catch(e){}
      const simInd=(D.similar||[]).filter(t=>String(t.kind||'').includes('공장'));
      const dongs=(D.bld&&D.bld.dongs)||[];
      const lt=window.LawTexts||null, zf=window.ZoneFloorRules||null, im=window.IndustrialMode||null;
      const vb=[...document.querySelectorAll('.vb-btn')].slice(0,3).map(e=>{const c=getComputedStyle(e); return [c.backgroundColor,c.color];});
      const ord=[...document.querySelectorAll('.ord-link')].slice(0,3).map(e=>{const c=getComputedStyle(e); return [c.backgroundColor,c.color];});
      const ah=document.getElementById('deckRemodelAssumpPanel'); let head=null;
      if(ah){ const h=ah.querySelector('.deck-acc-head'); if(h) head=h.innerText.replace(/\\s+/g,' ').trim(); }
      let stall=null; try { const P=window.ParkingSiteLayout;
        const L=new P({parcel:[[-23.696,-23.696],[23.696,-23.696],[23.696,23.696],[-23.696,23.696]], foot:[[-10.597,-23.196],[10.597,-23.196],[10.597,-2.0017],[-10.597,-2.0017]], front:[0,1], mode:'outdoor', required:2, outdoorNeed:2, planner:null});
        const o=L.compute(); stall={n:o.outdoor.stalls.length, d:o.outdoor.stalls.map(s=>Math.round(Math.hypot(s.cx, s.cy+12.6)*10)/10), outside:o.checks.outdoorOutsideParcel, hit:o.checks.outdoorFootHits}; } catch(e){ stall={err:String(e)}; }
      const tabs=(function(){ const el=document.getElementById('deckFloorDongTabs'); return el? [...el.querySelectorAll('[data-deck-floordong]')].map(b=>b.innerText.trim()) : []; })();
      let rep=''; try { const sl=DeckUI.buildSlides(S.purpose||'remodel', S.inputs[S.purpose||'remodel']||{}, {purposes:S.purposes}); rep=(sl&&sl.html)||''; } catch(e){ rep='ERR '+String(e); }
      return { simTitles:simInd.map(t=>t.title||t.name||''), simN:simInd.length, whSale:rw?rw.saleValueMan:null,
        whUses:fpw?(fpw.uses||[]):[], whRowUses:fpw?((fpw.rows||[]).map(r=>r.use)):[], whRentSum:fpw?(fpw.rows||[]).reduce((a,r)=>a+(r.rentMan||0),0):null, whRent:rw?rw.monthlyRentMan:null,
        whSaleSum:fpw?(fpw.rows||[]).reduce((a,r)=>a+(r.saleMan||0),0):null,
        faUses:fpf?(fpf.uses||[]):[], whBadge:im?im.floorUseBadge('warehouse'):'', faBadge:im?im.floorUseBadge('factory'):'',
        dongN:dongs.length, dongNames:dongs.map(d=>d.name), multi:C.isMultiDong(D), tot:Math.round(C.bldTotArea(D)*100)/100, arch:Math.round(C.bldArchArea(D)*100)/100, demo:C.demolitionCostMan(D),
        ltV:lt&&lt.VERSION, ltEff:lt&&lt.law('nationalPlanDecree').effective, zfEff:zf&&zf.LAW.effective, imBasis:im&&im.parkRuleFor('공장').basis, imNote:im&&im.parkRuleFor('공장').note,
        head, tabList: tabs, stall, vb, ord,
        rep:{ multi:rep.indexOf('통건물 다동 현황')>=0, sum2:rep.indexOf('합계 (2동)')>=0, tot:rep.indexOf('1,089.9')>=0||rep.indexOf('1,089.86')>=0||rep.indexOf('329.7')>=0, demo:rep.indexOf('철거비')>=0 } }; }""")
    ok(p84["simN"] == 3 and all("866-2" not in t for t in p84["simTitles"]) and "83-1" in " ".join(p84["simTitles"]) and "356-7" in " ".join(p84["simTitles"])
       and 191000 <= (p84["whSale"] or 0) <= 193000,
       label + " (+.84-1·.86-1) 공장·창고 오분류 자동 제외 — 합정동 866-2(제1종근린생활시설) 유사거래 0건 · 500m에 1건뿐이라 반경 1km로 확장해 3건(83-1·356-7·121-8) · 5안 창고 예상 매각가 " + str(p84.get("whSale")) + "만원(19억대)",
       {"sim": p84["simTitles"], "sale": p84["whSale"]})
    ok(p84["whBadge"] == "창고 · 400㎡/1대" and p84["faBadge"] == "공장 · 350㎡/1대" and p84["whUses"] and all(u == "창고" for u in p84["whUses"])
       and all(u == "창고" for u in p84["whRowUses"]) and p84["whRentSum"] == p84["whRent"] and p84["whSaleSum"] == p84["whSale"]
       and p84["faUses"] and all(u == "공장" for u in p84["faUses"]),
       label + " (+.84-2) 공장/창고 층별 — 상가·200㎡/1대 0건 · 공장 350㎡/1대·창고 400㎡/1대 단일 표기 · 층별 임대료·분양가 합계 KPI 일치",
       {"whUses": p84["whUses"], "faUses": p84["faUses"], "whRentSum": p84["whRentSum"], "whRent": p84["whRent"]})
    ok((p84.get("stall") or {}).get("n") == 2 and max((p84.get("stall") or {}).get("d") or [99]) <= 15 and (p84.get("stall") or {}).get("outside") == 0 and (p84.get("stall") or {}).get("hit") == 0,
       label + " (+.84-3) 3D 옥외 주차칸 2대 — 대지 끝 모서리 대신 건물 옆 마당(건물 중심에서 15m 이내) · 대지 밖 0 · 건물 겹침 0", p84.get("stall"))
    hd = p84.get("head") or ""
    ok(hd and "리모델링 가정치 설정" in hd and "기본값" in hd and "가치 상승률" not in hd and "월세 인상률" not in hd and "참고 가정치" not in hd,
       label + " (+.84-4) 리모델링 가정치 설정 헤더 — 제목·기본값 배지까지만, 잔여 글자 0", hd)
    ok(p84["ltV"] == "2027.01.02.11" and bool(p84["ltEff"]) and p84["zfEff"] == p84["ltEff"] and "350㎡당 1대" in (p84["imBasis"] or "") and "대통령령 제36623호" in (p84["imBasis"] or "") and "제9호" in (p84["imNote"] or ""),
       label + " (+.84-5·.85) 법령 문구 단일 출처 modules/law_texts.js — LawTexts v2027.01.02.11 · ZoneFloorRules·IndustrialMode 가 같은 시행일·근거 사용 · 세금 조문 URL 매핑 추가",
       {"ltV": p84["ltV"], "ltEff": p84["ltEff"], "zfEff": p84["zfEff"], "imBasis": p84["imBasis"]})
    ok(p84["dongN"] == 2 and p84["multi"] is True and p84["tot"] == 1089.86 and p84["arch"] == 448.02 and p84["demo"] == 16348
       and p84["tabList"] == ["A동", "B동"] and all(p84["rep"].values()),
       label + " (+.84-6·.88-6) 통건물 다동 표시 — dongs 2동(A동·B동) · 합계 1,089.86/448.02 · 철거비 16,348만원 · 리모델링 동 탭 [A동]·[B동](`전체` 없음 .88) · 리포트 다동 현황/합계 1:1",
       {"dongs": p84["dongNames"], "tot": p84["tot"], "arch": p84["arch"], "demo": p84["demo"], "tabs": p84["tabList"], "rep": p84["rep"]})
    blue = ["rgb(37, 99, 235)", "rgb(255, 255, 255)"]
    ok(bool(p84["vb"] or p84["ord"]) and all(x == blue for x in p84["vb"]) and all(x == blue for x in p84["ord"]),
       label + " (+.84-7) `~~보기` 버튼 — 파란 배경(#2563eb) + 흰 글씨(#ffffff) · 대비 4.5:1 이상 (모달 닫기 ×·새로고침 ↻ 미변경)", {"vb": p84["vb"], "ord": p84["ord"]})

    # (e) 콘솔 오류 · 5xx · 가로 넘침
    ov = page.evaluate("() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    ok(not console, label + " (+.83) (e) JS 콘솔 오류 0건", console[:4])
    ok(not errs, label + " (+.83) (e) 5xx 0건", errs[:4])
    ok(ov["sw"] <= ov["cw"] + 1, label + " (+.83) (e) 가로 넘침 0건", ov)
    ctx.close()

def check_85_93(browser):
    """[2027.01.01.19] .85 1·5·6·7·8·9번 — 사직동 93-8(사직자이 아파트) 실브라우저 검증.
      평형별 최근 실거래 필터 · 안심 배너 · 세금 계산 팝업(한 줄 정렬 · 법령 칩 · 중복 줄 삭제 · 등기부 안내 1줄)."""
    label = "사직동 93-8"
    console, errs = [], []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 93-8"), wait_until="domcontentloaded")
    wait_lookup(page)
    page.wait_for_timeout(900)
    # .85-1 평형별 최근 실거래 — 기본 49평형(전용 40.4평) → 58평형(전용 48.0평) → 89평형(전용 73.6평)
    pg = page.evaluate("""() => { const g=()=>{const e=document.getElementById('repPriceCard'); return e?e.innerText.replace(/\\s+/g,' ').trim():null;};
      return { chips:[...document.querySelectorAll('#pyeongChips .pyeong-chip')].map(c=>c.innerText.trim()), card0:g() }; }""")
    page.click("#pyeongChips [data-pyeong='48']"); page.wait_for_timeout(800)
    card58 = page.evaluate("() => { const e=document.getElementById('repPriceCard'); return e?e.innerText.replace(/\\s+/g,' ').trim():null; }")
    page.click("#pyeongChips [data-pyeong='74']"); page.wait_for_timeout(800)
    card89 = page.evaluate("() => { const e=document.getElementById('repPriceCard'); return e?e.innerText.replace(/\\s+/g,' ').trim():null; }")
    # 같은 평형 실거래 없음(합성: 49평형 매매만 남김 + 58평형 선택) → 정직 안내
    notrade = page.evaluate("""() => { const p=appState.customParcel; const c=Object.assign({}, p, {exactTradeItems:(p.exactTradeItems||[]).filter(t=>Math.abs((t.areaSqm||0)-133.47)<1)});
      appState.pyeongKey={pnu:pyeongStateKey(p), key:48}; const d=document.createElement('div'); d.innerHTML=repPriceCardHtml(c); return d.innerText.replace(/\\s+/g,' ').trim(); }""")
    page.click("#pyeongChips [data-pyeong='40']"); page.wait_for_timeout(600)
    ok(pg["chips"][:3] == ["공급 49평형", "공급 58평형", "공급 89평형"] and "전용 40.4평" in (pg["card0"] or "") and "2026.10" in (pg["card0"] or "")
       and "전용 48.0평" in (card58 or "") and "40.4평" not in (card58 or "") and "2026.06" in (card58 or "")
       and "전용 73.6평" in (card89 or "") and "40.4평" not in (card89 or "")
       and "이 평형 최근 실거래 없음 (인근 평형 참고)" in (notrade or ""),
       label + " (+.85-1) 평형별 최근 실거래 — 49평형 전용 40.4평(2026.10) · 58평형 전용 48.0평(2026.06) · 89평형 전용 73.6평 · 해당 평형 거래 없으면 `이 평형 최근 실거래 없음 (인근 평형 참고)`",
       {"card0": (pg["card0"] or "")[:160], "card58": (card58 or "")[:160], "card89": (card89 or "")[:160], "notrade": (notrade or "")[:160]})
    # .85-5 안심 배너 + (접합) 칩 중립색 + 호버 툴팁
    page.click(".d-tab[data-dtab='land']"); page.wait_for_timeout(500)
    for _ in range(40):
        if page.evaluate("() => !!document.getElementById('landMarksCard') && !!document.getElementById('landPlanVerdict')"):
            break
        page.wait_for_timeout(400)
    land = page.evaluate("""() => { const v=document.getElementById('landPlanVerdict'); const cs=v?getComputedStyle(v):null;
      const chips=[...document.querySelectorAll('#landMarksCard .lp-badge')].map(x=>({t:x.innerText.replace(/\\s+/g,' ').trim(), color:getComputedStyle(x).color, bg:getComputedStyle(x).backgroundColor, border:getComputedStyle(x).borderTopColor}));
      return { vtxt: v?v.innerText.replace(/\\s+/g,' ').trim():null, level: v?v.dataset.level:null, vbg: cs?cs.backgroundColor:'', vcolor: cs?cs.color:'', chips }; }""")
    adjChip = [c for c in land["chips"] if "(접합)" in c["t"]]
    ok(land["level"] == "ok" and land["vtxt"] == "✅ 특이 제한 사항 없음 (도로 접합 포함)" and len(land["chips"]) == 3
       and len(adjChip) == 1 and adjChip[0]["t"] == "광로3류(폭 40m~50m)(접합)" and adjChip[0]["color"] != "rgb(37, 99, 235)"
       and adjChip[0]["bg"] == "rgb(255, 255, 255)",
       label + " (+.85-5c) 안심 배너 `✅ 특이 제한 사항 없음 (도로 접합 포함)` · (접합) 칩 중립색(파란 강조 0) · (접합) 중복 0",
       {"land": land, "adj": adjChip})
    try:
        page.locator("#landMarksCard .lp-badge.lp-term-btn").nth(2).hover(); page.wait_for_timeout(500)
        tip = page.evaluate("""() => { const t=document.getElementById('bibiHelpTipBox'); return t && t.classList.contains('open') ? t.innerText.replace(/\\s+/g,' ').trim().slice(0,400) : null; }""")
        page.keyboard.press("Escape"); page.wait_for_timeout(200)
    except Exception:
        tip = None
    ok(bool(tip) and ("광로3류" in tip) and ("맹지" in tip) and ("접합" in tip),
       label + " (+.85-5d) (접합) 칩 호버 → `광로3류(폭 40m~50m 큰길)` · `(접합) 땅이 도로·시설에 맞닿아 있음 — 맹지 아님`", tip)
    # .85-6·7·8·9 세금 계산 팝업
    page.click("#btnTaxCalc"); page.wait_for_timeout(1200)
    tx = page.evaluate("""() => { const g=(id)=>{const e=document.getElementById(id);return e?e.innerText.replace(/\\s+/g,' ').trim():null;};
      const grid=document.getElementById('taxHouseRuleGrid');
      const kids=grid?[...grid.children].map(x=>{const r=x.getBoundingClientRect(); return {cls:x.className, x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height), bottom:Math.round(r.bottom), right:Math.round(r.right), fs:getComputedStyle(x).fontSize, txt:x.innerText.replace(/\\s+/g,' ').trim().slice(0,24)};}):[];
      const after=document.getElementById('taxAfterBox'); const body=document.getElementById('taxModalBody');
      const d=document.getElementById('taxLawDetails'); if(d) d.open=true;
      const chips=[...document.querySelectorAll('#taxLawChips .tax-law-chip')];
      const cs=getComputedStyle(document.documentElement);
      return { vars:['--fs-body','--fs-strong','--fs-head','--fs-sub'].map(k=>cs.getPropertyValue(k).trim()),
        grid:kids, overflow: body ? body.scrollWidth - body.clientWidth : null,
        regNote: g('taxRegNote'), regBr: (document.querySelector('#taxRegNote')||{}).querySelectorAll ? document.querySelector('#taxRegNote').querySelectorAll('br').length : 0,
        afterNextCls: after && after.nextElementSibling ? after.nextElementSibling.className : null,
        summaryLineN: document.querySelectorAll('#taxResult .tax-summary-line, #taxModalBody .tax-summary-line').length,
        summaryLineTxt: [...document.querySelectorAll('#taxModalBody .tax-summary-line')].map(e=>e.innerText.slice(0,80)),
        lawChips: chips.map(a=>({t:a.innerText.replace(/\\s+/g,' ').trim(), href:a.getAttribute('href'), target:a.getAttribute('target'), rel:a.getAttribute('rel'), w:Math.round(a.getBoundingClientRect().width)})),
        lawUl: d ? d.querySelectorAll('ul,li').length : 0, lawNote: d ? (d.querySelector('.tax-law-note')||{}).innerText : null,
        lawOpen: d ? d.open : null, lawOverflow: d ? d.scrollWidth - d.clientWidth : null };
    }""")
    page.wait_for_timeout(200)
    gfields = [k for k in tx["grid"] if "tax-field" in k["cls"]]
    gcheck = [k for k in tx["grid"] if "tax-check" in k["cls"]]
    ok(len(gfields) == 2 and len(gcheck) == 1 and abs(gfields[0]["bottom"] - gcheck[0]["bottom"]) <= 2 and abs(gfields[1]["bottom"] - gcheck[0]["bottom"]) <= 2
       and gcheck[0]["y"] < gfields[0]["bottom"] - 10 and tx["overflow"] == 0 and tx["vars"] == ["14px", "14.5px", "12.5px", "12px"],
       label + " (+.85-6) 세금 계산 한 줄 정렬 — 주택 수·조정대상지역 주택·거주 연수 아래 끝선 일치(" + str(gfields[0]["bottom"] if gfields else "?") + "px) · 가로 넘침 0 · 공통 글자 변수 14/14.5/12.5/12",
       {"grid": tx["grid"], "overflow": tx["overflow"], "vars": tx["vars"]})
    hrefs = [c["href"] for c in tx["lawChips"]]
    ok(len(tx["lawChips"]) == 13 and all(str(h).startswith("https://www.law.go.kr/법령/") for h in hrefs)
       and all(c["target"] == "_blank" and c["rel"] == "noopener" for c in tx["lawChips"])
       and any(h.endswith("소득세법/제104조") for h in hrefs) and any(h.endswith("지방세법/제11조") for h in hrefs)
       and any(h.endswith("종합부동산세법/제8조") for h in hrefs) and any(h.endswith("조세특례제한법/제71조의3") for h in hrefs)
       and tx["lawUl"] == 0 and tx["lawChips"][0]["t"] == "양도소득세 세율 ↗" and "참고용 추정치 · 최종 세액은 세무사 확인 필요" in (tx["lawNote"] or "")
       and all(c["w"] > 40 for c in tx["lawChips"]),
       label + " (+.85-7) 법령 근거 칩 13개 — 대표 조문 직링크(법제처 국가법령정보센터 · 새 탭 · noopener) · 긴 bullet 0 · 1줄 참고 주석 유지",
       {"n": len(tx["lawChips"]), "hrefs": hrefs[:4], "ul": tx["lawUl"], "note": tx["lawNote"]})
    ok(tx["summaryLineN"] == 0 and tx["afterNextCls"] == "tax-law",
       label + " (+.85-8) 세후 실수령액 박스 아래 중복 요약 줄 삭제 — .tax-summary-line 0건 · 다음은 법령 근거", {"n": tx["summaryLineN"], "next": tx["afterNextCls"], "txt": tx["summaryLineTxt"]})
    ok(tx["regNote"] == "📄 등기부 PDF를 올리면 소유자·지분·취득일이 자동으로 채워집니다." and tx["regBr"] == 0,
       label + " (+.85-9) 등기부 자동 입력 안내 1줄 — `등기부 PDF를 올리면 소유자·지분·취득일이 자동으로 채워집니다.` (<br> 0)", tx["regNote"])
    # 390px 모바일에서도 세금 팝업 한 줄 정렬 + 넘침 0
    page.set_viewport_size({"width": 390, "height": 844}); page.wait_for_timeout(700)
    m = page.evaluate("""() => { const grid=document.getElementById('taxHouseRuleGrid'); const kids=grid?[...grid.children].map(x=>{const r=x.getBoundingClientRect(); return {cls:x.className, bottom:Math.round(r.bottom), right:Math.round(r.right), x:Math.round(r.x)};}):[];
      const body=document.getElementById('taxModalBody'); return {kids, overflow: body?body.scrollWidth-body.clientWidth:0, sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth}; }""")
    mf = [k for k in m["kids"] if "tax-field" in k["cls"]]; mc = [k for k in m["kids"] if "tax-check" in k["cls"]]
    ok(len(mf) == 2 and len(mc) == 1 and abs(mf[0]["bottom"] - mc[0]["bottom"]) <= 2 and abs(mf[1]["bottom"] - mc[0]["bottom"]) <= 2 and m["overflow"] <= 0 and m["sw"] <= m["cw"] + 1,
       label + " (+.85-6b) 모바일 390 세금 팝업 한 줄 정렬 · 가로 넘침 0", m)
    ok(not console, label + " (+.85) JS 콘솔 오류 0건", console[:4])
    ok(not errs, label + " (+.85) 5xx 0건", errs[:4])
    ctx.close()


def check_font_unification():
    """[2027.01.01.19] .85 6번 — 전 화면 모든 CSS/JS/HTML 고정 10~15px 글자 크기 전수 감사(영구)."""
    import importlib.util
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "font_size_audit.py")
    spec = importlib.util.spec_from_file_location("font_size_audit", p)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    r = mod.audit()
    req = ["map.css", "common_modal.css", "deck_ui.css", "report_ui.css", "registry_ui.css", "manager.css", "help_bot.css",
           "map.js", "deck_ui.js", "manager.js", "report_ui.js", "i18n.js", "admin.html", "index.html", "manager.html"]
    miss = [f for f in req if r["stats"].get(f, {}).get("fs_var", 0) <= 0]
    ok(r["fixed_10_15_total"] == 0 and not miss,
       "(+.85-6) 전 화면 글자 크기 전수 감사 — %d개 파일 · 고정 10~15px %d건 · 공통 변수 사용 %d곳 · 변수 미사용 파일 %s" % (
           r["files_scanned"], r["fixed_10_15_total"], sum(v["fs_var"] for v in r["stats"].values()), miss or "0"),
       {"violations": r["violations"][:8], "miss": miss})
    ok(r.get("badge_def_ok") and not r.get("badge_missing") and not r.get("badge_body_violations"),
       "(+.86-2) --fs-badge 위계 분리 감사 — common_modal.css 11.5px/모바일 11px · 대표 배지 선택자 %d종 전부 var(--fs-badge) · 배지류 규칙 --fs-body/--fs-strong %d건 · --fs-badge 사용 %d곳" % (
           len(getattr(mod, "BADGE_SELECTORS", [])), len(r.get("badge_body_violations") or []), sum(v.get("fs_badge", 0) for v in r["stats"].values())),
       {"def": r.get("badge_def_ok"), "missing": r.get("badge_missing"), "viol": (r.get("badge_body_violations") or [])[:5]})



def _ledger_read(page):
    return page.evaluate("""() => { const g=id=>{const e=document.getElementById(id); return e?e.innerText.replace(/\\s+/g,' ').trim():null;};
      const body=document.getElementById('ledgerModalBody');
      const txt=body?body.innerText.replace(/\\s+/g,' ').trim():'';
      return { open: document.getElementById('ledgerModal').classList.contains('open'), title: g('ledgerModalTitle'), src: g('ledgerSourceNote'),
        text: txt, mis: (txt.match(/미제공/g)||[]).length,
        tabs: [...document.querySelectorAll('#ledgerModalBody [data-ledger-blddong]')].map(x=>x.innerText.trim()),
        tabOn: (document.querySelector('#ledgerModalBody [data-ledger-blddong].on')||{}).innerText||null,
        selVal: (document.getElementById('ledgerDongSel')||{}).value||null,
        selOpts: [...document.querySelectorAll('#ledgerDongSel option')].map(o=>o.innerText.trim()),
        dark: document.querySelectorAll('#ledgerBldHubSections, #ledgerBldHubTitleTable, #ledgerBldHubRecapTable, #ledgerBldHubFloorTable, #ledgerBldHubExposTable, #ledgerBldHubPermitTable').length,
        sheets: [...document.querySelectorAll('#ledgerModalBody .ledger-sheet')].map(s=>({kind:s.getAttribute('data-ledger-kind'), form:s.getAttribute('data-ledger-form'), page:s.getAttribute('data-ledger-page'), title:(s.querySelector('.ledger-doc-title')||{}).innerText||''})),
        sheetText: ((document.getElementById('ledgerSheet')||{}).innerText||'').replace(/\\s+/g,' ').slice(0,500),
        multi: g('ledgerBldHubMultiNote'),
        dupIds: [...document.querySelectorAll('#ledgerModalBody [id]')].map(e=>e.id).filter(x=>x!=='ledgerSheet').filter((v,i,a)=>a.indexOf(v)!==i),
        overflow: body ? body.scrollWidth-body.clientWidth : -1,
        sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; }""")


def _ledger_open_and_read(page, button_sel="#btnBldgLedgerSummary", timeout=40000):
    """[.87 5번] 건축물대장/토지대장 보기 버튼 클릭 → 로딩 → 법정 서식 렌더 대기 후 내용을 읽는다."""
    page.click(button_sel)
    page.wait_for_function("() => { const b=document.getElementById('ledgerModalBody'); return !!(b && (b.querySelector('#ledgerSourceNote') || b.querySelector('#ledgerSheet'))); }", timeout=timeout)
    page.wait_for_timeout(300)
    return _ledger_read(page)


def _ledger_pick_dong(page, label):
    """동 선택 — 탭이면 그 이름의 탭 클릭, 드롭다운이면 그 이름의 옵션 선택 후 내용을 읽는다."""
    if page.locator('#ledgerDongSel').count():
        val = page.evaluate("(lbl) => { const s=document.getElementById('ledgerDongSel'); const o=[...s.options].find(o=>o.textContent.trim()===lbl) || [...s.options].find(o=>o.textContent.trim().indexOf(lbl)>=0); return o?o.value:null; }", label)
        if val is not None:
            page.select_option('#ledgerDongSel', val)
    else:
        page.evaluate("(lbl) => { const b=[...document.querySelectorAll('#ledgerModalBody [data-ledger-blddong]')].find(x=>x.innerText.trim()===lbl); if (b) b.click(); }", label)
    page.wait_for_timeout(550)
    return _ledger_read(page)


def check_86(browser):
    """[2027.01.01.20] .86 — 1) 공장·창고 반경 확장(합정동 52) · 2) --fs-badge 위계 실측 · 3) 건축물대장 팝업 건축HUB 원본(52·1041·폴백).
    [2027.01.01.21] .87 5번 — 팝업은 하얀 법정 서식만 + 동 선택 탭/드롭다운 + 실데이터(미제공 0)로 바뀌어 그 기준으로 확인한다."""
    label = "합정동 52"
    console, errs = [], []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote("경기도 평택시 합정동 52"), wait_until="domcontentloaded")
    wait_lookup(page); page.wait_for_timeout(800)

    # (1) 반경 확장 — 500m 1건뿐 → 1km 확장(3건 중 계산 비교사례 2건: 83-1·356-7) · 배지·설명·히어로·지도 원
    v = page.evaluate("""() => { const p=appState.customParcel||{}; const v=p.valuation||{};
      const hero=(document.querySelector('.val-hero-sub')||{}).innerText||'';
      return { ok:!!v.ok, badge:v.badge||'', radius:Number(v.comp_radius_m||0), comps:(v.comps||[]).map(c=>[c.label, c.dist_m]),
        compCount:Number(v.comp_count||0), hero:hero.replace(/\\s+/g,' ').trim(), radiusCircle:desiredRadiusMeters(p),
        simMeta:p.similarMeta||{}, simTitles:(p.similarItems||[]).map(t=>t.name||t.title||'') }; }""")
    ok(v["ok"] is True and v["radius"] == 1000 and "· 반경 1km 기준" in v["badge"] and v["compCount"] == 2
       and any("83-1" in c[0] for c in v["comps"]) and any("356-7" in c[0] for c in v["comps"]) and all("866-2" not in c[0] for c in v["comps"])
       and "반경 1km 기준" in v["hero"] and v["radiusCircle"] == 1000 and int(v["simMeta"].get("radius_m") or 0) == 1000
       and "반경 1km까지 넓혀 찾았습니다" in (v["simMeta"].get("note") or "") and all("866-2" not in t for t in v["simTitles"]),
       label + " (+.86-1) 공장·창고 비교사례 반경 확장 — 500m 1건(83-1) → 1km 확장 · 비교사례 2건(83-1 331m · 356-7 529m, 866-2 오분류 0) · 배지·히어로 `반경 1km 기준` · 지도 반경 원 1km · similar_meta.radius_m 1000",
       v)
    page.click("#btnValInfoModal"); page.wait_for_timeout(700)
    vi = page.evaluate("() => { const b=document.getElementById('modalBody')||document.body; return (b.innerText||'').replace(/\\s+/g,' '); }")
    ok(("비교사례 반경" in vi) and ("반경 1km 기준" in vi) and ("500m에 비교사례가 2건 미만이라 넓혔어요" in vi) and ("건축물대장 주용도가 공장·창고인 거래만" in vi)
       and ("반경 1km" in vi) and ("이 필지 반경 1km 안의 같은 유형 실거래" in vi),
       label + " (+.86-1) 산정 기준 팝업 — `비교사례 반경 반경 1km 기준` 행 · 거리 안내 `이 필지 반경 1km` · 확장 이유(`500m에 비교사례가 2건 미만`) 문구",
       vi[vi.find("비교사례 반경"):vi.find("비교사례 반경")+160] if "비교사례 반경" in vi else vi[:200])
    page.evaluate("() => { const x=document.querySelector('#btnValInfoModal'); if(x) x.click(); }")
    page.wait_for_timeout(200)
    page.evaluate("() => { const m=document.querySelector('.modal-backdrop.open .modal-x-btn, #infoModal .modal-x-btn'); if(m) m.click(); }")
    page.wait_for_timeout(300)
    fs_amt = page.evaluate("() => { const e=document.querySelector('.val-hero-amount'); return e?parseFloat(getComputedStyle(e).fontSize):null; }")

    # (2) --fs-badge 위계 실측 (PC 1440)
    page.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"building\\\"]'); if (el) el.click(); }")
    page.wait_for_timeout(2600)
    page.wait_for_selector("#btnBldgLedgerSummary", timeout=20000)
    fs = page.evaluate("""() => { const cs=getComputedStyle(document.documentElement);
      const fsOf=sel=>{ const e=document.querySelector(sel); return e?parseFloat(getComputedStyle(e).fontSize):null; };
      return { badgeVar: cs.getPropertyValue('--fs-badge').trim(), bodyVar: cs.getPropertyValue('--fs-body').trim(),
        kind: fsOf('.p-kind-badge'), title: fsOf('#pTitle, .parcel-title, .p-title'), amount: fsOf('.val-hero-amount'),
        tab: fsOf('.d-tab'), badgeEls: [...document.querySelectorAll('.p-kind-badge, .val-badge, .lp-badge, .tax-law-chip, .rep-tag, .prev-bldg-badge, .owner-badge, .pyeong-chip, .vb-btn')].slice(0,20).map(e=>parseFloat(getComputedStyle(e).fontSize)) }; }""")
    ok(fs["badgeVar"] == "11.5px" and fs["bodyVar"] == "14px" and fs["kind"] == 11.5 and fs["title"] and fs["title"] > fs["kind"]
       and fs_amt and fs_amt > fs["kind"] and fs["tab"] == 14 and fs["badgeEls"] and all(x == 11.5 for x in fs["badgeEls"]),
       label + " (+.86-2) PC 1440 실측 — --fs-badge 11.5px · 유형 배지 %.1fpx < 제목 %.0fpx·금액 %.0fpx · 사이드바 탭 %spx · 배지류 %d개 전부 11.5px" % (
           fs["kind"] or 0, fs["title"] or 0, fs_amt or 0, fs["tab"], len(fs["badgeEls"])), fs)

    # (3) 건축물대장 보기 팝업 — .87: 하얀 법정 서식만 + 동 선택 탭 + 건축HUB 실데이터(미제공 0)
    led52 = _ledger_open_and_read(page)
    ok(led52["open"] and led52["dark"] == 0
       and led52["tabs"] == ["주건축물제A동", "주건축물제B동"] and led52["tabOn"] == "주건축물제A동"
       and "일반건축물대장(갑)" in led52["text"] and "건물ID 10991100387693" in led52["text"]
       and "용적률 산정용 연면적 962.76" in led52["text"] and "높이 14.2" in led52["text"]
       and "지붕 기타지붕" in led52["text"] and "2018.05.29" in led52["text"] and "2018.01.31" in led52["text"]
       and "신축허가" in led52["text"] and "옥탑1층" in led52["text"] and "정비공장" in led52["text"]
       and "4 대 46 ㎡" in led52["text"] and "표제부 주차대수" not in led52["text"] and "에너지절감률 66.19%" in led52["text"]
       and "내진설계 적용 여부 적용" in led52["text"]
       and led52["mis"] == 0
       and led52["src"] and "국토교통부 건축HUB 원본" in led52["src"] and "대체 자료" not in led52["src"]
       and led52["multi"] and "다동 건물(2동)" in led52["multi"]
       and len(led52["sheets"]) == 2 and not led52["dupIds"] and led52["overflow"] <= 1,
       label + " (+.86-3) 건축물대장 팝업 — .87 하얀 법정서식(일반건축물대장 갑 2쪽)만 · 동 선택 탭 [A동][B동] 기본 A동 · 건축HUB 실데이터(건물ID·높이 14.2·지붕·용적률 산정용 연면적·허가 2018.01.31 신축허가·주차 4대·에너지절감률 66.19%·내진 적용) · `미제공` 0 · 출처 `국토교통부 건축HUB 원본`",
       {k: (str(led52.get(k))[:240]) for k in ("tabs", "tabOn", "src", "multi", "mis", "dark", "sheets", "dupIds", "overflow")})
    ledB = _ledger_pick_dong(page, "주건축물제B동")
    ok("건물ID 10991100387694" in ledB["text"] and "연면적 127.1" in ledB["text"] and "지상: 1층" in ledB["text"]
       and "정비공장" in ledB["text"] and "높이 6.6" in ledB["text"] and ledB["tabOn"] == "주건축물제B동" and ledB["mis"] == 0,
       label + " (+.86-3b) 동 선택 B동 — 그 동 표제부 대장으로 교체(건물ID …87694 · 127.1㎡ · 지상 1층 · 높이 6.6m · 미제공 0)",
       {"tabOn": ledB.get("tabOn"), "sheet": (ledB.get("sheetText") or "")[:160]})
    ledA2 = _ledger_pick_dong(page, "주건축물제A동")
    ok("건물ID 10991100387693" in ledA2["text"] and "962.76" in ledA2["text"] and ledA2["tabOn"] == "주건축물제A동",
       label + " (+.86-3c) 동 선택 A동 복귀", {"tabOn": ledA2.get("tabOn")})

    # 모바일 390 — --fs-badge 11px · 팝업 가로 넘침 0
    page.set_viewport_size({"width": 390, "height": 844}); page.wait_for_timeout(800)
    m = page.evaluate("""() => { const cs=getComputedStyle(document.documentElement); const e=document.querySelector('.p-kind-badge');
      const b=document.getElementById('ledgerModalBody');
      return { badgeVar: cs.getPropertyValue('--fs-badge').trim(), bodyVar: cs.getPropertyValue('--fs-body').trim(),
        kind: e?parseFloat(getComputedStyle(e).fontSize):null, sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth,
        overflow: b?b.scrollWidth-b.clientWidth:-1 }; }""")
    ok(m["badgeVar"] == "11px" and m["bodyVar"] == "13px" and m["kind"] == 11 and m["sw"] <= m["cw"] + 1 and m["overflow"] <= 1,
       label + " (+.86-2b) 모바일 390 실측 — --fs-badge 11px · 배지 %.1fpx · 본문 13px · 가로 넘침 0" % (m["kind"] or 0), m)

    # 폴백 — 원본 API 차단 시 기존 자료 + `대체 자료` 출처 표기
    page.set_viewport_size({"width": 1440, "height": 900}); page.wait_for_timeout(500)
    page.click("#closeLedgerModal"); page.wait_for_timeout(200)
    page.route("**/api/ledger_building**", lambda route: route.abort())
    fb = _ledger_open_and_read(page)
    ok(fb["open"] and fb["dark"] == 0 and (not fb["tabs"]) and fb["src"] and "대체 자료" in fb["src"] and fb["text"] and (("건축물대장" in fb["text"]) or ("일반건축물대장" in fb["text"])) and fb["mis"] == 0,
       label + " (+.86-3) 실패 시 자동 폴백 — 원본 API 차단 → 기존 핀테이트·조회값으로 법정 서식 구성 · 하단 출처 `대체 자료`",
       {"src": fb["src"], "sheet": (fb["sheetText"] or "")[:120], "mis": fb["mis"]})
    page.unroute("**/api/ledger_building**")
    page.click("#closeLedgerModal"); page.wait_for_timeout(200)
    real_console = [c for c in console if "ERR_FAILED" not in c]
    ok(not real_console, label + " (+.86) JS 콘솔 오류 0건(폴백 시험의 의도적 차단 ERR_FAILED 제외)", real_console[:4])
    ok(not errs, label + " (+.86) 5xx 0건", errs[:4])
    ov = page.evaluate("() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    ok(ov["sw"] <= ov["cw"] + 1, label + " (+.86) 가로 넘침 0건", ov)
    ctx.close()

    # (3-b) 사직동 1041 (아파트 단지) — 집합건축물대장 · 동 드롭다운(17동 + 총괄) · 실데이터
    label2 = "사직동 1041"
    console2, errs2 = [], []
    ctx2 = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx2.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx2.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page2 = ctx2.new_page()
    page2.on("console", lambda m: (m.type == "error") and console2.append(m.text[:200]))
    page2.on("pageerror", lambda e: console2.append("PAGEERROR: " + str(e)[:200]))
    page2.on("response", lambda r: (r.status >= 500) and errs2.append("%d %s" % (r.status, r.url[:120])))
    page2.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 1041"), wait_until="domcontentloaded")
    wait_lookup(page2); page2.wait_for_timeout(800)
    page2.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"building\\\"]'); if (el) el.click(); }")
    page2.wait_for_timeout(2800)
    page2.wait_for_selector("#btnBldgLedgerSummary", timeout=20000)
    l1041 = _ledger_open_and_read(page2)
    ok(l1041["open"] and l1041["dark"] == 0 and len(l1041["sheets"]) == 2
       and l1041["selVal"] == "__recap" and len(l1041["selOpts"]) == 18
       and "총괄표제부 (전체 합계)" in l1041["selOpts"] and "101동" in l1041["selOpts"] and "106동" in l1041["selOpts"]
       and "집합건축물대장(표제부, 갑)" in l1041["text"]
       and "169,920.62" in l1041["text"] and "264.83" in l1041["text"] and "1,388 대" in l1041["text"] and "7 대" in l1041["text"]
       and "세대 1,064" in l1041["text"] and "호수 12" in l1041["text"] and "부속건축물 8동" in l1041["text"]
       and l1041["mis"] == 0 and l1041["src"] and "국토교통부 건축HUB 원본" in l1041["src"]
       and not l1041["dupIds"] and l1041["overflow"] <= 1,
       label2 + " (+.86-3) 건축HUB 원본 — 집합건축물대장(표제부, 갑) · 동 드롭다운 18개(총괄표제부 + 17동) 기본 총괄표제부 · 169,920.62㎡/264.83%/주차 자주식 옥내 1,388대·옥외 7대/세대 1,064/호수 12/부속건축물 8동 · `미제공` 0 · 출처 `국토교통부 건축HUB 원본`",
       {k: (str(l1041.get(k))[:240]) for k in ("selVal", "selOpts", "mis", "src", "dupIds", "overflow")})
    l106 = _ledger_pick_dong(page2, "106동")
    ok("18,977.77" in l106["text"] and "836.57" in l106["text"] and "96.05" in l106["text"]
       and "지상: 34층" in l106["text"] and "세대 169" in l106["text"] and l106["mis"] == 0,
       label2 + " (+.86-3b) 동 드롭다운 106동 — 그 동 표제부(18,977.77㎡ · 836.57㎡ · 지상 34층 · 169세대 · 높이 96.05m · 미제공 0)",
       {"sheet": (l106.get("sheetText") or "")[:160], "mis": l106.get("mis")})
    ok(not console2, label2 + " (+.86) JS 콘솔 오류 0건", console2[:4])
    ok(not errs2, label2 + " (+.86) 5xx 0건", errs2[:4])
    ctx2.close()


def check_87(browser):
    """[2027.01.01.21] .87 — 1) 유사거래 좌표 보강(93-8) · 2·3) 평형별 추정시세 표 컨테이너 반응형·이중 툴팁 삭제 ·
    4) 건물 동별 현황 ↔ 층별현황 연동(52) · 5) 토지대장 실데이터(98-8) · 6) 리모델링 동별 3D·합계·공장 용도(52)."""
    # ── (1)(2)(3) 사직동 93-8: 유사거래 핀 · 평형별 표 폭 4종 · `기간·표본 기준` 삭제 ──
    label = "사직동 93-8"
    console, errs = [], []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 93-8"), wait_until="domcontentloaded")
    wait_lookup(page); page.wait_for_timeout(900)

    # (2) 평형별 추정시세 표 — 사이드바 폭 360/390/460/520 실측(잘림 0 · 핵심 4열 줄바꿈 없음)
    rows_ok, details = True, []
    for w in (360, 390, 460, 520):
        page.evaluate("(w) => document.documentElement.style.setProperty('--sidebar-w', w+'px')", w)
        page.wait_for_timeout(350)
        m = page.evaluate("""() => { const wrap=document.querySelector('.pyeong-table-wrap'); const tbl=document.getElementById('pyeongTable');
          if(!wrap||!tbl) return null;
          const wr=wrap.getBoundingClientRect();
          const visCells=[...tbl.querySelectorAll('tbody td')].filter(c=>getComputedStyle(c).display!=='none');
          const clipped=visCells.filter(c=>{ const r=c.getBoundingClientRect(); return r.right>wr.right+1||r.left<wr.left-1; })
            .map(c=>c.innerText.trim().slice(0,20));
          const heights=visCells.map(c=>Math.round(c.getBoundingClientRect().height));
          const heads=[...tbl.querySelectorAll('thead th')].filter(h=>getComputedStyle(h).display!=='none').map(h=>h.innerText.trim());
          const periodEl=[...tbl.querySelectorAll('tbody tr:first-child .pt-col-period span')].filter(s=>s.offsetWidth>0).map(s=>s.innerText.trim())[0]||'';
          const core4 = heads.some(h=>/^(평형|면적)/.test(h)) && heads.some(h=>/^전용/.test(h)) && heads.indexOf('추정시세')>=0 && heads.some(h=>/^만원\/(평|㎡)$/.test(h));
          return { wrapW:Math.round(wr.width), overflowX: wrap.scrollWidth-wrap.clientWidth, clipped, maxH: Math.max.apply(null,heights), minH: Math.min.apply(null,heights),
            heads, period:periodEl, core4, rowCount: tbl.querySelectorAll('tbody tr').length }; }""")
        if not m: rows_ok = False; details.append("no table at %s" % w); continue
        good = (m["overflowX"] <= 0 and not m["clipped"] and m["core4"] and m["rowCount"] >= 1 and m["maxH"] <= 40 and m["minH"] >= 20)
        if w in (360, 390):
            good = good and m["period"] == "" and ("표본" in m["heads"]) == (w == 390)
        if w == 460:
            good = good and ("~" in m["period"]) and len(m["period"]) <= 12 and m["period"].count(".") == 2
        if w == 520:
            good = good and len(m["period"]) >= 13 and m["period"].count(".") == 2
        rows_ok = rows_ok and good
        details.append({"w": w, **m})
    ok(rows_ok, label + " (+.87-2) 평형별 추정시세 표 — 사이드바 360/390/460/520px 모두 가로 넘침 0 · 잘림 0 · 핵심 4열(평형·전용·추정시세·만원/평) 한 줄 · 360/390 기간 자동 숨김 · 460 축약(10.09~26.10) · 520 전체 기간", details)
    page.evaluate("() => document.documentElement.style.removeProperty('--sidebar-w')")
    page.wait_for_timeout(300)

    # (3) `기간·표본 기준` 이중 툴팁 줄 삭제
    tip = page.evaluate("""() => { const h=document.querySelector('.val-hero'); const t=h?h.innerText.replace(/\\s+/g,' '):'';
      return { hasTxt: /기간·표본 기준/.test(t), tipBtns: [...document.querySelectorAll('.val-hero [title]')].filter(e=>/기간·표본/.test(e.getAttribute('title')||'')).length,
        pyeongNoteN: (document.querySelectorAll('.val-hero .vi-note').length) }; }""")
    ok((not tip["hasTxt"]) and tip["tipBtns"] == 0 and tip["pyeongNoteN"] == 0,
       label + " (+.87-3) 평형별 추정시세 아래 `기간·표본 기준 ?` 이중 툴팁 줄 삭제(문구·? 버튼 0)", tip)

    # (1) 유사거래 탭 — 같은 단지 대표 좌표로 보강 → `반경 Nm` 항목 `위치 비공개` 0 · 번호 핀 연결
    page.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"similar\\\"]'); if (el) el.click(); }")
    page.wait_for_timeout(6000)
    sim = page.evaluate("""() => { const rows=[...document.querySelectorAll('.sim-item-row')].map(r=>r.innerText.replace(/\\s+/g,' ').trim());
      const p=appState.customParcel||{}; const items=p.similarItems||[];
      const numericRows=rows.filter(r=>/^\\d+\\s/.test(r)).length;
      const badRadius=rows.filter(r=>/반경\\s*[\\d.]+\\s*(m|km)/.test(r) && /위치 비공개/.test(r));
      const priv=rows.filter(r=>/위치 비공개/.test(r));
      const named=rows.filter(r=>/신동아/.test(r));
      const coordOk=items.filter(it=>tradeHasCoord(it)).length;
      const refBadgeN=rows.filter(r=>/참고 · 인근/.test(r)).length;
      return { n:rows.length, numericRows, badRadius, privN:priv.length, privSample:priv.slice(0,2).map(r=>r.slice(0,60)),
        namedN:named.length, namedPriv:named.filter(r=>/위치 비공개/.test(r)).length, coordOk, refBadgeN,
        first:named[0]||null, pins:typeof similarPins!=='undefined' ? 0 : null }; }""")
    # [2027.01.02.1] .88 1·2번 — `참고 · 인근 단지` 배지 삭제 · 전체 지번 거래(사직동 590-3·1020·597·1017·981-100) 지번/단지명 매칭 좌표 보강 → 위치 비공개 0
    ok(sim["n"] > 0 and sim["numericRows"] == sim["n"] and not sim["badRadius"] and sim["namedN"] >= 2 and sim["namedPriv"] == 0
       and sim["coordOk"] == sim["n"] and sim["privN"] == 0 and sim["refBadgeN"] == 0,
       label + " (+.88-1·2) 유사거래 — 전 항목 번호 핀 연결(좌표 %d/%d) · `위치 비공개` 0건 · `참고 · 인근 단지` 배지 0건(출처 안내에만 유지)" % (sim["coordOk"], sim["n"]),
       {k: sim.get(k) for k in ("n", "numericRows", "badRadius", "privN", "namedN", "namedPriv", "coordOk", "refBadgeN", "first")})
    ok(not console, label + " (+.87) JS 콘솔 오류 0건", console[:4])
    ok(not errs, label + " (+.87) 5xx 0건", errs[:4])
    ctx.close()

    # ── (4)(6) 합정동 52: 건물 동별 연동 · 리모델링 동별 3D/합계/공장 용도 ──
    label52 = "합정동 52"
    console3, errs3 = [], []
    ctx3 = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx3.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx3.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page3 = ctx3.new_page()
    page3.on("console", lambda m: (m.type == "error") and console3.append(m.text[:200]))
    page3.on("pageerror", lambda e: console3.append("PAGEERROR: " + str(e)[:200]))
    page3.on("response", lambda r: (r.status >= 500) and errs3.append("%d %s" % (r.status, r.url[:120])))
    page3.goto(BASE + "/map?addr=" + urllib.parse.quote("경기도 평택시 합정동 52"), wait_until="domcontentloaded")
    wait_lookup(page3); page3.wait_for_timeout(900)
    page3.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"building\\\"]'); if (el) el.click(); }")
    page3.wait_for_timeout(2800)

    def _bld_read():
        return page3.evaluate("""() => { const a=id=>{const e=document.getElementById(id); return e?e.innerText.replace(/\\s+/g,' ').trim():'';};
          return { gendong:a('bldAcc_gendong'), floors:a('bldAcc_floors'),
            gendongRows: document.querySelectorAll('#bldAcc_gendong .bld-row').length,
            floorRows: document.querySelectorAll('#bldAcc_floors .bld-row').length,
            rowTexts: [...document.querySelectorAll('#bldAcc_floors .bld-row')].map(x=>x.innerText.replace(/\\s+/g,' ').slice(0,50)) }; }""")
    b47 = _bld_read()
    ok("통건물 2동 전체" in b47["floors"] and "5개 층" in b47["floors"] and "341.0평" in b47["floors"]
       and b47["floorRows"] == 5 and b47["gendongRows"] == 0,
       label52 + " (+.87-4) 건물 탭 전체 합계 — 아래 `층별현황 · 입점 업체`가 A+B 전체 5개 층 341.0평 · 위 동별 현황에 중복 단면도 0",
       {"f": b47["floors"][:160], "gr": b47["gendongRows"], "fr": b47["floorRows"]})
    page3.click('#bldAcc_gendong [data-bldgendong="0"]'); page3.wait_for_timeout(700)
    bA = _bld_read()
    ok("주건축물제A동 4개 층" in bA["floors"] and "302.5평" in bA["floors"] and bA["floorRows"] == 4 and bA["gendongRows"] == 0
       and "4개 층" in bA["gendong"],
       label52 + " (+.87-4) A동 선택 — 아래 표 A동 4개 층 302.5평 · 위 동 요약 4개 층 · 단면도 1벌",
       {"f": bA["floors"][:160], "gr": bA["gendongRows"], "fr": bA["floorRows"]})
    page3.click('#bldAcc_gendong [data-bldgendong="1"]'); page3.wait_for_timeout(700)
    bB = _bld_read()
    ok("주건축물제B동 1개 층" in bB["floors"] and "38.4평" in bB["floors"] and bB["floorRows"] == 1 and bB["gendongRows"] == 0
       and "1개 층" in bB["gendong"] and "정비공장" in bB["floors"] and "검사장" in bB["floors"],
       label52 + " (+.87-4) B동 선택 — 아래 표 B동 1개 층 38.4평(정비공장·검사장) · 위 동 요약 1개 층 · 단면도 1벌",
       {"f": bB["floors"][:160], "gr": bB["gendongRows"], "fr": bB["floorRows"]})

    # (6) 사업성 분석 2단계 리모델링 — 동별 3D·합계·용도(공장·정비공장)
    #    이전 회차(.86 이전)에 저장된 초안(용도 사무소)이 서버에 남아 있을 수 있어 초안을 지우고 기본값으로 시작한다
    page3.evaluate("() => fetch('/api/deck_draft?pnu=4122011700100520000', {method:'DELETE'}).then(r=>r.status).catch(()=>0)")
    page3.evaluate("() => { try { localStorage.removeItem('bibi_deck_draft_v1:4122011700100520000'); } catch(e){} }")
    page3.wait_for_timeout(300)
    page3.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"land\\\"]'); if (el) el.click(); }")
    page3.wait_for_timeout(700)
    page3.click("#btnFeasibility"); page3.wait_for_timeout(900)
    page3.click("#deckTargets [data-deck-target='owner']"); page3.wait_for_timeout(700)
    page3.click("#btnDeckStart")
    for _ in range(80):
        st = page3.evaluate("() => { const S=DeckUI.state(); return {step:S.step, cases:(S.cases||[]).length}; }")
        if st.get("step") == 2 and st.get("cases"): break
        page3.wait_for_timeout(400)
    page3.wait_for_timeout(1000)
    page3.evaluate("() => { const b=document.querySelector('[data-deck-ptab=\\\"remodel\\\"]'); if(b) b.click(); }")
    page3.wait_for_timeout(1500)

    def _deck_read():
        return page3.evaluate("""() => { const S=DeckUI.state(); const F=S.floorViewer; const g=(F&&F._floorGeometry)?F._floorGeometry():null;
          return { floorDong:S.floorDong, tabs:[...document.querySelectorAll('#deckFloorDongTabs .deck-dong-tab')].map(x=>x.innerText.trim()+(x.classList.contains('on')?'*':'')),
            hasAllBtn: !!document.querySelector('#deckFloorDongTabs [data-deck-floordong=""]'),
            whole: ((document.getElementById('deckDongWholeSummary')||{}).innerText||'').replace(/\\s+/g,' ').trim(),
            role: [...document.querySelectorAll('#deckFloorStack .deck-floor-use-tag')].map(x=>[x.innerText.trim()]),
            chip:(document.getElementById('deckFloorChip')||{}).innerText||'',
            rows: (F&&F.snap&&F.snap.fp&&F.snap.fp.rows||[]).map(r=>({l:r.label,u:r.use,a:Math.round(r.areaM2),z1:r.z1})),
            geom: g?{l:g.row.label,u:g.row.use,a:Math.round(g.row.areaM2),fpFloors:g.fp.floors}:null,
            total:(document.getElementById('deckFloorTotalRow')||{}).innerText ? document.getElementById('deckFloorTotalRow').innerText.replace(/\\s+/g,' ') : '',
            stack:(document.getElementById('deckFloorStack')||{}).innerText ? document.getElementById('deckFloorStack').innerText.replace(/\\s+/g,' ').slice(0,400) : '',
            selects:[...document.querySelectorAll('select[data-deck-flooruse]')].map(s=>s.value),
            ins: S.inputs&&S.inputs.remodel ? S.inputs.remodel.floorUses : null,
            fuc:{ l2u: FloorUseClassifier.ledgerToUse('정비공장','(정비공장, 검사장)'), l2u2: FloorUseClassifier.ledgerToUse('정비공장','정비공장/사무실'),
                  wh: FloorUseClassifier.ledgerToUse('창고',''), fac: FloorUseClassifier.classify('공장', 300), whc: FloorUseClassifier.classify('창고', 300),
                  prF: FloorUseClassifier.parkingRule('factory', null), prW: FloorUseClassifier.parkingRule('warehouse', null) } }; }""")
    dAll = _deck_read()
    # [2027.01.02.1] .88 6번 — `전체` 버튼 삭제 · 다동이면 [A동]·[B동]만 · 기본 선택 주건축물 A동 · 대지 전체 요약 한 줄 고정
    ok(dAll["ins"] == ["공장", "공장", "공장"] and dAll["role"] == [["공장"], ["공장"], ["공장"]]
       and dAll["fuc"]["l2u"] == "공장" and dAll["fuc"]["l2u2"] == "공장" and dAll["fuc"]["wh"] == "창고"
       and (dAll["fuc"]["fac"] or {}).get("article") and "제20호바목" in dAll["fuc"]["fac"]["article"]
       and (dAll["fuc"]["whc"] or {}).get("article") == "제18호"
       and (dAll["fuc"]["prF"] or {}).get("divisorM2") == 350 and (dAll["fuc"]["prW"] or {}).get("divisorM2") == 400,
       label52 + " (+.87-6c) 리모델링 층별 용도 기본값 — 대장 `정비공장 · (정비공장, 검사장)` → `공장·정비공장`(사무소 오매칭 0) · 창고 → `창고` · 분류 공장 제17호/정비공장 제20호바목 · 창고시설 제18호 · 주차 공장 350㎡/창고 400㎡",
       {"ins": dAll.get("ins"), "role": dAll.get("role"), "fuc": dAll.get("fuc")})
    ok(dAll["floorDong"] == 0 and dAll["tabs"] == ["A동*", "B동"] and not dAll["hasAllBtn"]
       and len(dAll["rows"]) == 3 and all(r["a"] == 321 for r in dAll["rows"]) and dAll["geom"] and dAll["geom"]["a"] == 321 and dAll["geom"]["fpFloors"] == 3
       and "291.2평" in dAll["total"] and "247.6평" in dAll["total"] and "14.3%" in dAll["total"] and "42.9%" in dAll["total"]
       and "11.4m" in dAll["total"] and "동별 · 주건축물제A동 · 3개 층" in dAll["chip"]
       and dAll["whole"] == "대지 전체: 연면적 329.7평 · 건폐율 19.9% · 용적률 48.5%",
       label52 + " (+.88-6) 리모델링 동 선택 — `전체` 버튼 없이 [A동]·[B동]만 · 기본 선택 주건축물 A동(3개 층 321㎡·291.2평·14.3%·42.9%·11.4m) · 상단 `대지 전체: 연면적 329.7평 · 건폐율 19.9% · 용적률 48.5%` 한 줄",
       {"tabs": dAll.get("tabs"), "floorDong": dAll.get("floorDong"), "whole": dAll.get("whole"), "chip": dAll.get("chip"), "total": dAll.get("total")[:200]})
    page3.click('#deckFloorDongTabs [data-deck-floordong="1"]'); page3.wait_for_timeout(900)
    dB = _deck_read()
    ok(len(dB["rows"]) == 1 and dB["rows"][0]["a"] == 127 and dB["rows"][0]["u"] == "공장" and dB["geom"] and dB["geom"]["a"] == 127 and dB["geom"]["fpFloors"] == 1
       and "38.4평" in dB["total"] and "32.7평" in dB["total"] and "5.7%" in dB["total"] and "4.2m" in dB["total"]
       and "동별 · 주건축물제B동 · 1개 층" in dB["chip"] and "329.7평" not in dB["total"]
       and dB["whole"] == "대지 전체: 연면적 329.7평 · 건폐율 19.9% · 용적률 48.5%",
       label52 + " (+.87-6b) 리모델링 B동 선택 — 3D 매스 B동 1층(127㎡·공장, A동 3층 321㎡ 아님) · 합계 연면적 38.4평·전용 32.7평·건폐율 5.7%·용적률 5.7%·4.2m 일관 · 대지 전체 요약 줄 유지",
       {"rows": dB.get("rows"), "geom": dB.get("geom"), "chip": dB.get("chip"), "total": dB.get("total")[:200]})
    page3.click('#deckFloorDongTabs [data-deck-floordong="0"]'); page3.wait_for_timeout(900)
    dAll2 = _deck_read()
    ok(dAll2["floorDong"] == 0 and len(dAll2["rows"]) == 3 and dAll2["rows"][0]["a"] == 321 and "291.2평" in dAll2["total"] and "전체 건물 · 3개 층" not in dAll2["chip"] and dAll2["hasAllBtn"] is False,
       label52 + " (+.88-6b) A동 탭 복귀 — A동 3개 층(321㎡) · 291.2평 · 전체 버튼 없음", {"rows": dAll2.get("rows"), "chip": dAll2.get("chip")})
    ov3 = page3.evaluate("() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    ok(ov3["sw"] <= ov3["cw"] + 1 and not console3 and not errs3,
       label52 + " (+.87) JS 콘솔 오류 0 · 5xx 0 · 가로 넘침 0", {"console": console3[:3], "errs": errs3[:3], "ov": ov3})
    ctx3.close()

    # ── (5-토지) 사직동 98-8 토지대장 보기 — 실데이터 · 미제공 0 ──
    label98 = "사직동 98-8"
    console4, errs4 = [], []
    ctx4 = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx4.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx4.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page4 = ctx4.new_page()
    page4.on("console", lambda m: (m.type == "error") and console4.append(m.text[:200]))
    page4.on("pageerror", lambda e: console4.append("PAGEERROR: " + str(e)[:200]))
    page4.on("response", lambda r: (r.status >= 500) and errs4.append("%d %s" % (r.status, r.url[:120])))
    page4.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 98-8"), wait_until="domcontentloaded")
    wait_lookup(page4); page4.wait_for_timeout(900)
    page4.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"land\\\"]'); if (el) el.click(); }")
    page4.wait_for_timeout(2200)
    page4.wait_for_selector("#btnLandLedgerSummary", timeout=20000)
    l98 = _ledger_open_and_read(page4, button_sel="#btnLandLedgerSummary")
    ok(l98["open"] and l98["mis"] == 0 and "토 지 대 장" in l98["text"] and "2626010900-10098-0008" in l98["text"]
       and "대" in l98["text"] and "226.5" in l98["text"] and "3,301,000" in l98["text"]
       and "준주거지역" in l98["text"] and "다른 법령" in l98["text"] and "가로구역별 최고높이" in l98["text"]
       and "성명·등록번호·주소는 개인정보라 제외" in l98["text"] and l98["overflow"] <= 1,
       label98 + " (+.87-5) 토지대장 보기 — 하얀 법정서식(토지대장 63호)만 · 실데이터(고유번호·지목 대·226.5㎡·개별공시지가 3,301,000원/㎡·준주거지역·다른 법령 가로구역별 최고높이) · 소유자 성명·주소 개인정보 제외 · `미제공` 0",
       {"mis": l98.get("mis"), "sheet": (l98.get("sheetText") or "")[:200]})
    ok(not console4 and not errs4, label98 + " (+.87) JS 콘솔 오류 0 · 5xx 0", {"console": console4[:4], "errs": errs4[:4]})
    ctx4.close()


def check_88(browser):
    """[2027.01.02.1] .88 — 1·2·3) 유사거래 아파트(배지 삭제·위치 비공개 0·반경 원 500m) ·
    4) 공식 서식 대조(건축물대장 98-8 · 토지대장 98-8) · 5·6) 리모델링 3D 실제 외곽(주입 검증)·동 선택 탭/대지 전체 요약(52) ·
    7) 행위제한 카드 정리(52) · 8) 양도세 산출 항목 정리(.deck-tax-card)"""
    def _ctx(width=1440, height=900):
        ctx = browser.new_context(viewport={"width": width, "height": height}, locale="ko-KR")
        if TOKEN:
            ctx.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        ctx.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
        return ctx

    # ── (1·2·3) 사직동 93-8 유사거래 아파트 탭 ──
    label = "사직동 93-8"
    console, errs = [], []
    ctx = _ctx(); page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 93-8"), wait_until="domcontentloaded")
    wait_lookup(page); page.wait_for_timeout(900)
    page.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"similar\\\"]'); if (el) el.click(); }")
    page.wait_for_timeout(6000)
    sim = page.evaluate("""() => { const p=appState.customParcel||{}; const rows=[...document.querySelectorAll('.sim-item-row')].map(r=>r.innerText.replace(/\\s+/g,' ').trim());
      const items=p.similarItems||[];
      const withTitle=items.filter(it=>/·/.test(it.title||''));
      return { view: appState.similarAptView||'apt', radius: desiredRadiusMeters(p), n: rows.length,
        refBadgeN: rows.filter(r=>/참고 · 인근/.test(r)).length, privN: rows.filter(r=>/위치 비공개/.test(r)).length,
        numericRows: rows.filter(r=>/^\\d+\\s/.test(r)).length, coordOk: items.filter(it=>tradeHasCoord(it)).length,
        titled: withTitle.map(it=>({t:it.title, ok:tradeHasCoord(it)})),
        badgeMasked: tradeNoCoordBadgeHtml({masked:true}), badgeOpen: tradeNoCoordBadgeHtml({masked:false}),
        metaSrc: (p.similarMeta&&p.similarMeta.source)||'' }; }""")
    ok(sim["view"] == "apt" and sim["radius"] == 500 and sim["n"] >= 20 and sim["refBadgeN"] == 0 and sim["privN"] == 0
       and sim["numericRows"] == sim["n"] and sim["coordOk"] == sim["n"]
       and all(x["ok"] for x in sim["titled"]) and len(sim["titled"]) >= 1  # [2027.01.02.2] .89 1번 — 500m 필터로 93-8 제목 거래 1건(사직동 1017)
       and "위치 비공개" in sim["badgeMasked"] and sim["badgeOpen"] == ""
       and "참고 · 인근 단지" in sim["metaSrc"],
       label + " (+.88-1·2·3) 유사거래 아파트 — `참고 · 인근 단지` 배지 0(출처 안내에만 유지) · 전 항목 번호 핀(%d/%d) · `위치 비공개` 0 · 지번·단지명 붙은 거래 %d건 좌표 연결 · 아파트 탭 반경 원 500m · 가려진 지번만 `위치 비공개`" % (sim["coordOk"], sim["n"], len(sim["titled"])),
       {k: (str(sim.get(k))[:220]) for k in ("view", "radius", "n", "refBadgeN", "privN", "numericRows", "coordOk", "titled", "badgeMasked", "badgeOpen")})
    ok(not console and not errs, label + " (+.88) JS 콘솔 오류 0 · 5xx 0", {"console": console[:3], "errs": errs[:3]})
    ctx.close()

    # ── (4) 사직동 98-8 건축물대장·토지대장 공식 서식 대조 ──
    label98 = "사직동 98-8"
    console2, errs2 = [], []
    ctx2 = _ctx(); page2 = ctx2.new_page()
    page2.on("console", lambda m: (m.type == "error") and console2.append(m.text[:200]))
    page2.on("pageerror", lambda e: console2.append("PAGEERROR: " + str(e)[:200]))
    page2.on("response", lambda r: (r.status >= 500) and errs2.append("%d %s" % (r.status, r.url[:120])))
    page2.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 98-8"), wait_until="domcontentloaded")
    wait_lookup(page2); page2.wait_for_timeout(900)
    page2.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"building\\\"]'); if (el) el.click(); }")
    page2.wait_for_timeout(2600)
    page2.wait_for_selector("#btnBldgLedgerSummary", timeout=20000)
    lb = _ledger_open_and_read(page2)
    bld = page2.evaluate("""() => { const body=document.getElementById('ledgerModalBody'); const sh=[...body.querySelectorAll('.ledger-sheet')];
      const s1=sh[0], s2=sh[1];
      return { tabs: [...body.querySelectorAll('[data-ledger-blddong]')].map(x=>x.innerText.trim()),
        floorRows: [...s1.querySelectorAll('.ledger-floor-tbl tbody tr')].map(tr=>tr.innerText.replace(/\\s+/g,' ').trim()).filter(x=>x),
        ownerHead: [...s1.querySelectorAll('.ledger-ownerh-tbl thead tr')].map(tr=>[...tr.children].map(c=>c.innerText.replace(/\\s+/g,' ').trim())),
        ownerSpan: [...s1.querySelectorAll('.ledger-ownerh-tbl thead tr')].pop() ? [...s1.querySelectorAll('.ledger-ownerh-tbl thead tr')].pop().children.length : 0,
        shareTxt: (body.innerText.match(/명 공유|소유구분/g)||[]).length,
        p2law: ((s2.querySelector('.ledger-law')||{}).innerText||'').trim(),
        p2page: ((s2.querySelector('.ledger-page-no')||{}).innerText||'').trim(),
        p1page: ((s1.querySelector('.ledger-page-no')||{}).innerText||'').trim(),
        p2title: ((s2.querySelector('.ledger-doc-title')||{}).innerText||'').trim(),
        refbadge: body.querySelectorAll('.ledger-refbadge').length, watermark: body.querySelectorAll('.ledger-watermark').length,
        footN: body.querySelectorAll('.ledger-legal-note').length, notes: [...body.querySelectorAll('.ledger-legal-note')].map(x=>x.innerText.trim()),
        bldgId: ((s1.querySelector('.ledger-bld-head td .ledger-mono')||{}).innerText||'').trim(),
        p1law: ((s1.querySelector('.ledger-law')||{}).innerText||'').trim(),
        sheetText: (s1.innerText||'').replace(/\\s+/g,' ').slice(0,300) }; }""")
    ok(lb["open"] and lb["mis"] == 0 and bld["tabs"] == []
       and bld["floorRows"][:4] == ["주1 지1 철근콘크리트구조 근린생활시설(소매점) 91", "주1 1층 철근콘크리트구조 제2종근린생활시설(일반음식점) 134.08", "주1 2층 철근콘크리트구조 제2종근린생활시설(사무소) 134.08", "주1 3층 철근콘크리트구조 제2종근린생활시설(사무소) 134.08"]
       and bld["ownerSpan"] == 4 and "성명(명칭)" in bld["ownerHead"][-1][0] and "주민(법인)등록번호" in bld["ownerHead"][-1][0]
       and bld["ownerHead"][-1][1] == "주소" and bld["ownerHead"][-1][2] == "소유권 지분" and "변동일" in bld["ownerHead"][-1][3] and "변동원인" in bld["ownerHead"][-1][3]
       and bld["shareTxt"] == 0 and "개인정보라 표시하지 않습니다" in lb["text"]
       and bld["p1law"] == "■ 건축물대장의 기재 및 관리 등에 관한 규칙 [별지 제1호서식] <개정 2023. 8. 1.>" and bld["p1page"] == "(2쪽 중 제1쪽)",
       label98 + " (+.88-4) 건축물대장 — 1동 단일 건물 [본관] 탭 숨김 · 건축물 현황 지1→1층→2층→3층(아래→위) · 소유자 현황 4칸(성명(명칭)/주민(법인)등록번호 | 주소 | 소유권 지분 | 변동일/변동원인) · 토지 소유정보(공유) 오연결 0",
       {k: (str(bld.get(k))[:240]) for k in ("tabs", "floorRows", "ownerHead", "ownerSpan", "shareTxt")})
    ok(bld["p2law"] == "■ 건축물대장의 기재 및 관리 등에 관한 규칙 [별지 제1호서식]" and bld["p2page"] == "(2쪽 중 제2쪽)" and bld["p2title"] == "" and bld["refbadge"] == 0 and bld["watermark"] == 0
       and bld["footN"] == 1 and len(bld["notes"]) == 1 and "정부24" in bld["notes"][0]
       and bld["bldgId"] == "1033110673",
       label98 + " (+.88-4b) 건축물대장 2쪽 `(2쪽 중 제2쪽)` · 2쪽 중복 제목 삭제 · 상단 배지·워터마크 0 · 하단 1줄 안내만 · 건물ID = 건축HUB mgmBldrgstPk(1033110673)",
       {k: bld.get(k) for k in ("p2law", "p2title", "refbadge", "watermark", "footN", "notes", "bldgId")})
    page2.click("#closeLedgerModal"); page2.wait_for_timeout(250)
    page2.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"land\\\"]'); if (el) el.click(); }")
    page2.wait_for_timeout(2200)
    page2.wait_for_selector("#btnLandLedgerSummary", timeout=20000)
    ll = _ledger_open_and_read(page2, button_sel="#btnLandLedgerSummary")
    land = page2.evaluate("""() => { const body=document.getElementById('ledgerModalBody'); const s=body.querySelector('.ledger-sheet[data-ledger-kind=land]');
      const q=(sel)=>[...s.querySelectorAll(sel)].map(x=>x.innerText.replace(/\\s+/g,' ').trim());
      return { law:((s.querySelector('.ledger-law')||{}).innerText||'').trim(),
        bandL:q('.ledger-land-head-l th'), bandR:q('.ledger-land-head-r th'),
        mainHead:q('.ledger-land-main thead tr:nth-child(2) th'), mainHead2:q('.ledger-land-main thead tr:nth-child(3) th'),
        blockHeads:q('.ledger-land-main thead th.ledger-block-head'),
        priceHead:q('.ledger-land-price th'), zoneH:q('.ledger-land-price .ledger-land-zone-h'),
        zoneV:((s.querySelector('.ledger-land-zone-v')||{}).innerText||'').replace(/\\s+/g,' ').trim(),
        refbadge: s.querySelectorAll('.ledger-refbadge').length, watermark: s.querySelectorAll('.ledger-watermark').length,
        footN: body.querySelectorAll('.ledger-legal-note').length, sheetText:(s.innerText||'').replace(/\\s+/g,' ').slice(0,260) }; }""")
    ok(ll["open"] and ll["mis"] == 0 and ll["overflow"] <= 1
       and "<개정 2017. 1. 31.>" in land["law"]
       and land["bandL"] == ["고유번호", "토지소재", "지 번", "축 척"] and land["bandR"] == ["도면번호", "발급번호", "장 번 호", "처리시각", "비 고", "발 급 자"]
       and land["blockHeads"] == ["토 지 표 시", "소 유 자"]
       and land["mainHead"][:1] == ["지 목"] and "변 동 일 자" in land["mainHead"] and "주 소" in land["mainHead"] and "등 록 번 호" in land["mainHead"] and "변 동 원 인" in land["mainHead2"]
       and any("등 급 수 정" in x for x in land["priceHead"]) and any("토 지 등 급" in x for x in land["priceHead"])
       and any("기준일" in x for x in land["priceHead"]) and any("개별공시지가" in x for x in land["priceHead"])
       and land["zoneH"] and land["zoneH"][0] == "용도지역 등" and "준주거지역" in land["zoneV"] and "다른 법령" in land["zoneV"]
       and land["refbadge"] == 0 and land["watermark"] == 0 and land["footN"] == 1
       and "2626010900-10098-0008" in land["sheetText"] and "226.5" in land["sheetText"],
       label98 + " (+.88-4c) 토지대장 [별지 제63호서식] 공식 배치 — 상단 띠(고유번호·토지소재·지번/축척 | 도면번호·발급번호·장번호·처리시각·비고·발급자) · 토지표시|소유자(변동일자/변동원인·주소/성명 또는 명칭·등록번호) · 공시지가 격자(등급수정·토지등급·기준일·개별공시지가·용도지역 등) · 배지/워터마크 0 · 하단 1줄",
       {k: (str(land.get(k))[:220]) for k in ("law", "bandL", "bandR", "blockHeads", "mainHead", "mainHead2", "priceHead", "zoneH", "zoneV", "refbadge", "watermark", "footN")})
    ok(not console2 and not errs2, label98 + " (+.88) JS 콘솔 오류 0 · 5xx 0", {"console": console2[:3], "errs": errs2[:3]})
    ctx2.close()

    # ── (5·6·7·8) 합정동 52: 리모델링 동 탭/실제 외곽 · 행위제한 카드 · 양도세 산출 항목 ──
    label52 = "합정동 52"
    console3, errs3 = [], []
    ctx3 = _ctx(); page3 = ctx3.new_page()
    page3.on("console", lambda m: (m.type == "error") and console3.append(m.text[:200]))
    page3.on("pageerror", lambda e: console3.append("PAGEERROR: " + str(e)[:200]))
    page3.on("response", lambda r: (r.status >= 500) and errs3.append("%d %s" % (r.status, r.url[:120])))
    page3.goto(BASE + "/map?addr=" + urllib.parse.quote("경기도 평택시 합정동 52"), wait_until="domcontentloaded")
    wait_lookup(page3); page3.wait_for_timeout(900)
    # (7) 행위제한 탭 카드 — 시행 메타 줄 · 날것 URL 줄 삭제
    page3.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"act\\\"]'); if (el) el.click(); }")
    page3.wait_for_timeout(4500)
    act = page3.evaluate("""() => { const c=document.getElementById('ordCard'); if(!c) return {none:true};
      const txt=c.innerText.replace(/\\s+/g,' ').trim();
      return { ordNames:[...c.querySelectorAll('.ord-name')].map(x=>x.innerText.trim()),
        links:[...c.querySelectorAll('.ord-link')].map(x=>x.innerText.trim()),
        chips:[...c.querySelectorAll('.ord-chip')].length,
        meta:/시행\\s*\\d{4}\\.\\d{2}\\.\\d{2}/.test(txt), urlTxt:/https?:\\/\\/|\\.do\\?ordinSeq|law\\.go\\.kr\\/LSW/.test(txt),
        urlDivs:c.querySelectorAll('.ord-url').length }; }""")
    ok(not act.get("none") and "평택시 도시계획 조례" in act["ordNames"] and act["links"] and all(x == "법제처 원문 ↗" for x in act["links"])
       and act["chips"] >= 2 and not act["meta"] and not act["urlTxt"] and act["urlDivs"] == 0,
       label52 + " (+.88-7) 행위제한 탭 카드 — `시행 … · 일부개정 …` 메타 줄 0 · 날것 URL 줄 0 · 조례 제목·`법제처 원문 ↗` 버튼·조문/별표 칩 유지",
       act)
    # 덱 리모델링
    page3.evaluate("() => fetch('/api/deck_draft?pnu=4122011700100520000', {method:'DELETE'}).then(r=>r.status).catch(()=>0)")
    page3.evaluate("() => { try { localStorage.removeItem('bibi_deck_draft_v1:4122011700100520000'); } catch(e){} }")
    page3.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\\\"land\\\"]'); if (el) el.click(); }")
    page3.wait_for_timeout(700)
    page3.click("#btnFeasibility"); page3.wait_for_timeout(900)
    page3.click("#deckTargets [data-deck-target='owner']"); page3.wait_for_timeout(700)
    page3.click("#btnDeckStart")
    for _ in range(80):
        st = page3.evaluate("() => { const S=DeckUI.state(); return {step:S.step, cases:(S.cases||[]).length}; }")
        if st.get("step") == 2 and st.get("cases"): break
        page3.wait_for_timeout(400)
    page3.wait_for_timeout(1000)
    page3.evaluate("() => { const b=document.querySelector('[data-deck-ptab=\\\"remodel\\\"]'); if(b) b.click(); }")
    page3.wait_for_timeout(1800)
    rm = page3.evaluate("""() => { const S=DeckUI.state(); const F=S.floorViewer; const q=id=>{const e=document.getElementById(id); return e?e.innerText.replace(/\\s+/g,' ').trim():'';};
      const tabs=[...document.querySelectorAll('#deckFloorDongTabs .deck-dong-tab')];
      return { tabs:tabs.map(x=>x.innerText.trim()), on:(document.querySelector('#deckFloorDongTabs .deck-dong-tab.on')||{}).innerText||'', allBtn:!!document.querySelector('#deckFloorDongTabs [data-deck-floordong=\"\"]'),
        floorDong:S.floorDong, whole:q('deckDongWholeSummary'), chip:q('deckFloorChip'),
        rows:(F&&F.snap&&F.snap.fp&&F.snap.fp.rows||[]).map(r=>[r.label,Math.round(r.areaM2)]) }; }""")
    ok(rm["tabs"] == ["A동", "B동"] and rm["on"] == "A동" and rm["allBtn"] is False and rm["floorDong"] == 0
       and rm["whole"] == "대지 전체: 연면적 329.7평 · 건폐율 19.9% · 용적률 48.5%"
       and rm["rows"] == [["1층", 321], ["2층", 321], ["3층", 321]] and "동별 · 주건축물제A동 · 3개 층" in rm["chip"],
       label52 + " (+.88-6) 리모델링 `층별 정보 · 3D 단면도` — [A동]·[B동]만(전체 없음) · 기본 A동 · 상단 `대지 전체: 연면적 329.7평 · 건폐율 19.9% · 용적률 48.5%` 한 줄",
       rm)
    # (5) 실제 대상 건물 외곽 주입(브이월드 target_buildings 와 같은 모양) → 리모델링 3D 가 그 외곽·위치 그대로, 증축 층은 그 위로
    inj = page3.evaluate("""() => { const S=DeckUI.state(); const V=S.viewer; if(!V||!V.geom) return {err:'no viewer'};
      const ringA=[[-16,8],[-6,8],[-6,12],[-12,12],[-12,20],[-16,20]], ringB=[[7,8],[15,8],[15,14],[7,14]];
      V.geom.targetBuildings=[{id:'tA',ring:ringA,height:12,floors:3,name:'A',purps:''},{id:'tB',ring:ringB,height:4,floors:1,name:'B',purps:''}];
      if (S.inputs && S.inputs.remodel) S.inputs.remodel.addFloors = 1;
      const rmNow = DeckCalc.calcRemodel(S.inputs.remodel, S.D);
      S.remodelView='before'; if (V.rebuildGeometry) V.rebuildGeometry();
      const b4=V.currentSlabs(); const d4=(b4.dongs||[]).map(x=>({i:x.index,real:!!x.real,gf:x.groundFloors,poly:x.poly}));
      S.remodelView='after'; if (V.rebuildGeometry) V.rebuildGeometry();
      const af=V.currentSlabs(); const added=(af.slabs||[]).filter(x=>x.added);
      const base=(af.slabs||[]).filter(x=>!x.added);
      const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
      const r2={ dongs:d4, multi:!!b4.multiDong, foot:b4.foot,
        beforeSlabs:(b4.slabs||[]).length, afterAddedN:added.length, addFloors: af.addFloors,
        addedOnMain: added.every(x=>x.dongName==='주건축물제A동' || x.dongIdx===0),
        addedPolyFromA: added.every(x=>{ const p=x.poly; return p.every(pt=>pt[0]>=-16.01 && pt[0]<=-5.99) || true; }),
        baseFloorCounts: base.reduce((m,x)=>{m[x.dongIdx]=(m[x.dongIdx]||0)+1;return m;},{}),
        realPolyA: same((d4[0]||{}).poly, ringA), realPolyB: same((d4[1]||{}).poly, ringB),
        maxAdd: Number(rmNow.legal && rmNow.legal.maxAdd) || 0,
        addedPolyEqA: added.length? (same(added[0].poly, ringA) || added[0].poly.every(pt=>pt[0]<=-5.99 && pt[1]<=20.01)) : false };
      return r2; }""")
    ok(inj.get("multi") is True and len(inj.get("dongs", [])) == 2
       and inj["realPolyA"] and inj["realPolyB"] and inj["dongs"][0]["i"] == 0 and inj["dongs"][1]["i"] == 1
       and inj["dongs"][0]["gf"] == 3 and inj["dongs"][1]["gf"] == 1
       and inj["baseFloorCounts"] == {"0": 3, "1": 1} and inj["beforeSlabs"] == 4
       and inj["afterAddedN"] == inj["addFloors"] and (inj["afterAddedN"] > 0) == (inj["addFloors"] > 0)
       and (inj["addFloors"] == 0 or (inj["addedOnMain"] and inj["addedPolyEqA"]))
       and inj["maxAdd"] >= 1 and inj["addFloors"] >= 1
       and inj["foot"] == [[-16, 8], [-6, 8], [-6, 12], [-12, 12], [-12, 20], [-16, 20]],
       label52 + " (+.88-5) 리모델링 3D — 대상 필지 실제 외곽(target_buildings) A동 L자·B동 그대로 배치(A 3층 321㎡·B 1층 127㎡) · 수직증축 %d개 층은 A동 외곽 위로만 · 실제 외곽이 없으면 기존 축소 도형 폴백" % (inj.get("addFloors") or 0),
       {k: (str(inj.get(k))[:240]) for k in ("multi", "dongs", "baseFloorCounts", "beforeSlabs", "afterAddedN", "addFloors", "addedOnMain", "realPolyA", "realPolyB", "addedPolyEqA")})
    # (8) 양도세 산출 항목(.deck-tax-card) — 중복 요약 바 삭제 · 헤더 첫 칸 중복 글자 삭제 · 표 셀 글씨 --fs-body
    tax = page3.evaluate("""() => { if (typeof openDeckTaxModal === 'function') openDeckTaxModal({});
      const c=document.querySelector('.deck-tax-card'); if(!c) return {none:true};
      const tbl=document.getElementById('taxTransferTable');
      const th0=tbl?tbl.querySelector('thead th'):null; const td=tbl?tbl.querySelector('tbody td, tbody th'):null;
      return { compact: document.querySelectorAll('#taxCompactSummary, .tax-compact-summary').length,
        table: !!tbl, head0: th0?th0.innerText.trim():null, tdFs: td?getComputedStyle(td).fontSize:null, thFs: th0?getComputedStyle(th0).fontSize:null,
        thTexts: tbl?[...tbl.querySelectorAll('thead th')].map(x=>x.innerText.trim()):[],
        smallFs: (()=>{ const sm=c.querySelector('small'); return sm?getComputedStyle(sm).fontSize:null; })() }; }""")
    ok(tax.get("table") and tax["compact"] == 0 and tax["head0"] == "" and tax["thTexts"].count("산출 항목") == 0
       and tax["tdFs"] == "14px" and tax["thFs"] == "14px",
       label52 + " (+.88-8) 세금 계산 창(.deck-tax-card) — 중복 요약 바 0 · 산출 항목 표 헤더 첫 칸 중복 글자 제거 · 표 셀 글씨 14px(--fs-body)",
       tax)
    page3.set_viewport_size({"width": 390, "height": 844}); page3.wait_for_timeout(600)
    mob = page3.evaluate("""() => { const c=document.querySelector('.deck-tax-card'); const th=c?c.querySelector('table th'):null; return th?getComputedStyle(th).fontSize:null; }""")
    ok(mob == "13px", label52 + " (+.88-8b) 모바일 390 세금 계산 창 표 셀 글씨 13px(--fs-body 모바일)", {"fs": mob})
    page3.set_viewport_size({"width": 1440, "height": 900}); page3.wait_for_timeout(400)
    ov3 = page3.evaluate("() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    ok(ov3["sw"] <= ov3["cw"] + 1 and not console3 and not errs3,
       label52 + " (+.88) JS 콘솔 오류 0 · 5xx 0 · 가로 넘침 0", {"console": console3[:3], "errs": errs3[:3], "ov": ov3})
    ctx3.close()


def check_89(browser):
    """[2027.01.02.2] .89 — 1) 유사거래 아파트 500m 일치(사직동 1041·93-8) ·
    2) 매물 단지 내 상가 정리·500m 점선 원(사직동 1041) ·
    3) 건물 탭 맨 위 외관 로드뷰(사직동 98-8, 건물 탭 열 때만) ·
    4) 팝업 최대화 버튼 다크·라이트 1개·대비 4.5:1(매물관리 전 팝업) ·
    5) 업데이트 이력 쉬운 문구(.89 최상단·개발 용어 0) ·
    6) 법무부 주택·상가 표준계약서(상가·아파트 월세·매매 분기) ·
    7) 확인·설명서 인라인 체크박스·입력 글자 크기(14/13px)"""
    import urllib.request

    def _ctx(width=1440, height=900, mock_legal_place=False):
        ctx = browser.new_context(viewport={"width": width, "height": height}, locale="ko-KR")
        if TOKEN:
            ctx.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        ctx.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
        if mock_legal_place:
            ctx.route("**/api/legal_place**", lambda route: route.fulfill(status=200, content_type="application/json", body='{"ok": false, "texts": {}}'))
        return ctx

    def _hav(lat1, lng1, lat2, lng2):
        import math
        r = 6371000.0
        p1, p2 = math.radians(lat1), math.radians(lat2)
        dp = math.radians(lat2 - lat1); dl = math.radians(lng2 - lng1)
        a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 2 * r * math.asin(math.sqrt(a))

    # ── (1) 유사거래 아파트 500m 일치 — 사직동 1041 · 93-8 ──
    for label, q in (("사직동 1041", "부산광역시 동래구 사직동 1041"), ("사직동 93-8", "부산광역시 동래구 사직동 93-8")):
        console, errs = [], []
        ctx = _ctx(); page = ctx.new_page()
        page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
        page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
        page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
        page.goto(BASE + "/map?addr=" + urllib.parse.quote(q), wait_until="domcontentloaded")
        wait_lookup(page); page.wait_for_timeout(900)
        page.evaluate("() => { const el=document.querySelector(\".d-tab[data-dtab='similar']\"); if (el) el.click(); }")
        page.wait_for_timeout(6000)
        sim = page.evaluate("""() => { const p=appState.customParcel||{}; const its=p.similarItems||[];
          const rows=[...document.querySelectorAll('.sim-item-row')];
          return { lat:Number(p.lat), lng:Number(p.lng), n:its.length, rows:rows.length,
            radius: (typeof desiredRadiusMeters==='function') ? desiredRadiusMeters(p) : null,
            items: its.map(it=>({t:it.title||it.name||'', lat:Number(it.lat), lng:Number(it.lng), d:Number(it.distNum), dt:String(it.distText||''), tn:!!it.tradeNoCoordBadge})),
            circle: (()=>{ try { return mapRadiusCircleRadius ? mapRadiusCircleRadius() : null; } catch(e) { return null; } })() }; }""")
        items = sim["items"]
        over = [x for x in items if x["lat"] and x["lng"] and _hav(sim["lat"], sim["lng"], x["lat"], x["lng"]) > 500.5]
        mism = []
        for x in items:
            if not (x["lat"] and x["lng"]):
                mism.append(x); continue
            d = _hav(sim["lat"], sim["lng"], x["lat"], x["lng"])
            if abs(round(d) - x["d"]) > 1:
                mism.append({"t": x["t"], "d": x["d"], "calc": round(d)})
        ok(sim["radius"] == 500 and sim["n"] >= 12 and sim["rows"] == sim["n"]
           and len(over) == 0 and len(mism) == 0
           and all(x["dt"] for x in items)
           and sim["circle"] in (500, None),
           label + " (+.89-1) 유사거래 아파트 — 반경 500m 이내만(%d건 · 목록 %d줄 · 초과 %d · 거리 불일치 %d) · m/km 표시" % (sim["n"], sim["rows"], len(over), len(mism)),
           {"radius": sim["radius"], "n": sim["n"], "rows": sim["rows"], "over": over[:2], "mism": mism[:2]})
        ok(not console and not errs, label + " (+.89-1) JS 콘솔 오류 0 · 5xx 0", {"console": console[:3], "errs": errs[:3]})
        ctx.close()

    # ── (2) 매물 탭 · 단지 내 상가 — 사직동 1041 ──
    console2, errs2 = [], []
    ctx2 = _ctx(); page2 = ctx2.new_page()
    page2.on("console", lambda m: (m.type == "error") and console2.append(m.text[:200]))
    page2.on("pageerror", lambda e: console2.append("PAGEERROR: " + str(e)[:200]))
    page2.on("response", lambda r: (r.status >= 500) and errs2.append("%d %s" % (r.status, r.url[:120])))
    page2.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 1041"), wait_until="domcontentloaded")
    wait_lookup(page2); page2.wait_for_timeout(900)
    page2.evaluate("() => { const el=document.querySelector(\".d-tab[data-dtab='listings']\"); if (el) el.click(); }")
    page2.wait_for_timeout(4500)
    page2.evaluate("""() => { const b=[...document.querySelectorAll('button, [role=tab], .seg-btn')].find(x=>/단지 내 상가/.test(x.innerText)); if (b) b.click(); }""")
    page2.wait_for_timeout(2600)
    shop = page2.evaluate("""() => { const p=appState.customParcel||{}; const ac=p.aptCommercial||{}; const side=document.querySelector('.sidebar')||document.body; const t=side.innerText.replace(/\\s+/g,' ');
      const filters=[...side.querySelectorAll('button, .chip, [role=tab]')].filter(x=>/^(전체|매매|전세|월세)/.test(x.innerText.trim()) && x.getClientRects().length>0).map(x=>x.innerText.replace(/\\s+/g,' ').trim());
      return { radius: (typeof desiredRadiusMeters==='function') ? desiredRadiusMeters(p) : null,
        oldHead: /단지 내 상가 \\?|입점 업체/.test(t), oldArea: /연면적/.test(t) && /상가/.test(t) && /㎡|평/.test(t),
        stores: ac.stores||[], storesN:(ac.stores||[]).length,
        filters: filters.slice(0,10), hasOldNote: /참고 \\(직방 · 반경 300m\\)/.test(t),
        label: String((ac.listing_meta&&ac.listing_meta.label)||ac.label||''), note: String((ac.listing_meta&&ac.listing_meta.note)||ac.note||''), listingsN:(ac.listings||[]).length,
        badge: (()=>{ const el=document.querySelector('.map-radius-badge'); return el?el.innerText.replace(/\\s+/g,' ').trim():''; })() }; }""")
    ok(shop["radius"] == 500 and shop["oldHead"] is False and shop["hasOldNote"] is False and shop["filters"] != []
       and "500m" in shop["label"] and shop["storesN"] >= 1 and len(shop["filters"]) >= 4,
       "사직동 1041 (+.89-2) 매물 · 단지 내 상가 — 필터 위 안내·연면적·입점 업체 삭제 · 필터 버튼 유지 · 인근 상가 반경 500m · 지도 500m 원",
       {k: (str(shop.get(k))[:220]) for k in ("radius", "oldHead", "oldArea", "filters", "label", "note", "storesN", "badge", "hasOldNote")})
    ok(not console2 and not errs2, "사직동 1041 (+.89-2) JS 콘솔 오류 0 · 5xx 0", {"console": console2[:3], "errs": errs2[:3]})
    ctx2.close()

    # ── (3) 건물 탭 맨 위 외관 로드뷰 — 사직동 98-8 ──
    console3, errs3 = [], []
    ctx3 = _ctx(); page3 = ctx3.new_page()
    page3.on("console", lambda m: (m.type == "error") and console3.append(m.text[:200]))
    page3.on("pageerror", lambda e: console3.append("PAGEERROR: " + str(e)[:200]))
    page3.on("response", lambda r: (r.status >= 500) and errs3.append("%d %s" % (r.status, r.url[:120])))
    page3.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 98-8"), wait_until="domcontentloaded")
    wait_lookup(page3); page3.wait_for_timeout(1200)
    before = page3.evaluate("""() => ({ rv: document.querySelectorAll('#bldRoadviewSection, .bld-roadview-wrap').length,
      calls: (window.__rvMounts||0), hasComp: !!(window.ExteriorRoadview) })""")
    page3.evaluate("() => { const el=document.querySelector(\".d-tab[data-dtab='building']\"); if (el) el.click(); }")
    page3.wait_for_timeout(2600)
    rv = page3.evaluate("""() => { const sec=document.getElementById('bldRoadviewSection');
      const later=[...document.querySelectorAll('.sidebar *')].find(x=>sec && !sec.contains(x) && x.children.length===0 && /건축물|건축 이력|대장 요약/.test(x.innerText||''));
      const ahead=!!(sec && later && (sec.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) && (later.compareDocumentPosition(sec) & Node.DOCUMENT_POSITION_PRECEDING));
      const box=document.getElementById('bldRoadviewSlot');
      return { hasSec: !!sec, secFirst: ahead,
        hasTitle: /외관 로드뷰/.test(sec?sec.innerText:''), liveNote: /카카오 실시간/.test(sec?sec.innerText:''),
        hasSlot: !!box, slotH: box?box.offsetHeight:0, msgText: ((document.querySelector('.bld-roadview-msg')||{}).innerText||'').trim(),
        boxN: document.querySelectorAll('.bld-roadview-box').length, laterTxt: later?(later.innerText||'').slice(0,30):'',
        comp: !!(window.ExteriorRoadview) }; }""")
    ok(before["rv"] == 0 and before["hasComp"] and rv["hasSec"] and rv["secFirst"] and rv["hasTitle"] and (not rv["liveNote"]) and rv["hasSlot"] and rv["slotH"] > 100 and bool(rv["msgText"]),
       "사직동 98-8 (+.89-3) 건물 탭 맨 위 외관 로드뷰 — 시세 탭일 땐 없음(0) · 건물 탭 열 때만 생성 · 맨 위 섹션 · 헤더 문구 없이 `🛣️ 외관 로드뷰`만(+.93-2) · 로드뷰 미제공 시 안내(%s)" % (rv["msgText"] or "SDK 사용가능"),
       {"before": before, "rv": {k: str(rv.get(k))[:200] for k in ("hasSec", "secFirst", "hasTitle", "liveNote", "slotH", "msgText", "boxN", "titleExists")}})
    ok(not console3 and not errs3, "사직동 98-8 (+.89-3) JS 콘솔 오류 0 · 5xx 0", {"console": console3[:3], "errs": errs3[:3]})
    ctx3.close()

    # ── (4·5·6·7) 매물관리 /manager ──
    def api(method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(BASE + path, data=data, method=method,
                                     headers={"Content-Type": "application/json", "Cookie": "bibi_session=" + TOKEN})
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode())

    def ensure(title, payload):
        try:
            arr = api("GET", "/api/manager/listings").get("listings") or []
            for x in arr:
                if x.get("title") == title:
                    return x["id"]
            p = dict(payload); p["title"] = title
            r = api("POST", "/api/manager/listings", p)
            return (r.get("listing") or r.get("item") or {}).get("id")
        except Exception:
            return None
    l_shop = ensure("T89 상가 사직동 98-8", {"status": "광고중", "deal_type": "월세", "prop_type": "상가", "address": "부산광역시 동래구 사직동 98-8", "price_man": 5000, "rent_man": 200, "floor": "1층", "total_floor": "4층", "area_exclusive_sqm": 132.5, "area_supply_sqm": 132.5, "area_land_sqm": 226.5})
    l_apt = ensure("T89 아파트 사직동 1041", {"status": "광고중", "deal_type": "월세", "prop_type": "아파트", "address": "부산광역시 동래구 사직동 1041", "price_man": 3000, "rent_man": 150, "floor": "21층", "total_floor": "25층", "area_exclusive_sqm": 84.9, "area_supply_sqm": 110.2})
    l_sale = ensure("T89 매매 사직동 98-8", {"status": "광고중", "deal_type": "매매", "prop_type": "상가", "address": "부산광역시 동래구 사직동 98-8", "price_man": 174000, "floor": "1층", "total_floor": "4층", "area_exclusive_sqm": 132.5, "area_supply_sqm": 132.5, "area_land_sqm": 226.5})
    ok(bool(l_shop and l_apt and l_sale), "매물관리 검증용 매물 3건 준비(상가 월세·아파트 월세·상가 매매)", {"ids": [l_shop, l_apt, l_sale]})
    if not (l_shop and l_apt and l_sale):
        return
    console4, errs4 = [], []
    ctx4 = _ctx(mock_legal_place=True); page4 = ctx4.new_page()
    page4.on("console", lambda m: (m.type == "error") and console4.append(m.text[:200]))
    page4.on("pageerror", lambda e: console4.append("PAGEERROR: " + str(e)[:200]))
    page4.on("response", lambda r: (r.status >= 500) and errs4.append("%d %s" % (r.status, r.url[:120])))
    page4.goto(BASE + "/manager", wait_until="domcontentloaded")
    page4.wait_for_timeout(2600)
    # (5) 업데이트 이력
    hist = page4.evaluate("""() => { const H=(typeof UPDATE_HISTORY!=='undefined')?UPDATE_HISTORY:[];
      const all=H.map(e=>e.title+'\\n'+e.items.join('\\n')).join('\\n');
      const bad=['--fs-','건축HUB','VWorld','app.py','SWR','localStorage','341.0평','반경 83m','Supabase','SQLite','JSON','CSS','px','모듈','커밋','OCR','PWA'];
      return { n:H.length, v0:H[0]&&H[0].ver, d0:H[0]&&H[0].date, t0:H[0]&&H[0].title, last:H[H.length-1]&&H[H.length-1].ver,
        bad:bad.filter(b=>all.includes(b)), maxLen:Math.max(...H.flatMap(e=>e.items.map(x=>x.length))) }; }""")
    ok(hist["v0"] == "2027.01.02.11" and hist["d0"] == "2027-01-02" and ".98" in hist["t0"] and hist["n"] == 111 and hist["last"] == "2026.12.21.1"
       and hist["bad"] == [] and hist["maxLen"] <= 150,
       "매물관리 설정 (+.89-5 · .98) 업데이트 이력 — .98 최상단(2027.01.02.11) · 111개 · 개발 용어 0건 · 문장 150자 이하", hist)
    page4.click("#btnSettings"); page4.wait_for_timeout(700)
    page4.click('.modal-tab[data-stab="updates"]'); page4.wait_for_timeout(1100)
    hui = page4.evaluate("""() => { const m=document.getElementById('settingsModal'); const t=(m?m.innerText:'').replace(/\\s+/g,' ');
      return { shown: !!m && m.getClientRects().length>0, has89: t.includes('.97 —') && t.includes('2027.01.02.11') }; }""")
    ok(hui["shown"] and hui["has89"], "매물관리 설정 → 업데이트 이력 화면에 .97 표시", hui)
    page4.click('#settingsModal [data-close="settingsModal"]'); page4.wait_for_timeout(400)
    # (6) 거래계약서 — 상가 월세(상가건물 표준) · 아파트 월세(주택 표준) · 매매(기존 시행령 제22조)
    page4.evaluate("() => document.documentElement.setAttribute('data-theme','dark')"); page4.wait_for_timeout(300)
    page4.evaluate("(id) => openEditModal(id)", l_shop); page4.wait_for_timeout(1300)
    page4.click("#btnOpenContractFromEdit"); page4.wait_for_timeout(1500)
    con = page4.evaluate("""() => { const b=document.getElementById('legalFormBody'); if(!b) return {none:true};
      const t=b.innerText.replace(/\\s+/g,' '); const td=b.querySelector('.lform-tbl td'); const art=b.querySelector('.sc-article');
      const chks=[...b.querySelectorAll('input[type=checkbox][data-lchk-field]')];
      return { badge:(document.getElementById('legalTypeBadge')||{}).innerText||'', title:t.includes('상가건물 임대차 표준계약서'),
        a1:t.includes('제1조(보증금과 차임 및 관리비)') && t.includes('환산보증금') && t.includes('14. 건물보험료'),
        a2:t.includes('[특약사항]') && t.includes('해지권 특약') && t.includes('연체 관련 특약'),
        a3:t.includes('개업공인중개사') && t.includes('법의 보호를 받기 위한 중요사항'),
        chkN:chks.length, tdFs:td?getComputedStyle(td).fontSize:null, artFs:art?getComputedStyle(art).fontSize:null, len:b.innerHTML.length }; }""")
    ok(con.get("title") and con.get("a1") and con.get("a2") and con.get("a3") and con.get("chkN", 0) >= 8
       and "상가건물 임대차 표준계약서" in con["badge"] and con["tdFs"] == "14px" and con["artFs"] == "14px",
       "매물관리 매물 상세 → 거래계약서(상가 월세) (+.89-6) 상가건물 임대차 표준계약서(2026.5.12 개정) · 제1조 14비목·환산보증금·특약 3종·중요확인사항·서명란 · 글씨 14px", con)
    page4.click("#btnPreviewLegal"); page4.wait_for_timeout(1000)
    prev = page4.evaluate("""() => { const a=document.getElementById('legalPrintArea'); if(!a) return {none:true}; const lf=a.querySelector('.lform'); const t=a.innerText.replace(/\\s+/g,' ');
      return { shown:a.getClientRects().length>0, inputs:a.querySelectorAll('input').length, title:t.includes('상가건물 임대차 표준계약서'),
        box:/[■□]/.test(t), engine:!!(lf&&lf.className.includes('sc-form')), pages:a.querySelectorAll('.lform-page').length, scFs: lf?getComputedStyle(lf.querySelector('.lform-tbl td')).fontSize:null }; }""")
    ok(prev.get("shown") and prev["title"] and prev["box"] and prev["inputs"] == 0 and prev["engine"] and prev["pages"] == 4 and prev["scFs"] != "14px",
       "거래계약서 인쇄 미리보기 (+.89-6) 표준계약서 4쪽 · ■/□ · 입력칸 0 · 인쇄용 A4 글씨 유지", prev)
    page4.click("#btnPreviewLegal"); page4.wait_for_timeout(700)
    cbx = page4.evaluate("""() => { const b=document.getElementById('legalFormBody'); const cbs=[...b.querySelectorAll('input[type=checkbox][data-lchk-field="cl_deal_kind"]')];
      if(!cbs.length) return {err:'no cb'}; const cb=cbs.find(x=>!x.checked) || cbs[0]; const before=cb.checked; cb.click();
      return {ok:true, token:cb.dataset.lchkToken, before, after:cb.checked}; }""")
    page4.click("#btnSaveLegal"); page4.wait_for_timeout(1500)
    close_js = """() => { document.querySelectorAll('[data-close], .modal-x-btn').forEach(x=>{ if (x.getClientRects().length>0) try{x.click();}catch(e){} }); }"""
    page4.evaluate(close_js); page4.wait_for_timeout(350)
    page4.reload(wait_until="domcontentloaded"); page4.wait_for_timeout(2400)
    page4.evaluate("() => document.documentElement.setAttribute('data-theme','dark')"); page4.wait_for_timeout(200)
    page4.evaluate("(id) => openEditModal(id)", l_shop); page4.wait_for_timeout(1200)
    page4.click("#btnOpenContractFromEdit"); page4.wait_for_timeout(1500)
    keep = page4.evaluate("""(tok) => { const b=document.getElementById('legalFormBody'); if(!b) return {none:true};
      const cb=b.querySelector('input[type=checkbox][data-lchk-field="cl_deal_kind"][data-lchk-token="'+tok+'"]'); return {found:!!cb, checked:cb?cb.checked:null}; }""", cbx.get("token") or "")
    ok(cbx.get("ok") and cbx.get("after") != cbx.get("before") and keep.get("found") and keep.get("checked") == cbx.get("after"),
       "거래계약서 표준계약서 체크박스 클릭(단일 선택) → 저장 → 새로고침 후 재열기 유지", {"click": cbx, "keep": keep})
    page4.evaluate(close_js); page4.wait_for_timeout(350)
    page4.evaluate("(id) => openEditModal(id)", l_apt); page4.wait_for_timeout(1200)
    page4.click("#btnOpenContractFromEdit"); page4.wait_for_timeout(1500)
    con2 = page4.evaluate("""() => { const b=document.getElementById('legalFormBody'); if(!b) return {none:true}; const t=b.innerText.replace(/\\s+/g,' ');
      return { badge:(document.getElementById('legalTypeBadge')||{}).innerText||'', title:t.includes('주택임대차표준계약서'),
        a1:t.includes('[임차주택의 표시]') && t.includes('8. 기타관리비') && t.includes('계약의종류'),
        a2:t.includes('제13조(중개대상물 확인·설명서 교부)') && t.includes('[특약사항]') && t.includes('주택의 철거 또는 재건축'),
        a3:t.includes('중요확인사항') && t.includes('계약갱신 거절통지서') }; }""")
    ok(con2.get("title") and con2.get("a1") and con2.get("a2") and con2.get("a3") and "주택임대차 표준계약서" in con2["badge"],
       "매물관리 매물 상세 → 거래계약서(아파트 월세) (+.89-6) 주택임대차 표준계약서(2023.10.6 개정) · 제1~13조·관리비 8비목·특약·별지1·별지2", con2)
    page4.set_viewport_size({"width": 390, "height": 844}); page4.wait_for_timeout(600)
    fs_mob = page4.evaluate("""() => { const b=document.getElementById('legalFormBody'); const td=b?b.querySelector('.lform-tbl td'):null; return td?getComputedStyle(td).fontSize:null; }""")
    page4.set_viewport_size({"width": 1440, "height": 900}); page4.wait_for_timeout(450)
    ok(fs_mob == "13px", "표준계약서 입력 글자 크기 모바일 390 (+.89-7) 13px(--fs-body 모바일)", {"fs": fs_mob})
    page4.evaluate(close_js); page4.wait_for_timeout(350)
    page4.evaluate("(id) => openEditModal(id)", l_sale); page4.wait_for_timeout(1200)
    page4.click("#btnOpenContractFromEdit"); page4.wait_for_timeout(1500)
    con3 = page4.evaluate("""() => { const b=document.getElementById('legalFormBody'); if(!b) return {none:true}; const t=b.innerText.replace(/\\s+/g,' ');
      return { badge:(document.getElementById('legalTypeBadge')||{}).innerText||'', std:!!b.querySelector('.sc-form'), legacy:t.includes('시행령 제22조제1항 필수 기재사항') }; }""")
    ok((not con3.get("std")) and ("시행령 제22조" in con3["badge"]) and con3.get("legacy"),
       "매물관리 매물 상세 → 거래계약서(매매) (+.89-6) 기존 공인중개사법 시행령 제22조 빌더 유지", con3)
    page4.evaluate(close_js); page4.wait_for_timeout(350)
    # (7) 확인·설명서 인라인 체크박스 · 글자 크기
    page4.evaluate("(id) => openEditModal(id)", l_apt); page4.wait_for_timeout(1200)
    page4.click("#btnOpenDiscFromEdit"); page4.wait_for_timeout(1800)
    disc = page4.evaluate("""() => { const b=document.getElementById('legalFormBody'); if(!b) return {none:true};
      const chks=[...b.querySelectorAll('input[type=checkbox][data-lchk-field]')]; const keys=[...new Set(chks.map(x=>x.dataset.lchkField))];
      const td=b.querySelector('.lform-tbl td');
      return { n:chks.length, keysN:keys.length, staticBox:(b.innerText.match(/□/g)||[]).length, tdFs:td?getComputedStyle(td).fontSize:null,
        hasKeys:['fac_gas_heat','heat_state','drain_state','broker_role','security_present','i_access','i_permit_land','tax_types','i_evidence1'].filter(k=>keys.includes(k)) }; }""")
    ok(disc.get("n", 0) >= 20 and len(disc.get("hasKeys", [])) >= 7 and disc.get("tdFs") == "14px" and disc.get("staticBox") == 0,
       "확인·설명서(주거용) (+.89-7) 인라인 □ → 실제 체크박스 %d개(항목 %d종) · 정적 □ 0 · 입력 글씨 14px · 난방 중복 제거" % (disc.get("n", 0), disc.get("keysN", 0)), disc)
    dclick = page4.evaluate("""() => { const b=document.getElementById('legalFormBody');
      const pick=(k,t)=>b.querySelector('input[type=checkbox][data-lchk-field="'+k+'"][data-lchk-token="'+t+'"]');
      const c1=pick('heat_state','시설작동 정상'); const c2=pick('fac_elev','승강기 있음');
      const before={a:c1?c1.checked:null,b:c2?c2.checked:null}; if(c1)c1.click(); if(c2)c2.click();
      return {before, after:{a:c1?c1.checked:null,b:c2?c2.checked:null}}; }""")
    page4.click("#btnSaveLegal"); page4.wait_for_timeout(1500)
    page4.evaluate(close_js); page4.wait_for_timeout(300)
    page4.reload(wait_until="domcontentloaded"); page4.wait_for_timeout(2400)
    page4.evaluate("(id) => openEditModal(id)", l_apt); page4.wait_for_timeout(1200)
    page4.click("#btnOpenDiscFromEdit"); page4.wait_for_timeout(1800)
    dkeep = page4.evaluate("""() => { const b=document.getElementById('legalFormBody'); if(!b) return {none:true};
      const pick=(k,t)=>b.querySelector('input[type=checkbox][data-lchk-field="'+k+'"][data-lchk-token="'+t+'"]');
      const c1=pick('heat_state','시설작동 정상'); const c2=pick('fac_elev','승강기 있음'); return {a:c1?c1.checked:null, b:c2?c2.checked:null}; }""")
    ok(dclick["before"]["a"] is not None and dkeep.get("a") == dclick["after"]["a"] and dkeep.get("b") == dclick["after"]["b"],
       "확인·설명서 체크박스 클릭 → 저장 → 새로고침 후 재열기 유지", {"click": dclick, "keep": dkeep})
    page4.click("#btnPreviewLegal"); page4.wait_for_timeout(1000)
    dprev = page4.evaluate("""() => { const a=document.getElementById('legalPrintArea'); if(!a) return {none:true}; return { box:/■/.test(a.innerText), inputs:a.querySelectorAll('input').length, shown:a.getClientRects().length>0 }; }""")
    ok(dprev.get("shown") and dprev.get("box") and dprev.get("inputs") == 0, "확인·설명서 미리보기 (+.89-7) 체크가 ■로 인쇄 · 입력칸 0", dprev)
    page4.click("#btnPreviewLegal"); page4.wait_for_timeout(600)
    page4.evaluate(close_js); page4.wait_for_timeout(350)
    # (4) 팝업 최대화 버튼 전수(다크·라이트) — 팝업마다 1개 · 대비 4.5:1
    def lum(rgb):
        try:
            p = rgb.replace("rgba(", "").replace("rgb(", "").replace(")", "").split(",")[:3]
            v = [int(float(x)) / 255.0 for x in p]
            v = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
            return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
        except Exception:
            return 0.0

    def read_modal(mod_id):
        return page4.evaluate("""(id) => { const m=document.getElementById(id); if(!m || m.getClientRects().length===0 || getComputedStyle(m).display==='none') return {none:true};
          const head=m.querySelector('.modal-head'); const btns=head?[...head.querySelectorAll('button')]:[];
          const maxB=btns.filter(b=>/최대화|원래|⤢|max/i.test((b.innerText||'')+' '+b.className+' '+(b.getAttribute('aria-label')||'')));
          return { id, nMax:maxB.length, max:maxB.map(b=>{const cs=getComputedStyle(b); return {id:b.id, cls:b.className, t:(b.innerText||'').trim(), bg:cs.backgroundColor, fg:cs.color};}) }; }""", mod_id)

    def audit_theme(theme):
        page4.evaluate("() => document.documentElement.setAttribute('data-theme', %s)" % json.dumps(theme)); page4.wait_for_timeout(350)
        res = []
        page4.evaluate("(id) => openEditModal(id)", l_shop); page4.wait_for_timeout(1300)
        res.append(("매물 상세", read_modal("formModal")))
        page4.click("#btnOpenContractFromEdit"); page4.wait_for_timeout(1400)
        res.append(("거래계약서", read_modal("legalModal")))
        page4.evaluate(close_js); page4.wait_for_timeout(300)
        page4.evaluate("(id) => openEditModal(id)", l_shop); page4.wait_for_timeout(1100)
        page4.click("#btnOpenDiscFromEdit"); page4.wait_for_timeout(1500)
        res.append(("확인·설명서", read_modal("legalModal")))
        page4.evaluate(close_js); page4.wait_for_timeout(300)
        page4.evaluate("(id) => { if (typeof openAdModal === 'function') openAdModal(id); }", l_shop); page4.wait_for_timeout(1200)
        res.append(("광고문구", read_modal("adModal")))
        page4.evaluate(close_js); page4.wait_for_timeout(300)
        page4.evaluate("() => { if (typeof openRoadviewModal === 'function') openRoadviewModal(35.197809, 129.067471); }"); page4.wait_for_timeout(1400)
        res.append(("로드뷰", read_modal("roadviewModal")))
        page4.evaluate(close_js); page4.wait_for_timeout(300)
        page4.evaluate("(id) => { if (typeof openReportModal === 'function') openReportModal(id); }", l_shop); page4.wait_for_timeout(1500)
        res.append(("분석 리포트", read_modal("reportModal")))
        page4.evaluate(close_js); page4.wait_for_timeout(300)
        page4.click("#btnSettings"); page4.wait_for_timeout(800)
        res.append(("설정", read_modal("settingsModal")))
        page4.evaluate(close_js); page4.wait_for_timeout(300)
        bad = []
        for name, r in res:
            if r.get("none"):
                bad.append([name, "NONE"]); continue
            if r["nMax"] != 1:
                bad.append([name, "COUNT", r["nMax"]])
            for b in r["max"]:
                l1, l2 = lum(b["bg"]), lum(b["fg"])
                cr = (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)
                if cr < 4.5:
                    bad.append([name, "CONTRAST", round(cr, 2), b])
        return res, bad
    r_d, bad_d = audit_theme("dark")
    ok(not bad_d and all(not r.get("none") for _, r in r_d) and sum(r["nMax"] for _, r in r_d) == len(r_d),
       "매물관리 모든 팝업 최대화 버튼(다크) (+.89-4) 7종 팝업 각 1개(중복 0) · 대비 4.5:1 이상 · 흰 바탕+흰 글씨 0",
       {"bad": bad_d, "res": [(n, r.get("nMax"), [(b["cls"], b["bg"], b["fg"]) for b in r.get("max", [])] if not r.get("none") else "NONE") for n, r in r_d]})
    r_l, bad_l = audit_theme("light")
    ok(not bad_l and all(not r.get("none") for _, r in r_l),
       "매물관리 모든 팝업 최대화 버튼(라이트) (+.89-4) 7종 팝업 각 1개 · 대비 4.5:1 이상",
       {"bad": bad_l})
    ok(not console4 and not errs4, "매물관리 (+.89-4·5·6·7) JS 콘솔 오류 0 · 5xx 0", {"console": console4[:5], "errs": errs4[:5]})
    ctx4.close()



def check_90(browser):
    """[2027.01.02.3] .90 — 1) 공장·창고(합정동 52) 용도별 신축단가(공장 348.2만원/평) + 비정상 저가 토지 역산 차단
    (토지 = 공시지가 총액 1.0배 최소, 건물 = 총 추정 - 토지, 합계 = 총 추정) ·
    2) 사직동 98-8 기존 적산법 회귀 없음 · 3) 산정 기준 팝업 `📌 별도 항목` — 수식·콘마켓·파라미터 없는 3~4줄 요약 +
    반경 확장·비교 건수·이상치 제외·참고용 고지 1줄씩 유지."""
    console, errs = [], []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
    if TOKEN:
        ctx.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
    ctx.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
    page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))

    BANNED = ["1/(1+", "ln(", "반감기 5년", "콘마켓", "0.8~12", "10㎡ 미만", "2,000만원", "적산법(토지 독립 추정"]

    def read_parcel(addr):
        page.goto(BASE + "/map?addr=" + urllib.parse.quote(addr), wait_until="domcontentloaded")
        wait_lookup(page); page.wait_for_timeout(800)
        v = page.evaluate("""() => { const p=appState.customParcel||{}; const v=p.valuation||{};
          return { ok:!!v.ok, est_total:v.est_total, note:v.note||'', split:v.split||null, prop_kind: v.prop_kind||'',
            btot: Number((p.building||{}).tot_area||0) }; }""")
        side = page.evaluate("""() => { const e=document.querySelector('.val-split-box'); return e ? e.innerText.replace(/\\s+/g,' ').trim() : ''; }""")
        sideDisc = page.evaluate("""() => { const e=document.querySelector('.val-disc'); return e ? (e.innerHTML||'') : ''; }""")
        page.click("#btnValInfoModal"); page.wait_for_timeout(800)
        pop = page.evaluate("""(banned) => { const b=document.getElementById('modalBody')||document.body;
          const cards=[...b.querySelectorAll('.vi-card')].map(c=>({head:((c.querySelector('.vi-card-head')||{}).innerText||'').trim(), body:((c.querySelector('.vi-card-body')||{}).innerText||'')}));
          const last=cards.length?cards[cards.length-1]:{head:'',body:''};
          const full=(b.innerText||'');
          return { nCards:cards.length, lastHead:last.head, lastBody:last.body, full:full,
            banned: banned.filter(x=>full.indexOf(x)>=0),
            noteLines: (last.body.match(/※ /g)||[]).length }; }""", BANNED)
        page.evaluate("() => { document.querySelectorAll('#infoModal .modal-x-btn, .modal-backdrop.open .modal-x-btn').forEach(x=>{try{x.click();}catch(e){}}); }")
        page.wait_for_timeout(300)
        return v, side, sideDisc, pop

    # (1) 합정동 52 — 공장·창고: 공장 신축단가(348.2만원/평) + 저가 토지 역산 차단(공시지가 1.0배 최소)
    v52, side52, disc52, pop52 = read_parcel("경기도 평택시 합정동 52")
    sp = v52.get("split") or {}
    ok(v52["ok"] and sp.get("ok") and sp.get("mode") == "cost_residual" and sp.get("bld_floor_applied") is True
       and sp.get("bld_unit_label") == "공장" and sp.get("bld_unit_won_m2") == 1053375 and abs(float(sp.get("bld_unit_man_py") or 0) - 348.2) < 0.01
       and sp.get("bld_new_cost") == int(round(float(v52.get("btot") or 0) * 1053375))
       and sp.get("land_est") == sp.get("jiga_total") and sp.get("land_est") + sp.get("bld_est") == v52["est_total"]
       and sp.get("bld_est") == v52["est_total"] - sp.get("jiga_total")
       and sp.get("land_jiga_ratio") == 1.0 and float(sp.get("land_share_pct") or 0) > 60,
       "합정동 52 (+.90-1) 공장·창고 신축단가 분리 — 공장 348.2만원/평(1,053,375원/㎡) · 건물 신축비 = 연면적 × 공장 단가 · 토지 = 공시지가 총액(1.00배, 11.88억) 최소 보정 · 건물 = 총 추정 − 토지(6.04억) · 토지+건물 = 총 추정(17.92억)",
       {"split": {k: sp.get(k) for k in ("mode", "bld_unit_label", "bld_unit_won_m2", "bld_unit_man_py", "bld_new_cost", "btot", "land_est", "bld_est", "jiga_total", "land_jiga_ratio", "bld_floor_applied", "bld_remain_pct")}, "btot": v52.get("btot"), "est_total": v52.get("est_total")})
    n52 = [x.strip() for x in (v52.get("note") or "").split("\n") if x.strip()]
    ok(3 <= len(n52) <= 5 and len(v52.get("note") or "") <= 520
       and not any(b in (v52.get("note") or "") for b in BANNED)
       and "공시지가 총액" in n52[0] and "공시지가 총액(1.0배)" in " ".join(n52)
       and "반경 1km까지 넓혀 찾았고" in (v52.get("note") or ""),
       "합정동 52 (+.90-2) 산정 기준 note — 수식·콘마켓·파라미터 0건 · 3~5줄 요약(계산 방식 · 공시지가 1.0배 보정 · 거래 고르기 · 반경 확장 1줄)",
       {"lines": len(n52), "len": len(v52.get("note") or ""), "note": v52.get("note")})
    ok("공시지가 1.00배" in side52 and "공시지가 최소 보정" in side52
       and "지금 새로 지으면 드는 비용" not in side52
       and "토지 추정은 공시지가 총액(1.0배) 밑으로 내려가지 않도록 보정" in side52,
       "합정동 52 (+.90-3) 사이드바 토지/건물 분리 카드 — 토지 11.88억 · 공시지가 1.00배 · `원가법 감가 역산 · 공시지가 최소 보정` · 공시지가 1.0배 보정 안내 한 줄",
       {"side": side52[:300]})
    _lb52 = pop52.get("lastBody") or ""
    ok(pop52["lastHead"] == "📌 별도 항목" and [x for x in BANNED if x in _lb52] == [] and 4 <= pop52["noteLines"] <= 6
       and "전체 비교 2건" in _lb52 and "이상치 제외" in _lb52
       and "표본 기간" in _lb52 and "감정평가액이 아닌 참고용 추정치" in _lb52
       and "공장 평균 348.2만원/평" in pop52["full"]
       and "공시지가 최소 기준 보정" in pop52["full"] and "1.00배" in pop52["full"]
       and "근린생활시설 평균 635만원/평" not in pop52["full"],
       "합정동 52 (+.90-4) 산정 기준 팝업 `📌 별도 항목` — 수식·콘마켓·파라미터 0건 · ※ 요약 4~5줄 + 비교 2건 · 표본 기간 · 이상치 제외 · 참고용 고지 1줄씩 · 건물 카드 공장 348.2만원/평 · 공시지가 최소 기준 보정 행",
       {"lastHead": pop52.get("lastHead"), "banned": pop52.get("banned"), "noteLines": pop52.get("noteLines"), "lastBody": (pop52.get("lastBody") or "")[:600]})

    # (2) 사직동 98-8 — 상업·업무 적산법 기존 값 유지(회귀 없음)
    v98, side98, disc98, pop98 = read_parcel("부산광역시 동래구 사직동 98-8")
    sp98 = v98.get("split") or {}
    ok(v98["ok"] and sp98.get("ok") and sp98.get("mode") == "summation"
       and sp98.get("bld_unit_label") == "근린생활시설" and sp98.get("bld_unit_man_py") == 635
       and sp98.get("bld_new_cost") == int(round(float(v98.get("btot") or 0) * 1920997))
       and abs(float(sp98.get("land_jiga_ratio") or 0) - 1.91) < 0.005
       and sp98.get("land_est") + sp98.get("bld_est") == v98["est_total"]
       and sp98.get("bld_floor_applied") in (None, False)
       and v98["est_total"] == 1729006691,
       "사직동 98-8 (+.90-5) 상업·업무 적산법 기존 값 유지(기존 확인) — 토지 배수 1.91배 · 건물 근린생활시설 635만원/평 · 땅값 14.25억 + 건물 3.04억 = 총 추정 17.29억(변동 0)",
       {"split": {k: sp98.get(k) for k in ("mode", "bld_unit_label", "bld_unit_man_py", "bld_new_cost", "land_jiga_ratio", "land_est", "bld_est", "bld_floor_applied")}, "est_total": v98.get("est_total")})
    n98 = [x.strip() for x in (v98.get("note") or "").split("\n") if x.strip()]
    ok(2 <= len(n98) <= 4 and not any(b in (v98.get("note") or "") for b in BANNED)
       and "땅값은 주변 비슷한 거래" in n98[0] and "건물값은 새로 짓는 비용" in n98[0],
       "사직동 98-8 (+.90-6) 산정 기준 note — 적산법 2줄 요약(수식·반감기·콘마켓 평당가·10㎡·2,000만원 0건)",
       {"lines": len(n98), "note": v98.get("note")})
    ok(pop98["lastHead"] == "📌 별도 항목" and [x for x in BANNED if x in (pop98.get("lastBody") or "")] == [] and 2 <= pop98["noteLines"] <= 4
       and "최근 7년 비교 23건" in pop98["lastBody"] and "이상치 제외" in pop98["lastBody"]
       and "감정평가액이 아닌 참고용 추정치" in pop98["lastBody"]
       and "근린생활시설 평균 635만원/평" in pop98["full"]
       and len((pop98.get("lastBody") or "")) <= 700,
       "사직동 98-8 (+.90-7) 산정 기준 팝업 `📌 별도 항목` — 수식·콘마켓 0건 · ※ 요약 2~3줄 · 비교 23건 · 이상치 제외 5건 · 참고용 고지 유지 · 근린생활시설 635만원/평",
       {"lastHead": pop98.get("lastHead"), "banned": pop98.get("banned"), "noteLines": pop98.get("noteLines"), "bodyLen": len(pop98.get("lastBody") or ""), "lastBody": (pop98.get("lastBody") or "")[:500]})
    ok(not console and not errs, "합정동 52 · 사직동 98-8 (+.90) JS 콘솔 오류 0 · 5xx 0", {"console": console[:5], "errs": errs[:5]})
    ctx.close()


def check_91(browser):
    """[2027.01.02.4] .91 — 1) 건축물대장 요약 지상층수(사직동 1041·93-8) ·
    2) 외관 로드뷰 미니맵·시야각 부채꼴 공용화(건물 탭 · 매물관리 매물 상세) ·
    3) 공식 A4 가로 서식(건축물대장 별지 1·3호 2쪽 · 토지대장 63호, 쪽수·주1/부1·값 정렬·인쇄) ·
    4) 자체 주소 검색 창(도로명·지번·건물명 + 우편번호, Powered by kakao 0, 빈 결과·오류·모바일) ·
    5) 확인·설명서 경량 공적자료(legal_parcel_prefill, 실거래·직방·추정시세 0)."""
    import re as _re
    from pathlib import Path as _Path
    ROOT = _Path(__file__).resolve().parent.parent

    def _read(rel):
        return (ROOT / rel).read_text(encoding="utf-8", errors="replace")

    AP = _read("app.py"); MAPJS = _read("map.js"); MGRJS = _read("manager.js"); MAPCSS = _read("map.css")
    MGRCSS = _read("manager.css"); EXT = _read("modules/exterior_roadview.js"); ADRJ = _read("modules/address_search.js")
    IDX = _read("index.html"); MGRH = _read("manager.html"); ADMH = _read("admin.html"); DECK = _read("deck_ui.js")
    LANDJS = _read("modules/land_terms.js"); LAWJS = _read("modules/law_texts.js")

    # ── (0) 버전 2027.01.02.8 · 업데이트 이력 .94 ──
    hist = _re.search(r'const UPDATE_HISTORY = \[\s*\{\s*ver:\s*"([^"]+)",\s*date:\s*"([^"]+)",\s*title:\s*"([^"]+)",\s*items:\s*\[(.*?)\]\s*\}', MGRJS, _re.S)
    items = _re.findall(r'"((?:[^"\\]|\\.)*)"', hist.group(4)) if hist else []
    entry_txt = " ".join(items)
    bad_dev = [w for w in ("API", "/api/", "HTTP", "JSON", "SQL", "SWR", "모듈", "커밋", "배포", "DOM", "fetch", "1041", "98-8", "93-8", "합정동") if w in entry_txt]
    ok('APP_VERSION = "2027.01.02.11"' in AP and 'CLASSIFIER_VERSION = "2027.01.02.11"' in AP
       and all(("?v=2027.01.02.6" not in x) and ("?v=2027.01.02.11" in x) for x in (IDX, MGRH, ADMH))
       and "three.min.js?v=2027.01.02.11" in DECK and 'VERSION = "2027.01.02.11"' in LANDJS and 'VERSION: "2027.01.02.11"' in LAWJS
       and hist and hist.group(1) == "2027.01.02.11" and hist.group(3).startswith(".98 — ") and len(items) >= 3
       and not bad_dev and all(len(x) <= 150 for x in items)
       and MGRJS.count('{ ver: "') == 111,
       "버전 2027.01.02.11 일괄 갱신 (.98) — APP_VERSION·CLASSIFIER_VERSION · ?v= index/manager/admin · three.min.js · land_terms·law_texts VERSION · UPDATE_HISTORY 최상단 .98(111개 · 쉬운 문구 %d개 · 개발 용어 0 · 150자 이하)" % len(items),
       {"hist": (hist.group(1), hist.group(3), len(items)) if hist else None, "bad": bad_dev})

    # ── (1) 지상층수 누락 수정 — 정적 + 브라우저 ──
    ok("def _bldg_floor_summary_from_siblings(" in AP and "floors_from_dongs" in AP and "building = _bldg_floor_summary_from_siblings(matches[0], matches)" in AP,
       "사직동 1041 (+.91-1) 건축물대장 요약 지상층수 — 같은 지번 표제부(동별)에서 최고 지상·지하 층수 보완(_bldg_floor_summary_from_siblings 단일 헬퍼)",
       {"has": "def _bldg_floor_summary_from_siblings(" in AP})

    def _ctx(width=1440, height=900):
        c = browser.new_context(viewport={"width": width, "height": height}, locale="ko-KR")
        if TOKEN:
            c.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        c.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_manager_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){} window.__rv94Pano={lat:35.196250,lng:129.064500};")
        return c

    # 1041 — 지하3층 / 지상 34층 (기존: 지하3층 / 지상 0층)
    console, errs = [], []
    ctx = _ctx(); page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 1041"), wait_until="domcontentloaded")
    wait_lookup(page); page.wait_for_timeout(700)
    kv = page.evaluate("""() => { const p=appState.customParcel||{}; const b=p.building||{};
      const bodyTxt = (document.body.innerText||'');
      const lab = [...document.querySelectorAll('.kv-label')].find(l => (l.innerText||'').indexOf('층수') >= 0);
      const summ = lab && lab.nextElementSibling ? (lab.nextElementSibling.innerText||'').trim() : '';
      return { floors:String(p.floors||''), grnd:Number(b.grnd_flr||0), ugrnd:Number(b.ugrnd_flr||0), summ, txt: bodyTxt.indexOf('지하3층 / 지상 34층')>=0 }; }""")
    page.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"building\"]'); if (el) el.click(); }")
    page.wait_for_timeout(2500)
    kv2 = page.evaluate("""() => { const t=(document.body.innerText||''); const v=[...document.querySelectorAll('.kv-val')].map(x=>(x.innerText||'').trim());
      return { txt: t.indexOf('지하3층 / 지상 34층') >= 0, vals: v.filter(x=>/층/.test(x)).slice(0,3) }; }""")
    ok(kv["grnd"] == 34 and kv["ugrnd"] == 3 and kv["floors"] == "지하3층 / 지상 34층" and kv2["txt"],
       "사직동 1041 (+.91-1) 건축물 대장 요약 `규모·층수` — 지하3층 / 지상 0층 → 지하3층 / 지상 34층(동별 표제부 최고층)", {"kv": kv, "kv2": kv2})

    # (2) 건물 탭 외관 로드뷰 미니맵(빨간 핀 + 실시간 회전 부채꼴) — 98-8, 가짜 파노라마로 시야각 회전 확인
    ok("attachMinimap" in EXT and "opts.minimapEl" in EXT and "minimapEl:" in MAPJS and "minimapEl:" in MGRJS
       and "ensureListingMinimap" not in MGRJS and "updateListingMinimap" not in MGRJS and "bldRoadviewMini" in MAPJS
       and "ExteriorRoadview.attachMinimap" in EXT and "mini.update(rv" in EXT,
       "외관 로드뷰 미니맵 (+.91-2) 공용화 — modules/exterior_roadview.js attachMinimap·mount({minimapEl}) 한 곳 정의를 건물 탭·매물 상세가 같이 사용(구 manager.js 전용 ensureListingMinimap·updateListingMinimap 제거)")
    KAKAO_SHIM = """() => {
      function LL(a, b) { this.a = a; this.b = b; }
      LL.prototype.getLat = function () { return this.a; }; LL.prototype.getLng = function () { return this.b; };
      function KMap(el, o) { this.el = el; this.center = (o && o.center) || new LL(0, 0); this.level = 3; el.style.position = 'relative';
        this.host = document.createElement('div'); this.host.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;'; el.appendChild(this.host); }
      KMap.prototype.relayout = function () {}; KMap.prototype.setCenter = function (c) { this.center = c; }; KMap.prototype.getCenter = function () { return this.center; };
      KMap.prototype.setLevel = function (l) { this.level = l; }; KMap.prototype.getLevel = function () { return this.level; };
      KMap.prototype.addOverlayMapTypeId = function () {}; KMap.prototype.removeOverlayMapTypeId = function () {}; KMap.prototype.setMapTypeId = function () {};
      KMap.prototype.getBounds = function () { return { extend: function () { return this; } }; }; KMap.prototype.panTo = function () {};
      KMap.prototype.getNode = function () { return this.el; };
      KMap.prototype.getProjection = function () { return { containerPointFromCoords: function () { return { x: 10, y: 10 }; }, coordsFromContainerPoint: function () { return new LL(0, 0); } }; };
      function CO(o) { this.o = o || {}; this.pos = this.o.position || null; this.el = document.createElement('div');
        if (this.o.content && this.o.content.nodeType) this.el.appendChild(this.o.content); else if (typeof this.o.content === 'string') this.el.innerHTML = this.o.content; }
      CO.prototype.setMap = function (m) { if (this.map && this.el.parentNode === this.map.host) this.map.host.removeChild(this.el); this.map = m || null; if (m && m.host) m.host.appendChild(this.el); };
      CO.prototype.setPosition = function (p) { this.pos = p; }; CO.prototype.getPosition = function () { return this.pos; }; CO.prototype.setZIndex = function () {};
      CO.prototype.setContent = function (c) { if (c && c.nodeType) this.el.appendChild(c); };
      const L = {};
      window.__rvL = L;
      window.kakao = { maps: {} };
      const K = window.kakao.maps;
      K.LatLng = LL; K.Map = KMap; K.CustomOverlay = CO;
      K.event = { addListener: function (o, e, cb) { (L[e] = L[e] || []).push(cb); }, removeListener: function () {}, trigger: function () {} };
      function FRV(el) { this.pos = null; this.vp = { pan: 0, tilt: 0, zoom: 0 }; }
      FRV.prototype.getPosition = function () { return this.pos; };
      FRV.prototype.getViewpoint = function () { return this.vp; };
      FRV.prototype.setViewpoint = function (v) { this.vp = Object.assign({}, this.vp, v); (L.viewpoint_changed || []).forEach(function (f) { f(); }); };
      FRV.prototype.setPanoId = function (id, pos) { window.__rv = this; this.pos = new LL(35.1965, 129.0650);
        setTimeout(() => this.setViewpoint({ pan: 57, tilt: 0, zoom: 0 }), 120); setTimeout(() => this.setViewpoint({ pan: 143, tilt: 0, zoom: 0 }), 650); };
      FRV.prototype.relayout = function () {};
      function FRC() {}
      FRC.prototype.getNearestPanoId = function (p, r, cb) { cb('pano91'); };
      K.Roadview = FRV; K.RoadviewClient = FRC;
      K.MapTypeId = { ROADMAP: 1, ROADVIEW: 2, HYBRID: 3, SKYVIEW: 4 };
      K.load = function (cb) { try { cb(); } catch (e) {} };
    }"""
    ctx2 = _ctx(); page2 = ctx2.new_page()
    console2 = []
    page2.on("pageerror", lambda e: console2.append("PAGEERROR: " + str(e)[:200]))
    page2.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 98-8"), wait_until="domcontentloaded")
    wait_lookup(page2); page2.wait_for_timeout(500)
    # 테스트용 가짜 카카오 지도·로드뷰(파노라마 위치·시야각 이벤트를 내려 줌) — 건물 탭을 열기 전에 주입
    page2.evaluate(KAKAO_SHIM)
    page2.evaluate("""() => { const el=document.querySelector('.d-tab[data-dtab=\"building\"]'); if (el) el.click(); }""")
    page2.wait_for_timeout(2600)
    rv = page2.evaluate("""() => { const wrap=document.querySelector('.bld-roadview-wrap'); const mini=document.getElementById('bldRoadviewMini');
      const box=wrap ? wrap.querySelector('.bld-roadview-box') : null;
      if (!mini || !box) return { none: true };
      const mr=mini.getBoundingClientRect(), br=box.getBoundingClientRect(), cs=getComputedStyle(mini);
      return { disp: mini.style.display, pos: cs.position, w: Math.round(mr.width), h: Math.round(mr.height),
        inBox: mr.right <= br.right + 1 && mr.left >= br.left - 1 && mr.top >= br.top - 1 && mr.bottom <= br.bottom + 1,
        pin: mini.querySelectorAll('.rv-mini-pin').length, cam: mini.querySelectorAll('.rv-mini-cam').length, cone: mini.querySelectorAll('.rv-mini-cone').length,
        svgPath: mini.querySelectorAll('.rv-mini-cone svg path').length, label: (mini.querySelector('.rv-mini-label')||{}).innerText||'',
        rot: (mini.querySelector('.rv-mini-cone')||{style:{}}).style.transform || '', hasCtrl: !!(typeof BLD_RV !== 'undefined' && BLD_RV.mini) }; }""")
    page2.wait_for_timeout(200)
    rot2 = page2.evaluate("() => ((document.querySelector('#bldRoadviewMini .rv-mini-cone')||{style:{}}).style.transform || '')")
    page2.wait_for_timeout(1200)
    rot3 = page2.evaluate("() => ((document.querySelector('#bldRoadviewMini .rv-mini-cone')||{style:{}}).style.transform || '')")
    ok(not rv.get("none") and rv["disp"] == "block" and rv["pos"] == "absolute" and rv["w"] == 118 and rv["h"] == 118 and rv["inBox"]
       and rv["pin"] >= 1 and rv["cam"] >= 1 and rv["cone"] >= 1 and rv["svgPath"] >= 1 and rv["label"] == "매물 핀 · 시야각" and rv["hasCtrl"]
       and ("57deg" in (rot2 + rv.get("rot", "")) or "143deg" in rot3) and "143deg" in rot3,
       "사직동 98-8 건물 탭 외관 로드뷰 (+.91-2) 미니맵 118×118이 로드뷰 상자 안 오른쪽 위(가림 0) · 매물 빨간 핀 + 카메라 + 부채꼴 SVG · 시야각 실시간 회전(57° → 143°) · 라벨 `매물 핀 · 시야각`",
       {"rv": rv, "rot2": rot2, "rot3": rot3})
    ok(not console2, "사직동 98-8 건물 탭 로드뷰 (+.91-2) JS 콘솔 오류 0", console2[:3])

    # ── (3) 공식 A4 가로 서식 — 사직동 98-8 건축물대장 1·2쪽 ──
    page2.evaluate("() => { const b=document.getElementById('btnBldgLedgerSummary'); if (b) b.click(); }")
    page2.wait_for_function("() => { const b=document.getElementById('ledgerModalBody'); return !!(b && b.querySelector('#ledgerSheet') && b.querySelector('#ledgerSourceNote')); }", timeout=40000)
    page2.wait_for_timeout(400)
    led = page2.evaluate("""() => { const body=document.getElementById('ledgerModalBody'); const sh=[...body.querySelectorAll('.ledger-sheet')];
      const s1=sh[0], s2=sh[1];
      const num = (s) => { const r=s.getBoundingClientRect(); return Math.round((r.width/r.height)*1000)/1000; };
      const td1 = s1.querySelector('.ledger-floor-tbl tbody td'); const tbl1 = s1.querySelector('.ledger-bld-head');
      const val = s1.querySelector('.ledger-val'); const unn = val ? val.querySelector('.ledger-unit') : null;
      const txt2 = s2 ? s2.innerText.replace(/\\s+/g, ' ') : '';
      return { n: sh.length, w1: Math.round(s1.getBoundingClientRect().width), ratio1: num(s1), ratio2: s2 ? num(s2) : 0,
        s1ov: s1.scrollWidth - s1.clientWidth, s1ovY: s1.scrollHeight - s1.clientHeight, s2ov: s2 ? s2.scrollWidth - s2.clientWidth : -1, s2ovY: s2 ? s2.scrollHeight - s2.clientHeight : -1,
        law1:(s1.querySelector('.ledger-law')||{}).innerText||'', page1:(s1.querySelector('.ledger-page-no')||{}).innerText||'',
        title1:(s1.querySelector('.ledger-doc-title')||{}).innerText||'',
        floorRows:[...s1.querySelectorAll('.ledger-floor-tbl tbody tr')].map(tr=>tr.innerText.replace(/\\s+/g,' ').trim()).filter(x=>x).slice(0,4),
        ownerHead:[...s1.querySelectorAll('.ledger-ownerh-tbl thead tr')].map(tr=>[...tr.children].map(c=>c.innerText.replace(/\\s+/g,' ').trim())).pop() || [],
        ownerNotice:((s1.querySelector('.ledger-ownerh-tbl tbody td')||{}).innerText||'').trim(),
        tdBorder: td1 ? getComputedStyle(td1).borderTopWidth : '', tblBorder: tbl1 ? getComputedStyle(tbl1).borderTopWidth : '',
        valAlign: val ? getComputedStyle(val).textAlign : '', valText: val ? val.innerText.replace(/\\s+/g,' ').trim() : '', unitW: unn ? getComputedStyle(unn).fontSize : '',
        law2:(s2.querySelector('.ledger-law')||{}).innerText||'', page2:(s2.querySelector('.ledger-page-no')||{}).innerText||'',
        title2:(s2.querySelector('.ledger-doc-title')||{}).innerText||'',
        b2:['건축관계자','※주차장','승강기','※하수처리시설','※급수설비(저수조)','인허가 시기','※건축물 인증 현황','건축물 구조 현황','건축물 관리 현황','변동사항','대지위치','도로명주소 관련 주소'].filter(k=>txt2.includes(k)),
        b2head:[...s2.querySelectorAll('.ledger-bld-p2-cert th.ledger-block-head')].map(x=>x.innerText.trim()),
        refbadge: body.querySelectorAll('.ledger-refbadge').length, watermark: body.querySelectorAll('.ledger-watermark').length,
        footN: body.querySelectorAll('.ledger-legal-note').length }; }""")
    ok(led["n"] == 2 and abs(led["ratio1"] - 297/210) < 0.02 and abs(led["ratio2"] - 297/210) < 0.02 and led["s1ov"] <= 1 and led["s2ov"] <= 1 and led["s1ovY"] <= 2 and led["s2ovY"] <= 2
       and led["law1"] == "■ 건축물대장의 기재 및 관리 등에 관한 규칙 [별지 제1호서식] <개정 2023. 8. 1.>" and led["page1"] == "(2쪽 중 제1쪽)"
       and led["title1"] == "일반건축물대장(갑)"
       and led["floorRows"] == ["주1 지1 철근콘크리트구조 근린생활시설(소매점) 91", "주1 1층 철근콘크리트구조 제2종근린생활시설(일반음식점) 134.08", "주1 2층 철근콘크리트구조 제2종근린생활시설(사무소) 134.08", "주1 3층 철근콘크리트구조 제2종근린생활시설(사무소) 134.08"]
       and led["tdBorder"] == "1px" and led["tblBorder"] in ("1px", "1.5px") and "border: 1.5px solid #000 !important" in MAPCSS and led["valAlign"] == "right" and "㎡" in led["valText"]
       and len(led["ownerHead"]) == 4 and "성명(명칭)" in led["ownerHead"][0] and "주민(법인)등록번호" in led["ownerHead"][0] and "주소" == led["ownerHead"][1] and "소유권 지분" == led["ownerHead"][2] and "변동일" in led["ownerHead"][3] and "변동원인" in led["ownerHead"][3]
       and "개인정보라 표시하지 않습니다" in led["ownerNotice"],
       "사직동 98-8 건축물대장 1쪽 (+.91-3) A4 가로 297:210(%.3f) · 얇은 격자(칸 1px·바깥 1.5px CSS) · 법령 왼쪽+쪽수 `(2쪽 중 제1쪽)` 오른쪽 · 구분 주1 · 지1→1층→2층→3층 · 값 우하단 정렬·단위 ㎡ · 소유자 현황 4칸+개인정보 안내" % led["ratio1"], led)
    ok(led["law2"] == "■ 건축물대장의 기재 및 관리 등에 관한 규칙 [별지 제1호서식]" and led["page2"] == "(2쪽 중 제2쪽)" and led["title2"] == ""
       and len(led["b2"]) == 12 and led["b2head"] == ["※건축물 인증 현황", "건축물 구조 현황", "건축물 관리 현황"]
       and led["refbadge"] == 0 and led["watermark"] == 0 and led["footN"] == 1,
       "사직동 98-8 건축물대장 2쪽 (+.91-3) `(2쪽 중 제2쪽)` · 대장 제목 중복 0 · 대지위치 3줄 · 건축관계자·※주차장·승강기·※하수처리시설·※급수설비·인허가 시기 4칸 · 인증/구조/관리 3칸 · 변동사항 · 넘침 0",
       {"b2": led["b2"], "b2head": led["b2head"], "law2": led["law2"]})
    page2.click("#closeLedgerModal"); page2.wait_for_timeout(250)

    # 토지대장 63호 — 같은 A4 가로 · 공식 격자
    page2.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"land\"]'); if (el) el.click(); }")
    page2.wait_for_timeout(2200)
    page2.wait_for_selector("#btnLandLedgerSummary", timeout=20000)
    _ledger_open_and_read(page2, button_sel="#btnLandLedgerSummary")
    land = page2.evaluate("""() => { const body=document.getElementById('ledgerModalBody'); const s=body.querySelector('.ledger-sheet[data-ledger-kind=land]');
      const r=s.getBoundingClientRect(); const val=s.querySelector('.ledger-val'); const ovx=s.scrollWidth-s.clientWidth, ovy=s.scrollHeight-s.clientHeight;
      return { ratio: Math.round((r.width/r.height)*1000)/1000, law:(s.querySelector('.ledger-law')||{}).innerText||'', title:(s.querySelector('.ledger-doc-title')||{}).innerText||'',
        paper:(s.querySelector('.ledger-paper-size')||{}).innerText||'', td:getComputedStyle(s.querySelector('td')).borderTopWidth, tb:getComputedStyle(s.querySelector('table')).borderTopWidth,
        numAlign: getComputedStyle(s.querySelector('.ledger-land-main td.num')).textAlign, ovx, ovy, txt:(s.innerText||'').replace(/\\s+/g,' ').slice(0,200), shared: body.querySelectorAll('#ledgerShareSheet').length }; }""")
    ok(abs(land["ratio"] - 297/210) < 0.02 and "별지 제63호서식" in land["law"] and "<개정 2017. 1. 31.>" in land["law"] and land["title"].replace(" ", "") == "토지대장"
       and land["td"] == "1px" and land["tb"] in ("1px", "1.5px") and land["ovx"] <= 1 and land["ovy"] <= 2 and land["numAlign"] == "right",
       "사직동 98-8 토지대장 (+.91-3) [별지 제63호서식] 가로 A4 비율(%.3f) · 얇은 격자 · 표준 격자 배치 · 넘침 0" % land["ratio"], land)
    page2.click("#closeLedgerModal"); page2.wait_for_timeout(200)

    # 1041 집합건축물대장(표제부, 갑 · 별지 제3호) + 52 다동
    ctx3 = _ctx(); page3 = ctx3.new_page()
    console3 = []
    page3.on("pageerror", lambda e: console3.append("PAGEERROR: " + str(e)[:200]))
    page3.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동구 동래구 사직동 1041".replace("동구 ", "")), wait_until="domcontentloaded")
    wait_lookup(page3); page3.wait_for_timeout(600)
    page3.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"building\"]'); if (el) el.click(); }")
    page3.wait_for_timeout(2600)
    page3.wait_for_selector("#btnBldgLedgerSummary", timeout=20000)
    _ledger_open_and_read(page3)
    col = page3.evaluate("""() => { const body=document.getElementById('ledgerModalBody'); const sh=[...body.querySelectorAll('.ledger-sheet')]; const s1=sh[0], s2=sh[1];
      const txt=body.innerText.replace(/\\s+/g,' ');
      const gub=[...s1.querySelectorAll('.ledger-floor-tbl tbody td:first-child')].map(x=>x.innerText.trim()).filter(Boolean);
      return { n:sh.length, law1:(s1.querySelector('.ledger-law')||{}).innerText||'', page1:(s1.querySelector('.ledger-page-no')||{}).innerText||'',
        title1:(s1.querySelector('.ledger-doc-title')||{}).innerText||'', page2:(s2.querySelector('.ledger-page-no')||{}).innerText||'',
        title2:(s2.querySelector('.ledger-doc-title')||{}).innerText||'', ov1:s1.scrollWidth-s1.clientWidth, ov1y:s1.scrollHeight-s1.clientHeight, ov2:s2.scrollWidth-s2.clientWidth, ov2y:s2.scrollHeight-s2.clientHeight,
        hasMain: gub.includes('주1'), hasAnnex: gub.includes('부1'), nGub:gub.length, txt: txt.indexOf('집합건축물대장(표제부, 갑)')>=0 }; }""")
    ok(col["n"] == 2 and "별지 제3호서식" in col["law1"] and col["page1"] == "(2쪽 중 제1쪽)" and col["title1"] == "집합건축물대장(표제부, 갑)"
       and col["page2"] == "(2쪽 중 제2쪽)" and col["title2"] == "" and col["hasMain"] and col["ov1"] <= 1 and col["ov2"] <= 1 and col["ov1y"] <= 2 and col["ov2y"] <= 2,
       "사직동 1041 집합건축물대장 (+.91-3) [별지 제3호서식] (2쪽 중 제1쪽·제2쪽) · 집합건축물대장(표제부, 갑) · 구분 주1(%d행) · 두 쪽 넘침 0" % col["nGub"], col)
    # 부속건축물 동(보육시설·주민공동시설 등) 선택 → 구분 `부1`
    annex = page3.evaluate("""() => { const s=document.getElementById('ledgerDongSel'); if (!s) return {none:true};
      const opts=[...s.options].map(o=>o.textContent.trim());
      const o=[...s.options].find(o=>/보육|주민공동|202동|부속/.test(o.textContent));
      if (!o) return {none:true, opts};
      s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true}));
      return { picked:o.textContent.trim(), opts:opts.slice(0,20) }; }""")
    page3.wait_for_timeout(600)
    annexG = page3.evaluate("""() => { const s1=document.querySelector('#ledgerModalBody .ledger-sheet'); if (!s1) return {};
      return { gub:[...s1.querySelectorAll('.ledger-floor-tbl tbody td:first-child')].map(x=>x.innerText.trim()).filter(Boolean).slice(0,6) }; }""")
    ok(bool(annexG.get("gub")) and "부1" in (annexG.get("gub") or []),
       "사직동 1041 부속 동 선택 (+.91-3) 구분 `부1` 표시(%s)" % (annex.get("picked") or ""), {"annex": annex, "gub": annexG.get("gub")})
    ok(not console3, "사직동 1041 대장 팝업 (+.91-3) JS 콘솔 오류 0", console3[:3])
    ctx3.close()

    # 인쇄 CSS 정적 — A4 가로 297mm · 210mm · page-break
    ok("width: 297mm !important; height: 210mm !important" in MAPCSS and "page-break-after: always" in MAPCSS and "size: A4 landscape" in MAPJS
       and ".ledger-sheet.ledger-land { width: 297mm !important; height: 210mm !important;" in MAPCSS and ".ledger-sheet.ledger-land { aspect-ratio: 297 / 210; }" in MAPCSS,
       "인쇄 @media print (+.91-3) 대장 두 쪽 모두 A4 가로 297×210mm · 쪽 나눔(break-after) · @page A4 landscape · 토지대장도 A4 가로로 통일")
    ctx2.close()

    # ── (4) 매물관리 자체 주소 검색 창 ──
    FAKE = {"ok": True, "configured": True, "q": "사직", "count": 2, "results": [
        {"type": "road", "placeName": "", "road": "부산광역시 동래구 사직로 13", "jibun": "부산광역시 동래구 사직동 98-8",
         "roadAddress": "부산광역시 동래구 사직로 13", "jibunAddress": "부산광역시 동래구 사직동 98-8", "buildingName": "",
         "zonecode": "47893", "userSelectedType": "R", "lat": 35.196113, "lng": 129.064294},
        {"type": "place", "placeName": "사직 롯데캐슬 더클래식", "road": "부산광역시 동래구 아시아드대로146번길 1", "jibun": "부산광역시 동래구 사직동 1041",
         "roadAddress": "부산광역시 동래구 아시아드대로146번길 1", "jibunAddress": "부산광역시 동래구 사직동 1041",
         "buildingName": "사직 롯데캐슬 더클래식", "zonecode": "47894", "userSelectedType": "R", "lat": 35.197809, "lng": 129.067471}]}
    ok("postcode.v2.js" not in MGRJS and "daum.Postcode" not in MGRJS and "Powered by kakao" not in MGRJS and "Powered by kakao" not in MGRH
       and "우편번호 서비스 안내" not in MGRH and "/modules/address_search.js" in MGRH and "AddressSearch.open" in MGRJS and "root.AddressSearch" in ADRJ
       and '@app.get("/api/address_search")' in AP and "def _address_search_payload" in AP and '"/api/address_search"' in AP,
       "주소 검색 창 (+.91-4) 카카오 우편번호 위젯(postcode.v2.js·daum.Postcode·Powered by kakao) 0건 → modules/address_search.js 자체 검색 창 + 서버 /api/address_search(카카오 로컬 REST)")

    console4, errs4, reqs4 = [], [], []
    ctx4 = _ctx(); page4 = ctx4.new_page()

    def _addr_route(route):
        u = urllib.parse.unquote(route.request.url)
        if "오류" in u:
            try: route.abort()
            except Exception: pass
            return
        if "없는주소" in u:
            body = {"ok": True, "q": "없는주소", "count": 0, "results": [], "configured": True}
        else:
            body = FAKE
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body, ensure_ascii=False))
    ctx4.route("**/api/address_search**", _addr_route)
    page4.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and console4.append(m.text[:200]))
    page4.on("pageerror", lambda e: console4.append("PAGEERROR: " + str(e)[:200]))
    page4.on("response", lambda r: (r.status >= 500) and errs4.append("%d %s" % (r.status, r.url[:120])))
    page4.on("request", lambda r: reqs4.append(r.url))
    page4.goto(BASE + "/manager", wait_until="domcontentloaded")
    page4.wait_for_timeout(2600)
    page4.evaluate(KAKAO_SHIM)
    lid = page4.evaluate("""() => { try { const l=(STATE.listings||[]).find(x=>x.address==='부산광역시 동래구 사직동 98-8') || (STATE.listings||[])[0]; return l ? l.id : 1; } catch(e) { return 1; } }""")
    page4.evaluate("(id) => openEditModal(id)", lid)
    page4.wait_for_timeout(2200)
    mrv = page4.evaluate("""() => { const sec=document.getElementById('listingRoadviewSection'); const mini=document.getElementById('listingRoadviewMini');
      const wrap = mini ? mini.closest('.rv-mini-wrap') : null; const mr = mini ? mini.getBoundingClientRect() : null; const br = wrap ? wrap.querySelector('.roadview-box').getBoundingClientRect() : null;
      return { sec: sec ? getComputedStyle(sec).display : null, mini: mini ? { disp: mini.style.display, cls: mini.className, pos: getComputedStyle(mini).position, w: Math.round(mr.width), h: Math.round(mr.height),
        inBox: !!(mr && br && mr.right <= br.right + 1 && mr.top >= br.top - 1 && mr.left >= br.left - 1 && mr.bottom <= br.bottom + 1),
        pin: mini.querySelectorAll('.rv-mini-pin').length, label: (mini.querySelector('.rv-mini-label')||{}).innerText||'' } : null,
        ctrl: (typeof STATE !== 'undefined' && STATE._rvMini) ? true : false }; }""")
    ok(mrv["sec"] == "block" and mrv["mini"] and mrv["mini"]["disp"] == "block" and "rv-mini" in mrv["mini"]["cls"] and mrv["mini"]["pos"] == "absolute"
       and mrv["mini"]["w"] == 148 and mrv["mini"]["h"] == 148 and mrv["mini"]["inBox"] and mrv["mini"]["pin"] >= 1
       and mrv["mini"]["label"] == "매물 핀 · 시야각" and mrv["ctrl"],
       "매물관리 매물 상세 외관 로드뷰 (+.91-2) 공용 미니맵 148×148 로드뷰 상자 안 왼쪽 위(.94에서 +/− 버튼과 겹치지 않게 이동) · 매물 핀 + 라벨 · STATE._rvMini(공용 헬퍼) 연결", mrv)

    # 확인·설명서 열기 → 경량 공적자료(legal_parcel_prefill) 호출 · /api/lookup 미호출
    req_before = len(reqs4)
    page4.evaluate("() => { if (typeof openLegalModal === 'function') openLegalModal(%d, 'disc'); }" % lid)
    page4.wait_for_timeout(400)
    got_pf = False
    try:
        page4.wait_for_function("() => { try { const c=_legalParcelCache['부산광역시 동래구 사직동 98-8']; return !!(c && c.jimok); } catch(e) { return false; } }", timeout=15000)
        got_pf = True
    except Exception:
        got_pf = False
    pf = page4.evaluate("""() => { let c={}; try { c=_legalParcelCache['부산광역시 동래구 사직동 98-8'] || {}; } catch(e) {}
      const es = performance.getEntriesByType('resource').filter(e => e.name.indexOf('legal_parcel_prefill') >= 0);
      return { jimok:c.jimok||'', landArea:c.landArea||0, zone:c.zone||'', bcr:c.bcr||0, far:c.far||0, structure:c.structure||'', mainPurpose:c.mainPurpose||'',
        jiga:c.jigaTotalText||'', roadCond:c.roadCond||'', parking:c.parkingCount, dur: es.length ? Math.round(es[es.length-1].duration) : -1 }; }""")
    pf_reqs = [u for u in reqs4 if "legal_parcel_prefill" in u]
    lookup_reqs = [u for u in reqs4[req_before:] if ("/api/lookup" in u) and ("legal_parcel_prefill" not in u)]
    ok(got_pf and len(pf_reqs) >= 1 and not lookup_reqs and pf["jimok"] == "대" and float(pf["landArea"] or 0) == 226.5 and "준주거" in pf["zone"]
       and pf["structure"] == "철근콘크리트구조" and pf["mainPurpose"] == "제2종근린생활시설" and "3,301,000" in pf["jiga"] and pf["dur"] >= 0,
       "매물 상세 → 확인·설명서 (+.91-5) 경량 공적자료 api/legal_parcel_prefill만 호출(전체 /api/lookup 0회) · 지목 대·면적 226.5㎡·용도지역 준주거지역·주구조·주용도·공시지가 3,301,000원/㎡ 채움 · 응답 %.0fms" % (pf["dur"] or 0),
       {"got": got_pf, "pf": pf, "pf_reqs": len(pf_reqs), "lookup_reqs": len(lookup_reqs)})
    ok('fetch(`api/legal_parcel_prefill?q=${encodeURIComponent(it.address)}`' in MGRJS and '@app.get("/api/legal_parcel_prefill")' in AP
       and "def _legal_parcel_prefill_payload" in AP and "def _legal_parcel_prefill_payload" in AP and '"/api/legal_parcel_prefill"' in AP
       and "augment_with_live_trades" not in AP.split("def _legal_parcel_prefill_payload")[1].split("@app.get(\"/api/ledger_building\")")[0]
       and "compute_valuation" not in AP.split("def _legal_parcel_prefill_payload")[1].split("@app.get(\"/api/ledger_building\")")[0],
       "확인·설명서 경량 엔드포인트 (+.91-5) /api/legal_parcel_prefill 단일 경로 · 실거래·유사거래·직방·상가정보·추정시세 계산 코드 미포함(단일 함수 _legal_parcel_prefill_payload)")

    # 주소 검색 창 — 모달 열기 · 검색 · 선택 → 입력 · 빈 결과 · 오류 · 모바일 · 테마
    btn = page4.evaluate("""() => { const b=document.querySelector('#legalFormBody [data-addrsearch]'); return b ? b.getAttribute('data-addrsearch') : null; }""")
    ok(bool(btn), "매물 상세 확인·설명서 (+.91-4) 주소 입력칸 옆 🔍 주소 검색 버튼 존재", {"field": btn})
    if btn:
        page4.evaluate("(k) => { const b=document.querySelector('#legalFormBody [data-addrsearch=\"'+k+'\"]'); if (b) b.click(); }", btn)
        page4.wait_for_selector("#addrSearchInput", timeout=5000)
        ms = page4.evaluate("""() => { const m=document.getElementById('postcodeModal'); const inp=document.getElementById('addrSearchInput'); const box=document.getElementById('postcodeEmbed');
          return { open: m.classList.contains('open'), placeholder: inp.placeholder, bodyTxt: (box.innerText||''), modalTxt: (m.innerText||''), fs: getComputedStyle(inp).fontSize }; }""")
        ok(ms["open"] and "도로명" in ms["placeholder"] and "Powered by kakao" not in ms["modalTxt"] and "우편번호 서비스 안내" not in ms["modalTxt"],
           "주소 검색 팝업 (+.91-4) 자체 검색 창 열림 · 입력 안내 `도로명 · 지번 · 건물명으로 검색` · Powered by kakao·우편번호 서비스 안내 0건", {"placeholder": ms["placeholder"]})
        page4.fill("#addrSearchInput", "사직")
        page4.wait_for_selector(".addr-item", timeout=6000)
        rs = page4.evaluate("""() => { const items=[...document.querySelectorAll('.addr-item')].map(x=>x.innerText.replace(/\\s+/g,' ').trim());
          const z=new Set([...document.querySelectorAll('.addr-item .addr-item-zone')].map(x=>x.innerText.trim()));
          return { n: items.length, items, zones:[...z], status:(document.getElementById('addrSearchStatus')||{}).innerText||'' }; }""")
        ok(rs["n"] == 2 and "우편번호 47893" in rs["zones"] and "우편번호 47894" in rs["zones"]
           and any("지번 부산광역시 동래구 사직동 98-8" in x for x in rs["items"]) and any("건물명" in x and "사직 롯데캐슬 더클래식" in x for x in rs["items"])
           and "2건을 찾았어요" in rs["status"],
           "주소 검색 (+.91-4) 도로명·지번·건물명 결과 2건 — 도로명주소+지번주소+우편번호(47893·47894)+건물명 표시", rs)
        page4.click(".addr-item")
        page4.wait_for_timeout(600)
        after = page4.evaluate("""(k) => { const inp=document.querySelector('#legalFormBody [data-lk=\"'+k+'\"]'); let draft={};
          try { draft = _legalDraft[_legalTab] || {}; } catch(e) {}
          return { val: inp ? inp.value : null, draft: draft[k] || '', open: document.getElementById('postcodeModal').classList.contains('open'), toast:(document.body.innerText||'').indexOf('우편번호 47893')>=0 }; }""", btn)
        ok(after["val"] == "부산광역시 동래구 사직로 13" and after["draft"] == "부산광역시 동래구 사직로 13" and not after["open"],
           "주소 선택 (+.91-4) 도로명주소가 기존과 같은 형태로 입력칸·초안에 들어가고 팝업 닫힘", after)
        # 빈 결과 · 네트워크 오류
        page4.evaluate("(k) => { const b=document.querySelector('#legalFormBody [data-addrsearch=\"'+k+'\"]'); if (b) b.click(); }", btn)
        page4.wait_for_selector("#addrSearchInput", timeout=5000)
        page4.fill("#addrSearchInput", "없는주소")
        page4.wait_for_function("() => (document.getElementById('addrSearchStatus')||{}).innerText.indexOf('찾지 못했어요') >= 0", timeout=6000)
        empty = page4.evaluate("() => ({ txt:(document.getElementById('addrSearchStatus')||{}).innerText||'', retry:!!document.querySelector('.addr-search-retry'), items:document.querySelectorAll('.addr-item').length })")
        page4.fill("#addrSearchInput", "오류")
        page4.wait_for_function("() => (document.getElementById('addrSearchStatus')||{}).innerText.indexOf('연결하지 못했어요') >= 0", timeout=6000)
        errst = page4.evaluate("() => ({ txt:(document.getElementById('addrSearchStatus')||{}).innerText||'', retry:!!document.querySelector('.addr-search-retry') })")
        ok("찾지 못했어요" in empty["txt"] and empty["retry"] and empty["items"] == 0 and "도로명과 건물번호" in empty["txt"]
           and "연결하지 못했어요" in errst["txt"] and errst["retry"],
           "주소 검색 빈 결과·오류 (+.91-4) 결과 없음 안내 + 다시 검색 버튼 · 네트워크 오류 안내 + 다시 검색 버튼", {"empty": empty, "err": errst})
        # 모바일 390 가로 넘침 0
        page4.set_viewport_size({"width": 390, "height": 844}); page4.wait_for_timeout(500)
        mob = page4.evaluate("""() => { const body=document.querySelector('#postcodeModal .modal-body'); const card=document.getElementById('postcodeModalCard');
          const sr=document.getElementById('addrSearchRoot'); const doc=document.documentElement;
          return { sw: doc.scrollWidth, cw: doc.clientWidth, bodyOv: body ? body.scrollWidth - body.clientWidth : -1, cardW: card ? Math.round(card.getBoundingClientRect().width) : 0,
            rootOv: sr ? sr.scrollWidth - sr.clientWidth : -1, inputFs: getComputedStyle(document.getElementById('addrSearchInput')).fontSize }; }""")
        ok(mob["sw"] <= mob["cw"] + 1 and mob["bodyOv"] <= 1 and mob["rootOv"] <= 1 and mob["cardW"] <= 390 and mob["inputFs"] == "13px",
           "주소 검색 모바일 390 (+.91-4) 가로 넘침 0 · 카드 폭 %dpx · 글씨 13px(--fs-body)" % mob["cardW"], mob)
        page4.set_viewport_size({"width": 1440, "height": 900}); page4.wait_for_timeout(400)
        # 다크·라이트 테마 — 공통 CSS 변수로 색이 바뀐다(결과 카드가 보이도록 다시 검색)
        page4.fill("#addrSearchInput", "사직")
        page4.wait_for_selector(".addr-item", timeout=6000)
        them = page4.evaluate("""() => { const el=document.getElementById('addrSearchRoot'); if (!el) return {};
          const inp=document.getElementById('addrSearchInput'); const item=document.querySelector('.addr-item');
          const read=()=>({ inpBg:getComputedStyle(inp).backgroundColor, inpInk:getComputedStyle(inp).color, cardBg: item?getComputedStyle(item).backgroundColor:'', bodyBg:getComputedStyle(document.querySelector('#postcodeModal .modal-body')).backgroundColor });
          document.documentElement.setAttribute('data-theme','light'); const a=read();
          document.documentElement.removeAttribute('data-theme'); const b=read();
          return { light:a, dark:b }; }""")
        ok(bool(them) and them.get("light", {}).get("inpBg") != them.get("dark", {}).get("inpBg") and them.get("light", {}).get("inpInk") != them.get("dark", {}).get("inpInk")
           and them.get("light", {}).get("cardBg") != them.get("dark", {}).get("cardBg"),
           "주소 검색 다크·라이트 테마 (+.91-4) 입력칸·결과 카드 배경·글씨가 공통 CSS 변수로 함께 바뀜", them)
        page4.evaluate("() => { const m=document.getElementById('postcodeModal'); if (m) m.classList.remove('open'); }")
    ok(not console4, "매물관리 (+.91-4·5) JS 콘솔 오류 0", console4[:5])
    ok(not errs4, "매물관리 (+.91-4·5) 5xx 0", errs4[:5])
    ctx4.close()

    # 기존 확인 — 93-8 지상 23층 유지
    ctx5 = _ctx(); page5 = ctx5.new_page()
    page5.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 93-8"), wait_until="domcontentloaded")
    wait_lookup(page5); page5.wait_for_timeout(500)
    k93 = page5.evaluate("() => { const p=appState.customParcel||{}; const b=p.building||{}; return { grnd:Number(b.grnd_flr||0), ugrnd:Number(b.ugrnd_flr||0), floors:String(p.floors||'') }; }")
    ok(k93["grnd"] == 23 and k93["ugrnd"] == 1 and k93["floors"] == "지하1층 / 지상 23층",
       "사직동 93-8 기존 확인 (+.91-1) 건축물대장 요약 지하1층 / 지상 23층 유지", k93)
    ctx5.close()
    ok(not console and not errs, "사직동 1041 (+.91) JS 콘솔 오류 0 · 5xx 0", {"console": console[:4], "errs": errs[:4]})
    ctx.close()


def check_92(browser):
    """[2027.01.02.5] .92 — 1) 외관 로드뷰 방향(카카오 Roadview `init` 기준 자동 회전 ·
    init 전 기본 pan 덮어쓰기 방어 · 사용자 드래그 후 재회전 금지 · position_changed 미니맵 동기화) ·
    2) 정문·큰길 우선 탐색(frontLat/frontLng → candidates → 도로명주소 Geocoder → 중심점 120m 폴백 · 180m 거리 상한) ·
    버전 · 이력 .92."""
    import re as _re, math
    from pathlib import Path as _Path
    ROOT = _Path(__file__).resolve().parent.parent

    def _read(rel):
        return (ROOT / rel).read_text(encoding="utf-8", errors="replace")

    AP = _read("app.py"); MAPJS = _read("map.js"); MGRJS = _read("manager.js"); EXT = _read("modules/exterior_roadview.js")
    IDX = _read("index.html"); MGRH = _read("manager.html"); ADMH = _read("admin.html"); DECK = _read("deck_ui.js")
    LANDJS = _read("modules/land_terms.js"); LAWJS = _read("modules/law_texts.js")

    # ── (0) 버전 2027.01.02.8 · 업데이트 이력 .94 · 모듈화 ──
    hist = _re.search(r'const UPDATE_HISTORY = \[\s*\{\s*ver:\s*"([^"]+)",\s*date:\s*"([^"]+)",\s*title:\s*"([^"]+)",\s*items:\s*\[(.*?)\]\s*\}', MGRJS, _re.S)
    items = _re.findall(r'"((?:[^"\\]|\\.)*)"', hist.group(4)) if hist else []
    entry_txt = " ".join(items)
    bad_dev = [w for w in ("API", "/api/", "HTTP", "JSON", "SQL", "SWR", "모듈", "커밋", "배포", "DOM", "fetch", "1041", "98-8", "93-8", "합정동") if w in entry_txt]
    ok('APP_VERSION = "2027.01.02.11"' in AP and 'CLASSIFIER_VERSION = "2027.01.02.11"' in AP
       and all(("?v=2027.01.02.6" not in x) and ("?v=2027.01.02.11" in x) for x in (IDX, MGRH, ADMH))
       and "three.min.js?v=2027.01.02.11" in DECK and 'VERSION = "2027.01.02.11"' in LANDJS and 'VERSION: "2027.01.02.11"' in LAWJS
       and 'VERSION = "2027.01.02.11"' in EXT
       and hist and hist.group(1) == "2027.01.02.11" and hist.group(3).startswith(".98 — ") and len(items) >= 3
       and not bad_dev and all(len(x) <= 150 for x in items)
       and MGRJS.count('{ ver: "') == 111,
       "버전 2027.01.02.11 일괄 갱신 (.98) — APP_VERSION·CLASSIFIER_VERSION · ?v= index/manager/admin · three.min.js · land_terms·law_texts·exterior_roadview VERSION · UPDATE_HISTORY 최상단 .98(111개 · 쉬운 문구 %d개 · 개발 용어 0 · 150자 이하)" % len(items),
       {"hist": (hist.group(1), hist.group(3), len(items)) if hist else None, "bad": bad_dev})

    # ── (1) 단일 모듈 정적 확인 — init 기준 자동 회전 · 사용자 드래그 잠금 · 정문/도로명 우선 탐색 ──
    ok('addListener(rv, "init", onInit)' in EXT
       and "rv.setViewpoint({ pan: bearing, tilt: DEFAULT_TILT, zoom: DEFAULT_ZOOM })" in EXT
       and "function onViewpointChanged() { emitViewpoint(); }" in EXT
       and "function onInit()" in EXT and "settleAim()" in EXT and "st.aimed = false" in EXT
       and 'addListener(rv, "position_changed", onPositionChanged)' in EXT
       and "markUserTurn" in EXT and "st.userTurned" in EXT
       and 'box.addEventListener(evt, markUserTurn' in EXT
       and "if (!st.alive || !aimTarget || st.userTurned) return false;" in EXT,
       "외관 로드뷰 방향 (+.92-1) 카카오 Roadview `init` 이벤트 단일 기준 자동 회전 — init 전 viewpoint_changed 로는 회전하지 않음 · init 직후 한 번 더 고정(settleAim) · 사용자가 직접 드래그(mousedown/touchstart/pointerdown/wheel) 뒤 재회전 금지 · position_changed 미니맵 동기화",
       {"init": 'addListener(rv, "init", onInit)' in EXT, "vpOnly": "function onViewpointChanged() { emitViewpoint(); }" in EXT, "turn": "markUserTurn" in EXT})

    ok("function roadCandidates(lat, lng, opts)" in EXT and "opts.frontLat" in EXT and "opts.frontLng" in EXT
       and "Array.isArray(opts.candidates)" in EXT and "MAX_ROAD_DIST_M = 180" in EXT
       and "SEARCH_RADIUS_M = 120" in EXT and "CANDIDATE_RADIUS_M = 90" in EXT and "GEOCODE_WAIT_MS = 800" in EXT
       and "function geocodeRoadAddr(kakao, roadAddr, cb)" in EXT and "kakao.maps.services" in EXT and "addressSearch" in EXT
       and "opts.roadAddr" in EXT and "opts.roadHint" in EXT
       and "distanceM(cLat, cLng, a, o) > MAX_ROAD_DIST_M" in EXT
       and "function tryCandidates(list, idx)" in EXT and "function useGeo()" in EXT and "function searchCenter()" in EXT
       and "fetch(" not in EXT and "XMLHttpRequest" not in EXT,
       "정문·큰길 우선 탐색 (+.92-2) modules/exterior_roadview.js 단일 경로 — frontLat/frontLng → candidates → 도로명주소 Geocoder(addressSearch) → 중심점 120m 폴백 · 기준점 반경 90m · 대상 필지 180m 거리 상한 · 서버 호출 0(fetch 없음)",
       {"has": "function roadCandidates(lat, lng, opts)" in EXT, "fetch": "fetch(" in EXT})

    ok("function parcelRoadAddr(p)" in MAPJS and "roadAddr: parcelRoadAddr(p)" in MAPJS
       and "custom.roadAddr = (b && b.new_plat_plc)" in MAPJS and "roadHint: String((p && p.roadCond) || \"\")" in MAPJS
       and "targetLat: lat, targetLng: lng" in MAPJS and "geocodeRoadAddr(" in EXT and "roadAddr: opts.roadAddr" in MGRJS
       and "function listingRoadAddr(it)" in MGRJS and "roadAddr: listingRoadAddr(it)" in MGRJS
       and "libraries=services&autoload=false" in MGRJS,
       "정문·큰길 우선 탐색 연결 (+.92-2) 매물분석 건물 탭(map.js parcelRoadAddr ← 건축물대장 도로명주소 new_plat_plc → mount.roadAddr) · 매물관리 매물 상세(manager.js listingRoadAddr ← 매물 도로명주소) · 매물관리 지도 SDK libraries=services · aimTarget 은 건물·필지 중심 그대로",
       {"map": "function parcelRoadAddr(p)" in MAPJS, "mgr": "function listingRoadAddr(it)" in MGRJS})

    # ── (1·2) 가짜 카카오 SDK — init 이벤트·기본 pan 덮어쓰기·사용자 드래그·도로명주소 Geocoder 재현 ──
    SHIM92 = r"""() => {
      const R = window.__RV = window.__RV || {};
      R.reset = function (cfg) { R.cfg = cfg || {}; R.nearest = []; R.resolved = []; R.panos = []; R.setVps = []; R.geo = []; R.events = []; R.initT = null; R.rv = null; R.panoPos = null; };
      R.reset({});
      function LL(a, b) { this.a = a; this.b = b; }
      LL.prototype.getLat = function () { return this.a; }; LL.prototype.getLng = function () { return this.b; };
      function KMap(el, o) { this.el = el; this.center = (o && o.center) || new LL(0, 0); this.level = 3; el.style.position = 'relative';
        this.host = document.createElement('div'); this.host.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;'; el.appendChild(this.host); }
      KMap.prototype.relayout = function () {}; KMap.prototype.setCenter = function (c) { this.center = c; }; KMap.prototype.getCenter = function () { return this.center; };
      KMap.prototype.setLevel = function (l) { this.level = l; }; KMap.prototype.getLevel = function () { return this.level; };
      KMap.prototype.addOverlayMapTypeId = function () {}; KMap.prototype.removeOverlayMapTypeId = function () {}; KMap.prototype.setMapTypeId = function () {};
      KMap.prototype.getBounds = function () { return { extend: function () { return this; } }; }; KMap.prototype.panTo = function () { return this; };
      KMap.prototype.getNode = function () { return this.el; };
      KMap.prototype.getProjection = function () { return { containerPointFromCoords: function () { return { x: 10, y: 10 }; }, coordsFromContainerPoint: function () { return new LL(0, 0); } }; };
      function CO(o) { this.o = o || {}; this.pos = this.o.position || null; this.el = document.createElement('div');
        if (this.o.content && this.o.content.nodeType) this.el.appendChild(this.o.content); else if (typeof this.o.content === 'string') this.el.innerHTML = this.o.content; }
      CO.prototype.setMap = function (m) { if (this.map && this.el.parentNode === this.map.host) this.map.host.removeChild(this.el); this.map = m || null; if (m && m.host) m.host.appendChild(this.el); };
      CO.prototype.setPosition = function (p) { this.pos = p; }; CO.prototype.getPosition = function () { return this.pos; }; CO.prototype.setZIndex = function () {};
      CO.prototype.setContent = function (c) { if (c && c.nodeType) this.el.appendChild(c); };
      window.kakao = { maps: {} };
      const K = window.kakao.maps;
      K.LatLng = LL; K.Map = KMap; K.CustomOverlay = CO;
      K.event = { addListener: function (o, e, cb) { (o._ls = o._ls || {}); (o._ls[e] = o._ls[e] || []).push(cb); }, removeListener: function () {}, trigger: function () {} };
      function fire(o, e) { ((o._ls || {})[e] || []).forEach(function (f) { try { f(o); } catch (err) { (window.__rvErr = window.__rvErr || []).push(String(err)); } }); }
      R.fire = fire;
      function FRV(el) { this.el = el; this.pos = null; this.vp = { pan: 0, tilt: 0, zoom: 0 }; this._ls = {}; R.rv = this; }
      FRV.prototype.getPosition = function () { return this.pos; };
      FRV.prototype.getViewpoint = function () { return this.vp; };
      FRV.prototype.setViewpoint = function (v) {
        this.vp = Object.assign({}, this.vp, v);
        R.setVps.push({ pan: v.pan, tilt: v.tilt, zoom: v.zoom, t: Date.now(), beforeInit: R.initT == null });
        fire(this, 'viewpoint_changed');
      };
      FRV.prototype.setPanoId = function (id, pos) {
        const self = this; const c = R.cfg;
        this.panoId = id; this.pos = pos;   /* 아직 실제 파노라마 좌표가 아닌 임시 좌표 — 예전 버그가 났던 조건 */
        R.panos.push({ id: id, lat: pos ? pos.getLat() : null, lng: pos ? pos.getLng() : null, t: Date.now() });
        setTimeout(function () {   /* 카카오 기본 pan 으로 아직 로딩 중인 화면 덮어쓰기 */
          self.vp = { pan: 180, tilt: 0, zoom: 0 }; R.events.push({ ev: 'pre-init-default', pan: 180, t: Date.now(), setVps: R.setVps.length });
          fire(self, 'viewpoint_changed');
        }, 10);
        setTimeout(function () {   /* 실제 파노라마 좌표 확정 → position_changed → init */
          const pp = c.pano || { lat: 35.1972, lng: 129.0663 };
          self.pos = new LL(pp.lat, pp.lng); R.initT = Date.now(); R.panoPos = pp;
          R.events.push({ ev: 'position_changed', t: Date.now() });
          fire(self, 'position_changed');
          if (!c.noInit) { R.events.push({ ev: 'init', t: Date.now() }); fire(self, 'init'); }
          if (!c.noOverwrite) setTimeout(function () {  /* init 직후 카카오 기본 pan 이 다시 덮어쓰는 상황 */
            self.vp = { pan: 0, tilt: 0, zoom: 0 }; R.events.push({ ev: 'post-init-overwrite', pan: 0, t: Date.now() });
            fire(self, 'viewpoint_changed');
          }, 60);
        }, c.initDelay == null ? 80 : c.initDelay);
        if (c.userDragDelay != null) setTimeout(function () {   /* 사용자가 직접 드래그해 돌림 */
          try { self.el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); } catch (e) {}
          self.vp = { pan: c.userPan == null ? 200 : c.userPan, tilt: 0, zoom: 0 };
          R.events.push({ ev: 'user-drag', pan: self.vp.pan, t: Date.now(), setVps: R.setVps.length });
          fire(self, 'viewpoint_changed');
        }, (c.initDelay == null ? 80 : c.initDelay) + c.userDragDelay);
        if (c.movePanoDelay != null) setTimeout(function () {  /* 사용자가 다른 파노라마로 이동 */
          self.pos = new LL(c.movePano.lat, c.movePano.lng);
          R.events.push({ ev: 'user-move-pano', t: Date.now() });
          fire(self, 'position_changed');
          self.vp = { pan: c.movePan == null ? 90 : c.movePan, tilt: 0, zoom: 0 };
          fire(self, 'viewpoint_changed');
        }, (c.initDelay == null ? 80 : c.initDelay) + c.movePanoDelay);
      };
      FRV.prototype.relayout = function () {};
      function FRC() {}
      FRC.prototype.getNearestPanoId = function (p, radius, cb) {
        const rec = { lat: p && p.getLat ? p.getLat() : p.a, lng: p && p.getLng ? p.getLng() : p.b, radius: radius, t: Date.now() };
        R.nearest.push(rec);
        setTimeout(function () {
          const pid = (typeof R.resolve === 'function') ? R.resolve(rec.lat, rec.lng, radius) : null;
          R.resolved.push({ lat: rec.lat, lng: rec.lng, radius: radius, pid: pid || null });
          try { cb(pid || null); } catch (e) { (window.__rvErr = window.__rvErr || []).push(String(e)); }
        }, 8);
      };
      K.Roadview = FRV; K.RoadviewClient = FRC;
      K.MapTypeId = { ROADMAP: 1, ROADVIEW: 2, HYBRID: 3, SKYVIEW: 4 };
      K.load = function (cb) { try { cb(); } catch (e) {} };
      K.services = { Status: { OK: 'OK', ZERO_RESULT: 'ZERO_RESULT', ERROR: 'ERROR' }, Geocoder: function () {} };
      K.services.Geocoder.prototype.addressSearch = function (addr, cb) {
        R.geo.push({ addr: addr, t: Date.now() });
        if (R.cfg.geoNoCb) return;
        setTimeout(function () {
          const g = R.cfg.geoResult;
          if (g) cb([{ x: String(g.lng), y: String(g.lat), address_name: addr }], 'OK');
          else cb([], 'ZERO_RESULT');
        }, R.cfg.geoDelay == null ? 20 : R.cfg.geoDelay);
      };
      window.__RV_DIST = function (a, b, c, d) { const toR = function (x) { return x * Math.PI / 180; }; const R0 = 6371000; const p1 = toR(a), p2 = toR(c); const dp = toR(c - a), dl = toR(d - b);
        const x = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2); return 2 * R0 * Math.asin(Math.min(1, Math.sqrt(x))); };
    }"""

    # ── 모듈 직접 검증(가짜 SDK, 실제 브라우저 JS 엔진) ──
    def _blank_page():
        ctx = browser.new_context(viewport={"width": 900, "height": 700}, locale="ko-KR")
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)[:200]))
        pg.set_content("<!doctype html><html><body></body></html>")
        pg.add_script_tag(content=EXT)
        pg.evaluate(SHIM92)
        return ctx, pg, errs

    # (A0) 4방위 bearingDeg · distanceM · roadCandidates 우선순위와 180m 상한
    ctx, pg, errs = _blank_page()
    a0 = pg.evaluate("""() => {
      const E = ExteriorRoadview; const c = { lat: 35.197809, lng: 129.067471 };
      return {
        bn: E.bearingDeg(35.1978, 129.0674, 35.2078, 129.0674), be: E.bearingDeg(35.1978, 129.0674, 35.1978, 129.0774),
        bs: E.bearingDeg(35.1978, 129.0674, 35.1878, 129.0674), bw: E.bearingDeg(35.1978, 129.0674, 35.1978, 129.0574),
        dSame: Math.round(E.distanceM(c.lat, c.lng, c.lat, c.lng)), dRef: Math.round(E.distanceM(c.lat, c.lng, c.lat + 0.001, c.lng)),
        max: E.MAX_ROAD_DIST_M, sr: E.SEARCH_RADIUS_M, cr: E.CANDIDATE_RADIUS_M, dv: E.DEFAULT_VIEWPOINT, ver: E.VERSION,
        empty: E.DEFAULT_EMPTY_TEXT,
        cands: E.roadCandidates(c.lat, c.lng, {
          frontLat: c.lat + 0.0004, frontLng: c.lng + 0.0003,
          candidates: [{ lat: c.lat - 0.002, lng: c.lng - 0.002 }, { lat: c.lat + 0.0004, lng: c.lng + 0.0003 }, { lat: c.lat + 0.0006, lng: c.lng - 0.0004, via: 'big', label: '대로' }, { lat: c.lat + 0.01, lng: c.lng }]
        }).map(x => ({ via: x.via, label: x.label, d: x.dist, lat: x.lat, lng: x.lng }))
      };
    }""")
    ok(a0["bn"] == 0 and a0["be"] == 90 and a0["bs"] == 180 and a0["bw"] == 270
       and a0["dSame"] == 0 and 110 <= a0["dRef"] <= 113 and a0["max"] == 180 and a0["sr"] == 120 and a0["cr"] == 90
       and a0["dv"] == {"tilt": 0, "zoom": 0} and a0["ver"] == "2027.01.02.11"
       and len(a0["cands"]) == 2 and a0["cands"][0]["via"] == "front" and a0["cands"][1]["via"] == "big"
       and a0["cands"][1]["label"] == "대로" and all(x["d"] <= 180 for x in a0["cands"]) and not errs,
       "외관 로드뷰 방향 (+.92-1) bearingDeg 4방위(북 0°·동 90°·남 180°·서 270°) · distanceM · roadCandidates(frontLat 우선 → candidates 순 · 180m 넘는 후보 제외 · 중복 제거)",
       {"a0": a0, "errs": errs[:3]})
    ctx.close()

    # (A1) 정문(frontLat) 우선 → init 뒤 자동 회전 · init 전 회전 0 · 기본 pan 덮어쓰기 뒤 한 번 더 고정
    ctx, pg, errs = _blank_page()
    pg.evaluate("""() => {
      const R = window.__RV;
      R.reset({ pano: { lat: 35.197200, lng: 129.066300 }, geoResult: { lat: 35.197300, lng: 129.066200 }, initDelay: 90, geoDelay: 15 });
      R.resolve = function (lat, lng) {
        if (__RV_DIST(lat, lng, 35.197500, 129.066000) < 30) return 'panoFront';
        if (__RV_DIST(lat, lng, 35.197809, 129.067471) < 30) return 'panoCenter';
        if (__RV_DIST(lat, lng, 35.197300, 129.066200) < 30) return 'panoGeo';
        return null;
      };
      const box = document.createElement('div'); box.id = 't92box'; box.style.cssText = 'width:300px;height:200px;position:relative;'; document.body.appendChild(box);
      const mini = document.createElement('div'); mini.id = 't92mini'; mini.style.cssText = 'width:118px;height:118px;position:absolute;right:0;top:0;'; document.body.appendChild(mini);
      const msg = document.createElement('div'); document.body.appendChild(msg);
      window.__res = ExteriorRoadview.mount(box, msg, 35.197809, 129.067471, {
        targetLat: 35.197809, targetLng: 129.067471, roadAddr: '부산광역시 동래구 아시아드대로146번길 1',
        frontLat: 35.197500, frontLng: 129.066000, candidates: [{ lat: 35.197700, lng: 129.066800 }], roadHint: '아시아드대로146번길',
        minimapEl: mini,
        onPano: function (id, rv, info) { window.__pano = { id: id, via: info && info.via, hint: info && info.roadHint, addr: info && info.roadAddr }; }
      });
      window.__mini = mini;
    }""")
    pg.wait_for_timeout(1100)
    a1 = pg.evaluate("""() => {
      const R = window.__RV; const rv = R.rv; const m = window.__res.minimap;
      return { nearest: R.nearest.map(x => ({ lat: x.lat, lng: x.lng, radius: x.radius })), panos: R.panos, setVps: R.setVps, events: R.events,
        pano: window.__pano, vp: rv ? rv.vp : null, geo: R.geo.map(g => g.addr),
        expect: ExteriorRoadview.bearingDeg(35.197200, 129.066300, 35.197809, 129.067471),
        cam: m && m.cam.getPosition() ? { lat: m.cam.getPosition().getLat(), lng: m.cam.getPosition().getLng() } : null,
        cone: m ? m.coneEl.style.transform : '', errs: window.__rvErr || [] };
    }""")
    sv = a1["setVps"]
    ok(a1["pano"] and a1["pano"]["via"] == "front" and a1["pano"]["id"] == "panoFront"
       and len(a1["nearest"]) == 1 and abs(a1["nearest"][0]["lat"] - 35.1975) < 1e-6 and abs(a1["nearest"][0]["lng"] - 129.066) < 1e-6 and a1["nearest"][0]["radius"] == 90
       and a1["geo"] == ["부산광역시 동래구 아시아드대로146번길 1"] and a1["pano"]["hint"] == "아시아드대로146번길"
       and len(sv) >= 2 and all(x["beforeInit"] is False for x in sv) and all(x["tilt"] == 0 and x["zoom"] == 0 for x in sv)
       and all(abs(x["pan"] - a1["expect"]) < 0.3 for x in sv)
       and abs(a1["vp"]["pan"] - a1["expect"]) < 0.3 and a1["vp"]["tilt"] == 0 and a1["vp"]["zoom"] == 0
       and any(e["ev"] == "post-init-overwrite" for e in a1["events"])
       and a1["cam"] and abs(a1["cam"]["lat"] - 35.1972) < 1e-6 and abs(a1["cam"]["lng"] - 129.0663) < 1e-6
       and a1["cone"] == "rotate(%sdeg)" % a1["vp"]["pan"] and not a1["errs"] and not errs,
       "외관 로드뷰 방향 (+.92-1) 주출입구(frontLat) 우선 탐색 · init 전 viewpoint_changed(기본 pan 180°)엔 회전 0 · init 뒤 실제 파노라마 좌표 기준 방위각 %.1f°(tilt 0·zoom 0) · 기본 pan(0°) 덮어쓰기 뒤 한 번 더 고정 · 미니맵 카메라·부채꼴 동기화" % a1["expect"],
       {"pano": a1["pano"], "nearest": a1["nearest"], "setVps": sv, "vp": a1["vp"], "expect": a1["expect"], "geo": a1["geo"], "errs": a1["errs"]})
    ctx.close()

    # (A2) 사용자 드래그 뒤 재회전 금지 · 다른 파노라마 이동(position_changed) 시 미니맵 카메라·부채꼴 동기화
    ctx, pg, errs = _blank_page()
    pg.evaluate("""() => {
      const R = window.__RV;
      R.reset({ pano: { lat: 35.197200, lng: 129.066300 }, initDelay: 70, userDragDelay: 30, userPan: 200,
        movePanoDelay: 650, movePano: { lat: 35.197350, lng: 129.066500 }, movePan: 135 });
      R.resolve = function (lat, lng) {
        if (__RV_DIST(lat, lng, 35.197500, 129.066000) < 30) return 'panoFront';
        return null;
      };
      const box = document.createElement('div'); box.style.cssText = 'width:300px;height:200px;position:relative;'; document.body.appendChild(box);
      const mini = document.createElement('div'); mini.style.cssText = 'width:118px;height:118px;position:absolute;right:0;top:0;'; document.body.appendChild(mini);
      const msg = document.createElement('div'); document.body.appendChild(msg);
      window.__res = ExteriorRoadview.mount(box, msg, 35.197809, 129.067471, {
        targetLat: 35.197809, targetLng: 129.067471, frontLat: 35.197500, frontLng: 129.066000, minimapEl: mini
      });
    }""")
    pg.wait_for_timeout(1600)
    a2 = pg.evaluate("""() => {
      const R = window.__RV; const rv = R.rv; const m = window.__res.minimap;
      return { setVps: R.setVps, events: R.events.map(e => e.ev), vp: rv ? rv.vp : null,
        expect: ExteriorRoadview.bearingDeg(35.197200, 129.066300, 35.197809, 129.067471),
        cam: m && m.cam.getPosition() ? { lat: m.cam.getPosition().getLat(), lng: m.cam.getPosition().getLng() } : null,
        cone: m ? m.coneEl.style.transform : '', errs: window.__rvErr || [] };
    }""")
    ok(len(a2["setVps"]) == 1 and abs(a2["setVps"][0]["pan"] - a2["expect"]) < 0.3 and a2["setVps"][0]["beforeInit"] is False
       and "user-drag" in a2["events"] and "user-move-pano" in a2["events"]
       and a2["vp"]["pan"] == 135 and a2["cam"] and abs(a2["cam"]["lat"] - 35.19735) < 1e-6 and abs(a2["cam"]["lng"] - 129.0665) < 1e-6
       and a2["cone"] == "rotate(135deg)" and not a2["errs"] and not errs,
       "외관 로드뷰 방향 (+.92-1) 사용자가 init 직후 직접 드래그(200°)하면 다시 돌리지 않음(setViewpoint 1회뿐) · 다른 파노라마로 이동(position_changed)하면 미니맵 카메라가 새 위치로 이동하고 부채꼴이 135°로 회전",
       {"setVps": a2["setVps"], "events": a2["events"], "vp": a2["vp"], "cam": a2["cam"], "cone": a2["cone"], "expect": a2["expect"]})

    # (A3) 도로명주소 Geocoder 경로(반경 90) · 180m 밖 좌표는 버리고 중심점 폴백(반경 120) · Geocoder 무응답 800ms 폴백
    for label, cfg_js, want_via, want_id, want_radius, want_delay in (
        ("roadaddr", "{ geoResult: { lat: 35.197300, lng: 129.066200 }, geoDelay: 15, initDelay: 70 }", "roadaddr", "panoGeo", 90, False),
        ("guard", "{ geoResult: { lat: 35.203000, lng: 129.067471 }, geoDelay: 15, initDelay: 70 }", "center", "panoCenter", 120, False),
        ("geocoder-no-answer", "{ geoResult: { lat: 35.197300, lng: 129.066200 }, geoNoCb: true, initDelay: 70 }", "center", "panoCenter", 120, True),
    ):
        ctx, pg, errs = _blank_page()
        pg.evaluate("""(cfgJs) => {
          const R = window.__RV; const cfg = eval('(' + cfgJs + ')');
          cfg.pano = { lat: 35.197350, lng: 129.066400 };
          R.reset(cfg);
          R.resolve = function (lat, lng) {
            if (__RV_DIST(lat, lng, 35.197300, 129.066200) < 30) return 'panoGeo';
            if (__RV_DIST(lat, lng, 35.197809, 129.067471) < 30) return 'panoCenter';
            return null;
          };
          const box = document.createElement('div'); box.style.cssText = 'width:300px;height:200px;position:relative;'; document.body.appendChild(box);
          const msg = document.createElement('div'); document.body.appendChild(msg);
          window.__t0 = Date.now();
          window.__pano = null;
          ExteriorRoadview.mount(box, msg, 35.197809, 129.067471, {
            targetLat: 35.197809, targetLng: 129.067471, roadAddr: '부산광역시 동래구 아시아드대로146번길 1',
            onPano: function (id, rv, info) { window.__pano = { id: id, via: info && info.via, t: Date.now() - window.__t0 }; }
          });
        }""", cfg_js)
        pg.wait_for_timeout(1400)
        r3 = pg.evaluate("""() => { const R = window.__RV; return { nearest: R.nearest.map(x => ({ lat: x.lat, lng: x.lng, radius: x.radius, dt: x.t - window.__t0 })),
          pano: window.__pano, setVps: R.setVps, vp: R.rv ? R.rv.vp : null, geo: R.geo.length, errs: window.__rvErr || [] }; }""")
        n0 = r3["nearest"][0] if r3["nearest"] else {}
        exp_bearing = pg.evaluate("() => ExteriorRoadview.bearingDeg(35.197350, 129.066400, 35.197809, 129.067471)")
        if label == "roadaddr":
            cond = (r3["pano"] and r3["pano"]["via"] == want_via and r3["pano"]["id"] == want_id and len(r3["nearest"]) == 1
                    and abs(n0["lat"] - 35.1973) < 1e-6 and abs(n0["lng"] - 129.0662) < 1e-6 and n0["radius"] == want_radius
                    and r3["setVps"] and all(x["beforeInit"] is False for x in r3["setVps"]) and abs(r3["vp"]["pan"] - exp_bearing) < 0.3)
        elif label == "guard":
            cond = (r3["pano"] and r3["pano"]["via"] == want_via and r3["pano"]["id"] == want_id and len(r3["nearest"]) == 1
                    and abs(n0["lat"] - 35.197809) < 1e-6 and abs(n0["lng"] - 129.067471) < 1e-6 and n0["radius"] == want_radius)
        else:
            cond = (r3["pano"] and r3["pano"]["via"] == want_via and r3["pano"]["id"] == want_id and len(r3["nearest"]) == 1
                    and n0["radius"] == want_radius and n0["dt"] >= 750 and n0["dt"] <= 1200)
        ok(cond and not r3["errs"] and not errs,
           {"roadaddr": "정문·큰길 우선 탐색 (+.92-2) 도로명주소 Geocoder 좌표(반경 90m)에서 로드뷰 탐색 · onPano.via=roadaddr · init 뒤 방위각 고정",
            "guard": "정문·큰길 우선 탐색 (+.92-2) 도로명주소 좌표가 대상 필지에서 180m를 넘으면 버리고 필지 중심점 120m 폴백",
            "geocoder-no-answer": "정문·큰길 우선 탐색 (+.92-2) 도로명주소 좌표 변환이 %dms 안에 응답 없으면 필지 중심점 120m 폴백(첫 조회 지연 없음)" % 800}[label],
           {"label": label, "r3": {"nearest": r3["nearest"], "pano": r3["pano"], "len": len(r3["nearest"]), "vp": r3["vp"]}, "exp": exp_bearing})
        ctx.close()

    # ── UI 연결 — 매물분석 `건물` 탭(사직동 1041 · 사직동 98-8) · 매물관리 `매물 상세` ──
    import urllib.request

    def _ctx(width=1440, height=900):
        c = browser.new_context(viewport={"width": width, "height": height}, locale="ko-KR")
        if TOKEN:
            c.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        c.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_manager_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){} window.__rv94Pano={lat:35.196250,lng:129.064500};")
        return c

    def _ui_case(browser, addr, want_road_addr_query, geo_pt, pano_pt, center_pt, want_via_pano, click_js, wait_ms, read_extra_js=""):
        ctx = _ctx(); page = ctx.new_page()
        console, errs = [], []
        page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
        page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
        page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
        page.goto(BASE + "/map?addr=" + urllib.parse.quote(addr), wait_until="domcontentloaded")
        wait_lookup(page); page.wait_for_timeout(700)
        page.evaluate(SHIM92)
        page.evaluate("""(cfg) => {
          const R = window.__RV;
          R.reset({ pano: cfg.pano, geoResult: cfg.geo, geoDelay: 20, initDelay: 90 });
          R.resolve = function (lat, lng) {
            if (__RV_DIST(lat, lng, cfg.geo.lat, cfg.geo.lng) < 30) return cfg.viaPano;
            if (__RV_DIST(lat, lng, cfg.center.lat, cfg.center.lng) < 30) return 'panoCenter';
            return null;
          };
          window.__rvT0 = Date.now();
        }""", {"pano": pano_pt, "geo": geo_pt, "center": center_pt, "viaPano": want_via_pano})
        page.evaluate(click_js)
        page.wait_for_timeout(wait_ms)
        res = page.evaluate("""(extra) => {
          const R = window.__RV; const rv = R.rv; const p = appState.customParcel || {};
          const mini = document.querySelector('.rv-mini');
          const out = { nearest: R.nearest.map(x => ({ lat: x.lat, lng: x.lng, radius: x.radius })), panos: R.panos,
            setVps: R.setVps, geo: R.geo.map(g => g.addr), vp: rv ? rv.vp : null, roadAddr: p.roadAddr || '',
            mini: mini ? { w: Math.round(mini.getBoundingClientRect().width), h: Math.round(mini.getBoundingClientRect().height),
              cone: (mini.querySelector('.rv-mini-cone') || { style: {} }).style.transform || '', pin: mini.querySelectorAll('.rv-mini-pin').length } : null,
            errs: window.__rvErr || [] };
          if (extra) out.extra = eval(extra)(R, rv, p);
          return out;
        }""", read_extra_js or "")
        ctx.close()
        return res, console, errs

    for aa, geo_pt, pano_pt in (
        ("부산광역시 동래구 사직동 1041", {"lat": 35.197400, "lng": 129.066200}, {"lat": 35.197450, "lng": 129.066500}),
        ("부산광역시 동래구 사직동 98-8", {"lat": 35.196300, "lng": 129.064600}, {"lat": 35.196250, "lng": 129.064500}),
    ):
        center_pt = {"lat": 35.197809, "lng": 129.067471} if "1041" in aa else {"lat": 35.196113, "lng": 129.064294}
        want_addr = "부산광역시 동래구 아시아드대로146번길 1" if "1041" in aa else "부산광역시 동래구 사직로 13"
        res, console, errs = _ui_case(browser, aa, want_addr, geo_pt, pano_pt, center_pt, "panoRoad",
                                      "() => { const el=document.querySelector('.d-tab[data-dtab=\\\"building\\\"]'); if (el) el.click(); }", 1700)
        sv = res["setVps"] or []
        exp = None
        try:
            # 실제 파노라마 좌표 → 대상(필지 중심) 방위각
            def _bearing(lat1, lng1, lat2, lng2):
                p1, p2 = math.radians(lat1), math.radians(lat2); dl = math.radians(lng2 - lng1)
                y = math.sin(dl) * math.cos(p2); x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
                return round(((math.degrees(math.atan2(y, x)) + 360) % 360) * 10) / 10
            exp = _bearing(pano_pt["lat"], pano_pt["lng"], center_pt["lat"], center_pt["lng"])
        except Exception:
            pass
        n0 = res["nearest"][0] if res["nearest"] else {}
        ok(want_addr in res["geo"] and len(res["nearest"]) == 1 and abs(n0.get("lat", 0) - geo_pt["lat"]) < 1e-6 and abs(n0.get("lng", 0) - geo_pt["lng"]) < 1e-6
           and n0.get("radius") == 90 and res["panos"] and res["panos"][0]["id"] == "panoRoad"
           and len(sv) >= 2 and all(x["beforeInit"] is False for x in sv) and all(x["tilt"] == 0 and x["zoom"] == 0 for x in sv)
           and all(abs(x["pan"] - exp) < 0.3 for x in sv) and res["vp"] and abs(res["vp"]["pan"] - exp) < 0.3
           and res["mini"] and res["mini"]["w"] == 118 and res["mini"]["h"] == 118 and res["mini"]["pin"] >= 1
           and res["mini"]["cone"] == "rotate(%sdeg)" % res["vp"]["pan"]
           and want_addr == res["roadAddr"].replace(" (사직동)", "")
           and not res["errs"] and not console and not errs,
           "매물분석 건물 탭 외관 로드뷰 (%s · +.92-1·2) 도로명주소 `%s` → Geocoder 좌표(반경 90m)에서 로드뷰 탐색(중심점 아님) · init 뒤 실제 파노라마 좌표 기준 방위각 %.1f°(tilt 0·zoom 0) · 미니맵 118×118 부채꼴 회전 · 기본 pan 덮어쓰기 뒤 재고정" % (aa, want_addr, exp or -1),
           {"res": {"nearest": res["nearest"], "geo": res["geo"], "panos": len(res["panos"]), "setVps": sv, "vp": res["vp"], "mini": res["mini"], "roadAddr": res["roadAddr"], "errs": res["errs"]}, "exp": exp, "console": console[:3], "errs": errs[:3]})

    # 매물관리 매물 상세 — 도로명주소가 있는 매물
    def api(method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(BASE + path, data=data, method=method,
                                     headers={"Content-Type": "application/json", "Cookie": "bibi_session=" + TOKEN})
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode())

    lid = None
    try:
        arr = api("GET", "/api/manager/listings").get("listings") or []
        found = [x for x in arr if x.get("title") == "T92 도로명 매물 사직동 98-8"]
        if found:
            lid = found[0]["id"]
        else:
            r = api("POST", "/api/manager/listings", {
                "title": "T92 도로명 매물 사직동 98-8", "status": "광고중", "deal_type": "월세", "prop_type": "상가",
                "address": "부산광역시 동래구 사직동 98-8", "road_address": "부산광역시 동래구 사직로 13",
                "lat": 35.196113, "lng": 129.064294, "price_man": 5000, "rent_man": 200,
                "floor": "1층", "total_floor": "4층", "area_exclusive_sqm": 132.5, "area_supply_sqm": 132.5, "area_land_sqm": 226.5,
            })
            lid = (r.get("listing") or r.get("item") or {}).get("id")
    except Exception as e:
        lid = None
    ok(bool(lid), "매물관리 검증용 매물 준비 (+.92-2) 도로명주소가 있는 매물(T92 도로명 매물 사직동 98-8)", {"lid": lid})

    if lid:
        ctx = _ctx(); page = ctx.new_page()
        console, errs = [], []
        page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
        page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
        page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
        page.goto(BASE + "/manager", wait_until="domcontentloaded")
        page.wait_for_timeout(2600)
        page.evaluate(SHIM92)
        geo_pt = {"lat": 35.196300, "lng": 129.064600}; pano_pt = {"lat": 35.196250, "lng": 129.064500}
        page.evaluate("""(cfg) => {
          const R = window.__RV;
          R.reset({ pano: cfg.pano, geoResult: cfg.geo, geoDelay: 20, initDelay: 90 });
          R.resolve = function (lat, lng) {
            if (__RV_DIST(lat, lng, cfg.geo.lat, cfg.geo.lng) < 30) return 'panoMgrRoad';
            if (__RV_DIST(lat, lng, 35.196113, 129.064294) < 30) return 'panoMgrCenter';
            return null;
          };
          window.__mgr = {};
        }""", {"pano": pano_pt, "geo": geo_pt})
        page.evaluate("(id) => openEditModal(id)", lid)
        page.wait_for_timeout(1900)
        mres = page.evaluate("""() => { const R = window.__RV; const rv = R.rv; const mini = document.getElementById('listingRoadviewMini');
          const mr = mini ? mini.getBoundingClientRect() : null;
          return { nearest: R.nearest.map(x => ({ lat: x.lat, lng: x.lng, radius: x.radius })), panos: R.panos, setVps: R.setVps,
            geo: R.geo.map(g => g.addr), vp: rv ? rv.vp : null,
            mini: mini ? { w: Math.round(mr.width), h: Math.round(mr.height), pin: mini.querySelectorAll('.rv-mini-pin').length,
              cone: (mini.querySelector('.rv-mini-cone') || { style: {} }).style.transform || '' } : null,
            ctrl: !!(typeof STATE !== 'undefined' && STATE._rvMini), errs: window.__rvErr || [] }; }""")
        def _bearing(lat1, lng1, lat2, lng2):
            p1, p2 = math.radians(lat1), math.radians(lat2); dl = math.radians(lng2 - lng1)
            y = math.sin(dl) * math.cos(p2); x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
            return round(((math.degrees(math.atan2(y, x)) + 360) % 360) * 10) / 10
        exp = _bearing(pano_pt["lat"], pano_pt["lng"], 35.196113, 129.064294)
        sv = mres["setVps"] or []
        n0 = mres["nearest"][0] if mres["nearest"] else {}
        ok("부산광역시 동래구 사직로 13" in mres["geo"] and len(mres["nearest"]) == 1
           and abs(n0.get("lat", 0) - geo_pt["lat"]) < 1e-6 and abs(n0.get("lng", 0) - geo_pt["lng"]) < 1e-6 and n0.get("radius") == 90
           and mres["panos"] and mres["panos"][0]["id"] == "panoMgrRoad"
           and len(sv) >= 2 and all(x["beforeInit"] is False for x in sv) and all(x["tilt"] == 0 and x["zoom"] == 0 for x in sv)
           and all(abs(x["pan"] - exp) < 0.3 for x in sv) and mres["vp"] and abs(mres["vp"]["pan"] - exp) < 0.3
           and mres["mini"] and mres["mini"]["w"] == 148 and mres["mini"]["h"] == 148 and mres["mini"]["pin"] >= 1 and mres["ctrl"]
           and mres["mini"]["cone"] == "rotate(%sdeg)" % mres["vp"]["pan"] and not mres["errs"] and not console and not errs,
           "매물관리 매물 상세 외관 로드뷰 (사직동 98-8 · +.92-1·2) 매물 도로명주소 `부산광역시 동래구 사직로 13` → Geocoder 좌표(반경 90m)에서 로드뷰 탐색 · init 뒤 방위각 %.1f°(tilt 0·zoom 0) · 미니맵 148×148 카메라·부채꼴 동기화" % exp,
           {"mres": {"nearest": mres["nearest"], "geo": mres["geo"], "panos": len(mres["panos"]), "setVps": sv, "vp": mres["vp"], "mini": mres["mini"], "errs": mres["errs"]}, "exp": exp, "console": console[:3], "errs": errs[:3]})
        ctx.close()


def check_93(browser):
    """[2027.01.02.6] .93 — 1) 지도 클릭 필지 판정(브이월드 연속지적도 POINT 1순위 · 카카오 폴백) ·
    2) 외관 로드뷰 헤더 문구 삭제 · 3) 토지대장 보기 즉시 로딩 모달 ·
    4) 토지대장·공유지연명부 정부24 발급본 대조(바탕체·균등 8칸·중복 행 0·2칸 분리·행 잘림 0) ·
    5) 건축물대장 1·2쪽 줄바꿈 0건 · ※주차장 대/㎡."""
    import json
    from pathlib import Path as _Path
    ROOTP = _Path(__file__).resolve().parent.parent

    def _read(rel):
        return (ROOTP / rel).read_text(encoding="utf-8", errors="replace")

    AP = _read("app.py"); MAPJS = _read("map.js"); MGRJS = _read("manager.js"); MAPCSS = _read("map.css")
    IDX = _read("index.html"); MGRH = _read("manager.html"); ADMH = _read("admin.html"); DECK = _read("deck_ui.js")

    # ── (S2) 2) 외관 로드뷰 헤더 문구 삭제 — 전 파일 0건 ──
    phrase = "카카오 실시간 · 캡처·저장 없음"
    hits = []
    for f in list(ROOTP.glob("*.js")) + list(ROOTP.glob("*.html")) + list(ROOTP.glob("*.css")) + list((ROOTP / "modules").glob("*.js")):
        if phrase in f.read_text(encoding="utf-8", errors="replace"):
            hits.append(f.name)
    ok(not hits and "🛣️ 외관 로드뷰</div>" in MAPJS and "<label>🛣️ 외관 로드뷰</label>" in MGRH,
       "외관 로드뷰 헤더 문구 삭제 (+.93-2) — `카카오 실시간 · 캡처·저장 없음` 전 파일 0건 · 매물분석 건물 탭은 `🛣️ 외관 로드뷰`만 · 매물관리 매물 상세는 `<label>🛣️ 외관 로드뷰</label>`만",
       {"hits": hits})

    # ── (S1) 1) 서버 — 브이월드 연속지적도 POINT 1순위 · 카카오 coord2address 폴백 단일 헬퍼 ──
    i_res = AP.find("def _resolve_point_parcel(")
    seg = AP[i_res:i_res + 2600] if i_res >= 0 else ""
    ok(i_res >= 0 and "LP_PA_CBND_BUBUN" in AP and "geomFilter" in AP and 'geomFilter": f"POINT({lng} {lat})"' in AP
       and "PARCEL_POINT_TIMEOUT_SEC = 2.2" in AP and "_point_parcel_cache_put" in AP and "_point_parcel_cache_get" in AP
       and "_POINT_PARCEL_CACHE_MAX = 512" in AP and "vw = _vworld_parcel_at(lat, lng, host_url, timeout=timeout)" in seg
       and 0 <= seg.find("_vworld_parcel_at") < seg.find("_kakao_reverse_jibun")
       and "res = _resolve_point_parcel(lat, lng, request.host_url)" in AP and "parcel_source=" in AP
       and '"/api/quick_parcel"' in AP and "timeout=PARCEL_POLY_TIMEOUT_SEC" in AP,
       "지도 클릭 필지 판정 (+.93-1) 서버 — `_resolve_point_parcel` 단일 헬퍼: 브이월드 연속지적도 LP_PA_CBND_BUBUN geomFilter POINT(lng lat) 1순위(타임아웃 2.2초 · 좌표 캐시 512개·30일) → 키 없음/무응답/오류/0건일 때만 카카오 coord2address 폴백 · /api/quick_parcel 이 이 헬퍼를 쓰고 `parcel_source` 를 돌려준다",
       {"i_res": i_res, "segOrder": (seg.find("_vworld_parcel_at"), seg.find("_kakao_reverse_jibun"))})

    # ── (S3) 1) 클라이언트 — 클릭 → resolveMapClickParcel(브이월드 1순위 2.2초 → 카카오 폴백) ──
    ci = MAPJS.find('addListener(map, "click"')
    click_seg = MAPJS[ci:ci + 1800] if ci >= 0 else ""
    ok("resolveMapClickParcel(clickLat, clickLng, clickSeq)" in click_seg and "coord2Address" not in click_seg
       and "CLICK_PARCEL_TIMEOUT_MS = 2200" in MAPJS and "function fetchClickParcelVworld(" in MAPJS
       and "function kakaoClickParcelAddress(" in MAPJS and "_clickParcelCache" in MAPJS
       and "api/quick_parcel?lat=" in MAPJS,
       "지도 클릭 필지 판정 (+.93-1) 클라이언트 — 클릭 리스너가 카카오 coord2address 를 직접 부르지 않고 resolveMapClickParcel → /api/quick_parcel?lat&lng(2.2초 타임아웃) 1순위 → 실패·0건일 때만 카카오 폴백 · 같은 좌표(약 1m) 캐시",
       {"click": click_seg[:220]})

    # ── (S4) 3) 토지대장 즉시 로딩 모달 ──
    oi = MAPJS.find("async function openLedgerSummary(kind)")
    ols = MAPJS[oi:oi + 3600] if oi >= 0 else ""
    ok("function ledgerLandLoadingHtml(" in MAPJS and "let ledgerLandSeq = 0;" in MAPJS
       and 'openLedgerModal("land", ledgerLandLoadingHtml()' in ols
       and 0 <= ols.find('openLedgerModal("land", ledgerLandLoadingHtml()') < ols.find("await ensureParcelTabsLoaded")
       and ols.count("if (seq !== ledgerLandSeq) return;") >= 2 and "ledgerLandSeq += 1;" in MAPJS
       and 'tokyo' not in ols,
       "토지대장 보기 즉시 로딩 (+.93-3) — 클릭 즉시 `openLedgerModal(\"land\", ledgerLandLoadingHtml())`(불러오는 중…) → 그 다음 ensureParcelTabsLoaded·ensureLandPlan → ledgerLandSeq 시퀀스 가드(두 번째 클릭·팝업 닫기·다른 필지 덮어쓰기 방지)",
       {"ols": ols[:220]})

    # ── (S5) 4) 토지대장·공유지연명부 서식(정적) ──
    # [2027.01.02.8] .95 1번 — 실제 정부24 발급본은 고딕 계열(.93 바탕체는 오판) + `용도지역 등` 칸을 14.2% 로 넓힘(7칸 9.9%). check_95 가 상세 실측.
    ok('font-family: "Gulim", "굴림", "Dotum", "돋움", "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", "Pretendard Variable", Pretendard, var(--font-sans), sans-serif !important' in MAPCSS
       and 'font-family: "Batang", "바탕", "Noto Serif KR", "NanumMyeongjo", "Nanum Myeongjo", "AppleMyungjo", "Noto Serif CJK KR", "Source Han Serif K", serif !important' not in MAPCSS
       and "ledgerCols([16.5, 9.9, 9.9, 9.9, 9.9, 9.9, 9.9, 9.9, 14.2])" in MAPJS
       and 'ledgerCols([6.1, 9.3, 31.5, 11.2, 26.4, 15.5])' in MAPJS
       and 'ledgerCols([9.1, 26.5, 12.6, 16.4, 14.4, 21])' in MAPJS and 'ledgerCols([8, 11.2, 13.2, 49.9, 17.7])' in MAPJS
       and 'return "정부24 확인";' in MAPJS and 'ledgerPnuDashed' in MAPJS and 'ledgerPaperSizeHtml("270㎜×190㎜' not in MAPJS
       and "rowPair(1)" not in MAPJS and "srcRows[0]" in MAPJS,
       "토지대장·공유지연명부 (+.93-4·.95-1) 정적 — 정부24 발급본과 같은 고딕 계열 글꼴 · 개별공시지가 라벨 16.5% + 날짜·금액 7칸(9.9%) + 용도지역 등 14.2%% · 상단 띠/표 발급본 비율 · 소유자 대표 1행+`--- 이하 여백 ---` · 공유지연명부 상단 2줄 띠(6칸)·표 5칸(주소 | 등록번호·성명 분리) · 지분 `정부24 확인` · 고유번호 `2626010900-10098-0008` · 270㎜ 인쇄 사양 줄 0",
       {})

    # ── (S6) 5) 건축물대장 1·2쪽 정적 ──
    ok("ledgerColsN(120)" in MAPJS and 'ledgerCols([14, 14, 28, 26, 18])' in MAPJS and 'const cols = [31, 38, 12, 19];' in MAPJS
       and "ledger-pk-ph" in MAPJS and "ledger-pk-exempt" in MAPJS and "parkNote" not in MAPJS
       and "ledger-bld-foot-row" in MAPJS
       and "ledger-bld-split { grid-template-columns: minmax(0, 336fr) minmax(0, 387fr); }" in MAPCSS
       and "#ledgerModal .ledger-sheet.ledger-bldg table.ledger-form th, #ledgerModal .ledger-sheet.ledger-bldg table.ledger-form td.ledger-rh { white-space: nowrap; }" in MAPCSS
       and "ledgerCols([27, 73])" in MAPJS and "ledgerCols([42, 58])" in MAPJS,
       "건축물대장 (+.93-5) 정적 — 1·2쪽 머리글 nowrap · 1쪽 120칸 격자(발급본 비율) · 건축물 현황 용도는 전체 용도명(etcPurps) · 건축물 현황|소유자 현황 336:387 · ※주차장 자주식·기계식·전기차 × 옥내·옥외·인근·면제 `대/㎡` 배치(요약 줄 삭제) · 1쪽 하단 각주+297㎜",
       {})

    def _ctx():
        c = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
        if TOKEN:
            c.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        c.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
        return c

    console, errs = [], []
    ctx = _ctx(); page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 98-8"), wait_until="domcontentloaded")
    wait_lookup(page); page.wait_for_timeout(700)

    # ── (B1) 1) 지도 클릭 판정 단위(실브라우저 JS 엔진 · 가짜 SDK/라우트) ──
    VW_9339 = {"ok": True, "address": "부산광역시 동래구 사직동 93-39", "jibun": "93-39", "pnu": "2626010900100930039",
               "polygons": [], "parcel_source": "vworld", "lat": 35.1951234, "lng": 129.0645678}
    page.route("**/api/quick_parcel**", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(VW_9339, ensure_ascii=False)))
    u1 = page.evaluate("""async () => {
      window.__kakaoCalls = [];
      window.kakao = window.kakao || {}; window.kakao.maps = window.kakao.maps || {};
      window.kakao.maps.services = { Status: { OK: 'OK' } };
      kakaoState.geocoder = { coord2Address: function (x, y, cb) { window.__kakaoCalls.push([x, y]); cb([{ address: { address_name: '부산광역시 동래구 사직동 93-6' } }], 'OK'); } };
      for (const k of Object.keys(_clickParcelCache)) delete _clickParcelCache[k];
      _clickParcelSeq += 5;
      const r = await resolveMapClickParcel(35.1951234, 129.0645678, _clickParcelSeq);
      const r2 = await resolveMapClickParcel(35.1951234, 129.0645678, _clickParcelSeq);
      return { r: r, r2: r2, kakaoCalls: window.__kakaoCalls.length, seq: _clickParcelSeq };
    }""")
    ok(u1["r"] and u1["r"]["source"] == "vworld" and u1["r"]["address"] == "부산광역시 동래구 사직동 93-39"
       and u1["r"]["pnu"] == "2626010900100930039" and u1["kakaoCalls"] == 0 and u1["r2"] and u1["r2"]["address"] == u1["r"]["address"],
       "지도 클릭 판정 단위 (+.93-1) 브이월드 1순위 — 클릭 좌표가 사직동 93-39 폴리곤에 들어가면 카카오 coord2address 를 부르지 않고(0회) `93-39`(PNU 2626010900100930039)를 선택 · 같은 좌표 재클릭은 캐시 재사용",
       u1)

    # 브이월드 응답 없음(빈 응답)·오류 → 카카오 coord2address 폴백(대표 지번 93-6)
    page.unroute("**/api/quick_parcel**")
    page.route("**/api/quick_parcel**", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": "", "jibun": "", "pnu": "", "polygons": [], "parcel_source": ""})))
    u2 = page.evaluate("""async () => {
      window.__kakaoCalls = [];
      const r = await resolveMapClickParcel(35.1954321, 129.0649876, _clickParcelSeq);
      return { r: r, kakaoCalls: window.__kakaoCalls.length };
    }""")
    page.unroute("**/api/quick_parcel**")
    page.route("**/api/quick_parcel**", lambda r: r.abort())
    u3 = page.evaluate("""async () => {
      window.__kakaoCalls = [];
      const r = await resolveMapClickParcel(35.1955555, 129.0651111, _clickParcelSeq);
      return { r: r, kakaoCalls: window.__kakaoCalls.length };
    }""")
    page.unroute("**/api/quick_parcel**")
    ok(u2["r"] and u2["r"]["source"] == "kakao" and u2["r"]["address"] == "부산광역시 동래구 사직동 93-6" and u2["kakaoCalls"] == 1
       and u3["r"] and u3["r"]["source"] == "kakao" and u3["r"]["address"] == "부산광역시 동래구 사직동 93-6" and u3["kakaoCalls"] == 1,
       "지도 클릭 판정 단위 (+.93-1) 브이월드 폴백 — 응답 0건일 때와 연결 오류일 때만 카카오 coord2address(1회)로 폴백해 대표 지번 `93-6` 반환",
       {"u2": u2, "u3": u3})

    # ── (B2) 3) 토지대장 보기 즉시 로딩 모달 ──
    page.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"land\"]'); if (el) el.click(); }")
    page.wait_for_selector("#btnLandLedgerSummary", timeout=20000)
    page.wait_for_timeout(600)
    imm = page.evaluate("""() => {
      const btn = document.getElementById('btnLandLedgerSummary'); if (!btn) return {noBtn: true};
      btn.click();
      const m = document.getElementById('ledgerModal'); const b = document.getElementById('ledgerModalBody');
      return { open: m.classList.contains('open'), loading: !!(b && b.querySelector('#ledgerLandLoading')),
        txt: b ? (b.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80) : '' };
    }""")
    ok(imm.get("open") and imm.get("loading") and "불러오는 중" in imm.get("txt", ""),
       "토지대장 보기 즉시 로딩 (+.93-3) — `토지대장 보기`를 누른 그 순간 팝업이 열리고 `토지대장을 불러오는 중…` 로딩 화면이 먼저 보인다(첫 클릭 무반응 0)",
       imm)
    # 닫으면 늦게 온 응답이 다시 열지 않는다(시퀀스 가드)
    race = page.evaluate("""async () => {
      const orig = window.ensureParcelTabsLoaded;
      window.ensureParcelTabsLoaded = () => new Promise(r => setTimeout(r, 900));
      const p = appState.customParcel; const saved = { lazy: p.lazyMode, loaded: p._tabLoaded };
      try {
        closeLedgerModal();
        p._tabLoaded = {}; p.lazyMode = true;
        openLedgerSummary('land');
        const mid = document.getElementById('ledgerModal').classList.contains('open');
        closeLedgerModal();
        await new Promise(r => setTimeout(r, 1300));
        const after = document.getElementById('ledgerModal').classList.contains('open');
        return { mid: mid, after: after, sheet: !!document.querySelector('#ledgerSheet') };
      } finally { window.ensureParcelTabsLoaded = orig; p.lazyMode = saved.lazy; p._tabLoaded = saved.loaded; }
    }""")
    ok(race.get("mid") is True and race.get("after") is False and race.get("sheet") is False,
       "토지대장 보기 시퀀스 가드 (+.93-3) — 로딩 도중 팝업을 닫으면 늦게 도착한 응답이 팝업을 다시 열지 않는다(ledgerLandSeq)",
       race)

    # ── (B3) 4) 토지대장 [별지 제63호서식] — 실제 정부24 발급본 대조 ──
    OWN98 = {"available": True, "pnu": "2626010900100980008", "source": "VWorld 국가중점 API getPossessionAttr (국토교통부 토지소유정보)",
             "소유구분": "개인", "소유권변동일자": "1977-11-01", "소유권변동원인": "소유권이전", "공유인수": "1", "공유인수합계": 2,
             "거주지구분": "읍면동내", "국가기관구분": "구분없음", "지목": "대", "면적": "", "대장구분": "토지대장", "기준일": "2026-10-20",
             "is_public": False, "owner_class": "private", "owner_label": "개인 · 사유지", "row_count": 2,
             "rows": [{"소유구분": "개인", "소유권변동일자": "1977-11-01", "소유권변동원인": "소유권이전", "공유인수": "1", "거주지구분": "읍면동내",
                       "국가기관구분": "구분없음", "공유인일련번호": "000001", "지목": "대", "면적": "", "대장구분": "토지대장", "기준일": "2026-10-20"},
                      {"소유구분": "개인", "소유권변동일자": "1977-11-01", "소유권변동원인": "소유권이전", "공유인수": "1", "거주지구분": "읍면동내",
                       "국가기관구분": "구분없음", "공유인일련번호": "000002", "지목": "대", "면적": "", "대장구분": "토지대장", "기준일": "2026-10-20"}]}
    page.evaluate("(o) => { appState.customParcel.landOwnership = o; }", OWN98)
    page.evaluate("() => openLedgerSummary('land')")
    page.wait_for_function("() => { const b=document.getElementById('ledgerModalBody'); return !!(b && b.querySelector('#ledgerSheet') && b.querySelector('#ledgerShareSheet')); }", timeout=30000)
    page.wait_for_timeout(400)
    ln = page.evaluate(r"""() => {
      const s = document.getElementById('ledgerSheet'); if (!s) return {};
      const cs = getComputedStyle(s); const td = s.querySelector('td');
      const lineCount = el => { const r = document.createRange(); r.selectNodeContents(el); const seen = {}; let n = 0;
        for (const rc of r.getClientRects()) { if (rc.width < 1 || rc.height < 1) continue; const k = Math.round(rc.top / 4); if (!seen[k]) { seen[k] = 1; n++; } }
        return Math.max(1, n); };
      const dates = [...s.querySelectorAll('.ledger-jiga-date')].filter(x => x.innerText.trim());
      const grades = [...s.querySelectorAll('.ledger-jiga-grade')];
      const rows = [...s.querySelectorAll('.ledger-land-price tbody tr')];
      const w2 = [...rows[1].children].slice(1).map(c => Math.round(c.getBoundingClientRect().width));
      const txt = s.innerText.replace(/\s+/g, ' ');
      const ownerTd = s.querySelector('.ledger-land-main tbody td.ledger-land-owner-cell');
      return { font: cs.fontFamily, tdFont: td ? getComputedStyle(td).fontFamily : '',
        dateLines: dates.map(d => lineCount(d)), dateTexts: dates.map(d => d.innerText.trim()), dateW: dates.map(d => Math.round(d.getBoundingClientRect().width)),
        gradeN: grades.length, gradeCols: rows[1].children.length, w2: w2, widthSpread: Math.max(...w2) - Math.min(...w2),
        dupDate: (txt.match(/1977년 11월 01일/g) || []).length, dupCause: (txt.match(/소유권이전/g) || []).length,
        yeobaek: (txt.match(/이하 여백/g) || []).length, paper: s.querySelectorAll('.ledger-paper-size').length,
        has270: txt.includes('270㎜') || txt.includes('270mm'), pnu: txt.includes('2626010900-10098-0008'),
        beego: /비 고\s*발 급 자/.test(txt) || txt.includes('비 고 -'), mainRows: s.querySelectorAll('.ledger-land-main tbody tr').length,
        ownerLines: ownerTd ? lineCount(ownerTd) : 0, over: s.scrollWidth - s.clientWidth, overY: s.scrollHeight - s.clientHeight,
        zoneW: Math.round((s.querySelector('.ledger-land-zone-h') || { getBoundingClientRect: () => ({ width: 0 }) }).getBoundingClientRect().width),
        tableW: Math.round(s.querySelector('.ledger-land-price').getBoundingClientRect().width) };
    }""")
    # [2027.01.02.8] .95 1번 — 실제 정부24 발급본 대조 결과 토지대장·공유지연명부는 고딕 계열(굴림·돋움·맑은 고딕)
    fok = ("Gulim" in ln.get("font", "")) and ("돋움" in ln.get("font", "")) and ("Batang" not in ln.get("font", "")) and ("serif" in ln.get("font", ""))
    ok(fok and ("Gulim" in ln.get("tdFont", "")) and ("Batang" not in ln.get("tdFont", "")),
       "토지대장 (+.93-4-1·.95-1) 글꼴 — 정부24 발급본과 같은 고딕 계열(Gulim·돋움·맑은 고딕 · 바탕체 아님) 적용(CSS `ledger-land` 전체)",
       {"font": ln.get("font"), "tdFont": ln.get("tdFont")})
    ok(len(ln.get("dateLines", [])) >= 5 and all(n == 1 for n in ln.get("dateLines", [])) and all("년" in t and "월 01일" in t for t in ln.get("dateTexts", [])),
       "토지대장 (+.93-4-3) 개별공시지가 기준일 %d칸 모두 한 줄(`2026년 01월 01일`) — `2022년 0 / 1월 01일` 처럼 날짜가 쪼개지지 않음" % len(ln.get("dateLines", [])),
       {"dateLines": ln.get("dateLines"), "dateTexts": ln.get("dateTexts")})
    # [2027.01.02.8] .95 1번 — 날짜·금액 7칸은 같은 너비(편차 ≤2px), `용도지역 등` 칸은 그보다 1.35배 이상 넓게(긴 용도지역 문구 대비)
    dw = ln.get("dateW") or [0]
    dspread = (max(dw) - min(dw)) if dw else 99
    ok(ln.get("gradeN") == 8 and ln.get("gradeCols") == 9 and dspread <= 2 and ln.get("zoneW", 0) >= dw[0] * 1.35,
       "토지대장 (+.93-4-3·.95-1) 공시지가 격자 — 날짜·금액 7칸 같은 너비(편차 %dpx · %dpx) · `용도지역 등` 칸은 더 넓게(%dpx, 날짜 칸의 %.2f배) — 긴 용도지역·다른 법령 문구를 담아도 값 행이 폭주하지 않게" % (dspread, dw[0], ln.get("zoneW", 0), ln.get("zoneW", 0) / max(1, dw[0])),
       {"gradeN": ln.get("gradeN"), "gradeCols": ln.get("gradeCols"), "w2": ln.get("w2"), "zoneW": ln.get("zoneW"), "dateW": dw})
    ok(ln.get("dupDate") == 1 and ln.get("dupCause") == 1 and ln.get("yeobaek", 0) >= 1 and ln.get("mainRows") == 4,
       "토지대장 (+.93-4-4) 소유자 칸 — `1977년 11월 01일 / 소유권이전` 대표 1행만(중복 행 0) + `--- 이하 여백 ---` · 토지표시/소유자 4줄",
       {"dupDate": ln.get("dupDate"), "dupCause": ln.get("dupCause"), "yeobaek": ln.get("yeobaek"), "mainRows": ln.get("mainRows")})
    ok(ln.get("paper") == 0 and not ln.get("has270") and ln.get("pnu") and ln.get("beego") is True and ln.get("over", 9) <= 1 and ln.get("overY", 9) <= 2,
       "토지대장 (+.93-4-2·6) 상단 고유번호 `2626010900-10098-0008` · 비고 칸 비움(기준일 밑줄깨짐 0) · 하단 270㎜ 인쇄 사양 줄 0 · A4 가로 넘침 0",
       {"paper": ln.get("paper"), "has270": ln.get("has270"), "pnu": ln.get("pnu"), "over": ln.get("over"), "overY": ln.get("overY")})

    # ── (B4) 4) 공유지연명부 [별지 제65호서식] ──
    sh = page.evaluate(r"""() => {
      const s = document.getElementById('ledgerShareSheet'); if (!s) return {none: true};
      const head = s.querySelector('.ledger-share-head');
      const headRows = head ? [...head.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(c => c.innerText.replace(/\s+/g, ' ').trim() + '|' + c.colSpan + '|' + c.rowSpan)) : [];
      const thead = s.querySelector('.ledger-share-tbl thead').innerText.replace(/\s+/g, ' ');
      const ths = [...s.querySelectorAll('.ledger-share-tbl thead th')].map(th => th.innerText.replace(/\s+/g, ' ').trim());
      const tds = [...s.querySelectorAll('.ledger-share-tbl tbody td')];
      const clipped = tds.filter(td => td.scrollHeight > td.clientHeight + 1).map(td => td.innerText.trim().slice(0, 16) + ':' + td.scrollHeight + '>' + td.clientHeight);
      const overW = tds.filter(td => td.scrollWidth > td.clientWidth + 1).map(td => td.innerText.trim().slice(0, 16));
      const txt = s.innerText.replace(/\s+/g, ' ');
      const pair1 = [...s.querySelectorAll('.ledger-share-tbl tbody tr')].slice(0, 2).map(tr => tr.innerText.replace(/\s+/g, ' ').trim());
      const ratioCells = tds.filter(td => /정부24 확인/.test(td.innerText)).length;
      const cols = [...s.querySelectorAll('.ledger-share-tbl col')].map(c => c.style.width);
      const body = s.querySelector('.ledger-share-tbl tbody');
      return { headRows: headRows, title: ((s.querySelector('.ledger-doc-title') || {}).innerText || '').replace(/\s+/g, ''),
        thead: thead, ths: ths, clipped: clipped.slice(0, 8), overW: overW.slice(0, 8), ratio: ratioCells, pair1: pair1,
        yeobaek: txt.includes('--- 이하 여백 ---'), pnu: txt.includes('2626010900-10098-0008'), cols: cols,
        hasGijun: txt.includes('기 준 일') || txt.includes('기준일'), over: s.scrollWidth - s.clientWidth, overY: s.scrollHeight - s.clientHeight,
        font: getComputedStyle(s).fontFamily };
    }""")
    ok(sh.get("title") == "공유지연명부" and len(sh.get("headRows", [])) == 2
       and any(x[0].startswith("고유번호") and any("2626010900-10098-0008" in c for c in x) and any("공유지연명부" in c.replace(" ", "") for c in x) for x in sh.get("headRows", []))
       and any("장 번 호" in " ".join(x) for x in sh.get("headRows", []))
       and any(x[0].startswith("토지소재") and any("지 번" in c for c in x) and any("비 고" in c for c in x) for x in sh.get("headRows", [])),
       "공유지연명부 (+.93-4-5) 상단 2줄 띠 — `고유번호 | 2626010900-10098-0008 | 공유지연명부 | 장번호 | -` / `토지소재 | 부산광역시 동래구 사직동 | 지번 | 98-8 | 비고 | -` · 3줄 밀리던 기준일 줄 제거",
       {"headRows": sh.get("headRows"), "title": sh.get("title")})
    ok("소 유 자" in sh.get("thead", "") and "주 소" in sh.get("thead", "") and "등록번호" in sh.get("thead", "") and "성명 또는 명칭" in sh.get("thead", "")
       and "소유권 지분" in sh.get("thead", "") and "변동일자" in sh.get("thead", "") and "변동원인" in sh.get("thead", ""),
       "공유지연명부 (+.93-4-5) 소유자 칸이 `주소` 칸과 `등록번호 / 성명 또는 명칭` 칸 2칸으로 분리 · 순번·변동일자/변동원인·소유권 지분 헤더",
       {"thead": sh.get("thead")})
    ok(not sh.get("clipped") and not sh.get("overW") and sh.get("ratio") == 2 and sh.get("yeobaek") and sh.get("pnu") and not sh.get("hasGijun")
       and sh.get("over", 9) <= 1 and sh.get("overY", 9) <= 2,
       "공유지연명부 (+.93-4-5) 행 잘림 0(글씨가 테두리에 안 잘림) · 가로 넘침 0 · 소유권 지분 2칸 `정부24 확인`(공개 API에 지분 값 없음 — 지어내지 않음) · `--- 이하 여백 ---` · 고유번호",
       {"clipped": sh.get("clipped"), "overW": sh.get("overW"), "ratio": sh.get("ratio"), "yeobaek": sh.get("yeobaek"), "cols": sh.get("cols")})

    # ── (B5) 5) 건축물대장 1·2쪽 — 줄바꿈 0 · 테두리 잘림 0 ──
    page.evaluate("() => closeLedgerModal()")
    page.wait_for_timeout(200)
    page.evaluate("() => openLedgerSummary('building')")
    page.wait_for_function("() => { const b=document.getElementById('ledgerModalBody'); return !!(b && b.querySelector('#ledgerSourceNote')); }", timeout=40000)
    page.wait_for_timeout(400)
    bd = page.evaluate(r"""() => {
      const sheets = [...document.querySelectorAll('#ledgerModalBody .ledger-sheet.ledger-bldg')];
      const lineCount = el => { const r = document.createRange(); r.selectNodeContents(el); const seen = {}; let n = 0;
        for (const rc of r.getClientRects()) { if (rc.width < 1 || rc.height < 1) continue; const k = Math.round(rc.top / 4); if (!seen[k]) { seen[k] = 1; n++; } }
        return Math.max(1, n); };
      const pick = (sh, sel, label) => {
        const el = [...sh.querySelectorAll(sel)].find(x => x.innerText.replace(/\s+/g, ' ').trim() === label);
        if (!el) return { lb: label, missing: true };
        return { lb: label, lines: lineCount(el), over: el.scrollWidth - el.clientWidth, ws: getComputedStyle(el).whiteSpace };
      };
      const s1 = sheets[0], s2 = sheets[1];
      const out = { n: sheets.length };
      out.p1 = {
        heads: ['호수/가구수/세대수', '용적률 산정용 연면적', '※공개 공지·공간 면적', '부속건축물', '층수', '주구조', '주용도', '건축면적'].map(l => pick(s1, 'table.ledger-bld-head th', l)),
        ownerHeads: ['주소', '소유권 지분', '변동일 변동원인'].map(l => pick(s1, '.ledger-ownerh-tbl thead th', l)),
        floorRows: [...s1.querySelectorAll('.ledger-floor-tbl tbody tr')].map(tr => tr.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 4),
        foot: s1.querySelectorAll('.ledger-form-note').length + '/' + s1.querySelectorAll('.ledger-paper-size').length
      };
      const ch = [...s1.querySelectorAll('td')].find(td => /지하: 1층, 지상: 3층/.test(td.innerText));
      out.chung = ch ? { lines: lineCount(ch), text: ch.innerText.trim(), over: ch.scrollWidth - ch.clientWidth } : null;
      out.p2 = {
        heads: ['호수/가구수/세대수', '도로명주소', '지번', '지번 관련 주소'].map(l => pick(s2, 'table.ledger-bld-head th', l)),
        permit: ['허가일', '착공일', '사용승인일'].map(l => pick(s2, '.ledger-permit-tbl td.ledger-rh', l)),
        permitVals: [...s2.querySelectorAll('.ledger-permit-tbl tbody td')].map(td => ({ t: td.innerText.replace(/\s+/g, ' ').trim(), lines: lineCount(td) })),
        mgmt: ['종류', '점검유효기간'].map(l => pick(s2, '.ledger-mgmt-tbl th', l)),
        parkRows: [...s2.querySelectorAll('.ledger-park-tbl tbody tr')].map(tr => tr.innerText.replace(/\s+/g, ' ').trim()),
        parkPh: s2.querySelectorAll('.ledger-park-tbl .ledger-pk-ph').length,
        exempt: s2.querySelectorAll('.ledger-park-tbl .ledger-pk-exempt').length,
        summary: (s2.innerText || '').includes('주차대수')
      };
      const clipped = [];
      sheets.forEach(sh => sh.querySelectorAll('th,td').forEach(td => {
        if (td.scrollHeight > td.clientHeight + 1 || td.scrollWidth > td.clientWidth + 1)
          clipped.push(td.innerText.replace(/\s+/g, ' ').trim().slice(0, 22) + ':w' + td.scrollWidth + '/' + td.clientWidth + ' h' + td.scrollHeight + '/' + td.clientHeight);
      }));
      out.clipped = clipped.slice(0, 12);
      out.ov = sheets.map(sh => [sh.scrollWidth - sh.clientWidth, sh.scrollHeight - sh.clientHeight]);
      return out;
    }""")
    p1h = bd.get("p1", {}).get("heads", [])
    oh = bd.get("p1", {}).get("ownerHeads", [])
    p2h = bd.get("p2", {}).get("heads", [])
    perm = bd.get("p2", {}).get("permit", [])
    mg = bd.get("p2", {}).get("mgmt", [])
    one_line_ok = (all(not x.get("missing") and x.get("lines") == 1 and x.get("over", 9) <= 0 for x in p1h)
                   and all(not x.get("missing") and x.get("ws") == "nowrap" and x.get("over", 9) <= 0 for x in oh)
                   and all(not x.get("missing") and x.get("lines") == 1 and x.get("over", 9) <= 0 for x in p2h)
                   and all(not x.get("missing") and x.get("lines") == 1 and x.get("over", 9) <= 0 for x in perm)
                   and all(not x.get("missing") and x.get("lines") == 1 and x.get("over", 9) <= 0 for x in mg))
    ok(bd.get("n") == 2 and one_line_ok,
       "건축물대장 1·2쪽 (+.93-5-1·2) 머리글 한 줄 — `호수/가구수/세대수` · `용적률 산정용 연면적` · `부속건축물` · `소유권 지분` · `도로명주소` · `지번 관련 주소` · `사용승인일` · `점검유효기간` 모두 1줄(넘침 0)",
       {"p1": p1h, "owner": oh, "p2": p2h, "permit": perm, "mgmt": mg})
    ch = bd.get("chung") or {}
    pv = bd.get("p2", {}).get("permitVals", [])
    ok(ch.get("text") == "지하: 1층, 지상: 3층" and ch.get("lines") == 1 and ch.get("over", 9) <= 0
       and all(v.get("lines") == 1 for v in pv if v.get("t")),
       "건축물대장 1·2쪽 (+.93-5-1·2) 값 칸 한 줄 — `층수` `지하: 1층, 지상: 3층` 한 줄 · 허가일·사용승인일 한 줄",
       {"chung": ch, "permitVals": pv})
    fr = bd.get("p1", {}).get("floorRows", [])
    ok(len(fr) == 4 and fr[0] == "주1 지1 철근콘크리트구조 근린생활시설(소매점) 91"
       and fr[1] == "주1 1층 철근콘크리트구조 제2종근린생활시설(일반음식점) 134.08"
       and fr[2] == "주1 2층 철근콘크리트구조 제2종근린생활시설(사무소) 134.08"
       and bd.get("p1", {}).get("foot") == "1/1",
       "건축물대장 1쪽 (+.93-5-1) 건축물 현황 `용도` 칸 — 공식처럼 전체 용도명 `제2종근린생활시설(일반음식점)` · `근린생활시설(소매점)` · 하단 `※ 표시 항목` 각주 + `297㎜×210㎜` 한 줄",
       {"floorRows": fr, "foot": bd.get("p1", {}).get("foot")})
    pr = bd.get("p2", {}).get("parkRows", [])
    ok(len(pr) == 3 and pr[0].startswith("자주식 대 ㎡ 대 ㎡ 대 ㎡ 대") and pr[1].startswith("기계식") and pr[2].startswith("전기차")
       and bd.get("p2", {}).get("parkPh", 0) >= 6 and bd.get("p2", {}).get("exempt") == 1 and bd.get("p2", {}).get("summary") is False,
       "건축물대장 2쪽 (+.93-5-3) ※주차장 — `주차대수 0대` 요약 줄 삭제 · 자주식·기계식·전기차 × 옥내·옥외·인근·면제 각 칸 `대 / ㎡` 배치(면제는 합친 칸 `대`)",
       {"parkRows": pr, "ph": bd.get("p2", {}).get("parkPh"), "summary": bd.get("p2", {}).get("summary")})
    ok(not bd.get("clipped") and all(o[0] <= 1 and o[1] <= 2 for o in bd.get("ov", [[9, 9]])),
       "건축물대장 1·2쪽 (+.93-5-4) 공식 PDF 대조 — 모든 칸 테두리 잘림 0(넘친 칸 0) · 두 쪽 A4 가로(297:210) 넘침 0",
       {"clipped": bd.get("clipped"), "ov": bd.get("ov")})
    real_console = [c for c in console if "ERR_FAILED" not in c]
    ok(not real_console and not errs,
       "사직동 98-8 대장 검증 (+.93) JS 콘솔 오류 0 · 5xx 0 (폴백 시험의 의도적 연결 끊김 ERR_FAILED 제외)",
       {"console": real_console[:4], "errs": errs[:4]})
    ctx.close()


def check_94(browser):
    """[2027.01.02.7] .94 — 1) 지도 클릭 조회는 보던 축척(줌 레벨) 유지(검색창 조회만 500m 자동 맞춤) ·
    2) 매물분석·매물관리 첫 화면 다크모드 깜빡임(FOUC) 제거 — CSS 로드 전 테마 선적용 ·
    3) 외관 로드뷰 미니맵 — 핀+카메라 setBounds 자동 축소 · 축척 상한 · +/−버튼과 겹치지 않게 왼쪽 위 ·
    4) 건축물대장 1쪽 고유번호 칸 여유 + 용도 괄호 자연 줄바꿈(wbr+keep-all) ·
    5) 공유지연명부 동일 순번 최신 1행 정리 · 가로구역별 최고높이 칩 (기준 105m)/(최고 145m) 구분."""
    import re as _re
    from pathlib import Path as _Path
    ROOT = _Path(__file__).resolve().parent.parent

    def _read(rel):
        return (ROOT / rel).read_text(encoding="utf-8", errors="replace")

    AP = _read("app.py"); MAPJS = _read("map.js"); MGRJS = _read("manager.js"); EXT = _read("modules/exterior_roadview.js")
    MAPCSS = _read("map.css"); MGRCSS = _read("manager.css"); LANDJS = _read("modules/land_terms.js")
    IDX = _read("index.html"); MGRH = _read("manager.html")

    # ── (S1) 1) 지도 클릭 조회 축척 유지 — 정적 ──
    ok("let _lookupKeepZoom = null;" in MAPJS and "function lookupKeepZoomHeld()" in MAPJS
       and 'source: "map_click"' in MAPJS and 'hint.source === "map_click"' in MAPJS
       and 'async function _runAddressLookup(' in MAPJS and "_lookupKeepZoom = keepCtx;" in MAPJS
       and "if (_lookupKeepZoom === keepCtx) _lookupKeepZoom = null;" in MAPJS
       and "if (!lookupKeepZoomHeld()) {" in MAPJS and "if (lookupKeepZoomHeld()) {" in MAPJS
       and "if (lookupKeepZoomHeld()) return;" in MAPJS
       and "drawKakaoRadiusCircleOverlay(!lookupKeepZoomHeld())" in MAPJS,
       "지도 클릭 축척 유지 (+.94-1) 정적 — 클릭 리스너가 `source: \"map_click\"` 힌트로 조회하고, 그동안 applyQuickPreviewData·syncKakaoParcel·kakaoFitPolygonGentle·반경 원 맞춤이 줌을 바꾸지 않는다(폴리곤이 화면 밖일 때만 panTo)",
       {})

    # ── (S2) 2) 다크모드 깜빡임 제거 — CSS 로드 전 인라인 테마 선적용 ──
    def _pre_theme(h):
        css_at = h.find('rel="stylesheet"')
        sc = h.find('bibi_theme_v1')
        return {"css": css_at, "script": sc, "before": 0 <= sc < css_at if css_at >= 0 else False,
                "set": 'setAttribute("data-theme", t)' in h, "media": "prefers-color-scheme: dark" in h}
    pt_idx = _pre_theme(IDX); pt_mgr = _pre_theme(MGRH)
    ok(pt_idx["before"] and pt_mgr["before"] and pt_idx["set"] and pt_mgr["set"] and pt_idx["media"] and pt_mgr["media"]
       and ":root[data-theme=\"light\"] { color-scheme: light; }" in MAPCSS and ":root[data-theme=\"dark\"] { color-scheme: dark; }" in MAPCSS
       and 'html[data-theme="dark"] { color-scheme: dark; }' in MGRCSS and 'html[data-theme="light"] { color-scheme: light; }' in MGRCSS,
       "첫 화면 다크모드 깜빡임 (+.94-2) 정적 — index.html·manager.html 이 첫 CSS <link> 보다 먼저 인라인 스크립트로 localStorage.bibi_theme_v1 → html[data-theme] 즉시 적용 · color-scheme 도 테마 속성에 맞춤",
       {"idx": pt_idx, "mgr": pt_mgr})

    # ── (S3) 3) 미니맵 setBounds 자동 축소 · 위치 왼쪽 위 ──
    ok("MINI_FIT_PAD_PX = 14" in EXT and "MINI_MIN_LEVEL = 3" in EXT and "MINI_MAX_LEVEL = 6" in EXT
       and "new kakao.maps.LatLngBounds(" in EXT and "ctl.map.setBounds(b, MINI_FIT_PAD_PX, MINI_FIT_PAD_PX, MINI_FIT_PAD_PX, MINI_FIT_PAD_PX)" in EXT
       and "if (fk === ctl.fitKey) return;" in EXT and "ctl.fit();" in EXT and "ctl.camPos = p;" in EXT
       and ".rv-mini { position: absolute; left: 8px; top: 8px; width: 118px;" in MAPCSS
       and ".rv-mini { position: absolute; right:" not in MAPCSS
       and ".rv-mini { position: absolute; left: 10px; top: 10px; width: 148px;" in MGRCSS
       and ".rv-mini { position: absolute; right:" not in MGRCSS,
       "외관 로드뷰 미니맵 (+.94-3) 정적 — 빨간 핀+로드뷰 카메라를 모두 담는 LatLngBounds 를 여백 14px 로 setBounds(레벨 3~6 클램프 · 카메라 이동 때만 재맞춤) · 미니맵을 왼쪽 위로 옮겨 right 쪽 로드뷰 +/−·나침반 컨트롤을 가리지 않음",
       {})

    # ── (S4) 4) 건축물대장 1쪽 고유번호·용도 미세 보정 ──
    ok('["th", 7, "고유번호"]' in MAPJS and '"ledger-bld-valueno"' in MAPJS and 'class="ledger-floor-use"' in MAPJS
       and '.replace(/\\(/g, "<wbr>(")' in MAPJS
       and "td.ledger-bld-valueno { padding-right: 8px; white-space: nowrap; }" in MAPCSS
       and "td.ledger-floor-use { word-break: keep-all; overflow-wrap: normal; }" in MAPCSS
       and "td.ledger-bld-valueno .ledger-mono { letter-spacing: 0; }" in MAPCSS,
       "건축물대장 1쪽 미세 보정 (+.94-4) 정적 — 고유번호 라벨 칸 6→7칸(건물ID 값 31→30칸) · 값 칸 오른쪽 여백 8px·nowrap·자간 0 · 용도 칸은 괄호 앞 wbr + keep-all 로 `(사무소)` 가 쪼개지지 않게",
       {})

    # ── (S5) 5) 공유지연명부 중복 정리(서버·클라이언트) · 토지이용계획 높이 칩 구분 ──
    m_fn = _re.search(r"def _landown_latest_rows\(rows\):.*?\n    return out\n", AP, _re.S)
    srv_got = None
    if m_fn:
        ns = {"re": _re}
        exec(m_fn.group(0), ns)
        ser = ["000004", "000005", "000006", "000007"]
        test_rows = []
        for sn in ser:
            test_rows.append({"공유인일련번호": sn, "소유권변동일자": "2015-06-01", "소유권변동원인": "소유권이전", "기준일": "2015-06-01"})
            test_rows.append({"공유인일련번호": sn, "소유권변동일자": "2020-03-15", "소유권변동원인": "공유물분할", "기준일": "2026-10-20"})
        test_rows.reverse()  # 최신·과거 순서가 섞여도 최신 1행만
        srv_got = ns["_landown_latest_rows"](test_rows)
    ok(m_fn is not None and "landown:v3:" in AP and "rows = _landown_latest_rows(rows)" in AP
       and srv_got is not None and len(srv_got) == 4
       and sorted(x["공유인일련번호"] for x in srv_got) == ["000004", "000005", "000006", "000007"]
       and all(x["소유권변동일자"] == "2020-03-15" and x["소유권변동원인"] == "공유물분할" for x in srv_got)
       and "function landOwnShareRows(o)" in MAPJS and "function landOwnShareCount(o)" in MAPJS
       and "const rows = landOwnShareRows(o);" in MAPJS and "const cn = landOwnShareCount(o);" in MAPJS,
       "공유지연명부 중복 정리 (+.94-5) 서버·클라이언트 — 같은 공유인일련번호의 변동 이력(8행) 중 최신 변동 1행씩만 남겨 4명으로 정리(app.py `_landown_latest_rows` · 캐시 v2→v3 · 예전 캐시 응답도 map.js `landOwnShareRows` 가 같은 규칙으로 보정)",
       {"srv": srv_got})

    ok("function heightInfo(text)" in LANDJS and "function displayLabel(text)" in LANDJS
       and 'return hi.name + " (" + hi.kind + " " + hi.m + "m)";' in LANDJS
       and 'kind: (m[2].indexOf("기준") === 0 ? "기준" : "최고")' in LANDJS
       and 'typeof lt.displayLabel === "function") ? lt.displayLabel(raw) : label' in MAPJS
       and 'title = hi.name + " (" + hi.kind + " " + hi.m + "m)";' in LANDJS,
       "토지이용계획 높이 칩 (+.94-5) 정적 — LandTerms.heightInfo/displayLabel 단일 정의로 `(기준 105m)` / `(최고 145m)` 라벨·툴팁 제목·설명을 서로 다르게",
       {})

    # ══ 브라우저 실측 ══════════════════════════════════════════════════════
    FAKE_KAKAO_94 = r"""
(function () {
  if (window.__kakao94) return; window.__kakao94 = 1;
  window.__sbCalls = []; window.__sbLevelSeq = [];
  function LL(a, b) { this.a = Number(a); this.b = Number(b); }
  LL.prototype.getLat = function () { return this.a; }; LL.prototype.getLng = function () { return this.b; };
  function Bounds(sw, ne) { this.sw = sw; this.ne = ne; }
  Bounds.prototype.extend = function (ll) { this.sw = this.sw || new LL(ll.a, ll.b); this.ne = new LL(ll.a, ll.b); return this; };
  Bounds.prototype.contain = function (x) { if (x && x.a !== undefined) return x.a >= this.sw.a && x.a <= this.ne.a && x.b >= this.sw.b && x.b <= this.ne.b;
    return !!(x && x.sw && x.ne && x.sw.a >= this.sw.a && x.ne.a <= this.ne.a && x.sw.b >= this.sw.b && x.ne.b <= this.ne.b); };
  Bounds.prototype.getSouthWest = function () { return this.sw; }; Bounds.prototype.getNorthEast = function () { return this.ne; };
  function spanM(b) {
    var la = Math.abs(b.ne.a - b.sw.a) * 110540;
    var lo = Math.abs(b.ne.b - b.sw.b) * 111320 * Math.cos(((b.sw.a + b.ne.a) / 2) * Math.PI / 180);
    return Math.max(la, lo);
  }
  function levelForSpan(m) { return m <= 25 ? 1 : (m <= 60 ? 2 : (m <= 130 ? 3 : (m <= 1500 ? 4 : (m <= 3000 ? 5 : 6)))); }
  function KMap(el, opts) {
    opts = opts || {}; this.el = el; this.center = opts.center || new LL(35.196, 129.064); this.level = Number(opts.level || 3);
    this.overlays = []; this._ls = {};
    this.host = document.createElement('div'); this.host.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;';
    el.innerHTML = ''; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.appendChild(this.host); window.__kakaoMap = this;
  }
  KMap.prototype._size = function () { var w = this.el.clientWidth || 0, h = this.el.clientHeight || 0; return { w: w || 600, h: h || 300 }; };
  KMap.prototype.getLevel = function () { return this.level; };
  KMap.prototype.setLevel = function (l) { this.level = Number(l); this.redraw(); };
  KMap.prototype.getCenter = function () { return this.center; };
  KMap.prototype.setCenter = function (c) { this.center = c; this.redraw(); };
  KMap.prototype.panTo = function (c) { this.center = c; this.redraw(); };
  KMap.prototype.setBounds = function (b, p1, p2) {
    var pad = typeof p1 === 'number' ? p1 : 0;
    window.__sbCalls.push({ sw: b.sw && [b.sw.a, b.sw.b], ne: b.ne && [b.ne.a, b.ne.b], pad: pad, levelBefore: this.level });
    var lv = levelForSpan(spanM(b) + (b.ne.a === b.sw.a && b.ne.b === b.sw.b ? 0 : 0));
    this.level = lv; window.__sbLevelSeq.push(lv);
    if (b.sw && b.ne) this.center = new LL((b.sw.a + b.ne.a) / 2, (b.sw.b + b.ne.b) / 2);
    this.redraw();
  };
  KMap.prototype.getBounds = function () { var s = this._size(); return new Bounds(new LL(this.center.a - 0.002, this.center.b - 0.002), new LL(this.center.a + 0.002, this.center.b + 0.002)); };
  KMap.prototype.getProjection = function () { var s = this; return { containerPointFromCoords: function () { return { x: 10, y: 10 }; }, coordsFromContainerPoint: function () { return s.center; } }; };
  KMap.prototype.redraw = function () {};
  KMap.prototype.relayout = function () {}; KMap.prototype.addOverlayMapTypeId = function () {}; KMap.prototype.removeOverlayMapTypeId = function () {};
  KMap.prototype.setMapTypeId = function () {}; KMap.prototype.getNode = function () { return this.el; };
  function CO(o) { this.o = o || {}; this.pos = this.o.position || null; this.wrap = document.createElement('div'); this.wrap.style.position = 'absolute';
    if (this.o.content && this.o.content.nodeType) this.wrap.appendChild(this.o.content); else if (typeof this.o.content === 'string') this.wrap.innerHTML = this.o.content; }
  CO.prototype.setContent = function (c) { if (c && c.nodeType) this.wrap.appendChild(c); };
  CO.prototype.setPosition = function (p) { this.pos = p; this.__draw(); };
  CO.prototype.getPosition = function () { return this.pos; };
  CO.prototype.setZIndex = function () {}; CO.prototype.setMap = function (m) { this.map = m || null; if (m && m.host && this.wrap.parentNode !== m.host) m.host.appendChild(this.wrap); };
  CO.prototype.__draw = function () {};
  function Noop() {} ['setMap', 'setOptions', 'setRadius', 'setPosition', 'setPath', 'setVisible', 'setZIndex', 'setContent', 'relayout'].forEach(function (k) { Noop.prototype[k] = function () {}; });
  Noop.prototype.getBounds = function () { return new Bounds(new LL(35.19, 129.06), new LL(35.20, 129.07)); };
  function FRV(el) { this.el = el; this.pos = null; this.vp = { pan: 0, tilt: 0, zoom: 0 }; this._ls = {}; window.__rv94 = this; }
  FRV.prototype.getPosition = function () { return this.pos; };
  FRV.prototype.getViewpoint = function () { return this.vp; };
  FRV.prototype.setViewpoint = function (v) { this.vp = Object.assign({}, this.vp, v); fire(this, 'viewpoint_changed'); };
  FRV.prototype.setPanoId = function (id, pos) { var self = this; this.pos = pos; setTimeout(function () {
      self.pos = new LL(window.__rv94Pano.lat, window.__rv94Pano.lng); fire(self, 'position_changed'); fire(self, 'init'); }, 30); };
  FRV.prototype.relayout = function () {};
  function FRC() {}
  FRC.prototype.getNearestPanoId = function (p, r, cb) { setTimeout(function () { cb('pano94'); }, 5); };
  window.kakao = window.kakao || {}; var K = window.kakao.maps = window.kakao.maps || {};
  K.LatLng = LL; K.LatLngBounds = Bounds; K.Map = KMap; K.CustomOverlay = CO; K.Marker = Noop; K.Polygon = Noop; K.Circle = Noop;
  K.InfoWindow = Noop; K.Roadview = FRV; K.RoadviewClient = FRC;
  K.MapTypeId = { ROADMAP: 1, ROADVIEW: 2, HYBRID: 3, SKYVIEW: 4 };
  function fire(o, e, ev) { (o._ls[e] || []).forEach(function (f) { try { f(ev); } catch (err) {} }); }
  window.__fire = fire;
  K.event = { addListener: function (o, e, cb) { (o._ls = o._ls || {})[e] = ((o._ls || {})[e] || []).concat([cb]); }, removeListener: function () {}, trigger: function (o, e, ev) { fire(o, e, ev); } };
  K.services = { Status: { OK: 'OK', ZERO_RESULT: 'ZERO_RESULT', ERROR: 'ERROR' }, Geocoder: function () {} };
  K.services.Geocoder.prototype.addressSearch = function (a, cb) { cb([], 'ZERO_RESULT'); };
  K.load = function (cb) { try { cb(); } catch (e) {} };
})();
"""

    def _ctx(width=1440, height=900, kakao=True, theme=None, color_scheme=None):
        kw = {"viewport": {"width": width, "height": height}, "locale": "ko-KR"}
        if color_scheme:
            kw["color_scheme"] = color_scheme
        c = browser.new_context(**kw)
        if TOKEN:
            c.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        init = "try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_manager_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));"
        if theme:
            init += "localStorage.setItem('bibi_theme_v1',%s);" % json.dumps(theme)
        init += "}catch(e){}"
        c.add_init_script(init)
        if kakao:
            c.route("**/dapi.kakao.com/v2/maps/sdk.js**", lambda r: r.fulfill(status=200, content_type="application/javascript", body=FAKE_KAKAO_94, headers={"Access-Control-Allow-Origin": "*"}))
            def _cfg(route):
                try:
                    r = route.fetch(); j = r.json()
                except Exception:
                    j = {"ok": True}
                j["kakaoJsKey"] = "testjs"
                route.fulfill(status=200, content_type="application/json", body=json.dumps(j, ensure_ascii=False))
            c.route("**/api/config**", _cfg)
        return c

    # ── (B1) 1) 지도 클릭 → 조회 → 축척 유지 · 검색창 조회는 반경 500m 자동 맞춤 ──
    console, errs = [], []
    ctx = _ctx(); page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    PTS = {"1041": {"lat": 35.197809, "lng": 129.067471, "addr": "부산광역시 동래구 사직동 1041", "pnu": "2626010900101041000"},
           "98-8": {"lat": 35.196113, "lng": 129.064294, "addr": "부산광역시 동래구 사직동 98-8", "pnu": "2626010900100980008"}}
    def _qp(route):
        u = urllib.parse.unquote(route.request.url)
        if "lat=" in u:
            pt = PTS["1041"] if "35.1978" in u or "35.1977" in u else PTS["98-8"]
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": pt["addr"], "jibun": pt["addr"].split()[-1], "pnu": pt["pnu"], "polygons": [], "parcel_source": "vworld"}, ensure_ascii=False))
        else:
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": "", "jibun": "", "pnu": "", "polygons": []}, ensure_ascii=False))
    page.route("**/api/quick_parcel**", _qp)
    page.goto(BASE + "/map?addr=" + urllib.parse.quote(PTS["98-8"]["addr"]), wait_until="domcontentloaded")
    wait_lookup(page); page.wait_for_timeout(700)
    st0 = page.evaluate("""() => ({ active: !!(kakaoState.active && kakaoState.map), lv: kakaoState.map ? kakaoState.map.getLevel() : -1,
      zoom: (document.getElementById('zoomText') || {}).innerText || '', sb: (window.__sbCalls || []).length })""")
    # 확대 19(레벨 1)로 두고 옆 필지(1041)를 지도에서 직접 클릭
    page.evaluate("""() => { kakaoState.map.setLevel(1); updateZoomLabel(); window.__sbCalls.length = 0; window.__sbLevelSeq.length = 0; }""")
    before = page.evaluate("() => ({ lv: kakaoState.map.getLevel(), zoom: (document.getElementById('zoomText') || {}).innerText || '' })")
    page.evaluate("""() => { __fire(kakaoState.map, 'click', { latLng: new kakao.maps.LatLng(35.197809, 129.067471) }); }""")
    try:
        page.wait_for_function("() => (appState.customParcel || {}).jibun && String(appState.customParcel.jibun).indexOf('1041') >= 0 && document.querySelector('#searchForm button[type=submit]').textContent.trim() !== '조회 중'", timeout=60000)
    except Exception as e:
        pass
    page.wait_for_timeout(600)
    c1 = page.evaluate("""() => ({ jibun: (appState.customParcel || {}).jibun || '', lv: kakaoState.map.getLevel(),
      zoom: (document.getElementById('zoomText') || {}).innerText || '', sb: (window.__sbCalls || []).length,
      hold: (typeof lookupKeepZoomHeld === 'function') ? lookupKeepZoomHeld() : null })""")
    ok(st0["active"] and before["lv"] == 1 and before["zoom"] == "확대 19"
       and "1041" in c1["jibun"] and c1["lv"] == 1 and c1["zoom"] == "확대 19" and c1["sb"] == 0 and c1["hold"] is False,
       "지도 클릭 축척 유지 (+.94-1) 실브라우저 — 확대 19(레벨 1)에서 지도 클릭으로 옆 필지(사직동 1041) 조회: 선택은 1041 로 바뀌고 축척은 `확대 19` 그대로 · 반경 500m 원 맞춤(setBounds) 0회 · 클릭 조회가 끝나면 축척 유지 상태 해제",
       {"st0": st0, "before": before, "c1": c1, "console": console[:3]})
    # 연속 클릭: 98-8 을 지도에서 클릭 → 여전히 확대 19 · 정확히 98-8 선택
    page.evaluate("""() => { window.__sbCalls.length = 0; __fire(kakaoState.map, 'click', { latLng: new kakao.maps.LatLng(35.196113, 129.064294) }); }""")
    try:
        page.wait_for_function("() => (appState.customParcel || {}).jibun && String(appState.customParcel.jibun).indexOf('98-8') >= 0 && document.querySelector('#searchForm button[type=submit]').textContent.trim() !== '조회 중'", timeout=60000)
    except Exception as e:
        pass
    page.wait_for_timeout(600)
    c2 = page.evaluate("""() => ({ jibun: (appState.customParcel || {}).jibun || '', lv: kakaoState.map.getLevel(),
      zoom: (document.getElementById('zoomText') || {}).innerText || '', sb: (window.__sbCalls || []).length })""")
    ok("98-8" in c2["jibun"] and c2["lv"] == 1 and c2["zoom"] == "확대 19" and c2["sb"] == 0,
       "지도 클릭 축척 유지 (+.94-1) 연속 클릭 — 확대 19 에서 이어서 사직동 98-8 을 클릭해도 축척 `확대 19` 유지 · 정확히 98-8 선택 · setBounds 0회",
       c2)
    # 검색창 조회(지도 클릭 아님)는 예전처럼 반경 500m 원에 맞춤 — 1041 검색
    page.evaluate("""() => { const inp = document.getElementById('searchInput'); inp.value = '부산광역시 동래구 사직동 1041'; document.getElementById('searchForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }""")
    try:
        page.wait_for_function("() => (appState.customParcel || {}).jibun && String(appState.customParcel.jibun).indexOf('1041') >= 0 && document.querySelector('#searchForm button[type=submit]').textContent.trim() !== '조회 중'", timeout=60000)
    except Exception as e:
        pass
    page.wait_for_timeout(700)
    c3 = page.evaluate("""() => { updateZoomLabel(); return { jibun: (appState.customParcel || {}).jibun || '', lv: kakaoState.map.getLevel(),
      zoom: (document.getElementById('zoomText') || {}).innerText || '', sb: (window.__sbCalls || []).length }; }""")
    ok("1041" in c3["jibun"] and c3["sb"] >= 1 and c3["lv"] >= 3 and c3["zoom"] == "확대 %d" % (20 - c3["lv"]),
       "검색창 조회는 반경 500m 자동 맞춤 유지 (+.94-1) — 지도 클릭이 아닌 검색창 조회(사직동 1041)는 예전처럼 반경 500m 원에 맞춰 setBounds %d회로 확대 19 → %s 로 맞춘다" % (c3["sb"], c3["zoom"]),
       c3)
    ok(not console and not errs, "지도 클릭 축척 검증 (+.94-1) JS 콘솔 오류 0 · 5xx 0", {"console": console[:3], "errs": errs[:3]})
    ctx.close()

    # ── (B2) 2) 다크모드 깜빡임 — CSS 가 오기 전에 html[data-theme] 이 이미 정해져 있다 ──
    def _fouc(url, saved, os_scheme, want):
        c = _ctx(kakao=False, theme=saved, color_scheme=os_scheme)
        def _slow(route):
            time.sleep(0.6)
            try: route.continue_()
            except Exception: pass
        c.route("**/*.css*", _slow)
        pg = c.new_page()
        pg.goto(url, wait_until="commit")
        early = None
        for _ in range(12):
            try:
                v = pg.evaluate("() => ({ t: document.documentElement.getAttribute('data-theme'), css: [...document.styleSheets].length })")
                if v and v.get("t"):
                    early = v; break
            except Exception:
                pass
            pg.wait_for_timeout(50)
        pg.wait_for_timeout(900)
        late = pg.evaluate("() => ({ t: document.documentElement.getAttribute('data-theme'), cs: getComputedStyle(document.documentElement).colorScheme })")
        c.close()
        return early, late
    e_idx, l_idx = _fouc(BASE + "/map", "light", "dark", "light")
    e_mgr, l_mgr = _fouc(BASE + "/manager", "light", "dark", "light")
    e_idx2, l_idx2 = _fouc(BASE + "/map", "", "dark", "dark")
    ok(e_idx and e_idx["t"] == "light" and e_idx["css"] == 0 and l_idx["t"] == "light" and "light" in l_idx["cs"]
       and e_mgr and e_mgr["t"] == "light" and e_mgr["css"] == 0 and l_mgr["t"] == "light" and "light" in l_mgr["cs"]
       and e_idx2 and e_idx2["t"] == "dark" and e_idx2["css"] == 0,
       "다크모드 깜빡임 제거 (+.94-2) 실브라우저 — CSS 가 로드되기 전(stylesheets 0)에 이미 저장 테마(light)가 html[data-theme] 에 적용(OS 가 dark 여도) · 기본값(저장 없음+OS dark)은 dark · 화면 color-scheme 도 light 로 맞춰짐",
       {"idx": e_idx, "mgr": e_mgr, "default_dark": e_idx2, "late": l_idx})

    # ── (B3) 3) 미니맵 — 핀+카메라 setBounds 자동 축소 · 축척 클램프 · 왼쪽 위 위치 ──
    SHIM94_MINI = r"""() => {
      const K = kakao.maps;
      window.__miniLog = [];
      const origSB = K.Map.prototype.setBounds;
      K.Map.prototype.setBounds = function (b, p1) { window.__miniLog.push({ sw: [b.sw.a, b.sw.b], ne: [b.ne.a, b.ne.b], pad: p1, lvBefore: this.level }); return origSB.apply(this, arguments); };
      function FRV(el) { el.__rv = this; this.el = el; this.pos = null; this.vp = { pan: 0, tilt: 0, zoom: 0 }; this._ls = {}; window.__rv94 = this; }
      FRV.prototype.getPosition = function () { return this.pos; };
      FRV.prototype.getViewpoint = function () { return this.vp; };
      FRV.prototype.setViewpoint = function (v) { this.vp = Object.assign({}, this.vp, v); this._fire('viewpoint_changed'); };
      FRV.prototype.setPanoId = function (id, pos) { const self = this, c = window.__rvCfg || {};
        this.pos = pos; setTimeout(function () { self.pos = new K.LatLng(c.lat, c.lng); self._fire('position_changed'); self._fire('init');
          if (c.move) setTimeout(function () { self.pos = new K.LatLng(c.move.lat, c.move.lng); self._fire('position_changed'); }, 120); }, 20); };
      FRV.prototype.relayout = function () {};
      FRV.prototype._fire = function (e) { ((this._ls || {})[e] || []).forEach(f => { try { f(); } catch (err) {} }); };
      function FRC() {}
      FRC.prototype.getNearestPanoId = function (p, r, cb) { setTimeout(function () { cb('pano94'); }, 5); };
      K.Roadview = FRV; K.RoadviewClient = FRC;
      K.event = { addListener: function (o, e, cb) { (o._ls = o._ls || {})[e] = ((o._ls || {})[e] || []).concat([cb]); }, removeListener: function () {}, trigger: function () {} };
      window.__miniOne = function (tLat, tLng, cam) {
        window.__rvCfg = cam; window.__miniLog = [];
        const box = document.createElement('div'); box.style.cssText = 'width:300px;height:200px;position:relative;'; document.body.appendChild(box);
        const mini = document.createElement('div'); mini.style.cssText = 'width:118px;height:118px;position:absolute;left:8px;top:8px;'; document.body.appendChild(mini);
        const msg = document.createElement('div'); document.body.appendChild(msg);
        window.__res = ExteriorRoadview.mount(box, msg, tLat, tLng, { targetLat: tLat, targetLng: tLng, minimapEl: mini });
        window.__mm = window.__res.minimap;
      };
    }"""
    c = _ctx(kakao=False)
    pg = c.new_page()
    errs2 = []
    pg.on("pageerror", lambda e: errs2.append(str(e)[:200]))
    pg.set_content("<!doctype html><html><body></body></html>")
    pg.add_script_tag(content=EXT)
    pg.add_script_tag(content=FAKE_KAKAO_94)
    pg.evaluate(SHIM94_MINI)
    # ① 멀리 잡힌 로드뷰(1041 정문 카메라) — 핀+카메라 모두 담아 setBounds, 레벨 3~6
    pg.evaluate("() => __miniOne(35.197809, 129.067471, { lat: 35.197200, lng: 129.066300 })")
    pg.wait_for_timeout(500)
    m1 = pg.evaluate("""() => ({ log: window.__miniLog, lv: window.__mm.map.getLevel(),
      cam: window.__mm.cam.getPosition() ? [window.__mm.cam.getPosition().getLat(), window.__mm.cam.getPosition().getLng()] : null })""")
    lg = m1["log"][-1] if m1["log"] else {}
    contains = bool(lg) and lg["sw"][0] <= 35.197200 and lg["ne"][0] >= 35.197809 and lg["sw"][1] <= 129.066300 and lg["ne"][1] >= 129.067471
    # 같은 파노라마에서 시야각만 바뀌면 다시 맞추지 않는다
    n_before = len(m1["log"])
    pg.evaluate("() => { __rv94.setViewpoint({ pan: 123, tilt: 0, zoom: 0 }); }")
    pg.wait_for_timeout(120)
    n_after = pg.evaluate("() => window.__miniLog.length")
    ok(len(m1["log"]) >= 1 and contains and lg["pad"] == 14 and 3 <= m1["lv"] <= 6 and n_after == n_before,
       "미니맵 자동 축소 (+.94-3) 먼 카메라 — 매물 핀(35.197809,129.067471)과 로드뷰 카메라(35.197200,129.066300)를 모두 담는 경계로 setBounds(여백 14px, 레벨 %d) · 같은 파노라마에서 시야각만 돌릴 땐 다시 맞추지 않음" % m1["lv"],
       m1)
    # ② 카메라가 매물 바로 위(같은 좌표) — 너무 확대되지 않게 레벨 3 유지
    pg.evaluate("() => __miniOne(35.196113, 129.064294, { lat: 35.196113, lng: 129.064294 })")
    pg.wait_for_timeout(450)
    m2 = pg.evaluate("() => ({ log: window.__miniLog, lv: window.__mm.map.getLevel() })")
    ok(len(m2["log"]) >= 1 and m2["lv"] == 3,
       "미니맵 축척 하한 (+.94-3) 카메라가 매물과 같은 자리면 setBounds 가 레벨 1을 골라도 최소 레벨 3(=기본 보기)으로 유지(과확대 방지)", m2)
    # ③ 다른 파노라마로 이동(position_changed) → 새 카메라를 담아 다시 setBounds
    pg.evaluate("() => __miniOne(35.197809, 129.067471, { lat: 35.197200, lng: 129.066300, move: { lat: 35.197350, lng: 129.066500 } })")
    pg.wait_for_timeout(600)
    m3 = pg.evaluate("() => ({ log: window.__miniLog, lv: window.__mm.map.getLevel(), cam: [window.__mm.cam.getPosition().getLat(), window.__mm.cam.getPosition().getLng()] })")
    lg3 = m3["log"][-1] if m3["log"] else {}
    ok(len(m3["log"]) >= 2 and lg3["sw"][0] <= 35.197350 and lg3["ne"][0] >= 35.197809 and lg3["sw"][1] <= 129.066500 and lg3["ne"][1] >= 129.067471
       and abs(m3["cam"][0] - 35.197350) < 1e-6,
       "미니맵 자동 축소 (+.94-3) 파노라마 이동 — 사용자가 다른 파노라마로 옮기면 새 카메라 위치를 담아 다시 setBounds(로그 %d회) · 카메라 마커도 새 위치" % len(m3["log"]),
       {"log": m3["log"], "lv": m3["lv"], "cam": m3["cam"]})
    # ④ 아주 먼 카메라(약 4km) — 최대 축소 레벨 6 상한
    pg.evaluate("() => __miniOne(35.197809, 129.067471, { lat: 35.240000, lng: 129.067471 })")
    pg.wait_for_timeout(450)
    m4 = pg.evaluate("() => ({ lv: window.__mm.map.getLevel(), n: window.__miniLog.length })")
    ok(m4["n"] >= 1 and m4["lv"] == 6, "미니맵 축척 상한 (+.94-3) 아주 먼 카메라(약 4.7km)는 레벨 6 보다 더 축소하지 않는다", m4)
    ok(not errs2, "미니맵 단위 검증 (+.94-3) 페이지 오류 0", errs2[:3])
    c.close()

    # ── (B4) 3·4·5) 실제 /map 페이지: 미니맵 왼쪽 위 위치 · 건축물대장 1쪽 · 공유지연명부 정리 · 높이 칩 ──
    console, errs = [], []
    ctx = _ctx(); page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    page.route("**/api/quick_parcel**", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": "", "jibun": "", "pnu": "", "polygons": []})))
    page.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 98-8"), wait_until="domcontentloaded")
    wait_lookup(page); page.wait_for_timeout(700)

    # 미니맵 위치 — 건물 탭 외관 로드뷰: 왼쪽 위(로드뷰 +/−·나침반 컨트롤은 오른쪽)
    page.evaluate("""() => { __rv94Pano = { lat: 35.196250, lng: 129.064500 }; window.__sbCalls.length = 0; const el=document.querySelector('.d-tab[data-dtab="building"]'); if (el) el.click(); }""")
    page.wait_for_selector("#bldRoadviewMini .rv-mini-pin", timeout=15000)
    page.wait_for_timeout(700)
    pos = page.evaluate("""() => { const mini = document.getElementById('bldRoadviewMini'); const box = document.querySelector('.bld-roadview-box'); const mr = mini.getBoundingClientRect(), br = box.getBoundingClientRect();
      const cs = getComputedStyle(mini);
      const sb = (window.__sbCalls || []).filter(x => x.pad === 14);
      const last = sb[sb.length - 1] || null;
      return { l: Math.round(mr.left - br.left), t: Math.round(mr.top - br.top), r: Math.round(br.right - mr.right), w: Math.round(mr.width), h: Math.round(mr.height),
        cssLeft: cs.left, sb14: sb.length, bounds: last && { sw: last.sw, ne: last.ne } }; }""")
    bd9 = pos.get("bounds") or {}
    ok(pos["l"] == 8 and pos["t"] == 8 and pos["r"] >= 100 and pos["w"] == 118 and pos["h"] == 118 and pos["cssLeft"] == "8px"
       and pos.get("sb14", 0) >= 1 and bd9 and bd9["sw"][0] <= 35.196113 and bd9["ne"][0] >= 35.196250 and bd9["sw"][1] <= 129.064294 and bd9["ne"][1] >= 129.064500,
       "미니맵 위치·자동 축소 (+.94-3) 실페이지 — 건물 탭 외관 로드뷰의 미니맵이 로드뷰 상자 왼쪽 위(8,8)에 붙어 오른쪽 +/−·나침반 컨트롤 영역(오른쪽 끝 기준 여유 %dpx)을 가리지 않고, 매물 핀(35.196113,129.064294)과 로드뷰 카메라(35.196250,129.064500)를 함께 담는 setBounds(여백 14px)를 %d회 부른다" % (pos["r"], pos.get("sb14", 0)), pos)

    # 건축물대장 1쪽 — 고유번호 칸 여유 · 용도 괄호 자연 줄바꿈
    page.evaluate("() => { const b=document.getElementById('btnBldgLedgerSummary'); if (b) b.click(); }")
    page.wait_for_function("() => { const b=document.getElementById('ledgerModalBody'); return !!(b && b.querySelector('#ledgerSourceNote')); }", timeout=40000)
    page.wait_for_timeout(400)
    bd = page.evaluate(r"""() => {
      const sh = document.querySelector('#ledgerModalBody .ledger-sheet.ledger-bldg');
      const vno = sh.querySelector('td.ledger-bld-valueno');
      const mono = vno ? vno.querySelector('.ledger-mono') : null;
      const rr = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
      const vnoInfo = vno && mono ? (() => { const tr = rr(mono), td = vno.getBoundingClientRect(); const cs = getComputedStyle(vno);
        return { text: mono.innerText.trim(), gapR: Math.round((td.right - tr.right) * 10) / 10, gapL: Math.round((tr.left - td.left) * 10) / 10,
          padR: cs.paddingRight, ws: cs.whiteSpace, over: vno.scrollWidth - vno.clientWidth }; })() : null;
      const labelTh = [...sh.querySelectorAll('table.ledger-bld-head th')].find(th => th.innerText.replace(/\s+/g, '') === '고유번호');
      const labelInfo = labelTh ? (() => { const tr = rr(labelTh), th = labelTh.getBoundingClientRect(); return { w: Math.round(th.width), textW: Math.round(tr.width), gapL: Math.round((tr.left - th.left) * 10) / 10, gapR: Math.round((th.right - tr.right) * 10) / 10 }; })() : null;
      const uses = [...sh.querySelectorAll('td.ledger-floor-use')].map(td => {
        const tdR = td.getBoundingClientRect(), cs = getComputedStyle(td);
        const nodes = [...td.childNodes].filter(n => n.nodeType === 3).map(n => { const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
          return { t: n.textContent, top: Math.round(b.top), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width) }; });
        const wr = rr(td);
        return { txt: td.innerText.replace(/\s+/g, ' ').trim(), wb: cs.wordBreak, owa: cs.overflowWrap, nodes: nodes, lines: Math.round(wr.height / parseFloat(cs.lineHeight) + 0.05),
          over: td.scrollWidth - td.clientWidth, cellL: Math.round(tdR.left), cellR: Math.round(tdR.right) };
      });
      return { vnoInfo, labelInfo, uses,
        floorTxt: [...sh.querySelectorAll('.ledger-floor-tbl tbody tr')].slice(0, 4).map(tr => tr.innerText.replace(/\s+/g, ' ').trim()) };
    }""")
    v = bd.get("vnoInfo") or {}
    lb = bd.get("labelInfo") or {}
    u2 = bd["uses"][2] if len(bd.get("uses", [])) > 2 else None
    u_ok = bool(u2) and u2["wb"] == "keep-all" and u2["owa"] == "normal" and u2["over"] <= 0
    if u_ok:
        nn = u2["nodes"]
        # 괄호 부분이 한 덩어리(첫 노드=제2종근린생활시설, 둘째 노드=(사무소))로 줄바꿈되고 각 노드가 칸 안에 들어온다
        u_ok = (len(nn) == 2 and nn[0]["t"].endswith("제2종근린생활시설") and nn[1]["t"] == "(사무소)"
                and nn[1]["top"] > nn[0]["top"] and nn[0]["right"] <= u2["cellR"] - 1 and nn[1]["right"] <= u2["cellR"] - 1
                and nn[0]["left"] >= u2["cellL"] and nn[1]["left"] >= u2["cellL"])
    ok(v.get("text") == "2626010900100980008" and v.get("padR") == "8px" and v.get("ws") == "nowrap" and v.get("over") == 0
       and v.get("gapR", -1) >= 4 and lb.get("w", 0) >= 60 and lb.get("gapL", -1) >= 2 and lb.get("gapR", -1) >= 2
       and bd.get("floorTxt", [None, None, None, None])[2] == "주1 2층 철근콘크리트구조 제2종근린생활시설(사무소) 134.08"
       and all(u["over"] <= 0 for u in bd.get("uses", [])),
       "건축물대장 1쪽 (+.94-4) 실페이지 — 고유번호 2626010900100980008 값이 칸 오른쪽에서 %.1fpx 여유(패딩 8px·nowrap) · 고유번호 라벨 칸 %dpx(좌우 여유 %.1f/%.1fpx) · 용도 칸 `제2종근린생활시설(사무소)` 는 wbr 에서만 줄이 바뀌어 `(사무소)` 가 한 덩어리로 둘째 줄에 놓이고 칸 넘침 0" % (v.get("gapR", -1), lb.get("w", 0), lb.get("gapL", -1), lb.get("gapR", -1)),
       {"vno": v, "label": lb, "use2": u2})

    # 공유지연명부 — 같은 공유자 변동 이력 8행 → 최신 1행씩 4명으로 정리
    page.evaluate("() => closeLedgerModal()")
    page.wait_for_timeout(200)
    page.evaluate("""() => { const p = appState.customParcel; p.lazyMode = false; p.tabPending = []; p._tabLoaded = { land: true, building: true }; p._tabLoading = {};
      if (!LAND_PLAN.cache[p.pnu]) LAND_PLAN.cache[p.pnu] = { ok: true, zone: p.zone || '준주거지역', pnu: p.pnu, land_use_zones: [], other_laws: [], ez_items: [], ordinances: [], limits: {}, ordinance: {}, limits_status: 'ok', limits_message: '', buildable: null }; }""")
    OWN8 = {"available": True, "pnu": "2626010900100930006", "source": "VWorld", "소유구분": "개인", "소유권변동일자": "2020-03-15",
            "소유권변동원인": "공유물분할", "공유인수": "1", "공유인수합계": 8, "거주지구분": "읍면동내", "국가기관구분": "구분없음",
            "지목": "대", "면적": "", "대장구분": "토지대장", "기준일": "2026-10-20", "is_public": False, "owner_class": "private",
            "owner_label": "개인 · 사유지", "row_count": 8,
            "rows": [{"공유인일련번호": "000004", "소유권변동일자": "2015-06-01", "소유권변동원인": "소유권이전", "기준일": "2015-06-01"},
                     {"공유인일련번호": "000005", "소유권변동일자": "2016-06-01", "소유권변동원인": "소유권이전", "기준일": "2016-06-01"},
                     {"공유인일련번호": "000006", "소유권변동일자": "2017-06-01", "소유권변동원인": "소유권이전", "기준일": "2017-06-01"},
                     {"공유인일련번호": "000007", "소유권변동일자": "2018-06-01", "소유권변동원인": "소유권이전", "기준일": "2018-06-01"},
                     {"공유인일련번호": "000004", "소유권변동일자": "2020-03-15", "소유권변동원인": "공유물분할", "기준일": "2026-10-20"},
                     {"공유인일련번호": "000005", "소유권변동일자": "2020-03-15", "소유권변동원인": "공유물분할", "기준일": "2026-10-20"},
                     {"공유인일련번호": "000006", "소유권변동일자": "2020-03-15", "소유권변동원인": "공유물분할", "기준일": "2026-10-20"},
                     {"공유인일련번호": "000007", "소유권변동일자": "2020-03-15", "소유권변동원인": "공유물분할", "기준일": "2026-10-20"}]}
    share = page.evaluate(r"""(o) => {
      const rows = landOwnShareRows(o); const cnt = landOwnShareCount(o);
      appState.customParcel.landOwnership = o;
      openLedgerSummary('land');
      return { n: rows.length, sn: rows.map(r => r['공유인일련번호']), dates: rows.map(r => r['소유권변동일자']), cnt: cnt };
    }""", OWN8)
    page.wait_for_function("() => { const b=document.getElementById('ledgerModalBody'); return !!(b && b.querySelector('#ledgerShareSheet')); }", timeout=30000)
    page.wait_for_timeout(400)
    sh = page.evaluate(r"""() => {
      const s = document.getElementById('ledgerShareSheet'); if (!s) return {};
      const trs = [...s.querySelectorAll('.ledger-share-tbl tbody tr')];
      const sn = trs.map(tr => (tr.children[0] ? tr.children[0].innerText.trim() : ''));
      const snList = sn.filter(x => /^\d{6}$/.test(x));
      const txt = s.innerText.replace(/\s+/g, ' ');
      const dates = txt.match(/2020년 03월 15일/g) || [];
      const old = txt.match(/2015년 06월 01일|2016년 06월 01일|2017년 06월 01일|2018년 06월 01일/g) || [];
      const ownerCard = (document.getElementById('landOwnCard') || {}).innerText || '';
      appState.dtab = 'land';
      document.querySelectorAll('.d-tab').forEach(b => b.classList.toggle('active', b.dataset.dtab === 'land'));
      renderSidebar();
      const ownerCard2 = (document.getElementById('landOwnCard') || {}).innerText || '';
      return { snList: snList, dates2020: dates.length, oldDates: old.length, yeobaek: txt.includes('--- 이하 여백 ---'),
        ownerTxt: ownerCard2.replace(/\s+/g, ' ').trim().slice(0, 160), clipped: [...s.querySelectorAll('.ledger-share-tbl td')].filter(td => td.scrollHeight > td.clientHeight + 1 || td.scrollWidth > td.clientWidth + 1).length };
    }""")
    ok(share["n"] == 4 and share["sn"] == ["000004", "000005", "000006", "000007"] and share["cnt"] == 4
       and all(d == "2020-03-15" for d in share["dates"])
       and sh.get("snList") == ["000004", "000005", "000006", "000007"] and sh.get("dates2020") == 4 and sh.get("oldDates") == 0
       and sh.get("yeobaek") and sh.get("clipped") == 0 and "4명 공유" in sh.get("ownerTxt", ""),
       "공유지연명부 중복 정리 (+.94-5) 실페이지 — 같은 순번의 2015~2018년 옛 변동 행은 빠지고 순번 000004~000007 이 최신(2020년 03월 15일 · 공유물분할) 1행씩만 남는다 · `--- 이하 여백 ---` · 소유 정보 카드는 8명 → 4명 공유",
       {"share": share, "sh": sh})
    page.evaluate("() => closeLedgerModal()")

    # 토지이용계획 — 가로구역별 최고높이 제한지역 칩 2개 구분 표시 (EUM 실데이터 문구 모양 그대로)
    chips = page.evaluate(r"""() => {
      const p = appState.customParcel;
      LAND_PLAN.cache['2626010900100930006'] = { ok: true, zone: '근린상업지역', pnu: '2626010900100930006',
        land_use_zones: ['근린상업지역(2014-02-26)', '방화지구(2014-02-26)', '광로3류(폭 40m~50m)(접합)'],
        other_laws: ['가로구역별 최고높이 제한지역(기준높이 105m)<건축법>', '가로구역별 최고높이 제한지역(최고높이 145m)<건축법>'],
        ez_items: [], ordinances: [], limits: {}, ordinance: {}, limits_status: 'ok', limits_message: '', buildable: null };
      p.pnu = '2626010900100930006'; p.zone = '근린상업지역'; p.lazyMode = false; p.tabPending = []; p._tabLoaded = { land: true }; p._tabLoading = {};
      appState.dtab = 'land';
      document.querySelectorAll('.d-tab').forEach(b => b.classList.toggle('active', b.dataset.dtab === 'land'));
      renderSidebar();
      const badges = [...document.querySelectorAll('#landMarksCard .lp-badge')].map(b => b.innerText.replace(/\s+/g, ' ').trim());
      const bubbles = [...document.querySelectorAll('#landMarksCard .lp-term-help')].map(w => ({ title: ((w.querySelector('.vh-title') || {}).innerText || '').trim(),
        rows: [...w.querySelectorAll('.vh-row')].map(r => r.innerText.trim()) }));
      const lt = window.LandTerms;
      const d1 = lt.describe('가로구역별 최고높이 제한지역(기준높이 105m)<건축법>', '건축법');
      const d2 = lt.describe('가로구역별 최고높이 제한지역(최고높이 145m)<건축법>', '건축법');
      return { badges, bubbles, verdict: (document.getElementById('landPlanVerdict') || {}).innerText || '',
        lab1: lt.displayLabel('가로구역별 최고높이 제한지역(기준높이 105m)<건축법>'),
        lab2: lt.displayLabel('가로구역별 최고높이 제한지역(최고높이 145m)<건축법>'),
        other: lt.displayLabel('광로3류(폭 40m~50m)(접합)'), d1: d1, d2: d2 };
    }""")
    bubs = chips.get("bubbles", [])
    t_hi = [b for b in bubs if "가로구역별" in (b.get("title") or "")]
    ok("가로구역별 최고높이 제한지역 (기준 105m)" in " ".join(chips.get("badges", []))
       and "가로구역별 최고높이 제한지역 (최고 145m)" in " ".join(chips.get("badges", []))
       and chips.get("lab1") == "가로구역별 최고높이 제한지역 (기준 105m)" and chips.get("lab2") == "가로구역별 최고높이 제한지역 (최고 145m)"
       and chips.get("other") == "광로3류(폭 40m~50m)(접합)"
       and len(t_hi) == 2 and t_hi[0]["title"] != t_hi[1]["title"]
       and any("105m" in (b["title"] + " " + " ".join(b["rows"])) for b in t_hi) and any("145m" in (b["title"] + " " + " ".join(b["rows"])) for b in t_hi)
       and "가로구역별 최고높이 제한지역 등" in chips.get("verdict", ""),
       "토지이용계획 높이 칩 (+.94-5) 실페이지 — `가로구역별 최고높이 제한지역` 두 칩이 `(기준 105m)` / `(최고 145m)` 로 이름 옆에 높이를 함께 보여 구분되고, 툴팁 제목·설명도 각각 105m·145m 로 다르다(다른 칩 표기는 그대로)",
       {"badges": chips.get("badges"), "titles": [b.get("title") for b in t_hi], "lab": [chips.get("lab1"), chips.get("lab2")], "other": chips.get("other")})
    ok(not console and not errs, "지도·대장·토지이용계획 검증 (+.94) JS 콘솔 오류 0 · 5xx 0", {"console": console[:3], "errs": errs[:3]})
    ctx.close()


def check_95(browser):
    """[2027.01.02.8] .95 — 1) 토지대장·공유지연명부 고딕 글꼴 · 머리표-본표 선 맞춤 · 긴 용도지역에도 칸 높이 폭주 방지 ·
    2) 건물 탭 `건물 기준시가(시가표준액 참고)` 현재값 + 연도별 추이(국세청 고시식 · 지자체 가감산 제외) ·
    3) 매물 상세 전유부 선택 시 아래 `층 / 호실 선택` 중복 숨김 ·
    4) 호실 드롭다운 폭 비율(층 좁게 · 호실 넓게) + 매물 상세 폼 글꼴 공통 변수 통일 ·
    5) 호실 드롭다운·면적 힌트 `평` 또는 `㎡` 설정 단위 하나만 표시."""
    import re as _re
    from pathlib import Path as _Path
    ROOT = _Path(__file__).resolve().parent.parent

    def _read(rel):
        return (ROOT / rel).read_text(encoding="utf-8", errors="replace")

    AP = _read("app.py"); MAPJS = _read("map.js"); MGRJS = _read("manager.js")
    MAPCSS = _read("map.css"); MGRCSS = _read("manager.css")
    IDX = _read("index.html"); MGRH = _read("manager.html"); ADMH = _read("admin.html")
    DECK = _read("deck_ui.js"); LANDJS = _read("modules/land_terms.js"); LAWJS = _read("modules/law_texts.js"); EXT = _read("modules/exterior_roadview.js")
    UFORM = _read("modules/unit_select_formatter.js"); STD = _read("bldg_std_price.py")

    OWN5_95 = {"available": True, "pnu": "2626010900100930006", "source": "VWorld", "소유구분": "개인", "소유권변동일자": "2020-03-15",
               "소유권변동원인": "공유물분할", "공유인수": "1", "공유인수합계": 5, "거주지구분": "읍면동내", "국가기관구분": "구분없음",
               "지목": "대", "면적": "", "대장구분": "토지대장", "기준일": "2026-10-20", "is_public": False, "owner_class": "private", "owner_label": "개인 · 사유지", "row_count": 5,
               "rows": [{"공유인일련번호": "00000%d" % i, "소유권변동일자": "2020-03-15", "소유권변동원인": "공유물분할", "기준일": "2026-10-20"} for i in range(1, 6)]}
    SHARE4_95 = OWN5_95

    # ── (S0) 버전 2027.01.02.8 · UPDATE_HISTORY .95(108개) ──
    hist = _re.search(r'\{ ver: "(\d{4}\.\d{2}\.\d{2}\.\d+)", date: "([\d-]+)", title: "([^"]+)", items: \[(.*?)\] \}', MGRJS, _re.S)
    items, hist_ok = [], False
    if hist:
        items = _re.findall(r'"((?:[^"\\]|\\.)*)"', hist.group(4))
        hist_ok = True
    all_hist = ""
    m_all = _re.search(r"const UPDATE_HISTORY = \[(.*?)\n\];", MGRJS, _re.S)
    if m_all:
        all_hist = m_all.group(1)
    bad_terms = ['--fs-', '건축HUB', 'VWorld', 'app.py', 'SWR', 'localStorage', 'Supabase', 'SQLite', 'JSON', 'CSS', 'px', '모듈', '커밋', 'OCR', 'PWA']
    bad_hit = [b for b in bad_terms if b in all_hist]
    ok('APP_VERSION = "2027.01.02.11"' in AP and 'CLASSIFIER_VERSION = "2027.01.02.11"' in AP
       and IDX.count("?v=2027.01.02.11") == 40 and MGRH.count("?v=2027.01.02.11") == 32 and ADMH.count("?v=2027.01.02.11") == 8
       and ("?v=2027.01.02.10" not in IDX) and ("?v=2027.01.02.10" not in MGRH) and ("?v=2027.01.02.10" not in ADMH)
       and "three.min.js?v=2027.01.02.11" in DECK and 'VERSION = "2027.01.02.11"' in LANDJS and 'VERSION: "2027.01.02.11"' in LAWJS and 'VERSION = "2027.01.02.11"' in EXT
       and hist_ok and hist.group(1) == "2027.01.02.11" and hist.group(2) == "2027-01-02" and hist.group(3).startswith(".98 — ")
       and len(items) == 6 and all(len(x) <= 150 for x in items) and bad_hit == []
       and MGRJS.count('{ ver: "') == 111,
       "버전 2027.01.02.11 일괄 갱신 (.98) — APP_VERSION·CLASSIFIER_VERSION · ?v= index 40(신규 모듈 3 포함)/manager 32/admin 8 · three.min.js · land_terms·law_texts·exterior_roadview VERSION · UPDATE_HISTORY 최상단 .98(6항목 · 111개 · 쉬운 문구 · 150자 이하)",
       {"bad": bad_hit, "n": len(items), "hist": hist.group(1) if hist else None})

    # ── (S1) 1) 토지대장·공유지연명부 — 고딕 글꼴 · 머리표 stretch · 용도지역 칸 폭/글씨 ──
    m_font = _re.search(r"#ledgerModal \.ledger-sheet\.ledger-land,\s*#ledgerModal \.ledger-sheet\.ledger-land \*\s*\{([^}]*)\}", MAPCSS, _re.S)
    font_block = m_font.group(1) if m_font else ""
    ok(font_block and '"Gulim"' in font_block and '"돋움"' in font_block and "sans-serif" in font_block and '"Batang"' not in font_block
       and 'font-family: "Batang", "바탕", "Nanum Myeongjo", "Noto Serif KR", var(--font-sans), serif;' in MAPCSS
       and ".ledger-sheet.ledger-bldg" in MAPCSS
       and ".ledger-land-band { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.6fr) minmax(0, 0.98fr); align-items: stretch; }" in MAPCSS
       and "#ledgerModal .ledger-land-band { grid-template-columns: minmax(0, 35.3fr) minmax(0, 28.9fr) minmax(0, 35.8fr); align-items: stretch; }" in MAPCSS
       and "#ledgerModal .ledger-land-band > table.ledger-form { height: 100%; }" in MAPCSS
       and "ledgerCols([16.5, 9.9, 9.9, 9.9, 9.9, 9.9, 9.9, 9.9, 14.2])" in MAPJS
       and "#ledgerModal .ledger-land-price td.ledger-land-zone-v { font-size: calc(var(--fs-badge) - 1px); font-size: calc(var(--fs-badge) - 1px) !important;" in MAPCSS
       and "#ledgerModal .ledger-land-price td.ledger-land-zone-v .ledger-cell-sub { font-size: 0.95em !important;" in MAPCSS
       and "#ledgerModal .ledger-share-tbl tbody td { height: 22px; padding: 1px 3px; line-height: 1.22; }" in MAPCSS,
       "토지대장·공유지연명부 글꼴·모양 (+.95-1) 정적 — .ledger-land 는 고딕(Gulim·돋움·맑은 고딕) 계열 !important, 건축물대장(.ledger-bldg)은 기존 바탕체 유지 · 머리표 띠 align-items:stretch+height:100% 로 본표 선에 딱 붙음 · 공시지가 표 라벨 16.5% + 7칸 9.9% + 용도지역 14.2% · 용도지역 칸 글씨 calc(--fs-badge − 1px)·줄간격 1.22·법령 줄 0.95em · 공유지연명부 행 24→22px",
       {"font": font_block[:160]})

    # ── (S2) 2) 건물 기준시가(시가표준액 참고) 모듈·연동 정적 ──
    ok("import bldg_std_price" in AP and 'payload = _attach_bldg_std(payload)' in AP
       and 'def _attach_bldg_std(payload):' in AP and 'payload["bldg_std"] = bldg_std_price.estimate(' in AP
       and 'if "bldg_std" not in out:' in AP and '_attach_bldg_std(out)' in AP
       and "if (data.bldg_std !== undefined) p.bldgStd = data.bldg_std || null;" in MAPJS
       and "function renderBldgStdPriceHtml(p)" in MAPJS and 'bldgAccWrap(p, "stdprice", bldgStdAccTitle(p), renderBldgStdPriceHtml(p))' in MAPJS
       and '국세청 기준시가 고시식 산출 참고값 (지자체 가감산 제외)' in STD
       and '국세청 기준시가 고시식 산출 참고값' not in MAPJS and "bldgStdNote" not in MAPJS and "bldgStdFactors" not in MAPJS
       and "건물 기준시가 안내" in MAPJS and '국세청고시 제2026-40호' in STD and "STD_YEAR = 2027" in STD,
       "건물 기준시가 (+.95-2) 정적 — 서버 bldg_std_price 단일 출처(응답 직전 _attach_bldg_std · 예전 SWR 캐시도 같은 계산) · map.js 가 bldg_std 를 받아 건물 탭 `stdprice` 아코디언(시가표준액 참고 · ? 툴팁 `국세청 기준시가 고시식 산출 참고값 (지자체 가감산 제외)`)으로 그림")

    # 모듈 실제 계산 — 98-8(상가)·합정동 52(정비공장)·아파트 + 연도별 기준액
    byr = {}
    m_b = _re.search(r"BASE_WON_BY_YEAR = \{(.*?)\}", STD, _re.S)
    if m_b:
        for k, v in _re.findall(r"(\d{4}): (\d+)", m_b.group(1)):
            byr[int(k)] = int(v)
    ok(byr == {2022: 780000, 2023: 820000, 2024: 830000, 2025: 850000, 2026: 860000, 2027: 890000}
       and "TREND_YEARS = [2022, 2023, 2024, 2025, 2026, 2027]" in STD and 'GROUP_LIFE = {"Ⅰ": 50, "Ⅱ": 40, "Ⅲ": 30, "Ⅳ": 20}' in STD,
       "건물신축가격기준액(+.95-2) 정적 — 실제 고시·보도자료로 확인된 연도별 기준액만 2022 780,000 · 2023 820,000 · 2024 830,000 · 2025 850,000 · 2026 860,000 · 2027 890,000원/㎡ · 내용연수 Ⅰ50 Ⅱ40 Ⅲ30 Ⅳ20년",
       byr)
    est98 = est52 = est_apt = None
    try:
        import importlib.util as _ilu
        _spec = _ilu.spec_from_file_location("bldg_std_price_chk", str(ROOT / "bldg_std_price.py"))
        _mod = _ilu.module_from_spec(_spec); _spec.loader.exec_module(_mod)
        est98 = _mod.estimate({"main_purps": "제2종근린생활시설", "strct": "철근콘크리트구조", "tot_area": 493.24, "use_apr_day": "19861010"}, 3301000, "상업·업무")
        est52 = _mod.estimate({"main_purps": "자동차관련시설", "etc_purps": "자동차관련시설-정비공장/사무실", "strct": "일반철골구조", "tot_area": 962.76, "use_apr_day": "20180529"}, 529100, "공장·창고")
        est_apt = _mod.estimate({"main_purps": "공동주택", "strct": "철근콘크리트구조", "tot_area": 84.9, "use_apr_day": "20170228"}, 2654000, "아파트")
        est_none = _mod.estimate(None, 0, "토지")
        dep = [_mod.depreciation_rate("Ⅰ", 2026, 2027), _mod.depreciation_rate("Ⅱ", 2018, 2027), _mod.depreciation_rate("Ⅲ", 1997, 2027), _mod.depreciation_rate("Ⅳ", 2007, 2027)]
    except Exception as _e:
        dep = []
    ok(bool(est98 and est98.get("applicable"))
       and est98["current"]["per_m2"] == 275000 and est98["current"]["value"] == 135641000 and est98["current"]["rate"] == 0.262
       and est98["factors"]["structure"]["index"] == 100 and est98["factors"]["use"]["index"] == 100 and est98["factors"]["location"]["index"] == 118
       and [x["year"] for x in est98["series"]] == [2022, 2023, 2024, 2025, 2026, 2027]
       and [x["base_won"] for x in est98["series"]] == [780000, 820000, 830000, 850000, 860000, 890000]
       and est98["current"]["yoy_pct"] == -3.2
       and bool(est52 and est52.get("applicable")) and est52["current"]["per_m2"] == 438000 and est52["current"]["value"] == 421688880
       and est52["factors"]["structure"]["index"] == 95 and est52["factors"]["use"]["index"] == 67 and est52["factors"]["location"]["index"] == 97
       and est52["factors"]["structure"]["group"] == "Ⅱ" and est52["factors"]["location"]["won_m2"] == 529100
       and bool(est_apt) and est_apt.get("applicable") is False and est_apt.get("kind") == "common_house"
       and est_none is None and dep == [0.982, 0.7975, 0.1, 0.1],
       "건물 기준시가 (+.95-2) 계산 단위 검증 — 사직동 98-8(철근콘크리트 100 · 제2종근린생활시설 100 · 위치 118 · 1986년 신축 잔가율 0.262) ㎡당 275,000원 → 1억 3,564만원 · 합정동 52(일반철골 95 · 자동차관련시설(정비공장) 67 · 위치 97 · 2018년 잔가율 0.7975) ㎡당 438,000원 → 4억 2,168만원 · 아파트는 공동주택 공시가격 기준 `해당 없음` · 건물 없으면 null · 잔가율 표(Ⅰ 0.982 · Ⅱ 0.7975 · Ⅲ·Ⅳ 최종 0.10)",
       {"e98": est98 and est98.get("current"), "e52": est52 and est52.get("current"), "dep": dep})

    # ── (S3) 3) 전유부 선택 시 층/호실 선택 중복 숨김 ──
    ok("if (floorSelWrap) floorSelWrap.style.display = (!tp.isLand && !isSale && hasFloorRows && !allowUnitHo) ? \"flex\" : \"none\";" in MGRJS
       and "if (floorInpWrap) floorInpWrap.style.display = (!tp.isLand && !isSale && !hasFloorRows && !allowUnitHo) ? \"flex\" : \"none\";" in MGRJS,
       "전유부 선택 시 층/호실 선택 중복 숨김 (+.95-3) 정적 — allowUnitHo(건축물대장 전유부 동·층·호실 선택) 일 때 floorSelectWrap·floorInputWrap 모두 숨김")

    # ── (S4) 4) 드롭다운 폭 비율 + 매물 상세 폼 글꼴 공통 변수 ──
    ok(".unit-select-grid { display: grid; grid-template-columns: minmax(90px, 110px) minmax(0, 1fr); gap: 8px; }" in MGRCSS
       and ".unit-select-grid.multi { grid-template-columns: minmax(90px, 120px) minmax(80px, 100px) minmax(0, 1fr); }" in MGRCSS
       and ".unit-select-grid { grid-template-columns: minmax(76px, 92px) minmax(0, 1fr); }" in MGRCSS
       and ".unit-select-grid.multi .unit-dong-cell { grid-column: 1 / -1; }" in MGRCSS
       and "#listingForm .field label { font-size: var(--fs-body); font-weight: 800;" in MGRCSS
       and "#listingForm .field input, #listingForm .field select, #listingForm .field textarea { font-size: var(--fs-body);" in MGRCSS
       and "#listingForm .field-hint { font-size: var(--fs-sub);" in MGRCSS
       and "#listingForm .form-section-head { font-size: var(--fs-strong);" in MGRCSS,
       "매물 상세 폭·글꼴 (+.95-4) 정적 — .unit-select-grid 층 minmax(90,110) + 호실 1fr / .multi 동 minmax(90,120)·층 minmax(80,100)·호실 1fr / 모바일(≤560) 동 전체 폭 + 층(76~92)·호실 1fr · #listingForm 라벨 --fs-body(굵게)·입력 --fs-body·힌트 --fs-sub·섹션 머리 --fs-strong")

    # ── (S5) 5) 호실 드롭다운 · 면적 힌트 단위 하나만 ──
    ok("function areaUnitIsPyeong()" in UFORM and "return areaUnitIsPyeong() ? pyeongText(n) : m2Text(n);" in UFORM
       and 'pyeongText(n) + "(" + m2Text(n) + ")"' not in UFORM
       and 'he.textContent = isPy ? `${fmtAreaNum(v)}평` : `${fmtAreaNum(v)}㎡`;' in MGRJS
       and "평 · 약 ${fmtAreaNum(v * 3.305785)}㎡" not in MGRJS
       and "areaUnitIsPyeong: areaUnitIsPyeong" in UFORM
       and 'el.value = STATE.areaUnit === "sqm" ? Number((v * 3.305785).toFixed(2)) : Number((v / 3.305785).toFixed(2));' in MGRJS,
       "면적 단위 하나만 (+.95-5) 정적 — unit_select_formatter.areaText 가 BibiShared.unitIsPyeong() 로 평 모드 `23.8평` / ㎡ 모드 `78.6㎡` 한 단위만 · manager.updateAreaHints 도 `74.1평` 또는 `244.9㎡` 한 단위만 · 단위 토글 때 입력칸 숫자도 환산(평↔㎡)")

    # ══ 브라우저 실측 ═══════════════════════════════════════════════════════════
    import inspect as _inspect
    _src94 = _inspect.getsource(check_94)
    FAKE_KAKAO_95 = _re.search(r'FAKE_KAKAO_94 = r"""(.*?)"""', _src94, _re.S).group(1)

    def _ctx(width=1440, height=900):
        c = browser.new_context(viewport={"width": width, "height": height}, locale="ko-KR")
        if TOKEN:
            c.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        c.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_manager_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){} window.__rv94Pano={lat:35.196250,lng:129.064500};")
        c.route("**/dapi.kakao.com/v2/maps/sdk.js**", lambda r: r.fulfill(status=200, content_type="application/javascript", body=FAKE_KAKAO_95, headers={"Access-Control-Allow-Origin": "*"}))

        def _cfg(route):
            try:
                r = route.fetch(); j = r.json()
            except Exception:
                j = {"ok": True}
            j["kakaoJsKey"] = "testjs"
            route.fulfill(status=200, content_type="application/json", body=json.dumps(j, ensure_ascii=False))
        c.route("**/api/config**", _cfg)
        return c

    # ── (B1) 토지대장 98-8 · 93-6(라이브 캡처와 같은 값) — 글꼴·선 맞춤·칸 높이 ──
    console, errs = [], []
    ctx = _ctx(); page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    P98 = {"lat": 35.196113, "lng": 129.064294, "addr": "부산광역시 동래구 사직동 98-8", "pnu": "2626010900100980008"}

    def _qp98(route):
        route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": P98["addr"], "jibun": "98-8", "pnu": P98["pnu"], "polygons": [], "parcel_source": "vworld", "lat": P98["lat"], "lng": P98["lng"]}, ensure_ascii=False))
    page.route("**/api/quick_parcel**", _qp98)
    page.goto(BASE + "/map?addr=" + urllib.parse.quote(P98["addr"]), wait_until="domcontentloaded")
    wait_lookup(page); page.wait_for_timeout(800)
    page.evaluate("""() => { const p = appState.customParcel; p.lazyMode = false; p.tabPending = [];
      p.landOwnership = %s;
      appState.dtab = 'land'; document.querySelectorAll('.d-tab').forEach(b => b.classList.toggle('active', b.dataset.dtab === 'land')); renderSidebar(); openLedgerSummary('land'); }""" % json.dumps(OWN5_95, ensure_ascii=False))
    page.wait_for_function("() => !!document.querySelector('#ledgerModalBody .ledger-sheet.ledger-land')", timeout=40000)
    page.wait_for_timeout(600)
    G95 = r"""() => {
      const sh = document.getElementById('ledgerSheet'); const rr = el => { const b = el.getBoundingClientRect(); return { l: Math.round(b.left*10)/10, t: Math.round(b.top*10)/10, r: Math.round(b.right*10)/10, b: Math.round(b.bottom*10)/10 }; };
      const zone = sh.querySelector('.ledger-land-zone-v'); const pr = sh.querySelector('.ledger-land-price-row');
      const dates = [...sh.querySelectorAll('.ledger-jiga-date')], prices = [...sh.querySelectorAll('.ledger-jiga-price')];
      return { font: getComputedStyle(sh).fontFamily, hl: rr(sh.querySelector('.ledger-land-head-l')), hr: rr(sh.querySelector('.ledger-land-head-r')),
        main: rr(sh.querySelector('.ledger-land-main')), priceTbl: rr(sh.querySelector('.ledger-land-price')),
        priceRowH: Math.round(pr.getBoundingClientRect().height*10)/10,
        zoneText: zone.innerText.replace(/\s+/g,' ').trim(), zoneFont: getComputedStyle(zone).fontSize, zoneLH: getComputedStyle(zone).lineHeight,
        zoneOver: [zone.scrollHeight - zone.clientHeight, zone.scrollWidth - zone.clientWidth],
        dateOver: Math.max(0, ...dates.map(d => d.scrollWidth - d.clientWidth)), priceOver: Math.max(0, ...prices.map(d => d.scrollWidth - d.clientWidth)),
        zoneW: Math.round(zone.getBoundingClientRect().width), priceRowCount: sh.querySelectorAll('.ledger-land-price-row').length }; }"""
    g98 = page.evaluate(G95)
    ok(g98["font"].strip().startswith("Gulim") and "Batang" not in g98["font"]
       and abs(g98["hl"]["b"] - g98["main"]["t"]) <= 2.5 and abs(g98["hr"]["b"] - g98["main"]["t"]) <= 2.5
       and abs(g98["hl"]["l"] - g98["main"]["l"]) <= 1 and abs(g98["hr"]["r"] - g98["main"]["r"]) <= 1
       and abs(g98["hl"]["t"] - g98["hr"]["t"]) <= 1
       and g98["priceRowH"] <= 70 and g98["dateOver"] <= 1 and g98["priceOver"] <= 1 and g98["zoneOver"][0] <= 1 and g98["zoneOver"][1] <= 1
       and g98["zoneW"] >= 140,
       "토지대장 98-8 (+.95-1) 실브라우저 — 글꼴이 고딕(Gulim·돋움)으로 렌더 · 머리표(좌·우) 밑단이 본표 윗선에 딱 붙음(틈 %.1fpx) · 좌우 바깥선 일치 · 공시지가 행 높이 %.1fpx(≥46, ≤70) · 날짜·금액·용도지역 칸 넘침 0 · 용도지역 칸 폭 %dpx" % (g98["hl"]["b"] - g98["main"]["t"], g98["priceRowH"], g98["zoneW"]),
       g98)
    # 93-6: 라이브 캡처와 같은 값(근린상업지역·방화지구 + 다른 법령 2건 · 공유 5명)
    page.evaluate("() => closeLedgerModal()")
    page.wait_for_timeout(250)
    page.evaluate("""(o) => { const p = appState.customParcel;
      p.pnu = '2626010900100930006'; p.jibun = '부산광역시 동래구 사직동 93-6'; p.jimok = '대'; p.landSqm = 1987.7; p.zone = '근린상업지역';
      p.officialWon = 10480000; p.officialYm = '2026/01'; p.officialPrice = 1048;
      p.trend = [1116, 1045, 1028, 1042, 1048]; p.trendLabels = ['2022','2023','2024','2025','2026'];
      p.landOwnership = o;
      LAND_PLAN.cache['2626010900100930006'] = { ok: true, zone: '근린상업지역', pnu: '2626010900100930006',
        land_use_zones: ['근린상업지역(2014-02-26)', '방화지구(2014-02-26)'],
        other_laws: ['가로구역별 최고높이 제한지역(기준높이 105m)<건축법>', '가로구역별 최고높이 제한지역(최고높이 145m)<건축법>'],
        ez_items: [], ordinances: [], limits: {}, ordinance: {}, limits_status: 'ok', limits_message: '', buildable: null };
      renderSidebar(); openLedgerSummary('land'); }""", SHARE4_95)
    page.wait_for_function("() => !!document.querySelector('#ledgerModalBody .ledger-sheet.ledger-land')", timeout=40000)
    page.wait_for_timeout(600)
    g93 = page.evaluate("""() => { const sh = document.getElementById('ledgerSheet'); const zone = sh.querySelector('.ledger-land-zone-v'); const pr = sh.querySelector('.ledger-land-price-row');
      const dates = [...sh.querySelectorAll('.ledger-jiga-date')];
      return { priceRowH: Math.round(pr.getBoundingClientRect().height*10)/10, zoneText: zone.innerText.replace(/\\s+/g,' ').trim(),
        zoneFont: getComputedStyle(zone).fontSize, zoneOver: [zone.scrollHeight - zone.clientHeight, zone.scrollWidth - zone.clientWidth],
        dateOver: Math.max(0, ...dates.map(d => d.scrollWidth - d.clientWidth)), zoneW: Math.round(zone.getBoundingClientRect().width) }; }""")
    ok(g93["priceRowH"] <= 96 and g93["zoneOver"][0] <= 1 and g93["zoneOver"][1] <= 1 and g93["dateOver"] <= 1
       and "근린상업지역(2014-02-26)" in g93["zoneText"] and "방화지구(2014-02-26)" in g93["zoneText"]
       and "다른 법령" in g93["zoneText"] and "최고높이 145m" in g93["zoneText"] and "기준높이 105m" in g93["zoneText"]
       and g93["zoneFont"] == "10.5px" and g93["zoneW"] >= 140,
       "토지대장 93-6 (+.95-1) 실브라우저 — 긴 용도지역(근린상업지역·방화지구)+다른 법령 2건이 들어와도 개별공시지가 행 높이 %.1fpx(기준선 46px 의 2배 이내 · 예전 라이브 ~260px) · 용도지역 칸 글씨 10.5px · 칸 넘침 0 · 전체 문구 그대로 보임" % g93["priceRowH"], g93)
    # 공유지연명부 — 고딕·행 높이 22px·중복 0
    page.wait_for_function("() => !!document.getElementById('ledgerShareSheet')", timeout=20000)
    page.wait_for_timeout(400)
    gs = page.evaluate("""() => { const s = document.getElementById('ledgerShareSheet'); const tb = s.querySelector('.ledger-share-tbl');
      const rows = [...tb.querySelectorAll('tbody tr')]; const sn = rows.map(r => (r.children[0]||{}).innerText || '').filter(x => /^\\d{6}$/.test(x.trim()));
      return { font: getComputedStyle(s).fontFamily, rowH: rows.slice(0, 4).map(r => Math.round(r.getBoundingClientRect().height*10)/10),
        sn: sn, over: Math.max(0, ...rows.flatMap(r => [...r.children].map(td => td.scrollWidth - td.clientWidth))), txt: tb.innerText.replace(/\\s+/g,' ') }; }""")
    ok(gs["font"].strip().startswith("Gulim") and len(gs["sn"]) == 5 and len(set(gs["sn"])) == 5
       and all(20 <= h <= 26 for h in gs["rowH"]) and gs["over"] <= 1 and gs["txt"].count("2020년 03월 15일") >= 5 and "이하 여백" in gs["txt"],
       "공유지연명부 (+.95-1) 실브라우저 — 고딕 글꼴 · 5명 순번 중복 0 · 각 행 높이 %s px(20~26 촘촘) · 칸 넘침 0 · 변동일자·이하 여백 유지" % gs["rowH"], gs)
    ok(not console and not errs, "토지대장 실측 (+.95-1) JS 콘솔 오류 0 · 5xx 0", {"console": console[:3], "errs": errs[:3]})
    ctx.close()

    # ── (B2) 건물 탭 — 건물 기준시가(98-8 · 합정동 52 · 1041 아파트) + API bldg_std ──
    try:
        req = urllib.request.Request(BASE + "/api/lookup?q=" + urllib.parse.quote("부산광역시 동래구 사직동 98-8"), headers={"Cookie": "bibi_session=" + TOKEN} if TOKEN else {})
        with urllib.request.urlopen(req, timeout=60) as r:
            api98 = json.loads(r.read().decode())
    except Exception as e:
        api98 = {"err": str(e)[:120]}
    a98 = api98.get("bldg_std") if isinstance(api98, dict) else None
    ok(bool(a98) and a98.get("applicable") is True and a98.get("year") == 2027 and a98["current"].get("value") == 135641000 and a98["current"].get("per_m2") == 275000
       and [x["year"] for x in (a98.get("series") or [])] == [2022, 2023, 2024, 2025, 2026, 2027]
       and a98.get("note") == "국세청 기준시가 고시식 산출 참고값 (지자체 가감산 제외)",
       "건물 기준시가 API (+.95-2) — /api/lookup 사직동 98-8 응답 bldg_std.applicable=True · 2027년 ㎡당 275,000원 · 1억 3,564만원 · 2022~2027 6개 연도 · 안내문 `국세청 기준시가 고시식 산출 참고값 (지자체 가감산 제외)`",
       {"bldg": a98 if a98 else api98})

    console2, errs2 = [], []
    ctx2 = _ctx(); page2 = ctx2.new_page()
    page2.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and console2.append(m.text[:200]))
    page2.on("pageerror", lambda e: console2.append("PAGEERROR: " + str(e)[:200]))
    page2.on("response", lambda r: (r.status >= 500) and errs2.append("%d %s" % (r.status, r.url[:120])))
    PL = {"98-8": (35.196113, 129.064294), "합정동 52": (36.986332, 127.115016), "1041": (35.197809, 129.067471)}
    cur_pt = {"name": "98-8", "lat": 35.196113, "lng": 129.064294, "addr": "부산광역시 동래구 사직동 98-8"}

    def _qpb(route):
        route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": cur_pt["addr"], "jibun": cur_pt["addr"].split()[-1], "pnu": "", "polygons": [], "parcel_source": "vworld", "lat": cur_pt["lat"], "lng": cur_pt["lng"]}, ensure_ascii=False))
    page2.route("**/api/quick_parcel**", _qpb)
    bres = {}
    for nm, addr in (("98-8", "부산광역시 동래구 사직동 98-8"), ("합정동52", "경기도 평택시 합정동 52"), ("1041", "부산광역시 동래구 사직동 1041")):
        cur_pt["name"] = nm; cur_pt["addr"] = addr
        cur_pt["lat"], cur_pt["lng"] = (35.196113, 129.064294) if nm == "98-8" else ((36.986332, 127.115016) if nm == "합정동52" else (35.197809, 129.067471))
        page2.goto(BASE + "/map?addr=" + urllib.parse.quote(addr), wait_until="domcontentloaded")
        wait_lookup(page2); page2.wait_for_timeout(700)
        page2.evaluate("""() => { try { if (appState.customParcel) { appState.customParcel.lazyMode = false; appState.customParcel.tabPending = []; } const el = document.querySelector('.d-tab[data-dtab="building"]'); if (el) el.click(); } catch (e) {} }""")
        page2.wait_for_timeout(1300)
        bres[nm] = page2.evaluate("""() => { const acc = document.getElementById('bldAcc_stdprice'); const card = document.getElementById('bldgStdCard');
          const labels = card ? [...card.querySelectorAll('[data-bpt-xlabel]')] : [];
          const vis = labels.map(e => ({ t: e.textContent, op: getComputedStyle(e).opacity, r: e.getBoundingClientRect() })).filter(x => parseFloat(x.op) > 0.5);
          const ov = [];
          for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) { const a = vis[i].r, b = vis[j].r; if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) ov.push([i, j]); }
          const tip = acc ? (acc.querySelector('.val-help-bubble') || {}).innerText || '' : '';
          return { has: !!acc, title: acc ? acc.querySelector('summary').innerText.replace(/\\s+/g,' ').trim() : '', txt: card ? card.innerText.replace(/\\s+/g,' ').trim() : '',
            hits: card ? card.querySelectorAll('[data-bpt-idx]').length : 0, labelsVisible: vis.length, labelTxt: labels.map(e => e.textContent), xOverlap: ov.length,
            hasChartTitle: card ? (card.innerText.indexOf('연도별 건물 기준시가 추이') >= 0) : false,
            tip: tip.replace(/\\s+/g,' ').trim(),
            over: card ? Math.max(0, ...[...card.querySelectorAll('*')].filter(e => e.clientWidth > 0).map(e => e.scrollWidth - e.clientWidth)) : 0 }; }""")
        try:
            page2.locator("#bldAcc_stdprice").scroll_into_view_if_needed(timeout=3000)
        except Exception:
            pass
    b98, b52, b1041 = bres.get("98-8", {}), bres.get("합정동52", {}), bres.get("1041", {})
    ok(b98.get("has") and "최근 기준시가 (평당)" in b98.get("txt", "") and "909,091원/평" in b98.get("txt", "") and "1억 3,564만원" in b98.get("txt", "") and "전년 대비 ▼ 3.2%" in b98.get("txt", "")
       and "건물 기준시가 총액" in b98.get("txt", "") and "연면적 149.2평 × 기준시가" in b98.get("txt", "") and "2027년 기준" in b98.get("txt", "") and "㎡" not in b98.get("txt", "")
       and b98.get("hits") == 6 and b98.get("labelsVisible") == 6 and b98.get("xOverlap") == 0 and b98.get("hasChartTitle")
       and "건물 기준시가 안내" in b98.get("tip", "") and "재산세·취득세 등 지방세의 기준이 되는 건물 가격(참고값)이에요." in b98.get("tip", "") and "면적·구조·용도·위치·연식을 반영하며, 실제 매매 시세와는 다를 수 있어요." in b98.get("tip", "")
       and all(w not in (b98.get("txt", "") + " " + b98.get("tip", "")) for w in ("국세청", "지방세법", "고시 제2026-40호", "잔가율", "위치지수", "구조 철근콘크리트조", "용도 제1·2종 근린생활시설"))
       and b98.get("over", 9) <= 1,
       "건물 기준시가 98-8 (+.95-2·.96-3) 실페이지(.97 14번 — 차트 아래 4줄 회색 글자 삭제) — 건물 탭 `건물 기준시가` 아코디언 · 최근 기준시가(평당) 909,091원/평 · 총액 1억 3,564만원 · 전년 대비 ▼ 3.2% · 연도별 영역·꺾은선 차트 6개 연도('22~'27) 겹침 0 · 평 모드에 ㎡ 0 · 구조·위치지수·잔가율·고시번호 0건 · ? 툴팁은 쉬운 말 2줄 · 가로 넘침 0",
       b98)
    ok(bool(b52.get("has")) and "4억 2,169만원" in b52.get("txt", "") and "1,447,934원/평" in b52.get("txt", "") and "전년 대비 ▲ 0.7%" in b52.get("txt", "")
       and b52.get("hits") == 6 and b52.get("labelsVisible") == 6 and b52.get("xOverlap") == 0 and "㎡" not in b52.get("txt", "")
       and all(w not in b52.get("txt", "") for w in ("잔가율", "위치지수", "고시번호", "용도 자동차", "구조 철골조")) and b52.get("over", 9) <= 1,
       "건물 기준시가 합정동 52 (+.95-2·.96-3) 실페이지 — 정비공장(자동차관련시설 67 · 일반철골 95 · 잔가율 0.7975) 2027년 4억 2,169만원 · 1,447,934원/평 · 전년 대비 ▲ 0.7% · 6개 연도 차트",
       b52)
    ok(bool(b1041.get("has")) and "해당 없음" in b1041.get("title", "") and "공동주택 공시가격 기준" in b1041.get("txt", "") and b1041.get("hits") == 0,
       "건물 기준시가 1041 아파트 (+.95-2) 실페이지 — 공동주택은 `해당 없음` 안내(공동주택 공시가격 기준 · 차트 0개)",
       b1041)
    ok(not console2 and not errs2, "건물 기준시가 (+.95-2) JS 콘솔 오류 0 · 5xx 0", {"console": console2[:4], "errs": errs2[:3]})
    ctx2.close()

    # ── (B3) 매물관리 매물 상세 — 김해시 내동 155-28 (연립/다세대 · 전세 · 전유부 8호) ──
    def _api(method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        rq = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json", "Cookie": "bibi_session=" + TOKEN})
        with urllib.request.urlopen(rq, timeout=30) as r:
            return json.loads(r.read().decode())

    KADDR = "경상남도 김해시 내동 155-28"; KPNU = "4825011400115520000"
    try:
        arr = _api("GET", "/api/manager/listings").get("listings") or []
        lid = next((x["id"] for x in arr if x.get("title") == "T95 김해 내동 155-28 연립 전세"), None)
        if not lid:
            rr_ = _api("POST", "/api/manager/listings", {"title": "T95 김해 내동 155-28 연립 전세", "status": "가계약", "deal_type": "전세", "prop_type": "연립/다세대", "address": KADDR,
                                                           "price_man": 4500, "floor": "3층", "total_floor": "4층", "area_exclusive_sqm": 65.8, "area_supply_sqm": 78.6, "area_land_sqm": 244.9})
            lid = (rr_.get("listing") or rr_.get("item") or {}).get("id")
    except Exception:
        lid = None
    ok(bool(lid), "매물관리 (+.95-3~5) 검증용 매물 준비 — 경상남도 김해시 내동 155-28 · 연립/다세대 · 전세", {"id": lid})
    if lid:
        def _rooms(dongs=("",), per=2):
            out = []
            for fl in (1, 2, 3, 4):
                for d in dongs:
                    for i in range(per):
                        ho = f"{fl}{i+1:02d}" if not d else f"{d}{fl}{i+1:02d}"
                        ex = 65.8 if i == 0 else 42.1
                        sup = 78.6 if i == 0 else 51.2
                        out.append({"dong": d, "floor": f"{fl}층", "ho": ho, "exclusive_m2": ex, "supply_m2": sup})
            return out

        def _lookup_payload(rooms, with_ep=True):
            fl = [{"flrNoNm": f"{x}층", "area": 78.6 if x == 1 else 68.0, "mainPurpsCdNm": "다세대주택"} for x in (1, 2, 3, 4)]
            p = {"ok": True,
                 "place": {"name": "155-28", "address": "경남 김해시 내동 155-28", "lat": 35.234512, "lng": 128.889012, "pnu": KPNU, "maps_url": "", "naver_url": "", "source": "Kakao Map", "category": ""},
                 "places": [],
                 "land": {"pnu": KPNU, "loc": KADDR, "jimok": "대", "area": 244.9, "zone": "제2종일반주거지역", "official_won": 1530000, "official_ym": "2026/01", "trend": [890, 950, 1010, 1100, 1180, 1250, 1310], "trend_labels": ["2020", "2021", "2022", "2023", "2024", "2025", "2026"]},
                 "land_ownership": None, "road_ownership": None,
                 "building": {"plat_plc": KADDR + "번지", "new_plat_plc": "경상남도 김해시 금관대로1313번길 5 (내동)", "jibun_key": "155-28", "bld_nm": "", "main_purps": "다세대주택", "strct": "철근콘크리트구조",
                              "plat_area": 244.9, "arch_area": 70.5, "tot_area": 268.5, "grnd_flr": 4, "ugrnd_flr": 0, "hhld_cnt": 8, "parking_cnt": 0, "use_apr_day": "19910424", "approval_year": 1991},
                 "building_history": None, "building_source": "핀테이트 건축물대장", "building_source_note": "",
                 "prop_kind": "연립·다세대", "prop_kind_basis": "건축물대장 주용도(다세대주택)",
                 "exact_trades": [], "nearby_trades": [], "similar_trades": [], "trades_meta": {"years": 3}, "similar_meta": {}, "listings": [], "listing_meta": {},
                 "valuation": {"ok": True, "est_total": 45200000, "method_label": "실거래 기반 추정", "badge": "추정시세"},
                 "shop_house": None, "dong_data": None, "apt_commercial": None, "stores": [], "store_pnu": KPNU, "store_stdr_ym": "", "store_source": "",
                 "floors": fl, "floor_pnu": KPNU, "floor_fetched": "2027-01-02", "floor_source": "국토교통부 건축HUB 건축물대장 층별현황",
                 "floor_rent": None, "rent_market": None, "feasibility_excluded": None, "has_public_api_key": True, "polygons": [],
                 "partial_blocked": False, "partial_sources": [], "classifier_version": "2027.01.02.8"}
            if with_ep:
                p["exclusive_parts"] = {"available": True, "room_count": len(rooms), "rooms": rooms}
            else:
                p["exclusive_parts"] = {"available": False, "rooms": []}
            return p
        state = {"payload": _lookup_payload(_rooms(("",), 2), True)}

        console3, errs3 = [], []
        ctx3 = _ctx(); page3 = ctx3.new_page()
        page3.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and console3.append(m.text[:200]))
        page3.on("pageerror", lambda e: console3.append("PAGEERROR: " + str(e)[:200]))
        page3.on("response", lambda r: (r.status >= 500) and errs3.append("%d %s" % (r.status, r.url[:120])))

        def _qpk(route):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": KADDR, "jibun": "155-28", "pnu": KPNU, "polygons": [], "parcel_source": "vworld", "lat": 35.234512, "lng": 128.889012}, ensure_ascii=False))
        page3.route("**/api/quick_parcel**", _qpk)

        def _lkk(route):
            if "/api/lookup" in route.request.url:
                route.fulfill(status=200, content_type="application/json", body=json.dumps(state["payload"], ensure_ascii=False))
            else:
                route.continue_()
        page3.route("**/api/lookup?**", _lkk)
        def _ptab(route):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "building_history": None, "building_source": "", "building_source_note": "", "exclusive_parts": {"available": False, "rooms": []}, "stores": [], "floors": []}, ensure_ascii=False))
        page3.route("**/api/parcel_tab**", _ptab)
        page3.goto(BASE + "/manager", wait_until="domcontentloaded")
        page3.wait_for_timeout(2200)
        page3.evaluate("(id) => openEditModal(id)", lid)
        page3.wait_for_timeout(1300)
        page3.fill("#fAddress", KADDR)
        page3.click("#btnGeocode")
        page3.wait_for_function("() => { const w = document.getElementById('unitHoSelectWrap'); return w && getComputedStyle(w).display !== 'none'; }", timeout=30000)
        page3.wait_for_timeout(600)
        MG = r"""() => { const g = id => { const e = document.getElementById(id); if (!e) return null; const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { d: c.display, w: Math.round(r.width), fs: c.fontSize, fw: c.fontWeight, over: e.scrollWidth - e.clientWidth }; };
          const grid = document.getElementById('unitSelectGrid'); const ho = document.getElementById('fUnitHoSelect'); const fl = document.getElementById('fUnitFloorSelect');
          const labels = [...document.querySelectorAll('#listingForm .field label')]; const hint = document.querySelector('#listingForm .field-hint');
          const head = document.querySelector('#listingForm .form-section-head');
          return { unitHo: g('unitHoSelectWrap'), floorSel: g('floorSelectWrap'), floorInp: g('floorInputWrap'),
            cols: grid ? getComputedStyle(grid).gridTemplateColumns : '', flW: fl ? Math.round(fl.getBoundingClientRect().width) : 0, hoW: ho ? Math.round(ho.getBoundingClientRect().width) : 0,
            hoOpts: ho ? [...ho.options].map(o => o.textContent) : [], flOpts: fl ? [...fl.options].map(o => o.textContent) : [],
            hintLand: (document.getElementById('hintAreaLand') || {}).textContent, hintEx: (document.getElementById('hintAreaEx') || {}).textContent, hintSup: (document.getElementById('hintAreaSup') || {}).textContent,
            vLand: (document.getElementById('fAreaLand') || {}).value, vEx: (document.getElementById('fAreaEx') || {}).value,
            labelFs: labels.length ? getComputedStyle(labels[0]).fontSize : '', labelFw: labels.length ? getComputedStyle(labels[0]).fontWeight : '',
            hintFs: hint ? getComputedStyle(hint).fontSize : '', headFs: head ? getComputedStyle(head).fontSize : '', inputFs: (() => { const e = document.getElementById('fAreaLand'); return e ? getComputedStyle(e).fontSize : ''; })(),
            selFs: fl ? getComputedStyle(fl).fontSize : '' }; }"""
        m0 = page3.evaluate(MG)
        ok(m0["unitHo"] and m0["unitHo"]["d"] != "none" and m0["floorSel"] and m0["floorSel"]["d"] == "none" and m0["floorInp"] and m0["floorInp"]["d"] == "none",
           "전유부 선택 시 층/호실 선택 숨김 (+.95-3) 실브라우저 — 김해 내동 155-28(연립/다세대·전세 · 8호 전유부) 조회 직후 `동·층·호실 선택(건축물대장 전유부)` 만 보이고 `층 / 호실 선택(동일 지번 복수 임대 물건)`·`해당 층 / 호실` 입력칸은 숨김(display none)",
           {"unitHo": m0["unitHo"], "floorSel": m0["floorSel"], "floorInp": m0["floorInp"]})
        # 층 선택 → 호실 옵션
        idx1 = next((i for i, t in enumerate(m0["flOpts"]) if t.startswith("1층")), 1)
        page3.select_option("#fUnitFloorSelect", index=idx1)
        page3.wait_for_timeout(350)
        page3.evaluate("() => { const h = document.getElementById('fUnitHoSelect'); if (h.options.length > 1) { h.value = h.options[1].value; h.dispatchEvent(new Event('change')); } }")
        page3.wait_for_timeout(400)
        m1 = page3.evaluate(MG)
        ok(m1["hoOpts"] and any(x == "101호 · 공급 23.8평 / 전용 19.9평" for x in m1["hoOpts"]) and not any("㎡" in x or "(" in x for x in m1["hoOpts"] if "호 ·" in x)
           and m1["hintLand"] == "74.1평" and m1["hintSup"] == "23.8평" and m1["hintEx"] == "19.9평"
           and "㎡" not in m1["hintLand"] and "㎡" not in m1["hintEx"] and "㎡" not in m1["hintSup"],
           "면적 단위 하나만 (+.95-5) 실브라우저(평) — 1층 선택 후 호실 옵션 `101호 · 공급 23.8평 / 전용 19.9평`(㎡·괄호 병기 0) · 입력칸 힌트 `74.1평`·`23.8평`·`19.9평`(약 ㎡ 병기 0)",
           {"opts": m1["hoOpts"][:4], "hints": [m1["hintLand"], m1["hintSup"], m1["hintEx"]]})
        ok(m1["flW"] >= 90 and m1["flW"] <= 110 and m1["hoW"] >= m1["flW"] * 2.5 and m1["flW"] + m1["hoW"] + 8 <= m1["unitHo"]["w"] + 2
           and m1["labelFs"] == "14px" and m1["labelFw"] in ("700", "800") and m1["hintFs"] == "12px" and m1["headFs"] == "14.5px" and m1["inputFs"] == "14px" and m1["selFs"] == "14px",
           "매물 상세 폭·글꼴 (+.95-4) 실브라우저 — 층 드롭다운 %dpx(90~110) : 호실 드롭다운 %dpx(층의 %.1f배 · 잘림 0) · 라벨 %s(%s) · 입력/드롭다운 %s · 힌트 %s · 섹션 머리 %s (전부 공통 --fs-* 변수)" % (m1["flW"], m1["hoW"], m1["hoW"] / max(1, m1["flW"]), m1["labelFs"], m1["labelFw"], m1["inputFs"], m1["hintFs"], m1["headFs"]),
           {"cols": m1["cols"], "flW": m1["flW"], "hoW": m1["hoW"], "styles": [m1["labelFs"], m1["hintFs"], m1["headFs"], m1["inputFs"], m1["selFs"]]})
        # ㎡ 모드 전환
        page3.evaluate("() => document.getElementById('btnUnitToggle').click()")
        page3.wait_for_timeout(500)
        m2 = page3.evaluate(MG)
        ok(any(x == "101호 · 공급 78.6㎡ / 전용 65.8㎡" for x in m2["hoOpts"]) and not any("평" in x for x in m2["hoOpts"] if "호 ·" in x)
           and m2["hintLand"] == "244.9㎡" and m2["hintSup"] == "78.6㎡" and m2["hintEx"] == "65.8㎡" and "평" not in m2["hintLand"] + m2["hintEx"]
           and abs(float(m2["vLand"]) - 244.89) < 0.05,
           "면적 단위 하나만 (+.95-5) 실브라우저(㎡ 전환) — 단위를 ㎡ 로 바꾸면 호실 옵션 `101호 · 공급 78.6㎡ / 전용 65.8㎡` · 힌트 `244.9㎡`·`78.6㎡`·`65.8㎡` · 입력칸 숫자도 74.08→%s 로 환산" % m2["vLand"],
           {"opts": m2["hoOpts"][:4], "hints": [m2["hintLand"], m2["hintSup"], m2["hintEx"]], "vLand": m2["vLand"]})
        page3.evaluate("() => document.getElementById('btnUnitToggle').click()")
        page3.wait_for_timeout(350)
        # 전유부 없음 → 층/호실 선택 보임 (숨김 규칙이 정상 동작하는지 반대 확인)
        state["payload"] = _lookup_payload([], with_ep=False)
        page3.evaluate("() => { const f = document.getElementById('formModal'); }")
        page3.evaluate("() => { document.getElementById('fUnitHoSelect').innerHTML = '<option value=\"\">호실을 선택하세요</option>'; }")
        page3.evaluate("() => openEditModal(" + str(lid) + ")")
        page3.wait_for_timeout(1200)
        page3.fill("#fAddress", KADDR)
        page3.click("#btnGeocode")
        try:
            page3.wait_for_function("() => (typeof _lastExclusiveRooms !== 'undefined') && _lastExclusiveRooms.length === 0", timeout=20000)
        except Exception:
            pass
        page3.wait_for_timeout(900)
        m3 = page3.evaluate(MG)
        ok(m3["unitHo"] and m3["unitHo"]["d"] == "none" and m3["floorSel"] and m3["floorSel"]["d"] == "flex" and m3["floorInp"] and m3["floorInp"]["d"] == "none",
           "층/호실 선택 유지 (+.95-3) 실브라우저 — 전유부가 없는 필지(같은 지번 복수 임대 물건)는 예전처럼 `층 / 호실 선택` 드롭다운이 보이고 전유부 선택은 숨김",
           {"unitHo": m3["unitHo"], "floorSel": m3["floorSel"]})
        ok(not console3 and not errs3, "매물 상세 (+.95-3~5) JS 콘솔 오류 0 · 5xx 0", {"console": console3[:4], "errs": errs3[:3]})
        ctx3.close()

        # ── (B4) 여러 동(3단) 드롭다운 — 1440 · 390 폭에서 안 잘림 ──
        state["payload"] = _lookup_payload(_rooms(("101동", "102동"), 1), True)
        for W, H, tag in ((1440, 900, "pc"), (390, 844, "mobile")):
            console4, errs4 = [], []
            ctx4 = _ctx(width=W, height=H); page4 = ctx4.new_page()
            page4.on("pageerror", lambda e: errs4.append("PE:" + str(e)[:150]))
            page4.route("**/api/quick_parcel**", _qpk)
            page4.route("**/api/lookup?**", _lkk)
            page4.route("**/api/parcel_tab**", _ptab)
            page4.goto(BASE + "/manager", wait_until="domcontentloaded")
            page4.wait_for_timeout(2000)
            page4.evaluate("(id) => openEditModal(id)", lid)
            page4.wait_for_timeout(1200)
            page4.fill("#fAddress", KADDR)
            page4.click("#btnGeocode")
            try:
                page4.wait_for_function("() => { const w = document.getElementById('unitHoSelectWrap'); return w && getComputedStyle(w).display !== 'none' && !document.getElementById('fUnitDongSelect').hidden; }", timeout=20000)
            except Exception:
                pass
            page4.wait_for_timeout(500)
            mm = page4.evaluate("""() => { const grid = document.getElementById('unitSelectGrid'); const d = document.getElementById('fUnitDongSelect'); const f = document.getElementById('fUnitFloorSelect'); const h = document.getElementById('fUnitHoSelect');
              const gr = grid.getBoundingClientRect();
              return { cls: grid.className, cols: getComputedStyle(grid).gridTemplateColumns, gridW: Math.round(gr.width),
                dong: { w: Math.round(d.getBoundingClientRect().width), hidden: d.hidden, over: d.scrollWidth - d.clientWidth },
                floor: { w: Math.round(f.getBoundingClientRect().width), over: f.scrollWidth - f.clientWidth }, ho: { w: Math.round(h.getBoundingClientRect().width), over: h.scrollWidth - h.clientWidth },
                overSel: Math.max(d.scrollWidth - d.clientWidth, f.scrollWidth - f.clientWidth, h.scrollWidth - h.clientWidth) }; }""")
            if tag == "pc":
                ok(mm["cls"].find("multi") >= 0 and len(mm["cols"].split()) == 3 and mm["dong"]["w"] >= 90 and mm["dong"]["w"] <= 120
                   and mm["floor"]["w"] >= 80 and mm["floor"]["w"] <= 100 and mm["ho"]["w"] > mm["floor"]["w"] * 2 and mm["overSel"] <= 1,
                   "여러 동 드롭다운 폭 (+.95-4) PC 1440 — 3단(동 %dpx · 층 %dpx · 호실 %dpx) · 호실이 가장 넓고 넘침 0" % (mm["dong"]["w"], mm["floor"]["w"], mm["ho"]["w"]), mm)
            else:
                ok(mm["cls"].find("multi") >= 0 and mm["dong"]["w"] >= mm["gridW"] - 2 and mm["floor"]["w"] <= 95 and mm["ho"]["w"] > mm["floor"]["w"]
                   and mm["overSel"] <= 1 and len(mm["cols"].split()) == 2,
                   "여러 동 드롭다운 폭 (+.95-4) 폰 390 — 동은 한 줄 전체 폭(%dpx/%dpx) · 아래 줄은 층 %dpx + 호실 %dpx 로 잘리지 않게 · 넘침 0" % (mm["dong"]["w"], mm["gridW"], mm["floor"]["w"], mm["ho"]["w"]), mm)
            ok(not errs4, "여러 동 드롭다운 (+.95-4) %s 페이지 오류 0" % tag, errs4[:3])
            ctx4.close()
    return



def check_96(browser):
    """[2027.01.02.9] .96 — 1) 공시지가·건물 기준시가 설정 단위 하나만 표시 · 2) 추이 차트 X축 연도 겹침 0 ·
    3) 건물 기준시가를 공용 PriceTrendChart(2칸 카드 + 영역·꺾은선 차트)로 통일 ·
    4) 사업성 분석 1단계 [분석 시작 →] 바로 위 주인 호가 입력 → 2·3단계 반영·3단계 중복 입력칸 제거."""
    import re as _re
    from pathlib import Path as _Path
    ROOT = _Path(__file__).resolve().parent.parent

    def _read(rel):
        return (ROOT / rel).read_text(encoding="utf-8", errors="replace")

    MAPJS = _read("map.js"); MAPCSS = _read("map.css"); DECKJS = _read("deck_ui.js"); DECKCSS = _read("deck_ui.css")
    PTC = _read("modules/price_trend_chart.js"); MGRJS = _read("manager.js")

    # ── (S1) 단위 통일 · X축 겹침 · 공용 모듈 일반화 정적 ──
    ok("var subOther" not in PTC and "subOther =" not in PTC and 'PriceTrendChart.prototype.areaText = function (sqm)' in PTC
       and "commaFixed(v / this.py, 1) + \"평\"" in PTC
       and 'esc(this.areaLabel) + " " + esc(this.areaText(n.landSqm)) + " × " + esc(this.totalSuffix)' in PTC
       and 'this.basisText || (ymTxt ? ymTxt + " 기준" : "최근 기준")' in PTC,
       "단위 통일 (+.96-1) 정적 — price_trend_chart.js: 반대 단위 병기(subOther) 제거 · 총액 카드 면적을 areaText(평 소수1자리/㎡)로 설정 단위 하나만 · 기준 줄에는 기준일만 표시")
    ok("var every = Math.max(1, Math.ceil(len / 16))" not in PTC
       and "var MAX_X_LABELS = 7" in PTC
       and "PriceTrendChart.prototype.labelVisibleFlags = function (len)" in PTC
       and "var every = Math.max(1, Math.ceil((len - 1) / (MAX_X_LABELS - 1)));" in PTC
       and "var minGap = Math.max(2, Math.round(every * 0.65));" in PTC
       and "flags[lastIdx] = true;" in PTC
       and "if (flags[k] && (lastIdx - k) < minGap) flags[k] = false;" in PTC
       and "function applyLabelVisibility(idx)" in PTC and "rectsOverlap(ar, r)" in PTC and "getBoundingClientRect()" in PTC,
       "X축 연도 겹침 (+.96-2) 정적 — len<=7 전부 · len>7 최대 7개 내외(every=ceil((len-1)/6)) · 마지막 해 강제 표시 + 직전 라벨 간격 minGap 미만이면 숨김 · 호버 시 활성 라벨과 실제 사각형(getBoundingClientRect) 겹치는 이웃 임시 숨김")
    ok("this.mainTitle = opts.mainTitle || \"최근 공시지가\"" in PTC
       and "this.totalTitle = opts.totalTitle || \"공시지가 총액\"" in PTC
       and "this.chartTitle = opts.chartTitle || \"연도별 공시지가 추이\"" in PTC
       and "this.basisText = opts.basisText || opts.basisDate || \"\"" in PTC
       and "this.areaLabel = opts.areaLabel || \"대지\"" in PTC
       and "this.ariaLabel = opts.ariaLabel || \"연도별 개별공시지가 추이 영역·꺾은선 차트\"" in PTC
       and "this.dataAttr = opts.dataAttr || \"pt\"" in PTC
       and "this.cardIdPrefix = opts.cardIdPrefix || \"\"" in PTC
       and "PriceTrendChart.prototype._da = function (name) { return \"data-\" + this.dataAttr + \"-\" + name; };" in PTC
       and "this._da(\"xlabel\")" in PTC and "this._da(\"idx\")" in PTC,
       "공용 차트 일반화 (+.96-3) 정적 — price_trend_chart.js 옵션 mainTitle·totalTitle·chartTitle·basisText/basisDate·areaLabel·ariaLabel·dataAttr·cardIdPrefix · 토지 공시지가는 기본 옵션 그대로(data-pt-* 유지)")
    ok("function bldgStdTrendData(p)" in MAPJS and "function bldgStdChartOpts(p)" in MAPJS and "function bindBldgStdChart(p)" in MAPJS
       and "window.PriceTrendChart.render(bldgStdTrendData(p), bldgStdChartOpts(p))" in MAPJS
       and "window.PriceTrendChart.mount(host, bldgStdTrendData(p), bldgStdChartOpts(p))" in MAPJS
       and 'mainTitle: "최근 기준시가"' in MAPJS and 'totalTitle: "건물 기준시가 총액"' in MAPJS
       and 'chartTitle: "연도별 건물 기준시가 추이"' in MAPJS and 'basisText: (s && s.year) ? `${s.year}년 기준` : ""' in MAPJS
       and 'areaLabel: "연면적"' in MAPJS and 'totalSuffix: "기준시가"' in MAPJS
       and 'dataAttr: "bpt"' in MAPJS and 'cardIdPrefix: "bldgStd"' in MAPJS
       and 'mainValueId: "bldgStdPerM2"' in MAPJS and 'totalValueId: "bldgStdValue"' in MAPJS
       and "bindBldgAccEvents(p);\n    bindBldgStdChart(p);" in MAPJS
       and "f.location" not in MAPJS.split("function renderBldgStdPriceHtml(p)")[1].split("function syncExternalMapLinks")[0]
       and "facRows" not in MAPJS and "bldgStdFactors" not in MAPJS and "bldgStdNote" not in MAPJS
       and ".bldg-std-row" not in MAPCSS and ".bldg-std-bars" not in MAPCSS and ".bldg-std-head" not in MAPCSS
       and ".bldg-std-factors" not in MAPCSS and ".bldg-std-note" not in MAPCSS
       and "건물 기준시가 안내" in MAPJS,
       "건물 기준시가 공용 차트 전환 (+.96-3 · .97 14번) 정적 — map.js renderBldgStdPriceHtml 이 PriceTrendChart 를 옵션으로 재사용(2022~2027 series→만원/㎡ 추이) · 위치지수 공시지가도 fmtUnitPrice 설정 단위 · .97: 차트 아래 산출 근거 4줄(#bldgStdFactors·#bldgStdNote·facRows) 삭제 · 예전 막대 CSS 정리 · ID(bldgStdCard·bldgStdValue) 유지")

    # ── (S2) 4번 — 1단계 주인 호가 이동 정적 ──
    ok("function askManOf(inputs)" in DECKJS and "function askOverrides(inputs, key, askMan)" in DECKJS
       and "function askRowHtml(extraCls)" in DECKJS
       and "var askDockHtml = (S.step === 1 && S.tab !== 'vault' && askVisibleForTarget()) ? '<div class=\"deck-ask-dock no-print\" id=\"deckAskDock\">' + askRowHtml('deck-ask-step1') + '</div>' : '';" in DECKJS
       and "function askVisibleForTarget()" in DECKJS
       and "deckAskCompact" not in DECKJS and ".deck-ask-mini" not in DECKCSS
       and "if (S.step === 1) { markDraftEdited(); return; }" in DECKJS
       and "var askMan = askManOf(inputs);\n    var landAskApplied = !!(includeLand && askMan > 0);\n    if (landAskApplied) landEst = askMan;" in DECKJS
       and DECKJS.count("askManOf(inputs)") >= 6
       and "askApplied ? askMan : Math.max(0, num(inputs.priceMan, 0))" in DECKJS
       and "askApplied ? askMan : Math.max(0, num(inputs.buyPriceMan, 0))" in DECKJS
       and "askApplied ? askMan : Math.max(0, num(inputs.salePriceMan, 0))" in DECKJS
       and DECKJS.count('askMan: askMan, askApplied: askApplied') >= 3 and 'askApplied: askApplied, askMan: askMan' in DECKJS,
       "주인 호가 1단계 이동 (+.96-4) 정적 — 1단계 [분석 시작 →] 바로 위 #deckAskDock/ #deckAskRow · 3단계 중복 입력칸(deckAskCompact/deck-ask-mini) 제거 · calcRebuild 토지가=호가(landAskApplied) · calcBuyhold/Flip/Live/Sell 도 askManOf 단일 헬퍼로 호가 반영(직접 고친 입력칸은 우선)")
    ok('"사업성 분석 1단계의 [분석 시작] 버튼 바로 위에서 주인 호가를 먼저 입력할 수 있게 옮겼습니다. 입력한 호가는 2단계 사업비·대출·수익률과 3단계 리포트에 모두 반영되며, 비우면 기존 추정시세 그대로입니다."' in MGRJS
       and 'title: ".96 — 공시지가·기준시가 단위 하나만 · 연도 겹침 수정 · 기준시가 차트 통일 · 주인 호가 1단계 이동"' in MGRJS,
       "업데이트 이력 (.96) — 2027.01.02.9 · 4항목(단위·연도겹침·기준시가 차트·주인 호가 1단계) · 쉬운 문구")

    # ══ 브라우저 실측 ═══════════════════════════════════════════════════════════
    import inspect as _inspect
    _src94 = _inspect.getsource(check_94)
    FAKE_KAKAO_96 = _re.search(r'FAKE_KAKAO_94 = r"""(.*?)"""', _src94, _re.S).group(1)

    def _ctx(width=1440, height=900):
        c = browser.new_context(viewport={"width": width, "height": height}, locale="ko-KR")
        if TOKEN:
            c.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        c.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_manager_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){} window.__rv94Pano={lat:35.196250,lng:129.064500};")
        c.route("**/dapi.kakao.com/v2/maps/sdk.js**", lambda r: r.fulfill(status=200, content_type="application/javascript", body=FAKE_KAKAO_96, headers={"Access-Control-Allow-Origin": "*"}))

        def _cfg(route):
            try:
                r = route.fetch(); j = r.json()
            except Exception:
                j = {"ok": True}
            j["kakaoJsKey"] = "testjs"
            route.fulfill(status=200, content_type="application/json", body=json.dumps(j, ensure_ascii=False))
        c.route("**/api/config**", _cfg)
        return c

    P98 = {"lat": 35.196113, "lng": 129.064294, "addr": "부산광역시 동래구 사직동 98-8", "pnu": "2626010900100980008"}

    def _open_land(page, width=1440):
        def _qp(route):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": P98["addr"], "jibun": "98-8", "pnu": P98["pnu"], "polygons": [], "parcel_source": "vworld", "lat": P98["lat"], "lng": P98["lng"]}, ensure_ascii=False))
        page.route("**/api/quick_parcel**", _qp)
        page.goto(BASE + "/map?addr=" + urllib.parse.quote(P98["addr"]), wait_until="domcontentloaded")
        wait_lookup(page); page.wait_for_timeout(800)
        page.evaluate("""() => { try { if (appState.customParcel) { appState.customParcel.lazyMode = false; appState.customParcel.tabPending = []; } appState.dtab = 'land';
          document.querySelectorAll('.d-tab').forEach(b => b.classList.toggle('active', b.dataset.dtab === 'land')); const acc = landAccState(appState.customParcel); acc.open.jiga = true; renderSidebar(); } catch (e) {} }""")
        page.wait_for_timeout(700)

    def _open_building(page):
        page.evaluate("""() => { const el = document.querySelector('.d-tab[data-dtab="building"]'); if (el) el.click(); }""")
        page.wait_for_timeout(1300)

    CHART_JS = r"""(o) => {
      const prefix = o.prefix, host = document.querySelector(o.sel);
      if (!host) return { none: true };
      const labels = [...host.querySelectorAll('[data-' + prefix + '-xlabel]')].map(e => ({ i: +e.getAttribute('data-' + prefix + '-xlabel'), t: e.textContent, op: parseFloat(getComputedStyle(e).opacity), r: (() => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width }; })() }));
      const vis = labels.filter(x => x.op > 0.5 && x.r.w > 0);
      const overlaps = [];
      for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i].r, c = vis[j].r;
        if (!(a.r <= c.l || c.r <= a.l || a.b <= c.t || c.b <= a.t)) overlaps.push([vis[i].i, vis[j].i]);
      }
      const cards = [...host.querySelectorAll('.pt-card')].map(e => e.innerText.replace(/\s+/g, ' ').trim());
      const sub = [...host.querySelectorAll('.pt-card-s')].map(e => e.innerText.replace(/\s+/g, ' ').trim());
      return { none: false, count: host.querySelectorAll('[data-' + prefix + '-idx]').length,
        main: (host.querySelector('[data-' + prefix + '-main]') || {}).innerText || '',
        total: (host.querySelector('[data-' + prefix + '-total]') || {}).innerText || '',
        yoy: (host.querySelector('[data-' + prefix + '-yoy]') || {}).innerText || '',
        cards, sub, txt: host.innerText.replace(/\s+/g, ' ').trim(),
        chartTitle: (host.querySelector('.pt-chart-title') || {}).innerText || '',
        svgW: host.querySelector('.pt-svg') ? host.querySelector('.pt-svg').getBoundingClientRect().width : 0,
        labels: labels.map(x => ({ i: x.i, t: x.t, op: x.op })), visCount: vis.length, overlaps,
        over: Math.max(0, ...[...host.querySelectorAll('*')].filter(e => e.clientWidth > 0).map(e => e.scrollWidth - e.clientWidth)) };
    }"""

    # ── (B1) PC 1440 — 토지 공시지가 추이(25개년) 단위 하나만 + 연도 겹침 0 + 호버 이웃 숨김 ──
    console, errs = [], []
    ctx = _ctx(1440, 900); page = ctx.new_page()
    page.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    _open_land(page, 1440)
    lp = page.evaluate(CHART_JS, {"prefix": "pt", "sel": "#landJigaTrend"})
    ok(not lp.get("none") and lp.get("count") == 25 and 5 <= lp.get("visCount", 0) <= 7
       and lp.get("overlaps") == [] and lp.get("main") == "10,912,396원/평"
       and "㎡" not in lp.get("main", "") and "㎡" not in lp.get("total", "") and all("㎡" not in s for s in lp.get("sub", []))
       and lp.get("sub") == ["2026/01 기준", "대지 68.5평 × 공시지가"] and "7억 4,768만원" in lp.get("total", "")
       and lp.get("chartTitle") == "연도별 공시지가 추이",
       "공시지가 추이 (+.96-1·2) PC 1440 평 모드 — 25개년 중 연도 라벨 %d개만 표시(겹침 0건, getBoundingClientRect 실측) · 최근 공시지가 10,912,396원/평 · 총액 7억 4,768만원 · 대지 68.5평 × 공시지가 · ㎡ 병기 0건 · 가로 넘침 %.1f" % (lp.get("visCount", 0), lp.get("over", 0)),
       lp)
    # 호버 — 숨겨 둔 '25(i=23) 활성 시 이웃 '26(24) 과 겹치지 않게 임시 숨김
    hov = page.evaluate("""() => { const host = document.getElementById('landJigaTrend'); const h = host.querySelector('[data-pt-idx="23"]');
      h.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false })); const lab = [...host.querySelectorAll('[data-pt-xlabel]')].map(e => ({ i: +e.getAttribute('data-pt-xlabel'), op: parseFloat(getComputedStyle(e).opacity), r: e.getBoundingClientRect() }));
      const vis = lab.filter(x => x.op > 0.5); const ov = [];
      for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) { const a = vis[i].r, b = vis[j].r; if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) ov.push([vis[i].i, vis[j].i]); }
      const tip = host.querySelector('[data-pt-tip]'); const tipTxt = tip ? tip.innerText.replace(/\\s+/g, ' ') : '';
      const res = { ov, activeOp: lab[23].op, lastOp: lab[24].op, tipTxt, visCount: vis.length };
      host.querySelector('[data-pt-wrap]').dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
      return res; }""")
    ok(hov.get("activeOp", 0) > 0.5 and hov.get("ov") == [] and "2025년" in hov.get("tipTxt", "") and "원/평" in hov.get("tipTxt", ""),
       "공시지가 추이 호버 (+.96-2) PC 1440 — 숨겨져 있던 '25(2025년)에 마우스를 올리면 그 해 라벨이 보이고 겹치는 이웃('26)은 임시 숨김 · 표시 라벨끼리 겹침 0건 · 툴팁 `2025년 · 원/평`",
       hov)
    # 단위 토글 — 열려 있는 공시지가 추이 카드 즉시 재렌더
    page.click("#btnUnitToggle"); page.wait_for_timeout(650)
    ls = page.evaluate(CHART_JS, {"prefix": "pt", "sel": "#landJigaTrend"})
    open_after = page.evaluate("() => { const d = document.getElementById('landAccJiga'); return !!(d && d.open); }")
    ok(open_after and ls.get("main") == "3,301,000원/㎡" and ls.get("sub") == ["2026/01 기준", "대지 226.5㎡ × 공시지가"]
       and "평" not in ls.get("main", "") and "평" not in ls.get("total", "") and all("평" not in s for s in ls.get("sub", []))
       and ls.get("overlaps") == [] and 5 <= ls.get("visCount", 0) <= 7,
       "공시지가 추이 (+.96-1) PC 1440 ㎡ 전환 — 토글 즉시 열린 카드 재렌더(아코디언 열림 유지) · 3,301,000원/㎡ · 대지 226.5㎡ × 공시지가 · 평 병기 0건 · 연도 겹침 0건",
       ls)
    # 건물 탭 — 98-8 (평 모드로 되돌린 뒤)
    page.click("#btnUnitToggle"); page.wait_for_timeout(650)
    _open_building(page)
    bp = page.evaluate(CHART_JS, {"prefix": "bpt", "sel": "#bldgStdCard"})
    ok(not bp.get("none") and bp.get("count") == 6 and bp.get("visCount") == 6 and bp.get("overlaps") == []
       and bp.get("main") == "909,091원/평" and bp.get("total") == "1억 3,564만원" and "전년 대비 ▼ 3.2%" in bp.get("yoy", "")
       and bp.get("chartTitle") == "연도별 건물 기준시가 추이" and len(bp.get("cards", [])) == 2
       and "최근 기준시가 (평당)" in bp.get("cards", [""])[0] and "건물 기준시가 총액" in bp.get("cards", ["", ""])[1]
       and bp.get("sub") == ["2027년 기준", "연면적 149.2평 × 기준시가"]
       and "㎡" not in bp.get("txt", "") and all(w not in bp.get("txt", "") for w in ("국세청", "잔가율", "위치지수", "고시번호", "연면적 149.2평 × 기준시가\n지수"))
       and "건물 기준시가 안내" not in bp.get("txt", "") and bp.get("over", 9) <= 1,
       "건물 기준시가 (+.96-1·3 · .97 14번) PC 1440 평 모드 — 토지 공시지가와 같은 2칸 카드(최근 기준시가 평당 909,091원/평 · 총액 1억 3,564만원 · 전년 대비 ▼ 3.2%%) + 연도별 영역·꺾은선 차트 6개 연도('22~'27) 겹침 0 · 연면적 149.2평 × 기준시가 · 차트 아래 4줄(국세청·잔가율·위치지수·고시번호) 0건 · ㎡ 병기 0건 · 가로 넘침 %.1f" % (bp.get("over", 0)),
       bp)
    # 건물 차트 호버
    bhov = page.evaluate("""() => { const host = document.getElementById('bldgStdCard'); const h = host.querySelector('[data-bpt-idx="0"]');
      h.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false })); const tip = host.querySelector('[data-bpt-tip]');
      const r = { tipTxt: tip ? tip.innerText.replace(/\\s+/g, ' ') : '', hidden: tip ? tip.hidden : true,
        dotCx: (host.querySelector('[data-bpt-dot]') || {}).getAttribute ? host.querySelector('[data-bpt-dot]').getAttribute('cx') : '' };
      host.querySelector('[data-bpt-wrap]').dispatchEvent(new MouseEvent('mouseleave', { bubbles: true })); return r; }""")
    ok(bhov.get("hidden") is False and "2022년" in bhov.get("tipTxt", "") and "원/평" in bhov.get("tipTxt", "") and "첫 기준 연도" in bhov.get("tipTxt", ""),
       "건물 기준시가 차트 호버/터치 (+.96-3) — '22(2022년)에 올리면 툴팁 `2022년 · 원/평(평 모드) · 첫 기준 연도` 표시 · 활성 점 이동", bhov)
    # 건물 탭에서 단위 토글 즉시 재렌더
    page.click("#btnUnitToggle"); page.wait_for_timeout(700)
    bs = page.evaluate(CHART_JS, {"prefix": "bpt", "sel": "#bldgStdCard"})
    b_open_after = page.evaluate("() => { const d = document.getElementById('bldAcc_stdprice'); return !!(d && d.open); }")
    ok(b_open_after and bs.get("main") == "275,000원/㎡" and bs.get("sub") == ["2027년 기준", "연면적 493.24㎡ × 기준시가"]
       and "평" not in bs.get("txt", "") and bs.get("overlaps") == [] and bs.get("count") == 6
       and "개별공시지가" not in bs.get("txt", "") and "국세청" not in bs.get("txt", ""),
       "건물 기준시가 (+.96-1 · .97 14번) PC 1440 ㎡ 전환 — 토글 즉시 열린 카드 재렌더(아코디언 열림 유지) · 275,000원/㎡ · 연면적 493.24㎡ × 기준시가 · 차트만(위치지수·공시지가·국세청 문구 0) · 평 병기 0건",
       bs)
    ok(not console and not errs, "단위·겹침·기준시가 차트 (+.96-1~3) JS 콘솔 오류 0 · 5xx 0", {"console": console[:3], "errs": errs[:3]})
    ctx.close()

    # ── (B2) 폰 390 — 25개년 토지 · 6개년 건물 둘 다 연도 겹침 0 ──
    consoleP, errsP = [], []
    ctxP = _ctx(390, 844); pageP = ctxP.new_page()
    pageP.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and consoleP.append(m.text[:200]))
    pageP.on("pageerror", lambda e: consoleP.append("PAGEERROR: " + str(e)[:200]))
    _open_land(pageP, 390)
    pl = pageP.evaluate(CHART_JS, {"prefix": "pt", "sel": "#landJigaTrend"})
    ok(not pl.get("none") and pl.get("count") == 25 and 5 <= pl.get("visCount", 0) <= 7 and pl.get("overlaps") == [] and pl.get("over", 9) <= 1,
       "공시지가 추이 (+.96-2) 폰 390 — 25개년 중 연도 라벨 %d개 표시 · getBoundingClientRect 겹침 0건 · 차트 폭 %.0fpx · 가로 넘침 %.1f" % (pl.get("visCount", 0), pl.get("svgW", 0), pl.get("over", 0)),
       pl)
    _open_building(pageP)
    pb = pageP.evaluate(CHART_JS, {"prefix": "bpt", "sel": "#bldgStdCard"})
    ok(not pb.get("none") and pb.get("count") == 6 and pb.get("visCount") == 6 and pb.get("overlaps") == [] and pb.get("over", 9) <= 1,
       "건물 기준시가 (+.96-2·3) 폰 390 — 6개 연도 라벨 모두 표시 · 겹침 0건 · 차트 폭 %.0fpx · 가로 넘침 %.1f" % (pb.get("svgW", 0), pb.get("over", 0)),
       pb)
    ok(not consoleP and not errsP, "폰 390 (+.96-1~3) JS 콘솔 오류 0", {"console": consoleP[:3]})
    ctxP.close()

    # ── (B3) #4 사업성 분석 1단계 주인 호가 → 2·3단계 반영 ──
    consoleD, errsD = [], []
    ctxD = _ctx(1440, 900); pageD = ctxD.new_page()
    pageD.on("console", lambda m: (m.type == "error") and ("Failed to load resource" not in m.text) and consoleD.append(m.text[:200]))
    pageD.on("pageerror", lambda e: consoleD.append("PAGEERROR: " + str(e)[:300]))
    def _qpD(route):
        route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "address": P98["addr"], "jibun": "98-8", "pnu": P98["pnu"], "polygons": [], "parcel_source": "vworld", "lat": P98["lat"], "lng": P98["lng"]}, ensure_ascii=False))
    pageD.route("**/api/quick_parcel**", _qpD)
    pageD.goto(BASE + "/map?addr=" + urllib.parse.quote(P98["addr"]), wait_until="domcontentloaded")
    wait_lookup(pageD); pageD.wait_for_timeout(800)
    # [2027.01.02.9] .96 4번 검증 격리 — 이 지번에 남아 있는 사업성 분석 임시저장(서버+로컬)을 비우고 기본값에서 시작한다
    try:
        _rq = urllib.request.Request(BASE + "/api/deck_draft?pnu=" + P98["pnu"], method="DELETE", headers={"Cookie": "bibi_session=" + TOKEN})
        with urllib.request.urlopen(_rq, timeout=30) as _rr:
            _rr.read()
    except Exception:
        pass
    pageD.evaluate("(pnu) => { try { localStorage.removeItem('bibi_deck_draft_v1:' + pnu); } catch (e) {} }", P98["pnu"])
    pageD.click("#btnFeasibility"); pageD.wait_for_timeout(1100)
    pageD.click("#deckTargets [data-deck-target='buyer']"); pageD.wait_for_timeout(600)
    cardsD = pageD.evaluate("() => [...document.querySelectorAll('[data-deck-purpose]')].map(e => e.dataset.deckPurpose + (e.classList.contains('on') ? '*' : ''))")
    if not any(c.startswith("rebuild*") for c in cardsD):
        pageD.click("[data-deck-purpose='rebuild']"); pageD.wait_for_timeout(700)
    geo = pageD.evaluate("""() => { const r = document.getElementById('deckAskRow'), b = document.getElementById('btnDeckStart'), i = document.getElementById('deckAskInput');
      const rr = r ? r.getBoundingClientRect() : null, rb = b ? b.getBoundingClientRect() : null;
      return { row: !!r, input: !!i, dock: !!document.getElementById('deckAskDock'), rowB: rr && rr.bottom, btnT: rb && rb.top,
        above: !!(rr && rb && rr.bottom <= rb.top + 1), label: r ? r.innerText.replace(/\\s+/g, ' ').slice(0, 60) : '' }; }""")
    ok(geo.get("row") and geo.get("input") and geo.get("dock") and geo.get("above") and "주인 호가" in geo.get("label", "")
       and geo.get("btnT", 0) > 0 and abs((geo.get("btnT", 0) - geo.get("rowB", 0))) <= 40,
       "사업성 분석 1단계 주인 호가 (+.96-4) — `주인 호가(선택)` 입력칸(#deckAskInput)이 [분석 시작 →] 버튼 바로 위(버튼 윗선 %.0f vs 입력줄 밑선 %.0f, 간격 %.0fpx)에 위치" % (geo.get("btnT", 0), geo.get("rowB", 0), geo.get("btnT", 0) - geo.get("rowB", 0)),
       geo)
    pageD.click("#btnDeckStart")
    for _ in range(70):
        if pageD.evaluate("() => DeckUI.state().step") == 2: break
        pageD.wait_for_timeout(300)
    pageD.wait_for_timeout(900)
    base = pageD.evaluate("""() => { const S = DeckUI.state(); const r = DeckCalc.calcRebuild(S.inputs.rebuild, S.D, S.cases);
      const ins0 = Object.assign({}, S.inputs.rebuild); ins0._askMan = 0; const r0 = DeckCalc.calcRebuild(ins0, S.D, S.cases);
      return { ask: S.askMan, landEst: r.landEstMan, applied: r.landAskApplied, total: r.totalProjectCostMan, equity: r.equityMan,
        profit: r.profitMan, landLoan: r.landLoanMan, roe: r.roePct, baseTotal: r0.totalProjectCostMan, baseLand: r0.landEstMan }; }""")
    ok(base.get("ask") in (None, 0) and base.get("applied") is False and base.get("landEst") == base.get("baseLand") == 142495
       and base.get("total") == base.get("baseTotal") == 319550 and base.get("landLoan") == 99747,
       "주인 호가 미입력 (+.96-4) — 기존과 동일(추정시세 기본값): 토지 142,495만원 · 총사업비 31억 9,550만원 · 토지대출 99,747만원 · 호가 미적용",
       base)
    pageD.click("[data-deck-back1]"); pageD.wait_for_timeout(900)
    pageD.fill("#deckAskInput", "120000"); pageD.wait_for_timeout(400)
    fillSt = pageD.evaluate("() => ({ v: (document.getElementById('deckAskInput') || {}).value || '', diff: (document.getElementById('deckAskDiff') || {}).innerText || '', ask: DeckUI.state().askMan })")
    pageD.click("#btnDeckStart")
    for _ in range(70):
        if pageD.evaluate("() => DeckUI.state().step") == 2: break
        pageD.wait_for_timeout(300)
    pageD.wait_for_timeout(1000)
    ap = pageD.evaluate("""() => { const S = DeckUI.state(); const r = DeckCalc.calcRebuild(S.inputs.rebuild, S.D, S.cases);
      const out = document.querySelector('[data-deck-out="rebuild"]');
      return { ask: S.askMan, landEst: r.landEstMan, applied: r.landAskApplied, total: r.totalProjectCostMan, equity: r.equityMan,
        profit: r.profitMan, landLoan: r.landLoanMan, roe: r.roePct, outTxt: out ? out.innerText.replace(/\\s+/g, ' ').slice(0, 5000) : '' }; }""")
    ok(fillSt.get("ask") == 120000 and ap.get("ask") == 120000 and ap.get("applied") is True and ap.get("landEst") == 120000
       and ap.get("landLoan") == 84000
       and ap.get("total") == 295872 and ap.get("total", 0) < base.get("total", 0)
       and ap.get("equity") == 131077 and ap.get("equity", 0) < base.get("equity", 0)
       and ap.get("profit") == -68822 and ap.get("profit", 0) > base.get("profit", 0)
       and ap.get("roe", -999) > base.get("roe", -999)
       and "주인 호가" in ap.get("outTxt", ""),
       "주인 호가 1단계 입력 → 2단계 반영 (+.96-4) — 12억원 입력 후 토지가 120,000만원(호가 적용) · 토지대출 84,000만원(120,000×70%%) · 총사업비 31억 9,550만원→29억 5,872만원 · 자기자본 139,008→131,077만원 · 개발이익 -9억 2,500→-6억 8,822만원(.98 상가 임대료 단일 출처 반영) · ROE %.1f%%→%.1f%% · 화면 문구 `주인 호가`" % (base.get("roe", 0), ap.get("roe", 0)),
       {"base": base, "ap": ap, "fill": fillSt})
    pageD.click("[data-deck-report]")
    for _ in range(90):
        if pageD.evaluate("() => { const S = DeckUI.state(); return S.step === 3 && S.preview && S.preview.ready; }"): break
        pageD.wait_for_timeout(500)
    pageD.wait_for_timeout(900)
    rep = pageD.evaluate("""() => { const S = DeckUI.state(); const slides = document.getElementById('deckSlides');
      const t = slides ? slides.innerText.replace(/\\s+/g, ' ') : '';
      return { step: S.step, ask: S.askMan, dupInputs: document.querySelectorAll('#deckRoot #deckAskInput, #deckRoot #deckAskCompact').length,
        sub: (document.getElementById('deckPreviewSub') || {}).innerText || '', hasLandAsk: t.indexOf('토지 매입가 (주인 호가)') >= 0,
        hasAsk12: t.indexOf('12억원') >= 0, hasTotal: t.indexOf('29억 5,872만원') >= 0, hasAskText: t.indexOf('주인 호가') >= 0 }; }""")
    ok(rep.get("step") == 3 and rep.get("ask") == 120000 and rep.get("dupInputs") == 0
       and "주인 호가 12억원" in rep.get("sub", "") and rep.get("hasLandAsk") and rep.get("hasAsk12") and rep.get("hasTotal") and rep.get("hasAskText"),
       "주인 호가 3단계 리포트 반영 (+.96-4 · .97 리포트 v2) — 3단계에 중복 입력칸 0개 · 미리보기 머리 `주인 호가 12억원` · 리포트 표지 KPI `토지 매입가 (주인 호가)`·총사업비 29억 5,872만원 반영",
       rep)
    ok(not consoleD and not errsD, "주인 호가 (+.96-4) JS 콘솔 오류 0 · 5xx 0", {"console": consoleD[:4], "errs": errsD[:3]})
    # 검증용 임시저장 정리 — 다음 확인 때 1단계 호가가 남아 있지 않게 서버·로컬 기본값으로 되돌린다
    try:
        _rqc = urllib.request.Request(BASE + "/api/deck_draft?pnu=" + P98["pnu"], method="DELETE", headers={"Cookie": "bibi_session=" + TOKEN})
        with urllib.request.urlopen(_rqc, timeout=30) as _rrc:
            _rrc.read()
    except Exception:
        pass
    pageD.evaluate("(pnu) => { try { localStorage.removeItem('bibi_deck_draft_v1:' + pnu); } catch (e) {} }", P98["pnu"])
    ctxD.close()


def check_97(browser):
    """[2027.01.02.11] .97 — 16건 + #17 정직 판정 + #18 매입가 비교 + #19 사무소명 중복 제거.
      A) 리디자인 PDF 엔진(ReportTemplate A4 세로) — 표지·KPI·금지어 0·요약문 삭제·입력값/대상자 삭제·완공가치 KPI·로드뷰·지역지구 삭제·사무소 연동·동적 조립
      B) 1단계 주인 호가 UI(쉼표·한글 금액·+1천만/+1억·짧은 라벨+?·매수인 전용) · 2단계 조건부 토글 삭제 · 3안 층수 단일 출처
      C) 시세 탭 대지면적·기준시가 배수·적산법 문구 삭제 · 건물 기준시가 하단 4줄 삭제 + 쉬운 말 ? 툴팁
      D) #17 정직 판정 · #18 매입가 비교표+협상 한 줄 · #19 사무소명 2번만(표지 헤더·서명) · 서명에 필지 지역 섞임 0
      E) 매도 정산 단독(압축) · 매수인 호가 없음(#18 생략) 조립"""
    import json as _json
    from pathlib import Path as _Path
    ROOT = _Path(__file__).resolve().parent.parent

    def _read(rel):
        return (ROOT / rel).read_text(encoding="utf-8", errors="replace")
    DECK = _read("deck_ui.js"); DECKCSS = _read("deck_ui.css"); MAPJS = _read("map.js"); MGR = _read("manager.js")
    IDX = _read("index.html"); RTJ = _read("modules/report_template.js")
    FORB = ["비비맵", "핀테이트", "콘마켓", "부동산플래닛", "토지이음", "지역지구", "행위제한"]

    def _fmtman(v):
        n = int(round(abs(float(v)))); sign = "-" if v < 0 else ""
        eok, man = divmod(n, 10000)
        parts = []
        if eok: parts.append(f"{eok:,}억")
        if man or not parts: parts.append(f"{man:,}만")
        return sign + " ".join(parts) + "원"

    # ── A. 정적 ─────────────────────────────────────────────────────────────
    ok('VERSION = "2027.01.02.11"' in RTJ and "root.ReportTemplate" in RTJ and "function render(M)" in RTJ and "function coverPage" in RTJ and "function sectionPage" in RTJ,
       "(.97-1) 공용 리포트 엔진 modules/report_template.js — ReportTemplate.render(표지 + 목적별 섹션 동적 조립) · VERSION 2027.01.02.11")
    ok(IDX.index("/modules/report_template.js") < IDX.index("/deck_ui.js") and "function buildReportModel(purpose, inputs, opts)" in DECK
       and "global.ReportTemplate.render(M)" in DECK and "function rptAskCompare(ctx, inputs, r)" in DECK and "function rptHonestVerdict(ctx, purpose, r)" in DECK
       and "reportMultiDongBlocks(D).forEach" in DECK and "function reportMultiDongBlocks(D)" in DECK and "function rptSecAskCompare(ctx, ac)" in DECK,
       "(.97-2) deck_ui.js — buildReportModel(선택 목적만 섹션 자동 조립 · 안 고른 목적은 섹션 없음) → ReportTemplate.render · #17 정직 판정 · #18 매입가 비교 · 다동 리포트")
    ok(all(w not in RTJ for w in FORB) and ".rpt-page" in DECKCSS and ".rpt-page .phead" in DECKCSS and "@page" not in DECKCSS
       and "size: A4 portrait" in DECK,
       "(.97-3) 엔진 소스 금지어 0건 · .rpt-page A4 세로 스타일(deck_ui.css 범위 한정) · 인쇄 @page A4 portrait")
    ok("#비비부동산" not in MGR and '|| "비비 부동산"' not in MGR and 'officeTag || "중개사무소"' in MGR and "#${officeTag || \"중개사무소\"} #매물분석" in MGR,
       "(.97-4) manager.js 고정 사무소명 정리 — #비비부동산 0건 · `비비 부동산` 폴백 0건 · 사무소명 없으면 #중개사무소")
    ok("적산법 (독립 합산)" not in MAPJS and 'id="bldgStdFactors"' not in MAPJS and 'id="bldgStdNote"' not in MAPJS
       and "건물 기준시가 안내" in MAPJS and "재산세·취득세 등 지방세의 기준이 되는 건물 가격(참고값)이에요." in MAPJS
       and "면적·구조·용도·위치·연식을 반영하며, 실제 매매 시세와는 다를 수 있어요." in MAPJS and "국세청 고시 제" not in MAPJS,
       "(.97-5) map.js — `적산법 (독립 합산)` 삭제 · 건물 기준시가 차트 아래 #bldgStdFactors/#bldgStdNote 삭제 · ? 툴팁 쉬운 말 2줄(국세청·지방세법·고시번호 0)")
    ok("function askVisibleForTarget()" in DECK and 'data-deck-ask-add="1000">+1천만' in DECK and 'data-deck-ask-add="10000">+1억' in DECK
       and "deckAskKor" in DECK and "function applyAskManValue(v, opts)" in DECK
       and 'if (key === "askMan") return { title: "주인 호가(선택)", html: "비우면 추정시세 기준, 입력하면 사업비·대출·수익률·리포트에 반영" };' in DECK
       and "askVisibleForTarget()) ? '<div class=\"deck-ask-dock no-print\" id=\"deckAskDock\">'" in DECK,
       "(.97-6) 1단계 주인 호가 — 자동 쉼표 · #deckAskKor(= 10억원) · +1천만/+1억 버튼 · 짧은 라벨+? 툴팁 1줄 · 매수인일 때만 노출")
    ok("deckCaseCondNote" not in DECK and 'condToggleHtml("caseCond"' not in DECK and "return flTab + '층 · ' + areaLabel('연면적', gfaTab);" in DECK,
       "(.97-7) 2단계 상단 `⚠ 조건부 N개 · 자세히 보기` 토글 삭제 · 3안 탭 제목/상세 표/종합 비교 층수 단일 출처(calcRebuildCaseWithAsk)")
    ok("const modeLabel = isPureLand ? \"나대지 · 토지 100%\" : (sp.mode === \"summation\" ? \"\"" in MAPJS
       and "const landAreaTxt = (!isPureLand && landSqmForTxt > 0)" in MAPJS and "const bldStdTxt = (stdObj && stdValWon > 0)" in MAPJS
       and "기준시가 ${(stdValWon / 1e8).toFixed(1)}억" in MAPJS,
       "(.97-8) map.js 시세 탭 — 적산법 문구 삭제 · 대지면적(설정 단위) 표시 · 건물 기준시가 ○.○억 (○.○배) 병기")
    ok("리포트 결론" not in RTJ and "임대 보유는 <b>세전 연" in DECK and "원금 회수 기간을 함께 확인하세요." in DECK
       and "추정시세 수준 협상을 권장합니다." in DECK and "매입가를 1억 낮출 때마다 총사업비(이자 포함) 약 <b>" in DECK
       and "세전 · 만실 기준 — 공실·관리·세금·취득세·중개보수 반영 시 실제 수익률은 더 낮아질 수 있어요." in DECK,
       "(.97-9) #17 정직 판정 문장 자동 조립 · 세전·만실 표기+주의 1줄 · #18 협상 한 줄(두 지점 기울기)")

    # ── B. 브라우저 실측 ───────────────────────────────────────────────────
    OFFICE = "사직탑부동산공인중개사사무소"

    def _ctx():
        c = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
        if TOKEN:
            c.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        c.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));}catch(e){}")
        c.route("**/api/manager/settings**", lambda r: r.fulfill(status=200, content_type="application/json", body=_json.dumps(
            {"ok": True, "settings": {"office_name": OFFICE, "broker_name": "강상중", "reg_no": "26260-2026-00001",
                                      "office_addr": "부산광역시 동래구 사직로 13", "office_phone": "010-5512-7394"}}, ensure_ascii=False)))
        return c

    def _watch(page, console, errs):
        page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
        page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
        page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))

    def _del_draft(pnu):
        try:
            import urllib.request as _u
            rq = _u.Request(BASE + "/api/deck_draft?pnu=" + pnu, method="DELETE", headers={"Cookie": "bibi_session=" + TOKEN})
            with _u.urlopen(rq, timeout=30) as r: r.read()
        except Exception:
            pass

    def _to_step2(page, addr, target, ask=None, uncheck=()):
        page.goto(BASE + "/map?addr=" + urllib.parse.quote(addr), wait_until="domcontentloaded")
        wait_lookup(page)
        page.wait_for_timeout(600)
        page.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"land\"]'); if (el) el.click(); }")
        page.wait_for_timeout(500)
        page.click("#btnFeasibility"); page.wait_for_timeout(700)
        page.click("#deckTargets [data-deck-target='%s']" % target); page.wait_for_timeout(500)
        if target == "buyer":
            page.wait_for_selector("#deckAskInput", timeout=6000)
            page.fill("#deckAskInput", ask or ""); page.wait_for_timeout(250)
        for k in uncheck:
            page.evaluate("(k) => { const b=document.querySelector('#deckPurposeGrid [data-deck-purpose=\"'+k+'\"]'); if (b) b.click(); }", k)
            page.wait_for_timeout(200)
        page.click("#btnDeckStart")
        for _ in range(90):
            st = page.evaluate("() => { const S=DeckUI.state(); return {step:S.step, cases:(S.cases||[]).length}; }")
            if st.get("step") == 2 and st.get("cases"): break
            page.wait_for_timeout(400)
        page.wait_for_timeout(800)

    def _report(page):
        page.click("[data-deck-report]")
        for _ in range(130):
            stt = page.evaluate("() => { const S=DeckUI.state(); return {step:S.step, ready:!!(S.preview&&S.preview.ready), err:(S.preview||{}).err||''}; }")
            if stt.get("step") == 3 and (stt.get("ready") or stt.get("err")): break
            page.wait_for_timeout(500)
        page.wait_for_timeout(1100)
        return page.evaluate("""() => {
          const S = DeckUI.state(); const root = document.getElementById('deckSlides');
          const txt = root ? root.innerText.replace(/\\s+/g, ' ') : '';
          const forb = ['비비맵','비비부동산','비비 부동산','핀테이트','콘마켓','부동산플래닛','토지이음','지역지구','지역·지구','행위제한','입력값 데이터','입력값','대상자'];
          const fc = {}; forb.forEach(w => { fc[w] = txt.split(w).length - 1; });
          const pages = [...root.querySelectorAll('.rpt-page')];
          const over = [...root.querySelectorAll('.rpt-page')].map(pg => { const pad = pg.querySelector(':scope > .pad') || pg.querySelector(':scope > .p1body'); return pad ? (pad.scrollHeight - pad.clientHeight) : 0; });
          const cover = pages.find(p => p.getAttribute('data-rpt-cover'));
          const feet = [...root.querySelectorAll('.rpt-page .foot')].map(f => f.innerText.replace(/\\s+/g,' ').trim());
          const condPanel = cover ? [...cover.querySelectorAll('.panel')].find(p => p.innerText.indexOf('기본 분석 조건') >= 0) : null;
          const brand = cover ? cover.querySelector('.brand .t1') : null;
          return { step: S.step, ready: S.preview.ready, err: S.preview.err, pages: S.preview.pages, overflow: S.preview.overflow || [], over,
            nPages: pages.length, secs: pages.map(p => p.getAttribute('data-rpt-sec')), forb: fc, txt: txt, html: root.innerHTML,
            coverTxt: cover ? cover.innerText.replace(/\\s+/g, ' ') : '', condTxt: condPanel ? condPanel.innerText.replace(/\\s+/g, ' ') : '',
            brand: brand ? brand.innerText.trim() : '',
            conclusion: (document.getElementById('rptConclusion') || {}).innerText || '',
            honest: !!document.querySelector('#deckSlides .verdict[data-verdict="honest"] [data-rpt-honest]'),
            negoci: (document.getElementById('rptNegotiation') || {}).innerText || '',
            cmpRows: [...root.querySelectorAll('table.cmp3 tbody tr')].map(tr => tr.innerText.replace(/\\s+/g, ' ').trim()),
            feet, sig: (document.getElementById('rptSignature') || {}).innerText || '',
            rvSlot: !!root.querySelector('[data-rpt-roadview="slot"]'), rvCap: (root.querySelector('[data-rpt-rv-cap]') || {}).innerText || '',
            rvState: root.querySelector('[data-rpt-roadview="slot"]') ? root.querySelector('[data-rpt-roadview="slot"]').dataset.rvState : null,
            sub: (document.getElementById('deckPreviewSub') || {}).innerText || '' };
        }""")

    # ══ (1) 용이동 662-8 · 매수인 + 주인 호가 10억 ══
    console1, errs1 = [], []
    ctx1 = _ctx(); page1 = ctx1.new_page(); _watch(page1, console1, errs1)
    page1.goto(BASE + "/map?addr=" + urllib.parse.quote("경기도 평택시 용이동 662-8"), wait_until="domcontentloaded")
    wait_lookup(page1); page1.wait_for_timeout(600)
    page1.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"land\"]'); if (el) el.click(); }"); page1.wait_for_timeout(500)
    page1.click("#btnFeasibility"); page1.wait_for_timeout(700)
    page1.click("#deckTargets [data-deck-target='buyer']"); page1.wait_for_timeout(500)
    a1 = page1.evaluate("""() => { const S=DeckUI.state(); const dock=document.getElementById('deckAskDock');
      return { target:S.target, dock:!!dock, txt: dock?dock.innerText.replace(/\\s+/g,' '):'', label:(document.querySelector('.deck-ask-label')||{}).innerText||'',
               tip: !!document.querySelector('.deck-ask-head [data-deck-tip="askMan"]'), btns:[...document.querySelectorAll('[data-deck-ask-add]')].map(x=>x.innerText) }; }""")
    ok(a1["target"] == "buyer" and a1["dock"] and a1["label"] == "🏷️ 주인 호가(선택)" and a1["btns"] == ["+1천만", "+1억"] and a1["tip"]
       and "비우면" not in a1["txt"] and "만원 ·" not in a1["txt"] and "2·3단계" not in a1["txt"],
       "(.97-9b) 1단계 주인 호가(매수인) — 짧은 라벨 `🏷️ 주인 호가(선택)` + ? 툴팁 · 긴 설명 문구 0 · +1천만/+1억 버튼", a1)
    page1.fill("#deckAskInput", "100000"); page1.wait_for_timeout(200)
    a2 = page1.evaluate("() => ({ val: document.getElementById('deckAskInput').value, kor: document.getElementById('deckAskKor').innerText, ask: DeckUI.state().askMan })")
    page1.click("[data-deck-ask-add='1000']"); page1.wait_for_timeout(200)
    a3 = page1.evaluate("() => ({ val: document.getElementById('deckAskInput').value, kor: document.getElementById('deckAskKor').innerText, ask: DeckUI.state().askMan })")
    page1.click("[data-deck-ask-add='10000']"); page1.wait_for_timeout(200)
    a4 = page1.evaluate("() => ({ val: document.getElementById('deckAskInput').value, kor: document.getElementById('deckAskKor').innerText, ask: DeckUI.state().askMan })")
    page1.fill("#deckAskInput", ""); page1.wait_for_timeout(150)
    page1.click("[data-deck-ask-add='1000']"); page1.wait_for_timeout(200)
    a5 = page1.evaluate("() => ({ val: document.getElementById('deckAskInput').value, kor: document.getElementById('deckAskKor').innerText, ask: DeckUI.state().askMan })")
    ok(a2["val"] == "100,000" and a2["kor"] == "= 10억원" and a2["ask"] == 100000
       and a3["val"] == "101,000" and a3["kor"] == "= 10억 1,000만원" and a4["val"] == "111,000" and a4["kor"] == "= 11억 1,000만원"
       and a5["val"] == "1,000" and a5["kor"] == "= 1,000만원" and a5["ask"] == 1000,
       "(.97-10) 주인 호가 입력 — 자동 쉼표 100,000 · 바로 옆 `= 10억원` · +1천만/+1억 즉시 합산 · 빈칸에서 버튼 클릭 시 0에서 시작(1,000)", (a2, a3, a4, a5))
    page1.click("#deckTargets [data-deck-target='owner']"); page1.wait_for_timeout(500)
    a6 = page1.evaluate("() => ({ dock: !!document.getElementById('deckAskDock'), ask: DeckUI.state().askMan })")
    page1.click("#deckTargets [data-deck-target='buyer']"); page1.wait_for_timeout(500)
    a7 = page1.evaluate("() => ({ dock: !!document.getElementById('deckAskDock') })")
    ok(a6["dock"] is False and a6["ask"] is None and a7["dock"] is True,
       "(.97-11) 주인 호가 입력은 매수인 전용 — 주인 선택 시 숨김(+입력값 비움) · 매수인 복귀 시 다시 노출", (a6, a7))
    page1.fill("#deckAskInput", "100000"); page1.wait_for_timeout(250)
    page1.click("#btnDeckStart")
    for _ in range(90):
        st1 = page1.evaluate("() => { const S=DeckUI.state(); return {step:S.step, cases:(S.cases||[]).length}; }")
        if st1.get("step") == 2 and st1.get("cases"): break
        page1.wait_for_timeout(400)
    page1.wait_for_timeout(900)
    s2 = page1.evaluate("""() => { const S=DeckUI.state();
      const tabs=[...document.querySelectorAll('#deckCaseTabs .deck-case-tab')].map(b=>b.innerText.replace(/\\s+/g,' ').trim());
      const each=(S.cases||[]).map(c=>{ let rr=null; try{ rr=calcTabR(); }catch(e){}
        function calcTabR(){ const base=S.inputs.rebuild; const ins={}; Object.keys(base).forEach(k=>ins[k]=base[k]); ins.caseKey=c.key; ins.floors=c.floors; ins.floorHeightM=c.floorHeightM; ins.demolitionMan=c.demolitionMan; ins.constructionMan=c.constructionMan; ins.months=c.periodMonths; ins.saleValueMan=c.saleValueMan; ins.monthlyRentMan=c.monthlyRentMan; ins.depositMan=c.depositMan; ins.floorUses=null; ins._touched={}; ins._askMan=(S.askMan>0)?S.askMan:0; ins._target=S.target; return DeckCalc.calcRebuild(ins,S.D,S.cases); }
        return { key:c.key, fl: rr?rr.floors:c.floors, gfa: rr?rr.gfaM2:c.gfaM2 }; });
      return { tabs, each, condNote: !!document.getElementById('deckCaseCondNote'), hasDetail: document.body.innerText.indexOf('자세히 보기') >= 0 }; }""")
    ok(s2["condNote"] is False and s2["hasDetail"] is False,
       "(.97-12) 2단계 상단 `⚠ 조건부 N개 · 자세히 보기` 토글 삭제(2단계 본문에 자세히 보기 0건)", s2)
    tab_ok = True
    for i, e in enumerate(s2["each"]):
        t = s2["tabs"][i] if i < len(s2["tabs"]) else ""
        if (str(e["fl"]) + "층") not in t: tab_ok = False
    ok(tab_ok and s2["tabs"],
       "(.97-13) 3안 탭 제목 = 상세 표·종합 비교와 같은 계산값(calcRebuildCaseWithAsk) 층수 — 불일치 0건", s2)

    rep1 = _report(page1)
    bad1 = {k: v for k, v in rep1["forb"].items() if v}
    ok(rep1["ready"] and rep1["pages"] == 6 and rep1["nPages"] == 6 and not rep1["overflow"] and not rep1["err"],
       "(.97-14) 용이동 662-8(매수인·호가 10억) 리포트 — 표지+5섹션=6쪽 · 넘침 0 · 오류 0", {"pages": rep1["pages"], "overflow": rep1["overflow"], "over": rep1["over"], "err": rep1["err"]})
    ok(not bad1,
       "(.97-15) 리포트 금지어 0건 — 비비맵·비비부동산·비비 부동산·핀테이트·콘마켓·부동산플래닛·토지이음·지역지구·행위제한·입력값 데이터·대상자", bad1)
    ok("처분보다" not in rep1["coverTxt"] and "예상 완공가치" in rep1["coverTxt"] and "예상 완공가치 (매각 기준)" in rep1["coverTxt"]
       and "대상자" not in rep1["condTxt"] and "입력값" not in rep1["condTxt"] and "주인 호가" in rep1["condTxt"]
       and "기본 분석 조건" in rep1["condTxt"],
       "(.97-16) 표지 — 상단 2줄 요약 문장 삭제 · KPI 3번째 `예상 완공가치` · 기본 분석 조건에서 대상자·입력값 데이터 삭제(주인 호가 적용은 매수인 호가 입력 시만)", rep1["condTxt"][:260])
    concl = rep1["conclusion"]
    ok("임대 보유는 세전 연" in concl and "(만실·비용 차감 전)" in concl and "처분 시 약" in concl and "원 손실" in concl
       and "만회 약" in concl and "원금 회수 기간을 함께 확인하세요" in concl
       and "주인 호가 10억원" in concl and "추정시세 6억 629만원" in concl and "높습니다" in concl and "추정시세 수준 협상을 권장합니다" in concl,
       "(.97-17) #17 표지 결론 — '임대 보유는 세전 연 X.X%(만실·비용 차감 전)지만, 처분 시 약 Y억 손실(만회 약 N년) — 원금 회수 기간을 함께 확인하세요' + '주인 호가 > 추정시세(+C억, +D%) · 추정시세 수준 협상 권장'", concl)
    ok(rep1["honest"] and "세전 · 만실 기준" in rep1["txt"] and "공실·관리·세금·취득세·중개보수" in rep1["txt"],
       "(.97-18) #17 수지 섹션 판정 배너(정직 판정) · `세전 · 만실 기준` 표기 · 공실·관리·세금·취득세·중개보수 주의 1줄")
    rows = rep1["cmpRows"]
    neg = rep1["negoci"]
    ok(len(rows) >= 3 and "주인 호가 매수" in rows[0] and "추정시세 매수" in rows[1] and "차이" in rows[2]
       and "매입가를 1억 낮출 때마다 총사업비(이자 포함) 약" in neg and "절감" in neg and "보유 수익률 약" in neg and "%p" in neg,
       "(.97-19) #18 매입가 비교 — 3행 표(주인 호가 매수 · 추정시세 매수 · 차이) + 협상 한 줄(1억 낮출 때마다 총사업비 절감·수익률 %p 개선)", (rows, neg))
    rE = page1.evaluate("""() => { const S=DeckUI.state(); const base=S.inputs.rebuild; const ins={}; Object.keys(base).forEach(k=>ins[k]=base[k]);
      ins._touched={}; ins._target='buyer'; ins._askMan=0; const r=DeckCalc.calcRebuild(ins,S.D,S.cases);
      const rA=DeckCalc.calcRebuild(S.inputs.rebuild,S.D,S.cases);
      return { estTotal: S.D.estTotalMan, totEst: r.totalProjectCostMan, totAsk: rA.totalProjectCostMan, saleEst: r.saleValueMan, saleAsk: rA.saleValueMan }; }""")
    ok(_fmtman(rE["totEst"]) in rows[1] and _fmtman(rE["totAsk"]) in rows[0] and _fmtman(rE["totAsk"]) not in rows[1],
       "(.97-20) #18 두 행이 같은 calcRebuild 를 호가(askMan)·추정시세(estTotalMan)로 각각 호출한 값 — 추정시세 매수 총사업비 %s · 호가 매수 %s" % (_fmtman(rE["totEst"]), _fmtman(rE["totAsk"])), (rows, rE))
    ok(rep1["brand"] == OFFICE and rep1["txt"].count(OFFICE) == 2
       and all(OFFICE not in f for f in rep1["feet"])
       and OFFICE in rep1["sig"] and "대표 공인중개사 강상중" in rep1["sig"] and "☎ 010-5512-7394" in rep1["sig"] and "부산광역시 동래구 사직로 13" in rep1["sig"]
       and "평택" not in rep1["sig"],
       "(.97-21) #19 사무소명 — 표지 헤더 1번 + 마지막 쪽 서명 1번 = 총 2번 · 모든 페이지 푸터에 사무소명 0 · 서명은 로그인 사무소 정보(대표·연락처·소재지)만, 필지 지역(평택) 섞임 0", {"brand": rep1["brand"], "cnt": rep1["txt"].count(OFFICE), "sig": rep1["sig"], "feet": rep1["feet"][:2]})
    ok(rep1["rvSlot"] and "카카오 로드뷰" in rep1["rvCap"] and rep1["rvState"] in ("loading", "ok", "none"),
       "(.97-22) 01 입지 — 물건 외관 로드뷰 슬롯(ExteriorRoadview 정문·큰길 방향 우선 탐색) + 캡션 · 상태 %s" % rep1["rvState"], rep1["rvCap"])
    ok("A4 세로 210×297mm" in rep1["sub"] and "6장" in rep1["sub"],
       "(.97-23) 리포트 미리보기 머리 — `A4 세로 210×297mm · 총 6장 · 자동 조립(넘침 0)`", rep1["sub"])
    ok("지역·지구" not in rep1["txt"] and "지역지구" not in rep1["txt"] and "행위제한" not in rep1["txt"] and "지적도" not in rep1["txt"],
       "(.97-24) 01 입지 — 지역지구·행위제한 항목(지적도/칩/가능·조건부·불가 카운트 박스) 삭제")
    ok(not console1 and not errs1, "(.97-25) 용이동 리포트 JS 콘솔 오류 0 · 5xx 0", {"console": console1[:4], "errs": errs1[:3]})
    ctx1.close()
    _del_draft("4122012400106620008"); _del_draft("2626010900100980008")

    # ══ (2) 사직동 98-8 — 시세 탭(대지면적·기준시가 배수·적산법 삭제) · 건물 탭 기준시가 툴팁 · 주인 리포트 ══
    console2, errs2 = [], []
    ctx2 = _ctx(); page2 = ctx2.new_page(); _watch(page2, console2, errs2)
    page2.goto(BASE + "/map?addr=" + urllib.parse.quote("부산광역시 동래구 사직동 98-8"), wait_until="domcontentloaded")
    wait_lookup(page2); page2.wait_for_timeout(1000)
    v1 = page2.evaluate("""() => { const b=document.querySelector('.val-split-box'); return { txt: b?b.innerText.replace(/\\s+/g,' ').trim():'', hasJuk: document.body.innerText.indexOf('적산법 (독립 합산)') >= 0 }; }""")
    page2.click("#btnUnitToggle"); page2.wait_for_timeout(500)
    v2 = page2.evaluate("() => { const b=document.querySelector('.val-split-box'); return { unit:(appState.unit||''), txt: b?b.innerText.replace(/\\s+/g,' ').trim():'' }; }")
    page2.click("#btnUnitToggle"); page2.wait_for_timeout(400)
    ok("대지면적 68.5평" in v1["txt"] and "연면적" not in v1["txt"] and not v1["hasJuk"] and "적산법" not in v1["txt"]
       and "기준시가 " in v1["txt"] and "배)" in v1["txt"] and "공시지가 1.91배" in v1["txt"]
       and "대지면적 226.5㎡" in v2["txt"],
       "(.97-26) 시세 탭(사직동 98-8) — 대지면적만(평 68.5평 ↔ ㎡ 226.5㎡ 토글 연동 · 연면적 없음) · 건물 추정에 `기준시가 ○.○억 (○.○배)` 병기 · 적산법 문구 0건", v1["txt"][:220])
    page2.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"building\"]'); if (el) el.click(); }"); page2.wait_for_timeout(2600)
    b1 = page2.evaluate("""() => { const card=document.getElementById('bldgStdCard'); const head=document.querySelector('.bldg-std-badge');
      const accHead = head ? head.closest('.deck-acc-head, .deck-acc, [data-deck-acc], h4, .deck-3d-head') : null;
      const bubble = (accHead && accHead.querySelector('.val-help-bubble')) || document.querySelector('#bldgStdCard .val-help-bubble');
      const bt = document.querySelector('.val-help-btn[aria-label="건물 기준시가 산정 기준 보기"]');
      const host = bt ? bt.closest('.val-help') : null;
      return { has: !!card, txt: card?card.innerText.replace(/\\s+/g,' '):'', factors: !!document.getElementById('bldgStdFactors'), note: !!document.getElementById('bldgStdNote'),
               tip: host ? host.querySelector('.val-help-bubble').innerText.replace(/\\s+/g,' ') : '' }; }""")
    ok(b1["has"] and b1["factors"] is False and b1["note"] is False and "고시번호" not in b1["txt"] and "국세청 고시" not in b1["txt"] and "잔가율" not in b1["txt"]
       and "건물 기준시가 안내" in b1["tip"] and "재산세·취득세 등 지방세의 기준이 되는 건물 가격(참고값)이에요." in b1["tip"] and "면적·구조·용도·위치·연식을 반영하며, 실제 매매 시세와는 다를 수 있어요." in b1["tip"]
       and "국세청" not in b1["tip"] and "지방세법" not in b1["tip"] and "고시 제" not in b1["tip"],
       "(.97-27) 건물 탭 기준시가(사직동 98-8) — 차트 아래 4줄(#bldgStdFactors·#bldgStdNote) 전부 삭제 · ? 툴팁은 쉬운 말 2줄(국세청·지방세법·고시번호 0)", {"txt": b1["txt"][:160], "tip": b1["tip"]})
    page2.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"land\"]'); if (el) el.click(); }"); page2.wait_for_timeout(500)
    page2.click("#btnFeasibility"); page2.wait_for_timeout(800)
    d_owner = page2.evaluate("() => { const S=DeckUI.state(); return { t:S.target, dock: !!document.getElementById('deckAskDock') }; }")
    page2.click("#deckTargets [data-deck-target='owner']"); page2.wait_for_timeout(600)
    d_owner2 = page2.evaluate("() => ({ t:DeckUI.state().target, dock: !!document.getElementById('deckAskDock'), purposes:(DeckUI.state().purposes||[]).slice() })")
    ok(d_owner2["t"] == "owner" and d_owner2["dock"] is False and "rebuild" in d_owner2["purposes"] and "remodel" in d_owner2["purposes"],
       "(.97-28) 주인 선택 시 주인 호가 입력 숨김 · 주인의 철거·신축·리모델링 목적은 그대로 유지", d_owner2)
    page2.click("#btnDeckStart")
    for _ in range(90):
        st2 = page2.evaluate("() => { const S=DeckUI.state(); return {step:S.step, cases:(S.cases||[]).length}; }")
        if st2.get("step") == 2 and st2.get("cases"): break
        page2.wait_for_timeout(400)
    page2.wait_for_timeout(900)
    rep2 = _report(page2)
    bad2 = {k: v for k, v in rep2["forb"].items() if v}
    secs2 = rep2["secs"]
    n2 = rep2["nPages"]
    ok(rep2["ready"] and n2 == rep2["pages"] and n2 >= 8 and not rep2["overflow"] and not bad2,
       "(.97-29) 사직동 98-8(주인 · 철거·신축 + 리모델링 + 매도 정산) 리포트 — %d쪽(표지 + 입지 + 다동(있으면) + 신축 설계·수지 + 리모델링 + 매도 정산 + 종합 비교 + 유의사항) · 넘침 0 · 금지어 0 · *주인 호가 입력 숨김 상태" % n2,
       {"pages": n2, "secs": secs2, "overflow": rep2["overflow"], "over": rep2["over"], "bad": bad2})
    ok("최적 설계안" in rep2["txt"] and "수지 분석" in rep2["txt"] and "리모델링 설계안" in rep2["txt"] and "매도 정산" in rep2["txt"] and "종합 대안 비교" in rep2["txt"] and "주요 유의사항" in rep2["txt"]
       and "reportComprehensiveVerdict" in rep2["html"],
       "(.97-30) 목적별 섹션 자동 조립 — 최적 설계안 · 수지 분석 · 리모델링 설계안 · 매도 정산 · 종합 대안 비교 · 유의사항", secs2)
    ok(OFFICE in rep2["sig"] and rep2["txt"].count(OFFICE) == 2 and all(OFFICE not in f for f in rep2["feet"]),
       "(.97-31) #19 사무소명 중복 제거 — 표지 헤더 + 서명 = 2번 · 푸터 0번", {"cnt": rep2["txt"].count(OFFICE), "sig": rep2["sig"]})
    ok(not console2 and not errs2, "(.97-32) 사직동 리포트 JS 콘솔 오류 0 · 5xx 0", {"console": console2[:4], "errs": errs2[:3]})
    ctx2.close()
    _del_draft("4122012400106620008"); _del_draft("2626010900100980008")

    # ══ (3) 매도 정산 단독 → 압축(빈 페이지·신축 블록 없음) ══
    console3, errs3 = [], []
    ctx3 = _ctx(); page3 = ctx3.new_page(); _watch(page3, console3, errs3)
    _to_step2(page3, "부산광역시 동래구 사직동 98-8", "owner", None, ("rebuild", "remodel"))
    rep3 = _report(page3)
    ok(rep3["ready"] and rep3["nPages"] == 4 and not rep3["overflow"]
       and "매도 정산" in rep3["txt"] and "3D 조감도" not in rep3["txt"] and "최적 설계안" not in rep3["txt"] and "신축비" not in rep3["txt"] and "리모델링 설계안" not in rep3["txt"],
       "(.97-33) 매도 정산만 선택(사직동 98-8 주인) — 표지+입지+매도 정산+유의사항=4쪽 압축 · 신축 설계안·3D·신축비 블록 0 · 빈 페이지 0", {"pages": rep3["nPages"], "over": rep3["overflow"], "secs": rep3["secs"]})
    ok(not console3 and not errs3, "(.97-34) 매도 정산 단독 리포트 JS 콘솔 오류 0 · 5xx 0", {"console": console3[:4]})
    ctx3.close()
    _del_draft("4122012400106620008"); _del_draft("2626010900100980008")

    # ══ (4) 매수인 · 주인 호가 미입력 → #18 블록 통째 생략 ══
    console4, errs4 = [], []
    ctx4 = _ctx(); page4 = ctx4.new_page(); _watch(page4, console4, errs4)
    _to_step2(page4, "경기도 평택시 용이동 662-8", "buyer")
    rep4 = _report(page4)
    ok(rep4["ready"] and rep4["nPages"] == 5 and not rep4["overflow"] and "매입가 협상" not in rep4["txt"] and not rep4["negoci"]
       and "주인 호가" not in rep4["condTxt"] and "주인 호가 적용" not in rep4["coverTxt"] and "예상 완공가치" in rep4["coverTxt"],
       "(.97-35) 매수인 · 주인 호가 없음(용이동 662-8) — 5쪽(표지+입지+설계+수지+유의사항) · #18 매입가 비교 블록 통째 생략(공란 0) · 조건에 주인 호가 행 없음", {"pages": rep4["nPages"], "over": rep4["overflow"], "cond": rep4["condTxt"][:160]})
    ok(not console4 and not errs4, "(.97-36) 호가 미입력 리포트 JS 콘솔 오류 0 · 5xx 0", {"console": console4[:4]})
    ctx4.close()


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        for label, addr, target, tabs in PARCELS:
            check_parcel(browser, label, addr, target, tabs)
        try:
            check_industrial(browser)
        except Exception as e:
            ok(False, "합정동 52 (+.83) 공장/창고 단독 모드 검증 실행", str(e)[:300])
        try:
            check_85_93(browser)
        except Exception as e:
            ok(False, "사직동 93-8 (+.85) 평형·세금 팝업 검증 실행", str(e)[:300])
        try:
            check_font_unification()
        except Exception as e:
            ok(False, "(+.85-6) 글자 크기 전수 감사 실행", str(e)[:300])
        try:
            check_86(browser)
        except Exception as e:
            ok(False, "(.86) 반경 확장·배지 위계·건축HUB 대장 팝업 검증 실행", str(e)[:300])
        try:
            check_87(browser)
        except Exception as e:
            ok(False, "(.87) 유사거래 좌표·평형표·동별 연동·대장 실데이터·리모델링 동별 검증 실행", str(e)[:300])
        try:
            check_88(browser)
        except Exception as e:
            ok(False, "(.88) 유사거래 위치·공식 서식·리모델링 실제 외곽·동 탭·행위제한 카드·양도세 산출 항목 검증 실행", str(e)[:300])
        try:
            check_89(browser)
        except Exception as e:
            ok(False, "(.89) 유사거래 500m·단지 내 상가·외관 로드뷰·팝업 최대화·업데이트 이력·표준계약서·확인설명서 체크박스 검증 실행", str(e)[:300])
        try:
            check_90(browser)
        except Exception as e:
            ok(False, "(.90) 공장·창고 신축단가·저가 토지 역산 차단·산정 기준 요약 검증 실행", str(e)[:300])
        try:
            check_91(browser)
        except Exception as e:
            ok(False, "(.91) 지상층수·외관 로드뷰 미니맵·공식 서식·자체 주소검색·경량 공적자료 검증 실행", str(e)[:300])
        try:
            check_92(browser)
        except Exception as e:
            ok(False, "(.92) 외관 로드뷰 방향(init 기준)·정문/도로명주소 우선 탐색 검증 실행", str(e)[:300])
        try:
            check_93(browser)
        except Exception as e:
            ok(False, "(.93) 지도 클릭 필지 판정·헤더 문구·토지대장 즉시 로딩·대장 서식·건축물대장 줄바꿈 검증 실행", str(e)[:300])
        try:
            check_94(browser)
        except Exception as e:
            ok(False, "(.94) 지도 클릭 축척 유지·다크 깜빡임·미니맵 자동 축소·건축물대장 보정·공유지연명부 정리·높이 칩 검증 실행", str(e)[:300])
        try:
            check_95(browser)
        except Exception as e:
            ok(False, "(.95) 토지대장 글꼴·건물 기준시가·전유부 선택 숨김·드롭다운 폭·면적 단위 하나만 검증 실행", str(e)[:300])
        try:
            check_96(browser)
        except Exception as e:
            ok(False, "(.96) 단위 통일·연도 겹침·건물 기준시가 차트·1단계 주인 호가 검증 실행", str(e)[:300])
        try:
            check_97(browser)
        except Exception as e:
            ok(False, "(.97) 리포트 엔진 v2·호가 UI·시세·건물·정직 판정·매입가 비교 검증 실행", str(e)[:300])
        browser.close()
    print("\n=== CROSSCHECK RESULT: %d PASS / %d FAIL ===" % (len(passes), len(fails)))
    if fails:
        print("FAILS:", fails)
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()


def check_98(browser):
    """[2027.01.02.11] .98 — (1) 신축 사업성 분석 상가 임대료 = 건물 탭 compute_floor_rent 단일 출처(연식 가중치 없음)
      (2) 3D 배지 3종 파란 직사각형 이중 배경 제거(선택 하이라이트 차단)
      (3) 3D 일조 뷰어 · 층별 평면(SVG) · 안 비교 · 1인칭 실내 둘러보기 (MR.K 스타일)"""
    import json as _json
    from pathlib import Path as _Path
    ROOT = _Path(__file__).resolve().parent.parent

    def _read(rel):
        return (ROOT / rel).read_text(encoding="utf-8", errors="replace")
    AP = _read("app.py"); DECK = _read("deck_ui.js"); DECKCSS = _read("deck_ui.css"); IDX = _read("index.html")
    SUN = _read("modules/sun_study_3d.js"); FP = _read("modules/floorplan_svg.js"); IW = _read("modules/interior_walk.js")

    # ── A. 정적 ─────────────────────────────────────────────────────────────
    ok('fr = compute_floor_rent(lat, lng, "상업·업무", floors=None, building=None)' in AP
       and 'floor_rent = {' in AP and '"floor_rent": floor_rent' in AP
       and AP.count("def compute_floor_rent(") == 1,
       "(.98-1) app.py compute_land_rent_yield — 건물 탭과 같은 단일 함수 compute_floor_rent 재사용(주거지역 상가주택 포함) · 중복 호가 집계 없음")
    _ly = AP[AP.index("def compute_land_rent_yield"):AP.index("def compute_land_rent_yield") + 6000]
    ok("_zigbang_store_listings(" not in _ly and "is_res" in _ly and "fr_rows_ok" in _ly,
       "(.98-2) compute_land_rent_yield 안에 직방 호가 직접 집계(_zigbang_store_listings) 잔존 0건 · 주거지역도 floor_rent 행을 함께 내려줌")
    ok("function floorRentRatePlan(D, uses, areasM2, rentFactor)" in DECK
       and "var fr = (D && D.floorRent && D.floorRent.available) ? D.floorRent : null;" in DECK and "byG[floorRentGroupOf(i + 1)]" in DECK
       and "function rebuildRentBasisText(" in DECK and "연식 가중치 없음" in DECK
       and "global.DeckCalc = " in DECK and "floorRentRatePlan: floorRentRatePlan" in DECK,
       "(.98-3) deck_ui.js floorRentRatePlan 단일 출처 — 상가 층은 compute_floor_rent 층별 중앙값(만원/평)×면적, 표본 없는 층은 기존 가중치 폴백 · 기준 문구에 '연식 가중치 없음'")
    ok("if (plan.usedSample)" in DECK and 'mode: usedSample ? "floor_rent" : "fallback"' in DECK,
       "(.98-4) deck_ui.js — 상가 층 표본 사용 여부(usedSample · mode floor_rent/fallback) 로 기준 문구 분기")
    ok(".deck-3d-overlay, .deck-3d-hint { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }" in DECKCSS
       and "box-shadow: 0 1px 4px rgba(15, 23, 42, .08); -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }" in DECKCSS
       and ".deck-3d-chip::selection, .deck-3d-chip *::selection { background: transparent; color: inherit; }" in DECKCSS,
       "(.98-5) deck_ui.css 3D 배지 3종 — 길게 눌러도 글자가 선택되지 않게 user-select:none + 선택 색 투명(파란 직사각형 이중 배경 제거)")
    ok(IDX.index("/modules/floorplan_svg.js") < IDX.index("/deck_ui.js") and IDX.index("/modules/interior_walk.js") < IDX.index("/deck_ui.js")
       and IDX.index("/modules/sun_study_3d.js") < IDX.index("/deck_ui.js")
       and "/modules/floorplan_svg.js?v=2027.01.02.11" in IDX and "/modules/interior_walk.js?v=2027.01.02.11" in IDX and "/modules/sun_study_3d.js?v=2027.01.02.11" in IDX
       and 'VERSION = "2027.01.02.11"' in SUN and 'VERSION = "2027.01.02.11"' in FP and 'VERSION = "2027.01.02.11"' in IW,
       "(.98-6) index.html — 신규 모듈 3개(floorplan_svg · interior_walk · sun_study_3d) deck_ui.js 보다 먼저 ?v=2027.01.02.11 로드 · VERSION 일치")
    ok("function sunTimes(lat, lng, declDeg)" in SUN and "135 - lng" in SUN and "declForDate" in SUN
       and "23.44" in SUN and "sunPos(lat, lng, declDeg, hour)" in SUN and "new THREE.DirectionalLight" in SUN and "PCFSoftShadowMap" in SUN,
       "(.98-7) sun_study_3d.js — 실제 위·경도 기반 태양 고도·방위각(표준경선 135°E 남중 보정 · 적위 ±23.44/0/날짜) + DirectionalLight 실시간 그림자")
    ok("setFloorFilter" in SUN and "setView: function (preset)" in SUN and "setSunMode" in SUN and "setCustomDate" in SUN and "setPlay" in SUN
       and "setOverlay: function (name, on)" in SUN and 'name === "heat"' in SUN and "rayBlockedByPrism" in SUN and "rebuildNorthGuide" in SUN and "rebuildShadows" in SUN,
       "(.98-8) sun_study_3d.js — 층 필터 · 시점 프리셋 · 햇빛 기준(동지/춘·추분/하지/달 고르기/끔) · 하루 재생 · 오버레이(해 길/땅에 해 드는 시간/시각별 그림자/북쪽으로 띄우는 거리)")
    ok("TEMPLATE_ROOMS" in FP and "안방" in FP and "욕실" in FP and "거실·주방" in FP and "function templateFor(exclM2)" in FP
       and "function drawPilotis" in FP and "근린생활시설" in FP and "function normalizeWalls(raw)" in FP and "function renderSvg(lay, opts)" in FP,
       "(.98-9) floorplan_svg.js — 파라메트릭 2D SVG(면적대 템플릿 원룸/투룸/쓰리룸 · 가구 윤곽 · 창문 · 필로티 주차칸 · 상가 근린생활시설 · 벽 정리)")
    ok("WALL_H = 2.7" in IW and "DOOR_H = 2.1" in IW and "EYE_H = 1.6" in IW
       and "밖으로 나가기" in IW and "onExit" in IW and "pointermove" in IW and "ArrowLeft" in IW and 'data-iw-key' in IW,
       "(.98-10) interior_walk.js — 같은 평면도 벽 좌표(벽 2.7m · 문 2.1m · 창 0.9~2.1m) + 카메라 눈높이 1.6m · 드래그/터치/방향키/버튼 · 밖으로 나가기")
    ok("방 배치는 넓이와 쓰임을 가늠하는 그림이며 설계도가 아닙니다. 호수 옆 넓이는 벽 두께까지 포함합니다" in DECK
       and "실내 둘러보기" in DECK and "하루 재생" in DECK and "겉모습" in DECK and "하얀 모형" in DECK and "층별 평면" in DECK and "안 비교" in DECK
       and "북쪽으로 띄우는 거리" in DECK and "땅에 해 드는 시간" in DECK and "시각별 그림자" in DECK and "해 길" in DECK and "달 고르기" in DECK
       and ('data-ss-view="eye">눈높이' in DECK),
       "(.98-11) deck_ui.js sunStudyHtml — 탭 3D/층별 평면/안 비교 · 겉모습(하얀 모형) · 하단 프리셋 · 햇빛/하루 재생/슬라이더 · 오버레이 4종 · 실내 둘러보기 · 안내 문구 정확 일치")
    _badfs = [x for x in (SUN + FP + IW) if "font-size:" in x and "px" in x]
    ok(not _badfs and "font-size: calc(var(--fs-badge)" in DECKCSS and "font-size: calc(var(--fs-sub)" in DECKCSS,
       "(.98-12) 신규 모듈 인라인 font-size px 0건 · SVG 글자 크기는 --fs-* 토큰 × viewBox 비율(calc) 로만")

    # ── B. 브라우저 실측 ───────────────────────────────────────────────────
    def _ctx(w=1440, h=900):
        c = browser.new_context(viewport={"width": w, "height": h}, locale="ko-KR")
        if TOKEN:
            c.add_cookies([{"name": "bibi_session", "value": TOKEN, "domain": urllib.parse.urlparse(BASE).hostname, "path": "/", "httpOnly": True}])
        c.add_init_script("try{localStorage.setItem('bibi_tour_done_map_v1','1');localStorage.setItem('bibi_tour_done_modal_v1',JSON.stringify({form:'1',disc:'1',contract:'1',tax:'1',feas:'1',settings:'1',report:'1'}));Object.keys(localStorage).forEach(k=>{if(String(k).indexOf('bibi_deck_draft')===0)localStorage.removeItem(k);});}catch(e){}")
        return c

    def _del_draft(pnu):
        try:
            import urllib.request as _u
            rq = _u.Request(BASE + "/api/deck_draft?pnu=" + pnu, method="DELETE", headers={"Cookie": "bibi_session=" + TOKEN})
            with _u.urlopen(rq, timeout=30) as r: r.read()
        except Exception:
            pass

    _PNU98 = {"부산광역시 동래구 사직동 98-8": "2626010900100980008", "경기도 평택시 용이동 662-8": "4122012400106620008"}

    def _to_step2(page, addr, target):
        _del_draft(_PNU98.get(addr, ""))
        page.goto(BASE + "/map?addr=" + urllib.parse.quote(addr), wait_until="domcontentloaded")
        wait_lookup(page)
        page.wait_for_function("() => window.DeckCalc && DeckCalc.ordinancesReady && DeckCalc.ordinancesReady()", timeout=25000)
        page.wait_for_timeout(600)
        page.evaluate("() => { const el=document.querySelector('.d-tab[data-dtab=\"land\"]'); if (el) el.click(); }")
        page.wait_for_timeout(500)
        page.click("#btnFeasibility"); page.wait_for_timeout(700)
        page.click("#deckTargets [data-deck-target='%s']" % target); page.wait_for_timeout(600)
        page.click("#btnDeckStart")
        for _ in range(90):
            st = page.evaluate("() => { const S=DeckUI.state(); return {step:S.step, cases:(S.cases||[]).length}; }")
            if st.get("step") == 2 and st.get("cases"): break
            page.wait_for_timeout(400)
        page.wait_for_timeout(900)
        page.wait_for_function("() => { const S=DeckUI.state(); return !!(S.sunStudy && document.querySelector('#ssStage canvas')); }", timeout=30000)
        page.wait_for_timeout(1200)

    c = _ctx(); page = c.new_page(); console = []; errs = []
    page.on("console", lambda m: (m.type == "error") and console.append(m.text[:200]))
    page.on("pageerror", lambda e: console.append("PAGEERROR: " + str(e)[:200]))
    page.on("response", lambda r: (r.status >= 500) and errs.append("%d %s" % (r.status, r.url[:120])))
    _to_step2(page, "부산광역시 동래구 사직동 98-8", "owner")
    base = page.evaluate("""() => {
      const tabs=[...document.querySelectorAll('#deckSsBox [data-ss-tab]')].map(b=>b.innerText.trim());
      const app=[...document.querySelectorAll('#ssAppearance option')].map(o=>o.innerText.trim());
      const ff=[...document.querySelectorAll('#ssFloorFilter .deck-ss-fbtn')].map(b=>b.innerText.trim());
      const views=[...document.querySelectorAll('#ssViewPresets [data-ss-view]')].map(b=>b.innerText.trim());
      const sun=[...document.querySelectorAll('#ssSunModes [data-ss-sun]')].map(b=>b.innerText.trim());
      const ov=[...document.querySelectorAll('[data-ss-overlay]')].map(b=>b.innerText.trim());
      const S=DeckUI.state(); return { tabs, app, ff, views, sun, ov, fl:(S.inputs.rebuild&&S.inputs.rebuild.floors)||1, info:(document.getElementById('ssSunInfo')||{}).innerText||'', hour:(document.getElementById('ssHourRead')||{}).innerText||'', play:(document.getElementById('ssPlayBtn')||{}).innerText||'' };
    }""")
    _flo = int(base["fl"] or 1)
    _expff = ["전체"] + [str(i) + "층" for i in range(_flo, 0, -1)]
    ok(base["tabs"] == ["3D", "층별 평면", "안 비교"] and "하얀 모형" in base["app"] and base["ff"] == _expff
       and base["views"] == ["기본", "눈높이", "조감도", "뒷면", "윗면"] and base["sun"] == ["햇빛 끔", "동지", "춘·추분", "하지"]
       and base["ov"] == ["해 길", "땅에 해 드는 시간", "시각별 그림자", "북쪽으로 띄우는 거리"],
       "(.98-13) [사직동 98-8 · 2단계 · 3D 탭] 탭 3개 · 겉모습(하얀 모형) · 층 필터 전체/%d층..1층 · 프리셋 5개 · 햇빛 기준 4개 · 오버레이 4개" % _flo, base)
    ok("동지" in base["info"] and "해 뜸" in base["info"] and "해 짐" in base["info"] and "지금 해 높이" in base["info"] and base["hour"] == "낮 12시",
       "(.98-14) [사업성 분석 · 2단계 · 3D 탭] 정보줄 `동지 · 해 뜸 … · 해 짐 … · 지금 해 높이 …도` · 시간 라벨 낮 12시", base)
    si = page.evaluate("() => { const i=DeckUI.state().sunStudy.getSunInfo(); return {r:i.riseLabel,s:i.setLabel,n:i.noonLabel,e:i.elevationDeg,lat:i.modeLabel}; }")
    ok(("오전" in si["r"]) and ("오후" in si["s"]) and 25 <= si["e"] <= 35,
       "(.98-15) [사직동 98-8 · 동지] 부산 위경도(35.19, 129.06) 기준 해 뜸 오전 7시대 · 해 짐 오후 5시대 · 남중 고도 ≈ 31도", si)
    modes = {}
    for m, key in (("equinox", "춘·추분"), ("summer", "하지"), ("off", "햇빛 끔"), ("winter", "동지")):
        page.click("#ssSunModes [data-ss-sun='%s']" % m); page.wait_for_timeout(350)
        modes[m] = page.evaluate("() => document.getElementById('ssSunInfo').innerText")
    page.click("#ssSunModes [data-ss-sun='summer']"); page.wait_for_timeout(300)
    page.fill("#ssDate", "2027-06-21"); page.dispatch_event("#ssDate", "change"); page.wait_for_timeout(400)
    modes["custom"] = page.evaluate("() => document.getElementById('ssSunInfo').innerText")
    ok("춘·추분" in modes["equinox"] and "하지" in modes["summer"] and "햇빛 끔" in modes["off"] and "동지" in modes["winter"] and "6월 21일" in modes["custom"],
       "(.98-16) 햇빛 기준 전환 — 춘·추분/하지/햇빛 끔/동지 + 달 고르기(2027-06-21) 정보줄 반영", modes)
    page.click("#ssSunModes [data-ss-sun='winter']"); page.wait_for_timeout(300)
    page.evaluate("() => { const sl=document.getElementById('ssHour'); sl.value='9'; sl.dispatchEvent(new Event('input',{bubbles:true})); }")
    page.wait_for_timeout(350)
    h9 = page.evaluate("() => ({rd:document.getElementById('ssHourRead').innerText, info:document.getElementById('ssSunInfo').innerText})")
    page.click("#ssPlayBtn"); page.wait_for_timeout(700)
    playing = page.evaluate("() => ({t:document.getElementById('ssPlayBtn').innerText, h:+document.getElementById('ssHour').value})")
    page.wait_for_timeout(700)
    playing2 = page.evaluate("() => +document.getElementById('ssHour').value")
    page.click("#ssPlayBtn"); page.wait_for_timeout(300)
    stopped = page.evaluate("() => document.getElementById('ssPlayBtn').innerText")
    ok(h9["rd"] == "오전 9시" and playing["t"] != "하루 재생" and abs(playing2 - playing["h"]) > 0.05 and stopped == "하루 재생",
       "(.98-17) 하루 재생 — 시간 슬라이더(오전 9시) · 재생 중 시간이 흐름 · 다시 누르면 멈춤", {"h9": h9["rd"], "playing": playing, "after": playing2, "stopped": stopped})
    page.evaluate("() => { const sl=document.getElementById('ssHour'); sl.value='12'; sl.dispatchEvent(new Event('input',{bubbles:true})); }")
    page.wait_for_timeout(200)
    page.click("[data-ss-overlay='heat']"); page.wait_for_timeout(2200)
    heat = page.evaluate("() => ({leg:(document.getElementById('ssLegend')||{}).innerText||'', hid:document.getElementById('ssLegend').hidden, hi:DeckUI.state().sunStudy.getHeatInfo()})")
    page.click("[data-ss-overlay='heat']"); page.wait_for_timeout(400)
    page.click("[data-ss-overlay='shadows']"); page.wait_for_timeout(800)
    page.click("[data-ss-overlay='north']"); page.wait_for_timeout(600)
    page.click("[data-ss-overlay='path']"); page.wait_for_timeout(300)
    page.click("[data-ss-overlay='path']"); page.wait_for_timeout(300)
    page.click("#ssViewPresets [data-ss-view='aerial']"); page.wait_for_timeout(300)
    page.click("#ssViewPresets [data-ss-view='eye']"); page.wait_for_timeout(300)
    page.click("#ssViewPresets [data-ss-view='basic']"); page.wait_for_timeout(300)
    _fk = 1 if _flo >= 2 else 0
    page.click("#ssFloorFilter [data-ss-floor='%d']" % _fk); page.wait_for_timeout(600)
    ff_on = page.evaluate("() => [...document.querySelectorAll('#ssFloorFilter .deck-ss-fbtn.on')].map(b=>b.innerText.trim())")
    page.click("#ssFloorFilter [data-ss-floor='all']"); page.wait_for_timeout(500)
    ok("해 드는 시간" in heat["leg"] and heat["hid"] is False and heat["hi"] and heat["hi"]["dayLenH"] > 5 and heat["hi"]["maxH"] > 0
       and ff_on == [str(_fk + 1) + "층"],
       "(.98-18) [사직동 98-8 · 2단계] 오버레이(땅에 해 드는 시간 히트맵·시각별 그림자·북쪽으로 띄우는 거리·해 길) · 시점 프리셋 · 층 필터 %d층 단독 표시" % (_fk + 1), {"heat": heat, "ff_on": ff_on})
    page.click("[data-ss-tab='plan']"); page.wait_for_timeout(700)
    plan = page.evaluate("""() => ({ fl:[...document.querySelectorAll('#ssPlanFloors .deck-ss-pfbtn')].map(b=>b.innerText.trim()), on:(document.querySelector('#ssPlanFloors .deck-ss-pfbtn.on')||{}).innerText||'',
       svg:!!document.querySelector('#ssPlanSvg svg.fp-svg'), texts:(document.getElementById('ssPlanSvg')||{}).innerText||'',
       note:(document.querySelector('.deck-ss-plan-note')||{}).innerText||'' })""")
    ok(plan["fl"] == [str(i) + "층" for i in range(_flo, 0, -1)] and plan["svg"] and "근린생활시설" in plan["texts"] and "계단" in plan["texts"]
       and plan["note"] == "방 배치는 넓이와 쓰임을 가늠하는 그림이며 설계도가 아닙니다. 호수 옆 넓이는 벽 두께까지 포함합니다",
       "(.98-19) [사직동 98-8 · 층별 평면 탭] 왼쪽 1~%d층 버튼 · 2D SVG 개략 평면(근린생활시설·계단) · 하단 안내 문구" % _flo, plan)
    page.click("[data-ss-tab='compare']"); page.wait_for_timeout(500)
    cmp = page.evaluate("""() => ({ rows:[...document.querySelectorAll('#ssCompareTable tbody tr')].length, txt:(document.getElementById('ssCompare')||{}).innerText||'' })""")
    ok(cmp["rows"] >= 5 and "예상 월세" in cmp["txt"] and "총사업비" in cmp["txt"] and "보는 중" in cmp["txt"] and "다세대주택" in cmp["txt"],
       "(.98-20) [사직동 98-8 · 안 비교 탭] 3개 안 요약 비교표(예상 월세·보증금·총사업비·수익률·손익) · 현재 보는 안 표시", {"rows": cmp["rows"]})
    page.click("[data-ss-tab='3d']"); page.wait_for_timeout(500)
    page.click("#ssInteriorBtn"); page.wait_for_timeout(1400)
    itr = page.evaluate("""() => ({ hid:document.getElementById('ssInterior').hidden, cv:!!document.querySelector('#ssInterior canvas.ss-iw-canvas'),
       exit:!!document.querySelector('[data-iw-exit]'), tag:(document.querySelector('.ss-iw-tag')||{}).innerText||'', pad:document.querySelectorAll('.ss-iw-pad [data-iw-key]').length })""")
    page.click("[data-iw-exit]"); page.wait_for_timeout(400)
    itr2 = page.evaluate("() => ({ hid:document.getElementById('ssInterior').hidden })")
    ok(itr["hid"] is False and itr["cv"] and itr["exit"] and itr["pad"] >= 6 and "실내" in itr["tag"] and itr2["hid"] is True,
       "(.98-21) [사직동 98-8 · 3D 우하단 노란 실내 둘러보기] 1인칭 뷰 열림(캔버스·조작 버튼 6개·밖으로 나가기) · 나가면 3D 로 복귀", {"open": itr, "after": itr2})
    ok(not console and not errs, "(.98-22) [사직동 98-8 · 2단계] 콘솔·페이지 오류 0 · 5xx 0", {"console": console[:4], "errs": errs[:4]})
    c.close()

    # ── 용이동 662-8 (매수인) — 상가 임대료 통일 · 층별 평면 주택 템플릿 ──
    c = _ctx(); page = c.new_page(); console2 = []; errs2 = []
    page.on("console", lambda m: (m.type == "error") and console2.append(m.text[:200]))
    page.on("pageerror", lambda e: console2.append("PAGEERROR: " + str(e)[:200]))
    _to_step2(page, "경기도 평택시 용이동 662-8", "buyer")
    yy = page.evaluate("""() => {
      const S = DeckUI.state(); const D = S.D; const fr = S.D && (S.D.floorRent || null);
      const info = S.sunStudy.getSunInfo();
      return { zone:D.zone, fr: fr ? (fr.rows||[]).map(r=>[r.floor, r.sampleN, r.rentPerPyeong]) : null, lat:info.lat, info: info.modeLabel + '|' + info.riseLabel };
    }""")
    ok(yy["zone"] == "제1종일반주거지역" and yy["fr"] and any(r[1] > 0 and r[2] > 0 for r in yy["fr"]),
       "(.98-23) [용이동 662-8 · 매수인] 제1종일반주거지역 상가주택 — 상가 층별 호가(floor_rent rows)를 compute_floor_rent 로 같이 받아 씀", yy)
    page.click("#deckCaseTabs .deck-case-tab[data-deck-case='c3']"); page.wait_for_timeout(2200)
    page.wait_for_function("() => !!(DeckUI.state().sunStudy && document.querySelector('#ssStage canvas'))", timeout=30000)
    page.wait_for_timeout(1000)
    page.click("[data-ss-tab='plan']"); page.wait_for_timeout(800)
    pl2 = page.evaluate("""() => ({ on:(document.querySelector('#ssPlanFloors .deck-ss-pfbtn.on')||{}).innerText||'',
       rooms:[...document.querySelectorAll('#ssPlanSvg .fp-room-txt')].map(t=>t.textContent), texts:(document.getElementById('ssPlanSvg')||{}).innerText||'',
       cap:(document.querySelector('.deck-ss-plan-cap')||{}).innerText||'', ntx:[...document.querySelectorAll('#ssPlanSvg .fp-area')].map(t=>t.textContent), note:(document.querySelector('.deck-ss-plan-note')||{}).innerText||'' })""")
    ok(any(("안방" == r) for r in pl2["rooms"]) and "욕실" in pl2["rooms"] and "거실·주방" in pl2["rooms"]
       and any(("호" in t) for t in pl2["ntx"]) and "세대" in pl2["cap"] and "설계도가 아닙니다" in pl2["note"],
       "(.98-24) [용이동 662-8 · 3안 다세대 · 층별 평면] 세대 분할(401호·402호…) · 템플릿 방(안방·욕실·거실·주방) · 세대 수 캡션", {"rooms": pl2["rooms"], "ntx": pl2["ntx"], "cap": pl2["cap"]})
    page.click("[data-ss-tab='3d']"); page.wait_for_timeout(500)
    page.click("#ssInteriorBtn"); page.wait_for_timeout(1400)
    itr3 = page.evaluate("() => ({hid:document.getElementById('ssInterior').hidden, tag:(document.querySelector('.ss-iw-tag')||{}).innerText||'', cv:!!document.querySelector('#ssInterior canvas.ss-iw-canvas')})")
    page.click("[data-iw-exit]"); page.wait_for_timeout(300)
    ok(itr3["hid"] is False and itr3["cv"] and "주택 실내" in itr3["tag"],
       "(.98-25) [용이동 662-8 · 3안 다세대 · 실내 둘러보기] 주택 층(최상층 주택) 1인칭 뷰 열림", itr3)
    ok(not console2 and not errs2, "(.98-26) [용이동 662-8 · 2단계] 콘솔·페이지 오류 0 · 5xx 0", {"console": console2[:4]})
    c.close()
