/* 올팍 리턴 매칭 엔진 (브라우저·Node 공용)
 * 점수 = 품목(최대 45) + 장소(최대 30) + 시점(최대 25) = 100
 * - 자동 확정 없음: 상위 후보 3건만 제시하고, 소유 확인 질문 통과 시 수령 안내
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./dict.js"));
  else root.OLPARK_MATCH = factory(root.OLPARK_DICT);
})(typeof self !== "undefined" ? self : this, function (DICT) {
  const DAY = 86400000;
  const toDate = (s) => new Date(s + "T00:00:00");

  function bigrams(s) {
    const t = DICT.squash(s), out = new Set();
    for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
    if (t.length === 1) out.add(t);
    return out;
  }
  function dice(a, b) {
    const A = bigrams(a), B = bigrams(b);
    if (!A.size || !B.size) return 0;
    let n = 0; A.forEach((x) => B.has(x) && n++);
    return (2 * n) / (A.size + B.size);
  }

  function scoreItem(report, item) {
    const reasons = [];
    // 1) 품목
    const ic = DICT.catOf(item.name);
    const rc = report.cat ? DICT.catById(report.cat) : DICT.catOf(report.text || "");
    let s1 = 0;
    if (rc && ic.id === rc.id) { s1 += 35; reasons.push({ k: "cat", pts: 35, ko: `같은 종류예요 (${ic.ko})`, en: `Same category (${ic.en})` }); }
    const sim = report.text ? dice(report.text, item.name) : 0;
    if (sim > 0) { const p = Math.round(sim * 10); s1 += p; if (p) reasons.push({ k: "name", pts: p, ko: `이름이 ${Math.round(sim * 100)}% 비슷해요`, en: `Name similarity ${Math.round(sim * 100)}%` }); }
    // 2) 장소
    const iz = DICT.zoneOf(item.place);
    let s2 = 0;
    if (!report.zone || report.zone === "UNKNOWN" || iz.id === "UNKNOWN") { s2 = 12; reasons.push({ k: "zone", pts: 12, ko: "장소를 몰라서 일부만 반영했어요", en: "Location unclear (partial)" }); }
    else if (iz.id === report.zone) { s2 = 30; reasons.push({ k: "zone", pts: 30, ko: `같은 곳에서 주웠어요 (${iz.ko})`, en: `Same zone (${iz.en})` }); }
    else if ((DICT.zoneById(report.zone).adj || []).includes(iz.id)) { s2 = 18; reasons.push({ k: "zone", pts: 18, ko: `바로 옆에서 주웠어요 (${iz.ko})`, en: `Adjacent zone (${iz.en})` }); }
    // 3) 시점: 습득 접수일 - 분실일
    let s3 = 0;
    if (report.lostDate) {
      const d = Math.round((toDate(item.date) - toDate(report.lostDate)) / DAY);
      if (d >= 0 && d <= 1) s3 = 25; else if (d <= 3 && d > 1) s3 = 18; else if (d <= 7 && d > 3) s3 = 10; else if (d === -1) s3 = 12;
      if (s3) reasons.push({ k: "time", pts: s3, ko: d === 0 ? "잃어버린 날 바로 접수됐어요" : d > 0 ? `잃어버리고 ${d}일 뒤 접수됐어요` : "잃어버리기 하루 전 접수됐어요", en: `Logged ${d >= 0 ? d + " day(s) after" : "1 day before"} loss` });
    }
    return { item, score: s1 + s2 + s3, catMatch: !!(rc && ic.id === rc.id), sim, reasons, zone: iz, cat: ic };
  }

  /** report: {cat, text, zone, lostDate}, items: 습득물 배열 → 상위 후보 */
  function match(report, items, opts = {}) {
    const top = opts.top || 3, min = opts.min ?? 50;
    return items
      .map((it) => scoreItem(report, it))
      .filter((r) => (r.catMatch || r.sim >= 0.5) && r.score >= min)
      .sort((a, b) => b.score - a.score || (a.item.date < b.item.date ? 1 : -1))
      .slice(0, top);
  }

  /** 보관 기한: 안내 기준(습득일+1개월)과 관측 기준(일괄 이관 주기) 병기 */
  function deadline(item, transfers) {
    const d = toDate(item.date);
    const policy = new Date(d); policy.setMonth(policy.getMonth() + 1);
    const known = item.transfer ? toDate(item.transfer) : null;
    return { policy, known };
  }

  return { match, scoreItem, dice, deadline };
});
