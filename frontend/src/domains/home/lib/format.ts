// 사는곳 비교 표시 규칙. 서버 값·집계 값을 화면 글자로 바꾼다.
import { DEFAULT_CONDITIONS, SORT_LABELS } from "./timetable";
import type { Conditions, RankAxis } from "./timetable";
import type { Access, AccessMethod, TimetableCell, TimetablePoint } from "../types";

const ACCESS_METHOD_LABELS: Record<AccessMethod, string> = {
  WALK: "도보",
  TRANSIT: "대중교통",
  ESTIMATE: "추정",
};

// 순위 축과 그 반대쪽 축(특정 대상이 속한 축)의 이름. 조건 패널의 단추·글자와 같은 말을 쓴다.
const AXIS_WORDS: Record<RankAxis, { ranked: string; other: string }> = {
  pins: { ranked: "핀 순위", other: "목적지" },
  destinations: { ranked: "목적지 순위", other: "핀" },
};

// 이력 저장 시각은 KST 로 보인다.
const KST = "Asia/Seoul";
const KST_DATE_TIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: KST,
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const KST_WEEKDAY = new Intl.DateTimeFormat("ko-KR", { timeZone: KST, weekday: "short" });

// 분: 정수면 그대로, 아니면 소수 1자리까지(평균은 소수가 나온다).
export function formatMinutes(minutes: number): string {
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
}

// 집계 값 "40분"·"35.5분"(소수 1자리로 반올림). 이어진 칸이 없으면 "—".
export function formatAggregateMinutes(value: number | null): string {
  return value === null ? "—" : `${formatMinutes(Math.round(value * 10) / 10)}분`;
}

// 직선거리 "420m"·"1.3km" — 1km 미만은 미터, 그 이상은 소수 1자리 km(정수면 소수 자리를 붙이지 않는다).
export function formatDistance(distanceM: number): string {
  if (distanceM < 1000) return `${Math.round(distanceM)}m`;
  const km = distanceM / 1000;
  return `${Number.isInteger(km) ? km : km.toFixed(1)}km`;
}

export function accessMethodLabel(method: AccessMethod): string {
  return ACCESS_METHOD_LABELS[method] ?? method;
}

// 환승 "환승 1회"·"환승 없음". 지하철을 타지 않은 칸(null)은 빈 문자열.
export function transfersLabel(transfers: number | null): string {
  if (transfers === null) return "";
  return transfers === 0 ? "환승 없음" : `환승 ${transfers}회`;
}

// 조건 요약 한 줄: 계산 전(조건 패널이 아직 없을 때) 버튼 위에 보인다. 기본값과 다른 조건만 조건 패널의 말로
// 패널 순서(축 → 거르기 → 정렬)대로 잇고, 모두 기본값이면 null.
// targetName 은 특정 대상(다른 축의 항목)의 이름으로, 입력 목록에서 읽어 넘긴다. 못 읽으면 축의 이름만 쓴다("특정 목적지").
export function conditionsSummary(conditions: Conditions, targetName?: string): string | null {
  const words = AXIS_WORDS[conditions.axis];
  const parts: string[] = [];
  if (conditions.axis !== DEFAULT_CONDITIONS.axis) parts.push(words.ranked);
  if (conditions.allWithin !== null) parts.push(`모두 ${conditions.allWithin}분 이내`);
  // 특정 대상은 대상과 분이 모두 있어야 걸린다(rankItems 의 passes)
  if (conditions.targetIndex !== null && conditions.targetWithin !== null) {
    parts.push(`${targetName ?? `특정 ${words.other}`} ${conditions.targetWithin}분 이내`);
  }
  if (conditions.diffWithin !== null) parts.push(`서로 차이 ${conditions.diffWithin}분 이내`);
  if (conditions.maxTransfers !== null) parts.push(`환승 ${conditions.maxTransfers}회 이하`);
  if (conditions.sortBy !== DEFAULT_CONDITIONS.sortBy) parts.push(`${SORT_LABELS[conditions.sortBy]} 순`);
  return parts.length === 0 ? null : parts.join(" · ");
}

// 경로 한 줄의 접근 구간 이름. 역이 멀어 카카오 대중교통으로 잰 구간은 버스로 본다(추정은 칸의 "추정" 표시가 따로 있다).
function accessStep(access: Access): string {
  return `${access.method === "TRANSIT" ? "버스" : "도보"} ${access.minutes}분`;
}

// 칸의 경로 요약. steps 는 "도보 4분 → 신림 2호선 → 강남 환승 신분당선 → 판교 하차 → 도보 3분",
// summary 는 "도보 7분 · 지하철 41분 · 환승 1회". 같은 역이라 지하철을 타지 않으면 걷기만, 이어지지 않은 칸은 null.
export function routeSummary(cell: TimetableCell): { steps: string; summary: string | null } | null {
  if (cell.minutes === null) return null;
  const { start: pin, end: destination } = cell;
  const first = cell.legs[0];
  const last = cell.legs.at(-1);
  if (first === undefined || last === undefined) return { steps: `도보 ${cell.minutes}분`, summary: null };
  const steps = [
    accessStep(pin),
    `${first.from_station} ${first.line}`,
    ...cell.legs.slice(1).map((leg) => `${leg.from_station} 환승 ${leg.line}`),
    `${last.to_station} 하차`,
    accessStep(destination),
  ];
  const accessLabel = pin.method === "TRANSIT" || destination.method === "TRANSIT" ? "도보·버스" : "도보";
  const summary = [
    `${accessLabel} ${pin.minutes + destination.minutes}분`,
    `지하철 ${cell.subway_minutes}분`,
    transfersLabel(cell.transfers),
  ].join(" · ");
  return { steps: steps.join(" → "), summary };
}

// 카카오맵 대중교통 길찾기 링크. 시간표는 지하철만 보므로 버스까지 넣은 실제 경로를 여기서 확인한다.
// 출발·도착 칸은 "이름,위도,경도"이고, 이름의 쉼표는 encodeURIComponent 가 %2C 로 바꿔 구분자와 섞이지 않는다.
export function kakaoTransitUrl(from: TimetablePoint, to: TimetablePoint): string {
  const stop = (point: TimetablePoint) => `${encodeURIComponent(point.name)},${point.lat},${point.lng}`;
  return `https://map.kakao.com/link/by/traffic/${stop(from)}/${stop(to)}`;
}

// KST 날짜·시각 "12/12 토 11:12". 파싱에 실패하면 빈 문자열.
export function formatKstShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(KST_DATE_TIME.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.month}/${parts.day} ${KST_WEEKDAY.format(date)} ${parts.hour}:${parts.minute}`;
}
