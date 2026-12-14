// 사는곳 비교 표시 규칙(기획서 4.2·5.7). 서버 값·점수 결과를 화면 글자로 바꾼다.
// ±는 구간 통상 시간과 하루 왕복에만 붙이고 평점에는 붙이지 않는다.
import type { Candidate, CandidateKind, Confidence, Destination, MeasureNowResult, TravelMode } from "../types";
import { WON_PER_WAN } from "./score";
import type { HeldCandidate, ScoredCandidate, ValueLeg } from "./score";

const KIND_LABELS: Record<CandidateKind, string> = {
  APARTMENT: "아파트",
  VILLA: "빌라·다세대",
  OFFICETEL: "오피스텔",
  DETACHED: "단독주택",
  TOWN: "동네",
};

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

// 하루 왕복 평균 "50±4분". 분은 정수로 반올림하고, 오차가 0이면 ±를 붙이지 않는다.
export function formatDailyRoundTrip(minutes: number, errorMinutes: number): string {
  return `${Math.round(minutes)}${errorMinutes > 0 ? `±${Math.round(errorMinutes)}` : ""}분`;
}

// 십진 반올림. 이진 부동소수점을 그대로 toFixed 하면 133.35 가 "133.3" 처럼 어긋난다.
function roundHalfUp(value: number, digits: number): number {
  return Math.round(Number(`${value}e${digits}`)) / 10 ** digits;
}

// 만원 "133.4만" — 소수 1자리.
export function formatWan(wan: number): string {
  return `${roundHalfUp(wan, 1).toFixed(1)}만`;
}

// 평점 "4.2" — 소수 1자리, ± 없음.
export function formatScore(score: number): string {
  return roundHalfUp(score, 1).toFixed(1);
}

// 원 "1,250원". 값이 없으면 "-".
export function formatWon(won: number | null): string {
  return won === null ? "-" : `${Math.round(won).toLocaleString("ko-KR")}원`;
}

// 점수에 쓴 구간의 편도 요금 "1,250원". 요금을 재지 못한 구간(fare_won null)은 비용에 0 으로 들어가니
// 비어 있는 채로 두지 않고 "요금 미측정"으로 알린다.
export function legFareLabel(fareWon: number | null): string {
  return fareWon === null ? "요금 미측정" : formatWon(fareWon);
}

// 비율 "89%" — 정수 %.
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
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

export function kindLabel(kind: CandidateKind): string {
  return KIND_LABELS[kind] ?? kind;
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

// 보증금: 억 단위면 "3억", 아니면 "5,000만".
function formatDeposit(depositWan: number): string {
  return depositWan % 10_000 === 0
    ? `${depositWan / 10_000}억`
    : `${depositWan.toLocaleString("ko-KR")}만`;
}

// 후보지 짧은 비용 줄 "전세 3억·관리비 15만" / "보증 5,000만·월세 60만·관리비 10만".
export function formatHousingLine(candidate: Pick<Candidate, "deposit_wan" | "rent_wan" | "fee_wan">): string {
  const parts: string[] = [];
  if (candidate.deposit_wan > 0) {
    parts.push(`${candidate.rent_wan === 0 ? "전세" : "보증"} ${formatDeposit(candidate.deposit_wan)}`);
  }
  if (candidate.rent_wan > 0) parts.push(`월세 ${candidate.rent_wan.toLocaleString("ko-KR")}만`);
  if (candidate.fee_wan > 0) parts.push(`관리비 ${candidate.fee_wan.toLocaleString("ko-KR")}만`);
  return parts.length > 0 ? parts.join("·") : "주거 비용 미입력";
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

// 비용 점수 근거. 예산을 안 넣었으면 기준액(최저가 × 1.25) 대비 비율이다.
export function costScoreReason(budgetRatio: number, budgetIsDefault: boolean): string {
  return `${budgetIsDefault ? "기준액" : "예산"}의 ${formatPercent(budgetRatio)}`;
}

// 비용 내역 "월 주거 비용 127.5만 + 월 이동 비용 5.9만 = 월 총비용 133.4만". 점수 결과에 이미 구한 값(만원·원)을 쓴다.
export function costBreakdownLine(cost: Pick<ScoredCandidate, "housingWan" | "commuteWon" | "totalWon">): string {
  return (
    `월 주거 비용 ${formatWan(cost.housingWan)} + 월 이동 비용 ${formatWan(cost.commuteWon / WON_PER_WAN)}` +
    ` = 월 총비용 ${formatWan(cost.totalWon / WON_PER_WAN)}`
  );
}

// 기준 예산 안내 "예산 150.0만" / "최저가 × 1.25 = 113.2만" / "예산 없음".
export function budgetLabel(result: { budgetWan: number | null; budgetIsDefault: boolean }): string {
  if (result.budgetWan === null) return "예산 없음";
  return result.budgetIsDefault ? `최저가 × 1.25 = ${formatWan(result.budgetWan)}` : `예산 ${formatWan(result.budgetWan)}`;
}

// 순위 보류 사유 안내. 값이 없는 구간이면 "지금 측정"을, 주거 점수가 없어 점수를 못 내면 주거 평점·가중치를 안내한다.
export function heldReasonText(held: Pick<HeldCandidate, "reason" | "missing">): string {
  switch (held.reason) {
    case "missing_leg":
      return `미측정 구간(${held.missing.map((destination) => destination.name).join(", ")})이 있어 순위를 내지 않았습니다. "지금 측정"을 누르면 참고값이 생깁니다`;
    case "no_home_score":
      return "주거 점수가 없어 점수를 낼 수 없습니다 — 주거 평점을 입력하거나 시간·비용 가중치를 두세요";
  }
}

// 순위표 구간 칸에 쓸 구간 값의 종류와 시간.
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

// 임시값으로 점수를 낸 구간의 상세 제목 "측정 중(참고값) 21분 (12/12 토 11:12 · 참고)".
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
