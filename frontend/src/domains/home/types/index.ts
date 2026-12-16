// /api/home/* 요청·응답 모양(snake_case JSON — 백엔드 Jackson 전역 설정). 응답은 ApiResponse { success, data, error, meta }
// 로 싸여 있고 lib/api.ts 가 언랩한다. 바뀌면 이 파일과 lib/api.ts만 고치면 된다.

// GET /places?query= 의 한 줄. 도로명 주소가 없으면 빈 문자열이거나 null이다.
export interface Place {
  place_name: string;
  // 지번 주소
  address_name: string;
  road_address_name: string | null;
  // 카테고리 (상위 > 하위)
  category_name: string | null;
  category_group_name: string | null;
  phone: string | null;
  lng: number;
  lat: number;
}

// 시간표 요청의 점 하나(핀이나 목적지). 이름은 비지 않고 50자 이하다.
export interface TimetablePoint {
  name: string;
  lat: number;
  lng: number;
}

// POST /timetable 본문. 핀·목적지는 각각 1~10개다.
export interface TimetableRequest {
  pins: TimetablePoint[];
  destinations: TimetablePoint[];
}

// 점 ↔ 역을 잰 방법. WALK 카카오 도보, TRANSIT 카카오 대중교통(역이 1.2km 넘게 멀다, 조회 시각 기준),
// ESTIMATE 직선거리 공식 추정(카카오 실패·쿼터 소진).
export type AccessMethod = "WALK" | "TRANSIT" | "ESTIMATE";

export interface Station {
  id: number;
  name: string;
  // 점에서 역까지 직선거리(m)
  distance_m: number;
}

// 점 ↔ 역(직선거리)과 그 사이 시간.
export interface Access {
  station: Station;
  minutes: number;
  method: AccessMethod;
}

// 점 하나의 후보 역(가까운 순). 첫 번째는 가장 가까운 역으로 카카오로 재고, 나머지는 1.2km 안의 역으로 공식 추정한다.
export interface PointTimes {
  candidates: Access[];
}

// 한 노선을 탄 구간. to_station 은 다음 구간이 있으면 환승역이다.
export interface RideLeg {
  line: string;
  from_station: string;
  to_station: string;
  stops: number;
}

// 핀 하나 → 목적지 하나. 양 끝 후보 역 중 가장 빠른 조합이다. 지하철로 이어지지 않으면 minutes·subway_minutes·transfers 가
// null 이고 양 끝은 가장 가까운 역이다.
export interface TimetableCell {
  // 핀 접근 + 승강장 2분 + 역→역 + 승강장 2분 + 목적지 접근
  minutes: number | null;
  // 역→역 시간(대기 포함)
  subway_minutes: number | null;
  transfers: number | null;
  // 탄 구간(탄 순서). 같은 역이거나 이어지지 않으면 빈 목록
  legs: RideLeg[];
  // 고른 양 끝 접근 중 하나라도 공식 추정이거나, 경로에 기본값 환승 구간이 있다
  estimated: boolean;
  // 핀 → 탄 역, 내린 역 → 목적지
  start: Access;
  end: Access;
}

// POST /timetable 응답. pins·destinations 는 요청 순서이고, cells[i][j] 는 핀 i → 목적지 j 다.
export interface Timetable {
  pins: PointTimes[];
  destinations: PointTimes[];
  cells: TimetableCell[][];
}

// POST /timetable/estimate 본문. 지하철로 이어지지 않는 칸 하나(핀 → 목적지). 점 검증은 시간표와 같다.
export interface EstimateRequest {
  pin: TimetablePoint;
  destination: TimetablePoint;
}

// POST /timetable/estimate 응답 data. 카카오 대중교통(버스 포함)의 가장 빠른 경로 — 화면이 요청할 때만 부르고 저장하지 않는다.
// 경로가 없으면 minutes·transit_sections 가 null 이다.
export interface CellEstimate {
  minutes: number | null;
  // 탑승 구간 수 (버스·지하철 구간마다 1) — 시간표 칸의 transfers(환승 횟수)와 다른 값이다
  transit_sections: number | null;
  // 카카오를 부른 시각 (KST, ISO-8601)
  queried_at: string;
  method: "transit";
}
