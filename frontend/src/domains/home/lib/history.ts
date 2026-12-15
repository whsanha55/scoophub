// 시간표 입력 이력(localStorage). "이동 시간 계산"을 누를 때마다 입력(핀·목적지)과 조건을 한 건씩 맨 앞에 쌓는다.
// 시간표 응답은 저장하지 않는다 — 카카오 실측값이 들어 있고, 다시 불러도 쿼터 부담이 작다.
import type { TimetablePoint } from "../types";
import { DEFAULT_CONDITIONS } from "./timetable";
import type { Conditions, RankAxis, SortKey } from "./timetable";

export const HISTORY_STORAGE_KEY = "scoophub.home.timetable-history";
// 저장 모양의 판. 모양을 바꾸면 올리고, 판이 다른 값은 읽지 않는다(빈 이력으로 시작한다).
export const HISTORY_VERSION = 1;
export const HISTORY_LIMIT = 30;

// 이력의 점. label 은 화면에 보이던 글자(주소나 장소 이름)다. label 을 넣기 전에 쌓인 이력에는 없다.
export interface HistoryPoint extends TimetablePoint {
  label?: string;
}

export interface HistoryEntry {
  // ISO-8601
  savedAt: string;
  pins: HistoryPoint[];
  destinations: HistoryPoint[];
  conditions: Conditions;
}

export interface StoredHistory {
  version: number;
  entries: HistoryEntry[];
}

// 새 이력을 맨 앞에 넣고 최근 HISTORY_LIMIT 건만 남긴다(오래된 것부터 버린다).
export function appendHistory(entries: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...entries].slice(0, HISTORY_LIMIT);
}

export function storedHistory(entries: HistoryEntry[]): StoredHistory {
  return { version: HISTORY_VERSION, entries };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function parsePoint(value: unknown): HistoryPoint | null {
  if (!isRecord(value)) return null;
  const { name, lat, lng, label } = value;
  if (typeof name !== "string" || !isFiniteNumber(lat) || !isFiniteNumber(lng)) return null;
  return typeof label === "string" ? { name, lat, lng, label } : { name, lat, lng };
}

function parsePoints(value: unknown): HistoryPoint[] | null {
  if (!Array.isArray(value)) return null;
  const points = value.map(parsePoint);
  return points.every((point): point is HistoryPoint => point !== null) ? points : null;
}

const optionalNumber = (value: unknown): number | null => (isFiniteNumber(value) && value >= 0 ? value : null);

const AXES: readonly RankAxis[] = ["pins", "destinations"];
const SORT_KEYS: readonly SortKey[] = ["max", "avg", "sum", "diff"];

// 조건은 키마다 따로 읽는다. 읽을 수 없는 키는 기본값(걸지 않음)으로 둔다 — 입력만이라도 되살리게.
function parseConditions(value: unknown): Conditions {
  if (!isRecord(value)) return DEFAULT_CONDITIONS;
  const axis = AXES.find((candidate) => candidate === value.axis) ?? DEFAULT_CONDITIONS.axis;
  const sortBy = SORT_KEYS.find((candidate) => candidate === value.sortBy) ?? DEFAULT_CONDITIONS.sortBy;
  const targetIndex = optionalNumber(value.targetIndex);
  return {
    axis,
    allWithin: optionalNumber(value.allWithin),
    targetIndex: targetIndex !== null && Number.isInteger(targetIndex) ? targetIndex : null,
    targetWithin: optionalNumber(value.targetWithin),
    diffWithin: optionalNumber(value.diffWithin),
    maxTransfers: optionalNumber(value.maxTransfers),
    sortBy,
  };
}

function parseEntry(value: unknown): HistoryEntry | null {
  if (!isRecord(value) || typeof value.savedAt !== "string") return null;
  const pins = parsePoints(value.pins);
  const destinations = parsePoints(value.destinations);
  if (pins === null || destinations === null) return null;
  return { savedAt: value.savedAt, pins, destinations, conditions: parseConditions(value.conditions) };
}

// localStorage 에서 읽은 값(다른 판·손으로 고친 값일 수 있다)을 이력으로 읽는다. 판이 다르면 빈 이력이고,
// 읽을 수 없는 항목은 건너뛴다.
export function parseHistory(value: unknown): HistoryEntry[] {
  if (!isRecord(value) || value.version !== HISTORY_VERSION || !Array.isArray(value.entries)) return [];
  return value.entries.flatMap((entry) => {
    const parsed = parseEntry(entry);
    return parsed === null ? [] : [parsed];
  });
}
