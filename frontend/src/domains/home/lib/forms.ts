// 목적지·후보지 입력 폼: 문자열 입력의 검증과 API 요청 본문 변환(추가·수정). 화면 컴포넌트는 이 함수만 쓴다.
import type {
  Candidate,
  CandidateInput,
  CandidatePatch,
  Destination,
  DestinationInput,
  DestinationPatch,
  Place,
  TravelMode,
} from "../types";
import { modeLabel } from "./format";

export const VISITS_PER_WEEK_MAX = 7;

export const MODE_OPTIONS: { value: TravelMode; label: string }[] = [
  { value: "TRANSIT", label: modeLabel("TRANSIT") },
  { value: "CAR", label: modeLabel("CAR") },
];

export interface DestinationForm {
  name: string;
  place: Place | null;
  visits_per_week: string;
  // "08:30"
  arrive_time: string;
  max_minutes: string;
  mode: TravelMode;
  parking_won: string;
  // 측정에 넣는지
  enabled: boolean;
}

export interface CandidateForm {
  name: string;
  place: Place | null;
}

// 개수 입력: 빈칸이면 null, min 이상의 정수면 숫자, 그 밖에는 undefined(무효).
function parseCount(text: string, min: number): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return value >= min ? value : undefined;
}

export function emptyDestinationForm(): DestinationForm {
  return {
    name: "",
    place: null,
    visits_per_week: "5",
    arrive_time: "08:30",
    max_minutes: "",
    mode: "TRANSIT",
    parking_won: "",
    enabled: true,
  };
}

// 저장된 목적지로 수정 폼을 채운다. 장소는 저장된 이름·주소·좌표로 되살린다(도로명·지번 구분·카테고리·전화번호는 없다).
export function destinationFormFrom(destination: Destination): DestinationForm {
  return {
    name: destination.name,
    place: {
      place_name: destination.place_name,
      address_name: destination.address,
      road_address_name: null,
      category_name: null,
      category_group_name: null,
      phone: null,
      lat: destination.lat,
      lng: destination.lng,
    },
    visits_per_week: String(destination.visits_per_week),
    arrive_time: destination.arrive_time,
    max_minutes: destination.max_minutes === null ? "" : String(destination.max_minutes),
    mode: destination.mode,
    parking_won: destination.parking_won === null ? "" : String(destination.parking_won),
    enabled: destination.enabled,
  };
}

// 첫 오류 메시지. 오류가 없으면 null.
export function validateDestinationForm(form: DestinationForm): string | null {
  if (form.name.trim() === "") return "이름을 입력하세요";
  if (form.place === null) return "장소 검색에서 위치를 선택하세요";
  const visits = parseCount(form.visits_per_week, 1);
  if (visits === null || visits === undefined || visits > VISITS_PER_WEEK_MAX) {
    return `주 횟수는 1~${VISITS_PER_WEEK_MAX} 사이의 정수로 입력하세요`;
  }
  // 시각 칸을 비우면 서버가 "도착 시각을 입력해주세요"로 거절한다 — 같은 자리에서 막는다.
  if (form.arrive_time.trim() === "") return "도착 시각을 입력하세요";
  if (parseCount(form.max_minutes, 1) === undefined) return "최대 허용 시간은 양의 정수(분)로 입력하거나 비워 두세요";
  if (form.mode === "CAR" && parseCount(form.parking_won, 0) === undefined) {
    return "주차비는 0 이상의 정수(원)로 입력하거나 비워 두세요";
  }
  return null;
}

// 저장 버튼을 막는 이유. 지도로 고른 위치의 주소를 찾는 동안에는 저장하지 못하게 한다 — 그 사이에 저장하면 주소가
// 빈 채로 남는다. 막을 이유가 없으면 null.
export function submitBlockedReason(geocoding: boolean): string | null {
  return geocoding ? "주소를 찾는 중…" : null;
}

// 검증을 통과한 폼을 API 입력으로 바꾼다. 비운 최대 허용 시간·주차비는 null(없음)이고, 주차비는 자차 목적지일 때만 보낸다.
// enabled 는 '측정에 포함' 값이다.
export function destinationInputFrom(form: DestinationForm): DestinationInput {
  const place = form.place;
  if (place === null) throw new Error("장소를 먼저 선택해야 합니다");
  return {
    name: form.name.trim(),
    place_name: place.place_name,
    // 도로명 주소가 있으면 그것을, 없으면 지번 주소를 쓴다
    address: place.road_address_name || place.address_name,
    lat: place.lat,
    lng: place.lng,
    visits_per_week: Number(form.visits_per_week),
    arrive_time: form.arrive_time,
    max_minutes: form.max_minutes.trim() === "" ? null : Number(form.max_minutes),
    mode: form.mode,
    ...(form.mode === "CAR" ? { parking_won: form.parking_won.trim() === "" ? null : Number(form.parking_won) } : {}),
    enabled: form.enabled,
  };
}

// input 의 키 중 값이 정해져 있고 저장된 값과 다른 것만 patch 에 넣는다.
function putIfChanged<T>(patch: Partial<T>, saved: T, input: Partial<T>, key: keyof T): void {
  const value = input[key];
  if (value !== undefined && value !== saved[key]) patch[key] = value;
}

// 수정 요청 본문. 저장된 값과 다른 키만 보낸다 — 서버는 없는 키는 두고 null 은 값을 지운다. 그래서 비운 선택 값
// (최대 허용 시간·주차비)은 null 로 가서 지워지고, 처음부터 없던 값을 비워 둔 채로 보내면(값이 같다) 보내지 않는다.
export function destinationPatchFrom(saved: Destination, input: DestinationInput): DestinationPatch {
  const patch: DestinationPatch = {};
  putIfChanged(patch, saved, input, "name");
  putIfChanged(patch, saved, input, "place_name");
  putIfChanged(patch, saved, input, "address");
  putIfChanged(patch, saved, input, "lat");
  putIfChanged(patch, saved, input, "lng");
  putIfChanged(patch, saved, input, "visits_per_week");
  putIfChanged(patch, saved, input, "arrive_time");
  putIfChanged(patch, saved, input, "max_minutes");
  putIfChanged(patch, saved, input, "mode");
  putIfChanged(patch, saved, input, "parking_won");
  putIfChanged(patch, saved, input, "enabled");
  return patch;
}

export function emptyCandidateForm(): CandidateForm {
  return { name: "", place: null };
}

export function candidateFormFrom(candidate: Candidate): CandidateForm {
  return {
    name: candidate.name,
    place: {
      place_name: candidate.place_name,
      address_name: candidate.address,
      road_address_name: null,
      category_name: null,
      category_group_name: null,
      phone: null,
      lat: candidate.lat,
      lng: candidate.lng,
    },
  };
}

// 첫 오류 메시지. 오류가 없으면 null.
export function validateCandidateForm(form: CandidateForm): string | null {
  if (form.name.trim() === "") return "이름을 입력하세요";
  if (form.place === null) return "장소 검색에서 위치를 선택하세요";
  return null;
}

// 검증을 통과한 폼을 API 입력으로 바꾼다.
// 메모는 상세 패널에서만 고치므로 보내지 않는다 — 수정 요청에 메모가 없으면 서버는 저장된 메모를 둔다.
export function candidateInputFrom(form: CandidateForm): CandidateInput {
  const place = form.place;
  if (place === null) throw new Error("장소를 먼저 선택해야 합니다");
  return {
    name: form.name.trim(),
    place_name: place.place_name,
    address: place.road_address_name || place.address_name,
    lat: place.lat,
    lng: place.lng,
  };
}

// 수정 요청 본문. 저장된 값과 다른 키만 보낸다(destinationPatchFrom 참조).
// 메모 키는 아예 없어서 서버의 메모를 건드리지 않는다.
export function candidatePatchFrom(saved: Candidate, input: CandidateInput): CandidatePatch {
  const patch: CandidatePatch = {};
  putIfChanged(patch, saved, input, "name");
  putIfChanged(patch, saved, input, "place_name");
  putIfChanged(patch, saved, input, "address");
  putIfChanged(patch, saved, input, "lat");
  putIfChanged(patch, saved, input, "lng");
  return patch;
}
