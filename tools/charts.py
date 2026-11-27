"""기획서용 정적 차트(PNG) 생성: python3 tools/charts.py"""
import json, datetime as D, os, collections
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
FD = os.path.expanduser("~/Library/Fonts")
for f in ["NanumSquare_acR.ttf", "NanumSquare_acB.ttf", "NanumSquare_acEB.ttf"]:
    if os.path.exists(os.path.join(FD, f)): fm.fontManager.addfont(os.path.join(FD, f))
plt.rcParams["font.family"] = "NanumSquare_ac"
plt.rcParams.update({"axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": "#c9cfca",
                     "axes.labelcolor": "#3a423d", "xtick.color": "#3a423d", "ytick.color": "#3a423d", "font.size": 11})
G, GRAY, INK = "#0f6b4f", "#8a948e", "#1d2420"
root = os.path.join(os.path.dirname(__file__), ".."); out = os.path.join(root, "analysis"); os.makedirs(out, exist_ok=True)
it = json.load(open(os.path.join(root, "data/items.json")))["items"]
d = lambda s: D.date.fromisoformat(s)

# 1) 실제 보관일수 구간별 반환율
B = [("7일 이내", 0, 7), ("8~14일", 8, 14), ("15~21일", 15, 21), ("22일 이상", 22, 999)]
rows = []
for k, lo, hi in B:
    s = [i for i in it if i["transfer"] and lo <= (d(i["transfer"]) - d(i["date"])).days <= hi]
    r = sum(i["status"] in ("returned", "contacted") for i in s); rows.append((k, len(s), 100 * r / len(s)))
fig, ax = plt.subplots(figsize=(6.4, 3.4), dpi=200)
x = range(len(rows))
ax.bar(x, [r[2] for r in rows], width=0.55, color=G)
for i, (k, n, v) in enumerate(rows):
    ax.text(i, v + 1.2, f"{v:.0f}%", ha="center", color=INK, fontweight="bold")
ax.axhline(52.6, color=GRAY, ls="--", lw=1.2); ax.text(3.32, 53.8, "전국 평균 52.6%", ha="right", color=GRAY, fontsize=9.5)
ax.set_xticks(list(x)); ax.set_xticklabels([f"{k}\n({n}건)" for k, n, _ in rows])
ax.set_ylim(0, 62); ax.set_ylabel("반환·연락 완료 비율(%)"); ax.yaxis.grid(True, color="#eceeec"); ax.set_axisbelow(True)
ax.set_title("습득일부터 경찰 이관까지 실제 보관일수별 반환율", loc="left", fontsize=12, fontweight="bold", color=INK)
fig.text(0.01, 0.005, "자료: 올림픽공원 유실물센터 게시판(2025.1.~2026.11.) 습득물 158건·이관 공지 21건 분석", fontsize=8, color=GRAY)
fig.tight_layout(rect=(0, 0.03, 1, 1)); fig.savefig(os.path.join(out, "chart_dwell_return.png")); plt.close(fig)

# 2) 보관일수 분포(누적)
ds = sorted((d(i["transfer"]) - d(i["date"])).days for i in it if i["transfer"])
fig, ax = plt.subplots(figsize=(6.4, 3.2), dpi=200)
bins = list(range(0, 57, 7))
ax.set_ylim(0, 44); ax.hist(ds, bins=bins, color=G, rwidth=0.88)
ax.axvline(30, color=GRAY, ls="--", lw=1.2); ax.text(30.6, ax.get_ylim()[1]*1.0, "안내 기준 1개월", va="top", color=GRAY, fontsize=9)
med = sorted(ds)[len(ds)//2]; ax.axvline(med, color="#d9822b", lw=1.6); ax.text(med + 0.6, ax.get_ylim()[1]*1.0, f"실제 중앙값 {med}일", color="#9a5b00", fontsize=9.5, fontweight="bold", va="top")
ax.set_xlabel("습득일 → 경찰 이관일 (일)"); ax.set_ylabel("건수"); ax.set_xticks(bins)
ax.set_title(f"실제 보관기간 {min(ds)}~{max(ds)}일로 들쭉날쭉: 44%는 14일 이내 이관", loc="left", fontsize=12, fontweight="bold", color=INK)
fig.tight_layout(); fig.savefig(os.path.join(out, "chart_dwell_hist.png")); plt.close(fig)
print(rows, "median", med)
