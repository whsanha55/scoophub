"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { homeApi } from "../lib/api";
import { RequestSequence } from "../lib/request-sequence";
import {
  STATS_REREAD_DELAYS_MS,
  affectsStats,
  candidatePatchRemeasures,
  destinationPatchRemeasures,
} from "../lib/stats-refresh";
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
  // 비동기 측정 뒤 통계를 다시 읽기로 했다 — 첫 다시 읽기가 끝나기 전까지 "측정 갱신 중"으로 보인다.
  const [refreshingStats, setRefreshingStats] = useState(false);
  // 요청 번호. 응답은 자기 번호가 최신일 때만 상태에 넣는다(lib/request-sequence) — 늦게 도착한 옛 응답이
  // 새 값을 덮어쓰지 않게 한다.
  const noteRequests = useState(() => new RequestSequence())[0];
  const statsRequests = useState(() => new RequestSequence())[0];
  // 통계 다시 읽기 타이머와 그 일정 번호.
  const rereadTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const rereadSeqRef = useRef(0);

  // 결과가 오면 상태에 넣는다(실패해도 거절하지 않고 오류 메시지를 남긴다). 노트 읽기가 시작된 뒤 통계 다시 읽기가
  // 더 나중에 시작됐으면 응답의 통계는 넣지 않는다(더 이전 값일 수 있다).
  const load = useCallback(() => {
    const noteRequest = noteRequests.next();
    const statsRequest = statsRequests.next();
    return homeApi.getNote(noteId).then(
      (result) => {
        if (!noteRequests.isCurrent(noteRequest)) return;
        setNote(result.note);
        setError(null);
        if (statsRequests.isCurrent(statsRequest)) setStats(result.stats);
      },
      (err: unknown) => {
        if (!noteRequests.isCurrent(noteRequest)) return;
        setError(errorMessage(err, "비교 노트 조회 실패"));
      },
    );
  }, [noteId, noteRequests, statsRequests]);

  // 로딩 표시는 처음 성공·실패까지만 켜 둔다(노트가 바뀌면 화면을 새로 띄워 loading 도 true 로 시작한다).
  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  // 목적지·후보지가 바뀌면 구간 통계만 다시 읽는다. 마지막에 시작한 읽기의 결과만 남긴다.
  const refreshStats = useCallback(async () => {
    const request = statsRequests.next();
    try {
      const found = await homeApi.getStats(noteId);
      if (statsRequests.isCurrent(request)) setStats(found);
    } catch (err) {
      if (statsRequests.isCurrent(request)) setError(errorMessage(err, "구간 통계 조회 실패"));
    }
  }, [noteId, statsRequests]);

  const clearReread = useCallback(() => {
    for (const timer of rereadTimersRef.current) clearTimeout(timer);
    rereadTimersRef.current = [];
  }, []);

  // 응답 뒤에 서버가 비동기로 다시 재는 변경(추가·위치·수단) 뒤에 부른다: 3초·10초 뒤 통계를 다시 읽는다.
  // 일정이 다시 잡히면 앞선 타이머는 지우고, 마지막 일정의 첫 다시 읽기가 끝나면(실패해도) 갱신 안내를 내린다.
  const rereadStatsLater = useCallback(() => {
    clearReread();
    const seq = ++rereadSeqRef.current;
    setRefreshingStats(true);
    rereadTimersRef.current = STATS_REREAD_DELAYS_MS.map((delay, index) =>
      setTimeout(
        () =>
          void refreshStats().finally(() => {
            if (index === 0 && seq === rereadSeqRef.current) setRefreshingStats(false);
          }),
        delay,
      ),
    );
  }, [clearReread, refreshStats]);

  // 노트 화면을 떠날 때(노트 바꿈·이동) 남은 타이머를 지운다.
  useEffect(() => clearReread, [clearReread]);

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
        // 새 목적지의 구간은 응답 뒤에 서버가 잰다(대중교통 "지금 측정"·자차 예측).
        rereadStatsLater();
      }, true),
    [mutate, noteId, rereadStatsLater],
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
        // 위치·수단이 바뀌면 응답 뒤에 서버가 그 구간을 다시 잰다.
        if (destinationPatchRemeasures(patch)) rereadStatsLater();
      }, true),
    [mutate, noteId, rereadStatsLater],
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
        // 새 후보지의 구간도 응답 뒤에 서버가 잰다.
        rereadStatsLater();
      }, true),
    [mutate, noteId, rereadStatsLater],
  );
  const patchCandidate = useCallback(
    (candidateId: number, patch: CandidatePatch) =>
      mutate(async () => {
        const saved = await homeApi.patchCandidate(noteId, candidateId, patch);
        setNote((prev) =>
          prev === null ? prev : { ...prev, candidates: prev.candidates.map((c) => (c.id === saved.id ? saved : c)) },
        );
        // 위치가 바뀌면 응답 뒤에 서버가 그 구간을 다시 잰다.
        if (candidatePatchRemeasures(patch)) rereadStatsLater();
      }, affectsStats(patch)),
    [mutate, noteId, rereadStatsLater],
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

  // "지금 측정": 출근 슬롯 밖 시각의 1회 측정(참고값). 끝나면 노트·통계를 다시 읽는다. 자차 예측이 응답 뒤에
  // 갱신될 수 있어 잠시 뒤 통계를 한 번 더 읽는다.
  const measureNow = useCallback(async () => {
    setMeasuring(true);
    setError(null);
    try {
      setMeasureResult(await homeApi.measureNow(noteId));
      await load();
      rereadStatsLater();
    } catch (err) {
      setError(err instanceof Error ? err.message : "지금 측정 실패");
    } finally {
      setMeasuring(false);
    }
  }, [load, noteId, rereadStatsLater]);

  return {
    note,
    stats,
    loading,
    error,
    clearError,
    measuring,
    measureResult,
    refreshingStats,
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
