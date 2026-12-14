// 기준(평점 가중치·예산·전환율) 조정 값. 화면 입력 ↔ 저장 값 ↔ 점수 입력을 서로 바꾼다.
import type { LegStat, NoteDetail, NotePatchInput } from "../types";
import type { ScoreInput } from "./score";

// 전월세 전환율 기본값(연 %). 기존 계산기의 법정 상한 기본값과 같다.
export const DEFAULT_CONVERSION_RATE = 4.5;
export const WEIGHT_MIN = 0;
export const WEIGHT_MAX = 1;
export const WEIGHT_STEP = 0.1;
export const CONVERSION_RATE_MAX = 30;
export const CONVERSION_RATE_STEP = 0.1;

export interface AdjustmentValues {
  weightTime: number;
  weightCost: number;
  weightHome: number;
  // 월 총비용 예산(만원). 없으면 null
  budgetMonthlyWan: number | null;
  // 전월세 전환율(연 %)
  conversionRate: number;
}

export function adjustmentFromNote(note: NoteDetail): AdjustmentValues {
  return {
    weightTime: note.weight_time,
    weightCost: note.weight_cost,
    weightHome: note.weight_home,
    budgetMonthlyWan: note.budget_monthly_wan,
    conversionRate: note.settings?.conversion_rate ?? DEFAULT_CONVERSION_RATE,
  };
}

// 저장 요청 본문. 바뀐 값만 담고 전환율은 settings.conversion_rate 로 보낸다(다른 설정은 건드리지 않는다).
export function notePatchFrom(current: AdjustmentValues, saved: AdjustmentValues): NotePatchInput {
  const patch: NotePatchInput = {};
  if (current.weightTime !== saved.weightTime) patch.weight_time = current.weightTime;
  if (current.weightCost !== saved.weightCost) patch.weight_cost = current.weightCost;
  if (current.weightHome !== saved.weightHome) patch.weight_home = current.weightHome;
  if (current.budgetMonthlyWan !== saved.budgetMonthlyWan) {
    patch.budget_monthly_wan = current.budgetMonthlyWan;
  }
  if (current.conversionRate !== saved.conversionRate) {
    patch.settings = { conversion_rate: current.conversionRate };
  }
  return patch;
}

// 예산(만원): 빈칸이면 null(예산 없음), 양의 정수면 그 값, 그 밖에는 undefined(아직 입력 중이라 저장하지 않는다).
export function parseBudgetWan(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return value > 0 ? value : undefined;
}

// 전환율(연 %): 0~30 사이의 숫자를 소수 첫째 자리까지. 빈칸·범위 밖·숫자가 아니면 undefined.
export function parseConversionRate(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (value > CONVERSION_RATE_MAX) return undefined;
  return Math.round(value * 10) / 10;
}

export function scoreInputFrom(note: NoteDetail, legs: LegStat[], values: AdjustmentValues): ScoreInput {
  return {
    destinations: note.destinations,
    candidates: note.candidates,
    legs,
    weightTime: values.weightTime,
    weightCost: values.weightCost,
    weightHome: values.weightHome,
    budgetMonthlyWan: values.budgetMonthlyWan,
    conversionRate: values.conversionRate,
  };
}
