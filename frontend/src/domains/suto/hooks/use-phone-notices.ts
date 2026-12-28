"use client";

import { useEffect, useState } from "react";
import type { SutoPhoneNotice } from "../types";
import { queryString, request } from "./use-suto";

const PAGE = 50; // 서버가 한 번에 주는 건수(SutoPhoneService.PAGE). 이보다 적게 오면 끝

interface Loaded {
  key: string;
  items: SutoPhoneNotice[] | null;
  done: boolean;
  error: string | null;
}

const load = (state: string, q: string, before?: number) =>
  request<SutoPhoneNotice[]>(
    `/api/suto/owner/phone-notices${queryString({ state, q, before: before?.toString() })}`,
    undefined,
    "폰 알림 조회 실패",
  );

// 서브폰 알림 기록. 조건이 바뀌면 처음부터, more 는 마지막 알림 뒤를 이어 받는다.
export function usePhoneNotices(state: string, q: string, ready: boolean) {
  const key = JSON.stringify([state, q]);
  const [loaded, setLoaded] = useState<Loaded>({ key: "", items: null, done: false, error: null });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    load(state, q)
      .then((items) => active && setLoaded({ key, items, done: items.length < PAGE, error: null }))
      .catch((err: Error) => active && setLoaded({ key, items: null, done: true, error: err.message }));
    return () => {
      active = false;
    };
  }, [key, state, q, ready]);

  const more = async () => {
    const last = loaded.items?.at(-1);
    if (!last || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await load(state, q, last.id);
      // 그사이 조건이 바뀌었으면 버린다
      setLoaded((prev) => (prev.key === key
        ? { ...prev, items: [...(prev.items ?? []), ...next], done: next.length < PAGE, error: null }
        : prev));
    } catch (err) {
      setLoaded((prev) => (prev.key === key ? { ...prev, error: (err as Error).message } : prev));
    } finally {
      setLoadingMore(false);
    }
  };

  return { items: loaded.items, done: loaded.done, error: loaded.error, loading: loaded.key !== key, loadingMore, more };
}
