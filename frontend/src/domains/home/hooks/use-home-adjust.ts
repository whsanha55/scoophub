"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adjustmentError, adjustmentFromNote, notePatchFrom } from "../lib/adjust";
import type { AdjustmentValues } from "../lib/adjust";
import { homeApi } from "../lib/api";
import type { NoteDetail, NoteSummary } from "../types";

// 슬라이더를 놓은 뒤 이 시간이 지나면 저장한다(끌고 있는 동안 요청을 쌓지 않는다).
const SAVE_DELAY_MS = 600;

// 기준(평점 가중치·예산·전환율) 조정. 바꾸면 바로 로컬 점수에 반영하고, 잠시 뒤 노트에 저장한다.
// 입력 칸은 초안으로만 제어되고 서버 응답이 초안을 덮어쓰지 않아서 저장 중에도 포커스·캐럿이 유지된다.
// 저장 응답에 서버가 실제로 저장한 값이 있어서, 서버가 안 받은 변경(예: null 로 보낸 예산)은 초안을 내려놓을 때
// 노트 값을 따라 원래대로 돌아온다.
export function useHomeAdjust(note: NoteDetail | null, onSaved: (summary: NoteSummary) => void) {
  // null 이면 아직 수정하지 않아 노트 값을 그대로 따른다.
  const [draft, setDraft] = useState<AdjustmentValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 최신 초안·서버에 저장된 값·저장 대기열. 이벤트 처리와 대기열 안에서만 쓴다.
  const latestRef = useRef<AdjustmentValues | null>(null);
  const savedRef = useRef<AdjustmentValues | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const values = draft ?? (note === null ? null : adjustmentFromNote(note));

  // 노트가 바뀌면(처음 불러오기·다른 저장) 서버에 저장된 값을 기준으로 삼는다.
  useEffect(() => {
    if (note === null) return;
    const saved = adjustmentFromNote(note);
    savedRef.current = saved;
    if (draft === null) latestRef.current = saved;
  }, [note, draft]);

  // 저장 대기열에 넣는다. 요청은 한 번에 하나만 보내고, 본문은 보내는 시점의 최신 초안과 저장된 값의 차이로 만든다.
  const flush = useCallback(() => {
    queueRef.current = queueRef.current.then(async () => {
      const latest = latestRef.current;
      const saved = savedRef.current;
      if (note === null || latest === null || saved === null) return;
      // 서버가 거절할 기준(가중치 합 0)은 보내지 않고 바로 알린다.
      const problem = adjustmentError(latest);
      if (problem !== null) {
        setError(problem);
        return;
      }
      const patch = notePatchFrom(latest, saved);
      if (Object.keys(patch).length === 0) return;
      setSaving(true);
      try {
        const summary = await homeApi.patchNote(note.id, patch);
        savedRef.current = adjustmentFromNote(summary);
        // 보내는 동안 더 바뀌지 않았으면 노트 값을 다시 따른다.
        if (latestRef.current === latest) setDraft(null);
        onSaved(summary);
      } catch (err) {
        setError(err instanceof Error ? err.message : "기준 저장 실패");
      } finally {
        setSaving(false);
      }
    });
  }, [note, onSaved]);

  const change = useCallback(
    (patch: Partial<AdjustmentValues>) => {
      const base = latestRef.current;
      if (base === null) return;
      const next = { ...base, ...patch };
      latestRef.current = next;
      setDraft(next);
      setError(null);
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        flush();
      }, SAVE_DELAY_MS);
    },
    [flush],
  );

  // 노트 화면을 떠날 때 저장 대기 중인 변경이 있으면 바로 보낸다(타이머는 취소돼도 값은 남는다).
  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = null;
      void flush();
    },
    [flush],
  );

  return { values, change, saving, error };
}
