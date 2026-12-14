"use client";

import { useCallback, useEffect, useState } from "react";
import { homeApi } from "../lib/api";
import { affectsStats } from "../lib/stats-refresh";
import type {
  CandidateInput,
  CandidatePatch,
  DestinationInput,
  DestinationPatch,
  LegStat,
  MeasureNowResult,
  NoteDetail,
  NoteSummary,
} from "../types";

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

// 비교 노트 하나의 상태: 입력값·구간 통계·변형·"지금 측정". 노트 id 가 바뀌면 컴포넌트를 새로 띄운다(key).
export function useHomeNote(noteId: number) {
  const [note, setNote] = useState<NoteDetail | null>(null);
  const [stats, setStats] = useState<LegStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [measureResult, setMeasureResult] = useState<MeasureNowResult | null>(null);

  // 결과가 오면 상태에 넣는다(실패해도 거절하지 않고 오류 메시지를 남긴다).
  const load = useCallback(
    () =>
      homeApi.getNote(noteId).then(
        (result) => {
          setNote(result.note);
          setStats(result.stats);
          setError(null);
        },
        (err: unknown) => setError(errorMessage(err, "비교 노트 조회 실패")),
      ),
    [noteId],
  );

  // 로딩 표시는 처음 성공·실패까지만 켜 둔다(노트가 바뀌면 화면을 새로 띄워 loading 도 true 로 시작한다).
  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  // 목적지·후보지가 바뀌면 구간 통계만 다시 읽는다(자차 예측은 서버가 바로 받아 두고, 대중교통 임시값은 "지금 측정"으로 생긴다).
  const refreshStats = useCallback(async () => {
    try {
      setStats(await homeApi.getStats(noteId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "구간 통계 조회 실패");
    }
  }, [noteId]);

  // 다른 동작을 시작할 때 지난 오류 메시지를 지운다(입력 창을 열 때 같이 쓴다).
  const clearError = useCallback(() => setError(null), []);

  // 변형: 서버가 돌려 주는 한 건을 노트 상태에 반영하고 구간 통계를 다시 읽는다. 성공하면 true.
  // 통계와 관련 없는 변경(메모만 고침)은 다시 읽지 않는다.
  const mutate = useCallback(
    async (action: () => Promise<void>, refresh: boolean): Promise<boolean> => {
      setError(null);
      try {
        await action();
        if (refresh) void refreshStats();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "저장 실패");
        return false;
      }
    },
    [refreshStats],
  );

  const addDestination = useCallback(
    (input: DestinationInput) =>
      mutate(async () => {
        const created = await homeApi.addDestination(noteId, input);
        setNote((prev) => (prev === null ? prev : { ...prev, destinations: [...prev.destinations, created] }));
      }, true),
    [mutate, noteId],
  );
  const patchDestination = useCallback(
    (destinationId: number, patch: DestinationPatch) =>
      mutate(async () => {
        const saved = await homeApi.patchDestination(noteId, destinationId, patch);
        setNote((prev) =>
          prev === null
            ? prev
            : { ...prev, destinations: prev.destinations.map((d) => (d.id === saved.id ? saved : d)) },
        );
      }, true),
    [mutate, noteId],
  );
  const deleteDestination = useCallback(
    (destinationId: number) =>
      mutate(async () => {
        await homeApi.deleteDestination(noteId, destinationId);
        setNote((prev) => (prev === null ? prev : { ...prev, destinations: prev.destinations.filter((d) => d.id !== destinationId) }));
      }, true),
    [mutate, noteId],
  );
  const addCandidate = useCallback(
    (input: CandidateInput) =>
      mutate(async () => {
        const created = await homeApi.addCandidate(noteId, input);
        setNote((prev) => (prev === null ? prev : { ...prev, candidates: [...prev.candidates, created] }));
      }, true),
    [mutate, noteId],
  );
  const patchCandidate = useCallback(
    (candidateId: number, patch: CandidatePatch) =>
      mutate(async () => {
        const saved = await homeApi.patchCandidate(noteId, candidateId, patch);
        setNote((prev) =>
          prev === null ? prev : { ...prev, candidates: prev.candidates.map((c) => (c.id === saved.id ? saved : c)) },
        );
      }, affectsStats(patch)),
    [mutate, noteId],
  );
  const deleteCandidate = useCallback(
    (candidateId: number) =>
      mutate(async () => {
        await homeApi.deleteCandidate(noteId, candidateId);
        setNote((prev) => (prev === null ? prev : { ...prev, candidates: prev.candidates.filter((c) => c.id !== candidateId) }));
      }, true),
    [mutate, noteId],
  );

  // 기준(가중치·예산·전환율·연비·유류비) 저장 응답. 그 사이에 바뀌었을 수 있는 목적지·후보지 목록은 덮어쓰지 않는다.
  // 서버가 실제로 저장한 값(예: null 로 보내 지운 예산)이 응답에 있다.
  const applySavedSettings = useCallback((summary: NoteSummary) => {
    setNote((prev) =>
      prev === null
        ? prev
        : {
            ...prev,
            title: summary.title,
            weight_time: summary.weight_time,
            weight_cost: summary.weight_cost,
            weight_home: summary.weight_home,
            budget_monthly_wan: summary.budget_monthly_wan,
            settings: summary.settings,
            last_opened_at: summary.last_opened_at,
          },
    );
  }, []);

  // "지금 측정": 출근 슬롯 밖 시각의 1회 측정(참고값). 끝나면 노트·통계를 다시 읽는다.
  const measureNow = useCallback(async () => {
    setMeasuring(true);
    setError(null);
    try {
      setMeasureResult(await homeApi.measureNow(noteId));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "지금 측정 실패");
    } finally {
      setMeasuring(false);
    }
  }, [load, noteId]);

  return {
    note,
    stats,
    loading,
    error,
    clearError,
    measuring,
    measureResult,
    measureNow,
    addDestination,
    patchDestination,
    deleteDestination,
    addCandidate,
    patchCandidate,
    deleteCandidate,
    applySavedSettings,
  };
}
