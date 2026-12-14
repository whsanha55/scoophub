// 기준(평점 가중치·예산·전환율·연비·유류비) 조정 값. 화면 입력 ↔ 저장 값 ↔ 점수 입력을 서로 바꾼다.
import type { LegStat, NoteDetail, NotePatchInput, NoteSettingsPatch, NoteSummary } from "../types";
import type { ScoreInput } from "./score";

// 전월세 전환율 기본값(연 %). 기존 계산기의 법정 상한 기본값과 같다.
export const DEFAULT_CONVERSION_RATE = 4.5;
// 자차 연비(km/L)·유류비(원/L) 기본값. 저장하지 않았을 때 자리 표시글로 보인다(자차 비용은 서버가 계산한다).
export const DEFAULT_FUEL_EFFICIENCY = 12;
export const DEFAULT_FUEL_PRICE = 1750;
export const WEIGHT_MIN = 0;
export const WEIGHT_MAX = 1;
export const WEIGHT_STEP = 0.1;
export const CONVERSION_RATE_MAX = 30;

export interface AdjustmentValues {
  weightTime: number;
  weightCost: number;
  weightHome: number;
  // 월 총비용 예산(만원). 없으면 null
  budgetMonthlyWan: number | null;
  // 전월세 전환율(연 %). 저장된 값이 없으면 기본값
  conversionRate: number;
  // 자차 연비(km/L)·유류비(원/L). 저장하지 않았으면 null 이고 기본값을 쓴다
  fuelEfficiency: number | null;
  fuelPrice: number | null;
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
    // 저장하지 않은 연비·유류비는 null 로 두어 칸을 비우고 기본값을 자리 표시글로 보인다(비우면 null 을 보내 기본값으로 되돌린다).
    fuelEfficiency: note.settings?.fuel_efficiency ?? null,
    fuelPrice: note.settings?.fuel_price ?? null,
  };
}

// 저장 요청 본문. 바뀐 값만 담고 설정값(전환율·연비·유류비)은 settings 로 보낸다(다른 설정은 건드리지 않는다).
// 비운 값은 null 을 보낸다 — 서버는 없는 키는 두고 null 은 지운다(예산) 또는 그 키를 기본값으로 되돌린다(settings).
// 처음부터 없던 값을 비워 둔 채로 있으면 값이 같아서 보내지 않는다.
export function notePatchFrom(current: AdjustmentValues, saved: AdjustmentValues): NotePatchInput {
  const patch: NotePatchInput = {};
  if (current.weightTime !== saved.weightTime) patch.weight_time = current.weightTime;
  if (current.weightCost !== saved.weightCost) patch.weight_cost = current.weightCost;
  if (current.weightHome !== saved.weightHome) patch.weight_home = current.weightHome;
  if (current.budgetMonthlyWan !== saved.budgetMonthlyWan) {
    patch.budget_monthly_wan = current.budgetMonthlyWan;
  }
  const settings: NoteSettingsPatch = {};
  if (current.conversionRate !== saved.conversionRate) settings.conversion_rate = current.conversionRate;
  if (current.fuelEfficiency !== saved.fuelEfficiency) settings.fuel_efficiency = current.fuelEfficiency;
  if (current.fuelPrice !== saved.fuelPrice) settings.fuel_price = current.fuelPrice;
  if (Object.keys(settings).length > 0) patch.settings = settings;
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
// invalid 는 아직 숫자가 아닌 글자("4.")나, 비우면 안 되는 칸(allowEmpty false — 전환율)을 비운 글자다.
// 비울 수 있는 칸(예산 등)을 비우면 값 없음(null)으로 올라 저장된 값을 지운다.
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

// 전환율(연 %): 0~30 사이의 숫자를 소수 첫째 자리까지. 빈칸·범위 밖·숫자가 아니면 undefined(이 칸은 비울 수 없다).
export function parseConversionRate(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (value > CONVERSION_RATE_MAX) return undefined;
  return Math.round(value * 10) / 10;
}

// 연비(km/L): 빈칸이면 null(기본값), 0보다 큰 숫자를 소수 첫째 자리까지, 그 밖에는 undefined.
export function parseFuelEfficiency(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined;
  const value = Math.round(Number(trimmed) * 10) / 10;
  return value > 0 ? value : undefined;
}

// 유류비(원/L): 빈칸이면 null(기본값), 양의 정수면 그 값, 그 밖에는 undefined.
export function parseFuelPrice(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return value > 0 ? value : undefined;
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
