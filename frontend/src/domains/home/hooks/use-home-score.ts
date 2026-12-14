"use client";

import { useMemo } from "react";
import { scoreInputFrom } from "../lib/adjust";
import type { AdjustmentValues } from "../lib/adjust";
import { scoreCandidates } from "../lib/score";
import type { ScoreResult } from "../lib/score";
import type { LegStat, NoteDetail } from "../types";

// 조정 값이 바뀌면 저장된 통상 시간으로 바로 재점수한다(외부 호출 없음).
export function useHomeScore(
  note: NoteDetail | null,
  stats: LegStat[],
  values: AdjustmentValues | null,
): ScoreResult | null {
  return useMemo(
    () => (note === null || values === null ? null : scoreCandidates(scoreInputFrom(note, stats, values))),
    [note, stats, values],
  );
}
