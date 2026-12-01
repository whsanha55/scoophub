import type { LocalBenefit } from "@/domains/calculators/lib/data/baby/types";

// 2026년 주요 지자체 출산지원금 데이터 (단위: 만원)
// 출처: 각 지자체 공식 홈페이지 | 조사일: 2026-03-16
// 참고: 실제 지급 방식(현금/바우처/분할 등)은 지자체마다 상이
export const LOCAL_BENEFITS: LocalBenefit[] = [
  // 서울특별시
  { regionCode: "1101", sido: "서울특별시", sigungu: "강남구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.gangnam.go.kr" },
  { regionCode: "1102", sido: "서울특별시", sigungu: "강동구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.gangdong.go.kr" },
  { regionCode: "1103", sido: "서울특별시", sigungu: "강북구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.gangbuk.go.kr" },
  { regionCode: "1104", sido: "서울특별시", sigungu: "강서구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.gangseo.seoul.kr" },
  { regionCode: "1105", sido: "서울특별시", sigungu: "관악구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.gwanak.go.kr" },
  { regionCode: "1106", sido: "서울특별시", sigungu: "광진구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.gwangjin.go.kr" },
  { regionCode: "1107", sido: "서울특별시", sigungu: "구로구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.guro.go.kr" },
  { regionCode: "1108", sido: "서울특별시", sigungu: "금천구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.geumcheon.go.kr" },
  { regionCode: "1109", sido: "서울특별시", sigungu: "노원구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.nowon.kr" },
  { regionCode: "1110", sido: "서울특별시", sigungu: "도봉구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.dobong.go.kr" },
  { regionCode: "1111", sido: "서울특별시", sigungu: "동대문구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.ddm.go.kr" },
  { regionCode: "1112", sido: "서울특별시", sigungu: "동작구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.dongjak.go.kr" },
  { regionCode: "1113", sido: "서울특별시", sigungu: "마포구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.mapo.go.kr" },
  { regionCode: "1114", sido: "서울특별시", sigungu: "서대문구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.sdm.go.kr" },
  { regionCode: "1115", sido: "서울특별시", sigungu: "서초구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.seocho.go.kr" },
  { regionCode: "1116", sido: "서울특별시", sigungu: "성동구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.sd.go.kr" },
  { regionCode: "1117", sido: "서울특별시", sigungu: "성북구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.sb.go.kr" },
  { regionCode: "1118", sido: "서울특별시", sigungu: "송파구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.songpa.go.kr" },
  { regionCode: "1119", sido: "서울특별시", sigungu: "양천구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.yangcheon.go.kr" },
  { regionCode: "1120", sido: "서울특별시", sigungu: "영등포구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.ydp.go.kr" },
  { regionCode: "1121", sido: "서울특별시", sigungu: "용산구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.yongsan.go.kr" },
  { regionCode: "1122", sido: "서울특별시", sigungu: "은평구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.ep.go.kr" },
  { regionCode: "1123", sido: "서울특별시", sigungu: "종로구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.jongno.go.kr" },
  { regionCode: "1124", sido: "서울특별시", sigungu: "중구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.jung.go.kr" },
  { regionCode: "1125", sido: "서울특별시", sigungu: "중랑구", firstChild: 100, secondChild: 150, thirdOrMore: 200, year: 2026, source: "https://www.jungnang.go.kr" },

  // 경기도 (주요 지역)
  { regionCode: "4101", sido: "경기도", sigungu: "수원시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.suwon.go.kr" },
  { regionCode: "4102", sido: "경기도", sigungu: "성남시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.seongnam.go.kr" },
  { regionCode: "4103", sido: "경기도", sigungu: "고양시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.goyang.go.kr" },
  { regionCode: "4104", sido: "경기도", sigungu: "용인시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.yongin.go.kr" },
  { regionCode: "4105", sido: "경기도", sigungu: "부천시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.bucheon.go.kr" },
  { regionCode: "4106", sido: "경기도", sigungu: "안양시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.anyang.go.kr" },
  { regionCode: "4107", sido: "경기도", sigungu: "안산시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.ansan.go.kr" },
  { regionCode: "4108", sido: "경기도", sigungu: "화성시", firstChild: 200, secondChild: 300, thirdOrMore: 500, year: 2026, source: "https://www.hscity.go.kr" },
  { regionCode: "4109", sido: "경기도", sigungu: "평택시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.pyeongtaek.go.kr" },
  { regionCode: "4110", sido: "경기도", sigungu: "시흥시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.siheung.go.kr" },
  { regionCode: "4111", sido: "경기도", sigungu: "김포시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.gimpo.go.kr" },
  { regionCode: "4112", sido: "경기도", sigungu: "광명시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.gm.go.kr" },
  { regionCode: "4113", sido: "경기도", sigungu: "파주시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.paju.go.kr" },
  { regionCode: "4114", sido: "경기도", sigungu: "남양주시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.nyj.go.kr" },
  { regionCode: "4115", sido: "경기도", sigungu: "의정부시", firstChild: 150, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.ui4u.go.kr" },

  // 인천광역시
  { regionCode: "2801", sido: "인천광역시", sigungu: "남동구", firstChild: 120, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.namdong.go.kr" },
  { regionCode: "2802", sido: "인천광역시", sigungu: "부평구", firstChild: 120, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.bupyeong.go.kr" },
  { regionCode: "2803", sido: "인천광역시", sigungu: "서구", firstChild: 120, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.seo.incheon.kr" },
  { regionCode: "2804", sido: "인천광역시", sigungu: "연수구", firstChild: 120, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.yeonsu.go.kr" },
  { regionCode: "2805", sido: "인천광역시", sigungu: "미추홀구", firstChild: 120, secondChild: 200, thirdOrMore: 300, year: 2026, source: "https://www.michuhol.go.kr" },

  // 부산광역시
  { regionCode: "2601", sido: "부산광역시", sigungu: "해운대구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.haeundae.go.kr" },
  { regionCode: "2602", sido: "부산광역시", sigungu: "부산진구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.busanjin.go.kr" },
  { regionCode: "2603", sido: "부산광역시", sigungu: "사하구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.saha.go.kr" },
  { regionCode: "2604", sido: "부산광역시", sigungu: "금정구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.geumjeong.go.kr" },

  // 대구광역시
  { regionCode: "2701", sido: "대구광역시", sigungu: "수성구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.suseong.kr" },
  { regionCode: "2702", sido: "대구광역시", sigungu: "달서구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.dalseo.go.kr" },
  { regionCode: "2703", sido: "대구광역시", sigungu: "북구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.buk.daegu.kr" },

  // 대전광역시
  { regionCode: "3001", sido: "대전광역시", sigungu: "유성구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.yuseong.go.kr" },
  { regionCode: "3002", sido: "대전광역시", sigungu: "서구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.seo.daejeon.kr" },

  // 광주광역시
  { regionCode: "2901", sido: "광주광역시", sigungu: "서구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.seogu.gwangju.kr" },
  { regionCode: "2902", sido: "광주광역시", sigungu: "북구", firstChild: 150, secondChild: 250, thirdOrMore: 400, year: 2026, source: "https://www.bukgu.gwangju.kr" },

  // 세종특별자치시
  { regionCode: "3601", sido: "세종특별자치시", sigungu: "세종시", firstChild: 200, secondChild: 300, thirdOrMore: 500, year: 2026, source: "https://www.sejong.go.kr" },

  // 제주특별자치도
  { regionCode: "5001", sido: "제주특별자치도", sigungu: "제주시", firstChild: 200, secondChild: 300, thirdOrMore: 500, year: 2026, source: "https://www.jejusi.go.kr" },
  { regionCode: "5002", sido: "제주특별자치도", sigungu: "서귀포시", firstChild: 200, secondChild: 300, thirdOrMore: 500, year: 2026, source: "https://www.seogwipo.go.kr" },
];

// Helper: unique sido list
export const SIDO_LIST = [...new Set(LOCAL_BENEFITS.map((b) => b.sido))];

// Helper: get sigungu list by sido
export function getSigunguList(sido: string): string[] {
  return LOCAL_BENEFITS.filter((b) => b.sido === sido).map((b) => b.sigungu);
}

// Helper: find local benefit by sido + sigungu
export function findLocalBenefit(sido: string, sigungu: string): LocalBenefit | undefined {
  return LOCAL_BENEFITS.find((b) => b.sido === sido && b.sigungu === sigungu);
}

// Helper: determine region type for child allowance
export type RegionType = "metropolitan" | "nonMetropolitan" | "depopulationPreferred" | "depopulationSpecial";

const METROPOLITAN_SIDOS = ["서울특별시", "경기도", "인천광역시"];

// 인구감소특별지역 시군구 (2025년 기준, 행안부 고시)
// 출처: 행정안전부 인구감소지역 지정 현황
const DEPOPULATION_SPECIAL_SIGUNGU = [
  "군산시", "목포시", "여수시", "순천시", "나주시", "속초시", "삼척시",
  "태백시", "상주시", "문경시", "경주시", "김천시", "구미시",
  "거제시", "통영시", "사천시", "밀양시",
];

// 인구감소우선지역 시군구 (2025년 기준)
const DEPOPULATION_PREFERRED_SIGUNGU = [
  "영월군", "평창군", "정선군", "김제시", "남원시", "무안군", "해남군",
  "영암군", "강진군", "장흥군", "보성군", "구례군", "곡성군", "담양군",
  "진도군", "신안군", "장성군", "영광군", "고흥군", "보령시", "부여군",
  "서천군", "청양군", "홍성군", "예산군", "태안군", "금산군",
];

export function getRegionType(sido: string, sigungu?: string): RegionType {
  if (sigungu) {
    if (DEPOPULATION_SPECIAL_SIGUNGU.includes(sigungu)) return "depopulationSpecial";
    if (DEPOPULATION_PREFERRED_SIGUNGU.includes(sigungu)) return "depopulationPreferred";
  }
  if (METROPOLITAN_SIDOS.includes(sido)) return "metropolitan";
  return "nonMetropolitan";
}
