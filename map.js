
const PARCELS = [
  {
    id: "p1",
    layer: "trade",
    type: "상가",
    /* [2027.01.01.3] .69 — 실제 사직동 98-8 값(토지이음·건축물대장·지오코딩)으로 맞춤.
       옛 좌표(35.196122, 129.064299) ±1m 차이로 비교사례 60-34가 500m 경계에서 갈려 17.7억이 나왔음.
       이 카드를 누르면 정적 데모가 아니라 실조회(runAddressLookup)로 연다(lookupOnSelect). */
    jibun: "부산광역시 동래구 사직동 98-8",
    road: "부산광역시 동래구 사직로 13",
    naverUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%20%EB%8F%99%EB%9E%98%EA%B5%AC%20%EC%82%AC%EC%A7%81%EB%A1%9C%2013",
    lat: 35.196113, lng: 129.064294,
    lookupOnSelect: true,
    tag: "상업·업무 · 사직동 98-8",
    priceText: "실거래 내역 없음",
    landSqm: 226.5, jimok: "대", zone: "준주거지역", roadCond: "사직로 접함",
    officialPrice: 330.1, officialWon: 3301000, officialYm: "2026/01",
    trend: [100.0, 115.0, 118.0, 118.0, 120.0, 127.0, 134.0, 134.0, 134.0, 145.0, 160.0, 161.0, 180.0, 187.0, 209.0, 230.0, 240.0, 260.0, 270.0, 311.5, 338.0, 317.3, 320.5, 325.0, 330.1],
    trendLabels: ["2002", "2003", "2004", "2005", "2006", "2007", "2008", "2009", "2010", "2011", "2012", "2013", "2014", "2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"],
    bldgUse: "제2종근린생활시설", approval: "1986-10-10", floors: "지하1층 / 지상 3층", bldgSqm: 493.24,
    deals: [],
    similar: [],
    feasibility: { far: "-", bcr: "-", estFloor: "용도지역 기준 확인 필요", yield: "개별 검토 필요" }
  },
  {
    id: "p2",
    layer: "recommend",
    type: "아파트",
    jibun: "부산광역시 동래구 사직동 95-1 (사직롯데캐슬)",
    road: "부산광역시 동래구 아시아드대로146번길 1",
    naverUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%20%EB%8F%99%EB%9E%98%EA%B5%AC%20%EC%95%84%EC%8B%9C%EC%95%84%EB%93%9C%EB%8C%80%EB%A1%9C146%EB%B2%88%EA%B8%B8%201",
    lat: 35.197751, lng: 129.067501,
    tag: "추천 · 아파트 12.3억",
    priceText: "12억 3,500만",
    landSqm: 41.2, jimok: "대(垈)", zone: "제3종일반주거", roadCond: "광대로 접함",
    officialPrice: 510,
    trend: [210, 240, 275, 320, 380, 430, 470, 495, 502, 508, 510],
    bldgUse: "공동주택(아파트)", approval: "2017-02-28", floors: "지상 34층 중 중층", bldgSqm: 84.9,
    deals: ["비비 추천 매매 12억 3,500만", "전세 시세 6억 4,000만"],
    similar: ["쌍용더플래티넘 84㎡ 11.1억", "사직역삼정그린코아 84㎡ 7.8억"],
    feasibility: { far: "298%", bcr: "22%", estFloor: "기준 신축 완료", yield: "전세가율 53.3%" }
  },
  {
    id: "p3",
    layer: "recommend",
    type: "재개발",
    jibun: "부산광역시 동래구 사직동 387-1 (사직3구역)",
    road: "부산광역시 동래구 여고북로60번길 20",
    naverUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%20%EB%8F%99%EB%9E%98%EA%B5%AC%20%EC%82%AC%EC%A7%81%EB%8F%99%20387-1",
    lat: 35.199788, lng: 129.068134,
    tag: "추천 · 재개발 12억",
    priceText: "12억 0,000만",
    landSqm: 155.0, jimok: "대(垈)", zone: "제3종일반주거", roadCond: "소로 4m 접함",
    officialPrice: 435,
    trend: [155, 175, 200, 235, 280, 325, 365, 405, 420, 430, 435],
    bldgUse: "상가주택(근생+주택)", approval: "1987-10-30", floors: "지상 2층", bldgSqm: 142.2,
    deals: ["매매 12억 (예상감정 3.32억)", "GS건설 655세대 시공사 선정"],
    similar: ["사직3구역 단독 4.5억", "사직3구역 다세대 3.2억"],
    feasibility: { far: "250%", bcr: "60%", estFloor: "자이 엘리스트 예정", yield: "조합설립인가 완료" }
  },
  {
    id: "p4",
    layer: "listing",
    type: "상가",
    jibun: "부산광역시 동래구 사직동 78-4 (자이언츠파크)",
    road: "부산광역시 동래구 사직북로 4",
    naverUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%20%EB%8F%99%EB%9E%98%EA%B5%AC%20%EC%82%AC%EC%A7%81%EB%B6%81%EB%A1%9C%204",
    lat: 35.196189, lng: 129.061317,
    tag: "매물 · 1층상가 12.5억",
    priceText: "12억 5,000만",
    landSqm: 62.4, jimok: "대(垈)", zone: "근린상업지역", roadCond: "25m 도로 접함",
    officialPrice: 636,
    trend: [310, 350, 410, 460, 520, 560, 595, 615, 625, 630, 636],
    bldgUse: "제2종근린생활시설", approval: "2015-06-30", floors: "1/11층", bldgSqm: 51.45,
    deals: ["매매 12억 5,000만 (권리 5천 별도)", "주차 249대 확보"],
    similar: ["사직역세권 1층 상가 9.8억", "사직동 근생 통건물 6.8억"],
    feasibility: { far: "326%", bcr: "55%", estFloor: "사직역 직선 446m", yield: "카페·병원 추천" }
  },
  {
    id: "p5",
    layer: "listing",
    type: "상가",
    jibun: "부산광역시 동래구 사직동 쇠미로31번길 7",
    road: "부산광역시 동래구 쇠미로31번길 7",
    naverUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%20%EB%8F%99%EB%9E%98%EA%B5%AC%20%EC%87%A0%EB%AF%B8%EB%A1%9C31%EB%B2%88%EA%B8%B8%207",
    lat: 35.197087, lng: 129.053120,
    tag: "매물 · 통상가 6.8억",
    priceText: "6억 8,000만",
    landSqm: 162.0, jimok: "대(垈)", zone: "제2종일반주거", roadCond: "6m 도로 접함",
    officialPrice: 305,
    trend: [130, 148, 170, 195, 220, 248, 270, 288, 296, 301, 305],
    bldgUse: "제1종근린생활시설", approval: "1998-04-11", floors: "지하1~지상4층", bldgSqm: 185.1,
    deals: ["매매 6억 8,000만", "전세 5,000만 + 월세 265만 운영 중"],
    similar: ["사직동 4층 근생 15억", "거제동 꼬마빌딩 7.4억"],
    feasibility: { far: "200%", bcr: "60%", estFloor: "주인거주+월세 연금형", yield: "연 5.1% 임대수익" }
  },
  {
    id: "p6",
    layer: "recommend",
    type: "재건축",
    jibun: "부산광역시 동래구 사직동 사직삼익",
    road: "부산광역시 동래구 사직동 사직삼익아파트",
    naverUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%20%EB%8F%99%EB%9E%98%EA%B5%AC%20%EC%82%AC%EC%A7%81%EB%8F%99%20%EC%82%AC%EC%A7%81%EC%82%BC%EC%9D%B5%EC%95%84%ED%8C%8C%ED%8A%B8",
    lat: 35.200968, lng: 129.059642,
    tag: "추천 · 재건축 4.9억",
    priceText: "4억 9,000만",
    landSqm: 58.3, jimok: "대(垈)", zone: "제3종일반주거", roadCond: "8m 도로 접함",
    officialPrice: 360,
    trend: [140, 165, 190, 225, 260, 295, 320, 340, 350, 356, 360],
    bldgUse: "공동주택(재건축)", approval: "1979-11-20", floors: "5층", bldgSqm: 84.0,
    deals: ["매매 4억 9,000만", "평당 실거래 1,560만원대"],
    similar: ["신사직아파트 4.2억", "사직쌍용예가 4.1억"],
    feasibility: { far: "135%", bcr: "24%", estFloor: "저밀도 대지지분 우수", yield: "재건축 기대 단지" }
  },
  {
    id: "p7",
    layer: "recommend",
    type: "토지",
    jibun: "부산광역시 동래구 사직동 411-1 (사직3구역)",
    road: "부산광역시 동래구 사직동 411-1",
    naverUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%20%EB%8F%99%EB%9E%98%EA%B5%AC%20%EC%82%AC%EC%A7%81%EB%8F%99%20411-1",
    lat: 35.198904, lng: 129.058920,
    tag: "추천 · 토지 1.8억",
    priceText: "1억 8,000만",
    landSqm: 31.0, jimok: "대(垈)", zone: "제3종일반주거", roadCond: "4m 도로 인접",
    officialPrice: 151,
    trend: [72, 82, 90, 102, 114, 125, 134, 141, 146, 149, 151],
    bldgUse: "나대지(과소토지)", approval: "-", floors: "-", bldgSqm: 0,
    deals: ["매매 1억 8,000만", "사직역 도보 6분"],
    similar: ["사직3구역 도로지분 3억", "사직5구역 토지 2.35억"],
    feasibility: { far: "250%", bcr: "60%", estFloor: "소액 재개발 검토", yield: "조례 분양자격 확인 필수" }
  }
];

const AREA_UNIT_KEY = "bibi_area_unit_v1";
const PYEONG_SQM = 3.305785;
/* [2027.01.01.20] .86 1번 — 반경 표기 단일 헬퍼: 1000m 이상은 km 로 쓴다(500m → '500m', 1000 → '1km', 2000 → '2km'). */
function fmtRadiusM(r) {
  const n = Math.round(Number(r) || 0);
  if (n >= 1000 && n % 1000 === 0) return (n / 1000) + "km";
  return n + "m";
}

function loadAreaUnit() {
  try {
    const v = localStorage.getItem(AREA_UNIT_KEY);
    if (v === "pyeong" || v === "sqm") return v;
  } catch (e) {}
  return "pyeong";
}

function saveAreaUnit(u) {
  try { localStorage.setItem(AREA_UNIT_KEY, u); } catch (e) {}
}

/* [2026.12.31.6] .52 5번 — 큰 금액·면적 천 단위 쉼표 포맷터(공통 모듈 BibiShared.commaFixed 단일 출처) */
function fmtDecimalComma(v, d) {
  return (window.BibiShared && window.BibiShared.commaFixed) ? window.BibiShared.commaFixed(v, d == null ? 1 : d) : (Number(v) || 0).toFixed(d == null ? 1 : d);
}
function isPyeongUnit() { return appState.unit !== "sqm"; }
function unitWord() { return isPyeongUnit() ? "평당" : "㎡당"; }

function fmtArea(sqm, emptyText) {
  const n = Number(sqm) || 0;
  if (!n || n <= 0) return emptyText === undefined ? "정보 없음" : emptyText;
  if (isPyeongUnit()) return `${fmtDecimalComma(n / PYEONG_SQM, 1)}평`;
  return `${Number(n.toFixed(2)).toLocaleString("ko-KR")}㎡`;
}

function fmtAreaOpt(sqm) {
  const n = Number(sqm) || 0;
  return n > 0 ? fmtArea(n) : "";
}

/* [2026.12.27.11] 면적 기준 라벨 통일 — 숫자만 보이지 않게 전용 / 공급 / 대지 / 연면적 을 붙인다. */
function areaBasisLabel(kind, areaLabel) {
  if (areaLabel) return String(areaLabel);
  const k = String(kind || "");
  if (k === "토지") return "대지";
  if (k === "상가 매물" || k === "상가") return "면적";
  return "전용";
}
function fmtAreaBasis(sqm, basis, emptyText) {
  const n = Number(sqm) || 0;
  if (!(n > 0)) return emptyText === undefined ? "-" : emptyText;
  return `${basis || "전용"} ${fmtArea(n)}`;
}
function listingAreaText(it) {
  const n = Number(it && it.areaM2) || 0;
  if (!(n > 0)) return "-";
  const k = String((it && it.kind) || "");
  // [2026.12.27.12] 직방 상가 매물 원본(article/stores: size_m2)에는 전용·계약(공급) 구분 필드가 없다(상세 응답에도 없음).
  //   → 구분을 지어내지 않고 '면적'으로 표시하고, 화면에 안내 문구를 붙인다.
  if (k === "상가 매물" || (it && it.badge) === "상가") return `면적 ${fmtArea(n)}`;
  let s = `전용 ${fmtArea(n)}`;
  const sup = Number(it && it.supplyM2) || 0;
  if (sup > 0) s += ` · 공급 ${fmtArea(sup)}`;
  return s;
}

function fmtAreaFrom(m2, pyeong) {
  if (isPyeongUnit()) {
    const pn = Number(pyeong);
    if (isFinite(pn) && pn > 0) {
      const parts = pn.toFixed(1).split(".");
      return `${Number(parts[0]).toLocaleString("ko-KR")}.${parts[1]}평`;
    }
  }
  return fmtArea(m2, "-");
}

function fmtUnitPrice(wonPerM2, emptyText) {
  const n = Number(wonPerM2) || 0;
  if (n <= 0) return emptyText === undefined ? "-" : emptyText;
  if (isPyeongUnit()) return `${Math.round(n * PYEONG_SQM).toLocaleString()}원/평`;
  return `${Math.round(n).toLocaleString()}원/㎡`;
}

function fmtUnitManPerM2(manPerM2, emptyText) {
  const n = Number(manPerM2) || 0;
  if (n <= 0) return emptyText === undefined ? "-" : emptyText;
  if (isPyeongUnit()) return `${Math.round(n * PYEONG_SQM).toLocaleString()}만원/평`;
  return `${Number(n.toFixed(2)).toLocaleString()}만원/㎡`;
}

function fmtUnitManPerPyeong(manPerPyeong, emptyText) {
  const n = Number(manPerPyeong);
  if (!isFinite(n) || n <= 0) return emptyText === undefined ? "-" : emptyText;
  if (isPyeongUnit()) return `${Math.round(n).toLocaleString()}만원/평`;
  return `${Number((n / PYEONG_SQM).toFixed(1)).toLocaleString()}만원/㎡`;
}

function fmtUnitManRange(low, high, median) {
  const cv = v => isPyeongUnit()
    ? Math.round(Number(v) || 0).toLocaleString()
    : Math.round((Number(v) || 0) / PYEONG_SQM).toLocaleString();
  return `${unitWord()} ${cv(low)} ~ ${cv(high)}만원 (중앙 ${cv(median)}만원)`;
}

/* 설명 문구(백엔드 안내문 등)의 단위 표기만 선택 단위로 바꾼다. 법령·조례 원문에는 쓰지 않는다. */
function fmtUnitWordText(text) {
  const t = String(text || "");
  return isPyeongUnit() ? t.replace(/㎡당/g, "평당") : t.replace(/평당/g, "㎡당");
}

/* 백엔드가 만든 산식·근거 문장의 면적/단가 표기를 선택 단위로 바꾼다. */
function fmtBasisText(text) {
  let t = String(text || "");
  if (!t) return t;
  const num = s => Number(String(s).replace(/,/g, ""));
  if (isPyeongUnit()) {
    t = t.replace(/([\d,]+(?:\.\d+)?)\s*만원\/㎡/g, (m, a) => `${Math.round(num(a) * PYEONG_SQM).toLocaleString()}만원/평`);
    t = t.replace(/([\d,]+(?:\.\d+)?)\s*원\/㎡/g, (m, a) => `${Math.round(num(a) * PYEONG_SQM).toLocaleString()}원/평`);
    t = t.replace(/([\d,]+(?:\.\d+)?)\s*㎡\s*\(\s*([\d,]+(?:\.\d+)?)\s*평\s*\)/g, (m, a, b) => `${b}평`);
    t = t.replace(/([\d,]+(?:\.\d+)?)\s*㎡/g, (m, a) => `${fmtDecimalComma(num(a) / PYEONG_SQM, 1)}평`);
    t = t.replace(/㎡당/g, "평당");
  } else {
    t = t.replace(/([\d,]+(?:\.\d+)?)\s*만원\/평/g, (m, a) => `${Math.round(num(a) / PYEONG_SQM).toLocaleString()}만원/㎡`);
    t = t.replace(/([\d,]+(?:\.\d+)?)\s*원\/평/g, (m, a) => `${Math.round(num(a) / PYEONG_SQM).toLocaleString()}원/㎡`);
    t = t.replace(/([\d,]+(?:\.\d+)?)\s*㎡\s*\(\s*([\d,]+(?:\.\d+)?)\s*평\s*\)/g, (m, a, b) => `${a}㎡`);
    t = t.replace(/([\d,]+(?:\.\d+)?)\s*평(?!당)/g, (m, a) => `${fmtDecimalComma(num(a) * PYEONG_SQM, 1)}㎡`);
    t = t.replace(/평당/g, "㎡당");
  }
  return t;
}

/* [2026.12.29.11] 조회 중 가벼운 로딩 표시 상태 — 지도 이동·핀은 quick_parcel 로 먼저,
   숫자 자리에는 '불러오는 중…' 표시만 띄웠다가 완료되면 바로 채운다. */
let _lookupPending = null;
let appState = {
  selectedId: "p1",
  dtab: "valuation",
  dealsTypeFilter: "전체",
  dealAptView: "apt",
  similarAptView: "apt",
  modalEscClose: false,
  modalCloseLock: false,
  listingDong: "전체",
  bldDong: "",
  bldDongParc: "",
  bldDongScroll: 0,
  /* [2027.01.01.7] .73 5번 — 단지 내 상가동 탭 선택(건축물대장 동별: 근생-1동 · 근생-2동 …) */
  shopDong: "",
  bldRentTab: "sale",
  aptRentTab: "sale",
  /* [2027.01.01.10] .76 — 단지 내 상가 시세 섹션 3탭(매매·전세·월세) 선택 — 기본은 월세(보증금·월세·권리금) */
  shopRentTab: "monthly",
  aptRoomKey: "",
  aptRoomFloor: "",
  aptRoomHo: "",
  pyeongKey: null,
  feasTab: "single",
  feasRentMode: "sale",
  similarSort: "dist",
  similarTypeFilter: "전체",
  compSort: "dist",
  actFilter: "all",
  actQuery: "",
  actPnu: "",
  ordOpen: "",
  ordCtx: null,
  ordSearchQ: "",
  unit: loadAreaUnit(),
  zoom: 16,
  layers: { recommend: true, trade: true, listing: true },
  typeFilter: "전체",
  search: "",
  customParcel: null,
  lastLookup: null,            /* [2026.12.28.1] 마지막 /api/lookup 응답 — 분석 리포트가 재조회 없이 재사용 */
  officeSettings: null,        /* [2026.12.28.1] 분석 리포트 표지·사무소 정보용 (api/manager/settings) */
  officeSettingsLoaded: false,
  jibunOn: true,
  composing: false
};

function fmtOfficial(val, wonVal) {
  if (wonVal && wonVal > 0) {
    if (isPyeongUnit()) return `${Math.round(wonVal * PYEONG_SQM).toLocaleString()}원/평`;
    return `${wonVal.toLocaleString()}원/㎡`;
  }
  if (!val || val <= 0) return "토지이음 확인";
  if (isPyeongUnit()) return `${Math.round(val * PYEONG_SQM).toLocaleString()}만원/평`;
  return `${val.toLocaleString()}만원/㎡`;
}

function fmtKoreanWonMan(man) {
  if (!man || isNaN(man)) return "-";
  const eok = Math.floor(man / 10000);
  const rem = Math.round(man % 10000);
  if (eok > 0 && rem > 0) return `${eok}억 ${rem.toLocaleString()}만원`;
  if (eok > 0) return `${eok}억원`;
  return `${rem.toLocaleString()}만원`;
}

function parseTradeItem(t) {
  const rawAmt = String(t.deal_amount || "");
  const areaSqm = Number(t.area || 0);
  let amountText = rawAmt;
  let unitManPy = 0;
  const jibun = t.jibun || "";

  if (t.deal_ym === "직방") {
    const mAvg = rawAmt.match(/평균\s*([\d,]+)만/);
    const mUnit = rawAmt.match(/3\.3㎡당\s*([\d,]+)만/);
    if (mAvg) amountText = fmtKoreanWonMan(Number(mAvg[1].replace(/,/g, "")));
    if (mUnit) unitManPy = Number(mUnit[1].replace(/,/g, ""));
    /* [2027.01.02.2] .89 1번 — 단지 시세 거리 라벨이 `반경 416m`/`반경 0.6km` 둘 다 올 수 있어 m·km 모두 읽는다 */
    const mRadius = String(t.umd_nm || "").match(/^반경\s*([\d.]+)\s*(km|m)/);
    const distNum = mRadius ? (mRadius[2] === "km" ? Math.round(Number(mRadius[1]) * 1000) : Math.round(Number(mRadius[1]))) : 999999;
    return {
      title: t.name || t.umd_nm || "주변 단지",
      name: t.name || t.umd_nm || "주변 단지",
      jibun: "",
      umd: "",
      floor: "",
      masked: false,
      distText: distNum < 1000 ? `${distNum}m` : (t.umd_nm || ""),
      distNum,
      amountText,
      unitManPy,
      amountMan: 0,
      dealYm: "",
      source: t.source || "",
      areaSqm: 0,
      kind: t.kind || "아파트",
      dealType: t.deal_type || t.trade_type || t.dealType || "매매",
      dateText: "최근 실거래 평균",
      dateSort: "999999",
      /* [2027.01.01.21] .87 1번 — 단지 시세 요약도 단지 대표 좌표(lat·lng) 유지 → 번호 핀 연결 */
      lat: (t.lat !== undefined && t.lat !== null && Number.isFinite(Number(t.lat)) && Number(t.lat) !== 0) ? Number(t.lat) : null,
      lng: (t.lng !== undefined && t.lng !== null && Number.isFinite(Number(t.lng)) && Number(t.lng) !== 0) ? Number(t.lng) : null,
    };
  }

  const manVal = Number(rawAmt.replace(/[^\d]/g, "")) || 0;
  const _dealTypeRaw = t.deal_type || t.trade_type || t.dealType || "매매";
  const _rentMan = Number(t.rent_man || 0);
  amountText = fmtKoreanWonMan(manVal);
  if (_dealTypeRaw === "월세" && _rentMan > 0) {
    amountText = `보증금 ${fmtKoreanWonMan(manVal)} / 월 ${_rentMan.toLocaleString()}만원`;
  } else if (manVal > 0 && areaSqm > 0) {
    unitManPy = Math.round(manVal / (areaSqm / PYEONG_SQM));
  }
  if (Number(t.unit_man_py) > 0) unitManPy = Number(t.unit_man_py);
  const ym = String(t.deal_ym || "");
  const dd = String(t.deal_day || "").padStart(2, "0");
  const dateText = ym.length === 6 ? `${ym.slice(0, 4)}-${ym.slice(4, 6)}${t.deal_day ? `-${dd}` : ""}` : ym;
  const title = t.jibun ? `${t.umd_nm || ""} ${t.jibun}${t.name ? ` · ${t.name}` : ""}`.trim() : (t.name || t.umd_nm || "-");
  const mDist = String(t.umd_nm || "").match(/^반경\s*([\d.]+)\s*(km|m)/);
  /* [2027.01.02.2] .89 1번 — 서버가 실제 거리(dist_m)를 주면 그 값을 우선 쓴다(지번 제목 거래도 거리 정확히). */
  const _dmRaw = Number(t.dist_m);
  const _hasDm = Number.isFinite(_dmRaw) && _dmRaw > 0;
  let distNum = _hasDm ? Math.round(_dmRaw) : 500;
  if (!_hasDm && mDist) {
    distNum = mDist[2] === "km" ? Math.round(parseFloat(mDist[1]) * 1000) : Math.round(parseFloat(mDist[1]));
  }
  const _distText = _hasDm ? (distNum < 1000 ? `${distNum}m` : `${(distNum / 1000).toFixed(1)}km`) : (t.umd_nm || "인근");
  return {
    title,
    name: t.name || t.umd_nm || "-",
    jibun,
    umd: t.umd_nm || "",
    floor: t.floor || "",
    masked: jibun.indexOf("*") !== -1,
    distText: _distText,
    distNum,
    amountText,
    unitManPy,
    /* [2026.12.28.7] 최근 실거래 → 현재 추정시세 비교용 숫자 필드(표시 문구는 기존 그대로) */
    amountMan: manVal,
    dealYm: ym,
    source: t.source || "",
    areaSqm,
    areaLabel: t.area_label || "",
    areaQual: areaBasisLabel(t.kind, t.area_label),
    kind: t.kind || "실거래",
    dealType: t.deal_type || t.trade_type || t.dealType || "매매",
    dateText,
    dateSort: `${ym}${dd}`,
    prevBuilding: !!t.prev_building,
    prevKind: t.prev_kind || "",
    refLabel: t.ref_label || "",
    refKind: t.ref_kind || "",
    lat: (t.lat !== undefined && t.lat !== null && Number.isFinite(Number(t.lat)) && Number(t.lat) !== 0) ? Number(t.lat) : null,
    lng: (t.lng !== undefined && t.lng !== null && Number.isFinite(Number(t.lng)) && Number(t.lng) !== 0) ? Number(t.lng) : null,
  };
}

/* ══ [2027.01.01.21] .87 1번 — 거래/매물 좌표 판정·단지명 좌표 보강 단일 헬퍼(유사거래·실거래·매물 탭 공용)
   · [2027.01.02.1] .88 2번 — `사직동 590-3 · 사직2차삼정그린코아`처럼 지번이 붙은 제목에서 `·` 뒤 순수 단지명을 뽑아
     공백 제거·정규화(글자 구성 일치 포함)로 같은 단지 좌표를 잇는다.
   · 지번이 가려진(`9*`·`1**`) 거래만 `위치 비공개` 표시를 남긴다. */
function tradeHasCoord(it) {
  const la = Number(it && it.lat), ln = Number(it && it.lng);
  return Number.isFinite(la) && Number.isFinite(ln) && la !== 0 && ln !== 0;
}
function tradeNormName(s) {
  return String(s || "").replace(/\([^()]*\)/g, "").replace(/[\s·.,\-\[\]()]/g, "").trim();
}
function tradeNameKeys(it) {
  const out = [];
  const push = k => { if (k && out.indexOf(k) < 0) out.push(k); };
  [it && it.name, it && it.title].forEach(raw => {
    let s = String(raw || "").trim();
    if (!s) return;
    if (s.indexOf("·") >= 0) s = s.split("·").pop().trim();
    const k = tradeNormName(s);
    push(k);
    const m = k.match(/^[가-힣]+(?:동|읍|면|리)(?:산)?\d+(?:-\d+)?/);
    if (m && m[0].length < k.length) push(k.slice(m[0].length));
  });
  return out;
}
function tradeNameKey(it) {
  const ks = tradeNameKeys(it);
  return ks.length ? ks[0] : "";
}
function tradeAnagramKey(k) {
  return String(k || "").split("").sort().join("");
}
/* [2027.01.02.1] .88 2번 — 좌표가 없을 때 표시: 지번이 가려진(`9*`·`1**`) 거래만 `위치 비공개`, 전체 지번 거래는 표시를 두지 않는다 */
function tradeNoCoordBadgeHtml(it) {
  if (!it || !it.masked) return "";
  return `<span style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:5px;background:var(--surface-alt);border:1px solid var(--border);color:var(--ink-muted);font-size: var(--fs-badge);font-weight:700;flex-shrink:0;">위치 비공개</span>`;
}
function backfillTradeCoords(items) {
  const coord = {}, coordAn = {};
  (items || []).forEach(it => {
    if (!it || !tradeHasCoord(it)) return;
    const c = [Number(it.lat), Number(it.lng)];
    tradeNameKeys(it).forEach(k => {
      if (!coord[k]) coord[k] = c;
      const ak = tradeAnagramKey(k);
      if (!coordAn[ak]) coordAn[ak] = c;
    });
  });
  const keys = Object.keys(coord);
  return (items || []).map(it => {
    if (!it || tradeHasCoord(it)) return it;
    for (const k of tradeNameKeys(it)) {
      let hit = coord[k] || coordAn[tradeAnagramKey(k)];
      if (!hit && k.length >= 2) {
        const sub = keys.filter(ck => ck.length >= 2 && (k.indexOf(ck) >= 0 || ck.indexOf(k) >= 0));
        if (sub.length) {
          const cs = sub.map(ck => coord[ck]);
          const same = cs.every(c => c[0] === cs[0][0] && c[1] === cs[0][1]);
          if (same) hit = cs[0];
        }
      }
      if (hit) return Object.assign({}, it, { lat: hit[0], lng: hit[1] });
    }
    return it;
  });
}

function parseListingItem(l) {
  const man = Number(l.amount || 0);
  const tt = l.tradeType || "";
  let priceText = "";
  if (tt === "매매") priceText = `매매 ${fmtKoreanWonMan(man)}`;
  else if (tt === "월세") priceText = `보증금 ${fmtKoreanWonMan(man)} / 월 ${Number(l.rent || 0).toLocaleString()}만원`;
  else if (tt === "전세") priceText = `전세 ${fmtKoreanWonMan(man)}`;
  else priceText = fmtKoreanWonMan(man);
  const rawUrl = String(l.url || "");
  const url = /^https:\/\/(www\.)?zigbang\.com\//.test(rawUrl) ? rawUrl : "";
  return {
    title: l.title || "",
    name: l.name || "",
    kind: l.kind || "매물",
    badge: l.badge || "",
    tradeType: tt,
    priceText,
    /* [2027.01.01.10] .76 — 상가 매매·전세 표본의 평당 단가 계산용 숫자(만원) — 표시 문구는 기존 priceText 그대로 */
    amountMan: man,
    rentMan: Number(l.rent || 0),
    areaM2: Number(l.areaM2 || 0),
    supplyM2: Number(l.supplyM2 || 0),
    floor: l.floor || "",
    dong: l.dong || "",
    unitNo: l.unitNo || "",
    pyeong: l.pyeong || "",
    agentCount: Number(l.agentCount || 0),
    premium: Number(l.premium || 0),
    biz: l.biz || "",
    source: l.source || "직방",
    dateText: l.dateText || "",
    distM: Number(l.dist_m || 0),
    // [2026.12.27.8] 매물 탭 지도 번호 핀용 좌표 (zigbang.py가 lat·lng·dist_m을 내려준다)
    lat: (l.lat !== undefined && l.lat !== null && Number.isFinite(Number(l.lat)) && Number(l.lat) !== 0) ? Number(l.lat) : null,
    lng: (l.lng !== undefined && l.lng !== null && Number.isFinite(Number(l.lng)) && Number(l.lng) !== 0) ? Number(l.lng) : null,
    url,
  };
}

function fmtTradeLine(t) {
  if (!t) return "";
  if (t.summary) return t.summary;
  const ym = t.deal_ym ? `${t.deal_ym.slice(0,4)}.${t.deal_ym.slice(4,6)}.${String(t.deal_day||"").padStart(2,"0")}` : "";
  const flr = t.floor ? ` ${t.floor}층` : "";
  const ar = t.area ? ` ${areaBasisLabel(t.kind, t.area_label)} ${fmtArea(t.area)}` : "";
  const jb = t.jibun ? ` ${t.jibun}` : "";
  return `[${t.kind}] ${t.name}${jb}${ar}${flr} · ${t.deal_amount}만원 (${ym})`;
}

function applyTradeData(p, data) {
  if (!p || !data || !data.ok) return;
  p.propKind = data.prop_kind || "";
  /* [2026.12.28.2] 유형 판별 근거(주용도 · 층별 면적 비율 · 지목)를 API에서 그대로 받아 안내 팝업에 노출 */
  p.propKindBasis = data.prop_kind_basis || (data.trades_meta && data.trades_meta.basis) || "";
  /* [2026.12.27.3] 건축물대장(building) 유무 — 나대지 판별·건물 탭 적정 추정치 이중 차단용 */
  if (Object.prototype.hasOwnProperty.call(data, "building")) p.hasBuilding = !!data.building;
  /* [2026.12.28.5] 건축물대장 요약본(구조·건축면적·건폐율·용적률·세대수 등)에 쓰는 원본 필드 보관 */
  if (data.building !== undefined) p.building = data.building || null;
  p.tradesMeta = data.trades_meta || null;
  p.similarMeta = data.similar_meta || null;
  p.listingMeta = data.listing_meta || null;
  if (data.shop_house !== undefined) p.shopHouse = data.shop_house || null;
  if (data.apt_commercial !== undefined) p.aptCommercial = data.apt_commercial || null;
  if (data.exclusive_parts !== undefined) p.exclusiveParts = data.exclusive_parts || null;
  if (data.dong_data !== undefined) p.dongData = data.dong_data || null;
  if (data.feasibility_excluded !== undefined) p.feasibilityExcluded = data.feasibility_excluded || null;
  if (data.floor_rent !== undefined) p.floorRent = data.floor_rent;
  if (data.valuation) p.valuation = data.valuation;
  /* [2026.12.29.8] 외부 실거래 타임아웃으로 비교사례 일부가 빠진 부분 응답 — 추정시세 보류 카드 · SWR 미저장 */
  p.partialBlocked = !!data.partial_blocked;
  p.partialSources = Array.isArray(data.partial_sources) ? data.partial_sources.slice() : [];
  if (data.rent_market !== undefined) p.rentMarket = data.rent_market;
  if (data.building_history !== undefined) p.buildingHistory = data.building_history;
  /* [2027.01.02.8] .95 2번 — 건물 기준시가(시가표준액 참고) 추정·연도별 추이(서버 계산) */
  if (data.bldg_std !== undefined) p.bldgStd = data.bldg_std || null;
  const exact = (data.exact_trades || []).map(parseTradeItem);
  p.exactTradeItems = exact;
  p.nearbyItems = (data.nearby_trades || []).map(parseTradeItem);
  p.similarItems = (data.similar_trades || []).map(parseTradeItem);
  p.listingItems = (data.listings || []).map(parseListingItem);
  p.similar = (data.similar_trades || []).map(fmtTradeLine);
  p.deals = (data.exact_trades || []).map(fmtTradeLine);
  if (exact.length) {
    p.priceText = exact[0].amountText;
  } else if (p.tradesMeta && p.tradesMeta.years) {
    p.priceText = `최근 ${p.tradesMeta.years}년 실거래 없음`;
  } else {
    p.priceText = "실거래 내역 없음";
  }
}

const STATIC_TRADE_SPEC = {
  p1: { umd: "사직동", jibun: "98-8", hint: "상가" },
  p2: { umd: "사직동", jibun: "95-1", name: "사직롯데캐슬", hint: "아파트" },
  p3: { umd: "사직동", jibun: "387-1" },
  p4: { umd: "사직동", jibun: "78-4", hint: "상가" },
  p5: { umd: "사직동", hint: "상가" },
  p6: { umd: "사직동", name: "삼익", hint: "아파트" },
  p7: { umd: "사직동", jibun: "411-1" }
};

function ensureStaticTrades(p) {
  if (!p || !p.id || p.id.charAt(0) !== "p" || p.custom) return;
  if (p.tradesLoaded || p.tradesLoading || p.tradesFailed) return;
  const spec = STATIC_TRADE_SPEC[p.id];
  if (!spec) return;
  p.tradesLoading = true;
  const qs = new URLSearchParams();
  qs.set("umd", spec.umd || "");
  if (spec.jibun) qs.set("jibun", spec.jibun);
  if (spec.name) qs.set("name", spec.name);
  if (spec.hint) qs.set("hint", spec.hint);
  if (isFinite(p.lat) && isFinite(p.lng)) {
    qs.set("lat", p.lat);
    qs.set("lng", p.lng);
  }
  fetch(`api/parcel_trades?${qs.toString()}`)
    .then(r => r.json())
    .then(data => {
      if (data && data.ok) {
        applyTradeData(p, data);
        if (data.building !== undefined) applyViolationFields(p, data.building);
        p.tradesLoaded = true;
        const cur = activeParcel();
        if (cur && cur.id === p.id) renderSidebar();
      }
    })
    .catch(() => {
      p.tradesFailed = true;
    })
    .finally(() => {
      p.tradesLoading = false;
    });
}

function project(lat, lng) {
  const minLat = 35.1942, maxLat = 35.2022;
  const minLng = 129.0518, maxLng = 129.0695;
  const scale = 1 + (appState.zoom - 17) * 0.18;
  const cx = 380, cy = 260;
  const rawX = 70 + ((lng - minLng) / (maxLng - minLng)) * 620;
  const rawY = 460 - ((lat - minLat) / (maxLat - minLat)) * 400;
  return {
    x: cx + (rawX - cx) * scale,
    y: cy + (rawY - cy) * scale
  };
}

function layerColor(layer) {
  if (layer === "recommend") return "#2563EB";
  if (layer === "trade") return "#D97706";
  return "#0F766E";
}

function filteredParcels() {
  return PARCELS.filter(p => {
    if (!appState.layers[p.layer]) return false;
    if (appState.typeFilter !== "전체" && p.type !== appState.typeFilter) return false;
    if (appState.search) {
      const q = appState.search.toLowerCase();
      return (p.jibun + p.road + p.type).toLowerCase().includes(q);
    }
    return true;
  });
}

function activeParcel() {
  if (appState.customParcel && appState.selectedId === appState.customParcel.id) {
    return appState.customParcel;
  }
  return PARCELS.find(x => x.id === appState.selectedId) || PARCELS[0];
}

/* [2027.01.01.3] .69 — 정적 데모 카드 선택 단일 헬퍼.
   p1 처럼 실제 주소를 가진 카드(lookupOnSelect)는 정적 데모 데이터를 보여 주지 않고
   상단 조회와 같은 실조회(/api/lookup_stream)로 연다 — 정적 카드와 실조회 숫자가 어긋나지 않게. */
function selectStaticParcel(pid) {
  if (!pid) return;
  const p = PARCELS.find(x => x.id === pid);
  if (p && p.lookupOnSelect) {
    const q = p.jibun;
    const inp = document.getElementById("searchInput");
    if (inp) inp.value = q;
    runAddressLookup(q, false);
    return;
  }
  appState.selectedId = pid;
  renderAll();
}

function buildCustomParcel(query, hint) {
  const clean = query.trim();
  const seed = clean.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const hasArea = /[가-힣]+(?:시|군|구|동|읍|면|리|로|길)/.test(clean);
  const jibun = hasArea ? clean : `부산광역시 동래구 사직동 ${clean}`;
  return {
    id: "custom_" + seed,
    layer: "trade",
    type: "토지",
    jibun,
    road: `${jibun}`,
    naverUrl: `https://map.naver.com/p/search/${encodeURIComponent(jibun)}`,
    eumUrl: "https://www.eum.go.kr/web/ar/lu/luLandDet.jsp",
    lat: hint && isFinite(hint.lat) ? hint.lat : 35.1965,
    lng: hint && isFinite(hint.lng) ? hint.lng : 129.0620,
    tag: `조회 · ${clean}`,
    priceText: "실거래 내역 없음",
    landSqm: 0,
    jimok: "확인 안 됨",
    zone: "확인 안 됨",
    roadCond: "토지이음 확인",
    officialPrice: 0,
    trend: null,
    bldgUse: "건축물대장 없음 (나대지·미등록)",
    approval: "-",
    floors: "-",
    bldgSqm: 0,
    deals: ["실거래 내역 확인 중"],
    similar: [],
    propKind: "",
    feasibilityExcluded: null,
    hasLedger: false,
    vltnBldYn: null,
    exactTradeItems: [],
    nearbyItems: [],
    listingItems: [],
    tradesMeta: null,
    listingMeta: null,
    aptCommercial: null,
    shopHouse: null,
    landOwnership: null,
    roadOwnership: null,
    feasibility: { far: "-", bcr: "-", estFloor: "용도지역 기준 확인 필요", yield: "개별 검토 필요" }
  };
}

function renderMap() {
  const items = filteredParcels();
  const strip = document.getElementById("parcelStrip");
  if (strip) {
    const allStrip = appState.customParcel ? [appState.customParcel, ...items] : items;
    strip.innerHTML = allStrip.map(p => `
      <button type="button" class="parcel-chip ${p.id === appState.selectedId ? "active" : ""}" data-pid="${p.id}">
        ${p.tag}
      </button>
    `).join("");
    strip.querySelectorAll("[data-pid]").forEach(btn => {
      btn.addEventListener("click", () => {
        selectStaticParcel(btn.dataset.pid);
      });
    });
  }

  const p = activeParcel();
  document.getElementById("mapBadgeAddr").textContent = p.jibun;
  updateZoomLabel();

  const parcelChanged = mapView.lastParcelId !== p.id;
  mapView.lastParcelId = p.id;
  if (kakaoState.active) {
    syncKakaoParcel(p, parcelChanged);
    renderKakaoMarkers(p);
  } else if (mapView.mode === "google") {
    updateGoogleFrame();
  } else if (parcelChanged) {
    focusParcelOnLocalMap(p);
  } else {
    renderLocalMap();
  }
}

/* ══ [2026.12.31.8] .54 4번 — 공시지가 추이: 비비맵 고유 디자인 공통 모듈(modules/price_trend_chart.js)에 위임 ══ */
function jigaTrendData(p) {
  p = p || {};
  return { trend: p.trend, labels: p.trendLabels, officialWon: p.officialWon, officialPrice: p.officialPrice,
    officialYm: p.officialYm, landSqm: p.landSqm, eumUrl: p.eumUrl };
}
function renderChart(p) {
  if (!window.PriceTrendChart) return "";
  return window.PriceTrendChart.render(jigaTrendData(p), { pyeong: isPyeongUnit() });
}
function bindJigaChartEvents(p) {
  const host = document.getElementById("landJigaTrend");
  if (!host || !window.PriceTrendChart) return;
  try { window.PriceTrendChart.mount(host, jigaTrendData(p), { pyeong: isPyeongUnit() }); } catch (e) {}
}

function storeFloorLabel(f) {
  const s = String(f == null ? "" : f).trim();
  if (!s) return "층 정보 없음";
  const m = s.match(/^[Bb](\d+)$/);
  if (m) return `지하 ${m[1]}층`;
  if (/^\d+$/.test(s)) return `${s}층`;
  if (s === "지" || s === "지하") return "지하";
  return `${s}층`;
}

function normStoreFloorKey(f) {
  const s = String(f == null ? "" : f).trim().toUpperCase();
  if (!s) return null;
  if (s === "지" || s === "지하") return "B1";
  let m = s.match(/^B\s*(\d+)$/);
  if (m) return `B${parseInt(m[1], 10)}`;
  m = s.match(/^지\s*하?\s*(\d+)(?:\s*층)?$/);
  if (m) return `B${parseInt(m[1], 10)}`;
  m = s.match(/^(\d+)\s*층$/);
  if (m) return String(parseInt(m[1], 10));
  if (/^\d+$/.test(s)) {
    const n = parseInt(s, 10);
    return n >= 100 ? null : String(n);
  }
  return null;
}

function ledgerFloorKey(f) {
  const gb = String((f && f.flrGb) || "").trim();
  const n = Math.abs(parseInt(f && f.flrNo, 10) || 0);
  if (gb === "지하" && n > 0) return `B${n}`;
  if (gb === "지상" && n > 0) return String(n);
  return null;
}

function storeFloorNote(s) {
  const raw = String(s && s.floor != null ? s.floor : "").trim();
  if (!raw) return "층 정보 없음";
  if (!normStoreFloorKey(raw)) return `층 표기 ${raw}`;
  return storeFloorLabel(raw);
}

function ensureStores(p) {
  if (p.stores !== undefined || p._storesLoading) return;
  p._storesLoading = true;
  const q = p.pnu || p.jibun || "";
  fetch(`api/stores?q=${encodeURIComponent(q)}`)
    .then(r => r.json())
    .then(d => {
      p.stores = (d && d.ok && Array.isArray(d.stores)) ? d.stores : [];
      p.storeMeta = { stdrYm: (d && d.store_stdr_ym) || "", source: (d && d.source) || "소상공인시장진흥공단 상가(상권)정보" };
    })
    .catch(() => { p.stores = []; p.storeMeta = null; })
    .finally(() => {
      p._storesLoading = false;
      if (activeParcel() === p && appState.dtab === "building") renderSidebar();
    });
}

function ensureFloors(p) {
  if (p.floorRows !== undefined || p._floorsLoading) return;
  p._floorsLoading = true;
  const q = p.pnu || p.jibun || "";
  fetch(`api/floors?q=${encodeURIComponent(q)}`)
    .then(r => r.json())
    .then(d => {
      p.floorRows = (d && d.ok && Array.isArray(d.floors)) ? d.floors : [];
      p.floorMeta = { fetched: (d && d.fetched) || "", source: (d && d.source) || "국토교통부 건축HUB 건축물대장 층별현황" };
    })
    .catch(() => { p.floorRows = []; p.floorMeta = null; })
    .finally(() => {
      p._floorsLoading = false;
      if (activeParcel() === p && appState.dtab === "building") renderSidebar();
    });
}

function fmtSqm(v) {
  const n = Number(v) || 0;
  if (!n) return "-";
  return fmtArea(n, "-");
}

function storeLineHtml(s) {
  return `<strong>${escapeHtml(s.bizesNm)}</strong>${s.category ? `<span style="font-size: var(--fs-body);color:var(--ink-muted);"> (${escapeHtml(s.category)})</span>` : ""}${s.ho ? `<span style="font-size: var(--fs-body);color:var(--ink-muted);"> · ${escapeHtml(s.ho)}호</span>` : ""}`;
}

function floorSortRank(raw) {
  const s = String(raw == null ? "" : raw).trim().toUpperCase();
  if (!s) return -9999;
  let m;
  if ((m = s.match(/^(?:옥탑|PH|RF|R|옥)\s*(\d*)/))) {
    return 10000 + (m[1] ? parseInt(m[1], 10) : 1);
  }
  if ((m = s.match(/^B\s*(\d+)/)) || (m = s.match(/^지\s*하?\s*(\d+)/))) {
    return -parseInt(m[1], 10);
  }
  if (s === "지" || s === "지하" || s === "B" || s === "B1F") return -1;
  if ((m = s.match(/(\d+)\s*(?:층|F)?$/)) && !/지/.test(s)) {
    return parseInt(m[1], 10);
  }
  if ((m = s.match(/(\d+)/)) && !/지/.test(s)) {
    return parseInt(m[1], 10);
  }
  return -9999;
}

/* 건물 단면도 — 각 층 행이 곧 단면도의 한 층 칸.
   배경 SVG를 따로 깔지 않고 행(grid) 자체에 외벽·슬래브·창문을 그려
   화면 폭이나 줄바꿈이 달라져도 층선과 내용이 100% 일치한다. */
function bldKindOf(label) {
  const r = floorSortRank(label);
  if (r === 1) return "ground";
  if (r < 0 && r > -9999) return "base";
  return "upper";
}

function bldRowHtml(kind, floorLabel, subLabel, contentHtml) {
  return `<div class="bld-row bld-kind-${kind}">` +
    `<div class="bld-cell"><span class="bld-floor-tag">${escapeHtml(floorLabel)}${subLabel ? `<small>${escapeHtml(subLabel)}</small>` : ""}</span></div>` +
    `<div class="bld-content">${contentHtml}</div>` +
    `</div>`;
}

function buildingFrameHtml(rows) {
  if (!rows || !rows.length) return "";
  const parts = [];
  parts.push(`<div class="bld-roof" aria-hidden="true"><span class="bld-roof-stair"></span><span class="bld-roof-tank"></span><span class="bld-roof-rail"></span><span class="bld-roof-label">옥상 · 파라펫</span></div>`);
  let groundDone = false;
  rows.forEach(r => {
    if (!groundDone && r.kind === "base") {
      parts.push(`<div class="bld-ground" aria-hidden="true"><span>지면</span></div>`);
      groundDone = true;
    }
    parts.push(r.html);
  });
  if (!groundDone) parts.push(`<div class="bld-ground" aria-hidden="true"><span>지면</span></div>`);
  parts.push(`<div class="bld-foundation" aria-hidden="true"></div>`);
  return `<div class="bld-section">${parts.join("")}</div>`;
}

/* ── [2026.12.26.4] 공동주택 층별 현황(호실별 전유부) · 동별 탭 · 반복 층 축약 ── */
function bldRentUnits(p) {
  const v = p.valuation || {};
  const use = (typeof activeValuation === "function" ? activeValuation(p) : null) || (v.ok ? v : (v.fallback || null));
  const rm = p.rentMarket || null;
  const out = { sale: 0, jeonse: 0, monthDep: 0, monthRent: 0, saleTotal: 0, source: {} };
  if (use && Number(use.unit_man_py) > 0) { out.sale = Number(use.unit_man_py); out.saleTotal = Number(use.est_total) || 0; out.source.sale = (use.badge || "추정시세"); }
  if (rm && rm.jeonse && Number(rm.jeonse.unit_man_py) > 0) { out.jeonse = Number(rm.jeonse.unit_man_py); out.source.jeonse = `전·월세 실거래 ${rm.jeonseN || rm.jeonse.n || 0}건`; }
  if (rm && rm.monthly && Number(rm.monthly.rent_man) > 0 && Number(rm.target_area_pyeong) > 0) {
    const py = Number(rm.target_area_pyeong);
    out.monthRent = Math.round((Number(rm.monthly.rent_man) / py) * 10) / 10;
    out.monthDep = Math.round((Number(rm.monthly.deposit_man || 0) / py) * 10) / 10;
    out.source.monthly = `월세 실거래 ${rm.monthlyN || rm.monthly.n || 0}건`;
  }
  return out;
}
function fmtManCommaNum(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
function fmtManShort(man) {
  const n = Math.round(Number(man) || 0);
  if (n <= 0) return "-";
  return n >= 10000 ? `${(n / 10000).toFixed(2)}억` : `${n.toLocaleString()}만`;
}
function bldRoomEstimateHtml(p, rooms, mode) {
  const u = bldRentUnits(p);
  const py = Number(rooms || 0) / PYEONG_SQM;
  if (!(py > 0)) return "-";
  if (mode === "sale") {
    if (!(u.sale > 0)) return `<span style="color:var(--ink-muted);">표본 없음</span>`;
    return `${fmtManShort(py * u.sale)}`;
  }
  if (mode === "jeonse") {
    if (!(u.jeonse > 0)) return `<span style="color:var(--ink-muted);">표본 없음</span>`;
    return `${fmtManShort(py * u.jeonse)}`;
  }
  if (!(u.monthRent > 0)) return `<span style="color:var(--ink-muted);">표본 없음</span>`;
  return `보증금 ${fmtManShort(py * u.monthDep)} / 월 ${Math.round(py * u.monthRent).toLocaleString()}만원`;
}
/* 연속으로 같은 구조가 반복되는 층을 '⋯' 한 줄로 축약 */
/* [2027.01.01.8] .74 15번 — 연속 3개 층 이상부터 같은 구조 반복 구간을 각각 접는다(예: 104동 30~33층처럼 3호씩 같은 구조가 반복되는 꼬리 구간도 누락 없이).
   · 동별 현황 · 호실별 시세 단면도 모두 이 공통 헬퍼를 그대로 쓴다. 위·아래 경계층만 남기고 가운데 N개 층을 `… 중간 N개 층 생략 · 같은 구조 반복`으로. */
function collapseFloorRows(rows, sigOf, minRun) {
  const min = minRun || 3;
  const sigF = typeof sigOf === "function" ? sigOf : (r => String(r && (r.sig != null ? r.sig : r.html) || ""));
  const out = [];
  let i = 0;
  while (i < rows.length) {
    const sig = sigF(rows[i]);
    let j = i + 1;
    while (j < rows.length && sigF(rows[j]) === sig) j++;
    const run = j - i;
    if (run >= min) {
      out.push(rows[i]);
      out.push({ kind: "mid", html: `<div class="bld-row bld-kind-upper bld-more-row"><div class="bld-cell"><span class="bld-floor-tag" style="font-size: var(--fs-badge);">⋯</span></div><div class="bld-content"><div class="floor-body"><div class="floor-meta" style="margin:0;">중간 ${run - 2}개 층 생략 · 같은 구조 반복 (${escapeHtml(rows[i].sigLabel || "")})</div></div></div></div>` });
      out.push(rows[j - 1]);
      i = j;
    } else {
      for (let k = i; k < j; k++) out.push(rows[k]);
      i = j;
    }
  }
  return out;
}
/* [2026.12.31.3] .49 — 1번: 건물 탭 층별현황 계열 아코디언 제목 옆 ? 풍선도움말 내용 */
function dongFloorSourceBubble(p) {
  const dd = (p && p.dongData) || {};
  const src = dd.source || "국토교통부 건축HUB 건축물대장 표제부·층별개요";
  return `<span class="vh-title">동별 현황 · 층별 단면도 자료 출처</span>`
    + `<span class="vh-row"><span class="vh-k">출처</span> ${escapeHtml(src)} · 건축물대장 전유공용면적(호실)</span>`
    + `<span class="vh-row">· 같은 구조가 반복되는 중간 층은 생략(⋯)했습니다.</span>`;
}
function cohousingFloorSourceBubble(p) {
  const ep = (p && p.exclusiveParts) || null;
  return `<span class="vh-title">층별 현황 · 호실 구조 자료 출처</span>`
    + `<span class="vh-row"><span class="vh-k">출처</span> ${escapeHtml((ep && ep.source) || "국토교통부 건축HUB 건축물대장 전유공용면적")}</span>`
    + `<span class="vh-row">· 호실 면적은 전용·주거공용(공급면적)입니다. 매매·전세·월세 추정시세는 바로 아래 '적정 매매·전세·월세 시세' 섹션에 있습니다.</span>`
    + (ep && ep.note ? `<span class="vh-row">· ${escapeHtml(ep.note)}</span>` : "");
}
function aptShopSourceBubble() {
  return `<span class="vh-title">단지 내 상가 자료 출처</span>`
    + `<span class="vh-row"><span class="vh-k">출처</span> 소상공인시장진흥공단 상가(상권)정보 · 건축물대장 층별현황·전유부</span>`
    + `<span class="vh-row">· 조회 시점에 따라 달라집니다.</span>`;
}
/* [2027.01.01.7] .73 4번 — 위 '동별·층별 현황' 단면도는 호실 구조·공급/전용 면적만 표시한다.
   매매·전세·월세 추정시세는 바로 아래 '적정 매매·전세·월세 시세' 섹션이 전담(중복 표시 제거). */
function roomStructureLineHtml(p, room) {
  const supLbl = fmtSupplyMain(p, room);
  const bits = [];
  if (supLbl) bits.push(`<b>${escapeHtml(supLbl)}</b>`);
  bits.push(`전용 ${fmtSqm(room.exclusive_m2)}`);
  return `<div class="room-line room-line-struct"><span class="rl-main"><strong>${escapeHtml(hoLabel(room.ho))}</strong> ${bits.map(x => `<span class="rl-area">${x}</span>`).join(" ")}</span></div>`;
}
function renderCoHouseFloorsHtml(p) {
  const ep = p.exclusiveParts || null;
  let rooms = (ep && Array.isArray(ep.rooms)) ? ep.rooms.slice() : [];
  // [2026.12.27.12] 전유부에 상가동 호실이 섞여 있으면 주거(아파트 등) 호실만 남긴다
  if (rooms.length) {
    const resRooms = rooms.filter(r => /아파트|공동주택|연립|다세대|오피스텔/.test(String((r && r.use) || "")));
    if (resRooms.length) rooms = resRooms;
  }
  // [2026.12.27.12] exclusiveParts 가 비었거나 대형 단지로 생략됐으면 동별 지연 조회(고친 /api/exclusive_dong)로 시도
  let lazyMsg = "";
  if (!rooms.length) {
    const dd = p.dongData || null;
    const cands = (dd && Array.isArray(dd.dongs)) ? dd.dongs.filter(d => /공동주택|아파트|연립|다세대|오피스텔/.test(String(d.main_purps || ""))) : [];
    const dName = (appState.bldDong && appState.bldDong !== "__shop__") ? appState.bldDong : (cands[0] ? cands[0].name : "");
    if (dName) {
      const rr = unitRoomsFor(p, dName);
      rooms = (rr.rooms || []).slice();
      lazyMsg = rr.errMsg || "";
    }
  }
  if (!rooms.length) {
    // 호실 상세가 없으면 기존 세대수·평균 면적 기준 안내만 표시
    const why = lazyMsg || ((ep && ep.note) ? ep.note : "건축물대장 전유부(호실 명세)가 없어 호실별 금액은 표시하지 않았습니다.");
    return `<div class="lp-note" style="margin-top:0;">${escapeHtml(why)}</div>`;
  }
  const floors = [];
  const byFloor = {};
  rooms.forEach(r => {
    const f = String(r.floor || "층 미상").trim() || "층 미상";
    (byFloor[f] = byFloor[f] || []).push(r);
  });
  Object.keys(byFloor).forEach(f => {
    const rs = byFloor[f].slice().sort((a, b) => String(a.ho).localeCompare(String(b.ho), "ko", { numeric: true }));
    const kind = bldKindOf(f);
    const body = `<div class="floor-body">${rs.map(r => roomStructureLineHtml(p, r)).join("")}</div>`;
    const sig = rs.map(r => `${Math.round(Number(r.exclusive_m2) || 0)}|${roomSupplyInfo(p, r).supply_pyeong}`).join(",");
    const firstSup = rs.map(r => fmtSupplyMain(p, r)).filter(Boolean)[0] || "";
    floors.push({ floor: f, kind, html: bldRowHtml(kind, f, "", body), sig: `${rs.length}|${sig}`, sigLabel: `${rs.length}호 · ${firstSup}` });
  });
  floors.sort((a, b) => floorSortRank(String(b.floor || "")) - floorSortRank(String(a.floor || "")));
  const totEx = rooms.reduce((s, r) => s + (Number(r.exclusive_m2) || 0), 0);
  return `<div class="floor-summary"><span>층별 현황 <strong>${floors.length}개 층 · ${rooms.length}호</strong></span><span>전유 합계 <span class="floor-sum-area">${fmtSqm(totEx)}</span></span></div>
    ${buildingFrameHtml(collapseFloorRows(floors))}`;
}

/* ══ [2027.01.01.21] .87 4번 — 통건물 다동(2동 이상) 단일 출처 헬퍼: 동 목록·동 이름 표기 ══
   위 `동별 현황` 탭 · 아래 `층별현황 · 입점 업체` · 사업성 리모델링 동별 보기가 모두 이 목록(building.dongs)을 쓴다. */
function bldDongList(b) {
  return (b && Array.isArray(b.dongs)) ? b.dongs.filter(d => d && ((Number(d.total_area) || 0) + (Number(d.arch_area) || 0) + (Number(d.grnd_flr) || 0) > 0)) : [];
}
function shortDongLabel(name) { return String(name || "").replace(/^주건축물제/, ""); }

/* ══ [2027.01.01.18] .84 6번 — 통건물 다동(2동 이상) 건물 탭: [전체 합계] · [A동] · [B동] 탭 + 동별 요약 ══
   building.dongs(주건축물 + 부속건축물, 각 동 층별현황 포함)을 그대로 쓴다.
   전체 합계 탭 = 동별 주용도·연면적·건축면적·층수·사용승인일 표 + 합계(건폐율·용적률 합산)
   [2027.01.01.21] .87 4번 — 위 동별 현황은 동 요약만(층별 단면도는 아래 `층별현황 · 입점 업체`가 단일 표시). */
function renderBldDongsSection(p) {
  const b = p && p.building;
  const ds = bldDongList(b);
  if (ds.length < 2) return null;
  const pnu = String(p.pnu || p.jibun || "");
  if (appState.bldGenDongParc !== pnu) { appState.bldGenDong = ""; appState.bldGenDongParc = pnu; }
  const curRaw = String(appState.bldGenDong == null ? "" : appState.bldGenDong);
  const cur = (curRaw !== "" && ds[Number(curRaw)]) ? Number(curRaw) : null;
  const fmtApr = (v) => { const s8 = String(v || "").replace(/\D/g, ""); return s8.length >= 8 ? `${s8.slice(0,4)}.${s8.slice(4,6)}.${s8.slice(6,8)}` : "-"; };
  const fmtM2 = (v) => { const n = Number(v) || 0; return n > 0 ? `${fmtDecimalComma(n, 1)}㎡ (${fmtDecimalComma(n / PYEONG_SQM, 1)}평)` : "-"; };
  const land = Number(p.landSqm) || Number(b.plat_area) || 0;
  const totSum = ds.reduce((s, d) => s + (Number(d.total_area) || 0), 0);
  const archSum = ds.reduce((s, d) => s + (Number(d.arch_area) || 0), 0);
  const totSumF = Number(b.total_area_sum) || totSum;
  const archSumF = Number(b.arch_area_sum) || archSum;
  const tabs = `<div class="bld-dong-tabbar" id="bldGenDongTabbar"><div class="bld-dong-tabs ul-tabs" id="bldGenDongTabs" role="tablist" aria-label="통건물 동별 보기">` +
    `<button type="button" role="tab" aria-selected="${cur == null ? "true" : "false"}" class="ul-tab bld-dong-tab${cur == null ? " on" : ""}" data-bldgendong="">전체 합계</button>` +
    ds.map((d, i) => `<button type="button" role="tab" aria-selected="${cur === i ? "true" : "false"}" class="ul-tab bld-dong-tab${cur === i ? " on" : ""}" data-bldgendong="${i}" title="${escapeHtml([d.main_purps || "", "지상 " + (Number(d.grnd_flr) || 0) + "층", Math.round(Number(d.total_area) || 0) + "㎡"].join(" · "))}">${escapeHtml(d.name || ((i + 1) + "동"))}</button>`).join("") +
    `</div></div>`;
  let inner = "";
  if (cur == null) {
    const rows = ds.map((d, i) => {
      const flTxt = `지상 ${Number(d.grnd_flr) || 0}층${(Number(d.ugrnd_flr) || 0) > 0 ? ` / 지하 ${Number(d.ugrnd_flr)}층` : ""}`;
      return `<tr data-bldgendong-row="${i}"><td><b>${escapeHtml(d.name || ((i + 1) + "동"))}</b>${d.main_annex === "부속건축물" ? " <small>(부속)</small>" : ""}</td><td>${escapeHtml(d.main_purps || "-")}${d.etc_purps ? `<br><small>${escapeHtml(d.etc_purps)}</small>` : ""}</td><td class="r">${fmtM2(d.total_area)}</td><td class="r">${fmtM2(d.arch_area)}</td><td class="r">${flTxt}</td><td>${fmtApr(d.use_apr_day)}</td></tr>`;
    }).join("");
    const bcrTxt = land > 0 ? fmtDecimalComma(archSumF / land * 100, 1) + "%" : "-";
    const farTxt = land > 0 ? fmtDecimalComma(totSumF / land * 100, 1) + "%" : "-";
    const sumRow = `<tr class="total"><td><b>합계 (${ds.length}동)</b></td><td>-</td><td class="r">${fmtM2(totSumF)}</td><td class="r">${fmtM2(archSumF)}</td><td class="r">건폐율 ${bcrTxt} · 용적률 ${farTxt}</td><td>-</td></tr>`;
    inner = `<div class="floor-summary"><span>통건물 <strong>${ds.length}동</strong> · 합계 건폐율 ${bcrTxt} · 용적률 ${farTxt}${land > 0 ? ` <small>(대지 ${fmtDecimalComma(land, 1)}㎡)</small>` : ""}</span><span>연면적 합계 <span class="floor-sum-area">${fmtM2(totSumF)}</span></span></div>` +
      `<div class="bld-dong-table-wrap"><table class="bld-dong-table"><thead><tr><th>동</th><th>주용도</th><th class="r">연면적</th><th class="r">건축면적</th><th class="r">층수·합산 비율</th><th>사용승인일</th></tr></thead><tbody>${rows}${sumRow}</tbody></table></div>`;
  } else {
    const d = ds[cur];
    const flrs = (Array.isArray(d.floors) ? d.floors : []).filter(f => f && Number(f.area) > 0);
    const flTxt = `지상 ${Number(d.grnd_flr) || 0}층${(Number(d.ugrnd_flr) || 0) > 0 ? ` / 지하 ${Number(d.ugrnd_flr)}층` : ""}`;
    /*  .87 4번 — 층별 단면도는 아래 `층별현황 · 입점 업체`가 같은 동 선택으로 그린다(위·아래 중복 표시 제거) */
    inner = `<div class="kv-grid">
      <div><div class="kv-label">동</div><div class="kv-val">${escapeHtml(d.name || "")}${d.main_annex ? ` · ${escapeHtml(d.main_annex)}` : ""}</div></div>
      <div><div class="kv-label">주용도</div><div class="kv-val">${escapeHtml(d.main_purps || "-")}${d.etc_purps ? ` <small>(${escapeHtml(d.etc_purps)})</small>` : ""}</div></div>
      <div><div class="kv-label">연면적</div><div class="kv-val">${fmtM2(d.total_area)}</div></div>
      <div><div class="kv-label">건축면적</div><div class="kv-val">${fmtM2(d.arch_area)}</div></div>
      <div><div class="kv-label">층수</div><div class="kv-val">${flTxt}</div></div>
      <div><div class="kv-label">사용승인일</div><div class="kv-val">${fmtApr(d.use_apr_day)}</div></div>
    </div>` + (flrs.length ? `<div class="floor-summary"><span>${escapeHtml(d.name || "")} <strong>${flrs.length}개 층</strong> · 아래 층별현황 · 입점 업체에서 층별 단면도 보기</span></div>` : `<div class="lp-note">${escapeHtml(d.name || "")} 층별현황이 없습니다.</div>`);
  }
  return { title: `동별 현황 (통건물 ${ds.length}동)${helpTipHtml(`<span class="vh-title">통건물 다동 현황</span><span class="vh-row">· 건축물대장 표제부(주건축물 + 부속건축물) ${ds.length}동 전체를 동별로 보여 줍니다.</span><span class="vh-row">· 합계 건폐율·용적률 = 모든 동 건축면적·연면적 합계 ÷ 대지면적</span>`, "통건물 동별 현황 자료 출처 보기")}`, body: tabs + inner };
}

function renderDongFloorsHtml(p, dongName) {
  const dd = p.dongData || {};
  const meta = (dd.dongs || []).find(d => d.name === dongName) || {};
  const rows = ((dd.floors_by_dong || {})[dongName] || []).slice();
  /* [2026.12.27.1] 동별 현황도 층 합계 대신 호실별 — 전유부를 동별로 지연 조회한다
     [2027.01.01.7] .73 4번 — 호실 구조·공급/전용 면적만 표시(추정가는 아래 적정 시세 섹션 전담) */
  const rr = unitRoomsFor(p, dongName);
  const rooms = rr.rooms || [];
  const metaTxt = `${escapeHtml(dongName)}${meta.main_purps ? ` · ${escapeHtml(meta.main_purps)}` : ""}${meta.grnd_flr ? ` · 지상 ${escapeHtml(String(meta.grnd_flr))}층` : ""}${meta.ugrnd_flr ? ` / 지하 ${escapeHtml(String(meta.ugrnd_flr))}층` : ""}`;
  if (rooms.length) {
    const byRoomFloor = {};
    rooms.forEach(r => { const k = String(r.floor || "층 미상").trim() || "층 미상"; (byRoomFloor[k] = byRoomFloor[k] || []).push(r); });
    const fls = Object.keys(byRoomFloor).sort((a, b) => floorSortRank(b) - floorSortRank(a)).map(f => {
      const rs = byRoomFloor[f].slice().sort((a, b) => String(a.ho).localeCompare(String(b.ho), "ko", { numeric: true }));
      const kind = bldKindOf(f);
      const body = `<div class="floor-body">${rs.map(r => roomStructureLineHtml(p, r)).join("")}</div>`;
      const sig = rs.map(r => `${Math.round(Number(r.exclusive_m2) || 0)}|${roomSupplyInfo(p, r).supply_pyeong}`).join(",");
      const firstSup = rs.map(r => fmtSupplyMain(p, r)).filter(Boolean)[0] || "";
      return { floor: f, kind, html: bldRowHtml(kind, f, "", body), sig: `${rs.length}|${sig}`, sigLabel: `${rs.length}호 · ${firstSup}` };
    });
    const total = rooms.reduce((s, r) => s + (Number(r.exclusive_m2) || 0), 0);
    const summary = `<div class="floor-summary"><span>${metaTxt} <strong>${fls.length}개 층 · ${rooms.length}호</strong></span><span>전유 합계 <span class="floor-sum-area">${fmtSqm(total)}</span></span></div>`;
    return `${summary}${buildingFrameHtml(collapseFloorRows(fls))}`;
  }
  if (!rows.length) return `<div class="lp-note">${escapeHtml(rr.errMsg || `${dongName} 층별개요 정보가 없습니다.`)}</div>`;
  // 호실 전유부를 아직 못 불러온 경우: 기존 층별개요(용도·면적) 표시
  const byFloor = {};
  rows.forEach(r => { const k = r.floor || "-"; (byFloor[k] = byFloor[k] || []).push(r); });
  const fls = Object.keys(byFloor).sort((a, b) => floorSortRank(b) - floorSortRank(a)).map(f => {
    const rs = byFloor[f];
    const tot = rs.reduce((s, r) => s + (Number(r.area) || 0), 0);
    const uses = Array.from(new Set(rs.map(r => r.use || "용도 미상"))).join(" · ");
    const kind = bldKindOf(f);
    const body = `<div class="floor-body">
      ${rs.map(r => `<div class="floor-use">${escapeHtml(r.use || "용도 미상")} <span class="floor-area">· 층 면적 ${fmtSqm(r.area)}</span>${r.etc ? `<div class="floor-meta" style="display:inline;margin-left:4px;">${escapeHtml(r.etc)}</div>` : ""}</div>`).join("")}
    </div>`;
    return {
      floor: f, kind, html: bldRowHtml(kind, f, "", body),
      sig: `${uses}|${rs.map(r => Math.round(Number(r.area) || 0)).join(",")}`,
      sigLabel: `${uses} · 층 면적 ${fmtSqm(tot)}`,
    };
  });
  const total = fls.reduce((s, r) => s + (byFloor[r.floor] || []).reduce((a, b) => a + (Number(b.area) || 0), 0), 0);
  const summary = `<div class="floor-summary"><span>${metaTxt} <strong>${fls.length}개 층</strong></span><span>층별 면적 합계 <span class="floor-sum-area">${fmtSqm(total)}</span></span></div>`;
  return `${summary}${rr.errMsg ? `<div class="lp-note" style="margin-top:0;">${escapeHtml(rr.errMsg)}</div>` : ""}${buildingFrameHtml(collapseFloorRows(fls))}`;
}

/* [2026.12.26.5] 상가동 전유부(호실) 지연 조회 — 대형 단지 전체 전유부(7천 행)는 건너뛰고 상가동만 dongNm 필터로 따로 불러온다 */
const SHOP_EXCL = { data: {}, loading: {}, err: {}, tried: {}, fail: {} };
function shopDongCandidates(p) {
  const dd = (p && p.dongData) || {};
  const out = [];
  (dd.dongs || []).forEach(d => {
    const mp = String((d && d.main_purps) || "");
    if (!mp || /공동주택|아파트|연립|다세대|오피스텔/.test(mp)) return;
    const fl = ((dd.floors_by_dong || {})[d.name] || []);
    if (!fl.length) return;
    out.push(d);
  });
  return out;
}
function shopExclCacheKey(p, dongName) {
  const pnu = (p && (p.pnu || p.storePnu)) || "";
  const raw = String(dongName || "").replace(/동\s*$/, "").trim();
  return pnu + "|" + raw;
}
function ensureShopExcl(p, dongName) {
  const pnu = (p && (p.pnu || p.storePnu)) || "";
  const raw = String(dongName || "").replace(/동\s*$/, "").trim();
  if (!pnu || !raw) return null;
  const key = shopExclCacheKey(p, dongName);
  if (SHOP_EXCL.data[key]) return SHOP_EXCL.data[key];
  if (SHOP_EXCL.loading[key] || SHOP_EXCL.tried[key]) return null;
  SHOP_EXCL.loading[key] = true;
  fetch(`api/exclusive_dong?pnu=${encodeURIComponent(pnu)}&dong=${encodeURIComponent(raw)}`)
    .then(r => r.json())
    .then(data => {
      SHOP_EXCL.loading[key] = false;
      SHOP_EXCL.tried[key] = true;
      if (data && data.available && Array.isArray(data.rooms) && data.rooms.length) {
        SHOP_EXCL.data[key] = data;
        SHOP_EXCL.err[key] = "";
      } else {
        SHOP_EXCL.err[key] = (data && (data.note || data.error)) || "상가동 호실 정보가 없습니다.";
      }
      if (typeof renderSidebar === "function" && appState.customParcel && (appState.customParcel === p || appState.selectedId === p.id)) renderSidebar();
    })
    .catch(() => {
      /* [2026.12.27.1] 일시적 네트워크 오류(배포 중 재시작 등)로 실패하면 영구 '없음'으로 굳히지 않고 자동 재시도 */
      SHOP_EXCL.loading[key] = false;
      SHOP_EXCL.err[key] = "네트워크 오류로 상가동 호실 정보를 불러오지 못했습니다.";
      const n = (SHOP_EXCL.fail[key] = (SHOP_EXCL.fail[key] || 0) + 1);
      SHOP_EXCL.tried[key] = true;
      if (n <= 2) {
        setTimeout(() => {
          SHOP_EXCL.tried[key] = false;
          if (typeof renderSidebar === "function" && appState.customParcel && (appState.customParcel === p || appState.selectedId === p.id)) renderSidebar();
        }, 900 * n);
      }
    });
  return null;
}
/* [2026.12.27.2] 상가동 층 → 호실 선택 드롭다운 — 단지 내 상가 탭에서도 호실을 골라 면적·같은 층 임대 시세를 본다 */
function shopRoomPickerState(p, dongName) {
  const pnu = (p && (p.pnu || p.storePnu)) || "";
  const key = pnu + "|" + String(dongName || "");
  if (!appState.shopRoomSel) appState.shopRoomSel = {};
  const cur = appState.shopRoomSel[key] || {};
  const rr = unitRoomsFor(p, dongName);
  const rooms = rr.rooms || [];
  const floors = [];
  rooms.forEach(r => { const f = String((r && r.floor) || "").trim(); if (f && floors.indexOf(f) === -1) floors.push(f); });
  floors.sort((a, b) => floorSortRank(b) - floorSortRank(a));
  const selFloor = floors.indexOf(cur.floor) >= 0 ? cur.floor : "";
  const floorRooms = selFloor ? rooms.filter(r => String((r && r.floor) || "").trim() === selFloor).slice().sort((a, b) => String(a.ho).localeCompare(String(b.ho), "ko", { numeric: true })) : [];
  const selHo = floorRooms.some(r => String(r.ho) === String(cur.ho)) ? String(cur.ho) : "";
  const selRoom = selHo ? (floorRooms.find(r => String(r.ho) === selHo) || null) : null;
  return { key, rooms, floors, selFloor, floorRooms, selHo, selRoom, loading: rr.loading, errMsg: rr.errMsg };
}
function shopFloorRentGroup(floor) {
  const s = String(floor || "").trim();
  if (!s) return "";
  if (/지하|^B\d|^B1/i.test(s)) return "지하";
  const m = s.match(/(\d+)/);
  if (!m) return "";
  const n = Number(m[1]);
  if (n <= 1) return "1층";
  if (n === 2) return "2층";
  return "3층이상";
}
/* [2027.01.01.7] .73 6번 — 상가 호실 시세 패널: 아파트 동 '적정 매매·전세·월세 시세'와 같은 .apt-room-est 컴포넌트를 재사용 */
function shopFloorRentRow(p, floor) {
  const fr = p.floorRent || ((p.aptCommercial && p.aptCommercial.floor_rent) || null);
  if (!fr || !Array.isArray(fr.rows)) return { fr: null, row: null };
  const grp = shopFloorRentGroup(floor);
  const row = fr.rows.find(x => x && (x.floor === grp || x.label === grp || x.floor === String(floor || ""))) || null;
  return { fr: fr, row: row };
}
/* ══ [2027.01.01.15] .81 1번 — 상가 월세 탭 호실별 전용면적 반영 단일 헬퍼(단면도 .rl-est · 상단 선택 호실 카드 공용) ══
   · 층별 임대 호가(floor_rent)의 평당 단가(depositPerPyeong·rentPerPyeong·premiumPerPyeong) × 호실 전유면적(exclusive_m2)으로 호실별 값을 낸다.
     (예전에는 층 전체 면적으로 낸 estDeposit·estRent 를 그대로 보여 101호(9.6평)와 209호(29.3평)가 같은 금액으로 복붙됐다.)
   · 평당 단가가 없는 응답은 층 대표 면적(areaM2) 대비 호실 면적 비율로 비례 보정한다.
   · 호실 전용면적이 없으면 숫자를 만들지 않고 `면적 없음`, 표본이 없으면 `표본 없음`을 정직하게 돌려준다. */
function shopFloorRentForRoom(p, room) {
  const q = shopFloorRentRow(p, room && room.floor);
  if (!q.fr) return { ok: false, status: "noinfo", text: "상가층 임대 호가 정보 없음" };
  const row = q.row;
  if (!row || row.noSample) return { ok: false, status: "nosample", text: "표본 없음" };
  const m2 = Number(room && room.exclusive_m2) || 0;
  if (!(m2 > 0)) return { ok: false, status: "noarea", text: "면적 없음" };
  const py = m2 / PYEONG_SQM;
  const depPy = Number(row.depositPerPyeong) || 0;
  const rentPy = Number(row.rentPerPyeong) || 0;
  const premPy = (row.premiumPerPyeong === null || row.premiumPerPyeong === undefined) ? null : Number(row.premiumPerPyeong);
  const premFallback = (row.estPremium === null || row.estPremium === undefined) ? null : Number(row.estPremium);
  let dep = 0, rent = 0, prem = null, basis = "";
  if (depPy > 0 || rentPy > 0) {
    /* ① 평당 보증금·월세 단가 × 호실 전용면적 */
    dep = Math.round(depPy * py);
    rent = Math.round(rentPy * py);
    prem = (premPy != null && premPy > 0) ? Math.round(premPy * py) : premFallback;
    basis = "평당 단가";
  } else {
    /* ② 평당 단가가 없으면 층 대표 면적(areaM2) 대비 호실 전용면적 비율로 비례 보정 */
    const refM2 = Number(row.areaM2) || 0;
    const estDep = Number(row.estDeposit) || 0, estRent = Number(row.estRent) || 0;
    if (!(refM2 > 0) || !(estDep > 0 || estRent > 0)) return { ok: false, status: "noarea", text: "면적 없음" };
    const f = m2 / refM2;
    dep = Math.round(estDep * f);
    rent = Math.round(estRent * f);
    prem = (premFallback === null) ? null : Math.round(premFallback * f);
    basis = "층 면적 비례";
  }
  return { ok: true, status: "ok", py: py, m2: m2, deposit: dep, rent: rent, premium: prem, basis: basis,
    text: `보증금 ${frFmtMan(dep)} / 월 ${Number(rent).toLocaleString()}만원` };
}
/* ══ [2027.01.01.10] .76 — 상가 시세 섹션 3탭(매매 · 전세 · 월세) 공통 헬퍼 ══
   · 아파트 동 `적정 매매 · 전세 · 월세 시세`(aptRentTabs)와 같은 탭 마크업·상태 헬퍼를 그대로 쓴다(rentModeTabsHtml · rentModeTabState).
   · 표본은 실데이터만 — 매매 = 이 필지 상가 실거래(국토부 상업·업무) → 직방 매매 호가 / 전세 = 직방 전세 호가 / 월세 = 층별 임대 호가(기존).
     표본이 없으면 숫자를 만들지 않고 `표본 없음`으로 정직하게 안내한다. */
const RENT_MODE_ORDER = ["sale", "jeonse", "monthly"];
const RENT_MODE_LABELS = {
  apt: { sale: "💰 매매(추정시세)", jeonse: "🔑 전세", monthly: "🔑 월세" },
  shop: { sale: "💰 매매", jeonse: "🔑 전세", monthly: "🔑 월세" },
};
function rentModeTabState(v, fallback) { return RENT_MODE_ORDER.indexOf(v) >= 0 ? v : fallback; }
function rentModeTabsHtml(id, attr, cur, labels, ariaLabel) {
  return `<div class="chip-tabs ul-tabs" id="${id}" role="tablist" aria-label="${escapeHtml(ariaLabel)}">` +
    RENT_MODE_ORDER.map(k => `<button type="button" role="tab" aria-selected="${cur === k ? "true" : "false"}" class="ul-tab${cur === k ? " active" : ""}" data-${attr}="${k}">${labels[k]}</button>`).join("") +
    `</div>`;
}
function shopRentTabState() { return rentModeTabState(appState.shopRentTab, "monthly"); }
function fmtMedian(nums) {
  const a = (nums || []).map(Number).filter(v => isFinite(v) && v > 0).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function shopListingUnitManPy(listings) {
  return fmtMedian((listings || []).map(it => {
    const py = (Number(it && it.areaM2) || 0) / PYEONG_SQM;
    const amt = Number(it && it.amountMan) || 0;
    return (py > 0 && amt > 0) ? amt / py : 0;
  }));
}
/* 상가 매매 표본 — ① 이 필지(단지) 상가 실거래 → ② 직방 상가 매매 호가 → ③ 주변 상가 매매 실거래(ac.trades · 반경 500m 핀테이트·국토부 상업·업무). 셋 다 없으면 빈 표본(가짜 숫자 금지) */
function shopSaleSamples(p) {
  const ac = (p && p.aptCommercial) || {};
  if (p && p._shopSaleCache && p._shopSaleCache.ac === ac) return p._shopSaleCache.v;
  const direct = (ac.direct_trades || []).map(parseTradeItem);
  const listings = (ac.listings || []).map(parseListingItem).filter(it => it.tradeType === "매매");
  const nearby = (ac.trades || []).map(parseTradeItem);
  let unitManPy = fmtMedian(direct.map(it => Number(it.unitManPy) || 0));
  let fromDirect = unitManPy > 0;
  let fromNearby = false;
  let source = direct.length ? "이 필지 상가 실거래" : "";
  let n = direct.length;
  if (!(unitManPy > 0) && listings.length) {
    const u = shopListingUnitManPy(listings);
    if (u > 0) { unitManPy = u; source = "직방 상가 매매 호가"; fromDirect = false; fromNearby = false; n = listings.length; }
  }
  if (!(unitManPy > 0) && nearby.length) {
    /* [2027.01.01.15] .81 2번 — 오표본(이 필지 실거래·직방 매매 호가 모두 없음)일 때 이미 받아 둔 주변 상가 매매 실거래(ac.trades)로 폴백 */
    const u = fmtMedian(nearby.map(it => Number(it.unitManPy) || 0));
    const validN = nearby.filter(it => (Number(it.unitManPy) || 0) > 0).length;
    if (u > 0) { unitManPy = u; source = "주변 상가 매매 실거래"; fromDirect = false; fromNearby = true; n = validN; }
  }
  const out = { direct: direct, listings: listings, nearby: nearby, unitManPy: unitManPy, source: source, fromDirect: fromDirect, fromNearby: fromNearby,
    n: n, nearbyN: nearby.length };
  if (p) p._shopSaleCache = { ac: ac, v: out };
  return out;
}
/* 상가 전세 표본 — 직방 상가 전세 호가만(국토부 상가 전세 실거래 연동 자료 없음) */
function shopJeonseSamples(p) {
  const ac = (p && p.aptCommercial) || {};
  if (p && p._shopJeonseCache && p._shopJeonseCache.ac === ac) return p._shopJeonseCache.v;
  const listings = (ac.listings || []).map(parseListingItem).filter(it => it.tradeType === "전세");
  const out = { listings: listings, unitManPy: shopListingUnitManPy(listings), n: listings.length };
  if (p) p._shopJeonseCache = { ac: ac, v: out };
  return out;
}
function shopRentModeSuffix(mode) { return mode === "sale" ? "층별 매매 시세" : (mode === "jeonse" ? "층별 전세 시세" : "층별 임대 시세"); }
function shopRentSummaryText(p, mode) {
  if (mode === "sale") {
    const s = shopSaleSamples(p);
    if (s.unitManPy > 0 && s.n > 0) {
      if (s.fromDirect) return `이 필지 상가 매매 실거래 ${s.n}건 기준`;
      if (s.fromNearby) return `주변 상가 매매 실거래 ${s.n}건 참고`;
      return `직방 상가 매매 호가 ${s.n}건 기준`;
    }
    return "매매 표본 없음";
  }
  if (mode === "jeonse") {
    const j = shopJeonseSamples(p);
    return j.n > 0 ? `직방 상가 전세 호가 ${j.n}건 기준` : "전세 표본 없음";
  }
  return "보증금·월세·권리금 (같은 층 인근 상가 호가 참고)";
}
/* 호실별 시세 단면도 오른쪽(.rl-est) 한 줄 — 탭(매매·전세·월세)마다 같은 규칙, 표본 없으면 `표본 없음` */
function shopRoomEstShortHtml(p, room) {
  const mode = shopRentTabState();
  if (mode === "monthly") {
    const r = shopFloorRentForRoom(p, room);
    if (!r.ok) return `<span style="color:var(--ink-muted);">${escapeHtml(r.text)}</span>`;
    return r.text;
  }
  const py = (Number(room && room.exclusive_m2) || 0) / PYEONG_SQM;
  if (!(py > 0)) return `<span style="color:var(--ink-muted);">면적 없음</span>`;
  if (mode === "sale") {
    const s = shopSaleSamples(p);
    if (s.unitManPy > 0) return `${s.fromDirect ? "" : (s.fromNearby ? "주변 실거래 " : "호가 ")}약 ${fmtManShort(py * s.unitManPy)}`;
    return `<span style="color:var(--ink-muted);">표본 없음</span>`;
  }
  const j = shopJeonseSamples(p);
  if (j.unitManPy > 0) return `전세 약 ${fmtManShort(py * j.unitManPy)}`;
  return `<span style="color:var(--ink-muted);">표본 없음</span>`;
}
function renderShopRoomEstHtml(p, dongName, selRoom) {
  if (!selRoom) return "";
  const mode = shopRentTabState();
  const excl = Number(selRoom.exclusive_m2) || 0;
  const sup = roomSupplyInfo(p, selRoom);
  const supLbl = supplyLabelByMode(sup);
  const areaTxt = isPyeongUnit() ? `전용 ${fmtDecimalComma(excl / PYEONG_SQM, 1)}평` : `전용 ${fmtDecimalComma(excl, 1)}㎡`;
  const roomPy = excl / PYEONG_SQM;
  const head = `<div class="apt-room-est-head">🏪 ${escapeHtml(dongName)} ${escapeHtml(hoLabel(selRoom.ho))} <small>· ${escapeHtml(String(selRoom.floor || ""))}${supLbl ? ` · <b>${escapeHtml(supLbl)}</b>` : ""} · ${escapeHtml(areaTxt)}${selRoom.use ? ` · ${escapeHtml(String(selRoom.use))}` : ""} · 1호실 기준</small>${helpTipHtml(`<span class="vh-title">상가 호실 시세 안내</span><span class="vh-row">· 선택한 호실의 면적은 건축물대장 전유부 기준</span><span class="vh-row">· 보는 탭(매매·전세·월세)마다 표본이 다르며, 표본이 없으면 숫자를 만들지 않고 '표본 없음'으로 표시합니다.</span><span class="vh-row">· 월세 탭은 해당 층 인근 상가 임대 호가의 평당 단가 중앙값 × 이 호실의 전용면적(exclusive_m2)으로 계산한 참고치입니다.</span>`, "상가 호실 시세 안내 보기")}</div>`;
  const row = (label, val, o) => {
    o = o || {};
    return `<div class="apt-room-est-row${o.empty ? " is-empty" : ""}${o.on ? " on" : ""}"><span class="are-k">${label}</span><span class="are-v">${val}${o.sub ? `<span class="are-s">${escapeHtml(o.sub)}</span>` : ""}</span></div>`;
  };
  let rowsHtml = "", noteTxt = "";
  if (mode === "monthly") {
    /* [2027.01.01.15] .81 1번 — 단면도 .rl-est 와 같은 shopFloorRentForRoom 헬퍼(호실 전용면적 반영)로 금액을 낸다 */
    const q = shopFloorRentRow(p, selRoom.floor);
    const rf = shopFloorRentForRoom(p, selRoom);
    const noData = !rf.ok;
    const depVal = noData ? rf.text : frFmtMan(rf.deposit);
    const rentVal = noData ? rf.text : `${Number(rf.rent).toLocaleString()}만원`;
    const premVal = noData ? rf.text : ((rf.premium === null || rf.premium === undefined) ? "정보 없음" : (Number(rf.premium) === 0 ? "무권리(0)" : frFmtMan(rf.premium)));
    noteTxt = noData
      ? (rf.status === "noarea" ? "이 호실의 전용면적이 없어 같은 층 임대 호가를 적용하지 못했습니다."
        : (rf.status === "nosample" && q.fr ? "해당 층 인근 상가 임대 호가 표본이 없습니다." : "상가층 임대 호가 정보가 없습니다."))
      : `${String(selRoom.floor || "")} 같은 층 인근 상가 임대 호가의 ${rf.basis} × 호실 전용 ${areaTxt.replace(/^전용\s*/, "")} 기준 (보증금·월세·권리금)`;
    rowsHtml = [
      row("보증금", escapeHtml(depVal), { empty: noData }),
      row("월세", escapeHtml(rentVal), { empty: noData, on: !noData }),
      row("권리금", escapeHtml(premVal), { empty: noData }),
    ].join("");
  } else if (mode === "sale") {
    const s = shopSaleSamples(p);
    if (s.n > 0 && s.unitManPy > 0) {
      const saleLbl = s.fromDirect ? "💰 매매(실거래)" : (s.fromNearby ? "💰 매매(주변 실거래)" : "💰 매매(호가)");
      if (roomPy > 0) {
        rowsHtml += row(saleLbl, `약 ${fmtManShort(roomPy * s.unitManPy)}`, { on: true, sub: `${areaTxt} × ${fmtUnitManPerPyeong(s.unitManPy)} (${s.source} ${s.n}건)` });
      } else {
        rowsHtml += row(saleLbl, `${s.source} ${s.n}건`, { on: true });
      }
      if (s.direct.length) {
        const f = s.direct[0];
        rowsHtml += row("최근 실거래", escapeHtml(f.amountText), { sub: [f.dateText, f.areaSqm > 0 ? fmtArea(f.areaSqm) : "", f.floor ? `${f.floor}층` : ""].filter(Boolean).join(" · ") });
      } else if (s.listings.length) {
        const l = s.listings[0];
        rowsHtml += row("매매 호가", escapeHtml(l.priceText), { sub: [listingAreaText(l), l.floor, l.distM > 0 ? `${Math.round(l.distM)}m` : ""].filter(Boolean).join(" · ") });
      } else if (s.fromNearby && s.nearby.length) {
        /* [2027.01.01.15] .81 2번 — 주변 상가 매매 실거래 폴백: 가장 최근 거래 1건을 출처와 함께 보여 준다 */
        const f = s.nearby.slice().sort((a, b) => String(b.dateSort || "").localeCompare(String(a.dateSort || "")))[0];
        rowsHtml += row("주변 실거래", escapeHtml(f.amountText), { sub: [f.title || f.name, f.dateText, f.areaSqm > 0 ? fmtArea(f.areaSqm) : "", f.distText || ""].filter(Boolean).join(" · ") });
      }
      noteTxt = s.fromDirect
        ? `이 필지(단지) 상가 매매 실거래 ${s.n}건에서 낸 평당 매매가 중앙값으로 계산한 참고치입니다.`
        : (s.fromNearby
          ? `주변 상가 매매 실거래 ${s.n}건(반경 500m · 국토부 상업·업무 실거래)의 평당 매매가 중앙값으로 계산한 참고치입니다. 이 필지 상가 실거래·직방 매매 호가는 표본이 없어 주변 실거래로 대신했습니다.`
          : `직방 상가 매매 호가 ${s.n}건의 평당 호가 중앙값으로 계산한 참고치입니다.`);
    } else {
      rowsHtml = row("💰 매매", "표본 없음", { empty: true });
      noteTxt = "국토부 상가 매매 실거래 표본 없음 — 이 단지 상가·근생 동의 매매 실거래가 없습니다." + (s.nearbyN ? ` 인근 500m 상가 매매 실거래 ${s.nearbyN}건은 유사거래 탭에서 참고하세요.` : "");
    }
  } else {
    const j = shopJeonseSamples(p);
    if (j.n > 0) {
      if (j.unitManPy > 0 && roomPy > 0) {
        rowsHtml += row("🔑 전세보증금", `약 ${fmtManShort(roomPy * j.unitManPy)}`, { on: true, sub: `${areaTxt} × ${fmtUnitManPerPyeong(j.unitManPy)} (직방 전세 호가 ${j.n}건)` });
      } else {
        rowsHtml += row("🔑 전세보증금", `호가 ${j.n}건`, { on: true });
      }
      const l = j.listings[0];
      rowsHtml += row("전세 호가", escapeHtml(l.priceText), { sub: [listingAreaText(l), l.floor, l.distM > 0 ? `${Math.round(l.distM)}m` : ""].filter(Boolean).join(" · ") });
      noteTxt = `직방 상가 전세 호가 ${j.n}건의 평당 호가 중앙값으로 계산한 참고치입니다.`;
    } else {
      rowsHtml = row("🔑 전세보증금", "표본 없음", { empty: true });
      noteTxt = "전세 표본 없음 — 보통 상가는 보증금 · 월세 · 권리금으로 거래됩니다.";
    }
  }
  return `<div class="apt-room-est" id="shopRoomEst">${head}
    <div class="apt-room-est-grid">${rowsHtml}</div>
    <div class="apt-room-est-note">${escapeHtml(noteTxt)}</div>
  </div>`;
}
/* 상가 호실 줄 — 아파트 roomLineHtml 과 같은 구조. [2027.01.01.8] .74 14번 — 위(동별 현황)는 호실 구조만, 아래(시세)는 시세(rl-est)까지:
   withEst=false → 호실·공급/전용 면적·용도만 / withEst=true → 오른쪽 시세 포함(단일 헬퍼, DRY)
   [2027.01.01.10] .76 — 오른쪽 .rl-est 는 보는 탭(매매·전세·월세)을 따르는 공통 헬퍼 shopRoomEstShortHtml */
function shopRoomLineHtml(p, room, withEst) {
  const excl = Number(room.exclusive_m2) || 0;
  const supLbl = fmtSupplyMain(p, room);
  const parts = [];
  if (supLbl) parts.push(`<span class="rl-area"><b>${escapeHtml(supLbl)}</b></span>`);
  parts.push(`<span class="rl-area">전용 ${fmtSqm(excl)}</span>`);
  if (room.use) parts.push(`<span class="rl-area rl-use">${escapeHtml(String(room.use))}</span>`);
  const est = withEst ? `<span class="rl-est">${shopRoomEstShortHtml(p, room)}</span>` : "";
  return `<div class="room-line"><span class="rl-main"><strong>${escapeHtml(hoLabel(room.ho))}</strong> ${parts.join(" ")}</span>${est}</div>`;
}
/* ══ [2027.01.01.7] .73 5·6번 → [2027.01.01.8] .74 14번 — 단지 내 상가를 아파트 동과 같은 2단 구조로 분리 ══
   · 위 `동별 현황 · 층별 단면도 · 🏪 상가`(이 함수): 동별 탭 + 호실 구조·공급/전용 면적·용도만(시세·층→호실 선택 제거)
   · 아래 `층별 매매 · 전세 · 월세 시세`(renderShopRentHtml): 매매·전세·월세 3탭 + 층 → 호실 선택 + 호실별 시세 단면도 전담 */
function renderShopDongSectionHtml(p, dong) {
  const dongName = String(dong.name || "");
  const meta = dong && dong.main_purps ? ` · ${escapeHtml(dong.main_purps)}` : "";
  const rr = unitRoomsFor(p, dongName);
  const rooms = rr.rooms || [];
  const cacheKey = shopExclCacheKey(p, dongName);
  const cacheData = SHOP_EXCL.data[cacheKey];
  const noteTxt = (cacheData && cacheData.note) || "건축물대장 전유부 기준 호실별 전용·공용면적입니다.";
  const headSummary = `<div class="floor-summary"><span>🏪 ${escapeHtml(dongName)}${meta} <strong>${rooms.length ? `${rooms.length}호` : "호실 정보 없음"}</strong></span><span>${helpTipHtml(`<span class="vh-title">상가동 호실 자료 안내</span><span class="vh-row">· ${escapeHtml(noteTxt)}</span><span class="vh-row">· 단면도는 위층 → 아래층(1층 아래) 정방향 순서입니다.</span><span class="vh-row">· 매매·전세·월세 시세는 바로 아래 '층별 매매 · 전세 · 월세 시세' 섹션에 있습니다.</span>`, "상가동 호실 자료 안내 보기")}</span></div>`;
  let frameHtml = "";
  if (rooms.length) {
    const byFloor = {};
    rooms.forEach(r => { const f = String(r.floor || "층 미상").trim() || "층 미상"; (byFloor[f] = byFloor[f] || []).push(r); });
    const fls = Object.keys(byFloor).sort((a, b) => floorSortRank(b) - floorSortRank(a)).map(f => {
      const rs = byFloor[f].slice().sort((a, b) => String(a.ho).localeCompare(String(b.ho), "ko", { numeric: true }));
      const kind = bldKindOf(f);
      const body = `<div class="floor-body">${rs.map(r => shopRoomLineHtml(p, r, false)).join("")}</div>`;
      const sig = rs.map(r => `${Math.round(Number(r.exclusive_m2) || 0)}|${roomSupplyInfo(p, r).supply_pyeong}|${r.use || ""}`).join(",");
      const firstSup = rs.map(r => fmtSupplyMain(p, r)).filter(Boolean)[0] || "";
      return { floor: f, kind, html: bldRowHtml(kind, f, "", body), sig: `${rs.length}|${sig}`, sigLabel: `${rs.length}호 · ${firstSup}` };
    });
    const totEx = rooms.reduce((s, r) => s + (Number(r.exclusive_m2) || 0), 0);
    frameHtml = `<div class="floor-summary"><span>🏪 ${escapeHtml(dongName)} 호실별 단면도 <strong>${fls.length}개 층 · ${rooms.length}호</strong></span><span>전유 합계 <span class="floor-sum-area">${fmtSqm(totEx)}</span></span></div>${buildingFrameHtml(collapseFloorRows(fls))}`;
  } else {
    const dfloors = ((p.dongData && p.dongData.floors_by_dong && p.dongData.floors_by_dong[dongName]) || []).slice();
    if (dfloors.length) {
      const byFloor = {};
      dfloors.forEach(r => { const k = r.floor || "-"; (byFloor[k] = byFloor[k] || []).push(r); });
      const fls = Object.keys(byFloor).sort((a, b) => floorSortRank(b) - floorSortRank(a)).map(f => {
        const rs = byFloor[f];
        const tot = rs.reduce((s, r) => s + (Number(r.area) || 0), 0);
        const uses = Array.from(new Set(rs.map(r => r.use || "용도 미상"))).join(" · ");
        const kind = bldKindOf(f);
        const body = `<div class="floor-body">${rs.map(r => `<div class="floor-use">${escapeHtml(r.use || "용도 미상")} <span class="floor-area">· 층 면적 ${fmtSqm(r.area)}</span></div>`).join("")}</div>`;
        return { floor: f, kind, html: bldRowHtml(kind, f, "", body), sig: `${uses}|${Math.round(tot)}`, sigLabel: `${uses} · 층 면적 ${fmtSqm(tot)}` };
      });
      const total = dfloors.reduce((s, r) => s + (Number(r.area) || 0), 0);
      frameHtml = `<div class="floor-summary"><span>🏪 ${escapeHtml(dongName)}${meta} <strong>${fls.length}개 층</strong></span><span>층별 면적 합계 <span class="floor-sum-area">${fmtSqm(total)}</span></span></div>${buildingFrameHtml(collapseFloorRows(fls))}`;
    }
  }
  const msg = rooms.length ? "" : (rr.errMsg || SHOP_EXCL.err[cacheKey] || "상가동 호실(전유부) 정보를 불러오는 중…");
  return `${headSummary}${msg ? `<div class="lp-note" style="margin-top:0;">${escapeHtml(msg)}</div>` : ""}${frameHtml}`;
}
/* ── [2027.01.01.8] .74 14번 → [2027.01.01.10] .76 — 아래 `층별 매매 · 전세 · 월세 시세` 섹션(상가 선택 시): 아파트 동과 같은 3탭(매매·전세·월세) + 층 → 호실 선택 + 호실별 시세 단면도 ── */
function shopCurrentDong(p) {
  const shopDongs = shopDongCandidates(p);
  if (!shopDongs.length) return null;
  const cur = appState.shopDong || "";
  return (cur && shopDongs.some(d => d.name === cur)) ? (shopDongs.find(d => d.name === cur) || shopDongs[0]) : shopDongs[0];
}
function renderShopRentTitleHtml(p) {
  const dong = shopCurrentDong(p);
  return `층별 매매 · 전세 · 월세 시세 <span class="val-badge" style="margin-left:4px;">참고</span>${dong ? ` <span style="font-weight:600;color:var(--ink-muted);font-size: var(--fs-body);">🏪 ${escapeHtml(dong.name)} 기준</span>` : ""}`;
}
function renderShopRentHtml(p) {
  const dong = shopCurrentDong(p);
  if (!dong) return "";
  const dongName = String(dong.name || "");
  const rr = unitRoomsFor(p, dongName);
  const rooms = rr.rooms || [];
  const rp = shopRoomPickerState(p, dongName);
  const mode = shopRentTabState();
  const tabsHtml = rentModeTabsHtml("shopRentTabs", "shoprent", mode, RENT_MODE_LABELS.shop, "상가 매매·전세·월세 시세 구분");
  let pickerHtml = "";
  if (rooms.length) {
    const floorOpts = `<option value="">층 선택</option>` + rp.floors.map(f => `<option value="${escapeHtml(f)}"${rp.selFloor === f ? " selected" : ""}>${escapeHtml(f)}</option>`).join("");
    const hoOpts = `<option value="">호실 선택</option>` + rp.floorRooms.map(r => {
      const sup = fmtSupplyMain(p, r) || (Number(r.exclusive_m2) > 0 ? `전용 ${fmtSqm(r.exclusive_m2)}` : "");
      return `<option value="${escapeHtml(String(r.ho))}"${rp.selHo === String(r.ho) ? " selected" : ""}>${escapeHtml(hoLabel(r.ho))}${sup ? ` · ${escapeHtml(sup)}` : ""}</option>`;
    }).join("");
    pickerHtml = `<div class="apt-room-pick" id="shopRoomPick">
      <span class="arp-lbl">층 → 호실</span>
      <select data-shop-room-kind="floor" data-shop-room-key="${escapeHtml(rp.key)}" aria-label="상가 층 선택">${floorOpts}</select>
      <span class="arp-arrow">→</span>
      <select data-shop-room-kind="ho" data-shop-room-key="${escapeHtml(rp.key)}" aria-label="상가 호실 선택"${rp.selFloor ? "" : " disabled"}>${hoOpts}</select>
    </div>${renderShopRoomEstHtml(p, dongName, rp.selRoom)}`;
  }
  let frameHtml = "";
  if (rooms.length) {
    const byFloor = {};
    rooms.forEach(r => { const f = String(r.floor || "층 미상").trim() || "층 미상"; (byFloor[f] = byFloor[f] || []).push(r); });
    const fls = Object.keys(byFloor).sort((a, b) => floorSortRank(b) - floorSortRank(a)).map(f => {
      const rs = byFloor[f].slice().sort((a, b) => String(a.ho).localeCompare(String(b.ho), "ko", { numeric: true }));
      const kind = bldKindOf(f);
      const body = `<div class="floor-body">${rs.map(r => shopRoomLineHtml(p, r, true)).join("")}</div>`;
      const sig = rs.map(r => `${Math.round(Number(r.exclusive_m2) || 0)}|${r.use || ""}|${shopRoomEstShortHtml(p, r)}`).join(",");
      return { floor: f, kind, html: bldRowHtml(kind, f, "", body), sig: `${rs.length}|${sig}`, sigLabel: `${rs.length}호 · ${shopRentModeSuffix(mode)}` };
    });
    frameHtml = `<div class="floor-summary"><span>🏪 ${escapeHtml(dongName)} 호실별 시세 단면도 <strong>${fls.length}개 층 · ${rooms.length}호</strong></span><span>${escapeHtml(shopRentSummaryText(p, mode))}</span></div>${buildingFrameHtml(collapseFloorRows(fls))}`;
  } else {
    const msg = rr.errMsg || SHOP_EXCL.err[shopExclCacheKey(p, dongName)] || "상가동 호실(전유부) 정보를 불러오는 중…";
    frameHtml = `<div class="lp-note" style="margin-top:0;">${escapeHtml(msg)}</div>`;
  }
  return `<div id="shopRentCard" class="bldg-acc-inner">${tabsHtml}${pickerHtml}${frameHtml}</div>`;
}
function shopStoreListHtml(stores) {
  if (!stores.length) return "";
  return `<div style="margin-top:8px;"><div style="font-size: var(--fs-body);font-weight:800;">입점 업체 <span style="color:var(--ink-muted);font-weight:600;">${stores.length}곳 · 소상공인 상가정보</span>${helpTipHtml(`<span class="vh-title">입점 업체 자료 안내</span><span class="vh-row">· 소상공인시장진흥공단 상가(상권)정보 — 층 정보까지만 제공(동 구분 없음)</span><span class="vh-row">· 갱신 시차로 실제와 다를 수 있습니다.</span>`, "입점 업체 자료 안내 보기")}</div>${stores.map(s => `<div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid var(--border);font-size: var(--fs-body);"><span style="font-weight:700;word-break:keep-all;">${escapeHtml(s.name)}</span><span style="color:var(--ink-muted);flex-shrink:0;white-space:nowrap;">${escapeHtml([s.category, s.floor ? `${s.floor}층` : ""].filter(Boolean).join(" · "))}</span></div>`).join("")}</div>`;
}
function renderAptShopTabHtml(p) {
  const ac = p.aptCommercial || {};
  const stores = ac.stores || [];
  const shopFloors = ac.shop_floors || [];
  const shopDongs = shopDongCandidates(p);
  let tabsHtml = "";
  let bodyHtml = "";
  if (shopDongs.length) {
    let cur = appState.shopDong || "";
    if (!shopDongs.some(d => d.name === cur)) cur = shopDongs[0].name;
    if (shopDongs.length >= 2) {
      tabsHtml = `<div class="chip-tabs ul-tabs bld-shop-tabs" id="shopDongTabs" role="tablist" aria-label="상가동 선택">${shopDongs.map(d => `<button type="button" role="tab" aria-selected="${cur === d.name}" class="ul-tab${cur === d.name ? " active" : ""}" data-shopdong="${escapeHtml(d.name)}">${escapeHtml(d.name)}</button>`).join("")}</div>`;
    }
    const dong = shopDongs.find(d => d.name === cur) || shopDongs[0];
    bodyHtml = renderShopDongSectionHtml(p, dong);
  } else {
    /* 건축물대장 동별 정보가 없을 때만 기존 합산 층별현황(층 정렬은 위층 → 아래층) */
    const rows = [];
    shopFloors.slice().sort((a, b) => floorSortRank(String(b.floor || "")) - floorSortRank(String(a.floor || ""))).forEach(f => {
      const kind = bldKindOf(String(f.floor || ""));
      rows.push({ kind, sig: `${f.use || "상가"}|${Math.round(Number(f.area) || 0)}`, sigLabel: `${f.use || "상가"} · 층 면적 ${fmtSqm(f.area)}`, html: bldRowHtml(kind, String(f.floor || ""), "", `<div class="floor-body"><div class="floor-use">${escapeHtml(f.use || "상가")} <span class="floor-area">· 층 면적 ${fmtSqm(f.area)}</span></div>${stores.filter(s => normStoreFloorKey(s.floor) === normStoreFloorKey(String(f.floor || "").replace("층", ""))).map(s => `<div class="floor-store">${storeLineHtml(s)}</div>`).join("")}</div>`) });
    });
    bodyHtml = rows.length ? buildingFrameHtml(collapseFloorRows(rows)) : "";
  }
  const summary = `<div class="floor-summary"><span>🏪 단지 내 상가 <strong>연면적 ${escapeHtml(fmtArea(ac.shop_area_m2))}</strong>${shopDongs.length ? ` · 상가동 ${shopDongs.length}개` : (shopFloors.length ? ` · 건축물대장 ${shopFloors.length}개 층` : "")}</span><span>입점 <strong>${stores.length}곳</strong></span></div>`;
  return `<div id="aptShopTab" data-shop-dongs="${shopDongs.length}">${summary}${tabsHtml}<div id="shopDongBody">${bodyHtml}</div>${shopStoreListHtml(stores)}</div>`;
}

/* [2026.12.31.3] .49 — 1번: 건물 탭 3개 아코디언 제목 옆 ? 풍선도움말 내용 (기존 본문 출처·※ 줄을 그대로 옮김) */
function floorStoreSourceBubble(p) {
  const meta = (p && p.storeMeta) || {};
  const ym = String(meta.stdrYm || "");
  const ymText = ym.length === 6 ? ` ${ym.slice(0, 4)}.${ym.slice(4, 6)} 기준` : "";
  const src = (p && p.buildingSource) || "국토교통부 건축HUB 건축물대장";
  return `<span class="vh-title">층별현황 · 입점 업체 자료 출처</span>`
    + `<span class="vh-row"><span class="vh-k">건축물대장</span> ${escapeHtml(src)}</span>`
    + `<span class="vh-row"><span class="vh-k">상가정보</span> 소상공인시장진흥공단${escapeHtml(ymText)}</span>`
    + `<span class="vh-row">· 갱신 시차로 실제와 다를 수 있음</span>`
    + ((p && p.buildingSourceNote) ? `<span class="vh-row">· ${escapeHtml(p.buildingSourceNote)}</span>` : "");
}
function ledgerSourceBubble(p) {
  const src = p && p.buildingSource ? p.buildingSource : "";
  const note = p && p.buildingSourceNote ? p.buildingSourceNote : "";
  return `<span class="vh-title">건축물 대장 요약 자료 출처 · 유의사항</span>`
    + (src ? `<span class="vh-row"><span class="vh-k">자료 출처</span> ${escapeHtml(src)}</span>` : "")
    + (note ? `<span class="vh-row">· ${escapeHtml(note)}</span>` : "")
    + `<span class="vh-row">· 건축HUB 건축물대장 API에는 위반건축물 여부 항목이 없어, 지자체 공개자료 연동 전까지는 '확인 불가'로 표시합니다.</span>`;
}
function historySourceBubble(p) {
  const h = (p && p.buildingHistory) || {};
  return `<span class="vh-title">건축 이력 · 리모델링 기준</span>`
    + `<span class="vh-row"><span class="vh-k">기준</span> ${escapeHtml(h.source || "건축HUB 건축인허가")} · 대수선·증축·개축·용도변경 이력</span>`
    + `<span class="vh-row">· ${escapeHtml(h.note || "건축HUB 인허가·철거멸실·가설건축물 대장 기준 — 등재 지연·누락 가능. 건축물대장 열람으로 대조해 확정하세요.")}</span>`;
}
function renderFloorStoreHtml(p) {
  if (p.floorRows === undefined || p.stores === undefined) {
    ensureFloors(p);
    ensureStores(p);
    return `<div style="padding:14px 8px;text-align:center;color:var(--ink-muted);font-size: var(--fs-body);">층별현황·입점 업체 정보를 불러오는 중...</div>`;
  }
  const floors = p.floorRows || [];
  const stores = p.stores || [];
  const meta = p.storeMeta || {};
  /* [2027.01.01.21] .87 4번 — 통건물 다동(2동 이상)은 위 `동별 현황` 동 선택(전체 합계 / A동 / B동)과
     같은 단일 출처(building.dongs)로 이 아래 `층별현황 · 입점 업체`를 그린다(위·아래 중복 단면도 제거). */
  const _mdDongs = bldDongList(p && p.building);
  if (_mdDongs.length >= 2) return renderMultiDongFloorStoreHtml(p, _mdDongs, stores);
  if (!floors.length && !stores.length) {
    return `<div style="padding:14px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);">건축물대장 층별현황과 상가정보가 없습니다</div>`;
  }

  // 건축물대장 층별현황이 없는 필지: 상가정보만 층별로 묶어 표시 (업체 누락 없음)
  if (!floors.length) {
    const groups = [];
    stores.forEach(s => {
      const label = storeFloorLabel(s.floor);
      let g = groups.find(x => x.label === label);
      if (!g) { g = { label, items: [] }; groups.push(g); }
      g.items.push(s);
    });
    groups.sort((a, b) => floorSortRank(b.label) - floorSortRank(a.label));
    const rows = groups.map(g => {
      const kind = bldKindOf(g.label);
      return {
        kind,
        html: bldRowHtml(kind, g.label, "", `<div class="floor-body">${g.items.map(s => `<div class="floor-store">${storeLineHtml(s)}</div>`).join("")}</div>`)
      };
    });
    return `
      <div class="floor-summary"><span>건축물대장 층별현황 정보 없음 · 상가정보 <strong>${stores.length}곳</strong></span></div>
      ${buildingFrameHtml(rows)}
    `;
  }

  // 층별현황과 상가정보를 층 기준으로 병합
  const groups = [];
  const byKey = {};
  floors.forEach(f => {
    const k = ledgerFloorKey(f) || `x:${f.flrNoNm || f.flrNo}`;
    let g = byKey[k];
    if (!g) {
      g = { key: k, label: f.flrNoNm || `${f.flrNo}층`, entries: [], stores: [] };
      byKey[k] = g;
      groups.push(g);
    }
    g.entries.push(f);
  });

  const unmatched = [];
  stores.forEach(s => {
    const k = normStoreFloorKey(s.floor);
    if (k && byKey[k]) byKey[k].stores.push(s);
    else unmatched.push(s);
  });

  groups.sort((a, b) => floorSortRank(b.label || b.key) - floorSortRank(a.label || a.key));
  const totalArea = floors.reduce((sum, f) => sum + (Number(f.area) || 0), 0);
  const matchedCount = stores.length - unmatched.length;
  const summary = `
    <div class="floor-summary">
      <span>건축물대장 <strong>${groups.length}개 층</strong> · 상가 <strong>${stores.length}곳</strong>${unmatched.length ? ` (층 매칭 ${matchedCount}곳)` : ""}</span>
      <span>층별 면적 합계 <span class="floor-sum-area">${fmtSqm(totalArea)}</span></span>
    </div>
  `;

  const rows = groups.map(g => {
    const kind = bldKindOf(g.label || g.key);
    const body = `
        ${g.entries.map(f => `
          <div class="floor-use">${escapeHtml(f.mainPurps || "용도 미상")} <span class="floor-area">· 층 면적 ${fmtSqm(f.area)}</span></div>
          ${(f.etcPurps || f.strct) ? `<div class="floor-meta">${escapeHtml([f.etcPurps, f.strct].filter(Boolean).join(" · "))}</div>` : ""}
        `).join("")}
        <div class="floor-stores">
          ${g.stores.length
            ? g.stores.map(s => `<div class="floor-store">${storeLineHtml(s)}</div>`).join("")
            : `<div class="floor-none">등록 업체 없음</div>`}
        </div>`;
    return { kind, html: bldRowHtml(kind, g.label, "", `<div class="floor-body">${body}</div>`) };
  });

  const extra = unmatched.length ? `
    <div class="floor-extra">
      <div class="floor-extra-head">기타 · 층 정보 없음 (${unmatched.length}곳)</div>
      ${unmatched.map(s => `
        <div class="floor-extra-item">
          <span class="floor-extra-floor">${escapeHtml(storeFloorNote(s))}</span>
          <span style="flex:1;min-width:0;">${storeLineHtml(s)}</span>
        </div>
      `).join("")}
    </div>
  ` : "";

  return summary + buildingFrameHtml(rows) + extra;
}

/* ══ [2027.01.01.21] .87 4번 — 통건물 다동 층별현황 · 입점 업체(단일 출처 = 위 동별 현황과 같은 building.dongs)
   · 전체 합계(sel null) = A+B 모든 동 층(동 이름 표기) · A동 선택 = A동 층만 · B동 선택 = B동 층만
   · 층별 면적 합계 = 그 선택에 표시된 층 면적 합계(전체 = A+B 합계) ══ */
function renderMultiDongFloorStoreHtml(p, ds, stores) {
  const pnu = String(p.pnu || p.jibun || "");
  if (appState.bldGenDongParc !== pnu) { appState.bldGenDong = ""; appState.bldGenDongParc = pnu; }
  const curRaw = String(appState.bldGenDong == null ? "" : appState.bldGenDong);
  const cur = (curRaw !== "" && ds[Number(curRaw)]) ? Number(curRaw) : null;
  const storeList = Array.isArray(stores) ? stores : [];
  const rowsData = [];
  const mkRow = (d, di, f, total) => {
    const nm = String((f && (f.flrNoNm || f.name)) || "");
    const area = Number(f && f.area) || 0;
    const kind = bldKindOf(nm);
    const label = total ? `${shortDongLabel(d.name || ((di + 1) + "동"))} ${nm}` : nm;
    const fkey = normStoreFloorKey(nm.replace(/층$/, ""));
    const flStores = storeList.filter(s => normStoreFloorKey(s.floor) === fkey);
    const body = `<div class="floor-body">
        <div class="floor-use">${escapeHtml((f && f.mainPurps) || "용도 미상")} <span class="floor-area">· 층 면적 ${fmtSqm(area)}</span>${(f && (f.etcPurps || f.strct)) ? `<div class="floor-meta" style="display:inline;margin-left:4px;">${escapeHtml([f.etcPurps, f.strct].filter(Boolean).join(" · "))}</div>` : ""}</div>
        <div class="floor-stores">${flStores.length ? flStores.map(s => `<div class="floor-store">${storeLineHtml(s)}</div>`).join("") : `<div class="floor-none">등록 업체 없음</div>`}</div>
      </div>`;
    return {
      di, floor: nm, sortFloor: floorSortRank(nm), kind, area,
      html: bldRowHtml(kind, label, "", body),
      sig: `${(f && f.mainPurps) || ""}|${Math.round(area)}|${flStores.length}`,
      sigLabel: `${(f && f.mainPurps) || "용도 미상"} · 층 면적 ${fmtSqm(area)}`,
    };
  };
  if (cur == null) {
    ds.forEach((d, di) => (Array.isArray(d.floors) ? d.floors : []).forEach(f => { if (f && Number(f.area) > 0) rowsData.push(mkRow(d, di, f, true)); }));
    rowsData.sort((a, b) => (b.sortFloor - a.sortFloor) || (a.di - b.di));
  } else {
    const d = ds[cur];
    (Array.isArray(d.floors) ? d.floors : []).forEach(f => { if (f && Number(f.area) > 0) rowsData.push(mkRow(d, cur, f, false)); });
    rowsData.sort((a, b) => b.sortFloor - a.sortFloor);
  }
  if (!rowsData.length && !storeList.length) {
    return `<div style="padding:14px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);">건축물대장 층별현황과 상가정보가 없습니다</div>`;
  }
  const totalArea = rowsData.reduce((s, r) => s + (Number(r.area) || 0), 0);
  const selName = (cur != null && ds[cur]) ? (ds[cur].name || ((cur + 1) + "동")) : "";
  const headTxt = cur == null
    ? `통건물 <strong>${ds.length}동 전체</strong> · <strong>${rowsData.length}개 층</strong>${ds.map(d => escapeHtml(shortDongLabel(d.name || ""))).filter(Boolean).length ? ` (${ds.map(d => escapeHtml(shortDongLabel(d.name || ""))).join(" + ")})` : ""}`
    : `${escapeHtml(selName)} <strong>${rowsData.length}개 층</strong>`;
  const matchedN = storeList.length;
  const summary = `<div class="floor-summary"><span>건축물대장 ${headTxt} · 상가 <strong>${matchedN}곳</strong></span><span>층별 면적 합계 <span class="floor-sum-area">${fmtArea(totalArea)}</span></span></div>`;
  return summary + buildingFrameHtml(rowsData);
}

function frFmtMan(v) {
  const n = Number(v);
  if (!isFinite(n)) return "-";
  if (n <= 0) return "0원";
  return fmtKoreanWonMan(Math.round(n));
}

function frFmtPy(v) {
  const n = Number(v);
  if (!isFinite(n) || n <= 0) return "-";
  return fmtUnitManPerPyeong(n, "-");
}

function renderRentMarketBodyHtml(p) {
  const rm = p.rentMarket;
  if (!rm) return "";
  const v = p.valuation || {};
  const saleEst = Number(rm.sale_est || (v.ok ? v.est_total : 0) || 0);
  const saleTxt = saleEst > 0 ? `약 ${fmtEokShort(saleEst)}` : "-";
  const j = rm.jeonse || null;
  const m = rm.monthly || null;
  const jTxt = j ? `약 ${fmtEokShort(j.amount)}` : "-";
  const mTxt = m ? `${fmtKoreanWonMan(m.deposit_man)} / 월 ${Number(m.rent_man).toLocaleString()}만원` : "-";
  const ratioTxt = (rm.jeonse_ratio_pct !== null && rm.jeonse_ratio_pct !== undefined) ? `${rm.jeonse_ratio_pct}%` : "-";
  const scopeTxt = Number(rm.radius) > 0 ? `반경 ${rm.radius}m${rm.expanded ? " (확대)" : ""}` : (Number(rm.fallback_tier) === 1 ? "이 단지" : "인근 단지");
  const refBadge = rm.ref_label ? ` <span class="val-badge" style="margin-left:2px;border-color:var(--amber);background:var(--amber-soft);color:var(--amber-ink);">${escapeHtml(rm.ref_label)}</span>` : "";
  const meta = `${scopeTxt}${refBadge} · 전·월세 실거래 ${rm.sampleN || 0}건 (전세 ${rm.jeonseN || 0} · 월세 ${rm.monthlyN || 0}) · ${escapeHtml(rm.source || "")} · 기준 ${escapeHtml(rm.basisTime || "")}`;
  if (!rm.available) {
    return `<div style="font-size: var(--fs-body);color:var(--ink-muted);line-height:1.6;word-break:keep-all;">${escapeHtml(rm.note || "주변 전·월세 실거래 표본이 없어 적정 전세·월세를 계산하지 않았습니다.")}</div>`;
  }
  const cell = (label, val, sub) => `<div><div class="kv-label">${label}</div><div class="kv-val" style="color:var(--accent);">${val}</div>${sub ? `<div style="font-size: var(--fs-body);color:var(--ink-muted);font-weight:600;margin-top:2px;">${sub}</div>` : ""}</div>`;
  return `<div class="kv-grid">
      ${cell("매매 추정시세", escapeHtml(saleTxt), "이 필지 실거래 기반")}
      ${cell("적정 전세", escapeHtml(jTxt), j ? `${fmtUnitManPerPyeong(j.unit_man_py)} · ${j.n}건` : "전세 표본 없음")}
      ${cell("적정 월세", escapeHtml(mTxt), m ? `범위 월 ${m.rent_low_man}~${m.rent_high_man}만원 · ${m.n}건` : "월세 표본 없음")}
      ${cell("전세가율", escapeHtml(ratioTxt), "적정 전세 ÷ 매매 추정시세")}
    </div>
    <div style="font-size: var(--fs-body);color:var(--ink-muted);line-height:1.55;margin-top:6px;word-break:keep-all;">${meta}${rm.note ? ` ${helpTipHtml(`<span class="vh-title">적정 매매·전세·월세 시세 안내</span><span class="vh-row"><span class="vh-k">출처</span> ${escapeHtml(rm.source || "")}${rm.basisTime ? ` · 기준 ${escapeHtml(rm.basisTime)}` : ""}</span><span class="vh-row">· ${escapeHtml(rm.note)}</span>`, "적정 시세 출처·안내 보기")}` : ""}</div>`;
}
function renderRentMarketHtml(p) {
  const pk = p.propKind || "";
  if (["연립·다세대", "아파트", "오피스텔"].indexOf(pk) < 0) return "";
  const rm = p.rentMarket;
  if (!rm) return "";
  const areaTxt = rm.target_area_m2
    ? (isPyeongUnit() ? `전용 ${fmtDecimalComma(rm.target_area_m2 / PYEONG_SQM, 1)}평` : `전용 ${fmtDecimalComma(rm.target_area_m2, 1)}㎡`)
    : "";
  return `<div class="info-card" id="rentMarketCard">
    <h3>적정 매매 · 전세 · 월세 시세 <span class="val-badge" style="margin-left:4px;">참고</span>${areaTxt ? ` <span style="font-weight:600;color:var(--ink-muted);font-size: var(--fs-body);">${escapeHtml(areaTxt)} 기준</span>` : ""}</h3>
    ${renderRentMarketBodyHtml(p)}
  </div>`;
}

/* ── [2026.12.26.6] 아파트 건물 탭 — 동별 현황 아래 단면도 `적정 매매·전세·월세 시세` ── */
function aptRentUnitPrices(p, mode) {
  const v = p.valuation || {};
  const use = (typeof activeValuation === "function" ? activeValuation(p) : null) || (v.ok ? v : (v.fallback || null));
  const rm = p.rentMarket || {};
  const out = { unit: 0, monthRent: 0, monthDep: 0, source: "" };
  if (mode === "sale") {
    if (use && Number(use.unit_man_py) > 0) { out.unit = Number(use.unit_man_py); out.source = use.badge || "추정시세"; }
  } else if (mode === "jeonse") {
    if (rm.jeonse && Number(rm.jeonse.unit_man_py) > 0) { out.unit = Number(rm.jeonse.unit_man_py); out.source = `전세 실거래 ${rm.jeonseN || (rm.jeonse && rm.jeonse.n) || 0}건`; }
  } else {
    const py = Number(rm.target_area_pyeong) || 0;
    if (rm.monthly && Number(rm.monthly.rent_man) > 0 && py > 0) {
      out.monthRent = Math.round((Number(rm.monthly.rent_man) / py) * 10) / 10;
      out.monthDep = Math.round((Number(rm.monthly.deposit_man || 0) / py) * 10) / 10;
      out.source = `월세 실거래 ${rm.monthlyN || (rm.monthly && rm.monthly.n) || 0}건`;
    }
  }
  return out;
}
/* [2026.12.26.7] 아파트 건물 탭 적정 시세 — 층 → 호실 선택(전유부 지연 조회·캐시) + 선택한 1호실 시세 강조 */
/* [2026.12.27.1] 호실 공급평형 — 직방 공식 공급평형(areaInfos → valuation.pyeong_types)이 전용면적과 맞으면 그 값을,
   없으면 건축물대장 전유부(공급 = 전용 + 주거공용)의 supply_p / supply_pyeong / supply_m2 를 쓴다. */
function hoLabel(ho) {
  const s = String(ho == null ? "" : ho).trim();
  if (!s) return "";
  return /호$/.test(s) ? s : (s + "호");
}
function roomSupplyInfo(p, room) {
  const ex = Number(room && room.exclusive_m2) || 0;
  const types = (p && p.valuation && Array.isArray(p.valuation.pyeong_types)) ? p.valuation.pyeong_types : [];
  if (ex > 0 && types.length) {
    let best = null, bestD = 99;
    types.forEach(x => {
      const a = Number(x && x.area_m2) || 0;
      if (a <= 0) return;
      const d = Math.abs(a - ex);
      if (d <= Math.max(0.6, a * 0.01) && d < bestD) { best = x; bestD = d; }
    });
    if (best && Number(best.supply_pyeong) > 0) {
      return {
        supply_m2: Number(best.supply_m2) || (Number(best.supply_pyeong) * PYEONG_SQM),
        supply_p: Number(best.supply_pyeong),
        supply_pyeong: Math.round(Number(best.supply_pyeong)),
        source: "직방 공급평형",
      };
    }
  }
  const supM2 = Number(room && room.supply_m2) || 0;
  const supP = Number(room && room.supply_p) || (supM2 > 0 ? supM2 / PYEONG_SQM : 0);
  return { supply_m2: supM2, supply_p: Math.round(supP * 10) / 10, supply_pyeong: Math.round(supP), source: "전유부" };
}
function supplyLabelByMode(sup) {
  if (!sup) return "";
  if (isPyeongUnit()) return sup.supply_pyeong > 0 ? `공급 ${sup.supply_pyeong}평형` : "";
  const m2 = Number(sup.supply_m2) > 0 ? Number(sup.supply_m2) : (sup.supply_p > 0 ? sup.supply_p * PYEONG_SQM : 0);
  return m2 > 0 ? `공급 ${Math.round(m2)}㎡` : "";
}
function fmtSupplyMain(p, room) { return supplyLabelByMode(roomSupplyInfo(p, room)); }
function roomAreaMainLabel(sqm) {
  // 단독 면적 표시 — 평수 단독 표시는 항상 공급면적 기준(공급 ○○평형), ㎡ 모드는 공급 ○○㎡
  if (!(Number(sqm) > 0)) return "";
  return isPyeongUnit() ? `공급 ${Math.round(Number(sqm) / PYEONG_SQM)}평형` : `공급 ${Math.round(Number(sqm))}㎡`;
}
/* 호실별 시세 한 줄(평↔㎡ 연동) — 매매·전세·월세 모두 전용면적 × 전용 단가로 계산한다 */
function roomUnitEstimate(p, room, mode) {
  const excl = Number(room.exclusive_m2) || 0;
  const py = excl / PYEONG_SQM;
  if (!(py > 0)) return `<span style="color:var(--ink-muted);">면적 없음</span>`;
  const prices = aptRentUnitPrices(p, mode);
  if (mode === "monthly") {
    if (!(prices.monthRent > 0)) return `<span style="color:var(--ink-muted);">표본 없음</span>`;
    return `보증금 ${fmtManShort(py * prices.monthDep)} / 월 ${fmtManCommaNum(py * prices.monthRent)}만원`;
  }
  if (!(prices.unit > 0)) return `<span style="color:var(--ink-muted);">표본 없음</span>`;
  return `${mode === "jeonse" ? "전세 " : ""}약 ${fmtManShort(py * prices.unit)}`;
}
/* [2027.01.01.7] .73 6번 — 호실 줄: 공급평형·전용면적·시세 금액을 각각 nowrap 덩어리로 묶어
   '월 87만 / 원' · '12.1 / 평' 처럼 글자 중간에서 줄바꿈되던 문제를 고친다 */
function roomLineHtml(p, room, mode) {
  const supLbl = fmtSupplyMain(p, room);
  return `<div class="room-line" style="padding:2px 0;border-top:1px dashed var(--border);"><span class="rl-main"><strong>${escapeHtml(hoLabel(room.ho))}</strong> ${supLbl ? `<span class="rl-area"><b style="color:var(--ink);">${escapeHtml(supLbl)}</b></span>` : ""} <span class="rl-area"><span style="color:var(--ink-muted);">전용 ${fmtSqm(room.exclusive_m2)}</span></span></span><span class="rl-est" style="font-weight:800;color:var(--accent);">${roomUnitEstimate(p, room, mode)}</span></div>`;
}
/* 동별 전유부 조회 결과(지연 조회 캐시) — 다동 단지는 동 이름, 단일동 공동주택은 exclusive_parts.rooms 를 바로 쓴다 */
function unitRoomsFor(p, dongName) {
  const pnu = (p && (p.pnu || p.storePnu)) || "";
  if (!pnu) return { rooms: [], loading: false, errMsg: "" };
  const ep = p.exclusiveParts || null;
  const epRooms = (ep && Array.isArray(ep.rooms)) ? ep.rooms : [];
  if (!dongName) {
    return { rooms: epRooms, loading: false, errMsg: epRooms.length ? "" : ((ep && ep.note) || "이 건물의 호실(전유부) 정보가 없습니다.") };
  }
  // [2026.12.27.12] 조회 응답(exclusiveParts)에 이미 호실이 있으면 동 이름으로 걸러 바로 쓴다(불필요한 지연 조회 생략)
  if (epRooms.length) {
    const nd = s => String(s || "").replace(/\s+/g, "");
    const want = nd(dongName);
    const hit = epRooms.filter(r => { const d = nd(r && r.dong); return d === want || (d + "동") === want || (want + "동") === d; });
    if (hit.length) return { rooms: hit, loading: false, errMsg: "" };
  }
  const cacheKey = shopExclCacheKey(p, dongName);
  let data = SHOP_EXCL.data[cacheKey] || null;
  let loading = false;
  if (!data) {
    data = ensureShopExcl(p, dongName);
    loading = !SHOP_EXCL.tried[cacheKey];
  }
  const rooms = (data && Array.isArray(data.rooms)) ? data.rooms : [];
  const errMsg = loading ? "호실(전유부) 정보를 불러오는 중…"
    : (rooms.length ? "" : (SHOP_EXCL.err[cacheKey] || "이 동의 호실(전유부) 정보가 없습니다."));
  return { rooms, loading, errMsg };
}
function aptRoomPickerState(p, dongName) {
  const pnu = (p && (p.pnu || p.storePnu)) || "";
  const key = pnu + "|" + String(dongName || "");
  if (appState.aptRoomKey !== key) {
    appState.aptRoomKey = key;
    appState.aptRoomFloor = "";
    appState.aptRoomHo = "";
  }
  const rr = unitRoomsFor(p, dongName);
  const rooms = rr.rooms;
  const floors = [];
  rooms.forEach(r => { const f = String((r && r.floor) || "").trim(); if (f && floors.indexOf(f) === -1) floors.push(f); });
  floors.sort((a, b) => floorSortRank(b) - floorSortRank(a));
  const selFloor = floors.indexOf(appState.aptRoomFloor) >= 0 ? appState.aptRoomFloor : "";
  const floorRooms = selFloor
    ? rooms.filter(r => String((r && r.floor) || "").trim() === selFloor).slice().sort((a, b) => String(a.ho).localeCompare(String(b.ho), "ko", { numeric: true }))
    : [];
  const selHo = floorRooms.some(r => String(r.ho) === String(appState.aptRoomHo)) ? String(appState.aptRoomHo) : "";
  const selRoom = selHo ? (floorRooms.find(r => String(r.ho) === selHo) || null) : null;
  return { pnu, key, rooms, floors, selFloor, floorRooms, selHo, selRoom, loading: rr.loading, errMsg: rr.errMsg };
}
function renderAptRoomEstHtml(p, dongName, selRoom) {
  if (!selRoom) return "";
  const excl = Number(selRoom.exclusive_m2) || 0;
  const sup = roomSupplyInfo(p, selRoom);
  const supLbl = supplyLabelByMode(sup);
  const roomPy = excl > 0 ? excl / PYEONG_SQM : 0;
  const pyMode = isPyeongUnit();
  const areaTxt = pyMode ? `전용 ${fmtDecimalComma(roomPy, 1)}평` : `전용 ${fmtDecimalComma(excl, 1)}㎡`;
  const curMode = rentModeTabState(appState.aptRentTab, "sale");
  const saleP = aptRentUnitPrices(p, "sale");
  const jeonseP = aptRentUnitPrices(p, "jeonse");
  const monthlyP = aptRentUnitPrices(p, "monthly");
  const row = (mode, label, valHtml, subHtml) => `<div class="apt-room-est-row${curMode === mode ? " on" : ""}"><span class="are-k">${label}</span><span class="are-v">${valHtml}${subHtml ? `<span class="are-s">${subHtml}</span>` : ""}</span></div>`;
  /* [2026.12.27.1] 산출식은 실제로 곱한 원천 기준 그대로 — 평 모드는 전용 ○○평 × 전용평당 ○○○만원, ㎡ 모드는 전용 ○○㎡ × ○○○만원/㎡ */
  const perUnit = (manPerPy) => pyMode
    ? `전용평당 ${fmtManCommaNum(manPerPy)}만원`
    : `${fmtManCommaNum(manPerPy / PYEONG_SQM)}만원/㎡`;
  let saleVal = "표본 없음", saleSub = "";
  if (saleP.unit > 0 && roomPy > 0) { saleVal = `약 ${fmtManShort(roomPy * saleP.unit)}`; saleSub = `${areaTxt} × ${perUnit(saleP.unit)} (추정시세)`; }
  let jeonseVal = "표본 없음", jeonseSub = "";
  if (jeonseP.unit > 0 && roomPy > 0) { jeonseVal = `보증금 약 ${fmtManShort(roomPy * jeonseP.unit)}`; jeonseSub = `${areaTxt} × ${perUnit(jeonseP.unit)} (전세 실거래)`; }
  let monthlyVal = "표본 없음", monthlySub = "";
  if (monthlyP.monthRent > 0 && roomPy > 0) {
    monthlyVal = `보증금 ${fmtManShort(roomPy * monthlyP.monthDep)} / 월 ${fmtManCommaNum(roomPy * monthlyP.monthRent)}만원`;
    monthlySub = pyMode
      ? `${areaTxt} × 월 ${fmtManCommaNum(monthlyP.monthRent)}만원/평 · 보증금 ${fmtManCommaNum(monthlyP.monthDep)}만원/평`
      : `${areaTxt} × 월 ${fmtManCommaNum(monthlyP.monthRent / PYEONG_SQM)}만원/㎡ · 보증금 ${fmtManCommaNum(monthlyP.monthDep / PYEONG_SQM)}만원/㎡`;
  }
  const head = `<div class="apt-room-est-head">📍 ${escapeHtml(dongName)} ${escapeHtml(hoLabel(selRoom.ho))} <small>· ${escapeHtml(String(selRoom.floor || ""))}${supLbl ? ` · <b>${escapeHtml(supLbl)}</b>` : ""} · 전용 ${fmtSqm(excl)}${selRoom.use ? ` · ${escapeHtml(String(selRoom.use))}` : ""} · 1호실 기준</small>${helpTipHtml(`<span class="vh-title">호실별 추정시세 안내</span><span class="vh-row">· 선택한 1호실의 전용면적 × ${escapeHtml(dongName || "이 건물")} 전용 ${pyMode ? "평당" : "㎡당"} 시세(보는 탭 강조)</span><span class="vh-row">· 실제 거래가·호가 아님 · 참고용</span>`, "호실별 추정시세 안내 보기")}</div>`;
  return `<div class="apt-room-est" id="aptRoomEst">${head}
    <div class="apt-room-est-grid">
      ${row("sale", "💰 매매(추정시세)", saleVal, saleSub)}
      ${row("jeonse", "🔑 전세보증금", jeonseVal, jeonseSub)}
      ${row("monthly", "🔑 월세", monthlyVal, monthlySub)}
    </div>
  </div>`;
}
/* [2026.12.27.12] 전유부(호실) 자료가 없을 때 공급평형 선택 폴백 — 평형별 전용면적 × 전용 시세로 적정 시세를 보여 준다 */
function renderAptPyeongEstHtml(p, pt, rm, mode) {
  if (!pt) return "";
  const areaM2 = Number(pt.area_m2) || 0;
  if (!(areaM2 > 0)) return "";
  const py = areaM2 / PYEONG_SQM;
  const pyMode = isPyeongUnit();
  const curMode = rentModeTabState(mode, "sale");
  const areaTxt = pyMode ? `전용 ${fmtDecimalComma(py, 1)}평` : `전용 ${fmtDecimalComma(areaM2, 1)}㎡`;
  const unitPy = Number(pt.unit_man_py) || 0;
  const saleVal = (Number(pt.est_total) > 0) ? `약 ${fmtEokShort(pt.est_total)}` : (unitPy > 0 ? `약 ${fmtManShort(py * unitPy)}` : "표본 없음");
  const saleSub = unitPy > 0 ? `${areaTxt} × ${pyMode ? `전용평당 ${fmtManCommaNum(unitPy)}만원` : `${fmtManCommaNum(unitPy / PYEONG_SQM)}만원/㎡`} (참고 추정시세)` : "";
  let jeonseVal = "표본 없음", jeonseSub = "";
  const j = (rm && rm.jeonse) || null;
  if (j && Number(j.unit_man_py) > 0) {
    jeonseVal = `보증금 약 ${fmtManShort(py * Number(j.unit_man_py))}`;
    jeonseSub = `${areaTxt} × ${pyMode ? `전용평당 ${fmtManCommaNum(Number(j.unit_man_py))}만원` : `${fmtManCommaNum(Number(j.unit_man_py) / PYEONG_SQM)}만원/㎡`} (전세 실거래)`;
  }
  let monthlyVal = "표본 없음", monthlySub = "";
  const m = (rm && rm.monthly) || null;
  const tpy = Number(rm && rm.target_area_pyeong) || 0;
  if (m && Number(m.rent_man) > 0 && tpy > 0) {
    const rentPy = Number(m.rent_man) / tpy, depPy = Number(m.deposit_man || 0) / tpy;
    monthlyVal = `보증금 ${fmtManShort(py * depPy)} / 월 ${fmtManCommaNum(py * rentPy)}만원`;
    monthlySub = pyMode ? `${areaTxt} × 월 ${fmtManCommaNum(rentPy)}만원/평` : `${areaTxt} × 월 ${fmtManCommaNum(rentPy / PYEONG_SQM)}만원/㎡`;
  }
  const row = (k, label, valHtml, subHtml) => `<div class="apt-room-est-row${curMode === k ? " on" : ""}"><span class="are-k">${label}</span><span class="are-v">${valHtml}${subHtml ? `<span class="are-s">${subHtml}</span>` : ""}</span></div>`;
  const head = `<div class="apt-room-est-head">🏠 ${escapeHtml(pyeongSupplyLabel(pt))} <small>· 전용 ${fmtSqm(areaM2)} · 1세대 기준</small>${helpTipHtml(`<span class="vh-title">평형별 추정시세 안내</span><span class="vh-row">· 호실(전유부) 자료가 없어</span><span class="vh-row">· 공급평형별 전용면적 × 전용 시세로 계산한 참고치입니다.</span>`, "평형별 추정시세 안내 보기")}</div>`;
  return `<div class="apt-room-est" id="aptPyeongEst">${head}
    <div class="apt-room-est-grid">
      ${row("sale", "💰 매매(추정시세)", saleVal, saleSub)}
      ${row("jeonse", "🔑 전세보증금", jeonseVal, jeonseSub)}
      ${row("monthly", "🔑 월세", monthlyVal, monthlySub)}
    </div>
  </div>`;
}
function renderAptRentCrossHtml(p) {
  const rm = p.rentMarket || null;
  const mode = rentModeTabState(appState.aptRentTab, "sale");
  const areaTxt = (rm && rm.target_area_m2)
    ? (isPyeongUnit() ? `전용 ${fmtDecimalComma(rm.target_area_m2 / PYEONG_SQM, 1)}평` : `전용 ${fmtDecimalComma(rm.target_area_m2, 1)}㎡`)
    : "";
  const tabsHtml = rentModeTabsHtml("aptRentTabs", "aptrent", mode, RENT_MODE_LABELS.apt, "공동주택 적정 시세 구분");
  const dd = p.dongData || null;
  const dongs = (dd && Array.isArray(dd.dongs)) ? dd.dongs : [];
  let dongName = (appState.bldDong && appState.bldDong !== "__shop__") ? appState.bldDong : "";
  if (!dongName || !dongs.some(d => d.name === dongName)) dongName = dongs.length ? dongs[0].name : "";
  const rows = ((dd && dd.floors_by_dong && dd.floors_by_dong[dongName]) || []).slice();
  const prices = aptRentUnitPrices(p, mode);
  const rp = aptRoomPickerState(p, dongName);
  const floorOpts = `<option value="">층 선택</option>` + rp.floors.map(f => `<option value="${escapeHtml(f)}"${rp.selFloor === f ? " selected" : ""}>${escapeHtml(f)}</option>`).join("");
  /* [2026.12.27.2] 호실 선택 라벨은 공급평형 기준 — 공급면적이 없을 때만 전용면적으로 보완 */
  const hoOpts = `<option value="">호실 선택</option>` + rp.floorRooms.map(r => {
    const sup = fmtSupplyMain(p, r) || (Number(r.exclusive_m2) > 0 ? `전용 ${fmtSqm(r.exclusive_m2)}` : "");
    return `<option value="${escapeHtml(String(r.ho))}"${rp.selHo === String(r.ho) ? " selected" : ""}>${escapeHtml(hoLabel(r.ho))}${sup ? ` · ${escapeHtml(sup)}` : ""}</option>`;
  }).join("");
  const pickerHtml = rp.floors.length ? `<div class="apt-room-pick" id="aptRoomPick">
    <span class="arp-lbl">층 → 호실</span>
    <select id="aptRoomFloorSel" aria-label="층 선택">${floorOpts}</select>
    <span class="arp-arrow">→</span>
    <select id="aptRoomHoSel" aria-label="호실 선택"${rp.selFloor ? "" : " disabled"}>${hoOpts}</select>
    ${rp.errMsg ? `<div class="arp-msg">${escapeHtml(rp.errMsg)}</div>` : ""}
  </div>${renderAptRoomEstHtml(p, dongName, rp.selRoom)}` : "";
  /* [2026.12.27.12] 전유부(호실) 자료가 없을 때 평형 선택 폴백 — 공급 24평형·32평형 등 평형별로 적정 시세를 본다 */
  const pyeongs = (typeof valuationPyeongList === "function") ? valuationPyeongList(p) : [];
  let pyeongFallbackHtml = "";
  if (!rp.rooms.length && !rp.loading && pyeongs.length >= 1) {
    const curKey = activePyeongKey(p);
    const hit = pyeongs.find(x => Number(x.pyeong_key) === Number(curKey)) || pyeongs[0];
    const chips = pyeongs.map(x => `<button type="button" role="tab" aria-selected="${Number(x.pyeong_key) === Number(hit && hit.pyeong_key)}" class="pyeong-chip${Number(x.pyeong_key) === Number(hit && hit.pyeong_key) ? " on" : ""}" data-aptrt-pyeong="${escapeHtml(String(x.pyeong_key))}">${escapeHtml(pyeongSupplyLabel(x))}</button>`).join("");
    pyeongFallbackHtml = `<div class="apt-pyeong-fallback" id="aptPyeongFallback">
      <div class="apf-head">층 → 호실 자료가 아직 없어 <b>평형 선택</b>으로 적정 시세를 보여 드려요.</div>
      <div class="pyeong-chips" role="tablist" aria-label="공급평형 선택">${chips}</div>
      ${renderAptPyeongEstHtml(p, hit, rm, mode)}
    </div>`;
  }
  /* [2026.12.27.1] 적정 시세 단면도 — 층 합계 대신 호실별(공급평형 + 매매·전세·월세). 호실 자료가 없을 때만 층별개요 합계로 보완 */
  let fls = [];
  if (rp.rooms.length) {
    const byRoomFloor = {};
    rp.rooms.forEach(r => { const k = String(r.floor || "층 미상").trim() || "층 미상"; (byRoomFloor[k] = byRoomFloor[k] || []).push(r); });
    fls = Object.keys(byRoomFloor).sort((a, b) => floorSortRank(b) - floorSortRank(a)).map(f => {
      const rs = byRoomFloor[f].slice().sort((a, b) => String(a.ho).localeCompare(String(b.ho), "ko", { numeric: true }));
      const kind = bldKindOf(f);
      const body = `<div class="floor-body">${rs.map(r => roomLineHtml(p, r, mode)).join("")}</div>`;
      const sig = rs.map(r => `${Math.round(Number(r.exclusive_m2) || 0)}|${roomSupplyInfo(p, r).supply_pyeong}|${roomUnitEstimate(p, r, mode)}`).join(",");
      const firstSup = rs.map(r => fmtSupplyMain(p, r)).filter(Boolean)[0] || "";
      return { floor: f, kind, html: bldRowHtml(kind, f, "", body), sig: `${rs.length}|${sig}`, sigLabel: `${rs.length}호 · ${firstSup}` };
    });
  } else {
    const byFloor = {};
    rows.forEach(r => { const k = r.floor || "-"; (byFloor[k] = byFloor[k] || []).push(r); });
    fls = Object.keys(byFloor).sort((a, b) => floorSortRank(b) - floorSortRank(a)).map(f => {
      const rs = byFloor[f];
      const areaM2 = rs.reduce((s2, r) => s2 + (Number(r.area) || 0), 0);
      const py = areaM2 / PYEONG_SQM;
      const useTxt = Array.from(new Set(rs.map(r => r.use || "아파트"))).join(" · ");
      let valHtml = `<span style="color:var(--ink-muted);">표본 없음</span>`;
      if (mode === "sale" || mode === "jeonse") {
        if (prices.unit > 0 && py > 0) valHtml = `약 ${fmtManShort(py * prices.unit)}`;
      } else if (prices.monthRent > 0 && py > 0) {
        valHtml = `보증금 ${fmtManShort(py * prices.monthDep)} / 월 ${Math.round(py * prices.monthRent).toLocaleString()}만원`;
      }
      const kind = bldKindOf(f);
      const body = `<div class="floor-body">
      <div class="floor-use">${escapeHtml(useTxt)} <span class="floor-area">· 층 면적 ${fmtSqm(areaM2)}</span></div>
      <div class="floor-est" style="display:flex;justify-content:space-between;gap:8px;font-size: var(--fs-body);"><span style="color:var(--ink-muted);">${escapeHtml(mode === "sale" ? "매매 추정(층 전체)" : (mode === "jeonse" ? "전세 추정(층 전체)" : "월세 추정(층 전체)"))}</span><span style="font-weight:800;color:var(--accent);">${valHtml}</span></div>
    </div>`;
      return { floor: f, kind, html: bldRowHtml(kind, f, "", body), sig: `${useTxt}|${Math.round(areaM2)}|${mode}|${valHtml}`, sigLabel: `${useTxt} · 층 면적 ${fmtSqm(areaM2)}` };
    });
  }
  const section = fls.length
    ? buildingFrameHtml(collapseFloorRows(fls))
    : `<div class="lp-note">${escapeHtml(rp.errMsg || `${dongName || "이 건물"} 호실·층별 자료가 없어 단면도를 그리지 못했습니다.`)}</div>`;
  const unitTxt = (mode === "monthly")
    ? (prices.monthRent > 0 ? (isPyeongUnit() ? `전용평당 월 ${fmtManCommaNum(prices.monthRent)}만원` : `전용 ㎡당 월 ${fmtManCommaNum(prices.monthRent / PYEONG_SQM)}만원`) : "월세 표본 없음")
    : (prices.unit > 0 ? (isPyeongUnit() ? `전용평당 ${fmtManCommaNum(prices.unit)}만원` : `전용 ㎡당 ${fmtManCommaNum(prices.unit / PYEONG_SQM)}만원`) : "표본 없음");
  const refBadge = (rm && rm.ref_label) ? ` <span class="val-badge" style="margin-left:4px;border-color:var(--amber);background:var(--amber-soft);color:var(--amber-ink);">${escapeHtml(rm.ref_label)}</span>` : "";
  /* [2026.12.28.6] 건물 탭 아코디언 개편 — 제목은 요약줄(renderAptRentCrossTitleHtml)로 옮기고 본문만 반환 */
  return `<div id="rentMarketCard" class="bldg-acc-inner">
    ${tabsHtml}
    ${pickerHtml}
    ${pyeongFallbackHtml}
    <div class="floor-summary"><span>🏢 ${escapeHtml(dongName || "이 건물")} 호실별 단면도 <strong>${rp.rooms.length ? `${rp.rooms.length}호` : `${fls.length}개 층`}</strong></span><span>${escapeHtml(unitTxt)}${helpTipHtml(`<span class="vh-title">호실별 단면도 자료 출처</span><span class="vh-row"><span class="vh-k">출처</span> ${escapeHtml(prices.source || "추정시세·전·월세 실거래")}</span><span class="vh-row">· 호실 전용면적(건축물대장 전유부) × 전용 단가 = 호실별 참고 추정치입니다.</span>`, "호실별 단면도 자료 출처 보기")}</span></div>
    ${section}
  </div>`;
}

function renderAptRentCrossTitleHtml(p) {
  const rm = p.rentMarket || null;
  const areaTxt = (rm && rm.target_area_m2)
    ? (isPyeongUnit() ? `전용 ${fmtDecimalComma(rm.target_area_m2 / PYEONG_SQM, 1)}평` : `전용 ${fmtDecimalComma(rm.target_area_m2, 1)}㎡`)
    : "";
  const refBadge = (rm && rm.ref_label) ? ` <span class="val-badge" style="margin-left:4px;border-color:var(--amber);background:var(--amber-soft);color:var(--amber-ink);">${escapeHtml(rm.ref_label)}</span>` : "";
  return `적정 매매 · 전세 · 월세 시세 ${refBadge || `<span class="val-badge" style="margin-left:4px;">참고</span>`}${areaTxt ? ` <span style="font-weight:600;color:var(--ink-muted);font-size: var(--fs-body);">${escapeHtml(areaTxt)} 기준</span>` : ""}`;
}

/* [2026.12.27.3] 나대지(건물 없음) 판별 — 건물 탭 '층별 적정 보증금·월세·권리금'(floorRentCard) 이중 차단.
   서버가 나대지를 '토지'로 분류하더라도, /api/lookup·/api/parcel_trades 응답에 건물이 없거나
   층별현황·연면적이 없는 필지에는 적정 추정치가 절대 보이지 않게 한다. */
function isVacantLandParcel(p) {
  if (!p) return false;
  if ((p.propKind || "") === "토지") return true;
  const fr = p.floorRent || null;
  const frMode = fr && fr.mode ? fr.mode : "";
  if (frMode === "land_only") return true;
  if (p.hasBuilding === false) return true; /* 응답의 building == null (건축물대장 없음) */
  const hasArea = Number(p.bldgSqm || 0) > 0;
  const hasFloors = Array.isArray(p.floorRows) && p.floorRows.length > 0;
  if (!hasArea && !hasFloors) {
    if (!p.buildingSource) return true; /* 건축물대장 출처·연면적·층별현황이 모두 없음 */
    if (frMode === "area_only") return true; /* 건물 정보 없이 나대지에 인근 상가 참고표가 붙은 경우 */
  }
  return false;
}

function renderFloorRentHtml(p) {
  const fr = p.floorRent;
  if (p.propKind === "아파트" || !fr || isVacantLandParcel(p)) return "";
  const rows = (Array.isArray(fr.rows) ? fr.rows.slice() : []).sort((a, b) => {
    return floorSortRank(b.floor || b.label || b.flrNoNm || b.flrNo) - floorSortRank(a.floor || a.label || a.flrNoNm || a.flrNo);
  });
  const radius = Number(fr.radius) || 700;
  const basisTxt = `반경 <strong>${radius}m</strong>${fr.expanded ? " (700m 표본 부족으로 확대)" : ""} · 임대 표본 <strong>${Number(fr.sampleN) || 0}건</strong>${fr.ownN ? ` · 해당 필지 호가 <strong>${fr.ownN}건</strong>` : ""} · 기준 ${escapeHtml(fr.basisTime || "")}`;
  const meta = `<div class="fr-meta">${basisTxt}<br>${escapeHtml(fr.source || "직방 상가·점포 임대 호가")}${fr.saleExcludedN ? ` · 매매 ${fr.saleExcludedN}건 제외` : ""} · 관리비·부가세 별도</div>`;
  if (!rows.length) {
    return `${meta}<div class="fr-none">인근에 비교할 상가 임대 호가 표본이 없습니다.</div><div class="fr-caveat">${escapeHtml(fmtUnitWordText(fr.caveat || ""))}</div>`;
  }
  const isBuilding = fr.mode === "building";
  const landNote = fr.mode === "land_only"
    ? `<div class="fr-land">건축물 없음(토지) · 인근 상권 층별 ${unitWord()} 임대 호가 참고 표입니다.</div>`
    : "";

  const ownBox = arr => {
    if (!arr || !arr.length) return "";
    return `<div class="fr-own">
      <div class="fr-own-head">해당 필지 현재 호가${arr.length > 1 ? ` ${arr.length}건` : ""}</div>
      ${arr.map(o => {
        const premTxt = (o.premium === null || o.premium === undefined)
          ? "권리금 정보 없음"
          : (Number(o.premium) > 0 ? `권리금 ${frFmtMan(o.premium)}` : "무권리");
        const areaTxt = "면적 " + fmtAreaFrom(o.areaM2, o.pyeong);
        return `<div class="fr-own-item">
          <div class="fr-own-price">보증금 ${frFmtMan(o.deposit)} / 월 ${Number(o.rent).toLocaleString()}만원</div>
          <div class="fr-own-sub">${premTxt} · ${escapeHtml(areaTxt)} · ${escapeHtml(o.floor || "")}${o.biz ? ` · ${escapeHtml(o.biz)}` : ""}</div>
          ${o.title ? `<div class="fr-own-title">${escapeHtml(o.title)}</div>` : ""}
          <div class="fr-own-src">직방 실시간 · 매칭: ${escapeHtml(o.match || "좌표 근접")}</div>
        </div>`;
      }).join("")}
    </div>`;
  };

  const rowsHtml = rows.map(r => {
    const hasArea = isBuilding && Number(r.areaM2) > 0;
    const areaTxt = hasArea ? "층 면적 " + fmtAreaFrom(r.areaM2, r.pyeong) : "";
    const sampleTxt = r.noSample
      ? "인근 표본 없음"
      : (r.supplement ? `반경 ${r.sampleRadius}m 보강 ${Number(r.sampleN)}건` : `${r.sampleRadius || radius}m 표본 ${Number(r.sampleN)}건`);
    const sampleCls = (r.supplement || r.noSample) ? "fr-sample supp" : "fr-sample";
    const cells = [];
    if (!r.noSample) {
      if (hasArea) {
        cells.push(`<div class="fr-cell"><span class="fr-k">적정 보증금</span><span class="fr-v">${frFmtMan(r.estDeposit)}</span><span class="fr-r">${frFmtMan(r.estDepositLow)} ~ ${frFmtMan(r.estDepositHigh)}</span></div>`);
        cells.push(`<div class="fr-cell"><span class="fr-k">적정 월세</span><span class="fr-v">${Number(r.estRent).toLocaleString()}만원</span><span class="fr-r">${Number(r.estRentLow).toLocaleString()} ~ ${Number(r.estRentHigh).toLocaleString()}만원</span></div>`);
        let premV, premR;
        if (r.estPremium === null || r.estPremium === undefined) { premV = "정보 없음"; premR = ""; }
        else if (Number(r.estPremium) === 0) { premV = "무권리(0)"; premR = (r.premiumZeroPct !== null && r.premiumZeroPct !== undefined) ? `무권리 ${r.premiumZeroPct}%` : ""; }
        else { premV = frFmtMan(r.estPremium); premR = `${frFmtMan(r.estPremiumLow)} ~ ${frFmtMan(r.estPremiumHigh)}`; }
        cells.push(`<div class="fr-cell"><span class="fr-k">권리금${r.premiumPosN > 0 ? ` (유권리 ${r.premiumPosN}건)` : ""}</span><span class="fr-v">${premV}</span><span class="fr-r">${premR}</span></div>`);
      } else {
        cells.push(`<div class="fr-cell"><span class="fr-k">${unitWord()} 보증금</span><span class="fr-v">${frFmtPy(r.depositPerPyeong)}</span><span class="fr-r">${frFmtPy(r.depositP25)} ~ ${frFmtPy(r.depositP75)}</span></div>`);
        cells.push(`<div class="fr-cell"><span class="fr-k">${unitWord()} 월세</span><span class="fr-v">${frFmtPy(r.rentPerPyeong)}</span><span class="fr-r">${frFmtPy(r.rentP25)} ~ ${frFmtPy(r.rentP75)}</span></div>`);
        let premV, premR;
        if (r.premiumPerPyeong === null || r.premiumPerPyeong === undefined) {
          premV = (r.premiumPosN === 0 && r.premiumZeroN > 0) ? "무권리(0)" : "정보 없음";
          premR = (r.premiumZeroPct !== null && r.premiumZeroPct !== undefined) ? `무권리 ${r.premiumZeroPct}%` : "";
        } else { premV = frFmtPy(r.premiumPerPyeong); premR = `${frFmtPy(r.premiumP25)} ~ ${frFmtPy(r.premiumP75)}`; }
        cells.push(`<div class="fr-cell"><span class="fr-k">${unitWord()} 권리금${r.premiumPosN > 0 ? ` (유권리 ${r.premiumPosN}건)` : ""}</span><span class="fr-v">${premV}</span><span class="fr-r">${premR}</span></div>`);
      }
    }
    let premLine = "";
    if (!r.noSample) {
      const bits = [];
      if (r.premiumPosN > 0) bits.push(`유권리 ${r.premiumPosN}건 중앙값 기준`);
      else if (r.premiumZeroN > 0) bits.push("유권리 사례 없음");
      if (r.premiumZeroPct !== null && r.premiumZeroPct !== undefined) bits.push(`무권리 ${r.premiumZeroPct}% (${r.premiumZeroN}건)`);
      if (r.premiumNoneN) bits.push(`권리금 정보 없음 ${r.premiumNoneN}건 제외`);
      if (bits.length) premLine = `<div class="fr-prem">권리금: ${bits.join(" · ")}</div>`;
    }
    const ownHere = ownBox(r.ownListings);
    const estBlock = r.noSample
      ? `${ownHere}<div class="fr-none">인근 해당 층 표본 없음</div>`
      : `${ownHere}${ownHere ? `<div class="fr-none" style="padding-top:5px;">주변 호가 추정(참고)</div>` : ""}<div class="fr-nums">${cells.join("")}</div>${premLine}`;
    const flLabel = r.label || r.floor || r.flrNoNm || r.flrNo || "";
    const flSub = (r.ledgerLabels && r.ledgerLabels !== flLabel) ? r.ledgerLabels : "";
    const kind = bldKindOf(flLabel || r.floor || r.label);
    const content = `<div class="fr-row">
      <div class="fr-head">
        ${areaTxt ? `<span class="fr-area">${escapeHtml(areaTxt)}</span>` : ""}
        <span class="${sampleCls}">${escapeHtml(sampleTxt)}</span>
      </div>
      ${estBlock}
    </div>`;
    return { kind, html: bldRowHtml(kind, flLabel, flSub, content) };
  });

  return `${meta}${landNote}${buildingFrameHtml(rowsHtml)}<div class="fr-caveat">${escapeHtml(fmtUnitWordText(fr.caveat || ""))}<br>${escapeHtml(fmtUnitWordText(fr.note || ""))}</div>`;
}

function fmtEokShort(won) {
  const n = Number(won) || 0;
  if (n <= 0) return "-";
  const man = n / 10000;
  if (man >= 10000) return `${fmtDecimalComma(man / 10000, 1)}억`;
  return `${Math.round(man).toLocaleString()}만`;
}

function fmtWonBig(won) {
  const n = Number(won) || 0;
  if (n <= 0) return "-";
  const jo = Math.floor(n / 1e12);
  const eok = Math.floor((n % 1e12) / 1e8);
  const man = Math.round((n % 1e8) / 1e4);
  const parts = [];
  if (jo) parts.push(`${jo}조`);
  if (eok) parts.push(`${eok.toLocaleString()}억`);
  if (man && !jo) parts.push(`${man.toLocaleString()}만원`);
  return parts.join(" ") || "-";
}

function fmtValYm(ym) {
  const s = String(ym || "");
  if (s.length >= 6 && /^\d{6}$/.test(s.slice(0, 6))) return `${s.slice(0, 4)}.${s.slice(4, 6)}`;
  return s;
}

function renderValuationSplit(use) {
  const sp = use && use.split;
  if (!sp || !sp.ok) return "";
  /* [2026.12.31.3] .49 — 6번: 나대지(pure_land)도 건물 있을 때와 같은 구조(.val-split-bar·.val-split-grid·하단 근거 줄)로 통일 —
     토지 100% / 건물 0% 막대 + 토지 추정가·평당가·공시지가 참고치 / 건물 0원 · 건물 없음 */
  const isPureLand = sp.mode === "pure_land";
  const landPct = isPureLand ? 100 : (Number(sp.land_share_pct) || 0);
  const bldPct = isPureLand ? 0 : (Number(sp.bld_share_pct) || 0);
  const landUnitWon = isPyeongUnit() ? Number(sp.land_unit_py || 0) : Number(sp.land_unit_sqm || 0);
  const bldUnitWon = isPyeongUnit() ? Number(sp.bld_unit_py || 0) : Number(sp.bld_unit_sqm || 0);
  const landUnitTxt = landUnitWon > 0 ? `${unitWord()} ${Math.round(landUnitWon / 10000).toLocaleString()}만원` : "-";
  const bldUnitTxt = bldUnitWon > 0 ? `${unitWord()} ${Math.round(bldUnitWon / 10000).toLocaleString()}만원` : "-";
  const jigaRatioTxt = sp.land_jiga_ratio !== null && sp.land_jiga_ratio !== undefined ? ` · 공시지가 ${Number(sp.land_jiga_ratio).toFixed(2)}배` : "";
  const unitCostRef = isPyeongUnit()
    ? `${Number(sp.bld_unit_man_py || 635).toLocaleString()}만원/평`
    : `${Number(sp.bld_unit_won_m2 || 1920997).toLocaleString()}원/㎡`;
  const modeLabel = isPureLand ? "나대지 · 토지 100%" : (sp.mode === "summation" ? "적산법 (독립 합산)" : (sp.bld_floor_applied ? "원가법 감가 역산 · 공시지가 최소 보정" : "원가법 감가 역산"));
  const landCompLine = sp.mode === "summation"
    ? `· 토지: 공시지가 합계 약 ${escapeHtml(fmtEokShort(sp.jiga_total))} × 순수 토지 배수 ${Number(sp.land_jiga_ratio || 0).toFixed(2)}배 (비교사례 ${Number(sp.land_comp_count || 0)}건 건물가 제외 중앙값 · 범위 ${Number(sp.land_ratio_low || 0).toFixed(2)}~${Number(sp.land_ratio_high || 0).toFixed(2)}배)<br>`
    : `· 공시지가 합계(참고): 약 ${escapeHtml(fmtEokShort(sp.jiga_total))}<br>`;
  const bldAmtTxt = isPureLand ? "0원" : `약 ${escapeHtml(fmtEokShort(sp.bld_est))}`;
  const bldSubTxt = isPureLand ? "건물 없음" : `${escapeHtml(bldUnitTxt)} · 잔가 ${Number(sp.bld_remain_pct || 0).toFixed(1)}%`;
  const pureLandFoot = isPureLand
    ? `<div class="val-split-sub" style="margin-top:5px;">${escapeHtml(sp.note || "나대지(토지) 물건으로 총 추정시세 전체가 토지 추정치입니다.")}${Number(sp.jiga_total) > 0 ? ` · 공시지가 합계(참고) 약 ${escapeHtml(fmtEokShort(sp.jiga_total))}` : ""}</div>`
    : "";
  return `
    <div class="val-split-box">
      <div class="val-split-head">
        <span>토지 / 건물 분리 추정 <span style="font-weight:600;color:var(--ink-muted);">(참고용)</span>${sp.bld_cost_split ? helpTipHtml(`<span class="vh-title">층별 용도 면적 분리 적용</span><span class="vh-row">· 상가 ${escapeHtml(fmtArea(sp.bld_cost_split.commercial_area_m2))} × ${Number(sp.bld_cost_split.commercial_unit_man_py || 635).toLocaleString()}만원/평</span><span class="vh-row">· 주택 ${escapeHtml(fmtArea(sp.bld_cost_split.residential_area_m2))} × ${Number(sp.bld_cost_split.residential_unit_man_py || 687.6).toLocaleString()}만원/평</span>`, "층별 용도 면적 분리 안내 보기") : ""}</span>
        <span style="font-size: var(--fs-body);color:var(--ink-muted);font-weight:600;">${escapeHtml(modeLabel)}</span>
      </div>
      <div class="val-split-bar" aria-hidden="true">
        <div class="val-split-bar-land" style="width:${landPct}%;"></div>
        <div class="val-split-bar-bld" style="width:${bldPct}%;"></div>
      </div>
      <div class="val-split-grid">
        <div class="val-split-item">
          <div class="val-split-lbl"><span><span class="val-split-dot" style="background:var(--accent);"></span>토지 추정</span><span>${landPct.toFixed(1)}%</span></div>
          <div class="val-split-amt">약 ${escapeHtml(fmtEokShort(sp.land_est))}</div>
          <div class="val-split-sub">${escapeHtml(landUnitTxt)}${escapeHtml(jigaRatioTxt)}</div>
        </div>
        <div class="val-split-item">
          <div class="val-split-lbl"><span><span class="val-split-dot" style="background:var(--amber);"></span>건물 추정</span><span>${bldPct.toFixed(1)}%</span></div>
          <div class="val-split-amt">${bldAmtTxt}</div>
          <div class="val-split-sub">${bldSubTxt}</div>
        </div>
      </div>
      ${pureLandFoot}
      ${sp.bld_floor_applied ? `<div class="val-split-sub" style="margin-top:5px;">· 토지 추정은 공시지가 총액(1.0배) 밑으로 내려가지 않도록 보정했고, 나머지를 건물값으로 잡았어요(합계 = 총 추정)</div>` : ""}
      ${sp.bld_exceeds_total ? `<div class="val-split-sub" style="color:var(--red);font-weight:700;margin-top:5px;">⚠ ${escapeHtml(sp.note)}</div>` : ""}
      ${Number(sp.bld_age_years || 0) >= 30 ? `<div class="val-old-badge"><div>⚠ 노후 건물 ${Number(sp.bld_age_years)}년${sp.bld_approval_year ? ` (${sp.bld_approval_year}년 사용승인)` : ""}</div><div>· ${escapeHtml(sp.bld_remain_rule || "노후(30년+) 지수감가 (반감기 25년 · 최소 5%)")} 적용</div><div>· 건물 상태·리모델링에 따라 실제 가치 차이가 클 수 있어요</div></div>` : ""}
    </div>`;
}

function shopHouseInfo(p) {
  const sh = (p && (p.shopHouse || (p.valuation && p.valuation.shop_house))) || null;
  return (sh && sh.is_shop_house) ? sh : null;
}

function shopHouseBadgeHtml(p) {
  const sh = shopHouseInfo(p);
  if (!sh) return "";
  return ` <span class="val-badge" style="margin-left:4px;border-color:var(--amber);background:var(--amber-soft);color:var(--amber-ink);" title="건축물대장 층별 용도에 주거와 상가가 함께 있는 건물">🏪 상가주택</span>`;
}

function valuationBase(p) {
  const v = p && p.valuation;
  if (!v) return null;
  return v.ok ? v : (v.fallback || null);
}
function valuationPyeongList(p) {
  const v = p && p.valuation;
  if (!v || !v.ok || !Array.isArray(v.pyeong_types) || v.pyeong_types.length < 2) return [];
  return v.pyeong_types;
}
function pyeongStateKey(p) { return (p && (p.pnu || p.jibun || "")) || ""; }
/* [2026.12.26.6] 평형 칩·표 라벨 — 직방 areaInfos 공식 공급면적 기준 공급평형만 표시(평↔㎡ 연동) */
function pyeongSupplyLabel(x) {
  /* [2026.12.27.1] 평수 단독 표시는 항상 공급면적 기준 — 평 모드는 `공급 49평형`, ㎡ 모드는 `공급 162㎡` */
  const supPy = Number(x && x.supply_pyeong);
  const supM2 = Number(x && x.supply_m2);
  if (supPy > 0) {
    if (isPyeongUnit()) return `공급 ${supPy}평형`;
    return supM2 > 0 ? `공급 ${Math.round(supM2)}㎡` : `공급 ${Math.round(supPy * PYEONG_SQM)}㎡`;
  }
  if (isPyeongUnit()) return String((x && (x.label || `전용 ${x.pyeong_key}평`)) || "");
  const am = Number(x && x.area_m2);
  return am > 0 ? `전용 ${Math.round(am)}㎡` : String((x && x.label) || "");
}
function activePyeongKey(p) {
  const list = valuationPyeongList(p);
  if (!list.length) return null;
  const st = appState.pyeongKey;
  const want = (st && st.pnu === pyeongStateKey(p)) ? st.key : null;
  if (want !== null && want !== undefined && list.some(x => String(x.pyeong_key) === String(want))) return Number(want);
  const def = p.valuation && p.valuation.pyeong_default;
  if (def !== null && def !== undefined && list.some(x => String(x.pyeong_key) === String(def))) return Number(def);
  return Number(list[0].pyeong_key);
}
function activeValuation(p) {
  const v = p && p.valuation;
  if (!v) return null;
  const base = v.ok ? v : (v.fallback || null);
  const list = valuationPyeongList(p);
  if (v.ok && list.length) {
    const key = activePyeongKey(p);
    const hit = list.find(x => Number(x.pyeong_key) === Number(key));
    if (hit) {
      const merged = Object.assign({}, hit);
      merged.pyeong_types = list;
      merged.pyeong_default = v.pyeong_default;
      merged.shop_house = v.shop_house || null;
      merged.target_lat = v.target_lat;
      merged.target_lng = v.target_lng;
      merged.missing_pyeongs = Array.isArray(v.missing_pyeongs) ? v.missing_pyeongs : [];
      merged.isPyeong = true;
      return merged;
    }
  }
  return base;
}
function fmtAreaDual(m2) {
  if (!(Number(m2) > 0)) return "-";
  const sqm = Number(m2).toFixed(1) + "㎡";
  const py = (Number(m2) / PYEONG_SQM).toFixed(1) + "평";
  return isPyeongUnit() ? `${py} (${sqm})` : `${sqm} (${py})`;
}
function fmtUnitPriceByMode(use) {
  if (!use) return "-";
  if (isPyeongUnit()) return Number(use.unit_man_py) > 0 ? `${Number(use.unit_man_py).toLocaleString()}만원/평` : "-";
  if (Number(use.est_unit_sqm) > 0) return `${Math.round(Number(use.est_unit_sqm) / 10000).toLocaleString()}만원/㎡`;
  return Number(use.unit_man_py) > 0 ? `${Math.round(Number(use.unit_man_py) / PYEONG_SQM).toLocaleString()}만원/㎡` : "-";
}

/* [2026.12.28.2] 추정시세 신뢰도 경고 — 특수 지목 · 초소형 필지 · 비교사례 부족 · 배수 괴리 · 호실 거래 */
function renderValuationWarnings(p) {
  const v = (p && p.valuation) || {};
  const use = (typeof activeValuation === "function") ? activeValuation(p) : null;
  const list = (Array.isArray(v.warnings) && v.warnings.length) ? v.warnings : ((use && Array.isArray(use.warnings)) ? use.warnings : []);
  if (!list.length) return "";
  return `<div class="val-warns">${list.map(w => `<span class="val-warn-badge${w.code === "unit_trade" ? " info" : ""}" title="${escapeHtml(w.text || "")}">⚠ ${escapeHtml(w.label || "")}</span>`).join("")}</div>
    <div class="val-warn-note">${list.map(w => `<div>· ${escapeHtml(w.text || w.label || "")}</div>`).join("")}</div>`;
}

/* [2026.12.28.6] 추정시세 신뢰도 배지 — 추정시세 제목 옆 짧은 배지 1개(높음/보통/낮음).
   서버의 valuation.warnings(및 평형별 use.warnings) · 표본 수(comp_count) · 산정 방식을 기준으로 판정하고,
   누르면 기존 `!` 산정 기준 팝업(valInfoHtml)이 열려 사유·신뢰구간을 확인할 수 있다. */
function valuationTrustInfo(p) {
  const v = (p && p.valuation) || null;
  if (!v) return null;
  const use = (typeof activeValuation === "function") ? activeValuation(p) : null;
  if (!use || !(Number(use.est_total) > 0)) return null;
  const warns = [];
  const seen = {};
  const addW = arr => (Array.isArray(arr) ? arr : []).forEach(w => {
    const c = String((w && w.code) || "");
    const k = c || String((w && w.label) || "");
    if (!k || seen[k]) return;
    seen[k] = 1;
    warns.push(w);
  });
  addW(v.warnings);
  addW(use.warnings);
  const hardCodes = ["special_jimok", "small_parcel", "few_comps", "discrepancy"];
  const hard = warns.filter(w => hardCodes.indexOf(String((w && w.code) || "")) >= 0);
  const info = warns.filter(w => String((w && w.code) || "") === "unit_trade");
  const compCount = Number(use.comp_count || v.comp_count || 0);
  const method = String(use.method || v.method || "");
  const isUnit = method === "apt_recent_median" || method === "unit_recent_median";
  const relaxed = !!(use.grade_filter && use.grade_filter.relaxed);
  const fellBack = !v.ok; /* 비교사례 부족 등으로 '단순 평당가 참고' 폴백만 있을 때 */
  if (fellBack || hard.length) {
    const why = hard.length
      ? hard.map(w => w.label || w.text || "").filter(Boolean).join(" · ")
      : "비교사례가 부족해 단순 평당가로 참고 추정한 금액입니다.";
    return { level: "low", label: "신뢰 낮음", codes: hard.map(w => String(w.code || "")), text: why };
  }
  const enough = isUnit ? compCount >= 3 : compCount >= 5;
  if (!warns.length && enough && !relaxed) {
    return {
      level: "high", label: "신뢰 높음", codes: [],
      text: isUnit ? `최근 실거래 ${compCount}건 기준` : `비교사례 ${compCount}건 · 신뢰도 경고 없음`,
    };
  }
  const why = [];
  info.forEach(w => why.push(w.label || w.text || ""));
  if (!enough) why.push(isUnit ? `최근 실거래 ${compCount}건(표본 적음)` : `비교사례 ${compCount}건(표본 적음)`);
  if (relaxed) why.push("급지 유사 필터 완화");
  return { level: "mid", label: "신뢰 보통", codes: info.map(w => String(w.code || "")), text: why.filter(Boolean).join(" · ") || "일반 추정" };
}
function valuationTrustBadgeHtml(p) {
  const t = valuationTrustInfo(p);
  if (!t) return "";
  const title = `추정시세 신뢰도: ${t.label}${t.text ? " · " + t.text : ""} — 누르면 산정 기준 팝업이 열립니다`;
  return `<button type="button" class="val-trust ${t.level}" id="btnValTrustBadge" data-trust="${t.level}" aria-label="추정시세 신뢰도 ${escapeHtml(t.label)} · 산정 기준 보기" title="${escapeHtml(title)}"><span class="vt-dot" aria-hidden="true"></span>${escapeHtml(t.label)}</button>`;
}

/* [2027.01.01.21] .87 2번 — 기간 축약 단일 헬퍼: `2010.09~2026.10` → `10.09~26.10` */
function shortPeriodTxt(period) {
  const raw = String(period || "").trim();
  if (!raw || raw === "-") return raw || "-";
  return raw.split("~").map(part => String(part || "").trim().replace(/(?:19|20)(\d{2})\.?(\d{2})?/, (m, yy, mm) => mm ? `${yy}.${mm}` : yy)).join("~");
}

function renderValuationHero(p) {
  const v = p.valuation;
  /* [2026.12.29.8] 필수 실거래 비교사례가 지연으로 빠진 경우 — 불완전한 추정시세 숫자 대신 보류 안내 + 다시 조회 */
  if (p && p.partialBlocked) {
    return `
      <div class="val-hero val-hero-partial" id="valPartialBlocked">
        <div class="val-hero-top"><span class="val-hero-title">추정시세 <span style="font-weight:600;color:var(--ink-muted);font-size: var(--fs-body);">(참고용)</span></span><span class="val-badge muted" id="valPartialBadge">산정 보류</span></div>
        <div class="val-hero-sub val-partial-msg" id="valPartialMsg" style="line-height:1.6;word-break:keep-all;">실거래 비교사례 일부가 지연되어 추정시세를 보류했어요.<br>[다시 조회]를 눌러 주세요.</div>
        <div class="val-partial-actions" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" class="btn btn-primary" id="btnValPartialRetry" style="flex:0 0 auto;padding:7px 16px;min-height:34px;font-size:var(--fs-body);font-weight:800;cursor:pointer;">다시 조회</button>
          <span class="vi-note" style="font-size: var(--fs-body);color:var(--ink-muted);">실거래 응답이 늦어 일부 자료가 빠져 계산하지 않았습니다</span>
        </div>
      </div>`;
  }
  if (!v) {
    return `
      <div class="val-hero">
        <div class="val-hero-top"><span class="val-hero-title">추정시세 <span style="font-weight:600;color:var(--ink-muted);font-size: var(--fs-body);">(참고용)</span></span></div>
        <div class="val-hero-sub">${p.tradesLoading ? "추정시세를 계산하는 중…" : "이 필지는 주소·지번으로 조회하면 실제 공시지가·실거래로 추정시세를 계산합니다."}</div>
      </div>`;
  }
  const use = activeValuation(p);
  if (!use) {
    return `
      <div class="val-hero">
        <div class="val-hero-top"><span class="val-hero-title">추정시세 <span style="font-weight:600;color:var(--ink-muted);font-size: var(--fs-body);">(참고용)</span></span><span class="val-badge muted">산정 보류</span></div>
        <div class="val-hero-sub">${escapeHtml(v.reason || "추정시세를 계산할 자료가 부족합니다.")}</div>
      </div>`;
  }
  const isJiga = use.method === "jiga_ratio";
  const badge = fmtUnitWordText(v.ok ? (v.badge || "추정시세") : (use.badge || "단순 평당가 참고 추정"));
  let unitMan = 0;
  if (isPyeongUnit()) {
    if (Number(use.est_pyeong) > 0) unitMan = Math.round(Number(use.est_pyeong) / 10000);
  } else if (Number(use.est_unit_sqm) > 0) {
    unitMan = Math.round(Number(use.est_unit_sqm) / 10000);
  } else if (Number(use.est_pyeong) > 0) {
    unitMan = Math.round(Number(use.est_pyeong) / PYEONG_SQM / 10000);
  }
  const areaTxt = `${isJiga ? "대지 " : ""}${unitWord()} ${unitMan > 0 ? `${unitMan.toLocaleString()}만원` : "-"}`;
  const isUnitHouse = ["연립·다세대", "아파트", "오피스텔"].indexOf(p.propKind || "") >= 0 && Number(use.target_area) > 0;
  /* [2026.12.27.1] 단독 평수 표시는 공급면적 기준 — 직방 공급평형(선택 평형)→전유부 공급면적 순으로 찾고, 없을 때만 전용으로 표기 */
  let supplyPyeong = Number(use.supply_pyeong) || 0;
  let supplyM2 = Number(use.supply_m2) || 0;
  if (isUnitHouse && !(supplyPyeong > 0) && !(supplyM2 > 0) && p.exclusiveParts && Array.isArray(p.exclusiveParts.rooms)) {
    const hitRoom = p.exclusiveParts.rooms.find(r => Math.abs((Number(r.exclusive_m2) || 0) - Number(use.target_area)) <= 0.6);
    if (hitRoom) { const si = roomSupplyInfo(p, hitRoom); supplyPyeong = si.supply_pyeong || 0; supplyM2 = si.supply_m2 || 0; }
  }
  const basisAreaTxt = isUnitHouse
    ? (supplyPyeong > 0 && isPyeongUnit() ? `공급 ${supplyPyeong}평형`
      : (supplyM2 > 0 ? `공급 ${Math.round(supplyM2)}㎡`
        : (isPyeongUnit() ? `전용 ${fmtDecimalComma(Number(use.target_area) / PYEONG_SQM, 1)}평` : `전용 ${fmtDecimalComma(Number(use.target_area), 1)}㎡`)))
    : "";
  const plist = valuationPyeongList(p);
  const curKey = plist.length ? activePyeongKey(p) : null;
  const curHit = plist.length ? (plist.find(x => Number(x.pyeong_key) === Number(curKey)) || null) : null;
  const curLabel = curHit ? pyeongSupplyLabel(curHit) : "";
  const missList = (v && Array.isArray(v.missing_pyeongs)) ? v.missing_pyeongs : ((use && Array.isArray(use.missing_pyeongs)) ? use.missing_pyeongs : []);
  const missTxt = missList.map(m => (isPyeongUnit() ? `공급 ${Number(m.pyeong)}평형` : `공급 ${Math.round(Number(m.m2 || (Number(m.pyeong) * PYEONG_SQM)))}㎡`)).filter(Boolean).join(" · ");
  /* [2027.01.01.21] .87 2·3번 — 평형별 추정시세 표: 컨테이너(사이드바 폭)에 맞춰
     좁을 때 헤더 축약 · 기간 축약(10.09~26.10) · 아주 좁으면 기간 열 자동 숨김(잘림 0).
     [2027.01.01.21] .87 3번 — 표 아래 `기간·표본 기준 ?` 줄(이중 툴팁)은 삭제. */
  const pyeongHtml = plist.length ? `
    <div class="pyeong-chips" id="pyeongChips" role="tablist" aria-label="공급평형 선택">
      ${plist.map(x => `<button type="button" role="tab" aria-selected="${Number(x.pyeong_key) === Number(curKey) ? "true" : "false"}" class="pyeong-chip${Number(x.pyeong_key) === Number(curKey) ? " on" : ""}" data-pyeong="${escapeHtml(String(x.pyeong_key))}">${escapeHtml(pyeongSupplyLabel(x))}</button>`).join("")}
    </div>
    <div class="pyeong-table-wrap">
    <table class="pyeong-table" id="pyeongTable" aria-label="평형별 추정시세 비교">
      <thead><tr><th class="pt-col-label"><span class="pt-h-full">${escapeHtml(isPyeongUnit() ? "평형별 추정시세" : "면적별 추정시세")}</span><span class="pt-h-short">${escapeHtml(isPyeongUnit() ? "평형" : "면적")}</span></th><th class="pt-col-area"><span class="pt-h-full">전용면적</span><span class="pt-h-short">전용</span></th><th class="pt-col-est">추정시세</th><th class="pt-col-unit">${escapeHtml(isPyeongUnit() ? "만원/평" : "만원/㎡")}</th><th class="pt-col-period">기간</th><th class="pt-col-sample">표본</th></tr></thead>
      <tbody>${plist.map(x => {
        const unitTxt = isPyeongUnit()
          ? (Number(x.unit_man_py) > 0 ? Number(x.unit_man_py).toLocaleString() : "-")
          : (Number(x.est_unit_sqm) > 0 ? Math.round(Number(x.est_unit_sqm) / 10000).toLocaleString() : (Number(x.unit_man_py) > 0 ? Math.round(Number(x.unit_man_py) / PYEONG_SQM).toLocaleString() : "-"));
        const periodFull = String(x.period || "-");
        const periodShort = shortPeriodTxt(periodFull);
        return `<tr class="${Number(x.pyeong_key) === Number(curKey) ? "on" : ""}" data-pyeong-row="${escapeHtml(String(x.pyeong_key))}">
          <td class="pt-col-label">${escapeHtml(pyeongSupplyLabel(x))}</td>
          <td class="pt-col-area">${escapeHtml(isPyeongUnit() ? (Number(x.area_m2) / PYEONG_SQM).toFixed(1) + "평" : Number(x.area_m2).toFixed(1) + "㎡")}</td>
          <td class="pt-col-est">약 ${escapeHtml(fmtEokShort(x.est_total))}</td>
          <td class="pt-col-unit">${escapeHtml(unitTxt)}</td>
          <td class="pt-col-period"><span class="pt-period-full">${escapeHtml(periodFull)}</span><span class="pt-period-short">${escapeHtml(periodShort)}</span></td>
          <td class="pt-col-sample">${Number(x.comp_count || 0)}건</td>
        </tr>`;
      }).join("")}</tbody>
    </table>
    </div>
    ${missTxt ? `<div class="vi-note" id="pyeongMissingNote" style="margin-top:4px;color:var(--amber-ink);">표본 없음: ${escapeHtml(missTxt)}</div>` : ""}` : "";
  // [2026.12.28.3] 메인 추정시세 카드 초깔끔화 — 단일 추정시세 숫자 + ! 버튼만.
  //   범위(신뢰구간) · 계산 방식(적산법 등) · 경고 배지/사유는 모두 `산정 기준`(!) 팝업 안에서 상세히 보여 준다.
  // [2026.12.28.8] 토지/건물 비율 막대(renderValuationSplit)는 .val-hero-sub 바로 아래에 복구한다(범위·경고 박스는 넣지 않음).
  return `
    <div class="val-hero">
      <div class="val-hero-top">
        <span class="val-hero-title" style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span>추정시세</span>${valuationTrustBadgeHtml(p)}${shopHouseBadgeHtml(p)}
          <button type="button" id="btnValInfoModal" aria-label="추정시세 산정 기준 보기" style="width:22px;height:22px;border-radius:999px;border:0;background:transparent;color:var(--accent);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;opacity:.92;transition:transform .12s,opacity .12s;" onmouseover="this.style.transform='scale(1.12)';this.style.opacity='1';" onmouseout="this.style.transform='';this.style.opacity='.92';">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12.5"/><circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none"/></svg>
          </button>
        </span>
      </div>
      ${pyeongHtml}
      <div class="val-hero-main">
        <span class="val-hero-amount">약 ${escapeHtml(fmtEokShort(use.est_total))}</span>
      </div>
      <div class="val-hero-sub">${escapeHtml(areaTxt)}${isUnitHouse ? ` <span class="val-basis-area">(${escapeHtml(basisAreaTxt)} · 1세대 기준)</span>` : ""}${isJiga && Number(use.comp_radius_m) > 500 ? ` <span class="val-basis-area val-radius-note">· 반경 ${escapeHtml(fmtRadiusM(use.comp_radius_m))} 기준</span>` : ""}</div>
      ${renderValuationSplit(use)}
    </div>`;
}

/* [2026.12.28.7] 최근 실거래 카드 — 대표 거래·매물가 카드를 개편.
   최신 거래 1건의 거래 연월(YYYY.MM) · 거래 유형 · 면적(전용/대지 기준) · 층 · 호실/지분 여부를 보여 주고,
   매매 거래면 `2021.05 실거래 3.3억 → 현재 추정 4.6억 (+39% · +1.3억)` 비교 1줄을 붙인다.
   카드(또는 `실거래 탭 보기 →` 버튼)를 누르면 실거래 탭으로 이동한다. */
/* [2026.12.29.4] 최근 매매 실거래 선택 — 호실(1세대) 추정시세와 건물 전체(통매매)를 섞지 않는다.
   · 아파트·연립·다세대·오피스텔: 전용면적 ±35% 이내의 호실 거래를 우선 선택
   · 적합한 호실 거래가 없고 통매매/단독/타유형 거래만 있으면 whole=true + 배지('건물 전체(통매매)' 또는 '참고 거래')를 붙이고 비교 1줄을 숨긴다 */
function pickSaleTrade(p) {
  const items = (Array.isArray(p && p.exactTradeItems) ? p.exactTradeItems : []).filter(it =>
    it && !it.prevBuilding && ["전세", "월세"].indexOf(it.dealType || "") < 0 && Number(it.amountMan) > 0);
  if (!items.length) return null;
  const pk = String((p && p.propKind) || "");
  const isUnitHouse = ["아파트", "연립·다세대", "오피스텔"].indexOf(pk) >= 0;
  if (!isUnitHouse) return { it: items[0], whole: false, badge: "" };
  const use = (typeof activeValuation === "function") ? activeValuation(p) : ((p && p.valuation) || null);
  const ta = Number((use && use.target_area) || (p && p.valuation && p.valuation.target_area) || 0);
  if (!(ta > 0)) return { it: items[0], whole: false, badge: "" };
  /* [2027.01.01.19] .85 1번 — 선택한 평형(전용면적)과 같은 면적의 최근 실거래만 고른다.
     · 허용 오차 최소: 전용면적이 가장 가까운 거래 묶음(오차 최소)을 찾는다
     · 같은 평형 판정 = 최소 오차가 3% 또는 0.8㎡ 이내 — 이 밖이면 다른 평형으로 본다
     · 같은 평형 거래가 없으면 noPyeong=true · nearest(인근 평형)로 정직하게 안내한다 */
  const withArea = items.filter(it => Number(it.areaSqm) > 0);
  if (!withArea.length) {
    const byHo = items.find(it => /호/.test(String(it.floor || "")));
    if (byHo) return { it: byHo, whole: false, badge: "" };
    return { it: null, whole: false, badge: "인근 평형 참고", noPyeong: true, nearest: items[0], nearestArea: 0 };
  }
  let best = null, bestD = Infinity;
  withArea.forEach(it => {
    const d = Math.abs(Number(it.areaSqm) - ta);
    if (d < bestD - 1e-9) { bestD = d; best = it; }
  });
  const tol = Math.max(0.8, ta * 0.03);
  if (best && bestD <= tol) {
    const bestArea = Number(best.areaSqm);
    const fit = items.filter(it => {
      const a = Number(it.areaSqm) || 0;
      return a > 0 && Math.abs(a - bestArea) <= 0.5;
    });
    if (fit.length) return { it: fit[0], whole: false, badge: "" };
  }
  return { it: null, whole: false, badge: "인근 평형 참고", noPyeong: true, nearest: best || items[0], nearestArea: best ? Number(best.areaSqm) : 0 };
}
function latestSaleTrade(p) {
  const picked = pickSaleTrade(p);
  return picked ? picked.it : null;
}

function tradeEstCompare(p) {
  const picked = pickSaleTrade(p);
  if (!picked || picked.whole || picked.noPyeong) return null; /* 통매매·타유형·다른 평형 거래는 호실 추정시세와 비교 1줄을 만들지 않는다 */
  const sale = picked.it;
  const use = (typeof activeValuation === "function") ? activeValuation(p) : null;
  if (!sale || !use || !(Number(use.est_total) > 0)) return null;
  const vv = (p && p.valuation) || {};
  const warns = (Array.isArray(vv.warnings) ? vv.warnings : []).concat(Array.isArray(use.warnings) ? use.warnings : []);
  if (warns.some(w => w && w.code === "unit_trade")) return null; /* 호실·지분 거래는 필지 전체 추정시세와 직접 비교 불가 */
  const tradeWon = Number(sale.amountMan) * 10000;
  const estWon = Number(use.est_total);
  if (!(tradeWon > 0) || !(estWon > 0)) return null;
  const diff = estWon - tradeWon;
  const pct = Math.round((estWon / tradeWon - 1) * 100);
  const ym = String(sale.dealYm || "").slice(0, 6);
  const ymTxt = ym.length === 6 ? `${ym.slice(0, 4)}.${ym.slice(4, 6)}` : (sale.dateText || "");
  let areaDiff = false;
  const ta = Number(use.target_area) || 0;
  if (["아파트", "연립·다세대", "오피스텔"].indexOf(String(p.propKind || "")) >= 0 && ta > 0 && Number(sale.areaSqm) > 0) {
    areaDiff = Math.abs(Number(sale.areaSqm) - ta) / ta > 0.07;
  }
  return {
    sale, ymTxt, tradeWon, estWon, diff, pct, areaDiff,
    text: `${ymTxt} 실거래 ${fmtEokShort(tradeWon)} → 현재 추정 ${fmtEokShort(estWon)} (${pct >= 0 ? "+" : ""}${pct}% · ${diff >= 0 ? "+" : "-"}${fmtEokShort(Math.abs(diff))})`,
  };
}

function repPriceCardHtml(p) {
  if (!p) return "";
  const pk = String(p.propKind || "");
  const isUnitHouse = ["아파트", "연립·다세대", "오피스텔"].indexOf(pk) >= 0;
  const label = isUnitHouse
    ? `최근 실거래 <small>${escapeHtml(pk)} · 전용면적 기준</small>`
    : "최근 실거래 <small>이 필지</small>";
  const items = Array.isArray(p.exactTradeItems) ? p.exactTradeItems : [];
  const picked = pickSaleTrade(p);
  const it = picked ? picked.it : (items[0] || null);
  const fmtItem = (x) => {
    const ym = String(x.dealYm || "").slice(0, 6);
    return ym.length === 6 ? `${ym.slice(0, 4)}.${ym.slice(4, 6)}` : (x.dateText || "");
  };
  /* [2027.01.01.19] .85 1번 — 선택한 평형에 최근 실거래가 없으면 다른 평형 거래를 대표로 보여 주지 않고
     "이 평형 최근 실거래 없음 (인근 평형 참고)"으로 정직하게 안내한다. */
  if (picked && picked.noPyeong) {
    const near = picked.nearest || null;
    const nAreaTxt = near && Number(near.areaSqm) > 0 ? fmtArea(near.areaSqm) : "";
    const nearSub = near ? [near.kind || "", nAreaTxt ? `인근 평형 ${nAreaTxt}` : "", near.floor ? (/층$/.test(String(near.floor)) ? String(near.floor) : `${near.floor}층`) : ""].filter(Boolean).join(" · ") : "";
    return `<div class="info-card rep-price-card" id="repPriceCard" role="button" tabindex="0" data-open-deals="1" title="누르면 실거래 탭으로 이동합니다" style="padding:10px 12px;cursor:pointer;">
    <div class="rep-top">
      <span class="kv-label">${label}</span>
      <span class="rep-date">${near ? escapeHtml(fmtItem(near)) : ""}</span>
    </div>
    <div class="rep-none-pyeong" id="repNoPyeongTrade" style="font-size:var(--fs-body);font-weight:800;color:var(--ink);line-height:1.5;word-break:keep-all;">이 평형 최근 실거래 없음 <span style="font-weight:600;color:var(--ink-muted);">(인근 평형 참고)</span></div>
    ${near ? `<div class="rep-sub">${escapeHtml(nearSub)} — ${escapeHtml(near.amountText || "-")} <span class="rep-tag whole" title="선택한 평형과 면적이 달라 대표 실거래로 쓰지 않고 참고로만 보여 줍니다">인근 평형 참고</span></div>` : ""}
    <div class="rep-foot">
      <span class="rep-src"></span>
      <button type="button" class="rep-deals-link vb-btn" data-open-deals="1">실거래 탭 보기 →</button>
    </div>
  </div>`;
  }
  if (!it) {
    return `<div class="info-card rep-price-card" id="repPriceCard" style="padding:10px 12px;">
      <div class="kv-label">${label}</div>
      <div class="kv-val" style="color:var(--ink-muted);font-size:var(--fs-body);">${escapeHtml(p.priceText || "실거래 내역 없음")}</div>
      <div class="rep-foot"><button type="button" class="rep-deals-link vb-btn" data-open-deals="1">실거래 탭 보기 →</button></div>
    </div>`;
  }
  const dt = it.dealType || "매매";
  const dtCls = dt === "매매" ? "sale" : (dt === "전세" ? "lease" : (dt === "월세" ? "monthly" : ""));
  const ym = String(it.dealYm || "").slice(0, 6);
  const ymTxt = ym.length === 6 ? `${ym.slice(0, 4)}.${ym.slice(4, 6)}` : (it.dateText || "");
  const flr = it.floor ? (/층$/.test(String(it.floor)) ? String(it.floor) : `${it.floor}층`) : "";
  const areaTxt = Number(it.areaSqm) > 0 ? `${it.areaQual || areaBasisLabel(it.kind, it.areaLabel)} ${fmtArea(it.areaSqm)}` : "";
  const subParts = [it.kind || "", areaTxt, flr].filter(Boolean);
  const vv = p.valuation || {};
  const warns = (Array.isArray(vv.warnings) ? vv.warnings : []);
  const unitWarn = warns.some(w => w && w.code === "unit_trade");
  const isWholeTrade = !!(picked && picked.whole);
  const cmp = isWholeTrade ? null : tradeEstCompare(p);
  return `<div class="info-card rep-price-card" id="repPriceCard" role="button" tabindex="0" data-open-deals="1" title="누르면 실거래 탭으로 이동합니다" style="padding:10px 12px;cursor:pointer;">
    <div class="rep-top">
      <span class="kv-label">${label}</span>
      <span class="rep-date">${escapeHtml(ymTxt)}</span>
    </div>
    <div class="rep-main">
      <span class="sim-deal-badge ${dtCls}">${escapeHtml(dt)}</span>
      <strong class="rep-amount">${escapeHtml(it.amountText || "-")}</strong>
    </div>
    <div class="rep-sub">${escapeHtml(subParts.join(" · "))}${unitWarn ? ` <span class="rep-tag" title="건물 일부(호실·지분) 거래라 필지 전체 추정시세와 직접 비교할 수 없습니다">호실·지분 거래</span>` : ""}${isWholeTrade ? ` <span class="rep-tag whole" title="건물 전체(통매매) 또는 추정시세(호실·1세대)와 맞지 않는 거래라 비교하지 않았습니다">${escapeHtml(picked.badge)}</span>` : ""}${it.prevBuilding ? ` <span class="prev-bldg-badge">참고 · 이전 건물</span>` : ""}</div>
    ${cmp ? `<div class="rep-compare" id="repCompareLine">${escapeHtml(cmp.text)}${cmp.areaDiff ? ` <span class="rep-compare-note">면적 상이(참고)</span>` : ""}</div>` : ""}
    <div class="rep-foot">
      <span class="rep-src">${it.source ? helpTipHtml(`<span class="vh-title">최근 실거래 자료 출처</span><span class="vh-row">${escapeHtml(it.source)}</span>`, "최근 실거래 자료 출처 보기") : ""}</span>
      <button type="button" class="rep-deals-link vb-btn" data-open-deals="1">실거래 탭 보기 →</button>
    </div>
  </div>`;
}

/* [2026.12.28.3] 유형 미확인(또는 기타 비거래 시설) 판별 — 자동 분석(추정시세·유사거래·매물·사업성·적정 시세)을 숨긴다.
   정적 필지가 아직 조회되지 않았거나 불러오는 중일 때는 유형을 숨기지 않는다. */
function isUnknownKindParcel(p) {
  if (!p) return false;
  const pk = String(p.propKind || "");
  if (pk === "기타") return true;
  if (pk) return false;
  return !!(p.tradesMeta || p.valuation || String(p.id || "").indexOf("custom_") === 0);
}
function kindUnknownNoticeHtml(p) {
  const pk = String((p && p.propKind) || "");
  const msg = pk === "기타"
    ? "기타 시설(학교 등)은 거래·추정시세 자동 분석 대상이 아닙니다."
    : "부동산 유형을 확인할 수 없어<br>추정시세·유사거래·매물·사업성 자동 분석을 표시하지 않습니다.";
  return `<div class="info-card kind-unknown-note" id="kindUnknownNotice" style="padding:14px 14px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);font-weight:700;line-height:1.6;word-break:keep-all;">${escapeHtml(msg)}</div>`;
}

/* [2026.12.28.3] 토지 탭 4단 아코디언 열림/닫힘 상태 — 필지별로 기억 */
function landAccState(p) {
  const key = (p && (p.pnu || p.jibun)) || "";
  if (!appState.landAcc || appState.landAcc.key !== key) {
    appState.landAcc = { key: key, open: { ledger: true, jiga: true, plan: true, reg: true } };
  }
  return appState.landAcc;
}
function bindLandAccEvents(p) {
  const acc = landAccState(p);
  document.querySelectorAll("#sidebarBody details.land-acc").forEach(d => {
    d.addEventListener("toggle", () => {
      const k = d.dataset.lacc;
      if (k) acc.open[k] = !!d.open;
    });
  });
  const actBtn = document.getElementById("landOpenActTab");
  if (actBtn) actBtn.addEventListener("click", () => {
    const tb = document.querySelector('.d-tab[data-dtab="act"]');
    if (tb) tb.click();
  });
  const bldBtn = document.getElementById("landOpenBldTab");
  if (bldBtn) bldBtn.addEventListener("click", () => {
    const tb = document.querySelector('.d-tab[data-dtab="building"]');
    if (tb) tb.click();
  });
}

/* [2026.12.28.6] 건물 탭 아코디언 열림/닫힘 상태 — 필지별로 기억(기본 모두 펼침).
   토지 탭의 details.land-acc / .land-acc-head / .land-acc-body / .land-acc-caret 스타일을 그대로 재사용하고,
   건물 탭 섹션 표시 순서는 기존 화면 그대로 유지한다. */
function bldgAccState(p) {
  const key = (p && (p.pnu || p.jibun)) || "";
  if (!appState.bldgAccMap || typeof appState.bldgAccMap !== "object") appState.bldgAccMap = {};
  if (!appState.bldgAccMap[key]) appState.bldgAccMap[key] = { key: key, open: {} };
  return appState.bldgAccMap[key];
}
function bldgAccWrap(p, key, titleHtml, bodyHtml) {
  if (!bodyHtml) return "";
  const acc = bldgAccState(p);
  const openAttr = (acc.open && acc.open[key] === false) ? "" : " open";
  return `<details class="info-card land-acc bldg-acc" data-bacc="${escapeHtml(key)}" id="bldAcc_${escapeHtml(key)}"${openAttr}>` +
    `<summary class="land-acc-head"><span class="bldg-acc-title">${titleHtml}</span><span class="land-acc-caret" aria-hidden="true">▾</span></summary>` +
    `<div class="land-acc-body">${bodyHtml}</div></details>`;
}
function bindBldgAccEvents(p) {
  const acc = bldgAccState(p);
  document.querySelectorAll("#sidebarBody details.bldg-acc").forEach(d => {
    d.addEventListener("toggle", () => {
      const k = d.dataset.bacc;
      if (k) acc.open[k] = !!d.open;
    });
  });
}

/* [2027.01.02.3] .90 2번 — 산정 기준 설명(여러 줄 요약)을 팝업·사이드바에서 줄마다 `※`로 보여 준다. */
function fmtValNoteLines(note) {
  return fmtUnitWordText(String(note || "")).split(/\n+/).map(s => s.trim()).filter(Boolean)
    .map(s => "※ " + escapeHtml(s)).join("<br>");
}

/* 추정시세 산정 기준 팝업 — 카드형 섹션(산식 · 토지 추정 · 건물 추정 · 기준 출처 · 별도 항목), 평↔㎡ 설정에 맞춰 실시간 변환 */
function valInfoHtml(p, useObj, valObj) {
  if (!useObj) return "";
  const isJiga = useObj.method === "jiga_ratio";
  const sp = (useObj.split && useObj.split.ok) ? useObj.split : null;
  const comps = Array.isArray(useObj.comps) ? useObj.comps : [];
  const vv = valObj || {};
  const badgeTxt = useObj.isPyeong
    ? (Number(useObj.supply_pyeong) > 0
        ? `공급 ${isPyeongUnit() ? Number(useObj.supply_pyeong) + "평형" : Math.round(Number(useObj.supply_m2 || (Number(useObj.supply_pyeong) * PYEONG_SQM))) + "㎡"}`
        : (useObj.label || "선택 평형"))
    : fmtUnitWordText(valObj && valObj.ok ? (valObj.badge || "추정시세") : (useObj.badge || "단순 평당가 참고"));
  const row = (k, v) => `<div class="vi-row"><span class="vi-k">${k}</span><span class="vi-v">${v}</span></div>`;
  const card = (title, bodyHtml, cls) => `<div class="vi-card${cls ? " " + cls : ""}"><div class="vi-card-head">${title}</div><div class="vi-card-body">${bodyHtml}</div></div>`;
  // 평 ↔ ㎡ 설정에 맞춘 건축비 단가 표기 (평 모드: 만원/평 · ㎡ 모드: 원/㎡)
  const bldUnitTxt = (manPy, wonM2) => isPyeongUnit()
    ? `${Number(manPy || 635).toLocaleString()}만원/평`
    : `${Number(wonM2 || 1920997).toLocaleString()}원/㎡`;
  const landUnitTxt = sp && (Number(sp.land_unit_py) > 0 || Number(sp.land_unit_sqm) > 0)
    ? `${unitWord()} ${Math.round((isPyeongUnit() ? Number(sp.land_unit_py) : Number(sp.land_unit_sqm)) / 10000).toLocaleString()}만원`
    : "";
  const top = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--surface-alt);">
      <div><div class="vi-note" style="font-weight:700;">어떻게 계산했나요?</div><div style="font-size:var(--fs-strong);font-weight:900;color:var(--accent);margin-top:2px;">${escapeHtml(badgeTxt)}</div></div>
      <div style="text-align:right;"><div class="vi-note" style="font-weight:700;">추정 금액</div><div style="font-size:15px;font-weight:900;color:var(--ink);">약 ${escapeHtml(fmtEokShort(useObj.est_total))}</div><div class="vi-note">범위 ${escapeHtml(fmtEokShort(useObj.est_low))} ~ ${escapeHtml(fmtEokShort(useObj.est_high))}</div></div>
    </div>`;

  let calcCard = "";
  let landCard = "";
  let bldCard = "";
  if (isJiga) {
    calcCard = card("🧮 산식", `<div class="vi-formula">추정시세 = (공시지가 총액 × 순수 토지 배수) + 현재 건물 원가법 가액</div>`);
    const landPct = sp ? (Number(sp.land_share_pct) || 0) : 0;
    if (sp && sp.land_est) {
      const isSum = sp.mode === "summation";
      const ratioTxt = (sp.land_jiga_ratio !== null && sp.land_jiga_ratio !== undefined) ? `${Number(sp.land_jiga_ratio).toFixed(2)}배` : "-";
      const rangeTxt = (isSum && sp.land_ratio_low !== undefined && sp.land_ratio_high !== undefined)
        ? ` <span class="vi-note">(비교사례 ${Number(sp.land_comp_count || 0)}건 · 범위 ${Number(sp.land_ratio_low || 0).toFixed(2)}~${Number(sp.land_ratio_high || 0).toFixed(2)}배)</span>` : "";
      const jigaUnitTxt = Number(useObj.target_jiga) > 0
        ? (isPyeongUnit()
          ? `${Math.round(Number(useObj.target_jiga) * PYEONG_SQM / 10000).toLocaleString()}만원/평`
          : `${Number(useObj.target_jiga).toLocaleString()}원/㎡`)
        : "";
      const landRows = [
        Number(useObj.target_area) > 0 ? row("대지면적", escapeHtml("대지 " + fmtAreaDual(useObj.target_area))) : "",
        jigaUnitTxt ? row("공시지가", `${escapeHtml(jigaUnitTxt)}${useObj.target_jiga_ym ? ` <span class="vi-note">(${escapeHtml(useObj.target_jiga_ym)})</span>` : ""}`) : "",
        sp.jiga_total ? row("공시지가 기준 총액", `약 ${escapeHtml(fmtEokShort(sp.jiga_total))}`) : "",
        row(isSum ? "순수 토지 배수" : "공시지가 대비 배수", `${escapeHtml(ratioTxt)}${rangeTxt}`),
        landUnitTxt ? row("토지 단가", escapeHtml(landUnitTxt)) : "",
        row("토지 추정 금액", `약 ${escapeHtml(fmtEokShort(sp.land_est))} <span class="vi-note">(${landPct.toFixed(1)}%)</span>`),
      ].join("");
      const landDesc = isSum
        ? `주변에서 비슷한 땅이 공시지가의 <b>몇 배</b>로 팔렸는지 중간값(건물가 제외)을 찾아,<br>이 땅 공시지가 총액에 곱해 구했어요.`
        : escapeHtml(sp.note || "나대지(토지) 물건으로 총 추정시세 전체가 토지 추정치입니다.");
      landCard = card(`🏞️ 토지 추정 <span class="vi-note" style="font-weight:700;margin-left:auto;">${landPct.toFixed(1)}%</span>`, landRows + `<div class="vi-note" style="margin-top:6px;">${landDesc}</div>`);
    }
    if (sp && Number(sp.bld_new_cost) > 0) {
      const bldPct = Number(sp.bld_share_pct) || 0;
      const csp = sp.bld_cost_split || null;
      const bldUnit = bldUnitTxt(sp.bld_unit_man_py, sp.bld_unit_won_m2);
      /* [2027.01.02.3] .90 1번 — 용도별 신축단가 라벨(공장·창고는 공장/창고 단가, 상가·업무는 근린생활시설) */
      const bldUnitLabel = sp.bld_unit_label ? String(sp.bld_unit_label) : "근린생활시설";
      const otherAreaNote = csp && Number(csp.other_area_m2 || 0) > 0 ? ` · 기타 면적 ${fmtArea(csp.other_area_m2, "-")}은 주택·상가 면적 비율로 배분` : "";
      const bubble = csp ? `
        <span class="vh-title">지금 새로 지으면 드는 비용</span>
        <span class="vh-row"><span class="vh-k">산식</span> 상가 면적 × 근린생활시설 단가 + 주택 면적 × 다가구 주택 단가</span>
        <span class="vh-row"><span class="vh-k">상가</span> ${escapeHtml(fmtArea(csp.commercial_area_m2, "-"))} × ${escapeHtml(bldUnitTxt(csp.commercial_unit_man_py, csp.commercial_unit_won_m2))} = 약 ${escapeHtml(fmtEokShort(csp.commercial_cost_new))}</span>
        <span class="vh-row"><span class="vh-k">주택</span> ${escapeHtml(fmtArea(csp.residential_area_m2, "-"))} × ${escapeHtml(bldUnitTxt(csp.residential_unit_man_py, csp.residential_unit_won_m2))} = 약 ${escapeHtml(fmtEokShort(csp.residential_cost_new || csp.cost))}</span>
        <span class="vh-row"><span class="vh-k">기준 출처</span> 한국부동산원 「2025년도 건물신축단가표」 용도별 평균값 (근린생활시설 · 다가구 주택)</span>
        <span class="vh-row"><span class="vh-k">별도 항목</span> 설계 · 감리 · 철거 · 지하층 · 부가세${escapeHtml(otherAreaNote)}</span>` : `
        <span class="vh-title">지금 새로 지으면 드는 비용</span>
        <span class="vh-row"><span class="vh-k">산식</span> 건물 연면적 ${escapeHtml(fmtArea(sp.bld_tot_area, "-"))} × ${escapeHtml(bldUnit)} = 약 ${escapeHtml(fmtEokShort(sp.bld_new_cost))}</span>
        <span class="vh-row"><span class="vh-k">기준 출처</span> 한국부동산원 「2025년도 건물신축단가표」 용도별 평균값 (${escapeHtml(bldUnitLabel)} 평균 ${escapeHtml(bldUnit)})</span>
        <span class="vh-row"><span class="vh-k">별도 항목</span> 설계 · 감리 · 철거 · 지하층 · 부가세</span>`;
      const bldHelpTip = `<span class="val-help"><button type="button" class="val-help-btn" aria-label="지금 새로 지으면 드는 비용 계산식 보기">?</button><span class="val-help-bubble vh-left">${bubble}</span></span>`;
      /* [2026.12.30.8] .43 — 6번: '사용기간 / 보통수명' ? 말풍선 — 법인세법 시행규칙 [별표 5](개정 2024.11.11.) 기준내용연수 근거 */
      const lifeBubble = `
        <span class="vh-title">사용기간 / 보통수명</span>
        <span class="vh-row"><span class="vh-k">보통수명(50년) 근거</span> 「법인세법 시행규칙」 [별표 5](개정 2024.11.11.) RC·SRC조 기준내용연수 40년(범위 30~50년)의 상한선이자,<br>감정평가 실무상 경제적 내용연수 참고치</span>
        <span class="vh-row"><span class="vh-k">감가 방식</span> 30년 미만 정액 감가(최소 잔존 20%) / 30년 이상 노후 건물 지수감가(반감기 25년 · 최소 5%)</span>
        <span class="vh-row"><span class="vh-k">참고</span> 세무상 공장·창고 등 특수 용도는 별표 5 비고 3 기준 절반(20년)</span>`;
      const lifeHelpTip = `<span class="val-help"><button type="button" class="val-help-btn" aria-label="사용기간·보통수명 기준 보기">?</button><span class="val-help-bubble vh-left">${lifeBubble}</span></span>`;
      const bldRows = [
        row("건물 구조 · 사용승인", `${escapeHtml(sp.bld_strct || "-")} · ${Number(sp.bld_approval_year) > 0 ? `${Number(sp.bld_approval_year)}년` : "-"}`),
        Number(sp.bld_tot_area) > 0 ? row("연면적", escapeHtml("연면적 " + fmtAreaDual(sp.bld_tot_area))) : "",
        row(`사용기간 / 보통수명${lifeHelpTip}`, `${Number(sp.bld_age_years || 0)}년 / ${Number(sp.bld_useful_life || 0)}년`),
        row("감가 방식", escapeHtml(sp.bld_remain_rule || (Number(sp.bld_age_years || 0) >= 30 ? "노후 지수감가 (반감기 25년 · 최소 5%)" : "정액 감가 (내용연수 기준 · 최소 20%)"))),
        row(`지금 새로 지으면 드는 비용${bldHelpTip}`, `약 ${escapeHtml(fmtEokShort(sp.bld_new_cost))}`),
        csp ? row("└ 상가 부분 (근린생활시설 단가)", `${escapeHtml(fmtArea(csp.commercial_area_m2, "-"))} × ${escapeHtml(bldUnitTxt(csp.commercial_unit_man_py, csp.commercial_unit_won_m2))} = 약 ${escapeHtml(fmtEokShort(csp.commercial_cost_new))}`) : "",
        csp ? row("└ 주택 부분 (다가구 주택 단가)", `${escapeHtml(fmtArea(csp.residential_area_m2, "-"))} × ${escapeHtml(bldUnitTxt(csp.residential_unit_man_py, csp.residential_unit_won_m2))} = 약 ${escapeHtml(fmtEokShort(csp.residential_cost_new || csp.cost))}`) : "",
        row("잔존 비율(감가상각 후)", `${Number(sp.bld_remain_pct || 0).toFixed(1)}% 남음`),
        sp.bld_floor_applied ? row("└ 공시지가 최소 기준 보정", "토지 추정이 공시지가 총액보다 낮아지지 않도록 공시지가 총액(1.0배)을 토지 최소값으로 잡고, 총 추정에서 남은 금액을 건물값으로 배분") : "",
        row(`지금 ${unitWord()} 건축비 단가`, escapeHtml(bldUnit)),
        row("건물 추정 금액", `약 ${escapeHtml(fmtEokShort(sp.bld_est))} <span class="vi-note">(${bldPct.toFixed(1)}%)</span>`),
      ].join("");
      const unitSrc = csp
        ? `근린생활시설 ${bldUnitTxt(csp.commercial_unit_man_py, csp.commercial_unit_won_m2)} · 다가구 주택 ${bldUnitTxt(csp.residential_unit_man_py, csp.residential_unit_won_m2)}`
        : `${bldUnitLabel} 평균 ${bldUnit}`;
      const bldDesc = (csp
        ? `새로 지을 때 드는 돈을 층별 용도 면적 비율로 나눠(상가 면적 × 근린생활시설 단가 + 주택 면적 × 다가구 주택 단가) 계산한 뒤,<br>사용 기간만큼 감가상각해 지금 남은 가치를 구했어요.`
        : `새로 지을 때 드는 돈(연면적 × 건축비 단가)에서<br>사용 기간만큼 감가상각해 지금 남은 가치를 구했어요.`)
        + `<br>단가 출처: 한국부동산원 「2025년도 건물신축단가표 용도별 평균값」 ${escapeHtml(unitSrc)}${escapeHtml(otherAreaNote)}<br>· 설계·감리·철거·지하층·부가세 별도`;
      bldCard = card(`🏗️ 건물 추정 <span class="vi-note" style="font-weight:700;margin-left:auto;">${bldPct.toFixed(1)}%</span>`, bldRows + `<div class="vi-note" style="margin-top:6px;">${bldDesc}</div>`, "vi-card-help");
    }
  } else {
    calcCard = card("🧮 산식 (면적 × 단가)", `<div class="vi-formula">추정시세 = 대상 면적 × ${escapeHtml(unitWord())} 실거래가 중앙값</div>` +
      row("대상 면적", escapeHtml("전용 " + fmtAreaDual(useObj.target_area))) +
      row(`적용 단가 (${escapeHtml(unitWord())})`, escapeHtml(fmtUnitPriceByMode(useObj))) +
      row("산식", `${escapeHtml(fmtAreaDual(useObj.target_area))} × ${escapeHtml(fmtUnitPriceByMode(useObj))} = 약 ${escapeHtml(fmtEokShort(useObj.est_total))}`) +
      row("범위(사분위)", `${escapeHtml(fmtEokShort(useObj.est_low))} ~ ${escapeHtml(fmtEokShort(useObj.est_high))}`));
  }

  /* [2027.01.01.20] .86 1번 — 추정시세 비교사례에 쓰인 반경(공장·창고는 500m→1km→2km 확장 가능) */
  const _radiusM = Number(useObj.comp_radius_m) || 500;
  const srcRows = [
    row("산정 방식", escapeHtml(fmtUnitWordText(useObj.method_label || "") + (useObj.isPyeong ? ` · ${useObj.label || ""}` : ""))),
    isJiga ? row("비교사례 반경", `반경 <strong>${escapeHtml(fmtRadiusM(_radiusM))}</strong> 기준${_radiusM > 500 ? ` <span class="vi-note">(500m에 비교사례가 2건 미만이라 넓혔어요 · 건축물대장 주용도가 공장·창고인 거래만)</span>` : ""}`) : "",
    row("비교 대상", escapeHtml(useObj.trade_count ? `이 단지 최근 실거래 ${Number(useObj.trade_count)}건 중 ${Number(useObj.comp_count || 0)}건` : (useObj.method === "apt_recent_median" || useObj.method === "unit_recent_median" ? `${useObj.badge || ""}` : `${comps.length}건`))),
    row("조회 기간", "최근 24개월 (3건 미만 시 최신 20건)"),
    row("표본 기간", escapeHtml(useObj.period || (comps.length ? `${fmtValYm(comps[comps.length - 1].deal_ym || "")} ~ ${fmtValYm(comps[0].deal_ym || "")}` : "-"))),
    row("자료 출처", escapeHtml(useObj.source || (comps[0] && comps[0].source) || "국토교통부 실거래가")),
    (vv.fetched || useObj.fetched) ? row("기준일", escapeHtml(vv.fetched || useObj.fetched)) : "",
  ].join("");

  const extraParts = [];
  /* [2027.01.02.3] .90 2번 — 세부 항목은 짧은 1줄씩: 표본 기간 · 비교 건수(basis 줄) · 이상치 제외 · 참고용 고지.
     반경 확장은 서버 note 마지막 줄(`반경 500m에 … 반경 1km까지 넓혀 찾았고 …`)이 1줄로 담당한다. */
  if (isJiga && useObj.window && useObj.window !== "최근 7년") {
    extraParts.push(row("표본 기간", useObj.window === "전체" ? "최근 7년 거래가 부족해 전체 기간 거래까지 넓혔어요" : `최근 7년 거래가 부족해 ${escapeHtml(useObj.window)}까지 넓혔어요`));
  }
  if (Number(useObj.dropped_count) > 0) {
    const _ro = Number(useObj.ratio_outlier_count) || 0;
    const _sp = Number(useObj.special_excluded_count) || 0;
    const _brk = (_ro + _sp > 0) ? ` <span class="vi-note">— 배수 이상 ${_ro}건 · 특수/소액 ${_sp}건</span>` : "";
    extraParts.push(row("이상치 제외", `${Number(useObj.dropped_count)}건${_brk}`));
  }
  if (vv.prev_building_excluded || (p.tradesMeta && Number(p.tradesMeta.prev_building_count) > 0)) {
    extraParts.push(row("이전 건물 거래", "추정시세 표본에서 제외 (실거래 탭에 참고 표시)"));
  }
  /* [2026.12.29.5] 전체 DB 통계(474건) 노출 제거 — 이 필지 추정시세 비교사례에서 실제로 해제·취소로 제외된 건수만 */
  const _valCancelled = Number(useObj.val_excluded_cancelled != null ? useObj.val_excluded_cancelled : (vv.val_excluded_cancelled || 0)) || 0;
  if (_valCancelled > 0) extraParts.push(row("해제(취소) 거래 제외", `${_valCancelled}건`));
  if (!extraParts.length) extraParts.push(row("별도 항목", "없음"));

  const extraHtml = `
    <div class="vi-formula">${escapeHtml(fmtBasisText(useObj.basis || ""))}</div>
    ${extraParts.join("")}
    <div class="vi-note" style="margin-top:8px;">${fmtValNoteLines(vv.note || useObj.note || "")}<br>※ ${escapeHtml(fmtUnitWordText(useObj.disclaimer || vv.disclaimer || "감정평가액이 아닌 참고용 추정치입니다."))}</div>`;

  // [2026.12.27.12] 비교사례 거리 조건 + 3가지 필터를 쉬운 말로 설명하는 카드
  const _gfmt = v => String(Number(Number(v).toFixed(2)));
  const _gLow = Number(useObj.grade_filter && useObj.grade_filter.low) || 0.5;
  const _gHigh = Number(useObj.grade_filter && useObj.grade_filter.high) || 2.0;
  const _rFloor = Number(useObj.ratio_floor) || 0.9;
  const _rCap = Number(useObj.ratio_cap) || 12;
  const _minArea = Number(useObj.min_area_m2) || 10;
  const _minPrice = Number(useObj.min_price_won) || 20000000;
  let guideCard = "";
  if (isJiga) {
    const _relaxed = !!(useObj.grade_filter && useObj.grade_filter.relaxed);
    const _radTxt = fmtRadiusM(_radiusM);
    const _radNote = _radiusM > 500 ? ` <span class="vi-note">500m에 비교사례가 2건 미만이라 반경 ${escapeHtml(_radTxt)}까지 넓혔어요 — 건축물대장 주용도가 공장·창고로 확인된 거래만 씁니다.</span>` : "";
    guideCard = card("🔎 비교사례는 이렇게 골라요", `
      <div class="vi-row"><span class="vi-k">거리</span><span class="vi-v">이 필지 <b>반경 ${escapeHtml(_radTxt)}</b> 안의 같은 유형 실거래에서 비교사례를 고릅니다.${_radNote}</span></div>
      <div class="vi-row"><span class="vi-k">① 급지 ${_gfmt(_gLow)}~${_gfmt(_gHigh)}배</span><span class="vi-v">땅값(공시지가) 수준이 이 필지와 너무 다른 거래<br>(반값 이하이거나 2배를 넘는 거래)는 뺍니다.${_relaxed ? ' <span class="vi-note">이 필지는 사례가 적어 이 필터를 완화해 계산했어요.</span>' : ''}</span></div>
      <div class="vi-row"><span class="vi-k">② 배수 ${_gfmt(_rFloor)}~${_gfmt(_rCap)}배</span><span class="vi-v">거래가가 공시지가의 몇 배인지가 비정상적인 특수거래<br>(가족 간 거래·급매·개발 호재로 갑자기 튄 가격 등)는 뺍니다.</span></div>
      <div class="vi-row"><span class="vi-k">③ ${escapeHtml(fmtArea(_minArea, "-"))}·${Number(_minPrice / 10000).toLocaleString()}만원 미만 제외</span><span class="vi-v">자투리 땅·초소액 지분 거래처럼<br>시세 대표성이 없는 작은 거래는 뺍니다.</span></div>
    `);
  } else {
    guideCard = card("🔎 비교사례는 이렇게 골라요", `
      <div class="vi-row"><span class="vi-k">거리</span><span class="vi-v">같은 단지(동일 필지)의 최근 24개월 실거래를 먼저 쓰고, 3건 미만이면 <b>반경 ${escapeHtml(fmtRadiusM(_radiusM))}</b> 안 인근 단지 실거래를 참고합니다.</span></div>
      <div class="vi-row"><span class="vi-k">면적</span><span class="vi-v">최근 거래 면적과 ±7% 이내인 같은 평형대 거래를 우선합니다(3건 미만이면 최근 거래 전체).</span></div>
      <div class="vi-row"><span class="vi-k">이상치</span><span class="vi-v">평당가가 중앙값의 0.75~1.35배를 벗어난 특수거래(급매·가족 거래 등)는 뺍니다.</span></div>
    `);
  }

  // [2026.12.28.2] 신뢰도 경고 카드 — [2026.12.28.3] 메인 카드에서 옮겨 온 경고 배지·사유·범위(신뢰구간)·계산 방식을 팝업 안에서 자세히 보여 준다
  const warnList = (Array.isArray(vv.warnings) && vv.warnings.length) ? vv.warnings : ((Array.isArray(useObj.warnings)) ? useObj.warnings : []);
  const warnCard = warnList.length ? card("⚠ 추정시세 신뢰도 · 주의",
    `<div class="val-warns" style="margin:0 0 6px;">${warnList.map(w => `<span class="val-warn-badge${w.code === "unit_trade" ? " info" : ""}">⚠ ${escapeHtml(w.label || "")}</span>`).join("")}</div>` +
    warnList.map(w => row(escapeHtml(w.label || "주의"), escapeHtml(w.text || ""))).join("")) : "";
  // [2026.12.28.7] `최근 실거래 → 현재 추정시세, 왜 달라졌나요?` 자동 요약 카드 (사실 수치만 분해)
  const compareCard = valCompareCardHtml(p, useObj, vv);
  // [2026.12.26.6] 맨 밑 중복 비교사례 리스트 삭제 — `표본 N건` 요약(기준 출처 카드의 비교 대상)만 유지
  return top + compareCard + warnCard + calcCard + landCard + bldCard + guideCard + card("📚 기준 출처", srcRows) + card("📌 별도 항목", extraHtml);
}

/* [2026.12.28.7] 최근 실거래 → 현재 추정시세 비교 1줄 + 상승·하락 이유 자동 요약 카드.
   서버·프런트가 실제로 가진 수치(거래 당시 공시지가·배수, 현재 공시지가·중앙값 배수, 건물 경과연수·잔존율·건물값)만으로
   분해하고, 값이 없는 항목은 지어내지 않고 `미제공`으로 정직하게 표시한다. */
function valCompareCardHtml(p, useObj, vv) {
  if (!useObj || !(Number(useObj.est_total) > 0)) return "";
  const picked = pickSaleTrade(p);
  if (!picked || picked.noPyeong) return "";
  const sale = picked.it;
  if (picked.whole) {
    /* [2026.12.29.4] 호실(1세대) 추정시세 vs 통매매 비교 금지 — 수치 비교 없이 안내만 */
    return `<div class="vi-card vi-compare" id="valCompareCard">
      <div class="vi-card-head">📈 최근 실거래 → 현재 추정시세, 왜 달라졌나요?</div>
      <div class="vi-card-body"><div class="vc-row"><span class="vc-no">!</span><div class="vc-body"><b>직접 비교하지 않았어요</b> 최근 거래는 <b>${escapeHtml(picked.badge)}</b> 거래라 호실(1세대) 추정시세와 단순 비교하지 않습니다.<br>같은 면적·호실 거래가 확인되면 비교해 드립니다.</div></div></div>
    </div>`;
  }
  const tradeWon = Number(sale.amountMan) * 10000;
  const estWon = Number(useObj.est_total);
  if (!(tradeWon > 0) || !(estWon > 0)) return "";
  const vvo = vv || {};
  const warns = (Array.isArray(vvo.warnings) ? vvo.warnings : []).concat(Array.isArray(useObj.warnings) ? useObj.warnings : []);
  const ym = String(sale.dealYm || "").slice(0, 6);
  const ymTxt = ym.length === 6 ? `${ym.slice(0, 4)}.${ym.slice(4, 6)}` : (sale.dateText || "");
  const diff = estWon - tradeWon;
  const pct = Math.round((estWon / tradeWon - 1) * 100);
  const money = w => fmtEokShort(Number(w) || 0);
  const sign = n => (n >= 0 ? "+" : "-");
  const head = `<div class="vc-head">
    <span class="vc-head-main">${escapeHtml(ymTxt)} 실거래 <b>${escapeHtml(money(tradeWon))}</b> → 현재 추정 <b>${escapeHtml(money(estWon))}</b></span>
    <span class="vc-pct ${pct >= 0 ? "up" : "down"}">${pct >= 0 ? "+" : ""}${pct}% · ${sign(diff)}${escapeHtml(money(Math.abs(diff)))}</span>
  </div>`;
  const rowHtml = (no, title, body) => `<div class="vc-row"><span class="vc-no">${no}</span><div class="vc-body"><b>${title}</b> ${body}</div></div>`;
  let rows = [];
  let summary = "";
  if (warns.some(w => w && w.code === "unit_trade")) {
    rows.push(rowHtml("!", "직접 비교 불가", "이 필지의 최근 거래에는 호실·지분(건물 일부) 거래가 섞여 있어,<br>필지·건물 전체 기준인 현재 추정시세와 단순 비교하지 않았어요."));
  } else if (useObj.method === "jiga_ratio") {
    const lst = (useObj.last_sale_trade && String(useObj.last_sale_trade.deal_ym) === ym) ? useObj.last_sale_trade : null;
    const jigaNow = Number(useObj.target_jiga) || 0;
    const jigaNowYm = String(useObj.target_jiga_ym || "").replace("/", ".");
    const area = Number(useObj.target_area) || 0;
    const split = (useObj.split && useObj.split.ok) ? useObj.split : null;
    const med = Number(useObj.ratio_median) || 0;
    /* ① 공시지가 변동분 */
    if (lst && Number(lst.jiga_at_trade) > 0 && jigaNow > 0) {
      const j0 = Number(lst.jiga_at_trade);
      const j1 = jigaNow;
      const jp = Math.round((j1 / j0 - 1) * 1000) / 10;
      const jym = String(lst.jiga_at_trade_ym || "").slice(0, 4) || (ym.slice(0, 4));
      const tot0 = j0 * area;
      const tot1 = j1 * area;
      rows.push(rowHtml("①", "공시지가 변동",
        `${escapeHtml(jym)}년 ${escapeHtml(fmtUnitPrice(j0))} → ${escapeHtml(jigaNowYm || "현재")} ${escapeHtml(fmtUnitPrice(j1))} (${jp >= 0 ? "+" : ""}${jp}%)` +
        (area > 0 ? `<br><span class="vc-sub">공시지가 기준 땅값 ${escapeHtml(money(tot0))} → ${escapeHtml(money(tot1))} (${(j1 / j0).toFixed(2)}배)</span>` : "")));
    } else {
      rows.push(rowHtml("①", "공시지가 변동",
        `거래 당시 공시지가 미제공 — 현재 공시지가 ${jigaNow > 0 ? `${escapeHtml(fmtUnitPrice(jigaNow))} (${escapeHtml(jigaNowYm)})` : "미확인"}만 있어 변동폭을 비교할 수 없어요.`));
    }
    /* ② 주변 시세 배수 차이 */
    if (lst && Number(lst.ratio_at_trade) > 0 && med > 0) {
      const r0 = Number(lst.ratio_at_trade);
      const rp = Math.round((med / r0 - 1) * 1000) / 10;
      const landR = split && Number(split.land_jiga_ratio) > 0 ? Number(split.land_jiga_ratio) : 0;
      rows.push(rowHtml("②", "주변 시세 배수 차이",
        `거래 당시 이 필지 배수 <b>${r0.toFixed(2)}배</b> · 현재 동네 비교사례 중앙값 <b>${med.toFixed(2)}배</b> (${rp >= 0 ? "+" : ""}${rp}%)` +
        (landR > 0 ? `<br><span class="vc-sub">현재 토지(건물 제외) 배수 중앙값 ${landR.toFixed(2)}배 · 비교사례 ${Number(useObj.comp_count) || 0}건</span>` : "")));
    } else if (med > 0) {
      rows.push(rowHtml("②", "주변 시세 배수 차이",
        `거래 당시 배수 미제공 · 현재 동네 비교사례 중앙값 ${med.toFixed(2)}배${split && Number(split.land_jiga_ratio) > 0 ? ` (토지 배수 ${Number(split.land_jiga_ratio).toFixed(2)}배)` : ""}`));
    } else {
      rows.push(rowHtml("②", "주변 시세 배수 차이", "배수 데이터 없음"));
    }
    /* ③ 건물 감가·연식 반영 여부 */
    const hasBldg = !!(p && (p.hasBuilding || (p.building && typeof p.building === "object")));
    if (split && Number(split.bld_est) > 0) {
      const parts = [];
      if (Number(split.bld_approval_year) > 0 || Number(split.bld_age_years) > 0) {
        parts.push(`${Number(split.bld_approval_year) > 0 ? `${Number(split.bld_approval_year)}년 사용승인` : "사용승인 연도 미확인"}${Number(split.bld_age_years) > 0 ? `(${Number(split.bld_age_years)}년 경과)` : ""}`);
      }
      parts.push(`감가 반영 잔존율 ${Number(split.bld_remain_pct || 0).toFixed(1)}%`);
      parts.push(`건물값 약 ${escapeHtml(money(split.bld_est))} (${Number(split.bld_share_pct || 0).toFixed(1)}%)`);
      rows.push(rowHtml("③", "건물 감가·연식", parts.join(" · ")));
      if (lst && Number(lst.jiga_at_trade) > 0 && Number(lst.ratio_at_trade) > 0 && Number(split.land_est) > 0) {
        const A = jigaNow / Number(lst.jiga_at_trade);
        const B = (Number(split.land_jiga_ratio) > 0 ? Number(split.land_jiga_ratio) : med) / Number(lst.ratio_at_trade);
        summary = `<div class="vc-sum">정리: 공시지가 ${A.toFixed(2)}배 × 시세 배수 ${B.toFixed(2)}배 = 토지값 약 ${escapeHtml(money(split.land_est))} (${(A * B).toFixed(2)}배)<br>+ 건물값 약 ${escapeHtml(money(split.bld_est))} = 현재 추정 ${escapeHtml(money(estWon))}</div>`;
      }
    } else if (hasBldg) {
      rows.push(rowHtml("③", "건물 감가·연식", "건물 감가 데이터 없음 — 현재 추정시세는 토지 공시지가 배수 기준이에요."));
    } else {
      rows.push(rowHtml("③", "건물 감가·연식", "건물 없는 토지(나대지) — 토지값만 반영했어요."));
    }
  } else {
    /* 아파트·연립·오피스텔 — 전용면적 실거래 중앙값 방식이라 공시지가·배수 분해는 적용하지 않는다 */
    rows.push(rowHtml("i", "면적 기준 추정",
      `이 유형은 전용면적 실거래 평균으로 추정해요.<br>공시지가·배수 분해는 적용하지 않습니다${Number(sale.areaSqm) > 0 ? ` · 거래 면적 ${escapeHtml(fmtArea(sale.areaSqm))}` : ""}${Number(useObj.unit_man_py) > 0 ? ` · 추정 단가 ${escapeHtml(fmtUnitManPerPyeong(useObj.unit_man_py))}` : ""}.`));
  }
  return `<div class="vi-card vi-compare" id="valCompareCard">
    <div class="vi-card-head">📈 최근 실거래 → 현재 추정시세, 왜 달라졌나요?</div>
    <div class="vi-card-body">${head}${rows.join("")}${summary}</div>
  </div>`;
}

let _valInfoOpenPnu = null;
function openValInfoModal(p, useObj, valObj) {
  openModal("추정시세 산정 기준", valInfoHtml(p, useObj, valObj));
  /* [2026.12.30.8] .43 — 7번: 예전 .val-help.open 토글 핸들러(자리표시 풍선) 삭제.
     이제 전 화면 ? 풍선은 initBibiHelpTip 한 곳(문서 위임 · 고정 위치 풍선 · 📌 고정 핀)에서 처리한다. */
}
function refreshOpenValInfo() {
  const modal = document.getElementById("infoModal");
  if (!modal || !modal.classList.contains("open")) return;
  if (_valInfoOpenPnu === null) return;
  const p = activeParcel();
  if ((p.pnu || p.jibun || "") !== _valInfoOpenPnu) return;
  const v = p.valuation || {};
  const useObj = activeValuation(p);
  if (!useObj) return;
  openValInfoModal(p, useObj, v);
}

function renderValuationDetail(p) {
  const v = p.valuation;
  if (!v) return "";
  const use = v.ok ? v : (v.fallback || null);
  if (!use) {
    return `
      <div class="info-card">
        <h3>추정시세 산정 근거</h3>
        <div style="font-size: var(--fs-body);color:var(--ink-muted);line-height:1.6;word-break:keep-all;">${escapeHtml(v.reason || "추정시세를 계산할 자료가 부족합니다.")}</div>
      </div>`;
  }
  const isJiga = use.method === "jiga_ratio";
  const isFallback = !v.ok;
  const comps = use.comps || [];
  const compRows = comps.map(c => {
    if (isJiga) {
      const jigaTxt = Number(c.comp_jiga) > 0 ? fmtUnitPrice(Number(c.comp_jiga)) : "-";
      const jy = c.comp_jiga_year ? ` (${c.comp_jiga_year})` : "";
      const note = c.jiga_year_note ? ` · ${c.jiga_year_note}` : "";
      return `
        <div class="val-comp-row">
          <div class="val-comp-main">
            <span>${escapeHtml(c.label || "사례")}</span>
            <span class="val-comp-date">${escapeHtml(fmtValYm(c.deal_ym))}${c.dist_m ? ` · ${Number(c.dist_m).toLocaleString()}m` : ""}</span>
          </div>
          <div class="val-comp-nums">
            <span>매매 ${escapeHtml(fmtEokShort(c.comp_total))}${c.comp_area ? ` · 대지 ${escapeHtml(fmtArea(c.comp_area))}` : ""}</span>
            <span class="val-comp-ratio">${escapeHtml(Number(c.ratio).toFixed(2))}배</span>
          </div>
          <div class="val-comp-sub">당시 공시지가 ${escapeHtml(jigaTxt)}${escapeHtml(jy)}${escapeHtml(note)}${Number(c.comp_py_man) > 0 ? ` · 건물 ${escapeHtml(fmtUnitManPerPyeong(c.comp_py_man))}` : ""}</div>
        </div>`;
    }
    const unitTxt = Number(c.unit_man_py) > 0 ? fmtUnitManPerPyeong(c.unit_man_py) : "";
    return `
      <div class="val-comp-row">
        <div class="val-comp-main">
          <span>${escapeHtml(c.label || "사례")}${c.floor ? ` · ${escapeHtml(c.floor)}층` : ""}</span>
          <span class="val-comp-date">${escapeHtml(fmtValYm(c.deal_ym))}</span>
        </div>
        <div class="val-comp-nums">
          <span>${escapeHtml(fmtEokShort(c.comp_total))}${c.comp_area ? ` · 전용 ${escapeHtml(fmtArea(c.comp_area))}` : ""}</span>
          <span class="val-comp-ratio">${escapeHtml(unitTxt)}</span>
        </div>
      </div>`;
  }).join("");

  const rangeLine = `
    <div class="val-range-line">
      <span>추정 구조 <strong>${isJiga ? `배수 ${Number(use.ratio_low).toFixed(2)} ~ ${Number(use.ratio_high).toFixed(2)}배 (중앙 ${Number(use.ratio_median).toFixed(2)}배)` : escapeHtml(fmtUnitManRange(use.ratio_low, use.ratio_high, use.ratio_median))}</strong></span>
      <span>${compRows ? `${comps.length}건` : ""}</span>
    </div>`;

  const droppedTxt = (v.ok && Number(v.dropped_count) > 0) ? `· 이상치 제외 ${Number(v.dropped_count)}건` : "";
  return `
    <div class="info-card">
      <h3>추정시세 산정 근거 ${isFallback ? `<span class="val-badge" style="margin-left:4px;">${escapeHtml(fmtUnitWordText(use.badge || "단순 평당가 참고 추정"))}</span>` : `<span class="val-badge" style="margin-left:4px;">${escapeHtml(fmtUnitWordText(v.badge || ""))}</span>`}</h3>
      <div class="val-formula">${escapeHtml(fmtBasisText(use.basis || ""))}</div>
      ${rangeLine}
      <div class="val-comp-list">
        ${compRows || `<div style="font-size: var(--fs-body);color:var(--ink-muted);padding:8px 0;">비교 사례가 없습니다.</div>`}
      </div>
      <div class="val-disc">${fmtValNoteLines(v.note || use.note || "")}${droppedTxt ? ` ${droppedTxt}` : ""}<br>${escapeHtml(fmtUnitWordText(use.disclaimer || v.disclaimer || "감정평가액이 아닌 참고용 추정치입니다."))}</div>
    </div>`;
}

function applyViolationFields(target, building) {
  if (!target) return;
  target.hasLedger = !!building;
  if (building) {
    const raw = building.vltn_bld_yn !== undefined ? building.vltn_bld_yn : (building.vltnBldYn !== undefined ? building.vltnBldYn : null);
    target.vltnBldYn = raw;
  } else {
    target.vltnBldYn = null;
  }
}

function violationStatus(p) {
  const raw = p ? p.vltnBldYn : null;
  if (raw !== null && raw !== undefined) {
    const s = String(raw).trim().toUpperCase();
    if (s === "Y" || s === "1" || s === "TRUE") return { state: "yes", text: "위반건축물 해당", cls: "viol-yes" };
    if (s === "N" || s === "0" || s === "FALSE" || s === "") return { state: "no", text: "해당 없음", cls: "viol-no" };
  }
  if (p && p.hasLedger) {
    return { state: "unknown", text: "확인 불가 (건축물대장 위반건축물 항목 미제공)", cls: "viol-unknown" };
  }
  return { state: "unknown", text: "확인 불가 (건축물대장 미조회 지역)", cls: "viol-unknown" };
}

function renderViolationBadge(p) {
  const st = violationStatus(p);
  return `<span class="viol-badge ${st.cls}">${escapeHtml(st.text)}</span>`;
}

function renderRemodelBadge(p) {
  const h = p.buildingHistory;
  if (!h) return `<span style="color:var(--ink-muted);font-weight:600;font-size: var(--fs-body);">건축 인허가 이력 없음</span>`;
  if (!h.ok) return `<span style="color:var(--ink-muted);font-weight:600;font-size: var(--fs-body);">조회 불가</span>`;
  const alts = Array.isArray(h.alterations) ? h.alterations : [];
  if (!alts.length) return `<span style="color:var(--ink-muted);font-weight:600;font-size: var(--fs-body);">증축·대수선·개축·용도변경 이력 없음</span>`;
  const types = Array.from(new Set(alts.map(e => e.gubun).filter(Boolean)));
  return `<span class="val-badge" style="margin-left:0;border-color:var(--amber);background:var(--amber-soft);color:var(--amber-ink);">🏗 ${escapeHtml(h.badge || ("리모델링 " + types.join("·")))}</span> <span style="font-size: var(--fs-body);color:var(--ink-muted);font-weight:600;">${alts.length}건 (${escapeHtml(types.join("·"))})</span>`;
}

/* [2026.12.28.6] 건물 탭 아코디언 개편 — 제목은 아코디언 요약줄(buildingHistoryAccTitle)로 옮기고 본문만 반환 */
function renderBuildingHistoryCard(p) {
  const h = p.buildingHistory;
  if (!h) return "";
  if (!h.ok) return `<div id="bldHistoryCard"><div class="lp-note">건축 인허가 이력을 불러오지 못했습니다.<br>잠시 후 다시 조회해 주세요.</div></div>`;
  const ev = Array.isArray(h.events) ? h.events : [];
  const rows = ev.map(e => `<div style="display:flex;gap:8px;padding:6px 0;border-top:1px solid var(--border);font-size: var(--fs-body);line-height:1.5;word-break:keep-all;"><span style="font-weight:800;color:var(--accent);flex-shrink:0;">${escapeHtml(e.date || "")}</span><div style="min-width:0;"><span style="font-weight:800;">${escapeHtml(e.kind || "")}${e.gubun ? ` · ${escapeHtml(e.gubun)}` : ""}</span>${e.use ? ` <span style="color:var(--ink-muted);">${escapeHtml(e.use)}</span>` : ""}${e.area_text ? ` · ${escapeHtml(e.area_text)}` : ""}${e.name ? ` — ${escapeHtml(e.name)}` : ""}${e.progress ? `<div style="font-size: var(--fs-body);color:var(--ink-muted);">${escapeHtml(e.progress)}</div>` : ""}</div></div>`).join("");
  return `<div id="bldHistoryCard">${rows || `<div class="lp-note" style="margin-top:0;">조회된 이력 없음</div>`}</div>`;
}
function buildingHistoryAccTitle(p) {
  const h = p && p.buildingHistory;
  if (!h) return "";
  const badge = (h.ok && h.remodel) ? ` <span class="val-badge" style="margin-left:4px;border-color:var(--amber);background:var(--amber-soft);color:var(--amber-ink);">🏗 ${escapeHtml(h.badge || "리모델링 이력")}</span>` : "";
  return `건축 이력 · 리모델링${badge}${h.ok ? helpTipHtml(historySourceBubble(p), "건축 이력 기준·등재 누락 안내 보기") : ""}`;
}

/* ══ [2027.01.02.8] .95 2번 — 건물 기준시가(시가표준액 참고) 현재값 + 연도별 추이 ══
   · 계산은 서버 bldg_std_price 단일 출처(국세청 「건물 기준시가 계산방법」 고시식) → 응답 bldg_std 를 그대로 그린다.
   · 공동주택(아파트·오피스텔·연립/다세대)은 공동주택 공시가격 기준이라 `해당 없음` 안내만.
   · 건물이 없는 나대지는 bldg_std 가 null → 이 아코디언 자체를 만들지 않는다(bldgAccWrap 이 빈 본문을 건너뛴다). */
function bldgStdShort(won) {
  const n = Number(won) || 0;
  if (!(n > 0)) return "-";
  if (n >= 1e8) return `${(Math.round((n / 1e8) * 100) / 100).toFixed(2).replace(/\.?0+$/, "")}억`;
  return `${Math.round(n / 1e4).toLocaleString()}만`;
}
function bldgStdTipHtml(p) {
  const s = (p && p.bldgStd) || {};
  const rows = [`<span class="vh-title">건물 기준시가 · 시가표준액 참고 안내</span>`,
    `<span class="vh-row">· ${escapeHtml(s.note || "국세청 기준시가 고시식 산출 참고값 (지자체 가감산 제외)")}</span>`];
  if (s.applicable) {
    rows.push(`<span class="vh-row">· 계산식: ${escapeHtml(s.formula || "연면적 × (건물신축가격기준액 × 구조지수 × 용도지수 × 위치지수 × 경과연수별 잔가율)")}</span>`);
    rows.push(`<span class="vh-row">· 근거: ${escapeHtml(s.cite || "")} (${escapeHtml(String(s.year || ""))}년 시행)</span>`);
  }
  if (s.disclaimer) rows.push(`<span class="vh-row">· ${escapeHtml(s.disclaimer)}</span>`);
  return rows.join("");
}
function bldgStdAccTitle(p) {
  const s = p && p.bldgStd;
  if (!s) return "";
  if (!s.applicable) return `건물 기준시가 <span class="lp-note" style="display:inline;font-weight:700;margin:0;">해당 없음</span>`;
  const cur = s.current || {};
  return `건물 기준시가 <span class="val-badge bldg-std-badge">${escapeHtml(bldgStdShort(cur.value))}</span>` + helpTipHtml(bldgStdTipHtml(p), "건물 기준시가 산정 기준 보기");
}
/* ══ [2027.01.02.9] .96 3번 — 건물 기준시가 카드: 토지 공시지가 추이와 같은 공용 PriceTrendChart 모듈 재사용 ══
   · 서버 bldg_std.series([{year, value, per_m2, rate}]) → 공용 차트 입력(만원/㎡ 추이 · 기준 단가 · 연면적)으로 변환.
   · 상단 2칸 카드(`최근 기준시가 (평당/㎡당)` + 전년 대비 배지 / `건물 기준시가 총액`) + 연도별 영역·꺾은선 차트.
   · 단위(평/㎡)는 설정 단위 하나만 표시한다(.96 1번) — 단가는 원/평·원/㎡, 면적은 평·㎡, 위치지수 공시지가도 같은 단위. */
function bldgStdTrendData(p) {
  const s = p && p.bldgStd;
  if (!s || !s.applicable) return {};
  const series = Array.isArray(s.series) ? s.series : [];
  return {
    trend: series.map(x => (Number(x.per_m2) || 0) / 10000),
    labels: series.map(x => String(x.year)),
    officialWon: Number((s.current || {}).per_m2) || 0,
    officialYm: "",
    landSqm: Number(s.area_sqm) || 0,
  };
}
function bldgStdChartOpts(p) {
  const s = p && p.bldgStd;
  return {
    pyeong: isPyeongUnit(),
    mainTitle: "최근 기준시가",
    totalTitle: "건물 기준시가 총액",
    chartTitle: "연도별 건물 기준시가 추이",
    basisText: (s && s.year) ? `${s.year}년 기준` : "",
    areaLabel: "연면적",
    totalSuffix: "기준시가",
    ariaLabel: "연도별 건물 기준시가 추이 영역·꺾은선 차트",
    firstYearText: "첫 기준 연도",
    dataAttr: "bpt",
    cardIdPrefix: "bldgStd",
    mainValueId: "bldgStdPerM2",
    totalValueId: "bldgStdValue",
  };
}
function bindBldgStdChart(p) {
  const host = document.getElementById("bldgStdChart");
  if (!host || !window.PriceTrendChart || !(p && p.bldgStd && p.bldgStd.applicable)) return;
  try { window.PriceTrendChart.mount(host, bldgStdTrendData(p), bldgStdChartOpts(p)); } catch (e) {}
}
function renderBldgStdPriceHtml(p) {
  const s = p && p.bldgStd;
  if (!s) return "";
  if (!s.applicable) {
    return `<div id="bldgStdCard" class="bldg-std-card"><div class="lp-note" id="bldgStdNaNote" style="margin-top:0;">${escapeHtml(s.reason || "건물 기준시가 산정 대상이 아닙니다.")}</div></div>`;
  }
  const cur = s.current || {};
  const f = s.factors || {};
  const facRows = [];
  if (f.structure) facRows.push(`구조 ${escapeHtml(f.structure.label || f.structure.text || "-")} <small>지수 ${escapeHtml(String(f.structure.index))}</small>`);
  if (f.use) facRows.push(`용도 ${escapeHtml(f.use.label || f.use.text || "-")} <small>지수 ${escapeHtml(String(f.use.index))}</small>`);
  if (f.location) facRows.push(`위치지수 ${escapeHtml(String(f.location.index))} <small>개별공시지가 ${escapeHtml(fmtUnitPrice(f.location.won_m2))}</small>`);
  if (cur.rate !== undefined) facRows.push(`잔가율 ${escapeHtml(String(cur.rate))} <small>${escapeHtml(String(s.build_year || ""))}년 신축 · 경과 ${Math.max(0, Number(s.year || 0) - Number(s.build_year || 0))}년</small>`);
  if (s.cite) facRows.push(`고시번호 ${escapeHtml(String(s.cite))}`);
  const chartHtml = window.PriceTrendChart ? window.PriceTrendChart.render(bldgStdTrendData(p), bldgStdChartOpts(p)) : "";
  return `<div id="bldgStdCard" class="bldg-std-card" data-std-year="${escapeHtml(String(s.year || ""))}">` +
    `<div id="bldgStdChart">${chartHtml}</div>` +
    `<div class="lp-note bldg-std-factors" id="bldgStdFactors">연면적 ${escapeHtml(fmtArea(s.area_sqm))} · ${facRows.join(" · ")}</div>` +
    `<div class="lp-note bldg-std-note" id="bldgStdNote">${escapeHtml(s.note || "국세청 기준시가 고시식 산출 참고값 (지자체 가감산 제외)")}</div>` +
    `</div>`;
}

function syncExternalMapLinks(p) {
  if (!p) return;
  const query = String(p.jibun || p.road || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  const naverMapEl = document.getElementById("btnNaverOpen");
  if (naverMapEl) {
    naverMapEl.href = p.naverUrl || (query ? `https://map.naver.com/p/search/${encodeURIComponent(query)}` : "https://map.naver.com/");
  }
  const naverLandEl = document.getElementById("btnNaverLandOpen");
  if (naverLandEl) {
    const lat = Number(p.lat), lng = Number(p.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      naverLandEl.href = `https://new.land.naver.com/houses?ms=${lat.toFixed(6)},${lng.toFixed(6)},18&a=VL:DDDGG:JWJT:SGJT:HOJT&e=RETAIL`;
    } else if (query) {
      naverLandEl.href = `https://new.land.naver.com/search?sk=${encodeURIComponent(query)}`;
    }
    if (query) naverLandEl.title = `${query} 위치로 네이버 부동산 열기`;
  }
  const cmEl = document.getElementById("btnConmarketOpen");
  if (cmEl) {
    cmEl.href = buildConmarketUrl(p);
    if (query) cmEl.title = `${query} 필지로 콘마켓 열기`;
  }
}

/* [2026.12.26.5] 사업성 분석 제외 대상 — 아파트 단지·준공 10년 이하 신축 건물은 버튼을 숨기고 안내 1줄 표시 */
function parcelIsApartment(p) {
  const k = String((p && p.propKind) || "");
  if (k === "아파트") return true;
  if (!k && (String((p && p.type) || "") === "아파트" || /아파트/.test(String((p && p.bldgUse) || "")))) return true;
  return false;
}
function parcelApprovalYear(p) {
  const m = String((p && p.approval) || "").match(/(19\d{2}|20\d{2})/);
  return m ? Number(m[1]) : 0;
}
/* [2026.12.30.2] 37번 — 사업성 분석 대상 유형 판별 (A 토지 · B 통건물 · C 호실형 · D 도로·학교·기타).
   app.py _feasibility_type 과 같은 기준이며, deck_ui.js 의 feasibilityTypeOf 와 같은 규칙을 쓴다.
   · A 토지: 나대지·전·답·임야 등 건물 없는 토지 필지
   · B 통건물: 단독·다가구·상가건물·근린생활시설·상가주택·공장/창고 등 호실형이 아닌 일반건축물
   · C 호실형: 아파트·오피스텔·연립/다세대·구분상가(집합건축물 전유부)
   · D 도로·학교·기타: 도로 필지, 기타(학교 등), 유형 미확인 */
function parcelCollectiveUnit(p) {
  const b = (p && p.building && typeof p.building === "object") ? p.building : null;
  const kind = String((b && (b.regstr_kind || b.regstrKind || b.ledgerKind)) || "").trim();
  if (/집합/.test(kind)) return true;
  const ep = p && p.exclusiveParts;
  if (ep && ((Array.isArray(ep.rooms) && ep.rooms.length > 0) || Number(ep.room_count) > 0)) return true;
  const dd = p && p.dongData;
  if (dd && dd.available && Array.isArray(dd.dongs) && dd.dongs.length > 1) return true;
  const mp = String((b && b.main_purps) || (p && p.bldgUse) || "").trim();
  if (/공동주택|아파트|오피스텔/.test(mp)) return true;
  return false;
}
function feasibilityTypeOf(p) {
  if (!p) return "D";
  const jk = String(p.jimok || "").trim();
  if (jk === "도로" || jk === "도" || jk.indexOf("도로") === 0) return "D";
  const pk = String(p.propKind || "").trim();
  if (!pk || pk === "기타") return "D";
  if (pk === "토지") return "A";
  if (/아파트|오피스텔|연립|다세대/.test(pk)) return "C";
  if (/단독|다가구|상가|상업|업무|근린|근생|공장|창고/.test(pk)) {
    if (parcelCollectiveUnit(p)) return "C";
    return "B";
  }
  return "D";
}
function feasibilityExclusion(p) {
  if (!p) return null;
  const type = feasibilityTypeOf(p);
  if (type === "A" || type === "B") return null;
  const pk = String(p.propKind || "").trim();
  const jk = String(p.jimok || "").trim();
  if (jk === "도로" || jk === "도" || jk.indexOf("도로") === 0) {
    return { kind: "road", jimok: jk, text: "도로 필지는 건축이 불가능해 사업성 분석 대상이 아닙니다." };
  }
  if (pk === "기타") {
    return { kind: "other", text: "기타 시설(학교 등)은 사업성 분석 대상이 아닙니다." };
  }
  if (type === "C") {
    return { kind: "unit_type", text: "호실형(아파트·오피스텔·연립/다세대·구분상가)은 사업성 분석 대상이 아닙니다." };
  }
  return { kind: "unknown_kind", text: "부동산 유형을 확인할 수 없어 사업성 분석을 표시하지 않습니다." };
}
function syncFeasibilityFoot(p) {
  const btn = document.getElementById("btnFeasibility");
  const note = document.getElementById("feasibilityNotice");
  const ex = (p && p.feasibilityExcluded && p.feasibilityExcluded.text) ? p.feasibilityExcluded : feasibilityExclusion(p);
  if (btn) btn.style.display = ex ? "none" : "";
  if (note) {
    note.style.display = ex ? "" : "none";
    note.textContent = ex ? (ex.text || "") : "";
  }
}
/* ── [2026.12.27.10] 부동산 유형 표시·안내 ─────────────────────────────
   · 상단 필지 헤더(탭바 위)에 부동산 유형을 한 번만 표시하고, 옆의 ! 버튼으로
     앱이 판별·지원하는 전체 유형과 판별 기준·자료 범위를 안내한다. */
function propKindLabel(k) {
  const key = String(k || "");
  if (key === "단독주택") return "단독/다가구";
  if (key === "상업·업무") return "상업/업무";
  if (key === "공장·창고") return "공장/창고";
  if (key === "기타") return "기타";
  return key || "유형 미확인";
}

/* [2026.12.28.2] 유형 판별 기준 전수 점검 반영 — 층별 주용도는 '실제 층 면적 가중 과반(50% 초과)'만 채택하고,
   기타용도(etc_purps)는 층별 근거가 약할 때만 보조로 본다. 학교 등 비거래 시설은 '기타', 자료 부족은 '유형 미확인(확인 필요)'. */
const PROP_KIND_GUIDE = [
  { key: "아파트", label: "아파트", icon: "🏢",
    detect: "건축물대장 주용도에 '공동주택·아파트'가 포함된 공동주택 단지(직방 단지 매칭 포함). 층별 주용도 면적 과반이 연립·다세대·오피스텔이면 그 유형으로 세분합니다.",
    data: "실거래 — 국토교통부 아파트 실거래 + 직방 단지 실거래(매매·전세·월세) / 추정시세 — 전용면적 평당 실거래 중앙값(평형별) / 매물 — 직방 단지 매물" },
  { key: "연립·다세대", label: "연립·다세대", icon: "🏘️",
    detect: "건축물대장 주용도에 '다세대·연립주택·연립'이 포함되거나, 주용도가 '공동주택'으로 뭉뚱그려진 건물의 층별 주용도 면적 과반이 다세대·연립주택인 경우.",
    data: "실거래 — 핀테이트 필지거래(국토부 원본) + 콘마켓(매매), 전·월세는 핀테이트 주변 거래(반경 500m) / 추정시세 — 전용면적 평당 실거래 중앙값 / 매물 — 직방 빌라·원룸 임대 매물" },
  { key: "오피스텔", label: "오피스텔", icon: "🏢",
    detect: "건축물대장 주용도에 '오피스텔'이 포함되거나, 주용도가 '업무시설'인 건물의 층별 주용도 면적 과반이 오피스텔인 경우(기타용도가 오피스텔이면 보조 근거).",
    data: "실거래 — 핀테이트 필지거래(국토부 원본) + 콘마켓(매매), 전·월세는 핀테이트 주변 거래(반경 500m) / 추정시세 — 전용면적 평당 실거래 중앙값 / 매물 — 직방 오피스텔 매물" },
  { key: "단독주택", label: "단독/다가구", icon: "🏠",
    detect: "건축물대장 주용도에 '단독주택·다가구·다중주택'이 포함.",
    data: "실거래 — 핀테이트 필지거래(국토부 단독·다가구) + 콘마켓(매매, 반경 500m) / 추정시세 — 적산법(공시지가 배수 + 건물 원가법) / 매물 — 직방 원룸·빌라 임대 매물" },
  { key: "상가주택", label: "상가주택", icon: "🏪",
    detect: "'상업·업무' 건물 중 건축물대장 층별 용도에 주거(다가구·주택)와 상가(근린생활시설 등)가 함께 있고, 주거·상가 면적이 둘 다 연면적의 5% 이상인 건물에 붙는 보조 유형.",
    data: "추정시세 — 적산법 건물값을 층별 용도 면적 비율로 상가·주택 단가 분리 / 매물 — 직방 상가 매물과 원룸·빌라 임대 매물을 함께 표시(배지로 구분)" },
  { key: "상업·업무", label: "상업/업무", icon: "🏬",
    detect: "건축물대장 주용도에 '근린생활·업무·판매·숙박·위락·운동·의료·교육연구·문화·종교·상가·소매·장례·동물'이 포함. 지목이 '대'여도 건축물대장이 없거나 면적·층수가 0인 나대지는 '토지'로 분류합니다. 학교(초·중·고·대학교)처럼 비거래 공공시설은 '기타'로 둡니다.",
    data: "실거래 — 핀테이트 필지거래(국토부 상업·업무) + 콘마켓(매매, 반경 500m). 상업·업무는 매매만 공개되어 전·월세는 없습니다 / 추정시세 — 적산법 / 매물 — 직방 상가·점포 매물(반경 700m, 매매 우선·가까운 순 최대 10건; 25m 안은 '이 필지(추정)', 그 밖은 '주변 상가 · 거리')" },
  { key: "토지", label: "토지", icon: "🌳",
    detect: "건축물대장이 없거나 건물 면적·층수가 모두 0인 나대지, 또는 건축물대장 없이 토지이음 지목이 '대' 외(전·답·임야 등)인 필지. 지목이 '도로·구거·하천·유지·제방' 등이면 추정시세를 보류합니다.",
    data: "실거래 — 핀테이트 필지거래(국토부 토지) + 콘마켓(반경 500m) / 추정시세 — 적산법(공시지가 배수) / 매물 — 공개 토지 매물 연동 없음(네이버 부동산·콘마켓 안내)" },
  { key: "공장·창고", label: "공장/창고", icon: "🏭",
    detect: "건축물대장 주용도에 '공장·창고·위험물저장·분뇨·자원순환·운수·자동차(자동차관련시설)'가 포함.",
    data: "실거래 — 핀테이트 필지거래(국토부 INDUSTRIAL) + 콘마켓(indu, 반경 500m) / 추정시세 — 적산법(비교사례 반경 500m, 2건 미만이면 1km→2km 확장 · 건축물대장 주용도가 공장·창고로 확인된 거래만) / 매물 — 공개 매물 연동 전(네이버 부동산·콘마켓 안내) / 임대 — 직방 상가 임대 호가·권리금 미제공" },
  { key: "기타", label: "기타", icon: "🏛️",
    detect: "학교(교육연구시설+초·중·고·대학교) 등 주거·상업·토지 거래 유형으로 단정할 수 없는 건축물.",
    data: "실거래·추정시세 자동 계산 대상이 아니며 유형 안내만 표시합니다." },
  { key: "", label: "유형 미확인", icon: "❔",
    detect: "건축물대장 주용도·지목·층별 용도로 유형을 판단할 자료가 부족한 경우 — 억지로 단정하지 않고 '확인 필요'로 표시합니다.",
    data: "국토교통부 실거래가 등 공개 자료를 기준으로 조회합니다. 유형 안내 팝업의 '판별 근거'를 확인하세요." },
];

function renderParcelKindRow(p) {
  const el = document.getElementById("pKindRow");
  if (!el) return;
  const pk = String((p && p.propKind) || "");
  const label = propKindLabel(pk);
  const sh = (typeof shopHouseInfo === "function") ? shopHouseInfo(p) : null;
  // [2027.01.01.19] .85 2번 — 부동산 유형 배지를 원래의 노란(앰버) 계통으로 원복(파란 accent 제거).
  //   유형이 확인된 모든 배지(아파트·토지·상업·업무·공장·창고·기타 등) = 앰버, 유형 미확인만 회색(unknown)
  const amberKind = !!pk;
  // [2026.12.28.2] 유형 배지에 판별 근거를 툴팁으로 표시
  const kindBasis = String((p && (p.propKindBasis || (p.tradesMeta && p.tradesMeta.basis))) || "");
  // [2026.12.27.13] 라벨(`부동산 유형:`)과 실제 유형명(`<b>`)을 구분 — 보조색/보통 굵기 vs 진한 강조색/굵게
  el.innerHTML = `<span class="p-kind-badge${pk ? (amberKind ? " amber" : "") : " unknown"}"${kindBasis ? ` title="${escapeHtml(kindBasis)}"` : ""}><span class="p-kind-lbl">부동산 유형:</span><b>${escapeHtml(label)}</b></span>` +
    (sh ? `<span class="p-kind-sub">🏪 상가주택</span>` : "") +
    `<button type="button" class="p-kind-help${pk ? (amberKind ? " amber" : "") : " unknown"}" id="btnPropKindHelp" aria-label="부동산 유형 안내 보기" title="부동산 유형 안내" aria-haspopup="dialog">!</button>`;
  const btn = document.getElementById("btnPropKindHelp");
  if (btn) btn.addEventListener("click", () => openPropKindHelpModal(p));
}

/* [2026.12.28.3] `!` 부동산 유형 안내 팝업 개편 — 전체 유형 목록·`전체 유형 판별 기준 보기` 없이 딱 3가지:
     ① 현재 판정한 유형 ② 이 필지 판정 이유(주용도·층별 면적 비율·지목 등 실제 수치) ③ 이 필지 자료 근거(실거래·추정시세·매물 출처·건수) */
function propKindGuideHtml(p) {
  const pk = String((p && p.propKind) || "");
  const sh = (typeof shopHouseInfo === "function") ? shopHouseInfo(p) : null;
  const curLabel = propKindLabel(pk);
  const basis = String((p && (p.propKindBasis || (p.tradesMeta && p.tradesMeta.basis))) || "");
  const rrow = (k, v) => `<div class="pkind-reason"><div class="pkind-reason-k">${k}</div><div class="pkind-reason-v">${v}</div></div>`;
  const card = (title, body) => `<div class="vi-card"><div class="vi-card-head">${title}</div><div class="vi-card-body">${body}</div></div>`;

  /* ① 현재 판정한 유형 */
  const curCard = `<div class="pkind-pop-current">
      <span class="pkind-pop-cur-lbl">① 현재 판정한 유형</span>
      <b class="pkind-pop-cur-val">${escapeHtml(curLabel)}</b>${sh ? `<span class="pkind-cur-tag">🏪 상가주택</span>` : ""}
      ${!pk ? `<div class="pkind-pop-basis">판별 자료가 부족해 유형을 단정하지 않았습니다 — 건축물대장 주용도·지목을 확인해 주세요.</div>` : ""}
    </div>`;

  /* ② 이 필지 판정 이유 — 이 필지의 실제 자료 수치만 */
  const reasonRows = [];
  if (basis) reasonRows.push(rrow("판별 기준", escapeHtml(basis)));
  const bUse = String(p.bldgUse || "").trim();
  if (bUse && !/없음|미등록|^-$/.test(bUse)) reasonRows.push(rrow("건축물대장 주용도", escapeHtml(bUse)));
  const frows = Array.isArray(p.floorRows) ? p.floorRows : (Array.isArray(p.floors) ? p.floors : []);
  if (frows.length) {
    const byUse = {};
    let tot = 0;
    frows.forEach(r => {
      const a = Number(r.area) || 0;
      const u = String(r.mainPurps || r.etcPurps || r.use || "기타").trim() || "기타";
      if (a > 0) { byUse[u] = (byUse[u] || 0) + a; tot += a; }
    });
    let topTxt = "";
    if (tot > 0) {
      const tk = Object.keys(byUse).sort((a, b) => byUse[b] - byUse[a])[0];
      topTxt = ` · 최다 ${escapeHtml(tk)} ${(byUse[tk] / tot * 100).toFixed(0)}%`;
    }
    const flist = frows.slice(0, 8).map(r => {
      const nm = String(r.flrNoNm || (r.flrNo ? r.flrNo + "층" : "") || "").trim();
      const use = String(r.mainPurps || r.etcPurps || r.use || "").trim();
      const a = Number(r.area) || 0;
      return `${nm}${use ? " " + use : ""}${a > 0 ? ` ${a.toLocaleString(undefined, { maximumFractionDigits: 2 })}㎡` : ""}`.trim();
    }).filter(Boolean);
    reasonRows.push(rrow("층별 용도 · 면적", `${frows.length}개 층${topTxt}${flist.length ? `<br><span class="vi-note">${escapeHtml(flist.join(" / "))}</span>` : ""}`));
  }
  if (p.jimok) reasonRows.push(rrow("지목", escapeHtml(String(p.jimok))));
  if (Number(p.landSqm) > 0) reasonRows.push(rrow("대지면적", escapeHtml(fmtArea(p.landSqm))));
  if (sh) reasonRows.push(rrow("상가주택 구성", `상가 ${escapeHtml(fmtArea(sh.commercial_area_m2))} · 주택 ${escapeHtml(fmtArea(sh.residential_area_m2))}`));
  if (!reasonRows.length) reasonRows.push(rrow("판정 이유", "건축물대장 주용도·지목 자료가 부족해 유형을 단정하지 않았습니다."));

  /* ③ 이 필지 자료 근거 — 실거래·추정시세·매물의 실제 출처와 건수 */
  const srcRows = [];
  const tm = p.tradesMeta || {};
  const exactN = Array.isArray(p.exactTradeItems) ? p.exactTradeItems.length : 0;
  const simN = Array.isArray(p.similarItems) ? p.similarItems.length : 0;
  const listN = Array.isArray(p.listingItems) ? p.listingItems.length : 0;
  if (tm.source || tm.period_text || exactN || simN) {
    const bits = [];
    if (tm.source) bits.push(escapeHtml(tm.source));
    if (tm.period_text) bits.push(escapeHtml(tm.period_text));
    bits.push(`이 필지 실거래 ${exactN}건`);
    if (simN) bits.push(`주변 유사거래 ${simN}건${p.similarMeta && p.similarMeta.radius_m ? ` (반경 ${fmtRadiusM(p.similarMeta.radius_m)})` : ""}`);
    srcRows.push(rrow("실거래", bits.join(" · ")));
  }
  const v = p.valuation || null;
  if (v) {
    if (v.ok) {
      const cc = Number(v.comp_count || 0);
      srcRows.push(rrow("추정시세", `${escapeHtml(v.badge || "추정시세 산정")}${cc ? ` · 비교사례 ${cc}건` : ""}${v.comp_radius_m ? ` (반경 ${fmtRadiusM(v.comp_radius_m)} 기준)` : ""}`));
    } else {
      srcRows.push(rrow("추정시세", `산정 보류${v.reason ? ` — ${escapeHtml(v.reason)}` : ""}`));
    }
  }
  const lm = p.listingMeta || null;
  if (lm && lm.available) {
    srcRows.push(rrow("매물", `${escapeHtml(lm.label || "매물")}${lm.total ? ` · 총 ${lm.total}건 중 ${listN}건` : (listN ? ` · ${listN}건` : "")}${lm.source ? ` · ${escapeHtml(lm.source)}` : ""}`));
  } else if (listN) {
    srcRows.push(rrow("매물", `${listN}건`));
  } else {
    srcRows.push(rrow("매물", "공개 매물 연동 없음 (네이버 부동산·콘마켓 확인)"));
  }
  if (!srcRows.length) srcRows.push(rrow("자료", "공개 자료 없음"));

  return curCard +
    card("② 이 필지 판정 이유", reasonRows.join("")) +
    card("③ 이 필지 자료 근거", srcRows.join(""));
}

function openPropKindHelpModal(p) {
  p = p || activeParcel();
  /* [2026.12.28.4] 지연 로딩 — 유형 안내 ③ 자료 근거의 매물 건수가 비지 않도록 매물 탭을 먼저 1회 불러온다(캐시 저장) */
  if (p && p.lazyMode && !isUnknownKindParcel(p) && (p.tabPending || []).indexOf("listings") >= 0 && !(p._tabLoaded && p._tabLoaded.listings)) {
    loadParcelTab(p, "listings", {}).then(() => openModal("부동산 유형 안내", propKindGuideHtml(activeParcel() || p)));
    return;
  }
  openModal("부동산 유형 안내", propKindGuideHtml(p));
}

/* ══════════════════════════════════════════════════════════════════════════
   [2026.12.28.4] 탭별 지연 로딩(Lazy Load) + 필지별 메모리 캐시
   · /map 첫 조회(lazy=1)는 추정시세 탭 필수 최소만 받고, 나머지 탭은 처음 열 때 /api/parcel_tab 으로 그 탭만 조회
   · 같은 필지 안에서는 p._tabLoaded[tab] 캐시를 재사용 — 다른 탭 갔다 돌아와도 재조회 0건(즉시 표시)
   · 필지 ↻ 새로고침은 p._forceRefresh = true 로 모든 탭이 refresh=1 강제 갱신
   · 다른 필지로 전환한 뒤 늦게 도착한 이전 필지 응답은 토큰·PNU 가드로 화면을 덮어쓰지 않는다
   ══════════════════════════════════════════════════════════════════════════ */
const LAZY_TAB_LABEL = { land: "토지 정보", building: "건물 정보", deals: "실거래", similar: "유사거래", listings: "매물" };

function parcelTabKeyFor(dtab) {
  if (!dtab || dtab === "valuation") return "";
  return Object.prototype.hasOwnProperty.call(LAZY_TAB_LABEL, dtab) ? dtab : "";
}

function lazyTabShouldGate(p, tab) {
  if (!p || !p.lazyMode || !tab) return false;
  if (!(Array.isArray(p.tabPending) && p.tabPending.indexOf(tab) >= 0)) return false;
  /* 유형 미확인·기타 시설은 유사거래·매물 자동 분석을 아예 호출하지 않는다 */
  if (isUnknownKindParcel(p) && (tab === "similar" || tab === "listings")) return false;
  return !(p._tabLoaded && p._tabLoaded[tab]);
}

function tabSkeletonHtml(tab, errMsg) {
  const label = LAZY_TAB_LABEL[tab] || "정보";
  if (errMsg) {
    return `<div class="info-card tab-load-card" id="tabLoadCard" data-tab="${escapeHtml(tab)}">
      <div class="tab-load-title">${escapeHtml(label)}를 불러오지 못했어요</div>
      <div class="lp-note" style="margin:4px 0 10px;">${escapeHtml(errMsg)}</div>
      <button type="button" class="pill-toggle on" id="tabLoadRetry" data-tab="${escapeHtml(tab)}" style="min-height:34px;padding:0 14px;">다시 불러오기</button>
    </div>`;
  }
  return `<div class="info-card tab-load-card" id="tabLoadCard" data-tab="${escapeHtml(tab)}" aria-busy="true" role="status">
    <div class="tab-load-title"><span class="tab-load-spinner" aria-hidden="true"></span>${escapeHtml(label)} 불러오는 중…</div>
    <div class="tab-skel-line"></div>
    <div class="tab-skel-line short"></div>
    <div class="tab-skel-line"></div>
    <div class="tab-skel-line mid"></div>
  </div>`;
}

function lazyTabGateHtml(p, tab) {
  if (!lazyTabShouldGate(p, tab)) return null;
  const err = (p._tabError && p._tabError[tab]) || "";
  return tabSkeletonHtml(tab, err);
}

function bindLazyTabRetry(p, tab) {
  const btn = document.getElementById("tabLoadRetry");
  if (!btn) return;
  btn.addEventListener("click", () => {
    if (p._tabError) delete p._tabError[tab];
    loadParcelTab(p, tab, { refresh: true });
  });
}

function scheduleParcelTabLoad(p, dtab) {
  const tab = parcelTabKeyFor(dtab);
  if (!lazyTabShouldGate(p, tab)) return;
  if (p._tabLoading && p._tabLoading[tab]) return;
  if (p._tabProm && p._tabProm[tab]) return;
  if (p._tabError && p._tabError[tab]) return;
  loadParcelTab(p, tab, {});
}

function loadParcelTab(p, tab, opts) {
  if (!p || !tab || tab === "valuation" || tab === "act") return Promise.resolve(null);
  p._tabLoading = p._tabLoading || {};
  p._tabLoaded = p._tabLoaded || {};
  p._tabError = p._tabError || {};
  p._tabToken = p._tabToken || {};
  p._tabProm = p._tabProm || {};
  if (p._tabLoading[tab]) return p._tabProm[tab] || Promise.resolve(null);
  if (p._tabLoaded[tab] && !(opts && opts.refresh)) return Promise.resolve(null);
  const seq = (p._tabSeq || 0) + 1;
  p._tabSeq = seq;
  p._tabToken[tab] = seq;
  p._tabLoading[tab] = true;
  p._tabError[tab] = "";
  /* [2026.12.29.6] p._forceRefresh 는 1회성 — 이 탭 요청에만 forced 로 쓰고 즉시 해제한다 */
  const forced = !!(opts && opts.refresh) || !!p._forceRefresh;
  if (p._forceRefresh && !(opts && opts.refresh)) p._forceRefresh = false;
  const myPnu = p.pnu || "";
  const qs = new URLSearchParams();
  qs.set("tab", tab);
  if (p._lookupQ) qs.set("q", p._lookupQ);
  if (p.pnu) qs.set("pnu", p.pnu);
  if (p.lat !== undefined && p.lat !== null && Number.isFinite(Number(p.lat)) && Number(p.lat) !== 0) qs.set("lat", String(p.lat));
  if (p.lng !== undefined && p.lng !== null && Number.isFinite(Number(p.lng)) && Number(p.lng) !== 0) qs.set("lng", String(p.lng));
  if (p.propKind !== undefined) qs.set("prop_kind", p.propKind || "");
  if (p.zone) qs.set("zone", p.zone);
  if (Number(p.landSqm) > 0) qs.set("area", String(p.landSqm));
  if (p.jimok) qs.set("jimok", p.jimok);
  if (forced) qs.set("refresh", "1");
  /* 처음 누른 탭이면 로딩 스켈레톤을 먼저 보여 준다 */
  if (activeParcel() === p && parcelTabKeyFor(appState.dtab) === tab) renderSidebar();
  const prom = fetch(`api/parcel_tab?${qs.toString()}`, { cache: "no-store" })
    .then(r => r.json())
    .then(d => {
      /* 요청 토큰·PNU 가드 — 더 새로운 요청이 있거나 필지가 바뀌었으면 이 응답은 버린다 */
      if (p._tabToken[tab] !== seq) return null;
      if ((p.pnu || "") !== myPnu) return null;
      if (!d || !d.ok) throw new Error((d && d.error) || "정보를 불러오지 못했습니다.");
      applyParcelTabData(p, tab, d);
      p._tabLoaded[tab] = true;
      p._tabError[tab] = "";
      /* 지금 보고 있는 필지·탭일 때만 다시 그린다(다른 필지 화면을 덮어쓰지 않음) */
      if (activeParcel() === p && parcelTabKeyFor(appState.dtab) === tab) renderSidebar();
      return d;
    })
    .catch(err => {
      if (p._tabToken[tab] !== seq) return null;
      p._tabError[tab] = (err && err.message) || "네트워크 오류로 불러오지 못했습니다.";
      if (activeParcel() === p && parcelTabKeyFor(appState.dtab) === tab) renderSidebar();
      return null;
    })
    .finally(() => {
      if (p._tabToken[tab] === seq) {
        p._tabLoading[tab] = false;
        p._tabProm[tab] = null;
      }
    });
  p._tabProm[tab] = prom;
  return prom;
}

function applyParcelTabData(p, tab, d) {
  if (!p || !d) return;
  if (tab === "land") {
    if (d.land && typeof d.land === "object") {
      const ld = d.land;
      if (ld.pnu) p.pnu = ld.pnu;
      if (ld.loc) p.jibun = ld.loc;
      if (ld.area) p.landSqm = ld.area;
      if (ld.jimok) p.jimok = ld.jimok;
      if (ld.zone) p.zone = ld.zone;
      if (ld.eum_url) p.eumUrl = ld.eum_url;
      if (ld.road_side) p.roadCond = ld.road_side;
      if (ld.official_won) {
        p.officialWon = ld.official_won;
        p.officialYm = ld.official_ym;
        p.officialPrice = Number((ld.official_won / 10000).toFixed(2));
      }
      if (ld.trend) p.trend = ld.trend;
      if (ld.trend_labels) p.trendLabels = ld.trend_labels;
    }
    p.landOwnership = d.land_ownership || (d.land && d.land.ownership) || null;
    p.roadOwnership = d.road_ownership || (d.land && d.land.road_ownership) || null;
  } else if (tab === "building") {
    if (d.building_history !== undefined) p.buildingHistory = d.building_history || null;
    if (d.building_source) p.buildingSource = d.building_source;
    if (d.building_source_note !== undefined) p.buildingSourceNote = d.building_source_note || "";
    p.stores = Array.isArray(d.stores) ? d.stores : (d.stores === undefined ? (p.stores || []) : []);
    p.storeMeta = { stdrYm: d.store_stdr_ym || (p.storeMeta && p.storeMeta.stdrYm) || "", source: d.store_source || (p.storeMeta && p.storeMeta.source) || "소상공인시장진흥공단 상가(상권)정보" };
    if (Array.isArray(d.floors) && d.floors.length && !(Array.isArray(p.floorRows) && p.floorRows.length)) {
      p.floorRows = d.floors;
      p.floorMeta = { fetched: d.floor_fetched || "", source: d.floor_source || "국토교통부 건축HUB 건축물대장 층별현황" };
    }
    if (d.exclusive_parts !== undefined) p.exclusiveParts = d.exclusive_parts || null;
    if (d.dong_data !== undefined) p.dongData = d.dong_data || null;
    if (d.apt_commercial !== undefined) p.aptCommercial = d.apt_commercial || null;
    if (d.floor_rent !== undefined) p.floorRent = d.floor_rent;
    if (d.rent_market !== undefined) p.rentMarket = d.rent_market;
    if (d.feasibility_excluded !== undefined) p.feasibilityExcluded = d.feasibility_excluded || null;
  } else if (tab === "deals") {
    if (Array.isArray(d.exact_trades)) {
      p.exactTradeItems = d.exact_trades.map(parseTradeItem);
      p.deals = d.exact_trades.map(fmtTradeLine);
      if (p.exactTradeItems.length) p.priceText = p.exactTradeItems[0].amountText;
    }
    if (Array.isArray(d.nearby_trades)) p.nearbyItems = d.nearby_trades.map(parseTradeItem);
    if (d.trades_meta !== undefined) p.tradesMeta = d.trades_meta || null;
    if (d.apt_commercial !== undefined) p.aptCommercial = d.apt_commercial || null;
  } else if (tab === "similar") {
    if (Array.isArray(d.similar_trades)) {
      p.similarItems = d.similar_trades.map(parseTradeItem);
      p.similar = d.similar_trades.map(fmtTradeLine);
    }
    if (d.similar_meta !== undefined) p.similarMeta = d.similar_meta || null;
    if (d.apt_commercial !== undefined) p.aptCommercial = d.apt_commercial || null;
  } else if (tab === "listings") {
    if (Array.isArray(d.listings)) p.listingItems = d.listings.map(parseListingItem);
    if (d.listing_meta !== undefined) p.listingMeta = d.listing_meta || null;
    if (d.apt_commercial !== undefined) p.aptCommercial = d.apt_commercial || null;
  }
  /* 분석 리포트 등 탭 외부 기능이 쓰는 appState.lastLookup.data 도 같은 필지면 함께 갱신 */
  try {
    const L = appState.lastLookup;
    if (L && L.key && p._lookupKey && L.key === p._lookupKey && L.data && L.data.ok) {
      const ld = L.data;
      if (tab === "land") {
        if (d.land !== undefined) ld.land = d.land;
        if (d.land_ownership !== undefined) ld.land_ownership = d.land_ownership;
        if (d.road_ownership !== undefined) ld.road_ownership = d.road_ownership;
      } else if (tab === "building") {
        ["building_history", "building_source", "building_source_note", "stores", "store_stdr_ym", "store_source", "floors", "floor_source", "floor_fetched", "exclusive_parts", "dong_data", "apt_commercial", "floor_rent", "rent_market"].forEach(k => { if (d[k] !== undefined) ld[k] = d[k]; });
      } else if (tab === "listings") {
        if (d.listings !== undefined) ld.listings = d.listings;
        if (d.listing_meta !== undefined) ld.listing_meta = d.listing_meta;
        if (d.apt_commercial !== undefined) ld.apt_commercial = d.apt_commercial;
      } else if (tab === "similar") {
        if (d.similar_trades !== undefined) ld.similar_trades = d.similar_trades;
        if (d.similar_meta !== undefined) ld.similar_meta = d.similar_meta;
        if (d.apt_commercial !== undefined) ld.apt_commercial = d.apt_commercial;
      } else if (tab === "deals") {
        if (d.exact_trades !== undefined) ld.exact_trades = d.exact_trades;
        if (d.nearby_trades !== undefined) ld.nearby_trades = d.nearby_trades;
        if (d.trades_meta !== undefined) ld.trades_meta = d.trades_meta;
        if (d.apt_commercial !== undefined) ld.apt_commercial = d.apt_commercial;
      }
    }
  } catch (e) {}
}

function ensureParcelTabsLoaded(p, tabs) {
  if (!p || !p.lazyMode) return Promise.resolve();
  const pending = Array.isArray(p.tabPending) ? p.tabPending : [];
  const want = (tabs || ["land", "building", "deals", "similar", "listings"]).filter(t => t !== "act" && pending.indexOf(t) >= 0);
  if (isUnknownKindParcel(p)) {
    const only = want.filter(t => t === "land" || t === "building");
    return Promise.all(only.map(t => loadParcelTab(p, t, {}).catch(() => null)));
  }
  return Promise.all(want.map(t => loadParcelTab(p, t, {}).catch(() => null)));
}

/* [2026.12.29.11] 0.15초 뒤 7개 자동 선로딩(land·building·deals·similar·listings·행위제한·토지이용계획)
   완전 중지 — 사용자가 누른 탭만 그때 1개씩 /api/parcel_tab 으로 조회한다(이미 연 탭은 메모리 캐시 재사용). */
let _lazyPrefetchTimer = 0;
function scheduleLazyPrefetch(p, delayMs) {
  /* [2026.12.29.11] 자동 프리페치 비활성 — 호출돼도 아무것도 하지 않는다(검증 훅 호환용으로 함수만 유지) */
  return;
}
function prefetchParcelTabs(p) {
  if (!p || !p.lazyMode) return Promise.resolve();
  if (p._prefetchStarted) return p._prefetchProm || Promise.resolve();
  p._prefetchStarted = true;
  const pending = Array.isArray(p.tabPending) ? p.tabPending.slice() : [];
  const tabs = pending.filter(t => ["land", "building", "deals", "similar", "listings"].indexOf(t) >= 0);
  const jobs = tabs.map(t => loadParcelTab(p, t, { prefetch: true }).catch(() => null));
  const pnu = String(p.pnu || "").trim();
  if (pnu) {
    try { const r = ensureLandAct(pnu, p); if (r && typeof r.catch === "function") jobs.push(r.catch(() => null)); } catch (e) {}
    try { const r = ensureLandPlan(pnu, p); if (r && typeof r.then === "function") jobs.push(r.catch(() => null)); } catch (e) {}
  }
  p._prefetchProm = Promise.all(jobs);
  return p._prefetchProm;
}

function clearParcelTabCaches(pnu, q) {
  const keys = [];
  if (pnu) keys.push(pnu);
  if (q) keys.push(q);
  keys.forEach(k => {
    try { delete LAND_PLAN.cache[k]; delete LAND_PLAN.error[k]; } catch (e) {}
    try { delete LAND_ACT.cache[k]; delete LAND_ACT.error[k]; } catch (e) {}
  });
  try {
    Object.keys(SHOP_EXCL.data || {}).forEach(k => { if (pnu && String(k).indexOf(pnu) === 0) { delete SHOP_EXCL.data[k]; delete SHOP_EXCL.tried[k]; } });
  } catch (e) {}
}

/* ══ [2027.01.02.2] .89 3번 — 매물분석 · 건물 탭 맨 위 외관 로드뷰 ══
   매물관리 `매물 상세`의 카카오 실시간 로드뷰 컴포넌트(modules/exterior_roadview.js)를 그대로 재사용,
   사이드바 폭에 맞춰 보여 준다. 건물 탭을 열 때만 클라이언트에서 띄우므로 /api/lookup 첫 조회 속도에는 영향이 없다. */
const BLD_RV = { key: "", wrap: null, rv: null, mini: null };
/* [2027.01.02.5] .92 2번 — 외관 로드뷰 정문·큰길 우선 탐색에 넘길 도로명주소(주출입구 기준점).
   건축물대장 도로명주소(new_plat_plc) → 도로명 형태의 p.road 순. " · 건물명"·"(동)" 꼬리는 떼고
   도로명(로·길 + 번호) 형태일 때만 돌려준다(지번은 중심점 탐색과 같아 쓰지 않는다). */
function parcelRoadAddr(p) {
  const list = [p && p.roadAddr, p && p.building && p.building.new_plat_plc, p && p.road];
  for (const raw of list) {
    const s = String(raw || "").split("·")[0].trim().replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (/(로|길)\s*\d/.test(s)) return s;
  }
  return "";
}
function bldExteriorRoadviewHtml(p) {
  const lat = Number(p && p.lat), lng = Number(p && p.lng);
  const ok = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;
  return `<div class="info-card bld-roadview-card" id="bldRoadviewSection" style="padding:10px 12px;">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
      <div style="font-size: var(--fs-body);font-weight:800;color:var(--ink);line-height:1.5;">🛣️ 외관 로드뷰</div>
      ${helpTipHtml(`<span class="vh-title">외관 로드뷰 안내</span><span class="vh-row">· 카카오 실시간 로드뷰를 위젯으로만 보여 주며 화면 캡처·저장은 하지 않습니다.</span><span class="vh-row">· 가장 가까운 도로의 로드뷰를 자동으로 찾아 매물 방향으로 보여 줍니다.</span><span class="vh-row">· 오른쪽 위 미니맵의 빨간 핀은 매물, 파란 부채꼴은 지금 보고 있는 방향·범위를 실시간으로 보여 줍니다.</span>`, "외관 로드뷰 안내 보기")}
    </div>
    ${ok ? `<div id="bldRoadviewSlot"></div>` : `<div class="lp-note" id="bldRoadviewNone">위치 좌표가 없어 외관 로드뷰를 표시할 수 없습니다.</div>`}
  </div>`;
}
function mountBldExteriorRoadview(p) {
  const slot = document.getElementById("bldRoadviewSlot");
  if (!slot) { BLD_RV.key = ""; BLD_RV.wrap = null; BLD_RV.rv = null; BLD_RV.mini = null; return; }
  const lat = Number(p && p.lat), lng = Number(p && p.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) return;
  const key = `${p.pnu || p.id || p.jibun || ""}:${lat.toFixed(6)}:${lng.toFixed(6)}`;
  /* 같은 필지를 다시 그리면(예: 동 탭 전환) 살아 있는 로드뷰 위젯을 그대로 옮겨 재로딩·깜빡임을 막는다 */
  if (BLD_RV.key === key && BLD_RV.wrap) {
    slot.appendChild(BLD_RV.wrap);
    try { if (BLD_RV.rv && typeof BLD_RV.rv.relayout === "function") BLD_RV.rv.relayout(); } catch (e) {}
    try { if (BLD_RV.mini && typeof BLD_RV.mini.relayout === "function") BLD_RV.mini.relayout(); } catch (e2) {}
    return;
  }
  const wrap = document.createElement("div");
  wrap.className = "bld-roadview-wrap";
  /* [2027.01.02.4] .91 2번 — 오른쪽 위에 공용 미니맵(매물 빨간 핀 + 카메라 + 실시간 회전하는 파란 시야각 부채꼴) */
  wrap.innerHTML = `<div class="bld-roadview-box" id="bldRoadviewBox"></div><div class="rv-mini rv-mini-bld" id="bldRoadviewMini" style="display:none;" aria-label="매물 위치 미니맵 · 시야각"></div><div class="bld-roadview-msg" id="bldRoadviewMsg">가장 가까운 로드뷰를 불러오는 중…</div>`;
  slot.innerHTML = ""; slot.appendChild(wrap);
  BLD_RV.key = key; BLD_RV.wrap = wrap; BLD_RV.rv = null; BLD_RV.mini = null;
  const box = wrap.querySelector(".bld-roadview-box"), msg = wrap.querySelector(".bld-roadview-msg");
  const miniEl = wrap.querySelector("#bldRoadviewMini");
  setTimeout(() => {
    if (BLD_RV.wrap !== wrap) return;
    if (!window.ExteriorRoadview) { if (msg) msg.textContent = "카카오 지도를 불러온 뒤 로드뷰를 볼 수 있어요."; return; }
    /* [2027.01.02.5] .92 2번 — 도로명주소(주출입구 기준점)를 넘겨 정문·큰길 쪽 로드뷰를 먼저 찾는다 */
    const res = ExteriorRoadview.mount(box, msg, lat, lng, {
      targetLat: lat, targetLng: lng,
      minimapEl: miniEl, minimapLabel: "매물 핀 · 시야각",
      roadAddr: parcelRoadAddr(p),
      roadHint: String((p && p.roadCond) || ""),
    });
    if (res && res.rv) BLD_RV.rv = res.rv;
    if (res && res.minimap) BLD_RV.mini = res.minimap;
  }, 60);
}

function renderSidebar() {
  const p = activeParcel();
  syncFeasibilityFoot(p);
  if (kakaoState.active) syncKakaoParcel(p, false);
  syncExternalMapLinks(p);
  ensureStaticTrades(p);
  document.getElementById("pTitle").textContent = p.jibun;
  document.getElementById("pRoad").textContent = p.road;
  renderParcelKindRow(p);
  const badge = document.getElementById("pLayerBadge");
  if (badge) {
    badge.textContent = p.layer === "recommend" ? "추천 매물" : p.layer === "trade" ? "실거래" : "매물";
    badge.style.borderColor = layerColor(p.layer);
    badge.style.color = layerColor(p.layer);
    if (violationStatus(p).state === "yes") {
      badge.textContent = "위반건축물";
      badge.style.borderColor = "var(--red)";
      badge.style.color = "var(--red)";
      badge.style.background = "var(--red-soft)";
    } else {
      badge.style.background = "";
    }
  }

  const body = document.getElementById("sidebarBody");
  /* [2026.12.29.11] 조회 중에는 큰 단계 진행 카드 대신 숫자 자리에만 가벼운 '불러오는 중…' 표시 */
  if (_lookupPending) {
    if (body) body.innerHTML = lookupLoadingHtml();
    return;
  }
  const isDealsTab = appState.dtab === "deals" || appState.dtab === "listings";
  const isSimilarTab = appState.dtab === "similar";
  const hasAptSwitch = !!(p.propKind === "아파트" && p.aptCommercial && p.aptCommercial.available);
  if (body && body.classList && body.classList.toggle) body.classList.toggle("deals-mode", (isDealsTab || isSimilarTab) && hasAptSwitch);
  /* [2026.12.28.4] 탭별 지연 로딩 — 아직 안 불러온 탭이면 로딩 스켈레톤(또는 오류+다시 불러오기)만 먼저 그린다 */
  const _lazyTabKey = parcelTabKeyFor(appState.dtab);
  scheduleParcelTabLoad(p, appState.dtab);
  const _lazyGate = lazyTabGateHtml(p, _lazyTabKey);
  if (_lazyGate !== null) {
    body.innerHTML = _lazyGate;
    bindLazyTabRetry(p, _lazyTabKey);
    if (appState.dtab !== "similar" && appState.dtab !== "valuation" && typeof clearKakaoSimilarPins === "function") clearKakaoSimilarPins();
    if (appState.dtab !== "deals" && appState.dtab !== "listings" && typeof clearKakaoDealPins === "function") clearKakaoDealPins();
    if (typeof syncKakaoRadiusCircle === "function") syncKakaoRadiusCircle(desiredRadiusMeters(p), p);
    return;
  }
  const heroHtml = renderValuationHero(p);
  if (appState.dtab === "valuation") {
    if (isUnknownKindParcel(p) && !p.partialBlocked) {
      /* [2026.12.28.3] 유형 미확인(기타 비거래 시설) — 추정시세·비교사례 자동 분석 대신 안내 한 줄 */
      body.innerHTML = kindUnknownNoticeHtml(p);
      if (typeof clearKakaoSimilarPins === "function") clearKakaoSimilarPins();
    } else {
    const v = p.valuation || null;
    const use = activeValuation(p);
    const sp = (use && use.split && use.split.ok) ? use.split : null;
    const comps = (use && Array.isArray(use.comps)) ? [...use.comps] : [];
    const cSort = appState.compSort || "dist";
    if (cSort === "date") {
      comps.sort((a, b) => String(b.deal_ym || "").localeCompare(String(a.deal_ym || "")));
    } else if (cSort === "ratio") {
      comps.sort((a, b) => (Number(b.ratio) || 0) - (Number(a.ratio) || 0));
    } else if (cSort === "price") {
      comps.sort((a, b) => (Number(b.comp_total || b.comp_total_man) || 0) - (Number(a.comp_total || a.comp_total_man) || 0));
    } else {
      comps.sort((a, b) => (Number(a.dist_m) || 999999) - (Number(b.dist_m) || 999999));
    }
    const compRowsHtml = comps.map((c, idx) => {
      const amtTxt = c.comp_total ? `약 ${fmtEokShort(c.comp_total)}` : (c.comp_total_man ? `${Number(c.comp_total_man).toLocaleString()}만원` : "-");
      const distTxt = c.dist_m ? `${Math.round(c.dist_m)}m` : "";
      const ratioTxt = c.ratio !== null && c.ratio !== undefined ? `${Number(c.ratio).toFixed(2)}배` : "";
      const la = Number(c.lat), lo = Number(c.lng);
      const hasCoord = Number.isFinite(la) && Number.isFinite(lo) && la !== 0 && lo !== 0;
      // [2026.12.26.6] 아파트·연립·오피스텔 비교사례: `동일 단지 · 사직동 1041 · 15층` (실거래에 동이 없어 층까지)
      const aptRow = Object.prototype.hasOwnProperty.call(c, "same_complex") || !!c.scope;
      const floorTxt = c.floor ? (/층$/.test(String(c.floor)) ? String(c.floor) : `${c.floor}층`) : "";
      const jibunTxt = String(c.jibun || "").trim();
      const scopeTxt = aptRow ? (c.scope || (c.same_complex ? "동일 단지" : "인근 단지")) : "";
      const aptTitle = [jibunTxt || String(c.name || c.label || ""), floorTxt].filter(Boolean).join(" · ");
      const leadBadge = aptRow
        ? `<span style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:5px;background:var(--accent-soft);border:1px solid var(--accent);color:var(--accent);font-size: var(--fs-badge);font-weight:800;flex-shrink:0;">${escapeHtml(scopeTxt)}</span>`
        : (hasCoord ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:999px;background:#2563eb;color:#fff;font-size: var(--fs-badge);font-weight:800;flex-shrink:0;">${idx + 1}</span>` : `<span style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:5px;background:var(--surface-alt);border:1px solid var(--border);color:var(--ink-muted);font-size: var(--fs-badge);font-weight:700;flex-shrink:0;">위치 비공개</span>`);
      const mainTxt = aptRow ? (aptTitle || "-") : (c.label || "-");
      const areaTxt = c.comp_area ? `${aptRow ? "전용" : "대지"} ${fmtArea(c.comp_area)}` : "";
      return `
        <div class="sim-item-row" data-sim-idx="${idx}" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 4px;${idx > 0 ? "border-top:1px solid var(--border);" : ""}">
          <div style="min-width:0;flex:1;">
            <div style="display:inline-flex;align-items:center;gap:6px;max-width:100%;font-size: var(--fs-body);font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${leadBadge}
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(mainTxt)}</span>
            </div>
            <div style="font-size: var(--fs-body);color:var(--ink-muted);margin-top:2px;">${escapeHtml(fmtValYm(c.deal_ym))}${distTxt ? ` · ${escapeHtml(distTxt)}` : ""}${areaTxt ? ` · ${escapeHtml(areaTxt)}` : ""}${aptRow && c.name && jibunTxt ? ` · ${escapeHtml(c.name)}` : ""}</div>
          </div>
          <div style="text-align:right;flex-shrink:0;display:flex;flex-direction:column;align-items:flex-end;gap:3px;">
            <div style="font-size: var(--fs-body);font-weight:800;color:var(--ink);">${escapeHtml(amtTxt)}${ratioTxt ? ` <span style="font-size: var(--fs-body);color:var(--accent);font-weight:700;">${escapeHtml(ratioTxt)}</span>` : ""}</div>
            ${c.label ? `<button type="button" class="pill-toggle" data-comp-analyze="${idx}" style="min-height:22px;padding:0 7px;font-size: var(--fs-badge);font-weight:700;">매물분석</button>` : ""}
          </div>
        </div>`;
    }).join("");
    body.innerHTML = heroHtml + repPriceCardHtml(p) + `
      ${comps.length ? `
      <details class="info-card" id="compListDetails" style="padding:10px 12px;">
        <summary style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;list-style:none;font-weight:800;font-size:var(--fs-body);">
          <span>주변 비교사례 <span style="font-weight:600;color:var(--ink-muted);font-size: var(--fs-body);">${comps.length}건</span></span>
          <span style="font-size: var(--fs-body);color:var(--accent);font-weight:700;">펼쳐보기 ▾</span>
        </summary>
        <div style="display:flex;justify-content:flex-end;margin:8px 0 6px;">
          <select id="compSortSelect" aria-label="비교사례 정렬" style="padding:4px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--ink);font-size: var(--fs-body);font-weight:700;">
            <option value="dist" ${cSort === "dist" ? "selected" : ""}>거리순</option>
            <option value="date" ${cSort === "date" ? "selected" : ""}>최신순</option>
            <option value="ratio" ${cSort === "ratio" ? "selected" : ""}>배수순</option>
            <option value="price" ${cSort === "price" ? "selected" : ""}>금액순</option>
          </select>
        </div>
        ${compRowsHtml}
      </details>` : ""}
    `;
    /* [2026.12.29.8] 추정시세 보류 카드의 '다시 조회' 버튼 → 같은 주소를 refresh=1 로 강제 재조회 */
    const partialRetryBtn = document.getElementById("btnValPartialRetry");
    if (partialRetryBtn) {
      partialRetryBtn.addEventListener("click", (ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        const qq = String((p && (p._lookupQ || p.jibun)) || "").trim() || ((document.getElementById("searchInput") || {}).value || "").trim();
        if (!qq) return;
        runAddressLookup(qq, false, null, true);
      });
    }
    /* [2026.12.28.7] 최근 실거래 카드(·실거래 탭 보기 버튼) 클릭 → 실거래 탭으로 즉시 이동 */
    const repCardEl = document.getElementById("repPriceCard");
    if (repCardEl) {
      const goDealsTab = () => {
        const tb = document.querySelector('.d-tab[data-dtab="deals"]');
        if (tb) tb.click();
      };
      repCardEl.addEventListener("click", goDealsTab);
      repCardEl.addEventListener("keydown", ev => {
        if (ev && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); goDealsTab(); }
      });
    }
    const valInfoBtn = document.getElementById("btnValInfoModal");
    if (valInfoBtn) {
      valInfoBtn.addEventListener("click", () => {
        if (!use) return;
        _valInfoOpenPnu = (p.pnu || p.jibun || "");
        openValInfoModal(p, use, v || {});
      });
    }
    /* [2026.12.28.6] 신뢰도 배지(버튼) 클릭 → 기존 `!` 산정 기준 팝업 바로 열기 */
    const valTrustBtn = document.getElementById("btnValTrustBadge");
    if (valTrustBtn) {
      valTrustBtn.addEventListener("click", (ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        if (!use) return;
        _valInfoOpenPnu = (p.pnu || p.jibun || "");
        openValInfoModal(p, use, v || {});
      });
    }
    body.querySelectorAll("[data-pyeong]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.pyeongKey = { pnu: pyeongStateKey(p), key: Number(btn.dataset.pyeong) };
        _valInfoOpenPnu = null;
        renderSidebar();
      });
    });
    body.querySelectorAll("[data-pyeong-row]").forEach(tr => {
      tr.addEventListener("click", () => {
        appState.pyeongKey = { pnu: pyeongStateKey(p), key: Number(tr.dataset.pyeongRow) };
        _valInfoOpenPnu = null;
        renderSidebar();
      });
    });
    const compSel = document.getElementById("compSortSelect");
    if (compSel) {
      compSel.addEventListener("change", () => {
        appState.compSort = compSel.value;
        renderSidebar();
      });
    }
    const compPinItems = comps.map(c => {
      const aptRow = Object.prototype.hasOwnProperty.call(c, "same_complex") || !!c.scope;
      const floorTxt = c.floor ? (/층$/.test(String(c.floor)) ? String(c.floor) : `${c.floor}층`) : "";
      const scopeTxt = aptRow ? (c.scope || (c.same_complex ? "동일 단지" : "인근 단지")) : "";
      const title = aptRow
        ? [scopeTxt, String(c.jibun || c.name || c.label || "").trim(), floorTxt].filter(Boolean).join(" · ")
        : (c.label || "-");
      return {
        lat: Number(c.lat),
        lng: Number(c.lng),
        title,
        sameComplex: !!(aptRow && c.same_complex),
        scope: scopeTxt,
        amountText: c.comp_total ? `약 ${fmtEokShort(c.comp_total)}` : (c.comp_total_man ? `${Number(c.comp_total_man).toLocaleString()}만원` : "-"),
        /* [2026.12.31.6] .52 6번 — 비교사례 번호 핀 3줄 좌우 배치용 필드 */
        dateText: fmtValYm(c.deal_ym),
        areaText: c.comp_area ? `${aptRow ? "전용" : "대지"} ${fmtArea(c.comp_area)}` : "",
        unitText: (Number(c.comp_total) > 0 && Number(c.comp_area) > 0)
          ? `평당 ${Math.round((Number(c.comp_total) / 10000) / (Number(c.comp_area) / PYEONG_SQM)).toLocaleString()}만`
          : "",
        subText: [fmtValYm(c.deal_ym), (Number(c.dist_m) > 0 ? `${Math.round(Number(c.dist_m))}m` : ""), (c.comp_area ? `${aptRow ? "전용" : "대지"} ${fmtArea(c.comp_area)}` : "")].filter(Boolean).join(" · "),
      };
    });
    body.querySelectorAll(".sim-item-row").forEach(row => {
      row.addEventListener("click", () => {
        const i = Number(row.dataset.simIdx);
        selectKakaoSimilarPin(i, true);
      });
    });
    body.querySelectorAll("[data-comp-analyze]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        const i = Number(btn.dataset.compAnalyze);
        const c = comps[i];
        if (!c) return;
        const addr = String((c.jibun && (c.same_complex || c.scope)) ? c.jibun : (c.label || "")).trim();
        if (!addr) return;
        const inp = document.getElementById("searchInput");
        if (inp) inp.value = addr;
        runAddressLookup(addr, false, (Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng))) ? { lat: Number(c.lat), lng: Number(c.lng) } : null);
      });
    });
    if (typeof renderKakaoSimilarPins === "function") {
      renderKakaoSimilarPins(p, compPinItems);
    }
    }
  } else if (appState.dtab === "land") {
    /* [2026.12.28.3] 토지 탭 4단 아코디언 개편 — ① 토지대장 정보 ② 공시지가 추이 ③ 토지이용계획 ④ 토지 등기부 정보
       · 제목을 누르면 펼치기/접기(상태는 필지별로 기억)
       · `대표 거래·매물가`는 상가·건물 포함 매매가라 추정시세 탭(주변 비교사례 바로 위)으로 이동하고 토지 탭에서는 뺄다 */
    const isUnitHouseLand = ["아파트", "연립·다세대", "오피스텔"].indexOf(p.propKind || "") >= 0;
    const jigaTotalWon = (Number(p.officialWon) > 0 && Number(p.landSqm) > 0) ? Number(p.officialWon) * Number(p.landSqm) : 0;
    const jigaTotalTxt = jigaTotalWon > 0 ? fmtWonBig(jigaTotalWon) : "-";
    const acc = landAccState(p);
    const accOpen = k => (acc.open[k] !== false ? " open" : "");
    const regAccHtml = isBuildingOnlyRegistry(p)
      ? `<div class="lp-note">${escapeHtml(p.propKind || "")}은(는) 건물 탭에서 등기부 정보를 확인할 수 있습니다. <button type="button" class="ord-link ext-link-btn" id="landOpenBldTab" style="min-height:28px;padding:0 9px;">건물 탭으로 →</button></div>`
      : registryQuickBarHtml(p);
    body.innerHTML = `
      <details class="info-card land-acc" data-lacc="ledger" id="landAccLedger"${accOpen("ledger")}>
        <summary class="land-acc-head"><span>토지대장 정보</span><span class="land-acc-caret" aria-hidden="true">▾</span></summary>
        <div class="land-acc-body">
          <div class="kv-grid">
            <div><div class="kv-label">지목</div><div class="kv-val">${escapeHtml(String(p.jimok || "-"))}</div></div>
            <div><div class="kv-label">대지면적</div><div class="kv-val">${p.landSqm > 0 ? `대지 ${fmtArea(p.landSqm)}` : "-"}</div></div>
            <div><div class="kv-label">접도 조건</div><div class="kv-val">${escapeHtml(String(p.roadCond || "-"))}</div></div>
            <div><div class="kv-label">용도지역</div><div class="kv-val">${escapeHtml(String(p.zone || "-"))}</div></div>
          </div>
          ${renderLandOwnershipCard(p)}
          ${ledgerActionsHtml("land", p)}
        </div>
      </details>
      <details class="info-card land-acc" data-lacc="jiga" id="landAccJiga"${accOpen("jiga")}>
        <summary class="land-acc-head"><span>공시지가 추이</span><span class="land-acc-caret" aria-hidden="true">▾</span></summary>
        <div class="land-acc-body">
          <div id="landJigaTrend">${renderChart(p)}</div>
        </div>
      </details>
      <details class="info-card land-acc" data-lacc="plan" id="landAccPlan"${accOpen("plan")}>
        <summary class="land-acc-head"><span>토지이용계획</span><span class="land-acc-caret" aria-hidden="true">▾</span></summary>
        <div class="land-acc-body">
          ${renderLandPlanSection(p)}
          <div class="land-acc-act">
            <span class="lp-note" style="margin:0;">행위제한 안내 ${helpTipHtml(`<span class="vh-title">행위제한 안내</span><span class="vh-row">· 행위제한(건축 가능 시설)은 행위제한 탭에서 자세히 확인할 수 있습니다.</span>`, "행위제한 안내 보기")}</span>
            <button type="button" class="ord-link ext-link-btn vb-btn" id="landOpenActTab">행위제한 보기 →</button>
          </div>
        </div>
      </details>
      <details class="info-card land-acc" data-lacc="reg" id="landAccReg"${accOpen("reg")}>
        <summary class="land-acc-head"><span>토지 등기부 정보</span><span class="land-acc-caret" aria-hidden="true">▾</span></summary>
        <div class="land-acc-body">
          ${regAccHtml}
        </div>
      </details>
    `;
    bindLandAccEvents(p);
    bindLandPlanEvents();
    bindJigaChartEvents(p);
    bindMapRegistryUI(p);
  } else if (appState.dtab === "building") {
    const dd = p.dongData || null;
    const dongs = (dd && dd.available && Array.isArray(dd.dongs))
      ? dd.dongs.filter(d => {
          const fl = ((dd.floors_by_dong || {})[d.name]) || [];
          if (!fl.length) return false;
          const isRes = /공동주택|아파트|연립|다세대|오피스텔/.test(String(d.main_purps || "")) || fl.some(r => /아파트|공동주택|연립|다세대|오피스텔/.test(String(r.use || "")));
          return isRes;
        }) : [];
    const hasDongTabs = dongs.length >= 2;
    const ac = p.aptCommercial || null;
    const hasShopTab = !!(ac && ac.available && (((ac.shop_floors || []).length) || ((ac.stores || []).length) || ((ac.listings || []).length) || ((ac.trades || []).length)));
    const dongParcKey = (p.pnu || p.jibun || "");
    if (appState.bldDongParc !== dongParcKey) { appState.bldDong = ""; appState.shopDong = ""; appState.bldDongParc = dongParcKey; appState.bldDongScroll = 0; appState.aptRoomKey = ""; appState.aptRoomFloor = ""; appState.aptRoomHo = ""; appState.bldGenDong = ""; appState.bldGenDongParc = dongParcKey; }
    /* [2027.01.01.18] .84 6번 — 통건물 다동(2동 이상) 동별 현황 탭(기존 공동주택 동별 탭이 없을 때) */
    const genDongSec = !hasDongTabs ? renderBldDongsSection(p) : null;
    /* [2026.12.27.1] 공동주택(아파트·연립·다세대·오피스텔) = 호실별 거래 유형. 적정 시세 단면도·층→호실 선택을 공통 적용 */
    const isCoHouse = ["아파트", "연립·다세대", "오피스텔"].indexOf(p.propKind || "") >= 0;
    /* [2026.12.28.6] 건물 탭 아코디언 개편 — 토지 탭의 details.land-acc 스타일 재사용, 섹션 순서는 기존 화면 그대로:
       ① 건축물 대장 요약 ② 건축 이력 · 리모델링 ③ 동별/층별 현황(층별현황·입점 업체) ④ 공동주택 적정 매매·전세·월세 시세
       ⑤ 층별 적정 보증금·월세·권리금 추정 ⑥ 등기부등본. 열림/닫힘 상태는 필지별로 기억한다. */
    const legacyStoreTitle = `층별현황 · 입점 업체${(p.stores && p.stores.length) ? ` <span style="font-weight:700;color:var(--accent);">${p.stores.length}곳</span>` : ""}`;
    const legacyStoreBody = `<div id="floorStoreCardOld">${p.isCmBuilding ? `<div class="lp-warn" style="margin-bottom:8px;">콘마켓 건축물 요약 · 공적 건축물대장과 연면적/승인일 차이 가능</div>` : ""}${renderFloorStoreHtml(p)}</div>`;
    let floorAccHtml = "";
    let storesAccHtml = "";
    if (hasDongTabs) {
      let cur = appState.bldDong || "";
      if (cur !== "__shop__" && !dongs.some(d => d.name === cur)) cur = dongs[0].name;
      const dongTabBtns = dongs.map(d => `<button type="button" role="tab" aria-selected="${cur === d.name ? "true" : "false"}" class="ul-tab bld-dong-tab${cur === d.name ? " on" : ""}" data-blddong="${escapeHtml(d.name)}">${escapeHtml(d.name)}</button>`).join("") +
        (hasShopTab ? `<button type="button" role="tab" aria-selected="${cur === "__shop__" ? "true" : "false"}" class="ul-tab bld-dong-tab${cur === "__shop__" ? " on" : ""}" data-blddong="__shop__">🏪 상가</button>` : "");
      /* [2026.12.27.1] 좌·우 이동 — 둥근 SVG 화살표 버튼 + 양끝 페이드(마스크) */
      const chevL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 5 8 12 15 19"/></svg>`;
      const chevR = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 5 16 12 9 19"/></svg>`;
      const tabsHtml = `<div class="bld-dong-tabbar" id="bldDongTabbar">` +
        `<button type="button" class="bld-dong-nav" id="bldDongPrev" aria-label="이전 동" title="이전 동" style="display:none;" disabled>${chevL}</button>` +
        `<div class="bld-dong-tabs ul-tabs" id="bldDongTabs" role="tablist" aria-label="동별 보기" data-tabcount="${dongs.length + (hasShopTab ? 1 : 0)}">` + dongTabBtns + `</div>` +
        `<button type="button" class="bld-dong-nav" id="bldDongNext" aria-label="다음 동" title="다음 동" style="display:none;" disabled>${chevR}</button>` +
        `</div>`;
      floorAccHtml = bldgAccWrap(p, "floors",
        `동별 현황 · 층별 단면도 ${cur === "__shop__" ? "· 🏪 상가" : `· ${escapeHtml(cur)}`}${cur === "__shop__" ? helpTipHtml(aptShopSourceBubble(p), "단지 내 상가 자료 출처 보기") : helpTipHtml(dongFloorSourceBubble(p, cur), "동별 현황 자료 출처 보기")}`,
        `<div id="floorStoreCard">${tabsHtml}\n        ${cur === "__shop__" ? renderAptShopTabHtml(p) : renderDongFloorsHtml(p, cur)}</div>`);
    } else if (isCoHouse) {
      const ep = p.exclusiveParts || null;
      floorAccHtml = bldgAccWrap(p, "floors",
        `층별 현황 · 호실 구조${(ep && ep.room_count) ? ` <span style="font-weight:700;color:var(--accent);">${ep.room_count}호</span>` : ""}${(ac && ac.available) ? ` <span class="val-badge" style="margin-left:4px;">🏪 상가 연면적 ${fmtArea(ac.shop_area_m2)}</span>` : ""}${helpTipHtml(cohousingFloorSourceBubble(p), "호실 구조 자료 출처 보기")}`,
        `<div id="floorStoreCard">${renderCoHouseFloorsHtml(p)}</div>`);
      if (p.stores && p.stores.length) storesAccHtml = bldgAccWrap(p, "stores", legacyStoreTitle + helpTipHtml(floorStoreSourceBubble(p), "층별현황·입점 업체 자료 출처 보기"), legacyStoreBody);
    } else {
      floorAccHtml = bldgAccWrap(p, "floors", legacyStoreTitle + helpTipHtml(floorStoreSourceBubble(p), "층별현황·입점 업체 자료 출처 보기"), legacyStoreBody);
    }
    /* [2026.12.27.1] 건물 탭 배치 순서 전 유형 통일: 건물 현황(동·층·호실) → 적정 시세(매매·전세·월세) → 등기부등본 */
    /* [2027.01.01.8] .74 14번 — 상가 선택 시에도 아래 `적정 시세` 아코디언을 `층별 임대 시세`로 보여 준다(아파트 동과 같은 2단 구조) */
    const showRentCross = isCoHouse && appState.bldDong !== "__shop__";
    const showShopRent = isCoHouse && appState.bldDong === "__shop__";
    const rentAccHtml = showShopRent
      ? bldgAccWrap(p, "rent", renderShopRentTitleHtml(p), renderShopRentHtml(p))
      : (showRentCross ? bldgAccWrap(p, "rent", renderAptRentCrossTitleHtml(p), renderAptRentCrossHtml(p)) : "");
    const bldgLedgerBodyHtml = `
        ${p.isCmBuilding ? `<div class="lp-warn" style="margin-bottom:8px;">콘마켓 건축물 요약 · 공적 건축물대장과 연면적/승인일 차이 가능</div>` : ""}
        <div class="kv-grid">
          <div><div class="kv-label">주용도</div><div class="kv-val">${p.bldgUse}</div></div>
          <div><div class="kv-label">사용승인일</div><div class="kv-val">${p.approval}</div></div>
          <div><div class="kv-label">규모·층수</div><div class="kv-val">${p.floors}</div></div>
          <div><div class="kv-label">연면적</div><div class="kv-val">${p.bldgSqm > 0 ? `연면적 ${fmtArea(p.bldgSqm)}` : "-"}</div></div>
          ${(() => { const sh = shopHouseInfo(p); if (!sh) return ""; return `<div style="grid-column:1 / -1;"><div class="kv-label">상가주택 구성 <small>층별 용도 면적</small></div><div class="kv-val">상가 ${fmtArea(sh.commercial_area_m2)}${(sh.commercial_floors && sh.commercial_floors.length) ? ` (${escapeHtml(sh.commercial_floors.join("·"))})` : ""} · 주택 ${fmtArea(sh.residential_area_m2)}${(sh.residential_floors && sh.residential_floors.length) ? ` (${escapeHtml(sh.residential_floors.join("·"))})` : ""}</div></div>`; })()}
          ${p.parkingText ? `<div><div class="kv-label">주차대수</div><div class="kv-val">${escapeHtml(p.parkingText)}</div></div>` : ""}
          <div style="grid-column:1 / -1;"><div class="kv-label">위반건축물 여부</div><div class="kv-val">${renderViolationBadge(p)}</div></div>
        </div>
        ${ledgerActionsHtml("building", p)}`;
    const floorRentAccHtml = (!isCoHouse && p.propKind !== "토지" && !isUnknownKindParcel(p) && p.floorRent && !isVacantLandParcel(p))
      ? bldgAccWrap(p, "floorRent", `층별 적정 보증금·월세·권리금 추정 <span class="val-badge" style="margin-left:4px;">실시간 호가</span>`,
          `<div id="floorRentCard">${renderFloorRentHtml(p)}</div>`)
      /* [2027.01.01.17] .83 1번 — 공장·창고는 직방 상가 임대 호가·권리금을 제공하지 않는다(엉뚱한 상가 호가·권리금 차단). 없는 것을 오류처럼 보이지 않게 안내 1줄만 */
      : ((!isCoHouse && p.propKind === "공장·창고" && !isVacantLandParcel(p))
          ? `<div class="lp-note" id="floorRentNoOfferNote">공장·창고 유형은 직방 임대 호가·권리금이 제공되지 않습니다. (매매 실거래는 실거래/유사거래 탭 참고)</div>`
          : "");
    /* [2026.12.29.5] 나대지·순수 토지 — 건물 탭의 등기부등본 표를 숨기고 토지 탭 안내 + 이동 버튼만 표시 */
    const bldgObj = p.building || null;
    const noBuildingHere = !bldgObj || (!Number(bldgObj.tot_area) && !Number(bldgObj.grnd_flr) && !bldgObj.main_purps);
    const hideBldgRegistry = noBuildingHere || p.propKind === "토지";
    const bldgRegBody = hideBldgRegistry
      ? `<div class="lp-note" id="bldgNoBuildingReg"><b>건물이 없는 토지(나대지)입니다.</b><br>등기부등본은 토지 탭에서 확인하세요.<div style="margin-top:8px;"><button type="button" class="ord-link" data-bldg-to-land="1">토지 탭으로 →</button></div></div>`
      : registryQuickBarHtml(p);
    body.innerHTML = `
      ${bldExteriorRoadviewHtml(p)}
      ${bldgAccWrap(p, "ledger", `건축물 대장 요약${shopHouseBadgeHtml(p)}${helpTipHtml(ledgerSourceBubble(p), "건축물 대장 요약 자료 출처·유의사항 보기")}`, bldgLedgerBodyHtml)}
      ${bldgAccWrap(p, "stdprice", bldgStdAccTitle(p), renderBldgStdPriceHtml(p))}
      ${genDongSec ? bldgAccWrap(p, "gendong", genDongSec.title, genDongSec.body) : ""}
      ${bldgAccWrap(p, "history", buildingHistoryAccTitle(p), renderBuildingHistoryCard(p))}
      ${floorAccHtml}
      ${storesAccHtml}
      ${rentAccHtml}
      ${floorRentAccHtml}
      ${bldgAccWrap(p, "reg", "📄 등기부등본", bldgRegBody)}
    `;
    body.querySelectorAll("[data-bldg-to-land]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.dtab = "land";
        document.querySelectorAll(".d-tab").forEach(b => b.classList.toggle("active", b.dataset.dtab === "land"));
        renderSidebar();
      });
    });
    bindBldgAccEvents(p);
    bindBldgStdChart(p);
    /* [2027.01.02.2] .89 3번 — 건물 탭을 열 때만 외관 로드뷰를 클라이언트에서 띄운다(첫 /api/lookup 조회 속도 영향 0) */
    mountBldExteriorRoadview(p);
    /* [2027.01.01.18] .84 6번 — 통건물 동별 탭 클릭 → 그 동 요약·층별 현황 */
    body.querySelectorAll("[data-bldgendong]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.bldGenDong = btn.dataset.bldgendong || "";
        renderSidebar();
      });
    });
    body.querySelectorAll("[data-shopdong]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.shopDong = btn.dataset.shopdong || "";
        renderSidebar();
      });
    });
    body.querySelectorAll("[data-blddong]").forEach(btn => {
      btn.addEventListener("click", () => {
        /* [2026.12.27.1] 동 탭 클릭 직전 현재 scrollLeft 를 명시 저장 → 재렌더 후 그 위치를 그대로 복원(맨 끝 탭 클릭 시 처음으로 돌아가던 버그 수정) */
        const tb = document.getElementById("bldDongTabs");
        if (tb) appState.bldDongScroll = Number(tb.scrollLeft || 0);
        appState.bldDong = btn.dataset.blddong;
        /* 실패(네트워크 오류)했던 동은 탭을 다시 누르면 새로 불러온다 */
        try {
          const nm = btn.dataset.blddong;
          if (nm && nm !== "__shop__" && appState.customParcel) {
            const kk = shopExclCacheKey(appState.customParcel, nm);
            if (!SHOP_EXCL.data[kk] && String(SHOP_EXCL.err[kk] || "").indexOf("네트워크 오류") === 0) { SHOP_EXCL.tried[kk] = false; SHOP_EXCL.fail[kk] = 0; }
          }
        } catch (e) {}
        renderSidebar();
      });
    });
    /* [2026.12.27.1] 동별 탭바 좌·우 슬라이드 + 스크롤 위치 복원 + 양끝 페이드 */
    (function bindBldDongNav() {
      const tabs = document.getElementById("bldDongTabs");
      const prev = document.getElementById("bldDongPrev");
      const next = document.getElementById("bldDongNext");
      if (!tabs || !prev || !next) return;
      const maxScroll = () => Math.max(0, Number(tabs.scrollWidth || 0) - Number(tabs.clientWidth || 0));
      let restoring = true;
      function updateBldDongNav() {
        const max = maxScroll();
        const over = max > 2;
        const sl = Number(tabs.scrollLeft || 0);
        const canPrev = over && sl > 2;
        const canNext = over && sl < max - 2;
        prev.disabled = !canPrev;
        next.disabled = !canNext;
        prev.style.display = canPrev ? "inline-flex" : "none";
        next.style.display = canNext ? "inline-flex" : "none";
        const F = 24;
        let mask = "";
        if (canPrev && canNext) mask = `linear-gradient(to right, transparent 0, #000 ${F}px, #000 calc(100% - ${F}px), transparent 100%)`;
        else if (canPrev) mask = `linear-gradient(to right, transparent 0, #000 ${F}px)`;
        else if (canNext) mask = `linear-gradient(to right, #000 calc(100% - ${F}px), transparent 100%)`;
        try { tabs.style.webkitMaskImage = mask; tabs.style.maskImage = mask; } catch (e) {}
      }
      /* [2026.12.27.1] getBoundingClientRect 기준(스크롤 컨테이너 안 좌표) — offsetLeft 는 offsetParent(탭바) 기준이라 어긋난다 */
      const inViewPos = (el) => {
        const tr = tabs.getBoundingClientRect();
        const br = el.getBoundingClientRect();
        return { l: br.left - tr.left + Number(tabs.scrollLeft || 0), w: br.width, r: br.right - tr.left + Number(tabs.scrollLeft || 0) };
      };
      function stepBldDong(dir) {
        const btns = Array.prototype.slice.call(tabs.querySelectorAll("[data-blddong]"));
        if (!btns.length) return;
        const viewL = Number(tabs.scrollLeft || 0);
        const viewR = viewL + Number(tabs.clientWidth || 0);
        let target = null;
        if (dir > 0) {
          for (let i = 0; i < btns.length; i++) {
            if (inViewPos(btns[i]).r > viewR + 2) { target = btns[i]; break; }
          }
          if (!target) target = btns[btns.length - 1];
        } else {
          for (let i = btns.length - 1; i >= 0; i--) {
            if (inViewPos(btns[i]).l < viewL - 2) { target = btns[i]; break; }
          }
          if (!target) target = btns[0];
        }
        const p = inViewPos(target);
        const cw = Number(tabs.clientWidth || 0);
        tabs.scrollLeft = Math.max(0, Math.min(maxScroll(), p.l - Math.max(0, (cw - p.w) / 2)));
        appState.bldDongScroll = Number(tabs.scrollLeft || 0);
        updateBldDongNav();
      }
      const saved = Number(appState.bldDongScroll || 0);
      if (saved > 0) { try { tabs.scrollLeft = saved; } catch (e) {} }
      /* 선택된 탭이 화면 밖이면 보이도록 보정(가장 끝 탭을 눌렀을 때 처음으로 돌아가지 않고 끝에 붙어 있게) */
      const onTab = tabs.querySelector("[data-blddong].on");
      if (onTab) {
        try {
          const p = inViewPos(onTab);
          const cw = Number(tabs.clientWidth || 0);
          const sl = Number(tabs.scrollLeft || 0);
          if (p.l < sl + 2) tabs.scrollLeft = Math.max(0, Math.min(maxScroll(), p.l - 6));
          else if (p.r > sl + cw - 2) tabs.scrollLeft = Math.max(0, Math.min(maxScroll(), p.r - cw + 6));
        } catch (e) {}
      }
      appState.bldDongScroll = Number(tabs.scrollLeft || 0);
      updateBldDongNav();
      /* 레이아웃(폰트·칩 폭) 확정 뒤 한 번 더 맞춘다 — 첫 프레임 좌표로는 끝 탭이 잘릴 수 있다 */
      setTimeout(() => {
        try {
          const p = inViewPos(onTab || tabs);
          const cw = Number(tabs.clientWidth || 0);
          const sl = Number(tabs.scrollLeft || 0);
          if (onTab && p.r > sl + cw - 1) { tabs.scrollLeft = Math.max(0, Math.min(maxScroll(), p.r - cw + 4)); appState.bldDongScroll = Number(tabs.scrollLeft || 0); updateBldDongNav(); }
        } catch (e) {}
      }, 80);
      // 복원 직후 브라우저가 보내는 초기 scroll 이벤트가 저장값을 0으로 덮지 않게 잠시 무시
      setTimeout(() => { restoring = false; updateBldDongNav(); }, 60);
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => updateBldDongNav());
      tabs.addEventListener("scroll", () => {
        if (!restoring) appState.bldDongScroll = Number(tabs.scrollLeft || 0);
        updateBldDongNav();
      });
      prev.addEventListener("click", ev => { if (ev && ev.preventDefault) ev.preventDefault(); if (ev && ev.stopPropagation) ev.stopPropagation(); stepBldDong(-1); });
      next.addEventListener("click", ev => { if (ev && ev.preventDefault) ev.preventDefault(); if (ev && ev.stopPropagation) ev.stopPropagation(); stepBldDong(1); });
    })();
    body.querySelectorAll("[data-bldrent]").forEach(btn => {
      btn.addEventListener("click", () => { appState.bldRentTab = btn.dataset.bldrent; renderSidebar(); });
    });
    body.querySelectorAll("[data-aptrent]").forEach(btn => {
      btn.addEventListener("click", () => { appState.aptRentTab = btn.dataset.aptrent; renderSidebar(); });
    });
    /* [2027.01.01.10] .76 — 단지 내 상가 시세 섹션 3탭(매매·전세·월세) — 아파트 동 [data-aptrent] 와 같은 패턴 */
    body.querySelectorAll("[data-shoprent]").forEach(btn => {
      btn.addEventListener("click", () => { appState.shopRentTab = btn.dataset.shoprent; renderSidebar(); });
    });
    /* [2026.12.27.12] 전유부 없을 때 공급평형 선택 폴백 — 추정시세 탭의 평형 선택 상태를 그대로 공유 */
    body.querySelectorAll("[data-aptrt-pyeong]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.pyeongKey = { pnu: pyeongStateKey(p), key: Number(btn.dataset.aptrtPyeong) };
        _valInfoOpenPnu = null;
        renderSidebar();
      });
    });
    /* [2026.12.27.1] 공동주택 적정 시세 — 층 → 호실 드롭다운(아파트 다동 · 단일동 공동주택 공통) */
    const aptFloorSel = document.getElementById("aptRoomFloorSel");
    if (aptFloorSel) aptFloorSel.addEventListener("change", () => { appState.aptRoomFloor = aptFloorSel.value || ""; appState.aptRoomHo = ""; renderSidebar(); });
    const aptHoSel = document.getElementById("aptRoomHoSel");
    if (aptHoSel) aptHoSel.addEventListener("change", () => { appState.aptRoomHo = aptHoSel.value || ""; renderSidebar(); });
    /* [2026.12.27.2] 상가동 층 → 호실 선택 드롭다운 */
    body.querySelectorAll("[data-shop-room-kind]").forEach(sel => {
      sel.addEventListener("change", () => {
        const kind = sel.dataset.shopRoomKind;
        const key = sel.dataset.shopRoomKey || "";
        if (!appState.shopRoomSel) appState.shopRoomSel = {};
        const cur = appState.shopRoomSel[key] || {};
        if (kind === "floor") { cur.floor = sel.value || ""; cur.ho = ""; }
        else { cur.ho = sel.value || ""; }
        appState.shopRoomSel[key] = cur;
        renderSidebar();
      });
    });
    bindMapRegistryUI(p);
  } else if (appState.dtab === "deals" || appState.dtab === "listings") {
    const exactItems = p.exactTradeItems || [];
    const nearbyItems = p.nearbyItems || [];
    const listingItems = p.listingItems || [];
    const isTrade = appState.dtab !== "listings";
    /* [2026.12.28.3] 유형 미확인(기타 비거래 시설) — 매물 자동 분석 숨김, 실거래는 이 필지 직접 거래가 있을 때만 유지 */
    if (isUnknownKindParcel(p) && (!isTrade || !(p.exactTradeItems || []).length)) {
      body.innerHTML = kindUnknownNoticeHtml(p);
      if (typeof clearKakaoSimilarPins === "function") clearKakaoSimilarPins();
      if (typeof clearKakaoDealPins === "function") clearKakaoDealPins();
      if (typeof syncKakaoRadiusCircle === "function") syncKakaoRadiusCircle(0, p);
      return;
    }
    // [2026.12.27.8] 실거래(단지 내 상가)·매물 탭 지도 번호 핀 상태
    let dealPinMode = "";
    let dealPinItems = [];
    const meta = p.tradesMeta || null;
    const aptCom = p.aptCommercial || null;
    const showAptSwitch = !!(p.propKind === "아파트" && aptCom && aptCom.available);
    const aptView = (showAptSwitch && appState.dealAptView === "shop") ? "shop" : "apt";
    const shopItems = showAptSwitch ? (aptCom.listings || []).map(parseListingItem) : [];
    const viewListings = aptView === "shop" ? shopItems : listingItems;
    const periodText = (meta && meta.period_text) ? meta.period_text : "";
    const years = (meta && meta.years) ? meta.years : 0;
    const metaSource = (meta && meta.source) ? meta.source : "국토교통부 실거래가";
    const metaKind = (meta && meta.kind_label) ? propKindLabel(meta.kind_label) : "토지·단독/다가구·상업/업무·공장/창고";
    const metaLine = `${metaSource}${metaKind ? ` · ${metaKind}` : ""}${periodText ? ` · ${periodText}` : ""}${years > 1 ? ` · 최근 ${years}년` : ""}`;
    const areaText = sqm => (sqm > 0 ? fmtArea(sqm, "-") : "-");
    const dtCls = dt => dt === "매매" ? "sale" : (dt === "전세" ? "lease" : (dt === "월세" ? "monthly" : ""));
    const typeBase = ["전체", "매매", "전세", "월세"];
    const dtOfTrade = it => it.dealType || "매매";
    const dtOfListing = it => it.tradeType || "기타";
    const buildTypeFilter = (arr, dtOf) => {
      const counts = {};
      arr.forEach(it => { const d = dtOf(it); counts[d] = (counts[d] || 0) + 1; });
      const order = [...typeBase];
      Object.keys(counts).forEach(k => { if (order.indexOf(k) === -1) order.push(k); });
      return { order, counts };
    };
    const typeFilterHtml = (arr, dtOf) => {
      const tf = buildTypeFilter(arr, dtOf);
      if (appState.dealsTypeFilter !== "전체" && tf.order.indexOf(appState.dealsTypeFilter) === -1) appState.dealsTypeFilter = "전체";
      return `<div class="sim-filter-row" id="dealsTypeFilters">` + tf.order.map(t =>
        `<button type="button" class="sim-filter-btn${appState.dealsTypeFilter === t ? " on" : ""}" data-dealtype="${escapeHtml(t)}">${escapeHtml(t)} ${t === "전체" ? arr.length : (tf.counts[t] || 0)}</button>`
      ).join("") + `</div>`;
    };
    const applyTypeFilter = (arr, dtOf) => appState.dealsTypeFilter === "전체" ? arr : arr.filter(it => dtOf(it) === appState.dealsTypeFilter);
    const dealHasCoord = it => tradeHasCoord(it);
    const dealNumBadge = (it, idx, pinOn) => {
      if (!pinOn) return "";
      return dealHasCoord(it)
        ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:999px;background:#2563eb;color:#fff;font-size: var(--fs-badge);font-weight:800;flex-shrink:0;">${idx + 1}</span>`
        : tradeNoCoordBadgeHtml(it);
    };
    const dealRowOpen = (it, idx, pinOn) => {
      const clickable = pinOn && dealHasCoord(it);
      if (!pinOn) return `<div style="padding:10px 0;border-bottom:1px solid var(--border);">`;
      return `<div${clickable ? ` data-deal-idx="${idx}"` : ""} class="sim-item-row"${clickable ? "" : " style=\"cursor:default;\""}>`;
    };
    const tradeCard = (it, idx, pinOn) => `
      ${dealRowOpen(it, idx, pinOn)}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
          <span style="display:inline-flex;align-items:center;gap:5px;min-width:0;flex-wrap:wrap;">
            ${dealNumBadge(it, idx, pinOn)}
            <span class="sim-deal-badge ${dtCls(it.dealType)}">${escapeHtml(it.dealType || "매매")}</span>
            <span class="pill-toggle on" style="min-height:22px;padding:0 8px;font-size: var(--fs-badge);${it.kind === "아파트" ? "" : "border-color:var(--amber);background:var(--amber-soft);color:var(--amber-ink);"}">${escapeHtml(it.kind || "실거래")}</span>
            ${it.prevBuilding ? `<span class="prev-bldg-badge" title="현재 건물이 아닌 같은 필지의 이전 건물(옛 건물) 실거래입니다. 참고용으로만 표시하며 추정시세 산정에서는 제외합니다.">참고 · 이전 건물</span>` : ""}
          </span>
          <span style="font-size: var(--fs-body);color:var(--ink-muted);flex-shrink:0;">${escapeHtml(it.dateText || "")}</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-weight:800;font-size:15px;">
          <span>${escapeHtml(it.amountText)}</span>
          <span style="color:var(--accent);font-size: var(--fs-body);font-weight:700;">${escapeHtml(it.unitManPy > 0 ? fmtUnitManPerPyeong(it.unitManPy) : (it.unitText || ""))}</span>
        </div>
        <div style="font-size:var(--fs-body);font-weight:600;margin-top:3px;word-break:keep-all;">${escapeHtml(it.name || "-")}${it.jibun ? ` <span style="color:var(--ink-muted);font-weight:500;">${escapeHtml(it.umd || "")} ${escapeHtml(it.jibun)}</span>` : ""}</div>
        <div style="display:flex;justify-content:space-between;font-size: var(--fs-body);color:var(--ink-muted);margin-top:3px;">
          <span>${escapeHtml(it.areaSqm > 0 ? `${it.areaQual || "전용"} ${fmtArea(it.areaSqm)}` : "-")}${it.floor ? ` · ${escapeHtml(it.floor)}층` : ""}</span>
          <span>${it.masked ? "지번 일부 비공개" : ""}</span>
        </div>
      </div>`;
    const listingCard = (it, idx, pinOn) => `
      ${dealRowOpen(it, idx, pinOn)}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
          <span style="display:inline-flex;align-items:center;gap:5px;min-width:0;flex-wrap:wrap;">
            ${dealNumBadge(it, idx, pinOn)}
            <span class="sim-deal-badge ${dtCls(it.tradeType)}">${escapeHtml(it.tradeType || "매물")}</span>
            <span class="pill-toggle on" style="min-height:22px;padding:0 8px;font-size: var(--fs-badge);">${escapeHtml(it.badge || it.kind)}</span>
          </span>
          <span style="font-size: var(--fs-body);color:var(--ink-muted);flex-shrink:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:52%;">${escapeHtml(it.dong || it.name || "")}</span>
        </div>
        <div style="font-weight:800;font-size:var(--fs-strong);color:var(--ink);">${escapeHtml(it.priceText)}</div>
        <div style="font-size: var(--fs-body);color:var(--ink);font-weight:600;margin-top:3px;line-height:1.5;word-break:keep-all;">${escapeHtml(it.title)}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size: var(--fs-body);color:var(--ink-muted);margin-top:3px;">
          <span title="직방 상가 매물 원본에는 전용·공급(계약) 구분이 없어 면적 그대로 표시합니다.">${escapeHtml(listingAreaText(it))}${it.floor ? ` · ${escapeHtml(it.floor)}` : ""}${it.biz ? ` · ${escapeHtml(it.biz)}` : ""}${it.premium > 0 ? ` · 권리금 ${fmtKoreanWonMan(it.premium)}` : ""}${it.distM > 0 ? ` · ${Math.round(it.distM)}m` : ""}</span>
          <span style="flex-shrink:0;display:inline-flex;align-items:center;gap:6px;">
            ${it.agentCount ? `<span>중개 ${it.agentCount}건</span>` : ""}
            ${it.url ? `<a class="listing-link" href="${escapeHtml(it.url)}" target="_blank" rel="noopener">직방 ↗</a>` : ""}
          </span>
        </div>
      </div>`;
    const switchHtml = showAptSwitch ? `
      <div class="apt-sub-switch ul-tabs" id="aptSubSwitch" role="tablist">
        <button type="button" role="tab" aria-selected="${aptView === "apt"}" class="ul-tab${aptView === "apt" ? " active" : ""}" data-aptview="apt">🏠 아파트</button>
        <button type="button" role="tab" aria-selected="${aptView === "shop"}" class="ul-tab${aptView === "shop" ? " active" : ""}" data-aptview="shop">🏪 단지 내 상가</button>
      </div>` : "";
    let subHtml = "";
    if (isTrade) {
      // [2026.12.27.10] 실거래 → 🏪 단지 내 상가: 이 필지(단지)의 직접 상가 실거래만(0건이면 빈 안내만).
      //   반경 500m 인근 상가 실거래 10건(+번호 핀·연동)은 유사거래 → 🏪 단지 내 상가로 이동했다.
      const shopDirectTrades = showAptSwitch ? (aptCom.direct_trades || []).map(parseTradeItem) : [];
      const shopDirectMeta = (aptCom && aptCom.direct_trades_meta) || null;
      const tradeExactBase = (aptView === "shop") ? shopDirectTrades : exactItems;
      const exactShown = applyTypeFilter(tradeExactBase, dtOfTrade);
      // [2026.12.27.8] 실거래 0건일 때 인근 참고 거래(nearby_trades)로 폴백하지 않는다 — 필터도 이 필지 거래 기준만
      const tradeFilterBase = tradeExactBase;
      const tradeHeadTxt = (aptView === "shop") ? "이 필지 상가 실거래" : "이 필지 실거래";
      // [2026.12.27.8] 실거래 0건이면 ※ 이하 출처·유사거래 안내는 표시하지 않는다(app.py note="") — 유형 판단은 상단 유형 안내(!)로 이동
      const tradeNote = (aptView === "shop")
        ? (tradeExactBase.length ? [
            (shopDirectMeta && shopDirectMeta.note) ? `※ ${escapeHtml(shopDirectMeta.note)}` : "",
            (shopDirectMeta && shopDirectMeta.source) ? `출처: ${escapeHtml(shopDirectMeta.source)}` : ""
          ].filter(Boolean).join(" ") : "")
        : [
            escapeHtml(meta ? (meta.note || "") : "※ 국토교통부 실거래가공개시스템 기준 · 해제(취소) 거래 제외")
          ].filter(Boolean).join("<br>");
      subHtml = `
        <div class="info-card" style="padding:10px 12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
            <span style="font-size: var(--fs-body);color:var(--ink-muted);line-height:1.5;">${aptView === "shop" ? (tradeExactBase.length ? escapeHtml((shopDirectMeta && shopDirectMeta.label) || "") : "") : escapeHtml(metaLine)}</span>
          </div>
          ${tradeFilterBase.length ? typeFilterHtml(tradeFilterBase, dtOfTrade) : ""}
          <div style="font-size: var(--fs-body);font-weight:800;color:var(--ink);">${escapeHtml(tradeHeadTxt)} <span style="color:var(--accent);">${tradeExactBase.length}건</span>${appState.dealsTypeFilter !== "전체" && tradeExactBase.length ? ` <span style="color:var(--ink-muted);font-weight:600;">· ${escapeHtml(appState.dealsTypeFilter)} ${exactShown.length}건</span>` : ""}${tradeNote ? helpTipHtml(`<span class="vh-title">실거래 자료 출처</span><span class="vh-row">${tradeNote}</span>`, "실거래 자료 출처 보기") : ""}</div>
          ${tradeExactBase.length ? (exactShown.length ? exactShown.map((it, i) => tradeCard(it, i, false)).join("") : `<div style="padding:14px 4px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);line-height:1.6;">${escapeHtml(appState.dealsTypeFilter)} 거래가 없습니다.</div>`) : `
            <div style="padding:14px 4px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);line-height:1.6;">
              ${escapeHtml((aptView === "shop") ? ((shopDirectMeta && shopDirectMeta.empty_note) || "이 필지의 상가 실거래 내역이 없습니다.") : ((meta && meta.empty_note) || "이 필지의 실거래 내역이 없습니다."))}
            </div>
          `}
        </div>
      `;
    } else {
      const dongList = [];
      if (aptView === "apt") {
        listingItems.forEach(it => { const d = String(it.dong || "").trim(); if (d && dongList.indexOf(d) === -1) dongList.push(d); });
      }
      if (appState.listingDong !== "전체" && dongList.indexOf(appState.listingDong) === -1) appState.listingDong = "전체";
      let base = viewListings;
      if (aptView === "apt" && appState.listingDong !== "전체") base = base.filter(it => String(it.dong || "") === appState.listingDong);
      const tfOrder = buildTypeFilter(viewListings, dtOfListing).order;
      if (appState.dealsTypeFilter !== "전체" && tfOrder.indexOf(appState.dealsTypeFilter) === -1) appState.dealsTypeFilter = "전체";
      const shown = applyTypeFilter(base, dtOfListing);
      // [2026.12.27.8] 매물 탭: 좌표 있는 매물을 지도 번호 핀으로 표시(리스트 번호와 1:1)
      dealPinMode = "listings";
      dealPinItems = shown;
      const dongHtml = (aptView === "apt" && dongList.length > 1) ? `
        <div class="sim-filter-row" id="listingDongFilters" style="margin:6px 0 4px;">
          <button type="button" class="sim-filter-btn${appState.listingDong === "전체" ? " on" : ""}" data-dong="전체">전체 동 ${listingItems.length}</button>
          ${dongList.map(d => `<button type="button" class="sim-filter-btn${appState.listingDong === d ? " on" : ""}" data-dong="${escapeHtml(d)}">${escapeHtml(d)} ${listingItems.filter(it => String(it.dong || "") === d).length}</button>`).join("")}
        </div>` : "";
      if (aptView === "shop") {
        /* [2027.01.02.2] .89 2번 — 필터 버튼(`전체 N / 매매 / 전세 / 월세`) 위쪽 내용(단지 내 상가 안내·연면적·입점 업체·
           `단지 인근 상가 매물 참고(직방 · 반경 300m)` 설명)을 모두 삭제. 입점 업체는 건물 탭에서 보여 준다. */
        const smeta = aptCom.listing_meta || {};
        subHtml = `
          <div class="info-card" style="padding:10px 12px;">
            ${viewListings.length ? typeFilterHtml(viewListings, dtOfListing) : ""}
            ${shown.length ? shown.map((it, i) => listingCard(it, i, true)).join("") : `<div style="padding:14px 4px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);line-height:1.7;">${viewListings.length ? `${escapeHtml(appState.dealsTypeFilter)} 매물이 없습니다.` : escapeHtml(smeta.note || "등록된 상가 매물이 없습니다.")}</div>`}
          </div>`;
      } else {
        const listingMeta = p.listingMeta || null;
        const listingNote = (listingMeta && listingMeta.note) || "현재 이 필지의 공개 매물 연동 전입니다<br>(네이버 부동산·콘마켓 링크로 확인하세요)";
        const lCounts = (listingMeta && listingMeta.counts) || null;
        const listingTotalSuffix = (listingMeta && listingMeta.total && !listingMeta.hide_total) ? ` · 총 ${listingMeta.total}건 중 ${listingItems.length}건 표시` : "";
        subHtml = `
          <div class="info-card" style="padding:10px 12px;">
            ${listingItems.length ? `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <div style="font-size: var(--fs-body);font-weight:800;color:var(--ink);line-height:1.5;">${escapeHtml((listingMeta && listingMeta.label) || "매물")}${helpTipHtml(`<span class="vh-title">매물 자료 출처</span><span class="vh-row">· 출처: 직방 공개 매물 조회 · 조회 시점에 따라 달라집니다.</span>${(shown.some(x => String((x && x.kind) || "") === "상가 매물" || (x && x.badge) === "상가")) ? `<span class="vh-row">· 직방 상가 매물의 면적은 직방 원본에 전용·공급(계약) 구분이 없어 ‘면적’으로 표시합니다.</span>` : ""}`, "매물 자료 출처 보기")}</div>
              </div>
              <div style="font-size: var(--fs-body);color:var(--ink-muted);margin-top:4px;line-height:1.6;">${escapeHtml(listingNote)}${listingTotalSuffix}${lCounts ? ` · 매매 ${Number(lCounts["매매"] || 0)} · 전세 ${Number(lCounts["전세"] || 0)} · 월세 ${Number(lCounts["월세"] || 0)}` : ""}</div>
              ${typeFilterHtml(listingItems, dtOfListing)}
              ${dongHtml}
              ${shown.length ? shown.map((it, i) => listingCard(it, i, true)).join("") : `<div style="padding:14px 4px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);line-height:1.6;">${escapeHtml(appState.dealsTypeFilter)} 매물이 없습니다.${appState.listingDong !== "전체" ? ` (${escapeHtml(appState.listingDong)})` : ""}</div>`}
            ` : `
              <div style="padding:16px 6px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);line-height:1.7;">
                ${escapeHtml(listingNote)}
              </div>
            `}
          </div>`;
      }
    }
    body.innerHTML = `
      ${switchHtml ? `<div class="deal-sticky-head" id="dealStickyHead">${switchHtml}</div>` : ""}
      ${subHtml}
    `;
    body.querySelectorAll("[data-dealtype]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.dealsTypeFilter = btn.dataset.dealtype;
        renderSidebar();
      });
    });
    body.querySelectorAll("[data-aptview]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.dealAptView = btn.dataset.aptview;
        appState.dealsTypeFilter = "전체";
        appState.listingDong = "전체";
        renderSidebar();
      });
    });
    body.querySelectorAll("[data-dong]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.listingDong = btn.dataset.dong;
        renderSidebar();
      });
    });
    // [2026.12.27.8] 실거래(🏪 단지 내 상가)·매물 탭 지도 번호 핀 ↔ 리스트 클릭 연동
    body.querySelectorAll("[data-deal-idx]").forEach(row => {
      row.addEventListener("click", ev => {
        if (ev.target && ev.target.closest && ev.target.closest("a,button,select,input")) return;
        selectKakaoDealPin(Number(row.dataset.dealIdx), true);
      });
    });
    if (dealPinMode && dealPinItems.length && typeof renderKakaoDealPins === "function") {
      renderKakaoDealPins(p, dealPinItems, { mode: dealPinMode, shop: dealPinMode === "shop" });
    } else if (typeof clearKakaoDealPins === "function") {
      clearKakaoDealPins();
    }
  } else if (appState.dtab === "act") {
    renderActTab(body, p);
  } else {
    if (isUnknownKindParcel(p)) {
      /* [2026.12.28.3] 유형 미확인(기타 비거래 시설) — 유사거래 자동 분석 대신 안내 한 줄 */
      body.innerHTML = kindUnknownNoticeHtml(p);
      if (typeof clearKakaoSimilarPins === "function") clearKakaoSimilarPins();
    } else {
    const propKind = p.propKind || "";
    const kindLabel = propKindLabel(propKind);
    const aptCom = p.aptCommercial || null;
    const showAptSwitch = !!(propKind === "아파트" && aptCom && aptCom.available);
    const aptView = (showAptSwitch && appState.similarAptView === "shop") ? "shop" : "apt";
    const simSwitchHtml = showAptSwitch ? `
      <div class="apt-sub-switch ul-tabs" id="aptSubSwitch" role="tablist">
        <button type="button" role="tab" aria-selected="${aptView === "apt"}" class="ul-tab${aptView === "apt" ? " active" : ""}" data-aptview="apt">🏠 아파트</button>
        <button type="button" role="tab" aria-selected="${aptView === "shop"}" class="ul-tab${aptView === "shop" ? " active" : ""}" data-aptview="shop">🏪 단지 내 상가</button>
      </div>` : "";
    const simMeta = p.similarMeta || null;
    /* [2027.01.01.21] .87 1번 — 같은 단지 다른 거래의 대표 좌표로 보강(좌표 없는 항목만 `위치 비공개` 유지) */
    const simItemsRaw = backfillTradeCoords([...(p.similarItems || [])].filter(it => !propKind || !it.kind || it.kind === propKind));
    /* [2027.01.02.2] .89 1번 — 유사거래 · 아파트 탭은 실제 반경 500m 이내 거래·단지만(지도 원·리스트·핀 100% 일치) */
    const items = (aptView === "apt" && propKind === "아파트")
      ? similarAptRadiusFilter(simItemsRaw, p, 500)
      : simItemsRaw;
    const dtOf = it => it.dealType || "매매";
    const dtCls = dt => dt === "매매" ? "sale" : (dt === "전세" ? "lease" : (dt === "월세" ? "monthly" : ""));
    if (aptView === "shop") {
      // [2026.12.27.10] 유사거래 → 🏪 단지 내 상가: 단지 인근 상가 실거래 10건(반경 500m) + 번호 핀·리스트 연동
      const shopTrMeta = (aptCom && aptCom.trades_meta) || null;
      const shopHasCoord = it => tradeHasCoord(it);
      const shopShown = (aptCom.trades || []).map(it => {
        const row = parseTradeItem(it);
        return Object.assign({}, row, { subText: [row.dateText, row.distText].filter(x => x && x !== "인근").join(" · ") });
      });
      const shopCards = shopShown.map((it, idx) => `
        <div class="sim-item-row" data-sim-idx="${idx}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="display:inline-flex;align-items:center;gap:5px;min-width:0;flex-wrap:wrap;">
              ${shopHasCoord(it)
                ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:999px;background:#2563eb;color:#fff;font-size: var(--fs-badge);font-weight:800;flex-shrink:0;">${idx + 1}</span>`
                : tradeNoCoordBadgeHtml(it)}
              <span class="sim-deal-badge ${dtCls(dtOf(it))}">${escapeHtml(dtOf(it))}</span>
              <span class="pill-toggle on" style="min-height:22px;padding:0 8px;font-size: var(--fs-badge);border-color:var(--amber);background:var(--amber-soft);color:var(--amber-ink);">${escapeHtml(it.kind || "상업·업무")}</span>
            </span>
            <span style="font-size: var(--fs-body);color:var(--ink-muted);flex-shrink:0;">${escapeHtml(it.dateText || "")}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-weight:800;font-size:15px;">
            <span>${escapeHtml(it.amountText)}</span>
            <span style="color:var(--accent);font-size: var(--fs-body);font-weight:700;">${escapeHtml(it.unitManPy > 0 ? fmtUnitManPerPyeong(it.unitManPy) : "")}</span>
          </div>
          <div style="font-size:var(--fs-body);font-weight:600;margin-top:3px;word-break:keep-all;">${escapeHtml(it.title || "-")}</div>
          <div style="display:flex;justify-content:space-between;font-size: var(--fs-body);color:var(--ink-muted);margin-top:3px;">
            <span>${escapeHtml(it.areaSqm > 0 ? `${it.areaQual || "전용"} ${fmtArea(it.areaSqm)}` : "-")}${it.floor ? ` · ${escapeHtml(it.floor)}층` : ""}${it.distText ? ` · ${escapeHtml(it.distText)}` : ""}</span>
            <span>${it.masked ? "지번 일부 비공개" : ""}</span>
          </div>
        </div>`).join("");
      body.innerHTML = `
        ${simSwitchHtml ? `<div class="deal-sticky-head" id="dealStickyHead">${simSwitchHtml}</div>` : ""}
        <div class="info-card" style="padding:10px 12px;">
          <div style="font-size: var(--fs-body);color:var(--ink-muted);line-height:1.5;margin-bottom:4px;">${escapeHtml((shopTrMeta && shopTrMeta.label) || "단지 인근 상가 실거래 참고 (반경 500m)")}</div>
          <div style="font-size: var(--fs-body);font-weight:800;color:var(--ink);">단지 인근 상가 실거래 <span style="color:var(--accent);">${shopShown.length}건</span>${(shopShown.length && shopTrMeta && (shopTrMeta.note || shopTrMeta.source)) ? helpTipHtml(`<span class="vh-title">단지 인근 상가 실거래 자료 출처</span><span class="vh-row">· ${escapeHtml(shopTrMeta.note || "")}</span><span class="vh-row"><span class="vh-k">출처</span> ${escapeHtml(shopTrMeta.source || "핀테이트 · 국토교통부 상업·업무 실거래")}</span>`, "상가 실거래 자료 출처 보기") : ""}</div>
          ${shopShown.length ? shopCards : `<div style="padding:14px 4px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);line-height:1.6;">${escapeHtml((shopTrMeta && shopTrMeta.note) || "반경 500m 안에 확인된 상가 실거래가 없습니다.")}</div>`}
        </div>`;
      body.querySelectorAll("[data-aptview]").forEach(btn => {
        btn.addEventListener("click", () => {
          appState.similarAptView = btn.dataset.aptview;
          appState.similarTypeFilter = "전체";
          renderSidebar();
        });
      });
      body.querySelectorAll(".sim-item-row").forEach(row => {
        row.addEventListener("click", () => selectKakaoSimilarPin(Number(row.dataset.simIdx), true));
      });
      if (typeof renderKakaoSimilarPins === "function") renderKakaoSimilarPins(p, shopShown);
    } else {
    if (appState.similarSort === "date") {
      items.sort((a, b) => (b.dateSort || "").localeCompare(a.dateSort || ""));
    } else if (appState.similarSort === "price") {
      items.sort((a, b) => (b.unitManPy || 0) - (a.unitManPy || 0));
    } else {
      items.sort((a, b) => (a.distNum ?? 999999) - (b.distNum ?? 999999));
    }
    const typeOrder = ["전체", "매매", "전세", "월세"];
    const typeCounts = {};
    items.forEach(it => { const d = dtOf(it); typeCounts[d] = (typeCounts[d] || 0) + 1; });
    Object.keys(typeCounts).forEach(k => { if (typeOrder.indexOf(k) === -1) typeOrder.push(k); });
    if (typeOrder.indexOf(appState.similarTypeFilter) === -1) appState.similarTypeFilter = "전체";
    const shown = appState.similarTypeFilter === "전체" ? items : items.filter(it => dtOf(it) === appState.similarTypeFilter);
    const avgHtmlOf = list => {
      const pr = list.filter(x => x.unitManPy > 0);
      if (!pr.length) return "";
      const avg = Math.round(pr.reduce((s, x) => s + x.unitManPy, 0) / pr.length);
      return `${fmtUnitManPerPyeong(avg)} <span style="font-size: var(--fs-body);color:var(--ink-muted);font-weight:600;">(${pr.length}건)</span>`;
    };
    const saleAvgHtml = avgHtmlOf(items.filter(it => dtOf(it) === "매매"));
    const otherTypes = typeOrder.filter(t => t !== "전체" && t !== "매매" && typeCounts[t]);
    const otherAvgHtml = otherTypes.map(t => `<div style="margin-top:5px;"><div class="kv-label">${escapeHtml(t)} 평균 단가</div><div class="kv-val" style="font-size:var(--fs-body);color:var(--ink);">${avgHtmlOf(items.filter(it => dtOf(it) === t)) || "-"}</div></div>`).join("");

    body.innerHTML = `
      ${simSwitchHtml ? `<div class="deal-sticky-head" id="dealStickyHead">${simSwitchHtml}</div>` : ""}
      <div class="info-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 12px;">
        <span style="font-size: var(--fs-body);font-weight:700;color:var(--ink-muted);line-height:1.5;">유사거래 출처 · 안내</span>
        <button type="button" class="sim-info-btn" id="btnSimInfoModal" title="유사거래 출처·안내 보기" aria-label="유사거래 출처·안내 보기" style="width:22px;height:22px;border-radius:999px;border:0;background:transparent;color:var(--accent);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;opacity:.92;transition:transform .12s,opacity .12s;" onmouseover="this.style.transform='scale(1.12)';this.style.opacity='1';" onmouseout="this.style.transform='';this.style.opacity='.92';"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12.5"/><circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none"/></svg></button>
      </div>
      <div class="info-card" style="padding:10px 12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <div class="kv-label">매매 평균 단가</div>
            <div class="kv-val" style="color:var(--accent);font-size:15px;">${saleAvgHtml || "-"}</div>
            ${otherAvgHtml}
          </div>
          <select id="simSortSelect" style="padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--ink);font-size: var(--fs-body);font-weight:700;">
            <option value="dist" ${appState.similarSort === "dist" ? "selected" : ""}>거리순</option>
            <option value="date" ${appState.similarSort === "date" ? "selected" : ""}>최신순</option>
            <option value="price" ${appState.similarSort === "price" ? "selected" : ""}>단가순</option>
          </select>
        </div>
      </div>
      <div class="info-card" style="padding:8px 12px;">
        <div class="sim-filter-row" id="simTypeFilters">
          ${typeOrder.map(t => `<button type="button" class="sim-filter-btn${appState.similarTypeFilter === t ? " on" : ""}" data-simtype="${escapeHtml(t)}">${escapeHtml(t)} ${t === "전체" ? items.length : (typeCounts[t] || 0)}</button>`).join("")}
        </div>
        ${shown.length ? shown.map((it, idx) => {
          const uText = it.unitManPy > 0 ? fmtUnitManPerPyeong(it.unitManPy) : "";
          const dt = dtOf(it);
          const aText = it.areaSqm > 0
            ? `${it.areaQual || "전용"} ${fmtArea(it.areaSqm)}`
            : (it.dateText === "최근 실거래 평균" ? "단지 시세" : (it.kind || "-"));
          const hasCoord = tradeHasCoord(it);
          return `
            <div class="sim-item-row" data-sim-idx="${idx}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;font-weight:700;font-size:var(--fs-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                  ${hasCoord
                    ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:999px;background:#2563eb;color:#fff;font-size: var(--fs-badge);font-weight:800;flex-shrink:0;">${idx + 1}</span>`
                    : tradeNoCoordBadgeHtml(it)}
                  <span class="sim-deal-badge ${dtCls(dt)}">${escapeHtml(dt)}</span>
                  ${it.refLabel ? `<span class="prev-bldg-badge" style="flex-shrink:0;">${escapeHtml(it.refLabel)}</span>` : ""}
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(it.title)}</span>
                </span>
                <span style="font-size: var(--fs-body);color:var(--ink-muted);flex-shrink:0;">${escapeHtml(it.distText)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
                <span style="font-weight:800;font-size:var(--fs-strong);color:var(--ink);">${escapeHtml(it.amountText)}</span>
                <span style="font-size: var(--fs-body);font-weight:700;color:var(--accent);">${escapeHtml(uText)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size: var(--fs-body);color:var(--ink-muted);margin-top:3px;">
                <span>${escapeHtml(aText === it.kind ? it.kind : `${aText} · ${it.kind}`)}</span>
                <span>${escapeHtml(it.dateText)}</span>
              </div>
            </div>
          `;
        }).join("") : `<div style="padding:18px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);">${appState.similarTypeFilter === "전체" ? `현재 유형(${escapeHtml(kindLabel)})의 유사 거래 이력이 없습니다.` : `${escapeHtml(appState.similarTypeFilter)} 거래가 없습니다.`}</div>`}
      </div>
    `;
    const simInfoBtn = document.getElementById("btnSimInfoModal");
    if (simInfoBtn) {
      simInfoBtn.addEventListener("click", () => {
        const src = (simMeta && simMeta.source) ? simMeta.source : "국토교통부 실거래가";
        const period = (simMeta && simMeta.period) ? simMeta.period : "-";
        const note = (simMeta && simMeta.note) ? simMeta.note : "";
        const radius = (simMeta && (simMeta.radius_m || simMeta.radius)) ? (simMeta.radius_m || simMeta.radius) : 500;
        const vrow = (k, v) => `<div class="vi-row"><span class="vi-k">${k}</span><span class="vi-v">${v}</span></div>`;
        const html = `
          <div class="vi-card">
            <div class="vi-card-head">📍 조회 조건</div>
            <div class="vi-card-body">
              ${vrow("조회 반경", `반경 ${escapeHtml(fmtRadiusM(radius))}`)}
              ${vrow("포함 거래", `${items.length}건 · 유형: ${escapeHtml(kindLabel)}<br><span class="vi-note">거래유형 필터(매매·전세·월세)로 나눠 볼 수 있습니다</span>`)}
              ${vrow("기간", escapeHtml(period))}
              ${vrow("출처", escapeHtml(src))}
            </div>
          </div>
          <div class="vi-card">
            <div class="vi-card-head">⚠️ 주의사항</div>
            <div class="vi-card-body">
              <div class="vi-note" style="font-size: var(--fs-body);">※ ${escapeHtml(note || "국토교통부 실거래가공개시스템 신고 기준입니다.")}</div>
              <div class="vi-note" style="font-size: var(--fs-body);margin-top:6px;">※ 평균 단가는 거래유형별로 따로 계산하며,<br>실제 거래 가격은 층·향·상태에 따라 달라질 수 있습니다.</div>
            </div>
          </div>
          ${propKind === "상업·업무" ? `
          <div class="vi-card">
            <div class="vi-card-head">🏪 상업·업무 거래 안내</div>
            <div class="vi-card-body">
              <div class="vi-note" style="font-size: var(--fs-body);">상업·업무용은 국토교통부·콘마켓·핀테이트 모두 매매 실거래만 공개해 전·월세는 제공되지 않습니다.<br>상가 임대 시세는 건물 탭과 매물 탭의 직방 상가 호가를 참고하세요.</div>
            </div>
          </div>` : ""}
          <div class="vi-card">
            <div class="vi-card-head">🚫 대상 필지·단지 제외 안내</div>
            <div class="vi-card-body">
              <div class="vi-warn" style="margin:0;">해당 필지(단지) 본인의 거래는 '실거래' 탭에, 매물은 '매물' 탭에 표시되며,<br>유사거래에서는 주변 비교 사례만 보여 드립니다.</div>
            </div>
          </div>`;
        openModal("유사거래 출처 · 안내", html);
      });
    }
    body.querySelectorAll("[data-simtype]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.similarTypeFilter = btn.dataset.simtype;
        renderSidebar();
      });
    });
    body.querySelectorAll("[data-aptview]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.similarAptView = btn.dataset.aptview;
        appState.similarTypeFilter = "전체";
        renderSidebar();
      });
    });
    const sel = document.getElementById("simSortSelect");
    if (sel) {
      sel.addEventListener("change", () => {
        appState.similarSort = sel.value;
        renderSidebar();
      });
    }
    body.querySelectorAll(".sim-item-row").forEach(row => {
      row.addEventListener("click", () => {
        const i = Number(row.dataset.simIdx);
        selectKakaoSimilarPin(i, true);
      });
    });
    if (typeof renderKakaoSimilarPins === "function") {
      renderKakaoSimilarPins(p, shown);
    }
    }
    }
  }
  if (appState.dtab !== "similar" && appState.dtab !== "valuation" && typeof clearKakaoSimilarPins === "function") {
    clearKakaoSimilarPins();
  }
  // [2026.12.27.8] 실거래·매물 탭을 벗어나면 번호 핀 정리
  if (appState.dtab !== "deals" && appState.dtab !== "listings" && typeof clearKakaoDealPins === "function") {
    clearKakaoDealPins();
  }
  // [2027.01.02.2] .89 3번 — 건물 탭을 벗어나면 외관 로드뷰 참조 정리(다시 건물 탭을 열 때 새로 보여 준다)
  if (appState.dtab !== "building" && BLD_RV.wrap) { BLD_RV.key = ""; BLD_RV.wrap = null; BLD_RV.rv = null; }
  // [2026.12.27.10] 지도 반경 점선 원 — 조건(매물 700m / 유사거래 500m)에 맞을 때만 표시, 아니면 즉시 제거
  if (typeof syncKakaoRadiusCircle === "function") syncKakaoRadiusCircle(desiredRadiusMeters(p), p);
}

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* [2026.12.31.3] .49 — 1번: 화면 본문의 출처·※·설명 줄을 ? 풍선도움말(📌 핀 고정)로 옮기기 위한 공용 헬퍼.
   initBibiHelpTip 이 .val-help > .val-help-bubble 내용을 #bibiHelpTipBox 로 띄운다. */
function helpTipHtml(innerHtml, aria) {
  return `<span class="val-help"><button type="button" class="val-help-btn" aria-label="${escapeHtml(aria || "자료 출처·안내 보기")}" aria-expanded="false">?</button><span class="val-help-bubble">${innerHtml}</span></span>`;
}

const LAND_ACT = { cache: {}, loading: {}, error: {} };
const ACT_STATUS_LABEL = { allowed: "가능", blocked: "불가", conditional: "조건부" };
/* [2026.12.28.7] 행위제한 콤팩트 칩 앞 글자 — O 가능(초록) · △ 조건부(노랑) · X 불가(빨강) */
const ACT_CHIP_MARK = { allowed: "O", conditional: "△", blocked: "X" };
const ORDINANCE = { detail: {}, loading: {}, error: {} };
const ORD_SEARCH = { loading: false, error: null, results: null };
const LAND_PLAN = { cache: {}, loading: {}, error: {}, prom: {} };

/* 토지 탭 · 토지이용계획 상세 (토지이음 luLandDet + 법제처 조례 건폐율·용적률 + 신축 가능 규모·예상 건축비) */
function ensureLandPlan(pnu, p) {
  if (!pnu) return Promise.resolve(null);
  if (LAND_PLAN.cache[pnu]) return Promise.resolve(LAND_PLAN.cache[pnu]);
  if (LAND_PLAN.loading[pnu]) return (LAND_PLAN.prom && LAND_PLAN.prom[pnu]) || Promise.resolve(null);
  LAND_PLAN.loading[pnu] = true;
  LAND_PLAN.error[pnu] = null;
  const params = new URLSearchParams();
  params.set("pnu", pnu);
  if (p && p.zone) params.set("zone", p.zone);
  if (p && p.landSqm > 0) params.set("area", String(p.landSqm));
  if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
    params.set("lat", String(p.lat)); params.set("lng", String(p.lng));
  }
  /* [2026.12.28.4 / 2026.12.29.6] ↻ 새로고침 후 첫 로드면 서버 캐시도 우회(refresh=1) —
     p._forceRefresh 는 1회성이라 이 요청에만 쓰고 즉시 해제한다(탭 클릭마다 refresh=1 로 서버 캐시를 깨던 버그 수정) */
  const forcePlan = !!(p && p._forceRefresh);
  if (forcePlan) p._forceRefresh = false;
  if (forcePlan) params.set("refresh", "1");
  /* [2026.12.28.5] 대장 요약본이 토지이용계획(지역·지구등)을 기다릴 수 있게 Promise 반환 */
  const prom = fetch(`api/land_plan_detail?${params.toString()}`)
    .then(r => r.json())
    .then(data => {
      if (data && data.ok) {
        LAND_PLAN.cache[pnu] = data;
        LAND_PLAN.error[pnu] = null;
        return data;
      } else {
        LAND_PLAN.error[pnu] = (data && data.error) || "토지이용계획 상세를 불러오지 못했습니다.";
        return null;
      }
    })
    .catch(() => {
      LAND_PLAN.error[pnu] = "네트워크 오류로 토지이용계획 상세를 불러오지 못했습니다.";
      return null;
    })
    .finally(() => {
      LAND_PLAN.loading[pnu] = false;
      if (LAND_PLAN.prom) LAND_PLAN.prom[pnu] = null;
      if (appState.dtab === "land" && (activeParcel().pnu || "") === pnu) renderSidebar();
      if (window.DeckUI && window.DeckUI.isOpen && window.DeckUI.isOpen()) {
        try { window.DeckUI.refreshData(); } catch (e) {}
      } else if (appState.feasibilityModalPnu === pnu && document.getElementById("infoModal").classList.contains("open")) {
        openLegacyFeasibilityModal(activeParcel());
      }
    });
  LAND_PLAN.prom[pnu] = prom;
  return prom;
}

function bindLandPlanEvents() {
  const retry = document.getElementById("landPlanRetry");
  if (retry) {
    retry.addEventListener("click", () => {
      const pnu = activeParcel().pnu || "";
      if (!pnu) return;
      delete LAND_PLAN.error[pnu];
      renderSidebar();
    });
  }
}

function lpMarkBadge(text) {
  const raw = String(text || "");
  const mLaw = raw.match(/<([^<>]+)>\s*$/);
  const law = mLaw ? mLaw[1].trim() : "";
  const lt = (typeof window !== "undefined") ? window.LandTerms : null;
  let label = (mLaw ? raw.slice(0, mLaw.index).trim() : raw);
  /* [2027.01.01.19] .85 5번 — `광로3류(폭 40m~50m)(접합) 접합`처럼 (접합)/(저촉)이 두 번 찍히던 버그 제거(1회만 표기) */
  label = (lt && lt.normalizeDup) ? lt.normalizeDup(label) : label.replace(/(\(\s*접합\s*\)\s*){2,}/g, "(접합)").replace(/(\(\s*저촉\s*\)\s*){2,}/g, "(저촉)");
  /* [2027.01.02.7] .94 5번 — 가로구역별 최고높이 제한지역이 기준높이·최고높이 두 칩으로 나뉠 때 이름 옆에 `(기준 105m)` / `(최고 145m)` 처럼
     높이를 함께 적어 한눈에 구분되게 한다(LandTerms.displayLabel 단일 정의). */
  const dispLabel = (lt && typeof lt.displayLabel === "function") ? lt.displayLabel(raw) : label;
  /* [2027.01.01.19] .85 5번 — (접합)의 파란 강조(adj) 제거 → 기본/중립색 · (저촉)만 경고색(over) 유지 */
  const cls = /\(\s*저촉\s*\)/.test(label) ? " over" : "";
  /* [2027.01.01.19] .85 5번 — 칩에 마우스 올리면(모바일 탭) 쉬운 한국어 용어 설명 툴팁(공용 ? 풍선 재사용)
     · 칩 버튼 자체가 .val-help-btn → 공용 initBibiHelpTip 이 hover/click 으로 #bibiHelpTipBox 를 띄운다 */
  if (lt && typeof lt.describe === "function" && typeof helpTipHtml === "function") {
    const d = lt.describe(raw, law);
    const rows = (d.lines || []).map(x => `<span class="vh-row">${escapeHtml(x)}</span>`).join("");
    return `<span class="val-help lp-term-help"><button type="button" class="lp-badge lp-term-btn val-help-btn${cls}" aria-label="${escapeHtml(d.title)} 설명 보기" aria-expanded="false">${escapeHtml(dispLabel)}${law ? `<small>${escapeHtml(law)}</small>` : ""}</button><span class="val-help-bubble"><span class="vh-title">${escapeHtml(d.title)}</span>${rows}</span></span>`;
  }
  return `<span class="lp-badge${cls}">${escapeHtml(dispLabel)}${law ? `<small>${escapeHtml(law)}</small>` : ""}</span>`;
}

function renderLedgerCompare(p, lim) {
  const f = p.feasibility || {};
  const bcrTxt = (f.bcr && f.bcr !== "-") ? f.bcr : "";
  const farTxt = (f.far && f.far !== "-") ? f.far : "";
  if (!bcrTxt && !farTxt) {
    /* [2026.12.28.3] 장항한 미기재 문구 → `건축물대장 미기재`로 간략화 */
    return `<div class="lp-note" style="margin-top:6px;"><strong style="color:var(--ink);">건축물대장 실제</strong> 건폐율·용적률 — 건축물대장 미기재</div>`;
  }
  const pctOf = (txt, cap) => {
    const v = parseFloat(String(txt).replace(/[^\d.]/g, ""));
    return (isFinite(v) && cap) ? ` <span style="color:var(--ink-muted);font-weight:600;">(상한의 ${Math.round(v / cap * 100)}%)</span>` : "";
  };
  return `<div class="lp-note" style="margin-top:6px;"><strong style="color:var(--ink);">건축물대장 실제</strong> 건폐율 ${escapeHtml(bcrTxt || "미기재")}${bcrTxt ? pctOf(bcrTxt, lim.bcr.pct) : ""} · 용적률 ${escapeHtml(farTxt || "미기재")}${farTxt ? pctOf(farTxt, lim.far.pct) : ""}</div>`;
}

function renderBuildFeasibilityHtml(p, d) {
  const lim = (d && d.limits) || {};
  const okLimits = !!(lim.bcr && lim.far);
  const b = d && d.buildable;
  if (b) {
    const pk = b.parking || null;
    const byUse = (pk && pk.by_use) || {};
    const near = byUse["근린생활시설"] || null;
    const others = Object.keys(byUse).filter(k => k !== "근린생활시설").map(k => `${escapeHtml(byUse[k].label || k)} ${byUse[k].count}대 (${fmtArea(byUse[k].divisor_m2)}당 1대)`);
    const rule = (pk && pk.rule) || {};
    const localOrds = (pk && pk.local_ordinances) || [];
    const bh = b.max_height;
    const bc = b.build_cost || {};
    const official = bc.official || {};
    const sources = bc.sources || [];
    const costUnit = isPyeongUnit() ? "만원/평" : "만원/㎡";
    const costLow = isPyeongUnit() ? bc.low : Number((bc.low / PYEONG_SQM).toFixed(1));
    const costHigh = isPyeongUnit() ? bc.high : Number((bc.high / PYEONG_SQM).toFixed(1));
    const officialTxt = isPyeongUnit()
      ? (official.man_per_pyeong ? `${Number(official.man_per_pyeong).toLocaleString()}만원/평` : "")
      : (official.won_per_m2 ? `${Number(official.won_per_m2).toLocaleString()}원/㎡` : "");
    const gfaCostTxt = isPyeongUnit()
      ? `${Number(bc.gfa_pyeong).toLocaleString()}평`
      : fmtAreaFrom(b.max_gfa_m2, b.max_gfa_pyeong);
    const parkingHtml = (pk && near) ? `
      <div class="lp-block">
        <div class="lp-block-title">예상 법정 주차대수 <span class="lp-src">주차장법 시행령 제6조·별표1 · 시행 ${fmtYmd(rule.effective_date)}</span>${helpTipHtml(`<span class="vh-title">예상 법정 주차대수 안내</span><span class="vh-row">· ※ 용도(근린생활시설·업무시설·단독·다가구·공동주택 등)와 지자체 조례에 따라 달라집니다.</span><span class="vh-row">· 지자체 주차장 조례 별표의 설치기준 본문은 위 법제처 원문 페이지에서 확인하세요.</span>${rule.local_note ? `<span class="vh-row">· ${escapeHtml(rule.local_note)}</span>` : ""}`, "주차대수 안내 보기")}</div>
        <div style="font-size:15px;font-weight:800;color:var(--ink);">근린생활시설(제1·2종) 약 ${near.count}대</div>
        <div class="lp-note">최대 지상 연면적 ${fmtAreaFrom(b.max_gfa_m2, b.max_gfa_pyeong)} ÷ ${fmtArea(near.divisor_m2)}/대 = ${near.raw.toFixed(2)}대 → ${escapeHtml(rule.rounding || "소수점 0.5 이상 올림")}</div>
        ${others.length ? `<div class="lp-note">다른 용도: ${others.join(" · ")}</div>` : ""}
        ${rule.url ? `<div class="lp-note"><button type="button" class="ord-link ext-link-btn" data-ext-url="${escapeHtml(rule.url)}" data-ext-label="주차장법 시행령 별표1 원문" style="min-height:30px;">주차장법 시행령 별표1 원문 ↗</button></div>` : ""}
        ${localOrds.length ? `<div class="lp-note">${localOrds.map(o => `<button type="button" class="ord-link ext-link-btn" data-ext-url="${escapeHtml(o.url)}" data-ext-label="${escapeHtml(o.law_name)}" style="min-height:30px;margin:4px 4px 0 0;white-space:normal;text-align:left;">${escapeHtml(o.law_name)}${o.effective_date ? ` (시행 ${fmtYmd(o.effective_date)})` : ""} ↗</button>`).join("")}<br>지자체 주차장 조례 별표의 설치기준 본문은<br>위 법제처 원문 페이지에서 확인하세요.</div>` : ""}
      </div>` : `
      <div class="lp-block">
        <div class="lp-block-title">예상 법정 주차대수</div>
        <div class="lp-warn">주차장 조례 원문 확인 필요</div>
        <div class="lp-note">주차장법 시행령 별표1 기준을 불러오지 못했습니다.<br>잠시 후 다시 조회하세요.</div>
      </div>`;
    const costHtml = bc.total_low_man ? `
      <div class="lp-block">
        <div class="lp-block-title">현재 ${unitWord()} 건축비 <span class="lp-src">근린생활시설 · RC조 · ${escapeHtml(bc.as_of || "")}</span>${helpTipHtml(`<span class="vh-title">건축비 단가 출처 · 안내</span><span class="vh-row"><span class="vh-k">공식 단가표</span> ${escapeHtml(official.label || "")}${officialTxt ? ` — ${officialTxt}` : ""}${official.note ? ` (${escapeHtml(official.note)})` : ""}</span>${bc.note ? `<span class="vh-row">· ${escapeHtml(bc.note)}</span>` : ""}`, "건축비 단가 출처·안내 보기")}</div>
        <div style="font-size:15px;font-weight:800;color:var(--ink);">${costLow}~${costHigh}${costUnit}</div>
        <div class="lp-block-title" style="margin-top:10px;">예상 지상 건축비 <span class="lp-src">최대 지상 연면적 ${gfaCostTxt} × ${costLow}~${costHigh}${costUnit}</span></div>
        <div style="font-size:15px;font-weight:800;color:var(--ink);">약 ${fmtKoreanWonMan(bc.total_low_man)} ~ ${fmtKoreanWonMan(bc.total_high_man)}</div>
        ${sources.length ? `<ul class="lp-src-list">${sources.map(s => `<li><button type="button" class="ext-link-btn" data-ext-url="${escapeHtml(s.url)}" data-ext-label="${escapeHtml(s.name)}" style="color:var(--accent);text-decoration:underline;">${escapeHtml(s.name)}</button></li>`).join("")}</ul>` : ""}
      </div>` : "";
    const ry = b.rent_yield || null;
    const ryHtml = (ry && ry.available) ? `
      <div class="lp-block" id="landRentYield">
        <div class="lp-block-title">예상 임대수익 · 수익률 <span class="lp-src">${escapeHtml(ry.basis || ry.market || "")}</span>${ry.note ? helpTipHtml(`<span class="vh-title">예상 임대수익 · 수익률 안내</span><span class="vh-row">· ${escapeHtml(ry.note)}</span>`, "임대수익 안내 보기") : ""}</div>
        <div class="kv-grid">
          <div><div class="kv-label">월 임대수익 <small>최대 연면적 ${Number(ry.gfa_pyeong).toLocaleString()}평 × 월 ${ry.unit_rent_man_py}만원/평</small></div><div class="kv-val" style="color:var(--accent);">약 ${Number(ry.est_monthly_man).toLocaleString()}만원</div></div>
          <div><div class="kv-label">연 임대수익</div><div class="kv-val">약 ${fmtKoreanWonMan(ry.est_annual_man)}</div></div>
          <div><div class="kv-label">수익률 <small>연 임대수익 ÷ 예상 건축비 중간값 ${ry.cost_mid_man ? fmtKoreanWonMan(ry.cost_mid_man) : "-"}</small></div><div class="kv-val" style="color:var(--accent);">${ry.yield_pct !== null && ry.yield_pct !== undefined ? `${ry.yield_pct}%` : "-"}</div></div>
          <div><div class="kv-label">평당 평균 보증금 <small>${escapeHtml(ry.market || "")}</small></div><div class="kv-val">${ry.unit_deposit_man_py ? `${ry.unit_deposit_man_py}만원/평` : "-"}</div></div>
        </div>
      </div>` : (ry && ry.note ? `<div class="lp-note">${escapeHtml(ry.note)}</div>` : "");
    return `
      <div class="info-card" id="landBuildCard" style="margin-top:10px;">
        <h3>신축 가능 규모 · 예상 건축비 <span class="val-badge" style="margin-left:4px;">참고</span>${helpTipHtml(`<span class="vh-title">신축 가능 규모 안내</span>${b.est_floor_down !== null && b.est_floor_down !== undefined ? `<span class="vh-row">· 내림 ${b.est_floor_down}층 · 반올림 ${b.est_floor_round}층</span>` : ""}${b.floor_caveat ? `<span class="vh-row">· ${escapeHtml(b.floor_caveat)}</span>` : ""}${p.propKind === "아파트" ? `<span class="vh-row">· ※ 아파트 단지 필지의 신축 규모는 재건축·정비계획·지구단위계획 등 별도 기준에 따라 달라집니다.</span>` : ""}`, "신축 가능 규모 안내 보기")}</h3>
        ${lim.fallback ? `<div class="lp-warn" style="margin-bottom:8px;">${escapeHtml(lim.fallback_note || "※ 토지이음 장애로 법령 기준 참고 상한 표시 (지자체 조례 별도 확인)")}</div>` : ""}
        <div class="kv-grid">
          <div><div class="kv-label">대지면적</div><div class="kv-val">${fmtAreaFrom(b.land_area_m2, b.land_area_pyeong)}</div></div>
          <div><div class="kv-label">최대 건축면적 <small>대지면적 × 건폐율 ${b.bcr_pct}%</small></div><div class="kv-val" style="color:var(--accent);">${fmtAreaFrom(b.max_footprint_m2, b.max_footprint_pyeong)}</div></div>
          <div><div class="kv-label">최대 지상 연면적 <small>대지면적 × 용적률 ${b.far_pct}%</small></div><div class="kv-val" style="color:var(--accent);">${fmtAreaFrom(b.max_gfa_m2, b.max_gfa_pyeong)}</div></div>
          <div><div class="kv-label">단순 예상 층수 <small>용적률 ${b.far_pct}% ÷ 건폐율 ${b.bcr_pct}%</small></div><div class="kv-val">약 ${b.floor_ratio}층</div></div>
        </div>
        ${bh ? `<div class="lp-hl-row">다른 법령 제한: <strong>최고높이 ${bh.meters}m</strong> <span>(${escapeHtml(bh.text)})</span></div>` : ""}
        ${parkingHtml}
        ${costHtml}
        ${ryHtml}
      </div>`;
  }
  if (!okLimits) {
    return `
      <div class="info-card" id="landBuildCard" style="margin-top:10px;">
        <h3>신축 가능 규모 · 예상 건축비 <span class="val-badge" style="margin-left:4px;">참고</span></h3>
        <div class="lp-warn">건폐율·용적률 조례 원문 확인 필요</div>
        <div class="lp-note">조례의 건폐율·용적률 상한을 확인하지 못해<br>신축 가능 규모·예상 건축비·주차대수는 계산하지 않았습니다.</div>
      </div>`;
  }
  return "";
}

function renderLandPlanCards(p, d) {
  const lim = d.limits || {};
  const ord = d.ordinance || {};
  const okLimits = !!(lim.bcr && lim.far);
  const ordLine = ord.law_name
    ? `${escapeHtml(ord.law_name)}${ord.region ? ` · ${escapeHtml(ord.region)}` : ""}${ord.effective_date ? ` · 시행 ${fmtYmd(ord.effective_date)}` : ""}${ord.revision_type ? ` · ${escapeHtml(ord.revision_type)}` : ""}`
    : "";
  const ordLink = ord.url ? `<button type="button" class="ord-link ext-link-btn" data-ext-url="${escapeHtml(ord.url)}" data-ext-label="${escapeHtml(ord.law_name || '법제처 원문')}">법제처 원문 ↗</button>` : "";
  const useOn = d.land_use_zones || [];
  const otherLaws = d.other_laws || [];
  const ezItems = d.ez_items || [];

  const limSrc = lim.fallback ? "법령" : "조례";
  let limitInner = "";
  if (okLimits) {
    limitInner = `
      ${lim.fallback ? `<div class="lp-warn" style="margin-top:8px;">${escapeHtml(lim.fallback_note || "※ 토지이음 장애로 법령 기준 참고 상한 표시 (지자체 조례 별도 확인)")}</div>` : ""}
      <div class="lp-kv" style="margin-top:8px;">
        <div class="lp-stat">
          <span class="lp-stat-label">건폐율 상한${lim.fallback ? " (참고)" : ""}</span>
          <strong>${lim.bcr.pct}%</strong>
          <span class="lp-stat-sub">${limSrc} ${escapeHtml(lim.bcr.article || "")}${lim.bcr.title ? ` · ${escapeHtml(lim.bcr.title)}` : ""}</span>
        </div>
        <div class="lp-stat">
          <span class="lp-stat-label">용적률 상한${lim.fallback ? " (참고)" : ""}</span>
          <strong>${lim.far.pct}%</strong>
          <span class="lp-stat-sub">${limSrc} ${escapeHtml(lim.far.article || "")}${lim.far.title ? ` · ${escapeHtml(lim.far.title)}` : ""}</span>
        </div>
      </div>
      ${renderLedgerCompare(p, lim)}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px;">
        <span class="ord-meta" style="margin-top:0;">${lim.fallback ? escapeHtml((lim.law && lim.law.law_name) || "국토의 계획 및 이용에 관한 법률 시행령") + " 제84조 · 제85조" : ordLine}</span>${lim.fallback ? `<button type="button" class="ord-link ext-link-btn" data-ext-url="${escapeHtml((lim.law && lim.law.url) || "https://www.law.go.kr/법령/국토의계획및이용에관한법률시행령")}" data-ext-label="국토계획법 시행령 원문">법제처 원문 ↗</button>` : ordLink}
      </div>
      <details class="lp-details">
        <summary>${lim.fallback ? `법령 기준 보기 · 국토계획법 시행령 제84조 건폐율 / 제85조 용적률` : `조례 조문 보기 · ${escapeHtml(lim.bcr.article || "")} 건폐율 / ${escapeHtml(lim.far.article || "")} 용적률`}</summary>
        <div class="lp-ordinance">
          <div class="lp-ordinance-title">건폐율 · ${escapeHtml(lim.bcr.article || "")}${lim.bcr.title ? ` <small>${escapeHtml(lim.bcr.title)}</small>` : ""}${lim.bcr.pct ? ` <span style="color:var(--accent);">→ ${escapeHtml(String(lim.bcr.pct))}%</span>` : ""}</div>
          ${lim.bcr.text ? `<div class="lp-ordinance-text">${formatOrdinanceText(lim.bcr.text + (lim.bcr.note ? ` (${lim.bcr.note})` : ""))}</div>` : ""}
          ${lim.bcr.lead ? formatOrdinanceText(lim.bcr.lead) : ""}
        </div>
        <div class="lp-ordinance">
          <div class="lp-ordinance-title">용적률 · ${escapeHtml(lim.far.article || "")}${lim.far.title ? ` <small>${escapeHtml(lim.far.title)}</small>` : ""}${lim.far.pct ? ` <span style="color:var(--accent);">→ ${escapeHtml(String(lim.far.pct))}%</span>` : ""}</div>
          ${lim.far.text ? `<div class="lp-ordinance-text">${formatOrdinanceText(lim.far.text + (lim.far.note ? ` (${lim.far.note})` : ""))}</div>` : ""}
          ${lim.far.lead ? formatOrdinanceText(lim.far.lead) : ""}
        </div>
      </details>`;
  } else {
    limitInner = `
      <div class="lp-warn" style="margin-top:8px;">건폐율·용적률 조례 원문 확인 필요</div>
      <div class="lp-note">${escapeHtml(d.limits_message || "법제처 조례에서 이 용도지역의 건폐율·용적률 상한을 확인하지 못했습니다.")}</div>
      ${ord.law_name ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px;"><span class="ord-meta" style="margin-top:0;">${ordLine}</span>${ordLink}</div>` : ""}`;
  }

  /* [2027.01.01.19] .85 5번 — 지역 · 지구 · 구역 카드 상단 1줄 판단 요약 배너
     · (저촉) 1건 이상 → 주의(빨강/주황) · 그 외 주요 규제 → 참고(노랑) · 일반 용도지역·(접합)만 → 안심(연한 초록) */
  const _lt = (typeof window !== "undefined") ? window.LandTerms : null;
  const _verdict = (_lt && typeof _lt.verdict === "function") ? _lt.verdict(d) : null;
  const verdictHtml = _verdict
    ? `<div class="lp-verdict ${escapeHtml(_verdict.level)}" id="landPlanVerdict" data-level="${escapeHtml(_verdict.level)}" data-count="${Number(_verdict.count) || 0}">${escapeHtml(_verdict.text)}</div>`
    : "";
  const marksHtml = `
    <div class="info-card" id="landMarksCard">
      <h3>지역 · 지구 · 구역 <span style="font-weight:700;color:var(--accent);">${useOn.length + otherLaws.length + ezItems.length}건</span></h3>
      ${verdictHtml}
      <div class="lp-sub-title" style="margin-top:2px;">국토계획법상 지역·지구 등 <span class="lp-src">${useOn.length}건</span></div>
      <div class="lp-badges">${useOn.length ? useOn.map(lpMarkBadge).join("") : `<span class="lp-note" style="margin-top:0;">표시된 항목 없음</span>`}</div>
      <div class="lp-sub-title">다른 법령의 지역·지구 등 <span class="lp-src">${otherLaws.length}건</span></div>
      <div class="lp-badges">${otherLaws.length ? otherLaws.map(lpMarkBadge).join("") : `<span class="lp-note" style="margin-top:0;">지정된 지역·지구 없음</span>`}</div>
      <div class="lp-sub-title">토지이용 규제 사항 <span class="lp-src">${ezItems.length}건</span></div>
      <div class="lp-badges">${ezItems.length ? ezItems.map(lpMarkBadge).join("") : `<span class="lp-note" style="margin-top:0;">해당 사항 없음</span>`}</div>
    </div>`;

  return `
    <div class="info-card" id="landLimitCard">
      <h3>용도지역 · 건폐율 · 용적률${((lim.bcr && lim.bcr.note) || (lim.far && lim.far.note) || lim.note) ? helpTipHtml(`<span class="vh-title">건폐율 · 용적률 기준 안내</span>${lim.bcr && lim.bcr.note ? `<span class="vh-row">· 건폐율 · ${escapeHtml(lim.bcr.note)}</span>` : ""}${lim.far && lim.far.note ? `<span class="vh-row">· 용적률 · ${escapeHtml(lim.far.note)}</span>` : ""}${lim.note ? `<span class="vh-row">· ${escapeHtml(lim.note)}</span>` : ""}`, "건폐율·용적률 기준 안내 보기") : ""}</h3>
      <div class="lp-note" style="margin-top:0;">용도지역: <strong style="color:var(--ink);">${escapeHtml(lim.zone || d.zone || p.zone || "확인 안 됨")}</strong></div>
      ${limitInner}
    </div>
    ${marksHtml}
    <div class="lp-foot">
      <button type="button" class="ord-link ext-link-btn" data-ext-url="${escapeHtml(d.eum_url || p.eumUrl || "https://www.eum.go.kr/web/ar/lu/luLandDet.jsp")}" data-ext-label="토지이음 토지이용계획 원문">토지이음 토지이용계획 원문 ↗</button>
      <div class="lp-note">참고 자료 안내 ${helpTipHtml(`<span class="vh-title">토지이용계획 참고 안내</span><span class="vh-row">· ※ 참고 자료입니다. 최종 내용은 토지이용계획확인서(정부24) 또는 관할 구청에서 확인하세요.</span><span class="vh-row"><span class="vh-k">출처</span> 토지이음 · 법제처</span>`, "토지이용계획 참고 안내 보기")}</div>
    </div>`;
}

/* ── [2026.12.27.15] 토지 탭 토지소유정보 카드 (VWorld getPossessionAttr) ── */
function renderRoadOwnershipNote(p) {
  const ro = p && p.roadOwnership;
  if (!ro || !ro.text) return "";
  const cls = ro.verdict === "public" ? "public" : (ro.verdict === "private" ? "private" : "unknown");
  const icon = ro.verdict === "public" ? "🏛️" : (ro.verdict === "private" ? "⚠" : "☐");
  return `<div class="road-owner-note ${cls}">${icon} 도로 필지 소유 판별: ${escapeHtml(ro.text)}</div>`;
}

/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.28.5 → 2026.12.29.1] 토지대장·건축물대장 법정 서식(별지 서식) 보기 + 정부24·세움터 바로 열기
 *   · 실데이터(토지이음·VWorld 토지소유정보·건축HUB/핀테이트 건축물대장)를 법정 서식 배치로 재구성한 참고용 · 법적 효력 없음
 *   · .19 지연 로딩 연동: 대장을 열 때 안 불러온 land / building 탭·토지이용계획을 자동 보강한다
 * ══════════════════════════════════════════════════════════════════════ */
const GOV24_LAND_LEDGER_URL = "https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000026";
const SEUMTEO_BLDG_LEDGER_URL = "https://www.eais.go.kr/moct/bci/aaa02/BCIAAA02L01";
const LEDGER_DISCLAIMER = "참고용 · 법적 효력 없음 (공적 발급은 정부24·세움터 이용)";
/* [2026.12.28.7] 공적 서식에서 실제 데이터가 없는 칸에 넣는 정직한 안내 문구(빈칸·가짜 값 금지) */
const LEDGER_API_MISSING = "공공 API 미제공";
const LEDGER_BLD_MISSING = "건축물대장 미기재";
const LEDGER_ORIGIN_HINT = "정부24·세움터 원본 확인";

function ledgerHasBuilding(p) {
  if (!p) return false;
  if (p.hasBuilding === false) return false;
  if (p.building && typeof p.building === "object") return true;
  if (String(p.propKind || "") === "토지") return false;
  if (Number(p.bldgSqm || 0) > 0) return true;
  if (p.bldgUse && !/건축물대장 없음/.test(String(p.bldgUse))) return true;
  if (p.approval && p.approval !== "-") return true;
  return false;
}

function ledgerActionsHtml(kind, p) {
  if (kind === "land") {
    return `<div class="ledger-actions" data-ledger-actions="land">
      <button type="button" class="pill-toggle ledger-btn vb-btn" id="btnLandLedgerSummary" data-ledger-summary="land" title="토지대장을 공적 서식 순서로 열어 보고 인쇄·PDF로 저장할 수 있습니다">📄 토지대장 보기 →</button>
      <button type="button" class="pill-toggle ledger-btn vb-btn ext" id="btnOpenGov24" data-ledger-open="land" title="필지 지번 주소를 복사한 뒤 정부24 토지(임야)대장 발급 페이지를 새 탭으로 엽니다">정부24 바로 열기 ↗</button>
    </div>`;
  }
  const has = ledgerHasBuilding(p);
  return `<div class="ledger-actions" data-ledger-actions="building">
    ${has
      ? `<button type="button" class="pill-toggle ledger-btn vb-btn" id="btnBldgLedgerSummary" data-ledger-summary="building" title="건축물대장을 공적 서식 순서로 열어 보고 인쇄·PDF로 저장할 수 있습니다">📄 건축물대장 보기 →</button>`
      : `<span class="ledger-no-building" id="ledgerNoBuildingNote">건축물대장이 없는 필지라 건축물대장 보기는 제공하지 않습니다.</span>`}
    <button type="button" class="pill-toggle ledger-btn vb-btn ext" id="btnOpenSeumteo" data-ledger-open="building" title="필지 지번 주소를 복사한 뒤 세움터 건축물대장 발급 페이지를 새 탭으로 엽니다">세움터 바로 열기 ↗</button>
  </div>`;
}

function ledgerJibunText(p) {
  let s = String((p && p.jibun) || "").trim();
  s = s.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return s;
}

function ledgerRoadText(p) {
  const b = (p && p.building) || null;
  if (b && b.new_plat_plc) return String(b.new_plat_plc).trim();
  let s = String((p && p.road) || "").trim();
  s = s.replace(/\s*·\s*[^·]+$/, "").trim();
  s = s.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return s === ledgerJibunText(p) ? "" : s;
}

function ledgerArea(m2, emptyText) {
  const n = Number(m2) || 0;
  if (!(n > 0)) return emptyText === undefined ? "-" : emptyText;
  const sqm = `${Number(n.toFixed(2)).toLocaleString("ko-KR")}㎡`;
  const py = `${fmtDecimalComma(n / PYEONG_SQM, 1)}평`;
  return `${sqm} (${py})`;
}

function ledgerRow(label, valueHtml) {
  return `<tr><th>${escapeHtml(label)}</th><td>${valueHtml}</td></tr>`;
}

function ledgerStamp() {
  const d = new Date();
  const p2 = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

function ledgerZonesInfo(p) {
  const pnu = (p && p.pnu) || "";
  const plan = (pnu && LAND_PLAN.cache[pnu]) || null;
  const zones = [];
  if (plan && Array.isArray(plan.land_use_zones)) {
    plan.land_use_zones.forEach(z => { const t = String(z || "").trim(); if (t && zones.indexOf(t) < 0) zones.push(t); });
  }
  if (!zones.length && p && p.zone) zones.push(String(p.zone));
  const laws = (plan && Array.isArray(plan.other_laws)) ? plan.other_laws.filter(Boolean) : [];
  return { zones: zones, laws: laws };
}

/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.29.1] 토지대장·건축물대장 — 법정 별지 서식 배치 그대로
 *   · 토지대장 [별지 제63호서식] · 임야대장 [별지 제64호서식] (270×190mm 가로)
 *     「공간정보의 구축 및 관리 등에 관한 법률 시행규칙」
 *   · 일반건축물대장(갑) [별지 제1호서식] · 집합건축물대장(표제부, 갑) [별지 제3호서식] (297×210mm 가로 · 1쪽+2쪽)
 *     「건축물대장의 기재 및 관리 등에 관한 규칙」
 *   · 실데이터가 있는 칸은 실데이터로, 공공 API가 주지 않는 칸은 ‘미제공’.
 *   · 공문서의 관인·수령인·발급 연월일 같은 표시는 넣지 않는다 — ‘참고용 · 법적 효력 없음’ 배지·워터마크·안내만.
 * ══════════════════════════════════════════════════════════════════════ */
const LEDGER_NOEFFECT = "참고용 · 법적 효력 없음";
const LEDGER_FOOT_DISCLAIMER = "※ 본 화면은 공공 API 실데이터를 법정 서식 배치로 재구성한 참고용 자료이며, 법적 효력이 없습니다.<br>· 공식 발급은 정부24(토지대장) · 세움터(건축물대장)를 이용하세요.";
const LEDGER_MISS_TIP = "공공 API 미제공 — 정부24·세움터 원본 확인";

function ledgerMiss(label) {
  const t = (label === undefined || label === null || label === "") ? "미제공" : String(label);
  return `<span class="ledger-missing" title="${escapeHtml(LEDGER_MISS_TIP)}">${escapeHtml(t)}</span>`;
}

function ledgerMissing(text) {
  const t = (text === undefined || text === null || text === "") ? LEDGER_API_MISSING : String(text);
  return ledgerMiss(t);
}
/* [2027.01.01.21] .87 5번 — 법정 서식의 진짜 빈 칸은 `-` 하나로 정리(불필요한 `미제공` 제거).
   · 개인정보(소유자 성명·주소·등록번호)만 별도 안내로 제외한다. */
function ledgerNone() {
  return `<span class="ledger-none">-</span>`;
}

function ledgerCols(widths) {
  return `<colgroup>${widths.map(w => `<col style="width:${w}%">`).join("")}</colgroup>`;
}

function ledgerColsN(n) {
  const w = (100 / n).toFixed(3);
  let cols = "";
  for (let i = 0; i < n; i++) cols += `<col style="width:${w}%">`;
  return `<colgroup>${cols}</colgroup>`;
}

function ledgerBlankRow(cols) {
  let s = "";
  for (let i = 0; i < cols; i++) s += `<td class="ledger-blank">&nbsp;</td>`;
  return `<tr>${s}</tr>`;
}

/* 법정 서식의 한 줄 — [태그, colspan, 내용, 클래스?] 목록으로 만든다 */
function ledgerFormRow(cells) {
  return "<tr>" + cells.map(c => {
    const tag = c[0] === "th" ? "th" : "td";
    const span = Number(c[1]) || 1;
    const cls = c[3] ? ` class="${c[3]}"` : "";
    return `<${tag}${span > 1 ? ` colspan="${span}"` : ""}${cls}>${c[2]}</${tag}>`;
  }).join("") + "</tr>";
}

function ledgerKrDate(v) {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length === 8) return `${d.slice(0, 4)}년 ${d.slice(4, 6)}월 ${d.slice(6, 8)}일`;
  return String(v || "").trim();
}

function ledgerClip(v, n) {
  const s = String(v || "").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function ledgerComma(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function ledgerNum(m2) {
  const n = Number(Number(m2).toFixed(2));
  const parts = String(Math.abs(n)).split(".");
  return (n < 0 ? "-" : "") + parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (parts[1] ? "." + parts[1] : "");
}

function ledgerAreaVal(m2) {
  const n = Number(m2) || 0;
  if (!(n > 0)) return ledgerNone();
  return `<span class="ledger-val">${escapeHtml(ledgerNum(n))}<span class="ledger-unit"> ㎡</span></span>`;
}

function ledgerPctVal(v) {
  const n = Number(v) || 0;
  if (!(n > 0)) return ledgerNone();
  return `<span class="ledger-val">${escapeHtml(String(Number(n.toFixed(2))))}<span class="ledger-unit"> %</span></span>`;
}

/* [2027.01.01.21] .87 5번 — 건축HUB 필드 값 → 법정 서식 표기 헬퍼(단일 출처) */
function ledgerTypedVal(v, unit) {
  const n = Number(v) || 0;
  if (!(n > 0)) return ledgerNone();
  return `<span class="ledger-val">${escapeHtml(ledgerNum(n))}${unit ? `<span class="ledger-unit"> ${escapeHtml(unit)}</span>` : ""}</span>`;
}
function ledgerYmdDot(v) {
  const s = String(v || "").replace(/\D/g, "");
  return s.length === 8 ? `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}` : "";
}

function ledgerWatermarkHtml() {
  /* [2027.01.02.1] .88 4번 — 서식 밖 워터마크(참고용) 삭제: 하단 1줄 안내만 남긴다 */
  return "";
}

function ledgerDocTopHtml(lawText, pageText) {
  /* [2027.01.02.4] .91 3번 — 공식 서식처럼 왼쪽 법령 표기 · 오른쪽 쪽수(`(2쪽 중 제1쪽)`)를 한 줄에 둔다.
     (예전에는 쪽수를 법령 문구 끝에 붙였는데 공식 원본은 오른쪽 끝 별도 표기다.) */
  return `<div class="ledger-doc-top"><div class="ledger-law">${escapeHtml(lawText)}</div>${pageText ? `<div class="ledger-page-no">${escapeHtml(pageText)}</div>` : ""}</div>`;
}

function ledgerPaperSizeHtml(sizeText) {
  return `<div class="ledger-paper-size">${escapeHtml(sizeText)}</div>`;
}

function ledgerFootHtml() {
  /* [2027.01.02.1] .88 4번 — 큰 검은 안내 박스·생성 시각 줄 삭제 → 하단 1줄 작은 안내만 */
  return `<div class="ledger-legal-note ledger-legal-one">${escapeHtml(LEDGER_NOEFFECT)} · 공식 발급은 정부24(토지대장)·세움터(건축물대장)에서 받으세요.</div>`;
}

/* ── 토지대장(63호) · 임야대장(64호) ─────────────────────────────────── */
function ledgerIsSan(p) {
  const pnu = String((p && p.pnu) || "");
  if (pnu.length === 19 && pnu.charAt(10) === "2") return true;
  const jb = String((p && p.jibun) || "").trim();
  return /(^|\s)산\s*\d/.test(jb);
}

function ledgerJibunNo(p) {
  const pnu = String((p && p.pnu) || "");
  const jb = String((p && p.jibun) || "").replace(/\s*\([^()]*\)\s*$/, "").replace(/\s*번지\s*$/, "").trim();
  const m = jb.match(/(?:^|\s)(산\s*)?(\d+(?:-\d+)?)$/);
  if (m) return (m[1] ? "산 " : "") + m[2];
  if (pnu.length === 19 && /^\d+$/.test(pnu)) {
    const bun = Number(pnu.slice(11, 15));
    const ji = Number(pnu.slice(15, 19));
    return (pnu.charAt(10) === "2" ? "산 " : "") + String(bun) + (ji ? "-" + ji : "");
  }
  return jb || "-";
}

function ledgerLandLoc(p) {
  const jb = String((p && p.jibun) || "").replace(/\s*\([^()]*\)\s*$/, "").replace(/\s*번지\s*$/, "").trim();
  const cut = jb.replace(/\s*(?:산\s*)?\d+(?:-\d+)?$/, "").trim();
  if (cut && cut !== jb) return cut;
  return jb || "-";
}

function ledgerZoneParts(z) {
  const zones = (z && Array.isArray(z.zones)) ? z.zones.slice() : [];
  const region = [], district = [], guguk = [], other = [];
  zones.forEach(t => {
    const s = String(t || "").trim();
    if (!s) return;
    if (/구역/.test(s)) guguk.push(s);
    else if (/지구/.test(s)) district.push(s);
    else if (/지역/.test(s)) region.push(s);
    else other.push(s);
  });
  return {
    region: region.length ? region.join(" · ") : (other.length ? other.join(" · ") : ""),
    district: district.join(" · "),
    guguk: guguk.join(" · "),
    laws: (z && Array.isArray(z.laws)) ? z.laws : []
  };
}

function ledgerJigaBaseDate(ym) {
  const d = String(ym || "").replace(/\D/g, "");
  if (d.length >= 6) return `${d.slice(0, 4)}년 ${d.slice(4, 6)}월 01일`;
  if (d.length === 4) return `${d}년 01월 01일`;
  return String(ym || "").trim() || "최근 기준";
}

function ledgerJigaHistory(p) {
  const won = Number(p.officialWon) || 0;
  const labels = (Array.isArray(p.trendLabels) && Array.isArray(p.trend) && p.trendLabels.length === p.trend.length) ? p.trendLabels : null;
  const items = [];
  if (labels) {
    for (let i = Math.max(0, p.trend.length - 5); i < p.trend.length; i++) {
      const v = Number(p.trend[i]) || 0;
      if (v > 0) items.push({ ym: String(labels[i] || ""), won: Math.round(v * 10000) });
    }
  }
  if (items.length && won > 0) {
    items[items.length - 1].won = won;
    if (p.officialYm) items[items.length - 1].ym = String(p.officialYm);
  } else if (!items.length && won > 0) {
    items.push({ ym: String(p.officialYm || ""), won: won });
  }
  return items;
}

/* ══ [2027.01.02.1] .88 4번 — 토지대장 [별지 제63호서식] · 임야대장 [별지 제64호서식] 공식 원본(개정 2017. 1. 31.) 1:1 배치 ══
   · 상단 띠: 고유번호·토지소재·지번/축척 | 토 지 대 장 | 도면번호·발급번호·장번호·처리시각·비고·발급자
   · 가운데 표: 토지표시(지목·면적·사유) | 소유자(변동일자/변동원인 · 주소/성명 또는 명칭 · 등록번호)
   · 아래 표: 등급수정 연월일 · 토지등급(기준수확량등급)( ) · 개별공시지가 기준일(연도 열) · 개별공시지가(원/㎡) · 용도지역 등
   · 개인정보(성명·등록번호·주소)는 값 대신 제외 안내만 두고, 실데이터(변동일자·변동원인·공시지가·용도지역)는 채운다. */
/* ══ [2027.01.02.6] .93 4번 — 실제 정부24 발급본(사직동 98-8) 대조 반영 ══
   · 글꼴: 바탕체(명조·Serif) — map.css `#ledgerModal .ledger-sheet.ledger-land`
   · 상단 비고 칸은 발급본처럼 비움(공시지가 기준일은 아래 개별공시지가 기준일 칸에 이미 있다)
   · 고유번호는 발급본처럼 `2626010900-10098-0008` 꼴로 끊어 표기
   · 소유자 칸은 대표 1행만 + `--- 이하 여백 ---` (공유 필지 rows 2줄을 그대로 찍어 변동일자가 두 번 나오던 것 제거) */
function ledgerPnuDashed(pnu) {
  const s = String(pnu || "").replace(/\D/g, "");
  return s.length === 19 ? `${s.slice(0, 10)}-${s.slice(10, 15)}-${s.slice(15, 19)}` : String(pnu || "").trim();
}

function ledgerLandMainTableHtml(p) {
  const none = ledgerNone();
  const jimok = String((p && p.jimok) || "").trim();
  const areaM2 = Number(p && p.landSqm) || 0;
  const areaTxt = areaM2 > 0 ? `${escapeHtml(ledgerNum(areaM2))}<span class="ledger-unit"> ㎡</span>` : none;
  const o = (p && p.landOwnership) || null;
  const priv = "성명·등록번호·주소는 개인정보라 제외 — 정부24·등기부 원본 확인";
  let msg = "";
  if (!o || !o.available) {
    const reasonMap = {
      no_key: "지금은 토지소유정보를 불러올 수 없습니다.",
      timeout: "응답이 늦어 토지소유정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      empty: "이 필지의 토지소유정보가 등록되어 있지 않습니다.",
      no_pnu: "필지번호를 확인하지 못해 토지소유정보를 불러오지 못했습니다."
    };
    msg = reasonMap[(o && o.reason) || ""] || "토지소유정보를 불러오지 못했습니다.";
  }
  const srcRows = (o && o.available) ? ((Array.isArray(o.rows) && o.rows.length) ? o.rows : [o]) : [];
  const r = srcRows[0] || null;
  const dt = String((r && r["소유권변동일자"]) || (o && o["소유권변동일자"]) || "").trim();
  const cause = String((r && r["소유권변동원인"]) || (o && o["소유권변동원인"]) || "").trim();
  const kind = String((r && r["소유구분"]) || (o && o["소유구분"]) || "").trim();
  const res = String((r && r["거주지구분"]) || (o && o["거주지구분"]) || "").trim();
  const kindSub = [kind ? `소유구분: ${escapeHtml(kind)}` : "", res ? `거주지구분: ${escapeHtml(res)}` : ""].filter(Boolean).join(" · ");
  const note = `${msg ? `<span>${escapeHtml(msg)}</span><br>` : ""}<span>${escapeHtml(priv)}</span>${kindSub ? `<div class="ledger-cell-sub">${kindSub}</div>` : ""}`;
  return `<table class="ledger-form ledger-land-main">${ledgerCols([6.1, 9.3, 31.5, 11.2, 26.4, 15.5])}
    <thead>
      <tr><th colspan="3" class="ledger-block-head">토 지 표 시</th><th colspan="3" class="ledger-block-head">소 유 자</th></tr>
      <tr><th rowspan="2">지 목</th><th rowspan="2">면적(㎡)</th><th rowspan="2">사 유</th><th>변 동 일 자</th><th>주 소</th><th rowspan="2">등 록 번 호</th></tr>
      <tr><th>변 동 원 인</th><th>성 명 또 는 명 칭</th></tr>
    </thead>
    <tbody>
      <tr>
        <td rowspan="2" class="c">${jimok ? escapeHtml(jimok) : none}</td>
        <td rowspan="2" class="num">${areaTxt}</td>
        <td rowspan="2">${none}</td>
        <td class="ledger-nowrap">${dt ? escapeHtml(ledgerKrDate(dt)) : "년 &nbsp; 월 &nbsp; 일"}</td>
        <td rowspan="2" class="ledger-land-owner-cell">${note}</td>
        <td rowspan="2">${none}</td>
      </tr>
      <tr><td class="ledger-nowrap">${cause ? escapeHtml(cause) : none}</td></tr>
      <tr>
        <td rowspan="2" class="ledger-blank">&nbsp;</td>
        <td rowspan="2" class="ledger-blank">&nbsp;</td>
        <td rowspan="2" class="ledger-blank">&nbsp;</td>
        <td class="ledger-blank">&nbsp;</td>
        <td rowspan="2" class="ledger-blank ledger-land-owner-cell ledger-blank-note">--- 이하 여백 ---</td>
        <td rowspan="2" class="ledger-blank">&nbsp;</td>
      </tr>
      <tr><td class="ledger-blank">&nbsp;</td></tr>
    </tbody>
  </table>`;
}

function ledgerLandJigaTableHtml(p, z) {
  const zp = ledgerZoneParts(z);
  const items = ledgerJigaHistory(p);
  const zoneTxt = [zp.region, zp.district, zp.guguk].filter(Boolean).join(" · ") || "-";
  const lawsHtml = zp.laws.length ? `<div class="ledger-cell-sub">다른 법령: ${escapeHtml(zp.laws.join(" / "))}</div>` : "";
  /* [2027.01.02.6] .93 4번 — 실제 발급본(별지 제63호서식)처럼 왼쪽 라벨 + 같은 너비 8칸.
     등급수정 8칸 · 토지등급 8칸 `( )` · 개별공시지가 기준일 7칸 + `용도지역 등` 1칸 · 개별공시지가 7칸 + 용도지역 값 1칸.
     (예전엔 날짜 12칸이 60px 로 좁아 `2022년 0 / 1월 01일`처럼 깨지고, 용도지역 등 칸만 18%로 넓었다.)
     [2027.01.02.8] .95 1번 — `용도지역 등` 칸을 14.2% 로 넓히고(114→156px) 날짜·금액 칸을 9.9% 로 재배분:
     긴 용도지역·다른 법령 문구(사직동 93-6)가 들어와도 개별공시지가 행 높이가 3배로 주지 않는다. */
  const N = 7;
  const slots = new Array(N).fill(null);
  const recent = items.slice(-N);
  recent.forEach((it, idx) => { slots[N - recent.length + idx] = it; });
  const dateCells = slots.map(it => `<td class="c ledger-jiga-date">${it ? escapeHtml(ledgerJigaBaseDate(it.ym)) : ""}</td>`).join("");
  const priceCells = slots.map(it => `<td class="num ledger-jiga-price">${it ? ledgerComma(it.won) : ""}</td>`).join("");
  const gradeCells = new Array(N + 1).fill(`<td class="c ledger-jiga-grade">( &nbsp; )</td>`).join("");
  const fixCells = new Array(N + 1).fill(`<td class="ledger-blank">&nbsp;</td>`).join("");
  return `<table class="ledger-form ledger-land-price">${ledgerCols([16.5, 9.9, 9.9, 9.9, 9.9, 9.9, 9.9, 9.9, 14.2])}
    <tbody>
      <tr><th>등 급 수 정<br>연 &nbsp; 월 &nbsp; 일</th>${fixCells}</tr>
      <tr><th>토 지 등 급<br>(기준수확량등급)</th>${gradeCells}</tr>
      <tr><th>개별공시지가 기준일</th>${dateCells}<td class="ledger-land-zone-h c">용도지역 등</td></tr>
      <tr class="ledger-land-price-row"><th>개별공시지가<br>(원/㎡)</th>${priceCells}<td class="ledger-land-zone-v">${escapeHtml(zoneTxt)}${lawsHtml}</td></tr>
    </tbody>
  </table>`;
}

/* [2027.01.02.7] .94 5번 — VWorld 토지소유정보 rows 는 같은 공유인일련번호(공유자)의 변동 이력을 여러 줄로 내려줄 수 있다
   (사직동 93-6 — 4명 공유인데 변동 이력까지 8줄). 공유지연명부는 공유자(순번)마다 가장 최근 변동 1줄만 적는 서식이라
   공유인일련번호별로 최신(소유권변동일자 → 기준일) 1줄만 남긴다. 서버(_vworld_land_ownership)와 같은 규칙을 캐시된 예전 응답에도 적용한다. */
function landOwnRowNewer(a, ia, b, ib) {
  const da = String((a && a["소유권변동일자"]) || "").replace(/\D/g, "");
  const db = String((b && b["소유권변동일자"]) || "").replace(/\D/g, "");
  if (da !== db) return da > db;
  const ba = String((a && a["기준일"]) || "").replace(/\D/g, "");
  const bb = String((b && b["기준일"]) || "").replace(/\D/g, "");
  if (ba !== bb) return ba > bb;
  return ia > ib;
}
function landOwnShareRows(o) {
  const raw = (o && Array.isArray(o.rows)) ? o.rows.filter(r => r && typeof r === "object") : [];
  const out = [], idxBySn = {};
  raw.forEach((r, i) => {
    const sn = String(r["공유인일련번호"] || "").trim();
    if (!sn) { out.push({ row: r, i: i }); return; }
    if (!(sn in idxBySn)) { idxBySn[sn] = out.length; out.push({ row: r, i: i }); return; }
    const slot = idxBySn[sn];
    if (landOwnRowNewer(r, i, out[slot].row, out[slot].i)) out[slot] = { row: r, i: i };
  });
  return out.map(x => x.row);
}
function landOwnShareCount(o) {
  const raw = (o && Array.isArray(o.rows)) ? o.rows.filter(r => r && typeof r === "object") : [];
  const uniq = landOwnShareRows(o);
  const declared = Number((o && (o["공유인수합계"] || o["공유인수"])) || 0) || 0;
  const rc = Number((o && o.row_count) || 0) || 0;
  /* 전체 rows 가 내려온 응답에서 중복이 줄었으면 정리된 공유자 수를 쓴다(예전 캐시 응답 보정) */
  if (raw.length && uniq.length < raw.length && (!rc || rc <= raw.length)) return uniq.length;
  return Math.max(declared, uniq.length);
}

/* [2027.01.02.4] .91 3번 — 토지대장 [별지 제65호서식] 공유지연명부 (공유 필지일 때 같은 A4 가로 공식 격자로 추가) */
function ledgerLandShareInfo(p) {
  const o = (p && p.landOwnership) || null;
  if (!o || !o.available) return null;
  const rows = landOwnShareRows(o);
  const n = landOwnShareCount(o);
  if (!(n > 1) && rows.length <= 1) return null;
  return { rows: rows, count: Math.max(n, rows.length) };
}

/* [2027.01.02.6] .93 4번 — 소유권 지분: 브이월드 토지소유정보(getPossessionAttr) 응답 rows 에는 지분(비율) 필드가 없다
   (소유구분·변동일자·변동원인·공유인수·거주지구분·공유인일련번호·지목·면적·대장구분·기준일 뿐).
   응답에 지분 값이 실제로 있으면 그대로 쓰고, 공개 자료에 없는 값은 숫자를 지어내지 않고 `정부24 확인`으로 정직하게 적는다. */
const LEDGER_SHARE_RATIO_KEYS = ["소유권지분", "지분", "소유지분", "지분비율", "ownshRat", "ownshRatio", "sharRat", "shareRatio"];
function ledgerShareRatioText(r) {
  for (const k of LEDGER_SHARE_RATIO_KEYS) {
    const v = r && r[k];
    const s = (v === undefined || v === null) ? "" : String(v).trim();
    if (s && s !== "0" && s !== "-") return escapeHtml(s);
  }
  return "정부24 확인";
}

function ledgerLandShareSheetHtml(p, info) {
  /* [2027.01.02.6] .93 4번 — 정부24 발급본 [별지 제65호서식] 공유지연명부 1:1 배치.
     · 상단 2줄: 고유번호 | 값 | 공유지연명부 | 장번호 | 값  /  토지소재 | 값 | 지번 | 값 | 비고 | 값
     · 표: 순번(2줄) | 변동일자·변동원인 | 소유권 지분(2줄) | 소유자(주소 | 등록번호·성명 또는 명칭)
     · 데이터 행 뒤 `--- 이하 여백 ---` · 하단 인쇄 사양 줄 없음 */
  const lawText = "■ 공간정보의 구축 및 관리 등에 관한 법률 시행규칙 [별지 제65호서식] <개정 2017. 1. 31.>";
  const pnu = String((p && p.pnu) || "").trim();
  const loc = ledgerLandLoc(p);
  const jibunNo = ledgerJibunNo(p);
  const none = ledgerNone();
  const N = 8;
  const list = (info && info.rows) ? info.rows.slice(0, N) : [];
  const blankRow = () => `<tr>${`<td class="ledger-blank">&nbsp;</td>`.repeat(5)}</tr>`;
  const rowPair = (r, i) => {
    if (!r) return blankRow();
    const sn = String(r["공유인일련번호"] || "").trim() || String(i + 1).padStart(6, "0");
    const dt = String(r["소유권변동일자"] || "").trim();
    const cause = String(r["소유권변동원인"] || "").trim();
    return `<tr><td rowspan="2" class="c">${escapeHtml(sn)}</td>` +
      `<td class="c ledger-nowrap">${dt ? escapeHtml(ledgerKrDate(dt)) : "년 &nbsp; 월 &nbsp; 일"}</td>` +
      `<td rowspan="2" class="c">${ledgerShareRatioText(r)}</td>` +
      `<td rowspan="2">${none}</td>` +
      `<td>${none}</td></tr>` +
      `<tr><td class="c">${cause ? escapeHtml(cause) : none}</td><td>${none}</td></tr>`;
  };
  let body = "";
  list.forEach((r, i) => { body += rowPair(r, i); });
  body += `<tr><td class="ledger-blank">&nbsp;</td><td class="ledger-blank">&nbsp;</td><td class="ledger-blank">&nbsp;</td>` +
    `<td class="ledger-blank ledger-blank-note">--- 이하 여백 ---</td><td class="ledger-blank">&nbsp;</td></tr>`;
  for (let i = list.length + 1; i < N; i++) body += blankRow();
  return `<div class="ledger-sheet ledger-land ledger-share" id="ledgerShareSheet" data-ledger-kind="land" data-ledger-form="65">
    ${ledgerDocTopHtml(lawText)}
    <table class="ledger-form ledger-share-head">${ledgerCols([9.1, 26.5, 12.6, 16.4, 14.4, 21])}
      <tbody>
        <tr><th>고유번호</th><td><span class="ledger-mono">${pnu ? escapeHtml(ledgerPnuDashed(pnu)) : none}</span></td>
          <td colspan="2" class="ledger-share-title"><h2 class="ledger-doc-title">공 유 지 연 명 부</h2></td>
          <th>장 번 호</th><td>${none}</td></tr>
        <tr><th>토지소재</th><td>${escapeHtml(loc)}</td><th>지 번</th><td>${escapeHtml(jibunNo)}</td><th>비 고</th><td>&nbsp;</td></tr>
      </tbody>
    </table>
    <table class="ledger-form ledger-share-tbl">${ledgerCols([8, 11.2, 13.2, 49.9, 17.7])}
      <thead>
        <tr><th rowspan="3">순번</th><th>변동일자</th><th rowspan="3">소유권 지분</th><th colspan="2">소 유 자</th></tr>
        <tr><th rowspan="2">변동원인</th><th rowspan="2">주 소</th><th>등록번호</th></tr>
        <tr><th>성명 또는 명칭</th></tr>
      </thead>
      <tbody>${body}</tbody>
    </table>
    <div class="ledger-mini-note" id="ledgerSharePrivacyNote">※ 소유자 주소·등록번호·성명은 공개 자료에 없어 표시하지 않습니다 — 정부24 발급본에서 확인하세요.</div>
  </div>`;
}

function buildLandLedgerHtml(p) {
  const isSan = ledgerIsSan(p);
  const formNo = isSan ? 64 : 63;
  const docTitle = isSan ? "임 야 대 장" : "토 지 대 장";
  const lawText = `■ 공간정보의 구축 및 관리 등에 관한 법률 시행규칙 [별지 제${formNo}호서식] <개정 2017. 1. 31.>`;
  const pnu = String((p && p.pnu) || "").trim();
  const loc = ledgerLandLoc(p);
  const jibunNo = ledgerJibunNo(p);
  const z = ledgerZonesInfo(p);
  const none = ledgerNone();
  const shareInfo = ledgerLandShareInfo(p);
  const shareHtml = shareInfo ? ledgerLandShareSheetHtml(p, shareInfo) : "";
  return `<div class="ledger-scroll-wrap"><div class="ledger-sheet ledger-land${isSan ? " ledger-san" : ""}" id="ledgerSheet" data-ledger-kind="land" data-ledger-form="${formNo}">
    ${ledgerWatermarkHtml()}
    ${ledgerDocTopHtml(lawText)}
    <div class="ledger-land-band">
      <table class="ledger-form ledger-land-head-l">${ledgerCols([20.6, 34.5, 18.5, 26.4])}
        <tbody>
          <tr><th>고유번호</th><td colspan="3"><span class="ledger-mono">${pnu ? escapeHtml(ledgerPnuDashed(pnu)) : none}</span></td></tr>
          <tr><th>토지소재</th><td colspan="3">${escapeHtml(loc)}</td></tr>
          <tr><th>지 번</th><td>${escapeHtml(jibunNo)}</td><th>축 척</th><td>${none}</td></tr>
        </tbody>
      </table>
      <div class="ledger-land-title-wrap"><h2 class="ledger-doc-title">${docTitle}</h2></div>
      <table class="ledger-form ledger-land-head-r">${ledgerCols([24.4, 28.5, 18.5, 28.6])}
        <tbody>
          <tr><th>도면번호</th><td>${none}</td><th>발급번호</th><td>${none}</td></tr>
          <tr><th>장 번 호</th><td>${none}</td><th>처리시각</th><td>${none}</td></tr>
          <tr><th>비 고</th><td>&nbsp;</td><th>발 급 자</th><td>${none}</td></tr>
        </tbody>
      </table>
    </div>
    ${ledgerLandMainTableHtml(p)}
    ${ledgerLandJigaTableHtml(p, z)}
    ${ledgerFootHtml()}
  </div>${shareHtml}</div>`;
}

/* ── 일반건축물대장(갑, 제1호) · 집합건축물대장(표제부, 갑, 제3호) ───── */
function ledgerBldIsCollective(p) {
  const b = (p && p.building && typeof p.building === "object") ? p.building : null;
  const kind = String((b && (b.regstr_kind || b.regstrKind)) || "").trim();
  if (kind) {
    if (/집합/.test(kind)) return true;
    if (/일반/.test(kind)) return false;
  }
  const pk = String((p && p.propKind) || "").trim();
  if (pk === "아파트" || pk === "연립·다세대" || pk === "오피스텔") return true;
  /* 주용도가 공동주택·아파트·오피스텔이면 구분소유 건물 — 집합건축물대장(표제부, 갑) */
  const mp = String((b && b.main_purps) || (p && p.bldgUse) || "").trim();
  if (/공동주택|아파트|오피스텔/.test(mp)) return true;
  const ep = p && p.exclusiveParts;
  if (ep && ((Array.isArray(ep.rooms) && ep.rooms.length > 0) || Number(ep.room_count) > 0)) return true;
  const dd = p && p.dongData;
  if (dd && dd.available && Array.isArray(dd.dongs) && dd.dongs.length > 1) return true;
  return false;
}

function ledgerFloorRows(p) {
  const dd = p && p.dongData ? p.dongData : null;
  let dongName = "";
  let rows = [];
  const curDong = (appState.bldDong && appState.bldDong !== "__shop__") ? appState.bldDong : "";
  /* [2027.01.01.21] .87 5번 — 대장 팝업의 동 선택(_forceFloorDong)이 있으면 그 동 층만 */
  const forcedDong = (p && p._forceFloorDong) ? String(p._forceFloorDong) : "";
  if (dd && dd.available && dd.floors_by_dong && typeof dd.floors_by_dong === "object") {
    const names = Object.keys(dd.floors_by_dong);
    if (names.length) {
      dongName = (forcedDong && dd.floors_by_dong[forcedDong]) ? forcedDong : ((curDong && dd.floors_by_dong[curDong]) ? curDong : names[0]);
      rows = dd.floors_by_dong[dongName] || [];
    }
  }
  if (!rows.length && Array.isArray(p.floorRows)) rows = p.floorRows;
  /* [2027.01.02.1] .88 4번 — 대장 서식 정렬 순서: 지1 → 1층 → 2층 → 3층(아래→위) */
  rows = ledgerFloorSort(rows);
  return { dongName: dongName, rows: rows };
}

/* [2027.01.02.1] .88 4번 — 건축물 현황 정렬 키: 지하(지1…) → 지상 1층 → 2층 … → 옥탑(아래→위) */
function ledgerFloorOrderKey(f) {
  const r = ledgerBldFloorRow(f);
  const s = String(r.label || "");
  const m = /(\d+)/.exec(s);
  const n = m ? (Number(m[1]) || 0) : 0;
  if (/옥탑/.test(s) || /옥탑/.test(r.gb)) return 1000 + n;
  if (/^지/.test(s) || /지하/.test(s) || /지하/.test(r.gb)) return -n;
  return n;
}
function ledgerFloorSort(rows) {
  const arr = (Array.isArray(rows) ? rows.slice() : []);
  /* [2027.01.02.4] .91 3번 — 집합건물(여러 동) 총괄 층 목록은 동별로 모아 보여 준다(각 동 안은 지1→1층→2층…) */
  if (arr.some(f => f && f._dong)) {
    const order = [];
    arr.forEach(f => { const d = String((f && f._dong) || ""); if (order.indexOf(d) < 0) order.push(d); });
    return arr.sort((a, b) => (order.indexOf(String((a && a._dong) || "")) - order.indexOf(String((b && b._dong) || ""))) || (ledgerFloorOrderKey(a) - ledgerFloorOrderKey(b)));
  }
  return arr.sort((a, b) => ledgerFloorOrderKey(a) - ledgerFloorOrderKey(b));
}
function ledgerFloorLabel(f) {
  if (f.flrNoNm) return String(f.flrNoNm);
  if (f.floor) return String(f.floor);
  const n = Number(f.flrNo);
  if (isFinite(n) && n !== 0) return n < 0 ? `지${Math.abs(n)}` : `${n}층`;
  return "-";
}

function ledgerBldFloorRow(f) {
  const src = f || {};
  return {
    gb: String(src.flrGb || src.gb || "").trim(),
    main_atch: String(src.main_atch || src.mainAtch || "").trim(),
    label: ledgerFloorLabel(src),
    use: String(src.mainPurps || src.use || "").trim(),
    etc: String(src.etcPurps || src.etc || "").trim(),
    strct: String(src.strct || "").trim(),
    area: Number(src.area) || 0
  };
}

/* [2027.01.02.4] .91 3번 — 공식 건축물대장 `건축물 현황` 구분 칸: 지상/지하 대신 `주1`(주건축물 1) · `부1`(부속건축물 1) */
function ledgerFloorGubun(f) {
  const r = ledgerBldFloorRow(f);
  return /부속/.test(r.main_atch) ? "부1" : "주1";
}

function ledgerFloorCellsHtml(f) {
  const r = ledgerBldFloorRow(f);
  /* [2027.01.02.6] .93 5번 — 공식 발급본 `건축물 현황` 용도 칸처럼 전체 용도명(`제2종근린생활시설(일반음식점)`).
     건축HUB 층별개요 etcPurps 에 전체 용도명이 있으면 그대로 쓰고, 없으면 주용도(use)로 폴백한다. */
  const useTxt = r.etc && r.use && r.etc.indexOf(r.use) >= 0 ? r.etc : (r.use ? (r.etc ? `${r.use} (${r.etc})` : r.use) : (r.etc || "-"));
  /* [2027.01.02.7] .94 4번 — 용도 칸은 `(사무소)` 같은 괄호가 `(사 / 무소)`로 쪼개지지 않도록
     괄호 앞에만 줄바꿈 기회(wbr)를 두고 keep-all(CSS .ledger-floor-use)로 자연스럽게 줄을 바꾼다. */
  const useHtml = escapeHtml(ledgerClip(useTxt || "-", 30)).replace(/\(/g, "<wbr>(");
  return `<td class="c">${escapeHtml(ledgerFloorGubun(f))}</td><td class="c ledger-nowrap">${escapeHtml(r.label || "-")}</td>` +
    `<td>${escapeHtml(ledgerClip(r.strct || "-", 14))}</td><td class="ledger-floor-use">${useHtml}</td>` +
    `<td class="num">${r.area > 0 ? escapeHtml(ledgerNum(r.area)) : "-"}</td>`;
}

function ledgerFloorTableHtml(rows, minRows, quiet) {
  const list = Array.isArray(rows) ? rows : [];
  const body = list.length
    ? list.map(f => `<tr>${ledgerFloorCellsHtml(f)}</tr>`).join("")
    : (quiet ? "" : `<tr><td colspan="5" class="ledger-none-cell">해당 없음</td></tr>${ledgerBlankRow(5)}`);
  const want = Number(minRows) || 0;
  let blanks = "";
  for (let i = (list.length || (quiet ? 1 : 0)); i < want; i++) blanks += ledgerBlankRow(5);
  const fullBody = body + blanks;
  /* [2027.01.02.6] .93 5번 — 실제 발급본 열 비율(구분 14 · 층별 14 · 구조 28 · 용도 26 · 면적 18) */
  return `<table class="ledger-form ledger-floor-tbl">${ledgerCols([14, 14, 28, 26, 18])}
    <thead>
      <tr><th colspan="5" class="ledger-block-head">건축물 현황</th></tr>
      <tr><th>구분</th><th>층별</th><th>구조</th><th>용도</th><th>면적(㎡)</th></tr>
    </thead>
    <tbody>${fullBody}</tbody>
  </table>`;
}

function ledgerOwnerStatusTableHtml(p) {
  /* [2027.01.02.1] .88 4번 — 공식 [별지 제1호서식] 1쪽 `소유자 현황` 칸 구조 그대로:
     성명(명칭)/주민(법인)등록번호(부동산등기용등록번호) | 주소 | 소유권 지분 | 변동일/변동원인 4칸.
     · 성명·등록번호·주소는 개인정보라 값 대신 제외 안내만 둔다(칸 구조는 원본 그대로).
     · 토지 소유정보(p.landOwnership)의 소유구분·공유인수는 토지대장 값이라 건축물대장에 붙이지 않는다(오연결 제거). */
  const none = ledgerNone();
  /* [2027.01.02.6] .93 5번 — 공식 발급본 열 비율(성명 31 · 주소 38 · 소유권 지분 12 · 변동일 19) */
  const cols = [31, 38, 12, 19];
  const head = `<thead>
      <tr><th colspan="4" class="ledger-block-head">소유자 현황</th></tr>
      <tr>
        <th>성명(명칭)<div class="ledger-cell-sub">주민(법인)등록번호<br>(부동산등기용등록번호)</div></th>
        <th>주소</th>
        <th>소유권 지분</th>
        <th>변동일<br>변동원인</th>
      </tr>
    </thead>`;
  const notice = `<tr><td colspan="4" class="ledger-none-cell">소유자 현황(성명·등록번호·주소)은 개인정보라 표시하지 않습니다 — 세움터·등기부 원본 확인</td></tr>`;
  const blank4 = i => `<tr>${`<td class="ledger-blank">&nbsp;</td>`.repeat(4)}</tr>`;
  const rows = notice + blank4() + blank4() + blank4();
  return `<table class="ledger-form ledger-ownerh-tbl">${ledgerCols(cols)}
    ${head}
    <tbody>${rows}</tbody>
  </table>`;
}

function ledgerBldCtx(p) {
  const hasB = !!(p && p.building && typeof p.building === "object");
  const b = hasB ? p.building : {};
  const pos = v => { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; };
  const z = ledgerZonesInfo(p);
  const zp = ledgerZoneParts(z);
  /* [2027.01.01.21] .87 5번 — 건축HUB 기본개요(지역·지구·구역)를 토지이음 값이 빈 칸일 때 보완 */
  const hb = (p && p._bldHubBasis) || null;
  if (hb) {
    if (!zp.region && hb.jiyuk) zp.region = String(hb.jiyuk).trim();
    if (!zp.district && hb.jigu) zp.district = String(hb.jigu).trim();
    if (!zp.guguk && hb.guyuk) zp.guguk = String(hb.guyuk).trim();
  }
  const pp = (p && p.exclusiveParts) || null;
  const roomCnt = pp ? (Number(pp.room_count) || (Array.isArray(pp.rooms) ? pp.rooms.length : 0)) || 0 : 0;
  const hhld = hasB ? pos(b.hhld_cnt) : 0;
  const ho = hasB ? pos(b.ho_cnt) : 0;
  const fmly = hasB ? pos(b.fmly_cnt) : 0;
  const collective = ledgerBldIsCollective(p);
  const mainUse = (hasB && b.main_purps ? String(b.main_purps).trim() : "") || String((p && p.bldgUse) || "").trim();
  const cntParts = [];
  if (ho > 0) cntParts.push(`호수 ${ledgerComma(ho)}`);
  if (hhld > 0) cntParts.push(`${(/공동주택|아파트/.test(mainUse) || collective) ? "세대" : "가구"} ${ledgerComma(hhld)}`);
  if (fmly > 0) cntParts.push(`세대 ${ledgerComma(fmly)}`);
  if (roomCnt > 0 && !cntParts.length) cntParts.push(`${ledgerComma(roomCnt)}호`);
  const grnd = hasB ? pos(b.grnd_flr) : 0;
  const ugrnd = hasB ? pos(b.ugrnd_flr) : 0;
  let floorTxt = "";
  if (grnd > 0 || ugrnd > 0) floorTxt = `지하: ${ugrnd}층, 지상: ${grnd}층`;
  else if (p && p.floors && p.floors !== "-") floorTxt = String(p.floors);
  const pkParts = hasB ? [pos(b.indr_mech) + pos(b.oudr_mech) + pos(b.indr_auto) + pos(b.oudr_auto), pos(b.tot_pkng)] : [0, 0];
  const parking = pkParts[1] || pkParts[0];
  const etcStrct = (hasB && b.etc_strct) ? String(b.etc_strct).trim() : "";
  const etcPurps = (hasB && b.etc_purps) ? String(b.etc_purps).trim() : "";
  const roofParts = hasB ? [b.roof, b.etc_roof].map(v => String(v || "").trim()).filter((v, i, a) => v && a.indexOf(v) === i) : [];
  const atchCnt = hasB ? pos(b.atch_bld_cnt) : 0;
  const atchArea = hasB ? pos(b.atch_bld_area) : 0;
  return {
    hasB: hasB,
    b: b,
    collective: collective,
    pnu: String((p && p.pnu) || "").trim(),
    jibunNo: ledgerJibunNo(p),
    platPlc: (hasB && b.plat_plc) ? String(b.plat_plc).trim() : String((p && p.jibun) || "-"),
    roadAddr: (hasB && b.new_plat_plc) ? String(b.new_plat_plc).trim() : (ledgerRoadText(p) || ""),
    bldName: (hasB && b.bld_nm) ? String(b.bld_nm).trim() : "",
    bldgId: (hasB && (b.mgm_id || b.mgmBldrgstPk)) ? String(b.mgm_id || b.mgmBldrgstPk).trim() : "",
    cntTxt: cntParts.join(" / "),
    plat: pos(hasB ? b.plat_area : 0) || pos(p && p.landSqm),
    arch: pos(hasB ? b.arch_area : 0),
    tot: pos(hasB ? b.tot_area : 0) || pos(p && p.bldgSqm),
    vlRatArea: pos(hasB ? b.vl_rat_area : 0),
    bcr: hasB ? pos(b.bc_rat) : 0,
    far: hasB ? pos(b.vl_rat) : 0,
    heit: hasB ? pos(b.heit) : 0,
    roofTxt: roofParts.join(" · "),
    atchTxt: atchCnt > 0 ? `${ledgerComma(atchCnt)}동${atchArea > 0 ? ` · ${ledgerNum(atchArea)}㎡` : ""}` : "",
    strct: (hasB && b.strct) ? String(b.strct).trim() : "",
    etcStrct: etcStrct && etcStrct !== ((hasB && b.strct) ? String(b.strct).trim() : "") ? etcStrct : "",
    mainUse: mainUse,
    etcPurps: etcPurps && etcPurps !== mainUse ? etcPurps : "",
    floorTxt: floorTxt,
    aprTxt: ledgerYmdDot(hasB ? b.use_apr_day : ""),
    pmsTxt: ledgerYmdDot(hasB ? b.pms_day : ""),
    stcnsTxt: ledgerYmdDot(hasB ? b.stcns_day : ""),
    pmsnoGb: (hasB && b.pmsno_gb) ? String(b.pmsno_gb).trim() : "",
    pmsnoKik: (hasB && b.pmsno_kik) ? String(b.pmsno_kik).trim() : "",
    parking: parking,
    park: {
      indr_auto: pos(hasB ? b.indr_auto : 0), indr_auto_area: pos(hasB ? b.indr_auto_area : 0),
      oudr_auto: pos(hasB ? b.oudr_auto : 0), oudr_auto_area: pos(hasB ? b.oudr_auto_area : 0),
      indr_mech: pos(hasB ? b.indr_mech : 0), indr_mech_area: pos(hasB ? b.indr_mech_area : 0),
      oudr_mech: pos(hasB ? b.oudr_mech : 0), oudr_mech_area: pos(hasB ? b.oudr_mech_area : 0),
    },
    rideElvt: hasB ? pos(b.ride_elvt) : 0,
    emgenElvt: hasB ? pos(b.emgen_elvt) : 0,
    rserthqk: (hasB && b.rserthqk_dsgn) ? String(b.rserthqk_dsgn).trim() : "",
    rserthqkAblty: (hasB && b.rserthqk_ablty) ? String(b.rserthqk_ablty).trim() : "",
    engrGrade: (hasB && b.engr_grade) ? String(b.engr_grade).trim() : "",
    engrRat: hasB ? pos(b.engr_rat) : 0,
    engrEpi: hasB ? pos(b.engr_epi) : 0,
    gnGrade: (hasB && b.gn_bld_grade) ? String(b.gn_bld_grade).trim() : "",
    gnCert: hasB ? pos(b.gn_bld_cert) : 0,
    itgGrade: (hasB && b.itg_bld_grade) ? String(b.itg_bld_grade).trim() : "",
    itgCert: hasB ? pos(b.itg_bld_cert) : 0,
    zp: zp
  };
}

function ledgerBldPage1Html(p, ctx) {
  /* [2027.01.02.4] .91 3번 — 공식 서식처럼 왼쪽 법령 + 오른쪽 `(2쪽 중 제1쪽)` (현황도 제외 2쪽 구성) */
  const lawText = `■ 건축물대장의 기재 및 관리 등에 관한 규칙 [별지 제${ctx.collective ? 3 : 1}호서식] <개정 2023. 8. 1.>`;
  const docTitle = ctx.collective ? "집합건축물대장(표제부, 갑)" : "일반건축물대장(갑)";
  const none = ledgerNone();
  const nameVal = ctx.bldName ? escapeHtml(ctx.bldName) : none;
  const hhldVal = ctx.cntTxt ? escapeHtml(ctx.cntTxt) : none;
  const roadVal = ctx.roadAddr ? escapeHtml(ctx.roadAddr) : none;
  const strctVal = ctx.strct ? `${escapeHtml(ctx.strct)}${ctx.etcStrct ? `<div class="ledger-cell-sub">${escapeHtml(ctx.etcStrct)}</div>` : ""}` : none;
  const mainVal = ctx.mainUse ? `${escapeHtml(ctx.mainUse)}${ctx.etcPurps ? `<div class="ledger-cell-sub">${escapeHtml(ctx.etcPurps)}</div>` : ""}` : none;
  const floorVal = ctx.floorTxt ? escapeHtml(ctx.floorTxt) : none;
  const regionVal = ctx.zp.region ? escapeHtml(ctx.zp.region) : none;
  const districtVal = ctx.zp.district ? escapeHtml(ctx.zp.district) : none;
  const gugukVal = ctx.zp.guguk ? escapeHtml(ctx.zp.guguk) : none;

  const fr = ledgerFloorRows(p);
  const all = fr.rows || [];
  const cap = ctx.collective ? 18 : 11;
  const shown = all.slice(0, cap);
  const dongNote = (fr.dongName && fr.dongName !== "전체 동") ? ` · 대상 동: ${escapeHtml(fr.dongName)}` : "";
  const moreNote = all.length > cap ? `<div class="ledger-mini-note">※ 외 ${all.length - cap}건의 층별 현황은 생략했습니다${dongNote}<br>— 건물 탭의 층별 현황에서 전체를 확인할 수 있습니다.</div>` : "";
  /* [2027.01.01.21] .87 5번 — 어두운 요약 표 삭제 · 동 선택 탭으로 그 동 대장 서식을 그대로 본다 */
  let hubMultiNote = "";
  if (p && p._bldHub) {
    if (p._bldHubCollective) {
      hubMultiNote = `<div class="ledger-mini-note" id="ledgerBldHubMultiNote">※ 집합건축물대장(표제부, 갑) — 위 동 선택에서 동을 바꾸면 그 동 표제부 대장을 그대로 볼 수 있습니다.</div>`;
    } else {
      const _mains = (Array.isArray(p._bldHub.titles) ? p._bldHub.titles : []).filter(t => !/부속/.test(String(t.main_atch || "")))
        .sort((a, b) => (Number(b.tot_area) || 0) - (Number(a.tot_area) || 0));
      if (_mains.length > 1) {
        hubMultiNote = `<div class="ledger-mini-note" id="ledgerBldHubMultiNote">※ 다동 건물(${_mains.length}동) — 위 동 선택에서 동을 바꾸면 그 동 표제부 대장을 그대로 볼 수 있습니다.</div>`;
      }
    }
  }
  let bottom = "";
  if (ctx.collective) {
    const half = Math.ceil(shown.length / 2);
    bottom = `<div class="ledger-bld-split ledger-bld-split-2">
      <div>${ledgerFloorTableHtml(shown.slice(0, half), 9)}</div>
      <div>${ledgerFloorTableHtml(shown.slice(half), 9, shown.length > 0)}</div>
    </div>`;
  } else {
    bottom = `<div class="ledger-bld-split">
      <div>${ledgerFloorTableHtml(shown, 11)}</div>
      <div>${ledgerOwnerStatusTableHtml(p)}</div>
    </div>`;
  }

  return `<div class="ledger-sheet ledger-bldg" id="ledgerSheet" data-ledger-kind="building" data-ledger-form="${ctx.collective ? 3 : 1}" data-ledger-page="1">
    ${ledgerWatermarkHtml()}
    ${ledgerDocTopHtml(lawText, "(2쪽 중 제1쪽)")}
    <h2 class="ledger-doc-title">${docTitle}</h2>${hubMultiNote}
    <!-- [2027.01.02.6] .93 5번 — 공식 발급본(별지 제1호서식 1쪽) 칸 폭 비율 1:1(120칸 격자) · 값 칸은 한 줄(nowrap) -->
    <table class="ledger-form ledger-bld-head">${ledgerColsN(120)}
      <tbody>
        ${ledgerFormRow([["th", 5, "건물ID"], ["td", 30, ctx.bldgId ? `<span class="ledger-mono">${escapeHtml(ctx.bldgId)}</span>` : none], ["th", 7, "고유번호"], ["td", 30, `<span class="ledger-mono">${ctx.pnu ? escapeHtml(ctx.pnu) : none}</span>`, "ledger-bld-valueno"], ["th", 4, "명칭"], ["td", 20, nameVal], ["th", 13, "호수/가구수/세대수"], ["td", 11, hhldVal]])}
        ${ledgerFormRow([["th", 7, "대지위치"], ["td", 41, escapeHtml(ctx.platPlc)], ["th", 4, "지번"], ["td", 20, `<span class="ledger-nowrap">${escapeHtml(ctx.jibunNo)}</span>`], ["th", 7, "도로명주소"], ["td", 41, roadVal]])}
        ${ledgerFormRow([["th", 10, "※대지면적"], ["td", 12, ledgerAreaVal(ctx.plat)], ["th", 5, "연면적"], ["td", 21, ledgerAreaVal(ctx.tot)], ["th", 5, "※지역"], ["td", 19, regionVal], ["th", 5, "※지구"], ["td", 19, districtVal], ["th", 5, "※구역"], ["td", 19, gugukVal]])}
        ${ledgerFormRow([["th", 10, "건축면적"], ["td", 12, ledgerAreaVal(ctx.arch)], ["th", 14, "용적률 산정용 연면적"], ["td", 12, ledgerAreaVal(ctx.vlRatArea)], ["th", 5, "주구조"], ["td", 19, strctVal], ["th", 5, "주용도"], ["td", 19, mainVal], ["th", 5, "층수"], ["td", 19, `<span class="ledger-nowrap">${floorVal}</span>`]])}
        ${ledgerFormRow([["th", 10, "※건폐율"], ["td", 10, ledgerPctVal(ctx.bcr)], ["th", 10, "※용적률"], ["td", 14, ledgerPctVal(ctx.far)], ["th", 5, "높이"], ["td", 15, ledgerTypedVal(ctx.heit, "m")], ["th", 5, "지붕"], ["td", 17, ctx.roofTxt ? escapeHtml(ctx.roofTxt) : none], ["th", 10, "부속건축물"], ["td", 24, ctx.atchTxt ? `<span class="ledger-nowrap">${escapeHtml(ctx.atchTxt)}</span>` : none]])}
        ${ledgerFormRow([["th", 11, "※조경면적"], ["td", 11, none], ["th", 15, "※공개 공지·공간 면적"], ["td", 13, none], ["th", 12, "※건축선 후퇴면적"], ["td", 12, none], ["th", 14, "※건축선 후퇴거리"], ["td", 32, none]])}
      </tbody>
    </table>
    ${bottom}
    ${moreNote}
    <div class="ledger-bld-foot-row"><span class="ledger-form-note">※ 표시 항목은 총괄표제부가 있는 경우에는 적지 않을 수 있습니다.</span><span class="ledger-paper-size">297㎜×210㎜[백상지 80g/㎡]</span></div>
  </div>`;
}

function ledgerBldPage2Html(p, ctx) {
  /* [2027.01.02.4] .91 3번 — 공식 [별지 제1호·제3호서식] 2쪽 배치 1:1 재구성
     · 상단 법령 표기(2쪽은 개정일 없음) + 오른쪽 `(2쪽 중 제2쪽)` 바로 아래 `대지위치` 표(3줄)
     · 가운데 4칸: 건축관계자 | ※주차장 | 승강기 + ※하수처리시설·※급수설비(저수조) | 인허가 시기
     · 아래 3칸: ※건축물 인증 현황 | 건축물 구조 현황 | 건축물 관리 현황 → 변동사항 */
  const formNo = ctx.collective ? 3 : 1;
  const lawText = `■ 건축물대장의 기재 및 관리 등에 관한 규칙 [별지 제${formNo}호서식]`;
  const none = ledgerNone();
  const nameVal = ctx.bldName ? escapeHtml(ctx.bldName) : none;
  const hhldVal = ctx.cntTxt ? escapeHtml(ctx.cntTxt) : none;
  const roadVal = ctx.roadAddr ? escapeHtml(ctx.roadAddr) : none;

  const relRows = ["건축주", "설계자", "공사감리자", "공사시공자<br>(현장관리인)"].map(g =>
    `<tr><td class="ledger-rh">${g}</td><td>${none}</td><td>${none}</td></tr>`).join("");
  /* [2027.01.02.6] .93 5번 — 공식 발급본 ※주차장 칸: 자주식·기계식·전기차 × 옥내·옥외·인근·면제.
     칸 비율 [15, 26, 19.7, 19.7, 19.6] — 윈도우 바탕체에서 `1,388 대` 같은 옥내 숫자가 칸 밖으로 넘치지 않게 옥내 칸을 넓힘(값 칸은 여유 있음).
     각 칸은 `숫자 대` / `숫자 ㎡` 두 줄 배치(값이 없으면 발급본처럼 `대` · `㎡` 자리표시). 요약줄(`주차대수 0대`)은 삭제. */
  const pkPh = `<div class="ledger-pk-ph">대</div><div class="ledger-pk-ph">㎡</div>`;
  const pkCell = (cnt, area) => {
    const c = Number(cnt) || 0, a = Number(area) || 0;
    if (!(c > 0) && !(a > 0)) return pkPh;
    return `<div class="ledger-pk-num">${c > 0 ? ledgerComma(c) : "-"}<span class="ledger-unit"> 대</span></div>` +
      `<div class="ledger-pk-area">${a > 0 ? ledgerNum(a) : "-"}<span class="ledger-unit"> ㎡</span></div>`;
  };
  const pk = ctx.park || {};
  const parkRows =
    `<tr><td class="ledger-rh">자주식</td><td class="ledger-pk-cell">${pkCell(pk.indr_auto || 0, pk.indr_auto_area || 0)}</td><td class="ledger-pk-cell">${pkCell(pk.oudr_auto || 0, pk.oudr_auto_area || 0)}</td><td class="ledger-pk-cell">${pkPh}</td><td class="ledger-pk-cell ledger-pk-exempt" rowspan="3">대</td></tr>` +
    `<tr><td class="ledger-rh">기계식</td><td class="ledger-pk-cell">${pkCell(pk.indr_mech || 0, pk.indr_mech_area || 0)}</td><td class="ledger-pk-cell">${pkCell(pk.oudr_mech || 0, pk.oudr_mech_area || 0)}</td><td class="ledger-pk-cell">${pkPh}</td></tr>` +
    `<tr><td class="ledger-rh">전기차</td><td class="ledger-pk-cell">${pkPh}</td><td class="ledger-pk-cell">${pkPh}</td><td class="ledger-pk-cell">${pkPh}</td></tr>`;
  const permitGb = [ctx.pmsnoGb, ctx.pmsnoKik].filter(Boolean).join(" · ");
  const pmsCell = ctx.pmsTxt ? `${escapeHtml(ctx.pmsTxt)}${permitGb ? `<div class="ledger-cell-sub">${escapeHtml(permitGb)}</div>` : ""}` : (permitGb ? escapeHtml(permitGb) : none);
  const certParts = [];
  if (ctx.engrGrade) certParts.push(`에너지효율등급 ${ctx.engrGrade}`);
  if (ctx.engrEpi > 0) certParts.push(`에너지절감률 ${ctx.engrEpi}%`);
  if (ctx.engrRat > 0) certParts.push(`에너지성능지표 ${ctx.engrRat}점`);
  if (ctx.gnGrade) certParts.push(`녹색건축 ${ctx.gnGrade}`);
  if (ctx.gnCert > 0) certParts.push(`녹색건축 인증번호 ${ledgerComma(ctx.gnCert)}`);
  if (ctx.itgGrade) certParts.push(`지능형건축물 ${ctx.itgGrade}`);
  if (ctx.itgCert > 0) certParts.push(`지능형 인증번호 ${ledgerComma(ctx.itgCert)}`);
  const certTxt = certParts.join(" · ");
  const rqVal = ctx.rserthqk === "1" ? "적용" : (ctx.rserthqk === "0" ? "미적용" : none);
  const elvtCell = n => `<span class="ledger-val">${ledgerComma(n)}<span class="ledger-unit"> 대</span></span>`;
  const certRow = (c1, c2, c3) => `<tr><td>${c1}</td><td>${c2}</td><td>${c3}</td></tr>`;
  const certBody = certTxt
    ? certRow(escapeHtml(certTxt), none, none) + certRow("&nbsp;", "&nbsp;", "&nbsp;") + certRow("&nbsp;", "&nbsp;", "&nbsp;")
    : certRow("&nbsp;", "&nbsp;", "&nbsp;") + certRow("&nbsp;", "&nbsp;", "&nbsp;") + certRow("&nbsp;", "&nbsp;", "&nbsp;");

  return `<div class="ledger-sheet ledger-bldg" data-ledger-kind="building" data-ledger-form="${formNo}" data-ledger-page="2">
    ${ledgerWatermarkHtml()}
    ${ledgerDocTopHtml(lawText, "(2쪽 중 제2쪽)")}
    <!-- [2027.01.02.1] .88 4번 — 2쪽에 중복된 대장 제목(일반건축물대장(갑) 등) 삭제(공식 2쪽에는 제목 없음) -->
    <!-- [2027.01.02.6] .93 5번 — 공식 발급본 열 비율(120칸) · 머리글 한 줄(nowrap) -->
    <table class="ledger-form ledger-bld-head ledger-p2-head">${ledgerColsN(120)}
      <tbody>
        ${ledgerFormRow([["th", 7, "대지위치"], ["td", 45, escapeHtml(ctx.platPlc)], ["th", 5, "명칭"], ["td", 23, nameVal], ["th", 13, "호수/가구수/세대수"], ["td", 27, hhldVal]])}
        ${ledgerFormRow([["th", 4, "지번"], ["td", 11, `<span class="ledger-nowrap">${escapeHtml(ctx.jibunNo)}</span>`], ["th", 11, "지번 관련 주소"], ["td", 33, none], ["th", 8, "도로명주소"], ["td", 53, roadVal]])}
        ${ledgerFormRow([["td", 65, "&nbsp;"], ["th", 14, "도로명주소 관련 주소"], ["td", 41, "&nbsp;"]])}
      </tbody>
    </table>

    <div class="ledger-bld-p2-mid">
      <table class="ledger-form ledger-rel-tbl">${ledgerCols([22, 46, 32])}
        <thead>
          <tr><th colspan="3" class="ledger-block-head">건축관계자</th></tr>
          <tr><th>구분</th><th>성명 또는 명칭</th><th>면허(등록)번호</th></tr>
        </thead>
        <tbody>${relRows}</tbody>
      </table>
      <table class="ledger-form ledger-park-tbl">${ledgerCols([15, 26, 19.7, 19.7, 19.6])}
        <thead>
          <tr><th colspan="5" class="ledger-block-head">※주차장</th></tr>
          <tr><th>구분</th><th>옥내</th><th>옥외</th><th>인근</th><th>면제</th></tr>
        </thead>
        <tbody>${parkRows}</tbody>
      </table>
      <div class="ledger-p2-elev">
        <table class="ledger-form ledger-elev-tbl">${ledgerCols([24, 26, 24, 26])}
          <thead>
            <tr><th colspan="4" class="ledger-block-head">승강기</th></tr>
            <tr><th>승용</th><td>${elvtCell(ctx.rideElvt)}</td><th>비상용</th><td>${elvtCell(ctx.emgenElvt)}</td></tr>
          </thead>
        </table>
        <div class="ledger-p2-util">
          <table class="ledger-form ledger-sewage-tbl">${ledgerCols([34, 66])}
            <thead><tr><th colspan="2" class="ledger-block-head">※하수처리시설</th></tr></thead>
            <tbody>
              <tr><td class="ledger-rh">형식</td><td>${none}</td></tr>
              <tr><td class="ledger-rh">용량</td><td>${none}</td></tr>
            </tbody>
          </table>
          <table class="ledger-form ledger-water-tbl">${ledgerCols([27, 73])}
            <thead>
              <tr><th colspan="2" class="ledger-block-head">※급수설비(저수조)</th></tr>
              <tr><th>구분</th><th>수량 및 총 용량<br>(개 / ㎥)</th></tr>
            </thead>
            <tbody>
              <tr><td class="ledger-rh">지상</td><td>${none}</td></tr>
              <tr><td class="ledger-rh">지하</td><td>${none}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <table class="ledger-form ledger-permit-tbl">${ledgerCols([42, 58])}
        <thead><tr><th colspan="2" class="ledger-block-head">인허가 시기</th></tr></thead>
        <tbody>
          <tr><td class="ledger-rh">허가일</td><td class="ledger-nowrap">${pmsCell}</td></tr>
          <tr><td class="ledger-rh">착공일</td><td class="ledger-nowrap">${ctx.stcnsTxt ? escapeHtml(ctx.stcnsTxt) : none}</td></tr>
          <tr><td class="ledger-rh">사용승인일</td><td class="ledger-nowrap">${ctx.aprTxt ? escapeHtml(ctx.aprTxt) : none}</td></tr>
        </tbody>
      </table>
    </div>

    <div class="ledger-bld-p2-cert">
      <table class="ledger-form ledger-cert-tbl">${ledgerCols([34, 24, 42])}
        <thead>
          <tr><th colspan="3" class="ledger-block-head">※건축물 인증 현황</th></tr>
          <tr><th>인증명</th><th>유효기간</th><th>성능</th></tr>
        </thead>
        <tbody>${certBody}</tbody>
      </table>
      <table class="ledger-form ledger-struct-tbl">${ledgerCols([50, 50])}
        <thead><tr><th colspan="2" class="ledger-block-head">건축물 구조 현황</th></tr></thead>
        <tbody>
          <tr><td>내진설계 적용 여부 <span class="ledger-inline-val">${rqVal}</span></td><td>내진능력 <span class="ledger-inline-val">${ctx.rserthqkAblty ? escapeHtml(ctx.rserthqkAblty) : none}</span></td></tr>
          <tr><td>특수구조 건축물<br>[해당(유형: &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;), 미해당]</td><td>지하수위 <span class="ledger-unit-r">G.L &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; m</span></td></tr>
          <tr><td>기초형식: [ &nbsp; ] 지내력기초( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; t/㎡)<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[ &nbsp; ] 파일기초</td><td>구조설계해석법: [ &nbsp; ] 등가정적해석법<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[ &nbsp; ] 동적해석법</td></tr>
        </tbody>
      </table>
      <table class="ledger-form ledger-mgmt-tbl">${ledgerCols([50, 50])}
        <thead><tr><th colspan="2" class="ledger-block-head">건축물 관리 현황</th></tr></thead>
        <tbody>
          <tr><td colspan="2">관리계획 수립 여부<br><span class="ledger-unit-r">(해당, 미해당)</span></td></tr>
          <tr><th colspan="2">건축물 관리점검 현황</th></tr>
          <tr><th>종류</th><th>점검유효기간</th></tr>
          <tr><td>${none}</td><td>${none}</td></tr>
        </tbody>
      </table>
    </div>

    <table class="ledger-form ledger-change-tbl">${ledgerCols([11, 29, 11, 33, 16])}
      <tbody>
        <tr><th colspan="5" class="ledger-block-head">변동사항</th></tr>
        <tr><th>변동일</th><th>변동내용 및 원인</th><th>변동일</th><th>변동내용 및 원인</th><th>그 밖의 기재사항</th></tr>
        <tr class="ledger-change-body"><td>${none}</td><td>${none}</td><td>${none}</td><td>${none}</td><td>${none}</td></tr>
      </tbody>
    </table>
    <div class="ledger-form-note">※ 표시 항목은 총괄표제부가 있는 경우에는 적지 않을 수 있습니다.</div>
    ${ledgerPaperSizeHtml("297㎜×210㎜[백상지 80g/㎡]")}
    ${ledgerFootHtml()}
  </div>`;
}
/* ══════════════════════════════════════════════════════════════════════
 * [2027.01.01.20] .86 3번 — 건축물대장 보기 팝업 · 건축HUB 실제 원본 직결
 *   · 사용자가 `건축물대장 보기`를 눌렀을 때만 /api/ledger_building 을 호출한다(일반 필지 첫 조회 흐름·속도는 그대로).
 *   · 서버(building_api._ledger_building_info)가 건축HUB 표제부(다동 전체)·총괄표제부·층별개요·전유부·
 *     건축 인허가 이력을 병렬 조회 + 30일 장기 캐시로 돌려준다(소유자 성명·지분 등 개인정보 없음).
 *   · 실패·빈 응답이면 기존 핀테이트·조회값(대체 자료)으로 자동 폴백하고 팝업 하단에 출처를 정직하게 적는다.
 * ══════════════════════════════════════════════════════════════════════ */
const LEDGER_BLDHUB_SOURCE = "국토교통부 건축HUB 원본";
const LEDGER_BLDHUB_FALLBACK = "대체 자료";
let ledgerBldHubSeq = 0;
/* [2027.01.02.6] .93 3번 — 토지대장 보기: 클릭 즉시 팝업 + 로딩을 먼저 띄우고, 응답이 오면 본문 교체.
   두 번째 클릭·다른 필지 이동·팝업 닫기 뒤 늦게 온 응답이 덮어쓰지 않도록 시퀀스로 가드한다. */
let ledgerLandSeq = 0;

function ledgerLandLoadingHtml() {
  return `<div class="ledger-loading" id="ledgerLandLoading" role="status"><span class="ledger-loading-spin" aria-hidden="true"></span>토지대장을 불러오는 중…</div>`;
}

function ledgerBldHubLoadingHtml() {
  return `<div class="ledger-loading" id="ledgerBldHubLoading" role="status"><span class="ledger-loading-spin" aria-hidden="true"></span>건축HUB 원본 건축물대장을 불러오는 중…</div>`;
}

async function fetchLedgerBuildingBldHub(pnu) {
  if (!pnu || !/^\d{19}$/.test(String(pnu))) return null;
  const ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) {} }, 15000) : null;
  try {
    const res = await fetch("/api/ledger_building?pnu=" + encodeURIComponent(pnu), {
      credentials: "same-origin", cache: "no-store", signal: ctl ? ctl.signal : undefined
    });
    if (!res.ok) return null;
    const j = await res.json();
    return (j && j.ok) ? j : null;
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function ledgerBldHubRecap(bhub) {
  return (bhub && Array.isArray(bhub.recap) && bhub.recap.length) ? bhub.recap[0] : null;
}

/* [2027.01.01.21] .87 5번 — 건축물대장 동 이름 표기(단일 헬퍼): 숫자 동은 '101동', 이름은 그대로 */
function ledgerBldHubDongLabel(t) {
  const d = String((t && (t.dong || t.dongNm)) || "").replace(/\s+/g, "");
  if (d) {
    if (d.endsWith("동") || d.endsWith("관") || d.indexOf("건축물") >= 0) return d;
    if (/^\d+$/.test(d) || /^\d+호$/.test(d)) return d + "동";
    return d;
  }
  return /부속/.test(String((t && t.main_atch) || "")) ? "부속건축물" : "본관";
}

function ledgerBldHubPrimary(bhub) {
  const ts = (bhub && Array.isArray(bhub.titles)) ? bhub.titles : [];
  const mains = ts.filter(t => !/부속/.test(String(t.main_atch || "")));
  const byArea = mains.slice().sort((a, b) => (Number(b.tot_area) || 0) - (Number(a.tot_area) || 0));
  return { titles: ts, mains: mains, primary: byArea[0] || ts[0] || {}, recap: ledgerBldHubRecap(bhub) };
}

/* [2027.01.01.21] .87 5번 — 동 선택 목록 단일 출처: 숫자 동(101동…) 오름차순 → 이름순 → 부속건축물 */
function ledgerBldDongList(bhub) {
  const ts = (bhub && Array.isArray(bhub.titles)) ? bhub.titles : [];
  const arr = ts.map((t, i) => ({ key: String(i), idx: i, name: ledgerBldHubDongLabel(t), title: t }));
  const rank = n => {
    const s = String(n || "");
    const m = /^(\d+)/.exec(s);
    if (m) return [0, Number(m[1]), s];
    if (/부속/.test(s)) return [2, 0, s];
    return [1, 0, s];
  };
  arr.sort((a, b) => {
    const ra = rank(a.name), rb = rank(b.name);
    return (ra[0] - rb[0]) || (ra[1] - rb[1]) || ra[2].localeCompare(rb[2], "ko");
  });
  return arr;
}

function ledgerBldHubFloorRowsOf(bhub, dongName) {
  const by = (bhub && bhub.floors_by_dong && typeof bhub.floors_by_dong === "object") ? bhub.floors_by_dong : {};
  if (dongName && Array.isArray(by[dongName])) return by[dongName];
  return [];
}

function ledgerBldHubAllFloorRows(bhub) {
  const by = (bhub && bhub.floors_by_dong && typeof bhub.floors_by_dong === "object") ? bhub.floors_by_dong : {};
  const names = Object.keys(by);
  const key = nm => { const m = String(nm).match(/^(\d+)/); return m ? Number(m[1]) : 99999; };
  names.sort((a, b) => (key(a) - key(b)) || String(a).localeCompare(String(b), "ko"));
  const out = [];
  names.forEach(dong => (by[dong] || []).forEach(f => out.push(Object.assign({}, f, { _dong: dong }))));
  return out;
}

/* [2027.01.01.21] .87 5번 — 선택한 동(또는 총괄표제부) 하나의 원본 건축HUB 값 → 기존 법정 서식 입력 모양으로 채운다. */
function ledgerApplyBldHubTitle(p, bhub, title, opts) {
  opts = opts || {};
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  const t = title || {};
  const collective = !!opts.collective;
  const b = {
    bld_nm: String(t.bld_nm || "").trim(),
    mgm_id: String(t.mgm_id || "").trim(),
    plat_plc: String(t.plat_plc || "").trim(),
    new_plat_plc: String(t.new_plat_plc || "").trim(),
    plat_area: num(t.plat_area), arch_area: num(t.arch_area), tot_area: num(t.tot_area),
    vl_rat_area: num(t.vl_rat_area), bc_rat: num(t.bc_rat), vl_rat: num(t.vl_rat),
    strct: String(t.strct || "").trim(), etc_strct: String(t.etc_strct || "").trim(),
    main_purps: String(t.main_purps || "").trim(), etc_purps: String(t.etc_purps || "").trim(),
    grnd_flr: num(t.grnd_flr), ugrnd_flr: num(t.ugrnd_flr),
    hhld_cnt: num(t.hhld_cnt), ho_cnt: num(t.ho_cnt), fmly_cnt: num(t.fmly_cnt),
    tot_pkng: num(t.tot_pkng),
    indr_mech: num(t.indr_mech), indr_mech_area: num(t.indr_mech_area),
    oudr_mech: num(t.oudr_mech), oudr_mech_area: num(t.oudr_mech_area),
    indr_auto: num(t.indr_auto), indr_auto_area: num(t.indr_auto_area),
    oudr_auto: num(t.oudr_auto), oudr_auto_area: num(t.oudr_auto_area),
    use_apr_day: String(t.use_apr_day || "").trim(), pms_day: String(t.pms_day || "").trim(),
    stcns_day: String(t.stcns_day || "").trim(), pmsno_gb: String(t.pmsno_gb || "").trim(),
    pmsno_kik: String(t.pmsno_kik || "").trim(),
    heit: num(t.heit), roof: String(t.roof || "").trim(), etc_roof: String(t.etc_roof || "").trim(),
    atch_bld_cnt: num(t.atch_bld_cnt), atch_bld_area: num(t.atch_bld_area),
    ride_elvt: num(t.ride_elvt), emgen_elvt: num(t.emgen_elvt),
    crtn_day: String(t.crtn_day || "").trim(),
    rserthqk_dsgn: String(t.rserthqk_dsgn || "").trim(), rserthqk_ablty: String(t.rserthqk_ablty || "").trim(),
    engr_grade: String(t.engr_grade || "").trim(), engr_rat: num(t.engr_rat), engr_epi: num(t.engr_epi),
    gn_bld_grade: String(t.gn_bld_grade || "").trim(), gn_bld_cert: num(t.gn_bld_cert),
    itg_bld_grade: String(t.itg_bld_grade || "").trim(), itg_bld_cert: num(t.itg_bld_cert),
  };
  b.parking_cnt = b.tot_pkng || (b.indr_mech + b.oudr_mech + b.indr_auto + b.oudr_auto);
  const floorKey = opts.floorKey || "__all__";
  const fRows = Array.isArray(opts.floorRows) ? opts.floorRows : [];
  return Object.assign({}, p, {
    building: b,
    dongData: fRows.length ? { available: true, floors_by_dong: { [floorKey]: fRows }, dongs: [], note: "건축HUB 층별개요 원본" } : null,
    _forceFloorDong: floorKey,
    _bldHub: bhub,
    _bldHubCollective: collective,
    _bldHubDongName: opts.dongName || "",
    _bldHubBasis: (bhub && bhub.basis && (bhub.basis.jiyuk || bhub.basis.jigu || bhub.basis.guyuk)) ? bhub.basis : null,
  });
}

/* [2027.01.01.21] .87 5번 — 법정 서식 바로 위 동 선택: 2~4동은 탭 [A동] · [B동], 그보다 많으면(1041 17동 등) 드롭다운 */
function ledgerBldDongBarHtml(state) {
  if (!state || !state.dongs || state.dongs.length <= 1) return "";   /* [2027.01.02.1] .88 4번 — 1동짜리 단일 건물은 [본관] 탭 숨김 */
  const cur = state.sel;
  if (state.dongs.length <= 4 && !state.hasRecap) {
    const btns = state.dongs.map(d =>
      `<button type="button" role="tab" aria-selected="${cur === d.key ? "true" : "false"}" class="ledger-dong-tab${cur === d.key ? " on" : ""}" data-ledger-blddong="${escapeHtml(d.key)}">${escapeHtml(d.name)}</button>`).join("");
    return `<div class="ledger-dong-bar" id="ledgerDongBar" role="tablist" aria-label="동 선택">${btns}</div>`;
  }
  const opts = [];
  if (state.hasRecap) opts.push(`<option value="__recap"${cur === "__recap" ? " selected" : ""}>총괄표제부 (전체 합계)</option>`);
  state.dongs.forEach(d => opts.push(`<option value="${escapeHtml(d.key)}"${cur === d.key ? " selected" : ""}>${escapeHtml(d.name)}</option>`));
  return `<div class="ledger-dong-bar" id="ledgerDongBar"><label class="ledger-dong-lbl" for="ledgerDongSel">동 선택</label><select id="ledgerDongSel" class="ledger-dong-sel" aria-label="동 선택">${opts.join("")}</select></div>`;
}

let ledgerBldViewState = null;

function ledgerBldViewHtml(state) {
  const p = state.p, bhub = state.bhub;
  const sel = state.sel;
  let merged = null, ctx = null;
  if (sel === "__recap" && state.recap) {
    const allRows = ledgerBldHubAllFloorRows(bhub);
    merged = ledgerApplyBldHubTitle(p, bhub, state.recap, { collective: true, floorRows: allRows, floorKey: "전체 동", dongName: "" });
    ctx = ledgerBldCtx(merged);
  } else {
    const hit = state.dongs.find(d => d.key === sel) || state.dongs[0];
    if (hit) {
      const rows = ledgerBldHubFloorRowsOf(bhub, hit.name);
      merged = ledgerApplyBldHubTitle(p, bhub, hit.title, { collective: state.collective, floorRows: rows, floorKey: hit.name, dongName: hit.name });
      ctx = ledgerBldCtx(merged);
    }
  }
  const bar = ledgerBldDongBarHtml(state);
  let pages = "";
  if (merged) {
    pages = `<div class="ledger-scroll-wrap">${ledgerBldPage1Html(merged, ctx)}${ledgerBldPage2Html(merged, ctx)}</div>`;
  } else {
    const fctx = ledgerBldCtx(p);
    pages = `<div class="ledger-scroll-wrap">${ledgerBldPage1Html(p, fctx)}${ledgerBldPage2Html(p, fctx)}</div>`;
  }
  return `${bar}${pages}${ledgerBldHubSourceNoteHtml(true, bhub)}`;
}

function ledgerBldBindDongBar() {
  const st = ledgerBldViewState;
  if (!st) return;
  const body = document.getElementById("ledgerModalBody");
  if (!body) return;
  const apply = (val) => {
    st.sel = val;
    const html = ledgerBldViewHtml(st);
    const scroll = body.scrollTop;
    body.innerHTML = html;
    try { body.scrollTop = scroll; } catch (e) {}
    ledgerBldBindDongBar();
  };
  Array.prototype.slice.call(body.querySelectorAll("[data-ledger-blddong]")).forEach(b => {
    b.addEventListener("click", () => apply(b.getAttribute("data-ledger-blddong")));
  });
  const sel = document.getElementById("ledgerDongSel");
  if (sel) sel.addEventListener("change", () => apply(sel.value));
}

function ledgerBldHubSourceNoteHtml(fromBldhub, bhub) {
  if (fromBldhub) {
    return `<div class="ledger-source-note ledger-source-bldhub" id="ledgerSourceNote">출처: <strong>${escapeHtml(LEDGER_BLDHUB_SOURCE)}</strong> — 건축물대장 표제부·총괄표제부·층별개요·전유공용면적 · 건축HUB 건축인허가 (공공데이터포털)${bhub && bhub.fetched_at ? ` · 조회 ${escapeHtml(bhub.fetched_at)}` : ""}</div>`;
  }
  return `<div class="ledger-source-note ledger-source-fallback" id="ledgerSourceNote">출처: <strong>${escapeHtml(LEDGER_BLDHUB_FALLBACK)}</strong> — 건축HUB 원본을 불러오지 못해 핀테이트·기존 조회값으로 구성했습니다. 정확한 대장은 세움터 원본을 확인하세요.</div>`;
}

function buildBuildingLedgerHtml(p, bhub) {
  if (bhub && bhub.ok) {
    const pnu = String((p && p.pnu) || "");
    const ds = ledgerBldDongList(bhub);
    const recap = ledgerBldHubRecap(bhub);
    const collective = ledgerBldIsCollective(p) || ds.some(d => /집합/.test(String((d.title || {}).regstr_kind || "")));
    const hasRecap = !!(collective && recap);
    if (!ledgerBldViewState || ledgerBldViewState.pnu !== pnu || ledgerBldViewState.bhub !== bhub) {
      let sel = null;
      if (hasRecap) sel = "__recap";
      else {
        const mains = ds.filter(d => !/부속/.test(String((d.title || {}).main_atch || "")));
        const byArea = mains.slice().sort((a, b) => (Number(b.title.tot_area) || 0) - (Number(a.title.tot_area) || 0));
        sel = (byArea[0] || ds[0] || {}).key || null;
      }
      ledgerBldViewState = { pnu, p, bhub, dongs: ds, collective, recap, hasRecap, sel };
    } else {
      ledgerBldViewState.p = p;
    }
    if (!ledgerBldViewState.sel && ds[0]) ledgerBldViewState.sel = ds[0].key;
    return ledgerBldViewHtml(ledgerBldViewState);
  }
  ledgerBldViewState = null;
  const ctx = ledgerBldCtx(p);
  return `<div class="ledger-scroll-wrap">${ledgerBldPage1Html(p, ctx)}${ledgerBldPage2Html(p, ctx)}</div>${ledgerBldHubSourceNoteHtml(false, null)}`;
}

function ledgerPrintEnsurePageStyle() {
  try {
    if (!document.getElementById("ledgerPrintPageStyle")) {
      const st = document.createElement("style");
      st.id = "ledgerPrintPageStyle";
      st.textContent = "@page { size: A4 landscape; margin: 0; }";
      document.head.appendChild(st);
    }
  } catch (e) {}
}

function ledgerPrintRemovePageStyle() {
  try { const s = document.getElementById("ledgerPrintPageStyle"); if (s) s.remove(); } catch (e) {}
}

/* [2026.12.29.1] 대장 인쇄 — 인쇄하는 동안에만 @page A4 가로(여백 0)를 넣고 afterprint 에서 회수한다
   (report_ui.js reportPrint 와 같은 방식). 대장 모달의 ledger-print-mode 는 모달이 열려 있는 동안 유지된다. */
function ledgerPrint() {
  const modal = document.getElementById("ledgerModal");
  if (!modal || !modal.classList.contains("open")) return;
  ledgerPrintEnsurePageStyle();
  document.documentElement.classList.add("ledger-print-mode");
  document.body.classList.add("ledger-print-mode");
  let cleaned = false;
  const cleanup = () => { if (cleaned) return; cleaned = true; ledgerPrintRemovePageStyle(); };
  try { window.addEventListener("afterprint", cleanup, { once: true }); } catch (e) {}
  try { window.print(); } catch (e) { cleanup(); }
}

function closeLedgerModal() {
  const modal = document.getElementById("ledgerModal");
  if (modal) modal.classList.remove("open");
  ledgerLandSeq += 1;   /* 닫은 뒤 늦게 온 토지대장 응답은 버린다 */
  document.documentElement.classList.remove("ledger-print-mode");
  document.body.classList.remove("ledger-print-mode");
  ledgerPrintRemovePageStyle();
}

function openLedgerModal(kind, html, title) {
  const modal = document.getElementById("ledgerModal");
  if (!modal) return;
  const ttl = document.getElementById("ledgerModalTitle");
  if (ttl) ttl.textContent = title || (kind === "land" ? "토지대장" : "건축물대장");
  const body = document.getElementById("ledgerModalBody");
  if (body) body.innerHTML = html;
  const card = modal.querySelector(".modal-card");
  if (card) { card.style.transform = ""; card.dataset.dragX = ""; card.dataset.dragY = ""; }
  modal.classList.add("open");
  document.documentElement.classList.add("ledger-print-mode");
  document.body.classList.add("ledger-print-mode");
  /* [2026.12.29.1] 인쇄 @page A4 가로 — 모달이 열린 동안만 주입하고 닫으면 회수한다 */
  ledgerPrintEnsurePageStyle();
  try { if (body) body.scrollTop = 0; } catch (e) {}
}

async function openLedgerSummary(kind) {
  const p = activeParcel();
  if (!p) return;
  const isLand = kind === "land";
  if (!isLand && !ledgerHasBuilding(p)) {
    showBibiToast("건축물대장이 없는 필지라 건축물대장을 열 수 없어요.");
    return;
  }
  if (isLand) {
    /* [2027.01.02.6] .93 3번 — `건축물대장 보기`처럼 클릭 즉시 팝업 + `불러오는 중…`을 먼저 띄우고,
       백그라운드에서 탭 데이터·토지이용계획을 보강한 뒤 본문을 바꾼다(첫 클릭 무반응 제거). */
    const seq = ++ledgerLandSeq;
    openLedgerModal("land", ledgerLandLoadingHtml(), ledgerIsSan(p) ? "임야대장" : "토지대장");
    try {
      if (p.lazyMode) await ensureParcelTabsLoaded(p, ["land"]);
    } catch (e) {}
    if (seq !== ledgerLandSeq) return;
    if (p.pnu && !LAND_PLAN.cache[p.pnu] && !LAND_PLAN.error[p.pnu]) {
      try { await Promise.race([ensureLandPlan(p.pnu, p), new Promise(r => setTimeout(r, 6000))]); } catch (e) {}
    }
    if (seq !== ledgerLandSeq) return;
    const landModal = document.getElementById("ledgerModal");
    if (!landModal || !landModal.classList.contains("open")) return;
    const cur = activeParcel();
    if (!cur) return;
    openLedgerModal("land", buildLandLedgerHtml(cur), ledgerIsSan(cur) ? "임야대장" : "토지대장");
    return;
  }
  /* [2027.01.01.20] .86 3번 — 건축물대장만 건축HUB 실제 원본을 먼저 불러와 채운다(실패·빈 응답이면 기존 자료로 폴백). */
  ledgerLandSeq += 1;
  const seq = ++ledgerBldHubSeq;
  openLedgerModal("building", ledgerBldHubLoadingHtml(), "건축물대장");
  /* [2026.12.28.5] .19 지연 로딩 연동 — 아직 안 불러온 탭 데이터를 자동으로 먼저 보강한다 */
  try {
    if (p.lazyMode) await ensureParcelTabsLoaded(p, ["building"]);
  } catch (e) {}
  if (seq !== ledgerBldHubSeq) return;
  const curB = activeParcel() || p;
  if (!ledgerHasBuilding(curB)) {
    closeLedgerModal();
    showBibiToast("건축물대장이 없는 필지라 건축물대장을 열 수 없어요.");
    return;
  }
  const bhub = await fetchLedgerBuildingBldHub(curB.pnu);
  if (seq !== ledgerBldHubSeq) return;
  const modalEl = document.getElementById("ledgerModal");
  if (!modalEl || !modalEl.classList.contains("open")) return;
  const nowCur = activeParcel() || curB;
  const html = buildBuildingLedgerHtml(nowCur, bhub);
  openLedgerModal("building", html, "건축물대장");
  /* [2027.01.01.21] .87 5번 — 건축HUB 다동: 법정 서식 바로 위 동 선택 탭/드롭다운 연결 */
  try { ledgerBldBindDongBar(); } catch (eBD) {}
}

function ledgerLegacyCopy(text) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    try { ta.focus(); ta.select(); ta.setSelectionRange(0, text.length); } catch (e) {}
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return !!ok;
  } catch (e) { return false; }
}

function copyLedgerText(text) {
  return new Promise(resolve => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => resolve(true)).catch(() => resolve(ledgerLegacyCopy(text)));
        return;
      }
    } catch (e) {}
    resolve(ledgerLegacyCopy(text));
  });
}

function openOfficialLedgerSite(kind) {
  const p = activeParcel();
  if (!p) return;
  const url = kind === "land" ? GOV24_LAND_LEDGER_URL : SEUMTEO_BLDG_LEDGER_URL;
  const text = ledgerJibunText(p) || ledgerRoadText(p) || "";
  /* 새 탭은 사용자 클릭 이벤트 안에서 바로 연다(팝업 차단 방지) */
  try {
    const w = window.open(url, "_blank");
    if (w) { try { w.opener = null; } catch (e) {} }
  } catch (e) {}
  if (!text) {
    showBibiToast("주소를 확인하지 못했어요. 열린 창에 주소를 직접 입력해 주세요.");
    return;
  }
  copyLedgerText(text).then(ok => {
    if (ok) showBibiToast("주소가 복사됐어요. 열린 창에 붙여넣으세요!");
    else showBibiToast("주소를 복사하지 못했어요. 주소를 길게 눌러 복사해 주세요: " + text);
  });
}

function renderLandOwnershipCard(p) {
  /* [2026.12.28.1] 토지소유정보 정리 — 공유 표시는 ‘N명 공유 / 단독 소유’, 하단은 참고 안내 한 줄만 */
  const o = p && p.landOwnership;
  const ro = p && p.roadOwnership;
  const roadTxt = (ro && ro.text) ? `<div class="lp-owner-road">${escapeHtml(ro.text)}</div>` : "";
  /* [2026.12.31.3] .49 — 1번: 소유 정보 하단 ※ 참고용 안내를 제목 옆 ? 풍선도움말로 옮김 */
  const footTip = helpTipHtml(`<span class="vh-title">소유 정보 안내</span><span class="vh-row">· ※ 참고용이며 실제 소유권은 등기부로 확인하세요.</span>`, "소유 정보 안내 보기");
  if (!o || !o.available) {
    /* [2026.12.28.3] 서버·API 용어를 빼고 쉬운 안내만 남겼다 */
    const reasonMap = {
      no_key: "지금은 토지소유정보를 불러올 수 없습니다.",
      timeout: "응답이 늦어 토지소유정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      empty: "이 필지의 토지소유정보가 등록되어 있지 않습니다.",
      no_pnu: "필지번호를 확인하지 못해 토지소유정보를 불러오지 못했습니다.",
    };
    const reason = (o && o.reason) || "";
    const msg = reasonMap[reason] || "토지소유정보를 불러오지 못했습니다.";
    return `<div class="info-card" id="landOwnCard">
      <h3>소유 정보 ${footTip}</h3>
      <div class="lp-owner-empty">${escapeHtml(msg)}</div>
      ${roadTxt}
    </div>`;
  }
  const ownerKind = String(o["소유구분"] || "").trim() || "확인 안 됨";
  const cls = o.owner_class === "public" ? "public" : (o.owner_class === "private" ? "private" : (o.owner_class === "corporate" ? "corporate" : "other"));
  const badge = o.is_public === true ? "국·공유지" : (o.is_public === false ? "사유지" : "구분 확인 필요");
  const cn = landOwnShareCount(o);
  const cnText = cn > 1 ? `${cn}명 공유` : "단독 소유";
  const chgDate = o["소유권변동일자"] || "-";
  const chgCause = o["소유권변동원인"] || "-";
  const resdnc = o["거주지구분"] || "-";
  const etc = [o["대장구분"], o["지목"]].filter(Boolean).join(" · ");
  return `<div class="info-card" id="landOwnCard">
    <h3>소유 정보 ${footTip}</h3>
    <div class="kv-grid">
      <div><div class="kv-label">소유구분</div><div class="kv-val">${escapeHtml(ownerKind)} <span class="owner-badge ${cls}">${badge}</span></div></div>
      <div><div class="kv-label">소유권 변동일자</div><div class="kv-val">${escapeHtml(chgDate)}</div></div>
      <div><div class="kv-label">소유권 변동원인</div><div class="kv-val">${escapeHtml(chgCause)}</div></div>
      <div><div class="kv-label">공유인수</div><div class="kv-val">${escapeHtml(cnText)}</div></div>
      <div><div class="kv-label">거주지구분</div><div class="kv-val">${escapeHtml(resdnc)}</div></div>
      ${etc ? `<div><div class="kv-label">대장구분 · 지목</div><div class="kv-val">${escapeHtml(etc)}</div></div>` : ""}
    </div>
    ${roadTxt}
  </div>`;
}

function renderLandPlanSection(p) {
  const pnu = p.pnu || "";
  if (!pnu) {
    return `
      <div class="info-card">
        <h3>토지이용계획 상세 · 건폐율·용적률</h3>
        <div class="lp-note">지역·지구등 전체 항목과 지자체 도시계획 조례의 건폐율·용적률 상한은<br>상단 검색창에서 지번을 입력해 조회하면 표시됩니다.</div>
      </div>`;
  }
  const data = LAND_PLAN.cache[pnu];
  if (!data) {
    if (LAND_PLAN.error[pnu]) {
      return `
        <div class="info-card">
          <h3>토지이용계획 상세 · 건폐율·용적률</h3>
          <div class="lp-warn">토지이용계획 상세를 불러오지 못했습니다</div>
          <div class="lp-note">${escapeHtml(LAND_PLAN.error[pnu])}</div>
          <button type="button" class="pill-toggle on" id="landPlanRetry" style="margin-top:10px;min-height:36px;">다시 시도</button>
        </div>`;
    }
    ensureLandPlan(pnu, p);
    return `
      <div class="info-card" style="text-align:center;padding:22px 14px;color:var(--ink-muted);font-size:var(--fs-body);">
        토지이음·법제처에서 토지이용계획 상세(건폐율·용적률)를 불러오는 중…
      </div>`;
  }
  return renderLandPlanCards(p, data);
}

function fmtYmd(s) {
  const t = String(s || "").replace(/\D/g, "");
  return t.length === 8 ? `${t.slice(0, 4)}.${t.slice(4, 6)}.${t.slice(6, 8)}` : String(s || "");
}

function ordKeyFor(mst, lawName, jo) {
  return `${mst || "name:" + (lawName || "")}|${jo || ""}`;
}

function formatOrdText(text) {
  let t = String(text || "").replace(/\r\n/g, "\n").trim();
  if (t.indexOf("\n") === -1) {
    t = t.replace(/([가-힣)\]>])(\d{1,3}\.\s)/g, "$1\n$2");
    t = t.replace(/([.다])\s+(\d{1,3}\.\s)(?=[가-힣「(])/g, "$1\n$2");
  }
  return t;
}

/* 조례 조문 포매팅 — 항(①) · 호(1.) · 목(가.) · 단서(다만,)를 줄바꿈·들여쓰기하고
   <개정 …>/<신설 …>/[전문개정 …] 이력은 작고 연한 글씨로 분리해 법령집처럼 읽기 쉽게 만든다. */
function formatOrdinanceText(raw) {
  let t = String(raw == null ? "" : raw).replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").trim();
  if (!t) return "";
  const hists = [];
  t = t.replace(/<([^<>\n]{0,50}(?:개정|신설|제정|삭제)[^<>\n]{0,50})>|\[([^\[\]\n]{0,50}(?:전문개정|개정|신설)[^\[\]\n]{0,50})\]/g, (m) => {
    hists.push(m);
    return "\uE000" + (hists.length - 1) + "\uE001";
  });
  // 항(① ② ③ …) 앞 줄바꿈
  t = t.replace(/\s*([①-⑳㉑-㉟])/g, "\n$1");
  // 호(1. 2. 3. …) 앞 줄바꿈 — 날짜·소수점(2024.1.1, 3.5)은 건드리지 않는다
  t = t.replace(/([.。)]|\s|^)(\d{1,3})\.\s*(?=[가-힣「(‘“"'])/g, "$1\n$2. ");
  // 앞말에 공백 없이 붙어 나온 호(…이하2. / …한다3.)도 분리
  t = t.replace(/(이하|이상|초과|미만|따름|한다|아니한다|제외한다|한정한다|포함한다|정한다|따른다|본다|말한다|있다|없다|된다|이다|아니하다|의한다)(\d{1,3})\.\s*(?=[가-힣「(‘“"'])/g, "$1\n$2. ");
  // 목(가. 나. 다. …) 앞 줄바꿈 — 앞말에 붙어 나온 경우(이하나. / 한다.가.)도 분리
  t = t.replace(/(이하|따름|한다|아니한다|제외한다|한정한다|포함한다|정한다|따른다|본다|말한다|있다|없다|된다|이다|아니하다|의한다)([가-하])\.\s*(?=[가-힣「(‘“"'])/g, "$1\n$2. ");
  t = t.replace(/([.。)]|\s|^)([가-하])\.\s*(?=[가-힣「(‘“"'])/g, "$1\n$2. ");
  // 단서(다만, / 단,) 앞 줄바꿈
  t = t.replace(/\s*(다만,|단,)\s*/g, "\n$1 ");
  const escWithHist = (s) => escapeHtml(s).replace(/\uE000(\d+)\uE001/g, (m, i) => {
    const h = hists[Number(i)] || "";
    return `<span class="ord-hist">${escapeHtml(h)}</span>`;
  });
  const lines = t.split("\n").map(s => s.replace(/[ \t]+/g, " ").trim()).filter(Boolean);
  if (!lines.length) return "";
  return `<div class="ord-fmt">` + lines.map(ln => {
    let lv = 0;
    let cls = "ord-lv0";
    if (/^[①-⑳㉑-㉟]/.test(ln)) { lv = 0; cls = "ord-lv0"; }
    else if (/^\d{1,3}\.\s*/.test(ln)) { lv = 1; cls = "ord-lv1"; }
    else if (/^[가-하]\.\s*/.test(ln)) { lv = 2; cls = "ord-lv2"; }
    else if (/^(다만,|단,)/.test(ln)) { lv = 1; cls = "ord-lv1 ord-clause"; }
    return `<span class="ord-line ${cls}">${escWithHist(ln)}</span>`;
  }).join("") + `</div>`;
}

function ensureOrdinance(o, jo, key) {
  key = key || ordKeyFor(o.mst, o.law_name, jo);
  if (ORDINANCE.detail[key] || ORDINANCE.loading[key]) return;
  ORDINANCE.loading[key] = true;
  ORDINANCE.error[key] = null;
  const params = new URLSearchParams();
  if (o.mst) params.set("mst", o.mst); else params.set("name", o.law_name || "");
  if (jo) params.set("jo", jo);
  fetch(`api/ordinance?${params.toString()}`)
    .then(r => r.json())
    .then(data => {
      if (data && data.ok) {
        ORDINANCE.detail[key] = data;
        ORDINANCE.error[key] = null;
      } else {
        ORDINANCE.error[key] = (data && data.error) || "조례 조문을 불러오지 못했습니다.";
      }
    })
    .catch(() => {
      ORDINANCE.error[key] = "네트워크 오류로 조례 조문을 불러오지 못했습니다.";
    })
    .finally(() => {
      ORDINANCE.loading[key] = false;
      if (appState.ordOpen === key) updateOrdDetailBox();
    });
}

function openOrdinance(o, jo) {
  const key = ordKeyFor(o.mst, o.law_name, jo);
  appState.ordOpen = key;
  appState.ordCtx = { key, mst: o.mst || "", law_name: o.law_name || "", jo: jo || "" };
  document.querySelectorAll("[data-ord-key]").forEach(b => b.classList.toggle("active", b.dataset.ordKey === key));
  updateOrdDetailBox(true);
  ensureOrdinance(o, jo || "", key);
}

function ordCardLine(card, fallbackName) {
  /* [2027.01.02.1] .88 7번 — 행위제한 탭 카드에서 `시행 YYYY.MM.DD · 일부개정 · 부서` 메타 줄 제거(제목·원문 버튼·조문/별표 칩만) */
  return "";
}

function ordSourceBlock(d) {
  const url = d && d.source_url ? d.source_url : "";
  return `
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px;">
      ${url ? `<button type="button" class="ord-link ext-link-btn" data-ext-url="${escapeHtml(url)}" data-ext-label="법제처 원문">법제처 원문 ↗</button>` : ""}
      <span class="ord-source">출처: 법제처 OPEN LAW (law.go.kr)</span>
    </div>
    <!-- [2027.01.02.1] .88 7번 — 본문에 그대로 노출되던 날것 URL 줄 삭제(파란 법제처 원문 ↗ 버튼만 유지) -->
  `;
}

function renderOrdDetailBoxHtml() {
  const ctx = appState.ordCtx;
  if (!appState.ordOpen || !ctx) return "";
  const { key, mst, law_name, jo } = ctx;
  const closeBtn = `<button type="button" class="ord-close" data-ordclose aria-label="닫기">✕</button>`;
  if (ORDINANCE.loading[key]) {
    return `<div class="ord-detail"><div class="ord-detail-body" style="color:var(--ink-muted);">법제처에서 ${escapeHtml(jo || "조례 정보")} 원문을 불러오는 중…</div></div>`;
  }
  if (ORDINANCE.error[key]) {
    return `
      <div class="ord-detail">
        <div class="ord-detail-body" style="color:var(--red);">${escapeHtml(ORDINANCE.error[key])}</div>
        <button type="button" class="pill-toggle on" data-ordretry="${escapeHtml(key)}" style="margin-top:8px;min-height:36px;">다시 시도</button>
      </div>`;
  }
  const d = ORDINANCE.detail[key];
  if (!d) return "";
  if (d.kind === "article") {
    const a = d.article || {};
    const head = a.title
      ? `${escapeHtml(a.jo || jo)} <span style="font-weight:700;color:var(--ink-muted);">${escapeHtml(a.title)}</span>`
      : escapeHtml(a.jo || jo);
    if (!d.found) {
      return `
        <div class="ord-detail">
          <div class="ord-detail-head"><span>${escapeHtml(a.jo || jo)}</span>${closeBtn}</div>
          ${ordCardLine(d.card, law_name)}
          <div class="ord-detail-body">${escapeHtml(d.note || "법제처 조례 본문에서 해당 조문을 찾지 못했습니다.")}</div>
          ${ordSourceBlock(d)}
        </div>`;
    }
    const extra = (d.more || []).map(m => `<div class="ord-detail-body" style="border-top:1px solid var(--border);padding-top:6px;">${escapeHtml(formatOrdText(m.text || ""))}</div>`).join("");
    return `
      <div class="ord-detail">
        <div class="ord-detail-head"><span>${head}</span>${closeBtn}</div>
        ${ordCardLine(d.card, law_name)}
        <div class="ord-detail-body">${escapeHtml(formatOrdText(a.text || ""))}</div>
        ${extra}
        ${ordSourceBlock(d)}
      </div>`;
  }
  if (d.kind === "attached") {
    const at = d.attached || null;
    return `
      <div class="ord-detail">
        <div class="ord-detail-head"><span>${escapeHtml(d.jo || jo)}${at && at.title ? ` <span style="font-weight:700;color:var(--ink-muted);">${escapeHtml(at.title)}</span>` : ""}</span>${closeBtn}</div>
        ${ordCardLine(d.card, law_name)}
        <div class="ord-detail-body" style="color:${at ? "var(--ink-muted)" : "var(--red)"};">${escapeHtml(at ? (d.note || "별표 본문은 법제처 원문 페이지에서 확인하세요.") : (d.note || "법제처 조례 별표 목록에서 해당 별표를 찾지 못했습니다."))}</div>
        ${at && d.attached_list && d.attached_list.length ? `<div class="ord-meta">이 조례의 별표 ${d.attached_list.length}개 중 하나입니다.</div>` : ""}
        ${ordSourceBlock(d)}
      </div>`;
  }
  if (d.kind === "overview") {
    const toc = d.toc || [];
    const rows = toc.slice(0, 150).map(t => `
      <button type="button" class="ord-toc-row" data-ordtoc="${escapeHtml(t.jo || "")}">
        <span class="ord-toc-jo">${escapeHtml(t.jo || "")}</span>
        <span>${escapeHtml(t.title || "")}</span>
      </button>`).join("");
    const atts = (d.attached || []).filter(b => /^별표/.test(b.no || "")).map(b => `${b.no} ${b.title || ""}`).join(" · ");
    return `
      <div class="ord-detail">
        <div class="ord-detail-head"><span>${escapeHtml((d.card && d.card.law_name) || law_name || "조례")} <span style="font-weight:700;color:var(--ink-muted);">조문 목록 ${toc.length}개</span></span>${closeBtn}</div>
        ${ordCardLine(d.card, law_name)}
        <div class="ord-toc">${rows || `<div class="ord-detail-body">조문 목록이 없습니다.</div>`}</div>
        ${atts ? `<div class="ord-meta" style="margin-top:6px;">${escapeHtml(atts)}</div>` : ""}
        ${ordSourceBlock(d)}
      </div>`;
  }
  return `
    <div class="ord-detail">
      <div class="ord-detail-head"><span>${escapeHtml(jo || (d.card && d.card.law_name) || law_name)}</span>${closeBtn}</div>
      ${ordCardLine(d.card, law_name)}
      <div class="ord-detail-body">${escapeHtml(d.note || "법제처 원문 페이지에서 확인하세요.")}</div>
      ${ordSourceBlock(d)}
    </div>`;
}

function updateOrdDetailBox(reveal) {
  const box = document.getElementById("ordDetailBox");
  if (!box) return;
  box.innerHTML = renderOrdDetailBoxHtml();
  const ctx = appState.ordCtx;
  box.querySelectorAll("[data-ordclose]").forEach(btn => {
    btn.addEventListener("click", () => {
      appState.ordOpen = "";
      appState.ordCtx = null;
      document.querySelectorAll("[data-ord-key]").forEach(b => b.classList.remove("active"));
      updateOrdDetailBox();
    });
  });
  box.querySelectorAll("[data-ordretry]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!ctx) return;
      delete ORDINANCE.error[ctx.key];
      ensureOrdinance({ mst: ctx.mst, law_name: ctx.law_name }, ctx.jo, ctx.key);
      updateOrdDetailBox();
    });
  });
  box.querySelectorAll("[data-ordtoc]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!ctx || !ctx.mst) return;
      openOrdinance({ mst: ctx.mst, law_name: ctx.law_name }, btn.dataset.ordtoc || "");
    });
  });
  if (reveal) {
    try { box.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
  }
}

function renderOrdSearchResultsHtml() {
  if (ORD_SEARCH.loading) {
    return `<div class="ord-meta" style="padding:8px 2px;">법제처에서 조례·법령을 검색하는 중…</div>`;
  }
  if (ORD_SEARCH.error) {
    return `<div class="ord-meta" style="padding:8px 2px;color:var(--red);">${escapeHtml(ORD_SEARCH.error)}</div>`;
  }
  const res = ORD_SEARCH.results;
  if (!res) return "";
  const ords = res.ordinances || [];
  const laws = res.laws || [];
  if (!ords.length && !laws.length) {
    return `<div class="ord-meta" style="padding:8px 2px;">검색 결과가 없습니다.</div>`;
  }
  const ordRows = ords.slice(0, 6).map((o, i) => `
    <button type="button" class="ord-res-row" data-ordpick="${i}">
      <span style="min-width:0;"><span class="ord-res-name">${escapeHtml(o.name)}</span><br><span class="ord-res-sub">${escapeHtml(o.region || "")}</span></span>
      <span class="ord-res-tag">${escapeHtml(o.kind || "조례")}</span>
    </button>`).join("");
  const lawRows = laws.slice(0, 4).map(l => `
    <div class="ord-res-row">
      <span style="min-width:0;"><span class="ord-res-name">${escapeHtml(l.name)}</span><br><span class="ord-res-sub">${escapeHtml(l.law_type || "")}${l.short_name ? ` · 약칭 ${escapeHtml(l.short_name)}` : ""}</span></span>
      ${l.url ? `<button type="button" class="ord-link ext-link-btn" data-ext-url="${escapeHtml(l.url)}" data-ext-label="${escapeHtml(l.name || '원문')}">원문 ↗</button>` : ""}
    </div>`).join("");
  return `<div style="margin-top:6px;">${ordRows}${lawRows}</div>`;
}

function updateOrdSearchResults() {
  const box = document.getElementById("ordSearchResults");
  if (!box) return;
  box.innerHTML = renderOrdSearchResultsHtml();
  const res = ORD_SEARCH.results;
  if (!res) return;
  box.querySelectorAll("[data-ordpick]").forEach(btn => {
    btn.addEventListener("click", () => {
      const o = (res.ordinances || [])[Number(btn.dataset.ordpick)];
      if (!o) return;
      openOrdinance({ mst: o.mst || "", law_name: o.name || "" }, "");
    });
  });
}

async function runOrdSearch(q) {
  ORD_SEARCH.loading = true;
  ORD_SEARCH.error = null;
  ORD_SEARCH.results = null;
  updateOrdSearchResults();
  try {
    const r = await fetch(`api/law_search?q=${encodeURIComponent(q)}`);
    const data = await r.json();
    if (data && data.ok) {
      ORD_SEARCH.results = data;
      ORD_SEARCH.error = null;
    } else {
      ORD_SEARCH.error = (data && data.error) || "법령·조례 검색에 실패했습니다.";
    }
  } catch {
    ORD_SEARCH.error = "네트워크 오류로 법령·조례를 검색하지 못했습니다.";
  } finally {
    ORD_SEARCH.loading = false;
    updateOrdSearchResults();
  }
}

function bindOrdSearch() {
  const input = document.getElementById("ordSearchInput");
  const btn = document.getElementById("ordSearchBtn");
  if (!input || !btn) return;
  const run = () => {
    const q = (input.value || "").trim();
    appState.ordSearchQ = q;
    if (!q) return;
    runOrdSearch(q);
  };
  btn.addEventListener("click", run);
  input.addEventListener("input", e => {
    appState.ordSearchQ = e.target.value;
  });
  input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      run();
    }
  });
  updateOrdSearchResults();
}

function renderOrdinanceCard(data) {
  const hasOrds = Object.prototype.hasOwnProperty.call(data, "ordinances");
  const ords = data.ordinances || [];
  const pending = !!data.ordinance_meta_pending;
  let groupsHtml = "";
  if (!ords.length) {
    groupsHtml = hasOrds
      ? `<div class="ord-meta" style="margin-top:8px;">토지이음 근거법령에 등록된 지자체 조례가 없습니다.</div>`
      : `<div class="ord-meta" style="margin-top:8px;">토지이음 근거 조례를 불러오지 못했습니다.</div>`;
  } else {
    groupsHtml = ords.map(o => {
      const arts = o.articles || [];
      const chips = arts.map(a => {
        const label = a.label || "";
        const key = ordKeyFor(o.mst, o.law_name, label);
        const active = appState.ordOpen === key;
        const t = a.title ? ` <span class="ord-chip-t">${escapeHtml(a.title)}</span>` : "";
        return `<button type="button" class="ord-chip ${active ? "active" : ""}" data-ord-key="${escapeHtml(key)}" data-ord-mst="${escapeHtml(o.mst || "")}" data-ord-name="${escapeHtml(o.law_name || "")}" data-ord-jo="${escapeHtml(label)}">${escapeHtml(label)}${t}</button>`;
      }).join("");
      /* [2027.01.02.1] .88 7번 — 행위제한 탭 카드에서 `시행 … · 일부개정 · …` 메타 줄과 날것 URL 줄을 삭제.
         남기는 것: 조례·법령 제목 · 파란 `법제처 원문 ↗` 버튼 · 조문/별표 칩. 매칭 대기·미검색 안내만 유지 */
      let metaLine = "";
      if (pending) {
        metaLine = "법제처 자치법규 매칭 확인 중 (잠시 후 다시 불러오면 표시됩니다)";
      } else if (o.match === "none") {
        metaLine = "법제처 자치법규 검색에서 이 조례를 찾지 못했습니다";
      } else if (!o.effective_date && o.match !== "exact" && o.match !== "similar") {
        metaLine = "법제처 자치법규 매칭 대기";
      }
      const link = o.url ? `<button type="button" class="ord-link ext-link-btn" data-ext-url="${escapeHtml(o.url)}" data-ext-label="${escapeHtml(o.law_name || '법제처 원문')}">법제처 원문 ↗</button>` : "";
      const matchedNote = (o.match === "similar" && o.matched_name && o.matched_name !== o.law_name)
        ? `<div class="ord-meta">법제처 유사 조례명: ${escapeHtml(o.matched_name)}</div>` : "";
      return `
        <div class="ord-group">
          <div class="ord-head">
            <span class="ord-name">${escapeHtml(o.law_name)}</span>
            ${link}
          </div>
          ${metaLine ? `<div class="ord-meta">${metaLine}</div>` : ""}
          ${matchedNote}
          <div class="ord-chips">${chips || `<span class="ord-meta">추출된 조항 없음</span>`}</div>
        </div>`;
    }).join("");
  }
  return `
    <div class="info-card" id="ordCard">
      <h3 style="margin:0;">적용 지자체 도시계획 조례 <span style="font-weight:700;color:var(--accent);">법제처 연동</span>${helpTipHtml(`<span class="vh-title">조례 요약 안내</span><span class="vh-row">· ※ 아래 표는 국토계획법·건축법 별표 기준 요약(참고용)이며, 실제 세부 예외는 지자체 조례 원문을 확인하세요.</span>`, "조례 요약 안내 보기")}</h3>
      ${groupsHtml}
      <div id="ordDetailBox">${renderOrdDetailBoxHtml()}</div>
      <div class="ord-sec">
        <div class="search-wrap" style="min-height:36px;gap:6px;">
          <input id="ordSearchInput" placeholder="조례·법령 검색 (예: 부산광역시 도시계획 조례)" autocomplete="off" value="${escapeHtml(appState.ordSearchQ || "")}">
          <button type="button" id="ordSearchBtn" class="pill-toggle on" style="min-height:30px;white-space:nowrap;flex-shrink:0;">검색</button>
        </div>
        <div id="ordSearchResults">${renderOrdSearchResultsHtml()}</div>
      </div>
    </div>`;
}

function ensureLandAct(pnu, p) {
  if (!pnu || LAND_ACT.cache[pnu] || LAND_ACT.loading[pnu]) return;
  LAND_ACT.loading[pnu] = true;
  LAND_ACT.error[pnu] = null;
  /* [2026.12.28.4] 행위제한도 탭별 지연 API(/api/parcel_tab?tab=act)로 통일한다 */
  /* [2026.12.29.6] 1회성 — 이 요청에만 forced 를 쓰고 즉시 해제 */
  const force = !!(p && p._forceRefresh);
  if (force) p._forceRefresh = false;
  fetch(`api/parcel_tab?tab=act&pnu=${encodeURIComponent(pnu)}${force ? "&refresh=1" : ""}`)
    .then(r => r.json())
    .then(data => {
      if (data && data.ok && data.items && data.items.length) {
        LAND_ACT.cache[pnu] = data;
        LAND_ACT.error[pnu] = null;
      } else {
        LAND_ACT.error[pnu] = (data && data.error) || "토지이음 행위제한을 불러오지 못했습니다.";
      }
    })
    .catch(() => {
      LAND_ACT.error[pnu] = "네트워크 오류로 토지이음 행위제한을 불러오지 못했습니다.";
    })
    .finally(() => {
      LAND_ACT.loading[pnu] = false;
      if (appState.dtab === "act" && (activeParcel().pnu || "") === pnu) {
        renderSidebar();
      }
    });
}

/* [2026.12.28.5] 행위제한 검색 — 쉼표·공백으로 여러 단어 입력 가능(예: "학원, 교습소") */
function actQueryTokens(q) {
  return String(q || "").toLowerCase().split(/[,\s]+/).map(t => t.trim()).filter(Boolean);
}

function syncActSearchClear() {
  const inp = document.getElementById("actSearchInput");
  const clr = document.getElementById("actSearchClear");
  if (!clr) return;
  clr.style.display = (inp && String(inp.value || "").length) ? "inline-flex" : "none";
}

function applyActFilter() {
  const list = document.getElementById("actList");
  if (!list) return;
  const tokens = actQueryTokens(appState.actQuery || "");
  const f = appState.actFilter || "all";
  const searching = tokens.length > 0;
  /* [2026.12.28.5] 검색어가 입력되는 동안 목록 최소 높이 유지 — 글자마다 칩을 숨길 때 scrollHeight 가 급감해
     사이드바 scrollTop 이 위로 튀던 버그 방지(검색어가 비면 원래 높이로 복원). */
  if (searching) {
    let base = Number(list.dataset.minH || 0) || Number(list.dataset.fullH || 0);
    if (!base) base = Math.round(list.getBoundingClientRect().height || list.offsetHeight || 0);
    if (base > 0) { list.dataset.minH = String(base); list.style.minHeight = base + "px"; }
  } else {
    list.style.minHeight = "";
    delete list.dataset.minH;
  }
  if (!appState.actCatOpen || typeof appState.actCatOpen !== "object") appState.actCatOpen = {};
  /* [2026.12.28.7] 검색어·상태 필터가 걸리면 매칭 칩이 있는 카테고리만 자동으로 펼치고,
     아무 조건도 없으면 사용자가 접고 펼친 상태(appState.actCatOpen, 기본 접힘)를 그대로 따른다. */
  const autoMode = searching || f !== "all";
  let shown = 0;
  list.querySelectorAll(".act-group").forEach(group => {
    let vis = 0;
    let total = 0;
    const sc = { allowed: 0, conditional: 0, blocked: 0 };
    group.querySelectorAll(".act-row").forEach(row => {
      total += 1;
      const okF = f === "all" || row.dataset.status === f;
      const txt = row.dataset.text || "";
      const okQ = !tokens.length || tokens.some(t => txt.indexOf(t) !== -1);
      const show = okF && okQ;
      row.style.display = show ? "" : "none";
      if (show) {
        vis += 1;
        if (sc[row.dataset.status] !== undefined) sc[row.dataset.status] += 1;
      }
    });
    group.style.display = vis > 0 ? "" : "none";
    /* 제목 줄의 `가능 N · 조건부 N · 불가 N` 요약을 현재 보이는 칩 기준으로 갱신 */
    group.querySelectorAll(".agc[data-cnt]").forEach(el => {
      const k = el.dataset.cnt;
      const n = sc[k] || 0;
      const lab = k === "allowed" ? "가능" : (k === "conditional" ? "조건부" : "불가");
      el.textContent = `${lab} ${n}`;
      el.classList.toggle("zero", n === 0);
    });
    if (autoMode) {
      const wantOpen = vis > 0;
      if (group.open !== wantOpen) group.open = wantOpen;
    } else {
      const wantOpen = !!appState.actCatOpen[group.dataset.cat || ""];
      if (group.open !== wantOpen) group.open = wantOpen;
    }
    shown += vis;
    group.dataset.vis = String(vis);
    group.dataset.total = String(total);
  });
  const empty = document.getElementById("actEmpty");
  if (empty) empty.style.display = shown === 0 ? "" : "none";
  const res = document.getElementById("actResultCount");
  if (res) res.textContent = `${shown}개 표시`;
  if (!searching) {
    const fullH = Math.round(list.getBoundingClientRect().height || list.offsetHeight || 0);
    if (fullH > 0) list.dataset.fullH = String(fullH);
  }
  syncActSearchClear();
}

function renderActTab(body, p) {
  const pnu = p.pnu || "";
  if (!pnu) {
    const qTry = (p.jibun || p.road || "").trim();
    if (qTry && !p._actPnuTried) {
      p._actPnuTried = true;
      body.innerHTML = `<div class="info-card" style="text-align:center;padding:22px 14px;"><div style="font-weight:800;font-size:var(--fs-strong);margin-bottom:6px;">토지이음 행위제한</div><div style="font-size: var(--fs-body);color:var(--ink-muted);">필지번호(PNU)를 자동으로 조회하는 중…</div></div>`;
      fetch(`api/quick_parcel?q=${encodeURIComponent(qTry)}`).then(r => r.json()).then(qp => {
        if (qp && qp.ok && /^\d{19}$/.test(String(qp.pnu || ""))) {
          p.pnu = String(qp.pnu);
          renderSidebar();
        } else {
          renderSidebar();
        }
      }).catch(() => renderSidebar());
      return;
    }
    body.innerHTML = `
      <div class="info-card" style="text-align:center;padding:22px 14px;">
        <div style="font-weight:800;font-size:var(--fs-strong);margin-bottom:6px;">토지이음 행위제한</div>
        <div style="font-size: var(--fs-body);color:var(--ink-muted);line-height:1.7;">이 필지는 토지이음 필지번호(PNU)가 없어 행위제한을 조회할 수 없습니다.<br>상단 검색창에서 지번을 입력해 조회하면 토지이음 행위제한을 불러옵니다.</div>
      </div>
    `;
    return;
  }

  if (appState.actPnu !== pnu) {
    appState.actPnu = pnu;
    appState.actFilter = "all";
    appState.actQuery = "";
    /* [2026.12.28.7] 필지가 바뀌면 카테고리 접기/펼치기 상태 초기화(기본 접힘) */
    appState.actCatOpen = {};
    appState.ordOpen = "";
    appState.ordCtx = null;
    appState.ordSearchQ = "";
    ORD_SEARCH.loading = false;
    ORD_SEARCH.error = null;
    ORD_SEARCH.results = null;
  }

  const data = LAND_ACT.cache[pnu];
  if (!data) {
    if (!LAND_ACT.error[pnu]) {
      ensureLandAct(pnu, p);
      body.innerHTML = `
        <div class="info-card" style="text-align:center;padding:26px 14px;color:var(--ink-muted);font-size:var(--fs-body);">
          토지이음에서 행위제한을 불러오는 중…
        </div>
      `;
      return;
    }
    const errMsg = String(LAND_ACT.error[pnu] || "");
    const isOutage = /코드:-1|일시 장애|EUM_TEMP_OUTAGE/.test(errMsg);
    const rawAddr = String(p.address || p.jibun || "").trim();
    const sido = rawAddr ? rawAddr.split(/\s+/)[0] : "";
    const ordName = sido ? `${sido} 도시계획 조례` : "도시계획 조례";
    const ordUrl = sido
      ? `https://www.law.go.kr/자치법규/${encodeURIComponent(ordName)}`
      : "https://www.law.go.kr/LSW/ordinSc.do";
    const errTitle = isOutage
      ? "토지이음 일시 장애(코드:-1)로 지연 중"
      : "행위제한을 불러오지 못했습니다";
    const ordLabel = sido ? `법제처 ${sido} 도시계획 조례 원문 ↗` : "법제처 자치법규 원문 검색 ↗";
    body.innerHTML = `
      <div class="info-card" style="text-align:center;padding:22px 14px;">
        <div style="font-size:var(--fs-body);font-weight:700;margin-bottom:6px;">${escapeHtml(errTitle)}</div>
        <div style="font-size: var(--fs-body);color:var(--ink-muted);line-height:1.6;">${escapeHtml(errMsg)}</div>
        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px;">
          <button type="button" class="pill-toggle on ext-link-btn" data-ext-url="${escapeHtml(ordUrl)}" data-ext-label="${escapeHtml(ordName)}" style="min-height:36px;height:auto;max-width:100%;padding:8px 14px;white-space:normal;word-break:keep-all;line-height:1.35;text-align:center;background:var(--accent,#2563eb);border-color:var(--accent,#2563eb);color:#fff;font-weight:700;">${escapeHtml(ordLabel)}</button>
          <button type="button" class="pill-toggle" id="actRetryBtn" style="min-height:36px;">다시 시도</button>
        </div>
      </div>
    `;
    const retry = document.getElementById("actRetryBtn");
    if (retry) retry.addEventListener("click", () => {
      delete LAND_ACT.error[pnu];
      renderActTab(body, p);
    });
    return;
  }

  const counts = data.counts || { allowed: 0, blocked: 0, conditional: 0 };
  const total = data.total || (data.items || []).length;
  const zoneMain = (data.zones && data.zones[0]) || p.zone || "용도지역";
  const landUse = (data.land_use_zones || []).length ? data.land_use_zones : (data.zones || []);
  const otherLaws = data.other_laws || [];

  const groups = [];
  const groupIdx = new Map();
  (data.items || []).forEach(it => {
    const key = it.category || "기타";
    if (!groupIdx.has(key)) {
      groupIdx.set(key, groups.length);
      groups.push({ category: key, items: [] });
    }
    groups[groupIdx.get(key)].items.push(it);
  });

  const f = appState.actFilter || "all";
  const filterBtn = (val, label) => `
    <button type="button" class="pill-toggle ${f === val ? "on" : ""}" data-actfilter="${val}" style="min-height:36px;padding:0 11px;font-size:var(--fs-body);">${label}</button>
  `;

  body.innerHTML = `
    <div class="info-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <h3 style="margin:0;">토지이음 행위제한 · 건축가능 시설</h3>
        <span class="pill-toggle on" style="min-height:24px;padding:0 8px;font-size: var(--fs-badge);">${escapeHtml(zoneMain)}</span>
      </div>
      <div style="display:flex;gap:6px;margin-top:10px;">
        <div class="act-stat"><strong style="color:var(--green-ink);">${counts.allowed}</strong><span>가능</span></div>
        <div class="act-stat"><strong style="color:var(--red);">${counts.blocked}</strong><span>불가(X)</span></div>
        <div class="act-stat"><strong style="color:var(--amber-ink);">${counts.conditional}</strong><span>조건부(△)</span></div>
      </div>
      <div style="margin-top:10px;font-size: var(--fs-body);color:var(--ink-muted);line-height:1.6;">
        <div><strong style="color:var(--ink);">용도지역·지구</strong> ${escapeHtml(landUse.join(" · ") || zoneMain)}</div>
        ${otherLaws.length
          ? `<div style="margin-top:3px;"><strong style="color:var(--ink);">다른 법령</strong> ${escapeHtml(otherLaws.join(" / "))}</div>`
          : `<div style="margin-top:3px;"><strong style="color:var(--ink);">다른 법령</strong> 지정된 지역·지구 없음</div>`}
      </div>
    </div>

    ${renderOrdinanceCard(data)}

    <div class="info-card act-search-card" id="actSearchCard" style="padding:0;">
      <div class="act-search-sticky" id="actSearchSticky">
        <div class="search-wrap act-search-wrap" style="min-height:36px;">
          <input id="actSearchInput" placeholder="시설명 검색 (예: 학원, 교습소 · 여러 개는 쉼표/공백)" autocomplete="off" value="${escapeHtml(appState.actQuery || "")}">
          <button type="button" id="actSearchClear" class="act-search-clear" aria-label="검색어 지우기" title="검색어 지우기" style="display:none;">×</button>
        </div>
        <div class="act-filter-row" style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;align-items:center;">
          ${filterBtn("all", `전체 <strong>${total}</strong>`)}
          ${filterBtn("allowed", `가능 <strong>${counts.allowed}</strong>`)}
          ${filterBtn("blocked", `불가(X) <strong>${counts.blocked}</strong>`)}
          ${filterBtn("conditional", `조건부(△) <strong>${counts.conditional}</strong>`)}
          <span id="actResultCount" style="margin-left:auto;font-size: var(--fs-body);color:var(--ink-muted);font-weight:700;"></span>
        </div>
      </div>
      <div id="actList" style="margin-top:8px;">
        ${groups.map(g => {
          const gc = { allowed: 0, conditional: 0, blocked: 0 };
          g.items.forEach(it => { if (gc[it.status] !== undefined) gc[it.status] += 1; });
          return `
          <details class="act-group" data-cat="${escapeHtml(g.category)}">
            <summary class="act-group-head">
              <span class="act-group-name">${escapeHtml(g.category)}</span>
              <span class="act-group-counts" aria-label="이 카테고리 건수 요약">
                <span class="agc allowed${gc.allowed ? "" : " zero"}" data-cnt="allowed">가능 ${gc.allowed}</span>
                <span class="agc conditional${gc.conditional ? "" : " zero"}" data-cnt="conditional">조건부 ${gc.conditional}</span>
                <span class="agc blocked${gc.blocked ? "" : " zero"}" data-cnt="blocked">불가 ${gc.blocked}</span>
              </span>
              <span class="act-group-caret" aria-hidden="true">▾</span>
            </summary>
            <div class="act-chips">
              ${g.items.map(it => `
                <span class="act-row act-chip ${it.status}" data-status="${it.status}" data-text="${escapeHtml((g.category + " " + it.name).toLowerCase())}" title="${escapeHtml(it.name)} · ${escapeHtml(ACT_STATUS_LABEL[it.status] || "확인")}"><span class="act-chip-mark" aria-hidden="true">${ACT_CHIP_MARK[it.status] || "·"}</span>${escapeHtml(it.name)}</span>
              `).join("")}
            </div>
          </details>`;
        }).join("")}
        <div id="actEmpty" style="display:none;padding:20px 8px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);">조건에 맞는 시설이 없습니다.</div>
      </div>
    </div>

    <div style="padding:2px 4px 8px;font-size: var(--fs-body);color:var(--ink-muted);line-height:1.6;">
      행위제한 기준 안내 ${helpTipHtml(`<span class="vh-title">행위제한 기준 안내</span><span class="vh-row">· 토지이음 「국토의 계획 및 이용에 관한 법률」 행위제한 기준입니다.</span><span class="vh-row">· 최종 인허가·용도변경 가능 여부는 다른 법령(건축법·소방·지자체 조례), 유해업소·주차 기준 등에 따라 달라질 수 있으니 구청 건축과와 토지이음에서 확인하세요.</span>`, "행위제한 기준 안내 보기")}
    </div>
  `;

  body.querySelectorAll("[data-actfilter]").forEach(btn => {
    btn.addEventListener("click", () => {
      appState.actFilter = btn.dataset.actfilter;
      body.querySelectorAll("[data-actfilter]").forEach(b => b.classList.toggle("on", b === btn));
      applyActFilter();
    });
  });

  const inp = document.getElementById("actSearchInput");
  if (inp) {
    const onActInput = e => { appState.actQuery = (e && e.target ? e.target.value : "") || ""; applyActFilter(); };
    inp.addEventListener("input", onActInput);
    /* 한글 IME 조합이 끝날 때 한 번 더 반영 — 조합 중에도 튐 없이 자연스럽게 필터된다 */
    inp.addEventListener("compositionend", onActInput);
    inp.addEventListener("keydown", e => {
      if (e.key === "Escape" && inp.value) { e.preventDefault(); e.stopPropagation(); inp.value = ""; appState.actQuery = ""; applyActFilter(); }
    });
  }
  const actClr = document.getElementById("actSearchClear");
  if (actClr) actClr.addEventListener("click", () => {
    const i2 = document.getElementById("actSearchInput");
    appState.actQuery = "";
    if (i2) { i2.value = ""; try { i2.focus(); } catch (e) {} }
    applyActFilter();
  });
  /* [2026.12.28.7] 카테고리 접기/펼치기 — 사용자가 직접 토글한 상태만 기억한다(검색·필터로 인한 자동 펼침은 저장하지 않음) */
  if (!appState.actCatOpen || typeof appState.actCatOpen !== "object") appState.actCatOpen = {};
  body.querySelectorAll("#actList details.act-group").forEach(d => {
    d.addEventListener("toggle", () => {
      const autoMode = actQueryTokens(appState.actQuery || "").length > 0 || (appState.actFilter || "all") !== "all";
      if (autoMode) return;
      appState.actCatOpen[d.dataset.cat || ""] = !!d.open;
    });
  });
  applyActFilter();

  body.querySelectorAll("[data-ord-key]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.ordKey;
      if (appState.ordOpen === key) {
        appState.ordOpen = "";
        appState.ordCtx = null;
        body.querySelectorAll("[data-ord-key]").forEach(b => b.classList.remove("active"));
        updateOrdDetailBox();
        return;
      }
      openOrdinance({ mst: btn.dataset.ordMst || "", law_name: btn.dataset.ordName || "" }, btn.dataset.ordJo || "");
    });
  });
  updateOrdDetailBox();
  bindOrdSearch();
}

function renderAll() {
  renderMap();
  renderSidebar();
  // [2026.12.27.12] 조회 완료 후 현재 탭이 유사거래·매물이면 반경 점선 원·배지를 한 번 더 보장 동기화
  try {
    const p = activeParcel();
    if (typeof syncKakaoRadiusCircle === "function") syncKakaoRadiusCircle(desiredRadiusMeters(p), p);
  } catch (e) {}
}

document.querySelectorAll(".d-tab").forEach(btn => {
  btn.addEventListener("click", () => {
    /* [2026.12.29.12] 조회 중에는 다른 탭으로 못 넘어간다 — [추정시세] 탭 유지 */
    if (_lookupPending) return;
    if (btn.classList.contains("is-busy-locked")) return;
    setActiveDTab(btn.dataset.dtab);
    renderSidebar();
  });
});

/* 건물 동별 탭바: ▾ 드롭다운을 좌·우 ‹ › 슬라이드로 바꿈(2026.12.26.7) — 바깥 클릭 닫기 핸들러 제거 */

document.querySelectorAll("[data-layer]").forEach(btn => {
  btn.addEventListener("click", () => {
    const k = btn.dataset.layer;
    appState.layers[k] = !appState.layers[k];
    btn.classList.toggle("on", appState.layers[k]);
    renderMap();
  });
});

const _typeFilterEl = document.getElementById("typeFilter");
if (_typeFilterEl) {
  _typeFilterEl.addEventListener("change", e => {
    appState.typeFilter = e.target.value;
    renderMap();
  });
}

const SEARCH_HISTORY_KEY = "bibi_search_history_v1";
const SEARCH_HISTORY_MAX = 10;

function saveSearchHistory(entry) {
  try {
    if (!entry) return;
    const key = String(entry.address || entry.query || "").trim();
    if (!key) return;
    const list = loadSearchHistory().filter(x => String(x.address || x.query || "").trim() !== key);
    list.unshift({
      query: String(entry.query || key),
      address: String(entry.address || entry.query || "").trim(),
      name: String(entry.name || ""),
      kind: String(entry.kind || ""),
      ts: entry.ts || Date.now()
    });
    persistSearchHistory(list.slice(0, SEARCH_HISTORY_MAX));
  } catch {}
}

function loadSearchHistory() {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.filter(x => x && (x.address || x.query));
  } catch {
    return [];
  }
}

function persistSearchHistory(list) {
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify((list || []).slice(0, SEARCH_HISTORY_MAX)));
  } catch {}
}

/* ── [2026.12.31.2] .48 — 내 매물 주소 0ms 자동완성 캐시 ─────────────────────────────
 *  · /api/manager/listings 의 매물 주소(지번·도로명)를 localStorage 에 캐시해 두고
 *    입력창에서 최근 검색과 함께 0ms 로 즉시 보여 준다. 로그인 후 한 번만 조용히 새로 받는다. */
const MY_ADDR_CACHE_KEY = "bibi_my_listing_addrs_v1";
const MY_ADDR_MAX = 30;
function loadMyAddrCache() {
  try {
    const arr = JSON.parse(localStorage.getItem(MY_ADDR_CACHE_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter(x => x && (x.address || x.road)) : [];
  } catch { return []; }
}
function persistMyAddrCache(list) {
  try { localStorage.setItem(MY_ADDR_CACHE_KEY, JSON.stringify((list || []).slice(0, MY_ADDR_MAX))); } catch {}
}
let _myAddrFetched = false;
async function refreshMyAddrCache(force) {
  if (_myAddrFetched && !force) return;
  _myAddrFetched = true;
  try {
    const d = await fetch("api/manager/listings", { cache: "no-store" }).then(r => r.json());
    if (!d || !d.ok || !Array.isArray(d.listings)) return;
    const seen = {};
    const out = [];
    d.listings.forEach(it => {
      if (!it) return;
      const addr = String(it.address || "").trim();
      const road = String(it.road_address || "").trim();
      const key = (addr || road).replace(/\s+/g, "");
      if (!key || seen[key]) return;
      seen[key] = 1;
      out.push({ address: addr || road, road: road && road !== addr ? road : "", title: String(it.title || it.name || "").trim() });
    });
    persistMyAddrCache(out);
  } catch {}
}
function sugMyAddrRows(q) {
  const qq = String(q || "").trim().toLowerCase();
  const out = [];
  loadMyAddrCache().forEach(it => {
    if (out.length >= 3) return;
    const hay = [it.address, it.road, it.title].join(" ").toLowerCase();
    if (qq && !hay.includes(qq)) return;
    out.push({
      type: "my",
      title: it.address || it.road,
      sub: ["내 매물 주소", (it.road && it.road !== it.address) ? it.road : it.title, "0ms"].filter(Boolean).join(" · "),
      query: it.address || it.road
    });
  });
  return out;
}

function removeSearchHistory(idx) {
  const list = loadSearchHistory();
  if (idx >= 0 && idx < list.length) list.splice(idx, 1);
  persistSearchHistory(list);
}

function fmtHistoryTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) return "오늘";
  return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

function showHistoryDropdown() {
  const dd = document.getElementById("searchDropdown");
  if (!dd) return;
  const list = loadSearchHistory();
  if (!list.length) return;
  dd.innerHTML = `
    <div class="hist-head">
      <span class="hist-title">최근 검색</span>
      <button type="button" class="hist-clear" id="histClearBtn">전체 삭제</button>
    </div>
    ${list.map((it, idx) => `
      <div class="search-opt hist-opt" data-idx="${idx}" role="button" tabindex="0">
        <div class="hist-main">
          <span class="search-opt-title">${escapeHtml(it.address || it.query)}</span>
          <span class="search-opt-sub">${escapeHtml([it.name, it.kind, fmtHistoryTime(it.ts)].filter(Boolean).join(" · "))}</span>
        </div>
        <button type="button" class="hist-del" data-del="${idx}" aria-label="최근 검색 삭제">×</button>
      </div>
    `).join("")}
  `;
  dd.hidden = false;
  dd.querySelectorAll(".hist-opt").forEach(row => {
    row.addEventListener("click", e => {
      if (e.target && e.target.closest && e.target.closest(".hist-del")) return;
      const idx = Number(row.dataset.idx);
      const item = loadSearchHistory()[idx];
      if (!item) return;
      hideSearchDropdown();
      const q = item.address || item.query;
      const input = document.getElementById("searchInput");
      if (input) input.value = q;
      runAddressLookup(q);
    });
    row.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        row.click();
      }
    });
  });
  dd.querySelectorAll(".hist-del").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      removeSearchHistory(Number(btn.dataset.del));
      if (loadSearchHistory().length) showHistoryDropdown();
      else hideSearchDropdown();
    });
  });
  const clearBtn = dd.querySelector("#histClearBtn");
  if (clearBtn) {
    clearBtn.addEventListener("click", e => {
      e.stopPropagation();
      persistSearchHistory([]);
      hideSearchDropdown();
    });
  }
}

function hideSearchDropdown() {
  const dd = document.getElementById("searchDropdown");
  if (dd) {
    dd.hidden = true;
    dd.innerHTML = "";
  }
}

function showSearchDropdown(items, onPick) {
  const dd = document.getElementById("searchDropdown");
  if (!dd || !items || items.length < 2) {
    hideSearchDropdown();
    return;
  }
  dd.innerHTML = items.map((it, idx) => `
    <button type="button" class="search-opt" data-idx="${idx}">
      <span class="search-opt-title">${it.title}</span>
      <span class="search-opt-sub">${it.sub}</span>
    </button>
  `).join("");
  dd.hidden = false;
  dd.querySelectorAll(".search-opt").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      hideSearchDropdown();
      onPick(items[idx]);
    });
  });
}

document.addEventListener("click", e => {
  const form = document.getElementById("searchForm");
  if (form && !form.contains(e.target)) hideSearchDropdown();
});

const LookupProgress = (() => {
  /* [2026.12.27.11] 실제 응답 단계별(SSE /api/lookup_stream) 진행 표시.
     서버가 단계를 끝낼 때마다 보내는 step 이벤트(실제 구간·누적 소요 시간)로만 진행한다. */
  const STEPS = [
    { label: "① 좌표 · 필지 경계", detail: "지오코딩 · 필지 경계", pct: 25 },
    { label: "② 토지 · 건축물대장", detail: "공시지가 · 용도지역 · 건축물대장", pct: 50 },
    { label: "③ 실거래 · 비교사례", detail: "실거래 · 유사거래 집계", pct: 75 },
    { label: "④ 추정시세 정리", detail: "비교사례 추정시세 · 지도 반영", pct: 92 }
  ];
  let startedAt = 0;
  let timerId = null;
  let hideTimerId = null;
  let activeToken = 0;

  function els() {
    return {
      root: document.getElementById("lookupOverlay"),
      title: document.getElementById("lookupTargetTitle"),
      sub: document.getElementById("lookupSubText"),
      elapsed: document.getElementById("lookupElapsed"),
      bar: document.getElementById("lookupBarFill"),
      steps: Array.from(document.querySelectorAll("#lookupSteps .lookup-step"))
    };
  }

  function clearTimers() {
    if (timerId) { clearInterval(timerId); timerId = null; }
    if (hideTimerId) { clearTimeout(hideTimerId); hideTimerId = null; }
  }

  function setElapsed(sec) {
    const { elapsed } = els();
    if (elapsed && sec !== undefined && sec !== null && sec !== "") elapsed.textContent = `${Number(sec).toFixed(1)}초`;
  }

  function resetSteps() {
    const { steps, bar } = els();
    steps.forEach((el, i) => {
      el.classList.remove("done", "active", "err");
      const dot = el.querySelector(".lookup-step-dot");
      if (dot) dot.textContent = String(i + 1);
      const det = el.querySelector(".lookup-step-detail");
      if (det && STEPS[i]) det.textContent = STEPS[i].detail;
    });
    if (bar) bar.style.width = "8%";
  }

  function activate(idx, detail) {
    const { sub, bar, steps } = els();
    if (!steps.length) return;
    steps.forEach((el, i) => {
      el.classList.toggle("done", i < idx);
      el.classList.toggle("active", i === idx);
      const dot = el.querySelector(".lookup-step-dot");
      if (dot) dot.textContent = i < idx ? "✓" : String(i + 1);
    });
    const meta = STEPS[Math.min(idx, STEPS.length - 1)];
    if (sub) sub.textContent = detail || (meta ? meta.detail + " 중…" : "");
    if (bar && meta) bar.style.width = `${meta.pct}%`;
  }

  function start(targetLabel) {
    activeToken += 1;
    const token = activeToken;
    clearTimers();
    const { root, title, elapsed } = els();
    if (!root) return token;
    root.classList.remove("done", "err", "fallback");
    /* [2026.12.29.11] 지도가 1초 안에 먼저 움직이므로 큰 단계 진행 카드 대신 한 줄짜리 가벼운 '조회 중' 알약만 보여 준다 */
    root.classList.add("lookup-compact");
    if (title) title.textContent = "조회 중";
    startedAt = performance.now();
    if (elapsed) elapsed.textContent = "0.0초";
    resetSteps();
    activate(0, "좌표 · 필지 경계를 확인하는 중…");
    root.classList.add("show");
    timerId = setInterval(() => {
      if (token !== activeToken) return;
      const sec = ((performance.now() - startedAt) / 1000).toFixed(1);
      if (elapsed) elapsed.textContent = `${sec}초`;
    }, 120);
    return token;
  }

  /* 서버 SSE step 이벤트: {step: 1..4, label, detail, sec, total_sec, ...} — 해당 단계가 '실제로' 끝난 시점 */
  function step(token, ev) {
    if (token !== activeToken || !ev) return;
    const doneIdx = Math.max(0, Math.min(3, Number(ev.step) - 1));
    const { sub, bar, steps } = els();
    steps.forEach((el, i) => {
      const isDone = i <= doneIdx;
      el.classList.toggle("done", isDone);
      el.classList.toggle("active", i === doneIdx + 1 && doneIdx + 1 < steps.length);
      const dot = el.querySelector(".lookup-step-dot");
      if (dot) dot.textContent = isDone ? "✓" : String(i + 1);
      const det = el.querySelector(".lookup-step-detail");
      if (det) {
        if (i === doneIdx) det.textContent = `✓ ${Number(ev.sec || 0).toFixed(1)}초`;
        else if (!isDone) det.textContent = STEPS[i] ? STEPS[i].detail : "";
      }
    });
    setElapsed(ev.total_sec);
    const next = STEPS[doneIdx + 1];
    if (next) {
      if (sub) sub.textContent = next.detail + " 중…";
      if (bar) bar.style.width = `${next.pct}%`;
    } else if (bar) {
      bar.style.width = "96%";
    }
  }

  /* SSE 연결이 끊겨 일반 /api/lookup JSON 으로 자동 폴백할 때 */
  function fallback(token, msg) {
    if (token !== activeToken) return;
    const { sub, root } = els();
    if (root) root.classList.add("fallback");
    if (sub) sub.textContent = msg || "일반 조회로 이어서 불러오는 중…";
  }

  function finish(token, ok = true, summary = "", silent = false) {
    if (token !== activeToken) return;
    clearTimers();
    const { root, title, sub, elapsed, bar, steps } = els();
    if (!root) return;
    const sec = ((performance.now() - startedAt) / 1000).toFixed(1);
    if (elapsed) elapsed.textContent = `${sec}초`;
    /* [2026.12.29.12] 조회 중 알약은 [추정시세] 탭 안으로 이동 — 지도 위 오버레이는 오류 안내(.err)일 때만 잠깐 보여 준다 */
    if (silent) {
      root.classList.remove("show", "done", "err");
      return;
    }
    if (ok) {
      root.classList.remove("show", "done", "err");
      return;
    }
    root.classList.add("err");
    if (title) title.textContent = "조회 확인 필요";
    if (sub) sub.textContent = summary || "일부 정보를 불러오지 못했어요";
    hideTimerId = setTimeout(() => {
      if (token === activeToken) root.classList.remove("show", "err");
    }, 1800);
  }

  return { start, step, fallback, finish };
})();

function drawRawKakaoPolygons(src, fit = true) {
  if (!kakaoState || !kakaoState.active || !kakaoState.map || !Array.isArray(src) || !src.length) return false;
  clearKakaoPolygons();
  const drawn = [];
  src.forEach(rings => {
    if (!Array.isArray(rings) || !rings.length) return;
    const path = [];
    rings.forEach(ring => {
      if (!Array.isArray(ring) || ring.length < 3) return;
      const latlngs = [];
      ring.forEach(c => {
        if (!Array.isArray(c) || c.length < 2) return;
        const la = Number(c[0]), lo = Number(c[1]);
        if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
        latlngs.push(new kakao.maps.LatLng(la, lo));
      });
      if (latlngs.length >= 3) path.push(latlngs);
    });
    if (!path.length) return;
    try {
      const polygon = new kakao.maps.Polygon({
        map: kakaoState.map,
        path: path,
        strokeWeight: 3,
        strokeColor: "#2563eb",
        strokeOpacity: 0.95,
        strokeStyle: "solid",
        fillColor: "#3b82f6",
        fillOpacity: 0.24,
      });
      drawn.push(polygon);
    } catch (e) {}
  });
  if (!drawn.length) return false;
  kakaoState.polygons = drawn;
  kakaoState.polygonCenter = kakaoPolygonInnerPoint(src);
  if (fit && typeof kakaoFitPolygonGentle === "function") {
    try { kakaoFitPolygonGentle(src); } catch (e) {}
  }
  return true;
}

let _pendingQuickParcel = null;
let _quickParcelSeq = 0;

/* [2026.12.27.11] 이전 필지의 핀·반경 점선 원을 즉시 정리하고 새 위치에 임시 핀을 띄운다.
   (메인 마커 · 비교사례 핀 · 실거래/유사거래 핀 · 상가/매물 핀 · 반경 원/배지) */
function clearKakaoTempPin() {
  if (kakaoState.tempPin) { try { kakaoState.tempPin.setMap(null); } catch (e) {} }
  kakaoState.tempPin = null;
}
function showKakaoTempPin(lat, lng) {
  clearKakaoTempPin();
  if (!kakaoState.active || !kakaoState.map) return;
  const la = Number(lat), lo = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
  try {
    const el = document.createElement("div");
    el.className = "kakao-temp-pin";
    el.setAttribute("aria-label", "매물 분석 중");
    el.innerHTML = `<span class="ktp-pulse"></span><span class="ktp-dot">${ACTIVE_PIN_SVG}</span><span class="ktp-label">매물 분석 중...</span>`;
    const ov = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(la, lo),
      content: el, xAnchor: 0.5, yAnchor: 0.92, zIndex: 6, clickable: false,
    });
    ov.setMap(kakaoState.map);
    kakaoState.tempPin = ov;
  } catch (e) {}
}
function clearPreviousParcelOverlaysForPreview() {
  clearKakaoTempPin();
  try { clearKakaoSimilarPins(); } catch (e) {}
  try { clearKakaoDealPins(); } catch (e) {}
  try { clearKakaoHighlightPolygon(); } catch (e) {}
  try { kakaoRadiusCirclePending = null; clearKakaoRadiusCircleOverlay(); } catch (e) {}
  const rb = document.getElementById("mapRadiusBadge");
  if (rb) rb.hidden = true;
  try {
    if (kakaoState.activePin) { kakaoState.activePin.setMap(null); kakaoState.activePin = null; kakaoState.activePinKey = ""; }
  } catch (e) {}
}
function applyQuickPreviewData(d) {
  if (!d || !kakaoState || !kakaoState.active || !kakaoState.map) return false;
  const la = Number(d.lat), lo = Number(d.lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || (la === 0 && lo === 0)) return false;
  // 새 좌표로 지도를 옮기기 전에 이전 필지의 모든 핀·반경 원을 먼저 지운다
  clearPreviousParcelOverlaysForPreview();
  const ll = new kakao.maps.LatLng(la, lo);
  /* [2027.01.02.7] .94 1번 — 지도 클릭 조회는 지도가 이미 보고 있는 자리 그대로 둔다(중심·축척 변경 금지) */
  if (!lookupKeepZoomHeld()) {
    kakaoState.map.setCenter(ll);
    kakaoState.map.setLevel(1);
  }
  if (Array.isArray(d.polygons) && d.polygons.length) {
    drawRawKakaoPolygons(d.polygons, true);
    if (d.pnu) kakaoState.polygonKey = d.pnu;
  }
  showKakaoTempPin(la, lo);
  kakaoState.lastParcelKey = "";
  return true;
}
async function previewQuickParcel(q, opts) {
  // [2026.12.27.8] 조회 토큰(seq) + isStale 가드 — 이미 /api/lookup 결과가 반영된 뒤 늦게 도착한
  // quick 결과가 지도·필지 경계를 덮어쓰지 않도록 한다(동시 조회 경합 안전).
  const seq = ++_quickParcelSeq;
  const isStale = () => (opts && typeof opts.isStale === "function") ? !!opts.isStale() : false;
  try {
    const res = await fetch(`api/quick_parcel?q=${encodeURIComponent(q)}`);
    const d = await res.json();
    if (!d || !d.ok) return null;
    if (seq !== _quickParcelSeq || isStale()) return null;
    _pendingQuickParcel = d;
    const apply = () => {
      if (seq !== _quickParcelSeq || isStale()) return true;
      return applyQuickPreviewData(d);
    };
    if (!apply()) {
      let tries = 0;
      const timer = setInterval(() => {
        tries += 1;
        if (apply() || tries >= 25) clearInterval(timer);
      }, 250);
    }
    return d;
  } catch (e) {
    return null;
  }
}

/* [2026.12.27.11] SSE(text/event-stream) 한 응답을 읽어 이벤트별로 넘긴다.
   최종 done/error 이벤트를 돌려주고, 스트림이 끝 이벤트 없이 끊기면 null(→ 일반 조회 폴백). */
async function readLookupSse(res, onEvent) {
  const reader = res.body.getReader();
  const dec = new TextDecoder("utf-8");
  let buf = "";
  let finalEv = null;
  while (true) {
    const chunk = await reader.read();
    if (chunk && chunk.done) break;
    buf += dec.decode((chunk && chunk.value) || new Uint8Array(), { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      let evName = "message";
      const dataLines = [];
      frame.split(/\r?\n/).forEach(line => {
        if (line.indexOf("event:") === 0) evName = line.slice(6).trim();
        else if (line.indexOf("data:") === 0) dataLines.push(line.slice(5).trim());
      });
      if (!dataLines.length) continue;
      let payload = null;
      try { payload = JSON.parse(dataLines.join("\n")); } catch (e) { payload = null; }
      if (!payload) continue;
      try { if (typeof onEvent === "function") onEvent(evName, payload); } catch (e) {}
      if (evName === "done") finalEv = payload;
      else if (evName === "error") finalEv = Object.assign({ ok: false }, payload);
    }
  }
  return finalEv;
}

let _activeLookupAbort = null;
let _lastLookedUpKey = "";
/* [2027.01.02.7] .94 1번 — 지도에서 필지를 직접 클릭해 조회(map_click)할 때는 사용자가 보던 지도 축척(확대 레벨)을 그대로 유지한다.
   검색창 조회·자동완성·초기 진입일 때만 반경 500m 원에 맞춰 자동으로 맞춘다.
   조회가 끝나 renderAll 이 끝날 때까지 유지되고 finally 에서 원래대로 돌린다. */
let _lookupKeepZoom = null;
let _lookupKeepZoomSeq = 0;
function lookupKeepZoomHeld() { return !!_lookupKeepZoom; }
/* [2026.12.29.12] [추정시세] 탭 안 조회 중 알약 경과 초 — 조회 시작 시각 기준으로 0.1초마다 갱신 */
let _lookupStartedAt = 0;
let _lookupTickTimer = 0;
/* [2026.12.29.11] 조회 / 매물관리 지번 진입 즉시 UX — [추정시세] 탭 자동 전환 + 숫자 자리 가벼운 '불러오는 중…' */
function setActiveDTab(dtab) {
  if (!dtab) return;
  appState.dtab = dtab;
  document.querySelectorAll(".d-tab").forEach(b => b.classList.toggle("active", b.dataset.dtab === dtab));
}
/* [2026.12.29.12] 조회 중에는 [추정시세]가 아닌 탭을 잠근다(disabled · aria-disabled · .is-busy-locked) */
function _setLookupTabLock(locked) {
  document.querySelectorAll(".d-tab").forEach(b => {
    if (!b || !b.dataset || b.dataset.dtab === "valuation") return;
    if (locked) {
      b.classList.add("is-busy-locked");
      b.setAttribute("aria-disabled", "true");
      b.disabled = true;
    } else {
      b.classList.remove("is-busy-locked");
      b.removeAttribute("aria-disabled");
      b.disabled = false;
    }
  });
}
function _lookupElapsedLabel() {
  if (!_lookupStartedAt) return "0.0초";
  return `${((performance.now() - _lookupStartedAt) / 1000).toFixed(1)}초`;
}
function _startLookupTicker() {
  _stopLookupTicker();
  _lookupStartedAt = performance.now();
  _lookupTickTimer = setInterval(() => {
    const el = document.getElementById("valLookupElapsed");
    if (!el) return;
    const txt = _lookupElapsedLabel();
    if (el.textContent !== txt) el.textContent = txt;
  }, 100);
}
function _stopLookupTicker() {
  if (_lookupTickTimer) { clearInterval(_lookupTickTimer); _lookupTickTimer = 0; }
  _lookupStartedAt = 0;
}
function lookupLoadingHtml() {
  /* [2026.12.30.4] .39 — 조회 중 문구에서 주소를 빼고 '조회 중'만 표시 */
  const label = "조회 중";
  return `<div class="val-hero" id="valLookupLoading" aria-busy="true" role="status">
    <div class="val-hero-top"><span class="val-hero-title">추정시세 <span style="font-weight:600;color:var(--ink-muted);font-size: var(--fs-body);">(참고용)</span></span></div>
    <div class="val-lookup-pill" id="valLookupPill">
      <span class="val-lookup-spinner" aria-hidden="true"></span>
      <span class="val-lookup-pill-label">${escapeHtml(label)}</span>
      <span class="val-lookup-pill-elapsed" id="valLookupElapsed">${_lookupElapsedLabel()}</span>
      <button type="button" class="val-lookup-cancel" id="valLookupCancel" aria-label="조회 취소" title="조회 취소">✕ 중지</button>
    </div>
    <div class="val-hero-sub">실제 공시지가·실거래로 추정시세를 계산하는 중이에요.</div>
  </div>`;
}
function beginLookupLoading(ctrl, q) {
  _lookupPending = { ctrl: ctrl, q: q || "" };
  setActiveDTab("valuation");
  _setLookupTabLock(true);
  _startLookupTicker();
  try { renderSidebar(); } catch (e) {}
}
function endLookupLoading(ctrl) {
  if (_lookupPending && _lookupPending.ctrl === ctrl) {
    _lookupPending = null;
    _stopLookupTicker();
  }
  _setLookupTabLock(!!_lookupPending);
}
function _normAddrKey(s) {
  return String(s || "").trim().replace(/\s+/g, " ");
}
/* [2026.12.27.14] 조회 완료 알림 — 인터랙티브 사용법 따라하기(BibiTour)가 자동으로 다음 단계로 넘어간다 */
function notifyLookupDone(ok, jibun, q) {
  try { window.dispatchEvent(new CustomEvent("bibi:lookup-done", { detail: { q: q || "", ok: ok !== false, jibun: jibun || "" } })); } catch (e) {}
}
async function runAddressLookup(q, showCandidates = true, hint = null, forceRefresh = false) {
  /* [2027.01.02.7] .94 1번 — 지도 클릭(hint.source === "map_click") 조회는 축척 유지 컨텍스트를 켜고 끝나면 반드시 끈다 */
  const keepZoom = !!(hint && hint.source === "map_click");
  const keepCtx = keepZoom ? { seq: ++_lookupKeepZoomSeq } : null;
  _lookupKeepZoom = keepCtx;
  try {
    return await _runAddressLookup(q, showCandidates, hint, forceRefresh);
  } finally {
    if (_lookupKeepZoom === keepCtx) _lookupKeepZoom = null;
  }
}

async function _runAddressLookup(q, showCandidates = true, hint = null, forceRefresh = false) {
  const qKey = _normAddrKey(q);
  if (!forceRefresh && qKey && _lastLookedUpKey && qKey === _lastLookedUpKey) {
    /* [2026.12.29.11] 같은 지번 재조회(이미 로드된 필지)도 [추정시세] 탭으로 자동 전환 */
    setActiveDTab("valuation");
    try { renderSidebar(); } catch (e) {}
    notifyLookupDone(true, "", q);
    return;
  }
  if (_activeLookupAbort) {
    try { _activeLookupAbort.abort(); } catch (e) {}
  }
  const abortCtrl = new AbortController();
  _activeLookupAbort = abortCtrl;
  const btn = document.querySelector("#searchForm button[type='submit']");
  const cancelBtn = document.getElementById("btnCancelLookup");
  const refreshBtn = document.getElementById("btnRefreshParcel");
  const oldTxt = btn.textContent;
  btn.textContent = "조회 중";
  btn.disabled = true;
  if (refreshBtn) refreshBtn.disabled = true;
  if (cancelBtn) cancelBtn.style.display = "inline-flex";
  const loadToken = LookupProgress.start(q);
  /* [2026.12.29.11] 어느 탭에 있었든 [추정시세] 탭으로 자동 전환 + 숫자 자리 가벼운 로딩 표시(지도 이동은 quick_parcel 이 먼저) */
  beginLookupLoading(abortCtrl, q);
  // [2026.12.27.8] 지도 영역 먼저 그리기 — quick_parcel(지도 이동·필지 경계)을 기다리지 않고
  // /api/lookup 과 동시에 출발한다. quick 이 먼저 오면 1초 안에 지도가 움직이고,
  // lookup 결과가 도착하면 그때 사이드바·추천을 채운다. lookup 이 먼저 반영되면 quick 은 isStale 로 중단.
  let lookupSettled = false;
  let quickResolved = null;
  _pendingQuickParcel = null;
  previewQuickParcel(q, { isStale: () => lookupSettled || abortCtrl.signal.aborted })
    .then(d => { quickResolved = d; });
  if (abortCtrl.signal.aborted) {
    btn.textContent = oldTxt;
    btn.disabled = false;
    if (refreshBtn) refreshBtn.disabled = false;
    if (cancelBtn) cancelBtn.style.display = "none";
    endLookupLoading(abortCtrl);
    try { renderAll(); } catch (e) {}
    LookupProgress.finish(loadToken, false, "조회를 취소했어요", true);
    return;
  }
  try {
    /* [2026.12.28.4] lazy=1 — /map 첫 조회는 추정시세 탭 필수 최소만 받고 나머지 탭은 열 때 /api/parcel_tab 으로 지연 조회 */
    const refreshQs = (forceRefresh ? "&refresh=1" : "") + "&lazy=1";
    // [2026.12.27.11] 실제 단계별 SSE(/api/lookup_stream) 우선 → 프록시 버퍼링·연결 중단·오류 시 일반 JSON(/api/lookup) 자동 폴백
    let data = null;
    let streamOk = false;
    try {
      const sres = await fetch(`api/lookup_stream?q=${encodeURIComponent(q)}${refreshQs}`, {
        signal: abortCtrl.signal, headers: { "Accept": "text/event-stream" }, cache: "no-store",
      });
      const ct = String((sres.headers && sres.headers.get && sres.headers.get("content-type")) || "");
      if (sres.ok && sres.body && ct.indexOf("text/event-stream") >= 0) {
        const finalEv = await readLookupSse(sres, (evName, ev) => {
          if (evName === "step") {
            LookupProgress.step(loadToken, ev);
            // quick_parcel 이 아직 안 왔거나 실패했으면 ①단계 필지 경계 이벤트로 지도·임시 핀을 먼저 그린다
            if (Number(ev.step) === 1 && ev.polygons && ev.polygons.length && !_pendingQuickParcel) {
              try {
                applyQuickPreviewData(ev);
                _pendingQuickParcel = { lat: ev.lat, lng: ev.lng, pnu: ev.pnu, polygons: ev.polygons };
              } catch (e) {}
            }
          }
        });
        if (finalEv && !finalEv.fallback) { data = finalEv; streamOk = true; }
      }
    } catch (e) {
      if (e && e.name === "AbortError") throw e;
      streamOk = false;
    }
    if (!streamOk) {
      LookupProgress.fallback(loadToken, "일반 조회로 이어서 불러오는 중…");
      const res = await fetch(`api/lookup?q=${encodeURIComponent(q)}${refreshQs}`, { signal: abortCtrl.signal });
      data = await res.json();
    }
    lookupSettled = true;
    if (data && data.ok && data.place) {
      /* [2026.12.29.8] partial_blocked(추정시세 보류) 응답은 같은 지번 재조회가 막히지 않도록 키를 비운다 — 상단 조회 버튼으로 바로 다시 조회 */
      if (data.partial_blocked) {
        _lastLookedUpKey = "";
      } else {
        _lastLookedUpKey = qKey;
      }
      appState.lastLookup = { key: qKey, q: q, data: data };
      if (showCandidates && data.places && data.places.length >= 2) {
        showSearchDropdown(
          data.places.map(pl => ({
            title: pl.address,
            sub: `${pl.name} · ${pl.source} (${pl.lat}, ${pl.lng})`,
            query: pl.address,
            place: pl
          })),
          picked => {
            document.getElementById("searchInput").value = picked.query;
            runAddressLookup(picked.query, false);
          }
        );
      } else {
        hideSearchDropdown();
      }

      const pl = data.place;
      const ld = data.land;
      const b = data.building;
      const custom = buildCustomParcel(q, hint);
      custom.jibun = (ld && ld.loc) ? ld.loc : ((b && b.plat_plc) ? b.plat_plc : pl.address);
      custom.road = (b && b.new_plat_plc)
        ? `${b.new_plat_plc}${b.bld_nm ? " · " + b.bld_nm : ""}`
        : `${pl.address} (${pl.source})`;
      /* [2027.01.02.5] .92 2번 — 도로명주소 원문(외관 로드뷰 정문 기준점). 첫 조회 응답에 이미 있는 건축물대장 도로명주소를 그대로 쓴다 */
      custom.roadAddr = (b && b.new_plat_plc) ? String(b.new_plat_plc).trim() : "";
      custom.lat = pl.lat;
      custom.lng = pl.lng;
      custom.naverUrl = pl.naver_url || custom.naverUrl;
      custom.buildingSource = data.building_source || "";
      custom.buildingSourceNote = data.building_source_note || "";
      custom.buildingHistory = data.building_history || null;
      custom.isCmBuilding = String(data.building_source || "").indexOf("콘마켓") === 0;

      if (ld) {
        if (ld.pnu) custom.pnu = ld.pnu;
        if (ld.area) custom.landSqm = ld.area;
        if (ld.jimok) custom.jimok = ld.jimok;
        if (ld.zone) custom.zone = ld.zone;
        if (ld.eum_url) custom.eumUrl = ld.eum_url;
        if (ld.official_won) {
          custom.officialWon = ld.official_won;
          custom.officialYm = ld.official_ym;
          custom.officialPrice = Number((ld.official_won / 10000).toFixed(2));
        }
        if (ld.trend) custom.trend = ld.trend;
        if (ld.trend_labels) custom.trendLabels = ld.trend_labels;
      }
      /* [2026.12.27.15] 토지소유정보(VWorld getPossessionAttr) + 도로 필지 국·공유지/개인 사도 판별 */
      custom.landOwnership = data.land_ownership || (ld && ld.ownership) || null;
      custom.roadOwnership = data.road_ownership || (ld && ld.road_ownership) || null;
      if (!custom.pnu && typeof data.pnu === "string" && /^\d{19}$/.test(data.pnu)) custom.pnu = data.pnu;
      if (!custom.pnu && data.place && typeof data.place.pnu === "string" && /^\d{19}$/.test(data.place.pnu)) custom.pnu = data.place.pnu;
      const qpForPnu = quickResolved || _pendingQuickParcel;
      if (!custom.pnu && qpForPnu && typeof qpForPnu.pnu === "string" && /^\d{19}$/.test(qpForPnu.pnu)) custom.pnu = qpForPnu.pnu;
      if (!custom.pnu && typeof data.store_pnu === "string" && /^\d{19}$/.test(data.store_pnu)) custom.pnu = data.store_pnu;

      if (b) {
        if (b.plat_area > 0) custom.landSqm = Math.round(b.plat_area);
        if (b.tot_area > 0) custom.bldgSqm = Math.round(b.tot_area);
        custom.bldgUse = b.main_purps || custom.bldgUse;
        if (b.use_apr_day && b.use_apr_day.length === 8) {
          custom.approval = `${b.use_apr_day.slice(0,4)}.${b.use_apr_day.slice(4,6)}.${b.use_apr_day.slice(6,8)}`;
        } else if (b.approval_year) {
          custom.approval = `${b.approval_year}년 (연도만 확인)`;
        }
        if (b.parking_cnt !== undefined && b.parking_cnt !== null) {
          const bSrc = String(data.building_source || "");
          const bLabel = bSrc.indexOf("콘마켓") === 0 ? " (콘마켓 요약)" : (bSrc.indexOf("핀테이트") === 0 ? " (핀테이트 건축물대장)" : "");
          custom.parkingText = b.parking_cnt > 0 ? `${b.parking_cnt}대${bLabel}` : `미기재(0)${bLabel}`;
        }
        if (b.grnd_flr > 0 || b.ugrnd_flr > 0) {
          custom.floors = `${b.ugrnd_flr > 0 ? "지하" + b.ugrnd_flr + "층 / " : ""}지상 ${b.grnd_flr}층`;
        }
        if (b.bc_rat > 0) custom.feasibility.bcr = `${b.bc_rat.toFixed(1)}%`;
        if (b.vl_rat > 0) custom.feasibility.far = `${b.vl_rat.toFixed(1)}%`;
        if (b.strct) custom.feasibility.estFloor = `${b.strct} · ${custom.floors}`;
      }
      applyViolationFields(custom, b);

      custom.stores = Array.isArray(data.stores) ? data.stores : [];
      custom.storeMeta = { stdrYm: data.store_stdr_ym || "", source: data.store_source || "" };
      custom.floorRows = Array.isArray(data.floors) ? data.floors : [];
      custom.floorMeta = { fetched: data.floor_fetched || "", source: data.floor_source || "" };
      custom.exclusiveParts = data.exclusive_parts || null;
      custom.dongData = data.dong_data || null;
      custom.feasibilityExcluded = data.feasibility_excluded || null;

      /* [2026.12.28.4] 탭별 지연 로딩 상태 — 서버 lazy 응답의 pending_tabs 만 탭을 열 때 추가 조회한다 */
      custom._lookupQ = q;
      custom._lookupKey = qKey;
      custom.lazyMode = !!data.lazy;
      custom.tabPending = Array.isArray(data.pending_tabs) ? data.pending_tabs.slice() : [];
      custom._tabLoaded = {};
      custom._tabLoading = {};
      custom._tabError = {};
      custom._tabToken = {};
      custom._tabProm = {};
      custom._tabSeq = 0;
      custom._tabPnu = custom.pnu || "";
      custom._forceRefresh = !!forceRefresh;
      if (forceRefresh) clearParcelTabCaches(custom.pnu || data.store_pnu || "", q);
      /* [2026.12.28.4] 분석 리포트 재료 — lazy 첫 조회에서 빠진 탭 데이터는 parcel_tab 응답이 이 js 으로 반영된다 */
      if (appState.lastLookup && appState.lastLookup.data && appState.lastLookup.data.ok) {
        appState.lastLookup.data.lazy = custom.lazyMode;
        appState.lastLookup.data.pending_tabs = custom.tabPending.slice();
      }

      applyTradeData(custom, data);
      saveSearchHistory({
        query: q,
        address: custom.jibun || pl.address || q,
        name: (b && b.bld_nm) || pl.name || "",
        kind: data.prop_kind || "",
        ts: Date.now()
      });

      appState.search = "";
      // [2026.12.27.10] 새 필지 조회 — 아파트/단지 내 상가 서브 보기는 '아파트'부터
      appState.dealAptView = "apt";
      appState.similarAptView = "apt";
      appState.customParcel = custom;
      appState.selectedId = custom.id;
      clearKakaoTempPin();
      /* [2026.12.29.6] 새로고침 1회 완료 시 즉시 해제(렌더 전에 해제 — 첫 renderSidebar 탭 로드가 refresh=1 을 다시 쓰지 않게)
         + 추정시세 첫 표시 뒤 나머지 탭 백그라운드 선로딩 */
      custom._forceRefresh = false;
      endLookupLoading(abortCtrl);
      renderAll();
      /* [2026.12.29.11] 자동 선로딩(scheduleLazyPrefetch) 중지 — 탭은 사용자가 누를 때만 1개씩 조회한다 */
      LookupProgress.finish(loadToken, true, `${custom.jibun || q} 정보를 반영했어요`);
      notifyLookupDone(true, custom.jibun || "", q);
    } else {
      hideSearchDropdown();
      const custom = buildCustomParcel(q, hint);
      appState.customParcel = custom;
      appState.selectedId = custom.id;
      clearKakaoTempPin();
      endLookupLoading(abortCtrl);
      renderAll();
      LookupProgress.finish(loadToken, false, "정확한 필지를 찾지 못해 기본 화면을 표시했어요");
      notifyLookupDone(false, "", q);
    }
  } catch (err) {
    if (err && err.name === "AbortError") {
      clearKakaoTempPin();
      endLookupLoading(abortCtrl);
      try { renderAll(); } catch (e) {}
      LookupProgress.finish(loadToken, false, "조회를 취소했어요", true);
      return;
    }
    const custom = buildCustomParcel(q, hint);
    appState.customParcel = custom;
    appState.selectedId = custom.id;
    clearKakaoTempPin();
    endLookupLoading(abortCtrl);
    renderAll();
    LookupProgress.finish(loadToken, false, "네트워크 오류로 조회를 끝내지 못했어요");
  } finally {
    /* [2026.12.29.12] 정상·오류·취소 어느 경로로 빠져나가든 탭 잠금·알약 타이머가 남지 않도록 여기서 한 번 더 보장 */
    if (_lookupPending && _lookupPending.ctrl === abortCtrl) endLookupLoading(abortCtrl);
    // [2026.12.27.8] 이 요청이 아직 최신일 때만 버튼 상태를 되돌린다(새 조회의 '조회 중'을 덮지 않게)
    if (_activeLookupAbort === abortCtrl) {
      _activeLookupAbort = null;
      btn.textContent = oldTxt;
      btn.disabled = false;
      const rb = document.getElementById("btnRefreshParcel");
      if (rb) rb.disabled = false;
      const cb = document.getElementById("btnCancelLookup");
      if (cb) cb.style.display = "none";
    }
  }
}

document.getElementById("searchForm").addEventListener("submit", async e => {
  e.preventDefault();
  const q = document.getElementById("searchInput").value.trim();
  if (!q) return;
  /* [2027.01.01.3] .69 — 상단 주소 조회는 항상 실조회(/api/lookup_stream)로 보낸다.
     정적 데모 PARCELS 문자열 매칭 단락(구 `hits.length >= 2` 드롭다운 · `hits.length === 1` 즉시 선택)은
     사직동 98-8 입력을 하드코딩 좌표의 정적 카드 p1으로 갈아태우는 원인이어서 제거했다. */
  await runAddressLookup(q, true);
});

/* ── [2026.12.27.14] 주소 검색창 실시간 초고속 자동완성 ─────────────────────────────
 *  · 입력 90ms 디바운스 · 2글자 이상이면 /api/addr_suggest 호출(AbortController 로 이전 요청 취소)
 *  · 최근 검색·내 매물 주소(0ms, localStorage) + 실시간 추천 주소(카카오 주소·키워드)를 한 드롭다운에 함께 표시
 *    [2026.12.31.2] .48 — 자동완성 서버가 카카오 전용으로 빨라지고, 내 매물 주소는 0ms 로 먼저 보여 준다
 *  · ↑/↓ + Enter · 마우스 클릭으로 선택하면 즉시 조회 · Esc/바깥 클릭 시 닫힘
 * ─────────────────────────────────────────────────────────────────────────── */
const AddrSuggest = { timer: 0, abort: null, seq: 0, items: [], q: "", loading: false, ms: null, active: -1, rows: [] };

function sugHistoryRows(q) {
  const list = loadSearchHistory();
  const qq = String(q || "").trim().toLowerCase();
  const out = [];
  list.forEach((it, idx) => {
    if (out.length >= (qq ? 3 : 5)) return;
    const hay = [it.address, it.query, it.name, it.kind].join(" ").toLowerCase();
    if (qq && !hay.includes(qq)) return;
    out.push({
      type: "history",
      title: it.address || it.query,
      sub: [it.name, it.kind, fmtHistoryTime(it.ts)].filter(Boolean).join(" · "),
      query: it.address || it.query,
      historyIdx: idx
    });
  });
  return out;
}

function scrollActiveSugIntoView() {
  const dd = document.getElementById("searchDropdown");
  if (!dd) return;
  const el = dd.querySelector(".search-opt.active");
  if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: "nearest" }); } catch (e) {} }
}

function renderAddrSuggestDropdown() {
  const dd = document.getElementById("searchDropdown");
  if (!dd) return;
  const q = (AddrSuggest.q || "").trim();
  const histRows = sugHistoryRows(q);
  const myRows = sugMyAddrRows(q);
  const sugRows = (AddrSuggest.items || []).map(it => ({
    type: "suggest",
    title: it.title || it.address || "",
    sub: it.sub || it.address || "",
    kind: it.kind || "주소",
    query: it.address || it.title || "",
    raw: it
  }));
  const rows = histRows.concat(myRows, sugRows);
  AddrSuggest.rows = rows;
  if (AddrSuggest.active >= rows.length) AddrSuggest.active = rows.length - 1;
  if (!rows.length && !q && !AddrSuggest.loading) { hideSearchDropdown(); return; }
  let html = "";
  if (histRows.length) {
    html += `<div class="sug-section-head"><span>최근 검색</span><span class="sug-ms">0ms</span><button type="button" class="hist-clear" id="histClearBtn">전체 삭제</button></div>`;
    html += histRows.map((r, i) => `<button type="button" class="search-opt hist-opt${AddrSuggest.active === i ? " active" : ""}" data-sug-idx="${i}">
        <span class="hist-main"><span class="search-opt-title">${escapeHtml(r.title)}</span><span class="search-opt-sub">${escapeHtml(r.sub)}</span></span>
        <span class="hist-del" data-sug-del="${r.historyIdx}" role="button" aria-label="최근 검색 삭제">×</span>
      </button>`).join("");
  }
  if (myRows.length) {
    const myOff = histRows.length;
    html += `<div class="sug-section-head"><span>내 매물 주소</span><span class="sug-ms">0ms</span></div>`;
    html += myRows.map((r, i) => `<button type="button" class="search-opt hist-opt my-opt${AddrSuggest.active === (myOff + i) ? " active" : ""}" data-sug-idx="${myOff + i}">
        <span class="hist-main"><span class="search-opt-title">${escapeHtml(r.title)}</span><span class="search-opt-sub">${escapeHtml(r.sub)}</span></span>
      </button>`).join("");
  }
  if (q) {
    const msTxt = AddrSuggest.loading ? "검색 중" : (AddrSuggest.ms != null ? `${Math.round(AddrSuggest.ms)}ms` : "");
    html += `<div class="sug-section-head"><span>추천 주소</span><span class="sug-ms">${escapeHtml(msTxt)}</span></div>`;
    if (AddrSuggest.loading && !sugRows.length) {
      html += `<div class="sug-hint loading">주소를 찾는 중</div>`;
    } else if (!sugRows.length && !AddrSuggest.loading) {
      html += `<div class="sug-hint">추천 주소가 없어요. 🔍 조회를 눌러 그대로 검색해 보세요.</div>`;
    } else {
      html += sugRows.map((r, j) => {
        const flatIdx = histRows.length + myRows.length + j;
        const kcls = r.kind === "지번" ? "jibun" : (r.kind === "도로명" ? "road" : "place");
        return `<button type="button" class="search-opt sug-opt${AddrSuggest.active === flatIdx ? " active" : ""}" data-sug-idx="${flatIdx}">
          <span class="sug-kind ${kcls}">${escapeHtml(r.kind)}</span>
          <span class="sug-txt"><span class="search-opt-title">${escapeHtml(r.title)}</span><span class="search-opt-sub">${escapeHtml(r.sub)}</span></span>
        </button>`;
      }).join("");
    }
  }
  dd.innerHTML = html;
  dd.hidden = false;
  dd.querySelectorAll("[data-sug-idx]").forEach(btn => {
    btn.addEventListener("click", e => {
      if (e.target && e.target.closest && e.target.closest("[data-sug-del]")) return;
      const row = AddrSuggest.rows[Number(btn.dataset.sugIdx)];
      if (row) pickAddrSuggestRow(row);
    });
  });
  dd.querySelectorAll("[data-sug-del]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation(); e.preventDefault();
      removeSearchHistory(Number(btn.dataset.sugDel));
      renderAddrSuggestDropdown();
      if (!AddrSuggest.rows.length) hideSearchDropdown();
    });
  });
  const clearBtn = dd.querySelector("#histClearBtn");
  if (clearBtn) clearBtn.addEventListener("click", e => {
    e.stopPropagation(); e.preventDefault();
    persistSearchHistory([]);
    renderAddrSuggestDropdown();
  });
}

function pickAddrSuggestRow(row) {
  if (!row) return;
  const q = row.query || row.title;
  if (!q) return;
  hideSearchDropdown();
  const input = document.getElementById("searchInput");
  if (input) input.value = q;
  runAddressLookup(q, false);
}

function addrSuggestOnInput() {
  const input = document.getElementById("searchInput");
  const q = (input ? input.value : "").trim();
  AddrSuggest.q = q;
  AddrSuggest.active = -1;
  clearTimeout(AddrSuggest.timer);
  AddrSuggest.timer = 0;
  if (AddrSuggest.abort) { try { AddrSuggest.abort.abort(); } catch (e) {} AddrSuggest.abort = null; }
  const mySeq = ++AddrSuggest.seq;
  if (q.length < 2) {
    AddrSuggest.items = [];
    AddrSuggest.loading = false;
    AddrSuggest.ms = null;
    if (q.length === 0 && !loadSearchHistory().length && !loadMyAddrCache().length) { hideSearchDropdown(); return; }
    renderAddrSuggestDropdown(); /* 최근 검색·내 매물 주소(0ms)만 즉시 표시 */
    return;
  }
  AddrSuggest.items = [];
  AddrSuggest.ms = null;
  AddrSuggest.loading = true;
  renderAddrSuggestDropdown(); /* 최근 검색·내 매물 주소 먼저 0ms · 추천 주소는 90ms 뒤 호출 */
  AddrSuggest.timer = setTimeout(async () => {
    if (mySeq !== AddrSuggest.seq) return;
    const cur = (document.getElementById("searchInput")?.value || "").trim();
    if (cur !== q) return;
    const ac = new AbortController();
    AddrSuggest.abort = ac;
    const t0 = (performance && performance.now) ? performance.now() : Date.now();
    try {
      const d = await fetch(`api/addr_suggest?q=${encodeURIComponent(q)}`, { signal: ac.signal, cache: "no-store" }).then(r => r.json());
      if (mySeq !== AddrSuggest.seq) return;
      if ((document.getElementById("searchInput")?.value || "").trim() !== q) return;
      AddrSuggest.items = (d && Array.isArray(d.items)) ? d.items : [];
      AddrSuggest.ms = (d && typeof d.ms === "number") ? d.ms : Math.round(((performance && performance.now) ? performance.now() : Date.now()) - t0);
      AddrSuggest.loading = false;
      renderAddrSuggestDropdown();
    } catch (e) {
      if (e && e.name === "AbortError") return;
      if (mySeq !== AddrSuggest.seq) return;
      AddrSuggest.loading = false;
      AddrSuggest.items = [];
      renderAddrSuggestDropdown();
    } finally {
      if (AddrSuggest.abort === ac) AddrSuggest.abort = null;
    }
  }, 90);
}

const searchInputEl = document.getElementById("searchInput");
if (searchInputEl) {
  refreshMyAddrCache(); /* [2026.12.31.2] .48 — 내 매물 주소를 한 번 조용히 받아 캐시(있으면 0ms 표시용) */
  searchInputEl.addEventListener("focus", () => {
    if (appState.composing) return;
    /* 포커스 시에는 최근 검색·내 매물 주소(0ms)만 보여준다 — 글자를 치면 그때 추천 주소를 불러온다 */
    AddrSuggest.q = "";
    AddrSuggest.items = [];
    AddrSuggest.loading = false;
    AddrSuggest.ms = null;
    AddrSuggest.active = -1;
    refreshMyAddrCache();
    if (loadSearchHistory().length || loadMyAddrCache().length) renderAddrSuggestDropdown();
  });
  searchInputEl.addEventListener("click", () => {
    if (!(searchInputEl.value || "").trim() && (loadSearchHistory().length || loadMyAddrCache().length)) {
      AddrSuggest.q = "";
      AddrSuggest.items = [];
      AddrSuggest.active = -1;
      renderAddrSuggestDropdown();
    }
  });
  searchInputEl.addEventListener("compositionstart", () => {
    appState.composing = true;
  });
  searchInputEl.addEventListener("compositionend", () => {
    appState.composing = false;
    addrSuggestOnInput();
  });
  searchInputEl.addEventListener("input", () => {
    if (appState.composing) return;
    addrSuggestOnInput();
  });
  searchInputEl.addEventListener("keydown", e => {
    const dd = document.getElementById("searchDropdown");
    const open = !!(dd && !dd.hidden);
    if (e.key === "Escape" || e.key === "Esc") {
      if (open) { e.preventDefault(); e.stopPropagation(); hideSearchDropdown(); }
      return;
    }
    if (!open) return;
    const rows = AddrSuggest.rows || [];
    if (!rows.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      AddrSuggest.active = (AddrSuggest.active + 1) % rows.length;
      renderAddrSuggestDropdown();
      scrollActiveSugIntoView();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      AddrSuggest.active = (AddrSuggest.active - 1 + rows.length) % rows.length;
      renderAddrSuggestDropdown();
      scrollActiveSugIntoView();
    } else if (e.key === "Enter") {
      if (AddrSuggest.active >= 0 && AddrSuggest.active < rows.length) {
        e.preventDefault();
        e.stopPropagation();
        pickAddrSuggestRow(rows[AddrSuggest.active]);
      }
      /* active 가 없으면 기본 동작(폼 submit → 🔍 조회)으로 진행 */
    }
  });
}

document.addEventListener("pointerdown", e => {
  const form = document.getElementById("searchForm");
  if (form && !form.contains(e.target)) hideSearchDropdown();
});

function syncUnitToggle() {
  const btn = document.getElementById("btnUnitToggle");
  if (!btn) return;
  const py = isPyeongUnit();
  btn.textContent = py ? "평" : "㎡";
  btn.setAttribute("aria-pressed", py ? "true" : "false");
  btn.title = py ? "면적 단위 변경 (누르면 ㎡)" : "면적 단위 변경 (누르면 평)";
}

function toggleAreaUnit() {
  setAreaUnit(isPyeongUnit() ? "sqm" : "pyeong");
}

/* [2026.12.26.6] 평↔㎡ 재렌더링 때 펼쳐 둔 <details>(비교사례·조례 아코디언) 상태를 저장·복원 */
function captureSidebarDetailsState() {
  const body = document.getElementById("sidebarBody");
  const out = {};
  if (!body || !body.querySelectorAll) return out;
  const ds = body.querySelectorAll("details");
  Array.prototype.forEach.call(ds || [], (d, i) => {
    if (!d) return;
    const key = d.id ? ("id:" + d.id) : ("i:" + i);
    out[key] = !!d.open;
    if (!d.id) d.dataset = d.dataset || {};
  });
  return out;
}
function restoreSidebarDetailsState(st) {
  const body = document.getElementById("sidebarBody");
  if (!body || !st || !body.querySelectorAll) return;
  const ds = body.querySelectorAll("details");
  Array.prototype.forEach.call(ds || [], (d, i) => {
    if (!d) return;
    const key = d.id ? ("id:" + d.id) : ("i:" + i);
    if (Object.prototype.hasOwnProperty.call(st, key)) d.open = !!st[key];
  });
}
function renderSidebarKeepOpen() {
  const st = captureSidebarDetailsState();
  renderSidebar();
  restoreSidebarDetailsState(st);
}

function setAreaUnit(unit) {
  const next = unit === "sqm" ? "sqm" : "pyeong";
  if ((isPyeongUnit() ? "pyeong" : "sqm") === next) return;
  appState.unit = next;
  saveAreaUnit(next);
  syncUnitToggle();
  renderSidebarKeepOpen();
  const modal = document.getElementById("infoModal");
  const modalOpen = modal && modal.classList.contains("open");
  const pnu = activeParcel().pnu || "";
  if (window.DeckUI && window.DeckUI.isOpen && window.DeckUI.isOpen()) {
    try { window.DeckUI.refreshData(); } catch (e) {}
  } else if (modalOpen && pnu && appState.feasibilityModalPnu === pnu) {
    openLegacyFeasibilityModal(activeParcel());
  }
  if (modalOpen && _valInfoOpenPnu !== null) refreshOpenValInfo();
  if (compMap.open) renderCompMapBody(activeParcel(), compMap.idx);
}

document.addEventListener("click", e => {
  const btn = e.target && e.target.closest ? e.target.closest("#btnUnitToggle") : null;
  if (btn) toggleAreaUnit();
});

document.getElementById("btnZoomIn").addEventListener("click", () => {
  if (kakaoState.active) {
    kakaoZoomBy(-1);
    return;
  }
  if (mapView.mode === "google") {
    appState.zoom = Math.min(19, appState.zoom + 1);
    updateZoomLabel();
    updateGoogleFrame();
    return;
  }
  animateLocalZoom(Math.round(mapView.z) + 1, null);
});

document.getElementById("btnZoomOut").addEventListener("click", () => {
  if (kakaoState.active) {
    kakaoZoomBy(1);
    return;
  }
  if (mapView.mode === "google") {
    appState.zoom = Math.max(13, appState.zoom - 1);
    updateZoomLabel();
    updateGoogleFrame();
    return;
  }
  animateLocalZoom(Math.round(mapView.z) - 1, null);
});

document.getElementById("btnResetMap").addEventListener("click", () => {
  const p = activeParcel();
  if (kakaoState.active) {
    syncKakaoParcel(p, true, true);
    return;
  }
  if (mapView.mode === "google") {
    updateGoogleFrame(true);
    return;
  }
  cancelMapAnimation();
  focusParcelOnLocalMap(p);
});

const _btnJibunTog = document.getElementById("btnJibunToggle");
if (_btnJibunTog) _btnJibunTog.addEventListener("click", () => {
  appState.jibunOn = !appState.jibunOn;
  const btn = document.getElementById("btnJibunToggle");
  if (btn) {
    btn.textContent = appState.jibunOn ? "지번 ON" : "지번 OFF";
    btn.setAttribute("aria-pressed", appState.jibunOn ? "true" : "false");
    btn.classList.toggle("off", !appState.jibunOn);
  }
  if (kakaoState.active) {
    renderKakaoMarkers(activeParcel(), true);
    renderKakaoActivePin(activeParcel());
  } else if (mapView.mode === "local") {
    renderLocalMap();
  }
  if (compMap.open) renderCompMapBody(activeParcel(), compMap.idx);
});

document.getElementById("btnGoogleToggle").addEventListener("click", () => {
  if (kakaoState.active) return;
  mapView.mode = mapView.mode === "google" ? "local" : "google";
  if (mapView.mode === "google") {
    appState.zoom = Math.max(13, Math.min(19, Math.round(mapView.z)));
    updateZoomLabel();
    updateGoogleFrame(true);
  } else {
    mapView.z = Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, Number(appState.zoom) || 16));
    appState.zoom = Math.round(mapView.z);
    updateZoomLabel();
    updateGoogleFrame();
    renderLocalMap();
  }
});

function openModal(title, html) {
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalContent").innerHTML = html;
  appState.modalEscClose = false;
  appState.modalCloseLock = false;
  /* [2026.12.27.3] 창 모드(크기조절·최대화)를 매번 초기화한다 — 사업성 분석·로드뷰는 openModal 직후 각자 다시 붙인다.
     드래그로 찍힌 인라인 width/height 가 다음 창에 남아 깨지지 않게 하고, 크기조절 핸들도 기본 창에는 붙이지 않는다. */
  const card = document.querySelector("#infoModal .modal-card");
  if (card) {
    card.classList.remove("feas-modal", "feas-max", "tax-modal", "rv-modal", "rv-max");
    card.style.width = ""; card.style.height = ""; card.style.position = ""; card.style.transform = "";
    card.dataset.dragX = ""; card.dataset.dragY = "";
  }
  const fmx = document.getElementById("btnFeasMax");
  if (fmx) { fmx.style.display = "none"; fmx.textContent = "⤢ 최대화"; fmx.onclick = null; }
  const rmx = document.getElementById("btnRvMax");
  if (rmx) { rmx.style.display = "none"; rmx.textContent = "⤢ 최대화"; rmx.onclick = null; }
  if (typeof syncInfoTourBtn === "function") syncInfoTourBtn(null);
  document.getElementById("infoModal").classList.add("open");
}

/* [2026.12.28.1] 모달 헤더의 ▶ 따라하기 — 세금 계산(tax) · 사업성 분석(feas) 창에서만 표시 */
function syncInfoTourBtn(kind) {
  const b = document.getElementById("btnInfoTour");
  if (!b) return;
  if (kind) { b.style.display = ""; b.setAttribute("data-tour", kind); b.textContent = "▶ 따라하기"; }
  else { b.style.display = "none"; b.removeAttribute("data-tour"); }
}

/* [2026.12.27.3] 사업성 분석 창 — 마우스 드래그 크기 조절(resize: both) + 최대화/복원(⤢/⤡) */
function applyFeasModalChrome(prev) {
  const card = document.querySelector("#infoModal .modal-card");
  const mx = document.getElementById("btnFeasMax");
  if (!card || !mx) return;
  card.classList.add("feas-modal");
  card.classList.remove("rv-modal", "rv-max");
  if (prev) {
    /* 탭(단독/공동) 전환으로 다시 그릴 때는 사용자가 조절해 둔 크기·최대화 상태를 유지한다 */
    card.style.width = prev.w || "";
    card.style.height = prev.h || "";
    card.classList.toggle("feas-max", !!prev.max);
  }
  mx.style.display = "";
  mx.textContent = card.classList.contains("feas-max") ? "⤡ 원래 크기" : "⤢ 최대화";
  mx.onclick = () => {
    if (!card.classList.contains("feas-modal")) return;
    /* 드래그로 찍힌 인라인 width/height 가 .feas-max 의 inset 고정을 덮지 않도록 비운다 */
    card.style.width = ""; card.style.height = ""; card.style.transform = "";
    card.dataset.dragX = ""; card.dataset.dragY = "";
    const on = card.classList.toggle("feas-max");
    mx.textContent = on ? "⤡ 원래 크기" : "⤢ 최대화";
  };
}

function buildConmarketUrl(p) {
  const lat = Number(p.lat), lng = Number(p.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && p.pnu) {
    return `https://www.conmarket.net/map?z=17&lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}&pnu=${encodeURIComponent(p.pnu)}&layers=recommend%2Ctrade%2Clisting`;
  }
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.conmarket.net/map?z=17&lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}&layers=recommend%2Ctrade%2Clisting`;
  }
  return "https://www.conmarket.net/map";
}

const THEME_KEY = "bibi_theme_v1";
const desktopMq = window.matchMedia("(min-width: 900px)");
function themeBtnLabel(theme) {
  const base = theme === "dark" ? "🌙 어둡게" : "☀️ 밝게";
  try { if (window.BibiI18n && typeof window.BibiI18n.t === "function") return window.BibiI18n.t(base); } catch (e) {}
  return base;
}
function updateThemeButton(theme) {
  const btn = document.getElementById("btnThemeToggle");
  if (!btn) return;
  const isDark = theme === "dark";
  btn.textContent = themeBtnLabel(isDark ? "dark" : "light");
  btn.setAttribute("aria-pressed", String(isDark));
}
window.addEventListener("bibi:langchange", () => {
  const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  updateThemeButton(cur);
});
function applyThemeMode() {
  let saved = "";
  try { saved = localStorage.getItem(THEME_KEY) || ""; } catch {}
  const osDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const next = (saved === "dark" || saved === "light") ? saved : (osDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", next);
  updateThemeButton(next);
  /* [2026.12.30.8] .43 — 5번: 테마 전환 시 카카오 지도 타일 필터 동기화 */
  try { if (typeof syncKakaoMapDark === "function") syncKakaoMapDark(); } catch (e) {}
}
applyThemeMode();
if (desktopMq.addEventListener) desktopMq.addEventListener("change", applyThemeMode);
const themeBtn = document.getElementById("btnThemeToggle");
if (themeBtn) {
  themeBtn.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    updateThemeButton(next);
    refreshKakaoRadiusCircleTheme();
    /* [2026.12.30.8] .43 — 5번: 테마 전환 시 카카오 지도 타일 필터 동기화 */
    try { syncKakaoMapDark(); } catch (e) {}
  });
}

const copyCmBtn = document.getElementById("btnCopyConmarket");
if (copyCmBtn) {
  copyCmBtn.addEventListener("click", () => {
    const p = activeParcel();
    const url = buildConmarketUrl(p);
    openModal(
      `콘마켓 지도 링크 · ${p.jibun}`,
      `<p style="font-size: var(--fs-body);color:var(--ink-muted);margin-bottom:8px;word-break:keep-all;">폰 앱 보안 정책상 동적 외부 링크는 바로 열기 버튼에 못 넣어, 아래 주소를 길게 눌러 복사한 뒤 브라우저에 붙여넣어 주세요.</p><div style="user-select:text;-webkit-user-select:text;padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-sub);font-size: var(--fs-body);word-break:break-all;line-height:1.5;">${escapeHtml(url)}</div>`
    );
  });
}

/* ── [2026.12.26.4] 사업성 분석 — 🏠 단독(통건물) | 🏢 공동(구분) 구조 개편 ── */
function feasBizParts(p, d) {
  const b = (d && d.buildable) || null;
  const bc = (b && b.build_cost) || {};
  const costLow = Number(bc.total_low_man || 0), costHigh = Number(bc.total_high_man || 0);
  const costMid = Math.round((costLow + costHigh) / 2);
  const v = p.valuation || {};
  const use = (typeof activeValuation === "function" ? activeValuation(p) : null) || (v.ok ? v : (v.fallback || null));
  const sp = (use && use.split && use.split.ok) ? use.split : null;
  const landMan = sp ? Math.round(Number(sp.land_est || 0) / 10000) : 0;
  const biz = (b && b.business) || null;
  return { b, bc, costLow, costHigh, costMid, landMan, biz, ry: (b && b.rent_yield) || null };
}
function renderFeasibilityModeHtml(p, d, tab) {
  const fp = feasBizParts(p, d);
  const b = fp.b;
  if (!b) return `<div class="lp-warn">건폐율·용적률 상한을 확인하지 못해<br>사업성(매각·분양·임대) 분석은 계산하지 않았습니다.</div>`;
  const row = (k, v) => `<div class="vi-row"><span class="vi-k">${k}</span><span class="vi-v">${v}</span></div>`;
  const card = (title, body) => `<div class="vi-card"><div class="vi-card-head">${title}</div><div class="vi-card-body">${body}</div></div>`;
  if (tab === "divided") {
    const dv = fp.biz && fp.biz.divided;
    const rm = appState.feasRentMode === "rent" ? "rent" : "sale";
    const tabs = `<div class="chip-tabs ul-tabs" id="feasRentTabs" role="tablist" aria-label="공동 분양·임대">` +
      `<button type="button" role="tab" aria-selected="${rm === "sale"}" class="ul-tab${rm === "sale" ? " active" : ""}" data-feasrent="sale">💰 매매(분양)</button>` +
      `<button type="button" role="tab" aria-selected="${rm === "rent"}" class="ul-tab${rm === "rent" ? " active" : ""}" data-feasrent="rent">🔑 임대</button></div>`;
    if (!dv || !Array.isArray(dv.floors) || !dv.floors.length) {
      return `<div class="lp-note">공동(구분) 분양·임대 추정에 필요한 주변 시세 표본이 부족합니다.</div>`;
    }
    const rows = dv.floors.map(f => {
      const kind = bldKindOf(f.floor);
      const val = (rm === "sale")
        ? (f.sale_man ? `약 ${fmtKoreanWonMan(f.sale_man)}` : `<span style="color:var(--ink-muted);">표본 없음</span>`)
        : ((f.rent_man || f.deposit_man) ? `보증금 ${f.deposit_man ? fmtKoreanWonMan(f.deposit_man) : "-"} / 월 ${f.rent_man ? Number(f.rent_man).toLocaleString() + "만원" : "-"}` : `<span style="color:var(--ink-muted);">표본 없음</span>`);
      const unitTxt = (rm === "sale")
        ? (f.sale_unit_man_py ? `${Number(f.sale_unit_man_py).toLocaleString()}만원/평 · ${escapeHtml(f.sale_basis || "")}` : "")
        : (f.rent_unit_man_py ? `월 ${Number(f.rent_unit_man_py).toLocaleString()}만원/평 · ${escapeHtml(f.rent_basis || "")}` : "");
      const body = `<div class="floor-body">
        <div class="floor-use">${escapeHtml(f.use || "")} <span class="floor-area">· 층 면적 ${fmtArea(f.area_m2)}</span></div>
        <div class="room-line"><span style="color:var(--ink-muted);font-size: var(--fs-body);">${unitTxt}</span><span style="font-weight:800;color:var(--accent);">${val}</span></div>
      </div>`;
      return { kind, html: bldRowHtml(kind, f.floor, "", body) };
    });
    const totalLine = (rm === "sale")
      ? row("분양(매매) 합계", dv.sale_total_man ? `약 ${fmtKoreanWonMan(dv.sale_total_man)}` : "-") +
        (dv.sale_total_man && (fp.landMan + fp.costMid) > 0 ? row("원가(토지+건축비 중간값) 대비", `${dv.sale_total_man - (fp.landMan + fp.costMid) >= 0 ? "+" : ""}${fmtKoreanWonMan(dv.sale_total_man - (fp.landMan + fp.costMid))}`) : "")
      : row("보증금 합계", dv.deposit_total_man ? `약 ${fmtKoreanWonMan(dv.deposit_total_man)}` : "-") +
        row("월세 합계", dv.rent_total_man ? `월 ${Number(dv.rent_total_man).toLocaleString()}만원` : "-") +
        row("연 임대수익", dv.annual_rent_man ? `약 ${fmtKoreanWonMan(dv.annual_rent_man)}` : "-") +
        row("건축비 대비 수익률", dv.yield_pct !== null && dv.yield_pct !== undefined ? `${dv.yield_pct}% <span class="vi-note">(연 임대수익 ÷ 예상 건축비 중간값)</span>` : "-");
    return `${tabs}
      <div class="vi-card"><div class="vi-card-head">🏢 공동(구분) ${rm === "sale" ? "층별 예상 매매가(분양가)" : "층별 예상 보증금·월세"} <span class="vi-note" style="font-weight:600;margin-left:4px;">${escapeHtml(dv.model || "")}</span></div><div class="vi-card-body" style="padding:6px 8px;">
        ${buildingFrameHtml(rows)}
      </div></div>
      <div class="vi-card"><div class="vi-card-head">합계${dv.note ? helpTipHtml(`<span class="vh-title">공동(구분) 분양·임대 추정 안내</span><span class="vh-row">· ${escapeHtml(dv.note)}</span>`, "분양·임대 추정 안내 보기") : ""}</div><div class="vi-card-body">${totalLine}</div></div>`;
  }
  // 🏠 단독(통건물)
  const s = fp.biz && fp.biz.single;
  const totalCost = fp.landMan + fp.costMid;
  const saleMan = s ? Number(s.sale_total_man || 0) : 0;
  const profit = (saleMan > 0 && totalCost > 0) ? saleMan - totalCost : null;
  const margin = (profit !== null && totalCost > 0) ? Math.round(profit * 1000 / totalCost) / 10 : null;
  const saleCard = `<div class="vi-card"><div class="vi-card-head">🏠 단독(통건물) 예상 통 매매가 — 토지+건축비 vs 매각가·개발이익${helpTipHtml(`<span class="vh-title">예상 매매가 · 개발이익 안내</span><span class="vh-row">· ※ 참고 추정입니다. 실제 분양·매각가는 협상·시장 상황에 따라 달라지며, 취득세·금융비용·공사기간·분양 리스크는 반영하지 않았습니다.</span>`, "예상 매매가·개발이익 안내 보기")}</div><div class="vi-card-body">
    ${row("대지면적 · 최대 연면적", `${fmtArea(b.land_area_m2)} · ${fmtArea(b.max_gfa_m2)} (약 ${Number(b.est_floor_round || 0)}층)`)}
    ${row("① 토지 추정시세 <span class='vi-note'>(공시지가 배수)</span>", fp.landMan > 0 ? `약 ${fmtKoreanWonMan(fp.landMan)}` : `<span style="color:var(--ink-muted);">추정시세 산정 전</span>`)}
    ${row(`② 예상 건축비 <span class='vi-note'>(${escapeHtml(fp.bc.as_of || "")})</span>`, fp.costMid > 0 ? `약 ${fmtKoreanWonMan(fp.costMid)} <span class="vi-note">(범위 ${fmtKoreanWonMan(fp.costLow)} ~ ${fmtKoreanWonMan(fp.costHigh)})</span>` : "-")}
    ${row("원가 합계 (① + ②)", totalCost > 0 ? `<strong>약 ${fmtKoreanWonMan(totalCost)}</strong>` : "-")}
    ${row("③ 신축 후 예상 매각가", saleMan > 0 ? `<strong style="color:var(--accent);">약 ${fmtKoreanWonMan(saleMan)}</strong>` : `<span style="color:var(--ink-muted);">${escapeHtml((s && s.sale_note) || "표본 부족")}</span>`)}
    ${(s && s.sale_basis) ? `<div class="vi-note" style="margin-top:2px;">매각가 산출: ${escapeHtml(s.sale_basis)}${s.sale_note ? ` · ${escapeHtml(s.sale_note)}` : ""}</div>` : ""}
    ${profit !== null ? row("④ 예상 개발이익 (③ − 원가 합계)", `<strong style="color:${profit >= 0 ? "var(--accent)" : "var(--red)"};">${profit >= 0 ? "+" : ""}약 ${fmtKoreanWonMan(Math.abs(profit))}${margin !== null ? ` (${margin}%)` : ""}</strong>`) : row("④ 예상 개발이익", `<span style="color:var(--ink-muted);">계산하려면 토지 추정시세·매각가가 필요합니다</span>`)}
  </div></div>`;
  const ry = fp.ry;
  const rentCard = (ry && ry.available) ? `<div class="vi-card"><div class="vi-card-head">전체 임대수익 <span class="vi-note" style="font-weight:600;margin-left:4px;">${escapeHtml(ry.basis || ry.market || "")}</span>${ry.note ? helpTipHtml(`<span class="vh-title">전체 임대수익 안내</span><span class="vh-row">· ${escapeHtml(ry.note)}</span>`, "전체 임대수익 안내 보기") : ""}</div><div class="vi-card-body">
    ${row("총 월세 (예상)", `약 ${Number(ry.est_monthly_man).toLocaleString()}만원 <span class="vi-note">(최대 연면적 ${Number(ry.gfa_pyeong).toLocaleString()}평 × 월 ${ry.unit_rent_man_py}만원/평)</span>`)}
    ${row("연 수익", `약 ${fmtKoreanWonMan(ry.est_annual_man)}`)}
    ${row("건축비 대비 수익률", `${ry.yield_pct !== null && ry.yield_pct !== undefined ? `${ry.yield_pct}%` : "-"} <span class="vi-note">(연 수익 ÷ 예상 건축비 중간값 ${ry.cost_mid_man ? fmtKoreanWonMan(ry.cost_mid_man) : "-"})</span>`)}
    ${row("평당 평균 보증금", ry.unit_deposit_man_py ? `${ry.unit_deposit_man_py}만원/평` : "-")}
  </div></div>` : `<div class="vi-card"><div class="vi-card-head">전체 임대수익</div><div class="vi-card-body"><div class="vi-note">${escapeHtml((ry && ry.note) || "주변 임대 표본이 부족해 임대수익을 추정하지 않았습니다.")}</div></div></div>`;
  return saleCard + rentCard;
}

/* ── [2026.12.27.12] 사업성 분석 — 금감원 주담대 · 신축 토지대출/건축대출 · ROE ────────────
 *  · 일반 주택담보대출: 금감원 금융상품통합비교공시(금융상품한눈에) 공시 금리(/api/mortgage_rates).
 *      평균 금리를 기본값(수정 가능)으로 넣고, `은행별 금리 보기` 목록에서 항목을 누르면 즉시 금리 입력란에 적용.
 *  · 신축 대출: 금감원 API에는 토지대출·건축대출 상품이 없다 → 실무 기본값(토지 LTV 50%,
 *      건축대출 공사비 80%, 공사기간 24개월, 기성고 평균 50% 이자)을 넣고 전부 직접 수정 가능.
 *  · 등기부 을구가 분석돼 있으면 근저당권 채권최고액을 참고로 표시. */
const FeasLoans = { byKey: {}, rates: null, ratesLoading: false, showBanks: false };

function feasLoanKey(p) { return String((p && (p.pnu || p.jibun)) || ""); }
function feasNum(v, d) { const n = Number(String(v == null ? "" : v).replace(/,/g, "")); return isFinite(n) ? n : d; }
/* [2026.12.27.14] 금액 입력·표시 천 단위 콤마 포맷 */
function feasDigits(v) { return String(v == null ? "" : v).replace(/[^\d]/g, ""); }
function feasFmtAmt(v) {
  const d = feasDigits(v);
  if (!d) return "";
  return d.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
function feasFmtWonMan(v) {
  const n = Math.round(Number(v) || 0);
  return (n < 0 ? "-" : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "만원";
}
const FEAS_MONEY_KEYS = { mAmt: 1, landAmt: 1, bldAmt: 1 };
function feasAvgRate() {
  const r = FeasLoans.rates;
  const avg = (r && r.ok && r.summary) ? Number(r.summary.avg) : 0;
  return avg > 0 ? Math.round(avg * 100) / 100 : 0;
}
function feasLoanDefaultRate(kind) {
  const avg = feasAvgRate() || 5.0;
  return Math.round((avg + (kind === "bld" ? 1.5 : 1.0)) * 100) / 100;
}
function feasLoanState(p, fp) {
  const key = feasLoanKey(p) || "_";
  let st = FeasLoans.byKey[key];
  if (!st) {
    st = FeasLoans.byKey[key] = {
      landLtv: "50", landAmt: "", landRate: String(feasLoanDefaultRate("land")),
      bldRatio: "80", bldAmt: "", bldRate: String(feasLoanDefaultRate("bld")),
      months: "24", mAmt: "", mRate: String(feasAvgRate() || 4.9), mYears: "30",
    };
  }
  const land = Number(fp && fp.landMan) || 0;
  const cost = Number(fp && fp.costMid) || 0;
  if (!String(st.landAmt || "").trim() && land > 0 && !st.landAmtTouched) st.landAmt = String(Math.round(land * (feasNum(st.landLtv, 50) / 100)));
  if (!String(st.bldAmt || "").trim() && cost > 0 && !st.bldAmtTouched) st.bldAmt = String(Math.round(cost * (feasNum(st.bldRatio, 80) / 100)));
  const estMan = p && p.valuation ? Number(p.valuation.est_total || 0) / 10000 : 0;
  if (!String(st.mAmt || "").trim() && estMan > 0 && !st.mAmtTouched) st.mAmt = String(Math.round(estMan * 0.7));
  return st;
}
function feasLoanApplyRateDefaults(st) {
  if (!FeasLoans.rates || !FeasLoans.rates.ok) return;
  if (!st.landRateTouched) st.landRate = String(feasLoanDefaultRate("land"));
  if (!st.bldRateTouched) st.bldRate = String(feasLoanDefaultRate("bld"));
  if (!st.mRateTouched) st.mRate = String(feasAvgRate() || st.mRate);
}
function feasSaleTotalMan(fp, feasTab) {
  const biz = fp && fp.biz;
  if (!biz) return 0;
  if (feasTab === "divided") {
    const dv = biz.divided;
    return dv && Number(dv.sale_total_man) > 0 ? Number(dv.sale_total_man) : 0;
  }
  const s = biz.single;
  return s && Number(s.sale_total_man) > 0 ? Number(s.sale_total_man) : 0;
}
function feasLoanCalc(fp, st, feasTab) {
  const landEst = Number(fp && fp.landMan) || 0;
  const costMid = Number(fp && fp.costMid) || 0;
  const landAmt = Math.max(0, feasNum(st.landAmt, 0)), landRate = Math.max(0, feasNum(st.landRate, 0));
  const bldAmt = Math.max(0, feasNum(st.bldAmt, 0)), bldRate = Math.max(0, feasNum(st.bldRate, 0));
  const months = Math.max(0, feasNum(st.months, 0));
  const landInt = landAmt * landRate / 100 * months / 12;
  const bldInt = bldAmt * bldRate / 100 * months / 12 * 0.5; // 기성고 평균 50% 이자
  const interest = landInt + bldInt;
  const totalCost = landEst + costMid + interest;
  const loanTotal = landAmt + bldAmt;
  const equity = totalCost - loanTotal;
  const saleMan = feasSaleTotalMan(fp, feasTab);
  const profit = saleMan > 0 ? saleMan - totalCost : null;
  const roe = (profit !== null && equity > 0) ? profit / equity * 100 : null;
  const mAmt = Math.max(0, feasNum(st.mAmt, 0)), mRate = Math.max(0, feasNum(st.mRate, 0));
  const mYears = Math.max(1, feasNum(st.mYears, 30));
  const n = Math.round(mYears * 12), r = mRate / 100 / 12;
  let monthly = 0;
  if (mAmt > 0) monthly = r > 0 ? (mAmt * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : mAmt / n;
  const totalPay = monthly * n;
  return { landEst, costMid, landAmt, landRate, bldAmt, bldRate, months, landInt, bldInt, interest, totalCost, loanTotal, equity, saleMan, profit, roe, mAmt, mRate, mYears, monthly, totalInterest: totalPay - mAmt };
}
function renderFeasLoanResultHtml(fp, st, feasTab) {
  const c = feasLoanCalc(fp, st, feasTab);
  /* [2026.12.27.14] 결과 금액도 천 단위 콤마 포맷으로 통일(예: 41,511만원) */
  const mw = v => feasFmtWonMan(v);
  const pctTxt = v => (v === null || v === undefined || !isFinite(v)) ? "-" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
  const row = (k, v, cls) => `<div class="fl-res-row${cls ? " " + cls : ""}"><span>${k}</span><b>${v}</b></div>`;
  return `
    <div class="fl-res-group">
      <div class="fl-res-title">🏦 주택담보대출 (원리금균등 ${Math.round(c.mYears)}년)</div>
      ${row("대출금액 · 금리", `${mw(c.mAmt)} <small>연 ${escapeHtml(String(st.mRate || "-"))}%</small>`)}
      ${row("월 납입액 (원리금)", mw(c.monthly), "accent")}
      ${row("총 이자", mw(c.monthly > 0 ? c.monthly * Math.round(c.mYears * 12) - c.mAmt : 0))}
    </div>
    <div class="fl-res-group">
      <div class="fl-res-title">🏗️ 신축 사업성 (토지 + 건축 + 건설기간 이자)</div>
      ${row("① 토지 추정시세", mw(c.landEst))}
      ${row("② 예상 건축비 (중간값)", mw(c.costMid))}
      ${row("③ 건설기간 이자", `${mw(c.interest)} <small>토지 ${mw(c.landInt)} · 건축 ${mw(c.bldInt)} (기성고 50% · ${Math.round(c.months)}개월)</small>`)}
      ${row("총 사업비 (①+②+③)", mw(c.totalCost), "sub")}
      ${row("대출 합계 (토지+건축)", mw(c.loanTotal))}
      ${row("자기자본 (총 사업비 − 대출)", mw(c.equity), "sub")}
      ${c.saleMan > 0 ? row("예상 매각가(분양가)", mw(c.saleMan)) : row("예상 매각가(분양가)", `<span class="fl-muted">표본 없음 — 매각가를 알 수 없어 ROE를 계산하지 못했습니다</span>`)}
      ${c.profit !== null ? row("예상 개발이익", `${c.profit >= 0 ? "+" : ""}${mw(c.profit)}`, c.profit >= 0 ? "accent" : "neg") : ""}
      ${row("자기자본 수익률 (ROE)", c.roe !== null ? `${pctTxt(c.roe)} <small>개발이익 ÷ 자기자본</small>` : "-", "accent")}
    </div>`;
}
function renderFeasBankListHtml() {
  const r = FeasLoans.rates;
  if (!r) return `<div class="fl-bank-empty">금감원 주담대 금리를 불러오는 중…</div>`;
  if (!r.ok) return `<div class="fl-bank-empty">${escapeHtml(r.error || "금감원 주담대 금리를 불러오지 못했습니다.")}</div>`;
  const f2 = v => (v === null || v === undefined) ? "-" : Number(v).toFixed(2);
  const banks = Array.isArray(r.banks) ? r.banks : [];
  const prods = Array.isArray(r.products) ? r.products : [];
  const sm = r.summary || {};
  const bankChips = banks.map(b => `<span class="fl-bank-chip"><b>${escapeHtml(b.kor_co_nm)}</b> ${f2(b.avg)}%<small> · ${Number(b.count) || 0}개</small></span>`).join("");
  const rows = prods.map(pr => `<button type="button" class="fl-rate-row" data-feasrate-apply="${escapeHtml(String(pr.lend_rate_avg))}">
      <span class="flr-bank">${escapeHtml(pr.kor_co_nm)}</span>
      <span class="flr-name">${escapeHtml(pr.fin_prdt_nm)}<small>${escapeHtml([pr.lend_rate_type_nm, pr.mrtg_type_nm, pr.rpay_type_nm].filter(Boolean).join(" · "))}</small></span>
      <span class="flr-rate"><b>${f2(pr.lend_rate_avg)}%</b><small>${f2(pr.lend_rate_min)}~${f2(pr.lend_rate_max)}%</small></span>
    </button>`).join("");
  const asOf = r.as_of ? `${String(r.as_of).slice(0, 4)}.${String(r.as_of).slice(4, 6)}` : "";
  return `<div class="fl-bank-list" id="feasBankList">
      <div class="fl-bank-sum">평균 <b>${f2(sm.avg)}%</b> · 최저 ${f2(sm.min)}% ~ 최고 ${f2(sm.max)}% · 상품 ${Number(r.count) || 0}개 · 금리옵션 ${Number(r.option_count) || 0}개${asOf ? ` · 공시 ${escapeHtml(asOf)}` : ""}${helpTipHtml(`<span class="vh-title">금감원 주담대 금리 안내</span><span class="vh-row">· ※ 항목을 누르면 그 상품의 평균 금리가 위 주담대 금리 입력란에 바로 적용됩니다.</span><span class="vh-row"><span class="vh-k">출처</span> 금융감독원 금융상품통합비교공시(금융상품한눈에) — 금융감독원 이용약관 제9조 제4항에 따라 출처를 표시합니다.</span>`, "금감원 주담대 금리 안내 보기")}</div>
      <div class="fl-bank-chips">${bankChips}</div>
      <div class="fl-rate-rows">${rows || `<div class="fl-bank-empty">공시된 주담대 금리가 없습니다.</div>`}</div>
    </div>`;
}
function renderFeasLoanSectionHtml(p, fp, feasTab) {
  if (!fp || !fp.b) return "";
  const st = feasLoanState(p, fp);
  feasLoanApplyRateDefaults(st);
  const rates = FeasLoans.rates;
  const reg = (typeof loadMapRegistry === "function") ? loadMapRegistry(p) : null;
  /* [2026.12.29.6] 토지·건물 2슬롯이면 합산 요약(을구 근저당권 모두 포함)으로 참고 표시 */
  const regSum = (typeof mapRegistryMergedSummary === "function") ? mapRegistryMergedSummary(p) : ((reg && reg.summary) || null);
  const mortgages = (regSum && Array.isArray(regSum.mortgages)) ? regSum.mortgages.filter(m => m && !m.cancelled) : [];
  const maxClaim = regSum ? Number(regSum.max_claim_total || 0) : 0;
  const f2 = v => (v === null || v === undefined) ? "-" : Number(v).toFixed(2);
  const srcLine = (rates && rates.ok)
    ? `출처: 금융감독원 금융상품통합비교공시(금융상품한눈에) · 평균 ${f2(rates.summary && rates.summary.avg)}% (상품 ${Number(rates.count) || 0}개) · ${escapeHtml(rates.fetched_at || "")} 기준${rates.stale ? " (직전 캐시)" : ""}`
    : (FeasLoans.ratesLoading ? "금감원 주담대 금리를 불러오는 중…" : escapeHtml((rates && rates.error) || "금감원 주담대 금리를 불러오지 못했습니다."));
  const regRefHtml = mortgages.length
    ? `<div class="fl-reg-ref"><b>📄 등기부 을구 근저당권 참고</b> — 채권최고액 합계 <b>${escapeHtml(fmtRegWon(maxClaim))}</b> (${mortgages.length}건: ${mortgages.map(m => `${m.rank ? escapeHtml(String(m.rank)) + "순위 " : ""}${escapeHtml(m.creditor || "채권자 미상")} ${escapeHtml(fmtRegWon(m.max_claim))}`).join(" / ")}) ${helpTipHtml(`<span class="vh-title">근저당권 채권최고액 참고</span><span class="vh-row">· ※ 채권최고액은 등기부상 한도액(대출 원금의 약 110~120% 수준)이라 실제 대출금과 다릅니다.</span>`, "채권최고액 안내 보기")}</div>`
    : `<div class="fl-reg-ref off">📄 등기부 을구가 분석돼 있으면 <b>근저당권 채권최고액</b>을 여기 참고로 표시합니다.</div>`;
  const banksOpen = !!FeasLoans.showBanks;
  /* [2026.12.27.14] 금액 입력칸(대출금액)은 type=text + inputmode=numeric + 천 단위 콤마 실시간 포맷 */
  const field = (label, sub, key, val, step) => {
    if (FEAS_MONEY_KEYS[key]) {
      return `<label class="fl-field"><span>${label}${sub ? ` <small>${sub}</small>` : ""}</span><input type="text" inputmode="numeric" autocomplete="off" data-feasloan="${key}" data-feasmoney="1" value="${escapeHtml(feasFmtAmt(val))}"></label>`;
    }
    return `<label class="fl-field"><span>${label}${sub ? ` <small>${sub}</small>` : ""}</span><input type="number" inputmode="decimal" step="${step || "any"}" min="0" data-feasloan="${key}" value="${escapeHtml(String(val == null ? "" : val))}"></label>`;
  };
  return `
    <div class="fl-section" id="feasLoanMortgage">
      <div class="fl-title">🏦 일반 주택담보대출 (금감원 공시 금리)</div>
      <div class="fl-src">${srcLine}</div>
      <div class="fl-grid">
        ${field("대출금액", "만원 · 기본 추정시세의 70%", "mAmt", st.mAmt, "1")}
        ${field("금리", "연 % · 평균 기본값", "mRate", st.mRate, "0.01")}
        ${field("기간", "년", "mYears", st.mYears, "1")}
        <div class="fl-field fl-btn-field"><span>&nbsp;</span><button type="button" class="ord-link fl-banks-btn" id="btnFeasBanksToggle" aria-expanded="${banksOpen ? "true" : "false"}">${banksOpen ? "은행별 금리 닫기 ▴" : "은행별 금리 보기 ▾"}</button></div>
      </div>
      ${banksOpen ? renderFeasBankListHtml() : ""}
      ${regRefHtml}
    </div>
    <div class="fl-section" id="feasLoanBuild">
      <div class="fl-title">🏗️ 신축 사업 대출 — 토지대출 + 건축대출</div>
      <div class="fl-src">금감원 금융상품통합비교공시에는 일반 주택담보대출만 있고 토지대출·건축대출은 없습니다. ${helpTipHtml(`<span class="vh-title">신축 사업 대출 기본값 안내</span><span class="vh-row">· 아래 비율·금리·기간은 실무 기본값(토지 LTV 50% · 건축대출 공사비 80% · 24개월 · 기성고 평균 50% 이자)이니 직접 수정하세요.</span>`, "신축 사업 대출 기본값 안내 보기")}</div>
      <div class="fl-sub">토지대출</div>
      <div class="fl-grid">
        ${field("LTV", "토지 추정시세 대비 %", "landLtv", st.landLtv, "1")}
        ${field("대출금액", "만원", "landAmt", st.landAmt, "1")}
        ${field("금리", "연 %", "landRate", st.landRate, "0.01")}
      </div>
      <div class="fl-sub">건축대출 <small>기성고 평균 50% 이자 적용</small></div>
      <div class="fl-grid">
        ${field("건축대출 비율", "예상 건축비 대비 %", "bldRatio", st.bldRatio, "1")}
        ${field("대출금액", "만원", "bldAmt", st.bldAmt, "1")}
        ${field("금리", "연 %", "bldRate", st.bldRate, "0.01")}
        ${field("공사기간", "개월", "months", st.months, "1")}
      </div>
      <div id="feasLoanResult">${renderFeasLoanResultHtml(fp, st, feasTab)}</div>
    </div>`;
}
function ensureFeasMortgageRates() {
  if (FeasLoans.rates || FeasLoans.ratesLoading) return;
  FeasLoans.ratesLoading = true;
  fetch("api/mortgage_rates", { cache: "no-store" })
    .then(r => r.json())
    .then(d => { FeasLoans.rates = d || { ok: false, error: "금감원 주담대 금리를 불러오지 못했습니다." }; })
    .catch(() => { FeasLoans.rates = { ok: false, error: "금감원 주담대 금리를 불러오지 못했습니다(네트워크 오류)." }; })
    .finally(() => {
      FeasLoans.ratesLoading = false;
      try {
        if (window.DeckUI && window.DeckUI.isOpen && window.DeckUI.isOpen()) { window.DeckUI.refreshData(); }
        else {
          const modal = document.getElementById("infoModal");
          if (modal && modal.classList.contains("open") && document.getElementById("feasLoanSection")) openLegacyFeasibilityModal(activeParcel());
        }
      } catch (e) {}
    });
}
function bindFeasLoanEvents(p, dObj) {
  const mc = document.getElementById("modalContent");
  if (!mc || !dObj) return;
  const fp = feasBizParts(p, dObj);
  const st = feasLoanState(p, fp);
  const feasTab = appState.feasTab === "divided" ? "divided" : "single";
  const refresh = () => {
    const rb = document.getElementById("feasLoanResult");
    if (rb) rb.innerHTML = renderFeasLoanResultHtml(fp, st, feasTab);
  };
  mc.querySelectorAll("[data-feasloan]").forEach(el => {
    const k = el.dataset.feasloan;
    const isMoney = !!el.dataset.feasmoney || !!FEAS_MONEY_KEYS[k];
    const handler = () => {
      let v = el.value;
      if (isMoney) {
        v = feasDigits(el.value);
        const formatted = feasFmtAmt(v);
        if (el.value !== formatted) {
          /* 콤마를 끼워 넣어도 커서가 끝/중간 위치를 유지하도록 보정 */
          const prevLen = String(el.value || "").length;
          const caret = (typeof el.selectionStart === "number") ? el.selectionStart : prevLen;
          const fromEnd = prevLen - caret;
          el.value = formatted;
          try {
            const pos = Math.max(0, formatted.length - fromEnd);
            el.setSelectionRange(pos, pos);
          } catch (e) {}
        }
      }
      st[k] = v;
      if (k === "landLtv") {
        st.landAmtTouched = false;
        st.landAmt = String(Math.round((Number(fp.landMan) || 0) * (feasNum(v, 0) / 100)));
        const a = mc.querySelector('[data-feasloan="landAmt"]'); if (a) a.value = feasFmtAmt(st.landAmt);
      } else if (k === "bldRatio") {
        st.bldAmtTouched = false;
        st.bldAmt = String(Math.round((Number(fp.costMid) || 0) * (feasNum(v, 0) / 100)));
        const a = mc.querySelector('[data-feasloan="bldAmt"]'); if (a) a.value = feasFmtAmt(st.bldAmt);
      } else if (k === "landAmt") st.landAmtTouched = true;
      else if (k === "bldAmt") st.bldAmtTouched = true;
      else if (k === "mAmt") st.mAmtTouched = true;
      else if (k === "landRate") st.landRateTouched = true;
      else if (k === "bldRate") st.bldRateTouched = true;
      else if (k === "mRate") st.mRateTouched = true;
      refresh();
    };
    el.addEventListener("input", handler);
    el.addEventListener("change", handler);
  });
  const banksBtn = document.getElementById("btnFeasBanksToggle");
  if (banksBtn) banksBtn.addEventListener("click", () => { FeasLoans.showBanks = !FeasLoans.showBanks; openFeasibilityModal(p); });
  mc.querySelectorAll("[data-feasrate-apply]").forEach(btn => btn.addEventListener("click", () => {
    const v = Number(btn.dataset.feasrateApply);
    if (!isFinite(v) || v <= 0) return;
    st.mRate = String(v); st.mRateTouched = true;
    FeasLoans.showBanks = false;
    openFeasibilityModal(p);
    try { showBibiToast(`연 ${v.toFixed(2)}% 금리를 적용했어요`); } catch (e) {}
  }));
}

function openLegacyFeasibilityModal(p) {
  /* [2026.12.27.11] 도로 필지 등 제외 대상은 사업성 계산 없이 제외 안내만 표시 */
  const _ex0 = (p && p.feasibilityExcluded && p.feasibilityExcluded.text) ? p.feasibilityExcluded : feasibilityExclusion(p);
  if (_ex0 && _ex0.text) {
    openModal(`사업성 분석 · ${(p && p.jibun) || ""}`, `<div class="info-card"><div class="lp-warn">${escapeHtml(_ex0.text)}</div></div>`);
    appState.modalCloseLock = true; /* [2026.12.27.14] 사업성 분석 창은 배경 클릭·Esc 로 닫히지 않고 ✕ 버튼으로만 닫힘 */
    return;
  }
  /* [2026.12.27.3] 다시 그리기(탭 전환) 전 사업성 분석 창 크기·최대화 상태 백업 */
  const _fcard0 = document.querySelector("#infoModal .modal-card");
  const _prevFeas = (_fcard0 && _fcard0.classList.contains("feas-modal"))
    ? { w: _fcard0.style.width, h: _fcard0.style.height, max: _fcard0.classList.contains("feas-max") }
    : null;
  const pnu = p.pnu || "";
  let detailHtml = "";
  if (!pnu) {
    const q = String(p.jibun || p.road || "").trim();
    if (q && !p._feasPnuTried) {
      p._feasPnuTried = true;
      detailHtml = `<div class="info-card" style="margin-top:10px;text-align:center;padding:18px 12px;color:var(--ink-muted);font-size:var(--fs-body);">필지번호를 자동으로 찾고 사업성 정보를 불러오는 중…</div>`;
      fetch(`api/quick_parcel?q=${encodeURIComponent(q)}`).then(r => r.json()).then(qp => {
        if (qp && qp.ok && qp.pnu) {
          p.pnu = qp.pnu;
          if (!p.lat && qp.lat) p.lat = Number(qp.lat);
          if (!p.lng && qp.lng) p.lng = Number(qp.lng);
          const modalEl = document.getElementById("modalOverlay");
          if (modalEl && !modalEl.hidden) openFeasibilityModal(p);
        } else {
          const modalEl = document.getElementById("modalOverlay");
          if (modalEl && !modalEl.hidden) openFeasibilityModal(p);
        }
      }).catch(() => {
        const modalEl = document.getElementById("modalOverlay");
        if (modalEl && !modalEl.hidden) openFeasibilityModal(p);
      });
    } else {
      detailHtml = `<div class="info-card" style="margin-top:10px;"><div class="lp-warn">필지번호(PNU)를 자동으로 확인하지 못했습니다</div><div class="lp-note">주소를 다시 조회하면<br>신축 가능 규모·예상 건축비·주차대수를 계산해 드립니다.</div></div>`;
    }
  } else if (LAND_PLAN.cache[pnu]) {
    detailHtml = renderBuildFeasibilityHtml(p, LAND_PLAN.cache[pnu]);
  } else if (LAND_PLAN.error[pnu]) {
    detailHtml = `<div class="info-card" style="margin-top:10px;"><div class="lp-warn">신축 가능 규모·예상 건축비를 불러오지 못했습니다</div><div class="lp-note">${escapeHtml(LAND_PLAN.error[pnu])}</div></div>`;
  } else {
    appState.feasibilityModalPnu = pnu;
    ensureLandPlan(pnu, p);
    detailHtml = `<div class="info-card" style="margin-top:10px;text-align:center;padding:18px 12px;color:var(--ink-muted);font-size:var(--fs-body);">토지이음·법제처에서 신축 가능 규모·예상 건축비를 불러오는 중…</div>`;
  }
  const lim = pnu && LAND_PLAN.cache[pnu] && LAND_PLAN.cache[pnu].limits;
  const bcrFarText = (lim && lim.bcr && lim.far)
    ? `${lim.bcr.pct}% / ${lim.far.pct}% (${lim.fallback ? "법령 기준 참고 상한 · 조례 별도 확인" : "조례 상한"})`
    : `${p.feasibility.bcr} / ${p.feasibility.far}`;
  appState.feasibilityModalPnu = pnu || null;
  const dObj = (pnu && LAND_PLAN.cache[pnu]) || null;
  const feasTab = appState.feasTab === "divided" ? "divided" : "single";
  const feasTabsHtml = `<div class="chip-tabs ul-tabs" id="feasModeTabs" role="tablist" aria-label="사업성 분석 구조">` +
    `<button type="button" role="tab" aria-selected="${feasTab === "single"}" class="ul-tab${feasTab === "single" ? " active" : ""}" data-feastab="single">🏠 단독 (통건물)</button>` +
    `<button type="button" role="tab" aria-selected="${feasTab === "divided"}" class="ul-tab${feasTab === "divided" ? " active" : ""}" data-feastab="divided">🏢 공동 (구분)</button></div>`;
  const feasModeHtml = dObj ? renderFeasibilityModeHtml(p, dObj, feasTab) : "";
  ensureFeasMortgageRates();
  const feasLoanHtml = dObj ? renderFeasLoanSectionHtml(p, feasBizParts(p, dObj), feasTab) : "";
  openModal(`사업성 분석 · ${p.jibun}`, `
    <table style="width:100%;border-collapse:collapse;border:1px solid var(--border);border-radius:10px;overflow:hidden;margin-bottom:10px;">
      <tbody>
        <tr><th style="text-align:left;padding:7px 9px;border-bottom:1px solid var(--border);color:var(--ink-muted);font-size: var(--fs-body);width:36%;">용도지역</th><td style="text-align:right;padding:7px 9px;border-bottom:1px solid var(--border);font-weight:700;font-size:var(--fs-body);">${escapeHtml(p.zone || "")}${p.roadCond ? ` (${escapeHtml(p.roadCond)})` : ""}</td></tr>
        <tr><th style="text-align:left;padding:7px 9px;border-bottom:1px solid var(--border);color:var(--ink-muted);font-size: var(--fs-body);">법정 건폐율 / 용적률</th><td style="text-align:right;padding:7px 9px;border-bottom:1px solid var(--border);font-weight:700;font-size:var(--fs-body);color:var(--accent);">${escapeHtml(bcrFarText)}</td></tr>
        <tr><th style="text-align:left;padding:7px 9px;color:var(--ink-muted);font-size: var(--fs-body);">검토 의견</th><td style="text-align:right;padding:7px 9px;font-weight:700;font-size:var(--fs-body);">${escapeHtml(p.feasibility.estFloor || "")} · ${escapeHtml(p.feasibility.yield || "")}</td></tr>
      </tbody>
    </table>
    ${detailHtml}
    ${dObj ? `<div style="margin-top:12px;">${feasTabsHtml}${feasModeHtml}</div>` : ""}
    <div style="margin-top:12px;">${registryQuickBarHtml(p, "feasReg", { label: "📄 등기부등본", sub: "을구 근저당권 참고 · PDF 즉시 분석 · 서버 미저장" })}</div>
    ${dObj ? `<div id="feasLoanSection" style="margin-top:12px;">${feasLoanHtml}</div>` : `<div id="feasLoanSection"></div>`}
  `);
  applyFeasModalChrome(_prevFeas);
  syncInfoTourBtn("feas");
  appState.modalCloseLock = true; /* [2026.12.27.14] 사업성 분석 창은 배경 클릭·Esc 로 닫히지 않고 ✕ 버튼으로만 닫힘 */
  const mc = document.getElementById("modalContent");
  if (mc) {
    mc.querySelectorAll("[data-feastab]").forEach(btn => btn.addEventListener("click", () => {
      appState.feasTab = btn.dataset.feastab === "divided" ? "divided" : "single";
      openFeasibilityModal(p);
    }));
    mc.querySelectorAll("[data-feasrent]").forEach(btn => btn.addEventListener("click", () => {
      appState.feasRentMode = btn.dataset.feasrent === "rent" ? "rent" : "sale";
      openFeasibilityModal(p);
    }));
    bindFeasLoanEvents(p, dObj);
    bindMapRegistryUI(p, "feasReg");
  }
}

/* [2026.12.29.2] 사업성 분석 + 분석 리포트 통합 창 — DeckUI(목적 6종 · 3칸 비교 · 3D 매스 · PPT 리포트)로 연결.
   기존 openLegacyFeasibilityModal 은 모듈 미로드 시에만 폴백. */
function openFeasibilityModal(p) {
  if (window.DeckUI && typeof window.DeckUI.open === "function") {
    try { return window.DeckUI.open(p || activeParcel()); } catch (e) { try { console.warn("[DeckUI]", e); } catch (e2) {} }
  }
  return openLegacyFeasibilityModal(p);
}

document.getElementById("btnFeasibility").addEventListener("click", () => {
  openFeasibilityModal(activeParcel());
});

/* [2026.12.30.8] .43 — 4번: 개인 정보(대표 공인중개사 성명·연락처) 하드코딩 삭제 — #navExpertBtn 이 없는 죽은 핸들러라 블록째 제거 */
const _navNoticeBtn = document.getElementById("navNoticeBtn");
if (_navNoticeBtn) _navNoticeBtn.addEventListener("click", () => {
  openModal("사직동 재개발·정비사업 공고", `
    <p><strong>사직3구역 재개발 (자이 엘리스트 예정):</strong> 655세대 · GS건설 시공사 선정 완료 · 사업시행인가 진행 중</p>
    <p><strong>사직삼익아파트 재건축:</strong> 1979년 준공 저밀도 재건축 추진 검토 단지</p>
  `);
});

let modalPrevState = null;

function closeInfoModal() {
  try { if (window.DeckUI && window.DeckUI.isOpen && window.DeckUI.isOpen()) window.DeckUI.onModalClose(); } catch (e) {}
  appState.modalEscClose = false;
  const _restoreLock = appState.modalCloseLock;
  appState.modalCloseLock = false;
  if (modalPrevState) {
    const prev = modalPrevState;
    modalPrevState = null;
    appState.feasibilityModalPnu = prev.feasibilityModalPnu;
    openModal(prev.title, prev.html);
    appState.modalCloseLock = !!(prev.modalCloseLock || _restoreLock);
    return;
  }
  appState.feasibilityModalPnu = null;
  _valInfoOpenPnu = null;
  const rvMx = document.getElementById("btnRvMax");
  if (rvMx) { rvMx.style.display = "none"; rvMx.textContent = "⤢ 최대화"; }
  /* [2026.12.27.3] 사업성 분석 창 크기·최대화 상태 정리 — 닫았다가 다시 열 때 기본 크기로 깨끗하게 연다 */
  const fMx = document.getElementById("btnFeasMax");
  if (fMx) { fMx.style.display = "none"; fMx.textContent = "⤢ 최대화"; fMx.onclick = null; }
  const fCard = document.querySelector("#infoModal .modal-card");
  if (fCard) {
    fCard.classList.remove("feas-modal", "feas-max", "tax-modal", "deck-modal", "deck-max");
    if (!appState.roadviewModalOpen) { fCard.style.width = ""; fCard.style.height = ""; fCard.style.transform = ""; fCard.dataset.dragX = ""; fCard.dataset.dragY = ""; }
  }
  if (appState.roadviewModalOpen) {
    // 로드뷰 창을 닫아도 로드뷰 모드는 그대로 유지 — 연속으로 다른 지점을 클릭할 수 있다.
    // (모드는 로드뷰 버튼을 다시 누르거나 ESC 로 해제)
    appState.roadviewModalOpen = false;
    clearRoadviewCone();
    const card = document.querySelector("#infoModal .modal-card");
    if (card) { card.classList.remove("rv-modal", "rv-max"); card.style.width = ""; card.style.height = ""; card.style.position = ""; }
  }
  const mcEl = document.getElementById("modalContent");
  if (mcEl) mcEl.classList.remove("deck-hosting");
  document.getElementById("infoModal").classList.remove("open");
}

function showExtUrlModal(url, label) {
  const modal = document.getElementById("infoModal");
  if (modal.classList.contains("open") && !modalPrevState) {
    modalPrevState = {
      title: document.getElementById("modalTitle").textContent,
      html: document.getElementById("modalContent").innerHTML,
      feasibilityModalPnu: appState.feasibilityModalPnu,
      modalCloseLock: appState.modalCloseLock
    };
  }
  appState.feasibilityModalPnu = null;
  const chromeIntentUrl = /^https:\/\//i.test(url)
    ? `intent://${url.replace(/^https:\/\//i, "")}#Intent;scheme=https;package=com.android.chrome;end`
    : url;
  openModal(
    label || "원문 링크",
    `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">` +
      `<a class="btn btn-primary" href="${escapeHtml(url)}" style="flex:1 1 0;min-width:84px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;min-height:38px;font-size:var(--fs-body);padding:0 8px;">바로 열기</a>` +
      `<button type="button" class="btn btn-outline" id="btnExtSelectCopy" style="flex:1 1 0;min-width:84px;min-height:38px;font-size:var(--fs-body);padding:0 8px;">링크 복사</button>` +
      `<a class="btn btn-outline" href="${escapeHtml(chromeIntentUrl)}" style="flex:1 1 0;min-width:84px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;min-height:38px;font-size:var(--fs-body);padding:0 8px;">크롬 열기</a>` +
    `</div>` +
    `<p id="extCopyHint" style="font-size: var(--fs-body);color:var(--ink-muted);margin-bottom:8px;word-break:keep-all;">안 열리거나 자동 복사가 안 되면 아래 주소를 길게 눌러 복사한 뒤 브라우저에 붙여넣어 주세요.</p>` +
    `<div id="extUrlText" style="user-select:text;-webkit-user-select:text;padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-sub);font-size: var(--fs-body);word-break:break-all;line-height:1.5;">${escapeHtml(url)}</div>`
  );
  const copyBtn = document.getElementById("btnExtSelectCopy");
  const urlEl = document.getElementById("extUrlText");
  const hintEl = document.getElementById("extCopyHint");
  if (copyBtn && urlEl) {
    copyBtn.addEventListener("click", () => {
      let ok = false;
      try {
        const range = document.createRange();
        range.selectNodeContents(urlEl);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        ok = document.execCommand && document.execCommand("copy");
      } catch (_) {}
      if (ok) {
        copyBtn.textContent = "복사됨!";
        if (hintEl) hintEl.textContent = "주소를 복사했어요. 브라우저 주소창에 붙여넣어 주세요.";
        setTimeout(() => { copyBtn.textContent = "링크 복사"; }, 1600);
      } else {
        if (hintEl) hintEl.textContent = "주소가 전체 선택됐어요. 앱에서 자동 복사가 막혀 있으니 선택된 글자를 눌러 '복사'를 선택해 주세요.";
      }
    });
  }
}

function showBibiToast(msg) {
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.id = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showBibiToast._t);
  showBibiToast._t = setTimeout(() => el.classList.remove("show"), 2800);
}

/* ── 비비맵 공용 커스텀 다이얼로그 (기본 alert/confirm/prompt 대체) ──
   Promise 기반 · ESC/배경 클릭 취소 · 다크/라이트 테마 대응
   디자인: 상단 원형 SVG 아이콘 배지 · blur 배경 · 팝인 애니메이션 · 2등분 버튼 */
function _bibiDialogCss() {
  if (document.getElementById("bibiDialogCss")) return;
  var st = document.createElement("style");
  st.id = "bibiDialogCss";
  st.textContent =
    "@keyframes bibiDlgIn{from{opacity:0;transform:translateY(6px) scale(.95)}to{opacity:1;transform:none}}"
    + "@keyframes bibiDlgBgIn{from{opacity:0}to{opacity:1}}"
    + "#bibiDialogBg{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font-family:inherit;}"
    + "#bibiDialogBg.open{display:flex;animation:bibiDlgBgIn 160ms ease-out;}"
    + "#bibiDialogCard{width:100%;max-width:372px;box-sizing:border-box;background:var(--card,var(--surface,#ffffff));color:var(--ink,#0f172a);border:1px solid var(--border,#e2e8f0);border-radius:18px;box-shadow:0 24px 64px rgba(2,6,23,.42),0 2px 8px rgba(2,6,23,.18);padding:24px 22px 18px;text-align:center;animation:bibiDlgIn 160ms cubic-bezier(.2,.8,.2,1);}"
    + "#bibiDialogIcon{width:54px;height:54px;border-radius:999px;margin:0 auto 13px;display:flex;align-items:center;justify-content:center;}"
    + "#bibiDialogIcon svg{width:27px;height:27px;display:block;}"
    + "#bibiDialogIcon.alert{background:rgba(37,99,235,.14);color:#2563eb;}"
    + "#bibiDialogIcon.confirm{background:rgba(37,99,235,.14);color:#2563eb;}"
    + "#bibiDialogIcon.danger{background:rgba(220,38,38,.13);color:#dc2626;}"
    + "#bibiDialogIcon.prompt{background:rgba(13,148,136,.14);color:#0d9488;}"
    + "#bibiDialogTitle{font-size:17px;font-weight:900;letter-spacing:-.01em;line-height:1.35;margin:0 0 5px;color:var(--ink,#0f172a);}"
    + "#bibiDialogMsg{font-size:var(--fs-body);line-height:1.65;color:var(--ink-muted,var(--muted,#475569));word-break:keep-all;white-space:pre-line;}"
    + "#bibiDialogInputWrap{margin-top:13px;text-align:left;}"
    + "#bibiDialogInput{width:100%;box-sizing:border-box;padding:11px 13px;border-radius:11px;border:1.5px solid var(--border,#cbd5e1);background:var(--surface-sub,var(--bg,#fff));color:var(--ink,#0f172a);font-size:var(--fs-strong);outline:none;font-family:inherit;}"
    + "#bibiDialogInput:focus{border-color:var(--accent,#2563eb);box-shadow:0 0 0 3px rgba(37,99,235,.18);}"
    + "#bibiDialogBtns{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:19px;}"
    + "#bibiDialogBtns.single{grid-template-columns:1fr;}"
    + ".bibi-dlg-btn{display:inline-flex;align-items:center;justify-content:center;text-align:center;white-space:nowrap;line-height:1.1;min-height:44px;padding:0 14px;border-radius:12px;font-size:var(--fs-strong);font-weight:800;cursor:pointer;font-family:inherit;transition:transform .08s,filter .12s,background .12s;}"
    + ".bibi-dlg-btn:active{transform:scale(.97);}"
    + "#bibiDialogCancel{border:1.5px solid var(--border,#cbd5e1);background:transparent;color:var(--ink,#0f172a);}"
    + "#bibiDialogCancel:hover{background:var(--surface-alt,var(--surface-sub,rgba(148,163,184,.12)));}"
    + "#bibiDialogOk{border:0;background:var(--accent,#2563eb);color:#fff;box-shadow:0 6px 16px rgba(37,99,235,.28);}"
    + "#bibiDialogOk:hover{filter:brightness(1.06);}"
    + "#bibiDialogOk.danger{background:#dc2626;box-shadow:0 6px 16px rgba(220,38,38,.28);}";
  document.head.appendChild(st);
}
var BIBI_DLG_ICONS = {
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 11v5.2"/><circle cx="12" cy="7.8" r=".95" fill="currentColor" stroke="none"/></svg>',
  confirm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M9.4 9.3a2.7 2.7 0 1 1 3.9 2.4c-.8.4-1.22.9-1.22 1.8"/><circle cx="12" cy="16.5" r=".95" fill="currentColor" stroke="none"/></svg>',
  danger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 2.6 17.2A1.9 1.9 0 0 0 4.3 20h15.4a1.9 1.9 0 0 0 1.7-2.8L13.7 3.9a1.9 1.9 0 0 0-3.4 0z"/><path d="M12 9.2v4.4"/><circle cx="12" cy="16.5" r=".95" fill="currentColor" stroke="none"/></svg>',
  prompt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4.2L19.6 8.6a2.1 2.1 0 0 0-3-3L5.2 17 4 20z"/><path d="M14.8 7.2l3 3"/></svg>'
};
function _bibiDialogEl() {
  var bg = document.getElementById("bibiDialogBg");
  if (bg) return bg;
  try { _bibiDialogCss(); } catch (e) {}
  bg = document.createElement("div");
  bg.id = "bibiDialogBg";
  bg.setAttribute("role", "dialog");
  bg.setAttribute("aria-modal", "true");
  bg.innerHTML = '<div id="bibiDialogCard" role="document">'
    + '<div id="bibiDialogIcon" class="alert">' + BIBI_DLG_ICONS.alert + '</div>'
    + '<div id="bibiDialogTitle"></div>'
    + '<div id="bibiDialogMsg"></div>'
    + '<div id="bibiDialogInputWrap" style="display:none;"><input id="bibiDialogInput" type="text" autocomplete="off"></div>'
    + '<div id="bibiDialogBtns">'
    + '<button type="button" id="bibiDialogCancel" class="bibi-dlg-btn">취소</button>'
    + '<button type="button" id="bibiDialogOk" class="bibi-dlg-btn">확인</button>'
    + '</div></div>';
  document.body.appendChild(bg);
  return bg;
}
function _bibiDialog(opts) {
  opts = opts || {};
  return new Promise(function (resolve) {
    var bg = _bibiDialogEl();
    var iconEl = document.getElementById("bibiDialogIcon");
    var tEl = document.getElementById("bibiDialogTitle");
    var mEl = document.getElementById("bibiDialogMsg");
    var iWrap = document.getElementById("bibiDialogInputWrap");
    var iEl = document.getElementById("bibiDialogInput");
    var okBtn = document.getElementById("bibiDialogOk");
    var cancelBtn = document.getElementById("bibiDialogCancel");
    var btnsEl = document.getElementById("bibiDialogBtns");
    var kind = opts.kind || "alert";
    var isDanger = !!opts.danger;
    var iconKey = isDanger ? "danger" : (kind === "confirm" ? "confirm" : (kind === "prompt" ? "prompt" : "alert"));
    if (iconEl) {
      iconEl.className = iconKey;
      iconEl.innerHTML = BIBI_DLG_ICONS[iconKey] || BIBI_DLG_ICONS.alert;
    }
    tEl.textContent = opts.title || "비비맵";
    mEl.textContent = opts.message || "";
    mEl.style.display = opts.message ? "block" : "none";
    okBtn.textContent = opts.okText || "확인";
    okBtn.className = "bibi-dlg-btn" + (isDanger ? " danger" : "");
    cancelBtn.style.display = kind === "alert" ? "none" : "inline-flex";
    cancelBtn.textContent = opts.cancelText || "취소";
    if (btnsEl) btnsEl.className = kind === "alert" ? "single" : "";
    if (kind === "prompt") {
      iWrap.style.display = "block";
      iEl.value = opts.defaultValue || "";
      iEl.placeholder = opts.placeholder || "";
    } else {
      iWrap.style.display = "none";
    }
    bg.classList.add("open");
    bg.style.display = "flex";
    var prevKey = bg._bibiKey;
    if (prevKey) { try { document.removeEventListener("keydown", prevKey); } catch (e) {} }
    function close(val) {
      bg.classList.remove("open");
      bg.style.display = "none";
      try { document.removeEventListener("keydown", onKey); } catch (e) {}
      bg._bibiKey = null;
      bg.onclick = null;
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      iEl.onkeydown = null;
      resolve(val);
    }
    function onKey(ev) {
      if (!ev) return;
      /* [2026.12.28.3] Esc 로는 닫지 않는다 — 버튼(확인/취소)으로만 닫힘. prompt 입력의 Enter 만 허용 */
      if (ev.key === "Enter" && kind === "prompt") {
        if (ev.preventDefault) ev.preventDefault();
        close(iEl.value);
      }
    }
    bg._bibiKey = onKey;
    try { document.addEventListener("keydown", onKey); } catch (e) {}
    /* [2026.12.28.3] 배경 클릭으로는 닫지 않는다 */
    bg.onclick = null;
    okBtn.onclick = function () { close(kind === "alert" ? true : (kind === "prompt" ? iEl.value : true)); };
    cancelBtn.onclick = function () { close(kind === "prompt" ? null : false); };
    try {
      if (kind === "prompt") iEl.focus();
      else if (kind !== "alert") cancelBtn.focus();
    } catch (e) {}
  });
}
function bibiAlert(message, opts) {
  return _bibiDialog(Object.assign({ kind: "alert", title: "알림", message: message }, opts || {})).then(function () { return true; });
}
function bibiConfirm(message, opts) {
  return _bibiDialog(Object.assign({ kind: "confirm", title: "확인", message: message }, opts || {}));
}
function bibiPrompt(message, opts) {
  return _bibiDialog(Object.assign({ kind: "prompt", title: "입력", message: message }, opts || {}));
}

function copyTextFallback(text) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "readonly");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand && document.execCommand("copy");
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch (e) {
    return false;
  }
}

async function openIrosWithAddress(addr) {
  const clean = String(addr || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  let ok = false;
  try {
    if (clean && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(clean);
      ok = true;
    }
  } catch (e) {
    ok = false;
  }
  if (!ok && clean) ok = copyTextFallback(clean);
  showBibiToast(ok
    ? "주소가 복사됐어요! 인터넷등기소에서 붙여넣기 하세요"
    : "인터넷등기소에서 주소를 직접 입력해 주세요");
  try {
    window.open("https://www.iros.go.kr/", "_blank", "noopener");
  } catch (e) {
    window.location.href = "https://www.iros.go.kr/";
  }
}

/* ── [2026.12.26.6 / 2026.12.29.6] 매물분석(/map) 등기부 PDF 즉시 분석 ────────────────────────────
   · 서버 비동기 OCR 분석 후 즉시 폐기 (DB·Storage 영구 저장 0바이트)
   · [2026.12.29.6] 결과는 브라우저 localStorage 에 지번(pnu·jibun)별로 토지/건물 2슬롯(land·building)으로
     임시 저장한다 → 같은 브라우저의 /map ↔ /manager 탭(매물분석·매물관리·세금·리포트)이 즉시 공유.
     서버 미저장 원칙 유지. 로그아웃하면 bibi_map_registry_* 전체 삭제. 구 단일 포맷 하위 호환 읽기. */
const MAP_REGISTRY_KEY_PREFIX = "bibi_map_registry_v1:";
const MAP_REGISTRY_GLOBAL_PREFIX = "bibi_map_registry_";
function mapRegistryKeyOf(p) {
  const k = (p && (p.pnu || p.jibun)) || "";
  return MAP_REGISTRY_KEY_PREFIX + String(k).trim();
}
/* 등기부 property_kind 로 저장 칸을 정한다 — 토지 등기부만 land, 건물·집합건물은 building */
function mapRegistrySlotFor(reg) {
  const k = String((reg && reg.property_kind) || "");
  if (k.indexOf("토지") >= 0 && k.indexOf("건물") < 0) return "land";
  return "building";
}
/* [2026.12.29.6] 같은 브라우저의 /manager(매물관리)는 매물의 지번 주소·PNU 로 찾는다 —
   PNU 키 외에 지번("사직동 98-8")·주소("부산광역시 동래구 사직동 98-8") 키에도 함께 저장·조회해 공유를 보장한다 */
function mapRegistryAltKeys(p) {
  const out = [];
  const add = v => { const s = String(v || "").trim(); if (s) { const k = MAP_REGISTRY_KEY_PREFIX + s; if (out.indexOf(k) < 0) out.push(k); } };
  add(p && (p.jibun || p.addr));
  add(p && (p.address || p.road || p.roadAddress));
  return out;
}
function mapRegistryAllKeys(p) {
  const keys = [mapRegistryKeyOf(p)];
  mapRegistryAltKeys(p).forEach(k => { if (keys.indexOf(k) < 0) keys.push(k); });
  return keys;
}
function _mapRegistryParseRaw(raw) {
  if (!raw) return null;
  const o = JSON.parse(raw);
  if (o && (o.land || o.building)) return { land: o.land || null, building: o.building || null };
  /* 구 단일 포맷({ts, summary}) 하위 호환 — property_kind 로 슬롯 추정 */
  if (o && o.summary && typeof o.summary === "object") {
    const s = o.summary;
    return mapRegistrySlotFor(s) === "land" ? { land: s, building: null } : { land: null, building: s };
  }
  return null;
}
function loadMapRegistrySlots(p) {
  try {
    const keys = mapRegistryAllKeys(p);
    for (let i = 0; i < keys.length; i++) {
      const sl = _mapRegistryParseRaw(localStorage.getItem(keys[i]));
      if (sl && (sl.land || sl.building)) return sl;
    }
    return { land: null, building: null };
  } catch (e) { return { land: null, building: null }; }
}
function saveMapRegistrySlot(p, slot, summary) {
  const slots = loadMapRegistrySlots(p);
  if (slot !== "land" && slot !== "building") slot = mapRegistrySlotFor(summary);
  /* [2026.12.29.6] 집합건물(아파트·연립·다세대)은 building 슬롯 단일 처리 */
  if (isBuildingOnlyRegistry(p)) slot = "building";
  slots[slot] = summary || null;
  const last = slots.building || slots.land || null;
  try {
    const payload = JSON.stringify({ ts: Date.now(), land: slots.land, building: slots.building, summary: last });
    mapRegistryAllKeys(p).forEach(k => { try { localStorage.setItem(k, payload); } catch (e) {} });
  } catch (e) {}
  return slot;
}
function loadMapRegistry(p) {
  const slots = loadMapRegistrySlots(p);
  const last = slots.building || slots.land || null;
  if (!last) return null;
  let ts = Date.now();
  try { const o = JSON.parse(localStorage.getItem(mapRegistryKeyOf(p)) || "{}"); if (o && o.ts) ts = o.ts; } catch (e) {}
  return { ts, land: slots.land, building: slots.building, summary: last, slots };
}
function saveMapRegistry(p, summary) {
  return saveMapRegistrySlot(p, null, summary);
}
function clearMapRegistryStorage() {
  /* [2026.12.29.6] 로그아웃 시 bibi_map_registry_* 전체 삭제. 예전 sessionStorage 잔존분도 함께 정리 */
  try {
    const dels = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(MAP_REGISTRY_GLOBAL_PREFIX) === 0) dels.push(k);
    }
    dels.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
  try {
    const sd = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.indexOf(MAP_REGISTRY_GLOBAL_PREFIX) === 0) sd.push(k);
    }
    sd.forEach(k => sessionStorage.removeItem(k));
  } catch (e) {}
}
/* [2026.12.29.6] 토지·건물 2슬롯을 하나의 요약으로 합쳐 리포트·사업성 분석 등 기존 단일 요약 소비처에 넘긴다 */
function mergeMapRegistrySlots(slots) {
  const s = slots || {};
  const land = s.land, bld = s.building;
  if (!land && !bld) return null;
  if (!land) return bld;
  if (!bld) return land;
  const out = Object.assign({}, bld);
  out.owners = (bld.owners && bld.owners.length) ? bld.owners : (land.owners || []);
  out.owner = (bld.owner && bld.owner.name) ? bld.owner : (land.owner || {});
  out.cautions = [].concat(bld.cautions || [], land.cautions || []);
  out.mortgages = [].concat(bld.mortgages || [], land.mortgages || []);
  out.other_rights = [].concat(bld.other_rights || [], land.other_rights || []);
  out.max_claim_total = (Number(bld.max_claim_total) || 0) + (Number(land.max_claim_total) || 0);
  out.warnings = [].concat(bld.warnings || [], land.warnings || []);
  out.property_kind = "건물·토지";
  out.parsed = !!(bld.parsed || land.parsed);
  out.viewed_at = bld.viewed_at || land.viewed_at || "";
  out.slots = slots;
  return out;
}
function mapRegistryMergedSummary(p) {
  return mergeMapRegistrySlots(loadMapRegistrySlots(p));
}
/* 등기부 주소와 현재 필지 지번 비교용 — '동|번지(-부번)' 키. 다르면 다른 지번 등기부로 차단 */
function regJibunKeyOf(s) {
  const t = String(s || "").replace(/\s+/g, "");
  const re = /([가-힣]{1,5}(?:동|리|가))[^0-9]{0,3}(산)?(\d+)(?:-(\d+))?/g;
  let m, last = null;
  while ((m = re.exec(t))) last = m;
  if (!last) return "";
  const bun = String(Number(last[3]));
  const ji = last[4] ? Number(last[4]) : 0;
  return last[1] + "|" + (last[2] ? "산" : "") + bun + (ji ? "-" + String(ji) : "");
}
function mapRegistryJibunMismatch(p, reg) {
  const regAddr = String((reg && reg.address) || "").trim();
  const cur = String((p && p.jibun) || "").trim();
  if (!regAddr || !cur) return "";
  const ka = regJibunKeyOf(regAddr), kb = regJibunKeyOf(cur);
  if (ka && kb && ka !== kb) {
    return `현재 필지(${cur})와 다른 주소의 등기부(${regAddr})예요. 해당 필지를 조회한 뒤 올려 주세요.`;
  }
  return "";
}
function fmtRegWon(v) {
  const n = Number(v || 0);
  if (!n) return "0원";
  if (n >= 100000000) return `${(n / 100000000).toFixed(1).replace(/\.0$/, "")}억원`;
  if (n >= 10000) return `${Math.round(n / 10000).toLocaleString()}만원`;
  return `${n.toLocaleString()}원`;
}
const MAP_REG_STORAGE_NOTE = "임시 저장 · 서버 미저장 — 이 브라우저(매물분석·매물관리·세금·리포트 공유)에만 저장하고 로그아웃하면 지워집니다.";
function mapRegistryRegOpts() {
  return { storageNote: MAP_REG_STORAGE_NOTE };
}
function mapRegistryResultHtml(p) {
  if (typeof RegistryUI === "undefined") return "";
  return RegistryUI.slotsHtml(loadMapRegistrySlots(p), mapRegistryRegOpts());
}
/* [2026.12.27.1] 공동주택(아파트·연립·다세대)은 대지권이 등기 대상이라 등기부등본 박스를 건물 탭에만 보여 준다 */
function isBuildingOnlyRegistry(p) {
  return ["아파트", "연립·다세대"].indexOf((p && p.propKind) || "") >= 0;
}
/* [2026.12.27.12] 등기부 공통 위젯(RegistryUI) — 토지·건물 탭(mapReg) · 세금 계산(taxReg) · 사업성 분석(feasReg) 모두 같은 UI */
function registryQuickBarHtml(p, prefix, opts) {
  prefix = prefix || "mapReg";
  opts = opts || {};
  if (typeof RegistryUI === "undefined") return "";
  return `<div class="regui-host" data-regui-host="${escapeHtml(prefix)}">` +
    RegistryUI.boxHtml(prefix, {
      label: opts.label || "📄 등기부등본",
      sub: opts.sub || "인터넷등기소 열람 · PDF 즉시 분석 · 토지·건물 최대 2개 · 서버 미저장",
      uploadLabel: opts.uploadLabel || "등기부 PDF 분석",
      openLabel: "등기부 열람 ↗",
      dropText: opts.dropText || "등기부 PDF(토지·건물)를 여기로 끌어다 놓아도 돼요\n· 한 번에 최대 2개 · 10MB 이하 · 자동 분석",
      resultHtml: mapRegistryResultHtml(p)
    }) + `</div>`;
}
function mapRegistrySetHint(prefix, txt, color, html) {
  if (typeof RegistryUI === "undefined") return;
  if (!prefix) prefix = "mapReg";
  RegistryUI.setHint(prefix, txt, color, html);
}
function mapRegistryRenderResult(p) {
  if (typeof RegistryUI === "undefined") return;
  const html = RegistryUI.slotsHtml(loadMapRegistrySlots(p), mapRegistryRegOpts());
  ["mapRegResult", "taxRegResult", "feasRegResult"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  });
}
/* [2026.12.29.6] 등기부 갑구(소유자·지분·원인·접수일·거래가액) → 세금 계산 소유자표 자동 입력.
   토지·건물 2슬롯이 모두 있고 취득일·취득가액이 다르면 각 행에 asset=land|building 태그를 붙여 분리 계산한다. */
function taxApplyRegistryOwners(p) {
  const slots = loadMapRegistrySlots(p);
  const bOwners = TaxCalc.ownersFromRegistry(slots.building);
  const lOwners = TaxCalc.ownersFromRegistry(slots.land);
  if (!bOwners.length && !lOwners.length) return;
  const sigOf = arr => arr.map(o => [o.name || "", o.share || "", o.acquireDate || "", TaxCalc.parseWon(o.acquisitionCost || "")].join("|")).join(";");
  if (bOwners.length && lOwners.length) {
    if (sigOf(bOwners) === sigOf(lOwners)) {
      taxState.owners = bOwners.map(o => Object.assign({ asset: "" }, o));
      taxState.regSplit = false;
      taxState.regSame = true;
    } else {
      taxState.owners = bOwners.map(o => Object.assign({ asset: "building" }, o))
        .concat(lOwners.map(o => Object.assign({ asset: "land" }, o)));
      taxState.regSplit = true;
      taxState.regSame = false;
    }
  } else {
    const arr = bOwners.length ? bOwners : lOwners;
    taxState.owners = arr.map(o => Object.assign({ asset: "" }, o));
    taxState.regSplit = false;
    taxState.regSame = false;
  }
}
function mapRegistrySyncPanels(p, hint, hintColor) {
  const taxOpen = !!document.getElementById("taxModalBody");
  if (taxOpen) {
    taxApplyRegistryOwners(p);
    renderTaxModal(p);
    if (typeof RegistryUI !== "undefined" && hint) RegistryUI.setHint("taxReg", hint, hintColor);
  }
  if (window.DeckUI && window.DeckUI.isOpen && window.DeckUI.isOpen()) {
    try { window.DeckUI.refreshData(); } catch (e) {}
  } else {
    const feasOpen = !!document.getElementById("feasLoanSection") && !!document.getElementById("feasLoanSection").children.length;
    if (feasOpen) {
      openLegacyFeasibilityModal(p);
      if (typeof RegistryUI !== "undefined" && hint) RegistryUI.setHint("feasReg", hint, hintColor);
    }
  }
}
function mapRegistryAfterAnalyzed(p, reg, prefix) {
  saveMapRegistry(p, reg);
  const okHint = (reg && reg.parsed) ? "✅ 등기부 분석 완료 — 이 브라우저(매물분석·매물관리·세금·리포트 공유)에 임시 저장했어요\n· 서버 미저장" : (((reg && reg.warnings && reg.warnings[0]) || "등기부 PDF를 분석했어요."));
  const hintColor = (reg && reg.parsed) ? "var(--green-ink, #059669)" : "var(--amber-ink)";
  if (typeof RegistryUI !== "undefined") {
    RegistryUI.setResult(prefix || "mapReg", reg, mapRegistryRegOpts());
    RegistryUI.setHint(prefix || "mapReg", okHint, hintColor);
  }
  mapRegistryRenderResult(p);
  mapRegistrySyncPanels(p, okHint, hintColor);
  showBibiToast((reg && reg.parsed) ? "등기부 PDF를 분석했어요! (서버 저장 안 함)" : (((reg && reg.warnings && reg.warnings[0]) || "분석 완료")));
}
/* [2026.12.29.6] 등기부 PDF 여러 개(최대 2개) → 순서대로 자동 분석(1/2 → 2/2), 토지/건물 슬롯에 각각 저장.
   · 같은 종류를 다시 올리면 그 칸만 최신 파일로 교체 + 토스트 안내
   · 다른 지번 등기부는 확인 창 없이 즉시 차단(문구 표시)하고 결과 폐기, 기존 슬롯 유지 */
async function mapRegistryAnalyzeFiles(p, files, prefix) {
  prefix = prefix || "mapReg";
  if (typeof RegistryUI === "undefined") return;
  const arr = (Array.isArray(files) ? files : [files]).filter(Boolean);
  if (!arr.length) return;
  const host = document.getElementById(prefix + "Host");
  if (host && host.__regBusy) return;
  if (host) host.__regBusy = true;
  let lastReg = null, okCount = 0, replacedLane = "";
  const notices = [];
  await RegistryUI.analyzeQueue(arr, {
    prefix,
    analyzeOne: async (f, idx, total) => {
      if (!/\.pdf$/i.test(f.name || "") && f.type !== "application/pdf") {
        RegistryUI.setHint(prefix, "PDF 파일만 분석할 수 있어요. 인터넷등기소에서 받은 등기부등본 PDF를 올려 주세요.", "var(--red)");
        showBibiToast("PDF 파일만 분석할 수 있어요.");
        return { ok: false };
      }
      if (f.size > 10 * 1024 * 1024) { RegistryUI.setHint(prefix, "등기부 PDF는 10MB 이하만 올릴 수 있어요.", "var(--red)"); return { ok: false }; }
      const ql = total > 1 ? `${idx + 1}/${total}` : "";
      const out = await RegistryUI.upload(f, {
        prefix, queueLabel: ql,
        uploadUrl: "api/registry-pdf/analyze",
        statusUrl: jobId => `api/registry-pdf/status/${jobId}`,
      });
      if (!out || !out.ok) {
        const em = (out && out.error) || "등기부 분석 실패";
        if (out && out.authRequired) {
          RegistryUI.setHint(prefix, "", "var(--amber-ink)", `🔒 ${escapeHtml(em)} — <a href="manager" style="color:var(--accent);font-weight:800;text-decoration:underline;">매물관리 로그인 →</a>`);
        } else {
          RegistryUI.setHint(prefix, "❌ " + em, "var(--red)");
          showBibiToast(em);
        }
        return { ok: false, error: em };
      }
      const reg = out.registry || {};
      const mismatch = mapRegistryJibunMismatch(p, reg);
      if (mismatch) {
        /* 다른 지번 등기부 — 즉시 차단(결과 폐기, 기존 슬롯 유지) */
        RegistryUI.setHint(prefix, "🚫 " + mismatch, "var(--red)");
        showBibiToast(mismatch);
        return { ok: false, blocked: true, error: mismatch };
      }
      const slot = (isBuildingOnlyRegistry(p)) ? "building" : mapRegistrySlotFor(reg);
      const prevHad = !!loadMapRegistrySlots(p)[slot];
      saveMapRegistrySlot(p, slot, reg);
      const lane = slot === "land" ? "토지" : "건물";
      if (prevHad) { replacedLane = lane; notices.push(`기존 ${lane} 등기부 칸을 최신 파일로 교체했어요.`); }
      lastReg = reg; okCount++;
      return { ok: true, registry: reg, slot };
    }
  });
  if (host) host.__regBusy = false;
  if (typeof RegistryUI !== "undefined") { RegistryUI.setBusy(prefix, false); RegistryUI.setProgress(prefix, null); }
  mapRegistryRenderResult(p);
  if (lastReg) {
    const lane = (isBuildingOnlyRegistry(p) || mapRegistrySlotFor(lastReg) === "building") ? "건물" : "토지";
    const okHint = lastReg.parsed
      ? `✅ ${lane} 등기부 분석 완료 — 이 브라우저(매물분석·매물관리·세금·리포트 공유)에 임시 저장했어요\n· 서버 미저장`
      : ((lastReg.warnings && lastReg.warnings[0]) || "등기부 PDF를 분석했어요.");
    const hintColor = lastReg.parsed ? "var(--green-ink, #059669)" : "var(--amber-ink)";
    RegistryUI.setHint(prefix, okHint, hintColor);
    mapRegistrySyncPanels(p, okHint, hintColor);
    const slotsNow = loadMapRegistrySlots(p);
    const bothTxt = (slotsNow.land && slotsNow.building) ? " 토지·건물 2칸 모두 저장됐어요." : "";
    const baseMsg = okCount > 1 ? `등기부 ${okCount}건을 분석해 토지·건물 칸에 저장했어요! (서버 저장 안 함)` : `${lane} 등기부 PDF를 분석했어요! (서버 저장 안 함)`;
    const toastMsg = (notices.length ? notices.join(" ") + " " : "") + baseMsg + bothTxt;
    showBibiToast(toastMsg);
  }
}
/* 기존 단일 파일 호출 호환 */
async function mapRegistryAnalyzeFile(p, f, prefix) {
  return mapRegistryAnalyzeFiles(p, [f], prefix || "mapReg");
}
function bindMapRegistryUI(p, prefix) {
  prefix = prefix || "mapReg";
  if (typeof RegistryUI === "undefined") return;
  const host = document.getElementById(prefix + "Host");
  if (!host) return;
  RegistryUI.bind(host, {
    prefix,
    onFiles: fs => mapRegistryAnalyzeFiles(p, fs, prefix),
    onFile: f => mapRegistryAnalyzeFiles(p, [f], prefix),
    onNotice: msg => { showBibiToast(msg); },
    onOpen: () => openIrosWithAddress(p && (p.jibun || p.road) || ""),
  });
}

document.addEventListener("click", (e) => {
  const btn = e.target && e.target.closest ? e.target.closest("[data-registry-open]") : null;
  if (!btn) return;
  e.preventDefault();
  const p = activeParcel();
  openIrosWithAddress(p && (p.jibun || p.road) || "");
});

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-ext-url]");
  if (!btn) return;
  const url = (btn.getAttribute("data-ext-url") || "").trim();
  if (!url || !/^https?:\/\//i.test(url)) return;
  e.preventDefault();
  window.open(url, "_blank", "noopener,noreferrer");
});

/* ── [2026.12.27.11] 세금 계산 (양도소득세 · 취득세) ──────────────────────────────
   법제처 국가법령정보센터 원문(2026-12-27 시행 기준) 확인 조문:
   · 소득세법 제104조①(양도소득세 세율)·제55조①(기본세율 표), 제95조②(장기보유특별공제 표1),
     제97조의2①(10년 이내 증여 이월과세), 제103조①(양도소득 기본공제 연 250만원, 인별)
     [시행 2026. 7. 1. 및 2026. 4. 21., 법률 제21221호·제21548호]
   · 지방세법 제11조①(부동산 취득세율)·제13조의2①(주택 중과), 제151조①(지방교육세),
     제103조의3①·제92조①(양도소득 개인지방소득세 = 소득세액의 10%) [시행 2026. 7. 1., 법률 제21308호]
   · 농어촌특별세법 제4조(비과세)·제5조①(세율) [시행 2026. 5. 12., 법률 제21611호]
   ※ 참고용 추정치입니다. 최종 세액은 세무사 확인이 필요합니다. */
/* [2027.01.01.19] .85 7번 — 법령 근거는 긴 줄글 대신 짧은 제목 칩 1개 = 대표 조문 직링크 1개.
   · key → 법제처 국가법령정보센터 조문 URL 매핑은 modules/law_texts.js(TAX_ARTICLES · LawTexts.taxUrl) 단일 출처.
   · v 는 칩 title(마우스 올림)로만 쓰는 상세 근거 문장. */
const TAX_LAW = [
  { key: "transferRate", k: "양도소득세 세율", v: "소득세법 제104조①·제55조① (기본세율 6~45% 누진, 3억 초과 5억 이하 40%·누진공제 2,594만원) [시행 2027. 1. 1., 법률 제22151호]" },
  { key: "multiHouseRule", k: "조정대상지역 다주택 중과·한시 완화", v: "소득세법 제104조⑦·⑧ (2027년 양도: 2주택 기본세율+5%p·3주택 이상 +10%p / 2028년 +10%p·+15%p / 2029년부터 +20%p·+30%p 원복. 2년 미만 보유는 중과세율과 단기세율 중 큰 세액 — 제104조⑨) [시행 2027. 1. 1., 법률 제22151호]" },
  { key: "ltcg", k: "장기보유특별공제", v: "소득세법 제95조② 표1 (일반 자산: 보유 3년 6%부터 매년 2%p, 15년 이상 30%. 조정대상지역 다주택 중과 대상은 장특공제 배제) [시행 2027. 1. 1.]" },
  { key: "carryover", k: "이월과세", v: "소득세법 제97조의2① (양도일부터 소급 10년 이내 배우자·직계존비속 증여 시 증여자 취득가액·취득일 기준) [시행 2027. 1. 1.]" },
  { key: "basicDeduction", k: "양도소득 기본공제", v: "소득세법 제103조① (연 250만원 인별. 다만 보유 중 거주 10년 이상·양도가액 30억원 이하 1세대 1주택 장기거주주택은 연 2,500만원, 공동소유는 지분 안분) [시행 2027. 1. 1., 법률 제22151호]" },
  { key: "companyCar", k: "업무용승용차 경비 한도", v: "소득세법 제33조② (감가상각비 한도: 전기·수소차 연 1,000만원, 그 외 700만원 — 사업소득 계산 참고) [시행 2027. 1. 1., 법률 제22151호]" },
  { key: "localIncomeTax", k: "지방소득세", v: "지방세법 제103조의3①·제92조① (양도소득 개인지방소득세 = 소득세액의 100분의 10) [시행 2027. 1. 1., 법률 제21308호]" },
  { key: "acquisitionTax", k: "취득세", v: "지방세법 제11조① (주택 유상취득 1~3%, 그 밖의 부동산 4%·농지 3%), 제13조의2① (조정대상지역 2주택·비조정 3주택 8%, 조정 3주택 이상·비조정 4주택 이상 12%) [시행 2027. 1. 1.]" },
  { key: "localEducation", k: "지방교육세", v: "지방세법 제151조① (주택 기본세율: 취득세율×50%×20%, 그 밖: (취득세율−2%)×20%, 주택 중과: 0.4%) [시행 2027. 1. 1.]" },
  { key: "ruralSpecialTax", k: "농어촌특별세", v: "농어촌특별세법 제4조·제5조① (취득세 과세표준의 0.2% — 전용 85㎡ 이하 주택 비과세, 주택 중과 8%는 0.6%·12%는 1.0%) [시행 2027. 1. 1.]" },
  { key: "comprehensive", k: "종합부동산세 (보유세 참고)", v: "종합부동산세법 제8조① (1세대 1주택 공제: 거주 14억원·비거주 12억원, 공동명의 9억/6억, 그 외 4억원 / 토지 종합 5억·별도합산 80억), 공정시장가액비율 70~100%(하한 60%→70%) [시행 2027. 1. 1., 법률 제22153호]" },
  { key: "rentCredit", k: "월세 세액공제", v: "조세특례제한법 제95조의2① (총급여 8천만원 이하 근로자 월세액 15%·17%, 월세액 공제 한도 연 1,400만원) [시행 2027. 1. 1., mst 292935]" },
  { key: "seniorMove", k: "고령자 지방 이주 양도세 감면", v: "조세특례제한법 제71조의3 (수도권 주택 2027년 양도: 60세 이상 등 요건 충족 시 50%·한도 5억원 / 일부 요건은 25%·한도 2억원. 2028년 30%·3억원 / 15%·1억원) [시행 2027. 1. 1.]" },
];

const TaxCalc = (() => {
  const BASIC_DEDUCTION = 2500000;

  function todayIso() {
    const d = new Date();
    const z = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  }

  /* 금액 문자열 → 원. "26억", "16.9억", "6억 5,000만원", "2,600,000,000", "130000000" 모두 지원 */
  function parseWon(text) {
    if (typeof text === "number") return Number.isFinite(text) ? Math.round(text) : 0;
    let s = String(text == null ? "" : text).replace(/,/g, "").replace(/\s+/g, "").replace(/원$/, "");
    if (!s) return 0;
    if (/^-?\d+(\.\d+)?$/.test(s)) return Math.round(Number(s));
    let total = 0, used = false, m;
    const re = /(\d+(?:\.\d+)?)(조|억|만)?/g;
    while ((m = re.exec(s))) {
      const n = Number(m[1]);
      if (!isFinite(n)) continue;
      const u = m[2] || "";
      total += n * (u === "조" ? 1e12 : (u === "억" ? 1e8 : (u === "만" ? 1e4 : 1)));
      used = true;
    }
    return used ? Math.round(total) : 0;
  }

  function comma(n) { return String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function fmtWon(n) {
    let v = Math.round(Number(n) || 0);
    const sign = v < 0 ? "-" : "";
    v = Math.abs(v);
    const eok = Math.floor(v / 1e8);
    const man = Math.floor((v % 1e8) / 1e4);
    const won = v % 1e4;
    const parts = [];
    if (eok) parts.push(`${comma(eok)}억`);
    if (man) parts.push(`${comma(man)}만`);
    if (won || !parts.length) return sign + parts.concat(`${comma(won)}원`).join(" ");
    return sign + parts.join(" ") + "원";
  }

  function parseShare(v) {
    const s = String(v == null ? "" : v).replace(/\s+/g, "");
    if (!s) return null;
    let m = s.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
    if (m) { const d = Number(m[2]); return d > 0 ? Number(m[1]) / d : null; }
    m = s.match(/^(\d+(?:\.\d+)?)%$/);
    if (m) return Number(m[1]) / 100;
    const n = Number(s);
    if (!isFinite(n) || n <= 0) return null;
    return n > 1 ? n / 100 : n;
  }

  function normalizeShares(owners) {
    const arr = (owners || []).map(o => Object.assign({}, o));
    let total = 0;
    const blanks = [];
    arr.forEach((o, i) => {
      const f = parseShare(o.share);
      if (f != null && f > 0) { o.shareFrac = f; total += f; } else blanks.push(i);
    });
    if (blanks.length) {
      const rem = Math.max(0, 1 - total);
      const each = rem / blanks.length;
      blanks.forEach(i => { arr[i].shareFrac = each; });
      total = total + rem;
    }
    if (total > 0 && Math.abs(total - 1) > 1e-6) arr.forEach(o => { o.shareFrac = o.shareFrac / total; });
    return arr;
  }

  function parseDate(s) {
    if (s instanceof Date && !isNaN(s.getTime())) return s;
    const str = String(s == null ? "" : s).trim();
    if (!str) return null;
    let m = str.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/) || str.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m) return null;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return isNaN(d.getTime()) ? null : d;
  }

  function monthsBetween(from, to) {
    const d1 = parseDate(from), d2 = parseDate(to);
    if (!d1 || !d2 || d2 <= d1) return 0;
    let mo = (d2.getUTCFullYear() - d1.getUTCFullYear()) * 12 + (d2.getUTCMonth() - d1.getUTCMonth());
    if (d2.getUTCDate() < d1.getUTCDate()) mo -= 1;
    return Math.max(0, mo);
  }
  function yearsBetween(from, to) { return Math.floor(monthsBetween(from, to) / 12); }

  /* 장기보유특별공제율(일반 자산, 소득세법 제95조② 표1): 3년 6% … 15년 이상 30% */
  function ltcgRate(years) {
    const y = Math.max(0, Math.floor(Number(years) || 0));
    if (y < 3) return 0;
    if (y >= 15) return 30;
    return y * 2;  /* 3년 6% → 14년 28% (매년 2%p, 소득세법 제95조② 표1) */
  }

  /* 기본세율(소득세법 제55조①, 시행 2026.7.1.) — 과세표준 원, 누진공제 원 */
  const BRACKETS = [
    { upto: 14000000, rate: 6, ded: 0 },
    { upto: 50000000, rate: 15, ded: 1260000 },
    { upto: 88000000, rate: 24, ded: 5760000 },
    { upto: 150000000, rate: 35, ded: 15440000 },
    { upto: 300000000, rate: 38, ded: 19940000 },
    { upto: 500000000, rate: 40, ded: 25940000 },
    { upto: 1000000000, rate: 42, ded: 35940000 },
    { upto: Infinity, rate: 45, ded: 65940000 },
  ];
  function bracketOf(taxable) {
    for (let i = 0; i < BRACKETS.length; i++) if (taxable <= BRACKETS[i].upto) return BRACKETS[i];
    return BRACKETS[BRACKETS.length - 1];
  }
  function incomeTax(taxable, opts) {
    const tx = Math.max(0, Number(taxable) || 0);
    if (!(tx > 0)) return { tax: 0, rate: 0, deduction: 0 };
    if (opts && opts.shortTermRate) {
      return { tax: Math.round(tx * opts.shortTermRate / 100), rate: opts.shortTermRate, deduction: 0 };
    }
    const b = bracketOf(tx);
    return { tax: Math.max(0, Math.round(tx * b.rate / 100 - b.ded)), rate: b.rate, deduction: b.ded };
  }

  /* ══ [2027.01.01.5] .71 — 2027-01-01 시행 소득세법(법률 제22151호, mst 292829) 양도소득세 개정 ══
     · 제104조⑧: 조정대상지역 다주택 중과 한시 완화 — 2027년 양도 +5%p(2주택)/+10%p(3주택 이상)
       2028년 +10%p/+15%p, 2029년부터 제104조⑦ 원복 +20%p/+30%p
     · 제95조②: 중과 대상(제104조⑦ 각 호) 주택은 장기보유특별공제 배제
     · 제103조① 단서: 1세대 1주택(보유 중 거주 10년 이상·양도가액 30억원 이하) 장기거주주택은 기본공제 연 2,500만원
     ※ 중과 대상 여부는 조정대상지역·주택 수 입력값이 있을 때만 반영한다(미입력 기본값: 1주택·비조정 → 중과 없음·기본공제 250만원). */
  const LONG_RESIDENT_BASIC = 25000000;
  const LONG_RESIDENT_MAX_SALE = 3000000000;
  function surchargePctFor(saleDate, isHouse, houseCount, adjusted) {
    if (!isHouse || !adjusted) return 0;
    const hc = Math.max(1, Number(houseCount) || 1);
    if (hc < 2) return 0;
    const y = String(saleDate || "").slice(0, 4);
    const three = hc >= 3;
    if (y === "2027") return three ? 10 : 5;
    if (y === "2028") return three ? 15 : 10;
    return three ? 30 : 20;   /* 2029년~ 제104조⑦ 원복(2027년 이전 양도도 종전 제7항 20/30) */
  }
  function longResidentApplies(o) {
    o = o || {};
    if (!o.isHouse) return false;
    if (Math.max(1, Number(o.houseCount) || 1) !== 1) return false;
    if ((Number(o.resideYears) || 0) < 10) return false;
    return (Number(o.totalSale) || 0) <= LONG_RESIDENT_MAX_SALE;
  }

  /* 양도소득세 — 소유자별(공동소유 지분 안분) 계산 */
  function computeTransfer(input) {
    const inp = input || {};
    const saleDate = inp.saleDate || todayIso();
    const owners = normalizeShares(inp.owners || []);
    const totalSale = Math.max(0, Math.round(Number(inp.salePrice) || 0));
    const isHouse = !!inp.isHouse;
    /* [2026.12.29.6] 토지분·건물분 분리 계산 시 기본공제(250만)는 한 번만 적용한다 */
    const basicCap = (inp.basicDeduction != null) ? Math.max(0, Number(inp.basicDeduction) || 0) : BASIC_DEDUCTION;
    const houseCount = Math.max(1, Number(inp.houseCount) || 1);
    const adjusted = !!inp.adjusted;
    const surchargePct = (inp.surchargePct != null && inp.surchargePct !== false) ? Math.max(0, Number(inp.surchargePct) || 0) : surchargePctFor(saleDate, isHouse, houseCount, adjusted);
    const longRes = (inp.longResident != null) ? !!inp.longResident : longResidentApplies({ isHouse: isHouse, houseCount: houseCount, resideYears: inp.resideYears, totalSale: totalSale });
    const rows = [];
    let allocated = 0;
    owners.forEach((o, i) => {
      const frac = Number(o.shareFrac) || 0;
      const sale = (i === owners.length - 1) ? Math.max(0, totalSale - allocated) : Math.round(totalSale * frac);
      allocated += sale;
      const cost = Math.max(0, Math.round(Number(o.acquisitionCost) || 0));
      const expense = Math.max(0, Math.round(Number(o.expense) || 0));
      const gain = sale - cost - expense;
      const hasDate = !!parseDate(o.acquireDate);
      const years = hasDate ? yearsBetween(o.acquireDate, saleDate) : 0;
      const months = hasDate ? monthsBetween(o.acquireDate, saleDate) : 0;
      const ratePct = hasDate ? ltcgRate(years) : 0;
      /* 제95조② — 조정대상지역 다주택 중과 대상은 장기보유특별공제 배제 */
      const ltcg = (surchargePct > 0) ? 0 : (gain > 0 ? Math.floor(gain * ratePct / 100) : 0);
      const income = gain - ltcg;
      /* 제103조① 단서 — 장기거주주택 기본공제 2,500만원(공동소유는 지분 안분) */
      const rowBasicCap = (longRes && inp.basicDeduction == null) ? Math.round(LONG_RESIDENT_BASIC * frac) : basicCap;
      const basic = Math.min(rowBasicCap, Math.max(0, income));
      const taxable = Math.max(0, income - basic);
      let shortTermRate = 0;
      if (hasDate && years < 1) shortTermRate = isHouse ? 70 : 50;
      else if (hasDate && years < 2) shortTermRate = isHouse ? 60 : 40;
      let t, surchargeApplied = 0;
      if (shortTermRate) {
        t = incomeTax(taxable, { shortTermRate: shortTermRate });
        /* 제104조⑨ — 2년 미만 보유는 중과세율 적용 세액과 단기세율 세액 중 큰 금액 */
        if (surchargePct > 0 && taxable > 0) {
          const b0 = bracketOf(taxable);
          const scTax = Math.max(0, Math.round(taxable * (b0.rate + surchargePct) / 100 - b0.ded));
          if (scTax > t.tax) { t = { tax: scTax, rate: b0.rate + surchargePct, deduction: b0.ded }; surchargeApplied = surchargePct; }
        }
      } else if (!(taxable > 0)) {
        t = { tax: 0, rate: 0, deduction: 0 };
      } else {
        const b = bracketOf(taxable);
        const rate = b.rate + surchargePct;
        t = { tax: Math.max(0, Math.round(taxable * rate / 100 - b.ded)), rate: rate, deduction: b.ded };
        surchargeApplied = surchargePct;
      }
      const localTax = Math.round(t.tax * 0.1);  // 지방세법 제103조의3①·제92조① (소득세액의 10%)
      const totalTax = t.tax + localTax;
      const cause = String(o.cause || "");
      const carryover = cause === "증여" && months < 120;  // 10년 이내 증여 → 이월과세
      rows.push({
        name: o.name || "", idNo: String(o.idNo || o.id_no || o.idPrefix || ""), shareFrac: frac, sharePct: frac * 100, sale: sale, cost: cost, expense: expense, gain: gain,
        acquireDate: o.acquireDate || "", hasDate: hasDate, years: years, months: months, ltcgRate: ratePct, ltcg: ltcg, ltcgExcluded: surchargePct > 0, income: income,
        basic: basic, taxable: taxable, taxRate: t.rate, taxDeduction: t.deduction, shortTermRate: shortTermRate, surchargePct: surchargeApplied,
        tax: t.tax, localTax: localTax, totalTax: totalTax, cause: cause, carryover: carryover, longResident: longRes,
        acqEst: o.acqEst || null,
        /* [2027.01.01.7] .73 3번 — 필요경비 자동 추정(개산공제) 출처를 행에 보존 */
        expAuto: !!o.expAuto, expEst: o.expEst || null,
        carryoverLeft: carryover ? Math.max(0, 10 - Math.floor(months / 12)) : 0,
      });
    });
    const sum = k => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
    const totals = {
      sale: sum("sale"), cost: sum("cost"), expense: sum("expense"), gain: sum("gain"), ltcg: sum("ltcg"),
      income: sum("income"), basic: sum("basic"), taxable: sum("taxable"), tax: sum("tax"), localTax: sum("localTax"), totalTax: sum("totalTax"),
    };
    const landPct = Math.max(0, Number(inp.landPct) || 0);
    const bldPct = Math.max(0, Number(inp.bldPct) || 0);
    return {
      salePrice: totalSale, saleDate: saleDate, isHouse: isHouse, rows: rows, totals: totals,
      afterTax: totalSale - totals.totalTax, landPct: landPct, bldPct: bldPct,
      landSale: landPct > 0 ? Math.round(totalSale * Math.min(100, landPct) / 100) : 0,
      bldSale: bldPct > 0 ? Math.round(totalSale * Math.min(100, bldPct) / 100) : 0,
      surchargePct: surchargePct, longResident: longRes, houseCount: houseCount, adjusted: adjusted,
    };
  }

  /* [2027.01.01.5] .71 — 같은 사람 판별: 이름(공백 제거) + 주민번호 앞 6자리. 토지·건물 양쪽에 같은 사람이면 한 사람.
     · 한쪽에만 주민번호가 있거나 없으면 이름으로 묶는다. 이름이 같고 주민번호 앞자리가 서로 다를 때만 동명이인으로 나눈다. */
  function groupTransferRows(rows) {
    const byName = {};
    const order = [];
    (rows || []).forEach((r, idx) => {
      r._idx = idx;
      const nm = String(r.name || "").replace(/\s+/g, "");
      const id = String(r.idNo || "").replace(/\D/g, "").slice(0, 6);
      r._idPrefix = id;
      const key = nm || ("__row" + idx);
      if (!byName[key]) { byName[key] = []; order.push(key); }
      byName[key].push(r);
    });
    const groups = [];
    order.forEach(key => {
      const list = byName[key];
      if (key.indexOf("__row") === 0) { groups.push(list); return; }
      const ids = {};
      list.forEach(r => { if (r._idPrefix) ids[r._idPrefix] = 1; });
      const idKeys = Object.keys(ids);
      if (idKeys.length <= 1) { groups.push(list); return; }
      const byId = {};
      list.forEach(r => { const k = r._idPrefix || "__noid"; (byId[k] = byId[k] || []).push(r); });
      Object.keys(byId).forEach(k => groups.push(byId[k]));
    });
    return groups;
  }

  /* 동일인 합산과세 — 토지분·건물분의 같은 사람 양도소득금액을 합산해 기본공제 1회 + 누진세율 1회 적용(소득세법 제103조·제55조) */
  function applyAggregatedTransferTax(rows, o) {
    o = o || {};
    const isHouse = !!o.isHouse;
    const hc = Math.max(1, Number(o.houseCount) || 1);
    const surcharge = (o.surchargePct != null) ? Math.max(0, Number(o.surchargePct) || 0) : surchargePctFor(o.saleDate, isHouse, hc, !!o.adjusted);
    const longRes = (o.longResident != null) ? !!o.longResident : longResidentApplies({ isHouse: isHouse, houseCount: hc, resideYears: o.resideYears, totalSale: o.totalSale });
    const groups = groupTransferRows(rows);
    groups.forEach(list => {
      const totalIncome = list.reduce((s, r) => s + (Number(r.income) || 0), 0);
      const maxFrac = list.reduce((m, r) => Math.max(m, Number(r.shareFrac) || 0), 0);
      const gCap = longRes ? Math.round(LONG_RESIDENT_BASIC * maxFrac) : BASIC_DEDUCTION;
      const stRows = list.filter(r => (Number(r.shortTermRate) || 0) > 0);
      let basicLeft = Math.min(gCap, Math.max(0, totalIncome));
      const groupBasic = basicLeft;
      let tax = 0, marginal = 0, ded = 0;
      if (!stRows.length) {
        const taxable = Math.max(0, totalIncome - basicLeft);
        if (taxable > 0) {
          const b = bracketOf(taxable);
          const rate = b.rate + surcharge;
          tax = Math.max(0, Math.round(taxable * rate / 100 - b.ded));
          marginal = rate; ded = b.ded;
        }
      } else {
        const normalRows = list.filter(r => !(Number(r.shortTermRate) || 0));
        const normalIncome = normalRows.reduce((s, r) => s + (Number(r.income) || 0), 0);
        const bNormal = Math.min(basicLeft, Math.max(0, normalIncome));
        basicLeft -= bNormal;
        const normalTaxable = Math.max(0, normalIncome - bNormal);
        if (normalTaxable > 0) {
          const b = bracketOf(normalTaxable);
          const rate = b.rate + surcharge;
          tax += Math.max(0, Math.round(normalTaxable * rate / 100 - b.ded));
          marginal = Math.max(marginal, rate); ded = b.ded;
        }
        stRows.forEach(r => {
          const inc = Number(r.income) || 0;
          const bUse = Math.min(basicLeft, Math.max(0, inc));
          basicLeft -= bUse;
          const taxable = Math.max(0, inc - bUse);
          if (taxable > 0) {
            const stTax = Math.round(taxable * r.shortTermRate / 100);
            let useTax = stTax, useRate = r.shortTermRate;
            if (surcharge > 0) {
              const b = bracketOf(taxable);
              const scTax = Math.max(0, Math.round(taxable * (b.rate + surcharge) / 100 - b.ded));
              if (scTax > useTax) { useTax = scTax; useRate = b.rate + surcharge; ded = b.ded; }
            }
            tax += useTax;
            marginal = Math.max(marginal, useRate);
          }
        });
      }
      /* [2027.01.01.7] .73 3번 — 그룹 세액뿐 아니라 기본공제·과세표준도 양도소득금액 양수 행에 비례 안분한다.
         · 예전에는 합산 과세표준(totalIncome − 기본공제)을 그룹 첫 행(건물분)에 그대로 넣어
           '양도소득금액 −7,083만 → 과세표준 1억 7,616만' 같은 열 모순이 생겼다.
         · 각 행 합계는 그룹 값과 정확히 일치한다(마지막 양수 행이 잔액 인수). */
      const posRows = list.filter(r => (Number(r.income) || 0) > 0);
      const posSum = posRows.reduce((s, r) => s + Number(r.income), 0);
      const groupTaxable = Math.max(0, totalIncome - groupBasic);
      const negOffset = totalIncome < posSum;   /* 한쪽 적자가 다른 쪽 소득을 깎은 경우 */
      let allocatedTax = 0, allocatedBasic = 0, allocatedTaxable = 0;
      list.forEach(r => {
        const inc = Number(r.income) || 0;
        r.basic = 0; r.tax = 0; r.localTax = 0; r.totalTax = 0; r.taxable = 0;
        r.taxRate = marginal; r.taxDeduction = ded; r.surchargePct = surcharge;
        r.aggregated = list.length > 1; r.aggCount = list.length;
        r.aggGroupIncome = totalIncome; r.aggGroupBasic = groupBasic; r.aggGroupTaxable = groupTaxable; r.aggGroupTax = tax;
        r.aggNegOffset = negOffset; r.longResident = longRes;
        if (!(inc > 0) || !(posSum > 0)) return;
        const last = r === posRows[posRows.length - 1];
        const tShare = (tax > 0) ? (last ? Math.max(0, tax - allocatedTax) : Math.round(tax * inc / posSum)) : 0;
        const bShare = (groupBasic > 0) ? (last ? Math.max(0, groupBasic - allocatedBasic) : Math.round(groupBasic * inc / posSum)) : 0;
        const xShare = (groupTaxable > 0) ? (last ? Math.max(0, groupTaxable - allocatedTaxable) : Math.round(groupTaxable * inc / posSum)) : 0;
        allocatedTax += tShare; allocatedBasic += bShare; allocatedTaxable += xShare;
        r.basic = bShare; r.taxable = xShare; r.tax = tShare;
        r.localTax = Math.round(tShare * 0.1);
        r.totalTax = tShare + r.localTax;
      });
    });
    return { surchargePct: surcharge, longResident: longRes, houseCount: hc, adjusted: !!o.adjusted, groups: groups.length };
  }

  /* [2026.12.29.6] 토지·건물 2슬롯 양도세 — 슬롯별 취득일·취득가액·보유기간(장특공)·세율로 각각 계산한 뒤 합산.
     [2027.01.01.5] .71 — 같은 사람이 토지·건물 양쪽에 있으면 한 과세연도 합산과세(기본공제 1회 + 합산 과표 누진세율).
     · 각 부분의 공유 지분은 덮어쓰지 않고 그대로 쓴다(예전에는 모든 지분을 100%로 덮어쓴 탓에 4인 공유 지분이 균등 25%가 됐다). */
  function computeTransferSplit(input) {
    const inp = input || {};
    const saleDate = inp.saleDate || todayIso();
    const isHouse = !!inp.isHouse;
    const totalSale = Math.max(0, Math.round(Number(inp.salePrice) || 0));
    const parts = Array.isArray(inp.parts) ? inp.parts.filter(p => p && Array.isArray(p.owners) && p.owners.length) : [];
    if (parts.length < 2) return computeTransfer(input);
    let pctSum = parts.reduce((s, p) => s + Math.max(0, Number(p.pct) || 0), 0);
    if (!(pctSum > 0)) { parts.forEach(p => { p.pct = 100 / parts.length; }); pctSum = 100; }
    const rows = [];
    const partSummary = [];
    let allocated = 0;
    parts.forEach((pt, pi) => {
      const pct = Math.max(0, Number(pt.pct) || 0) / pctSum * 100;
      const partSale = (pi === parts.length - 1) ? Math.max(0, totalSale - allocated) : Math.round(totalSale * pct / 100);
      allocated += partSale;
      /* 부분별 계산은 기본공제 0으로 계산한 뒤 같은 사람끼리 합쳐 한 번만 공제한다 */
      const res = computeTransfer({
        salePrice: partSale, saleDate: saleDate, isHouse: isHouse,
        owners: pt.owners, basicDeduction: 0,
        surchargePct: (inp.surchargePct != null) ? inp.surchargePct : surchargePctFor(saleDate, isHouse, inp.houseCount, inp.adjusted),
        longResident: false,
      });
      res.rows.forEach(r => {
        r.asset = pt.key || "";
        r.assetLabel = pt.label || (pt.key === "land" ? "토지" : "건물");
        rows.push(r);
      });
      partSummary.push({
        key: pt.key || "", label: pt.label || (pt.key === "land" ? "토지" : "건물"), pct: pct, sale: partSale,
        totalTax: 0, tax: 0, localTax: 0,
        cost: res.totals.cost, ltcg: res.totals.ltcg, gain: res.totals.gain,
      });
    });
    const agg = applyAggregatedTransferTax(rows, {
      saleDate: saleDate, isHouse: isHouse, houseCount: inp.houseCount, adjusted: inp.adjusted, resideYears: inp.resideYears,
      totalSale: totalSale, surchargePct: inp.surchargePct, longResident: inp.longResident,
    });
    const sum = k => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
    const totals = {
      sale: sum("sale"), cost: sum("cost"), expense: sum("expense"), gain: sum("gain"), ltcg: sum("ltcg"),
      income: sum("income"), basic: sum("basic"), taxable: sum("taxable"), tax: sum("tax"), localTax: sum("localTax"), totalTax: sum("totalTax"),
    };
    partSummary.forEach(ps => {
      const pr = rows.filter(r => r.asset === ps.key);
      ps.tax = pr.reduce((s, r) => s + (Number(r.tax) || 0), 0);
      ps.localTax = pr.reduce((s, r) => s + (Number(r.localTax) || 0), 0);
      ps.totalTax = pr.reduce((s, r) => s + (Number(r.totalTax) || 0), 0);
    });
    const landPart = partSummary.find(x => x.key === "land");
    const bldPart = partSummary.find(x => x.key === "building");
    return {
      salePrice: totalSale, saleDate: saleDate, isHouse: isHouse, rows: rows, totals: totals,
      afterTax: totalSale - totals.totalTax, split: true, parts: partSummary, aggregated: true,
      surchargePct: agg.surchargePct, longResident: agg.longResident, houseCount: agg.houseCount, adjusted: agg.adjusted,
      landPct: landPart ? landPart.pct : 0, bldPct: bldPart ? bldPart.pct : 0,
      landSale: landPart ? landPart.sale : 0, bldSale: bldPart ? bldPart.sale : 0,
    };
  }

  /* 취득세 — 지방세법 제11조①·제13조의2① + 지방교육세 제151조① + 농어촌특별세법 제4조·제5조① */
  function isHouseKind(kind) {
    return ["아파트", "연립·다세대", "단독주택"].indexOf(String(kind || "")) >= 0;
  }
  function computeAcquisition(input) {
    const inp = input || {};
    const price = Math.max(0, Math.round(Number(inp.price) || 0));
    const kind = String(inp.kind || "");
    const house = isHouseKind(kind);
    const jimok = String(inp.jimok || "").trim();
    let acqRate = 0, eduRate = 0, ruralRate = 0, farm = false, surcharge = false;
    const houseCount = Math.max(1, Number(inp.houseCount) || 1);
    const adjusted = !!inp.adjusted;
    const over85 = !!inp.over85;
    if (house) {
      if (houseCount >= 3) { acqRate = adjusted ? 12 : 8; surcharge = true; }
      else if (houseCount === 2 && adjusted) { acqRate = 8; surcharge = true; }
      else {
        const eok = price / 1e8;
        if (eok <= 6) acqRate = 1;
        else if (eok <= 9) acqRate = Math.round((eok * 2 / 3 - 3) * 10000) / 10000;
        else acqRate = 3;
      }
      eduRate = surcharge ? 0.4 : Math.round(acqRate * 0.1 * 10000) / 10000;
      if (over85) ruralRate = acqRate >= 12 ? 1.0 : (acqRate >= 8 ? 0.6 : 0.2);
      else ruralRate = 0;
    } else {
      farm = ["전", "답", "과"].indexOf(jimok) >= 0;
      acqRate = farm ? 3 : 4;
      eduRate = Math.round((acqRate - 2) * 0.2 * 10000) / 10000;
      ruralRate = 0.2;
    }
    acqRate = Math.round(acqRate * 10000) / 10000;
    const acqTax = Math.floor(price * acqRate / 100);
    const eduTax = Math.floor(price * eduRate / 100);
    const ruralTax = Math.floor(price * ruralRate / 100);
    return {
      price: price, kind: kind, house: house, jimok: jimok, farm: farm, surcharge: surcharge,
      houseCount: houseCount, adjusted: adjusted, over85: over85,
      acqRate: acqRate, eduRate: eduRate, ruralRate: ruralRate,
      acqTax: acqTax, eduTax: eduTax, ruralTax: ruralTax, totalTax: acqTax + eduTax + ruralTax,
    };
  }

  /* 등기부 갑구 OCR 요약 → 소유자 행(지분·등기원인·등기접수일·거래가액) */
  function ownersFromRegistry(summary) {
    if (!summary) return [];
    let arr = Array.isArray(summary.owners) ? summary.owners.filter(o => o && (o.name || o.share || o.changed_at)) : [];
    if (!arr.length && summary.owner && (summary.owner.name || summary.owner.changed_at)) arr = [summary.owner];
    if (!arr.length) return [];
    return arr.map(o => ({
      name: String(o.name || ""),
      share: String(o.share || ""),
      cause: String(o.cause || ""),
      acquireDate: String(o.changed_at || o.cause_date || "").slice(0, 10),
      acquisitionCost: (o.price ? String(o.price) : ""),
      expense: "",
      /* [2027.01.01.5] .71 — 토지·건물 양쪽에 같은 사람인지 맞추는 주민번호 앞 6자리(마스킹된 등기부 값) */
      idNo: String(o.idNo || o.id_no || o.id_prefix || ""),
    }));
  }

  return {
    todayIso, parseWon, fmtWon, parseShare, normalizeShares, parseDate, monthsBetween, yearsBetween,
    ltcgRate, bracketOf, incomeTax, computeTransfer, computeTransferSplit, isHouseKind, computeAcquisition, ownersFromRegistry,
    surchargePctFor, longResidentApplies, applyAggregatedTransferTax, groupTransferRows,
    BASIC_DEDUCTION, LONG_RESIDENT_BASIC, LONG_RESIDENT_MAX_SALE, BRACKETS,
  };
})();

/* ── 세금 계산 팝업 UI ─────────────────────────────────────────────── */
const taxState = {
  key: "", tab: "transfer", propKind: "", jimok: "",
  saleInput: "", saleDate: "", landPct: "", bldPct: "", owners: [],
  /* [2027.01.01.5] .71 — 2027년 양도세 개정 반영용: 양도 당시 주택 수·조정대상지역·1세대 1주택 거주연수 */
  trHouseCount: "1", trAdjusted: false, trResideYears: "",
  acqInput: "", acqKind: "", acqCount: "1", acqAdjusted: false, acqOver85: false,
  /* [2026.12.29.6] 토지·건물 등기부 2슬롯: regSplit=분리 계산, regSame=취득일·가액 같아 일괄 1건 */
  regSplit: false, regSame: false,
  /* [2027.01.01.7] .73 1·2번 — 섹션 접기/펼치기 상태(기본: 소유자 목록 열림 · 산출 근거 닫힘 · 산출 항목 열림)
     [2027.01.01.8] .74 10번 — 등기부 정보 · 첨부 아코디언 추가(기본 열림) */
  acc: { owner: true, grounds: false, table: true, registry: true },
};
const TAX_ACC_DEFAULTS = { owner: true, grounds: false, table: true, registry: true };
function taxAccIsOpen(key) {
  if (!taxState.acc) taxState.acc = Object.assign({}, TAX_ACC_DEFAULTS);
  return (key in taxState.acc) ? !!taxState.acc[key] : (TAX_ACC_DEFAULTS[key] !== false);
}
/* 세금 팝업 공통 접기/펼치기 섹션 — 초록 박스 등은 본문에 그대로 두고 기본만 접는다 */
function taxAccWrapHtml(key, titleHtml, bodyHtml, sumHtml) {
  const open = taxAccIsOpen(key);
  return `<details class="tax-acc" data-taxacc="${escapeHtml(key)}" id="taxAcc-${escapeHtml(key)}"${open ? " open" : ""}>` +
    `<summary class="tax-acc-head"><span class="tax-acc-caret" aria-hidden="true">▸</span><span class="tax-acc-ttl">${titleHtml}</span>${sumHtml ? `<span class="tax-acc-sum">${sumHtml}</span>` : ""}</summary>` +
    `<div class="tax-acc-body">${bodyHtml}</div></details>`;
}
/* 정리된 섹션의 열림/닫힘을 taxState.acc 에 기억(문서 위임 클릭 — 내부 재렌더에도 유지) */
document.addEventListener("click", (e) => {
  const sm = (e.target && e.target.closest) ? e.target.closest("details.tax-acc > summary") : null;
  if (!sm) return;
  const d = sm.parentElement;
  const key = (d && d.dataset) ? d.dataset.taxacc : "";
  if (!key) return;
  setTimeout(() => { if (!taxState.acc) taxState.acc = {}; taxState.acc[key] = !!d.open; }, 0);
});
/* [2027.01.02.1] .88 8번 — `산출 항목` 아코디언 바로 아래 중복 요약 바(taxCompactSummaryHtml) 삭제(위 입력칸·아래 `= 총 납부예상세액`과 중복) */

function taxKindOptions(sel) {
  const kinds = ["아파트", "연립·다세대", "단독주택", "오피스텔", "상업·업무", "토지", "공장·창고"];
  return kinds.map(k => `<option value="${escapeHtml(k)}"${k === sel ? " selected" : ""}>${escapeHtml(k)}</option>`).join("");
}
function taxCauseOptions(sel) {
  const cs = ["", "매매", "증여", "상속", "신축", "기타"];
  return cs.map(c => `<option value="${escapeHtml(c)}"${c === (sel || "") ? " selected" : ""}>${escapeHtml(c || "선택")}</option>`).join("");
}
function taxSaleDefault(p) {
  const v = (p && p.valuation) || {};
  const n = Number(v.est_total) || 0;
  return n > 0 ? (window.BibiShared && window.BibiShared.fmtEokShort ? window.BibiShared.fmtEokShort(n) : `${fmtDecimalComma(n / 100000000, 1)}억`) : "";
}
function initTaxState(p) {
  taxState.key = (p && (p.pnu || p.jibun)) || "";
  taxState.propKind = String((p && p.propKind) || "");
  taxState.jimok = String((p && p.jimok) || "");
  taxState.saleInput = taxSaleDefault(p);
  taxState.saleDate = TaxCalc.todayIso();
  const sp = (p && p.valuation && p.valuation.split) || null;
  const lp = sp ? Number(sp.land_share_pct) : 0;
  const bp = sp ? Number(sp.bld_share_pct) : 0;
  if (lp > 0) { taxState.landPct = String(Number(lp.toFixed(1))); taxState.bldPct = String(Number((bp || (100 - lp)).toFixed(1))); }
  else if (taxState.propKind === "토지") { taxState.landPct = "100"; taxState.bldPct = "0"; }
  else { taxState.landPct = ""; taxState.bldPct = ""; }
  const _slots0 = (typeof loadMapRegistrySlots === "function") ? loadMapRegistrySlots(p) : { land: null, building: null };
  const _hasReg = !!(_slots0.land || _slots0.building);
  taxState.regSplit = false;
  taxState.regSame = false;
  taxState.acc = Object.assign({}, TAX_ACC_DEFAULTS);
  taxState.owners = _hasReg ? [] : [{ name: "", share: "100%", cause: "", acquireDate: "", acquisitionCost: "", expense: "" }];
  if (_hasReg && typeof taxApplyRegistryOwners === "function") taxApplyRegistryOwners(p);
  if (!(taxState.owners || []).length) taxState.owners = [{ name: "", share: "100%", cause: "", acquireDate: "", acquisitionCost: "", expense: "" }];
  taxState.acqInput = taxSaleDefault(p);
  taxState.acqKind = taxState.propKind || "상업·업무";
  taxState.acqCount = "1";
  taxState.acqAdjusted = false;
  taxState.acqOver85 = (Number(p && p.valuation && p.valuation.target_area) || 0) > 85;
  /* [2027.01.01.5] .71 — 2027년 양도세 개정 입력값 기본값 + 취득가액 자동 추정용 공시지가 이력 */
  taxState.trHouseCount = "1";
  taxState.trAdjusted = false;
  taxState.trResideYears = "";
  taxState.trend = Array.isArray(p && p.trend) ? p.trend.slice() : [];
  taxState.trendLabels = Array.isArray(p && p.trendLabels) ? p.trendLabels.slice() : [];
  taxState.landAreaM2 = Number(p && (p.landSqm || (p.valuation && p.valuation.land_area_m2) || (p.plan && p.plan.area))) || 0;
  taxState.officialWonPerM2 = Number(p && (p.officialWon || (p.valuation && p.valuation.official_won))) || 0;
}

/* ══ [2027.01.01.8] .74 10번 — 등기부 관련 항목(업로드·파싱 상태·요약·지분 안내)을 하나의 접힘 아코디언(`등기부 정보 · 첨부`)으로 ══
   · .73 의 taxAccWrapHtml 공통 아코디언 컴포넌트를 그대로 재사용(열림/닫힘 상태는 taxState.acc.registry 로 재렌더에도 유지) */
function taxRegNoteHtml(p, reg) {
  if (reg && taxState.regSplit) {
    return `<div class="tax-reg-note" id="taxRegNote">📄 등기부 2슬롯(토지·건물) — 취득일·취득가액이 달라 <b>토지분·건물분을 나눠 계산</b>합니다. 입력값은 수정할 수 있어요.</div>`;
  }
  if (reg && taxState.regSame) {
    return `<div class="tax-reg-note" id="taxRegNote">📄 등기부 2슬롯(토지·건물) — 취득일·거래가액이 같아 <b>일괄 1건</b>으로 계산했습니다. (수정 가능)</div>`;
  }
  if (reg) {
    return `<div class="tax-reg-note" id="taxRegNote">📄 등기부 갑구 OCR 자동 반영 — 소유자 ${(taxState.owners || []).length}명의 지분·등기원인·등기접수일·거래가액을 채웠습니다. (수정 가능)</div>`;
  }
  /* [2027.01.01.19] .85 9번 — 3줄짜리 등기부 자동 입력 안내를 1줄로 압축 */
  return `<div class="tax-reg-note" id="taxRegNote">📄 등기부 PDF를 올리면 소유자·지분·취득일이 자동으로 채워집니다.</div>`;
}
function taxRegAccordionHtml(p) {
  const reg = (typeof loadMapRegistry === "function") ? loadMapRegistry(p) : null;
  const sumTxt = reg ? ("첨부됨 · 소유자 " + ((taxState.owners || []).length || 0) + "명") : "미첨부";
  const body =
    registryQuickBarHtml(p, "taxReg", { label: "📄 등기부등본", sub: "갑구(소유자·지분·원인·접수일·거래가액) 자동 입력 · 토지·건물 최대 2개 · 서버 미저장" }) +
    taxRegNoteHtml(p, reg);
  return taxAccWrapHtml("registry", "📄 등기부 정보 · 첨부", body, escapeHtml(sumTxt));
}
function taxTransferFormHtml(p) {
  const assetBadge = (o) => {
    if (!o || !o.asset) return "";
    const lbl = o.asset === "land" ? "토지" : "건물";
    return `<span class="tax-asset-badge" style="display:inline-block;margin-right:4px;padding:1px 6px;border-radius:999px;font-size: var(--fs-badge);font-weight:800;border:1px solid var(--border,#cbd5e1);color:var(--ink-muted,#64748b);vertical-align:middle;">${lbl}</span>`;
  };
  const rows = (taxState.owners || []).map((o, i) => `
    <tr>
      <td>${assetBadge(o)}<input type="text" data-owner-idx="${i}" data-owner-field="name" value="${escapeHtml(o.name || "")}" placeholder="성명"></td>
      <td><input type="text" data-owner-idx="${i}" data-owner-field="share" value="${escapeHtml(o.share || "")}" placeholder="1/4"></td>
      <td><select data-owner-idx="${i}" data-owner-field="cause">${taxCauseOptions(o.cause)}</select></td>
      <td><input type="date" data-owner-idx="${i}" data-owner-field="acquireDate" value="${escapeHtml(String(o.acquireDate || "").slice(0, 10))}" autocomplete="off"></td>
      <td><input type="text" data-owner-idx="${i}" data-owner-field="acquisitionCost" value="${escapeHtml(o.acquisitionCost || "")}" placeholder="예: 1.3억"></td>
      <td><input type="text" data-owner-idx="${i}" data-owner-field="expense" value="${escapeHtml(o.expense || "")}" placeholder="0원"></td>
      <td><button type="button" class="tax-row-del" data-owner-del="${i}" aria-label="소유자 삭제" title="소유자 삭제">✕</button></td>
    </tr>`).join("");
  return `
    <div class="tax-field-grid">
      <label class="tax-field"><span>양도가액 <small>기본값: 현재 추정시세</small></span>
        <input type="text" data-tax-field="saleInput" value="${escapeHtml(taxState.saleInput || "")}" placeholder="예: 26억" autocomplete="off"></label>
      <label class="tax-field"><span>양도일</span>
        <input type="date" data-tax-field="saleDate" value="${escapeHtml(String(taxState.saleDate || TaxCalc.todayIso()).slice(0, 10))}" autocomplete="off"></label>
      <label class="tax-field"><span>토지 비율(%) <small>추정시세 분리 비중</small></span>
        <input type="number" step="0.1" min="0" max="100" data-tax-field="landPct" value="${escapeHtml(taxState.landPct || "")}" placeholder="예: 84.3"></label>
      <label class="tax-field"><span>건물 비율(%)</span>
        <input type="number" step="0.1" min="0" max="100" data-tax-field="bldPct" value="${escapeHtml(taxState.bldPct || "")}" placeholder="예: 15.7"></label>
    </div>
    ${TaxCalc.isHouseKind(taxState.propKind) ? `<div class="tax-house-rule" id="taxHouseRuleGrid">
      <!-- [2027.01.01.19] .85 6번 — 주택 수 · 조정대상지역 주택 · 1세대 1주택 거주 연수 체크박스를 한 줄에 정렬(안내는 아래 전체 폭) -->
      <label class="tax-field"><span>양도 당시 주택 수 <small>2027년 한시 완화</small></span>
        <select data-tax-field="trHouseCount">
          <option value="1"${String(taxState.trHouseCount || "1") === "1" ? " selected" : ""}>1주택</option>
          <option value="2"${String(taxState.trHouseCount) === "2" ? " selected" : ""}>2주택</option>
          <option value="3"${String(taxState.trHouseCount) === "3" ? " selected" : ""}>3주택 이상</option>
        </select></label>
      <label class="tax-check tax-house-adj"><input type="checkbox" data-tax-field="trAdjusted"${taxState.trAdjusted ? " checked" : ""}> 조정대상지역 주택</label>
      <label class="tax-field"><span>1세대 1주택 거주 연수 <small>거주 10년↑·양도가액 30억 이하</small></span>
        <input type="number" min="0" max="50" step="1" data-tax-field="trResideYears" value="${escapeHtml(String(taxState.trResideYears == null ? "" : taxState.trResideYears))}" placeholder="예: 10"></label>
      <div class="tax-reg-note">※ 2027-01-01 시행 소득세법 반영 — 제104조⑧ 다주택 중과 한시 완화(2027년 2주택 +5%p·3주택↑ +10%p / 2028년 +10%p·+15%p / 2029년 원복), 제95조② 중과 대상 장특공제 배제, 제103조① 단서 장기거주 기본공제 2,500만원.</div>
    </div>` : ""}
    ${taxAccWrapHtml("owner", "소유자 목록", `
      <div class="tax-owner-head"><strong>소유자별 취득 정보</strong><span class="tax-owner-note">공동소유 1~6명 · 1/4 · 25% · 0.25 모두 인식 · 필요경비는 1인분 기준</span></div>
      <div class="tax-owner-scroll">
        <table class="tax-owner-table">
          <thead><tr><th>소유자</th><th>지분</th><th>등기원인</th><th>등기접수일(취득일)</th><th>취득가액</th><th>필요경비</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <button type="button" class="btn btn-outline tax-owner-add" id="btnTaxOwnerAdd"${(taxState.owners || []).length >= 6 ? " disabled" : ""}>＋ 소유자 추가</button>`, `${(taxState.owners || []).length}명`)}
    <div id="taxResult"></div>
  `;
}

function taxAcqFormHtml() {
  const k = taxState.acqKind || "상업·업무";
  const isHouse = TaxCalc.isHouseKind(k);
  return `
    <div class="tax-field-grid">
      <label class="tax-field"><span>취득가액 <small>기본값: 현재 추정시세</small></span>
        <input type="text" data-tax-field="acqInput" value="${escapeHtml(taxState.acqInput || "")}" placeholder="예: 16.9억" autocomplete="off"></label>
      <label class="tax-field"><span>부동산 유형 <small>현재 필지 유형 자동 반영</small></span>
        <select data-tax-field="acqKind">${taxKindOptions(k)}</select></label>
      <label class="tax-field"><span>주택 수 <small>주택일 때</small></span>
        <select data-tax-field="acqCount">
          <option value="1"${taxState.acqCount === "1" ? " selected" : ""}>1주택</option>
          <option value="2"${taxState.acqCount === "2" ? " selected" : ""}>2주택</option>
          <option value="3"${taxState.acqCount === "3" ? " selected" : ""}>3주택 이상</option>
        </select></label>
      <label class="tax-check"><input type="checkbox" data-tax-field="acqAdjusted"${taxState.acqAdjusted ? " checked" : ""}> 조정대상지역</label>
      <label class="tax-check"><input type="checkbox" data-tax-field="acqOver85"${taxState.acqOver85 ? " checked" : ""}> 전용 85㎡ 초과 (주택 농어촌특별세)</label>
    </div>
    ${isHouse ? "" : `<div class="tax-reg-note">🏬 주택 외 부동산은 유상취득 표준세율 4%${["전", "답", "과"].indexOf(taxState.jimok) >= 0 ? " 대신 지목이 농지(전·답·과)여서 3%" : ""}가 적용됩니다.</div>`}
    <div id="taxResult"></div>
  `;
}

function taxSyncFromDom() {
  const root = document.getElementById("taxModalBody");
  if (!root) return;
  root.querySelectorAll("[data-tax-field]").forEach(el => {
    const f = el.dataset.taxField;
    taxState[f] = el.type === "checkbox" ? !!el.checked : el.value;
  });
  root.querySelectorAll("[data-owner-idx]").forEach(el => {
    const i = Number(el.dataset.ownerIdx), f = el.dataset.ownerField;
    if (taxState.owners[i]) taxState.owners[i][f] = el.value;
  });
}

function taxUpdateResults() {
  const box = document.getElementById("taxResult");
  if (!box) return;
  taxSyncFromDom();
  if (taxState.tab === "acq") { box.innerHTML = taxAcqResultHtml(); return; }
  box.innerHTML = taxTransferResultHtmlSafe();
}

/* [2026.12.30.4] .39 — 양도세 계산 결과 객체(팝업 표시·분석 창 반영 공용) */
/* [2027.01.01.7] .73 3번 — 자동 취득가액·자동 필요경비(개산공제) 공통 헬퍼
   · 필요경비 자동 추정은 매도 정산과 같은 단일 출처 DeckCalc.estimateSellExpense 를 쓴다(취득세+중개보수+등기비). */
function taxEstimateSellExpense(costWon) {
  const dc = (typeof window !== "undefined" && window.DeckCalc && typeof window.DeckCalc.estimateSellExpense === "function") ? window.DeckCalc : null;
  const costMan = Math.round((Number(costWon) || 0) / 10000);
  if (!dc || !(costMan > 0)) return null;
  try { return dc.estimateSellExpense(costMan, { propKind: taxState.propKind || "", jimok: taxState.jimok || "" }); } catch (e) { return null; }
}
/* [2027.01.01.5] .71 — 취득가액 미입력(0원) 소유자 → 공시지가 이력으로 자동 추정(공통 헬퍼 BibiShared.acqValueEstimate)
     · 증여·상속: 취득일 공시지가 × 대지면적 × 지분 / 매매·보존·기타: 환산취득가액
     · 사용자가 입력한 취득가액(원 > 0)은 그대로 최우선(손대지 않음)
   [2027.01.01.7] .73 3번 — 자동 추정값에는 isAuto 출처 플래그를 두어 '직접 입력'으로 굳지 않게 한다.
     · isAuto === true 이거나 빈칸이면 매 호출마다 현재 양도가액 기준으로 다시 산출(매도가 변경 → 즉시 재산출)
     · 사용자가 실제로 타이핑한 값(isAuto === false 또는 isAuto 미지정 + 원 > 0)만 '직접 입력'으로 유지
     · 필요경비도 같은 방식으로 행의 취득가액 기준 자동 추정(expAuto) — 취득가액이 바뀌면 함께 재계산 */
function taxApplyAutoAcq(owners, partSaleMan, saleDate) {
  const estFn = (typeof window !== "undefined" && window.BibiShared && typeof window.BibiShared.acqValueEstimate === "function") ? window.BibiShared.acqValueEstimate : null;
  const norm = TaxCalc.normalizeShares(owners || []);
  return norm.map(o => {
    const rawCost = TaxCalc.parseWon(o.acquisitionCost);
    const costIsUser = (o.isAuto === false) || (rawCost > 0 && o.isAuto !== true);
    let costWon = rawCost, acqEst = { mode: "user", label: "직접 입력", note: "" }, isAuto = false;
    if (!costIsUser) {
      if (!estFn) {
        costWon = 0; acqEst = { mode: "unknown", label: "취득가액 미확인", note: "취득가액을 직접 입력하세요." }; isAuto = true;
      } else {
        const est = estFn({
          /* saleMan·costMan 모두 만원 단위 — partSaleMan(원)을 만원으로 환산해 넘긴다 */
          acqMan: 0, saleMan: Math.round((Number(partSaleMan) || 0) * (Number(o.shareFrac) || 0) / 10000), cause: o.cause || "",
          acquireDate: o.acquireDate || "", saleDate: saleDate || "",
          trend: taxState.trend || [], trendLabels: taxState.trendLabels || [],
          areaM2: taxState.landAreaM2 || 0, shareFrac: Number(o.shareFrac) || 0,
        });
        costWon = Math.round((Number(est.costMan) || 0) * 10000); acqEst = est; isAuto = true;
      }
    }
    const rawExp = TaxCalc.parseWon(o.expense);
    const expIsUser = (o.expAuto === false) || (rawExp > 0 && o.expAuto !== true);
    let expWon = rawExp, expAuto = false, expEst = null;
    if (!expIsUser) {
      const ex = taxEstimateSellExpense(costWon);
      if (ex && ex.ok) { expWon = Math.round(ex.totalMan * 10000); expAuto = true; expEst = ex; }
      else expWon = 0;
    }
    return Object.assign({}, o, { acquisitionCost: costWon, acqEst: acqEst, isAuto: isAuto, expense: expWon, expAuto: expAuto, expEst: expEst });
  });
}
function taxComputeTransferResult() {
  const ownersInput = (taxState.owners || []).map(o => ({
    name: o.name || "", share: o.share, cause: o.cause, acquireDate: o.acquireDate,
    acquisitionCost: TaxCalc.parseWon(o.acquisitionCost), expense: TaxCalc.parseWon(o.expense),
    asset: o.asset || "", idNo: o.idNo || "",
    /* [2027.01.01.7] .73 3번 — 자동 추정 출처 플래그 전달(자동값은 매도가 변경 시 재산출) */
    isAuto: o.isAuto, expAuto: o.expAuto,
  }));
  const bOwners0 = ownersInput.filter(o => o.asset === "building");
  const lOwners0 = ownersInput.filter(o => o.asset === "land");
  const useSplit = !!(taxState.regSplit && bOwners0.length && lOwners0.length);
  const isHouseKind0 = ["아파트", "연립·다세대", "단독주택"].indexOf(taxState.propKind) >= 0;
  /* [2027.01.01.5] .71 — 2027년 양도세 개정 입력값(주택 수·조정대상지역·1세대 1주택 거주연수) */
  const ruleOpts = {
    houseCount: Math.max(1, Number(taxState.trHouseCount) || 1),
    adjusted: isHouseKind0 ? !!taxState.trAdjusted : false,
    resideYears: Math.max(0, Number(taxState.trResideYears) || 0),
  };
  const totalSaleWon = TaxCalc.parseWon(taxState.saleInput);
  let res;
  if (useSplit) {
    const bPct0 = Math.max(0, Number(taxState.bldPct) || 0), lPct0 = Math.max(0, Number(taxState.landPct) || 0);
    const pSum0 = bPct0 + lPct0;
    const bPctN = pSum0 > 0 ? bPct0 / pSum0 * 100 : 50, lPctN = pSum0 > 0 ? lPct0 / pSum0 * 100 : 50;
    const bOwners = taxApplyAutoAcq(bOwners0, Math.round(totalSaleWon * bPctN / 100), taxState.saleDate);
    const lOwners = taxApplyAutoAcq(lOwners0, Math.round(totalSaleWon * lPctN / 100), taxState.saleDate);
    res = TaxCalc.computeTransferSplit({
      salePrice: totalSaleWon, saleDate: taxState.saleDate,
      isHouse: isHouseKind0,
      houseCount: ruleOpts.houseCount, adjusted: ruleOpts.adjusted, resideYears: ruleOpts.resideYears,
      parts: [
        { key: "building", label: "건물", pct: Number(taxState.bldPct) || 0, owners: bOwners },
        { key: "land", label: "토지", pct: Number(taxState.landPct) || 0, owners: lOwners },
      ],
    });
  } else {
    const ownersIn = taxApplyAutoAcq(ownersInput, totalSaleWon, taxState.saleDate);
    res = TaxCalc.computeTransfer({
      salePrice: totalSaleWon, saleDate: taxState.saleDate,
      landPct: taxState.landPct, bldPct: taxState.bldPct, owners: ownersIn,
      isHouse: isHouseKind0,
      houseCount: ruleOpts.houseCount, adjusted: ruleOpts.adjusted, resideYears: ruleOpts.resideYears,
    });
  }
  res._saleInput = taxState.saleInput || "";
  return res;
}
function taxTransferResultHtmlSafe() {
  const res = taxComputeTransferResult();
  const multi = res.rows.length > 1;
  const cell = v => `<td class="num">${escapeHtml(TaxCalc.fmtWon(v))}</td>`;
  const head = res.rows.map((r, i) => `<th>${escapeHtml(r.name || `소유자 ${i + 1}`)}${r.assetLabel ? `<br><small>${escapeHtml(r.assetLabel)}분</small>` : ""}<br><small>지분 ${escapeHtml(r.sharePct.toFixed(2).replace(/\.?0+$/, ""))}%</small></th>`).join("");
  const row = (label, cellFn, cls) => {
    const tds = res.rows.map(r => cellFn(r)).join("");
    let totalCell = "";
    if (multi) totalCell = cellFn({ __total: true, __field: null }).replace('class="num"', 'class="num tax-total-col"');
    return `<tr class="${cls || ""}"><th>${label}</th>${tds}${totalCell}</tr>`;
  };
  const val = (r, k) => (r.__total ? res.totals[k] : r[k]);
  const rowsHtml = [
    row("양도가액", r => cell(val(r, "sale"))),
    row("− 취득가액", r => (r.__total ? cell(res.totals.cost) : `<td class="num">${escapeHtml(TaxCalc.fmtWon(r.cost))}<br><small>${escapeHtml((r.acqEst && r.acqEst.label) || "직접 입력")}</small></td>`)),
    row("− 필요경비", r => (r.__total ? cell(res.totals.expense) : `<td class="num">${escapeHtml(TaxCalc.fmtWon(r.expense))}${r.expAuto ? `<br><small>자동 추정</small>` : (r.expense > 0 ? `<br><small>직접 입력</small>` : "")}</td>`)),
    row("= 양도차익", r => cell(val(r, "gain")), "sub"),
    row("− 장기보유특별공제", r => (r.__total
      ? cell(res.totals.ltcg)
      : `<td class="num">${escapeHtml(TaxCalc.fmtWon(r.ltcg))}<br><small>${r.ltcgExcluded ? "중과 대상 — 장특공제 배제" : (r.hasDate ? `보유 ${r.years}년·${r.ltcgRate}%` : "취득일 입력 시 자동 계산")}</small></td>`)),
    row("= 양도소득금액", r => cell(val(r, "income")), "sub"),
    row("− 기본공제", r => (r.__total ? cell(res.totals.basic) : `<td class="num">${escapeHtml(TaxCalc.fmtWon(r.basic))}<br><small>${r.aggregated ? ("합산 안분" + (r.longResident ? " · 장기거주" : "")) : (r.longResident ? "2,500만원 장기거주" : "250만원 인별")}</small></td>`)),
    row("= 과세표준", r => (r.__total ? cell(res.totals.taxable) : (r.aggregated
      ? `<td class="num">${escapeHtml(TaxCalc.fmtWon(r.taxable))}<br><small>합산 안분${r.aggNegOffset ? " · 적자 상계" : ""}</small></td>`
      : cell(val(r, "taxable")))), "sub"),
    row("× 세율(누진공제)", r => (r.__total
      ? `<td class="num">—</td>`
      : (r.shortTermRate
        ? `<td class="num">${r.shortTermRate}%<br><small>보유 ${r.years}년 미만 단기세율</small></td>`
        : `<td class="num">${r.taxRate}%<br><small>${r.aggregated ? `합산과세 ${r.aggCount}건 기준` : (r.taxDeduction ? "" : "기본세율")}${r.taxDeduction ? `${r.aggregated ? " · " : ""}누진공제 ${Math.round(r.taxDeduction / 10000).toLocaleString()}만원` : ""}${r.surchargePct ? ` · 중과 +${r.surchargePct}%p` : ""}</small></td>`))),
    row("= 산출세액 (국세)", r => (r.__total ? cell(res.totals.tax) : (r.aggregated
      ? `<td class="num">${escapeHtml(TaxCalc.fmtWon(r.tax))}<br><small>합산 안분</small></td>`
      : cell(val(r, "tax")))), "sub"),
    row("+ 지방소득세 (10%)", r => cell(val(r, "localTax"))),
    row("= 총 납부예상세액", r => cell(val(r, "totalTax")), "total"),
  ].join("");
  const badgeList = res.rows.map((r, i) => {
    if (r.cause === "증여" && r.carryover) {
      return `<div class="tax-badge warn">⚠ ${escapeHtml(r.name || `소유자 ${i + 1}`)} — 증여 후 10년 미만 <b>이월과세 대상</b><br>10년 이내 배우자·직계존비속 증여는 증여자의 취득가액·취득일 기준으로 계산해야 합니다. (소득세법 제97조의2①)</div>`;
    }
    if (r.cause === "증여") {
      return `<div class="tax-badge ok">✓ ${escapeHtml(r.name || `소유자 ${i + 1}`)} — 증여 후 10년 경과 · 이월과세 아님 (보유 ${r.years}년 · 장특 ${r.ltcgRate}%)</div>`;
    }
    return "";
  }).filter(Boolean);
  /* [2027.01.01.5] .71 — 취득가액 자동 추정 방식 공시지가·환산취득가액·미확인을 계산표에 명시 */
  const acqBadgeList = res.rows.map((r, i) => {
    const est = r.acqEst;
    if (!est || est.mode === "user") return "";
    const nm = escapeHtml(r.name || `소유자 ${i + 1}`);
    if (est.mode === "gongsi") return `<div class="tax-badge ok tax-acq-badge" data-acq-mode="gongsi">✓ ${nm} 취득가액 자동 추정(공시지가) — ${escapeHtml(est.note || "")}<br>${escapeHtml(est.basisText || "")} = <b>${escapeHtml(TaxCalc.fmtWon(Math.round((Number(est.costMan) || 0) * 10000)))}</b></div>`;
    if (est.mode === "hwanSan") return `<div class="tax-badge ok tax-acq-badge" data-acq-mode="hwanSan">✓ ${nm} 취득가액 자동 산출(환산취득가액) — ${escapeHtml(est.note || "")}<br>${escapeHtml(est.basisText || "")} = <b>${escapeHtml(TaxCalc.fmtWon(Math.round((Number(est.costMan) || 0) * 10000)))}</b></div>`;
    return `<div class="tax-badge warn tax-acq-badge" data-acq-mode="unknown">⚠ ${nm} 취득가액 미확인 — ${escapeHtml(est.note || "취득가액을 직접 입력하세요.")}</div>`;
  }).filter(Boolean);
  const acqModeLine = (function () {
    const modes = res.rows.map(r => (r.acqEst && r.acqEst.mode) || "user").filter((v, i, a) => a.indexOf(v) === i);
    if (!modes.length) return "";
    const names = { user: "직접 입력·등기 거래가액", gongsi: "증여·상속일 공시지가 추정", hwanSan: "환산취득가액", unknown: "미확인" };
    return `<div class="tax-ratio-line" id="taxAcqModeLine">취득가액 산출 방식 — ${modes.map(m => names[m] || m).join(" · ")}</div>`;
  })();
  /* [2027.01.01.7] .73 3번 — 합산과세 그룹별로 합산 결과(양도소득금액 합계 → 기본공제 → 과세표준 → 산출세액)를 근거에 명시 */
  const ruleBadges = (function () {
    const out = [];
    if (res.surchargePct > 0) {
      const y = String(res.saleDate || "").slice(0, 4);
      out.push(`<div class="tax-badge warn" id="taxSurchargeBadge">⚠ 조정대상지역 다주택 중과 — ${escapeHtml(y)}년 양도 한시 세율 <b>기본세율 +${res.surchargePct}%p</b> (${escapeHtml(String(res.houseCount))}주택) · 장기보유특별공제 배제 (소득세법 제104조⑧·제95조②)</div>`);
    }
    if (res.longResident) out.push(`<div class="tax-badge ok" id="taxLongResidentBadge">✓ 1세대 1주택 장기거주(거주 10년 이상·양도가액 30억원 이하) — 양도소득 기본공제 <b>연 2,500만원</b> (소득세법 제103조① 단서)</div>`);
    if (res.aggregated) {
      let aggDetail = "";
      try {
        TaxCalc.groupTransferRows(res.rows).forEach(g => {
          if (g.length <= 1) return;
          const r0 = g[0];
          const nm = escapeHtml(r0.name || "같은 사람");
          const partsTxt = g.map(r => `${escapeHtml(r.assetLabel ? r.assetLabel + "분" : "소득")} ${escapeHtml(TaxCalc.fmtWon(r.income))}`).join(" + ");
          aggDetail += `<br>· <b>${nm} 합산과세</b> — ${partsTxt} = 양도소득금액 <b>${escapeHtml(TaxCalc.fmtWon(r0.aggGroupIncome))}</b> − 기본공제 ${escapeHtml(TaxCalc.fmtWon(r0.aggGroupBasic))} = 과세표준 <b>${escapeHtml(TaxCalc.fmtWon(r0.aggGroupTaxable))}</b> → 산출세액 <b>${escapeHtml(TaxCalc.fmtWon(r0.aggGroupTax))}</b>${r0.aggNegOffset ? " (적자 소득은 합산 소득에서 상계)" : ""} · 열마다 표시한 과세표준·세액은 양도소득금액 비율로 안분한 금액`;
        });
      } catch (e) {}
      out.push(`<div class="tax-badge ok" id="taxAggBadge">✓ 같은 사람의 토지분·건물분 양도소득금액을 합산해 <b>기본공제 1회·누진세율 1회</b>로 계산했습니다 (동일 과세연도 합산과세)${aggDetail}</div>`);
    }
    return out.join("");
  })();
  const ratioLine = (res.landPct > 0 || res.bldPct > 0)
    ? `<div class="tax-ratio-line">토지·건물 안분 — 토지 ${escapeHtml(String(Number(res.landPct).toFixed(1).replace(/\.?0+$/, "")))}% ${escapeHtml(TaxCalc.fmtWon(res.landSale))} · 건물 ${escapeHtml(String(Number(res.bldPct).toFixed(1).replace(/\.?0+$/, "")))}% ${escapeHtml(TaxCalc.fmtWon(res.bldSale))}</div>`
    : "";
  const splitTip = res.split
    ? helpTipHtml(`<span class="vh-title">토지·건물 분리 계산</span><span class="vh-row">· 「소득세법」 제100조 제2항</span><span class="vh-row">· 토지와 건물의 양도차익은 각각의 취득가액·기준시가 비율로 안분해 계산합니다.</span><span class="vh-row">· 위 금액은 토지분·건물분을 각자의 보유기간(장기보유특별공제·세율)과 취득가액으로 나눠 계산해 합산한 참고용 금액입니다.</span>`, "토지·건물 분리 계산 안내 보기")
    : "";
  const splitLine = res.split
    ? `<div class="tax-ratio-line" id="taxSplitLine">${res.parts.map(pt => `${escapeHtml(pt.label)}분 ${escapeHtml(String(Number(pt.pct).toFixed(1).replace(/\.?0+$/, "")))}% (양도 ${escapeHtml(TaxCalc.fmtWon(pt.sale))}) — 총 납부예상세액 <b>${escapeHtml(TaxCalc.fmtWon(pt.totalTax))}</b>`).join(" · ")} · 합계 <b>${escapeHtml(TaxCalc.fmtWon(res.totals.totalTax))}</b></div>`
    : (taxState.regSame ? `<div class="tax-reg-note" id="taxSameNote">※ 토지·건물 등기부의 취득일·거래가액이 같아 일괄 1건으로 계산했어요.</div>` : "");
  if (!(res.salePrice > 0)) {
    return `<div class="tax-empty">양도가액을 입력하면 산출표가 표시됩니다. (예: 26억)</div>`;
  }
  /* ══ [2027.01.01.8] .74 12번 — 초록 산출 근거 12개 박스 → `공통 1박스 + 소유자별 1박스`(총 5박스 안팎)로 묶고,
     각 박스 안은 긴 한 줄이 아니라 항목별 줄바꿈(이름 볼드 헤더 → 취득가액 / 공시지가 추정 / 보유·장특 / 이월과세 여부)으로 정리.
     초록 톤(.tax-badge.ok) · 접힘 기본 상태(TAX_ACC_DEFAULTS.grounds=false) 유지 ══ */
  const tgLine = (k, vHtml) => `<div class="tg-line"><span class="tg-k">${escapeHtml(k)}</span><span class="tg-v">${vHtml}</span></div>`;
  const taxGroundOwnerBoxHtml = (r, i) => {
    const nm = escapeHtml(r.name || `소유자 ${i + 1}`);
    const sharePctTxt = escapeHtml(String(Number(r.sharePct).toFixed(2).replace(/\.?0+$/, "")));
    const est = r.acqEst || { mode: "user", label: "직접 입력" };
    let acqTxt, acqModeTxt;
    if (est.mode === "gongsi") {
      acqTxt = `${escapeHtml(TaxCalc.fmtWon(r.cost))} <small>(${escapeHtml(est.label || "공시지가 추정")})</small>`;
      acqModeTxt = `<b>취득가액 자동 추정(공시지가)</b> — ${escapeHtml(est.note || "")}<br>${escapeHtml(est.basisText || "")} = <b>${escapeHtml(TaxCalc.fmtWon(Math.round((Number(est.costMan) || 0) * 10000)))}</b>`;
    } else if (est.mode === "hwanSan") {
      acqTxt = `${escapeHtml(TaxCalc.fmtWon(r.cost))} <small>(${escapeHtml(est.label || "환산취득가액")})</small>`;
      acqModeTxt = `<b>취득가액 자동 산출(환산취득가액)</b> — ${escapeHtml(est.note || "")}<br>${escapeHtml(est.basisText || "")} = <b>${escapeHtml(TaxCalc.fmtWon(Math.round((Number(est.costMan) || 0) * 10000)))}</b>`;
    } else if (est.mode === "unknown") {
      acqTxt = `<small>취득가액 미확인 — 직접 입력 필요</small>`;
      acqModeTxt = `취득가액 미확인 — ${escapeHtml(est.note || "취득가액을 직접 입력하세요.")}`;
    } else {
      acqTxt = `${escapeHtml(TaxCalc.fmtWon(r.cost))} <small>(직접 입력·등기 거래가액)</small>`;
      acqModeTxt = "해당 없음 — 직접 입력·등기 거래가액";
    }
    let holdTxt;
    if (!r.hasDate) holdTxt = "취득일 입력 시 자동 계산";
    else if (Number(r.shortTermRate) > 0) holdTxt = `보유 ${r.years}년 — 단기세율 ${r.shortTermRate}% 적용`;
    else holdTxt = `보유 ${r.years}년 · 장기보유특별공제 ${r.ltcgRate}%` + (r.ltcgExcluded ? " (중과 대상 — 장특공제 배제)" : "");
    let carryTxt;
    if (r.cause === "증여" && r.carryover) carryTxt = `증여 후 10년 미만 — <b>이월과세 대상</b> (남은 기간 약 ${r.carryoverLeft}년 · 소득세법 제97조의2①)`;
    else if (r.cause === "증여") carryTxt = `증여 후 10년 경과 — 이월과세 아님 (보유 ${r.years}년 · 장특 ${r.ltcgRate}%)`;
    else carryTxt = "해당 없음" + (r.cause ? ` (취득원인: ${escapeHtml(r.cause)})` : "");
    return `<div class="tax-badge ok tax-ground-box tax-acq-badge" data-ground="owner" data-acq-mode="${escapeHtml(est.mode || "user")}" data-owner-idx="${i}">` +
      `<div class="tg-h"><b>${nm}</b> <small>${escapeHtml(r.assetLabel ? r.assetLabel + "분" : "소유")} · 지분 ${sharePctTxt}%</small></div>` +
      tgLine("취득가액", acqTxt) + tgLine("공시지가 추정", acqModeTxt) + tgLine("보유·장특", escapeHtml(holdTxt)) + tgLine("이월과세", carryTxt) +
      `</div>`;
  };
  const commonGroundLines = [ratioLine, splitLine, acqModeLine, splitTip, ruleBadges].filter(Boolean).join("");
  const commonBoxHtml = commonGroundLines ? `<div class="tax-badge ok tax-ground-box" data-ground="common"><div class="tg-h"><b>공통 기준</b> <small>양도가액 안분 · 취득가액 산출 방식 · 세율 규칙</small></div>${commonGroundLines}</div>` : "";
  const ownerBoxesHtml = res.rows.map(taxGroundOwnerBoxHtml).join("");
  const nGrounds = (commonBoxHtml ? 1 : 0) + res.rows.length;
  const groundsHtml = taxAccWrapHtml("grounds", `산출 근거 ${nGrounds}건 보기`, commonBoxHtml + ownerBoxesHtml, "");
  const tableHtml = `
    <div class="tax-table-scroll">
      <table class="tax-table${multi ? " tax-multi" : ""}" id="taxTransferTable">
        <thead><tr><th aria-label="항목"></th>${head}${multi ? "<th class=\"tax-total-col\">합계</th>" : ""}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="tax-after" id="taxAfterBox">
      <div><span>세후 실수령액</span><small>양도가액 − 총 납부예상세액</small></div>
      <strong>${escapeHtml(TaxCalc.fmtWon(res.afterTax))}</strong>
    </div>
    <!-- [2027.01.01.19] .85 8번 — 세후 실수령액 박스 바로 아래 중복 요약 줄(총 양도가액 · 총 납부예상세액 · 국세+지방소득세) 삭제 -->
    ${taxLawFooterHtml()}
  `;
  return `${groundsHtml}${taxAccWrapHtml("table", "산출 항목", tableHtml, "")}`;
}

function taxAcqResultHtml() {
  const res = TaxCalc.computeAcquisition({
    price: TaxCalc.parseWon(taxState.acqInput), kind: taxState.acqKind,
    houseCount: Number(taxState.acqCount) || 1, adjusted: !!taxState.acqAdjusted,
    over85: !!taxState.acqOver85, jimok: taxState.jimok,
  });
  if (!(res.price > 0)) return `<div class="tax-empty">취득가액을 입력하면 산출표가 표시됩니다. (예: 16.9억)</div>`;
  const rTxt = v => `${Number(v).toFixed(2).replace(/\.?0+$/, "")}%`;
  const ruralNote = res.house
    ? (res.over85 ? `${rTxt(res.ruralRate)} (전용 85㎡ 초과 주택 — 과세표준의 ${rTxt(res.ruralRate)})` : `0% — 전용 85㎡ 이하 주택은 농어촌특별세 비과세 (농어촌특별세법 제4조)`)
    : `${rTxt(res.ruralRate)} (취득세 과세표준의 0.2%)`;
  const rateNote = res.house
    ? (res.acqRate >= 8 ? `주택 중과 ${rTxt(res.acqRate)} (지방세법 제13조의2① — ${res.houseCount >= 3 ? (res.adjusted ? "조정대상지역 3주택 이상" : "비조정대상지역 3주택") : "조정대상지역 2주택"})`
      : `주택 유상취득 ${rTxt(res.acqRate)} (지방세법 제11조①8호)`)
    : `유상취득 ${rTxt(res.acqRate)} — ${res.farm ? "농지(지방세법 제11조①7호가)" : "그 밖의 부동산(지방세법 제11조①7호나목)"}`;
  return taxAccWrapHtml("table", "산출 항목", `
    <div class="tax-table-scroll">
      <table class="tax-table tax-acq-table" id="taxAcqTable">
        <thead><tr><th aria-label="항목"></th><th>금액</th></tr></thead>
        <tbody>
          <tr><th>취득가액 <small>과세표준</small></th><td class="num">${escapeHtml(TaxCalc.fmtWon(res.price))}</td></tr>
          <tr><th>취득세 <small>${escapeHtml(rateNote)}</small></th><td class="num">${escapeHtml(TaxCalc.fmtWon(res.acqTax))}<br><small>${rTxt(res.acqRate)}</small></td></tr>
          <tr><th>+ 지방교육세 <small>지방세법 제151조①</small></th><td class="num">${escapeHtml(TaxCalc.fmtWon(res.eduTax))}<br><small>${rTxt(res.eduRate)}</small></td></tr>
          <tr><th>+ 농어촌특별세 <small>농어촌특별세법 제5조①</small></th><td class="num">${escapeHtml(TaxCalc.fmtWon(res.ruralTax))}<br><small>${escapeHtml(ruralNote)}</small></td></tr>
          <tr class="total"><th>= 총 납부예상세액</th><td class="num">${escapeHtml(TaxCalc.fmtWon(res.totalTax))}</td></tr>
        </tbody>
      </table>
    </div>
    <div class="tax-summary-line">취득가액 ${escapeHtml(TaxCalc.fmtWon(res.price))} · 합계 세율 <b>${rTxt(res.acqRate + res.eduRate + res.ruralRate)}</b> · 총 납부예상세액 <b>${escapeHtml(TaxCalc.fmtWon(res.totalTax))}</b></div>
    ${taxLawFooterHtml()}
  `, "");
}

function taxLawFooterHtml() {
  /* [2027.01.01.19] .85 7번 — 긴 줄글 bullet 목록 제거 → 짧은 제목 칩(pill) 1개 = 대표 법제처 조문 직링크 1개(새 탭) */
  const lt = (typeof window !== "undefined") ? window.LawTexts : null;
  const chips = TAX_LAW.map(x => {
    let url = "";
    try { url = (lt && typeof lt.taxUrl === "function") ? lt.taxUrl(x.key) : ""; } catch (e) { url = ""; }
    const attrs = url ? ` href="${escapeHtml(url)}" target="_blank" rel="noopener"` : "";
    const tag = url ? "a" : "span";
    return `<${tag} class="tax-law-chip"${attrs} title="${escapeHtml(x.v || x.k)}">${escapeHtml(x.k)} <span class="tax-law-chip-arrow" aria-hidden="true">↗</span></${tag}>`;
  }).join("");
  return `<details class="tax-law" id="taxLawDetails">
    <summary>⚖️ 법령 근거 · 시행일 (법제처 국가법령정보센터 원문 확인)</summary>
    <div class="tax-law-chips" id="taxLawChips">${chips}</div>
    <div class="tax-law-note">※ 참고용 추정치 · 최종 세액은 세무사 확인 필요 — 2027-01-01 시행 현행 조문 기준이며 감면·비사업용 토지 등 개별 사정은 반영하지 않았어요.</div>
  </details>`;
}

function bindTaxModalInputs(scope) {
  const body = scope || document.getElementById("taxModalBody");
  if (!body) return;
  const onEdit = () => { taxSyncFromDom(); taxUpdateResults(); };
  /* [2027.01.01.7] .73 3번 — 사용자가 실제로 타이핑한 취득가액·필요경비만 '직접 입력'(isAuto/expAuto=false)으로 유지 */
  const clearAutoFlag = (ev) => {
    const t = ev && ev.target;
    if (!t || !t.dataset || t.dataset.ownerIdx == null) return;
    const i = Number(t.dataset.ownerIdx), f = t.dataset.ownerField;
    const ow = taxState.owners && taxState.owners[i];
    if (!ow) return;
    if (f === "acquisitionCost") ow.isAuto = false;
    if (f === "expense") ow.expAuto = false;
  };
  body.querySelectorAll("[data-tax-field], [data-owner-idx]").forEach(el => {
    el.addEventListener("input", (ev) => { clearAutoFlag(ev); onEdit(); });
    el.addEventListener("change", (ev) => {
      clearAutoFlag(ev);
      taxSyncFromDom();
      if (el.dataset && el.dataset.taxField === "acqKind") {
        // 유형을 바꾸면 안내 문구(농지 등)를 다시 그린다
        renderTaxModal(activeParcel());
        return;
      }
      taxUpdateResults();
    });
  });
  const addBtn = document.getElementById("btnTaxOwnerAdd");
  if (addBtn) addBtn.addEventListener("click", () => {
    taxSyncFromDom();
    if ((taxState.owners || []).length >= 6) return;
    taxState.owners.push({ name: "", share: "", cause: "", acquireDate: "", acquisitionCost: "", expense: "" });
    renderTaxModal(activeParcel());
  });
  body.querySelectorAll("[data-owner-del]").forEach(btn => btn.addEventListener("click", () => {
    taxSyncFromDom();
    const i = Number(btn.dataset.ownerDel);
    if ((taxState.owners || []).length <= 1) return;
    taxState.owners.splice(i, 1);
    renderTaxModal(activeParcel());
  }));
}

/* [2026.12.30.4] .39 — 세금 팝업 본문 HTML(정보 모달·사업성 분석 내부 팝업 공용) */
function taxModalBodyHtml(p) {
  const tab = taxState.tab === "acq" ? "acq" : "transfer";
  return `<div class="tax-wrap" id="taxModalBody">
    <div class="chip-tabs ul-tabs" id="taxTabs" role="tablist" aria-label="세금 종류">
      <button type="button" role="tab" aria-selected="${tab === "transfer"}" class="ul-tab${tab === "transfer" ? " active" : ""}" data-taxtab="transfer">양도소득세</button>
      <button type="button" role="tab" aria-selected="${tab === "acq"}" class="ul-tab${tab === "acq" ? " active" : ""}" data-taxtab="acq">취득세</button>
    </div>
    <div class="tax-disclaimer">세금 계산 참고 안내 ${helpTipHtml(`<span class="vh-title">세금 계산 참고 안내</span><span class="vh-row">· ※ 참고용 추정치 · 최종 세무사 확인 필요</span><span class="vh-row">· 실제 세액은 개별 사정(감면·중과·비사업용 토지 등)에 따라 달라집니다.</span>`, "세금 계산 참고 안내 보기")}</div>
    ${taxRegAccordionHtml(p)}
    ${tab === "transfer" ? taxTransferFormHtml(p) : taxAcqFormHtml(p)}
  </div>`;
}
function bindTaxHostEvents(host, p, parcel) {
  host.querySelectorAll("#taxTabs [data-taxtab]").forEach(btn => btn.addEventListener("click", () => {
    taxSyncFromDom();
    taxState.tab = btn.dataset.taxtab === "acq" ? "acq" : "transfer";
    renderTaxModal(parcel);
  }));
  bindTaxModalInputs(host);
  try { bindMapRegistryUI(p, "taxReg"); } catch (e) {}
  taxUpdateResults();
}
function renderTaxModal(parcel) {
  const p = parcel || activeParcel();
  if (_deckTaxHostFn) {
    const host = _deckTaxHostFn();
    if (host) {
      host.innerHTML = taxModalBodyHtml(p);
      bindTaxHostEvents(host, p, parcel);
      return;
    }
  }
  const title = `🧮 세금 계산 · ${(p && (p.jibun || p.road)) || "필지"}`;
  openModal(title, taxModalBodyHtml(p));
  applyFeasModalChrome(null);
  syncInfoTourBtn("tax");
  const card = document.querySelector("#infoModal .modal-card");
  if (card) card.classList.add("tax-modal");
  const host = document.getElementById("taxModalBody");
  if (host) bindTaxHostEvents(host, p, parcel);
}

/* [2026.12.30.4] .39 — 사업성 분석 창 안에서 여는 세금 상세 계산 팝업(별도 오버레이 · 분석 창 상태 유지) */
let _deckTaxHostFn = null;
let _deckTaxApplyCb = null;
function deckTaxHost() { return document.getElementById("deckTaxBody"); }
function closeDeckTaxModal() {
  const pop = document.getElementById("deckTaxPop");
  if (pop) { pop.classList.remove("open"); pop.setAttribute("aria-hidden", "true"); }
  _deckTaxHostFn = null; _deckTaxApplyCb = null;
}
function collectDeckTaxResult() {
  taxSyncFromDom();
  if (taxState.tab === "acq") {
    const res = TaxCalc.computeAcquisition({
      price: TaxCalc.parseWon(taxState.acqInput), kind: taxState.acqKind,
      houseCount: Number(taxState.acqCount) || 1, adjusted: !!taxState.acqAdjusted,
      over85: !!taxState.acqOver85, jimok: taxState.jimok,
    });
    if (!(res.price > 0)) return null;
    const p2 = v => `${Number(v).toFixed(2).replace(/\.?0+$/, "")}%`;
    return {
      kind: "acq",
      priceMan: Math.round(res.price / 10000), totalTaxMan: Math.round(res.totalTax / 10000),
      acqTaxMan: Math.round(res.acqTax / 10000), eduTaxMan: Math.round(res.eduTax / 10000), ruralTaxMan: Math.round(res.ruralTax / 10000),
      acqRate: res.acqRate, eduRate: res.eduRate, ruralRate: res.ruralRate, rateSumPct: Math.round((res.acqRate + res.eduRate + res.ruralRate) * 100) / 100,
      houseCount: res.houseCount, adjusted: res.adjusted, surcharge: res.surcharge, farm: res.farm, isHouse: !!res.house,
      rateText: (res.house ? ("주택 " + res.houseCount + "주택" + (res.adjusted ? "·조정대상지역" : "") + (res.surcharge ? " 중과" : "")) : (res.farm ? "농지 " : "비주택 ")) + "취득세 " + p2(res.acqRate) + " + 지방교육세 " + p2(res.eduRate) + (res.ruralRate > 0 ? " + 농어촌특별세 " + p2(res.ruralRate) : ""),
      applyDate: TaxCalc.todayIso(), source: "세금 계산 팝업(취득세)",
    };
  }
  const res = taxComputeTransferResult();
  if (!(res.salePrice > 0)) return null;
  const rowsOut = (res.rows || []).map(r => ({
    name: r.name || "", sharePct: r.sharePct, assetLabel: r.assetLabel || "", saleMan: Math.round((r.sale || 0) / 10000),
    gainMan: Math.round((r.gain || 0) / 10000), ltcgRate: r.ltcgRate, taxRate: r.taxRate || 0,
    totalTaxMan: Math.round((r.totalTax || 0) / 10000), carryover: !!r.carryover,
  }));
  const maxRate = rowsOut.reduce((mx, r) => Math.max(mx, Number(r.taxRate) || 0, Number(r.ltcgRate) || 0, Number(r.sharePct) >= 0 && (r.saleMan > 0 ? 0 : 0)), 0);
  const taxRow = (res.rows || []).reduce((a, r) => (Number(r.totalTax || 0) >= Number(a.totalTax || 0) ? r : a), { totalTax: 0, taxRate: 0, ltcgRate: 0, months: 0 });
  /* [2027.01.01.5] .71 — 취득가액 산출 방식(사용자 입력·공시지가 추정·환산취득가액·미확인)을 매도 정산에 전달 */
  const acqModes = (res.rows || []).map(r => (r.acqEst && r.acqEst.mode) || "user");
  const prio = ["user", "gongsi", "hwanSan", "unknown"];
  const leadMode = prio.find(m => acqModes.indexOf(m) >= 0) || "user";
  const modeLabels = { user: "직접 입력·등기 거래가액", gongsi: "증여·상속일 공시지가 추정", hwanSan: "환산취득가액", unknown: "취득가액 미확인" };
  const leadEst = (res.rows || []).map(r => r.acqEst).find(e => e && e.mode === leadMode) || null;
  return {
    kind: "transfer",
    acqMethod: leadMode, acqModeText: modeLabels[leadMode] || leadMode,
    acqNote: leadEst ? (leadEst.note || "") : "", acqBasisText: leadEst ? (leadEst.basisText || "") : "",
    saleMan: Math.round(res.salePrice / 10000), saleDate: res.saleDate || taxState.saleDate || "",
    totalTaxMan: Math.round(res.totals.totalTax / 10000), incomeTaxMan: Math.round(res.totals.tax / 10000), localTaxMan: Math.round(res.totals.localTax / 10000),
    gainMan: Math.round(res.totals.gain / 10000), expenseMan: Math.round(res.totals.expense / 10000), costMan: Math.round(res.totals.cost / 10000),
    ltcgMan: Math.round(res.totals.ltcg / 10000), ltcgRatePct: taxRow.ltcgRate || 0, marginalRatePct: taxRow.taxRate || 0,
    ownerCount: rowsOut.length, owners: rowsOut, split: !!res.split, parts: (res.parts || []).map(p => ({ label: p.label || p.key || "", totalTaxMan: Math.round((p.totalTax || 0) / 10000), pct: p.pct })),
    months: taxRow.months || 0, afterTaxMan: Math.round(res.afterTax / 10000),
    nonTaxableNote: Number(res.totals.totalTax || 0) === 0 ? "양도소득세 0원 — 비과세·공제 또는 양도차익 없음" : "",
    source: "세금 계산 팝업(양도소득세)",
  };
}
function openDeckTaxModal(opts) {
  opts = opts || {};
  const p = activeParcel();
  const key = (p && (p.pnu || p.jibun)) || "";
  if (taxState.key !== key) initTaxState(p);
  else {
    if (!taxState.saleInput) taxState.saleInput = taxSaleDefault(p);
    if (!taxState.acqInput) taxState.acqInput = taxSaleDefault(p);
    const _regNow = (typeof loadMapRegistry === "function") ? loadMapRegistry(p) : null;
    if (_regNow && (taxState.owners || []).every(o => !o || !o.name)) taxApplyRegistryOwners(p);
  }
  taxState.tab = opts.tab === "acq" ? "acq" : "transfer";
  const pre = opts.preset || {};
  if (pre.saleMan > 0) taxState.saleInput = `${Number(pre.saleMan / 10000).toFixed(4).replace(/\.?0+$/, "")}억`;
  if (pre.saleDate) taxState.saleDate = pre.saleDate;
  if (pre.acqMan > 0) { taxState.acqInput = `${Number(pre.acqMan / 10000).toFixed(4).replace(/\.?0+$/, "")}억`; if (!pre.keepSale) taxState.saleInput = taxState.saleInput || taxState.acqInput; }
  if (pre.acqKind) taxState.acqKind = pre.acqKind;
  /* [2027.01.01.7] .73 3번 — 자동 추정값(acqAuto·expenseAuto)은 소유자 입력칸에 '직접 입력'으로 굳히지 않는다.
     · 예전에는 매도 정산의 전체 필지 환산취득가액(52636만)·개산공제(3047만)가
       첫 소유자(강대우 건물분) 칸에 문자열로 박혀 매도가를 바꿔도 그대로 남았다.
     · 진짜 사용자가 입력한 값(acqAuto !== true)만 프리셋으로 채운다. */
  if (pre.acqPriceMan > 0 && pre.acqAuto !== true && taxState.owners && taxState.owners[0] && !taxState.owners[0].acquisitionCost) taxState.owners[0].acquisitionCost = `${pre.acqPriceMan / 10000}억`;
  if (pre.acqDate && taxState.owners && taxState.owners[0] && !taxState.owners[0].acquireDate) taxState.owners[0].acquireDate = pre.acqDate;
  if (pre.expenseMan != null && pre.expenseAuto !== true && taxState.owners && taxState.owners[0] && !taxState.owners[0].expense) taxState.owners[0].expense = `${pre.expenseMan}만원`;
  let pop = document.getElementById("deckTaxPop");
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "deckTaxPop"; pop.className = "deck-tax-pop"; pop.setAttribute("aria-hidden", "true");
    pop.innerHTML = '<div class="deck-tax-card" role="dialog" aria-modal="true" aria-label="세금 상세 계산">' +
      '<div class="deck-tax-head"><h3>🧮 세금 상세 계산 · <span id="deckTaxSub"></span></h3><button type="button" class="deck-tax-x" id="deckTaxClose" aria-label="닫기">✕</button></div>' +
      '<div class="deck-tax-body" id="deckTaxBody"></div>' +
      '<div class="deck-tax-foot"><span class="deck-tax-note">팝업 계산 결과가 분석 창에 반영됩니다 ' + helpTipHtml(`<span class="vh-title">세금 상세 계산 안내</span><span class="vh-row">· ※ 팝업에서 계산한 결과(총액·세율·공제·필요경비·지분별 합산)가 분석 창 KPI·표·리포트에 그대로 반영됩니다.</span>`, "세금 상세 계산 안내 보기") + '</span>' +
      '<button type="button" class="deck-btn" id="deckTaxCancel">취소</button>' +
      '<button type="button" class="deck-btn primary" id="deckTaxApply">이 결과 분석에 반영</button></div></div>';
    document.body.appendChild(pop);
    pop.addEventListener("click", (e) => { if (e.target === pop) { /* 배경 클릭으로는 닫지 않음(공통 모달 규칙) */ } });
    document.getElementById("deckTaxClose").addEventListener("click", closeDeckTaxModal);
    document.getElementById("deckTaxCancel").addEventListener("click", closeDeckTaxModal);
    document.getElementById("deckTaxApply").addEventListener("click", () => {
      const out = collectDeckTaxResult();
      if (!out) { showBibiToast("금액을 먼저 입력해 주세요."); return; }
      const cb = _deckTaxApplyCb;
      closeDeckTaxModal();
      if (typeof cb === "function") { try { cb(out); } catch (e) {} }
    });
  }
  const sub = document.getElementById("deckTaxSub");
  if (sub) sub.textContent = (p && (p.jibun || p.road)) || "필지";
  _deckTaxHostFn = deckTaxHost;
  _deckTaxApplyCb = (typeof opts.onApply === "function") ? opts.onApply : null;
  pop.classList.add("open"); pop.setAttribute("aria-hidden", "false");
  renderTaxModal(p);
}

function openTaxCalcModal(p, opts) {
  if (opts && opts.deck) { openDeckTaxModal(opts); return; }
  const parcel = p || activeParcel();
  const key = (parcel && (parcel.pnu || parcel.jibun)) || "";
  if (taxState.key !== key) initTaxState(parcel);
  else {
    if (!taxState.saleInput) taxState.saleInput = taxSaleDefault(parcel);
    if (!taxState.acqInput) taxState.acqInput = taxSaleDefault(parcel);
    /* [2026.12.27.12] 등기부가 뒤늦게(세금 팝업을 열어 둔 채) 분석된 경우에도 갑구가 비어 있으면 채운다 */
    const _regNow = (typeof loadMapRegistry === "function") ? loadMapRegistry(parcel) : null;
    if (_regNow && (taxState.owners || []).every(o => !o || !o.name)) taxApplyRegistryOwners(parcel);
  }
  if (opts && (opts.tab === "acq" || opts.tab === "transfer")) taxState.tab = opts.tab;
  renderTaxModal(parcel);
}

(function bindTaxCalcButton() {
  const btn = document.getElementById("btnTaxCalc");
  if (btn) btn.addEventListener("click", () => openTaxCalcModal(activeParcel()));
})();

document.getElementById("closeModal").addEventListener("click", closeInfoModal);

/* [2026.12.28.3] 모든 모달은 배경(바깥) 클릭과 Esc 로 절대 닫히지 않는다 — 헤더 `×` / 닫기 / 취소 버튼으로만 닫힘.
   (예전에는 바깥을 누르거나 Esc를 누르면 닫히는 모달이 있었다. 닫기 버튼만 허용하도록 일괄 통일) */

/* ── 사직동 내장 타일 지도 뷰어 (외부망·백엔드 없이 동작) ─────────── */
const MAP_TILES = {
  15: { src: "tiles/z15.jpg", minTx: 28130, minTy: 12956, nx: 3, ny: 3 },
  16: { src: "tiles/z16.jpg", minTx: 56260, minTy: 25912, nx: 5, ny: 5 },
  17: { src: "tiles/z17.jpg", minTx: 112521, minTy: 51825, nx: 9, ny: 9 },
};
const MAP_ZOOM_MIN = 15;
const MAP_ZOOM_MAX = 17;
const MAP_DEFAULT_CENTER = { lat: 35.196122, lng: 129.064299 };

/* 사직동 필지 지번 좌표 — 소상공인시장진흥공단 상가(상권)정보(2026-09 기준) 실제 좌표 + 내장 필지 */
const JIBUN_POINTS = [["13-1",35.200773,129.059102],["17-1",35.199715,129.059328],["17-6",35.200023,129.06028],["17-12",35.199882,129.05954],["17-14",35.199815,129.059758],["17-19",35.199858,129.060451],["17-31",35.200154,129.059954],["17-32",35.199549,129.060037],["17-34",35.199556,129.059631],["17-35",35.199527,129.059784],["17-36",35.19947,129.059914],["17-40",35.199638,129.060149],["17-42",35.199717,129.060261],["18-15",35.200446,129.060312],["18-18",35.200321,129.060221],["18-20",35.200193,129.060877],["18-31",35.200202,129.06035],["18-35",35.200678,129.061471],["18-38",35.200562,129.061402],["18-41",35.200069,129.060731],["18-46",35.200055,129.060511],["18-47",35.199981,129.060597],["19-3",35.201698,129.061947],["19-33",35.201217,129.062132],["19-42",35.200861,129.061849],["19-45",35.201381,129.062565],["20-1",35.202827,129.062821],["20-2",35.202958,129.062517],["20-11",35.202355,129.062512],["20-30",35.201943,129.061821],["20-32",35.202192,129.062014],["20-36",35.201766,129.062146],["21-2",35.202631,129.063244],["21-7",35.202096,129.062912],["21-12",35.202556,129.063418],["21-19",35.202161,129.062804],["21-38",35.201691,129.062836],["21-42",35.201932,129.062985],["21-44",35.202058,129.06301],["21-45",35.201807,129.062916],["22-2",35.202294,129.063982],["22-18",35.202341,129.063873],["22-41",35.20126,129.063297],["23-10",35.200476,129.062245],["23-11",35.20054,129.06217],["23-17",35.201118,129.063162],["24-1",35.200591,129.06182],["24-11",35.200062,129.061126],["24-17",35.199587,129.061015],["24-21",35.199843,129.060758],["25-5",35.198961,129.060176],["25-10",35.199309,129.060371],["25-12",35.199252,129.060567],["25-14",35.199129,129.060378],["25-15",35.199058,129.060299],["25-21",35.199515,129.060453],["25-28",35.199115,129.060125],["25-30",35.199287,129.060096],["26-1",35.199482,129.059212],["26-2",35.199377,129.05955],["26-4",35.199196,129.059633],["26-5",35.198919,129.059461],["26-6",35.198843,129.059734],["26-7",35.198784,129.059491],["26-9",35.199031,129.059804],["26-11",35.199319,129.059263],["26-12",35.199211,129.059293],["26-14",35.199425,129.059386],["26-18",35.19932,129.059746],["26-19",35.198885,129.05991],["26-21",35.199102,129.059312],["27-1",35.199777,129.05833],["27-2",35.199665,129.058536],["27-4",35.199626,129.058711],["27-8",35.198702,129.058973],["27-9",35.198617,129.058663],["27-12",35.198718,129.059083],["27-13",35.198734,129.059204],["27-19",35.198744,129.058622],["27-21",35.199614,129.058864],["27-27",35.199216,129.058975],["27-30",35.199124,129.05906],["27-32",35.199015,129.059145],["27-34",35.199504,129.058971],["27-35",35.198659,129.058884],["27-36",35.198643,129.058774],["27-55",35.199377,129.059056],["27-57",35.198898,129.059142],["28-1",35.200003,129.057721],["28-2",35.199862,129.05808],["28-6",35.199438,129.058091],["28-8",35.198883,129.057901],["28-9",35.198786,129.058316],["28-10",35.19863,129.058455],["28-11",35.199735,129.05812],["28-13",35.200006,129.057567],["28-15",35.199761,129.057638],["28-16",35.199946,129.057884],["28-17",35.199811,129.057914],["28-22",35.198756,129.057953],["28-24",35.198717,129.058106],["42-1",35.197462,129.057734],["42-3",35.197559,129.057824],["42-6",35.197662,129.058694],["42-7",35.197507,129.058789],["42-8",35.197389,129.058808],["42-9",35.197334,129.058367],["42-10",35.197276,129.058058],["42-11",35.197308,129.057741],["42-12",35.1973,129.058257],["42-13",35.197401,129.058632],["42-15",35.197164,129.057759],["42-16",35.197593,129.057979],["42-21",35.19718,129.05788],["42-22",35.197377,129.058467],["43-1",35.198621,129.057368],["43-2",35.198608,129.057609],["43-3",35.198242,129.057446],["43-4",35.19807,129.057475],["43-6",35.198044,129.057935],["43-8",35.197945,129.057955],["43-9",35.197877,129.057667],["43-10",35.197698,129.05763],["43-11",35.197722,129.057806],["43-12",35.1978,129.058006],["43-14",35.198384,129.057537],["43-17",35.19856,129.057794],["43-20",35.198388,129.057856],["44-1",35.198399,129.05824],["44-5",35.197859,129.058205],["44-6",35.197914,129.058689],["44-8",35.197872,129.058502],["44-16",35.198023,129.058637],["45-1",35.198427,129.058757],["45-2",35.198517,129.059253],["45-4",35.198291,129.058787],["45-6",35.197929,129.058887],["45-8",35.197874,129.059435],["45-9",35.197784,129.058949],["45-10",35.197715,129.059277],["45-11",35.197513,129.058987],["45-12",35.197422,129.059028],["45-18",35.198451,129.058922],["45-23",35.197539,129.059547],["45-25",35.197542,129.05935],["45-33",35.197648,129.058968],["45-37",35.198484,129.059077],["45-40",35.198399,129.059338],["45-42",35.198263,129.059368],["45-45",35.198146,129.058827],["45-46",35.198047,129.058846],["45-51",35.197765,129.05952],["45-56",35.197464,129.059172],["45-59",35.197639,129.059517],["46-1",35.198601,129.05964],["46-2",35.198651,129.059883],["46-4",35.198269,129.060082],["46-6",35.198042,129.060153],["46-7",35.197769,129.059794],["46-8",35.197647,129.060099],["46-10",35.198459,129.059504],["46-13",35.198314,129.059556],["46-16",35.197943,129.060194],["46-17",35.197861,129.060225],["46-19",35.197707,129.060254],["46-21",35.197819,129.060026],["46-22",35.19791,129.059985],["46-28",35.198134,129.060078],["46-29",35.198134,129.060078],["46-34",35.198499,129.059813],["46-38",35.198534,129.05988],["46-40",35.198395,129.060063],["46-43",35.197604,129.059944],["47-1",35.198869,129.061381],["47-2",35.198803,129.0615],["47-7",35.198432,129.061063],["47-11",35.198339,129.060709],["47-12",35.198228,129.060915],["47-16",35.198693,129.061651],["47-17",35.198483,129.060746],["47-18",35.198411,129.061249],["47-19",35.198349,129.06117],["47-20",35.19827,129.06107],["47-23",35.198324,129.060522],["47-25",35.198164,129.060419],["47-26",35.19807,129.060669],["47-27",35.197964,129.060535],["47-29",35.198113,129.060791],["48-2",35.199169,129.061191],["48-8",35.199053,129.060595],["48-9",35.198956,129.060461],["48-13",35.198847,129.060535],["48-14",35.198877,129.060338],["48-16",35.198531,129.060549],["48-18",35.199087,129.061277],["48-20",35.19878,129.060226],["48-21",35.198662,129.060278],["48-22",35.198553,129.060319],["48-24",35.198426,129.060382],["48-28",35.198593,129.060606],["48-32",35.199016,129.061187],["49-1",35.200051,129.062322],["49-8",35.199465,129.061813],["49-9",35.199387,129.061647],["49-13",35.199284,129.061348],["49-14",35.199201,129.061434],["49-19",35.199591,129.061312],["49-27",35.199553,129.061936],["49-30",35.199449,129.061165],["49-31",35.199366,129.061273],["50-1",35.199829,129.062646],["50-2",35.199813,129.062558],["50-4",35.199656,129.062795],["50-8",35.199534,129.062507],["50-11",35.199484,129.062286],["50-13",35.199399,129.062009],["50-15",35.199081,129.062144],["50-17",35.199125,129.061695],["50-18",35.199064,129.061562],["50-19",35.198861,129.061798],["50-20",35.199522,129.062726],["50-21",35.199125,129.061695],["50-22",35.199008,129.061648],["50-24",35.1993,129.062512],["53-1",35.200604,129.063698],["53-2",35.200604,129.064269],["53-3",35.200414,129.063781],["53-6",35.200463,129.06354],["53-7",35.200411,129.063407],["53-8",35.200305,129.063306],["53-11",35.200153,129.06373],["53-15",35.199925,129.063362],["53-20",35.200234,129.063194],["53-21",35.200041,129.062904],["53-23",35.199971,129.062803],["53-25",35.199861,129.06291],["53-27",35.199812,129.063118],["53-28",35.200471,129.064111],["53-29",35.200409,129.064033],["53-30",35.200339,129.063954],["53-31",35.200524,129.064157],["53-32",35.200164,129.063105],["53-34",35.200543,129.063619],["53-41",35.199995,129.063496],["53-42",35.200674,129.06382],["53-44",35.20079,129.063922],["53-45",35.200726,129.063964],["53-47",35.200697,129.064095],["54-1",35.201025,129.063368],["54-13",35.200406,129.063188],["54-16",35.20031,129.062988],["54-20",35.200373,129.062495],["54-21",35.200311,129.062395],["54-22",35.200201,129.062502],["54-27",35.200213,129.062875],["54-30",35.200128,129.062588],["54-33",35.200945,129.063289],["54-40",35.200654,129.063457],["54-44",35.200513,129.063234],["54-46",35.200063,129.062663],["55-1",35.202173,129.064166],["55-2",35.20206,129.064448],["55-3",35.201659,129.064218],["55-19",35.201802,129.064266],["55-20",35.201871,129.064487],["55-26",35.201229,129.064043],["55-28",35.201034,129.063851],["55-34",35.201167,129.06347],["55-38",35.202126,129.064318],["55-40",35.202075,129.064108],["55-44",35.201398,129.064168],["55-49",35.201995,129.064567],["56-1",35.201938,129.064774],["56-2",35.201808,129.065002],["56-3",35.201647,129.064932],["56-4",35.201476,129.064916],["56-5",35.2016,129.064513],["56-6",35.201316,129.064781],["56-8",35.201137,129.064699],["56-9",35.201243,129.064285],["56-10",35.201058,129.064598],["56-13",35.200755,129.064371],["56-14",35.200904,129.06409],["56-18",35.200922,129.064595],["56-20",35.201724,129.064604],["56-24",35.201742,129.065154],["56-29",35.201377,129.064387],["56-32",35.201831,129.064695],["56-36",35.201873,129.064894],["58-1",35.201545,129.065599],["58-3",35.201385,129.06599],["58-6",35.200875,129.065274],["58-11",35.200752,129.065096],["58-14",35.20078,129.065579],["58-15",35.200673,129.065511],["58-17",35.200575,129.065421],["58-18",35.201424,129.065859],["58-20",35.201106,129.065456],["58-22",35.201055,129.065268],["58-23",35.201144,129.065325],["58-25",35.201251,129.065405],["58-26",35.200641,129.065269],["58-27",35.201419,129.065574],["58-28",35.201312,129.065516],["58-31",35.201508,129.065686],["60-1",35.20131,129.066175],["60-4",35.201273,129.066262],["60-7",35.201123,129.066554],["60-8",35.20099,129.066452],["60-34",35.200508,129.065628],["60-41",35.201143,129.066445],["61-1",35.201039,129.066728],["61-3",35.200945,129.066967],["61-10",35.200717,129.066599],["62-1",35.200463,129.065143],["62-5",35.200267,129.064963],["62-10",35.200385,129.064933],["63-2",35.199987,129.065032],["63-4",35.199851,129.065095],["63-11",35.199478,129.065283],["63-15",35.199176,129.065539],["63-16",35.199144,129.065286],["64-1",35.198946,129.065302],["64-7",35.198359,129.065902],["64-8",35.198325,129.065759],["64-10",35.19856,129.065765],["64-17",35.198994,129.065655],["64-24",35.198664,129.065471],["66-5",35.197777,129.06513],["66-7",35.197678,129.065172],["66-8",35.197568,129.065224],["66-9",35.197517,129.06508],["68-3",35.198586,129.064755],["68-4",35.198483,129.064961],["68-6",35.198284,129.065022],["69-4",35.198879,129.064499],["69-6",35.198945,129.064819],["69-7",35.198864,129.06485],["69-8",35.198793,129.064772],["69-9",35.198713,129.064693],["69-10",35.198652,129.064592],["70-1",35.199652,129.064574],["70-2",35.199453,129.064624],["70-14",35.199195,129.063893],["70-19",35.199208,129.064738],["70-22",35.199081,129.064779],["70-28",35.198979,129.063898],["70-31",35.199033,129.064448],["71-1",35.200287,129.064348],["71-3",35.200014,129.064473],["71-7",35.199847,129.063711],["71-8",35.199705,129.063587],["71-24",35.200093,129.064069],["71-26",35.199448,129.063317],["71-27",35.199953,129.063846],["71-31",35.199923,129.064526],["71-37",35.199815,129.064556],["71-52",35.199228,129.063542],["72-2",35.199215,129.063278],["72-4",35.199113,129.063407],["72-11",35.19909,129.062671],["72-15",35.199002,129.062537],["72-16",35.198782,129.062235],["72-17",35.198738,129.062146],["72-19",35.199257,129.062928],["72-23",35.198914,129.062436],["72-24",35.198676,129.06209],["72-25",35.198623,129.062034],["72-36",35.198852,129.062347],["72-40",35.198418,129.062435],["72-42",35.19939,129.063063],["74-1",35.198994,129.063558],["74-10",35.198349,129.062773],["74-18",35.197233,129.06325],["74-29",35.197061,129.063279],["74-33",35.198534,129.063546],["74-42",35.19892,129.063655],["74-43",35.198838,129.06373],["74-45",35.19821,129.062462],["74-61",35.197257,129.06392],["74-63",35.197094,129.063982],["75-1",35.198105,129.062306],["75-24",35.19786,129.062399],["75-33",35.197281,129.061451],["75-42",35.197338,129.061826],["77-1",35.198482,129.061865],["77-2",35.198333,129.061609],["77-7",35.198078,129.061251],["77-8",35.197963,129.061117],["77-11",35.197884,129.061005],["77-12",35.197699,129.060748],["77-14",35.197311,129.060782],["77-16",35.197814,129.060882],["77-21",35.197232,129.061197],["77-26",35.197171,129.061031],["77-27",35.197147,129.060899],["77-28",35.197122,129.060755],["77-33",35.198111,129.061395],["77-36",35.197602,129.060636],["77-37",35.197483,129.060742],["77-44",35.197334,129.061002],["77-54",35.198233,129.062199],["77-59",35.198157,129.061868],["77-60",35.19838,129.062006],["78-1",35.197177,129.05911],["78-2",35.197201,129.059275],["78-3",35.197243,129.059485],["78-4",35.197276,129.059661],["78-5",35.197368,129.060092],["78-6",35.197374,129.060235],["78-7",35.197435,129.060346],["78-8",35.197326,129.060398],["78-9",35.197192,129.060351],["78-10",35.197058,129.060292],["78-13",35.197076,129.059744],["78-15",35.196912,129.059323],["78-17",35.196887,129.05919],["78-19",35.19694,129.059785],["78-20",35.197133,129.060108],["78-21",35.197015,129.060149],["78-24",35.197052,129.059601],["78-25",35.196916,129.059641],["78-27",35.196873,129.059486],["78-37",35.197343,129.059937],["78-38",35.197064,129.060435],["78-40",35.197126,129.059998],["78-42",35.196973,129.059972],["78-45",35.197309,129.059805],["78-46",35.197192,129.059846],["78-47",35.197167,129.059691],["79-1",35.196955,129.057853],["79-3",35.196961,129.058018],["79-4",35.196995,129.058172],["79-5",35.197096,129.058581],["79-6",35.197154,129.05889],["79-8",35.196877,129.05874],["79-10",35.196784,129.058386],["79-11",35.196744,129.058089],["79-13",35.196801,129.057893],["79-14",35.197129,129.058735],["79-15",35.197087,129.058581],["79-17",35.197021,129.058755],["79-18",35.197054,129.058931],["79-20",35.196691,129.058516],["79-21",35.196768,129.058265],["79-22",35.19665,129.058284],["79-24",35.196666,129.058427],["79-25",35.196557,129.057963],["79-30",35.196868,129.058224],["79-31",35.196927,129.058972],["79-32",35.1968,129.059034],["79-33",35.196775,129.058924],["79-36",35.196735,129.058627],["79-38",35.196599,129.05814],["89-1",35.195834,129.058615],["89-3",35.196005,129.059124],["89-6",35.195545,129.05863],["89-8",35.195524,129.058267],["89-10",35.195659,129.059357],["89-12",35.195617,129.059147],["89-15",35.195548,129.058992],["89-16",35.195615,129.059268],["89-17",35.19556,129.058806],["89-19",35.195958,129.059266],["89-21",35.195494,129.058453],["89-25",35.195415,129.058308],["90-1",35.196358,129.057991],["90-4",35.196508,129.058698],["90-9",35.196221,129.058076],["90-10",35.196383,129.058124],["90-18",35.196036,129.058378],["90-20",35.196558,129.05893],["90-21",35.196592,129.059073],["90-22",35.196448,129.059058],["90-25",35.196399,129.058739],["90-28",35.196411,129.058564],["90-31",35.196495,129.058434],["90-38",35.196339,129.059133],["90-39",35.196202,129.059184],["90-40",35.196278,129.058977],["90-41",35.196145,129.058853],["91-1",35.196597,129.059282],["91-2",35.196631,129.059403],["91-3",35.196613,129.059952],["91-5",35.196816,129.060199],["91-6",35.196832,129.060331],["91-7",35.196819,129.06055],["91-8",35.196548,129.060565],["91-10",35.196499,129.0603],["91-11",35.196531,129.060027],["91-13",35.196431,129.059552],["91-16",35.196319,129.059758],["91-18",35.19637,129.059913],["91-19",35.196749,129.059889],["91-20",35.196724,129.05979],["91-22",35.196717,129.059647],["91-24",35.196615,129.05982],["91-26",35.196692,129.059537],["91-29",35.196277,129.059581],["91-38",35.196479,129.059323],["91-39",35.196359,129.060077],["91-44",35.196673,129.060151],["91-45",35.196429,129.0602],["92-1",35.195972,129.059508],["92-4",35.196112,129.060247],["92-5",35.196172,129.060424],["92-6",35.196313,129.060658],["92-7",35.195971,129.060594],["92-8",35.19584,129.060372],["92-9",35.195825,129.060195],["92-10",35.195796,129.059789],["92-11",35.195836,129.059515],["92-12",35.196132,129.059621],["92-14",35.1958,129.060052],["92-17",35.195843,129.059658],["92-18",35.195698,129.059698],["92-19",35.195683,129.059555],["92-20",35.195911,129.05989],["92-21",35.195802,129.059931],["92-23",35.195741,129.059809],["92-32",35.196088,129.059532],["92-36",35.196186,129.060677],["93-1",35.196804,129.060901],["93-5",35.196683,129.06115],["93-6",35.196265,129.061359],["93-8",35.196842,129.061857],["93-12",35.196408,129.062988],["93-16",35.196386,129.063207],["93-18",35.196523,129.060982],["93-23",35.196906,129.061266],["93-31",35.196659,129.060952],["93-37",35.196949,129.06085],["96-5",35.197315,129.065283],["96-16",35.196954,129.065307],["97-4",35.196315,129.065247],["98-7",35.196157,129.064496],["98-8",35.196116,129.064287],["98-11",35.196249,129.064927],["98-13",35.196082,129.064132],["98-17",35.19603,129.06401],["99-1",35.195716,129.063925],["99-2",35.195849,129.064049],["99-5",35.196068,129.064977],["99-17",35.195548,129.064272],["99-21",35.196035,129.064812],["99-25",35.195739,129.064694],["99-31",35.195535,129.063976],["99-34",35.195515,129.064118],["100-1",35.19616,129.065408],["100-2",35.196192,129.065617],["100-3",35.196048,129.065602],["100-4",35.195921,129.065632],["100-7",35.195785,129.065695],["100-8",35.195649,129.065757],["100-9",35.195506,129.065676],["100-10",35.195456,129.065456],["101-1",35.195341,129.064267],["101-4",35.195354,129.064542],["101-7",35.195381,129.06508],["101-13",35.195486,129.064765],["101-21",35.195202,129.064494],["101-33",35.195313,129.064826],["102-2",35.194622,129.064688],["102-3",35.194647,129.064798],["102-5",35.194628,129.065358],["102-6",35.194654,129.064919],["102-7",35.194495,129.064751],["102-13",35.19466,129.065084],["102-14",35.194628,129.065358],["104-3",35.19479,129.0659],["104-4",35.194723,129.065613],["104-5",35.194405,129.06578],["104-6",35.19467,129.066061],["104-7",35.1945,129.066002],["104-8",35.194407,129.066176],["104-9",35.194253,129.066238],["104-10",35.19423,129.065984],["104-12",35.194605,129.065698],["104-13",35.194253,129.066238],["105-2",35.195043,129.066916],["105-4",35.194639,129.066851],["105-5",35.195123,129.066995],["105-6",35.19478,129.06703],["105-10",35.194392,129.067086],["107-1",35.197433,129.065791],["107-2",35.197269,129.065853],["107-4",35.19743,129.065967],["107-5",35.197391,129.06613],["107-7",35.197335,129.066217],["107-10",35.197096,129.066002],["107-11",35.196933,129.06602],["107-12",35.196842,129.066073],["107-14",35.19653,129.066427],["107-17",35.196506,129.066251],["107-20",35.19683,129.06627],["107-23",35.197096,129.066002],["112-3",35.195365,129.068132],["112-7",35.19501,129.0673],["112-11",35.195203,129.067601],["112-13",35.195269,129.067449],["112-17",35.195088,129.068026],["112-22",35.195013,129.067629],["112-23",35.195245,129.067229],["113-1",35.194639,129.0674],["113-17",35.194765,129.067908],["113-22",35.194959,129.068188],["114-1",35.194907,129.068549],["114-6",35.195268,129.069601],["114-7",35.195024,129.06966],["114-11",35.194907,129.069086],["114-20",35.194744,129.069126],["114-22",35.194876,129.069305],["114-23",35.194795,129.069336],["114-27",35.19503,129.069276],["114-37",35.194828,129.06948],["114-46",35.195043,129.06853],["115-1",35.195501,129.068607],["115-4",35.195606,129.069313],["115-5",35.195784,129.069471],["115-6",35.195521,129.069552],["115-20",35.195621,129.069478],["115-21",35.195412,129.069582],["122-1",35.200382,129.06883],["122-2",35.200441,129.069018],["122-3",35.200239,129.069255],["122-18",35.200475,129.069151],["123-7",35.199376,129.069123],["123-8",35.199361,129.06898],["123-14",35.199859,129.069377],["124-5",35.199306,129.06956],["124-25",35.198906,129.069726],["124-27",35.198635,129.06872],["124-28",35.198669,129.068831],["124-45",35.198925,129.069177],["125-1",35.198463,129.068792],["125-16",35.198335,129.069931],["125-39",35.198322,129.069623],["125-45",35.198109,129.068926],["125-47",35.198272,129.068875],["127-2",35.197524,129.069427],["127-3",35.197574,129.069659],["127-11",35.197239,129.069233],["127-21",35.197548,129.06956],["127-32",35.197262,129.06997],["127-33",35.197296,129.070113],["127-37",35.197112,129.069274],["127-38",35.197154,129.069418],["128-1",35.19682,129.069486],["128-2",35.19706,129.069679],["128-12",35.197142,129.07012],["128-23",35.197167,129.070253],["128-28",35.19684,129.069882],["128-36",35.197183,129.070374],["128-37",35.196915,129.069697],["129-1",35.196405,129.069487],["129-6",35.196364,129.070309],["129-8",35.196297,129.070022],["129-9",35.19621,129.069822],["129-10",35.196185,129.069701],["129-12",35.196578,129.070424],["129-14",35.196307,129.070505],["129-16",35.196535,129.069808],["129-17",35.196501,129.069676],["129-31",35.196618,129.070228],["131-5",35.195261,129.071039],["131-10",35.195125,129.070563],["131-22",35.194946,129.069977],["132-1",35.196081,129.071081],["132-2",35.195891,129.07112],["132-3",35.195922,129.071385],["132-5",35.195687,129.071467],["132-6",35.195612,129.071585],["132-8",35.195278,129.071632],["132-9",35.19522,129.071367],["133-1",35.197242,129.070639],["133-7",35.196874,129.071079],["133-9",35.196575,129.07116],["133-11",35.196433,129.071035],["133-12",35.196399,129.070892],["133-22",35.196747,129.07112],["133-27",35.197,129.071061],["133-29",35.197065,129.070942],["134-1",35.198352,129.070535],["134-5",35.198052,129.07067],["134-8",35.197934,129.070722],["134-12",35.197463,129.070897],["134-20",35.198249,129.070203],["134-24",35.197901,129.070579],["134-31",35.198152,129.07064],["134-38",35.197708,129.070793],["135-1",35.199361,129.06999],["135-6",35.199014,129.07031],["135-8",35.198928,129.070067],["135-10",35.198696,129.070412],["135-11",35.198542,129.070474],["135-15",35.198463,129.070384],["135-28",35.198912,129.069935],["135-31",35.19842,129.070251],["136-2",35.200575,129.069658],["136-3",35.200238,129.069858],["136-5",35.200035,129.069579],["136-6",35.20004,129.069853],["136-8",35.19975,129.069945],["136-13",35.200535,129.069339],["137-1",35.200727,129.070211],["137-2",35.20078,129.070322],["137-5",35.200268,129.0702],["137-6",35.200024,129.070775],["137-8",35.199732,129.07046],["137-9",35.199991,129.070621],["137-12",35.199798,129.070835],["137-13",35.199773,129.070703],["137-14",35.200591,129.070274],["137-16",35.200386,129.070159],["137-21",35.200123,129.070262],["137-23",35.200005,129.070303],["137-26",35.19986,129.070354],["137-40",35.200667,129.070045],["137-44",35.200804,129.070455],["138-1",35.200872,129.070742],["138-3",35.200989,129.07125],["138-37",35.199984,129.071554],["138-62",35.20104,129.071405],["138-72",35.2001,129.072117],["138-73",35.200191,129.072097],["138-75",35.200939,129.070985],["138-76",35.200937,129.071128],["138-101",35.200821,129.071037],["139-2",35.201331,129.072324],["139-3",35.201383,129.072424],["139-4",35.201453,129.072557],["139-23",35.201173,129.072089],["139-24",35.201193,129.071969],["149-1",35.200005,129.072411],["149-7",35.199316,129.072657],["149-60",35.200132,129.072875],["149-68",35.199105,129.072871],["149-77",35.199207,129.072687],["150-3",35.199946,129.072179],["150-5",35.199311,129.071866],["150-39",35.198925,129.072328],["150-40",35.198969,129.072373],["150-41",35.199003,129.072528],["150-47",35.199778,129.071483],["150-50",35.199735,129.071361],["150-51",35.1997,129.07125],["150-53",35.199567,129.071148],["150-54",35.199667,129.071117],["150-58",35.199912,129.072046],["150-87",35.198766,129.071611],["150-96",35.199369,129.072186],["151-1",35.199178,129.070699],["151-5",35.199034,129.070673],["151-8",35.198634,129.070883],["151-10",35.198682,129.071257],["151-19",35.198835,129.070756],["151-31",35.198944,129.070682],["152-1",35.198379,129.071063],["152-2",35.198519,129.071319],["152-4",35.198227,129.07096],["152-6",35.197933,129.071293],["152-9",35.197653,129.071374],["152-11",35.197623,129.071516],["152-12",35.198373,129.070909],["152-24",35.198119,129.071001],["153-7",35.19674,129.071515],["153-10",35.196649,129.07159],["153-13",35.197348,129.071278],["153-18",35.197248,129.071341],["153-27",35.197166,129.07135],["153-29",35.197048,129.071402],["153-30",35.196967,129.071444],["153-34",35.197009,129.071599],["153-39",35.196623,129.072017],["153-43",35.196592,129.071731],["155-1",35.198629,129.071739],["155-3",35.198662,129.071915],["155-15",35.197699,129.071825],["155-16",35.19884,129.072579],["155-17",35.198712,129.072641],["155-41",35.198604,129.071628],["155-53",35.198283,129.071928],["155-55",35.198729,129.072181],["155-66",35.198353,129.072599],["161-87",35.198968,129.065062],["259-1",35.198947,129.067323],["259-3",35.198625,129.066667],["261-11",35.199086,129.068182],["348",35.200032,129.066636],["350-1",35.19985,129.066698],["357-2",35.200699,129.067641],["358-5",35.200576,129.068012],["358-7",35.200634,129.067772],["358-9",35.200596,129.067869],["378-1",35.200208,129.067914],["387-1",35.199772,129.068134],["396-4",35.19919,129.068405],["411-1",35.199435,129.066226],["422-4",35.198435,129.064631],["454-5",35.200125,129.065892],["456-2",35.200086,129.066078],["471-5",35.198505,129.064204],["481-10",35.19868,129.064],["582-5",35.202082,129.059497],["582-9",35.201861,129.059755],["582-10",35.201814,129.059875],["585-3",35.203372,129.057806],["585-17",35.203509,129.057689],["586-1",35.20397,129.057118],["586-3",35.203687,129.057287],["590-3",35.203041,129.054482],["595",35.200175,129.053971],["595-6",35.200397,129.053109],["597",35.201578,129.053589],["600-28",35.199268,129.053278],["608-2",35.199179,129.056899],["619-1",35.201036,129.055837],["630",35.202207,129.05692],["632-4",35.202523,129.057927],["632-37",35.203117,129.057986],["632-38",35.203006,129.058126],["634-3",35.201575,129.059594],["634-4",35.20165,129.059442],["662-2",35.20218,129.060082],["662-8",35.202065,129.059969],["662-9",35.201976,129.059901],["749-7",35.194927,129.057878],["831",35.19747,129.064123],["836",35.197926,129.063817],["837-2",35.197873,129.063727],["840",35.19804,129.06349],["851-5",35.198079,129.063831],["854-2",35.197667,129.064227],["855-2",35.198163,129.064196],["855-3",35.198278,129.06433],["857-1",35.198329,129.064474],["868-1",35.197384,129.064418],["869",35.197419,129.064506],["870-3",35.197525,129.06463],["884",35.198453,129.066223],["900-1",35.197502,129.064893],["900-4",35.19745,129.064749],["900-5",35.197407,129.064638],["930",35.194312,129.063297],["930-2",35.192769,129.063412],["960",35.194406,129.059885],["970-9",35.194665,129.056302],["970-11",35.194767,129.056711],["979-29",35.1956,129.05379],["981-10",35.197108,129.053114],["981-90",35.198522,129.050998],["981-100",35.197386,129.053154],["1017",35.196627,129.057515],["1020",35.198849,129.054036],["1022",35.200873,129.056942],["1039",35.197162,129.064236],["1041",35.197923,129.066649],["1055",35.196569,129.063563],["1056",35.194063,129.064674],["1058",35.19627,129.067365],["1061",35.201716,129.060871]];

function latLngToWorldPx(lat, lng, z) {
  const n = Math.pow(2, z) * 256;
  const x = ((lng + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  return { x, y };
}

function worldPxToLatLng(wx, wy, z) {
  const n = Math.pow(2, z) * 256;
  const lng = (wx / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * wy) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lng };
}

const MAP_BUNDLE_BOUNDS = (() => {
  const c = MAP_TILES[17];
  const nw = worldPxToLatLng(c.minTx * 256, c.minTy * 256, 17);
  const se = worldPxToLatLng((c.minTx + c.nx) * 256, (c.minTy + c.ny) * 256, 17);
  return { minLat: se.lat, maxLat: nw.lat, minLng: nw.lng, maxLng: se.lng };
})();

const mapView = {
  lat: MAP_DEFAULT_CENTER.lat,
  lng: MAP_DEFAULT_CENTER.lng,
  z: 16,
  mode: "local",
  lastParcelId: null,
  lastWheelAt: 0,
  animId: 0,
};

/* 카카오맵 상태. KAKAO_JS_KEY가 있고 SDK가 로드될 때만 active=true,
   아니면 기존 사직동 내장 타일 지도(mapView.mode="local")로 그대로 동작한다. */
const kakaoState = {
  active: false,
  activating: false,
  map: null,
  geocoder: null,
  mapType: "ROADMAP",
  districtOn: false,
  roadviewOn: false,
  overlays: [],
  activePin: null,
  activePinKey: "",
  markerKey: "",
  lastParcelKey: "",
  polygons: [],
  polygonKey: "",
  polygonLoading: "",
  polygonSeq: 0,
  polygonCenter: null,  /* [2026.12.30.1] 활성 필지 경계 폴리곤의 내부 중심점 — 빨간 핀은 여기에 둔다(없으면 지오코딩 좌표) */
  loadTimer: 0,
  ignoreMapClickUntil: 0,
  fallbackDone: false,
  roadview: null,
  roadviewCone: null,
  _rvRO: null,
};

function isInBundle(lat, lng) {
  const la = Number(lat);
  const lo = Number(lng);
  if (!isFinite(la) || !isFinite(lo)) return false;
  const b = MAP_BUNDLE_BOUNDS;
  return la >= b.minLat && la <= b.maxLat && lo >= b.minLng && lo <= b.maxLng;
}

function mapLayerZoom(z) {
  if (z <= 15) return 15;
  if (z <= 16) return 16;
  return 17;
}

function updateZoomLabel() {
  const el = document.getElementById("zoomText");
  if (!el) return;
  if (kakaoState.active && kakaoState.map) {
    const lv = Number(kakaoState.map.getLevel()) || 3;
    el.textContent = `확대 ${Math.max(13, Math.min(19, 20 - lv))}`;
    return;
  }
  el.textContent = `확대 ${Math.round(appState.zoom)}`;
}

/* 현재 필지 압정 핀 (📍 모양) — 작은 붉은 머리 + 짧은 금속 핀대가 기울어져 바늘 끝이 필지 좌표에 닿는다 */
const ACTIVE_PIN_SVG = `<svg viewBox="0 0 30 34" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><line x1="16.4" y1="14.4" x2="8.8" y2="31.2" stroke="#64748B" stroke-width="2.6" stroke-linecap="round"/><line x1="15.7" y1="15.2" x2="9.0" y2="30.1" stroke="#CBD5E1" stroke-width="0.8" stroke-linecap="round" opacity=".85"/><circle cx="8.8" cy="31.4" r="1.3" fill="#64748B" stroke="#E2E8F0" stroke-width=".5"/><rect x="12.6" y="12.2" width="7.6" height="4.4" rx="2.2" fill="#DC2626" transform="rotate(-27 16.4 14.4)"/><circle cx="17.2" cy="10.0" r="6.2" fill="#DC2626"/></svg>`;

function renderMapPins(W, H, topLeftX, topLeftY) {
  const layer = document.getElementById("pinLayer");
  if (!layer) return;
  const z = mapView.z;
  const active = activeParcel();
  let html = "";

  filteredParcels().forEach(it => {
    if (it.id === active.id) return;
    const w = latLngToWorldPx(Number(it.lat), Number(it.lng), z);
    const x = w.x - topLeftX;
    const y = w.y - topLeftY;
    if (x < -24 || y < -24 || x > W + 24 || y > H + 24) return;
    html += `<button type="button" class="map-dot" data-pin-pid="${it.id}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;--dot:${layerColor(it.layer)}" title="${it.jibun}" aria-label="${it.jibun}"><span></span></button>`;
  });

  if (isInBundle(active.lat, active.lng)) {
    const w = latLngToWorldPx(Number(active.lat), Number(active.lng), z);
    const x = w.x - topLeftX;
    const y = w.y - topLeftY;
    if (x > -80 && y > -80 && x < W + 80 && y < H + 80) {
      const shortLabel = active.jibun.split(" ").slice(-2).join(" ");
      html += `<button type="button" class="map-pin" data-pin-pid="${active.id}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px" aria-label="${active.jibun}"><span class="map-pin-ring"></span><span class="map-pin-dot">${ACTIVE_PIN_SVG}</span><span class="map-pin-label">${shortLabel}</span></button>`;
    }
  }
  layer.innerHTML = html;
}

function shortJibun(jibun) {
  const parts = String(jibun || "").trim().split(/\s+/);
  return parts[parts.length - 1] || "";
}

function selectJibunPoint(jibun, lat, lng) {
  if (!jibun) return;
  const addr = `부산광역시 동래구 사직동 ${jibun}`;
  const inp = document.getElementById("searchInput");
  if (inp) inp.value = addr;
  runAddressLookup(addr, false, { lat, lng });
}

/* 주변 필지 지번 라벨: 확대 16은 성기게(64×28px), 확대 17은 촘촘하게(42×20px) 겹침 없이 */
function renderJibunLabels(W, H, topLeftX, topLeftY) {
  const layer = document.getElementById("jibunLayer");
  if (!layer) return;
  if (!appState.jibunOn || mapView.mode !== "local" || mapView.z < 15.75) {
    if (layer.childElementCount) layer.innerHTML = "";
    return;
  }
  const z = mapView.z;
  const t = Math.max(0, Math.min(1, (z - 16) / 1));
  const bw = 64 + (42 - 64) * t;
  const bh = 28 + (20 - 28) * t;
  const pad = 2;
  const placed = [];

  const active = activeParcel();
  const aShort = shortJibun(active.jibun);

  // 선택 필지 핀·배지는 비워 둔다
  if (isInBundle(active.lat, active.lng)) {
    const aw = latLngToWorldPx(Number(active.lat), Number(active.lng), z);
    const ax = aw.x - topLeftX;
    const ay = aw.y - topLeftY;
        if (ax > -80 && ay > -80 && ax < W + 80 && ay < H + 80) {
      const lw = Math.max(76, aShort.length * 7 + 54);
      placed.push({ x0: ax - 14, x1: ax + 46, y0: ay - 52, y1: ay + 34 });
    }
  }
  const cx = W / 2;
  const cy = H / 2;
  const cand = [];
  for (let i = 0; i < JIBUN_POINTS.length; i++) {
    const p = JIBUN_POINTS[i];
    if (p[0] === aShort) continue;
    const w = latLngToWorldPx(p[1], p[2], z);
    const x = w.x - topLeftX;
    const y = w.y - topLeftY;
    if (x < bw / 2 || x > W - bw / 2 || y < bh / 2 || y > H - bh / 2) continue;
    cand.push({ jibun: p[0], lat: p[1], lng: p[2], x, y, d: (x - cx) * (x - cx) + (y - cy) * (y - cy) });
  }
  cand.sort((a, b) => a.d - b.d);

  let html = "";
  let shown = 0;
  const maxLabels = 120;
  for (let i = 0; i < cand.length && shown < maxLabels; i++) {
    const c = cand[i];
    const r = { x0: c.x - bw / 2, x1: c.x + bw / 2, y0: c.y - bh / 2, y1: c.y + bh / 2 };
    let hit = false;
    for (let k = 0; k < placed.length; k++) {
      const q = placed[k];
      if (r.x0 < q.x1 + pad && r.x1 > q.x0 - pad && r.y0 < q.y1 + pad && r.y1 > q.y0 - pad) { hit = true; break; }
    }
    if (hit) continue;
    placed.push(r);
    shown++;
    html += `<button type="button" class="jibun-lbl" data-jibun-pt="${c.jibun}" data-lat="${c.lat}" data-lng="${c.lng}" style="left:${c.x.toFixed(1)}px;top:${c.y.toFixed(1)}px" aria-label="사직동 ${c.jibun} 지번 조회">${c.jibun}</button>`;
  }
  layer.innerHTML = html;
}

function updateMapNotice() {
  const el = document.getElementById("mapNotice");
  if (!el) return;
  const p = activeParcel();
  el.hidden = kakaoState.active || mapView.mode === "google" || isInBundle(p.lat, p.lng);
}

function renderLocalMap() {
  const box = document.getElementById("localMap");
  if (!box) return;
  const W = box.clientWidth || 600;
  const H = box.clientHeight || 360;
  const layerZ = mapLayerZoom(mapView.z);
  const cfg = MAP_TILES[layerZ];
  const scale = Math.pow(2, mapView.z - layerZ);
  const originX = cfg.minTx * 256 * scale;
  const originY = cfg.minTy * 256 * scale;
  const dispW = cfg.nx * 256 * scale;
  const dispH = cfg.ny * 256 * scale;
  const c = latLngToWorldPx(mapView.lat, mapView.lng, mapView.z);

  let dx = W / 2 - (c.x - originX);
  let dy = H / 2 - (c.y - originY);
  if (dispW <= W) dx = (W - dispW) / 2;
  else dx = Math.min(0, Math.max(W - dispW, dx));
  if (dispH <= H) dy = (H - dispH) / 2;
  else dy = Math.min(0, Math.max(H - dispH, dy));

  const cwx = originX + (W / 2 - dx);
  const cwy = originY + (H / 2 - dy);
  const clamped = worldPxToLatLng(cwx, cwy, mapView.z);
  mapView.lat = clamped.lat;
  mapView.lng = clamped.lng;

  box.querySelectorAll(".map-layer").forEach(img => {
    const on = Number(img.dataset.z) === layerZ;
    img.style.display = on ? "block" : "none";
    if (on) {
      img.style.width = `${cfg.nx * 256}px`;
      img.style.height = `${cfg.ny * 256}px`;
      img.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale})`;
    }
  });

  renderMapPins(W, H, cwx - W / 2, cwy - H / 2);
  renderJibunLabels(W, H, cwx - W / 2, cwy - H / 2);
  updateMapNotice();
}

function updateGoogleFrame(force) {
  const frame = document.getElementById("cmGoogleMap");
  const box = document.getElementById("localMap");
  const btn = document.getElementById("btnGoogleToggle");
  const show = mapView.mode === "google";
  if (box) box.style.display = show ? "none" : "block";
  if (btn) btn.textContent = show ? "내장지도" : "구글지도(앱)";
  if (frame) {
    frame.style.display = show ? "block" : "none";
    if (show) {
      const p = activeParcel();
      const lat = Number(p.lat).toFixed(6);
      const lng = Number(p.lng).toFixed(6);
      const z = Math.max(13, Math.min(19, Math.round(appState.zoom)));
      const nextSrc = `embed/googlemap/${lat},${lng},${z}`;
      if (force || frame.getAttribute("src") !== nextSrc) frame.setAttribute("src", nextSrc);
    }
  }
  updateMapNotice();
}

function focusParcelOnLocalMap(p) {
  mapView.lat = Number(p.lat);
  mapView.lng = Number(p.lng);
  renderLocalMap();
}

function cancelMapAnimation() {
  if (mapView.animId) {
    cancelAnimationFrame(mapView.animId);
    mapView.animId = 0;
  }
}

function animateLocalZoom(targetZ, anchor) {
  const box = document.getElementById("localMap");
  if (!box) return;
  const W = box.clientWidth || 600;
  const H = box.clientHeight || 360;
  const ax = anchor ? anchor.x : W / 2;
  const ay = anchor ? anchor.y : H / 2;
  targetZ = Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, targetZ));
  const startZ = mapView.z;
  if (Math.abs(targetZ - startZ) < 0.01) return;

  const c0 = latLngToWorldPx(mapView.lat, mapView.lng, startZ);
  const anchorLL = worldPxToLatLng(c0.x - W / 2 + ax, c0.y - H / 2 + ay, startZ);

  cancelMapAnimation();
  const t0 = performance.now();
  const dur = 180;
  const step = now => {
    const t = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - t, 3);
    const z = startZ + (targetZ - startZ) * e;
    mapView.z = z;
    const aw = latLngToWorldPx(anchorLL.lat, anchorLL.lng, z);
    const ll = worldPxToLatLng(aw.x - ax + W / 2, aw.y - ay + H / 2, z);
    mapView.lat = ll.lat;
    mapView.lng = ll.lng;
    appState.zoom = Math.round(z);
    renderLocalMap();
    updateZoomLabel();
    if (t < 1) {
      mapView.animId = requestAnimationFrame(step);
    } else {
      mapView.animId = 0;
      mapView.z = targetZ;
      appState.zoom = Math.round(targetZ);
      renderLocalMap();
      updateZoomLabel();
    }
  };
  mapView.animId = requestAnimationFrame(step);
}

function initLocalMapEvents() {
  const box = document.getElementById("localMap");
  if (!box) return;
  const pointers = new Map();
  let dragStart = null;
  let pinch = null;
  let moved = false;

  box.addEventListener("pointerdown", e => {
    if (mapView.mode !== "local") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    cancelMapAnimation();
    try { box.setPointerCapture(e.pointerId); } catch {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;

    if (pointers.size === 1) {
      dragStart = { x: e.clientX, y: e.clientY, lat: mapView.lat, lng: mapView.lng };
      pinch = null;
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const rect = box.getBoundingClientRect();
      const W = box.clientWidth || 600;
      const H = box.clientHeight || 360;
      const c = latLngToWorldPx(mapView.lat, mapView.lng, mapView.z);
      const anchorWx = c.x - W / 2 + (midX - rect.left);
      const anchorWy = c.y - H / 2 + (midY - rect.top);
      pinch = { dist0: dist, z0: mapView.z, anchorLL: worldPxToLatLng(anchorWx, anchorWy, mapView.z) };
      dragStart = null;
    }
    box.classList.add("dragging");
  });

  box.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2 && pinch) {
      const pts = [...pointers.values()];
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const rect = box.getBoundingClientRect();
      const W = box.clientWidth || 600;
      const H = box.clientHeight || 360;
      const z = Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, pinch.z0 + Math.log2(dist / pinch.dist0)));
      const aw = latLngToWorldPx(pinch.anchorLL.lat, pinch.anchorLL.lng, z);
      const ll = worldPxToLatLng(aw.x - (midX - rect.left) + W / 2, aw.y - (midY - rect.top) + H / 2, z);
      mapView.z = z;
      mapView.lat = ll.lat;
      mapView.lng = ll.lng;
      appState.zoom = Math.round(z);
      renderLocalMap();
      updateZoomLabel();
      moved = true;
      return;
    }

    if (pointers.size === 1 && dragStart) {
      const dxPx = e.clientX - dragStart.x;
      const dyPx = e.clientY - dragStart.y;
      if (Math.abs(dxPx) + Math.abs(dyPx) > 4) moved = true;
      const c0 = latLngToWorldPx(dragStart.lat, dragStart.lng, mapView.z);
      const ll = worldPxToLatLng(c0.x - dxPx, c0.y - dyPx, mapView.z);
      mapView.lat = ll.lat;
      mapView.lng = ll.lng;
      renderLocalMap();
    }
  });

  const finishPointer = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try { box.releasePointerCapture(e.pointerId); } catch {}

    if (pointers.size === 1) {
      const p = [...pointers.values()][0];
      dragStart = { x: p.x, y: p.y, lat: mapView.lat, lng: mapView.lng };
      pinch = null;
      return;
    }
    if (pointers.size > 1) return;

    box.classList.remove("dragging");
    dragStart = null;
    pinch = null;

    if (!moved && e.type === "pointerup") {
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const pin = hit && hit.closest ? hit.closest("[data-pin-pid]") : null;
      if (pin) {
        const pid = pin.dataset.pinPid;
        if (pid && pid !== appState.selectedId) {
          selectStaticParcel(pid);
        }
      } else {
        const lbl = hit && hit.closest ? hit.closest("[data-jibun-pt]") : null;
        if (lbl) selectJibunPoint(lbl.dataset.jibunPt, Number(lbl.dataset.lat), Number(lbl.dataset.lng));
      }
    }
  };
  box.addEventListener("pointerup", finishPointer);
  box.addEventListener("pointercancel", finishPointer);

  box.addEventListener("wheel", e => {
    if (mapView.mode !== "local") return;
    e.preventDefault();
    const now = performance.now();
    if (now - mapView.lastWheelAt < 120) return;
    mapView.lastWheelAt = now;
    const rect = box.getBoundingClientRect();
    const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const dir = e.deltaY < 0 ? 1 : -1;
    const base = Math.round(mapView.z);
    const target = Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, base + dir));
    animateLocalZoom(target, anchor);
  }, { passive: false });

  window.addEventListener("resize", () => {
    if (kakaoState.active) return;
    if (mapView.mode !== "local") return;
    renderLocalMap();
  });
}

/* ── 카카오맵 (전국 일반·스카이뷰·지적편집도) ───────────────────────────────
   /api/config의 kakaoJsKey가 있을 때만 SDK를 불러오고, 없거나 6초 안에
   로드되지 않으면 사직동 내장 타일 지도로 그대로 남는다. */
function loadKakaoSdk(key, timeoutMs) {
  return new Promise(resolve => {
    let done = false;
    const finish = ok => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => {
      const old = document.getElementById("kakaoSdkScript");
      if (old) old.remove();
      finish(false);
    }, timeoutMs);
    try {
      const prev = document.getElementById("kakaoSdkScript");
      if (prev) prev.remove();
      const s = document.createElement("script");
      s.id = "kakaoSdkScript";
      s.src = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + encodeURIComponent(key) + "&libraries=services&autoload=false";
      s.async = true;
      s.onload = () => finish(true);
      s.onerror = () => finish(false);
      document.head.appendChild(s);
    } catch (e) {
      finish(false);
    }
  });
}

function setKakaoUiActive(on) {
  const box = document.getElementById("mapBox");
  const local = document.getElementById("localMap");
  const container = document.getElementById("kakaoMapContainer");
  const gBtn = document.getElementById("btnGoogleToggle");
  const frame = document.getElementById("cmGoogleMap");
  const toolbar = document.getElementById("kakaoToolbar");
  const attrib = document.querySelector(".map-box .map-attrib");
  const notice = document.getElementById("mapNotice");
  if (box) box.classList.toggle("kakao-active", !!on);
  if (container) container.style.display = on ? "block" : "none";
  if (local && on) local.style.display = "none";
  if (on) {
    if (frame) frame.style.display = "none";
    if (mapView.mode !== "local") mapView.mode = "local";
  }
  if (gBtn) gBtn.style.display = on ? "none" : "";
  if (toolbar) toolbar.hidden = !on;
  if (attrib) attrib.style.display = on ? "none" : "";
  if (on) {
    if (notice) notice.hidden = true;
  } else {
    updateGoogleFrame();
    updateMapNotice();
  }
}

function setKakaoFallback() {
  kakaoState.activating = false;
  kakaoState.fallbackDone = true;
  if (kakaoState.loadTimer) {
    clearTimeout(kakaoState.loadTimer);
    kakaoState.loadTimer = 0;
  }
  // active가 된 적이 있으면 내장 지도로 되돌린다.
  if (kakaoState.map) {
    try { kakaoState.map = null; } catch (e) {}
  }
  kakaoState.active = false;
  kakaoState.polygons = [];
  kakaoState.polygonKey = "";
  kakaoState.polygonCenter = null;
  kakaoState.polygonLoading = "";
  setKakaoUiActive(false);
  if (mapView.mode === "local") renderLocalMap();
}

/* ══ [2027.01.02.6] .93 1번 — 지도 클릭 좌표 → 필지(지번·PNU) 판정 ══
   카카오 coord2address 는 같은 건물·부속필지 묶음에서 대표 지번만 돌려줘 사직동 93-39 를 93-6 으로 바꿔 놓는다.
   1순위: 서버 /api/quick_parcel?lat&lng — 브이월드 연속지적도(LP_PA_CBND_BUBUN) geomFilter=POINT(lng lat) 로
          클릭 좌표가 실제로 들어간 필지 폴리곤의 PNU·지번을 그대로 받는다.
   브이월드 키 없음·응답 없음(2.2초)·오류·0건일 때만 카카오 coord2address 로 즉시 폴백한다.
   같은 좌표(≈1m)는 한 번 판정한 결과를 재사용한다(브이월드 성공만 캐시). */
const CLICK_PARCEL_TIMEOUT_MS = 2200;
const CLICK_PARCEL_KAKAO_TIMEOUT_MS = 4000;
let _clickParcelSeq = 0;
const _clickParcelCache = {};
function clickParcelCacheKey(lat, lng) {
  return `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;
}
function fetchClickParcelVworld(lat, lng) {
  return new Promise(resolve => {
    let done = false;
    const ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    const timer = setTimeout(() => {
      if (done) return; done = true;
      try { if (ctl) ctl.abort(); } catch (e) {}
      resolve(null);
    }, CLICK_PARCEL_TIMEOUT_MS);
    const finish = d => { if (done) return; done = true; clearTimeout(timer); resolve(d); };
    try {
      fetch(`api/quick_parcel?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
        ctl ? { signal: ctl.signal, cache: "no-store" } : { cache: "no-store" })
        .then(r => (r && r.ok ? r.json() : null))
        .then(d => finish(d && d.ok && (d.jibun || d.address) ? d : null))
        .catch(() => finish(null));
    } catch (e) { finish(null); }
  });
}
function kakaoClickParcelAddress(lat, lng) {
  return new Promise(resolve => {
    const g = kakaoState && kakaoState.geocoder;
    const K = window.kakao;
    if (!g || !K || !K.maps || !K.maps.services || typeof g.coord2Address !== "function") { resolve(""); return; }
    let done = false;
    const timer = setTimeout(() => { if (done) return; done = true; resolve(""); }, CLICK_PARCEL_KAKAO_TIMEOUT_MS);
    const finish = a => { if (done) return; done = true; clearTimeout(timer); resolve(String(a || "").trim()); };
    try {
      g.coord2Address(lng, lat, (result, status) => {
        if (status !== K.maps.services.Status.OK || !result || !result.length) { finish(""); return; }
        const r0 = result[0] || {};
        finish((r0.address && r0.address.address_name) || (r0.road_address && r0.road_address.address_name) || "");
      });
    } catch (e) { finish(""); }
  });
}
async function resolveMapClickParcel(lat, lng, seq) {
  const key = clickParcelCacheKey(lat, lng);
  if (_clickParcelCache[key]) return _clickParcelCache[key];
  const vw = await fetchClickParcelVworld(lat, lng);
  if (seq !== _clickParcelSeq) return null;
  if (vw) {
    const addr = String(vw.address || vw.jibun || "").trim();
    if (addr) {
      const res = { address: addr, pnu: String(vw.pnu || ""), source: "vworld" };
      _clickParcelCache[key] = res;
      return res;
    }
  }
  const kaddr = await kakaoClickParcelAddress(lat, lng);
  if (seq !== _clickParcelSeq) return null;
  return kaddr ? { address: kaddr, pnu: "", source: "kakao" } : null;
}

function setupKakaoMap() {
  if (!(window.kakao && kakao.maps && typeof kakao.maps.Map === "function")) return false;
  const container = document.getElementById("kakaoMapContainer");
  if (!container) return false;

  // 컨테이너를 먼저 보여 주고 같은 크기(map-box 전체)에서 지도를 만든다.
  container.style.display = "block";
  const local = document.getElementById("localMap");
  if (local) local.style.display = "none";

  const p = activeParcel();
  const qParams = new URLSearchParams(window.location.search);
  const qAddr = (qParams.get("addr") || "").trim();
  const qLat = Number(qParams.get("lat"));
  const qLng = Number(qParams.get("lng"));
  const hasQLatLng = qAddr && Number.isFinite(qLat) && Number.isFinite(qLng) && qLat > 30 && qLng > 120;
  /* [2026.12.30.5] .40 — 주소 파라미터 없이 첫 진입하면 98-8 대신 부산광역시청에서 시작(곧 사무소·접속 위치로 이동) */
  const hasSelParam0 = !!(qAddr || String(qParams.get("q") || "").trim() || String(qParams.get("pnu") || "").trim());
  const cp0 = appState.customParcel || null;
  const lat = hasQLatLng ? qLat : (hasSelParam0 ? Number(p && p.lat) : (cp0 && Number.isFinite(Number(cp0.lat)) ? Number(cp0.lat) : MAP_CITY_HALL.lat));
  const lng = hasQLatLng ? qLng : (hasSelParam0 ? Number(p && p.lng) : (cp0 && Number.isFinite(Number(cp0.lng)) ? Number(cp0.lng) : MAP_CITY_HALL.lng));
  const center = new kakao.maps.LatLng(
    Number.isFinite(lat) ? lat : MAP_DEFAULT_CENTER.lat,
    Number.isFinite(lng) ? lng : MAP_DEFAULT_CENTER.lng
  );
  const map = new kakao.maps.Map(container, {
    center: center,
    level: hasQLatLng ? 1 : 3,
    mapTypeId: kakao.maps.MapTypeId.ROADMAP,
    mapTypeControl: false,
    zoomControl: false,
    scaleControl: false,
    draggable: true,
    scrollwheel: true,
  });
  kakaoState.map = map;
  kakaoState.geocoder = (kakao.maps.services && kakao.maps.services.Geocoder)
    ? new kakao.maps.services.Geocoder()
    : null;
  kakaoState.mapType = "ROADMAP";
  kakaoState.districtOn = false;
  kakaoState.roadviewOn = false;
  kakaoState.overlays = [];
  kakaoState.activePin = null;
  kakaoState.activePinKey = "";
  kakaoState.markerKey = "";
  kakaoState.lastParcelKey = "";
  kakaoState.polygons = [];
  kakaoState.polygonKey = "";
  kakaoState.polygonCenter = null;
  kakaoState.polygonLoading = "";
  kakaoState.active = true;
  kakaoState.activating = false;
  if (kakaoState.loadTimer) {
    clearTimeout(kakaoState.loadTimer);
    kakaoState.loadTimer = 0;
  }

  setKakaoUiActive(true);
  setKakaoMapType("ROADMAP");
  syncKakaoToolbar();
  /* [2026.12.30.8] .43 — 5번: 다크모드면 ROADMAP 베이스 타일에만 CSS 필터 */
  try { syncKakaoMapDark(); } catch (e) {}

  // 지도 클릭 → 좌표를 지번 주소로 바꿔 바로 조회(전국 어디든)
  kakao.maps.event.addListener(map, "click", mouseEvent => {
    if (!kakaoState.active) return;
    if (Date.now() < (kakaoState.ignoreMapClickUntil || 0)) return;
    const ll = mouseEvent && mouseEvent.latLng;
    if (!ll) return;
    const clickLat = ll.getLat();
    const clickLng = ll.getLng();
    // 로드뷰 모드: 도로선 오버레이 위에서 클릭한 위치의 실시간 거리뷰를 연다.
    if (kakaoState.roadviewOn) {
      openKakaoRoadviewModal(clickLat, clickLng);
      return;
    }
    /* [2027.01.02.6] .93 1번 — 브이월드 연속지적도 POINT 1순위 → 카카오 coord2address 폴백으로
       클릭 좌표가 실제로 들어간 필지(사직동 93-39)를 고른다(카카오는 부속필지를 대표 지번 93-6 으로 묶어 돌려줌). */
    const clickSeq = ++_clickParcelSeq;
    resolveMapClickParcel(clickLat, clickLng, clickSeq).then(res => {
      if (!res || clickSeq !== _clickParcelSeq) return;
      const addr = String(res.address || "").trim();
      if (!addr) return;
      const inp = document.getElementById("searchInput");
      if (inp) inp.value = addr;
      /* [2027.01.02.7] .94 1번 — 지도에서 직접 누른 필지는 보던 축척 그대로(줌 변경 금지) */
      runAddressLookup(addr, false, { lat: clickLat, lng: clickLng, source: "map_click" });
    });
  });

  kakao.maps.event.addListener(map, "zoom_changed", () => {
    updateZoomLabel();
  });

  try { map.relayout(); } catch (e) {}
  /* [2026.12.30.5] .40 — SDK가 조회 결과보다 늦게 준비된 경우: 이미 도착한 필지(appState.customParcel) 위치로 지도·경계·마커를 다시 맞춘다.
     주소 파라미터 없는 첫 진입은 조회 결과가 도착하기 전에는 98-8 기본 표시를 그리지 않는다. */
  if (appState.customParcel) {
    try { syncKakaoParcel(appState.customParcel, true, true); renderKakaoMarkers(appState.customParcel, true); } catch (e) {}
  }
  // [2026.12.26.6] 지도가 늦게 준비됐을 때(예: ?addr=... 즉시 조회) 비교사례·유사거래 핀을 다시 그린다
  try {
    if (kakaoSimPending && Array.isArray(kakaoSimPending.items) && kakaoSimPending.items.length && !kakaoSimItems.length) {
      renderKakaoSimilarPins(kakaoSimPending.p, kakaoSimPending.items);
    }
    // [2026.12.27.8] 지도가 늦게 준비됐을 때(예: ?addr=... 즉시 조회) 실거래(단지 내 상가)·매물 핀도 다시 그린다
    if (kakaoDealPending && Array.isArray(kakaoDealPending.items) && kakaoDealPending.items.length && !kakaoDealItems.length) {
      renderKakaoDealPins(kakaoDealPending.p, kakaoDealPending.items, kakaoDealPending.opts);
    }
    // [2026.12.27.10] 지도가 늦게 준비됐을 때 반경 점선 원도 다시 그린다
    // [2026.12.27.12] pending 이 비어 있어도 현재 탭 조건으로 다시 동기화(유사거래 500m · 매물 700m)
    if (typeof syncKakaoRadiusCircle === "function") syncKakaoRadiusCircle(desiredRadiusMeters(activeParcel()), activeParcel());
    else if (kakaoRadiusCirclePending) drawKakaoRadiusCircleOverlay();
  } catch (e) {}
  updateZoomLabel();
  return true;
}

function initKakaoMap() {
  if (kakaoState.active || kakaoState.activating || kakaoState.fallbackDone) return;
  kakaoState.activating = true;
  kakaoState.fallbackDone = false;
  const fallback = () => {
    setKakaoFallback();
  };
  fetch("api/config", { cache: "no-store" })
    .then(res => (res && res.ok ? res.json() : null))
    .catch(() => null)
    .then(cfg => {
      const key = cfg && typeof cfg.kakaoJsKey === "string" ? cfg.kakaoJsKey.trim() : "";
      if (!key) {
        fallback();
        return;
      }
      return loadKakaoSdk(key, 6000).then(ok => {
        if (!ok || !(window.kakao && kakao.maps && typeof kakao.maps.load === "function")) {
          fallback();
          return;
        }
        kakaoState.loadTimer = setTimeout(() => {
          if (!kakaoState.active) fallback();
        }, 6000);
        try {
          kakao.maps.load(() => {
            if (kakaoState.active || kakaoState.fallbackDone) return;
            let okSetup = false;
            try {
              okSetup = setupKakaoMap();
            } catch (e) {
              okSetup = false;
            }
            if (!okSetup) fallback();
          });
        } catch (e) {
          fallback();
        }
      });
    })
    .catch(() => fallback());
}

function syncKakaoToolbar() {
  document.querySelectorAll("[data-kakao-type]").forEach(btn => {
    const on = btn.dataset.kakaoType === kakaoState.mapType;
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const dbtn = document.getElementById("btnKakaoDistrict");
  if (dbtn) {
    dbtn.classList.toggle("on", kakaoState.districtOn);
    dbtn.setAttribute("aria-pressed", kakaoState.districtOn ? "true" : "false");
  }
  const rvbtn = document.getElementById("btnKakaoRoadview");
  if (rvbtn) {
    rvbtn.classList.toggle("on", !!kakaoState.roadviewOn);
    rvbtn.setAttribute("aria-pressed", kakaoState.roadviewOn ? "true" : "false");
  }
}

function setKakaoMapType(type) {
  const map = kakaoState.map;
  if (!map) return;
  const next = type === "SKYVIEW" ? "SKYVIEW" : "ROADMAP";
  try {
    map.setMapTypeId(next === "SKYVIEW" ? kakao.maps.MapTypeId.SKYVIEW : kakao.maps.MapTypeId.ROADMAP);
  } catch (e) {
    return;
  }
  kakaoState.mapType = next;
  /* [2026.12.30.8] .43 — 5번: 위성(SKYVIEW)·일반(ROADMAP) 전환 시 타일 필터 자동 해제/적용 */
  try { syncKakaoMapDark(); } catch (e) {}
  // 지도 종류를 바꾸면 겹쳐 그린 지적편집도가 해제되므로 켜져 있으면 다시 얹는다.
  if (kakaoState.districtOn) {
    try { map.addOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); } catch (e) {}
  }
  if (kakaoState.roadviewOn) {
    try { map.addOverlayMapTypeId(kakao.maps.MapTypeId.ROADVIEW); } catch (e) {}
  }
  syncKakaoToolbar();
}

function toggleKakaoRoadview(force, silent) {
  const map = kakaoState.map;
  if (!map) return;
  const next = typeof force === "boolean" ? force : !kakaoState.roadviewOn;
  try {
    if (next) map.addOverlayMapTypeId(kakao.maps.MapTypeId.ROADVIEW);
    else map.removeOverlayMapTypeId(kakao.maps.MapTypeId.ROADVIEW);
  } catch (e) {
    if (!silent) showBibiToast("로드뷰 도로선을 표시할 수 없어요");
    return;
  }
  kakaoState.roadviewOn = next;
  /* [2026.12.30.8] .43 — 5번: 로드뷰 모드 활성 시 타일 필터 자동 해제 */
  try { syncKakaoMapDark(); } catch (e) {}
  const mapEl = document.getElementById("kakaoMapContainer");
  if (mapEl) mapEl.classList.toggle("map-rv-cursor", next);
  if (!next) clearRoadviewCone();
  syncKakaoToolbar();
  if (!silent) showBibiToast(next ? "로드뷰 모드 — 지도에서 위치를 클릭해 주세요" : "로드뷰 모드를 껐습니다");
}

/* 로드뷰 창이 열려 있는 동안 지도 위에 파란 시야각(부채꼴) 핀을 띄운다. */
function clearRoadviewCone() {
  const c = kakaoState.roadviewCone;
  if (c && c.overlay) { try { c.overlay.setMap(null); } catch (e) {} }
  kakaoState.roadviewCone = null;
}

function ensureRoadviewCone(lat, lng) {
  const map = kakaoState.map;
  if (!kakaoState.active || !map || !(window.kakao && kakao.maps)) return;
  clearRoadviewCone();
  try {
    const el = document.createElement("div");
    el.className = "rv-cone";
    el.innerHTML = `<svg viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M36 36 L20 10 A30 30 0 0 1 52 10 Z" fill="rgba(59,130,246,.42)" stroke="#2563eb" stroke-width="2"/><path d="M36 36 L28 12" stroke="rgba(96,165,250,.9)" stroke-width="1.2"/><path d="M36 36 L44 12" stroke="rgba(96,165,250,.9)" stroke-width="1.2"/><circle cx="36" cy="36" r="5.5" fill="#2563eb" stroke="#ffffff" stroke-width="2"/></svg>`;
    const overlay = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(Number(lat), Number(lng)),
      content: el, xAnchor: 0.5, yAnchor: 0.5, zIndex: 6, clickable: false,
    });
    overlay.setMap(map);
    kakaoState.roadviewCone = { overlay, el };
  } catch (e) {}
}

function rotateRoadviewCone(pan) {
  const c = kakaoState.roadviewCone;
  if (c && c.el) { try { c.el.style.transform = `rotate(${Number(pan) || 0}deg)`; } catch (e) {} }
}

function relayoutRoadviewModal() {
  try { if (kakaoState.roadview && typeof kakaoState.roadview.relayout === "function") kakaoState.roadview.relayout(); } catch (e) {}
}

/* 카카오 실시간 로드뷰 — 약관상 캡처·저장하지 않고 위젯으로만 표시한다.
   [2027.01.02.2] .89 3번 — 단일 컴포넌트(modules/exterior_roadview.js)로 통합(매물관리·건물 탭과 같은 구현). */
function renderKakaoRoadviewInto(box, msgEl, lat, lng) {
  if (!box) return;
  if (!window.ExteriorRoadview) {
    if (msgEl) msgEl.textContent = "카카오 지도를 불러온 뒤 로드뷰를 볼 수 있어요.";
    return;
  }
  const res = ExteriorRoadview.mount(box, msgEl, lat, lng, {
    onViewpoint: (vp) => { try { if (vp && vp.pan !== undefined && vp.pan !== null) rotateRoadviewCone(vp.pan); } catch (e) {} },
    onPosition: (p) => {
      try { if (p && kakaoState.roadviewCone && kakaoState.roadviewCone.overlay) kakaoState.roadviewCone.overlay.setPosition(p); } catch (e) {}
    }
  });
  if (res && res.ok && res.rv) kakaoState.roadview = res.rv;
}

function openKakaoRoadviewModal(lat, lng) {
  appState.roadviewModalOpen = true;
  ensureRoadviewCone(lat, lng);
  openModal("🛣️ 로드뷰",
    `<div id="rvBox" style="width:100%;height:320px;min-height:220px;border-radius:10px;overflow:hidden;background:#0f172a;"></div>` +
    `<div id="rvMsg" style="font-size: var(--fs-body);color:var(--ink-muted);margin-top:8px;min-height:18px;">가장 가까운 로드뷰를 불러오는 중…</div>` +
    `<div style="font-size: var(--fs-body);color:var(--ink-muted);margin-top:4px;">로드뷰 안내 ${helpTipHtml(`<span class="vh-title">로드뷰 안내</span><span class="vh-row">· ※ 카카오 실시간 로드뷰 · 화면 캡처·저장 없음</span>`, "로드뷰 안내 보기")}</div>`
  );
  const card = document.querySelector("#infoModal .modal-card");
  if (card) { card.classList.add("rv-modal"); card.classList.remove("rv-max"); card.style.width = ""; card.style.height = ""; card.style.position = ""; }
  const mx = document.getElementById("btnRvMax");
  if (mx) {
    mx.style.display = "";
    mx.textContent = "⤢ 최대화";
    mx.onclick = () => {
      if (!card) return;
      // 사용자가 크기조절(resize:both)로 드래그한 인라인 width/height 가 .rv-max CSS를 덮지 않도록 초기화
      card.style.width = "";
      card.style.height = "";
      const on = card.classList.toggle("rv-max");
      mx.textContent = on ? "⤡ 원래 크기" : "⤢ 최대화";
      relayoutRoadviewModal();
      setTimeout(relayoutRoadviewModal, 70);
      setTimeout(relayoutRoadviewModal, 280);
      setTimeout(relayoutRoadviewModal, 460);
    };
  }
  try {
    const rb = document.getElementById("rvBox");
    if (rb && typeof ResizeObserver !== "undefined" && !kakaoState._rvRO) {
      let t = null;
      kakaoState._rvRO = new ResizeObserver(() => {
        if (t) clearTimeout(t);
        t = setTimeout(relayoutRoadviewModal, 80);
      });
      kakaoState._rvRO.observe(rb);
    }
  } catch (e) {}
  setTimeout(() => {
    renderKakaoRoadviewInto(document.getElementById("rvBox"), document.getElementById("rvMsg"), lat, lng);
  }, 60);
}

function toggleKakaoDistrict(force) {
  const map = kakaoState.map;
  if (!map) return;
  const next = typeof force === "boolean" ? force : !kakaoState.districtOn;
  try {
    if (next) map.addOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT);
    else map.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT);
  } catch (e) {
    return;
  }
  kakaoState.districtOn = next;
  syncKakaoToolbar();
}

function kakaoZoomBy(step) {
  const map = kakaoState.map;
  if (!map) return;
  const cur = Number(map.getLevel()) || 3;
  const next = Math.max(1, Math.min(14, cur + step));
  if (next === cur) return;
  map.setLevel(next);
  updateZoomLabel();
}

function kakaoParcelPos(p) {
  const lat = Number(p && p.lat);
  const lng = Number(p && p.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat === 0 && lng === 0) return null;
  return new kakao.maps.LatLng(lat, lng);
}

function syncKakaoParcel(p, forceCenter, resetZoom) {
  const map = kakaoState.map;
  if (!kakaoState.active || !map || !p) return;
  const pos = kakaoParcelPos(p);
  if (!pos) return;
  const key = `${p.id || ""}:${Number(p.lat).toFixed(6)}:${Number(p.lng).toFixed(6)}`;
  const changed = kakaoState.lastParcelKey !== key;
  if (changed || forceCenter) {
    /* [2027.01.02.7] .94 1번 — 지도 클릭으로 조회한 필지는 사용자가 보던 축척(줌 레벨)을 그대로 유지한다.
       폴리곤이 화면 밖으로 벗어날 때만 최소한의 panTo 만 하고, 확대/축소는 하지 않는다. */
    if (lookupKeepZoomHeld()) {
      try {
        const view = map.getBounds();
        if (!(view && typeof view.contain === "function" && view.contain(pos))) map.panTo(pos);
      } catch (e) {}
      kakaoState.lastParcelKey = key;
    } else {
      // 검색 및 필지 선택 시 최대 확대(레벨 1)로 선명하게 보여 준다.
      const targetLevel = 1;
      if (resetZoom || changed || forceCenter) {
        try { map.setLevel(targetLevel, { anchor: pos }); } catch (e) { map.setLevel(targetLevel); }
      }
      map.setCenter(pos);
      kakaoState.lastParcelKey = key;
    }
  }
  renderKakaoActivePin(p);
  loadAndDrawKakaoPolygon(typeof p.pnu === "string" ? p.pnu.trim() : "");
}

/* ── 메인 카카오맵 유사거래 핀 연동 ───────────────────────────── */
let kakaoSimOverlays = [];
let kakaoSimItems = [];
let kakaoSimSelected = -1;
let kakaoSimPending = null;

/* ── [2026.12.27.12] 선택한 필지 경계 하이라이트 ─────────────────────────────
   · 유사거래 · 매물 · 비교사례 핀/리스트를 선택하면 그 필지의 지적 경계를 핀과 같은 색(반투명)으로 덮어 표시.
   · 메인 분석 필지의 파란 테두리(kakaoState.polygons)는 절대 지우지 않는다(별도 레이어).
   · 다른 항목 선택 · 탭 전환 · 새 조회(preview) 시 이전 하이라이트 제거. 실패하면 조용히 핀만 강조. */
let kakaoHighlightPolys = [];
let kakaoHighlightKey = "";
let kakaoHighlightSeq = 0;
const _kakaoHighlightCache = {};
function clearKakaoHighlightPolygon() {
  kakaoHighlightSeq += 1;
  for (let i = 0; i < kakaoHighlightPolys.length; i++) {
    try { kakaoHighlightPolys[i].setMap(null); } catch (e) {}
  }
  kakaoHighlightPolys = [];
  kakaoHighlightKey = "";
}
function _drawKakaoHighlightPolygons(polys, color) {
  if (!kakaoState.active || !kakaoState.map || typeof kakao === "undefined" || !kakao || !kakao.maps || typeof kakao.maps.Polygon !== "function") return false;
  let drawn = 0;
  (polys || []).forEach(rings => {
    if (!Array.isArray(rings) || !rings.length) return;
    const path = [];
    rings.forEach(ring => {
      if (!Array.isArray(ring) || ring.length < 3) return;
      const latlngs = [];
      ring.forEach(c => {
        if (!Array.isArray(c) || c.length < 2) return;
        const la = Number(c[0]), lo = Number(c[1]);
        if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
        latlngs.push(new kakao.maps.LatLng(la, lo));
      });
      if (latlngs.length >= 3) path.push(latlngs);
    });
    if (!path.length) return;
    try {
      const pg = new kakao.maps.Polygon({
        map: kakaoState.map,
        path: path,
        strokeWeight: 2.4,
        strokeColor: color,
        strokeOpacity: 0.95,
        strokeStyle: "solid",
        fillColor: color,
        fillOpacity: 0.26,
        zIndex: 2,
      });
      kakaoHighlightPolys.push(pg);
      drawn += 1;
    } catch (e) {}
  });
  return drawn > 0;
}
function showKakaoHighlightPolygon(lat, lng, color, key) {
  const la = Number(lat), lo = Number(lng);
  const col = color || "#2563eb";
  if (!Number.isFinite(la) || !Number.isFinite(lo) || la === 0 || lo === 0) { clearKakaoHighlightPolygon(); return; }
  const k = key || (la.toFixed(6) + "," + lo.toFixed(6) + "|" + col);
  if (k === kakaoHighlightKey && kakaoHighlightPolys.length) return;
  clearKakaoHighlightPolygon();
  kakaoHighlightKey = k;
  const seq = ++kakaoHighlightSeq;
  const ck = la.toFixed(6) + "," + lo.toFixed(6);
  const cached = _kakaoHighlightCache[ck];
  if (cached && Array.isArray(cached.polygons) && cached.polygons.length) {
    if (!_drawKakaoHighlightPolygons(cached.polygons, col)) clearKakaoHighlightPolygon();
    return;
  }
  fetch(`api/quick_parcel?lat=${encodeURIComponent(la)}&lng=${encodeURIComponent(lo)}`)
    .then(r => r.json())
    .then(qp => {
      if (seq !== kakaoHighlightSeq || k !== kakaoHighlightKey) return;
      if (qp && qp.ok && Array.isArray(qp.polygons) && qp.polygons.length) {
        _kakaoHighlightCache[ck] = { polygons: qp.polygons, pnu: qp.pnu || "" };
        if (!_drawKakaoHighlightPolygons(qp.polygons, col)) clearKakaoHighlightPolygon();
      }
    })
    .catch(() => {});
}

function clearKakaoSimilarPins() {
  clearKakaoHighlightPolygon();
  for (let i = 0; i < kakaoSimOverlays.length; i++) {
    try { kakaoSimOverlays[i].setMap(null); } catch (e) {}
  }
  kakaoSimOverlays = [];
  kakaoSimItems = [];
  kakaoSimSelected = -1;
  kakaoSimPending = null;
}

function selectKakaoSimilarPin(idx, panTo) {
  kakaoSimSelected = idx;
  document.querySelectorAll(".sim-item-row").forEach(row => {
    const isSel = Number(row.dataset.simIdx) === idx;
    row.classList.toggle("sel", isSel);
    if (isSel && !panTo && row.scrollIntoView) {
      try { row.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
    }
  });
  document.querySelectorAll("#mapBox .km-sim-pin").forEach(pin => {
    const ids = String(pin.dataset.simIdxs || pin.dataset.simIdx || "").split(",");
    pin.classList.toggle("sel", ids.indexOf(String(idx)) !== -1);
  });
  const it = kakaoSimItems[idx];
  if (it) {
    const col = it.sameComplex ? "#d97706" : "#2563eb";
    showKakaoHighlightPolygon(it.lat, it.lng, col, "sim:" + idx);
    if (panTo && kakaoState.active && kakaoState.map) {
      if (Number.isFinite(it.lat) && Number.isFinite(it.lng) && it.lat !== 0 && it.lng !== 0) {
        try { kakaoState.map.panTo(new kakao.maps.LatLng(it.lat, it.lng)); } catch (e) {}
      }
    }
  } else {
    clearKakaoHighlightPolygon();
  }
}

/* 같은 좌표 묶음 계산 — 동일 단지(대상 단지 자기 거래) 겹침은 `동일 단지 N건` 배지 1개,
   다른 단지·필지의 여러 건은 대표 번호 핀 + `×N` 배지로 표시한다. */
function groupKakaoSimilarPins(items) {
  const groups = [];
  const byKey = {};
  (items || []).forEach((it, idx) => {
    if (!it) return;
    const la = Number(it.lat), lo = Number(it.lng);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || la === 0 || lo === 0) return;
    const key = la.toFixed(5) + "," + lo.toFixed(5);
    let g = byKey[key];
    if (!g) { g = { key: key, lat: la, lng: lo, idxs: [] }; byKey[key] = g; groups.push(g); }
    g.idxs.push(idx);
  });
  return groups;
}
function renderKakaoSimilarPins(p, items) {
  clearKakaoSimilarPins();
  // [2026.12.26.6] 지도(Kakao SDK)가 조회 결과보다 늦게 준비된 경우를 대비해 마지막 핀 목록을 기억한다
  kakaoSimPending = { p: p, items: Array.isArray(items) ? items : [] };
  const map = kakaoState.map;
  if (!kakaoState.active || !map || !Array.isArray(items) || !items.length) return;
  kakaoSimItems = items;
  const bounds = new kakao.maps.LatLngBounds();
  let hasAny = false;
  if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
    bounds.extend(new kakao.maps.LatLng(Number(p.lat), Number(p.lng)));
  }
  const groups = groupKakaoSimilarPins(items);
  groups.forEach(g => {
    const firstIdx = g.idxs[0];
    const it = items[firstIdx];
    const n = g.idxs.length;
    const sameGroup = g.idxs.every(i => items[i] && items[i].sameComplex);
    const pos = new kakao.maps.LatLng(g.lat, g.lng);
    const el = document.createElement("button");
    el.type = "button";
    el.className = "km-sim-pin" + ((sameGroup && n > 1) ? " km-sim-same" : "") + (n > 1 ? " km-sim-multi" : "");
    el.dataset.simIdx = String(firstIdx);
    el.dataset.simIdxs = g.idxs.join(",");
    if (sameGroup && n > 1) {
      el.innerHTML = `${escapeHtml(it.scope || "동일 단지")} <b>${n}건</b>`;
    } else {
      el.textContent = String(firstIdx + 1);
      if (n > 1) {
        const badge = document.createElement("span");
        badge.className = "km-sim-mult";
        badge.textContent = "×" + n;
        el.appendChild(badge);
      }
    }
    el.removeAttribute("title");
    const suppressMapClick = ev => {
      kakaoState.ignoreMapClickUntil = Date.now() + 700;
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    };
    el.addEventListener("pointerdown", suppressMapClick);
    el.addEventListener("mousedown", suppressMapClick);
    el.addEventListener("touchstart", suppressMapClick, { passive: true });
    let _pinHoverOv = null;
    el.addEventListener("mouseenter", () => {
      try {
        if (_pinHoverOv) _pinHoverOv.setMap(null);
        const hEl = document.createElement("div");
        /* [2026.12.31.6] .52 6번 — 좁고 길던 비교사례 핀 툴팁을 3줄 좌우 배치로 정리
           줄1: #번호 · 금액 / 줄2: 2026.09 거래(좌) · 대지 45.2평 (평당 502만)(우) / 줄3: 지번(작고 흐리게) */
        hEl.style.cssText = "background:#0f172a;color:#f8fafc;border:1.5px solid #fcd34d;border-radius:10px;padding:8px 11px;font-size:var(--fs-body);line-height:1.45;box-shadow:0 8px 20px rgba(0,0,0,.38);pointer-events:none;white-space:normal;min-width:168px;max-width:270px;";
        const parts3 = String(it.subText || "").split(" · ").map(x => x.trim()).filter(Boolean);
        const dateT = it.dateText || parts3.find(x => /^\d{4}[.\-]\d{2}$/.test(x)) || "";
        const areaT = it.areaText || parts3.find(x => /(평|㎡)$/.test(x)) || "";
        const unitT = it.unitText || "";
        const distT = parts3.find(x => /^\d+(\.\d+)?m$/.test(x)) || "";
        const numLabel = (sameGroup && n > 1) ? `${escapeHtml(it.scope || "동일 단지")} ${n}건` : `#${firstIdx + 1}`;
        const extra = n > 1 ? ` · 외 ${n - 1}건` : "";
        const line2L = [dateT ? `${dateT} 거래` : "", distT].filter(Boolean).join(" · ");
        const line2R = areaT + (unitT ? ` <span style="color:#94a3b8;font-weight:600;">(${escapeHtml(unitT)})</span>` : "");
        hEl.innerHTML =
          `<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">` +
            `<span style="font-weight:900;color:#fcd34d;white-space:nowrap;">${numLabel} · ${escapeHtml(it.amountText || "-")}${extra}</span>` +
          `</div>` +
          `<div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-top:1px;font-size:var(--fs-sub);">` +
            `<span style="color:#e2e8f0;white-space:nowrap;">${escapeHtml(line2L || "-")}</span>` +
            `<span style="color:#e2e8f0;text-align:right;white-space:nowrap;">${line2R}</span>` +
          `</div>` +
          `<div style="margin-top:1px;font-size:var(--fs-sub);font-weight:600;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:250px;">${escapeHtml(it.title || "-")}</div>`;
        _pinHoverOv = new kakao.maps.CustomOverlay({ position: pos, content: hEl, yAnchor: 1.55, zIndex: 25 });
        _pinHoverOv.setMap(map);
      } catch (e) {}
    });
    el.addEventListener("mouseleave", () => {
      if (_pinHoverOv) { try { _pinHoverOv.setMap(null); } catch (e) {} _pinHoverOv = null; }
    });
    el.addEventListener("click", async ev => {
      suppressMapClick(ev);
      selectKakaoSimilarPin(firstIdx, false);
    });
    el.addEventListener("dblclick", ev => {
      suppressMapClick(ev);
      const addr = String(it.title || "").trim();
      if (!addr) return;
      const inp = document.getElementById("searchInput");
      if (inp) inp.value = addr;
      runAddressLookup(addr, false, { lat: it.lat, lng: it.lng });
    });
    const ov = new kakao.maps.CustomOverlay({
      position: pos,
      content: el,
      yAnchor: 1,
      zIndex: 8,
    });
    ov.setMap(map);
    kakaoSimOverlays.push(ov);
    bounds.extend(pos);
    hasAny = true;
  });
  /* [2027.01.02.7] .94 1번 — 지도 클릭 조회 중에는 비교사례·거래 핀을 그려도 축척를 바꾸지 않는다(보던 배율 유지) */
  if (hasAny && !_keepMaxZoomOnce && !lookupKeepZoomHeld()) {
    try { map.setBounds(bounds, 60, 60, 60, 60); } catch (e) {}
  }
  _keepMaxZoomOnce = false;
}

/* ── 메인 카카오맵 실거래(🏪 단지 내 상가)·매물 번호 핀 연동 [2026.12.27.8] ─────
   · 좌표(lat·lng)가 있는 항목만 번호 핀으로 찍고, 같은 좌표(동일 단지)는 `번호 ×N` 배지 하나로 묶는다.
   · 리스트의 번호 배지·행 클릭 ↔ 핀 선택 연동. 탭을 벗어나면 clearKakaoDealPins 로 모두 정리. */
let kakaoDealOverlays = [];
let kakaoDealItems = [];
let kakaoDealSelected = -1;
let kakaoDealPending = null;

function clearKakaoDealPins() {
  clearKakaoHighlightPolygon();
  for (let i = 0; i < kakaoDealOverlays.length; i++) {
    try { kakaoDealOverlays[i].setMap(null); } catch (e) {}
  }
  kakaoDealOverlays = [];
  kakaoDealItems = [];
  kakaoDealSelected = -1;
  kakaoDealPending = null;
}

function selectKakaoDealPin(idx, panTo) {
  kakaoDealSelected = idx;
  document.querySelectorAll("[data-deal-idx]").forEach(row => {
    const isSel = Number(row.dataset.dealIdx) === idx;
    row.classList.toggle("sel", isSel);
    if (isSel && row.scrollIntoView) {
      try { row.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
    }
  });
  document.querySelectorAll("#mapBox .km-deal-pin").forEach(pin => {
    const ids = String(pin.dataset.dealIdxs || pin.dataset.dealIdx || "").split(",");
    pin.classList.toggle("sel", ids.indexOf(String(idx)) !== -1);
  });
  const it = kakaoDealItems[idx];
  if (it) {
    showKakaoHighlightPolygon(it.lat, it.lng, "#2563eb", "deal:" + idx);
    if (panTo && kakaoState.active && kakaoState.map) {
      const la = Number(it.lat), lo = Number(it.lng);
      if (Number.isFinite(la) && Number.isFinite(lo) && la !== 0 && lo !== 0) {
        try { kakaoState.map.panTo(new kakao.maps.LatLng(la, lo)); } catch (e) {}
      }
    }
  } else {
    clearKakaoHighlightPolygon();
  }
}

function renderKakaoDealPins(p, items, opts) {
  clearKakaoDealPins();
  const list = Array.isArray(items) ? items : [];
  kakaoDealPending = { p: p, items: list, opts: opts || {} };
  const map = kakaoState.map;
  if (!kakaoState.active || !map || !list.length) return;
  kakaoDealItems = list;
  const isShop = !!(opts && opts.shop);
  const modeCls = isShop ? "km-deal-shop" : "km-deal-listings";
  const bounds = new kakao.maps.LatLngBounds();
  let hasAny = false;
  if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
    bounds.extend(new kakao.maps.LatLng(Number(p.lat), Number(p.lng)));
  }
  const groups = groupKakaoSimilarPins(list);
  groups.forEach(g => {
    const firstIdx = g.idxs[0];
    const it = list[firstIdx];
    const n = g.idxs.length;
    const pos = new kakao.maps.LatLng(g.lat, g.lng);
    const el = document.createElement("button");
    el.type = "button";
    el.className = "km-sim-pin km-deal-pin " + modeCls + (n > 1 ? " km-sim-multi" : "");
    el.dataset.dealIdx = String(firstIdx);
    el.dataset.dealIdxs = g.idxs.join(",");
    el.textContent = String(firstIdx + 1);
    if (n > 1) {
      const badge = document.createElement("span");
      badge.className = "km-sim-mult";
      badge.textContent = "×" + n;
      el.appendChild(badge);
    }
    el.removeAttribute("title");
    const suppressMapClick = ev => {
      kakaoState.ignoreMapClickUntil = Date.now() + 700;
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    };
    el.addEventListener("pointerdown", suppressMapClick);
    el.addEventListener("mousedown", suppressMapClick);
    el.addEventListener("touchstart", suppressMapClick, { passive: true });
    let _pinHoverOv = null;
    el.addEventListener("mouseenter", () => {
      try {
        if (_pinHoverOv) _pinHoverOv.setMap(null);
        const hEl = document.createElement("div");
        hEl.style.cssText = "background:#0f172a;color:#f8fafc;border:1.5px solid #fcd34d;border-radius:10px;padding:7px 10px;font-size: var(--fs-body);line-height:1.45;box-shadow:0 8px 20px rgba(0,0,0,.38);white-space:nowrap;pointer-events:none;";
        const head = `#${firstIdx + 1} ${escapeHtml(it.title || it.name || "-")}`;
        const sub = isShop
          ? `${escapeHtml(it.amountText || "-")}${it.dateText ? ` · ${escapeHtml(it.dateText)}` : ""}${it.distNum ? ` · ${Math.round(it.distNum)}m` : ""}`
          : `${escapeHtml(it.priceText || "-")}${it.tradeType ? ` · ${escapeHtml(it.tradeType)}` : ""}${it.floor ? ` · ${escapeHtml(it.floor)}` : ""}${it.distM > 0 ? ` · ${Math.round(it.distM)}m` : ""}`;
        const extra = n > 1 ? ` · 외 ${n - 1}건` : "";
        hEl.innerHTML = `<div style="font-weight:800;color:#fcd34d;">${head}</div><div>${sub}${extra}</div>`;
        _pinHoverOv = new kakao.maps.CustomOverlay({ position: pos, content: hEl, yAnchor: 1.55, zIndex: 25 });
        _pinHoverOv.setMap(map);
      } catch (e) {}
    });
    el.addEventListener("mouseleave", () => {
      if (_pinHoverOv) { try { _pinHoverOv.setMap(null); } catch (e) {} _pinHoverOv = null; }
    });
    el.addEventListener("click", ev => {
      suppressMapClick(ev);
      selectKakaoDealPin(firstIdx, false);
    });
    const ov = new kakao.maps.CustomOverlay({
      position: pos,
      content: el,
      yAnchor: 1,
      zIndex: 8,
    });
    ov.setMap(map);
    kakaoDealOverlays.push(ov);
    bounds.extend(pos);
    hasAny = true;
  });
  /* [2027.01.02.7] .94 1번 — 지도 클릭 조회 중에는 비교사례·거래 핀을 그려도 축척를 바꾸지 않는다(보던 배율 유지) */
  if (hasAny && !_keepMaxZoomOnce && !lookupKeepZoomHeld()) {
    try { map.setBounds(bounds, 60, 60, 60, 60); } catch (e) {}
  }
  _keepMaxZoomOnce = false;
}

/* ── [2026.12.27.10] 지도 반경 점선 원 ─────────────────────────────────────
   · 매물 탭에서 직방 상가(반경 700m) 매물을 볼 때 → 700m
   · 유사거래 탭에서 상업·업무 또는 🏪 단지 내 상가 등 반경 500m 인근 실거래를 볼 때 → 500m
   · 그 밖의 탭·필지에서는 즉시 제거. 카카오맵 Circle(점선·반투명·클릭 비간섭)로 절제되게 표시. */
let kakaoRadiusCircle = null;
let kakaoRadiusCirclePending = null;
let kakaoRadiusCircleKey = "";

/* [2027.01.02.2] .89 1번 — 유사거래 · 아파트 탭 반경 필터 단일 헬퍼.
   좌표가 있는 항목은 실제 거리(Haversine) <= 반경만 남기고 distNum/distText/dist_m 을 실제 거리로 바꾼다.
   좌표가 없는 항목은 기존 표시 거리(distNum)가 반경 이하일 때만 남긴다. */
function similarAptRadiusFilter(items, p, radiusM) {
  const rad = Number(radiusM) > 0 ? Number(radiusM) : 500;
  const lat = Number(p && p.lat), lng = Number(p && p.lng);
  const haveTarget = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;
  const out = [];
  (items || []).forEach(it => {
    if (!it) return;
    if (haveTarget && tradeHasCoord(it)) {
      const d = cmapHaversine(lat, lng, Number(it.lat), Number(it.lng));
      if (!Number.isFinite(d) || d > rad) return;
      const dm = Math.round(d);
      out.push(Object.assign({}, it, {
        distNum: dm, dist_m: Math.round(d * 10) / 10,
        distText: dm < 1000 ? `${dm}m` : `${(dm / 1000).toFixed(1)}km`,
      }));
      return;
    }
    if (Number(it.distNum) <= rad) out.push(it);
  });
  return out;
}

function desiredRadiusMeters(p) {
  if (!p) return 0;
  const pk = String(p.propKind || "");
  const aptCom = p.aptCommercial || null;
  const showAptSwitch = !!(pk === "아파트" && aptCom && aptCom.available);
  const dtab = appState.dtab;
  /* [2026.12.28.3] 추정시세 탭 — 비교사례를 고르는 반경(500m)을 지도에 점선 원으로 표시.
     comp_radius_m === 500 또는 반경 500m 비교사례이면 500m. 다른 탭으로 이동하면 즉시 제거(0). */
  if (dtab === "valuation") {
    if (isUnknownKindParcel(p)) return 0;
    const use = (typeof activeValuation === "function") ? activeValuation(p) : null;
    if (!use) return 0;
    const vv = p.valuation || {};
    const rm = Number(use.comp_radius_m || vv.comp_radius_m || 0);
    const hasComps = (Array.isArray(use.comps) ? use.comps.length : 0) > 0;
    /* [2027.01.01.20] .86 1번 — 공장·창고는 반경 확장(1km·2km) 시 실제로 쓴 반경을 그대로 표시. 다른 유형은 500m 그대로. */
    if (rm > 0 && hasComps) return rm;
    if (!rm && hasComps) return 500;
    return 0;
  }
  if (dtab === "listings") {
    /* [2027.01.02.2] .89 2번 — 단지 내 상가 탭 반경 300m → 500m(유사거래 아파트/상가와 통일) · 점선 원 표시 */
    if (showAptSwitch && appState.dealAptView === "shop") return 500;
    const lm = p.listingMeta || null;
    const hasItems = (p.listingItems || []).length > 0;
    if (!lm || !hasItems) return 0;
    if (Number(lm.radius_m) === 700) return 700;
    // [2026.12.27.12] radius_m 이 비어도 '주변(반경) 매물'이면 700m — 아파트 단지 매물(exact, radius_m 없음)은 제외
    const lbl = String(lm.label || "") + " " + String(lm.note || "");
    if (String(lm.scope || "") === "nearby" || /700m/.test(lbl)) return 700;
    return 0;
  }
  if (dtab === "similar") {
    if (showAptSwitch && appState.similarAptView === "shop") return 500;
    const sm = p.similarMeta || null;
    /* [2027.01.02.1] .88 3번 — 아파트 탭에서도 단지 내 상가 탭과 동일하게 반경 점선 원(sm.radius_m 또는 500m) 표시 */
    if (showAptSwitch) return (sm && Number(sm.radius_m) > 0) ? Number(sm.radius_m) : 500;
    if (sm && Number(sm.radius_m) > 0) return Number(sm.radius_m);
    // [2026.12.27.12] radius_m 누락 보완 — 비아파트 유사거래는 항상 반경 500m 주변 실거래
    if (pk !== "아파트" && (p.similarItems || []).length > 0) return 500;
    return 0;
  }
  return 0;
}

function clearKakaoRadiusCircleOverlay() {
  if (kakaoRadiusCircle) { try { kakaoRadiusCircle.setMap(null); } catch (e) {} }
  kakaoRadiusCircle = null;
  kakaoRadiusCircleKey = "";
}

function kakaoRadiusIsDark() {
  const t = document.documentElement.getAttribute("data-theme");
  if (t === "dark") return true;
  if (t === "light") return false;
  try { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); } catch (e) { return false; }
}

function drawKakaoRadiusCircleOverlay(fitBounds) {
  const pend = kakaoRadiusCirclePending;
  const map = kakaoState.map;
  if (!pend || !kakaoState.active || !map || typeof kakao === "undefined" || !kakao || !kakao.maps || typeof kakao.maps.Circle !== "function") {
    clearKakaoRadiusCircleOverlay();
    return;
  }
  const key = `${Number(pend.lat).toFixed(6)},${Number(pend.lng).toFixed(6)},${Number(pend.radius)}`;
  if (kakaoRadiusCircle && kakaoRadiusCircleKey === key) {
    // [2026.12.27.12] 같은 원이라도 지도에서 빠졌으면(다른 오버레이가 setMap(null) 등) 다시 붙인다.
    try {
      if (typeof kakaoRadiusCircle.getMap === "function" && !kakaoRadiusCircle.getMap()) kakaoRadiusCircle.setMap(map);
    } catch (e) {}
    return;
  }
  clearKakaoRadiusCircleOverlay();
  try {
    const dark = kakaoRadiusIsDark();
    kakaoRadiusCircle = new kakao.maps.Circle({
      center: new kakao.maps.LatLng(Number(pend.lat), Number(pend.lng)),
      radius: Number(pend.radius),
      strokeWeight: 1.6,
      strokeColor: dark ? "#93C5FD" : "#2563EB",
      strokeOpacity: 0.7,
      strokeStyle: "dashed",
      fillColor: dark ? "#60A5FA" : "#2563EB",
      fillOpacity: 0.05,
      zIndex: 1,
    });
    kakaoRadiusCircle.setMap(map);
    kakaoRadiusCircleKey = key;
    // [2026.12.27.10] 원을 새로 그릴 때만 지도 시야를 원 전체가 보이게 맞춘다(인근 핀만 가까워도 원이 보이도록).
    //   같은 조건의 재렌더(필터 변경 등)에서는 사용자가 조절한 시야를 건드리지 않는다.
    if (fitBounds !== false) {
      try {
        const la = Number(pend.lat), lo = Number(pend.lng), r = Number(pend.radius);
        const dLat = r / 111320;
        const dLng = r / (111320 * Math.cos(la * Math.PI / 180));
        const cb = new kakao.maps.LatLngBounds(
          new kakao.maps.LatLng(la - dLat, lo - dLng),
          new kakao.maps.LatLng(la + dLat, lo + dLng)
        );
        map.setBounds(cb, 30, 30, 30, 30);
      } catch (e) {}
    }
  } catch (e) {
    kakaoRadiusCircle = null;
    kakaoRadiusCircleKey = "";
  }
}

function syncKakaoRadiusCircle(radiusM, p) {
  const parcel = p || activeParcel();
  const la = Number(parcel && parcel.lat), lo = Number(parcel && parcel.lng);
  const r = Number(radiusM) || 0;
  const badge = document.getElementById("mapRadiusBadge");
  if (!(r > 0) || !Number.isFinite(la) || !Number.isFinite(lo) || la === 0 || lo === 0) {
    kakaoRadiusCirclePending = null;
    clearKakaoRadiusCircleOverlay();
    if (badge) badge.hidden = true;
    return;
  }
  kakaoRadiusCirclePending = { lat: la, lng: lo, radius: r };
  const btxt = document.getElementById("mapRadiusBadgeText");
  if (btxt) btxt.textContent = `반경 ${fmtRadiusM(r)}`;
  if (badge) badge.hidden = false;
  /* [2027.01.02.7] .94 1번 — 지도 클릭 조회에서는 반경 원을 그리되 반경 500m에 맞춰 축척을 바꾸지 않는다 */
  drawKakaoRadiusCircleOverlay(!lookupKeepZoomHeld());
}

function refreshKakaoRadiusCircleTheme() {
  try {
    if (kakaoRadiusCirclePending) {
      clearKakaoRadiusCircleOverlay();
      drawKakaoRadiusCircleOverlay(false);
    }
  } catch (e) {}
}

/* ── 필지 경계 폴리곤 (VWorld 연속지적도, 콘마켓식 파란 강조) ───────────── */
function clearKakaoPolygons() {
  const polys = kakaoState.polygons || [];
  for (let i = 0; i < polys.length; i++) {
    try { polys[i].setMap(null); } catch (e) {}
  }
  kakaoState.polygons = [];
  kakaoState.polygonKey = "";
  kakaoState.polygonCenter = null;
}

function kakaoFitPolygonGentle(polys) {
  // 필지가 이미 화면 안에 들어오면 지도를 움직이지 않는다. 화면 밖으로 넘칠 때만 부드럽게 panTo(필요하면 살짝 zoom-out).
  const map = kakaoState.map;
  if (!map || !Array.isArray(polys) || !polys.length) return;
  /* [2027.01.02.7] .94 1번 — 지도에서 직접 누른 필지는 그 자리에 이미 보이고 있으므로 축척를 건드리지 않는다(줌 축소 금지) */
  if (lookupKeepZoomHeld()) return;
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  polys.forEach(rings => {
    const outer = Array.isArray(rings) ? rings[0] : null;
    if (!Array.isArray(outer)) return;
    outer.forEach(c => {
      if (!Array.isArray(c) || c.length < 2) return;
      const la = Number(c[0]), lo = Number(c[1]);
      if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
      if (la < minLat) minLat = la;
      if (la > maxLat) maxLat = la;
      if (lo < minLng) minLng = lo;
      if (lo > maxLng) maxLng = lo;
    });
  });
  if (!(maxLat > minLat && maxLng > minLng)) return;
  const center = new kakao.maps.LatLng((minLat + maxLat) / 2, (minLng + maxLng) / 2);
  let bounds = null;
  let view = null;
  try {
    bounds = new kakao.maps.LatLngBounds(
      new kakao.maps.LatLng(minLat, minLng),
      new kakao.maps.LatLng(maxLat, maxLng)
    );
    view = map.getBounds();
    if (view && typeof view.contain === "function" && view.contain(bounds)) return;
  } catch (e) {
    bounds = null;
  }
  // 현재 배율에서 폴리곤이 화면(72%)보다 크면 필요한 만큼만 축소(최대 3단계)
  try {
    const box = document.getElementById("mapBox");
    const W = (box && box.clientWidth) || 600;
    const H = (box && box.clientHeight) || 360;
    const proj = typeof map.getProjection === "function" ? map.getProjection() : null;
    if (proj && typeof proj.containerPointFromCoords === "function") {
      const sw = proj.containerPointFromCoords(new kakao.maps.LatLng(minLat, minLng));
      const ne = proj.containerPointFromCoords(new kakao.maps.LatLng(maxLat, maxLng));
      const spanX = Math.abs(ne.x - sw.x);
      const spanY = Math.abs(ne.y - sw.y);
      let over = Math.max(spanX / (W * 0.72), spanY / (H * 0.72), 1);
      let steps = 0;
      while (over > 1 && steps < 3) { over = over / 2; steps++; }
      const lv = Number(map.getLevel()) || 3;
      if (steps > 0 && lv < 8) {
        const nextLv = Math.min(8, lv + steps);
        try { map.setLevel(nextLv, { anchor: center }); } catch (e) { map.setLevel(nextLv); }
      }
    }
  } catch (e) {}
  try {
    view = map.getBounds();
    if (!bounds || !view || typeof view.contain !== "function" || !view.contain(bounds)) map.panTo(center);
  } catch (e) {
    try { map.panTo(center); } catch (e2) {}
  }
}

function loadAndDrawKakaoPolygon(pnu) {
  const map = kakaoState.map;
  if (!kakaoState.active || !map) {
    clearKakaoPolygons();
    return;
  }
  const key = typeof pnu === "string" ? pnu.trim() : "";
  if (!/^\d{19}$/.test(key)) {
    kakaoState.polygonSeq = (kakaoState.polygonSeq || 0) + 1;
    kakaoState.polygonLoading = "";
    clearKakaoPolygons();
    return;
  }
  if (kakaoState.polygonKey === key) return;
  if (kakaoState.polygonLoading === key) return;
  clearKakaoPolygons();
  const seq = (kakaoState.polygonSeq || 0) + 1;
  kakaoState.polygonSeq = seq;
  kakaoState.polygonLoading = key;
  fetch(`api/parcel_polygon?pnu=${encodeURIComponent(key)}`)
    .then(res => (res && res.ok ? res.json() : null))
    .catch(() => null)
    .then(data => {
      if (seq !== kakaoState.polygonSeq) return;
      if (kakaoState.polygonLoading === key) kakaoState.polygonLoading = "";
      if (!kakaoState.active || !kakaoState.map) return;
      const active = activeParcel();
      const activePnu = active && typeof active.pnu === "string" ? active.pnu.trim() : "";
      if (activePnu !== key) return;
      const src = data && data.ok && Array.isArray(data.polygons) ? data.polygons : [];
      if (!src.length) {
        // VWORLD_API_KEY 미설정(no_key)·경계 없음(not_found): 조용히 기존 빨간 핀만 둔다.
        clearKakaoPolygons();
        kakaoState.polygonKey = key;
        renderKakaoActivePin(activeParcel());
        return;
      }
      clearKakaoPolygons();
      const drawn = [];
      src.forEach(rings => {
        if (!Array.isArray(rings) || !rings.length) return;
        const path = [];
        rings.forEach(ring => {
          if (!Array.isArray(ring) || ring.length < 3) return;
          const latlngs = [];
          ring.forEach(c => {
            if (!Array.isArray(c) || c.length < 2) return;
            const la = Number(c[0]), lo = Number(c[1]);
            if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
            latlngs.push(new kakao.maps.LatLng(la, lo));
          });
          if (latlngs.length >= 3) path.push(latlngs);
        });
        if (!path.length) return;
        try {
          const polygon = new kakao.maps.Polygon({
            map: kakaoState.map,
            path: path,
            strokeWeight: 3,
            strokeColor: "#2563eb",
            strokeOpacity: 0.95,
            strokeStyle: "solid",
            fillColor: "#3b82f6",
            fillOpacity: 0.24,
          });
          drawn.push(polygon);
        } catch (e) {}
      });
      if (!drawn.length) {
        kakaoState.polygonKey = key;
        renderKakaoActivePin(activeParcel());
        return;
      }
      kakaoState.polygons = drawn;
      kakaoState.polygonKey = key;
      kakaoState.polygonCenter = kakaoPolygonInnerPoint(src);
      kakaoFitPolygonGentle(src);
      /* [2026.12.30.1] 경계가 그려지면 빨간 핀을 지오코딩 좌표 → 필지 내부 중심점으로 옮긴다 */
      renderKakaoActivePin(activeParcel());
    });
}

function shortKakaoLabel(jibun) {
  const parts = String(jibun || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "";
  return parts.slice(-2).join(" ");
}

/* ── [2026.12.30.1] 빨간 핀 위치: 필지 경계 폴리곤의 내부 중심점 ─────────────
   · VWorld 폴리곤(rings = [외곽선 [[lat,lng],...], 구멍선 ...])이 있으면
     ① 면적 가중 무게중심이 필지 안이면 그 점(진짜 중심),
     ② ㄱ자처럼 오목해 무게중심이 밖이면 경계에서 가장 먼 내부 점(안전 점)을 쓴다.
   · 폴리곤이 없으면 호출부가 지오코딩 좌표(p.lat, p.lng)로 폴백한다.
   · 미터 평면(위도 보정)에서 계산해 위경도로 되돌린다. */
function kakaoRingAreaCentroid(pts) {
  let a2 = 0, cx = 0, cy = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const cr = p[0] * q[1] - q[0] * p[1];
    a2 += cr;
    cx += (p[0] + q[0]) * cr;
    cy += (p[1] + q[1]) * cr;
  }
  if (!Number.isFinite(a2) || Math.abs(a2) < 1e-9) return null;
  return { x: cx / (3 * a2), y: cy / (3 * a2), area: Math.abs(a2) / 2 };
}

function kakaoPointInRings(x, y, rings) {
  /* 외곽선 + 구멍선을 모두 합친 even-odd 판정 */
  let inside = false;
  for (let r = 0; r < rings.length; r++) {
    const pts = rings[r];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
    }
  }
  return inside;
}

function kakaoDistToRings(x, y, rings) {
  let best = Infinity;
  for (let r = 0; r < rings.length; r++) {
    const pts = rings[r];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], ay = pts[j][1], bx = pts[i][0], by = pts[i][1];
      const dx = bx - ax, dy = by - ay;
      const L2 = dx * dx + dy * dy;
      let t = L2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / L2 : 0;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const ex = ax + dx * t - x, ey = ay + dy * t - y;
      const d = Math.sqrt(ex * ex + ey * ey);
      if (d < best) best = d;
    }
  }
  return best;
}

function kakaoPolygonInnerPoint(src) {
  if (!Array.isArray(src) || !src.length) return null;
  let best = null;
  for (let pi = 0; pi < src.length; pi++) {
    const ringsRaw = src[pi];
    if (!Array.isArray(ringsRaw) || !ringsRaw.length) continue;
    const ringsLL = [];
    for (let ri = 0; ri < ringsRaw.length; ri++) {
      const ring = ringsRaw[ri];
      if (!Array.isArray(ring) || ring.length < 3) continue;
      const pts = [];
      for (let ci = 0; ci < ring.length; ci++) {
        const c = ring[ci];
        if (!Array.isArray(c) || c.length < 2) continue;
        const la = Number(c[0]), lo = Number(c[1]);
        if (Number.isFinite(la) && Number.isFinite(lo)) pts.push([la, lo]);
      }
      if (pts.length >= 3) ringsLL.push(pts);
    }
    if (!ringsLL.length) continue;
    const outer = ringsLL[0];
    let lat0 = 0, lng0 = 0;
    for (let k = 0; k < outer.length; k++) { lat0 += outer[k][0]; lng0 += outer[k][1]; }
    lat0 /= outer.length; lng0 /= outer.length;
    const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
    const ky = 110540;
    const rings = ringsLL.map(r => r.map(p => [(p[1] - lng0) * kx, (p[0] - lat0) * ky]));
    const cen = kakaoRingAreaCentroid(rings[0]);
    if (!cen || !(cen.area > 0)) continue;
    let px = cen.x, py = cen.y;
    if (!kakaoPointInRings(px, py, rings)) {
      /* 오목한 필지 — 격자 탐색으로 경계에서 가장 먼 내부 점을 찾고 주변을 미세 보정 */
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let k = 0; k < rings[0].length; k++) {
        const p = rings[0][k];
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      }
      const N = 24;
      let bx = px, by = py, bd = -1;
      for (let i = 0; i <= N; i++) {
        for (let j = 0; j <= N; j++) {
          const x = minX + ((maxX - minX) * i) / N;
          const y = minY + ((maxY - minY) * j) / N;
          if (!kakaoPointInRings(x, y, rings)) continue;
          const d = kakaoDistToRings(x, y, rings);
          if (d > bd) { bd = d; bx = x; by = y; }
        }
      }
      let step = Math.max(maxX - minX, maxY - minY) / N;
      for (let it = 0; it < 16 && step > 0.02; it++) {
        let moved = false;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
        for (let di = 0; di < dirs.length; di++) {
          const x = bx + dirs[di][0] * step, y = by + dirs[di][1] * step;
          if (!kakaoPointInRings(x, y, rings)) continue;
          const d = kakaoDistToRings(x, y, rings);
          if (d > bd + 1e-6) { bd = d; bx = x; by = y; moved = true; }
        }
        if (!moved) step /= 2;
      }
      px = bx; py = by;
    }
    if (!best || cen.area > best.area) {
      best = { area: cen.area, lat: lat0 + py / ky, lng: lng0 + px / kx };
    }
  }
  if (!best) return null;
  if (!Number.isFinite(best.lat) || !Number.isFinite(best.lng)) return null;
  return { lat: best.lat, lng: best.lng };
}

/* [2026.12.30.1] 현재 필지(pnu)의 경계 폴리곤 내부 중심점 — 경계가 없거나 다른 필지 것이면 null */
function kakaoActivePinCenterFor(p) {
  const c = kakaoState.polygonCenter;
  const pnu = p && typeof p.pnu === "string" ? p.pnu.trim() : "";
  if (c && pnu && kakaoState.polygonKey === pnu && Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng))) {
    return c;
  }
  return null;
}

/* [2026.12.30.1] 활성 필지 핀 좌표 — 경계 내부 중심점이 있으면 그것, 없으면 지오코딩 좌표 */
function kakaoActivePinPos(p) {
  const c = kakaoActivePinCenterFor(p);
  if (c) return new kakao.maps.LatLng(Number(c.lat), Number(c.lng));
  return kakaoParcelPos(p);
}

function renderKakaoActivePin(p) {
  const map = kakaoState.map;
  if (!kakaoState.active || !map || !p) return;
  const pos = kakaoActivePinPos(p);
  if (!pos) return;
  clearKakaoTempPin();  /* [2026.12.27.11] 정식 마커가 그려지면 임시 위치 핀은 제거 */
  const label = shortKakaoLabel(p.jibun) || p.jibun || "선택 필지";
  const pinLat = typeof pos.getLat === "function" ? Number(pos.getLat()) : Number(pos.lat);
  const pinLng = typeof pos.getLng === "function" ? Number(pos.getLng()) : Number(pos.lng);
  /* [2026.12.30.1] 중심점(c)·지오코딩(g) 구분을 키에 넣어 — 경계가 늦게 도착해 3cm 만 달라도 핀을 중심으로 옴긴다 */
  const posSrcTag = kakaoActivePinCenterFor(p) ? "c" : "g";
  const key = `${posSrcTag}:${pinLat.toFixed(6)}:${pinLng.toFixed(6)}:${label}`;
  if (kakaoState.activePin && kakaoState.activePinKey === key) return;
  if (kakaoState.activePin) {
    try { kakaoState.activePin.setMap(null); } catch (e) {}
    kakaoState.activePin = null;
  }
  const el = document.createElement("div");
  el.className = "kakao-active-pin";
  el.title = p.jibun || label;
  el.setAttribute("aria-label", p.jibun || label);
  const ring = document.createElement("span");
  ring.className = "kap-ring";
  const dot = document.createElement("span");
  dot.className = "kap-dot";
  dot.innerHTML = ACTIVE_PIN_SVG;
  const lbl = document.createElement("span");
  lbl.className = "kap-label";
  lbl.textContent = label;
  el.appendChild(ring);
  el.appendChild(dot);
  el.appendChild(lbl);
  /* [2026.12.30.1] 핀 앵커 이탈 수정 — 컨테이너(.kakao-active-pin)를 0×0 으로 두고 바늘 끝을 CSS 로 (0,0) 에 맞췄다.
     Kakao CustomOverlay 는 첨부 시점의 offsetWidth/offsetHeight × xAnchor/yAnchor 를 margin 으로 적용하므로,
     크기 0 · 앵커 0 이면 측정 시점·확대/축소·라벨 길이와 무관하게 기준점이 정확히 지도 좌표 위에 고정된다. */
  const overlay = new kakao.maps.CustomOverlay({
    position: pos,
    content: el,
    xAnchor: 0,
    yAnchor: 0,
    zIndex: 5,
    clickable: false,
  });
  overlay.setMap(map);
  kakaoState.activePin = overlay;
  kakaoState.activePinKey = key;
}

function clearKakaoMarkers() {
  for (let i = 0; i < kakaoState.overlays.length; i++) {
    try { kakaoState.overlays[i].setMap(null); } catch (e) {}
  }
  kakaoState.overlays = [];
  kakaoState.markerKey = "";
}

function renderKakaoMarkers(active, force) {
  const map = kakaoState.map;
  if (!kakaoState.active || !map) return;
  const items = filteredParcels();
  const activeId = active ? active.id : (activeParcel() || {}).id;
  const key = items.map(it => it.id).join(",") + "|" + (activeId || "") + "|" + (appState.jibunOn ? "1" : "0");
  if (!force && kakaoState.markerKey === key) return;
  clearKakaoMarkers();
  if (_initHasParam) return;
  items.forEach(it => {
    if (it.id === activeId) return;
    const pos = kakaoParcelPos(it);
    if (!pos) return;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "kakao-marker" + (appState.jibunOn ? "" : " compact");
    el.dataset.kakaoPid = it.id;
    el.style.setProperty("--dot", layerColor(it.layer));
    el.title = it.jibun || "";
    el.setAttribute("aria-label", `${it.jibun || ""} 조회`);
    const dot = document.createElement("span");
    dot.className = "km-dot";
    el.appendChild(dot);
    if (appState.jibunOn) {
      const lbl = document.createElement("span");
      lbl.className = "km-label";
      lbl.textContent = shortJibun(it.jibun) || it.jibun || "";
      el.appendChild(lbl);
    }
    el.addEventListener("click", e => {
      e.stopPropagation();
      kakaoState.ignoreMapClickUntil = Date.now() + 400;
      selectKakaoParcel(it.id);
    });
    const overlay = new kakao.maps.CustomOverlay({
      position: pos,
      content: el,
      xAnchor: 0.5,
      yAnchor: 0.5,
      zIndex: 3,
      clickable: true,
    });
    overlay.setMap(map);
    kakaoState.overlays.push(overlay);
  });
  // 선택 필지 핀은 항상 마커 위에
  if (kakaoState.activePin) {
    try { kakaoState.activePin.setZIndex(5); } catch (e) {}
  }
  kakaoState.markerKey = key;
}

function selectKakaoParcel(pid) {
  if (!pid) return;
  if (pid !== appState.selectedId) {
    selectStaticParcel(pid);
  }
}

function bindKakaoEvents() {
  document.querySelectorAll("[data-kakao-type]").forEach(btn => {
    btn.addEventListener("click", () => setKakaoMapType(btn.dataset.kakaoType));
  });
  const dbtn = document.getElementById("btnKakaoDistrict");
  if (dbtn) dbtn.addEventListener("click", () => toggleKakaoDistrict());
  const rvbtn = document.getElementById("btnKakaoRoadview");
  if (rvbtn) rvbtn.addEventListener("click", () => toggleKakaoRoadview());

  window.addEventListener("resize", () => {
    if (kakaoState.active && kakaoState.map) {
      try { kakaoState.map.relayout(); } catch (e) {}
    }
  });
  window.addEventListener("orientationchange", () => {
    setTimeout(() => {
      if (kakaoState.active && kakaoState.map) {
        try { kakaoState.map.relayout(); } catch (e) {}
      }
    }, 120);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && kakaoState.active && kakaoState.map) {
      try { kakaoState.map.relayout(); } catch (e) {}
    }
  });
  window.addEventListener("focus", () => {
    if (kakaoState.active && kakaoState.map) {
      try { kakaoState.map.relayout(); } catch (e) {}
    }
  });
  if (typeof ResizeObserver !== "undefined") {
    const box = document.getElementById("mapBox");
    if (box) {
      try {
        const ro = new ResizeObserver(() => {
          if (kakaoState.active && kakaoState.map) {
            try { kakaoState.map.relayout(); } catch (e) {}
          }
        });
        ro.observe(box);
      } catch (e) {}
    }
  }
}

/* ── 추정시세 비교사례 지도 모달 (외부망 호출 0건: 내장 타일 또는 SVG 상대거리) ── */
const CMAP_VW = 360;
const CMAP_VH = 320;
const compMap = {
  open: false,
  parcel: null,
  val: null,
  comps: [],
  geom: null,
  idx: -1,
  mode: "svg",
  prevFocus: null
};

function cmapNum(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function compCoordOf(c) {
  const lat = cmapNum(c && c.lat);
  const lng = cmapNum(c && c.lng);
  if (lat === null || lng === null) return null;
  if (lat === 0 || lng === 0) return null;
  return { lat: lat, lng: lng };
}

function compMapAvailable(use) {
  if (!use || !use.ok || use.method !== "jiga_ratio") return false;
  const comps = Array.isArray(use.comps) ? use.comps : [];
  if (!comps.length) return false;
  for (let i = 0; i < comps.length; i++) {
    if (compCoordOf(comps[i])) return true;
  }
  return false;
}

function cmapTargetCoords(p, v) {
  let lat = cmapNum(v && v.target_lat);
  let lng = cmapNum(v && v.target_lng);
  if (lat === null || lng === null) {
    lat = cmapNum(p && p.lat);
    lng = cmapNum(p && p.lng);
  }
  if (lat === null || lng === null) return null;
  return { lat: lat, lng: lng };
}

function cmapHaversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const p1 = lat1 * rad;
  const p2 = lat2 * rad;
  const dp = (lat2 - lat1) * rad;
  const dl = (lng2 - lng1) * rad;
  const h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function cmapPct(v, total) {
  return (v / total * 100).toFixed(2) + "%";
}

function cmapBuildGeometry(p, v, comps) {
  const target = cmapTargetCoords(p, v);
  if (!target) return null;
  const coordInfo = [];
  comps.forEach(c => {
    const co = compCoordOf(c);
    if (co) coordInfo.push({ lat: co.lat, lng: co.lng, dist_m: Number(c.dist_m) || 0 });
  });
  // 콘마켓 좌표 품질 확인: 거리(dist_m)와 실제 위경도 거리가 크게 어긋나거나 같은 좌표가 계속 반복되면
  // (예: 양산 평산동 — 지역 대표 좌표만 내려옴) 정확한 위치로 쓸 수 없다고 보고 거리 기준 배치(ring)로 전환한다.
  let unreliable = 0;
  const distinctKeys = {};
  coordInfo.forEach(o => {
    distinctKeys[o.lat.toFixed(6) + "," + o.lng.toFixed(6)] = 1;
    const gd = cmapHaversine(target.lat, target.lng, o.lat, o.lng);
    if (o.dist_m > 0 && Math.abs(gd - o.dist_m) > Math.max(40, o.dist_m * 0.35)) unreliable++;
    else if (gd < 0.5) unreliable++;
  });
  const distinctN = Object.keys(distinctKeys).length;
  const coordsOk = coordInfo.length > 0 && (unreliable * 2 <= coordInfo.length) && (coordInfo.length === 1 || distinctN >= 2);
  const inBundleCount = coordInfo.filter(o => isInBundle(o.lat, o.lng)).length;
  const useTile = coordsOk && isInBundle(target.lat, target.lng) && coordInfo.length > 0 &&
    inBundleCount >= Math.ceil(coordInfo.length * 0.7);
  const geom = {
    mode: useTile ? "tile" : (coordsOk ? "svg" : "ring"),
    target: { lat: target.lat, lng: target.lng, x: CMAP_VW / 2, y: CMAP_VH / 2 },
    z: 0, imgX: 0, imgY: 0, dispW: 0, dispH: 0,
    rings: [], scaleMax: 0, pxPerM: 0, tileSrc: "", screenOf: null
  };

  if (geom.mode === "tile") {
    const withCoords = coordInfo.map(o => ({ lat: o.lat, lng: o.lng }));
    const coords = [{ lat: target.lat, lng: target.lng }].concat(withCoords);
    let chosen = null;
    for (const z of [17, 16, 15]) {
      const ws = coords.map(o => latLngToWorldPx(o.lat, o.lng, z));
      const xs = ws.map(w => w.x);
      const ys = ws.map(w => w.y);
      const spanX = Math.max.apply(null, xs) - Math.min.apply(null, xs);
      const spanY = Math.max.apply(null, ys) - Math.min.apply(null, ys);
      if (spanX + 86 <= CMAP_VW && spanY + 92 <= CMAP_VH) { chosen = z; break; }
    }
    if (chosen === null) chosen = 15;
    const cfg = MAP_TILES[chosen];
    const originX = cfg.minTx * 256;
    const originY = cfg.minTy * 256;
    const dispW = cfg.nx * 256;
    const dispH = cfg.ny * 256;
    const ws = coords.map(o => latLngToWorldPx(o.lat, o.lng, chosen));
    const xs = ws.map(w => w.x);
    const ys = ws.map(w => w.y);
    const centerX = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
    const centerY = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    let imgX = CMAP_VW / 2 - (centerX - originX);
    let imgY = CMAP_VH / 2 - (centerY - originY);
    if (dispW <= CMAP_VW) imgX = (CMAP_VW - dispW) / 2;
    else imgX = Math.min(0, Math.max(CMAP_VW - dispW, imgX));
    if (dispH <= CMAP_VH) imgY = (CMAP_VH - dispH) / 2;
    else imgY = Math.min(0, Math.max(CMAP_VH - dispH, imgY));
    geom.z = chosen;
    geom.imgX = imgX;
    geom.imgY = imgY;
    geom.dispW = dispW;
    geom.dispH = dispH;
    geom.tileSrc = cfg.src;
    geom.screenOf = function (lat, lng) {
      const w = latLngToWorldPx(lat, lng, chosen);
      return { x: w.x - originX + imgX, y: w.y - originY + imgY };
    };
  } else {
    let maxD = 50;
    if (geom.mode === "svg") {
      coordInfo.forEach(o => { maxD = Math.max(maxD, cmapHaversine(target.lat, target.lng, o.lat, o.lng)); });
    } else {
      comps.forEach(c => {
        if (Number(c.dist_m) > 0) maxD = Math.max(maxD, Number(c.dist_m));
      });
    }
    let scaleMax, rings;
    if (maxD <= 100) { scaleMax = 100; rings = [50, 100]; }
    else if (maxD <= 250) { scaleMax = 250; rings = [100, 250]; }
    else if (maxD <= 500) { scaleMax = 500; rings = [100, 250, 500]; }
    else {
      scaleMax = Math.ceil(maxD / 100) * 100;
      rings = [100, 250, 500, 1000, 1500, 2000, 3000, 5000].filter(r => r < scaleMax && r >= scaleMax / 5);
      rings.push(scaleMax);
    }
    const R = 132;
    const pxPerM = R / scaleMax;
    const cosLat = Math.cos(target.lat * Math.PI / 180);
    geom.scaleMax = scaleMax;
    geom.rings = rings;
    geom.pxPerM = pxPerM;
    if (geom.mode === "svg") {
      geom.screenOf = function (lat, lng) {
        const dN = (lat - target.lat) * 111320;
        const dE = (lng - target.lng) * 111320 * cosLat;
        return { x: CMAP_VW / 2 + dE * pxPerM, y: CMAP_VH / 2 - dN * pxPerM };
      };
      const tScr = geom.screenOf(target.lat, target.lng);
      geom.target.x = tScr.x;
      geom.target.y = tScr.y;
    }
    return geom;
  }
  const tScr = geom.screenOf(target.lat, target.lng);
  geom.target.x = tScr.x;
  geom.target.y = tScr.y;
  return geom;
}

function cmapSvgHtml(geom) {
  const cx = CMAP_VW / 2;
  const cy = CMAP_VH / 2;
  let s = `<svg class="comp-map-svg" viewBox="0 0 ${CMAP_VW} ${CMAP_VH}" preserveAspectRatio="none" aria-hidden="true">`;
  s += `<rect class="cm-bg" x="0" y="0" width="${CMAP_VW}" height="${CMAP_VH}"></rect>`;
  geom.rings.forEach(r => {
    const rpx = r * geom.pxPerM;
    s += `<circle class="cm-ring" cx="${cx}" cy="${cy}" r="${rpx.toFixed(1)}"></circle>`;
    s += `<text x="${cx}" y="${(cy - rpx + 12).toFixed(1)}" text-anchor="middle">${r >= 1000 ? (r / 1000) + "km" : r + "m"}</text>`;
  });
  s += `<line class="cm-axis" x1="${cx}" y1="8" x2="${cx}" y2="${CMAP_VH - 8}"></line>`;
  s += `<line class="cm-axis" x1="8" y1="${cy}" x2="${CMAP_VW - 8}" y2="${cy}"></line>`;
  if (geom.mode !== "ring") {
    s += `<text class="cm-dir" x="${cx}" y="14" text-anchor="middle">N</text>`;
    s += `<text class="cm-dir" x="${cx}" y="${CMAP_VH - 4}" text-anchor="middle">S</text>`;
    s += `<text class="cm-dir" x="${CMAP_VW - 10}" y="${cy + 4}" text-anchor="middle">E</text>`;
    s += `<text class="cm-dir" x="10" y="${cy + 4}" text-anchor="middle">W</text>`;
  } else {
    s += `<text x="${cx}" y="${CMAP_VH - 6}" text-anchor="middle">거리 기준 · 방위 미상</text>`;
  }
  s += `</svg>`;
  return s;
}

function compDetailHtml(c, i) {
  const jy = c.comp_jiga_year ? ` (${c.comp_jiga_year})` : "";
  const dateTxt = c.deal_ymd ? String(c.deal_ymd) : fmtValYm(c.deal_ym);
  const areaTxt = Number(c.comp_area) > 0 ? fmtArea(c.comp_area) : "-";
  const jigaTxt = Number(c.comp_jiga) > 0 ? fmtUnitPrice(Number(c.comp_jiga)) : "-";
  const ratioTxt = (c.ratio !== undefined && c.ratio !== null && isFinite(Number(c.ratio))) ? Number(c.ratio).toFixed(2) + "배" : "-";
  const wTxt = (c.weight !== undefined && c.weight !== null && isFinite(Number(c.weight))) ? Number(c.weight).toFixed(2) : "-";
  const totalMan = Number(c.comp_total_man);
  const totalTxt = isFinite(totalMan) && totalMan > 0 ? fmtKoreanWonMan(totalMan) : fmtEokShort(c.comp_total);
  return `
    <div class="comp-detail-head">
      <span class="comp-no">${i + 1}</span>
      <strong class="comp-detail-addr">${escapeHtml(c.label || "비교사례")}</strong>
      ${Number(c.dist_m) > 0 ? `<span class="comp-dist">${Number(c.dist_m).toLocaleString()}m</span>` : ""}
    </div>
    <div class="comp-detail-grid">
      <div><span class="comp-k">거래일</span><span class="comp-v">${escapeHtml(dateTxt)}</span></div>
      <div><span class="comp-k">매매가</span><span class="comp-v">${escapeHtml(totalTxt)}</span></div>
      <div><span class="comp-k">대지면적</span><span class="comp-v">${escapeHtml(areaTxt)}</span></div>
      <div><span class="comp-k">거래연도 공시지가</span><span class="comp-v">${escapeHtml(jigaTxt)}<small>${escapeHtml(jy)}</small></span></div>
      <div><span class="comp-k">매매가 배수</span><span class="comp-v" style="color:var(--accent);">${escapeHtml(ratioTxt)}</span></div>
      <div><span class="comp-k">가중치</span><span class="comp-v">${escapeHtml(wTxt)}</span></div>
    </div>
    ${c.jiga_year_note ? `<div class="comp-note">${escapeHtml(c.jiga_year_note)}</div>` : ""}
    ${!((isFinite(Number(c.lat)) && isFinite(Number(c.lng))) || (c.px !== null && c.px !== undefined)) ? `<div class="comp-note">이 사례는 지도 좌표가 없어 지도에는 표시하지 않았습니다.</div>` : ""}`;
}

function compListHtml(comps, idx) {
  return comps.map((c, i) => {
    const sub = [];
    if (Number(c.dist_m) > 0) sub.push(Number(c.dist_m).toLocaleString() + "m");
    sub.push(fmtValYm(c.deal_ym));
    sub.push(fmtEokShort(c.comp_total));
    if (isFinite(Number(c.ratio))) sub.push(Number(c.ratio).toFixed(2) + "배");
    const nocoord = !((isFinite(Number(c.lat)) && isFinite(Number(c.lng))) || (c.px !== null && c.px !== undefined));
    return `<button type="button" class="comp-item${i === idx ? " sel" : ""}" data-comp-idx="${i}">
      <span class="comp-no">${i + 1}</span>
      <span class="comp-item-main">
        <span class="comp-item-addr">${escapeHtml(c.label || "비교사례")}</span>
        <span class="comp-item-sub">${escapeHtml(sub.join(" · "))}</span>
      </span>
      ${nocoord ? `<span class="comp-item-nocoord">지도 위치 없음</span>` : ""}
    </button>`;
  }).join("");
}

function updateCompMapTag() {
  const tag = document.getElementById("compPinTag");
  if (!tag) return;
  const c = (compMap.comps || [])[compMap.idx];
  if (!c || c.px === null || c.px === undefined) { tag.style.display = "none"; return; }
  tag.style.display = "";
  const below = c.py < 74;
  tag.style.left = cmapPct(c.px, CMAP_VW);
  tag.style.top = cmapPct(c.py + (below ? 30 : -30), CMAP_VH);
  tag.textContent = `${compMap.idx + 1} · ${c.label || "비교사례"}${Number(c.dist_m) > 0 ? ` (${Number(c.dist_m).toLocaleString()}m)` : ""}`;
}

function updateCompMapLink() {
  const line = document.getElementById("compMapLinkLine");
  if (!line) return;
  const geom = compMap.geom;
  const c = (compMap.comps || [])[compMap.idx];
  if (!geom || !c || c.px === null || c.px === undefined) { line.style.display = "none"; return; }
  line.style.display = "";
  line.setAttribute("x1", geom.target.x.toFixed(1));
  line.setAttribute("y1", geom.target.y.toFixed(1));
  line.setAttribute("x2", c.px.toFixed(1));
  line.setAttribute("y2", c.py.toFixed(1));
}

function selectCompMapIdx(idx) {
  if (!compMap.open) return;
  const comps = compMap.comps || [];
  if (!comps.length) return;
  if (!(idx >= 0 && idx < comps.length)) idx = 0;
  compMap.idx = idx;
  document.querySelectorAll("#compMapModal .comp-pin").forEach(b => {
    b.classList.toggle("sel", Number(b.dataset.compIdx) === idx);
  });
  document.querySelectorAll("#compMapModal .comp-item").forEach(b => {
    b.classList.toggle("sel", Number(b.dataset.compIdx) === idx);
  });
  const detail = document.getElementById("compMapDetail");
  if (detail) detail.innerHTML = compDetailHtml(comps[idx], idx);
  updateCompMapTag();
  updateCompMapLink();
}

function renderCompMapBody(p, keepIdx) {
  const body = document.getElementById("compMapBody");
  if (!body) return;
  const v = p && p.valuation;
  const title = document.getElementById("compMapTitle");
  if (title) title.textContent = `추정시세 비교사례 지도 · ${(p && p.jibun) || ""}`;
  const comps = (v && Array.isArray(v.comps)) ? v.comps.map((c, i) => Object.assign({ no: i + 1 }, c)) : [];
  const geom = cmapBuildGeometry(p, v, comps);
  compMap.parcel = p;
  compMap.val = v;
  compMap.comps = comps;
  compMap.geom = geom;
  if (!geom) {
    body.innerHTML = `<div class="info-card" style="margin:0;"><div class="comp-note" style="margin-top:0;">비교사례 위치를 표시할 좌표가 없습니다. 아파트 추정시세는 최근 실거래 중앙값 방식이라 위치 지도를 제공하지 않습니다.</div></div>`;
    compMap.idx = -1;
    return;
  }
  compMap.mode = geom.mode;
  const idx = (keepIdx >= 0 && keepIdx < comps.length) ? keepIdx : 0;

  // 핀 배치 (같은 좌표·인접 사례는 미세 오프셋으로 겹침을 완화)
  const placed = [{ x: geom.target.x, y: geom.target.y, r: 24 }];
  const nudges = [[0, 0], [13, -9], [-13, -9], [13, 9], [-13, 9], [0, 16], [0, -16], [20, 0], [-20, 0], [9, 14], [-9, 14], [-14, -16], [14, -16], [16, 16], [-16, 16], [16, -16], [-16, -16], [22, 9], [-22, 9], [22, -9], [-22, -9], [0, -22], [0, 22], [24, 0], [-24, 0]];
  comps.forEach(c => { c.px = null; c.py = null; });
  if (geom.mode === "ring") {
    // 좌표를 믿을 수 없는 지역: 거리(m)는 실제 값이므로 같은 반경 원 위에 황금각으로 흩어 배치(방위 미상)
    let k = 0;
    comps.forEach(c => {
      if (!(Number(c.dist_m) > 0)) return;
      const ang = (-90 + k * 137.508) * Math.PI / 180;
      const rad = Math.min(132, Number(c.dist_m) * geom.pxPerM);
      c.px = CMAP_VW / 2 + Math.cos(ang) * rad;
      c.py = CMAP_VH / 2 + Math.sin(ang) * rad;
      placed.push({ x: c.px, y: c.py, r: 18 });
      k++;
    });
  } else {
    comps.forEach(c => {
      const co = compCoordOf(c);
      if (!co) return;
      const sc = geom.screenOf(co.lat, co.lng);
      let px = sc.x, py = sc.y;
      for (let k = 0; k < nudges.length; k++) {
        const nx = sc.x + nudges[k][0];
        const ny = sc.y + nudges[k][1];
        if (nx < 18 || nx > CMAP_VW - 18 || ny < 18 || ny > CMAP_VH - 18) continue;
        let ok = true;
        for (let j = 0; j < placed.length; j++) {
          const pl = placed[j];
          if (Math.hypot(pl.x - nx, pl.y - ny) < 24) { ok = false; break; }
        }
        if (ok) { px = nx; py = ny; break; }
      }
      c.px = px;
      c.py = py;
      placed.push({ x: px, y: py, r: 18 });
    });
  }

  let stage = "";
  if (geom.mode === "tile") {
    const style = `left:${cmapPct(geom.imgX, CMAP_VW)};top:${cmapPct(geom.imgY, CMAP_VH)};width:${(geom.dispW / CMAP_VW * 100).toFixed(2)}%;height:${(geom.dispH / CMAP_VH * 100).toFixed(2)}%;`;
    stage += `<img class="comp-map-tile" src="${geom.tileSrc}" alt="사직동 내장 지도" draggable="false" style="${style}">`;
  } else {
    stage += cmapSvgHtml(geom);
  }
  if (geom.mode === "tile" && appState.jibunOn) {
    const jl = [];
    for (let i = 0; i < JIBUN_POINTS.length; i++) {
      const jp = JIBUN_POINTS[i];
      const sc = geom.screenOf(jp[1], jp[2]);
      if (sc.x < 16 || sc.x > CMAP_VW - 16 || sc.y < 14 || sc.y > CMAP_VH - 12) continue;
      let near = false;
      for (let j = 0; j < placed.length; j++) {
        if (Math.abs(placed[j].x - sc.x) < 24 && Math.abs(placed[j].y - sc.y) < 17) { near = true; break; }
      }
      if (near) continue;
      jl.push({ jb: jp[0], x: sc.x, y: sc.y, d: (sc.x - 180) * (sc.x - 180) + (sc.y - 160) * (sc.y - 160) });
    }
    jl.sort((a, b) => a.d - b.d);
    jl.slice(0, 26).forEach(o => {
      stage += `<span class="comp-jibun" style="left:${cmapPct(o.x, CMAP_VW)};top:${cmapPct(o.y, CMAP_VH)};">${escapeHtml(o.jb)}</span>`;
    });
  }
  stage += `<svg class="comp-map-link" viewBox="0 0 ${CMAP_VW} ${CMAP_VH}" preserveAspectRatio="none" aria-hidden="true"><line id="compMapLinkLine" x1="0" y1="0" x2="0" y2="0" style="display:none;"></line></svg>`;
  stage += `<div class="comp-target" style="left:${cmapPct(geom.target.x, CMAP_VW)};top:${cmapPct(geom.target.y, CMAP_VH)};" title="대상 필지"><span>★</span></div>`;
  comps.forEach((c, i) => {
    if (c.px === null) return;
    stage += `<button type="button" class="comp-pin${i === idx ? " sel" : ""}" data-comp-idx="${i}" style="left:${cmapPct(c.px, CMAP_VW)};top:${cmapPct(c.py, CMAP_VH)};" aria-label="${i + 1}번 비교사례 ${escapeHtml(c.label || "")}">${i + 1}</button>`;
  });
  stage += `<div class="comp-pin-tag" id="compPinTag" style="display:none;"></div>`;

  const modeTxt = geom.mode === "tile"
    ? `사직동 내장 지도 · 확대 ${geom.z} · 지번 ${appState.jibunOn ? "ON" : "OFF"}`
    : geom.mode === "svg"
      ? `대상 필지 중심 실제 좌표 상대지도 · 반경 ${geom.scaleMax >= 1000 ? (geom.scaleMax / 1000) + "km" : geom.scaleMax + "m"}`
      : `거리 기준 상대지도 · 반경 ${geom.scaleMax >= 1000 ? (geom.scaleMax / 1000) + "km" : geom.scaleMax + "m"} · 방위 미상`;
  const ringNote = geom.mode === "ring"
    ? `<div class="comp-note">콘마켓이 이 지역 사례들에 같은 대표 좌표만 제공해(또는 좌표 없음) 방위를 알 수 없습니다. 각 사례는 실제 거리(m)에 맞춰 같은 반경 원 위에 순서대로 배치했고, 핀 위치의 방향은 실제 방위와 다릅니다.</div>`
    : "";

  body.innerHTML = `
    <div class="comp-map-stage" id="compMapStage">${stage}</div>
    <div class="comp-map-legend">
      <span class="lg"><span class="dot-t"></span>대상 필지</span>
      <span class="lg"><span class="dot-c"></span>비교사례 번호</span>
      <span>${escapeHtml(modeTxt)}</span>
    </div>
    ${ringNote}
    <div class="comp-detail" id="compMapDetail"></div>
    <div class="comp-list" id="compMapList">${compListHtml(comps, idx)}</div>
    <div class="comp-note">${geom.mode === "ring"
      ? "거리(m)는 콘마켓 비교사례 원본 값입니다. 핀이나 아래 목록을 탭하면 해당 사례가 강조됩니다."
      : "거리(m)는 콘마켓 비교사례 원본 값이고, 지도 핀은 실제 위경도 좌표를 씁니다. 핀이 겹치면 탭하기 쉽게 살짝 어긋나게 표시합니다. 핀이나 아래 목록을 탭하면 해당 사례가 강조됩니다."}</div>
  `;
  selectCompMapIdx(idx);
}

function openCompMapModal(p) {
  if (!p) return;
  const modal = document.getElementById("compMapModal");
  if (!modal) return;
  compMap.prevFocus = document.activeElement || null;
  compMap.open = true;
  compMap.idx = 0;
  modal.classList.add("open");
  const useKakao = !!(kakaoState.active && window.kakao && window.kakao.maps && window.kakao.maps.Map);
  if (useKakao) {
    renderCompMapKakaoBody(p, 0);
  } else {
    renderCompMapBody(p, 0);
  }
  const closeBtn = document.getElementById("closeCompMap");
  if (closeBtn && closeBtn.focus) {
    try { closeBtn.focus({ preventScroll: true }); } catch (e) {}
  }
}

let compKakaoMap = null;
let compKakaoOverlays = [];

function clearCompKakaoOverlays() {
  for (let i = 0; i < compKakaoOverlays.length; i++) {
    try { compKakaoOverlays[i].setMap(null); } catch (e) {}
  }
  compKakaoOverlays = [];
}

function selectCompKakaoIdx(idx, panTo) {
  const comps = compMap.comps || [];
  if (!comps.length || idx < 0 || idx >= comps.length) return;
  compMap.idx = idx;
  const c = comps[idx];
  const det = document.getElementById("compMapDetail");
  if (det) {
    const totalMan = Number(c.comp_total_man);
    const totalTxt = isFinite(totalMan) && totalMan > 0 ? fmtKoreanWonMan(totalMan) : (Number(c.comp_total) > 0 ? fmtEokShort(c.comp_total) : (c.price_text || fmtKoreanWonMan(Number(c.deal_amount || c.price || 0) / 10000)));
    const areaTxt = Number(c.comp_area) > 0 ? `${c.comp_jiga ? "대지" : "전용"} ${fmtArea(c.comp_area)}` : "";
    const unit = Number(c.unit_man_py || 0);
    const meta = [c.deal_ymd || c.deal_ym || "", c.dist_m ? `${c.dist_m}m` : "", c.ratio ? `공시지가 ${Number(c.ratio).toFixed(2)}배` : ""].filter(Boolean).join(" · ");
    det.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <strong style="font-size:var(--fs-body);">${idx + 1}. ${escapeHtml(c.label || c.jibun || "비교사례")}</strong>
        <span style="font-size: var(--fs-body);color:var(--ink-muted);">${escapeHtml(meta)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
        <span style="font-weight:800;font-size:var(--fs-strong);color:var(--ink);">${escapeHtml(totalTxt)}</span>
        ${areaTxt ? `<span style="font-size: var(--fs-body);font-weight:700;color:var(--accent);">${escapeHtml(areaTxt)}</span>` : (unit > 0 ? `<span style="font-size: var(--fs-body);font-weight:700;color:var(--accent);">${escapeHtml(fmtUnitManPerPyeong(unit))}</span>` : "")}
      </div>
    `;
  }
  document.querySelectorAll("#compMapList [data-comp-idx]").forEach(row => {
    const isSel = Number(row.dataset.compIdx) === idx;
    row.classList.toggle("sel", isSel);
    if (isSel && !panTo && row.scrollIntoView) {
      try { row.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
    }
  });
  document.querySelectorAll("#compKakaoBox .km-sim-pin").forEach(pin => {
    pin.classList.toggle("sel", Number(pin.dataset.compIdx) === idx);
  });
  if (panTo && compKakaoMap) {
    const la = Number(c.lat), lo = Number(c.lng);
    if (Number.isFinite(la) && Number.isFinite(lo) && la !== 0 && lo !== 0) {
      try { compKakaoMap.panTo(new kakao.maps.LatLng(la, lo)); } catch (e) {}
    }
  }
}

function renderCompMapKakaoBody(p, idx) {
  const body = document.getElementById("compMapBody");
  if (!body) return;
  const v = p && p.valuation;
  const comps = (v && Array.isArray(v.comps)) ? v.comps : [];
  compMap.comps = comps;
  const titleEl = document.getElementById("compMapTitle");
  if (titleEl) titleEl.textContent = `${p.jibun || "필지"} 비교사례 지도 (${comps.length}건)`;

  if (!comps.length) {
    body.innerHTML = `<div style="padding:28px 12px;text-align:center;color:var(--ink-muted);font-size:var(--fs-body);">표시할 비교사례가 없습니다.</div>`;
    return;
  }

  body.innerHTML = `
    <div class="comp-map-layout">
      <div class="comp-map-left">
        <div class="comp-detail" id="compMapDetail"></div>
        <div class="comp-list" id="compMapList">${compListHtml(comps, idx)}</div>
      </div>
      <div class="comp-map-right">
        <div class="comp-kakao-box" id="compKakaoBox"></div>
        <div class="comp-map-legend">
          <span class="lg"><span class="dot-t"></span>대상 필지</span>
          <span class="lg"><span class="dot-c"></span>비교사례 번호</span>
          <span>카카오맵 · 클릭 시 위치 이동</span>
        </div>
      </div>
    </div>
  `;

  setTimeout(() => {
    const box = document.getElementById("compKakaoBox");
    if (!box) return;
    const tLat = Number((v && v.target_lat) || p.lat);
    const tLng = Number((v && v.target_lng) || p.lng);
    const center = new kakao.maps.LatLng(
      Number.isFinite(tLat) && tLat !== 0 ? tLat : 35.196113,
      Number.isFinite(tLng) && tLng !== 0 ? tLng : 129.064294
    );
    clearCompKakaoOverlays();
    compKakaoMap = new kakao.maps.Map(box, {
      center,
      level: 3,
      mapTypeId: kakao.maps.MapTypeId.ROADMAP,
    });
    const bounds = new kakao.maps.LatLngBounds();
    const starEl = document.createElement("div");
    starEl.className = "km-target-star";
    starEl.textContent = "★";
    starEl.title = `대상 필지: ${p.jibun || ""}`;
    const starOv = new kakao.maps.CustomOverlay({
      position: center,
      content: starEl,
      yAnchor: 0.5,
      zIndex: 15,
    });
    starOv.setMap(compKakaoMap);
    compKakaoOverlays.push(starOv);
    bounds.extend(center);

    let hasAny = false;
    comps.forEach((c, i) => {
      const la = Number(c.lat), lo = Number(c.lng);
      if (!Number.isFinite(la) || !Number.isFinite(lo) || la === 0 || lo === 0) return;
      const pos = new kakao.maps.LatLng(la, lo);
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "km-sim-pin" + (i === idx ? " sel" : "");
      pin.dataset.compIdx = String(i);
      pin.textContent = String(i + 1);
      pin.title = `${i + 1}. ${c.label || ""}`;
      pin.addEventListener("click", ev => {
        ev.stopPropagation();
        selectCompKakaoIdx(i, false);
      });
      const ov = new kakao.maps.CustomOverlay({
        position: pos,
        content: pin,
        yAnchor: 1,
        zIndex: 10,
      });
      ov.setMap(compKakaoMap);
      compKakaoOverlays.push(ov);
      bounds.extend(pos);
      hasAny = true;
    });
    if (hasAny) {
      try { compKakaoMap.setBounds(bounds, 48, 48, 48, 48); } catch (e) {}
    }
    try { compKakaoMap.relayout(); } catch (e) {}
    selectCompKakaoIdx(idx, false);
  }, 40);
}

function closeCompMapModal() {
  const modal = document.getElementById("compMapModal");
  if (!modal) return;
  modal.classList.remove("open");
  compMap.open = false;
  compMap.idx = -1;
  const prev = compMap.prevFocus;
  compMap.prevFocus = null;
  if (prev && prev.focus) {
    try { prev.focus({ preventScroll: true }); } catch (e) {}
  }
}

document.addEventListener("click", e => {
  const btn = e.target && e.target.closest ? e.target.closest("[data-open-compmap]") : null;
  if (btn) {
    e.preventDefault();
    openCompMapModal(activeParcel());
  }
});

document.getElementById("closeCompMap").addEventListener("click", closeCompMapModal);

let _compMapDownOnBackdrop = false;
(function initCompMapBackdropGuard() {
  const cm = document.getElementById("compMapModal");
  if (!cm) return;
  cm.addEventListener("pointerdown", e => { _compMapDownOnBackdrop = (e.target === cm); }, true);
  cm.addEventListener("mousedown", e => { _compMapDownOnBackdrop = (e.target === cm); }, true);
})();
document.getElementById("compMapModal").addEventListener("click", e => {
  /* [2026.12.28.3] 배경 클릭으로는 닫지 않는다 — 우측 상단 × 버튼으로만 닫힘 */
  if (e.target === e.currentTarget) { _compMapDownOnBackdrop = false; return; }
  const hit = e.target && e.target.closest ? e.target.closest("[data-comp-idx]") : null;
  if (hit) {
    const ci = Number(hit.dataset.compIdx);
    if (document.getElementById("compKakaoBox")) selectCompKakaoIdx(ci, true);
    else selectCompMapIdx(ci);
  }
});

/* [2026.12.28.5] 대장 요약본 모달 — 배경 클릭·Esc 로는 닫히지 않는다(× / 닫기 버튼만) · 인쇄/PDF 저장 버튼 */
(function initLedgerModal() {
  const modal = document.getElementById("ledgerModal");
  if (!modal) return;
  const xBtn = document.getElementById("closeLedgerModal");
  if (xBtn) xBtn.addEventListener("click", closeLedgerModal);
  const cBtn = document.getElementById("ledgerCloseBtn");
  if (cBtn) cBtn.addEventListener("click", closeLedgerModal);
  const pBtn = document.getElementById("ledgerPrintBtn");
  if (pBtn) pBtn.addEventListener("click", ledgerPrint);
  /* [2026.12.29.1] 브라우저 자체 인쇄(Ctrl+P)로 대장을 인쇄해도 @page A4 가로가 적용되게 */
  try {
    window.addEventListener("beforeprint", () => {
      if (document.getElementById("ledgerModal") && document.getElementById("ledgerModal").classList.contains("open")) ledgerPrintEnsurePageStyle();
    });
  } catch (e) {}
  modal.addEventListener("click", e => {
    /* 배경 클릭 무시 — 모달 카드 안 클릭만 내버려 둔다 */
    if (e.target === modal) { e.preventDefault(); e.stopPropagation(); }
  });
})();

/* [2026.12.28.5] 토지·건물 탭의 대장 요약본·정부24/세움터 바로 열기 버튼 — 사이드바 재렌더에도 유지되게 위임 */
(function initLedgerActionDelegation() {
  const body = document.getElementById("sidebarBody");
  if (!body) return;
  body.addEventListener("click", ev => {
    const t = ev.target;
    if (!t || !t.closest) return;
    const sb = t.closest("[data-ledger-summary]");
    if (sb) { ev.preventDefault(); openLedgerSummary(sb.dataset.ledgerSummary); return; }
    const ob = t.closest("[data-ledger-open]");
    if (ob) { ev.preventDefault(); openOfficialLedgerSite(ob.dataset.ledgerOpen); }
  });
})();

/* [2026.12.28.3] Esc 로는 어떤 모달도 닫히지 않는다 — 로드뷰 모드만 해제 */
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const dlg = document.getElementById("bibiDialogBg");
  if (dlg && dlg.classList.contains("open")) return;
  const infoModal = document.getElementById("infoModal");
  if (infoModal && infoModal.classList.contains("open")) { e.preventDefault(); return; }
  const ledgerModal = document.getElementById("ledgerModal");
  if (ledgerModal && ledgerModal.classList.contains("open")) { e.preventDefault(); return; }
  if (compMap.open) { e.preventDefault(); return; }
  if (kakaoState.roadviewOn) { e.preventDefault(); toggleKakaoRoadview(false); }
});

/* ── [2027.01.01.12] .78 4번 — 좌측 정보 패널 ↔ 지도 경계 좌우 드래그(데스크톱 레이아웃 >=900px) ────────────────
   · 모양: 6px 경계선에 col-resize 커서 · 호버/포커스/드래그 중 강조(그립 점 3개 + 강조색)
   · 폭 클램프: 최소 320px ~ 최대 min(680px, 화면 폭의 55%) — 지도가 너무 좁아지지 않게 화면 폭에 맞춰 계산
   · 드래그 중/종료 시 카카오 지도 relayout() 즉시 호출(rAF 쓰로틀) · 로컬 지도 폴백은 renderLocalMap()
   · 드래그 종료 시 localStorage(bibi_sidebar_w_v1) 저장 → 새로고침 후 유지 · 더블클릭하면 기본 폭 390px 복귀
   · 키보드 ←/→ 16px, Home/End 최소·최대 · 모바일/폴드(<=899px, 세로 쌓임 레이아웃)에서는 CSS display:none + isDesktop() 가드
     로 아무 동작도 하지 않아 기존 레이아웃과 충돌하지 않는다. */
const SIDEBAR_W_KEY = "bibi_sidebar_w_v1";
const SIDEBAR_W_MIN = 320;
const SIDEBAR_W_MAX = 680;          /* 절대 상한 */
const SIDEBAR_W_MAX_RATIO = 0.55;   /* 화면 폭의 55% — 지도 45% 확보 */
const SIDEBAR_W_DEFAULT = 390;

function sidebarMaxWidth() {
  const vw = Number(window.innerWidth || (document.documentElement && document.documentElement.clientWidth)) || 1440;
  return Math.max(SIDEBAR_W_MIN, Math.min(SIDEBAR_W_MAX, Math.round(vw * SIDEBAR_W_MAX_RATIO)));
}

function clampSidebarWidth(w) {
  const n = Number(w);
  if (!Number.isFinite(n)) return SIDEBAR_W_DEFAULT;
  return Math.max(SIDEBAR_W_MIN, Math.min(sidebarMaxWidth(), Math.round(n)));
}

function currentSidebarWidth() {
  const cs = getComputedStyle(document.documentElement).getPropertyValue("--sidebar-w");
  const n = parseFloat(cs);
  if (Number.isFinite(n)) return clampSidebarWidth(n);
  const sb = document.querySelector(".sidebar");
  if (sb) {
    const w = sb.getBoundingClientRect().width;
    if (w > 0) return clampSidebarWidth(w);
  }
  return SIDEBAR_W_DEFAULT;
}

function relayoutMapsAfterSidebarResize() {
  /* [2027.01.01.12] .78 4번 — kakaoState 는 const(전역 어휘 스코프 · window.kakaoState 아님)라 직접 참조.
     active 가 잠시 false/지연이어도 map 객체가 있으면 즉시 relayout() (드래그 중 타일 깨짐·잘림 방지) */
  var km = null;
  try { km = (typeof kakaoState !== "undefined" && kakaoState) ? kakaoState.map : null; } catch (e0) { km = null; }
  if (km) {
    try { km.relayout(); } catch (e) {}
  }
  if (mapView.mode === "local") {
    try { renderLocalMap(); } catch (e2) {}
  }
}

function applySidebarWidth(w, doRelayout) {
  const px = clampSidebarWidth(w);
  document.documentElement.style.setProperty("--sidebar-w", px + "px");
  const sp = document.getElementById("sidebarSplitter");
  if (sp) {
    sp.setAttribute("aria-valuenow", String(px));
    sp.setAttribute("aria-valuemin", String(SIDEBAR_W_MIN));
    sp.setAttribute("aria-valuemax", String(sidebarMaxWidth()));
  }
  if (doRelayout) relayoutMapsAfterSidebarResize();
  return px;
}

function resetSidebarWidth() {
  const w = applySidebarWidth(SIDEBAR_W_DEFAULT, true);
  try { window.localStorage.setItem(SIDEBAR_W_KEY, String(w)); } catch (err) {}
  return w;
}

function initSidebarSplitter() {
  let saved = SIDEBAR_W_DEFAULT;
  try {
    const v = window.localStorage.getItem(SIDEBAR_W_KEY);
    if (v != null && Number.isFinite(Number(v))) saved = Number(v);
  } catch (e) {}
  let prefW = Math.max(SIDEBAR_W_MIN, Math.min(SIDEBAR_W_MAX, Math.round(saved)));  /* 사용자가 고른 폭(viewport 클램프 전) */
  applySidebarWidth(prefW, false);
  const sp = document.getElementById("sidebarSplitter");
  if (!sp) return;
  const isDesktop = () => !window.matchMedia || window.matchMedia("(min-width: 900px)").matches;
  let drag = null;
  let raf = 0;

  const scheduleRelayout = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      relayoutMapsAfterSidebarResize();
    });
  };

  const onMove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.width = applySidebarWidth(drag.startW + (e.clientX - drag.startX), false);
    scheduleRelayout();
  };
  const onEnd = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const done = drag;
    drag = null;
    sp.classList.remove("dragging");
    document.body.classList.remove("sidebar-resizing");
    try { sp.releasePointerCapture(done.id); } catch (err) {}
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onEnd);
    window.removeEventListener("pointercancel", onEnd);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    const finalW = clampSidebarWidth(done.width);
    prefW = Math.max(SIDEBAR_W_MIN, Math.min(SIDEBAR_W_MAX, Math.round(done.width)));
    try { window.localStorage.setItem(SIDEBAR_W_KEY, String(finalW)); } catch (err) {}
    relayoutMapsAfterSidebarResize();
  };

  sp.addEventListener("pointerdown", e => {
    if (!isDesktop()) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const startW = currentSidebarWidth();
    drag = { id: e.pointerId, startX: e.clientX, startW: startW, width: startW };
    try { sp.setPointerCapture(e.pointerId); } catch (err) {}
    sp.classList.add("dragging");
    document.body.classList.add("sidebar-resizing");
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  });

  /* [2027.01.01.12] .78 4번 — 더블클릭(두 번 탭)하면 기본 폭 390px 로 복귀(저장값도 기본값으로) */
  sp.addEventListener("dblclick", e => {
    if (!isDesktop()) return;
    e.preventDefault();
    prefW = SIDEBAR_W_DEFAULT;
    resetSidebarWidth();
  });

  sp.addEventListener("keydown", e => {
    if (!isDesktop()) return;
    const cur = currentSidebarWidth();
    let next = null;
    if (e.key === "ArrowLeft") next = cur - 16;
    else if (e.key === "ArrowRight") next = cur + 16;
    else if (e.key === "Home") next = SIDEBAR_W_MIN;
    else if (e.key === "End") next = sidebarMaxWidth();
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); prefW = SIDEBAR_W_DEFAULT; resetSidebarWidth(); return; }
    if (next === null) return;
    e.preventDefault();
    prefW = next;
    const w = applySidebarWidth(next, true);
    try { window.localStorage.setItem(SIDEBAR_W_KEY, String(w)); } catch (err) {}
  });

  /* 창 크기 변경 시 화면 폭에 맞춰 클램프(모바일·폴드에서는 아무것도 바꾸지 않는다) */
  let wraf = 0;
  window.addEventListener("resize", () => {
    if (!isDesktop()) return;
    applySidebarWidth(prefW, false);
    if (wraf) return;
    wraf = requestAnimationFrame(() => { wraf = 0; relayoutMapsAfterSidebarResize(); });
  });

  window.__bibiSidebarSplit = {
    get: currentSidebarWidth, set: function (v) { prefW = v; return applySidebarWidth(v, true); },
    max: sidebarMaxWidth, min: function () { return SIDEBAR_W_MIN; }, def: function () { return SIDEBAR_W_DEFAULT; },
    reset: function () { prefW = SIDEBAR_W_DEFAULT; return resetSidebarWidth(); }, relayout: relayoutMapsAfterSidebarResize,
  };
}

initLocalMapEvents();
initSidebarSplitter();
bindKakaoEvents();

(function bindManagerLink() {
  try { window.name = "bibi_map"; } catch (e) {}
  const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("bibi_sync") : null;
  const link = document.getElementById("btnManagerLink");
  if (link) {
    const getCurAddr = () => {
      const titleAddr = (document.getElementById("pTitle")?.textContent || "").trim();
      const inputAddr = (document.getElementById("searchInput")?.value || "").trim();
      return (typeof state !== "undefined" && state.data && state.data.parcel && state.data.parcel.address)
        ? state.data.parcel.address.trim()
        : (titleAddr || inputAddr);
    };
    const syncHref = () => {
      const curAddr = getCurAddr();
      link.href = curAddr ? `manager?addr=${encodeURIComponent(curAddr)}` : "manager";
    };
    link.addEventListener("pointerdown", syncHref);
    link.addEventListener("click", ev => {
      syncHref();
      const curAddr = getCurAddr();
      if (bc && curAddr) {
        try { bc.postMessage({ type: "select_addr", addr: curAddr }); } catch (e) {}
      }
      ev.preventDefault();
      try { const w = window.open(link.href, "bibi_manager"); if (w && w.focus) w.focus(); } catch (e) { location.href = link.href; }
    });
  }
  const cancelBtn = document.getElementById("btnCancelLookup");
  const cancelOverlayBtn = document.getElementById("btnCancelOverlay");
  const _doCancelLookup = () => {
    if (_activeLookupAbort) { try { _activeLookupAbort.abort(); } catch (e) {} _activeLookupAbort = null; }
    const sb = document.querySelector("#searchForm button[type='submit']");
    if (sb) { sb.textContent = "🔍 조회"; sb.disabled = false; }
    if (cancelBtn) cancelBtn.style.display = "none";
    if (typeof LookupProgress !== "undefined" && LookupProgress.finish) {
      try { LookupProgress.finish(null, false, "조회를 취소했어요"); } catch (e) {}
    }
  };
  if (cancelBtn) cancelBtn.addEventListener("click", _doCancelLookup);
  if (cancelOverlayBtn) cancelOverlayBtn.addEventListener("click", _doCancelLookup);
  /* [2026.12.29.12] [추정시세] 탭 안 알약의 ✕ 중지 — 지도 위 오버레이는 조회 중 숨겨지므로 탭 안에서 바로 취소 */
  document.addEventListener("click", ev => {
    const t = ev.target;
    if (t && t.closest && t.closest("#valLookupCancel")) { ev.preventDefault(); _doCancelLookup(); }
  });
  if (bc) {
    bc.addEventListener("message", ev => {
      const msg = ev.data || {};
      if (msg.type === "lookup_addr" && msg.addr) {
        const inp = document.getElementById("searchInput");
        if (inp) inp.value = msg.addr;
        runAddressLookup(msg.addr, false);
      } else if (msg.type === "theme" && msg.theme) {
        document.documentElement.setAttribute("data-theme", msg.theme);
        try { localStorage.setItem(THEME_KEY, msg.theme); } catch (e) {}
        if (typeof updateThemeButton === "function") updateThemeButton(msg.theme);
        if (typeof refreshKakaoRadiusCircleTheme === "function") refreshKakaoRadiusCircleTheme();
        try { if (typeof syncKakaoMapDark === "function") syncKakaoMapDark(); } catch (e) {}
      } else if (msg.type === "unit" && msg.unit) {
        appState.unit = msg.unit;
        if (typeof syncUnitToggle === "function") syncUnitToggle();
        const _dst = (typeof captureSidebarDetailsState === "function") ? captureSidebarDetailsState() : null;
        renderAll();
        if (_dst && typeof restoreSidebarDetailsState === "function") restoreSidebarDetailsState(_dst);
      }
    });
  }
  const tBtn = document.getElementById("btnThemeToggle");
  if (tBtn && bc) {
    tBtn.addEventListener("click", () => {
      setTimeout(() => {
        const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
        try { bc.postMessage({ type: "theme", theme: cur }); } catch (e) {}
      }, 20);
    });
  }
})();

syncUnitToggle();
/* [2026.12.26.6] ?addr=... 진입 시 기본 사직동 98-8을 먼저 그리지 않고 로딩만 표시한 뒤 실제 지번 결과를 렌더
   [2026.12.30.5] .40 — 주소 선택 파라미터(?addr=·?q=·?pnu=)가 없이 처음 들어와도 사직동 98-8 을 기본 조회하지 않는다.
   우선순위(사무소 등록 좌표 → 접속 위치 → 부산광역시청)로 대상을 고를 때까지 로딩만 표시한다. */
(function initFirstRender() {
  let hasAddrParam = false;
  try {
    const q0 = new URLSearchParams(window.location.search);
    hasAddrParam = !!(String(q0.get("addr") || "").trim() || String(q0.get("q") || "").trim() || String(q0.get("pnu") || "").trim());
  } catch (e) {}
  const sb = document.getElementById("sidebarBody");
  if (sb) sb.innerHTML = `<div class="lp-note init-addr-loading" id="initAddrLoading" style="margin:18px 12px;text-align:center;font-size:var(--fs-body);font-weight:700;">⏳ 불러오는 중…</div>`;
  if (hasAddrParam) return;
  const mb0 = document.getElementById("mapBadgeAddr"); if (mb0) mb0.textContent = "위치 확인 중…";
})();
// 사업성 분석 · 추정시세 산정 기준 등 모달 팝업 마우스/터치 드래그 이동 지원
(function initDraggableIndexModals() {
  document.querySelectorAll(".modal-card").forEach(card => {
    const head = card.firstElementChild;
    if (!head) return;
    head.style.cursor = "grab";
    head.style.userSelect = "none";
    head.style.touchAction = "pinch-zoom";
    let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    head.addEventListener("pointerdown", e => {
      if (e.target.closest("button, a, input, select, textarea")) return;
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      ox = Number(card.dataset.dragX || 0);
      oy = Number(card.dataset.dragY || 0);
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
    });
    head.addEventListener("pointermove", e => {
      if (!dragging) return;
      const nx = Math.max(-window.innerWidth + 100, Math.min(window.innerWidth - 100, ox + (e.clientX - sx)));
      const ny = Math.max(-window.innerHeight + 80, Math.min(window.innerHeight - 80, oy + (e.clientY - sy)));
      card.dataset.dragX = String(nx);
      card.dataset.dragY = String(ny);
      card.style.transform = `translate(${nx}px, ${ny}px)`;
    });
    const end = () => { dragging = false; };
    head.addEventListener("pointerup", end);
    head.addEventListener("pointercancel", end);
  });
})();
const _btnRefreshParcel = document.getElementById("btnRefreshParcel");
if (_btnRefreshParcel) {
  _btnRefreshParcel.addEventListener("click", () => {
    const inp = (document.getElementById("searchInput")?.value || "").trim();
    const titleAddr = (document.getElementById("pTitle")?.textContent || "").trim();
    const q = inp || titleAddr;
    if (!q) return;
    runAddressLookup(q, false, null, true);
  });
}
function updateViewModeButton(mode) {
  const sw = document.getElementById("viewModeSwitch");
  if (!sw) return;
  const isPc = mode === "pc";
  sw.textContent = isPc ? "🖥️ PC" : "📱 폰";
  sw.setAttribute("aria-checked", isPc ? "true" : "false");
}
function applyViewMode(mode, save = true) {
  const m = mode === "pc" ? "pc" : "mobile";
  const vp = document.getElementById("bibiViewportMeta");
  if (vp) {
    vp.setAttribute(
      "content",
      m === "pc"
        ? "width=1280, minimum-scale=0.25, maximum-scale=5.0, user-scalable=yes, viewport-fit=cover"
        : "width=device-width, initial-scale=1.0, minimum-scale=0.5, maximum-scale=5.0, user-scalable=yes, viewport-fit=cover"
    );
  }
  document.documentElement.setAttribute("data-view-mode", m);
  updateViewModeButton(m);
  if (save) {
    try { localStorage.setItem("bibi_view_mode_v1", m); } catch (e) {}
    window.location.reload();
    return;
  }
  const relayoutMap = () => {
    if (typeof kakaoState !== "undefined" && kakaoState.active && kakaoState.map) {
      try { kakaoState.map.relayout(); } catch (e) {}
    }
  };
  setTimeout(relayoutMap, 120);
  setTimeout(relayoutMap, 400);
}
(function initViewModeSeg() {
  let saved = "mobile";
  try { saved = localStorage.getItem("bibi_view_mode_v1") === "pc" ? "pc" : "mobile"; } catch (e) {}
  const sw = document.getElementById("viewModeSwitch");
  if (sw) {
    updateViewModeButton(saved);
    sw.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-view-mode") === "pc" ? "pc" : "mobile";
      applyViewMode(cur === "pc" ? "mobile" : "pc", true);
    });
  }
})();
/* placeholder 포커스 즉시 100% 숨김 (input·textarea 공통) — blur 시 복원, i18n 번역과도 충돌 없음 */
(function initBibiPlaceholderHide() {
  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
    if (el.dataset && el.dataset.phActive === "1") return;
    const cur = el.getAttribute("placeholder");
    if (cur == null) return;
    try {
      el.dataset.phSaved = cur;
      el.dataset.phActive = "1";
    } catch (_) {}
    el.setAttribute("placeholder", "");
    try { el.placeholder = ""; } catch (_) {}
  });
  document.addEventListener("focusout", (e) => {
    const el = e.target;
    if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
    if (!el.dataset || el.dataset.phActive !== "1") return;
    const saved = el.dataset.phSaved || "";
    delete el.dataset.phActive;
    el.dataset.phSaved = "";
    el.setAttribute("placeholder", saved);
    try { el.placeholder = saved; } catch (_) {}
  });
})();

const _initQS = new URLSearchParams(window.location.search);
const _initAddrParam = (_initQS.get("addr") || "").trim();
const _initQParam = (_initQS.get("q") || "").trim();
const _initPnuParam = (_initQS.get("pnu") || "").trim();
/* [2026.12.30.5] .40 — ?addr= · ?q= · ?pnu= 중 하나라도 있으면 '주소 선택 후 진입'으로 본다 */
const _initHasParam = !!(_initAddrParam || _initQParam || _initPnuParam);
const _initAddr = _initAddrParam || _initQParam;
if (_initHasParam) {
  document.getElementById("searchInput").value = _initAddr || _initPnuParam;
  const _pt = document.getElementById("pTitle");
  const _pr = document.getElementById("pRoad");
  const _mb = document.getElementById("mapBadgeAddr");
  if (_pt) _pt.textContent = _initAddr || _initPnuParam;
  if (_pr) _pr.textContent = "선택한 필지 정보를 불러오는 중…";
  if (_mb) _mb.textContent = _initAddr || _initPnuParam;
}

/* ══ [2026.12.30.5] .40 — 매물분석 첫 진입(주소 선택 없음) 기본 위치 우선순위 ══════════════
 *  매물관리 0건 분기와 동일: ① 사무소 등록 좌표 → ② 접속 위치(geolocation 허용 시) → ③ 부산광역시청
 *  (35.1799421, 129.0752054) — 기본 사직동 98-8 조회는 제거한다. */
const MAP_CITY_HALL = { lat: 35.1799421, lng: 129.0752054, addr: "부산광역시 연제구 중앙대로 1001", label: "부산광역시청" };
let _mapInitTier = "";
function mapCurrentPosition(maxWaitMs) {
  return new Promise(resolve => {
    try {
      if (!navigator || !navigator.geolocation) { resolve(null); return; }
      let done = false;
      const finish = v => { if (!done) { done = true; resolve(v); } };
      const timer = setTimeout(() => finish(null), Math.max(1500, Number(maxWaitMs) || 6000));
      navigator.geolocation.getCurrentPosition(
        pos => { clearTimeout(timer); finish({ lat: Number(pos.coords.latitude), lng: Number(pos.coords.longitude) }); },
        () => { clearTimeout(timer); finish(null); },
        { enableHighAccuracy: false, timeout: Math.max(1500, Number(maxWaitMs) || 6000), maximumAge: 300000 }
      );
    } catch (e) { resolve(null); }
  });
}
async function mapGeocodeAddress(addr) {
  const q = String(addr || "").trim();
  if (!q) return null;
  try {
    const d = await fetch(`api/manager/geocode?q=${encodeURIComponent(q)}`).then(r => r.json());
    if (d && d.ok && Number.isFinite(Number(d.lat)) && Number.isFinite(Number(d.lng))) {
      return { lat: Number(d.lat), lng: Number(d.lng), address: d.address || q };
    }
  } catch (e) {}
  return null;
}
async function resolveInitialMapTarget() {
  /* ① 사무소 등록 좌표 */
  try { await ensureMapOfficeSettings(); } catch (e) {}
  const s = appState.officeSettings || {};
  const officeAddr = String(s.office_addr || "").trim();
  if (officeAddr) {
    const g = await mapGeocodeAddress(officeAddr);
    if (g) return { tier: "office", addr: officeAddr, lat: g.lat, lng: g.lng };
  }
  /* ② 접속 위치(geolocation 허용 시) — 좌표를 지번·주소로 되돌려 조회 */
  const geo = await mapCurrentPosition(6000);
  if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) {
    try {
      const d = await fetch(`api/quick_parcel?lat=${encodeURIComponent(geo.lat)}&lng=${encodeURIComponent(geo.lng)}`).then(r => r.json());
      const addr = (d && d.ok) ? String(d.address || d.jibun || "").trim() : "";
      if (addr) return { tier: "geolocation", addr: addr, lat: Number(d.lat) || geo.lat, lng: Number(d.lng) || geo.lng };
    } catch (e) {}
  }
  /* ③ 부산광역시청 */
  return { tier: "cityhall", addr: MAP_CITY_HALL.addr, lat: MAP_CITY_HALL.lat, lng: MAP_CITY_HALL.lng };
}
async function runInitialMapLookup() {
  const t = await resolveInitialMapTarget();
  _mapInitTier = t.tier;
  try { window.__mapInitTier = t.tier; appState.initTier = t.tier; appState.initAddr = t.addr; appState.initCenter = { lat: t.lat, lng: t.lng }; } catch (e) {}
  const inp = document.getElementById("searchInput"); if (inp) inp.value = t.addr;
  const mb = document.getElementById("mapBadgeAddr"); if (mb) mb.textContent = t.addr;
  const pt = document.getElementById("pTitle"); if (pt) pt.textContent = t.addr;
  const pr = document.getElementById("pRoad"); if (pr) pr.textContent = "선택한 필지 정보를 불러오는 중…";
  runAddressLookup(t.addr, false, { lat: t.lat, lng: t.lng });
}
async function resolvePnuInitialTarget(pnu) {
  try {
    const d = await fetch(`api/parcel_polygon?pnu=${encodeURIComponent(pnu)}`).then(r => r.json());
    if (d && d.ok) {
      const addr = String(d.addr || d.jibun || "").trim();
      if (addr) {
        const inp = document.getElementById("searchInput"); if (inp) inp.value = addr;
        runAddressLookup(addr, false);
        return;
      }
    }
  } catch (e) {}
  runInitialMapLookup();
}

initKakaoMap();
let _keepMaxZoomOnce = false;
if (_initHasParam) {
  // 매물관리 등 외부에서 특정 주소로 들어온 경우 최대 확대(level 1)로 바로 전체 조회
  _keepMaxZoomOnce = true;
  if (_initAddr) runAddressLookup(_initAddr, false);
  else resolvePnuInitialTarget(_initPnuParam);
} else {
  // [2026.12.30.5] .40 — 주소 선택 없는 첫 진입: 98-8 대신 사무소 → 접속 위치 → 부산광역시청 순으로 이동·조회
  runInitialMapLookup();
}

// 로그아웃 동기화: 매물관리에서 로그아웃하면 열려 있는 매물분석 탭은 즉시 닫고,
// 브라우저가 window.close()를 막으면 로그인 화면(/)으로 이동한다.
try {
  const _authBC = new BroadcastChannel("bibi_auth");
  _authBC.addEventListener("message", ev => {
    if (ev && ev.data && ev.data.type === "logout") {
      try { if (typeof clearMapRegistryStorage === "function") clearMapRegistryStorage(); } catch (e) {}
      try { window.close(); } catch (e) {}
      setTimeout(() => { try { window.location.replace("/"); } catch (e) { location.href = "/"; } }, 240);
    }
  });
} catch (e) {}

/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.28.1] 매물분석(/map) — 분석 리포트 · 30일 임시 보관함 · 매물 등록 연결
 *   · 공통 모듈 report_ui.js(ReportUI)를 매물관리와 같은 UI·로직으로 호출
 *   · 세션 만료(401) 응답이 오면 안내 후 로그인 화면(/)으로 이동
 * ══════════════════════════════════════════════════════════════════════ */
function mapPropTypeOf(p) {
  const pk = String((p && p.propKind) || "");
  if (pk === "아파트") return "아파트";
  if (pk === "오피스텔") return "오피스텔";
  if (pk === "연립·다세대" || pk === "연립/다세대") return "연립/다세대";
  if (pk === "상업·업무") return "상가";
  if (pk === "토지") return "토지";
  return (p && p.type) || "상가";
}
function mapParcelToListing(p) {
  p = p || activeParcel() || {};
  const addr = String(p.jibun || "").trim();
  const approval = (p.approval && p.approval !== "-") ? String(p.approval) : "";
  return {
    id: null, title: addr, address: addr, road_address: String(p.road || ""),
    prop_type: mapPropTypeOf(p), deal_type: "매매", status: "",
    price_man: 0, rent_man: 0, mgmt_fee_man: 0,
    area_exclusive_sqm: 0, area_supply_sqm: Number(p.bldgSqm || 0), area_land_sqm: Number(p.landSqm || 0),
    floor: "", total_floor: (p.floors && p.floors !== "-") ? String(p.floors) : "",
    rooms: "", direction: "", parking: String(p.parkingText || ""), approval_date: approval,
    features: "", private_memo: "", extra_json: {}, pnu: String(p.pnu || ""),
    _parcel: p,
  };
}
function mapReportPnu() {
  const p = activeParcel() || {};
  const pnu = String(p.pnu || "").trim();
  return /^\d{19}$/.test(pnu) ? pnu : "";
}
async function ensureMapOfficeSettings() {
  if (appState.officeSettingsLoaded) return;
  appState.officeSettingsLoaded = true;
  try {
    const r = await fetch("api/manager/settings").then(x => x.json());
    if (r && r.ok && r.settings) appState.officeSettings = r.settings;
  } catch (e) {}
}
async function mapFetchLookupForReport(q) {
  const last = appState.lastLookup;
  const p = activeParcel();
  /* [2026.12.28.4] 주소 문자열이 아니라 지금 열려 있는 필지가 그 조회 결과인지로도 매칭한다(_lookupKey·PNU).
     부산광역시 동래구 사직동 98-8 처럼 주소창엔 풀주소, 마지막 검색은 '사직동98-8'인 경우에도 같은 필지면 캐시를 쓴다. */
  const pnu = String((p && p.pnu) || "").trim();
  const lastPnu = String((last && last.data && (last.data.store_pnu || (last.data.place && last.data.place.pnu) || last.data.pnu)) || "").trim();
  const sameParcel = !!(last && last.data && last.data.ok && p && p._lookupKey && p._lookupKey === last.key);
  const matched = !!(last && last.data && last.data.ok && (
    last.key === _normAddrKey(q) || sameParcel || (pnu && lastPnu && /^\d{19}$/.test(pnu) && pnu === lastPnu)
  ));
  if (matched) {
    /* lazy 첫 조회의 빠진 탭 데이터(토지소유·적정 시세·매물 등)를 자동으로 먼저 1회 로드(캐시 저장)한 뒤 리포트에 넘긴다 */
    if (p && p.lazyMode) {
      try { await ensureParcelTabsLoaded(p); } catch (e) {}
    }
    return { lookup: last.data, error: "" };
  }
  return fetch(`api/lookup?q=${encodeURIComponent(q)}`).then(r => r.json()).then(r => {
    if (r && r.ok) return { lookup: r, error: "" };
    return { lookup: null, error: (r && (r.error || r.message)) || "공적자료를 불러오지 못했습니다." };
  }).catch(() => ({ lookup: null, error: "네트워크 오류로 공적자료를 불러오지 못했습니다." }));
}
function openMapReportModal() {
  const p = activeParcel();
  if (!p) return;
  if (window.DeckUI && typeof window.DeckUI.open === "function") { try { return window.DeckUI.open(p); } catch (e) {} }
  if (!window.ReportUI) { showBibiToast("리포트 모듈을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요."); return; }
  ensureMapOfficeSettings();
  const sv = (typeof mapRegistryMergedSummary === "function") ? mapRegistryMergedSummary(p) : null;
  window.ReportUI.open({
    listing: mapParcelToListing(p),
    pnu: mapReportPnu(),
    reg: sv || null,
  });
}
function mapAddListingFromCurrent() {
  const p = activeParcel() || {};
  const addr = String(p.jibun || "").trim();
  const pnu = mapReportPnu();
  const qs = "manager?add=1&addr=" + encodeURIComponent(addr) + (pnu ? "&pnu=" + encodeURIComponent(pnu) : "");
  let w = null;
  try { w = window.open(qs, "bibi_manager"); } catch (e) {}
  if (!w) { try { location.href = qs; } catch (e) {} }
  else showBibiToast("매물관리 새 매물 등록 창을 열었어요 — 이 필지의 임시 리포트가 있으면 자동으로 안내합니다.");
}
(function initMapReportUI() {
  if (!window.ReportUI) return;
  window.ReportUI.configure({
    toast: (msg) => showBibiToast(msg),
    confirm: (msg, opts) => (typeof bibiConfirm === "function" ? bibiConfirm(msg, opts || {}) : Promise.resolve(window.confirm(msg))),
    getSettings: () => appState.officeSettings || {},
    getUser: () => appState.me || {},
    getPnuOf: () => mapReportPnu(),
    getRegistry: (it) => {
      const p = (it && it._parcel) || activeParcel();
      /* [2026.12.29.6] 토지·건물 2슬롯을 합산 요약으로 리포트에 넘긴다 */
      return (p && typeof mapRegistryMergedSummary === "function") ? mapRegistryMergedSummary(p) : null;
    },
    registryUploadOpts: () => ({
      uploadUrl: "api/registry-pdf/analyze",
      statusUrl: (jobId) => `api/registry-pdf/status/${jobId}`,
    }),
    afterRegistryUpload: (it, out) => {
      const p = (it && it._parcel) || activeParcel();
      if (!p) return;
      try {
        saveMapRegistry(p, out.registry || {});
        if (typeof mapRegistryRenderResult === "function") mapRegistryRenderResult(p);
      } catch (e) {}
    },
    openRegistry: (it, addr) => {
      if (typeof openIrosWithAddress === "function") openIrosWithAddress(addr || (it && it.address) || mapReportPnu() || "");
    },
    fetchLookup: mapFetchLookupForReport,
    openAddListing: (opts) => {
      const qs = "manager?add=1&addr=" + encodeURIComponent(opts.address || "") +
        "&pnu=" + encodeURIComponent(opts.pnu || "") + "&report=" + encodeURIComponent(opts.reportId || "");
      let w = null;
      try { w = window.open(qs, "bibi_manager"); } catch (e) {}
      if (!w) { try { location.href = qs; } catch (e) {} }
    },
  });
})();
/* ══════════════════════════════════════════════════════════════════════
 * [2026.12.29.2] 매물분석(/map) — 분석 · 사업성 · 리포트 통합 모듈(DeckUI) 연결
 * ══════════════════════════════════════════════════════════════════════ */
/* [2026.12.29.11] 분석 · 리포트 열 때 미수신 필수값 보충 — 아직 안 연 탭(building·land)과 토지이용계획만.
   이미 연 탭(p._tabLoaded)과 캐시(LAND_PLAN.cache)는 재조회 0건. */
function deckMissingTabs(p) {
  const out = [];
  if (!p || !p.lazyMode) return out;
  const pending = Array.isArray(p.tabPending) ? p.tabPending : [];
  ["building", "land"].forEach(tab => {
    if (pending.indexOf(tab) < 0) return;
    if (p._tabLoaded && p._tabLoaded[tab]) return;
    out.push(tab);
  });
  return out;
}
function deckNeedsSupplement(p, pnu) {
  if (deckMissingTabs(p).length) return true;
  if (pnu && !LAND_PLAN.cache[pnu] && !LAND_PLAN.loading[pnu] && !LAND_PLAN.error[pnu]) return true;
  return false;
}
function ensureDeckMissingData(p, pnu) {
  const jobs = [];
  deckMissingTabs(p).forEach(tab => {
    jobs.push(loadParcelTab(p, tab, {}).catch(() => null));
  });
  if (pnu) {
    try {
      const lp = ensureLandPlan(pnu, p);
      if (lp && typeof lp.then === "function") jobs.push(lp.catch(() => null));
    } catch (e) {}
  }
  if (!jobs.length) return Promise.resolve([]);
  return Promise.allSettled(jobs);
}
(function configureDeckUI() {
  if (!window.DeckUI) return;
  window.DeckUI.configure({
    toast: (msg) => showBibiToast(msg),
    confirm: (msg, opts) => (typeof bibiConfirm === "function" ? bibiConfirm(msg, opts || {}) : Promise.resolve(window.confirm(msg))),
    activeParcel: () => activeParcel(),
    openModal: (title, html) => openModal(title, html),
    exclusionOf: (p) => ((p && p.feasibilityExcluded && p.feasibilityExcluded.text) ? p.feasibilityExcluded : feasibilityExclusion(p)),
    openExcluded: (p, ex) => {
      openModal(`사업성 분석 · ${(p && p.jibun) || ""}`, `<div class="info-card"><div class="lp-warn">${escapeHtml((ex && ex.text) || "사업성 분석 대상이 아닙니다.")}</div></div>`);
      appState.modalCloseLock = true;
      const card = document.querySelector("#infoModal .modal-card");
      if (card) { card.classList.remove("deck-modal", "deck-max"); card.classList.add("feas-modal"); }
    },
    getLandPlan: (pnu) => (pnu && LAND_PLAN.cache[pnu]) || null,
    getLandPlanError: (pnu) => (pnu && LAND_PLAN.error[pnu]) || "",
    isLandPlanLoading: (pnu) => !!(pnu && LAND_PLAN.loading[pnu]),
    ensureLandPlan: (pnu, p) => ensureLandPlan(pnu, p),
    /* [2026.12.29.11] 분석 · 리포트를 열 때 아직 안 받은 필수값만 그때 보충 — 토지이용계획 · building(floorRent) · land */
    deckNeedsSupplement: (p, pnu) => deckNeedsSupplement(p, pnu),
    ensureDeckMissing: (p, pnu) => ensureDeckMissingData(p, pnu),
    ensureAct: (pnu, p) => new Promise((resolve) => {
      try { ensureLandAct(pnu, p); } catch (e) {}
      let n = 0;
      const iv = setInterval(() => {
        n += 1;
        if (LAND_ACT.cache[pnu] || LAND_ACT.error[pnu] || !LAND_ACT.loading[pnu] || n > 40) { clearInterval(iv); resolve(); }
      }, 150);
    }),
    getActItems: (p) => {
      const pnu = String((p && p.pnu) || "").trim();
      const d = pnu && LAND_ACT.cache[pnu];
      return (d && Array.isArray(d.items)) ? d.items : [];
    },
    getParcelPolygons: (p) => {
      try {
        const L = appState.lastLookup;
        const pnu = String((p && p.pnu) || "").trim();
        const lastPnu = String((L && L.data && (L.data.store_pnu || (L.data.place && L.data.place.pnu) || L.data.pnu)) || "").trim();
        if (L && L.data && Array.isArray(L.data.polygons) && L.data.polygons.length && (!pnu || !lastPnu || pnu === lastPnu)) return L.data.polygons;
      } catch (e) {}
      return (p && Array.isArray(p.polygons)) ? p.polygons : [];
    },
    getRegistry: (p) => {
      const pp = (p && p._parcel) || p || activeParcel();
      return (pp && typeof mapRegistryMergedSummary === "function") ? mapRegistryMergedSummary(pp) : null;
    },
    ensureMortgageRates: () => { try { ensureFeasMortgageRates(); } catch (e) {} },
    /* [2026.12.29.5] 은행별 금리 선택기 재사용 — 금감원 주담대 금리 목록을 DeckUI 에도 전달 */
    getMortgageRates: () => {
      try { return FeasLoans.rates || null; } catch (e) { return null; }
    },
    getRatesAvg: () => {
      try { const r = FeasLoans.rates; return (r && r.ok && r.summary) ? (Number(r.summary.avg) || 0) : 0; } catch (e) { return 0; }
    },
    ensureOffice: () => { try { ensureMapOfficeSettings(); } catch (e) {} },
    getSettings: () => appState.officeSettings || {},
    getUser: () => appState.me || {},
    listingOf: (p) => mapParcelToListing(p || activeParcel()),
    openAddListing: (opts) => {
      const qs = "manager?add=1&addr=" + encodeURIComponent(opts.address || "") +
        "&pnu=" + encodeURIComponent(opts.pnu || "") + "&report=" + encodeURIComponent(opts.reportId || "");
      let w = null;
      try { w = window.open(qs, "bibi_manager"); } catch (e) {}
      if (!w) { try { location.href = qs; } catch (e) {} }
    },
    /* [2026.12.30.4] .39 — 사업성 분석 창에서 세금 상세 계산 팝업(취득세·양도소득세) 호출 */
    openTaxCalcModal: (opts) => openDeckTaxModal(opts),
    /* [2027.01.01.6] .72 23번 — `↺ 기본값으로` 시 이 필지의 등기부 저장 슬롯(요약·공유자)을 버리고 빈 상태로 되돌린다 */
    forgetRegistry: (p) => {
      const pp = (p && p._parcel) || p || activeParcel() || {};
      try { mapRegistryAllKeys(pp).forEach(k => { try { localStorage.removeItem(k); } catch (e) {} try { sessionStorage.removeItem(k); } catch (e) {} }); } catch (e) {}
      try { if (pp && typeof pp === "object") { pp.registrySummary = null; pp.regOwners = []; if (pp.data) { pp.data.registrySummary = null; pp.data.regOwners = []; } } } catch (e) {}
      try { if (typeof appState !== "undefined" && appState.customParcel === pp) { appState.customParcel.registrySummary = null; appState.customParcel.regOwners = []; } } catch (e) {}
    },
    /* [2027.01.01.6] .72 23번 — 양도세·취득세 상세 계산 캐시(등기부에서 채운 소유자·취득가·거주연수 등)도 초기화 */
    forgetTaxCache: (p) => {
      try { closeDeckTaxModal(); } catch (e) {}
      try {
        const pp = (p && p._parcel) || p || activeParcel() || {};
        taxState.key = ""; taxState.owners = []; taxState.saleInput = ""; taxState.acqInput = "";
        taxState.trHouseCount = "1"; taxState.trAdjusted = false; taxState.trResideYears = "";
        taxState.acqCount = "1"; taxState.acqAdjusted = false; taxState.acqOver85 = false;
        initTaxState(pp);
        taxState.owners = [{ name: "", share: "100%", cause: "", acquireDate: "", acquisitionCost: "", expense: "" }];
      } catch (e) {}
    },
    openRegistry: (it, addr) => {
      if (typeof openIrosWithAddress === "function") openIrosWithAddress(addr || (it && it.address) || mapReportPnu() || "");
    },
  });
})();

(function bindMapReportButtons() {
  const b1 = document.getElementById("btnAnalysisReport");
  if (b1) b1.addEventListener("click", openMapReportModal);
  const b2 = document.getElementById("btnReportVaultTop");
  if (b2) b2.addEventListener("click", () => { if (window.ReportUI) window.ReportUI.openVault(); });
  const b3 = document.getElementById("btnAddListingFromMap");
  if (b3) b3.addEventListener("click", mapAddListingFromCurrent);
  ensureMapOfficeSettings();
})();

/* [2026.12.28.1] 401 방어 — 세션 만료·미로그인 응답이면 짧게 안내 후 로그인 화면(/)으로 */
(function installMapAuthGuard() {
  let redirecting = false;
  function needLogin() {
    if (redirecting) return;
    redirecting = true;
    try { showBibiToast("로그인이 필요해요. 로그인 화면으로 이동합니다…"); } catch (e) {}
    setTimeout(() => {
      try { window.location.replace("/?next=" + encodeURIComponent(location.pathname + location.search)); }
      catch (e) { location.href = "/"; }
    }, 900);
  }
  if (window.fetch) {
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      return origFetch(input, init).then((res) => {
        try {
          const url = typeof input === "string" ? input : ((input && input.url) || "");
          if (res && res.status === 401 && !/api\/auth\//.test(url)) needLogin();
        } catch (e) {}
        return res;
      });
    };
  }
})();

/* [2026.12.28.5] 행위제한 검색창 sticky top 보정 — 폰(<900px)에서는 상단 툴바 바로 아래에 고정 */
(function initActStickyTopVar() {
  function sync() {
    try {
      const tb = document.querySelector(".toolbar");
      const h = tb ? Math.round(tb.getBoundingClientRect().height || 0) : 0;
      document.documentElement.style.setProperty("--tb-sticky-h", h + "px");
    } catch (e) {}
  }
  sync();
  window.addEventListener("resize", sync);
  window.addEventListener("load", sync);
})();

/* [2026.12.29.6] 성능 검증용 공개 훅 */
window.__bibiPerf = {
  prefetchParcelTabs: prefetchParcelTabs,
  scheduleLazyPrefetch: scheduleLazyPrefetch,
  loadParcelTab: loadParcelTab,
  ensureLandPlan: ensureLandPlan,
  ensureLandAct: ensureLandAct,
  loadMapRegistrySlots: loadMapRegistrySlots,
  mapRegistrySlotFor: mapRegistrySlotFor,
  regJibunKeyOf: regJibunKeyOf,
  mapRegistryJibunMismatch: mapRegistryJibunMismatch,
  mergeMapRegistrySlots: mergeMapRegistrySlots,
  clearMapRegistryStorage: clearMapRegistryStorage,
  computeTransferSplit: TaxCalc.computeTransferSplit,
  computeTransfer: TaxCalc.computeTransfer,
  taxState: taxState,
  taxApplyRegistryOwners: taxApplyRegistryOwners,
};

/* ══ [2026.12.30.8] .43 — 5번: 카카오 지도 다크모드(CSS 필터 꼼수) ══
   · ROADMAP 베이스 타일 이미지(mts.kakaocdn.net/api/v1/tile/PNGSD02/…)에만 필터를 건다.
   · 스카이뷰(map_skyview) · 하이브리드 라벨(PNGSD_SKYH02) · 지적도(PNGSD_CAD02) · 로드뷰(PNGSD_RV02)
     타일과 핀·필지 경계·배지·오버레이(CustomOverlay)에는 전혀 걸리지 않는다.
   · 위성(SKYVIEW)·로드뷰 모드가 켜지면 컨테이너 클래스(kakao-dark-tiles)를 빼서 자동 해제. */
function syncKakaoMapDark() {
  const el = document.getElementById("kakaoMapContainer");
  if (!el) return;
  const dark = (typeof kakaoRadiusIsDark === "function") ? kakaoRadiusIsDark() : (document.documentElement.getAttribute("data-theme") === "dark");
  const road = !kakaoState.mapType || kakaoState.mapType === "ROADMAP";
  const rv = !!kakaoState.roadviewOn;
  el.classList.toggle("kakao-dark-tiles", !!(dark && road && !rv));
}

/* ══ [2026.12.30.8] .43 — 7번: 전 화면 ? 도움말 버튼·풍선도움말 통일 ══
   · .val-help(추정시세 산정 기준 팝업의 ? 풍선 등)을 사업성 분석 .deck-tip-box 와 같은 디자인·동작으로.
   · 호버 = 열림(버튼을 벗어나면 200ms 후 닫힘) / 클릭 = 고정 / 📌 핀 = 고정 토글
   · 다시 핀 클릭 · 바깥 클릭 · Esc · 다른 ? 열기 → 닫힘 */
(function initBibiHelpTip() {
  const ST = { box: null, target: null, hideTimer: 0, pinned: false, key: "", resizing: false };
  /* ══ [2026.12.31.5] .51 — 6번: ? 풍선도움말 PC 폭 조절(resize: horizontal) + 항목(key)별 폭 localStorage 기억 ══
     · 기본 max-width min(460px, 90vw) · PC 280px ~ min(680px, 92vw) · 조절한 그 항목(key)만 기억 · 폰(<=640px) 92vw 자동 */
  /* [2026.12.31.6] .52 12번 — ? 풍선도움말 resize: both(가로+세로) · 항목별 localStorage · 외부 클릭 닫힘 가드
     → BibiShared.TooltipResizer 공통 모듈(deck_ui.js 와 단일 출처)에 위임 */
  const TIP_RESIZER = new(window.BibiShared.TooltipResizer)({
    isNarrow: () => (window.innerWidth || document.documentElement.clientWidth || 0) <= 640,
    storeKey: "bibi_tip_size_v1", minW: 280, maxW: 680, minH: 90,
    onEnd: () => { try { if (ST.target) place(ST.target); } catch (e) {} },
  });
  function tipKeyOf(btn) {
    try {
      const wrap = btn.closest(".val-help");
      const bub = wrap ? wrap.querySelector(".val-help-bubble .vh-title") : null;
      const title = bub ? String(bub.textContent || "").trim().slice(0, 30) : "";
      const host = btn.closest("[id]");
      return (host && host.id ? host.id : "tip") + "|" + (title || String(btn.getAttribute("aria-label") || "").slice(0, 30));
    } catch (e) { return "tip"; }
  }
  function applyTipWidth(el, key) { TIP_RESIZER.apply(el, key); }
  function tipResizeStart(el, ev) { TIP_RESIZER.start(el, ev); ST.resizing = TIP_RESIZER.resizing; }
  function tipResizeEnd(el) { TIP_RESIZER.end(el, ST.key); ST.resizing = false; }
  /* 드래그가 툴팁 밖에서 끝나도(pointerup 이 el 밖) 크기 저장·가드가 동작하도록 전역 리스너 */
  try {
    window.addEventListener("pointerup", () => { if (TIP_RESIZER.resizing && ST.box) tipResizeEnd(ST.box); });
    window.addEventListener("mouseup", () => { if (TIP_RESIZER.resizing && ST.box) tipResizeEnd(ST.box); });
  } catch (eG) {}
  function ensureBox() {
    if (ST.box && document.body && document.body.contains(ST.box)) return ST.box;
    let el = document.getElementById("bibiHelpTipBox");
    if (!el) {
      el = document.createElement("div");
      el.id = "bibiHelpTipBox";
      el.className = "bibi-tip-box";
      el.setAttribute("role", "tooltip");
      el.addEventListener("mouseenter", () => { if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; } });
      el.addEventListener("mouseleave", () => { if (!ST.pinned) scheduleHide(200); });
      /* [2026.12.31.5] .51 — 6번: 모서리 드래그로 폭 조절 → 드래그 종료 시 그 항목(key) 폭 기억 */
      el.addEventListener("pointerdown", ev => tipResizeStart(el, ev));
      el.addEventListener("pointerup", () => tipResizeEnd(el));
      el.addEventListener("mouseup", () => tipResizeEnd(el));
      el.addEventListener("touchend", () => tipResizeEnd(el));
      el.addEventListener("click", ev => {
        const pb = ev.target && ev.target.closest ? ev.target.closest("[data-bibi-tip-pin]") : null;
        if (!pb) return;
        try { ev.stopPropagation(); } catch (e0) {}
        if (ST.pinned) { hideNow(); return; }
        ST.pinned = true;
        el.classList.add("pinned");
        pb.setAttribute("aria-pressed", "true");
        if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
      });
      document.body.appendChild(el);
    }
    ST.box = el;
    return el;
  }
  function bubbleHtmlOf(btn) {
    const wrap = btn && btn.closest ? btn.closest(".val-help") : null;
    const bub = wrap ? wrap.querySelector(".val-help-bubble") : null;
    return bub ? bub.innerHTML : "";
  }
  function place(btn) {
    const el = ensureBox();
    el.style.left = "0px"; el.style.top = "0px";
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 360;
    const vh = window.innerHeight || document.documentElement.clientHeight || 640;
    const tw = el.offsetWidth, th = el.offsetHeight, m = 8;
    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(m, Math.min(left, vw - tw - m));
    let top = rect.bottom + 8;
    if (top + th > vh - m) {
      const above = rect.top - th - 8;
      top = (above >= m) ? above : Math.max(m, vh - th - m);
    }
    el.style.left = Math.round(left) + "px";
    el.style.top = Math.round(top) + "px";
  }
  /* [2026.12.30.10] .45 — 2번: 핀 고정 툴팁이 스크롤·리사이즈를 따라 ? 버튼을 추적(뷰포트 밖으로 나가면 닫힘) */
  function followTarget() {
    if (!ST.target || !ST.box || !ST.box.classList.contains("open")) return;
    if (!document.body.contains(ST.target)) { hideNow(); return; }
    const rect = ST.target.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 360;
    const vh = window.innerHeight || document.documentElement.clientHeight || 640;
    if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) { hideNow(); return; }
    place(ST.target);
  }
  function show(btn, pinned) {
    if (!btn) return;
    const html = bubbleHtmlOf(btn);
    if (!html) return;
    const el = ensureBox();
    el.innerHTML = '<button type="button" class="bibi-tip-pin" data-bibi-tip-pin="1" aria-pressed="' + (pinned ? "true" : "false") + '" aria-label="도움말 고정" title="고정(핀)">📌</button>' +
      '<div class="bibi-tip-body">' + html + '</div>';
    el.classList.add("open");
    el.classList.toggle("pinned", !!pinned);
    ST.target = btn; ST.pinned = !!pinned;
    ST.key = tipKeyOf(btn);
    applyTipWidth(el, ST.key);
    if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
    try { btn.setAttribute("aria-expanded", "true"); } catch (e) {}
    place(btn);
  }
  function scheduleHide(delay) {
    if (ST.hideTimer) clearTimeout(ST.hideTimer);
    ST.hideTimer = setTimeout(() => {
      ST.hideTimer = 0;
      if (!ST.pinned) hideNow();
    }, delay == null ? 200 : delay);
  }
  function hideNow() {
    if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
    if (ST.target) { try { ST.target.setAttribute("aria-expanded", "false"); } catch (e) {} }
    if (ST.box) { ST.box.classList.remove("open"); ST.box.classList.remove("pinned"); }
    ST.target = null; ST.pinned = false;
  }
  document.addEventListener("mouseover", e => {
    const b = e.target && e.target.closest ? e.target.closest(".val-help-btn") : null;
    if (b) {
      if (ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
      if (ST.target === b) return;
      if (ST.pinned) hideNow();
      show(b, false);
      return;
    }
    if (ST.box && e.target && ST.box.contains(e.target) && ST.hideTimer) { clearTimeout(ST.hideTimer); ST.hideTimer = 0; }
  });
  document.addEventListener("mouseout", e => {
    const b = e.target && e.target.closest ? e.target.closest(".val-help-btn") : null;
    if (!b) return;
    const rel = e.relatedTarget;
    if (rel && ST.box && ST.box.contains(rel)) return;
    if (rel && b.contains && b.contains(rel)) return;
    if (!ST.pinned) scheduleHide(200);
  });
  document.addEventListener("click", e => {
    const t = e.target;
    const b = t && t.closest ? t.closest(".val-help-btn") : null;
    if (b) {
      /* [2026.12.31.3] .49 — 1번: <summary> 아코디언 제목 안의 ? 를 눌러도 아코디언이 열리고 닫히지 않게 전파·기본 동작을 막는다 */
      try { e.stopPropagation(); e.preventDefault(); } catch (e0) {}
      if (ST.target === b && ST.pinned) hideNow(); else show(b, true);
      return;
    }
    /* [2026.12.31.6] .52 12번 — 리사이즈 드래그 직후 마우스를 떼며 생기는 click 으로 닫히지 않게 가드 */
    if (TIP_RESIZER.guard()) return;
    if (ST.target && ST.pinned) {
      const inBox = ST.box && t && ST.box.contains(t);
      if (!inBox) hideNow();
    }
  });
  document.addEventListener("keydown", e => {
    const k = e.key || e.keyCode;
    if (k === "Escape" || k === "Esc" || k === 27) { if (ST.target) hideNow(); }
  });
  window.addEventListener("resize", () => { if (ST.target && ST.box && ST.box.classList.contains("open")) { applyTipWidth(ST.box, ST.key); show(ST.target, ST.pinned); } });
  /* [2026.12.30.10] .45 — 2번: 스크롤(어느 스크롤 컨테이너든 capture)하면 열려 있는 풍선이 ? 버튼을 따라간다 */
  window.addEventListener("scroll", () => { followTarget(); }, { capture: true, passive: true });
  window.__bibiHelpTip = {
    hide: hideNow,
    state: () => ({ open: !!(ST.box && ST.box.classList.contains("open")), pinned: ST.pinned, hasTarget: !!ST.target }),
  };
})();


/* ══ [2026.12.31.5] .51 — 2번: 지도 ↔ 아래 패널 드래그 높이 조절(모바일/좁은 PC <= 860px, 매물분석 /map) ══
   · 터치(touch/pointer)·마우스 드래그로 지도 높이 22vh ~ 72vh 자유 조절(기본 43vh) · 높이 비율 localStorage 기억
   · 드래그 종료 시 카카오 지도 relayout() 자동 호출 · 두 번 탭/두 번 클릭(또는 키보드 Enter) 시 기본 높이 복귀 */
(function initMapHeightSplit() {
  const KEY = "bibi_map_m_h_v1", DEF_VH = 43, MIN_VH = 22, MAX_VH = 72;
  /* [2026.12.31.6] .52 11번 — 폰(dvh/innerHeight) 기준 안전 여백 상한: 손잡이를 아래 끝까지 내려도 화면 밖으로 사라지지 않게 96px 남긴다 */
  const SAFE_BOTTOM_PX = 96;
  function ws() { return document.querySelector(".workspace"); }
  function stage() { return document.querySelector(".map-stage"); }
  function sp() { return document.getElementById("mapHSplitter"); }
  function narrow() { return (window.innerWidth || document.documentElement.clientWidth || 0) <= 860; }
  function viewH() { return ((window.visualViewport && window.visualViewport.height) || window.innerHeight || document.documentElement.clientHeight || 700); }
  function maxVhNow() { const h = viewH(); return Math.max(MIN_VH, Math.min(MAX_VH, ((h - SAFE_BOTTOM_PX) / h) * 100)); }
  function curVh() {
    const r = stage() ? stage().getBoundingClientRect() : null;
    const h = viewH();
    return r && h > 0 ? (r.height / h) * 100 : DEF_VH;
  }
  function applyVh(vh, persist) {
    const cap = Math.round(maxVhNow() * 10) / 10;
    vh = Math.max(MIN_VH, Math.min(MAX_VH, cap, Math.round(Number(vh) * 10) / 10));
    const w = ws(), st = stage();
    if (!w || !st) return;
    if (!narrow()) { w.style.removeProperty("--map-m-h"); return; }
    w.style.setProperty("--map-m-h", vh + "dvh");
    if (persist !== false) { try { localStorage.setItem(KEY, String(vh)); } catch (e) {} }
  }
  function relayoutMap() {
    try { if (window.kakaoState && kakaoState.map && typeof kakaoState.map.relayout === "function" && (kakaoState.active || kakaoState.map)) { kakaoState.map.relayout(); return; } } catch (e) {}
    try { if (window.compKakaoMap && typeof compKakaoMap.relayout === "function") compKakaoMap.relayout(); } catch (e2) {}
    try { if (typeof renderLocalMap === "function") renderLocalMap(); } catch (e3) {}
  }
  let drag = null, lastTap = 0, lastTouchEnd = 0;
  function startAt(y) { drag = { y0: y, vh0: curVh(), moved: false }; const s = sp(); if (s) s.classList.add("dragging"); }
  function moveTo(y, ev) {
    if (!drag) return;
    const dy = y - drag.y0;
    if (Math.abs(dy) > 2) drag.moved = true;
    const next = (drag.vh0 / 100 * viewH() + dy) / viewH() * 100;
    applyVh(next, false);
    if (ev && ev.cancelable) { try { ev.preventDefault(); } catch (e0) {} }
  }
  function endAt() {
    if (!drag) return;
    const moved = drag.moved; drag = null;
    const s = sp(); if (s) s.classList.remove("dragging");
    if (moved) { applyVh(curVh(), true); relayoutMap(); }
  }
  function resetDefault() { applyVh(DEF_VH, true); sp() && sp().classList.remove("dragging"); relayoutMap(); }
  function init() {
    const s = sp();
    if (!s) return;
    try { const saved = Number(localStorage.getItem(KEY) || 0); if (saved >= MIN_VH && saved <= MAX_VH) applyVh(saved, false); } catch (e) {}
    s.addEventListener("pointerdown", function (ev) {
      if (!narrow()) return;
      try { s.setPointerCapture(ev.pointerId); } catch (e0) {}
      startAt(ev.clientY);
      ev.preventDefault();
    });
    s.addEventListener("pointermove", function (ev) { if (drag) moveTo(ev.clientY, ev); });
    s.addEventListener("pointerup", function () { endAt(); });
    s.addEventListener("pointercancel", function () { endAt(); });
    s.addEventListener("touchstart", function (ev) { if (drag || !ev.touches || !ev.touches[0]) return; startAt(ev.touches[0].clientY); }, { passive: true });
    s.addEventListener("touchmove", function (ev) { if (drag && ev.touches && ev.touches[0]) moveTo(ev.touches[0].clientY, ev); }, { passive: false });
    s.addEventListener("touchend", function () {
      if (lastTouchEnd && Date.now() - lastTouchEnd < 320) { resetDefault(); lastTouchEnd = 0; endAt(); return; }
      lastTouchEnd = Date.now(); endAt();
    });
    s.addEventListener("mousedown", function (ev) { if (drag || !narrow()) return; startAt(ev.clientY); });
    window.addEventListener("mousemove", function (ev) { if (drag) moveTo(ev.clientY, ev); });
    window.addEventListener("mouseup", function () { if (drag) endAt(); });
    s.addEventListener("dblclick", function (ev) { ev.preventDefault(); resetDefault(); });
    s.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); resetDefault(); return; }
      if (ev.key === "ArrowUp") { ev.preventDefault(); applyVh(curVh() - 5, true); relayoutMap(); }
      if (ev.key === "ArrowDown") { ev.preventDefault(); applyVh(curVh() + 5, true); relayoutMap(); }
    });
    window.addEventListener("resize", function () {
      if (narrow()) { try { const saved = Number(localStorage.getItem(KEY) || 0); if (saved >= MIN_VH && saved <= MAX_VH) applyVh(saved, false); else applyVh(curVh(), false); } catch (e1) {} }
      else { const w = ws(); if (w) w.style.removeProperty("--map-m-h"); }
      relayoutMap();
    });
    window.__bibiMapHeightSplit = { getVh: curVh, setVh: function (v) { applyVh(v, true); relayoutMap(); }, reset: resetDefault, relayout: relayoutMap };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
