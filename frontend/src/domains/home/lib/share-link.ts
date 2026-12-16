// 입력 링크: 핀·목적지·조건을 URL 해시(#s=…)에 담아 다른 기기로 옮긴다. 이력은 브라우저(localStorage)에만 있어서(ADR-0006 3번)
// 기기 사이로 넘어가지 않는데, 서버에 저장하지 않기로 했으니 URL이 가장 가벼운 통로다.
// 인코딩·디코딩은 순수 함수다. 주소 읽기·지우기와 클립보드 복사는 화면 컴포넌트가 한다.
import { isInKorea } from "./kakao-map";
import { MAX_POINTS, POINT_NAME_MAX_LENGTH } from "./forms";
import { DEFAULT_CONDITIONS } from "./timetable";
import type { Conditions, RankAxis, SortKey } from "./timetable";
import type { HistoryEntry, HistoryPoint } from "./history";

// 해시의 앞부분(s 는 state). # 는 location.hash 에 붙어 오므로 인코딩 결과에는 넣지 않는다.
export const SHARE_HASH_PREFIX = "s=";
// 인코딩 결과(# 제외)의 최대 길이. 넘으면 만들지 않는다 — 브라우저·메신저가 긴 주소를 자르는 일을 막는다.
export const SHARE_HASH_MAX_LENGTH = 2000;
// 좌표 소수 자릿수(약 1m). 카카오 좌표의 쓸모 있는 자릿수만 남겨 해시를 짧게 한다.
const COORDINATE_DIGITS = 5;

// 링크에 담을 입력. 이력 한 건(HistoryEntry)에서 저장 시각을 뺀 모양이라, 부른 뒤에는 이력에 그대로 쌓인다.
export type SharedState = Omit<HistoryEntry, "savedAt">;

// 해시 본문의 점 하나: [이름, 위도, 경도, 주소?]. 키를 쓰지 않아 길이가 가장 짧다.
type WirePoint = [string, number, number] | [string, number, number, string];

// 해시 본문. c 는 기본값과 다른 조건 키만 담는다.
interface WireState {
  p: WirePoint[];
  d: WirePoint[];
  c: Record<string, unknown>;
}

const roundCoordinate = (value: number): number => Number(value.toFixed(COORDINATE_DIGITS));

function encodePoint(point: HistoryPoint): WirePoint {
  const name = point.name;
  const lat = roundCoordinate(point.lat);
  const lng = roundCoordinate(point.lng);
  return typeof point.label === "string" ? [name, lat, lng, point.label] : [name, lat, lng];
}

// 기본값·null(걸지 않음)인 키는 빼고, 다른 키만 이름 그대로 담는다(읽는 쪽은 Conditions 모양으로 검증한다).
function encodeConditions(conditions: Conditions): Record<string, unknown> {
  const wire: Record<string, unknown> = {};
  if (conditions.axis !== DEFAULT_CONDITIONS.axis) wire.axis = conditions.axis;
  for (const key of ["allWithin", "targetIndex", "targetWithin", "diffWithin", "maxTransfers"] as const) {
    if (conditions[key] !== null) wire[key] = conditions[key];
  }
  if (conditions.sortBy !== DEFAULT_CONDITIONS.sortBy) wire.sortBy = conditions.sortBy;
  return wire;
}

// 인코딩한 해시 본문("s=…"). 최대 길이를 넘거나 디코더가 받지 않는 입력이면 null.
export function encodeShareState(state: SharedState): string | null {
  const wire: WireState = {
    p: state.pins.map(encodePoint),
    d: state.destinations.map(encodePoint),
    c: encodeConditions(state.conditions),
  };
  const encoded = SHARE_HASH_PREFIX + encodeURIComponent(JSON.stringify(wire));
  if (encoded.length > SHARE_HASH_MAX_LENGTH) return null;
  // 디코더가 거부하는 링크는 만들지 않는다 — 만들면 보내는 쪽은 복사했다 믿고 받는 쪽은 조용히 무시한다.
  // 옛 이력의 50자 넘는 이름, 검색으로 고른 한국 밖 좌표가 그렇다. 두 규칙을 따로 두면 어긋나므로 돌려 읽어 확인한다.
  return decodeShareState(`#${encoded}`) === null ? null : encoded;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

// 이름은 시간표 API 와 같은 규칙(비지 않음, 50자 이하)으로 받는다 — 링크의 입력으로 계산할 수 있어야 하기 때문이다.
const isName = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= POINT_NAME_MAX_LENGTH;

function parsePoint(value: unknown): HistoryPoint | null {
  if (!Array.isArray(value) || value.length < 3 || value.length > 4) return null;
  const [name, lat, lng, label] = value;
  if (!isName(name) || !isFiniteNumber(lat) || !isFiniteNumber(lng) || !isInKorea(lat, lng)) return null;
  if (value.length === 4 && typeof label !== "string") return null;
  return typeof label === "string" ? { name, lat, lng, label } : { name, lat, lng };
}

function parsePoints(value: unknown): HistoryPoint[] | null {
  if (!Array.isArray(value) || value.length > MAX_POINTS) return null;
  const points = value.map(parsePoint);
  return points.every((point): point is HistoryPoint => point !== null) ? points : null;
}

const AXES: readonly RankAxis[] = ["pins", "destinations"];
const SORT_KEYS: readonly SortKey[] = ["max", "avg", "sum", "diff"];
// 걸리지 않은(null) 숫자 조건에 쓰는 키. 값이 있으면 0 이상의 유한수여야 한다.
const LIMIT_KEYS = ["allWithin", "targetWithin", "diffWithin", "maxTransfers"] as const;

// 조건은 엄격하게 읽는다: 키가 없으면 기본값, 모르는 키는 무시하고, 모양이 다른 값이 하나라도 있으면 전체를 받지 않는다.
// 이력 읽기(history.ts)는 읽을 수 없는 키만 기본값으로 두지만, 링크는 우리가 만든 것이 아니면 받지 않는다.
function parseConditions(value: unknown): Conditions | null {
  if (!isRecord(value)) return null;
  const conditions: Conditions = { ...DEFAULT_CONDITIONS };
  if ("axis" in value) {
    const axis = AXES.find((candidate) => candidate === value.axis);
    if (axis === undefined) return null;
    conditions.axis = axis;
  }
  if ("sortBy" in value) {
    const sortBy = SORT_KEYS.find((candidate) => candidate === value.sortBy);
    if (sortBy === undefined) return null;
    conditions.sortBy = sortBy;
  }
  for (const key of LIMIT_KEYS) {
    if (!(key in value) || value[key] === null) continue;
    const limit = value[key];
    if (!isFiniteNumber(limit) || limit < 0) return null;
    conditions[key] = limit;
  }
  if (value.targetIndex !== undefined && value.targetIndex !== null) {
    const index = value.targetIndex;
    if (!isFiniteNumber(index) || !Number.isInteger(index) || index < 0) return null;
    conditions.targetIndex = index;
  }
  return conditions;
}

// 주소 해시("#s=…" — "#" 없이 와도 읽는다)를 입력으로 되돌린다. 못 믿을 값이 하나라도 있으면 null: 앞부분이 다르거나
// JSON 이 아니거나, 핀·목적지·조건의 모양이 다르거나(개수 10개 초과, 이름·좌표 없음, 한국 밖), 조건 값이 어긋난 경우.
export function decodeShareState(hash: string): SharedState | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw.startsWith(SHARE_HASH_PREFIX)) return null;
  let wire: unknown;
  try {
    wire = JSON.parse(decodeURIComponent(raw.slice(SHARE_HASH_PREFIX.length)));
  } catch {
    return null;
  }
  if (!isRecord(wire)) return null;
  const pins = parsePoints(wire.p);
  const destinations = parsePoints(wire.d);
  const conditions = parseConditions(wire.c);
  if (pins === null || destinations === null || conditions === null) return null;
  return { pins, destinations, conditions };
}
