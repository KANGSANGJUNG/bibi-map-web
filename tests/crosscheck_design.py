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
        ok(bool(rows) and not any(("그냥 매도" in r or "리모델링" in r) for r in rows), label + " (+18) 종합 비교에 불가능한 목적(매도·리모델링) 0건", rows)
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
            out.repTable = /deck-b-table compact deck-cmp-overview/.test(h);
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
      out.rows = data && data.rows ? data.rows.map(x=>({go:x.go,kind:x.kind,disposeBig:x.disposeBig,disposeSub:x.disposeSub,holdBig:x.holdBig,holdSub:x.holdSub,good:x.good,holdPct:x.holdPct})) : [];
      out.verdict = data ? (data.verdict||'') : '';
      const sr = out.rows.find(x=>x.kind==='sell');
      out.sell = sr ? { noBroker: (((sr.disposeSub||'')+(sr.holdBig||'')+(sr.holdSub||'')).indexOf('중개보수')<0),
        has: ['세후 실수령액','실수령률','양도세 약','참고 매도가'].every(t=>((sr.disposeSub||'').indexOf(t)>=0)),
        holdDash: sr.holdBig==='—' && !(sr.holdSub||'') } : null;
      const rr = out.rows.find(x=>x.kind==='remodel');
      out.remodel = rr ? { disposeDash: rr.disposeBig==='—' && !(rr.disposeSub||''),
        holdOk: /^월 순수익 /.test(rr.holdBig||'') && (rr.holdBig||'').indexOf('→')>=0,
        subOk: ['수익률','회수','개월','가치 변화'].every(t=>((rr.holdSub||'').indexOf(t)>=0)), good: !!rr.good } : null;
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
        ok(p80["remodel"]["disposeDash"] and p80["remodel"]["holdOk"] and p80["remodel"]["subOk"] and p80["remodel"]["good"], label + " (+.80-2) 리모델링(보유) — 처분 시 — · 보유 시 월 순수익 → 수익률·회수·가치 변화 · good", p80["remodel"])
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

    # (e) 콘솔 오류 · 5xx · 가로 넘침
    ov = page.evaluate("() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
    ok(not console, label + " (e) JS 콘솔 오류 0건", console[:4])
    ok(not errs, label + " (e) 5xx 0건", errs[:4])
    ok(ov["sw"] <= ov["cw"] + 1, label + " (e) 가로 넘침 0건", ov)
    ctx.close()

def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        for label, addr, target, tabs in PARCELS:
            check_parcel(browser, label, addr, target, tabs)
        browser.close()
    print("\n=== CROSSCHECK RESULT: %d PASS / %d FAIL ===" % (len(passes), len(fails)))
    if fails:
        print("FAILS:", fails)
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()
