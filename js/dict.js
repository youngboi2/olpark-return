/* 올팍 리턴 정규화 사전
 * - 게시판 실제 표기(품명 49종, 습득장소 102종)를 분석해 작성
 * - 권역(zone)은 공원 안내도 기준 개략 구분이며, 시범 운영 시 안내센터 협의로 확정
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OLPARK_DICT = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // 권역: id, 이름, 지도 좌표(개략도 % 단위), 인접 권역
  const ZONES = [
    { id: "PEACE", ja: "平和の広場・正門", zh: "和平广场·正门", ko: "평화의 광장·정문", en: "Peace Plaza / Main Gate", x: 18, y: 58, adj: ["ARENA", "HAEJA", "SOMA"],
      kw: ["평화의 광장", "평화의광장", "평화의광징", "세븐일레븐", "skl", "국기광장", "올림픽 회관", "올림픽회관", "회관", "파리크라상", "송도불고기", "제일제면소", "안내센터 뒤편", "안내센터 놀이터"] },
    { id: "SOMA", ja: "SOMA美術館", zh: "SOMA美术馆", ko: "소마미술관 권역", en: "SOMA Museum", x: 10, y: 38, adj: ["PEACE", "SPORTS"], kw: ["소마미술관", "국민체력100", "빗물 정원", "빗물정원"] },
    { id: "ARENA", ja: "公演会場エリア(KSPO DOME等)", zh: "演出场馆区(KSPO DOME等)", ko: "공연장 권역(KSPO DOME 등)", en: "Arenas (KSPO DOME etc.)", x: 34, y: 76, adj: ["PEACE", "GATE", "HAEJA"],
      kw: ["kspo", "체조경기장", "핸드볼", "올림픽홀", "우리금융아트홀", "우리 금융 아트홀", "수영장", "티켓링크"] },
    { id: "HAEJA", ja: "夢村垓子・ハンオル橋", zh: "梦村垓子·Haneol桥", ko: "몽촌해자·한얼교", en: "Mongchon Moat / Haneol Bridge", x: 40, y: 50, adj: ["PEACE", "TOSEONG", "ARENA", "LAKE"],
      kw: ["몽촌해자", "수변무대", "한얼교", "한얼 다리", "한얼광장", "무지개다리"] },
    { id: "TOSEONG", ja: "夢村土城", zh: "梦村土城", ko: "몽촌토성·나홀로나무", en: "Mongchon Fortress / Lone Tree", x: 58, y: 40, adj: ["HAEJA", "MUSEUM", "WILD", "GOMMAL"],
      kw: ["몽촌토성", "나홀로나무", "나홀로 나무", "들꽃마루"] },
    { id: "GOMMAL", ja: "コムマル橋", zh: "Gommal桥", ko: "곰말다리 권역", en: "Gommal Bridge", x: 70, y: 28, adj: ["TOSEONG", "LAKE", "MEET"], kw: ["곰말다리"] },
    { id: "MUSEUM", ja: "漢城百済博物館", zh: "汉城百济博物馆", ko: "한성백제박물관 권역", en: "Hanseong Baekje Museum", x: 70, y: 62, adj: ["TOSEONG", "MEET"], kw: ["한성백제박물관"] },
    { id: "LAKE", ja: "88湖・88芝生広場", zh: "88湖·88草坪", ko: "88호수·88잔디마당", en: "88 Lake / 88 Lawn", x: 52, y: 20, adj: ["HAEJA", "GOMMAL", "GATE"], kw: ["88호수", "88잔디마당", "88 잔디마당", "88마당"] },
    { id: "WILD", ja: "ピクニック場・地球村公園・野生花団地", zh: "野餐区·地球村公园·野花园", ko: "피크닉장·지구촌공원·야생화단지", en: "Picnic Area / Global Park / Wildflowers", x: 80, y: 46, adj: ["TOSEONG", "MEET"],
      kw: ["피크닉장", "지구촌", "야생화"] },
    { id: "MEET", ja: "出会いの広場・東門", zh: "相遇广场·东门", ko: "만남의 광장·동문", en: "Meeting Plaza / East Gate", x: 90, y: 66, adj: ["WILD", "MUSEUM", "GOMMAL"],
      kw: ["만남의 광장", "만남의광장", "동 1문", "동1문", "동2문"] },
    { id: "SPORTS", ja: "テニス場・体育施設", zh: "网球场·体育设施", ko: "테니스장·체육시설", en: "Tennis / Sports Facilities", x: 26, y: 26, adj: ["SOMA", "LAKE"], kw: ["테니스장", "배드민턴", "벨로드롬"] },
    { id: "GATE", ja: "駐車場・出入口", zh: "停车场·出入口", ko: "주차장·출입문", en: "Parking / Gates", x: 54, y: 86, adj: ["ARENA"], kw: ["주차장", "남2문", "남4문", "북2문", "p2"] },
  ];
  // 주차장 표기는 'XX 주차장'이 많으므로, 장소 키워드가 먼저 걸리면 그 권역 우선
  const UNKNOWN = { id: "UNKNOWN", ko: "위치 불명(공원 내)", en: "Unknown", ja: "不明", zh: "不明" };

  // 품목 분류: 게시판 표기 + 분실자가 쓸 법한 표현(브랜드·구어) 동의어
  const CATS = [
    { id: "WALLET", ja: "財布・カード", zh: "钱包·卡", ko: "지갑·카드", en: "Wallet / Cards", risk: true,
      kw: ["카드지갑", "카드 지갑", "지갑", "머니클립", "카드케이스", "카드 케이스", "명함지갑", "동전지갑", "장지갑", "반지갑", "wallet", "card"] },
    { id: "PHONE", ja: "携帯電話", zh: "手机", ko: "휴대폰", en: "Phone", risk: true, kw: ["휴대폰", "핸드폰", "스마트폰", "폰", "아이폰", "갤럭시", "phone", "iphone"] },
    { id: "ID", ja: "身分証・パスポート", zh: "证件·护照", ko: "신분증·여권", en: "ID / Passport", risk: true, kw: ["여권", "신분증", "운전면허", "학생증", "passport"] },
    { id: "KEY", ja: "車の鍵・鍵", zh: "车钥匙·钥匙", ko: "차 키·열쇠", en: "Keys", risk: true, kw: ["차key", "차 key", "차키", "차 키", "자동차키", "자동차 키", "스마트키", "스마트 키", "스마트key", "스마트 key", "열쇠", "키", "key"] },
    { id: "AUDIO", ja: "イヤホン・音響機器", zh: "耳机·音响", ko: "이어폰·음향기기", en: "Earphones / Audio", kw: ["이어폰", "에어팟", "버즈", "헤드셋", "헤드폰", "블루투스 스피커", "스피커", "airpods", "earphone"] },
    { id: "WATCH", ja: "時計", zh: "手表", ko: "시계", en: "Watch", kw: ["스마트워치", "스마트 워치", "애플워치", "갤럭시워치", "손목시계", "시계", "watch"] },
    { id: "BAG", ja: "バッグ・ポーチ", zh: "包·收纳袋", ko: "가방·파우치", en: "Bag / Pouch", kw: ["가방", "파우치", "쇼핑백", "종이가방", "에코백", "백팩", "배낭", "캐리어", "여행용", "bag"] },
    { id: "GLASSES", ja: "眼鏡・サングラス", zh: "眼镜·墨镜", ko: "안경·선글라스", en: "Glasses", kw: ["안경", "선글라스", "glasses"] },
    { id: "CLOTH", ja: "衣類・帽子", zh: "衣物·帽子", ko: "의류·모자", en: "Clothing / Hat", kw: ["의류", "점퍼", "외투", "자켓", "재킷", "패딩", "모자", "옷", "jacket", "hat"] },
    { id: "JEWEL", ja: "貴金属", zh: "首饰", ko: "귀금속", en: "Jewelry", kw: ["목걸이", "반지", "귀걸이", "팔찌"] },
    { id: "DEVICE", ja: "電子機器", zh: "电子设备", ko: "전자기기", en: "Electronics", kw: ["카메라", "드론", "선풍기", "체성분", "보조배터리", "태블릿", "아이패드", "camera"] },
    { id: "ETC", ja: "その他", zh: "其他", ko: "기타", en: "Others", kw: ["인형", "유모차", "킥보드", "수첩", "파일", "우산", "텀블러"] },
  ];

  const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  const squash = (s) => norm(s).replace(/\s/g, "");

  function zoneOf(place) {
    const p = squash(place);
    if (!p || p === "공원내" || p === "상동") return UNKNOWN;
    // 구체 장소 키워드 우선, 주차장·출입문은 마지막
    for (const z of ZONES) if (z.id !== "GATE" && z.kw.some((k) => p.includes(squash(k)))) return z;
    const g = ZONES.find((z) => z.id === "GATE");
    if (g.kw.some((k) => p.includes(squash(k)))) return g;
    return UNKNOWN;
  }

  function catOf(name) {
    const n = squash(name);
    // 긴 키워드부터 비교해 '카드지갑'이 '키'보다 먼저 걸리도록 함
    let best = null, bestLen = 0;
    for (const c of CATS) for (const k of c.kw) {
      const kk = squash(k);
      if (kk.length > bestLen && n.includes(kk)) { best = c; bestLen = kk.length; }
    }
    return best || CATS[CATS.length - 1];
  }

  const zoneById = (id) => ZONES.find((z) => z.id === id) || UNKNOWN;
  const catById = (id) => CATS.find((c) => c.id === id);
  return { ZONES, UNKNOWN, CATS, zoneOf, catOf, zoneById, catById, norm, squash };
});
