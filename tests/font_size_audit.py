#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""[2027.01.01.19] .85 6번 — 전 화면 글자 크기 통일 전수 감사 스크립트(영구).
[2027.01.01.20] .86 2번 — `--fs-badge`(배지·태그·작은 인라인 보조 버튼 전용) 규칙 추가.

  · 대상: deploy/bibi-map-web 의 모든 *.css · *.js · *.html + modules/*.js
    (vendor/* · locales/* · tests/*.py · data/*.json 제외)
  · 규칙 1: 공통 CSS 변수 common_modal.css `:root` 의 --fs-body(14) · --fs-strong(14.5) ·
          --fs-head(12.5) · --fs-sub(12) · --fs-verdict(14) · --fs-badge(11.5, 모바일 11) 로만 글자 크기를 정한다.
          고정 10~13px(그리고 14~14.9px) font-size 가 하나라도 남아 있으면 FAIL.
  · 규칙 2(.86-2): 배지·태그·칩·작은 인라인 보조 버튼은 --fs-badge 로만 정한다(본문 --fs-body/--fs-strong 금지).
          · common_modal.css 에 --fs-badge 11.5px(PC) · 11px(≤768px) 가 정의되어 있어야 한다.
          · 대표 배지·태그·칩 선택자가 var(--fs-badge) 를 쓰고, 배지류 규칙에 --fs-body/--fs-strong 이 없어야 한다.
  · 예외: 10px 미만(8~9.5px)은 법정서식 A4 인쇄 원본(계약서·확인설명서 등)의 미세 각주·서명란,
          장식용 캐럿(▾)처럼 서식·아이콘 전용이라 그대로 둔다.
  · 실행: python3 tests/font_size_audit.py  (종료 코드 0 = 누락 0)
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FS_RE = re.compile(r"font-size\s*:\s*([0-9.]+)px")
FONT_SHORTHAND_RE = re.compile(r"font\s*:\s*[^;\"']*?\b([0-9.]+)px\s*/")

# .86 2번 — 배지·태그·칩·작은 인라인 보조 버튼 대표 선택자: 반드시 var(--fs-badge)
BADGE_SELECTORS = [
    ".p-kind-badge", ".val-badge", ".lp-badge", ".lp-badge.lp-term-btn", ".tax-law-chip",
    ".sim-deal-badge", ".rep-tag", ".prev-bldg-badge", ".owner-badge", ".pkind-cur-tag",
    ".val-warn-badge", ".viol-badge", ".act-badge", ".act-row.act-chip", ".ord-chip", ".ord-res-tag",
    ".parcel-chip", ".pyeong-chip", ".map-radius-badge", ".map-area-badge", ".val-lookup-pill",
    ".comp-pin-tag", ".floor-tag", ".bld-floor-tag", ".fl-bank-chip", ".tax-law-chip-arrow",
    ".vb-btn", ".ord-link", ".ledger-refbadge", ".regui-chip", ".rep-badge",
    ".deck-badge", ".deck-b-tag", ".deck-cover-badge", ".deck-3d-chip", ".deck-park-badge",
    ".deck-fs-badge", ".deck-floor-use-tag", ".deck-bank-badge", ".hb-chip", ".hb-chip-inline",
    ".badge", ".chip", ".deal-tag", ".biz-tag", ".reg-chip", ".brand-badge", ".user-pill",
]
# 배지류 클래스 토큰(마지막 조각이 badge/tag/chip) — 이 규칙은 --fs-body/--fs-strong 금지
BADGE_TOKEN_RE = re.compile(r"\.(?:[A-Za-z0-9_-]*?(?:badge|Badge|tag|Tag|chip|Chip))(?![A-Za-z0-9_-])")
# 본문 크기로 남아도 되는 예외(컨테이너·안내 박스 등 배지 자체가 아닌 것)
BADGE_TOKEN_ALLOW_BODY = {".tax-badge"}


def audit(root=ROOT):
    files = sorted(list(root.glob("*.css")) + list(root.glob("*.js")) + list(root.glob("*.html")) + list((root / "modules").glob("*.js")))
    bad = []
    stats = {}
    for f in files:
        rel = str(f.relative_to(root))
        s = f.read_text(encoding="utf-8", errors="replace")
        hits = []
        for m in FS_RE.finditer(s):
            v = float(m.group(1))
            if 10.0 <= v < 15.0:
                line = s.count("\n", 0, m.start()) + 1
                hits.append({"line": line, "kind": "font-size", "px": v})
        for m in FONT_SHORTHAND_RE.finditer(s):
            v = float(m.group(1))
            if 10.0 <= v < 15.0:
                line = s.count("\n", 0, m.start()) + 1
                hits.append({"line": line, "kind": "font-shorthand", "px": v})
        stats[rel] = {"fs_var": s.count("var(--fs-"), "fs_badge": s.count("var(--fs-badge)"), "fixed_10_15": len(hits)}
        for h in hits:
            bad.append(dict(rel=rel, **h))

    # .86-2 — --fs-badge 정의 + 배지류 규칙 검사
    badge_def_ok = False
    badge_body_viol = []
    badge_missing = []
    cm = (root / "common_modal.css").read_text(encoding="utf-8", errors="replace")
    if re.search(r":root\s*\{[^}]*--fs-badge\s*:\s*11\.5px", cm) and re.search(r"@media\s*\(max-width:\s*768px\)\s*\{\s*:root\s*\{[^}]*--fs-badge\s*:\s*11px", cm):
        badge_def_ok = True
    css_all = ""
    for f in sorted(root.glob("*.css")):
        css_all += "\n" + f.read_text(encoding="utf-8", errors="replace")
    for sel in BADGE_SELECTORS:
        # 선택자 뒤 { ... } 블록 안에 var(--fs-badge) 가 있는지(여러 규칙 중 하나라도)
        pat = re.compile(re.escape(sel) + r"[^{}]*\{([^{}]*)\}")
        found = any("var(--fs-badge)" in b for b in pat.findall(css_all))
        if not found:
            badge_missing.append(sel)
    for f in sorted(root.glob("*.css")):
        s = f.read_text(encoding="utf-8", errors="replace")
        s2 = re.sub(r"/\*.*?\*/", "", s, flags=re.S)
        for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", s2):
            sel, body = m.group(1).strip(), m.group(2)
            toks = BADGE_TOKEN_RE.findall(sel)
            if not toks or not any(t not in BADGE_TOKEN_ALLOW_BODY for t in toks):
                continue
            if re.search(r"font-size\s*:\s*var\(--fs-(?:body|strong)\)", body):
                line = s2.count("\n", 0, m.start()) + 1
                badge_body_viol.append({"rel": f.name, "line": line, "sel": sel.replace("\n", " ")[:90]})

    return {
        "files_scanned": len(files),
        "fixed_10_15_total": len(bad),
        "violations": bad,
        "stats": stats,
        "badge_def_ok": badge_def_ok,
        "badge_missing": badge_missing,
        "badge_body_violations": badge_body_viol,
    }


def main():
    r = audit()
    total_vars = sum(v["fs_var"] for v in r["stats"].values())
    badge_vars = sum(v["fs_badge"] for v in r["stats"].values())
    print("FILES", r["files_scanned"], "FIXED_10_15", r["fixed_10_15_total"], "VAR_USES", total_vars, "FS_BADGE_USES", badge_vars)
    for v in r["violations"][:60]:
        print("  VIOLATION %(rel)s:%(line)s %(kind)s %(px)s" % v)
    if not r["badge_def_ok"]:
        print("  BADGE_VAR_MISSING common_modal.css --fs-badge(11.5px / 11px@768)")
    if r["badge_missing"]:
        print("  BADGE_SELECTORS_WITHOUT_FS_BADGE", r["badge_missing"][:20])
    for v in r["badge_body_violations"][:20]:
        print("  BADGE_BODY_VIOLATION %(rel)s:%(line)s %(sel)s" % v)
    if len(sys.argv) > 1 and sys.argv[1] == "--json":
        print(json.dumps(r, ensure_ascii=False, indent=1))
    # 핵심 파일은 실제로 공통 변수를 쓰고 있어야 한다(치환 누락 방지)
    required = ["map.css", "common_modal.css", "deck_ui.css", "report_ui.css", "registry_ui.css", "manager.css", "help_bot.css",
                "map.js", "deck_ui.js", "manager.js", "report_ui.js", "i18n.js", "admin.html", "index.html", "manager.html"]
    missing = [f for f in required if r["stats"].get(f, {}).get("fs_var", 0) <= 0]
    if missing:
        print("MISSING_VAR_USERS", missing)
    ok = (r["fixed_10_15_total"] == 0 and not missing and r["badge_def_ok"]
          and not r["badge_missing"] and not r["badge_body_violations"])
    print("RESULT", "PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
