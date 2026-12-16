// 핀·목적지 입력: 화면 목록의 한 줄(PointItem)과 추가·수정 창의 폼, 이력·입력 링크 한 건에서 입력칸의 값으로. 화면 컴포넌트는 이 함수만 쓴다.
import type { Place, TimetablePoint } from "../types";
import type { HistoryPoint } from "./history";
import type { SharedState } from "./share-link";
import { DEFAULT_CONDITIONS } from "./timetable";
import type { Conditions } from "./timetable";

// 시간표 API 의 상한과 같다(핀·목적지 각각 1~10개, 이름 50자 이하).
export const MAX_POINTS = 10;
export const POINT_NAME_MAX_LENGTH = 50;

// label 없이 쌓인 예전 이력의 점은 보일 글자가 없어서 이 말을 보인다.
export const RESTORED_PLACE_LABEL = "이력에서 불러온 위치";

// 화면 목록의 핀·목적지 한 줄. label 은 고른 장소를 사람이 알아보게 보여 줄 글자(주소나 장소 이름)다.
export interface PointItem extends TimetablePoint {
  key: string;
  label: string;
}

export interface PointForm {
  name: string;
  place: Place | null;
}

export function emptyPointForm(): PointForm {
  return { name: "", place: null };
}

// 저장된 줄로 수정 폼을 채운다. 장소는 좌표와 보이는 글자만 되살린다.
export function pointFormFrom(item: PointItem): PointForm {
  return {
    name: item.name,
    place: {
      place_name: item.label,
      address_name: "",
      road_address_name: null,
      category_name: null,
      category_group_name: null,
      phone: null,
      lat: item.lat,
      lng: item.lng,
    },
  };
}

// 첫 오류 메시지. 오류가 없으면 null. 이름은 비워도 된다 — 저장할 때 고른 장소 이름으로 채운다(pointFrom).
export function validatePointForm(form: PointForm): string | null {
  if (form.name.trim().length > POINT_NAME_MAX_LENGTH) return `이름은 ${POINT_NAME_MAX_LENGTH}자 이하로 입력하세요`;
  if (form.place === null) return "장소 검색에서 위치를 선택하세요";
  return null;
}

// 저장 버튼을 막는 이유. 지도로 고른 위치의 주소를 찾는 동안에는 저장하지 못하게 한다 — 그 사이에 저장하면 주소가
// 빈 채로 남는다. 막을 이유가 없으면 null.
export function submitBlockedReason(geocoding: boolean): string | null {
  return geocoding ? "주소를 찾는 중…" : null;
}

// 검증을 통과한 폼을 목록의 한 줄로 바꾼다. 이름이 비었으면 장소 이름(검색은 장소명, 지도는 주소)을 쓴다. 보이는 글자는 도로명 주소, 없으면 지번, 그것도 없으면 장소 이름이다.
export function pointFrom(form: PointForm, key: string): PointItem {
  const place = form.place;
  if (place === null) throw new Error("장소를 먼저 선택해야 합니다");
  return {
    key,
    name: (form.name.trim() || place.place_name).slice(0, POINT_NAME_MAX_LENGTH),
    lat: place.lat,
    lng: place.lng,
    label: place.road_address_name || place.address_name || place.place_name,
  };
}

// 이력의 점을 목록의 한 줄로 되살린다.
export function pointFromHistory(point: HistoryPoint, key: string): PointItem {
  return { key, name: point.name, lat: point.lat, lng: point.lng, label: point.label || RESTORED_PLACE_LABEL };
}

// 화면 입력칸의 값. 핀·목적지는 목록 줄(PointItem)이라 key 가 있다.
export interface SharedInput {
  pins: PointItem[];
  destinations: PointItem[];
  conditions: Conditions;
}

// 이력·입력 링크 한 건을 화면 입력칸의 값으로 바꾼다(없으면 빈 입력에 기본 조건). key 는 newKey 로 만든다 — 화면 안에서만
// 쓰는 값이라 밖에서 받고, 이 함수는 순수하다. 시간표는 부르지 않는다: 여기서는 입력칸의 값만 정하고(#395 와 같은 원칙)
// 계산은 버튼이 한다. 열 때(최근 이력 또는 링크)와 링크를 다시 적용할 때(hashchange)가 같은 길을 쓴다.
export function inputFromEntry(entry: SharedState | null, newKey: () => string): SharedInput {
  if (entry === null) return { pins: [], destinations: [], conditions: DEFAULT_CONDITIONS };
  return {
    pins: entry.pins.map((point) => pointFromHistory(point, newKey())),
    destinations: entry.destinations.map((point) => pointFromHistory(point, newKey())),
    conditions: entry.conditions,
  };
}

// 이력에 넣을 점. 요청 점에 보이던 글자(label)를 더한다. '이력에서 불러온 위치'는 주소가 아니라 자리표시자라
// 남기지 않는다 — label 없는 예전 이력에서 되살린 뒤 다시 계산하면 그 말이 주소인 양 영구히 저장된다.
export function toHistoryPoint(item: PointItem): HistoryPoint {
  const point: HistoryPoint = toTimetablePoint(item);
  if (item.label !== undefined && item.label !== RESTORED_PLACE_LABEL) point.label = item.label;
  return point;
}

// 요청·이력에 넣을 점. 화면용 key·label 은 뺀다.
export function toTimetablePoint(item: PointItem): TimetablePoint {
  return { name: item.name, lat: item.lat, lng: item.lng };
}
