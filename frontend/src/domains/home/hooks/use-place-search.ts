"use client";

import { useCallback, useEffect, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { homeApi } from "../lib/api";
import type { Place } from "../types";

// 장소 검색은 검색어가 2글자 이상이고 입력이 잠깐 멈춘 뒤에 한다(카카오 일일 쿼터를 아낀다).
export const MIN_PLACE_QUERY_LENGTH = 2;
const NO_RESULTS: Place[] = [];

export function usePlaceSearch() {
  const [query, setQueryState] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query.trim(), 300);

  useEffect(() => {
    if (debouncedQuery.length < MIN_PLACE_QUERY_LENGTH) return;
    // 검색어가 바뀌면 이전 요청의 결과는 버린다.
    let active = true;
    const search = async () => {
      setLoading(true);
      setError(null);
      try {
        const found = await homeApi.searchPlaces(debouncedQuery);
        if (active) setPlaces(found);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "장소 검색 실패");
      } finally {
        if (active) setLoading(false);
      }
    };
    void search();
    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  // 입력이 바뀌면 지난 결과를 치운다(스피너 동안 옛 결과가 새 검색어 아래에 보이지 않게).
  const setQuery = useCallback((value: string) => {
    setQueryState(value);
    setPlaces([]);
    setError(null);
  }, []);

  const searching = debouncedQuery.length >= MIN_PLACE_QUERY_LENGTH;
  return {
    query,
    setQuery,
    places: searching ? places : NO_RESULTS,
    loading: searching && loading,
    error: searching ? error : null,
  };
}
