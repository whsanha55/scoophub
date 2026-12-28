"use client";

import { useCallback, useEffect, useState } from "react";
import type { ApiResponse } from "@/shared/types";
import type {
  SutoBoard,
  SutoBoardError,
  SutoBoardItems,
  SutoBoardSummary,
  SutoHistoryEntry,
  SutoItem,
  SutoItemQuery,
  SutoMark,
  SutoMarkInput,
  SutoVerdictInput,
} from "../types";

// 오너 API 가 401(로그인 만료)·403 이면 서버 문구 대신 이 안내를 보인다.
export const LOGIN_REQUIRED = "오너 로그인 후 볼 수 있습니다";

export async function request<T>(url: string, init: RequestInit | undefined, fallback: string): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 401 || res.status === 403) throw new Error(LOGIN_REQUIRED);
  const body = (await res.json().catch(() => null)) as
    | (Partial<ApiResponse<T>> & { detail?: unknown })
    | null;
  if (!res.ok || body?.success !== true) {
    const message = body?.error?.message
      || (typeof body?.detail === "string" ? body.detail : null)
      || `${fallback} (HTTP ${res.status})`;
    throw new Error(message);
  }
  return body.data as T;
}

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: body === undefined ? undefined : { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

// 오너는 응모 장부·숨긴 보드까지 보이는 오너 API 를, 그 밖에는 공개 API 를 쓴다.
const base = (owner: boolean) => (owner ? "/api/suto/owner" : "/api/suto");

export function useSutoBoards(owner: boolean, ready: boolean) {
  const [boards, setBoards] = useState<SutoBoard[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    request<SutoBoard[]>(`${base(owner)}/boards`, undefined, "보드 목록 조회 실패")
      .then((data) => active && setBoards(data))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [owner, ready]);

  return { boards, error };
}

// 행을 펼칠 때만 부른다(펼친 컴포넌트가 마운트될 때 한 번)
export function useItemHistory(id: number) {
  const [state, setState] = useState<{ data: SutoHistoryEntry[] | null; error: string | null }>({ data: null, error: null });

  useEffect(() => {
    let active = true;
    request<SutoHistoryEntry[]>(`/api/suto/owner/items/${id}/history`, undefined, "이력 조회 실패")
      .then((data) => active && setState({ data, error: null }))
      .catch((err: Error) => active && setState({ data: null, error: err.message }));
    return () => {
      active = false;
    };
  }, [id]);

  return state;
}

interface BoardState {
  key: string;
  data: SutoBoardItems | null;
  error: string | null;
}

interface SummaryState {
  data: SutoBoardSummary | null;
  errors: SutoBoardError[];
  error: string | null;
}

export const queryString = (params: Record<string, string | undefined>) => {
  const entries = Object.entries(params).filter((e): e is [string, string] => !!e[1]);
  return entries.length ? `?${new URLSearchParams(entries)}` : "";
};

async function loadSummary(board: string, month: string, owner: boolean) {
  const [data, errors] = await Promise.all([
    request<SutoBoardSummary>(`${base(owner)}/boards/${board}/summary${queryString({ month })}`, undefined, "요약 조회 실패"),
    owner
      ? request<SutoBoardError[]>(`/api/suto/owner/boards/${board}/errors`, undefined, "오류 조회 실패")
      : Promise.resolve([]),
  ]);
  return { data, errors };
}

// 항목은 고른 보기만 받고, 보기 칩 건수·요약 숫자는 요약 API 로 따로 받는다(둘 다 같이 부른다).
// query 가 비어 있으면 서버의 기본 보기다.
export function useSutoBoard(board: string, month: string, query: SutoItemQuery, owner: boolean, ready: boolean) {
  const url = `${base(owner)}/boards/${board}/items${queryString({ month, view: query.view, status: query.status, q: query.q })}`;
  const [state, setState] = useState<BoardState>({ key: "", data: null, error: null });
  const [summary, setSummary] = useState<SummaryState>({ data: null, errors: [], error: null });
  const [summaryTick, setSummaryTick] = useState(0);

  // 상태는 응답 콜백에서만 바꾼다. 조건(url)이 바뀌었는데 아직 응답이 없으면 loading.
  useEffect(() => {
    if (!ready) return;
    let active = true;
    request<SutoBoardItems>(url, undefined, "보드 조회 실패")
      .then((data) => active && setState({ key: url, data, error: null }))
      .catch((err: Error) => active && setState((prev) => ({ key: url, data: prev.data, error: err.message })));
    return () => {
      active = false;
    };
  }, [ready, url]);

  // 요약이 실패하면 직전 요약(칩 건수)을 그대로 두고 에러만 알린다
  useEffect(() => {
    if (!ready) return;
    let active = true;
    loadSummary(board, month, owner)
      .then(({ data, errors }) => active && setSummary({ data, errors, error: null }))
      .catch((err: Error) => active && setSummary((prev) => ({ ...prev, error: err.message })));
    return () => {
      active = false;
    };
  }, [ready, summaryTick, board, month, owner]);

  const refreshSummary = () => setSummaryTick((n) => n + 1);

  // 쓰기는 실패하면 에러 메시지를 돌려주고, 성공하면 화면 값을 바로 바꾼다.
  const run = useCallback(async (action: () => Promise<void>): Promise<string | null> => {
    try {
      await action();
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "저장 실패";
    }
  }, []);

  const replaceItem = (id: number, change: (item: SutoItem) => SutoItem | null) =>
    setState((prev) => prev.data ? {
      ...prev,
      data: {
        ...prev.data,
        items: prev.data.items.flatMap((item) => {
          if (item.id !== id) return [item];
          const next = change(item);
          return next ? [next] : [];
        }),
      },
    } : prev);

  const changeMark = (id: number, input: SutoMarkInput) => run(async () => {
    const mark = await request<SutoMark>(`/api/suto/owner/items/${id}/mark`, jsonInit("PUT", input), "표시 저장 실패");
    replaceItem(id, (item) => ({ ...item, mark }));
    refreshSummary();
  });

  // 응모 장부 오너 판정: 응답 항목(data.owner·status)으로 바로 바꾼다
  const changeVerdict = (id: number, input: SutoVerdictInput) => run(async () => {
    const saved = await request<SutoItem>(`/api/suto/owner/items/${id}/verdict`, jsonInit("PUT", input), "판정 저장 실패");
    replaceItem(id, (item) => ({ ...saved, mark: item.mark }));
    refreshSummary();
  });

  const removeItem = (id: number) => run(async () => {
    await request(`/api/suto/owner/items/${id}`, jsonInit("DELETE"), "삭제 실패");
    replaceItem(id, () => null);
    refreshSummary();
  });

  const putSetting = async (settingKey: string, value: unknown) => {
    const saved = await request<{ value: unknown }>(
      `/api/suto/owner/boards/${board}/settings/${encodeURIComponent(settingKey)}`,
      jsonInit("PUT", { value }),
      "설정 저장 실패",
    );
    setState((prev) => prev.data
      ? { ...prev, data: { ...prev.data, settings: { ...prev.data.settings, [settingKey]: saved.value } } }
      : prev);
  };

  // 보드 화면 전용 입력(avail·req·seen_upto): 목록에 영향이 없어 그 설정만 바꾼다(장부처럼 큰 보드를 다시 읽지 않게).
  const saveSetting = (settingKey: string, value: unknown) => run(() => putSetting(settingKey, value));

  // 보기·월이 바뀌면 새 응답이 올 때까지 직전 목록을 그대로 보인다(보드 필터가 풀리지 않게).
  // 표시를 바꾼 항목은 다음 조회 때 보기에서 빠진다(누르자마자 사라지지 않게). 데이트의 표시 안 함 보기만 dateView 가 바로 뺀다.
  const current = state.key === url;
  return {
    data: state.data,
    summary: summary.data,
    errors: summary.errors,
    error: (current ? state.error : null) ?? summary.error,
    loading: !current,
    changeMark,
    changeVerdict,
    removeItem,
    saveSetting,
  };
}
