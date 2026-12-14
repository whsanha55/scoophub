// 카카오 지도 Javascript SDK(v2) 중 사는곳 비교 장소 검색이 쓰는 부분만 선언한 로컬 타입. 패키지(@types/kakao-maps)는
// 쓰지 않는다 — 의존성을 더하지 않고, 쓰는 API가 늘어날 때 여기에 더한다. 이름·모양은 공식 문서
// (apis.map.kakao.com/web/documentation)와 맞춘다. 좌표→주소 응답의 모양은 이 파일이, 그걸 Place 로 바꾸는 규칙은
// domains/home/lib/kakao-map.ts 가 들고 있다.

export interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}

// 지도 click 이벤트가 주는 마우스 이벤트. 마커 click·dragend 는 인자 없이 불린다.
export interface KakaoMapClickEvent {
  latLng: KakaoLatLng;
}

export interface KakaoMap {
  panTo(latlng: KakaoLatLng): void;
  setLevel(level: number): void;
  getLevel(): number;
  // 지도 영역 크기를 다시 맞춘다 — 영역이 애니메이션으로 크기를 정하는 동안 만들어졌을 때 부른다.
  relayout(): void;
}

export interface KakaoMarker {
  setPosition(position: KakaoLatLng): void;
  getPosition(): KakaoLatLng;
  setMap(map: KakaoMap | null): void;
}

export interface KakaoMapOptions {
  center: KakaoLatLng;
  level: number;
}

export interface KakaoMarkerOptions {
  map?: KakaoMap | null;
  position: KakaoLatLng;
  draggable?: boolean;
  // 마커를 눌렀을 때 지도의 click 을 막는다(마커 click 만 불린다).
  clickable?: boolean;
  // 마커에 걸리는 이름(접근성·툴팁).
  title?: string;
  zIndex?: number;
}

export interface KakaoAddress {
  address_name: string;
}

// coord2Address 콜백이 주는 문서 한 건. 도로명(road_address)·지번(address) 주소는 둘 다 비어 있을 수 있다.
export interface KakaoCoord2AddressEntry {
  road_address?: KakaoAddress | null;
  address?: KakaoAddress | null;
}

export interface KakaoGeocoder {
  // x 가 경도, y 가 위도다.
  coord2Address(x: number, y: number, callback: (result: KakaoCoord2AddressEntry[] | null, status: string) => void): void;
}

export interface KakaoServicesStatus {
  OK: string;
  ZERO_RESULT: string;
  ERROR: string;
}

// 지도 click 은 마우스 이벤트를, 마커 click·dragend 는 아무것도 주지 않는다.
export type KakaoListener = (event?: KakaoMapClickEvent) => void;

// 로딩이 끝난 뒤의 kakao.maps.
export interface KakaoMaps {
  Map: new (container: HTMLElement, options: KakaoMapOptions) => KakaoMap;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  Marker: new (options: KakaoMarkerOptions) => KakaoMarker;
  event: {
    addListener(target: KakaoMap | KakaoMarker, type: "click" | "dragend", handler: KakaoListener): void;
    removeListener(target: KakaoMap | KakaoMarker, type: "click" | "dragend", handler: KakaoListener): void;
  };
  services: {
    Geocoder: new () => KakaoGeocoder;
    Status: KakaoServicesStatus;
  };
}

// sdk.js?autoload=false 를 불러온 직후의 kakao.maps — load 만 있다. load 의 콜백은 SDK 가 나머지를 다 불러온 뒤 불린다.
export interface KakaoMapsBoot {
  load(callback: () => void, onError?: () => void): void;
}

declare global {
  interface Window {
    kakao?: { maps: Partial<KakaoMaps> & KakaoMapsBoot };
  }
}
