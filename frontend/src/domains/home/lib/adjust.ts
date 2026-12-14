// 기준(평점 가중치·예산·전환율) 조정 값. 화면 입력 ↔ 저장 값 ↔ 점수 입력을 서로 바꾼다.
import type { LegStat, NoteDetail, NotePatchInput, NoteSummary } from "../types";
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

// 노트의 기준값. 노트 상태(NoteDetail)와 저장 응답(NoteSummary) 둘 다 들어온다.
type NoteCriteria = Pick<
  NoteSummary,
  "weight_time" | "weight_cost" | "weight_home" | "budget_monthly_wan" | "settings"
>;

export function adjustmentFromNote(note: NoteCriteria): AdjustmentValues {
  return {
    weightTime: note.weight_time,
    weightCost: note.weight_cost,
    weightHome: note.weight_home,
    budgetMonthlyWan: note.budget_monthly_wan,
    conversionRate: note.settings?.conversion_rate ?? DEFAULT_CONVERSION_RATE,
  };
}

// 저장 요청 본문. 바뀐 값만 담고 전환율은 settings.conversion_rate 로 보낸다(다른 설정은 건드리지 않는다).
// null 은 보내지 않는다 — 서버가 null 을 "변경 없음"으로 받아서, 저장된 예산은 비울 수 없다(화면도 막는다).
export function notePatchFrom(current: AdjustmentValues, saved: AdjustmentValues): NotePatchInput {
  const patch: NotePatchInput = {};
  if (current.weightTime !== saved.weightTime) patch.weight_time = current.weightTime;
  if (current.weightCost !== saved.weightCost) patch.weight_cost = current.weightCost;
  if (current.weightHome !== saved.weightHome) patch.weight_home = current.weightHome;
  if (current.budgetMonthlyWan !== null && current.budgetMonthlyWan !== saved.budgetMonthlyWan) {
    patch.budget_monthly_wan = current.budgetMonthlyWan;
  }
  if (current.conversionRate !== saved.conversionRate) {
    patch.settings = { conversion_rate: current.conversionRate };
  }
  return patch;
}

// 저장하기 전에 막을 기준. 가중치의 합이 0이면 서버가 거절한다(400 "가중치의 합은 0보다 커야 합니다").
export function adjustmentError(values: AdjustmentValues): string | null {
  if (values.weightTime + values.weightCost + values.weightHome <= 0) return "가중치의 합은 0보다 커야 합니다";
  return null;
}

// 숫자 입력 칸의 입력 중인 글자와, 그 글자가 되었을 때의 값.
export interface NumberDraft {
  text: string;
  value: number | null;
}

// 숫자 입력 칸에 보일 글자. 입력 중인 글자는 그 글자가 뜻하는 값이 그대로인 동안만 보인다(저장 중에 캐럿이 안 튄다).
// 값이 달라지면 — 저장 응답으로 서버에 남은 다른 값이 돌아오면 — 글자를 내려놓고 그 값을 보여 준다.
// invalid 는 아직 숫자가 아닌 글자("4.")나, 비우면 안 되는 칸(allowEmpty false — 저장된 예산)을 비운 글자다.
export function numberFieldText(
  draft: NumberDraft | null,
  value: number | null,
  parse: (text: string) => number | null | undefined,
  allowEmpty = true,
): { text: string; invalid: boolean } {
  const saved = { text: value === null ? "" : String(value), invalid: false };
  if (draft === null) return saved;
  const parsed = parse(draft.text);
  const invalid = parsed === undefined || (parsed === null && !allowEmpty);
  // 무효인 글자는 그 사이에 값이 안 바뀌었으면 그대로 두고, 그 밖에는 글자가 뜻하는 값이 지금 값과 같아야 한다.
  const current = invalid ? draft.value === value : parsed === value;
  if (!current) return saved;
  return { text: draft.text, invalid };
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
