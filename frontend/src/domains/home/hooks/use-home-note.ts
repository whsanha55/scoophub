"use client";

import { useCallback, useEffect, useState } from "react";
import { homeApi } from "../lib/api";
import type {
  CandidateInput,
  CandidatePatch,
  DestinationInput,
  DestinationPatch,
  LegStat,
  MeasureNowResult,
  NoteDetail,
} from "../types";

// 노트와 구간 통계를 함께 읽는다. 점수는 저장된 통상 시간으로 바로 나온다(지도 API 호출 없음).
function fetchNoteWithStats(noteId: number): Promise<{ note: NoteDetail; stats: LegStat[] }> {
  return Promise.all([homeApi.getNote(noteId), homeApi.getStats(noteId)]).then(([note, stats]) => ({
    note,
    stats,
  }));
}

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
      fetchNoteWithStats(noteId).then(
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

  // 후보지·목적지가 바뀌면 서버가 참고값을 만들므로 구간 통계만 다시 읽는다.
  const refreshStats = useCallback(async () => {
    try {
      setStats(await homeApi.getStats(noteId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "구간 통계 조회 실패");
    }
  }, [noteId]);

  // 다른 동작을 시작할 때 지난 오류 메시지를 지운다(입력 창을 열 때 같이 쓴다).
  const clearError = useCallback(() => setError(null), []);

  // 변형: 서버가 돌려 주는 노트 상태로 갈아끼우고 구간 통계를 다시 읽는다. 성공하면 true.
  const mutate = useCallback(
    async (action: () => Promise<NoteDetail>): Promise<boolean> => {
      setError(null);
      try {
        setNote(await action());
        void refreshStats();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "저장 실패");
        return false;
      }
    },
    [refreshStats],
  );

  const addDestination = useCallback(
    (input: DestinationInput) => mutate(() => homeApi.addDestination(noteId, input)),
    [mutate, noteId],
  );
  const patchDestination = useCallback(
    (destinationId: number, patch: DestinationPatch) =>
      mutate(() => homeApi.patchDestination(noteId, destinationId, patch)),
    [mutate, noteId],
  );
  const deleteDestination = useCallback(
    (destinationId: number) => mutate(() => homeApi.deleteDestination(noteId, destinationId)),
    [mutate, noteId],
  );
  const addCandidate = useCallback(
    (input: CandidateInput) => mutate(() => homeApi.addCandidate(noteId, input)),
    [mutate, noteId],
  );
  const patchCandidate = useCallback(
    (candidateId: number, patch: CandidatePatch) =>
      mutate(() => homeApi.patchCandidate(noteId, candidateId, patch)),
    [mutate, noteId],
  );
  const deleteCandidate = useCallback(
    (candidateId: number) => mutate(() => homeApi.deleteCandidate(noteId, candidateId)),
    [mutate, noteId],
  );

  // 기준(가중치·예산·전환율) 저장 응답. 그 사이에 바뀌었을 수 있는 목적지·후보지 목록은 덮어쓰지 않는다.
  const applySavedSettings = useCallback((detail: NoteDetail) => {
    setNote((prev) =>
      prev === null
        ? prev
        : {
            ...prev,
            weight_time: detail.weight_time,
            weight_cost: detail.weight_cost,
            weight_home: detail.weight_home,
            budget_monthly_wan: detail.budget_monthly_wan,
            settings: detail.settings,
            updated_at: detail.updated_at,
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
