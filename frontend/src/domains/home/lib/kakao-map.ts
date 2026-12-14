// 카카오 지도로 위치를 고를 때 쓰는 순수 로직: SDK 주소, 한국 범위, 좌표→Place 변환, 마커 위치, SDK 로딩 상태.
// 지도 객체 만들기·스크립트 주입은 브라우저에서만 도는 일이라 여기 두지 않는다(hooks/use-place-map, lib/kakao-sdk-loader).
// 훅의 효과·상태는 node:test 로 돌릴 수 없어서, 판단은 되도록 이 파일에 두고 훅은 결과를 지도와 폼에 옮기기만 한다.
import type { KakaoAddress, KakaoCoord2AddressEntry, KakaoMaps } from "@/types/kakao-maps";
import type { Place } from "../types";

// Kakao Maps Javascript SDK 를 내려주는 주소. E2E 은 KAKAO_JS_SDK_URL 로 스텁 주소로 바꾼다(운영에서는 비워 둔다).
export const KAKAO_SDK_BASE_URL = "https://dapi.kakao.com";

// 대한민국 범위. 백엔드의 좌표 검증(HomeNoteService LAT_RANGE·LNG_RANGE, 끝값 포함)과 같다 — 여기서 거른 자리는
// 저장할 수 없어서 지도에서도 받지 않는다.
export const KOREA_BOUNDS = { minLat: 33, maxLat: 39, minLng: 124, maxLng: 133 };

// 검색으로 고른 장소와 핀 사이가 이 거리(미터) 안이면 같은 장소로 보고 장소 이름을 그대로 쓴다.
export const SAME_PLACE_RADIUS_M = 30;

// 지도에서 골랐는데 주소를 못 찾았을 때 장소 이름 대신 쓰는 말.
export const MAP_PICK_NO_ADDRESS = "지도에서 선택한 위치";

// 좌표→주소가 이 시간 안에 응답하지 않으면 주소 없이 좌표만 남기고 끝낸다 — 주소를 찾는 동안은 저장이 막히므로,
// 응답이 영영 오지 않아서 저장이 계속 막히면 안 된다.
export const GEOCODE_TIMEOUT_MS = 5_000;

export function isInKorea(lat: number, lng: number): boolean {
  return lat >= KOREA_BOUNDS.minLat && lat <= KOREA_BOUNDS.maxLat && lng >= KOREA_BOUNDS.minLng && lng <= KOREA_BOUNDS.maxLng;
}

// 화면을 타고 PlaceSearch 까지 내려가는 지도 설정. kakaoJsKey 는 서버 페이지가 실행 환경 변수(KAKAO_JS_KEY)에서 읽은
// JavaScript 키(없으면 빈 문자열), kakaoJsSdkUrl 은 E2E 가 스텁으로 바꾸는 SDK 기본 주소(운영에서는 비어 있다).
export interface KakaoMapProps {
  kakaoJsKey: string;
  kakaoJsSdkUrl?: string;
}

// 위치를 고른 경로. 검색(목록·Enter·마커)이면 결과의 이름·주소를 그대로 쓰고, 지도(클릭·핀 드래그)면 좌표로 주소를 찾는다.
export type PlaceSource = "search" | "map";

// SDK 주소. 키나 기본 주소가 비어 있으면 null — 지도 없이 검색만 쓴다(기본 주소가 비었는데 만들면 '/v2/maps/sdk.js'
// 상대 경로를 부르게 된다). libraries=services 로 좌표→주소를 쓰고, autoload=false 로 직접 kakao.maps.load 를
// 부른다(실패·시간 초과를 우리가 받는다).
export function kakaoSdkUrlFor(jsKey: string, sdkBaseUrl: string = KAKAO_SDK_BASE_URL): string | null {
  const key = jsKey.trim();
  const base = sdkBaseUrl.trim();
  if (key === "" || base === "") return null;
  return `${base.replace(/\/+$/, "")}/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services&autoload=false`;
}

const EARTH_RADIUS_M = 6_371_008.8;
const toRadian = (degree: number) => (degree * Math.PI) / 180;

// 두 좌표 사이의 직선 거리(미터).
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRadian(lat2 - lat1);
  const dLng = toRadian(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadian(lat1)) * Math.cos(toRadian(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

// 주소를 아직 모르는 지도 선택(주소 찾는 중, 또는 찾기에 실패). 좌표는 바로 정해지고 주소는 비워 둔다.
export function mapPlaceWithoutAddress(lat: number, lng: number): Place {
  return {
    place_name: MAP_PICK_NO_ADDRESS,
    address_name: "",
    road_address_name: null,
    category_name: null,
    category_group_name: null,
    phone: null,
    lng,
    lat,
  };
}

// 응답 한 건의 주소 이름. 문자열이 아니면(응답 모양이 기대와 다를 때) 없는 주소로 본다.
function addressText(address: KakaoAddress | null | undefined): string {
  const name = address?.address_name;
  return typeof name === "string" ? name.trim() : "";
}

// coord2Address 가 준 문서 한 건을 지도에서 고른 좌표의 Place 로 바꾼다. 주소는 도로명이 있으면 도로명을, 없으면 지번을
// 쓴다(저장 본문의 address 도 그 규칙이다, lib/forms). 검색으로 고른 장소의 30m 안이면 장소 이름은 그 장소 이름을
// 그대로 두고("단지 정문 vs 동 위치"처럼 핀을 조금 옮긴 경우), 아니면 주소를 장소 이름으로 쓴다.
// 주소를 하나도 찾지 못하면 null — 호출하는 쪽은 주소 없이 좌표만 남긴다.
export function placeFromCoord2Address(
  found: KakaoCoord2AddressEntry | null | undefined,
  lat: number,
  lng: number,
  picked: Place | null,
): Place | null {
  const road = addressText(found?.road_address);
  const jibun = addressText(found?.address);
  const address = road !== "" ? road : jibun;
  if (address === "") return null;
  const samePlace = picked !== null && distanceMeters(lat, lng, picked.lat, picked.lng) <= SAME_PLACE_RADIUS_M;
  return {
    place_name: samePlace ? picked.place_name : address,
    // 지번이 없는 자리(도로 위 등)는 도로명 주소를 지번 자리에도 둔다 — 빈 주소가 저장되지 않게.
    address_name: jibun !== "" ? jibun : road,
    road_address_name: road !== "" ? road : null,
    category_name: null,
    category_group_name: null,
    phone: null,
    lng,
    lat,
  };
}

// coord2Address 콜백의 결과를 지도에서 고른 좌표의 Place 로. 상태가 OK 이고 주소가 있으면 주소를 채우고, 아니면(실패·빈
// 응답·주소 없는 자리) 주소 없이 좌표만 남긴다.
export function placeForGeocodedPick(
  found: KakaoCoord2AddressEntry[] | null | undefined,
  ok: boolean,
  lat: number,
  lng: number,
  picked: Place | null,
): Place {
  const resolved = ok ? placeFromCoord2Address(found?.[0], lat, lng, picked) : null;
  return resolved ?? mapPlaceWithoutAddress(lat, lng);
}

// ---- 지도 화면·마커 ----

// 마커나 핀을 누르면 지도의 click 도 함께 불릴 수 있다(SDK 가 마커 클릭일 때 지도 클릭을 막는다고 하지만 전파 순서가
// 확실치 않다). 누른 직후 이 시간 동안 온 지도 클릭은 마커를 누른 것으로 보고 받지 않는다 — 받으면 핀이 마커에서
// 조금 어긋난 자리(마우스가 있던 곳)로 옮겨진다.
export const MARKER_CLICK_GUARD_MS = 400;

// 마커·핀을 누른 지금(nowMs)부터 지도 클릭을 무시할 때까지의 시각.
export function mapClickGuardUntil(nowMs: number): number {
  return nowMs + MARKER_CLICK_GUARD_MS;
}

export function shouldIgnoreMapClick(nowMs: number, ignoreUntilMs: number): boolean {
  return nowMs < ignoreUntilMs;
}

// 지도 줌: 6 은 서울 한눈에(약 20km 폭), 3 은 핀을 미세 조정할 수 있는 건물 단계(약 10m/px)다.
export const DEFAULT_MAP_LEVEL = 6;
export const PICK_MAP_LEVEL = 3;
export const SEOUL_CENTER = { lat: 37.5665, lng: 126.978 };

export interface MapView {
  lat: number;
  lng: number;
  level: number;
}

// 지도를 처음 띄울 때의 화면. 고른 위치가 있으면(수정 창) 핀을 조정할 수 있게 그곳을 가깝게, 아니면 첫 검색 결과,
// 그것도 없으면 서울을 기본 줌으로 보인다.
export function initialMapView(selected: Place | null, places: Place[]): MapView {
  if (selected !== null) return { lat: selected.lat, lng: selected.lng, level: PICK_MAP_LEVEL };
  const first = places[0];
  if (first !== undefined) return { lat: first.lat, lng: first.lng, level: DEFAULT_MAP_LEVEL };
  return { ...SEOUL_CENTER, level: DEFAULT_MAP_LEVEL };
}

export interface MarkerPosition {
  key: string;
  place: Place;
  lat: number;
  lng: number;
}

// 검색 결과를 마커로 옮긴다. 좌표가 숫자가 아닌 결과는 지도에 놓을 수 없어서 뺀다.
export function markerPositionsFor(places: Place[]): MarkerPosition[] {
  return places.flatMap((place, index) =>
    Number.isFinite(place.lat) && Number.isFinite(place.lng)
      ? [{ key: `${place.lng},${place.lat},${index}`, place, lat: place.lat, lng: place.lng }]
      : [],
  );
}

// ---- SDK 로딩 상태 ----

// 스크립트를 불러오고 kakao.maps.load 까지 끝난 결과. 준비됨이면 지도를 만들 수 있는 kakao.maps 가 따라온다.
export type KakaoSdkResult = { status: "ready"; maps: KakaoMaps } | { status: "failed" } | { status: "timed out" };

// 페이지에서 SDK 를 부르는 상태. url 은 함께 부른 SDK 주소다 — 키·스텁 주소가 바뀌면 그 주소의 상태로 다시 시작한다.
// 처음 상태(대기·불러오는 중)는 use-place-map 의 initialSdkState 가 만들고, 리듀서는 그 뒤의 결과만 받는다.
export type KakaoSdkState =
  | { url: null; status: "idle" }
  | { url: string; status: "loading" }
  | ({ url: string } & KakaoSdkResult);

export type KakaoSdkEvent = { type: "result"; url: string; result: KakaoSdkResult };

// 불러오는 중 → 준비됨 | 실패 | 시간 초과. 끝난 상태는 같은 주소에 한 번뿐이다 — 대화창을 다시 열어도 스크립트를 다시
// 부르지 않고(한 페이지에 스크립트 하나), 실패·시간 초과도 새로고침 전까지는 그대로다.
export function kakaoSdkReducer(state: KakaoSdkState, event: KakaoSdkEvent): KakaoSdkState {
  // 같은 주소의 결과를 이미 알고 있으면(늦게 온 중복) 그대로 둔다. 다른 주소의 결과는 받는다 — 화면은 지금 주소의
  // 상태만 보인다(use-place-map 이 상태의 주소가 지금 주소와 다르면 처음 상태로 계산한다).
  return state.url === event.url && state.status !== "loading" ? state : { url: event.url, ...event.result };
}
