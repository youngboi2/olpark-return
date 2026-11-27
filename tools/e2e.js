/* 시연 시나리오 E2E 드라이런 + 기획서용 스크린샷
 * 실행: NODE_PATH=<playwright 설치 경로>/node_modules node tools/e2e.js
 */
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), { pathToFileURL } = require("url");
const root = path.join(__dirname, "..");
const out = path.join(root, "analysis", "screens");
fs.mkdirSync(out, { recursive: true });
const url = process.env.E2E_URL || pathToFileURL(path.join(root, "index.html")).href; // 배포본 점검: E2E_URL=https://...
const checks = [];
const settle = async (pg) => { await pg.waitForTimeout(450); await pg.evaluate(() => document.querySelectorAll(".toast").forEach((e) => e.remove())); };
const ok = (name, cond, detail = "") => { checks.push({ name, pass: !!cond, detail }); console.log(cond ? "PASS" : "FAIL", name, detail); };

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  // 시나리오 1: 11/15 야생화 단지 근처에서 지갑 분실 → 신고
  await page.fill("#asof", "2026-11-17"); await page.dispatchEvent("#asof", "change");
  await page.click("#submit"); await page.waitForSelector("#results:not([aria-busy])"); await page.waitForTimeout(700);
  ok("품목 미선택 시 화면 안 오류 안내(alert 아님)", (await page.textContent("#catErr")).length > 0);
  await page.click('[data-cat="WALLET"]');
  await page.fill("#fText", "검정 반지갑");
  await page.fill("#fDate", "2026-11-15");
  await page.click('[data-zone="WILD"]');
  await page.click("#submit"); await page.waitForSelector("#results:not([aria-busy])"); await page.waitForTimeout(700);
  const first = await page.textContent("#results .tagcard .tagname").catch(() => null);
  ok("신고 즉시 후보 제시", first, `1순위=${first}`);
  ok("점수 카운트업 후 최종값 표시", (await page.textContent("#results .score b")) === "94");
  ok("결과 토스트 표시", await page.isVisible(".toast"));
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page); await page.screenshot({ path: path.join(out, "01_report_match.png"), fullPage: false });

  // 소유 확인 → 수령 안내
  await page.click("#results [data-claim]");
  await page.fill("#q1", "검정 가죽"); await page.fill("#q2", "신한카드 1장, 모서리 까짐");
  await page.click("#qSend");
  ok("소유 확인 후 수령 안내·타임라인", await page.isVisible("#modal .timeline"));
  await settle(page); await page.screenshot({ path: path.join(out, "02_claim_pickup.png") });
  await page.keyboard.press("Escape");
  ok("Esc로 모달 닫힘", !(await page.isVisible("#modal")));
  ok("모달 닫으면 연 버튼으로 포커스 복귀", await page.evaluate(() => document.activeElement?.dataset?.claim != null));

  // 시나리오 2: 후보 없는 신고(대기) → 안내센터가 새 습득물 등록 → 자동 알림
  await page.click('[data-cat="AUDIO"]');
  await page.fill("#fText", "에어팟 프로");
  await page.fill("#fDate", "2026-11-17");
  await page.click('[data-zone="ARENA"]');
  await page.click("#submit"); await page.waitForSelector("#results:not([aria-busy])"); await page.waitForTimeout(700);
  const none = await page.isVisible("#results .empty");
  ok("후보 없을 때 대기 신고 등록", none);
  await page.click('[data-tab="center"]');
  const kpi0 = await page.textContent("#kpis .kpi .v");
  ok("대시보드 기준일 보관 중 = 실데이터 16건", kpi0 === "16건", kpi0);
  ok("보관 목록 16개 꼬리표", (await page.$$eval("#storeList .shelf li", (e) => e.length)) === 16);
  await settle(page); await page.screenshot({ path: path.join(out, "03a_center_before.png") });
  await settle(page); await (await page.$("#kpis")).screenshot({ path: path.join(out, "fig_kpi.png") });
  await page.fill("#nName", "무선 이어폰");
  await page.fill("#nPlace", "핸드볼 경기장 부근");
  await page.click("#nAdd");
  const msg = await page.textContent("#nMsg");
  ok("신규 습득물 등록 → 대기 신고 자동 대조·알림", /알림 [1-9]/.test(msg), msg);
  ok("게시글 자동 생성", (await page.textContent("#postOut")).includes("습득물 공고"));
  await settle(page); await page.screenshot({ path: path.join(out, "03_center_dashboard.png"), fullPage: true });

  await page.click('[data-tab="inbox"]');
  const sms = await page.$$eval("#smsBox .sms", (e) => e.length);
  ok("알림함 메시지 누적", sms >= 3, `${sms}건`);
  await settle(page); await page.screenshot({ path: path.join(out, "04_inbox.png") });

  await page.click('[data-tab="prevent"]');
  await page.click("#eGen"); await page.waitForSelector("#eGen:not([aria-busy])"); await page.waitForTimeout(500);
  ok("행사 연동 예보 문안 생성", (await page.textContent("#eOut")).includes("방송 문안"));
  await settle(page); await page.screenshot({ path: path.join(out, "05_prevent.png"), fullPage: true });

  // 다국어
  await page.click('[data-tab="report"]');
  for (const [lang, word] of [["en", "Lost something"], ["ja", "なくした"], ["zh", "遗失"]]) {
    await page.selectOption("#lang", lang);
    ok(`다국어 ${lang}`, (await page.textContent("#t-report")).includes(word));
  }
  await page.selectOption("#lang", "ja");
  ok("일본어 품목명 표시", (await page.textContent("#catChips")).includes("財布"));
  ok("언어 전환 시 결과 패널도 전환", !(await page.textContent("#results")).includes("찾은 물건"));
  await settle(page); await page.screenshot({ path: path.join(out, "06b_japanese.png") });
  // 키보드만으로 권역 선택
  await page.focus('[data-zone="LAKE"]'); await page.keyboard.press("Enter");
  ok("키보드로 지도 권역 선택", await page.$eval('[data-zone="LAKE"]', (e) => e.classList.contains("on")));
  await page.selectOption("#zoneSel", "PEACE");
  ok("목록으로 권역 선택 시 지도도 동기화", await page.$eval('[data-zone="PEACE"]', (e) => e.classList.contains("on")));
  await page.selectOption("#lang", "en");
  await settle(page); await page.screenshot({ path: path.join(out, "06_english.png") });
  await page.selectOption("#lang", "ko");

  // 기획서 그림 1: 신고 화면 (한국어, 지갑 시나리오 결과)
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.click('[data-cat="WALLET"]'); await page.fill("#fText", "검정 반지갑"); await page.fill("#fDate", "2026-11-15");
  await page.click('[data-zone="WILD"]'); await page.click("#submit"); await page.waitForSelector("#results:not([aria-busy])"); await page.waitForTimeout(700);
  await page.$eval(".top", (e) => (e.style.position = "static")); await page.evaluate(() => window.scrollTo(0, 0));
  await page.$eval("#tab-report .split", (e) => { e.style.maxHeight = "760px"; e.style.overflow = "hidden"; });
  await settle(page); await (await page.$("#tab-report .split")).screenshot({ path: path.join(out, "fig_report.png") });
  await page.$eval("#tab-report .split", (e) => { e.style.maxHeight = ""; e.style.overflow = ""; });

  // 어두운 화면 토글
  await page.click("#themeBtn");
  ok("어두운 화면 전환", (await page.getAttribute("html", "data-theme")) === "dark");
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok("어두운 화면 배경 적용", darkBg !== "rgb(244, 241, 232)", darkBg);
  await settle(page); await page.screenshot({ path: path.join(out, "08_dark.png") });
  await page.click('[data-tab="center"]');
  await settle(page); await page.screenshot({ path: path.join(out, "08b_dark_center.png") });
  await page.click("#themeBtn");
  await page.click('[data-tab="report"]');

  // 모바일 뷰
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await m.goto(url);
  await settle(m); await m.screenshot({ path: path.join(out, "07_mobile.png") });
  for (const tab of ["report", "inbox", "center", "prevent"]) {
    await m.click(`[data-tab="${tab}"]`);
    const ov = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(`모바일 가로 넘침 없음 (${tab})`, !ov);
    if (tab === "center") await settle(m); await m.screenshot({ path: path.join(out, "07b_mobile_center.png"), fullPage: true });
  }
  await m.click('[data-tab="report"]');
  const small = await m.evaluate(() => [...document.querySelectorAll("button, select, input, [role=button]")]
    .filter((e) => e.offsetParent && !e.closest(".map")).map((e) => [e.id || e.dataset.tab || e.dataset.cat || e.tagName, Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 44));
  ok("모바일 터치 영역 높이 44px 이상", small.length === 0, JSON.stringify(small));
  const navBox = await m.$eval("#nav", (e) => { const r = e.getBoundingClientRect(); return { bottom: Math.round(r.bottom), vh: innerHeight }; });
  ok("하단 탭 막대가 화면 맨 아래에 붙어 있음", Math.abs(navBox.bottom - navBox.vh) <= 1, JSON.stringify(navBox));

  ok("콘솔 오류 없음", errors.length === 0, errors.join(" | "));
  fs.writeFileSync(path.join(root, "analysis", "e2e_result.json"), JSON.stringify({ when: new Date().toISOString(), checks }, null, 1));
  await browser.close();
  process.exit(checks.every((c) => c.pass) ? 0 : 1);
})();
