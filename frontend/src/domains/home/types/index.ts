// /api/home/* 요청·응답 모양(snake_case JSON). 응답은 ApiResponse { success, data, error, meta } 로 싸여 있고
// lib/api.ts 가 언랩한다. 필드 이름·모양은 백엔드 HomeController·dto(feat/home-measure)와 맞춘다 —
// 바뀌면 이 파일과 lib/api.ts만 고치면 된다.

export type TravelMode = "TRANSIT" | "CAR";
export type CandidateKind = "APARTMENT" | "VILLA" | "OFFICETEL" | "DETACHED" | "TOWN";
// 측정 신뢰도: 10개 이상 "안정", 4~9개 "보통", 3개 이하 "측정 중"
export type Confidence = "STABLE" | "NORMAL" | "MEASURING";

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

// 노트 설정의 유효값. 저장하지 않은 키는 서버가 기본값으로 채워 주거나 null 로 비워 둔다 — 화면은 null 을 기본값으로 읽는다.
export interface NoteSettings {
  fuel_efficiency: number | null;
  fuel_price: number | null;
  // 전월세 전환율(연 %)
  conversion_rate: number | null;
}

// PATCH /notes/{id} 의 settings — 보낸 키만 바꾼다. 키를 null 로 보내면 그 키를 기본값으로 되돌린다.
export interface NoteSettingsPatch {
  fuel_efficiency?: number | null;
  fuel_price?: number | null;
  conversion_rate?: number | null;
}

// 노트의 기준값. GET /notes 의 한 줄이자 PATCH /notes/{id} 의 응답이다.
export interface NoteSummary {
  id: number;
  title: string;
  weight_time: number;
  weight_cost: number;
  weight_home: number;
  budget_monthly_wan: number | null;
  settings: NoteSettings;
  // 노트를 연 가장 최근 시각. 한 번도 안 열었으면 null
  last_opened_at: string | null;
  destination_count: number;
  candidate_count: number;
}

// 화면이 쓰는 노트 상태: 상세 응답의 note 를 펼쳐 놓고 목적지·후보지를 붙인 것(lib/api.ts getNote).
export type NoteDetail = Omit<NoteSummary, "destination_count" | "candidate_count"> & {
  destinations: Destination[];
  candidates: Candidate[];
};

// GET /notes/{id} 의 응답 그대로. 구간 통계(후보지 × 켜진 목적지)가 같이 온다.
export interface NoteDetailResponse {
  note: NoteSummary;
  // id 순
  destinations: Destination[];
  candidates: Candidate[];
  stats: LegStat[];
}

export interface NoteCreateInput {
  title: string;
  weight_time?: number;
  weight_cost?: number;
  weight_home?: number;
  budget_monthly_wan?: number;
  settings?: NoteSettingsPatch;
}

// 바꾸려는 키만 보낸다. 키가 있고 값이 null 이면 저장된 값을 지운다(없는 키는 그대로 둔다).
// settings 는 보낸 키만 바뀌고, null 을 보내면 그 키가 기본값으로 돌아간다.
export interface NotePatchInput {
  title?: string;
  weight_time?: number;
  weight_cost?: number;
  weight_home?: number;
  // null 이면 예산 없음
  budget_monthly_wan?: number | null;
  settings?: NoteSettingsPatch;
}

export interface Destination {
  id: number;
  note_id: number;
  name: string;
  // 장소 검색에서 고른 이름·주소. 직접 넣었으면 빈 문자열
  place_name: string;
  address: string;
  lat: number;
  lng: number;
  visits_per_week: number;
  // "08:30" (KST)
  arrive_time: string;
  max_minutes: number | null;
  mode: TravelMode;
  // 자차: 방문 1회 주차비(원)
  parking_won: number | null;
  enabled: boolean;
  sort_order: number;
}

// POST 는 name·lat·lng·arrive_time 가 필요하고 나머지는 생략하면 기본값이다.
// max_minutes·parking_won 의 null 은 "없음"이다 — POST 에서는 기본값과 같고, PATCH 에서는 키가 있으면 저장된 값을 지운다
// (키가 없으면 그대로 둔다). 화면의 수정 요청은 비운 선택 값을 null 로 보내 지운다(lib/forms destinationPatchFrom).
export interface DestinationInput {
  name: string;
  place_name?: string;
  address?: string;
  lat: number;
  lng: number;
  visits_per_week?: number;
  arrive_time?: string;
  max_minutes?: number | null;
  mode?: TravelMode;
  parking_won?: number | null;
  enabled?: boolean;
  sort_order?: number;
}

export type DestinationPatch = Partial<DestinationInput>;

export interface Candidate {
  id: number;
  note_id: number;
  name: string;
  kind: CandidateKind;
  place_name: string;
  address: string;
  lat: number;
  lng: number;
  deposit_wan: number;
  rent_wan: number;
  fee_wan: number;
  home_score: number | null;
  memo: string;
  sort_order: number;
}

// POST 는 name·kind·lat·lng·deposit_wan·rent_wan 이 필요하고 나머지는 생략하면 기본값이다.
// home_score 의 null 은 "없음"(주거 항목을 빼고 가중치를 재정규화)이다 — PATCH 에서 키가 있으면 저장된 주거 점수를 지우고,
// 키가 없으면 그대로 둔다(화면의 수정 요청은 비운 주거 평점을 null 로 보낸다, lib/forms candidatePatchFrom).
export interface CandidateInput {
  kind: CandidateKind;
  name: string;
  place_name?: string;
  address?: string;
  lat: number;
  lng: number;
  deposit_wan: number;
  rent_wan: number;
  fee_wan?: number;
  home_score?: number | null;
  memo?: string;
  sort_order?: number;
}

export type CandidatePatch = Partial<CandidateInput>;

// 자차 구간의 최신 예측 한 건 — 다음 평일 5일 예측의 중앙값. 요금은 유류비 + 통행료다.
export interface CarPrediction {
  minutes: number;
  fare_won: number | null;
  distance_m: number | null;
  summary: string;
  // 예측을 받은 시각(ISO-8601)
  measured_at: string;
  // 목표 평일 중 첫째 날 (YYYY-MM-DD, KST)
  measured_date: string;
}

// 구간 하나의 통계 — 후보지 × 켜진 목적지마다 한 행.
// 대중교통 구간은 통상 시간·임시값이 있고, 자차 구간은 그 필드가 비어 있고 prediction 만 있다.
export interface LegStat {
  candidate_id: number;
  destination_id: number;
  mode: TravelMode;
  // 통상 시간(분) = 출근 슬롯 표본(최근 30일)의 중앙값. 표본이 없으면 null
  minutes: number | null;
  // 오차 = ±(75백분위 − 25백분위) ÷ 2, 최소 ±2분
  error_minutes: number | null;
  sample_count: number;
  confidence: Confidence | null;
  // 맞는 슬롯이 없어 가장 이른 슬롯을 썼다(도착 시각 초과)
  arrival_over: boolean;
  min_minutes: number | null;
  max_minutes: number | null;
  fare_won: number | null;
  summary: string | null;
  landing_url: string | null;
  // 표본이 없는 구간의 임시값 — 가장 최근 "지금 측정"
  temp_minutes: number | null;
  temp_fare_won: number | null;
  temp_summary: string | null;
  temp_landing_url: string | null;
  temp_measured_at: string | null;
  prediction: CarPrediction | null;
}

export interface MeasureFailure {
  candidate_id: number;
  destination_id: number;
  // 실패 종류 — 일일 상한 도달 | 경로 없음 | HTTP 상태 코드 | 호출 실패
  reason: string;
}

export interface MeasureNowResult {
  requested: number;
  succeeded: number;
  failed: MeasureFailure[];
}
