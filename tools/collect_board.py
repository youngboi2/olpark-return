#!/usr/bin/env python3
"""올림픽공원 유실물센터 게시판 수집기.

공공데이터포털 API(15038496)는 서비스키 발급 후 사용 가능하므로,
프로토타입 단계에서는 동일 원천인 기관 홈페이지 공개 게시판을 수집해 스냅샷을 만든다.

사용법:
  python3 tools/collect_board.py --since 2025-01-01 --out data/
  python3 tools/collect_board.py --cache /path/to/html_cache  (캐시 재사용, 재요청 없음)

산출물:
  data/items.json  습득물 행 단위 정규화 데이터
  data/items.js    브라우저용 (window.OLPARK_DATA)
"""
import argparse, datetime as D, html, json, os, re, time, urllib.request

BASE = "https://www.ksponco.or.kr/olympicpark/board.es?mid=a20708000000&bid=0051"
UA = {"User-Agent": "Mozilla/5.0 (olpark-return prototype collector)"}


def fetch(url, cache, name, delay):
    path = os.path.join(cache, name) if cache else None
    if path and os.path.exists(path) and os.path.getsize(path) > 0:
        return open(path, encoding="utf-8", errors="ignore").read()
    req = urllib.request.Request(url, headers=UA)
    body = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "ignore")
    if path:
        open(path, "w", encoding="utf-8").write(body)
    time.sleep(delay)
    return body


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def parse_list(page_html):
    out = []
    for li in page_html.split('class="list_li"')[1:]:
        no = re.search(r"list_no=(\d+)", li)
        ti = re.search(r'class="title">(.*?)</strong>', li, re.S)
        dt = re.search(r"작성일</em><span>([\d-]+)", li)
        if no and ti:
            out.append(dict(no=int(no[1]), title=clean(ti[1]), date=dt[1] if dt else ""))
    return out


def parse_date(s):
    n = re.findall(r"\d+", s)
    try:
        return D.date(int(n[0]), int(n[1]), int(n[2]))
    except (IndexError, ValueError):
        return None


def parse_transfer(text):
    """'2026년 10월 29일 ~11월 16일 까지 습득물은 ... 11월 18일자로 송파경찰서로 이관' → (cutoff, transfer_date)"""
    m = re.search(r"(\d{4})년\s*(?:\d+월\s*\d+일\s*~\s*)?(\d+)월\s*(\d+)일\s*까지", text)
    m2 = re.search(r"(\d+)월\s*(\d+)일자", text)
    if not (m and m2):
        return None
    y = int(m[1])
    cut = D.date(y, int(m[2]), int(m[3]))
    ty = y if int(m2[1]) >= int(m[2]) else y + 1
    return cut, D.date(ty, int(m2[1]), int(m2[2]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", default="2025-01-01")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "data"))
    ap.add_argument("--cache", default="")
    ap.add_argument("--pages", type=int, default=30)
    ap.add_argument("--delay", type=float, default=0.8)
    a = ap.parse_args()
    if a.cache:
        os.makedirs(a.cache, exist_ok=True)

    posts = []
    for p in range(1, a.pages + 1):
        posts += parse_list(fetch(f"{BASE}&nPage={p}&b_list_cnt=10", a.cache, f"p{p}.html", a.delay))
    # 이관 공지를 판정하려면 기준일 이전 공지도 필요하므로 조회 범위를 6개월 넓힘
    since = D.date.fromisoformat(a.since)
    lookback = (since - D.timedelta(days=183)).isoformat()
    posts = [p for p in posts if p["date"] >= lookback]

    items, transfers = [], []
    for p in posts:
        page = fetch(f"{BASE}&act=view&list_no={p['no']}", a.cache, f"v{p['no']}.html", a.delay)
        m = re.search(r'<div class="view_cont">(.*?)<div class="btn_area">', page, re.S)
        if not m:
            continue
        body = m[1]
        if "이관" in p["title"]:
            t = parse_transfer(clean(body))
            if t:
                transfers.append(dict(post=p["no"], cutoff=t[0].isoformat(), date=t[1].isoformat()))
            continue
        center = "평화의 광장" if "평화의 광장" in body or "평화의광장" in body else "만남의 광장"
        last_date = None
        for tr in re.findall(r"<tr.*?</tr>", body, re.S):
            tds = [clean(x) for x in re.findall(r"<td.*?</td>", tr, re.S)]
            if tds and re.match(r"^\d{4}\s*/", tds[0]) and parse_date(tds[0]):
                last_date = tds[0]
            elif last_date and len(tds) >= 5 and not tds[0] and tds[1]:
                tds = [last_date] + tds[1:]  # 접수일자 칸을 비워 둔 행(윗줄과 같은 날짜)
            elif last_date and len(tds) in (4, 5) and tds[0] and not parse_date(tds[0]):
                tds = [last_date] + tds  # 접수일자 셀 병합(rowspan) 행
            if len(tds) >= 4 and parse_date(tds[0]):
                items.append(dict(post=p["no"], posted=p["date"], center=center,
                                  date=parse_date(tds[0]).isoformat(), name=tds[1], qty=tds[2],
                                  place=tds[3], desc=tds[4] if len(tds) > 4 else "",
                                  note=tds[5] if len(tds) > 5 else ""))

    transfers.sort(key=lambda x: x["cutoff"])
    for it in items:
        d = D.date.fromisoformat(it["date"])
        t = next((t for t in transfers if d <= D.date.fromisoformat(t["cutoff"])), None)
        it["transfer"] = t["date"] if t else None
        it["status"] = ("returned" if "반환" in it["note"] else "contacted" if "연락" in it["note"]
                        else "transferred" if t else "stored")
    items = [i for i in items if i["date"] >= a.since]
    items.sort(key=lambda x: (x["date"], x["post"]))
    for k, it in enumerate(items, 1):
        it["id"] = f"OP-{it['date'][:4]}-{k:04d}"

    meta = dict(source="올림픽공원 유실물센터 게시판(공공데이터 15038496 동일 원천)",
                url=BASE, collected=D.date.today().isoformat(), since=a.since,
                n_items=len(items), n_transfers=len(transfers))
    os.makedirs(a.out, exist_ok=True)
    data = dict(meta=meta, items=items, transfers=transfers)
    json.dump(data, open(os.path.join(a.out, "items.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    with open(os.path.join(a.out, "items.js"), "w", encoding="utf-8") as f:
        f.write("window.OLPARK_DATA = " + json.dumps(data, ensure_ascii=False) + ";\n")
    print(json.dumps(meta, ensure_ascii=False))


if __name__ == "__main__":
    main()
