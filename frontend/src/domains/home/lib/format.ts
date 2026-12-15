// 사는곳 비교 표시 규칙. 서버 값·집계 값을 화면 글자로 바꾼다.
import type { AccessMethod } from "../types";

const ACCESS_METHOD_LABELS: Record<AccessMethod, string> = {
  WALK: "도보",
  TRANSIT: "대중교통",
  ESTIMATE: "추정",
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

// KST 날짜·시각 "12/12 토 11:12". 파싱에 실패하면 빈 문자열.
export function formatKstShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(KST_DATE_TIME.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.month}/${parts.day} ${KST_WEEKDAY.format(date)} ${parts.hour}:${parts.minute}`;
}
