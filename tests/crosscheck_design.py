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
