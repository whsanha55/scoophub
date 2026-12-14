"use client";

import { useEffect, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { homeApi } from "../lib/api";
import { outcomeFor } from "../lib/place-search";
import type { PlaceSearchOutcome } from "../lib/place-search";
import type { Place } from "../types";

// 장소 검색은 검색어가 2글자 이상이고 입력이 잠깐 멈춘 뒤에 한다(카카오 일일 쿼터를 아낀다).
export const MIN_PLACE_QUERY_LENGTH = 2;
const NO_RESULTS: Place[] = [];

export function usePlaceSearch() {
  const [query, setQuery] = useState("");
  // 끝난 검색 한 건의 결과. 요청할 때의 검색어에 묶여 있다(lib/place-search).
  const [outcome, setOutcome] = useState<PlaceSearchOutcome | null>(null);
  const [loading, setLoading] = useState(false);
  const debouncedQuery = useDebouncedValue(query.trim(), 300);

  useEffect(() => {
    if (debouncedQuery.length < MIN_PLACE_QUERY_LENGTH) return;
    // 검색어가 바뀌면 앞선 요청은 더 이상 현재 검색어의 것이 아니다 — 그 응답은 받지 않는다.
    let active = true;
    const search = async () => {
      // 새 결과가 오기 전에 옛 결과가 새 검색어 아래에 남지 않게 지난 결과를 치운다.
      setOutcome(null);
      setLoading(true);
      try {
        const found = await homeApi.searchPlaces(debouncedQuery);
        if (active) setOutcome({ query: debouncedQuery, places: found, error: null });
      } catch (err) {
        if (active) {
          setOutcome({ query: debouncedQuery, places: [], error: err instanceof Error ? err.message : "장소 검색 실패" });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void search();
    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  // 결과·오류는 지금 입력칸의 검색어로 찾은 것만 보인다. 입력이 바뀐 직후(디바운스 전)에는 옛 요청이 아직 끝나지
  // 않아 그 응답이 상태로 들어올 수 있지만, 검색어가 달라서 보이지 않는다.
  const currentQuery = query.trim();
  const searching = currentQuery.length >= MIN_PLACE_QUERY_LENGTH;
  const current = searching ? outcomeFor(outcome, currentQuery) : null;
  // 입력이 멈추기를 기다리는 동안(디바운스)에도 찾는 중이다 — 옛 결과가 사라진 자리에 "검색 결과가 없습니다"가
  // 깜빡이지 않게 한다.
  const waitingDebounce = searching && currentQuery !== debouncedQuery;

  return {
    query,
    setQuery,
    places: current?.places ?? NO_RESULTS,
    loading: waitingDebounce || (searching && loading),
    error: current?.error ?? null,
  };
}
