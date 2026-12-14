// /api/home/* 계약(v1). 응답은 snake_case JSON이고 ApiResponse로 래핑된다(lib/api.ts가 언랩한다).
// 필드 이름·모양이 바뀌면 이 파일과 lib/api.ts만 고치면 된다.

export type TravelMode = "TRANSIT" | "CAR";
export type CandidateKind = "APARTMENT" | "VILLA" | "OFFICETEL" | "DETACHED" | "TOWN";
// 측정 신뢰도: 10개 이상 "안정", 4~9개 "보통", 3개 이하 "측정 중"
export type Confidence = "STABLE" | "NORMAL" | "MEASURING";

export interface Place {
  place_name: string;
  address_name: string;
  road_address_name: string | null;
  category_group_name: string | null;
  lng: number;
  lat: number;
}

export interface NoteSettings {
  fuel_efficiency: number | null;
  fuel_price: number | null;
  // 전월세 전환율(연 %). 서버가 비워 두면 기본값을 쓴다(lib/score.ts DEFAULT_CONVERSION_RATE)
  conversion_rate: number | null;
}

export interface NoteSettingsPatch {
  fuel_efficiency?: number;
  fuel_price?: number;
  conversion_rate?: number;
}

export interface NoteSummary {
  id: number;
  title: string;
  destination_count: number;
  candidate_count: number;
  last_opened_at: string | null;
  updated_at: string;
}

export interface NoteDetail {
  id: number;
  title: string;
  weight_time: number;
  weight_cost: number;
  weight_home: number;
  budget_monthly_wan: number | null;
  settings: NoteSettings;
  last_opened_at: string | null;
  created_at: string;
  updated_at: string;
  destinations: Destination[];
  candidates: Candidate[];
}

export interface NoteCreateInput {
  title: string;
  weight_time?: number;
  weight_cost?: number;
  weight_home?: number;
  budget_monthly_wan?: number | null;
  settings?: NoteSettingsPatch;
}

export interface NotePatchInput {
  title?: string;
  weight_time?: number;
  weight_cost?: number;
  weight_home?: number;
  budget_monthly_wan?: number | null;
  settings?: NoteSettingsPatch;
}

export interface Destination {
  id: number;
  name: string;
  place_name: string;
  address: string;
  lat: number;
  lng: number;
  visits_per_week: number;
  // "08:30"
  arrive_time: string;
  max_minutes: number | null;
  mode: TravelMode;
  // 자차: 방문 1회 주차비(원)
  parking_won: number | null;
  enabled: boolean;
  sort_order: number;
}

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

interface LegStatBase {
  candidate_id: number;
  destination_id: number;
}

// 대중교통 구간의 통상 시간 집계. 표본이 없어도 행은 있다(통상 시간은 null).
export interface TransitLegStat extends LegStatBase {
  mode: "TRANSIT";
  // 통상 시간(분) = 출근 슬롯 표본의 중앙값. 표본이 없으면 null
  minutes: number | null;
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
  // 표본 0개 구간의 임시값 — 가장 최근 "지금 측정"
  temp_minutes: number | null;
  temp_fare_won: number | null;
  temp_summary: string | null;
  temp_landing_url: string | null;
  temp_measured_at: string | null;
}

// 자차 구간의 예측(미래 운행 길찾기 1회). 예측이 없으면 분·요금이 null이다.
export interface CarLegStat extends LegStatBase {
  mode: "CAR";
  minutes: number | null;
  fare_won: number | null;
  distance_m: number | null;
  summary: string | null;
  landing_url: string | null;
  measured_at: string | null;
  measured_date: string | null;
}

export type LegStat = TransitLegStat | CarLegStat;

export interface MeasureFailure {
  candidate_id: number;
  destination_id: number;
  reason: string;
}

export interface MeasureNowResult {
  requested: number;
  succeeded: number;
  failed: MeasureFailure[];
}
