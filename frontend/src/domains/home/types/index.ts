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

// 점에서 가장 가까운 역(직선거리)과 그 역까지의 시간.
export interface Access {
  station: Station;
  minutes: number;
  method: AccessMethod;
}

export interface PinTimes {
  access: Access;
  // 참고용 역 — 핀에서 두 번째부터 네 번째로 가까운 역
  alternatives: Station[];
}

export interface DestinationTimes {
  access: Access;
}

// 참고용 역으로 갔을 때의 전체 시간(공식 추정). faster 면 기본 경로보다 빠르다.
export interface AlternativeTime {
  station_id: number;
  minutes: number;
  faster: boolean;
}

// 핀 하나 → 목적지 하나. 지하철로 이어지지 않으면 minutes·subway_minutes·transfers 가 null 이다.
// 한 노선을 탄 구간. to_station 은 다음 구간이 있으면 환승역이다.
export interface RideLeg {
  line: string;
  from_station: string;
  to_station: string;
  stops: number;
}

export interface TimetableCell {
  // 핀 접근 + 승강장 2분 + 역→역 + 승강장 2분 + 목적지 접근
  minutes: number | null;
  // 역→역 시간(대기 포함)
  subway_minutes: number | null;
  transfers: number | null;
  // 탄 구간(탄 순서). 같은 역이거나 이어지지 않으면 빈 목록
  legs: RideLeg[];
  // 양 끝 접근 중 하나라도 공식 추정이다
  estimated: boolean;
  alternatives: AlternativeTime[];
}

// POST /timetable 응답. pins·destinations 는 요청 순서이고, cells[i][j] 는 핀 i → 목적지 j 다.
export interface Timetable {
  pins: PinTimes[];
  destinations: DestinationTimes[];
  cells: TimetableCell[][];
}
