import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 지도로 위치를 고를 때 쓰는 순수 로직(lib/kakao-map.ts): SDK 주소, 한국 범위, 좌표→Place 변환, 마커 위치,
// SDK 로딩 상태. 지도 객체·스크립트 주입은 브라우저에서만 돌아서(R DOM 없음) 여기두지 않는다.

const {
  MAP_PICK_NO_ADDRESS,
  MARKER_CLICK_GUARD_MS,
  distanceMeters,
  initialMapView,
  isInKorea,
  kakaoSdkReducer,
  kakaoSdkUrlFor,
  mapClickGuardUntil,
  mapPlaceWithoutAddress,
  markerPositionsFor,
  placeForGeocodedPick,
  placeFromCoord2Address,
  shouldIgnoreMapClick,
} = await import("../src/domains/home/lib/kakao-map.ts");
const { destinationInputFrom, emptyDestinationForm } = await import("../src/domains/home/lib/forms.ts");

// 판교테크노밸리(E2E 스텁과 같은 좌표)
const PICKED = {
  place_name: "판교테크노밸리",
  address_name: "경기 성남시 분당구 삼평동 681",
  road_address_name: "경기 성남시 분당구 판교역로 146",
  category_name: "기관,단체 > 기업",
  category_group_name: null,
  phone: "031-000-0000",
  lng: 127.1095,
  lat: 37.4012,
};

// coord2Address 응답의 문서 한 건(공식 문서 예시를 본떠 만든 가짜 값)
const entry = (road, jibun) => ({
  road_address: road === null ? null : { address_name: road },
  address: jibun === null ? null : { address_name: jibun },
});

test("SDK 주소: 기본은 dapi.kakao.com 이고 services 라이브러리에 자동 로딩을 끈다", () => {
  assert.equal(
    kakaoSdkUrlFor("abc123"),
    "https://dapi.kakao.com/v2/maps/sdk.js?appkey=abc123&libraries=services&autoload=false",
  );
});

test("SDK 주소: 기본 주소를 바꾸면(E2E 스텁) 그 아래에 같은 경로를 두고 끝의 / 는 한 번만 붙는다", () => {
  assert.equal(
    kakaoSdkUrlFor("abc123", "http://127.0.0.1:28089/kakao-map"),
    "http://127.0.0.1:28089/kakao-map/v2/maps/sdk.js?appkey=abc123&libraries=services&autoload=false",
  );
  assert.equal(
    kakaoSdkUrlFor("abc123", "http://127.0.0.1:28089/kakao-map/"),
    kakaoSdkUrlFor("abc123", "http://127.0.0.1:28089/kakao-map"),
  );
});

test("SDK 주소: 키가 비어 있으면(없음·공백) null — 지도 없이 검색만 쓴다", () => {
  assert.equal(kakaoSdkUrlFor(""), null);
  assert.equal(kakaoSdkUrlFor("   "), null);
  assert.equal(kakaoSdkUrlFor("", "http://127.0.0.1:28089/kakao-map"), null);
});

test("SDK 주소: 기본 주소가 비어 있으면(빈칸·공백) null — 빈 주소로 '/v2/maps/sdk.js' 상대 경로를 부르지 않는다", () => {
  assert.equal(kakaoSdkUrlFor("abc123", ""), null);
  assert.equal(kakaoSdkUrlFor("abc123", "   "), null);
});

test("한국 범위: 위도 33~39, 경도 124~133 (끝값 포함, 백엔드 검증과 같다)", () => {
  assert.equal(isInKorea(37.4012, 127.1095), true);
  assert.equal(isInKorea(33, 124), true);
  assert.equal(isInKorea(39, 133), true);
  assert.equal(isInKorea(32.9999, 126.9), false);
  assert.equal(isInKorea(39.0001, 126.9), false);
  assert.equal(isInKorea(36.5, 123.9999), false);
  assert.equal(isInKorea(36.5, 133.0001), false);
  // 도쿄(35.68, 139.69)·상파이루(46.9, 142.7)·괌은 한국 밖
  assert.equal(isInKorea(35.6795, 139.7041), false);
  assert.equal(isInKorea(46.95, 142.75), false);
  // 숫자가 아니면 받지 않는다
  assert.equal(isInKorea(Number.NaN, 127), false);
  assert.equal(isInKorea(37, Number.POSITIVE_INFINITY), false);
});

test("두 좌표 사이 거리(m): 위도 0.01도는 약 1112m, 위도 37.4도에서 경도 0.01도는 약 883m", () => {
  const near = (actual, expected, tolerance = 1) => Math.abs(actual - expected) <= tolerance;
  assert.equal(distanceMeters(37.4012, 127.1095, 37.4012, 127.1095), 0);
  assert.ok(near(distanceMeters(37.4012, 127.1095, 37.4112, 127.1095), 1112), "위도 거리");
  assert.ok(near(distanceMeters(37.4012, 127.1095, 37.4012, 127.1195), 883), "경도 거리");
  // 순서를 바꿔도 같다
  assert.equal(distanceMeters(37.4112, 127.1095, 37.4012, 127.1095), distanceMeters(37.4012, 127.1095, 37.4112, 127.1095));
  // 서울→부산은 약 325km
  assert.ok(near(distanceMeters(37.5665, 126.978, 35.1796, 129.075), 325_000, 2_000), "서울-부산");
});

test("좌표→Place: 도로명·지번 주소가 다 있으면 도로명을 장소 이름으로 쓰고 지번은 address_name 에 둔다", () => {
  const place = placeFromCoord2Address(
    entry("경기 성남시 분당구 판교역로 146", "경기 성남시 분당구 삼평동 681"),
    37.4005,
    127.1088,
    null,
  );
  assert.deepEqual(place, {
    place_name: "경기 성남시 분당구 판교역로 146",
    address_name: "경기 성남시 분당구 삼평동 681",
    road_address_name: "경기 성남시 분당구 판교역로 146",
    category_name: null,
    category_group_name: null,
    phone: null,
    lng: 127.1088,
    lat: 37.4005,
  });
});

test("좌표→Place: 도로명 주소가 없으면 지번 주소를 장소 이름·주소로 쓰고 road_address_name 은 null", () => {
  const place = placeFromCoord2Address(entry(null, "경기 성남시 분당구 삼평동 681"), 37.4005, 127.1088, null);
  assert.equal(place.place_name, "경기 성남시 분당구 삼평동 681");
  assert.equal(place.address_name, "경기 성남시 분당구 삼평동 681");
  assert.equal(place.road_address_name, null);
});

test("좌표→Place: 지번 주소가 없으면 도로명 주소를 address_name 에도 쓴다", () => {
  const place = placeFromCoord2Address(entry("서울 강남구 테헤란로 142", null), 37.5, 127.03, null);
  assert.equal(place.place_name, "서울 강남구 테헤란로 142");
  assert.equal(place.address_name, "서울 강남구 테헤란로 142");
  assert.equal(place.road_address_name, "서울 강남구 테헤란로 142");
});

test("좌표→Place: 주소가 비어 있거나 문서가 없으면(바다 위·실패) null", () => {
  assert.equal(placeFromCoord2Address(entry(null, null), 37.4, 127.1, PICKED), null);
  assert.equal(placeFromCoord2Address(entry("", "  "), 37.4, 127.1, PICKED), null);
  assert.equal(placeFromCoord2Address(null, 37.4, 127.1, PICKED), null);
  assert.equal(placeFromCoord2Address(undefined, 37.4, 127.1, PICKED), null);
});

test("좌표→Place: address_name 이 문자열이 아니면(숫자·없음·객체) 없는 주소로 본다", () => {
  const odd = (road, jibun) => ({ road_address: { address_name: road }, address: { address_name: jibun } });
  // 도로명이 숫자면 지번 주소를 쓴다
  const jibunOnly = placeFromCoord2Address(odd(146, "경기 성남시 분당구 삼평동 681"), 37.4005, 127.1088, null);
  assert.equal(jibunOnly.place_name, "경기 성남시 분당구 삼평동 681");
  assert.equal(jibunOnly.road_address_name, null);
  // 지번이 없으면(undefined) 도로명 주소를 쓴다
  const roadOnly = placeFromCoord2Address(odd("경기 성남시 분당구 판교역로 146", undefined), 37.4005, 127.1088, null);
  assert.equal(roadOnly.place_name, "경기 성남시 분당구 판교역로 146");
  assert.equal(roadOnly.address_name, "경기 성남시 분당구 판교역로 146");
  // 둘 다 문자열이 아니면 주소를 못 찾은 것
  assert.equal(placeFromCoord2Address(odd({}, []), 37.4005, 127.1088, null), null);
});

test("좌표→주소 응답 → Place: 성공이면 주소를, 실패·빈 응답이면 주소 없이 좌표만 남긴다", () => {
  const docs = [entry("경기 성남시 분당구 테스트로 123", "경기 성남시 분당구 삼평동 123-4")];
  const resolved = placeForGeocodedPick(docs, true, 37.4005, 127.1088, PICKED);
  assert.equal(resolved.road_address_name, "경기 성남시 분당구 테스트로 123");
  assert.equal(resolved.lat, 37.4005);
  // 검색으로 고른 장소의 30m 안이면 그 장소 이름을 그대로 쓴다(lib/placeFromCoord2Address 과 같다)
  assert.equal(placeForGeocodedPick(docs, true, PICKED.lat + 0.00018, PICKED.lng, PICKED).place_name, "판교테크노밸리");
  // 실패(문서가 있어도 상태가 OK 가 아니다)·문서 없음·주소 없음 → 좌표만
  const noAddress = mapPlaceWithoutAddress(37.4005, 127.1088);
  assert.deepEqual(placeForGeocodedPick(docs, false, 37.4005, 127.1088, PICKED), noAddress);
  assert.deepEqual(placeForGeocodedPick([], true, 37.4005, 127.1088, PICKED), noAddress);
  assert.deepEqual(placeForGeocodedPick(null, true, 37.4005, 127.1088, PICKED), noAddress);
  assert.deepEqual(placeForGeocodedPick([entry(null, null)], true, 37.4005, 127.1088, PICKED), noAddress);
});

test("장소 이름: 검색으로 고른 장소의 30m 안이면 그 장소 이름을 그대로 쓰고, 더 멀면 주소를 쓴다", () => {
  const geocoded = entry("경기 성남시 분당구 테스트로 123", "경기 성남시 분당구 삼평동 123-4");
  // 위도 0.00018도 ≈ 20m — 핀을 조금 옮겼지만 같은 장소다
  const near = placeFromCoord2Address(geocoded, PICKED.lat + 0.00018, PICKED.lng, PICKED);
  assert.equal(near.place_name, "판교테크노밸리");
  assert.equal(near.road_address_name, "경기 성남시 분당구 테스트로 123");
  // 위도 0.00045도 ≈ 50m — 다른 장소다
  const far = placeFromCoord2Address(geocoded, PICKED.lat + 0.00045, PICKED.lng, PICKED);
  assert.equal(far.place_name, "경기 성남시 분당구 테스트로 123");
  // 검색으로 고른 장소가 없으면(수정 창·검색 없이 바로 지도 클릭) 무조건 주소다
  const noPick = placeFromCoord2Address(geocoded, PICKED.lat, PICKED.lng, null);
  assert.equal(noPick.place_name, "경기 성남시 분당구 테스트로 123");
});

test("주소를 못 찾은 지도 선택: 좌표는 두고 주소는 비우며 장소 이름은 '지도에서 선택한 위치'", () => {
  const place = mapPlaceWithoutAddress(37.4005, 127.1088);
  assert.deepEqual(place, {
    place_name: MAP_PICK_NO_ADDRESS,
    address_name: "",
    road_address_name: null,
    category_name: null,
    category_group_name: null,
    phone: null,
    lng: 127.1088,
    lat: 37.4005,
  });
  assert.equal(MAP_PICK_NO_ADDRESS, "지도에서 선택한 위치");
});

test("지도에서 고른 Place 는 그대로 저장 본문이 된다: 주소는 도로명(없으면 지번·빈칸), 좌표는 핀 자리", () => {
  const base = { ...emptyDestinationForm(), name: "회사" };
  const geocoded = placeFromCoord2Address(
    entry("경기 성남시 분당구 테스트로 123", "경기 성남시 분당구 삼평동 123-4"),
    37.4005,
    127.1088,
    PICKED,
  );
  const input = destinationInputFrom({ ...base, place: geocoded });
  assert.equal(input.place_name, "경기 성남시 분당구 테스트로 123");
  assert.equal(input.address, "경기 성남시 분당구 테스트로 123");
  assert.equal(input.lat, 37.4005);
  assert.equal(input.lng, 127.1088);

  const jibunOnly = destinationInputFrom({
    ...base,
    place: placeFromCoord2Address(entry(null, "경기 성남시 분당구 삼평동 123-4"), 37.4005, 127.1088, null),
  });
  assert.equal(jibunOnly.address, "경기 성남시 분당구 삼평동 123-4");

  const failed = destinationInputFrom({ ...base, place: mapPlaceWithoutAddress(37.4005, 127.1088) });
  assert.equal(failed.place_name, "지도에서 선택한 위치");
  assert.equal(failed.address, "");
  assert.equal(failed.lat, 37.4005);
});

const place = (place_name, lat, lng) => ({ ...PICKED, place_name, lat, lng });

test("검색 결과 → 마커 위치: 결과 순서대로 lat·lng 을 가지고, 좌표가 숫자가 아닌 결과는 거른다", () => {
  const places = [place("판교역", 37.3948, 127.1116), place("판교테크노밸리", 37.4012, 127.1095)];
  const markers = markerPositionsFor(places);
  assert.deepEqual(
    markers.map((marker) => [marker.lat, marker.lng]),
    [
      [37.3948, 127.1116],
      [37.4012, 127.1095],
    ],
  );
  // 같은 좌표의 결과가 여럿이어도 구분되는 키(목록의 key 와 같은 꼴)
  assert.deepEqual(
    markers.map((marker) => marker.key),
    ["127.1116,37.3948,0", "127.1095,37.4012,1"],
  );
  assert.equal(markers[1].place, places[1]);
  assert.deepEqual(markerPositionsFor([]), []);
  assert.deepEqual(markerPositionsFor([place("잘못된 좌표", Number.NaN, 127.1), place("괜찮은 좌표", 37.4, 127.1)]).length, 1);
});

test("지도 처음 화면: 고른 위치가 있으면 그곳(핀 조정용 줌), 아니면 첫 검색 결과, 그것도 없으면 서울(기본 줌)", () => {
  const places = [place("판교역", 37.3948, 127.1116), place("판교테크노밸리", 37.4012, 127.1095)];
  const selected = { lat: PICKED.lat, lng: PICKED.lng, level: 3 };
  assert.deepEqual(initialMapView(PICKED, places), selected);
  // 고른 위치가 있으면 검색 결과와 무관하게 그곳이다
  assert.deepEqual(initialMapView(PICKED, []), selected);
  // 고른 위치가 없으면 첫 결과를 기본 줌으로
  assert.deepEqual(initialMapView(null, places), { lat: 37.3948, lng: 127.1116, level: 6 });
  // 검색 결과도 없으면 서울 시내(시청 부근)를 기본 줌으로
  assert.deepEqual(initialMapView(null, []), { lat: 37.5665, lng: 126.978, level: 6 });
});

test("마커·핀을 누른 직후 400ms 동안은 지도 클릭을 무시한다 — 마커 클릭이 지도 클릭까지 부르는 것을 막는다", () => {
  assert.equal(MARKER_CLICK_GUARD_MS, 400);
  const until = mapClickGuardUntil(1_000);
  assert.equal(until, 1_400);
  // 누른 직후와 399ms 뒤는 무시하고, 400ms 가 되면 다시 받는다
  assert.equal(shouldIgnoreMapClick(1_000, until), true);
  assert.equal(shouldIgnoreMapClick(1_399, until), true);
  assert.equal(shouldIgnoreMapClick(1_400, until), false);
  assert.equal(shouldIgnoreMapClick(5_000, until), false);
  // 한 번도 누르지 않았다(처음 값 0) — 처음 지도 클릭은 받는다
  assert.equal(shouldIgnoreMapClick(0, 0), false);
});

const loading = (url) => ({ url, status: "loading" });
const URL = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=k";
const MAPS = { Map: () => {} };
const result = (url, status) => ({ type: "result", url, result: status });

test("SDK 로딩 상태: 불러오는 중 → 준비됨 | 실패 | 시간 초과", () => {
  const start = loading(URL);
  assert.deepEqual(kakaoSdkReducer(start, result(URL, { status: "ready", maps: MAPS })), {
    url: URL,
    status: "ready",
    maps: MAPS,
  });
  assert.deepEqual(kakaoSdkReducer(start, result(URL, { status: "failed" })), { url: URL, status: "failed" });
  assert.deepEqual(kakaoSdkReducer(start, result(URL, { status: "timed out" })), { url: URL, status: "timed out" });
});

test("SDK 로딩 상태: 먼저 온 결과가 남는다 — 준비됨·실패·시간 초과 뒤에 늦게 온 결과로 바뀌지 않는다", () => {
  const ready = { url: URL, status: "ready", maps: MAPS };
  assert.equal(kakaoSdkReducer(ready, result(URL, { status: "failed" })), ready);
  const failed = { url: URL, status: "failed" };
  assert.equal(kakaoSdkReducer(failed, result(URL, { status: "ready", maps: MAPS })), failed);
  assert.equal(kakaoSdkReducer(failed, result(URL, { status: "timed out" })), failed);
});

test("SDK 로딩 상태: 다른 주소의 결과가 오면 그 주소의 상태가 된다(키·스텁 주소가 실행 중에 바뀐 경우)", () => {
  const OTHER = "http://127.0.0.1:28089/kakao-map/v2/maps/sdk.js?appkey=k";
  const ready = { url: URL, status: "ready", maps: MAPS };
  assert.deepEqual(kakaoSdkReducer(ready, result(OTHER, { status: "failed" })), { url: OTHER, status: "failed" });
  // 다른 주소가 불러오는 중일 때 옛 주소의 결과가 와도 그 결과의 주소가 된다 — 화면은 지금 주소의 상태만 보인다
  assert.deepEqual(kakaoSdkReducer(loading(OTHER), result(URL, { status: "timed out" })), { url: URL, status: "timed out" });
});
