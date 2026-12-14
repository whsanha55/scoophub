"use client";

import { useId } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PLACE_QUERY_LENGTH, usePlaceSearch } from "../hooks/use-place-search";
import type { Place } from "../types";

interface PlaceSearchProps {
  label: string;
  selected: Place | null;
  onSelect: (place: Place) => void;
  onClear: () => void;
}

// 장소 검색(회사명·주소·단지명). 검색어가 2글자 이상이고 입력이 멈추면 찾고, 결과에서 고르면 위치가 정해진다.
export function PlaceSearch({ label, selected, onSelect, onClear }: PlaceSearchProps) {
  const inputId = useId();
  const { query, setQuery, places, loading, error } = usePlaceSearch();
  // 검색어가 짧을 때는 "결과 없음"을 보이지 않는다.
  const searched = query.trim().length >= MIN_PLACE_QUERY_LENGTH;
  const empty = searched && !loading && error === null && places.length === 0;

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
          if (first !== undefined) onSelect(first);
        }}
        placeholder="회사명·주소·단지명 (2글자 이상)"
        autoComplete="off"
      />
      <p className="sr-only" aria-live="polite">
        {!searched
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
                onClick={() => onSelect(place)}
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
      {selected !== null && (
        <span className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-4xl bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
          <span className="[overflow-wrap:anywhere]">위치: {selected.place_name}</span>
          <button
            type="button"
            onClick={onClear}
            aria-label="선택한 장소 지우기"
            className="cursor-pointer rounded-sm p-0.5 hover:bg-muted"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </span>
      )}
    </div>
  );
}
