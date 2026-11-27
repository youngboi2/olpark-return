/* 매칭 엔진 드라이런 시뮬레이션
 * 실제 습득물 전체(158건) 각각에 대해 '분실자가 썼을 법한' 신고를 가상 생성하고,
 * 신고 시점에 함께 보관 중이던 실제 습득물(±30일) 사이에서 원래 물건을 찾아내는지 측정.
 * 실행: node tools/simulate.js [반복수=20]
 */
const fs = require("fs"), path = require("path");
const DICT = require("../js/dict.js"), M = require("../js/matcher.js");
const data = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/items.json"), "utf8"));
const items = data.items;

// 재현 가능한 난수
let seed = 20261127;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const DAY = 86400000, addDays = (s, n) => new Date(new Date(s + "T00:00:00").getTime() + n * DAY).toISOString().slice(0, 10);

// 분실자 표현: 같은 품목군 안의 다른 표현(구어·브랜드)으로 바꿔 씀
const SPOKEN = {
  WALLET: ["지갑", "카드지갑", "반지갑", "카드 케이스", "검정 지갑"], PHONE: ["핸드폰", "아이폰", "갤럭시", "휴대폰"],
  ID: ["여권", "신분증"], KEY: ["차키", "자동차 스마트키", "차 열쇠"], AUDIO: ["에어팟", "무선 이어폰", "버즈", "블루투스 이어폰"],
  WATCH: ["애플워치", "스마트워치", "시계"], BAG: ["가방", "에코백", "파우치", "쇼핑백"], GLASSES: ["안경", "선글라스"],
  CLOTH: ["패딩", "외투", "모자", "점퍼"], JEWEL: ["목걸이", "반지"], DEVICE: ["카메라", "드론"], ETC: [],
};

function makeReport(it) {
  const c = DICT.catOf(it.name);
  const text = rnd() < 0.3 || !SPOKEN[c.id].length ? it.name : pick(SPOKEN[c.id]);
  const z = DICT.zoneOf(it.place);
  let zone, r = rnd();
  if (z.id === "UNKNOWN") zone = r < 0.5 ? "UNKNOWN" : pick(DICT.ZONES).id;
  else if (r < 0.6) zone = z.id; // 정확히 기억
  else if (r < 0.85) zone = pick(z.adj || [z.id]); // 인접 권역으로 기억
  else zone = "UNKNOWN"; // 기억 못 함
  const lag = pick([0, 0, 0, 1, 1, 2, 3, 5]); // 분실 후 접수까지 지연
  return { cat: rnd() < 0.8 ? c.id : null, text, zone, lostDate: addDays(it.date, -lag) };
}

const N = +(process.argv[2] || 20);
const STRESS = process.argv.includes("--stress"); // 비교군을 전체 전체으로 확대(보관 물량 9배 상황 가정)
let top1 = 0, top3 = 0, total = 0, pool = 0, candidates = 0;
for (let rep = 0; rep < N; rep++) {
  for (const it of items) {
    const report = makeReport(it);
    const lo = addDays(it.date, -30), hi = addDays(it.date, 30);
    const inStore = STRESS ? items : items.filter((x) => x.date >= lo && x.date <= hi);
    const res = M.match(report, inStore);
    total++; pool += inStore.length; candidates += res.length;
    const rank = res.findIndex((r) => r.item.id === it.id);
    if (rank === 0) top1++;
    if (rank >= 0) top3++;
  }
}
const out = {
  mode: STRESS ? "stress(전체 전체 비교)" : "normal(±30일 보관 물량)", runs: total, items: items.length, repeats: N,
  avg_pool: +(pool / total).toFixed(1), avg_candidates: +(candidates / total).toFixed(2),
  top1: +(top1 / total).toFixed(3), top3: +(top3 / total).toFixed(3),
  assumptions: "신고 품명 70% 구어·동의어 치환, 장소 60% 정확·25% 인접·15% 모름, 분실-접수 지연 0~5일, 비교군은 ±30일 내 실제 습득물",
};
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(__dirname, STRESS ? "../analysis/simulation_stress.json" : "../analysis/simulation.json"), JSON.stringify(out, null, 1));

// 사전 커버리지 리포트
const zc = {}, cc = {};
for (const it of items) { const z = DICT.zoneOf(it.place).id; zc[z] = (zc[z] || 0) + 1; const c = DICT.catOf(it.name).id; cc[c] = (cc[c] || 0) + 1; }
console.log("zones", zc); console.log("cats", cc);
const unk = items.filter((it) => DICT.zoneOf(it.place).id === "UNKNOWN").map((i) => i.place);
console.log("unknown places", [...new Set(unk)]);
console.log("ETC names", [...new Set(items.filter((i) => DICT.catOf(i.name).id === "ETC").map((i) => i.name))]);
