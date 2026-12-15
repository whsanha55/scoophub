"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PLACE_QUERY_LENGTH, usePlaceSearch } from "../hooks/use-place-search";
import { usePlaceMap } from "../hooks/use-place-map";
import type { PlaceMapStatus } from "../hooks/use-place-map";
import { kakaoSdkUrlFor } from "../lib/kakao-map";
import type { KakaoMapProps, PlaceSource } from "../lib/kakao-map";
import type { Place } from "../types";

interface PlaceSearchProps extends KakaoMapProps {
  label: string;
  selected: Place | null;
  // source: 검색 결과(목록·Enter·마커)인지 지도(클릭·핀 드래그)인지
  onSelect: (place: Place, source: PlaceSource) => void;
  onClear: () => void;
  // 지도로 고른 위치의 주소를 찾는 동안(true) 저장을 막으려는 부모가 쓴다. 지도가 없으면 false 로만 불린다.
  onGeocodingChange?: (geocoding: boolean) => void;
}

// 지도 영역 아래 한 줄. 지도를 불러오지 못해도 검색은 그대로 쓸 수 있다고 알린다.
function mapNotice(status: Exclude<PlaceMapStatus, "off">, outOfKorea: boolean): string {
  switch (status) {
    case "loading":
      return "지도 불러오는 중…";
    case "failed":
      return "지도를 불러오지 못해 검색으로만 위치를 선택할 수 있습니다";
    case "ready":
      return outOfKorea
        ? "한국 안의 위치만 선택할 수 있습니다"
        : "지도를 클릭하거나 핀을 끌어서 위치를 조정할 수 있습니다";
  }
}

// 장소 검색(회사명·주소·단지명). 검색어가 2글자 이상이고 입력이 멈추면 찾고, 결과에서 고르면 위치가 정해진다.
// JavaScript 키가 있으면 검색칸 아래에 카카오 지도가 붙어 검색 결과가 마커로 보이고, 지도 클릭·핀 드래그로도 위치를 정한다.
// 키가 없거나 지도를 불러오지 못하면 지도 없이 검색만으로 동작한다.
export function PlaceSearch({
  label,
  selected,
  onSelect,
  onClear,
  onGeocodingChange,
  kakaoJsKey,
  kakaoJsSdkUrl,
}: PlaceSearchProps) {
  const inputId = useId();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const { query, setQuery, places, loading, error } = usePlaceSearch();
  const map = usePlaceMap({
    containerRef: mapContainerRef,
    sdkUrl: kakaoSdkUrlFor(kakaoJsKey, kakaoJsSdkUrl),
    places,
    selected,
    onSelect,
  });
  // 주소 찾기 상태가 바뀌면 부모에게 알린다. 부모는 매번 새 함수를 줄 수 있어(effect 의 의존성이 되게 두면 effect 가
  // 매번 도니) 최신 함수는 ref 로 부른다.
  const onGeocodingChangeRef = useRef(onGeocodingChange);
  useEffect(() => {
    onGeocodingChangeRef.current = onGeocodingChange;
  });
  useEffect(() => {
    onGeocodingChangeRef.current?.(map.geocoding);
  }, [map.geocoding]);
  // 검색어가 짧을 때는 "결과 없음"을 보이지 않는다.
  const searched = query.trim().length >= MIN_PLACE_QUERY_LENGTH;
  const empty = searched && !loading && error === null && places.length === 0;
  // 고른 곳: 장소 이름과 주소 두 줄. 지도로 찍은 자리처럼 장소 이름이 곧 주소면 주소 한 줄만.
  const chosenAddress = selected === null ? "" : selected.road_address_name || selected.address_name;
  const chosenTitle = map.geocoding ? "주소 찾는 중…" : (selected?.place_name ?? "");

  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        id={inputId}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          // 검색칸은 폼 안에 있지만 Enter 로 폼을 제출하지 않는다 — 위치를 고르는 데 쓴다(결과가 있으면 첫 결과).
          // 한글 조합을 끝내는 Enter(isComposing·keyCode 229)는 조합 확정이므로 그대로 둔다.
          if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          const first = places[0];
          if (first !== undefined) map.select(first, "search");
        }}
        placeholder="회사명·주소·단지명 (2글자 이상)"
        autoComplete="off"
      />
      <p className="sr-only" aria-live="polite">
        {map.geocoding
          ? "주소 찾는 중"
          : !searched
            ? `검색어는 ${MIN_PLACE_QUERY_LENGTH}글자 이상 입력하세요`
            : loading
              ? "검색 중"
              : error ?? (empty ? "검색 결과가 없습니다" : `검색 결과 ${places.length}건`)}
      </p>
      {loading && <p className="text-xs text-muted-foreground">검색 중…</p>}
      {error !== null && <p className="text-xs text-destructive">{error}</p>}
      {empty && <p className="text-xs text-muted-foreground">검색 결과가 없습니다</p>}
      {places.length > 0 && (
        <ul aria-label="검색 결과" className="max-h-60 overflow-y-auto rounded-lg border border-border bg-popover">
          {places.map((place, index) => (
            <li key={`${place.lng},${place.lat},${index}`}>
              <button
                type="button"
                onClick={() => map.select(place, "search")}
                className="flex w-full cursor-pointer flex-col items-start gap-0.5 border-b border-border px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  <span className="[overflow-wrap:anywhere]">{place.place_name}</span>
                  {/* 카테고리 그룹(회사·지하철역·학교…)이 비어 있으면 상위·하위 카테고리를 보여 준다 */}
                  {(place.category_group_name ?? place.category_name) !== null && (
                    <Badge variant="outline">{place.category_group_name ?? place.category_name}</Badge>
                  )}
                </span>
                <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {place.road_address_name ?? place.address_name}
                </span>
                {place.road_address_name !== null && place.road_address_name !== place.address_name && (
                  <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    지번 {place.address_name}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* JavaScript 키가 있을 때만 지도 영역이 있다. 지도는 SDK 가 준비된 뒤 클라이언트에서 이 영역 안에 그려진다
          (relative: SDK 가 절대 위치로 넣는 노드가 영역 안에만 놓이게). */}
      {map.status !== "off" && (
        <div className="min-w-0 space-y-1">
          {map.status !== "failed" && (
            <div
              ref={mapContainerRef}
              role="application"
              aria-label="지도 — 검색 결과 마커를 누르거나 핀을 끌어 위치를 선택"
              className="relative h-64 w-full overflow-hidden rounded-lg border border-border bg-muted"
            />
          )}
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {mapNotice(map.status, map.outOfKorea)}
          </p>
        </div>
      )}
      {selected !== null && (
        <div className="flex items-start justify-between gap-2 rounded-lg border border-border px-3 py-2">
          <div className="min-w-0">
            <p className="text-sm font-medium [overflow-wrap:anywhere]">{chosenTitle}</p>
            {!map.geocoding && chosenAddress !== "" && chosenAddress !== chosenTitle && (
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{chosenAddress}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              map.resetPick();
              onClear();
            }}
            aria-label="선택한 장소 지우기"
            className="cursor-pointer rounded-sm p-0.5 hover:bg-muted"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
