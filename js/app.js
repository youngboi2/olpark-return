/* 올팍 리턴 프로토타입 앱 (정적 웹, 서버 없음)
 * - 데이터: data/items.js (게시판 실데이터 스냅샷)
 * - 상태: localStorage (신고·알림·안내센터 신규 등록분), 시연용
 */
(() => {
  const DATA = window.OLPARK_DATA, D = window.OLPARK_DICT, M = window.OLPARK_MATCH, I18N = window.OLPARK_I18N;
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const main = $("#main");

  // 오류 상태: 데이터·스크립트 파일이 빠진 채로 열렸을 때
  if (!DATA || !D || !M || !I18N) {
    $("#loading").remove(); main.removeAttribute("aria-busy");
    main.insertAdjacentHTML("afterbegin", `<div class="state-error" role="alert"><strong>보관함 정보를 불러오지 못했어요.</strong><br>
      <code>data/items.js</code>나 <code>js/</code> 폴더 파일이 빠져 있어요. 폴더째 내려받아 <code>index.html</code>을 다시 열거나 시연 주소에서 열어 주세요.</div>`);
    return;
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DAY = 86400000;
  const toD = (s) => new Date(s + "T00:00:00");
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const fmt = (s) => { const d = toD(s); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; };
  const fmtS = (s) => s.slice(2).replace(/-/g, ".");
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const TEL = (c) => (c === "평화의 광장" ? "02-2180-3564~5" : "02-2180-3566");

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
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));
  // 토스트: 결과를 짧게 알려주고 3초 뒤 사라짐
  function toast(msg) {
    const host = $("#toastHost"); host.innerHTML = "";
    const el = document.createElement("div"); el.className = "toast";
    el.innerHTML = `<span>${esc(msg)}</span><button type="button">${t("close")}</button>`;
    const bye = () => { el.classList.add("out"); setTimeout(() => el.remove(), calm() ? 0 : 200); };
    el.querySelector("button").onclick = bye; host.appendChild(el); setTimeout(bye, 3200);
  }
  // 점수가 0부터 올라감: 대조가 실제로 일어났다는 신호
  function countUp(root) {
    root.querySelectorAll("[data-to]").forEach((el) => {
      const to = +el.dataset.to; if (calm()) { el.textContent = to; return; }
      const t0 = performance.now(), dur = 650;
      const step = (now) => { const k = Math.min(1, (now - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function applyTheme(v) {
    document.documentElement.dataset.theme = v;
    const b = $("#themeBtn"); b.setAttribute("aria-pressed", String(v === "dark"));
    b.textContent = v === "dark" ? t("themeLight") : t("themeDark");
  }
  $("#themeBtn").onclick = () => { const v = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; store.set("theme", v); applyTheme(v); };

  function applyI18n() {
    document.documentElement.lang = state.lang;
    $$("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    $$("[data-i18n-ph]").forEach((el) => (el.placeholder = t(el.dataset.i18nPh)));
    applyTheme(document.documentElement.dataset.theme);
    renderCats(); renderMap(); renderZoneSel(); renderInbox();
    if (state.last) renderResults(state.last.rep, state.last.res);
  }
  function showTab(id, focus) {
    $$("#nav button").forEach((b) => (b.dataset.tab === id ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    $$("main > section").forEach((s) => s.classList.toggle("hidden", s.id !== "tab-" + id));
    if (id === "center") renderCenter();
    if (id === "prevent") renderPrevent();
    if (id === "inbox") renderInbox();
    window.scrollTo(0, 0);
    if (focus) { const h = $(`#tab-${id} .title`); h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }

  // 모달: Esc로 닫기, Tab 순환, 닫으면 연 버튼으로 포커스 복귀
  let opener = null;
  function modal(html) {
    if (!$("#modal").classList.contains("on")) opener = document.activeElement;
    $("#modalBody").innerHTML = html; $("#modal").classList.add("on");
    ($("#modalBody").querySelector("input, textarea, button") || $("#modalBody")).focus();
  }
  function closeModal() { $("#modal").classList.remove("on"); if (opener && document.contains(opener)) opener.focus(); opener = null; }
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" || e.target.closest("[data-close]")) closeModal(); });
  document.addEventListener("keydown", (e) => {
    if (!$("#modal").classList.contains("on")) return;
    if (e.key === "Escape") { e.preventDefault(); closeModal(); return; }
    if (e.key === "Tab") {
      const f = $$("#modalBody input, #modalBody textarea, #modalBody button, #modalBody a[href]");
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- 1. 분실 신고 ---------- */
  function renderCats() {
    $("#catChips").innerHTML = D.CATS.map((c) => `<button type="button" class="opt" aria-pressed="${state.cat === c.id}" data-cat="${c.id}">${esc(cName(c))}</button>`).join("");
  }
  $("#catChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]"); if (!b) return;
    state.cat = b.dataset.cat; renderCats(); $("#catErr").textContent = "";
    $(`[data-cat="${state.cat}"]`).focus();
  });

  const PARK = `<path class="land" d="M6 30 C 8 8, 40 2, 62 6 C 86 9, 98 26, 96 44 C 94 58, 70 60, 48 58 C 24 57, 4 52, 6 30 Z"/>
      <path class="water" d="M30 44 C 40 36, 52 30, 66 34" stroke-width="2.2"/>
      <ellipse class="lake" cx="52" cy="17" rx="6" ry="3"/>`;
  function mapSvg(el, { onPick, heat } = {}) {
    const counts = {};
    if (heat) DATA.items.forEach((i) => { const z = D.zoneOf(i.place).id; counts[z] = (counts[z] || 0) + 1; });
    const max = Math.max(1, ...Object.values(counts));
    const zones = D.ZONES.map((z) => {
      const y = z.y * 0.62;
      if (heat) {
        const n = counts[z.id] || 0, r = 2 + 7 * Math.sqrt(n / max);
        return `<g class="heat"><circle cx="${z.x}" cy="${y}" r="${r}" opacity="${0.12 + 0.28 * (n / max)}"/>
          <text class="n" x="${z.x}" y="${y + 0.9}" text-anchor="middle">${n}</text>
          <text class="lb" x="${Math.min(Math.max(z.x, 8), 92)}" y="${y + r + 2.6}" text-anchor="middle">${esc(z.ko.split("·")[0].split("(")[0])}</text></g>`;
      }
      const label = zName(z).split(/[·・(/]/)[0].trim();
      return `<g class="zone ${state.zone === z.id ? "on" : ""}" data-zone="${z.id}" tabindex="0" role="button" aria-pressed="${state.zone === z.id}" aria-label="${esc(zName(z))}">
        <circle class="hit" cx="${z.x}" cy="${y}" r="6.5"/><circle class="pin" cx="${z.x}" cy="${y}" r="3.6"/>
        <text x="${Math.min(Math.max(z.x, 9), 91)}" y="${y + 6.6}" text-anchor="middle">${esc(label)}</text></g>`;
    }).join("");
    el.innerHTML = PARK + zones;
    if (onPick) {
      el.onclick = (e) => { const g = e.target.closest("[data-zone]"); if (g) onPick(g.dataset.zone); };
      el.onkeydown = (e) => { const g = e.target.closest("[data-zone]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onPick(g.dataset.zone); el.querySelector(`[data-zone="${g.dataset.zone}"]`)?.focus(); } };
    }
  }
  const pickZone = (z) => { state.zone = z; renderMap(); $("#zoneSel").value = z; };
  function renderMap() { mapSvg($("#map"), { onPick: pickZone }); }
  // 지도가 작은 휴대폰·키보드 사용자를 위한 같은 선택지의 목록
  function renderZoneSel() {
    $("#zoneSel").innerHTML = `<option value="UNKNOWN">${esc(t("zoneNone"))}</option>` + D.ZONES.map((z) => `<option value="${z.id}">${esc(zName(z))}</option>`).join("");
    $("#zoneSel").value = state.zone;
  }
  $("#zoneSel").onchange = (e) => pickZone(e.target.value);
  $("#zoneClear").onclick = () => pickZone("UNKNOWN");

  // 보관 꼬리표: 꼬리에 실제 게시판 글번호와 접수일
  const stub = (i) => `<div class="stub">${i.post ? `${t("postNo")}<b>${i.post}</b>` : `<b>${t("newItem")}</b>`}${t("found_on")}<br>${fmtS(i.date)}</div>`;

  function candCard(r, rid, k = 0) {
    const i = r.item, st = statusAt(i);
    return `<article class="tagcard enter" style="animation-delay:${k * 90}ms">${stub(i)}
      <div class="tagbody">
        <div class="tagtop"><div><span class="tagname">${esc(i.name)}</span> <span class="st ${st}">${t(st)}</span></div>
          <div class="score"><b data-to="${r.score}">${r.score}</b><small>${t("of100")}</small></div></div>
        <p class="meta">${t("place")} ${esc(i.place)} · ${t("center")} ${esc(i.center)}</p>
        <dl class="why">${r.reasons.map((x) => `<dt>${esc(rText(x))}</dt><dd>+${x.pts}</dd>`).join("")}</dl>
        <button type="button" class="btn small" data-claim="${esc(i.id)}" data-rid="${rid}">${t("mine")}</button>
      </div></article>`;
  }

  function runMatch(rep) { return M.match(rep, inStorage()); }

  $("#reportForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.cat) { $("#catErr").textContent = ""; requestAnimationFrame(() => ($("#catErr").textContent = t("needCat"))); $("#catChips .opt").focus(); return; }
    const btn = $("#submit"); if (btn.getAttribute("aria-busy") === "true") return;
    const rep = { id: "R" + Date.now().toString(36), cat: state.cat, text: $("#fText").value.trim(), zone: state.zone, lostDate: $("#fDate").value || state.asof, created: state.asof, lang: state.lang };
    const res = runMatch(rep);
    state.reports.unshift(rep); store.set("reports", state.reports);
    pushMsg(rep.id, state.asof, res.length
      ? `[올팍 리턴] 신고를 접수했어요. 지금 보관 중인 물건 중에 비슷한 게 ${res.length}개 있어요. 앱에서 본인 물건인지 확인해 보세요.`
      : `[올팍 리턴] 신고를 접수했어요. 아직 비슷한 물건은 없어요. 들어오면 바로 알려드릴게요.`);
    // 로딩 상태: 버튼 문구가 바뀌고 꼬리표 자리가 잠깐 보임
    btn.setAttribute("aria-busy", "true"); btn.innerHTML = `<span class="spin" aria-hidden="true"></span>${t("searching")}`;
    $("#results").setAttribute("aria-busy", "true");
    $("#results").innerHTML = `<h3>${t("resTitle")}</h3><p class="hint">${t("searching")}</p><div class="ghostcard"></div><div class="ghostcard"></div>`;
    await wait(520);
    btn.removeAttribute("aria-busy"); btn.textContent = t("submit");
    renderResults(rep, res, true);
    $("#results").removeAttribute("aria-busy");
    toast(res.length ? t("toastFound", res.length) : t("toastNone"));
    if (window.innerWidth < 860) $("#results").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });

  function renderResults(rep, res, fresh) {
    state.last = { rep, res };
    const c = D.catById(rep.cat);
    $("#results").innerHTML = `<h3>${t("resTitle")}</h3>
      <p class="hint">${t("yourReport")}: ${esc(cName(c))}${rep.text ? " · " + esc(rep.text) : ""} · ${fmt(rep.lostDate)} · ${esc(rep.zone === "UNKNOWN" ? t("zoneNone") : zName(D.zoneById(rep.zone)))}</p>
      ${res.length ? `<p><strong>${t("found", res.length)}</strong></p>` + res.map((r, k) => candCard(r, rep.id, k)).join("")
        : `<div class="empty"><strong>${t("noneH")}</strong>${t("none")}</div>`}`;
    if (fresh) countUp($("#results")); else $$("#results .enter").forEach((el) => el.classList.remove("enter"));
  }
  $("#results").addEventListener("click", (e) => { const b = e.target.closest("[data-claim]"); if (b) openClaim(b.dataset.claim, b.dataset.rid); });

  function openClaim(itemId, rid) {
    const i = allItems().find((x) => x.id === itemId);
    modal(`<h3 id="dlgTitle">${t("verifyH")}</h3><p class="hint">${t("verifyLead")}</p>
      <div class="field"><label for="q1">${t("verifyQ1")}</label><input id="q1" autocomplete="off"></div>
      <div class="field"><label for="q2">${t("verifyQ2")}</label><textarea id="q2" rows="2"></textarea></div>
      <p class="err" id="qErr" role="alert"></p>
      <div class="row"><button type="button" class="btn" id="qSend">${t("verifyBtn")}</button><button type="button" class="btn ghost" data-close>${t("cancel")}</button></div>`);
    $("#qSend").onclick = () => {
      if (!$("#q1").value.trim() || !$("#q2").value.trim()) { $("#qErr").textContent = t("verifyNeed"); ($("#q1").value.trim() ? $("#q2") : $("#q1")).focus(); return; }
      pushMsg(rid, state.asof, `[올팍 리턴] '${i.name}' 확인 요청을 ${i.center} 안내센터에 보냈어요. 실물과 맞춰보고 찾으러 오셔도 되는지 알려드릴게요.`);
      modal(pickupHtml(i));
    };
  }
  function pickupHtml(i) {
    const pd = toD(i.date); pd.setMonth(pd.getMonth() + 1);
    const known = i.transfer;
    const items = [
      { d: i.date, l: t("tlFound"), cls: "past" },
      known ? { d: known, l: t("tlKnown"), cls: known <= state.asof ? "past warn" : "warn" } : null,
      { d: iso(pd), l: t("tlPolicy"), cls: iso(pd) <= state.asof ? "past" : "" },
    ].filter(Boolean).sort((a, b) => (a.d < b.d ? -1 : 1));
    return `<h3 id="dlgTitle">${t("pickupH")}</h3><p class="hint">${t("pickupLead")}</p>
      <article class="tagcard">${stub(i)}<div class="tagbody"><div class="tagname">${esc(i.name)}</div>
        <p class="meta" style="margin-bottom:0">${esc(i.center)} ${t("centerSuffix")} · ${t("tel")} <a href="tel:${TEL(i.center).split("~")[0]}">${TEL(i.center)}</a><br>${t("hours")}</p></div></article>
      <h4>${t("timeline")}</h4>
      <ul class="timeline">${items.map((x) => `<li class="${x.cls}"><div class="d">${fmt(x.d)}</div>${esc(x.l)}</li>`).join("")}</ul>
      <p class="hint">${t("tlAfter")}</p><button type="button" class="btn" data-close>${t("cancel")}</button>`;
  }

  /* ---------- 2. 알림함 ---------- */
  function pushMsg(rid, date, text) { state.inbox.unshift({ rid, date, text }); store.set("inbox", state.inbox); }
  function renderInbox() {
    const box = $("#myReports"); if (!box) return;
    box.innerHTML = `<h3>${t("myReports")}</h3>` + (state.reports.length
      ? `<ul class="replist">${state.reports.map((r) => {
          const n = runMatch(r).length; const c = D.catById(r.cat);
          return `<li><div><strong>${esc(cName(c))}</strong>${r.text ? " · " + esc(r.text) : ""}<div class="hint">${fmt(r.lostDate)} · ${esc(r.zone === "UNKNOWN" ? t("zoneNone") : zName(D.zoneById(r.zone)))}</div></div>
            <div><span class="st ${n ? "stored" : ""}">${n ? t("matched") + " " + n : t("waiting")}</span></div></li>`;
        }).join("")}</ul><div class="row" style="margin-top:16px"><button type="button" class="btn small ghost" id="resetDemo">${t("resetDemo")}</button></div>`
      : `<div class="empty"><strong>${t("noReports")}</strong>${t("noReportsNext")}</div>`);
    $("#smsBox").innerHTML = `<h3>${t("msgsH")}</h3>` + (state.inbox.length
      ? state.inbox.map((m) => `<div class="msgdate">${fmt(m.date)}</div><div class="sms">${esc(m.text)}</div>`).join("")
      : `<div class="empty"><strong>${t("noMsgs")}</strong>${t("noMsgsNext")}</div>`);
    const r = $("#resetDemo"); if (r) r.onclick = () => { ["reports", "inbox", "extra"].forEach((k) => localStorage.removeItem("olpark:" + k)); location.reload(); };
  }

  /* ---------- 3. 안내센터 ---------- */
  const hbars = (rows, el, unit = "건") => {
    const mx = Math.max(...rows.map((r) => r[1]), 1);
    $(el).innerHTML = rows.map(([k, v, mute]) => `<div class="hbar${mute === true ? " mute" : mute === false ? " hi" : ""}"><span>${esc(k)}</span><span class="t"><i style="width:${(v / mx) * 100}%"></i></span><span>${v}${unit}</span></div>`).join("");
  };
  function renderCenter() {
    const it = DATA.items, n = it.length;
    const ret = it.filter((i) => i.status === "returned").length, con = it.filter((i) => i.status === "contacted").length;
    const dw = it.filter((i) => i.transfer).map((i) => (toD(i.transfer) - toD(i.date)) / DAY).sort((a, b) => a - b);
    const med = dw.length ? dw[Math.floor(dw.length / 2)] : 0;
    const within14 = pct(dw.filter((v) => v <= 14).length, dw.length);
    const risk = it.filter((i) => D.catOf(i.name).risk).length;
    const now = inStorage();
    $("#kpis").innerHTML = [
      [`${now.length}건`, "지금 보관 중", `두 안내센터 합산 · ${fmt(state.asof)} 기준`],
      [`${pct(ret, n)}%`, "주인에게 돌려준 비율", `${n}건 중 ${ret}건 (연락 닿은 것까지 ${pct(ret + con, n)}%)`],
      [`${med}일`, "실제로 보관한 기간(중앙값)", `안내는 1개월 · 14일 안에 넘긴 게 ${within14}%`],
      [`${pct(risk, n)}%`, "지갑·휴대폰·신분증·키", "잃어버리면 명의도용 같은 2차 피해가 걱정되는 물건"],
    ].map(([v, l, s]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join("");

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
      const dday = (v) => `<b class="dday${v <= 7 ? " urgent" : ""}">D-${Math.max(v, 0)}</b>`;
      return `<li class="${i.id === state.freshId ? "fresh" : ""}"><div class="stub"><b>${i.post || "신규"}</b>${fmtS(i.date)}</div><div class="what"><strong>${esc(i.name)}</strong>${waiting ? ` <span class="st stored">찾는 사람 ${waiting}명</span>` : ""}
          <div class="hint">${esc(i.place)} · ${esc(i.center)}</div></div>
        <div class="when"><span>경찰 이관 ${real == null ? "<b>미정</b>" : dday(real)}</span><span class="hint">안내 기한 ${dday(left)}</span></div></li>`;
    });
    $("#storeList").innerHTML = rows.length
      ? `<p class="hint" style="margin-top:-6px">꼬리표 번호는 게시판 글번호, 아래 날짜는 접수일이에요</p><ul class="shelf">${rows.join("")}</ul><p class="hint">안내 기한은 주운 날부터 1개월, 경찰 이관은 게시판 이관 공지일(한꺼번에 넘김)이에요. 두 날짜가 꽤 달라서, 실제 서비스는 이관일 기준으로 D-7·D-3·D-1에 미리 알려드려요. 7일 안으로 남으면 빨간색으로 보여요.</p>`
      : `<div class="empty"><strong>이 날짜에 보관 중인 물건이 없어요</strong>위에서 시연 기준일을 바꾸거나, 주운 물건을 등록하면 여기에 보여요.</div>`;
  }

  $("#newForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("#nName").value.trim(), place = $("#nPlace").value.trim(), date = $("#nDate").value || state.asof, center = $("#nCenter").value;
    if (!name || !place) { $("#nMsg").textContent = "물건 이름과 주운 곳을 적어주세요."; (name ? $("#nPlace") : $("#nName")).focus(); return; }
    const item = { id: "NEW-" + Date.now().toString(36), date, name, qty: "1", place, center, desc: "색상, 특징, 내용물 등으로 확인 가능", note: "", transfer: null, status: "stored" };
    state.extra.push(item); store.set("extra", state.extra); state.freshId = item.id;
    const z = D.zoneOf(place), c = D.catOf(name);
    const d = toD(state.asof);
    $("#postOut").textContent =
`(${center} 안내센터) 습득물 공고
다음과 같은 습득물을 보관하고 있으니 물건을 분실하신 분은 연락 주시기 바랍니다.
${d.getFullYear()} 년 ${d.getMonth() + 1} 월 ${d.getDate()} 일 게시

| 접수일자 | 품 명 | 수 량 | 습득장소 | 형상·모양·색채·품질·특징 등 | 비 고 |
| ${date.replace(/-/g, "/ ")} | ${name} | 1 | ${place} | 색상, 특징, 내용물 등으로 확인 가능 | |

※${center} 습득물은 (${center}) ${TEL(center)} 으로 문의 주시기 바랍니다.
※올팍 리턴에서 분실 신고 시 등록 즉시 알림을 받을 수 있습니다.

[자동 분류] 품목군: ${c.ko} · 권역: ${z.ko}`;
    // 대기 신고 자동 대조 → 알림
    let hit = 0;
    state.reports.forEach((r) => { const m = M.match(r, [item], { top: 1 }); if (m.length) { hit++; pushMsg(r.id, state.asof, `[올팍 리턴] 찾던 물건과 비슷한 게 방금 들어왔어요. ${name} (${place}, ${center} 안내센터 보관), 일치 점수 ${m[0].score}점이에요. 앱에서 본인 물건인지 확인해 보세요.`); } });
    $("#nMsg").textContent = `등록했어요. 기다리던 신고 ${state.reports.length}건과 맞춰보고 알림 ${hit}건을 보냈어요 (시연).`;
    renderCenter();
    toast(hit ? `비슷한 물건을 찾던 ${hit}명에게 알림을 보냈어요` : "등록했어요. 공고문도 만들었어요");
  });

  /* ---------- 4. 분실 예보 ---------- */
  function renderPrevent() {
    mapSvg($("#heat"), { heat: true });
    const wd = ["월", "화", "수", "목", "금", "토", "일"], cnt = Array(7).fill(0);
    DATA.items.forEach((i) => cnt[(toD(i.date).getDay() + 6) % 7]++);
    hbars(wd.map((w, k) => [w, cnt[k], !(k >= 5 || k === 0)]), "#wdDist");
    $$("#wdDist .hbar").forEach((r) => (r.style.gridTemplateColumns = "30px 1fr 48px"));
    if (!$("#eZone").options.length) $("#eZone").innerHTML = D.ZONES.map((z) => `<option value="${z.id}" ${z.id === "ARENA" ? "selected" : ""}>${esc(z.ko)}</option>`).join("");
  }
  $("#eForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#eGen"); if (btn.getAttribute("aria-busy") === "true") return;
    btn.setAttribute("aria-busy", "true"); btn.innerHTML = `<span class="spin" aria-hidden="true"></span>예보 만드는 중이에요`;
    await wait(420);
    btn.removeAttribute("aria-busy"); btn.textContent = "예보 만들기";
    const z = D.zoneById($("#eZone").value), name = $("#eName").value.trim() || "행사", end = $("#eEnd").value || "21:30";
    const [h, m] = end.split(":").map(Number), mm = (x) => { const v = ((h * 60 + m + x) % 1440 + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`; };
    const near = [z.id, ...(z.adj || [])];
    const local = DATA.items.filter((i) => near.includes(D.zoneOf(i.place).id));
    const cc = {}; local.forEach((i) => { const c = D.catOf(i.name).ko; cc[c] = (cc[c] || 0) + 1; });
    const top = Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const spots = [...new Set(local.map((i) => i.place).filter((p) => /화장실|주차장|벤치|계단|놀이터/.test(p)))].slice(0, 4);
    $("#eOut").innerHTML = `
      <div class="note"><b>조심할 시간</b> <span class="num">${mm(-30)} ~ ${mm(60)}</span> (끝나기 30분 전부터 끝난 뒤 60분까지. 가설이라 시범 운영 데이터로 맞춰갈 거예요)<br>
      <b>살펴볼 곳</b> ${esc(z.ko)}과 바로 옆 ${near.length - 1}개 권역 · 지난 기록 ${local.length}건<br>
      <b>많이 잃어버린 물건</b> ${top.map(([k, v]) => `${esc(k)} ${v}건`).join(", ") || "기록 없음"}<br>
      <b>둘러볼 지점</b> ${spots.map(esc).join(", ") || "출구·화장실·주차장 가는 길"}</div>
      <h4>현장 방송 문안</h4>
      <div class="sms">[국문] ${esc(name)} 관람객 여러분, 나가시기 전에 좌석 주변과 화장실에 ${esc(top[0]?.[0] || "소지품")} 같은 물건을 두고 가지 않았는지 한 번만 더 확인해 주세요. 혹시 잃어버리셨다면 '올팍 리턴'에서 언제든 신고해 주세요. 찾는 대로 바로 알려드릴게요.</div>
      <div class="sms">[English] Before leaving ${esc(name)}, please check your belongings around your seat and restrooms. If you lose something, report it 24/7 on OLPARK RETURN and we'll notify you as soon as it is found.</div>`;
    $("#eOut").querySelectorAll(".note, h4, .sms").forEach((el, k) => { el.classList.add("pop-in"); el.style.animationDelay = `${k * 70}ms`; });
  });

  /* ---------- 초기화 ---------- */
  $("#metaN").textContent = DATA.meta.n_items;
  $("#metaDate").textContent = fmt(DATA.meta.collected).replace(/\.$/, "");
  $("#asof").value = state.asof; $("#fDate").value = state.asof; $("#nDate").value = state.asof;
  $("#asof").onchange = (e) => { state.asof = e.target.value || state.asof; store.set("asof", state.asof); renderInbox(); if (!$("#tab-center").classList.contains("hidden")) renderCenter(); };
  $("#lang").value = state.lang;
  $("#lang").onchange = (e) => { state.lang = e.target.value; store.set("lang", state.lang); applyI18n(); };
  $("#nav").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) showTab(b.dataset.tab, e.detail === 0); };
  applyI18n();
  $("#loading").remove(); main.removeAttribute("aria-busy");
  const h = location.hash.replace("#", "");
  showTab(["report", "inbox", "center", "prevent"].includes(h) ? h : "report");
})();
