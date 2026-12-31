"use client";

import { useEffect, useState } from "react";
import type { Period } from "../lib/actions";
import type { SutoAction, SutoActionEvents, SutoActionSummary } from "../types";
import { queryString, request } from "./use-suto";

const PAGE = 50; // 서버가 한 번에 주는 건수(SutoActionService.PAGE). 이보다 적게 오면 끝
const EVENT_DAYS = 3; // 이벤트별은 날짜 단위(SutoActionService.EVENT_DAYS). 이보다 적은 날짜가 오면 끝

interface Loaded<P> {
  query: string | null;
  pages: P[] | null;
  error: string | null;
}

export type ActionFilter = Partial<Record<"itemId" | "platform" | "action" | "result" | "from" | "to", string>>;

// 조건이 바뀌면 처음부터, more 는 마지막 쪽 뒤를 이어 받는다. load·isLast 는 모듈 함수(렌더마다 바뀌지 않게)
function usePages<P>(filter: ActionFilter, ready: boolean, load: (filter: ActionFilter, last?: P) => Promise<P>, isLast: (page: P) => boolean) {
  const query = JSON.stringify(filter);
  const [loaded, setLoaded] = useState<Loaded<P>>({ query: null, pages: null, error: null });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    load(JSON.parse(query) as ActionFilter)
      .then((page) => active && setLoaded({ query, pages: [page], error: null }))
      .catch((err: Error) => active && setLoaded({ query, pages: null, error: err.message }));
    return () => {
      active = false;
    };
  }, [query, ready, load]);

  const last = loaded.pages?.at(-1);
  const done = !last || isLast(last);
  const more = async () => {
    if (done || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await load(filter, last);
      // 그사이 조건이 바뀌었으면 버린다
      setLoaded((prev) => (prev.query === query ? { ...prev, pages: [...(prev.pages ?? []), next], error: null } : prev));
    } catch (err) {
      setLoaded((prev) => (prev.query === query ? { ...prev, error: (err as Error).message } : prev));
    } finally {
      setLoadingMore(false);
    }
  };

  return { pages: loaded.pages, done, error: loaded.error, loading: loaded.query !== query, loadingMore, more };
}

const loadActions = (filter: ActionFilter, last?: SutoAction[]) =>
  request<SutoAction[]>(`/api/suto/owner/actions${queryString({ ...filter, before: last?.at(-1)?.id.toString() })}`, undefined, "행동 기록 조회 실패");
const lastActions = (page: SutoAction[]) => page.length < PAGE;

// 응모 행동 기록, 행동 하나씩
export function useActions(filter: ActionFilter, ready: boolean) {
  const { pages, ...rest } = usePages(filter, ready, loadActions, lastActions);
  return { ...rest, items: pages?.flat() ?? null };
}

const loadEvents = (filter: ActionFilter, last?: SutoActionEvents) =>
  request<SutoActionEvents>(`/api/suto/owner/actions/events${queryString({ ...filter, before: last?.events.at(-1)?.day })}`, undefined, "응모한 이벤트 조회 실패");
const lastEvents = (page: SutoActionEvents) => new Set(page.events.map((e) => e.day)).size < EVENT_DAYS;

// 응모한 이벤트별 행동 기록. 건수(total·platforms)는 첫 쪽의 것
export function useActionEvents(filter: ActionFilter, ready: boolean) {
  const { pages, ...rest } = usePages(filter, ready, loadEvents, lastEvents);
  return { ...rest, counts: pages?.[0] ?? null, events: pages?.flatMap((p) => p.events) ?? null };
}

// 타입·플랫폼 목록과 기간의 행동 건수. 기간이 바뀌면 다시 받고, 그동안은 직전 것을 둔다
export function useActionSummary(ready: boolean, { from, to }: Partial<Period> = {}) {
  const [state, setState] = useState<{ data: SutoActionSummary | null; error: string | null }>({ data: null, error: null });

  useEffect(() => {
    if (!ready) return;
    let active = true;
    request<SutoActionSummary>(`/api/suto/owner/actions/summary${queryString({ from, to })}`, undefined, "행동 요약 조회 실패")
      .then((data) => active && setState({ data, error: null }))
      .catch((err: Error) => active && setState({ data: null, error: err.message }));
    return () => {
      active = false;
    };
  }, [ready, from, to]);

  return state;
}
