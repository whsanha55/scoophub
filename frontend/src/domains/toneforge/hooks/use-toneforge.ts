"use client";

import { useCallback, useEffect, useState } from "react";
import type { ApiResponse } from "@/shared/types";
import type {
  ToneforgeAnswer,
  ToneforgeRound,
  ToneforgeSituation,
  ToneforgeSituationInput,
  ToneforgeVersion,
} from "../types";

async function request<T>(path: string, fallback: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(`/api/toneforge${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error(`${fallback} (서버에 연결할 수 없습니다)`);
  });
  const payload = (await res.json().catch(() => null)) as
    | (Partial<ApiResponse<T>> & { detail?: unknown })
    | null;
  if (!res.ok || payload?.success !== true) {
    throw new Error(
      typeof payload?.detail === "string" ? `${fallback}: ${payload.detail}` : `${fallback} (HTTP ${res.status})`,
    );
  }
  return payload.data as T;
}

interface Loaded<T> {
  path: string;
  data: T | null;
  error: string | null;
}

// path 가 바뀌거나 reload 하면 다시 받는다. 다른 path 의 이전 응답은 보이지 않는다
function useLoad<T>(path: string, fallback: string) {
  const [state, setState] = useState<Loaded<T>>({ path, data: null, error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    request<T>(path, fallback)
      .then((data) => active && setState({ path, data, error: null }))
      .catch((err: Error) => active && setState((prev) => ({
        path,
        data: prev.path === path ? prev.data : null,
        error: err.message,
      })));
    return () => {
      active = false;
    };
  }, [path, fallback, tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const current = state.path === path;
  return { data: current ? state.data : null, error: current ? state.error : null, reload, setState };
}

export function useSituations() {
  const { data, error, reload } = useLoad<ToneforgeSituation[]>("/situations", "상황 조회 실패");
  return { situations: data, error, reload };
}

export function useVersions(situationId: number) {
  const { data, error } = useLoad<ToneforgeVersion[]>(`/situations/${situationId}/versions`, "버전 조회 실패");
  return { versions: data, error };
}

export function useRounds(situationId: number | null) {
  const path = situationId === null ? "/rounds" : `/rounds?situation_id=${situationId}`;
  const { data, error, setState } = useLoad<ToneforgeRound[]>(path, "카드 조회 실패");

  // 실패하면 던진다(화면이 카드를 넘기지 않게)
  const saveAnswer = async (roundId: number, answer: ToneforgeAnswer) => {
    const saved = await request<ToneforgeRound>(`/rounds/${roundId}/answer`, "저장 실패", "PUT", answer);
    setState((prev) => ({ ...prev, data: prev.data?.map((r) => (r.id === roundId ? saved : r)) ?? null }));
  };

  return { rounds: data, error, saveAnswer };
}

export const createSituation = (input: ToneforgeSituationInput) =>
  request<ToneforgeSituation>("/situations", "상황 추가 실패", "POST", input);

export const updateSituation = (id: number, input: ToneforgeSituationInput) =>
  request<ToneforgeSituation>(`/situations/${id}`, "상황 수정 실패", "PATCH", input);
