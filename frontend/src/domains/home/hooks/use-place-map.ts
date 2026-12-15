"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { RefObject } from "react";
import type { KakaoLatLng, KakaoListener, KakaoMap, KakaoMaps, KakaoMarker } from "@/types/kakao-maps";
import { loadKakaoSdk, loadedKakaoSdk } from "../lib/kakao-sdk-loader";
import {
  GEOCODE_TIMEOUT_MS,
  PICK_MAP_LEVEL,
  initialMapView,
  isInKorea,
  kakaoSdkReducer,
  mapClickGuardUntil,
  mapPlaceWithoutAddress,
  markerPositionsFor,
  placeForGeocodedPick,
  shouldIgnoreMapClick,
} from "../lib/kakao-map";
import type { KakaoSdkState, PlaceSource } from "../lib/kakao-map";
import { RequestSequence } from "../lib/request-sequence";
import type { Place } from "../types";

// 지도의 쓰는 상태. off 는 JavaScript 키가 없어 지도 영역 자체가 없고, failed 는 SDK 를 불러오지 못해(실패·시간 초과)
// 지도 없이 검색만 쓰는 경우다.
export type PlaceMapStatus = "off" | "loading" | "ready" | "failed";

interface PlaceMapOptions {
  // 지도가 그려질 영역. 컴포넌트가 만들어 넘긴다(훅은 ref 를 돌려주지 않는다 — 렌더에서 ref 를 읽게 되므로).
  containerRef: RefObject<HTMLDivElement | null>;
  // null 이면 지도를 쓰지 않는다.
  sdkUrl: string | null;
  places: Place[];
  selected: Place | null;
  onSelect: (place: Place, source: PlaceSource) => void;
}

// 핀을 검색 결과 마커 위에 둔다 — 결과를 고른 자리에는 마커와 핀이 겹치는데, 핀이 위에 있어야 드래그할 수 있다.
const PIN_Z_INDEX = 1;
// 핀의 이름. 결과 마커와 구분되게(마커에 걸리는 툴팁·접근성 이름).
const PIN_TITLE = "선택한 위치";

// SDK 의 처음 상태. 주소가 없으면 대기, 이 페이지에서 이미 그 주소로 끝난 결과가 있으면 그 결과(다시 열어도 지도가 바로
// 보인다), 아니면 불러오는 중.
function initialSdkState(url: string | null): KakaoSdkState {
  if (url === null) return { url: null, status: "idle" };
  const done = loadedKakaoSdk(url);
  return done === null ? { url, status: "loading" } : { url, ...done };
}

// 핀을 미세 조정할 수 있게 건물 단계까지 가까워진 뒤(이미 더 가까우면 그대로) 그곳으로 옮긴다. 줌을 먼저 바꾼다 —
// 옮기는 도중에 배율이 바뀌면 도착 위치가 어긋난다.
function zoomThenPan(map: KakaoMap, maps: KakaoMaps, position: KakaoLatLng) {
  if (map.getLevel() > PICK_MAP_LEVEL) map.setLevel(PICK_MAP_LEVEL);
  map.panTo(position);
}

// 장소 검색에 딸린 카카오 지도: 검색 결과 마커, 고른 위치의 드래그 가능한 핀, 지도 클릭·핀 드래그의 좌표→주소 변환.
// 지도 객체는 SDK 가 준비된 뒤 클라이언트에서만 만들고 SSR 때는 빈 영역만 그린다. 판단은 lib/kakao-map 에 두었다.
export function usePlaceMap({ containerRef, sdkUrl, places, selected, onSelect }: PlaceMapOptions) {
  const [sdkState, dispatch] = useReducer(kakaoSdkReducer, sdkUrl, initialSdkState);
  // SDK 주소가 바뀌면(키·스텁 주소) reducer 가 새 주소의 결과를 받기 전까지 그 주소의 처음 상태로 보인다.
  const sdk: KakaoSdkState = sdkState.url === sdkUrl ? sdkState : initialSdkState(sdkUrl);
  // 좌표→주소 변환 중(그동안 칩에 "주소 찾는 중…"을 보이고 저장을 막는다).
  const [geocoding, setGeocoding] = useState(false);
  // 지금 고른 위치가 지도에서 나온 것인지 — 칩을 "위치: <장소 이름>" 대신 "지도에서 선택: <주소>"로 보인다.
  const [pickedOnMap, setPickedOnMap] = useState(false);
  const [outOfKorea, setOutOfKorea] = useState(false);
  // 좌표→주소 요청 번호. 자기 번호가 최신일 때만 폼에 넣는다(lib/request-sequence).
  const [geocodeRequests] = useState(() => new RequestSequence());

  // 지도·핀은 SDK 객체라 상태가 아니라 ref 에 둔다(바뀌어도 다시 그릴 필요가 없다).
  const mapRef = useRef<KakaoMap | null>(null);
  const pinRef = useRef<KakaoMarker | null>(null);
  // 핀의 현재 자리. 처음엔 없고, 지도 클릭·핀 드래그·검색 결과 선택으로 정해진다.
  const pinAtRef = useRef<{ lat: number; lng: number } | null>(null);
  const markersRef = useRef<{ marker: KakaoMarker; onClick: KakaoListener }[]>([]);
  // 검색으로 마지막으로 고른 장소. 핀이 그 30m 안에 있으면 그 장소 이름을 그대로 쓴다(lib/kakao-map).
  const pickedRef = useRef<Place | null>(null);
  // 마커·핀을 누른 뒤 이 시각까지는 지도 클릭을 받지 않는다(lib/kakao-map shouldIgnoreMapClick).
  const ignoreMapClickUntilRef = useRef(0);
  // 리스너와 effect 는 만들어질 때의 값을 감싸는데 부모는 매번 새 함수를 준다 — 최신 값은 ref 로 읽는다.
  const latest = useRef({ selected, places, onSelect });
  useEffect(() => {
    latest.current = { selected, places, onSelect };
  });

  // 위치를 폼에 넣는다. 검색으로 고르면 그 장소를 기억하고 진행 중인 좌표→주소 변환은 지난 것이 되며, 한국 밖 안내는
  // 지운다.
  const select = useCallback(
    (place: Place, source: PlaceSource) => {
      if (source === "search") {
        pickedRef.current = place;
        geocodeRequests.next();
        setGeocoding(false);
        setOutOfKorea(false);
      }
      setPickedOnMap(source === "map");
      latest.current.onSelect(place, source);
    },
    [geocodeRequests],
  );

  // 지도에서 고른 것을 지운다(칩의 지우기 버튼). 폼의 위치는 부모가 지운다. 진행 중이던 좌표→주소 응답은 지난 것이
  // 되어, 늦게 와도 지운 선택을 되살리지 않는다.
  const resetPick = useCallback(() => {
    geocodeRequests.next();
    setGeocoding(false);
    setPickedOnMap(false);
    setOutOfKorea(false);
  }, [geocodeRequests]);

  // SDK 는 키가 있고 PlaceSearch 가 마운트됐을 때만, 페이지에서 한 번만 불러온다(lib/kakao-sdk-loader).
  useEffect(() => {
    if (sdkUrl === null) return;
    let active = true;
    void loadKakaoSdk(sdkUrl).then((result) => {
      if (active) dispatch({ type: "result", url: sdkUrl, result });
    });
    return () => {
      active = false;
    };
  }, [sdkUrl]);

  // SDK 가 준비되면 지도·핀을 만들고 지도 클릭·핀 클릭·핀 드래그 리스너를 건다. 검색 결과 마커와 고른 위치는 아래
  // effect 가 맞춘다.
  useEffect(() => {
    const container = containerRef.current;
    if (sdk.status !== "ready" || container === null) return;
    const maps = sdk.maps;
    const view = initialMapView(latest.current.selected, latest.current.places);
    const map = new maps.Map(container, { center: new maps.LatLng(view.lat, view.lng), level: view.level });
    const pin = new maps.Marker({
      position: new maps.LatLng(view.lat, view.lng),
      draggable: true,
      clickable: true,
      title: PIN_TITLE,
      zIndex: PIN_Z_INDEX,
    });
    const geocoder = new maps.services.Geocoder();
    mapRef.current = map;
    pinRef.current = pin;
    // 대화창이 벌어지는 애니메이션 동안은 영역 크기가 아직 확정되지 않는다 — 다음 프레임에 지도를 그 크기에 다시
    // 맞춘다(다시 연 창의 지도가 한쪽으로 몰리거나 비지 않게).
    const relayoutFrame = requestAnimationFrame(() => map.relayout());
    // 좌표→주소 시간 초과 타이머. 응답이 오면 지우고, 창이 닫히면 남은 것을 모두 지운다.
    const geocodeTimers = new Set<ReturnType<typeof setTimeout>>();

    // 지도 클릭·핀 드래그: 좌표를 바로 폼에 넣고, 그 자리의 주소는 좌표→주소 변환으로 채운다.
    const pick = (lat: number, lng: number) => {
      const previous = pinAtRef.current;
      if (!isInKorea(lat, lng)) {
        // 한국 밖은 저장할 수 없다(백엔드가 거절한다) — 핀은 직전 자리로 되돌리고 클릭은 받지 않는다.
        if (previous === null) pin.setMap(null);
        else pin.setPosition(new maps.LatLng(previous.lat, previous.lng));
        setOutOfKorea(true);
        return;
      }
      setOutOfKorea(false);
      pin.setMap(map);
      pin.setPosition(new maps.LatLng(lat, lng));
      pinAtRef.current = { lat, lng };
      // 핀이 처음 생기는 클릭이다 — 넓은 처음 화면에서는 조금 옮겨도 수백 미터가 움직이니, 건물 단계로 가까워진 그
      // 자리를 가운데 둔다. 이미 핀이 있을 때의 클릭·드래그는 화면을 흔들지 않는다.
      if (previous === null) zoomThenPan(map, maps, pin.getPosition());
      const picked = pickedRef.current;
      select(mapPlaceWithoutAddress(lat, lng), "map");
      const request = geocodeRequests.next();
      setGeocoding(true);
      let timer: ReturnType<typeof setTimeout> | undefined;
      // 응답·실패·시간 초과가 모이는 자리. 이 요청이 최신일 때만 폼에 넣는다 — 그 사이에 다른 자리를 골랐거나 지웠으면
      // 이 응답은 지난 자리의 것이다.
      const settle = (place: Place) => {
        if (timer !== undefined) {
          clearTimeout(timer);
          geocodeTimers.delete(timer);
          timer = undefined;
        }
        if (!geocodeRequests.isCurrent(request)) return;
        setGeocoding(false);
        select(place, "map");
      };
      timer = setTimeout(() => settle(mapPlaceWithoutAddress(lat, lng)), GEOCODE_TIMEOUT_MS);
      geocodeTimers.add(timer);
      try {
        geocoder.coord2Address(lng, lat, (found, resultStatus) => {
          try {
            settle(placeForGeocodedPick(found, resultStatus === maps.services.Status.OK, lat, lng, picked));
          } catch {
            settle(mapPlaceWithoutAddress(lat, lng));
          }
        });
      } catch {
        settle(mapPlaceWithoutAddress(lat, lng));
      }
    };
    const onMapClick: KakaoListener = (event) => {
      // 마커·핀을 누른 직후에 온 지도 클릭은 마커 클릭이 새어 온 것으로 보고 받지 않는다.
      if (event === undefined || shouldIgnoreMapClick(Date.now(), ignoreMapClickUntilRef.current)) return;
      pick(event.latLng.getLat(), event.latLng.getLng());
    };
    const onPinClick: KakaoListener = () => {
      // 핀을 누르기만 한 것(드래그 없이)이다 — 핀은 옮기지 않고, 뒤따를 수 있는 지도 클릭만 막는다.
      ignoreMapClickUntilRef.current = mapClickGuardUntil(Date.now());
    };
    const onPinDragEnd: KakaoListener = () => {
      // 드래그를 끝낸 자리도 마커 위다 — 손을 뗀 자리의 지도 클릭이 핀을 조금 더 옮기지 않게 한다.
      ignoreMapClickUntilRef.current = mapClickGuardUntil(Date.now());
      const position = pin.getPosition();
      pick(position.getLat(), position.getLng());
    };
    maps.event.addListener(map, "click", onMapClick);
    maps.event.addListener(pin, "click", onPinClick);
    maps.event.addListener(pin, "dragend", onPinDragEnd);

    return () => {
      cancelAnimationFrame(relayoutFrame);
      for (const timer of geocodeTimers) clearTimeout(timer);
      geocodeTimers.clear();
      maps.event.removeListener(map, "click", onMapClick);
      maps.event.removeListener(pin, "click", onPinClick);
      maps.event.removeListener(pin, "dragend", onPinDragEnd);
      // 검색 결과 마커(마커 effect 보다 먼저 지운다)와 핀을 지도에서 내리고 SDK 가 그린 노드를 치운다 — 개발 모드에서
      // effect 를 두 번 돌려도 같은 영역에 지도를 새로 만들 수 있게.
      for (const { marker, onClick } of markersRef.current) {
        maps.event.removeListener(marker, "click", onClick);
        marker.setMap(null);
      }
      markersRef.current = [];
      pin.setMap(null);
      pinAtRef.current = null;
      mapRef.current = null;
      pinRef.current = null;
      // 늦게 오는 좌표→주소 응답이 닫힌 창의 폼을 바꾸지 않게 한다.
      geocodeRequests.next();
      container.replaceChildren();
    };
  }, [sdk, containerRef, geocodeRequests, select]);

  // 고른 위치를 핀에 맞춘다. 검색 결과를 고르면 핀이 그곳으로 옮겨지고 지도도 건물 단계로 가까워진 뒤 그곳으로
  // 간다 — 지도 클릭·핀 드래그로 옮긴 자리는 pick 이 핀을 먼저 놓아서 옮길 필요가 없고(처음 클릭은 pick 이 화면을
  // 옮긴다), 지도를 흔들지 않는다.
  useEffect(() => {
    const map = mapRef.current;
    const pin = pinRef.current;
    if (sdk.status !== "ready" || map === null || pin === null) return;
    if (selected === null) {
      pin.setMap(null);
      pinAtRef.current = null;
      return;
    }
    const at = pinAtRef.current;
    const moved = at === null || at.lat !== selected.lat || at.lng !== selected.lng;
    const position = new sdk.maps.LatLng(selected.lat, selected.lng);
    pin.setMap(map);
    pin.setPosition(position);
    pinAtRef.current = { lat: selected.lat, lng: selected.lng };
    if (moved) zoomThenPan(map, sdk.maps, position);
  }, [sdk, selected]);

  // 검색 결과를 마커로 보인다 — 위치를 고르기 전까지만. 고른 뒤에도 남기면 핀과 같은 모양이라 지도에 핀이 둘로
  // 보인다(다른 결과는 목록에서 고른다). 검색어가 바뀌면 결과는 한 번 비고 다시 채워지는데, 결과가 생긴 때 첫 결과가
  // 보이게 지도를 옮긴다(지도는 서울에서 시작하므로 다른 지역의 결과는 옮겨야 보인다).
  const hasSelection = selected !== null;
  useEffect(() => {
    const map = mapRef.current;
    if (sdk.status !== "ready" || map === null || hasSelection) return;
    const maps = sdk.maps;
    const positions = markerPositionsFor(places);
    markersRef.current = positions.map(({ place, lat, lng }) => {
      const marker = new maps.Marker({ map, position: new maps.LatLng(lat, lng), draggable: false, clickable: true });
      const onClick: KakaoListener = () => {
        // 마커를 누른 것이다 — 뒤따를 수 있는 지도 클릭은 받지 않는다.
        ignoreMapClickUntilRef.current = mapClickGuardUntil(Date.now());
        select(place, "search");
      };
      maps.event.addListener(marker, "click", onClick);
      return { marker, onClick };
    });
    const first = positions[0];
    if (first !== undefined) {
      map.panTo(new maps.LatLng(first.lat, first.lng));
    }
    return () => {
      for (const { marker, onClick } of markersRef.current) {
        maps.event.removeListener(marker, "click", onClick);
        marker.setMap(null);
      }
      markersRef.current = [];
    };
  }, [sdk, places, select, hasSelection]);

  const status: PlaceMapStatus =
    sdk.status === "idle" ? "off" : sdk.status === "ready" ? "ready" : sdk.status === "loading" ? "loading" : "failed";

  return { status, geocoding, pickedOnMap, outOfKorea, select, resetPick };
}
