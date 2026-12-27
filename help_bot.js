/* [2026.12.27.12] 비비맵 무료 도움말 검색형 챗봇 (help_bot.js + help_bot.css)
 *   · 외부 AI API 없이 비용 0원 · 내장 도움말 사전에서 키워드·유의어로 즉시 답변.
 *   · 매물분석(/map) · 매물관리(/manager) 상단 헤더의 `❓ 도움말` 버튼으로 연다.
 *   · 상단 헤더와 봇 말풍선 아바타에 앱의 BB 캐릭터 아이콘(/icons/apple-touch-icon.png)을 띄운다.
 *   · 다크/라이트 테마 연동 · ESC/배경 클릭으로 닫기.
 */
(function (global) {
  "use strict";
  if (global.HelpBot) return;

  var ICON = "/icons/apple-touch-icon.png?v=2026.12.27.12";

  var CATS = [
    { key: "valuation", label: "추정가" },
    { key: "area", label: "면적·시세" },
    { key: "tax", label: "세금·대출" },
    { key: "registry", label: "등기부" },
    { key: "etc", label: "매물관리·기타" }
  ];

  var QA = [
    {
      id: "val-basis", cat: "valuation",
      q: "추정가 산정 기준(급지·배수 필터)이 뭔가요?",
      title: "추정가 산정 기준 — 비교사례는 이렇게 고릅니다",
      summary: "비교사례는 이 필지 반경 500m 안(아파트 등 공동주택은 동일 단지 우선)의 같은 유형 실거래에서 고릅니다. 땅값(공시지가) 배수 방식에서는 ① 급지 0.5~2배 ② 배수 0.9~12배 ③ 10㎡·2,000만원 미만 제외 — 세 가지 필터로 엉뚱한 거래를 뺍니다.",
      tips: [
        "급지 0.5~2배: 거래연도 공시지가가 이 필지 공시지가의 반값(0.5배) 미만이거나 2배를 넘는 이질적인 필지는 뺍니다. (사례가 3건 미만이면 완화)",
        "배수 0.9~12배: 거래가 ÷ 공시지가 총액의 배수가 비정상적인 특수거래(가족 간 거래·급매·개발 호재로 갑자기 튄 가격 등)는 뺍니다. (유형에 따라 하한은 0.5·0.8·0.9배)",
        "10㎡·2,000만원 미만 제외: 자투리 땅·초소액 지분 거래처럼 시세 대표성이 없는 작은 거래는 뺍니다.",
        "최근 7년 거래를 우선하고(3건 미만이면 10년 → 전체) 오래된 거래일수록 가중치를 낮춥니다(반감기 5년). 이 필지 자신의 거래는 비교사례에서 뺍니다."
      ],
      follow: ["추정가는 감정평가액인가요?", "아파트·오피스텔 추정가는 어떻게 계산하나요?", "추정가 옆 ! 버튼에는 뭐가 있나요?"],
      kw: ["급지", "배수", "필터", "0.5", "2배", "12배", "0.9", "10㎡", "2000만원", "2,000만원", "비교사례", "산정", "기준", "산식", "가중", "중앙값", "공시지가", "특수거래", "500m", "제외"]
    },
    {
      id: "val-disclaimer", cat: "valuation",
      q: "추정가는 감정평가액인가요?",
      title: "추정가는 참고용 추정치입니다",
      summary: "추정가는 국토교통부 실거래·개별공시지가·건축물대장 등 공개 자료로 계산한 참고용 추정치이며 감정평가액이 아닙니다. 건물 상태·접도·임대수익·용적률은 반영하지 않습니다.",
      tips: [
        "실제 매매가·대출 한도와 다를 수 있으니 현장 확인과 감정평가가 필요합니다.",
        "추정가 카드의 `!` 버튼(추정가 산정 기준)에서 산식·비교사례·기준 출처를 항목별로 볼 수 있습니다."
      ],
      follow: ["추정가 산정 기준(급지·배수 필터)이 뭔가요?", "추정가 옆 ! 버튼에는 뭐가 있나요?"],
      kw: ["감정평가", "감정가", "참고", "추정치", "정확", "믿어도", "신뢰", "오차"]
    },
    {
      id: "val-apt", cat: "valuation",
      q: "아파트·연립·오피스텔 추정가는 어떻게 계산하나요?",
      title: "공동주택 — 전용면적 평당 실거래 중앙값",
      summary: "① 같은 단지(동일 필지) 최근 24개월 실거래 ② 3건 미만이면 반경 500m 인근 단지 실거래를 참고해 전용면적 평당가 중앙값을 구하고 × 최근 거래 면적 = 추정가를 계산합니다.",
      tips: [
        "평당가가 중앙값의 0.75~1.35배를 벗어난 특수거래는 제외합니다.",
        "평형이 여러 개면 추정가 카드의 `공급 24평형 / 32평형` 칩으로 평형별 추정가를 볼 수 있습니다.",
        "동일 단지 거래는 지도에 `동일 단지 N건` 핀 하나로 묶여 표시됩니다."
      ],
      follow: ["아파트 적정 시세에서 층과 호실은 어떻게 고르나요?", "전용·공급·연면적·대지가 무슨 차이인가요?"],
      kw: ["아파트", "연립", "다세대", "오피스텔", "공동주택", "평당", "평형", "칩", "동일 단지", "인근 단지", "평당가"]
    },
    {
      id: "val-shophouse", cat: "valuation",
      q: "상가주택(1층 상가·위층 주택)은 어떻게 계산하나요?",
      title: "상가주택 — 적산법(토지 배수 + 건물 원가법)",
      summary: "건물을 새로 짓는 원가를 상가 면적 × 근린생활시설 단가(635만원/평) + 주택 면적 × 다가구 주택 단가(687.6만원/평)로 나눠 계산하고 사용기간만큼 감가해 지금 가치를 구한 뒤, 토지 추정가(공시지가 배수)와 합산합니다.",
      tips: [
        "단가는 한국부동산원 「2025년도 건물신축단가표 용도별 평균값」 기준입니다.",
        "설계·감리·철거·지하층·부가세는 별도입니다."
      ],
      follow: ["추정가 산정 기준(급지·배수 필터)이 뭔가요?", "아파트·오피스텔 추정가는 어떻게 계산하나요?"],
      kw: ["상가주택", "적산법", "원가법", "근린생활시설", "다가구", "건물 추정", "신축단가", "감가", "용도"]
    },
    {
      id: "val-prev", cat: "valuation",
      q: "이전 건물 거래는 왜 '참고'로만 보이나요?",
      title: "이전 건물 거래 — 추정가에서 제외",
      summary: "현재 건물이 아닌 같은 필지의 옛 건물 실거래는 실거래 탭에 `참고 · 이전 건물`로 표시만 하고 추정가 표본에서는 제외합니다.",
      tips: ["신축 건물이 들어선 필지에서 옛 건물의 거래가 현재 건물 시세를 왜곡하지 않게 하기 위해서입니다."],
      follow: ["추정가 산정 기준(급지·배수 필터)이 뭔가요?"],
      kw: ["이전 건물", "옛 건물", "참고", "이전건물", "신축", "이전 건물 거래"]
    },
    {
      id: "val-info", cat: "valuation",
      q: "추정가 옆 ! 버튼에는 뭐가 있나요?",
      title: "추정가 산정 기준 팝업",
      summary: "`!` 버튼을 누르면 산식, 토지·건물 추정 비중, 비교사례 선택 기준(거리 조건 + 급지·배수·면적/금액 필터), 가중치, 기준 출처와 주의사항을 카드로 보여 줍니다.",
      tips: [
        "비교사례 거리 조건: 이 필지 반경 500m 또는 동일 단지 우선",
        "필터: 급지 0.5~2배 · 배수 0.9~12배 · 10㎡·2,000만원 미만 제외"
      ],
      follow: ["추정가 산정 기준(급지·배수 필터)이 뭔가요?"],
      kw: ["산정 기준", "산정기준", "느낌표", "!", "팝업", "설명", "어떻게 계산", "산식", "어떻게 나왔"]
    },
    {
      id: "area-basis", cat: "area",
      q: "전용·공급·연면적·대지가 무슨 차이인가요?",
      title: "면적 기준 4가지 — 전용 · 공급 · 연면적 · 대지",
      summary: "전용은 현관 안쪽 내 면적, 공급은 전용 + 주거공용(계단·복도·승강기 등), 연면적은 건물 전체 바닥면적 합, 대지는 필지(땅) 면적입니다. 비비맵은 모든 면적에 이 기준을 붙여 표시합니다.",
      tips: [
        "실거래·유사거래 카드: `전용 ○○평` · 토지 탭: `대지 ○○평` · 건물 탭: `연면적 ○○평` · 층별 `층 면적`",
        "평형 칩·호실 선택 라벨: `공급 24평형`",
        "직방 상가 매물만 원본에 구분이 없어 `면적`으로 표시합니다."
      ],
      follow: ["평과 ㎡는 어떻게 바꾸나요?", "상가 매물 면적이 '면적'으로만 표시되는 이유는?"],
      kw: ["전용", "공급", "연면적", "대지", "면적", "차이", "계약면적", "바닥면적", "전유", "기준", "평형"]
    },
    {
      id: "area-toggle", cat: "area",
      q: "평과 ㎡는 어떻게 바꾸나요?",
      title: "평 ↔ ㎡ 전환 토글",
      summary: "상단의 `평` 버튼을 누르면 `㎡`로, 다시 누르면 `평`으로 바뀌며 화면의 모든 면적·단가가 즉시 변환됩니다(1평 = 3.3058㎡). 선택은 브라우저에 저장됩니다.",
      tips: ["매물관리에서 바꾸면 매물분석 탭과도 같은 단위로 맞춰집니다."],
      follow: ["전용·공급·연면적·대지가 무슨 차이인가요?"],
      kw: ["평", "㎡", "제곱미터", "단위", "토글", "변환", "평수", "바꾸"]
    },
    {
      id: "area-shop-listing", cat: "area",
      q: "상가 매물 면적이 '면적'으로만 표시되는 이유는?",
      title: "직방 상가 매물 면적 — 원본에 구분 없음",
      summary: "직방 상가 매물 원본(article/stores)에는 `size_m2`만 있고 전용·계약(공급) 구분 필드가 없습니다. 비비맵은 구분을 지어내지 않고 `면적`으로 표시하며 안내 문구를 함께 보여 줍니다.",
      tips: ["아파트·빌라·오피스텔 매물은 `전용 ○○평 · 공급 ○○평`처럼 구분해 표시합니다."],
      follow: ["전용·공급·연면적·대지가 무슨 차이인가요?", "직방 매물은 어디까지 보여 주나요?"],
      kw: ["상가 매물", "상가매물", "면적", "직방", "전용", "계약", "공급", "구분", "size"]
    },
    {
      id: "map-radius", cat: "area",
      q: "지도 반경 점선 원 500m·700m는 언제 나오나요?",
      title: "지도 반경 원 — 유사거래 500m · 매물 700m",
      summary: "`유사거래` 탭(상업·업무 등 비아파트 주변 실거래)은 반경 500m, `매물` 탭(직방 상가 매물)은 반경 700m의 점선 원과 좌상단 `반경 500m/700m` 배지가 표시됩니다. 다른 탭으로 이동하면 원과 배지는 사라집니다.",
      tips: [
        "아파트 단지 시세(동일 단지·인근 단지)에는 반경 원을 그리지 않습니다.",
        "아파트 `🏪 단지 내 상가` 매물 보기는 300m, 단지 내 상가 유사거래는 500m입니다.",
        "점선 원이 보이지 않으면 탭을 한 번 다시 눌러 보세요 — 조회가 끝나면 자동으로 다시 그려집니다."
      ],
      follow: ["지도 번호 핀의 숫자·×2 배지는 무슨 뜻인가요?"],
      kw: ["반경", "500m", "700m", "점선", "원", "배지", "유사거래", "매물", "지도", "동그라미", "radius"]
    },
    {
      id: "map-pins", cat: "area",
      q: "지도 번호 핀의 숫자·×2 배지는 무슨 뜻인가요?",
      title: "지도 번호 핀 · 필지 경계 하이라이트",
      summary: "핀 번호는 왼쪽 리스트 번호와 1:1로 맞습니다. 같은 좌표(같은 단지)의 여러 건은 `5 ×2`처럼 묶이고, 동일 단지 묶음은 `동일 단지 N건` 배지 하나로 표시합니다.",
      tips: [
        "핀이나 리스트 항목을 누르면 그 필지의 지적 경계를 핀과 같은 색 반투명으로 덮어 보여 줍니다(메인 필지 파란 테두리는 그대로).",
        "핀을 더블클릭하면 그 지번으로 바로 조회합니다.",
        "핀에 마우스를 올리면 금액·면적 요약이 뜹니다."
      ],
      follow: ["지도 반경 점선 원 500m·700m는 언제 나오나요?"],
      kw: ["핀", "번호", "번호핀", "배지", "×2", "x2", "동일 단지", "좌표", "하이라이트", "경계", "폴리곤", "클릭"]
    },
    {
      id: "apt-rent", cat: "area",
      q: "아파트 적정 시세에서 층과 호실은 어떻게 고르나요?",
      title: "아파트 적정 시세 — 층 → 호실 선택 / 평형 폴백",
      summary: "건물 탭의 `적정 매매 · 전세 · 월세 시세`에서 `층 → 호실`을 고르면 그 호실의 전용·공급면적(건축물대장 전유부 기준)과 매매·전세·월세 참고 시세를 보여 줍니다.",
      tips: [
        "전유부(호실 명세)가 없는 단지에서는 `공급 24평형 / 32평형`처럼 공급평형을 골라 시세를 볼 수 있습니다.",
        "전세·월세는 직방 단지 전·월세 실거래의 전용면적당 중앙값 기준입니다.",
        "호실 금액 = 전용면적 × 전용 평당 시세 (참고 추정치)."
      ],
      follow: ["전용·공급·연면적·대지가 무슨 차이인가요?", "아파트·연립·오피스텔 추정가는 어떻게 계산하나요?"],
      kw: ["적정 시세", "적정시세", "층", "호실", "전유부", "평형", "전세", "월세", "매매", "호수", "선택"]
    },
    {
      id: "zigbang-listings", cat: "area",
      q: "직방 매물은 어디까지 보여 주나요?",
      title: "직방 매물 범위 — 25m 이 필지 vs 주변, 미지원 유형",
      summary: "필지 25m 이내의 매물은 이 필지의 매물(현재 호가)로 따로 보고, 주변 상가는 반경 700m(단지 인근 상가는 300m) 매물을 보여 줍니다. 매물이 없으면 `현재 등록된 직방 매물이 없습니다.`로 안내합니다.",
      tips: [
        "직방은 토지·공장·창고 매물을 지원하지 않아 `직방에서 토지 매물은 지원하지 않습니다. 네이버 부동산·콘마켓에서 확인하세요.`로 안내합니다.",
        "아파트는 같은 단지 매물(매매·전세·월세)을 보여 주고, 매물 링크는 직방 카탈로그로 열립니다."
      ],
      follow: ["상가 매물 면적이 '면적'으로만 표시되는 이유는?"],
      kw: ["직방", "매물", "25m", "700m", "300m", "상가", "토지", "공장", "창고", "미지원", "연동", "매물 없음"]
    },
    {
      id: "tax-calc", cat: "tax",
      q: "세금 계산은 어떻게 쓰나요?",
      title: "세금 계산 — 양도소득세 · 취득세",
      summary: "상단 `🧮 세금 계산` 버튼을 누르면 팝업이 열립니다. `양도소득세` 탭은 양도가액이 현재 추정가로 기본 입력되고, 토지·건물 비율과 소유자 1~6명(지분·등기원인·취득일·취득가액)을 넣으면 표준 세로 산출표와 세후 실수령액을 계산합니다.",
      tips: [
        "`취득세` 탭은 유형 자동 반영 + 주택 수 · 조정대상지역 · 전용 85㎡ 초과 선택으로 취득세 + 지방교육세 + 농어촌특별세를 계산합니다.",
        "등기부 갑구가 분석돼 있으면 소유자·지분·원인·접수일·거래가액이 자동 입력됩니다.",
        "팝업 안에서도 등기부 PDF를 바로 올려 분석할 수 있습니다."
      ],
      follow: ["증여 후 10년 이월과세가 뭔가요?", "세금 계산 결과를 그대로 믿어도 되나요?"],
      kw: ["세금", "세금 계산", "양도소득세", "양도세", "취득세", "산출표", "세율", "장특", "장기보유", "지방소득세", "세후"]
    },
    {
      id: "tax-carryover", cat: "tax",
      q: "증여 후 10년 이월과세가 뭔가요?",
      title: "증여 10년 이월과세 (소득세법 제97조의2①)",
      summary: "양도일부터 소급해 10년 이내에 배우자·직계존비속에게서 증여받은 부동산은 증여자(준 사람)의 취득가액·취득일을 기준으로 양도세를 계산합니다. 10년이 지나면 이월과세가 아닙니다.",
      tips: ["등기원인이 `증여`이고 취득일이 10년 미만이면 빨간 경고 배지, 10년이 지났으면 초록 OK 배지가 뜹니다."],
      follow: ["세금 계산은 어떻게 쓰나요?", "세금 계산 결과를 그대로 믿어도 되나요?"],
      kw: ["이월과세", "증여", "10년", "직계존비속", "배우자", "이월", "취득가액", "부모"]
    },
    {
      id: "tax-disclaimer", cat: "tax",
      q: "세금 계산 결과를 그대로 믿어도 되나요?",
      title: "세금 계산은 참고용 추정치입니다",
      summary: "1세대 1주택 비과세, 다주택 중과, 각종 감면, 비사업용 토지 등은 반영하지 않은 참고용 추정치입니다. 최종 세액은 세무사에게 확인하세요.",
      tips: ["적용한 법령 조문·시행일은 팝업 아래 `⚖️ 법령 근거 · 시행일` 버튼에서 법제처 원문 기준으로 확인할 수 있습니다."],
      follow: ["세금 계산은 어떻게 쓰나요?"],
      kw: ["세금 참고", "세무사", "정확", "비과세", "감면", "중과", "법령", "조문", "시행일"]
    },
    {
      id: "loan-mortgage", cat: "tax",
      q: "은행별 주택담보대출 금리는 어디서 보나요?",
      title: "금감원 은행별 주담대 금리 (사업성 분석 팝업)",
      summary: "사업성 분석 팝업의 `🏦 일반 주택담보대출` 섹션에 금융감독원 금융상품통합비교공시(금융상품한눈에)의 평균 금리가 기본값으로 들어갑니다. `은행별 금리 보기`를 누르면 은행·상품별 금리 목록이 나오고, 항목을 누르면 그 상품의 평균 금리가 입력란에 바로 적용됩니다.",
      tips: [
        "출처: 금융감독원 금융상품통합비교공시(금융상품한눈에) — 금융감독원 이용약관 제9조 제4항에 따라 출처를 표시합니다.",
        "대출금액 기본값은 추정가의 70%이며 기간(년)·금리와 함께 직접 수정할 수 있습니다.",
        "등기부 을구가 분석돼 있으면 근저당권 채권최고액을 참고로 함께 보여 줍니다."
      ],
      follow: ["신축 토지대출·건축대출과 ROE는 어떻게 계산하나요?", "사업성 분석이 안 되는 필지는 어떤 경우인가요?"],
      kw: ["주담대", "주택담보대출", "담보대출", "대출", "금리", "은행", "금감원", "금융상품한눈에", "핀라이프", "finlife", "평균", "대출금", "월 납입", "원리금", "근저당", "채권최고액"]
    },
    {
      id: "loan-build", cat: "tax",
      q: "신축 토지대출·건축대출과 ROE는 어떻게 계산하나요?",
      title: "신축 사업 대출 — 토지대출 + 건축대출 (기성고 50%)",
      summary: "토지대출(LTV·금액·금리)과 건축대출(비율·금액·금리·공사기간)을 나눠 입력하면 건설기간 이자·총 사업비·자기자본·자기자본 수익률(ROE)을 계산합니다. 건축대출 이자는 공사 기간 동안 기성고 평균 50%가 집행됐다고 보고 절반만 붙입니다.",
      tips: [
        "금감원 공시에는 일반 주담대만 있고 토지대출·건축대출 상품은 없어 실무 기본값(토지 LTV 50%, 건축대출 공사비 80%, 24개월, 금리 = 주담대 평균 + 1.0/1.5%p)을 넣습니다. 전부 직접 수정할 수 있습니다.",
        "총 사업비 = 토지 추정가 + 예상 건축비 + 건설기간 이자, ROE = 예상 개발이익 ÷ 자기자본",
        "예상 매각가(분양가) 표본이 없으면 ROE는 계산하지 않습니다."
      ],
      follow: ["은행별 주택담보대출 금리는 어디서 보나요?", "사업성 분석이 안 되는 필지는 어떤 경우인가요?"],
      kw: ["토지대출", "건축대출", "신축", "ROE", "자기자본", "수익률", "기성고", "50%", "공사기간", "건설기간", "이자", "총 사업비", "사업비", "LTV", "사업성 분석", "사업성"]
    },
    {
      id: "feas-excluded", cat: "tax",
      q: "사업성 분석이 안 되는 필지는 어떤 경우인가요?",
      title: "사업성 분석 제외 대상",
      summary: "아파트 단지, 준공 10년 이하 신축 건물, 지목이 도로인 필지는 개별 신축 사업성 분석 대상이 아니어서 계산 대신 제외 안내를 보여 줍니다.",
      tips: ["도로 필지는 건축이 불가능해 제외됩니다.", "건폐율·용적률 조례 상한을 확인하지 못하면 계산하지 않고 안내만 표시합니다."],
      follow: ["신축 토지대출·건축대출과 ROE는 어떻게 계산하나요?"],
      kw: ["사업성", "제외", "도로", "신축", "준공", "10년", "아파트", "안됨", "안되는", "제외 안내"]
    },
    {
      id: "registry-map", cat: "registry",
      q: "등기부 PDF는 어디서 올리나요?",
      title: "등기부 PDF 분석 — 매물분석 4곳 공통 위젯",
      summary: "토지 탭, 건물 탭, 세금 계산 팝업, 사업성 분석 팝업의 등기부등본 박스는 모두 같은 공통 위젯입니다. 한 곳에서 PDF를 올리면 4곳이 즉시 함께 반영됩니다.",
      tips: [
        "토지·건물 탭: 갑구·을구 전체 요약",
        "세금 계산: 갑구(소유자·지분·원인·접수일·거래가액) 자동 입력",
        "사업성 분석: 을구(근저당권 채권최고액) 참고 표시",
        "인터넷등기소에서 받은 10MB 이하 PDF를 끌어다 놓아도 됩니다."
      ],
      follow: ["등기부 분석 결과는 어디에 저장되나요?", "민간임대주택 부기등기는 뭔가요?"],
      kw: ["등기부", "등기부등본", "PDF", "업로드", "올리기", "OCR", "갑구", "을구", "드래그", "인터넷등기소"]
    },
    {
      id: "registry-storage", cat: "registry",
      q: "등기부 분석 결과는 어디에 저장되나요?",
      title: "저장 방식 — 매물분석은 임시 · 매물관리는 서버",
      summary: "`매물분석(/map)`은 브라우저 탭 안(sessionStorage)에만 임시 보관해서 창을 닫거나 로그아웃하면 사라지고 서버에는 저장하지 않습니다. `매물관리` 매물 상세는 Supabase 서버에 저장되고 `확인·설명서에 반영`·`등기부 삭제` 버튼이 붙습니다.",
      tips: [
        "매물분석은 누구나 쓰는 화면이라 원본 PDF도 서버에 남기지 않습니다(분석 후 즉시 폐기).",
        "같은 지번을 봤다 돌아와도 탭이 열려 있으면 분석 결과가 유지됩니다."
      ],
      follow: ["등기부 PDF는 어디서 올리나요?"],
      kw: ["저장", "서버", "sessionStorage", "임시", "Supabase", "삭제", "사라", "보관", "원본", "개인정보"]
    },
    {
      id: "registry-private", cat: "registry",
      q: "민간임대주택 부기등기는 뭔가요?",
      title: "민간임대주택 부기등기 판별",
      summary: "등기부 갑구 부기등기에서 민간임대주택·임대사업자 기재가 확인될 때만 칩을 표시하고 확인·설명서에 `등록`으로 반영합니다. 기재가 없으면 '등기부상 기재 미확인'으로 둡니다(등기부만으로 아님을 단정하지 않음).",
      tips: ["임대의무기간·임대개시일은 등기부 원본 대조가 필요합니다."],
      follow: ["등기부 PDF는 어디서 올리나요?"],
      kw: ["민간임대", "부기등기", "임대사업자", "임대주택", "갑구", "등기부", "확인·설명서"]
    },
    {
      id: "registry-ocr", cat: "registry",
      q: "등기부 분석 정확도는 믿을 수 있나요?",
      title: "등기부 PDF OCR — 숫자는 원본 대조 필요",
      summary: "인터넷등기소 위변조 방지 PDF는 페이지가 수백 개 이미지 조각이라 한글 OCR로 읽습니다. 소유자·근저당·주의 권리·채권최고액을 자동으로 추출하지만 숫자·지분은 원본과 대조해 확인해 주세요.",
      tips: ["분석 중 진행률 바와 `n/4쪽` 진행 상황이 표시됩니다.", "결과 카드의 경고 문구를 꼭 확인하세요."],
      follow: ["등기부 PDF는 어디서 올리나요?"],
      kw: ["정확", "정확도", "OCR", "오타", "대조", "숫자", "진행률", "시간", "오래"]
    },
    {
      id: "manager-status", cat: "etc",
      q: "매물관리 매물 상태는 어떻게 바뀌나요?",
      title: "매물관리 상태 6단계 · 잠금",
      summary: "`접수 → 광고중 → 가계약 → 계약진행 → 거래완료 → 보류` 여섯 단계입니다. `계약진행`·`거래완료` 매물은 수정이 잠기고, `계약진행`에서는 `거래완료 전환` 또는 `계약 해지`만 할 수 있습니다.",
      tips: [
        "`거래완료` 시점의 법정서식은 그대로 보관(스냅샷)됩니다.",
        "`매물분석 ↗` 버튼으로 같은 주소를 매물분석에서 바로 열 수 있습니다."
      ],
      follow: ["확인·설명서와 거래계약서는 어떻게 쓰나요?", "매물관리와 매물분석은 어떻게 연동되나요?"],
      kw: ["매물관리", "상태", "접수", "광고중", "가계약", "계약진행", "거래완료", "보류", "잠금", "수정"]
    },
    {
      id: "manager-legal", cat: "etc",
      q: "확인·설명서와 거래계약서는 어떻게 쓰나요?",
      title: "법정 서식 — 확인·설명서 4종 · 거래계약서",
      summary: "`📄 서식` 모달에서 `확인·설명서`(현재 매물 유형의 Ⅰ~Ⅳ 중 1종)와 `거래계약서`를 구분해 씁니다. 법제처 원문 별지 제20호서식(개정 2026.8.11) 구조이고 매물 정보로 자동 채워집니다.",
      tips: [
        "주요 항목은 ①~⑮ 번호가 붙어 있고 ⑪~⑬은 클릭 체크박스입니다.",
        "`최우선변제금`은 임차인 보증금 보호 기준을 안내하는 항목에 자동 계산·표시됩니다.",
        "`👁️ 미리보기`와 `🖨️ 인쇄 / PDF`로 A4 서식을 만들 수 있습니다."
      ],
      follow: ["매물관리 매물 상태는 어떻게 바뀌나요?", "등기부 분석 결과는 어디에 저장되나요?"],
      kw: ["확인·설명서", "확인설명서", "설명서", "거래계약서", "계약서", "서식", "법정서식", "최우선변제금", "최우선변제", "체크박스", "①", "⑮", "별지", "제20호", "인쇄", "미리보기"]
    },
    {
      id: "manager-login", cat: "etc",
      q: "로그인·회원가입·관리자 승인은 어떻게 되나요?",
      title: "로그인 · 카카오 로그인 · 관리자 승인",
      summary: "매물관리는 공인중개사 로그인 후 사용합니다. 이메일(6자 이상) 회원가입 후 관리자 승인을 받거나 카카오 로그인을 쓸 수 있고, 승인 전에는 대기 안내가 표시됩니다.",
      tips: [
        "관리자는 `/admin` 관리자 콘솔에서 승인·회원을 관리합니다.",
        "로그아웃하면 열려 있던 매물분석·관리자 탭이 자동으로 닫힙니다."
      ],
      follow: ["서버가 가끔 안 열려요(새벽에 멈춤)"],
      kw: ["로그인", "회원가입", "가입", "승인", "관리자", "카카오", "로그아웃", "비밀번호", "이메일"]
    },
    {
      id: "server-sleep", cat: "etc",
      q: "서버가 가끔 안 열려요(새벽에 멈춤)",
      title: "무료 서버 자동 중지 안내",
      summary: "비비맵 서버는 Cloudtype 프리티어(0.5GB)로 하루 1회 자동 중지됩니다. 잠시 후 다시 열면 첫 응답이 느리거나, 시작된 뒤 정상 동작합니다.",
      tips: ["오류가 계속되면 잠시 뒤 새로고침해 주세요.", "상시 중단 없는 사용은 유료 플랜이 필요합니다."],
      follow: ["매물관리와 매물분석은 어떻게 연동되나요?"],
      kw: ["서버", "멈춤", "중지", "안 열려", "안열려", "접속", "오류", "새벽", "클라우드타입", "cloudtype", "무료", "느려"]
    },
    {
      id: "manager-link", cat: "etc",
      q: "매물관리와 매물분석은 어떻게 연동되나요?",
      title: "매물관리 ↔ 매물분석 연동",
      summary: "매물관리의 `🗺️ 매물분석 ↗` 버튼을 누르면 그 매물의 주소·좌표를 매물분석 탭으로 넘겨 최대 확대(level 1)로 바로 열어 줍니다. 두 탭은 지번·테마·면적 단위를 서로 맞춥니다.",
      tips: ["매물관리에서 매물분석 → 다시 돌아와도 로그인 상태는 유지됩니다."],
      kw: ["매물분석", "매물관리", "연동", "이동", "탭", "동기화", "주소", "좌표"]
    },
    {
      id: "help-bot", cat: "etc",
      q: "이 도움말은 어떻게 동작하나요?",
      title: "비비맵 도움말 — 내장 검색, 비용 0원",
      summary: "외부 AI API 없이 비비맵에 내장된 도움말 사전에서 키워드·유의어로 가장 관련도 높은 답을 찾아 즉시 보여 드립니다. 비용이 들지 않고 바로 응답합니다.",
      tips: [
        "위쪽 주제 탭(`추정가`·`면적·시세`·`세금·대출`·`등기부`·`매물관리·기타`)이나 추천 질문 칩을 눌러도 됩니다.",
        "모르는 용어가 그대로 입력해 보세요(예: 급지, 배수, 이월과세, 전유부, ROE)."
      ],
      follow: ["추정가 산정 기준(급지·배수 필터)이 뭔가요?"],
      kw: ["도움말", "챗봇", "챗봇이야", "무엇", "뭐야", "사용법", "질문", "검색", "도와줘", "도와"]
    }
  ];

  var STOP_RE = /(은|는|이|가|을|를|의|에|에서|으로|로|도|와|과|만|요|나요|인가요|일까요|일까|뭐야|뭔가요|알려줘|알려주세요|뭐|어떻게|무엇|언제|왜|되나요|하나요|있나요)$/;

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  var _indexed = null;
  function index() {
    if (_indexed) return _indexed;
    _indexed = QA.map(function (it) {
      var kws = (it.kw || []).map(function (k) { return String(k).toLowerCase(); });
      var hay = [it.q, it.title, it.summary].concat(it.tips || []).join(" ").toLowerCase();
      return {
        it: it,
        kwSet: kws.reduce(function (m, k) { m[k] = 1; return m; }, {}),
        kw: kws,
        titleL: String(it.title + " " + it.q).toLowerCase(),
        hay: hay
      };
    });
    return _indexed;
  }

  function tokensOf(query) {
    var raw = String(query || "").trim().toLowerCase();
    var parts = raw.replace(/[?？!.,~·"'“”‘’()\[\]{}<>:;/\-+_]+/g, " ").split(/\s+/).filter(Boolean);
    var out = [];
    parts.forEach(function (t) {
      var s = t.replace(STOP_RE, "");
      // [2026.12.27.12 보정] "뭐야·있나요" 같은 의문사만 있는 말은 토큰에서 뺀다(엉뚱한 문서 매칭 방지)
      if (s && s.length >= 1) out.push(s);
    });
    if (!out.length) out = parts.slice();
    // 중복 제거
    var seen = {};
    return out.filter(function (t) { return seen[t] ? false : (seen[t] = 1); });
  }

  /* 키워드·유의어 매칭 점수 → 관련도 높은 순 목록 */
  function search(query, catKey) {
    var raw = String(query || "").trim().toLowerCase();
    if (!raw) return [];
    var toks = tokensOf(raw);
    var list = index();
    var res = [];
    list.forEach(function (row) {
      var score = 0, matched = 0;
      if (raw.length >= 2) {
        if (row.kwSet[raw]) score += 14;
        if (row.titleL.indexOf(raw) !== -1) score += 8;
      }
      toks.forEach(function (t) {
        var best = 0;
        if (row.kwSet[t]) best = 8;
        else if (t.length >= 2 && row.titleL.indexOf(t) !== -1) best = 5;
        else if (t.length >= 2 && row.kw.some(function (k) { return k.length >= 2 && (k.indexOf(t) !== -1 || t.indexOf(k) !== -1); })) best = 5;
        else if (t.length >= 2 && row.hay.indexOf(t) !== -1) best = 3;
        if (best) { score += best; matched += 1; }
      });
      if (score > 0) {
        var ratio = toks.length ? matched / toks.length : 0;
        var final = score * (0.55 + ratio);
        if (catKey && row.it.cat === catKey) final *= 1.15;
        res.push({ it: row.it, score: Math.round(final * 100) / 100, matched: matched });
      }
    });
    res.sort(function (a, b) { return b.score - a.score; });
    return res.filter(function (r) { return r.score >= 4.5 && r.matched >= 1; });
  }

  function catLabel(key) {
    var c = CATS.filter(function (x) { return x.key === key; })[0];
    return c ? c.label : "";
  }

  /* ── UI ─────────────────────────────────────────────────────────── */
  var state = { open: false, cat: "valuation", history: [], seq: 0 };

  function ensureStyle() { /* CSS는 help_bot.css 로드 */ }

  function injectTopButton() {
    if (document.getElementById("btnHelpBot")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "btnHelpBot";
    btn.className = "hb-topbtn";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("title", "비비맵 도움말");
    btn.innerHTML = '<img src="' + ICON + '" alt="" class="hb-topbtn-ico"><span>도움말</span>';
    btn.addEventListener("click", function () { toggle(); });
    var mapTools = document.querySelector(".cm-header-tools");
    if (mapTools) { mapTools.insertBefore(btn, mapTools.firstChild); return; }
    var mgrTools = document.querySelector(".top-actions");
    if (mgrTools) {
      var spacer = mgrTools.querySelector(".top-spacer");
      if (spacer && spacer.nextSibling) mgrTools.insertBefore(btn, spacer.nextSibling);
      else mgrTools.appendChild(btn);
      return;
    }
    btn.classList.add("hb-topbtn-fab");
    document.body.appendChild(btn);
  }

  function buildPanel() {
    if (document.getElementById("helpBotPanel")) return;
    var wrap = document.createElement("div");
    wrap.className = "hb-root";
    wrap.innerHTML =
      '<div class="hb-backdrop" id="helpBotBackdrop" hidden></div>' +
      '<section class="hb-panel" id="helpBotPanel" role="dialog" aria-modal="true" aria-label="비비맵 도움말" hidden>' +
        '<header class="hb-head">' +
          '<div class="hb-head-id">' +
            '<span class="hb-avatar-ring"><img class="hb-avatar" src="' + ICON + '" alt="비비"></span>' +
            '<div class="hb-head-txt"><div class="hb-title">비비맵 도움말</div><div class="hb-sub">무엇이든 물어보세요 · 비용 없이 바로 답해요</div></div>' +
          '</div>' +
          '<button type="button" class="hb-close" id="helpBotClose" aria-label="도움말 닫기" title="닫기 (ESC)">✕</button>' +
        '</header>' +
        '<nav class="hb-cats" id="helpBotCats" role="tablist" aria-label="도움말 주제"></nav>' +
        '<div class="hb-body" id="helpBotBody" aria-live="polite"></div>' +
        '<div class="hb-chips" id="helpBotChips"></div>' +
        '<form class="hb-form" id="helpBotForm" autocomplete="off">' +
          '<input id="helpBotInput" type="text" placeholder="궁금한 것을 입력하세요 (예: 급지, 반경, 이월과세)" maxlength="120" aria-label="도움말 질문 입력">' +
          '<button type="submit" class="hb-send" id="helpBotSend" aria-label="보내기"><span>전송</span></button>' +
        '</form>' +
      '</section>';
    document.body.appendChild(wrap);

    document.getElementById("helpBotClose").addEventListener("click", close);
    document.getElementById("helpBotBackdrop").addEventListener("click", close);
    document.getElementById("helpBotForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var inp = document.getElementById("helpBotInput");
      var v = String(inp.value || "").trim();
      if (!v) return;
      inp.value = "";
      ask(v);
    });
    // 카테고리 탭
    var cats = document.getElementById("helpBotCats");
    cats.innerHTML = CATS.map(function (c) {
      return '<button type="button" role="tab" class="hb-cat" data-hbcat="' + c.key + '">' + esc(c.label) + "</button>";
    }).join("");
    cats.querySelectorAll("[data-hbcat]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.cat = b.getAttribute("data-hbcat");
        renderCats();
        renderChips();
        showCategoryIntro(state.cat);
      });
    });
  }

  function renderCats() {
    var cats = document.getElementById("helpBotCats");
    if (!cats) return;
    cats.querySelectorAll("[data-hbcat]").forEach(function (b) {
      var on = b.getAttribute("data-hbcat") === state.cat;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function bodyEl() { return document.getElementById("helpBotBody"); }

  function scrollBottom() {
    var b = bodyEl();
    if (b) b.scrollTop = b.scrollHeight;
  }

  function botBubbleHtml(innerHtml) {
    return '<div class="hb-msg hb-bot">' +
      '<span class="hb-avatar-ring hb-avatar-sm"><img class="hb-avatar" src="' + ICON + '" alt="비비"></span>' +
      '<div class="hb-bubble">' + innerHtml + "</div></div>";
  }
  function userBubbleHtml(text) {
    return '<div class="hb-msg hb-user"><div class="hb-bubble">' + esc(text) + "</div></div>";
  }

  function answerCardHtml(it) {
    var tips = (it.tips || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
    var follow = (it.follow || []);
    var related = follow.length ? '<div class="hb-related"><span class="hb-related-lbl">이어서 물어보기</span>' + follow.map(function (f) {
      return '<button type="button" class="hb-chip hb-chip-inline" data-hbask="' + esc(f) + '">' + esc(f) + "</button>";
    }).join("") + "</div>" : "";
    return '<div class="hb-card">' +
      '<div class="hb-card-cat">' + esc(catLabel(it.cat)) + "</div>" +
      '<div class="hb-card-title">' + esc(it.title) + "</div>" +
      '<div class="hb-card-sum">' + esc(it.summary) + "</div>" +
      (tips ? '<ul class="hb-tips">' + tips + "</ul>" : "") +
      related +
    "</div>";
  }

  function fallbackHtml(query) {
    var picks = [];
    QA.forEach(function (it) { if (picks.length < 4 && (it.cat === state.cat || picks.length < 2)) picks.push(it); });
    var chips = picks.map(function (it) {
      return '<button type="button" class="hb-chip hb-chip-inline" data-hbask="' + esc(it.q) + '">' + esc(it.q) + "</button>";
    }).join("");
    return '<div class="hb-card hb-card-miss">' +
      '<div class="hb-card-title">비슷한 도움말을 찾지 못했어요</div>' +
      '<div class="hb-card-sum">다른 단어로 다시 물어보거나, 아래 추천 질문을 눌러 보세요. (예: 급지 · 배수 · 전용/공급 · 반경 · 이월과세 · 주담대 · 등기부 · 최우선변제금)</div>' +
      (chips ? '<div class="hb-related"><span class="hb-related-lbl">추천 질문</span>' + chips + "</div>" : "") +
    "</div>";
  }

  function bindInlineAsks() {
    var b = bodyEl();
    if (!b) return;
    b.querySelectorAll("[data-hbask]").forEach(function (btn) {
      if (btn.__hbBound) return;
      btn.__hbBound = true;
      btn.addEventListener("click", function () { ask(btn.getAttribute("data-hbask")); });
    });
  }

  function renderChips() {
    var box = document.getElementById("helpBotChips");
    if (!box) return;
    var qs = (typeof state.chips === "function") ? state.chips() : [];
    box.innerHTML = qs.map(function (q) {
      return '<button type="button" class="hb-chip" data-hbchip="' + esc(q) + '">' + esc(q) + "</button>";
    }).join("");
    box.querySelectorAll("[data-hbchip]").forEach(function (b) {
      b.addEventListener("click", function () { ask(b.getAttribute("data-hbchip")); });
    });
  }

  function setChips(list) {
    state.chips = function () { return list || []; };
    renderChips();
  }

  function greet() {
    var b = bodyEl();
    if (!b) return;
    var qs = QA.filter(function (x) { return x.cat === state.cat; }).slice(0, 4).map(function (x) { return x.q; });
    b.innerHTML = "";
    b.insertAdjacentHTML("beforeend", botBubbleHtml(
      '<div class="hb-greet"><b>안녕하세요, 비비맵 도움말이에요!</b><br>추정가·면적·세금·대출·등기부·매물관리 기준을 바로 찾아 드릴게요. 아래 주제를 고르거나 궁금한 말을 그대로 입력해 보세요.</div>'
    ));
    b.insertAdjacentHTML("beforeend", botBubbleHtml(
      '<div class="hb-card hb-card-welcome"><div class="hb-card-cat">' + esc(catLabel(state.cat)) + '</div><div class="hb-card-title">이런 걸 물어보세요</div><div class="hb-related">' +
      qs.map(function (q) { return '<button type="button" class="hb-chip hb-chip-inline" data-hbask="' + esc(q) + '">' + esc(q) + "</button>"; }).join("") +
      "</div></div>"
    ));
    bindInlineAsks();
    scrollBottom();
  }

  function showCategoryIntro(catKey) {
    var b = bodyEl();
    if (!b) return;
    var qs = QA.filter(function (x) { return x.cat === catKey; }).map(function (x) { return x.q; });
    b.insertAdjacentHTML("beforeend", botBubbleHtml(
      '<div class="hb-card"><div class="hb-card-cat">' + esc(catLabel(catKey)) + '</div><div class="hb-card-sum">이 주제의 도움말 질문이에요. 궁금한 질문을 누르거나 직접 입력해 보세요.</div><div class="hb-related">' +
      qs.map(function (q) { return '<button type="button" class="hb-chip hb-chip-inline" data-hbask="' + esc(q) + '">' + esc(q) + "</button>"; }).join("") +
      "</div></div>"
    ));
    bindInlineAsks();
    scrollBottom();
  }

  function ask(query) {
    var q = String(query == null ? "" : query).trim();
    if (!q) return;
    var b = bodyEl();
    if (!b) return;
    b.insertAdjacentHTML("beforeend", userBubbleHtml(q));
    var hits = search(q, state.cat);
    if (!hits.length && state.cat) hits = search(q, null);
    var html;
    if (hits.length) {
      var top = hits[0].it;
      html = answerCardHtml(top);
      if (hits.length > 1) {
        var seenQ = {};
        seenQ[top.q] = 1;
        (top.follow || []).forEach(function (f) { seenQ[f] = 1; });
        var altHits = hits.slice(1).filter(function (h) { return !seenQ[h.it.q] && !seenQ[h.it.title]; });
        var alt = altHits.slice(0, 2).map(function (h) {
          return '<button type="button" class="hb-chip hb-chip-inline" data-hbask="' + esc(h.it.q) + '">' + esc(h.it.title) + "</button>";
        }).join("");
        if (alt) html += '<div class="hb-related hb-alt"><span class="hb-related-lbl">관련 도움말</span>' + alt + "</div>";
      }
      // 후속 추천 칩
      var fu = (top.follow || []).concat(hits.slice(1, 2).filter(function (h) { return (top.follow || []).indexOf(h.it.q) === -1; }).map(function (h) { return h.it.q; }));
      setChips(fu.slice(0, 4));
    } else {
      html = fallbackHtml(q);
      var qs = QA.filter(function (x) { return x.cat === state.cat; }).slice(0, 4).map(function (x) { return x.q; });
      setChips(qs);
    }
    b.insertAdjacentHTML("beforeend", botBubbleHtml(html));
    bindInlineAsks();
    scrollBottom();
  }

  function open() {
    buildPanel();
    var p = document.getElementById("helpBotPanel");
    var bd = document.getElementById("helpBotBackdrop");
    if (!p) return;
    state.open = true;
    bd.hidden = false;
    p.hidden = false;
    p.classList.remove("hb-in");
    // 다음 프레임에 애니메이션 클래스
    try { requestAnimationFrame(function () { p.classList.add("hb-in"); }); } catch (e) { p.classList.add("hb-in"); }
    renderCats();
    if (!state.greeted) { state.greeted = true; greet(); }
    renderChips();
    var inp = document.getElementById("helpBotInput");
    if (inp) { try { inp.focus(); } catch (e) {} }
    var btn = document.getElementById("btnHelpBot");
    if (btn) btn.setAttribute("aria-expanded", "true");
  }

  function close() {
    var p = document.getElementById("helpBotPanel");
    var bd = document.getElementById("helpBotBackdrop");
    state.open = false;
    if (p) { p.hidden = true; p.classList.remove("hb-in"); }
    if (bd) bd.hidden = true;
    var btn = document.getElementById("btnHelpBot");
    if (btn) { btn.setAttribute("aria-expanded", "false"); try { btn.focus(); } catch (e) {} }
  }

  function toggle() { if (state.open) close(); else open(); }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && state.open) { e.preventDefault(); close(); }
  });

  function init() {
    if (global.__helpBotReady) return;
    global.__helpBotReady = true;
    injectTopButton();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  global.HelpBot = { open: open, close: close, toggle: toggle, ask: ask, search: search, QA: QA, CATS: CATS };
})(window);
