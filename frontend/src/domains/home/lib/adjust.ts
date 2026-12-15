// 자차 기준(연비·유류비) 조정 값. 화면 입력 ↔ 저장 값을 서로 바꾼다.
import type { NotePatchInput, NoteSettingsPatch, NoteSummary } from "../types";

// 자차 연비(km/L)·유류비(원/L) 기본값. 저장하지 않았을 때 자리 표시글로 보인다(자차 비용은 서버가 계산한다).
export const DEFAULT_FUEL_EFFICIENCY = 12;
export const DEFAULT_FUEL_PRICE = 1750;

export interface AdjustmentValues {
  // 자차 연비(km/L)·유류비(원/L). 저장하지 않았으면 null 이고 기본값을 쓴다
  fuelEfficiency: number | null;
  fuelPrice: number | null;
}

// 노트 상태(NoteDetail)와 저장 응답(NoteSummary) 둘 다 들어온다.
export function adjustmentFromNote(note: Pick<NoteSummary, "settings">): AdjustmentValues {
  return {
    // 저장하지 않은 연비·유류비는 null 로 두어 칸을 비우고 기본값을 자리 표시글로 보인다(비우면 null 을 보내 기본값으로 되돌린다).
    fuelEfficiency: note.settings?.fuel_efficiency ?? null,
    fuelPrice: note.settings?.fuel_price ?? null,
  };
}

// 저장 요청 본문. 바뀐 값만 settings 로 보낸다(다른 설정은 건드리지 않는다).
// 비운 값은 null 을 보내 그 키를 기본값으로 되돌린다. 처음부터 없던 값을 비워 둔 채로 있으면 값이 같아서 보내지 않는다.
export function notePatchFrom(current: AdjustmentValues, saved: AdjustmentValues): NotePatchInput {
  const settings: NoteSettingsPatch = {};
  if (current.fuelEfficiency !== saved.fuelEfficiency) settings.fuel_efficiency = current.fuelEfficiency;
  if (current.fuelPrice !== saved.fuelPrice) settings.fuel_price = current.fuelPrice;
  return Object.keys(settings).length > 0 ? { settings } : {};
}

// 숫자 입력 칸의 입력 중인 글자와, 그 글자가 되었을 때의 값.
export interface NumberDraft {
  text: string;
  value: number | null;
}

// 숫자 입력 칸에 보일 글자. 입력 중인 글자는 그 글자가 뜻하는 값이 그대로인 동안만 보인다(저장 중에 캐럿이 안 튄다).
// 값이 달라지면 — 저장 응답으로 서버에 남은 다른 값이 돌아오면 — 글자를 내려놓고 그 값을 보여 준다.
// invalid 는 아직 숫자가 아닌 글자("4.")다. 칸을 비우면 값 없음(null)으로 올라 저장된 값을 지운다.
export function numberFieldText(
  draft: NumberDraft | null,
  value: number | null,
  parse: (text: string) => number | null | undefined,
): { text: string; invalid: boolean } {
  const saved = { text: value === null ? "" : String(value), invalid: false };
  if (draft === null) return saved;
  const parsed = parse(draft.text);
  const invalid = parsed === undefined;
  // 무효인 글자는 그 사이에 값이 안 바뀌었으면 그대로 두고, 그 밖에는 글자가 뜻하는 값이 지금 값과 같아야 한다.
  const current = invalid ? draft.value === value : parsed === value;
  if (!current) return saved;
  return { text: draft.text, invalid };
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
