"use client";

import { useEffect, useState } from "react";
import type { SutoAction, SutoActionSummary } from "../types";
import { queryString, request } from "./use-suto";

const PAGE = 50; // 서버가 한 번에 주는 건수(SutoActionService.PAGE). 이보다 적게 오면 끝

interface Loaded {
  query: string | null;
  items: SutoAction[] | null;
  done: boolean;
  error: string | null;
}

export type ActionFilter = Partial<Record<"itemId" | "platform" | "action" | "result" | "hours", string>>;

const load = (filter: ActionFilter, before?: number) =>
  request<SutoAction[]>(`/api/suto/owner/actions${queryString({ ...filter, before: before?.toString() })}`, undefined, "행동 기록 조회 실패");

// 응모 행동 기록. 조건이 바뀌면 처음부터, more 는 마지막 행동 뒤를 이어 받는다.
export function useActions(filter: ActionFilter, ready: boolean) {
  const query = JSON.stringify(filter);
  const [loaded, setLoaded] = useState<Loaded>({ query: null, items: null, done: false, error: null });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    load(JSON.parse(query) as ActionFilter)
      .then((items) => active && setLoaded({ query, items, done: items.length < PAGE, error: null }))
      .catch((err: Error) => active && setLoaded({ query, items: null, done: true, error: err.message }));
    return () => {
      active = false;
    };
  }, [query, ready]);

  const more = async () => {
    const last = loaded.items?.at(-1);
    if (!last || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await load(filter, last.id);
      // 그사이 조건이 바뀌었으면 버린다
      setLoaded((prev) => (prev.query === query
        ? { ...prev, items: [...(prev.items ?? []), ...next], done: next.length < PAGE, error: null }
        : prev));
    } catch (err) {
      setLoaded((prev) => (prev.query === query ? { ...prev, error: (err as Error).message } : prev));
    } finally {
      setLoadingMore(false);
    }
  };

  return { items: loaded.items, done: loaded.done, error: loaded.error, loading: loaded.query !== query, loadingMore, more };
}

export function useActionSummary(ready: boolean) {
  const [state, setState] = useState<{ data: SutoActionSummary | null; error: string | null }>({ data: null, error: null });

  useEffect(() => {
    if (!ready) return;
    let active = true;
    request<SutoActionSummary>("/api/suto/owner/actions/summary", undefined, "행동 요약 조회 실패")
      .then((data) => active && setState({ data, error: null }))
      .catch((err: Error) => active && setState({ data: null, error: err.message }));
    return () => {
      active = false;
    };
  }, [ready]);

  return state;
}
