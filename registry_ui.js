/* [2026.12.27.12] 등기부등본 PDF 분석 공통 UI 모듈 — 비비맵 매물분석(/map) · 매물관리(/manager) 공용
 *
 *   · 매물분석 4곳(토지 탭 · 건물 탭 · 세금 계산 팝업 · 사업성 분석 팝업)과
 *     매물관리 매물 상세 화면이 모두 이 모듈 하나로 같은 UI를 그린다.
 *       업로드 버튼 · 드래그 앤 드롭 · 진행률 바 · 요약 칩 · 갑구/을구 표시
 *   · [2026.12.29.6] 다중 파일(최대 2개) 선택·드래그 앤 드롭 + 순서대로 자동 분석(1/2 → 2/2),
 *     토지·건물 2슬롯 표시(slotsHtml), analyzeQueue 공통 헬퍼 추가.
 *   · 저장 방식은 호출한 화면이 정한다.
 *       - 매물분석: 브라우저 localStorage 임시 보관(서버 저장 없음 · /map ↔ /manager 공유)
 *       - 매물관리: Supabase 서버 저장(확인·설명서에 반영 / 삭제 버튼은 opts.actionsHtml 로 붙인다)
 *   · 아이디 규칙: 모든 요소 id는 prefix 로 시작한다(예: mapReg → mapRegPdfInput).
 */
(function (global) {
  "use strict";
  if (global.RegistryUI) return;

  var MAX_BYTES = 10 * 1024 * 1024;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function won(v) {
    var n = Math.round(Number(v) || 0);
    if (n <= 0) return "0원";
    var comma = function (x) { return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ","); };
    var eok = Math.floor(n / 100000000), man = Math.round((n % 100000000) / 10000), parts = [];
    if (eok) parts.push(eok + "억");
    if (man) parts.push(comma(man) + "만");
    if (!parts.length) return comma(n) + "원";
    return parts.join(" ") + "원";
  }

  function normalize(reg) {
    var r = (reg && typeof reg === "object") ? reg : {};
    var live = function (arr) { return (Array.isArray(arr) ? arr : []).filter(function (x) { return x && !x.cancelled; }); };
    var allOthers = Array.isArray(r.other_rights) ? r.other_rights : [];
    var allMort = Array.isArray(r.mortgages) ? r.mortgages : [];
    return {
      raw: r,
      owner: r.owner || {},
      owners: Array.isArray(r.owners) ? r.owners : [],
      cautions: live(r.cautions),
      mortgages: live(r.mortgages),
      others: live(r.other_rights),
      cancelledCount: allOthers.filter(function (x) { return x && x.cancelled; }).length + allMort.filter(function (x) { return x && x.cancelled; }).length,
      shareOk: r.share_ok,
      shareWarning: r.share_warning || "",
      shareSumPct: r.share_sum_pct,
      shareSumText: r.share_sum_text || "",
      warnings: Array.isArray(r.warnings) ? r.warnings : []
    };
  }

  /* [2027.01.01.5] .71 — 갑구 소유자·공유자 전원과 잔여 지분(예: 200/866 · 23.09%) */
  function ownersHtml(n) {
    var live = (n.owners || []).filter(function (o) { return o && (o.name || o.share); });
    if (!live.length) return "";
    if (live.length === 1) {
      var o0 = live[0];
      var sh0 = o0.share ? ' <span class="regui-share">' + esc(o0.share) + (o0.share_pct != null ? " · " + esc(o0.share_pct) + "%" : "") + "</span>" : "";
      return esc(o0.name || "") + sh0;
    }
    return '<div class="regui-owners">' + live.map(function (o) {
      var sh = o.share ? '<span class="regui-share">' + esc(o.share) + (o.share_pct != null ? " · " + esc(o.share_pct) + "%" : "") + "</span>" : "";
      var sub = (o.changed_at || o.cause) ? "<span class=\"regui-sub\">" + esc(o.changed_at || "") + (o.cause ? " " + esc(o.cause) : "") + "</span>" : "";
      return '<div class="regui-owner"><b>' + esc(o.name || "") + "</b> " + sh + (sub ? " " + sub : "") + "</div>";
    }).join("") + "</div>";
  }

  /* [2027.01.01.5] .71 — 지분 합계 ≠ 100%(±0.1%p) 빨간 경고 배너 (조용히 단독소유로 폴백하지 않는다) */
  function shareWarningHtml(n) {
    var warn = n.shareWarning;
    if (!warn && n.shareOk === false) {
      warn = "공유 지분 합계가 100%가 아닙니다" + (n.shareSumText ? "(" + n.shareSumText + (n.shareSumPct != null ? " · " + n.shareSumPct + "%" : "") + ")" : "") + " — 등기부 원문의 소유자·지분을 확인하세요.";
    }
    if (!warn) return "";
    return '<div class="regui-note danger" id="reguiShareWarn" role="alert">⚠ ' + esc(warn) + "</div>";
  }

  function chipsHtml(reg) {
    var n = normalize(reg), r = n.raw, chips = [];
    if (r.property_kind && r.property_kind !== "확인 안 됨") chips.push('<span class="regui-chip">' + esc(r.property_kind) + "</span>");
    if (r.private_rental && r.private_rental.detected) chips.push('<span class="regui-chip warn">민간임대주택 부기등기</span>');
    if (n.cautions.length) {
      var seen = {};
      n.cautions.forEach(function (c) {
        if (c && c.type && !seen[c.type]) { seen[c.type] = 1; chips.push('<span class="regui-chip warn">⚠ ' + esc(c.type) + "</span>"); }
      });
    } else if (r.parsed) {
      chips.push('<span class="regui-chip ok">✓ 주의 권리 없음</span>');
    }
    if (r.viewed_at) chips.push('<span class="regui-chip">열람 ' + esc(r.viewed_at) + "</span>");
    else chips.push('<span class="regui-chip warn">열람일 미확인</span>');
    if (r.parsed) chips.push('<span class="regui-chip ok">✓ 분석 완료</span>');
    return chips.join("");
  }

  function listsHtml(n) {
    var out = "";
    if (n.mortgages.length) {
      out += '<div class="regui-list">' + n.mortgages.map(function (m) {
        return "<div><b>" + (m.rank ? esc(m.rank) + "순위 " : "") + "근저당권</b> · " + esc(m.creditor || "채권자 미상") +
          " · 채권최고액 " + won(m.max_claim) + (m.date ? ' <span class="regui-muted">(' + esc(m.date) + ")</span>" : "") +
          (m.joint ? ' <span class="regui-chip">공동담보</span>' : "") + "</div>";
      }).join("") + "</div>";
    }
    if (n.cautions.length) {
      out += '<div class="regui-list">' + n.cautions.map(function (c) {
        return '<div><b class="regui-danger">⚠ ' + esc(c.type || "주의 권리") + "</b>" + (c.rank ? " " + esc(c.rank) + "순위" : "") +
          (c.date ? " · " + esc(c.date) : "") +
          (c.detail ? '<br><span class="regui-sub">' + esc(String(c.detail).slice(0, 100)) + "</span>" : "") + "</div>";
      }).join("") + "</div>";
    }
    if (n.others.length) {
      out += '<div class="regui-list">' + n.others.map(function (o) {
        return "<div><b>" + esc(o.type || "기타 권리") + "</b>" + (o.rank ? " " + esc(o.rank) + "순위" : "") +
          (o.date ? " · " + esc(o.date) : "") + "</div>";
      }).join("") + "</div>";
    }
    return out;
  }

  /* 등기부 분석 결과 카드 — 요약 칩 + 갑구(소유자)/을구(근저당) + 권리 목록 + 안내 */
  function resultHtml(reg, opts) {
    opts = opts || {};
    var n = normalize(reg), r = n.raw;
    var owner = n.owner;
    var ownerBlock = ownersHtml(n);
    var ownerTxt = ownerBlock || (owner.name ? esc(owner.name) : (n.owners.length ? n.owners.map(function (o) { return esc(o.name || ""); }).join(", ") : "확인 안 됨"));
    var ownerSub = (n.owners.length <= 1 && owner.changed_at) ? "소유권 변동일 " + esc(owner.changed_at) : (n.owners.length > 1 ? (n.owners.length + "명 공유 · 지분 합계 " + esc(n.shareSumText || "-") + (n.shareSumPct != null ? " (" + esc(n.shareSumPct) + "%)" : "")) : "");
    var total = won(r.max_claim_total || 0);
    var warnNote = n.warnings.length ? '<div class="regui-note warn">※ ' + n.warnings.map(esc).join(" ") + "</div>" : "";
    var fileLine = "";
    if (opts.fileUrl || opts.fileName) {
      fileLine = '<div class="regui-file">' +
        (opts.fileUrl ? '<a class="regui-link vb-btn ext" href="' + esc(opts.fileUrl) + '" target="_blank" rel="noopener">원본 PDF 보기 ↗</a>' : "") +
        (opts.fileName ? '<span class="regui-sub">' + esc(opts.fileName) + "</span>" : "") + "</div>";
    }
    var note = opts.storageNote ? '<div class="regui-storage">' + esc(opts.storageNote) + "</div>" : "";
    var actions = opts.actionsHtml ? '<div class="regui-actions">' + opts.actionsHtml + "</div>" : "";
    var cancelledNote = n.cancelledCount ? '<div class="regui-note">말소된 권리 ' + n.cancelledCount + "건은 유효 권리에서 제외했습니다.</div>" : "";
    return '<div class="regui-card">' +
      '<div class="regui-chips">' + chipsHtml(r) + "</div>" +
      shareWarningHtml(n) +
      '<div class="regui-grid">' +
        '<div><div class="regui-k">소유자 (갑구)</div><div class="regui-v">' + ownerTxt + "</div>" + (ownerSub ? '<div class="regui-sub">' + ownerSub + "</div>" : "") + "</div>" +
        '<div><div class="regui-k">근저당 채권최고액 합계 (을구)</div><div class="regui-v">' + esc(total) + '</div><div class="regui-sub">' + n.mortgages.length + "건</div></div>" +
      "</div>" +
      listsHtml(n) + cancelledNote + fileLine + warnNote + note + actions +
    "</div>";
  }

  function emptyHtml() {
    return '<div class="regui-card"><div class="regui-empty">올려 둔 등기부등본이 없습니다. 인터넷등기소에서 받은 PDF를 올리면 소유자·근저당·주의 권리를 자동으로 정리해 드려요.</div></div>';
  }

  /* [2026.12.29.6] 토지·건물 2슬롯 표시 — { land: summary|null, building: summary|null } */
  function slotCardHtml(key, reg, opts) {
    var label = key === "land" ? "🌳 토지 등기부" : "🏢 건물 등기부";
    var kind = (reg && reg.property_kind) ? String(reg.property_kind) : "";
    return '<div class="regui-slot" data-regslot="' + esc(key) + '">' +
      '<div class="regui-slot-head"><span class="regui-slot-name">' + label + "</span>" +
      (kind ? '<span class="regui-slot-kind">' + esc(kind) + "</span>" : "") + "</div>" +
      resultHtml(reg, opts || {}) + "</div>";
  }

  /* slots: { land, building } · opts: { storageNote, fileUrlFor(key), fileNameFor(key), actionsHtml, slotOpts } */
  function slotsHtml(slots, opts) {
    opts = opts || {};
    var s = slots || {};
    var out = "";
    ["building", "land"].forEach(function (key) {
      var reg = s[key];
      if (!reg || typeof reg !== "object") return;
      var o = {};
      if (opts.storageNote) o.storageNote = opts.storageNote;
      if (opts.slotOpts && opts.slotOpts[key]) o = Object.assign(o, opts.slotOpts[key]);
      if (typeof opts.fileUrlFor === "function") o.fileUrl = opts.fileUrlFor(key) || "";
      if (typeof opts.fileNameFor === "function") o.fileName = opts.fileNameFor(key) || "";
      out += slotCardHtml(key, reg, o);
    });
    if (!out) out = emptyHtml();
    if (opts.actionsHtml) out += '<div class="regui-actions">' + opts.actionsHtml + "</div>";
    return out;
  }

  /* 공통 박스 — 헤더(라벨 + 업로드/열람 버튼) + 드롭존 + 진행률 바 + 힌트 + 결과 */
  function boxHtml(prefix, opts) {
    opts = opts || {};
    var p = prefix || "regui";
    var label = opts.label || "📄 등기부등본";
    var sub = opts.sub || "인터넷등기소 열람 · PDF 즉시 분석";
    var uploadLabel = opts.uploadLabel || "등기부 PDF 분석";
    var openLabel = opts.openLabel || "등기부 열람 ↗";
    var dropText = opts.dropText || "등기부 PDF를 여기로 끌어다 놓아도 돼요 (한 번에 최대 2개 · 10MB 이하 · 분석 후 즉시 폐기)";
    var result = opts.resultHtml != null ? opts.resultHtml : emptyHtml();
    return '<div class="regui-box" id="' + esc(p) + 'Host" data-regui-prefix="' + esc(p) + '">' +
      '<div class="regui-head">' +
        '<span class="regui-label">' + esc(label) + " <small>" + esc(sub) + "</small></span>" +
        '<span class="regui-head-btns">' +
          '<label class="regui-btn" id="' + esc(p) + 'UploadLabel" style="cursor:pointer;margin:0;">' + esc(uploadLabel) +
            '<input type="file" id="' + esc(p) + 'PdfInput" accept="application/pdf,.pdf" multiple style="display:none;"></label>' +
          (opts.hideOpen ? "" : '<button type="button" class="regui-btn" id="' + esc(p) + 'OpenBtn">' + esc(openLabel) + "</button>") +
        "</span>" +
      "</div>" +
      '<div class="regui-drop" id="' + esc(p) + 'DropZone">' + esc(dropText) + "</div>" +
      '<div class="regui-progress" id="' + esc(p) + 'Progress" hidden><div class="regui-progress-fill" id="' + esc(p) + 'BarFill"></div></div>' +
      '<div class="regui-hint" id="' + esc(p) + 'Hint"></div>' +
      '<div class="regui-result" id="' + esc(p) + 'Result">' + result + "</div>" +
    "</div>";
  }

  function byId(id) { return document.getElementById(id); }

  function setHint(prefix, text, color, html) {
    var el = byId(prefix + "Hint");
    if (!el) return;
    if (html) el.innerHTML = html; else el.textContent = text || "";
    el.style.color = color || "";
    el.style.fontWeight = color ? "700" : "";
  }

  function setResult(prefix, reg, opts) {
    var el = byId(prefix + "Result");
    if (!el) return;
    el.innerHTML = reg ? resultHtml(reg, opts || {}) : emptyHtml();
  }

  function setProgress(prefix, pct, text) {
    var box = byId(prefix + "Progress");
    var fill = byId(prefix + "BarFill");
    if (!box || !fill) return;
    if (pct === null || pct === undefined) { box.hidden = true; box.classList.remove("indet"); fill.style.width = "0%"; return; }
    box.hidden = false;
    if (pct === "indet" || pct < 0) {
      box.classList.add("indet");
      fill.style.width = "35%";
    } else {
      box.classList.remove("indet");
      fill.style.width = Math.max(4, Math.min(100, Number(pct) || 0)) + "%";
    }
    if (text) box.setAttribute("aria-label", text);
  }

  function setBusy(prefix, busy) {
    var lb = byId(prefix + "UploadLabel");
    var inp = byId(prefix + "PdfInput");
    if (lb) { lb.style.pointerEvents = busy ? "none" : ""; lb.style.opacity = busy ? "0.55" : ""; }
    if (inp) inp.disabled = !!busy;
  }

  function hasFiles(ev) {
    try {
      var dt = ev && ev.dataTransfer;
      if (!dt) return false;
      var ts = dt.types ? Array.prototype.slice.call(dt.types) : [];
      return ts.indexOf("Files") !== -1 || (dt.files && dt.files.length > 0);
    } catch (e) { return false; }
  }

  /* [2026.12.29.6] 고른 파일 정리 — PDF만, 최대 2개. 3개 이상이면 알림 후 앞의 2개만 분석한다 */
  function pickFiles(files, opts) {
    var all = Array.prototype.slice.call(files || []);
    var arr = all.filter(function (x) { return x && (/pdf/i.test(x.type || "") || /\.pdf$/i.test(x.name || "")); });
    if (!arr.length) arr = all.slice(0, 1);
    if (arr.length > 2) {
      var msg = "등기부 PDF는 한 번에 최대 2개까지 올릴 수 있어요. 앞의 2개만 분석합니다(나머지는 다시 선택해 주세요).";
      if (opts && typeof opts.onNotice === "function") { try { opts.onNotice(msg); } catch (e) {} }
      else if (opts && opts.prefix) setHint(opts.prefix, msg, "var(--amber-ink, #b45309)");
      arr = arr.slice(0, 2);
    }
    return arr;
  }

  /* [2026.12.29.6] 여러 파일을 순서대로 자동 분석(1개 → 그냥 분석, 2개 → 1/2 → 2/2).
     opts.analyzeOne(file, idx, total) → Promise<result> */
  function analyzeQueue(files, opts) {
    opts = opts || {};
    var arr = Array.prototype.slice.call(files || []);
    var n = arr.length;
    var out = [];
    var i = 0;
    function step() {
      if (i >= n) return Promise.resolve(out);
      var idx = i++;
      if (opts.prefix) {
        var t = (n > 1) ? ("⏳ " + (idx + 1) + "/" + n + " 분석 중…") : "⏳ 등기부 분석 준비 중…";
        setHint(opts.prefix, t, "var(--accent, #2563eb)");
      }
      return Promise.resolve()
        .then(function () { return opts.analyzeOne(arr[idx], idx, n); })
        .catch(function (e) { return { ok: false, error: String((e && e.message) || e) }; })
        .then(function (r) { out.push(r); return step(); });
    }
    return step();
  }

  function bind(host, opts) {
    opts = opts || {};
    var prefix = opts.prefix || (host && host.getAttribute && host.getAttribute("data-regui-prefix")) || "";
    if (!host || !prefix) return;
    var input = byId(prefix + "PdfInput");
    if (input && !input.__reguiBound) {
      input.__reguiBound = true;
      input.addEventListener("change", function () {
        var files = pickFiles(input.files, opts);
        input.value = "";
        if (!files.length) return;
        if (typeof opts.onFiles === "function") opts.onFiles(files);
        else if (typeof opts.onFile === "function") opts.onFile(files[0]);
      });
    }
    var openBtn = byId(prefix + "OpenBtn");
    if (openBtn && !openBtn.__reguiBound) {
      openBtn.__reguiBound = true;
      openBtn.addEventListener("click", function () { if (typeof opts.onOpen === "function") opts.onOpen(); });
    }
    var zone = byId(prefix + "DropZone");
    if (zone && !zone.__reguiBound) {
      zone.__reguiBound = true;
      var depth = 0;
      zone.addEventListener("dragenter", function (ev) { if (!hasFiles(ev)) return; ev.preventDefault(); depth += 1; zone.classList.add("drop-hot"); });
      zone.addEventListener("dragover", function (ev) { if (!hasFiles(ev)) return; ev.preventDefault(); try { ev.dataTransfer.dropEffect = "copy"; } catch (e) {} zone.classList.add("drop-hot"); });
      zone.addEventListener("dragleave", function () { depth = Math.max(0, depth - 1); if (!depth) zone.classList.remove("drop-hot"); });
      zone.addEventListener("drop", function (ev) {
        if (!hasFiles(ev)) return;
        ev.preventDefault(); depth = 0; zone.classList.remove("drop-hot");
        var files = pickFiles((ev.dataTransfer && ev.dataTransfer.files) || [], opts);
        if (!files.length) return;
        if (typeof opts.onFiles === "function") opts.onFiles(files);
        else if (typeof opts.onFile === "function") opts.onFile(files[0]);
      });
    }
  }

  /* 등기부 PDF 업로드 → (비동기면) 2초 간격 진행 상태 폴링 → {ok, registry} | {ok:false, error} */
  function upload(file, opts) {
    opts = opts || {};
    var prefix = opts.prefix || "";
    return new Promise(function (resolve) {
      if (!file) { resolve({ ok: false, error: "업로드할 파일이 없어요." }); return; }
      if (!/\.pdf$/i.test(file.name || "") && file.type !== "application/pdf") {
        resolve({ ok: false, error: "PDF 파일만 분석할 수 있어요. 인터넷등기소에서 받은 등기부등본 PDF를 올려 주세요." }); return;
      }
      if (file.size > MAX_BYTES) { resolve({ ok: false, error: "등기부 PDF는 10MB 이하만 올릴 수 있어요." }); return; }
      var fd = new FormData();
      fd.append("file", file);
      var post = function (url) {
        return fetch(url, { method: "POST", body: fd }).then(function (res) {
          return res.json().catch(function () { return { ok: false, error: "서버 응답을 해석하지 못했어요." }; })
            .then(function (j) { return { status: res.status, json: j || {} }; });
        });
      };
      var fail = function (msg, extra) { resolve(Object.assign({ ok: false, error: msg }, extra || {})); };
      /* [2026.12.29.6] 여러 파일 순서대로 분석할 때 "1/2" 같은 진행 순번을 힌트 앞에 붙인다 */
      var ql = opts.queueLabel ? (opts.queueLabel + " ") : "";
      if (prefix) { setBusy(prefix, true); setHint(prefix, "⏳ " + ql + "등기부 분석 준비 중…", "var(--accent, #2563eb)"); setProgress(prefix, "indet", (ql + "등기부 분석 준비 중").trim()); }
      post(opts.uploadUrl).then(function (res) {
        var r = res.json || {};
        if (res.status === 401 || res.status === 403) {
          return fail((r.error || r.message || "중개사 로그인이 필요합니다."), { authRequired: true, status: res.status });
        }
        if (!r.ok) return fail(r.error || "등기부 분석 실패");
        if (!(r.pending && r.job_id)) {
          return { ok: true, registry: r.registry || {} };
        }
        var jobId = r.job_id, started = Date.now(), misses = 0;
        var stage = function (st) {
          var done = Number(st.done_pages || 0), total = Number(st.total_pages || 0);
          if (prefix) {
            if (total > 0) {
              setHint(prefix, "⏳ " + ql + "등기부 분석 중… (" + done + "/" + total + "쪽)", "var(--accent, #2563eb)");
              setProgress(prefix, Math.round(Math.max(6, done * 100 / total)), (ql + "등기부 분석 중 " + done + "/" + total + "쪽").trim());
            } else {
              setHint(prefix, "⏳ " + ql + "등기부 분석 중…", "var(--accent, #2563eb)");
              setProgress(prefix, "indet", (ql + "등기부 분석 중").trim());
            }
          }
        };
        stage(r);
        var loop = function () {
          if (Date.now() - started > 180000) return fail("등기부 분석이 오래 걸려요(3분 초과). 잠시 후 다시 올려 주세요.");
          return new Promise(function (res2) { setTimeout(res2, 2000); }).then(function () {
            return fetch(opts.statusUrl(jobId)).then(function (x) { return x.json(); }).catch(function () { return null; });
          }).then(function (st) {
            if (!st) { misses += 1; if (misses >= 5) return fail("서버 상태 확인에 실패했어요. 잠시 후 다시 올려 주세요."); return loop(); }
            misses = 0;
            if (st.status === "done") return { ok: true, registry: (st.result && st.result.registry) || st.registry || {} };
            if (st.status === "error" || st.ok === false) return fail(st.error || "등기부 분석 중 오류");
            stage(st);
            return loop();
          });
        };
        return loop();
      }).catch(function () {
        return fail("서버 응답을 받지 못했어요(시간 초과·연결 끊김). 잠시 후 다시 올려 주세요.");
      }).then(function (out) {
        if (prefix) { setBusy(prefix, false); setProgress(prefix, null); }
        resolve(out || { ok: false, error: "등기부 분석 실패" });
      });
    });
  }

  global.RegistryUI = {
    esc: esc, won: won, normalize: normalize,
    chipsHtml: chipsHtml, resultHtml: resultHtml, emptyHtml: emptyHtml, boxHtml: boxHtml,
    ownersHtml: ownersHtml, shareWarningHtml: shareWarningHtml,
    slotsHtml: slotsHtml, slotCardHtml: slotCardHtml,
    setHint: setHint, setResult: setResult, setProgress: setProgress, setBusy: setBusy,
    bind: bind, upload: upload, pickFiles: pickFiles, analyzeQueue: analyzeQueue
  };
})(window);
