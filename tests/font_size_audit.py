#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""[2027.01.01.19] .85 6번 — 전 화면 글자 크기 통일 전수 감사 스크립트(영구).

  · 대상: deploy/bibi-map-web 의 모든 *.css · *.js · *.html + modules/*.js
    (vendor/* · locales/* · tests/*.py · data/*.json 제외)
  · 규칙: 공통 CSS 변수 common_modal.css `:root` 의 --fs-body(14) · --fs-strong(14.5) ·
          --fs-head(12.5) · --fs-sub(12) · --fs-verdict(14) 로만 글자 크기를 정한다.
          고정 10~13px(그리고 14~14.9px) font-size 가 하나라도 남아 있으면 FAIL.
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
        stats[rel] = {"fs_var": s.count("var(--fs-"), "fixed_10_15": len(hits)}
        for h in hits:
            bad.append(dict(rel=rel, **h))
    return {
        "files_scanned": len(files),
        "fixed_10_15_total": len(bad),
        "violations": bad,
        "stats": stats,
    }


def main():
    r = audit()
    total_vars = sum(v["fs_var"] for v in r["stats"].values())
    print("FILES", r["files_scanned"], "FIXED_10_15", r["fixed_10_15_total"], "VAR_USES", total_vars)
    for v in r["violations"][:60]:
        print("  VIOLATION %(rel)s:%(line)s %(kind)s %(px)s" % v)
    if len(sys.argv) > 1 and sys.argv[1] == "--json":
        print(json.dumps(r, ensure_ascii=False, indent=1))
    # 핵심 파일은 실제로 공통 변수를 쓰고 있어야 한다(치환 누락 방지)
    required = ["map.css", "common_modal.css", "deck_ui.css", "report_ui.css", "registry_ui.css", "manager.css", "help_bot.css",
                "map.js", "deck_ui.js", "manager.js", "report_ui.js", "i18n.js", "admin.html", "index.html", "manager.html"]
    missing = [f for f in required if r["stats"].get(f, {}).get("fs_var", 0) <= 0]
    if missing:
        print("MISSING_VAR_USERS", missing)
    ok = r["fixed_10_15_total"] == 0 and not missing
    print("RESULT", "PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
