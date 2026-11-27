/* 올팍 리턴 프로토타입 앱 (정적 웹, 서버 없음)
 * - 데이터: data/items.js (게시판 실데이터 스냅샷)
 * - 상태: localStorage (신고·알림·안내센터 신규 등록분) — 시연용
 */
(() => {
  const DATA = window.OLPARK_DATA, D = window.OLPARK_DICT, M = window.OLPARK_MATCH, I18N = window.OLPARK_I18N;
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DAY = 86400000;
  const toD = (s) => new Date(s + "T00:00:00");
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(new Date(toD(s).getTime() + n * DAY));
  const fmt = (s) => { const d = toD(s); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; };
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

  const store = {
    get: (k, v) => { try { return JSON.parse(localStorage.getItem("olpark:" + k)) ?? v; } catch { return v; } },
    set: (k, v) => localStorage.setItem("olpark:" + k, JSON.stringify(v)),
  };
  const state = {
    lang: store.get("lang", "ko"),
    asof: store.get("asof", "2026-11-17"),
    cat: null, zone: "UNKNOWN",
    reports: store.get("reports", []),
    inbox: store.get("inbox", []),
    extra: store.get("extra", []),
  };
  const t = (k, ...a) => { const v = (I18N[state.lang] || I18N.ko)[k] ?? I18N.ko[k] ?? k; return typeof v === "function" ? v(...a) : v; };
  const zName = (z) => z[state.lang] || z.en;
  const cName = (c) => c[state.lang] || c.en;
  const rText = (x) => (state.lang === "ko" ? x.ko : x.en); // 매칭 근거는 한·영 2종

  const allItems = () => DATA.items.concat(state.extra);
  // 기준일에 안내센터에 보관 중인 물품
  const inStorage = (asof = state.asof) => allItems().filter((i) => i.date <= asof && (!i.transfer || i.transfer > asof));
  const statusAt = (i, asof = state.asof) => (i.transfer && i.transfer <= asof ? (i.status === "returned" || i.status === "contacted" ? i.status : "transferred") : "stored");

  /* ---------- 공통 ---------- */
  function applyI18n() {
    document.documentElement.lang = state.lang;
    $$("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    $$("[data-i18n-ph]").forEach((el) => (el.placeholder = t(el.dataset.i18nPh)));
    renderCats(); renderMap(); updateZoneLabel(); renderInbox();
    if (state.last) renderResults(state.last.rep, state.last.res);
  }
  function showTab(id) {
    $$("#nav button").forEach((b) => b.classList.toggle("on", b.dataset.tab === id));
    $$("main > section").forEach((s) => s.classList.toggle("hidden", s.id !== "tab-" + id));
    if (id === "center") renderCenter();
    if (id === "prevent") renderPrevent();
    if (id === "inbox") renderInbox();
    window.scrollTo(0, 0);
  }
  function modal(html) { $("#modalBody").innerHTML = html; $("#modal").classList.add("on"); }
  function closeModal() { $("#modal").classList.remove("on"); }
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" || e.target.dataset.close != null) closeModal(); });

  /* ---------- 1. 분실 신고 ---------- */
  function renderCats() {
    $("#catChips").innerHTML = D.CATS.map((c) => `<button class="chip ${state.cat === c.id ? "on" : ""}" data-cat="${c.id}">${esc(cName(c))}</button>`).join("");
  }
  $("#catChips").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (!b) return; state.cat = b.dataset.cat; renderCats(); });

  function mapSvg(el, { onPick, heat } = {}) {
    const counts = {};
    if (heat) DATA.items.forEach((i) => { const z = D.zoneOf(i.place).id; counts[z] = (counts[z] || 0) + 1; });
    const max = Math.max(1, ...Object.values(counts));
    const park = `<path d="M6 30 C 8 8, 40 2, 62 6 C 86 9, 98 26, 96 44 C 94 58, 70 60, 48 58 C 24 57, 4 52, 6 30 Z" fill="#cfe3c8" stroke="#a9c7a0" stroke-width=".4"/>
      <path d="M30 44 C 40 36, 52 30, 66 34" stroke="#9cc3d9" stroke-width="2.2" fill="none" opacity=".8"/>
      <ellipse cx="52" cy="17" rx="6" ry="3" fill="#a9d0e2" opacity=".8"/>`;
    const zones = D.ZONES.map((z) => {
      const y = z.y * 0.62;
      if (heat) {
        const n = counts[z.id] || 0, r = 2 + 7 * Math.sqrt(n / max);
        return `<g class="heat"><circle cx="${z.x}" cy="${y}" r="${r}" fill="#d9822b" opacity="${0.25 + 0.5 * (n / max)}"/>
          <text x="${z.x}" y="${y + 0.8}" text-anchor="middle" style="font-size:2.4px;font-weight:700;fill:#3b2a17">${n}</text>
          <text x="${z.x}" y="${y + r + 2.6}" text-anchor="middle" style="font-size:2.1px;fill:#2c3a33">${esc(z.ko.split("·")[0].split("(")[0])}</text></g>`;
      }
      const label = zName(z).split(/[·・(/]/)[0].trim();
      return `<g class="zone ${state.zone === z.id ? "on" : ""}" data-zone="${z.id}" tabindex="0" role="button" aria-label="${esc(zName(z))}">
        <circle cx="${z.x}" cy="${y}" r="4.2"/><text x="${Math.min(Math.max(z.x, 9), 91)}" y="${y + 7.2}" text-anchor="middle">${esc(label)}</text>
</g>`;
    }).join("");
    el.innerHTML = park + zones;
    if (onPick) {
      el.onclick = (e) => { const g = e.target.closest("[data-zone]"); if (g) onPick(g.dataset.zone); };
      el.onkeydown = (e) => { const g = e.target.closest("[data-zone]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onPick(g.dataset.zone); el.querySelector(`[data-zone="${g.dataset.zone}"]`)?.focus(); } };
    }
  }
  function renderMap() { mapSvg($("#map"), { onPick: (z) => { state.zone = z; renderMap(); updateZoneLabel(); } }); }
  function updateZoneLabel() { $("#zoneLabel").textContent = state.zone === "UNKNOWN" ? t("zoneNone") : zName(D.zoneById(state.zone)); }
  $("#zoneClear").onclick = () => { state.zone = "UNKNOWN"; renderMap(); updateZoneLabel(); };

  function candCard(r, rid) {
    const i = r.item, st = statusAt(i);
    const parts = { cat: 0, name: 0, zone: 0, time: 0 }; r.reasons.forEach((x) => (parts[x.k] += x.pts));
    return `<div class="cand">
      <div class="top"><div><span class="name">${esc(i.name)}</span> <span class="tag ${st}">${t(st)}</span></div><div class="score">${r.score}<small style="font-size:12px;color:var(--sub)">/100</small></div></div>
      <div class="hint">${t("found_on")} ${fmt(i.date)} · ${t("place")} ${esc(i.place)} · ${t("center")} ${esc(i.center)}</div>
      <div class="bar"><i class="b-cat" style="width:${parts.cat}%"></i><i class="b-name" style="width:${parts.name}%"></i><i class="b-zone" style="width:${parts.zone}%"></i><i class="b-time" style="width:${parts.time}%"></i></div>
      <div class="reasons">${r.reasons.map((x) => `<span>+${x.pts} ${esc(rText(x))}</span>`).join("")}</div>
      <div class="row" style="margin-top:10px"><button class="btn small" data-claim="${esc(i.id)}" data-rid="${rid}">${t("mine")}</button></div>
    </div>`;
  }

  function runMatch(rep) { return M.match(rep, inStorage()); }

  $("#submit").onclick = () => {
    if (!state.cat) { alert(t("needCat")); return; }
    const rep = { id: "R" + Date.now().toString(36), cat: state.cat, text: $("#fText").value.trim(), zone: state.zone, lostDate: $("#fDate").value || state.asof, created: state.asof, lang: state.lang };
    const res = runMatch(rep);
    state.reports.unshift(rep); store.set("reports", state.reports);
    pushMsg(rep.id, state.asof, res.length
      ? `[올팍 리턴] 신고가 접수되었습니다. 보관 중인 습득물 중 후보 ${res.length}건이 있습니다. 앱에서 소유 확인 후 수령 안내를 받으세요.`
      : `[올팍 리턴] 신고가 접수되었습니다. 현재 일치 후보는 없으며, 새 습득물이 등록되면 즉시 알려드립니다.`);
    renderResults(rep, res);
    if (window.innerWidth < 860) $("#results").scrollIntoView({ behavior: "smooth" });
  };

  function renderResults(rep, res) {
    state.last = { rep, res };
    const c = D.catById(rep.cat);
    $("#results").innerHTML = `<h2>${t("resTitle")}</h2>
      <p class="hint">${esc(cName(c))}${rep.text ? " · " + esc(rep.text) : ""} · ${fmt(rep.lostDate)} · ${esc(rep.zone === "UNKNOWN" ? t("zoneNone") : zName(D.zoneById(rep.zone)))}</p>
      ${res.length ? `<p><b>${t("found", res.length)}</b></p>` + res.map((r) => candCard(r, rep.id)).join("") : `<div class="empty">${t("none")}</div>`}
      <div class="legend">${(state.lang === "ko" ? ["품목", "품명", "장소", "시점"] : ["Category", "Name", "Place", "Time"]).map((l, k) => `<span><i style="background:${["#0f6b4f", "#4fa383", "#d9822b", "#6b7fd6"][k]}"></i>${l}</span>`).join("")}</div>`;
  }
  $("#results").addEventListener("click", (e) => { const b = e.target.closest("[data-claim]"); if (b) openClaim(b.dataset.claim, b.dataset.rid); });

  function openClaim(itemId, rid) {
    const i = allItems().find((x) => x.id === itemId);
    modal(`<h2>${t("verifyH")}</h2><p class="hint">${t("verifyLead")}</p>
      <div class="field"><label>${t("verifyQ1")}</label><input id="q1"></div>
      <div class="field"><label>${t("verifyQ2")}</label><textarea id="q2" rows="2"></textarea></div>
      <div class="row"><button class="btn" id="qSend">${t("verifyBtn")}</button><button class="btn ghost" data-close>${t("cancel")}</button></div>`);
    $("#qSend").onclick = () => {
      if (!$("#q1").value.trim() || !$("#q2").value.trim()) { $("#q1").focus(); return; }
      pushMsg(rid, state.asof, `[올팍 리턴] '${i.name}' 소유 확인 요청이 ${i.center} 안내센터로 전달되었습니다. 실물 대조 후 수령 가능 여부를 안내드립니다.`);
      modal(pickupHtml(i));
    };
  }
  function pickupHtml(i) {
    const policy = addDays(i.date, 0); const pd = toD(policy); pd.setMonth(pd.getMonth() + 1);
    const tel = i.center === "평화의 광장" ? "02-2180-3564~5" : "02-2180-3566";
    const known = i.transfer;
    const items = [
      { d: i.date, l: t("tlFound"), cls: "past" },
      known ? { d: known, l: t("tlKnown"), cls: known <= state.asof ? "past warn" : "warn" } : null,
      { d: iso(pd), l: t("tlPolicy"), cls: iso(pd) <= state.asof ? "past" : "" },
    ].filter(Boolean).sort((a, b) => (a.d < b.d ? -1 : 1));
    return `<h2>${t("pickupH")}</h2><p class="hint">${t("pickupLead")}</p>
      <div class="note"><b>${esc(i.center)} 안내센터</b> · ☎ ${tel}<br>${t("hours")}</div>
      <h2 style="margin-top:16px">${t("timeline")}</h2>
      <ul class="timeline">${items.map((x) => `<li class="${x.cls}"><div class="d">${fmt(x.d)}</div>${esc(x.l)}</li>`).join("")}</ul>
      <p class="hint">${t("tlAfter")}</p><button class="btn" data-close>${t("cancel")}</button>`;
  }

  /* ---------- 2. 알림함 ---------- */
  function pushMsg(rid, date, text) { state.inbox.unshift({ rid, date, text }); store.set("inbox", state.inbox); }
  function renderInbox() {
    const box = $("#myReports"); if (!box) return;
    box.innerHTML = `<h2>${t("myReports")}</h2>` + (state.reports.length
      ? `<table><tr><th>품목</th><th>분실일</th><th>권역</th><th>상태</th></tr>${state.reports.map((r) => {
          const n = runMatch(r).length; const c = D.catById(r.cat);
          return `<tr><td>${esc(cName(c))}${r.text ? "<br><span class=hint>" + esc(r.text) + "</span>" : ""}</td><td>${fmt(r.lostDate)}</td><td>${esc(r.zone === "UNKNOWN" ? "-" : zName(D.zoneById(r.zone)))}</td><td><span class="tag ${n ? "stored" : ""}">${n ? t("matched") + " " + n : t("waiting")}</span></td></tr>`;
        }).join("")}</table><div class="row" style="margin-top:12px"><button class="btn small ghost" id="resetDemo">시연 데이터 초기화</button></div>`
      : `<div class="empty">${t("noReports")}</div>`);
    $("#smsBox").innerHTML = `<h2>📱 ${t("tabInbox")}</h2>` + (state.inbox.length ? state.inbox.map((m) => `<div class="d hint">${fmt(m.date)}</div><div class="sms">${esc(m.text)}</div>`).join("") : `<div class="empty">—</div>`);
    const r = $("#resetDemo"); if (r) r.onclick = () => { ["reports", "inbox", "extra"].forEach((k) => localStorage.removeItem("olpark:" + k)); location.reload(); };
  }

  /* ---------- 3. 안내센터 ---------- */
  function renderCenter() {
    const it = DATA.items, n = it.length;
    const ret = it.filter((i) => i.status === "returned").length, con = it.filter((i) => i.status === "contacted").length;
    const dw = it.filter((i) => i.transfer).map((i) => (toD(i.transfer) - toD(i.date)) / DAY).sort((a, b) => a - b);
    const med = dw.length ? dw[Math.floor(dw.length / 2)] : 0;
    const within14 = pct(dw.filter((v) => v <= 14).length, dw.length);
    const risk = it.filter((i) => D.catOf(i.name).risk).length;
    const now = inStorage();
    $("#kpis").innerHTML = [
      [`${now.length}건`, "기준일 보관 중", `두 안내센터 합산 · ${fmt(state.asof)}`],
      [`${pct(ret, n)}%`, "게시판 반환 표시율", `반환 ${ret}건 / 등록 ${n}건 (연락완료 포함 ${pct(ret + con, n)}%)`],
      [`${med}일`, "실제 보관기간 중앙값", `안내 기준 1개월 · 14일 이내 이관 ${within14}%`],
      [`${pct(risk, n)}%`, "지갑·휴대폰·신분증·키", "명의도용·부정결제 등 2차 피해 우려 품목"],
    ].map(([v, l, s]) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join("");

    const hbars = (rows, el, unit = "건") => { const mx = Math.max(...rows.map((r) => r[1]), 1); $(el).innerHTML = rows.map(([k, v, extra]) => `<div class="hbar"><span>${esc(k)}</span><span class="t"><i style="width:${(v / mx) * 100}%"></i></span><span>${v}${unit}</span></div>${extra || ""}`).join(""); };
    const cc = {}; it.forEach((i) => { const c = D.catOf(i.name).ko; cc[c] = (cc[c] || 0) + 1; });
    hbars(Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 8), "#catDist");
    const zc = {}; it.forEach((i) => { const z = D.zoneOf(i.place).ko; zc[z] = (zc[z] || 0) + 1; });
    hbars(Object.entries(zc).sort((a, b) => b[1] - a[1]).slice(0, 8), "#zoneDist");
    const buckets = [["7일 이내", 0, 7], ["8~14일", 8, 14], ["15~21일", 15, 21], ["22일 이상", 22, 999]].map(([k, lo, hi]) => {
      const s = it.filter((i) => i.transfer && (toD(i.transfer) - toD(i.date)) / DAY >= lo && (toD(i.transfer) - toD(i.date)) / DAY <= hi);
      const r = s.filter((i) => i.status === "returned" || i.status === "contacted").length;
      return [`${k} (${s.length}건)`, Math.round(pct(r, s.length))];
    });
    hbars(buckets, "#dwell", "%");

    const rows = now.slice().sort((a, b) => ((a.transfer || "9") < (b.transfer || "9") ? -1 : 1)).map((i) => {
      const exp = new Date(toD(i.date)); exp.setMonth(exp.getMonth() + 1);
      const left = Math.round((exp - toD(state.asof)) / DAY);
      const waiting = state.reports.filter((r) => M.match(r, [i], { top: 1 }).length).length;
      const real = i.transfer ? Math.round((toD(i.transfer) - toD(state.asof)) / DAY) : null;
      const dday = (v) => (v <= 7 ? `<b style="color:var(--warn)">D-${Math.max(v, 0)}</b>` : "D-" + v);
      return `<tr><td>${esc(i.name)}${waiting ? ` <span class="tag stored">대기 신고 ${waiting}</span>` : ""}</td><td>${esc(i.place)}<br><span class="hint">${esc(i.center)}</span></td><td>${fmt(i.date)}</td><td>${dday(left)}</td><td>${real == null ? "-" : dday(real)}</td></tr>`;
    });
    $("#storeList").innerHTML = rows.length ? `<table><tr><th>품명</th><th>습득장소</th><th>접수</th><th>안내 기준<br>만료</th><th>실제<br>이관</th></tr>${rows.join("")}</table><p class="hint">안내 기준 = 습득일+1개월. 실제 이관 = 게시판 이관 공지일(일괄 이관). 두 날짜가 크게 다를 수 있어, 실서비스는 이관 예정일을 기준으로 신고자에게 사전 알림(D-7·D-3·D-1)을 발송.</p>` : `<div class="empty">기준일에 보관 중인 물품이 없습니다.</div>`;
  }

  $("#nAdd").onclick = () => {
    const name = $("#nName").value.trim(), place = $("#nPlace").value.trim(), date = $("#nDate").value || state.asof, center = $("#nCenter").value;
    if (!name || !place) { $("#nMsg").textContent = "품명과 습득장소를 입력하세요."; return; }
    const item = { id: "NEW-" + Date.now().toString(36), date, name, qty: "1", place, center, desc: "색상, 특징, 내용물 등으로 확인 가능", note: "", transfer: null, status: "stored" };
    state.extra.push(item); store.set("extra", state.extra);
    const z = D.zoneOf(place), c = D.catOf(name);
    const d = toD(state.asof);
    $("#postOut").textContent =
`(${center} 안내센터) 습득물 공고
다음과 같은 습득물을 보관하고 있으니 물건을 분실하신 분은 연락 주시기 바랍니다.
${d.getFullYear()} 년 ${d.getMonth() + 1} 월 ${d.getDate()} 일 게시

| 접수일자 | 품 명 | 수 량 | 습득장소 | 형상·모양·색채·품질·특징 등 | 비 고 |
| ${date.replace(/-/g, "/ ")} | ${name} | 1 | ${place} | 색상, 특징, 내용물 등으로 확인 가능 | |

※${center} 습득물은 (${center}) ${center === "평화의 광장" ? "02-2180-3564~5" : "02-2180-3566"} 으로 문의 주시기 바랍니다.
※올팍 리턴에서 분실 신고 시 등록 즉시 알림을 받을 수 있습니다.

[자동 분류] 품목군: ${c.ko} · 권역: ${z.ko}`;
    // 대기 신고 자동 대조 → 알림
    let hit = 0;
    state.reports.forEach((r) => { const m = M.match(r, [item], { top: 1 }); if (m.length) { hit++; pushMsg(r.id, state.asof, `[올팍 리턴] 신고하신 물품과 비슷한 습득물이 방금 등록되었습니다: ${name} (${place}, ${center} 안내센터). 일치 점수 ${m[0].score}점. 앱에서 소유 확인을 진행해 주세요.`); } });
    $("#nMsg").textContent = `등록 완료 · 대기 신고 ${state.reports.length}건 대조 → 알림 ${hit}건 발송(모의)`;
    renderCenter();
  };

  /* ---------- 4. 분실 예보 ---------- */
  function renderPrevent() {
    mapSvg($("#heat"), { heat: true });
    const wd = ["월", "화", "수", "목", "금", "토", "일"], cnt = Array(7).fill(0);
    DATA.items.forEach((i) => cnt[(toD(i.date).getDay() + 6) % 7]++);
    const mx = Math.max(...cnt);
    $("#wdDist").innerHTML = wd.map((w, k) => `<div class="hbar" style="grid-template-columns:30px 1fr 40px"><span>${w}</span><span class="t"><i style="width:${(cnt[k] / mx) * 100}%;background:${k >= 5 || k === 0 ? "#d9822b" : "var(--brand)"}"></i></span><span>${cnt[k]}건</span></div>`).join("");
    if (!$("#eZone").options.length) $("#eZone").innerHTML = D.ZONES.map((z) => `<option value="${z.id}" ${z.id === "ARENA" ? "selected" : ""}>${esc(z.ko)}</option>`).join("");
  }
  $("#eGen").onclick = () => {
    const z = D.zoneById($("#eZone").value), name = $("#eName").value || "행사", end = $("#eEnd").value || "21:30";
    const [h, m] = end.split(":").map(Number), mm = (x) => { const v = ((h * 60 + m + x) % 1440 + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`; };
    const near = [z.id, ...(z.adj || [])];
    const local = DATA.items.filter((i) => near.includes(D.zoneOf(i.place).id));
    const cc = {}; local.forEach((i) => { const c = D.catOf(i.name).ko; cc[c] = (cc[c] || 0) + 1; });
    const top = Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const spots = [...new Set(local.map((i) => i.place).filter((p) => /화장실|주차장|벤치|계단|놀이터/.test(p)))].slice(0, 4);
    $("#eOut").innerHTML = `
      <div class="note"><b>위험 시간대</b> ${mm(-30)} ~ ${mm(60)} (종료 전 30분 ~ 종료 후 60분, 가설 1 — 시범 운영 데이터로 보정)<br>
      <b>집중 권역</b> ${esc(z.ko)} 및 인접 ${near.length - 1}개 권역 · 과거 습득 ${local.length}건<br>
      <b>주요 품목</b> ${top.map(([k, v]) => `${esc(k)} ${v}건`).join(", ") || "-"}<br>
      <b>순찰·안내 지점</b> ${spots.map(esc).join(", ") || "출구·화장실·주차장 동선"}</div>
      <h2 style="margin-top:14px">현장 방송 문안</h2>
      <div class="sms">[국문] ${esc(name)} 관람객 여러분, 퇴장 전 좌석 주변과 화장실에서 ${esc(top[0]?.[0] || "소지품")} 등 소지품을 한 번 더 확인해 주십시오. 분실 시 '올팍 리턴'에서 24시간 신고하시면 습득 즉시 알려드립니다.</div>
      <div class="sms">[English] Before leaving ${esc(name)}, please check your belongings around your seat and restrooms. If you lose something, report it 24/7 on OLPARK RETURN and we'll notify you as soon as it is found.</div>`;
  };

  /* ---------- 초기화 ---------- */
  $("#metaN").textContent = DATA.meta.n_items;
  $("#metaDate").textContent = fmt(DATA.meta.collected).replace(/\.$/, "");
  $("#asof").value = state.asof; $("#fDate").value = state.asof; $("#nDate").value = state.asof;
  $("#asof").onchange = (e) => { state.asof = e.target.value || state.asof; store.set("asof", state.asof); renderInbox(); if (!$("#tab-center").classList.contains("hidden")) renderCenter(); };
  $("#lang").value = state.lang;
  $("#lang").onchange = (e) => { state.lang = e.target.value; store.set("lang", state.lang); applyI18n(); };
  $("#nav").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) showTab(b.dataset.tab); };
  applyI18n();
  const h = location.hash.replace("#", ""); if (["report", "inbox", "center", "prevent"].includes(h)) showTab(h);
})();
