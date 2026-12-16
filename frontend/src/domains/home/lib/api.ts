// /api/home/* 클라이언트. 응답은 ApiResponse 래핑이라 여기서 언랩하고, 오류 메시지는 서버의 detail 을 쓴다.
// 필드 이름·모양은 types/index.ts 와 여기만 바꾸면 된다. 화면 컴포넌트는 HTTP 상태를 해석하지 않는다.
import type { ApiResponse } from "@/shared/types";
import type { CellEstimate, EstimateRequest, Place, Timetable, TimetableRequest, TimetablePoint } from "../types";
import { isInKorea } from "./kakao-map";

const BASE = "/api/home";

// 시간표 API 는 지하철 그래프가 비어 있으면 503 을 준다(서버 detail 은 운영자용 문장이라 안내로 바꾼다).
export const SUBWAY_DATA_MISSING_MESSAGE = "지하철 데이터를 아직 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.";
// 본문 검증(개수·이름·좌표 범위) 400 은 서버 detail 이 영문이다. 화면이 먼저 막지만, 그래도 오면 이 안내를 보인다.
// 좌표는 서버가 대한민국 범위(lib/kakao-map 의 KOREA_BOUNDS 와 같다)로 제한한다.
const KOREA_BOUNDS_MESSAGE = "좌표는 한국 안(위도 33~39, 경도 124~133)이어야 해요";
export const INVALID_TIMETABLE_INPUT_MESSAGE = `입력값을 확인해 주세요. 핀·목적지는 각각 1~10개, 이름은 1~50자, ${KOREA_BOUNDS_MESSAGE}.`;
export const INVALID_ESTIMATE_INPUT_MESSAGE = `입력값을 확인해 주세요. 이름은 1~50자, ${KOREA_BOUNDS_MESSAGE}.`;
// 대중교통 추정 응답의 모양이 기대와 다를 때(화면이 잘못된 값을 보이지 않게 한다).
export const ESTIMATE_MALFORMED_MESSAGE = "대중교통 추정 응답이 기대와 다릅니다";

// HTTP 오류 응답. 상태를 함께 들고 있어 화면이 "다시 시도해도 같은 답"(429·400)인지 가린다.
// 응답 모양이 다르거나 data 가 빈 실패는 상태가 없는 평범한 Error 다.
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// 에러 응답은 legacy 호환 {"detail": "..."} 라서 ApiResponse 의 error 와 함께 둘 다 본다.
type Envelope<T> = Partial<ApiResponse<T>> & { detail?: unknown };

// 상태 코드별로 본문 대신 보여 줄 안내.
type StatusMessages = Partial<Record<number, string>>;

// 로그인(401)·권한(403) 오류는 본문과 무관하게 우리말 안내로 바꾼다 — 서버나 인증 프록시가 영문 본문을 보내도
// 사용자에게는 같은 안내가 보여야 한다. 그 밖에는 응답 본문의 메시지(ApiResponse.error.message, legacy 호환 detail)를 쓴다.
function errorMessage(
  status: number,
  body: Envelope<unknown> | null,
  fallback: string,
  statusMessages: StatusMessages,
): string {
  if (status === 401) return "로그인이 필요합니다";
  if (status === 403) return "사는곳 비교는 관리자만 사용할 수 있습니다";
  const byStatus = statusMessages[status];
  if (byStatus !== undefined) return byStatus;
  if (body?.error?.message) return body.error.message;
  if (typeof body?.detail === "string") return body.detail;
  return `${fallback} (HTTP ${status})`;
}

// data 가 있어야 하는 요청. 래핑은 성공인데 data 가 비면 실패로 본다.
async function requireData<T>(
  path: string,
  init: RequestInit,
  fallback: string,
  statusMessages: StatusMessages = {},
): Promise<T> {
  const res = await fetch(path, init);
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || body?.success !== true) {
    throw new ApiError(errorMessage(res.status, body, fallback, statusMessages), res.status);
  }
  if (body.data === undefined || body.data === null) throw new Error(fallback);
  return body.data;
}

// 화면은 cells[i][j] 를 요청의 핀 i·목적지 j 로 읽는다. 개수가 어긋난 응답은 칸이 엉뚱한 이름 아래 놓이므로 받지 않는다.
function matchesRequest(timetable: Timetable, request: TimetableRequest): boolean {
  return (
    Array.isArray(timetable.pins) &&
    Array.isArray(timetable.destinations) &&
    Array.isArray(timetable.cells) &&
    timetable.pins.length === request.pins.length &&
    timetable.destinations.length === request.destinations.length &&
    timetable.cells.length === request.pins.length &&
    timetable.cells.every((row) => Array.isArray(row) && row.length === request.destinations.length)
  );
}

export const homeApi = {
  // 시간표·추정 API 는 한국 밖 좌표를 400 으로 거절하므로 검색 결과에서도 먼저 뺀다 —
  // 카카오 장소 검색은 해외 장소도 돌려주고, 그중 하나를 고르면 시간표 전체가 400 으로 끝난다.
  searchPlaces(query: string): Promise<Place[]> {
    const params = new URLSearchParams({ query });
    return requireData<Place[]>(`${BASE}/places?${params}`, {}, "장소 검색 실패").then((places) =>
      places.filter((place) => isInKorea(place.lat, place.lng)),
    );
  },

  // 핀 × 목적지 시간표. 부를 때마다 카카오 길찾기를 핀 수 + 목적지 수만큼 부른다(서버는 아무것도 저장하지 않는다).
  async timetable(request: TimetableRequest): Promise<Timetable> {
    const timetable = await requireData<Timetable>(
      `${BASE}/timetable`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) },
      "시간표 조회 실패",
      { 400: INVALID_TIMETABLE_INPUT_MESSAGE, 503: SUBWAY_DATA_MISSING_MESSAGE },
    );
    if (!matchesRequest(timetable, request)) throw new Error("시간표 응답이 요청한 핀·목적지와 맞지 않습니다");
    return timetable;
  },

  // 지하철로 이어지지 않는 칸 하나를 카카오 대중교통(버스 포함)로 잰다. 누른 칸만, 한 번에 한 건 부른다.
  // 429(일일 상한)·502(카카오 실패) 는 서버의 우리말 detail 을 그대로 보인다(ApiError.status 로 상태도 남는다).
  async estimateCell(pin: TimetablePoint, destination: TimetablePoint): Promise<CellEstimate> {
    const estimate = await requireData<CellEstimate>(
      `${BASE}/timetable/estimate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, destination } satisfies EstimateRequest),
      },
      "대중교통 추정 실패",
      { 400: INVALID_ESTIMATE_INPUT_MESSAGE },
    );
    if (!isCellEstimate(estimate)) throw new Error(ESTIMATE_MALFORMED_MESSAGE);
    return estimate;
  },
};

// 응답 data 는 외부 입력이다 — 분·탑승 구간은 숫자거나 null(경로 없음), 조회 시각은 문자열, 방법은 transit 이다.
// transit_sections 는 탑승 구간 수다 — 시간표 칸의 transfers(환승 횟수)와 다른 필드라 transfers 로 오면 받지 않는다.
function isCellEstimate(value: unknown): value is CellEstimate {
  if (typeof value !== "object" || value === null) return false;
  const data: Record<string, unknown> = { ...value };
  const { minutes, transit_sections, queried_at, method } = data;
  return (
    (minutes === null || typeof minutes === "number") &&
    (transit_sections === null || typeof transit_sections === "number") &&
    typeof queried_at === "string" &&
    method === "transit"
  );
}
