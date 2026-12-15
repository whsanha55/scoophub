// 사는곳 비교 표시 규칙(기획서 4.2·5.7). 서버 값·구간 값을 화면 글자로 바꾼다.
// ±는 구간 통상 시간에만 붙인다.
import type { Confidence, Destination, MeasureNowResult, TravelMode } from "../types";
import type { ValueLeg } from "./legs";

const MODE_LABELS: Record<TravelMode, string> = {
  TRANSIT: "대중교통",
  CAR: "자차",
};

const CONFIDENCE_LABELS: Record<Confidence, string> = {
  STABLE: "안정",
  NORMAL: "보통",
  MEASURING: "측정 중",
};

// 슬롯 판정·측정 시각은 모두 KST 다(기획서 5.7절).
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

// 분: 정수면 그대로, 아니면 소수 1자리까지(짝수 개 표본의 중앙값은 .5일 수 있다).
export function formatMinutes(minutes: number): string {
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
}

// 구간 통상 시간 "22±2분". 오차가 없으면(임시값·예측) ±를 붙이지 않는다.
export function formatLegMinutes(minutes: number, errorMinutes: number | null): string {
  return `${formatMinutes(minutes)}${errorMinutes === null ? "" : `±${Math.round(errorMinutes)}`}분`;
}

// 원 "1,250원". 값이 없으면 "-".
export function formatWon(won: number | null): string {
  return won === null ? "-" : `${Math.round(won).toLocaleString("ko-KR")}원`;
}

// 구간의 편도 요금 "1,250원". 요금을 재지 못한 구간(fare_won null)은 비어 있는 채로 두지 않고 "요금 미측정"으로 알린다.
export function legFareLabel(fareWon: number | null): string {
  return fareWon === null ? "요금 미측정" : formatWon(fareWon);
}

// 거리 "24.2km" — 소수 1자리(정수면 소수 자리를 붙이지 않는다).
export function formatKilometers(distanceM: number): string {
  const km = distanceM / 1000;
  return `${Number.isInteger(km) ? km : km.toFixed(1)}km`;
}

const KAKAO_MAP_HOST = "map.kakao.com";

// "카카오맵으로 열기"에 걸 주소. 서버(카카오 응답)가 준 값은 외부 입력이라 https://map.kakao.com 주소일 때만 걸고,
// 그 밖(다른 호스트·http·포트·스키마 없음·읽을 수 없는 값)은 null 로 걸지 않는다.
export function kakaoMapHref(href: string | null): string | null {
  if (href === null) return null;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== KAKAO_MAP_HOST || url.port !== "") return null;
  return url.href;
}

// 구간의 유효 신뢰도. 서버가 신뢰도를 비워 두면 표본 수로 정한다(10개 이상·4개 이상·그 미만).
function effectiveConfidence(confidence: Confidence | null, sampleCount: number): Confidence {
  return confidence ?? (sampleCount >= 10 ? "STABLE" : sampleCount >= 4 ? "NORMAL" : "MEASURING");
}

// 측정 신뢰도 안내 "안정"·"보통"·"측정 중".
export function confidenceLabel(confidence: Confidence | null, sampleCount: number): string {
  const value = effectiveConfidence(confidence, sampleCount);
  return CONFIDENCE_LABELS[value] ?? value;
}

// 아직 표본이 모자란 구간인가(신뢰도 "측정 중", n < 4).
export function isMeasuring(confidence: Confidence | null, sampleCount: number): boolean {
  return effectiveConfidence(confidence, sampleCount) === "MEASURING";
}

export function modeLabel(mode: TravelMode): string {
  return MODE_LABELS[mode] ?? mode;
}

// KST 날짜·시각 "12/12 토 11:12". 파싱에 실패하면 빈 문자열.
export function formatKstShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(KST_DATE_TIME.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.month}/${parts.day} ${KST_WEEKDAY.format(date)} ${parts.hour}:${parts.minute}`;
}

// 목적지 요약 "회사 A · 판교테크노밸리 · 주4회 · 08:30 도착 · 60분 이내".
export function formatDestinationLine(destination: Destination): string {
  const parts = [destination.name];
  if (destination.place_name !== "" && destination.place_name !== destination.name) {
    parts.push(destination.place_name);
  }
  parts.push(`주${destination.visits_per_week}회`, `${destination.arrive_time} 도착`);
  if (destination.max_minutes !== null) parts.push(`${destination.max_minutes}분 이내`);
  if (destination.mode === "CAR") parts.push(modeLabel("CAR"));
  return parts.join(" · ");
}

// "지금 측정" 결과 "4건 측정, 실패 1건".
export function formatMeasureResult(result: Pick<MeasureNowResult, "succeeded" | "failed">): string {
  return `${result.succeeded}건 측정, 실패 ${result.failed.length}건`;
}

// 표의 구간 칸에 쓸 구간 값의 종류와 시간.
export type LegTimeSource =
  | { kind: "missing" }
  | { kind: "typical"; minutes: number; errorMinutes: number | null }
  | { kind: "temp" | "prediction"; minutes: number };

// 구간 칸 글자. 임시값은 "측정 중(참고값)", 자차는 "예측", 값이 없으면 "미측정".
export function legTimeLabel(leg: LegTimeSource): string {
  switch (leg.kind) {
    case "missing":
      return "미측정";
    case "typical":
      return formatLegMinutes(leg.minutes, leg.errorMinutes);
    case "temp":
      return `측정 중(참고값) ${formatMinutes(leg.minutes)}분`;
    case "prediction":
      return `예측 ${formatMinutes(leg.minutes)}분`;
  }
}

// 임시값 구간의 상세 제목 "측정 중(참고값) 21분 (12/12 토 11:12 · 참고)".
// 측정 시각(temp_measured_at)이 없거나 읽을 수 없으면 괄호를 붙이지 않는다.
export function tempLegLabel(minutes: number, measuredAt: string | null): string {
  const when = measuredAt === null ? "" : formatKstShort(measuredAt);
  return `${legTimeLabel({ kind: "temp", minutes })}${when === "" ? "" : ` (${when} · 참고)`}`;
}

// 구간 경고 글자. 색만으로 알리지 않고 글자로 함께 보인다.
export function legWarnings(
  leg: Pick<ValueLeg, "arrivalOver" | "limitExceeded"> & { destination: Pick<Destination, "max_minutes"> },
): string[] {
  const warnings: string[] = [];
  if (leg.arrivalOver) warnings.push("도착 시각 초과");
  if (leg.limitExceeded && leg.destination.max_minutes !== null) {
    warnings.push(`한계 초과(${leg.destination.max_minutes}분)`);
  }
  return warnings;
}
