/* 기획서 수치 ↔ 원데이터 재계산 대조: node tools/verify_claims.js */
const D = require("../js/dict.js"), data = require("../data/items.json"), it = data.items;
const sim = require("../analysis/simulation.json"), stress = require("../analysis/simulation_stress.json");
const day = (a, b) => Math.round((new Date(a) - new Date(b)) / 864e5);
const pct = (a, b) => +(100 * a / b).toFixed(1);
const n = it.length, ret = it.filter((i) => i.status === "returned").length, con = it.filter((i) => i.status === "contacted").length;
const dw = it.filter((i) => i.transfer).map((i) => day(i.transfer, i.date)).sort((a, b) => a - b);
const med = dw.length % 2 ? dw[(dw.length - 1) / 2] : (dw[dw.length / 2 - 1] + dw[dw.length / 2]) / 2;
const bucket = (lo, hi) => { const s = it.filter((i) => i.transfer && day(i.transfer, i.date) >= lo && day(i.transfer, i.date) <= hi); return Math.round(pct(s.filter((i) => ["returned", "contacted"].includes(i.status)).length, s.length)); };
const risk = it.filter((i) => D.catOf(i.name).risk).length;
const wk = it.filter((i) => [0, 1, 6].includes(new Date(i.date + "T00:00:00").getDay())).length;
const unk = it.filter((i) => D.zoneOf(i.place).id === "UNKNOWN").length;
const y26 = it.filter((i) => i.date >= "2026-01-01"), span26 = day("2026-11-18", "2026-01-01") + 1;
const perYear = Math.round(y26.length / span26 * 365);
const asof = "2026-11-17", stored = it.filter((i) => i.date <= asof && (!i.transfer || i.transfer > asof)).length;
const nov = it.filter((i) => i.date >= "2026-11-02" && i.date <= "2026-11-18");
const claims = [
  ["습득물 158건", n, 158], ["반환 표시 47건", ret, 47], ["반환율 29.7%", pct(ret, n), 29.7], ["연락 포함 52건", ret + con, 52], ["연락 포함 32.9%", pct(ret + con, n), 32.9],
  ["이관 공지 21건", data.transfers.length, 21], ["이관 확인 157건", dw.length, 157], ["보관 최소 0일", dw[0], 0], ["보관 최대 50일", dw[dw.length - 1], 50], ["중앙값 16일", med, 16],
  ["14일 이내 44%", Math.round(pct(dw.filter((v) => v <= 14).length, dw.length)), 44], ["7일 이내 반환율 23%", bucket(0, 7), 23], ["22일+ 반환율 37%", bucket(22, 999), 37],
  ["위험품목 74건", risk, 74], ["위험품목 46.8%", pct(risk, n), 46.8], ["토일월 95건", wk, 95], ["토일월 60.1%", pct(wk, n), 60.1],
  ["품명 49종", new Set(it.map((i) => i.name)).size, 49], ["장소 102종", new Set(it.map((i) => i.place)).size, 102], ["위치불명 17건", unk, 17], ["위치불명 10.8%", pct(unk, n), 10.8],
  ["품목군 12종", D.CATS.length, 12], ["권역 12개", D.ZONES.length, 12], ["연 약 117건", perYear, 117],
  ["52.6% 시 연 약 27건", Math.round((0.526 - ret / n) * perYear), 27], ["60% 시 연 약 35건", Math.round((0.60 - ret / n) * perYear), 35],
  ["11/17 보관 중 16건", stored, 16], ["11월 표본 14건", nov.length, 14], ["11월 반환 5건", nov.filter((i) => i.status === "returned").length, 5],
  ["시뮬 3,160건", sim.runs, 3160], ["평균 16.4건", sim.avg_pool, 16.4], ["Top1 93.6%", +(sim.top1 * 100).toFixed(1), 93.6], ["Top3 99.9%", +(sim.top3 * 100).toFixed(1), 99.9],
  ["스트레스 Top1 89.0%", +(stress.top1 * 100).toFixed(1), 89.0], ["스트레스 Top3 98.2%", +(stress.top3 * 100).toFixed(1), 98.2],
];
let fail = 0;
for (const [k, got, want] of claims) { const ok = got === want; if (!ok) fail++; console.log(ok ? "OK  " : "FAIL", k, "→", got); }
const M = require("../js/matcher.js");
const s17 = it.filter((i) => i.date <= asof && (!i.transfer || i.transfer > asof));
const top = M.match({ cat: "WALLET", text: "검정 반지갑", zone: "WILD", lostDate: "2026-11-15" }, s17)[0];
const demoOk = top.item.name === "지갑" && top.item.place === "야생화 단지" && top.score === 94 && top.item.status === "returned" && top.item.transfer === "2026-11-18";
console.log(demoOk ? "OK  " : "FAIL", "시연①: 지갑(야생화 단지) 94점, 실제 반환·11.18 이관 →", top.item.name, top.item.place, top.score, top.item.status, top.item.transfer);
process.exit(fail || !demoOk ? 1 : 0);
